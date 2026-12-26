import { Injectable, Logger, BadRequestException, ForbiddenException, Inject, NotFoundException, Optional, UnauthorizedException, forwardRef } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { AppSettingsService } from '../app-settings/app-settings.service';
import { FarmerPlanPaymentsService } from '../farmer-plan-payments/farmer-plan-payments.service';
import { OrdersService } from '../orders/orders.service';
import { ReferralsService } from '../referrals/referrals.service';
import { CreateRazorpayOrderDto, CreateRazorpaySubscriptionDto, VerifyRazorpayPaymentDto } from './dto/razorpay.dto';
import { PlanPaymentStatus, Role } from '@prisma/client';
import { hasActiveRole } from '../../common/utils/auth-user.util';
import type { AuthUser } from '../../common/types/auth-user.type';
import * as crypto from 'crypto';

@Injectable()
export class RazorpayService {
  private readonly logger = new Logger(RazorpayService.name);
  private keyId: string;
  private keySecret: string;
  private webhookSecret: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    @Optional() @Inject(forwardRef(() => AppSettingsService))
    private readonly appSettingsService?: AppSettingsService,
    @Optional() @Inject(forwardRef(() => FarmerPlanPaymentsService))
    private readonly farmerPlanPaymentsService?: FarmerPlanPaymentsService,
    @Optional() @Inject(forwardRef(() => OrdersService))
    private readonly ordersService?: OrdersService,
    @Optional() private readonly referralsService?: ReferralsService,
  ) {
    this.keyId = this.configService.get<string>('RAZORPAY_KEY_ID') || '';
    this.keySecret = this.configService.get<string>('RAZORPAY_KEY_SECRET') || '';
    this.webhookSecret = this.configService.get<string>('RAZORPAY_WEBHOOK_SECRET') || '';
  }

  /** Create a server-validated Razorpay order deriving exact amount & owner from DB records. */
  async createOrderForCaller(user: AuthUser, dto: CreateRazorpayOrderDto) {
    const orderId = String(dto.orderId || '').trim();
    if (!orderId) throw new BadRequestException('Order ID is required.');
    const isStaff = hasActiveRole(user, Role.ADMIN) || hasActiveRole(user, Role.SUPER_ADMIN);
    let authoritativeAmount = 0;

    if (orderId.startsWith('PLAN-')) {
      const req = await this.prisma.farmerPlanPaymentRequest.findUnique({
        where: { id: orderId.replace('PLAN-', '') },
        select: { farmerId: true, amount: true, status: true },
      });
      if (!req) throw new NotFoundException('Plan payment request not found.');
      if (!isStaff && req.farmerId !== user.id) throw new ForbiddenException('Unauthorized plan payment access.');
      if (req.status === PlanPaymentStatus.CONFIRMED) throw new BadRequestException('Already paid.');
      authoritativeAmount = Number(req.amount);
    } else if (orderId.startsWith('GCARD-')) {
      const req = await this.prisma.gardenerPlanPaymentRequest.findUnique({
        where: { id: orderId.replace('GCARD-', '') },
        select: { gardenerId: true, amount: true, status: true },
      });
      if (!req) throw new NotFoundException('Garden Card request not found.');
      if (!isStaff && req.gardenerId !== user.id) throw new ForbiddenException('Unauthorized payment access.');
      if (req.status === PlanPaymentStatus.CONFIRMED) throw new BadRequestException('Already paid.');
      authoritativeAmount = Number(req.amount);
    } else if (orderId.startsWith('WALLET-')) {
      const walletMatch = /^WALLET-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})-/i.exec(orderId);
      const ownerId = walletMatch?.[1];
      if (!ownerId || (!isStaff && ownerId !== user.id)) {
        throw new ForbiddenException('You can only recharge your own wallet.');
      }
      const reqAmt = Number(dto.amount ?? 0);
      if (!Number.isFinite(reqAmt) || reqAmt < 1 || reqAmt > 100000) {
        throw new BadRequestException('Wallet top-up amount must be between ₹1 and ₹1,00,000.');
      }
      authoritativeAmount = Number(reqAmt.toFixed(2));
    } else {
      const order = await this.prisma.customerOrder.findUnique({
        where: { orderNumber: orderId },
        select: { customerId: true, totalAmount: true, paymentStatus: true },
      });
      if (!order) throw new NotFoundException('Store order not found.');
      if (!isStaff && order.customerId !== user.id) throw new ForbiddenException('Unauthorized store order access.');
      if (order.paymentStatus === 'PAID') throw new BadRequestException('Order is already paid.');
      authoritativeAmount = Number(order.totalAmount);
    }

    if (!Number.isFinite(authoritativeAmount) || authoritativeAmount <= 0) {
      throw new BadRequestException('Payable order amount must be greater than zero.');
    }

    return this.createStandardOrder({
      ...dto,
      orderId,
      amount: authoritativeAmount,
      customerId: user.id,
      customerPhone: dto.customerPhone || user.mobile,
      customerName: dto.customerName || user.name,
    });
  }

  /** Create a hosted Razorpay Payment Link returning `shortUrl` for browser/app redirect checkout. */
  async createPaymentLink(dto: {
    orderId: string;
    amount: number;
    customerPhone?: string;
    customerName?: string;
    callbackUrl?: string;
    notes?: Record<string, any>;
  }) {
    const creds = await this.getCredentials();
    const authHeader = await this.getBasicAuthHeader();

    const safeRefId = String(dto.orderId || '').slice(0, 40);
    // Normalize Indian 10-digit numbers to +91XXXXXXXXXX so Razorpay pre-fills contact cleanly
    const rawDigits = String(dto.customerPhone || '').replace(/\D/g, '');
    const normalizedContact =
      rawDigits.length === 10
        ? `+91${rawDigits}`
        : rawDigits.length === 12 && rawDigits.startsWith('91')
          ? `+${rawDigits}`
          : dto.customerPhone?.trim() || undefined;

    const payload = {
      amount: Math.round(dto.amount * 100),
      currency: 'INR',
      reference_id: safeRefId,
      description: `FarmsKing Payment (${dto.orderId})`,
      customer: {
        name: dto.customerName || 'FarmsKing User',
        contact: normalizedContact,
      },
      notify: { sms: false, email: false },
      callback_url: dto.callbackUrl,
      callback_method: dto.callbackUrl ? 'get' : undefined,
      notes: {
        orderId: dto.orderId,
        ...(dto.notes || {}),
      },
    };

    const res = await fetch('https://api.razorpay.com/v1/payment_links', {
      method: 'POST',
      headers: { Authorization: authHeader, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      this.logger.error(`Razorpay payment_links creation failed: ${JSON.stringify(data)}`);
      throw new BadRequestException(data?.error?.description || 'Failed to initialize Razorpay payment link');
    }

    return {
      orderId: dto.orderId,
      razorpayOrderId: data.order_id || data.id,
      shortUrl: data.short_url,
      paymentLink: data.short_url,
      amount: dto.amount,
      keyId: creds.keyId,
    };
  }

  /** Checks Razorpay Payment Link status by reference_id (e.g. "PLAN-<id>") for live verification. */
  async checkPaymentLinkByReferenceId(referenceId: string): Promise<{ paid: boolean; status: string; paymentId?: string }> {
    try {
      const authHeader = await this.getBasicAuthHeader();
      const safeRefId = String(referenceId || '').slice(0, 40);
      const res = await fetch(
        `https://api.razorpay.com/v1/payment_links?reference_id=${encodeURIComponent(safeRefId)}`,
        {
          method: 'GET',
          headers: { Authorization: authHeader },
        },
      );
      if (!res.ok) return { paid: false, status: 'UNKNOWN' };
      const data: any = await res.json();
      const links: any[] = Array.isArray(data?.payment_links) ? data.payment_links : Array.isArray(data?.items) ? data.items : [];
      const paidLink = links.find((l) => String(l?.status || '').toLowerCase() === 'paid');
      if (paidLink) {
        return {
          paid: true,
          status: 'PAID',
          paymentId: paidLink.payments?.[0]?.payment_id || paidLink.id,
        };
      }
      const latestStatus = String(links[0]?.status || 'PENDING').toUpperCase();
      return { paid: false, status: latestStatus };
    } catch {
      return { paid: false, status: 'UNKNOWN' };
    }
  }

  /**
   * Lazily refresh credentials from AppSettings systemIntegrations if configured by Admin.
   */
  private async getCredentials(): Promise<{ keyId: string; keySecret: string; webhookSecret: string }> {
    try {
      const integrations = await this.appSettingsService?.getIntegrations();
      const rzpConfig = integrations?.gateway?.providers?.razorpay;
      if (rzpConfig?.keyId && rzpConfig?.keySecret) {
        return {
          keyId: rzpConfig.keyId,
          keySecret: rzpConfig.keySecret,
          webhookSecret: rzpConfig.webhookSecret || this.webhookSecret,
        };
      }
    } catch {
      // Fallback to environment variables
    }
    return {
      keyId: this.keyId,
      keySecret: this.keySecret,
      webhookSecret: this.webhookSecret,
    };
  }

  private async getBasicAuthHeader(): Promise<string> {
    const creds = await this.getCredentials();
    if (!creds.keyId || !creds.keySecret) {
      throw new BadRequestException('Razorpay credentials are not configured. Please contact support.');
    }
    return 'Basic ' + Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64');
  }

  /**
   * Create a standard one-time Razorpay Order
   */
  async createStandardOrder(dto: CreateRazorpayOrderDto) {
    const creds = await this.getCredentials();
    const authHeader = await this.getBasicAuthHeader();

    const payload = {
      amount: Math.round(dto.amount * 100), // In paise
      currency: 'INR',
      receipt: dto.orderId,
      notes: {
        orderId: dto.orderId,
        customerId: dto.customerId || '',
        customerPhone: dto.customerPhone || '',
        ...(dto.notes || {}),
      },
    };

    try {
      const res = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        this.logger.error(`Razorpay order creation failed: ${JSON.stringify(data)}`);
        throw new BadRequestException(data.error?.description || 'Failed to initialize Razorpay payment');
      }

      return {
        orderId: dto.orderId,
        razorpayOrderId: data.id,
        amount: dto.amount,
        currency: 'INR',
        keyId: creds.keyId,
      };
    } catch (err: any) {
      this.logger.error('Error creating Razorpay order', err);
      throw new BadRequestException(err.message || 'Razorpay initialization failed');
    }
  }

  /**
   * Create a recurring Subscription (Google Pay / PhonePe UPI AutoPay) on Razorpay
   */
  async createSubscription(dto: CreateRazorpaySubscriptionDto) {
    const creds = await this.getCredentials();
    const authHeader = await this.getBasicAuthHeader();

    try {
      // Step 1: Create or identify plan on Razorpay
      const planPayload = {
        period: dto.intervalType || 'monthly',
        interval: 1,
        item: {
          name: dto.planName,
          amount: Math.round(dto.amount * 100), // In paise
          currency: 'INR',
          description: `FarmsKing ${dto.planName} Recurring UPI AutoPay`,
        },
        notes: {
          customerId: dto.customerId || '',
          customerPhone: dto.customerPhone || '',
        },
      };

      const planRes = await fetch('https://api.razorpay.com/v1/plans', {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(planPayload),
      });

      const planData = await planRes.json();
      if (!planRes.ok) {
        this.logger.error(`Razorpay plan creation failed: ${JSON.stringify(planData)}`);
        throw new BadRequestException(planData.error?.description || 'Failed to create subscription plan on Razorpay');
      }

      // Step 2: Create recurring subscription instance
      const subPayload = {
        plan_id: planData.id,
        total_count: dto.totalCount || 12,
        quantity: 1,
        customer_notify: 1,
        notes: {
          customerId: dto.customerId || '',
          customerPhone: dto.customerPhone || '',
          customerName: dto.customerName || '',
          ...(dto.notes || {}),
        },
      };

      const subRes = await fetch('https://api.razorpay.com/v1/subscriptions', {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(subPayload),
      });

      const subData = await subRes.json();
      if (!subRes.ok) {
        this.logger.error(`Razorpay subscription creation failed: ${JSON.stringify(subData)}`);
        throw new BadRequestException(subData.error?.description || 'Failed to initialize Razorpay subscription');
      }

      return {
        subscriptionId: subData.id,
        planId: planData.id,
        shortUrl: subData.short_url,
        status: subData.status,
        amount: dto.amount,
        keyId: creds.keyId,
      };
    } catch (err: any) {
      this.logger.error('Error creating Razorpay subscription', err);
      throw new BadRequestException(err.message || 'Razorpay subscription creation failed');
    }
  }

  /**
   * Verify Razorpay Client Payment Signature, confirm ownership/amount via Razorpay API, and fulfill order/plan
   */
  async verifyPayment(dto: VerifyRazorpayPaymentDto, caller?: AuthUser): Promise<{ success: boolean; message: string; orderId?: string }> {
    const creds = await this.getCredentials();
    if (!creds.keySecret) {
      throw new UnauthorizedException('Razorpay verification secret is not configured.');
    }
    const body = `${dto.razorpayOrderId}|${dto.razorpayPaymentId}`;
    const expectedSignature = crypto
      .createHmac('sha256', creds.keySecret)
      .update(body)
      .digest('hex');

    const expectedBuf = Buffer.from(expectedSignature, 'utf8');
    const actualBuf = Buffer.from(dto.razorpaySignature || '', 'utf8');
    if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
      throw new BadRequestException('Invalid Razorpay payment signature');
    }

    try {
      const authHeader = await this.getBasicAuthHeader();
      const orderRes = await fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(dto.razorpayOrderId)}`, {
        method: 'GET',
        headers: { Authorization: authHeader },
      });
      if (orderRes.ok) {
        const orderData: any = await orderRes.json();
        const internalOrderId = orderData?.receipt || orderData?.notes?.orderId || dto.orderId;
        const notesCustomerId = orderData?.notes?.customerId;
        const isStaff = caller ? hasActiveRole(caller, Role.ADMIN) || hasActiveRole(caller, Role.SUPER_ADMIN) : false;
        if (caller && !isStaff && notesCustomerId && notesCustomerId !== caller.id) {
          throw new ForbiddenException('You can only verify your own payment.');
        }
        if (internalOrderId) {
          await this.handleFulfillment(internalOrderId, {
            id: dto.razorpayPaymentId,
            amount: orderData?.amount_paid ?? orderData?.amount,
          });
        }
        return {
          success: true,
          message: 'Payment signature verified and fulfilled successfully',
          orderId: internalOrderId,
        };
      }
    } catch (err: any) {
      if (err instanceof ForbiddenException) throw err;
      this.logger.warn(`Razorpay order API verify notice: ${err?.message}`);
    }

    return {
      success: true,
      message: 'Payment signature verified successfully',
      orderId: dto.orderId,
    };
  }

  /**
   * Verify Webhook Signature
   */
  verifyWebhookSignature(rawBody: string, signature: string, secret: string): boolean {
    if (!signature || !secret) return false;
    try {
      const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
      return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
    } catch {
      return false;
    }
  }

  /**
   * Razorpay Webhook Handler
   */
  async handleWebhook(rawBody: string, signatureHeader?: string) {
    const creds = await this.getCredentials();
    const webhookSecret = creds.webhookSecret?.trim();
    if (!webhookSecret || webhookSecret === 'rzp_webhook_secret' || !signatureHeader) {
      throw new UnauthorizedException('Razorpay webhook signature or secret verification failed.');
    }

    const isValid = this.verifyWebhookSignature(rawBody, signatureHeader, webhookSecret);
    if (!isValid) {
      this.logger.warn('Razorpay webhook signature verification failed');
      throw new UnauthorizedException('Invalid Razorpay webhook signature.');
    }

    let payload: any;
    try {
      payload = typeof rawBody === 'string' ? JSON.parse(rawBody) : rawBody;
    } catch {
      payload = rawBody;
    }

    const event = payload?.event;
    this.logger.log(`Received Razorpay webhook event: ${event}`);

    // Event 1: One-time payment captured, order paid, or payment_link paid
    if (event === 'payment.captured' || event === 'order.paid' || event === 'payment_link.paid') {
      const paymentLinkEntity = payload?.payload?.payment_link?.entity;
      const paymentEntity = payload?.payload?.payment?.entity || payload?.payload?.order?.entity || paymentLinkEntity;
      const receipt = paymentLinkEntity?.reference_id || paymentEntity?.receipt || paymentEntity?.notes?.orderId;
      if (receipt) {
        await this.handleFulfillment(receipt, paymentEntity);
      }
    }

    // Event 2: Recurring Subscription Charged (UPI AutoPay renewal)
    if (event === 'subscription.charged') {
      const subEntity = payload?.payload?.subscription?.entity;
      const paymentEntity = payload?.payload?.payment?.entity;
      const receipt = subEntity?.notes?.orderId || paymentEntity?.notes?.orderId;
      if (receipt) {
        await this.handleFulfillment(receipt, paymentEntity, true);
      }
    }

    return { status: 'OK', event };
  }

  /**
   * Fulfill order or plan payment upon successful charge
   */
  private async handleFulfillment(orderId: string, paymentData: any, isRecurringCharge: boolean = false) {
    if (orderId.startsWith('PLAN-')) {
      await this.handlePlanPaymentSuccess(orderId, paymentData, isRecurringCharge);
    } else if (orderId.startsWith('GCARD-')) {
      await this.handleGardenerPlanPaymentSuccess(orderId, paymentData);
    } else if (this.ordersService) {
      const paidAmountRupees = Number(paymentData?.amount ?? 0) / 100;
      await this.ordersService.fulfillPaidOrder(orderId, {
        gatewayOrderId: paymentData?.id ? `RZP-${paymentData.id}` : orderId,
        state: 'PAID',
        paidAmount: paidAmountRupees > 0 ? paidAmountRupees : undefined,
        source: 'RAZORPAY',
      });
    }
  }

  /**
   * Handle Farmer VIP Plan Payment Success
   */
  async handlePlanPaymentSuccess(orderId: string, paymentData?: any, isRecurring?: boolean) {
    const requestId = orderId.replace('PLAN-', '');
    const req = await this.prisma.farmerPlanPaymentRequest.findUnique({
      where: { id: requestId },
      select: { amount: true },
    });
    if (!req) return;
    const paidAmountRupees = Number(paymentData?.amount ?? 0) / 100;
    if (Number(req.amount) > 0 && paidAmountRupees + 0.01 < Number(req.amount)) {
      this.logger.error(`Razorpay amount mismatch for ${orderId}: paid=${paidAmountRupees}, expected=${req.amount}`);
      return;
    }
    const utr = paymentData?.id ? `RZP-${paymentData.id}` : (isRecurring ? 'RZP-AUTOPAY' : 'RZP-PAID');
    await this.farmerPlanPaymentsService?.fulfillPaymentRequest(requestId, utr, { isRecurring });
    this.logger.log(`Fulfilled Razorpay plan payment ${requestId}`);
  }

  /**
   * Handle Gardener Plan Payment Success
   */
  async handleGardenerPlanPaymentSuccess(orderId: string, paymentData?: any) {
    const requestId = orderId.replace('GCARD-', '');
    const request = await this.prisma.gardenerPlanPaymentRequest.findUnique({
      where: { id: requestId },
    });
    if (!request || request.status !== 'PENDING') return;
    const paidAmountRupees = Number(paymentData?.amount ?? 0) / 100;
    if (Number(request.amount) > 0 && paidAmountRupees + 0.01 < Number(request.amount)) {
      this.logger.error(`Razorpay amount mismatch for ${orderId}: paid=${paidAmountRupees}, expected=${request.amount}`);
      return;
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.gardenerPlanPaymentRequest.update({
        where: { id: requestId },
        data: { status: PlanPaymentStatus.CONFIRMED, paidAt: new Date() },
      });

      const now = new Date();
      const existingPlan = await tx.gardenerPlan.findUnique({ where: { gardenerId: request.gardenerId } });
      const baseEnd = existingPlan?.endDate && existingPlan.endDate > now ? existingPlan.endDate : now;
      const nextEndDate = new Date(baseEnd.getTime() + 365 * 24 * 60 * 60 * 1000);
      await tx.gardenerPlan.upsert({
        where: { gardenerId: request.gardenerId },
        create: {
          gardenerId: request.gardenerId,
          plan: request.plan,
          startDate: now,
          endDate: nextEndDate,
          expiredAt: null,
        },
        update: {
          plan: request.plan,
          startDate: now,
          endDate: nextEndDate,
          expiredAt: null,
        },
      });
    });

    if (Number(request.amount) > 0 && this.referralsService) {
      await this.referralsService
        .creditLifetimeRoyalty(request.gardenerId, Number(request.amount), 'PLAN_PURCHASE', `GCARD-${requestId}`)
        .catch((err) => this.logger.warn(`Lifetime royalty skip GCARD-${requestId}: ${err?.message}`));
    }
  }
}

