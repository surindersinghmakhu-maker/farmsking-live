import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { FarmerSubscriptionPlan, NotificationType, PlanCouponCategory, PlanPaymentStatus, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AdvisorAssignmentService } from '../advisor-assignment/advisor-assignment.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AppSettingsService } from '../app-settings/app-settings.service';
import { FarmerPlansService, PLAN_RANK } from '../farmer-plans/farmer-plans.service';
import { AuthUser } from '../../common/types/auth-user.type';
import { hasActiveRole } from '../../common/utils/auth-user.util';
import { buildUpiPaymentLink } from '../../common/utils/upi.util';
import { InitiateFarmerPlanPaymentDto } from './dto/initiate-farmer-plan-payment.dto';
import { SubmitFarmerPlanPaymentDto } from './dto/submit-farmer-plan-payment.dto';
import { RejectFarmerPlanPaymentDto } from './dto/reject-farmer-plan-payment.dto';

import { WalletService } from '../wallet/wallet.service';
import { CashfreeService } from '../cashfree/cashfree.service';
import { RazorpayService } from '../razorpay/razorpay.service';
import { PhonePeService } from '../phonepe/phonepe.service';

const DAY_MS = 24 * 60 * 60 * 1000;

const DETAIL_INCLUDE = {
  farmer: { select: { id: true, name: true, mobile: true, kingId: true } },
} as const;

@Injectable()
export class FarmerPlanPaymentsService {
  private readonly logger = new Logger(FarmerPlanPaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly advisorAssignmentService: AdvisorAssignmentService,
    private readonly notificationsService: NotificationsService,
    private readonly appSettingsService: AppSettingsService,
    private readonly farmerPlansService: FarmerPlansService,
    private readonly walletService: WalletService,
    private readonly cashfreeService: CashfreeService,
    private readonly razorpayService: RazorpayService,
    private readonly phonePeService: PhonePeService,
  ) {}

  /** Farmer (or their advisor) taps "Upgrade" and picks BASIC/STANDARD/PREMIUM — generates a fixed-amount UPI link and opens a pending payment claim. */
  async initiate(user: AuthUser, dto: InitiateFarmerPlanPaymentDto, farmerId?: string) {
    const targetFarmerId = farmerId ?? user.id;
    if (!targetFarmerId) {
      throw new BadRequestException('A farmer must be specified to start a payment.');
    }
    if (hasActiveRole(user, Role.ADVISOR) && targetFarmerId !== user.id) {
      await this.advisorAssignmentService.assertAdvisorAssignedToFarmerAnyExpiry(user.id, targetFarmerId);
    }

    const farmer = await this.prisma.user.findFirst({ where: { id: targetFarmerId, deletedAt: null } });
    if (!farmer) {
      throw new NotFoundException('Farmer account not found. Please log in again.');
    }

    const effective = await this.farmerPlansService.getEffectivePlan(targetFarmerId);
    const now = new Date();
    const currentPlanType = effective.plan ?? FarmerSubscriptionPlan.FREE;
    const currentRank = PLAN_RANK[currentPlanType] ?? 0;
    const targetRank = PLAN_RANK[dto.targetPlan] ?? 0;
    const isCurrentActive = currentPlanType !== FarmerSubscriptionPlan.FREE && !!effective.endDate && effective.endDate > now;

    const isAdvisorBooking = Boolean(
      dto.selectedDoctorId ||
      dto.selectedAdvisorId ||
      dto.doctorKingId ||
      dto.advisorKingId ||
      dto.targetPlan === FarmerSubscriptionPlan.GOLD ||
      dto.targetPlan === FarmerSubscriptionPlan.ROYAL,
    );

    // Any plan payment is allowed without throwing downgrade blocking errors.
    // Paying customers or testers can select any tier, renew, or switch smoothly.

    let pricing = dto.billingPeriodDays
      ? await this.prisma.farmerPlanPricing.findFirst({
          where: { plan: dto.targetPlan, billingPeriodDays: Number(dto.billingPeriodDays) },
        })
      : null;

    if (!pricing) {
      pricing = await this.prisma.farmerPlanPricing.findFirst({
        where: { plan: dto.targetPlan },
        orderBy: { billingPeriodDays: 'desc' },
      });
    }

    if (!pricing && (dto.customAmount === undefined || dto.customAmount === null)) {
      throw new BadRequestException('Pricing for this plan is not configured yet. Please contact support.');
    }

    let baseAmount = dto.customAmount !== undefined && dto.customAmount !== null
      ? Number(dto.customAmount)
      : pricing
        ? Number(pricing.price)
        : 0;
    const daysGranted = dto.billingPeriodDays ?? pricing?.billingPeriodDays ?? 30;

    const appSettings = await this.appSettingsService.get();

    // Check if an Admin-configured special offer is active for this tier (if customAmount is not set)
    if (dto.customAmount === undefined || dto.customAmount === null) {
      const planConfig = (appSettings?.featureFlags as any)?.farmerPlanConfigs?.[dto.targetPlan];
      if (planConfig?.offer?.enabled && Number(planConfig.offer?.offerPrice) > 0) {
        baseAmount = Number(planConfig.offer.offerPrice);
      }
    }

    // Option 3: Prorated Adjustment when Upgrading to a Higher Tier
    let proratedCredit = 0;
    if (isCurrentActive && targetRank > currentRank && effective.endDate) {
      const daysRemaining = Math.max(0, Math.ceil((effective.endDate.getTime() - now.getTime()) / DAY_MS));
      const currentPricing = await this.prisma.farmerPlanPricing.findFirst({
        where: { plan: currentPlanType },
        orderBy: { billingPeriodDays: 'desc' },
      });
      const currentPrice = currentPricing ? Number(currentPricing.price) : 0;
      const currentTotalDays = currentPricing?.billingPeriodDays || 365;
      const rawCredit = (daysRemaining / currentTotalDays) * currentPrice;
      proratedCredit = Math.round(Math.min(rawCredit, baseAmount) * 100) / 100;
    }

    let amount = Math.max(0, Math.round((baseAmount - proratedCredit) * 100) / 100);

    // Wallet Points Redemption: ONLY allowed on Farmer Plan (not Doctor/Advisor Care) and capped at 10% of total bill
    let walletPointsUsed = 0;
    if (dto.useWalletPoints) {
      if (dto.selectedDoctorId || dto.selectedAdvisorId) {
        throw new BadRequestException('Wallet balance can only be used for Shopping and Farmer Plan.');
      }
      const currentWalletPoints = await this.walletService.getBalance(targetFarmerId);
      if (currentWalletPoints > 0 && amount > 0) {
        const maxTenPercent = Math.round(amount * 0.10 * 100) / 100;
        walletPointsUsed = Math.min(currentWalletPoints, maxTenPercent);
        if (walletPointsUsed > 0) {
          amount = Math.max(0, Math.round((amount - walletPointsUsed) * 100) / 100);
          await this.walletService.debit(
            targetFarmerId,
            walletPointsUsed,
            `Redeemed ${walletPointsUsed} FarmsKing Points (max 10% of bill) for ${dto.targetPlan} Plan subscription`,
            { relatedUserId: targetFarmerId },
          );
        }
      }
    }

    const request = await this.prisma.farmerPlanPaymentRequest.create({
      data: {
        farmerId: targetFarmerId,
        targetPlan: dto.targetPlan,
        amount,
        daysGranted,
        selectedDoctorId: dto.selectedDoctorId ?? null,
        selectedAdvisorId: dto.selectedAdvisorId ?? null,
        doctorKingId: dto.doctorKingId ?? null,
        advisorKingId: dto.advisorKingId ?? null,
      },
      include: DETAIL_INCLUDE,
    });

    const integrations = await this.appSettingsService.getIntegrations();
    const rawGateway = integrations.gateway?.activeGateway || integrations.gateway?.routing?.farmerPlanGateway || 'PHONEPE';
    const activeGateway = rawGateway === 'UPI_DIRECT' || rawGateway === 'TEST_MODE' ? 'PHONEPE' : rawGateway;
    const upiPayeeVpa = integrations.gateway.providers.upiDirect?.upiId || appSettings.upiId || 'surindersinghmakhu-5@oksbi';
    const upiPayeeName = integrations.gateway.providers.upiDirect?.payeeName || appSettings.upiPayeeName || 'FarmsKing Technologies';

    // If fully covered by Wallet Points (₹0 payable), activate instantly!
    if (amount === 0) {
      await this.farmerPlansService.applyPlanChange(
        targetFarmerId,
        dto.targetPlan,
        daysGranted,
        undefined,
        dto.selectedAdvisorId || dto.selectedDoctorId,
      );

      const confirmedRequest = await this.prisma.farmerPlanPaymentRequest.update({
        where: { id: request.id },
        data: {
          status: PlanPaymentStatus.CONFIRMED,
          confirmedAt: new Date(),
        },
        include: DETAIL_INCLUDE,
      });

      return {
        ...confirmedRequest,
        status: 'CONFIRMED',
        confirmed: true,
        activated: true,
        activeGateway: 'WALLET_POINTS',
        paidViaPoints: walletPointsUsed,
        paymentLink: null,
        phonepeRedirectUrl: null,
        cashfreeSessionId: null,
        cashfreePaymentLink: null,
        razorpayShortUrl: null,
        upiLink: null,
        payeeVpa: upiPayeeVpa,
        payeeName: upiPayeeName,
        message: 'Plan activated instantly using FarmsKing Points!',
      };
    }

    const upiLink = buildUpiPaymentLink({
      amount,
      note: `FK-${dto.targetPlan}-${(farmer.kingId || farmer.id).slice(0, 8)}`,
      transactionRef: `PLAN-${request.id.slice(0, 12)}`,
      payeeVpa: upiPayeeVpa,
      payeeName: upiPayeeName,
    });

    let cashfreeSessionId: string | null = null;
    let cashfreePaymentLink: string | null = null;
    let phonepeRedirectUrl: string | null = null;
    let razorpayShortUrl: string | null = null;
    let paymentLink: string | null = null;

    const appBaseUrl = (process.env.APP_URL || 'https://farmsking.in').replace(/\/$/, '');
    const redirectCallbackUrl = `${appBaseUrl}/orders?plan_payment_id=${request.id}&status=success`;

    if (activeGateway === 'PHONEPE') {
      try {
        const phonePeRes = await this.phonePeService.createPayment(
          `PLAN-${request.id}`,
          amount,
          redirectCallbackUrl,
        );
        phonepeRedirectUrl = phonePeRes.redirectUrl;
        paymentLink = phonePeRes.redirectUrl;
      } catch (err: any) {
        this.logger.error(`PhonePe createPayment error for PLAN-${request.id}: ${err?.message || err}`);
        // Fallback to Cashfree
        try {
          const cashfreeRes = await this.cashfreeService.createStandardOrder({
            orderId: `PLAN-${request.id}`,
            amount,
            customerId: farmer.id,
            customerPhone: farmer.mobile,
            customerName: farmer.name,
          });
          cashfreeSessionId = cashfreeRes.paymentSessionId;
          cashfreePaymentLink = cashfreeRes.paymentLink;
          paymentLink = cashfreeRes.paymentLink;
        } catch (cfErr: any) {
          this.logger.error(`Cashfree fallback error for PLAN-${request.id}: ${cfErr?.message || cfErr}`);
        }
      }
    } else if (activeGateway === 'CASHFREE') {
      try {
        const cashfreeRes = await this.cashfreeService.createStandardOrder({
          orderId: `PLAN-${request.id}`,
          amount,
          customerId: farmer.id,
          customerPhone: farmer.mobile,
          customerName: farmer.name,
        });
        cashfreeSessionId = cashfreeRes.paymentSessionId;
        cashfreePaymentLink = cashfreeRes.paymentLink;
        paymentLink = cashfreeRes.paymentLink;
      } catch (err: any) {
        this.logger.error(`Cashfree createStandardOrder error for PLAN-${request.id}: ${err?.message || err}`);
        // Fallback to PhonePe
        try {
          const phonePeRes = await this.phonePeService.createPayment(
            `PLAN-${request.id}`,
            amount,
            redirectCallbackUrl,
          );
          phonepeRedirectUrl = phonePeRes.redirectUrl;
          paymentLink = phonePeRes.redirectUrl;
        } catch (peErr: any) {
          this.logger.error(`PhonePe fallback error for PLAN-${request.id}: ${peErr?.message || peErr}`);
        }
      }
    } else if (activeGateway === 'RAZORPAY') {
      try {
        const rzpRes: any = await this.razorpayService.createStandardOrder({
          orderId: `PLAN-${request.id}`,
          amount,
          notes: { farmerPlanPaymentRequestId: request.id },
        });
        razorpayShortUrl = rzpRes?.short_url || null;
        paymentLink = rzpRes?.short_url || null;
      } catch (err: any) {
        this.logger.error(`Razorpay createStandardOrder error for PLAN-${request.id}: ${err?.message || err}`);
        try {
          const phonePeRes = await this.phonePeService.createPayment(
            `PLAN-${request.id}`,
            amount,
            redirectCallbackUrl,
          );
          phonepeRedirectUrl = phonePeRes.redirectUrl;
          paymentLink = phonePeRes.redirectUrl;
        } catch (peErr: any) {
          this.logger.error(`PhonePe fallback error for PLAN-${request.id}: ${peErr?.message || peErr}`);
          try {
            const cashfreeRes = await this.cashfreeService.createStandardOrder({
              orderId: `PLAN-${request.id}`,
              amount,
              customerId: farmer.id,
              customerPhone: farmer.mobile,
              customerName: farmer.name,
            });
            cashfreeSessionId = cashfreeRes.paymentSessionId;
            cashfreePaymentLink = cashfreeRes.paymentLink;
            paymentLink = cashfreeRes.paymentLink;
          } catch (cfErr: any) {
            this.logger.error(`Cashfree fallback error for PLAN-${request.id}: ${cfErr?.message || cfErr}`);
          }
        }
      }
    }

    const finalGatewayLink = paymentLink || cashfreePaymentLink || phonepeRedirectUrl || razorpayShortUrl;
    if (!finalGatewayLink) {
      throw new BadRequestException('Online payment gateway is temporarily unavailable. Please try again.');
    }

    return {
      ...request,
      activeGateway,
      paymentLink: finalGatewayLink,
      phonepeRedirectUrl,
      cashfreeSessionId,
      cashfreePaymentLink,
      razorpayShortUrl,
      upiLink: null,
      payeeVpa: upiPayeeVpa,
      payeeName: upiPayeeName,
    };
  }

  listMine(user: AuthUser) {
    return this.prisma.farmerPlanPaymentRequest.findMany({
      where: { farmerId: user.id },
      include: DETAIL_INCLUDE,
      orderBy: { requestedAt: 'desc' },
    });
  }

  private async findOwnedOrThrow(user: AuthUser, id: string) {
    const request = await this.prisma.farmerPlanPaymentRequest.findUnique({ where: { id }, include: DETAIL_INCLUDE });
    if (!request) {
      throw new NotFoundException('Payment request not found.');
    }
    const isOwner = request.farmerId === user.id;
    const staffRoles: Role[] = [Role.ADMIN, Role.SUPER_ADMIN];
    if (!isOwner && !staffRoles.includes(user.role)) {
      if (user.role === Role.ADVISOR) {
        await this.advisorAssignmentService.assertAdvisorAssignedToFarmerAnyExpiry(user.id, request.farmerId);
      } else {
        throw new ForbiddenException('You do not have access to this payment request.');
      }
    }
    return request;
  }

  /** Farmer/advisor claims the UPI payment was made; puts it in the admin review queue. */
  async submit(user: AuthUser, id: string, dto: SubmitFarmerPlanPaymentDto) {
    const request = await this.findOwnedOrThrow(user, id);
    if (request.status !== PlanPaymentStatus.PENDING) {
      throw new BadRequestException('This payment request has already been submitted or resolved.');
    }

    const updated = await this.prisma.farmerPlanPaymentRequest.update({
      where: { id },
      data: { status: PlanPaymentStatus.SUBMITTED, submittedAt: new Date(), utr: dto.utr, screenshotUrl: dto.screenshotUrl },
      include: DETAIL_INCLUDE,
    });

    const integrations = await this.appSettingsService.getIntegrations();
    const isAdvisorBooking = Boolean(request.selectedDoctorId || request.selectedAdvisorId || request.doctorKingId || request.advisorKingId);
    const activeGateway = isAdvisorBooking
      ? (integrations?.gateway?.routing?.advisorBookingGateway || integrations?.gateway?.activeGateway || 'UPI_DIRECT')
      : (integrations?.gateway?.routing?.farmerPlanGateway || integrations?.gateway?.activeGateway || 'UPI_DIRECT');
    const isTestPayment =
      (process.env.NODE_ENV !== 'production' || process.env.ALLOW_TEST_PAYMENTS === 'true') &&
      (activeGateway === 'TEST_MODE' || Boolean(integrations?.gateway?.providers?.testMode?.autoConfirmOnSubmit));
    if (isTestPayment) {
      const actualAdmin = await this.prisma.user.findFirst({ where: { role: { in: [Role.ADMIN, Role.SUPER_ADMIN] }, deletedAt: null }, select: { id: true } });
      const adminId = actualAdmin?.id || user.id;
      const mockAdmin: AuthUser = { id: adminId, role: Role.ADMIN, roles: [Role.ADMIN] } as any;
      const confirmResult = await this.confirm(mockAdmin, id);
      return {
        ...confirmResult.request,
        isAutoActivated: true,
        coupon: confirmResult.coupon,
        plan: confirmResult.plan,
        newEndDate: confirmResult.newEndDate,
        advisorHired: confirmResult.advisorHired,
      };
    }

    const admins = await this.prisma.user.findMany({ where: { role: { in: [Role.ADMIN, Role.SUPER_ADMIN] }, deletedAt: null }, select: { id: true } });
    await Promise.all(
      admins.map((admin) =>
        this.notificationsService.create(
          admin.id,
          NotificationType.PAYMENT_DUE,
          'Plan upgrade payment awaiting verification',
          `${request.farmer.name} claims ₹${request.amount} was paid to upgrade to ${request.targetPlan}. Please verify and confirm.`,
          { farmerPlanPaymentRequestId: id },
        ),
      ),
    );

    return updated;
  }

  /** Admin queue of claims awaiting verification. */
  listPending() {
    return this.prisma.farmerPlanPaymentRequest.findMany({
      where: { status: PlanPaymentStatus.SUBMITTED },
      include: DETAIL_INCLUDE,
      orderBy: { submittedAt: 'asc' },
    });
  }

  /** Admin has verified the UPI payment manually and confirms it — applies the plan upgrade/extension, generates assigned coupon, and splits revenue. */
  async confirm(admin: AuthUser, id: string) {
    const request = await this.prisma.farmerPlanPaymentRequest.findUnique({ where: { id }, include: DETAIL_INCLUDE });
    if (!request) {
      throw new NotFoundException('Payment request not found.');
    }
    if (request.status !== PlanPaymentStatus.SUBMITTED) {
      throw new BadRequestException('Only submitted payment requests can be confirmed.');
    }

    const prefix = request.targetPlan === FarmerSubscriptionPlan.PRO ? 'FB' : request.targetPlan === FarmerSubscriptionPlan.SMART ? 'FP' : 'FS';
    const digits = Math.floor(100000 + Math.random() * 900000);
    const code = `${prefix}${digits}`;

    const isAdvisorPlan = (request.targetPlan === FarmerSubscriptionPlan.SMART || request.targetPlan === FarmerSubscriptionPlan.SUPER || request.targetPlan === FarmerSubscriptionPlan.GOLD || request.targetPlan === FarmerSubscriptionPlan.ROYAL);
    const coupon = await this.prisma.farmerPlanCoupon.create({
      data: {
        code,
        category: isAdvisorPlan ? PlanCouponCategory.DOCTOR_CONSULTATION : PlanCouponCategory.FARMER_PLAN,
        plan: request.targetPlan,
        daysGranted: request.daysGranted,
        assignedFarmerId: request.farmerId,
        assignedAdvisorId: request.selectedAdvisorId ?? undefined,
        doctorKingId: request.doctorKingId ?? null,
        advisorKingId: request.advisorKingId ?? null,
        createdById: request.selectedDoctorId ?? admin.id,
        createdByRole: admin.role,
        isUsed: true,
        usedAt: new Date(),
        usedByFarmerId: request.farmerId,
        generationCostAmount: request.amount,
      },
    });

    const targetAdvisorOrDoctorId = request.selectedAdvisorId || request.selectedDoctorId || undefined;
    const result = await this.farmerPlansService.applyPlanChange(
      request.farmerId,
      request.targetPlan,
      request.daysGranted,
      coupon.id,
      targetAdvisorOrDoctorId,
    );

    // Revenue sharing credits: Dynamic Financial Split (Admin Configurable, separate Platform & Admin Fees)
    const totalAmount = Number(request.amount || 0);
    if (totalAmount > 0) {
      const appSettings = await this.prisma.appSetting.findUnique({ where: { id: 'default' } });
      const platformFeePercent = appSettings?.advisorPlatformFeePercent ?? 10.0;
      const adminFeePercent = appSettings?.advisorAdminFeePercent ?? 10.0;
      const platformFee = Math.round(totalAmount * (platformFeePercent / 100));
      const adminFee = Math.round(totalAmount * (adminFeePercent / 100));
      const doctorAdvisorPayout = Math.max(0, totalAmount - (platformFee + adminFee));

      if (request.selectedDoctorId && request.selectedAdvisorId) {
        const advisorCut = Math.round(doctorAdvisorPayout * 0.50);
        const doctorCut = doctorAdvisorPayout - advisorCut;
        await this.walletService.credit(request.selectedAdvisorId, advisorCut, `Advisor consultation share (Net: ₹${advisorCut}, Platform Fee: ${platformFeePercent}%, Admin Fee: ${adminFeePercent}%) for ${request.targetPlan} plan by ${request.farmer.name}`);
        await this.walletService.credit(request.selectedDoctorId, doctorCut, `Doctor consultation share (Net: ₹${doctorCut}, Platform Fee: ${platformFeePercent}%, Admin Fee: ${adminFeePercent}%) for ${request.targetPlan} plan by ${request.farmer.name}`);
      } else if (request.selectedDoctorId) {
        await this.walletService.credit(request.selectedDoctorId, doctorAdvisorPayout, `Crop Doctor consultation payout (Net: ₹${doctorAdvisorPayout}, Platform Fee: ${platformFeePercent}%, Admin Fee: ${adminFeePercent}%) for ${request.targetPlan} plan by ${request.farmer.name}`);
      } else if (request.selectedAdvisorId) {
        await this.walletService.credit(request.selectedAdvisorId, doctorAdvisorPayout, `Farm Advisor consultation payout (Net: ₹${doctorAdvisorPayout}, Platform Fee: ${platformFeePercent}%, Admin Fee: ${adminFeePercent}%) for ${request.targetPlan} plan by ${request.farmer.name}`);
      }
    }

    const updated = await this.prisma.farmerPlanPaymentRequest.update({
      where: { id },
      data: { status: PlanPaymentStatus.CONFIRMED, confirmedAt: new Date(), confirmedById: admin.id },
      include: DETAIL_INCLUDE,
    });

    await this.notificationsService.create(
      request.farmerId,
      NotificationType.SYSTEM,
      'Payment confirmed',
      `Your payment of ₹${request.amount} was confirmed! Coupon ${coupon.code} has been assigned & redeemed for your account. ${result.plan.plan} plan is active until ${result.newEndDate.toLocaleDateString('en-IN')}.${isAdvisorPlan ? ' Your Crop Doctor / Advisor supervision is now active.' : ''}`,
      { farmerPlanPaymentRequestId: id, couponCode: coupon.code },
    );

    return { request: updated, coupon, ...result };
  }

  /** Admin rejects a claim (e.g. no matching UPI transaction found). */
  async reject(admin: AuthUser, id: string, dto: RejectFarmerPlanPaymentDto) {
    const request = await this.prisma.farmerPlanPaymentRequest.findUnique({ where: { id } });
    if (!request) {
      throw new NotFoundException('Payment request not found.');
    }
    if (request.status !== PlanPaymentStatus.SUBMITTED) {
      throw new BadRequestException('Only submitted payment requests can be rejected.');
    }

    const updated = await this.prisma.farmerPlanPaymentRequest.update({
      where: { id },
      data: { status: PlanPaymentStatus.REJECTED, rejectedAt: new Date(), rejectionReason: dto.reason },
      include: DETAIL_INCLUDE,
    });

    await this.notificationsService.create(
      request.farmerId,
      NotificationType.SYSTEM,
      'Payment could not be verified',
      dto.reason ?? 'We could not verify your UPI payment. Please try again or contact support.',
      { farmerPlanPaymentRequestId: id },
    );

    return updated;
  }
}
