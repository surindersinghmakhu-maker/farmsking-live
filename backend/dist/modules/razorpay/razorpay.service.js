"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var RazorpayService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.RazorpayService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const prisma_service_1 = require("../prisma/prisma.service");
const app_settings_service_1 = require("../app-settings/app-settings.service");
const farmer_plan_payments_service_1 = require("../farmer-plan-payments/farmer-plan-payments.service");
const orders_service_1 = require("../orders/orders.service");
const referrals_service_1 = require("../referrals/referrals.service");
const client_1 = require("@prisma/client");
const auth_user_util_1 = require("../../common/utils/auth-user.util");
const crypto = __importStar(require("crypto"));
let RazorpayService = RazorpayService_1 = class RazorpayService {
    constructor(configService, prisma, appSettingsService, farmerPlanPaymentsService, ordersService, referralsService) {
        this.configService = configService;
        this.prisma = prisma;
        this.appSettingsService = appSettingsService;
        this.farmerPlanPaymentsService = farmerPlanPaymentsService;
        this.ordersService = ordersService;
        this.referralsService = referralsService;
        this.logger = new common_1.Logger(RazorpayService_1.name);
        this.keyId = this.configService.get('RAZORPAY_KEY_ID') || '';
        this.keySecret = this.configService.get('RAZORPAY_KEY_SECRET') || '';
        this.webhookSecret = this.configService.get('RAZORPAY_WEBHOOK_SECRET') || '';
    }
    async createOrderForCaller(user, dto) {
        const orderId = String(dto.orderId || '').trim();
        if (!orderId)
            throw new common_1.BadRequestException('Order ID is required.');
        const isStaff = (0, auth_user_util_1.hasActiveRole)(user, client_1.Role.ADMIN) || (0, auth_user_util_1.hasActiveRole)(user, client_1.Role.SUPER_ADMIN);
        let authoritativeAmount = 0;
        if (orderId.startsWith('PLAN-')) {
            const req = await this.prisma.farmerPlanPaymentRequest.findUnique({
                where: { id: orderId.replace('PLAN-', '') },
                select: { farmerId: true, amount: true, status: true },
            });
            if (!req)
                throw new common_1.NotFoundException('Plan payment request not found.');
            if (!isStaff && req.farmerId !== user.id)
                throw new common_1.ForbiddenException('Unauthorized plan payment access.');
            if (req.status === client_1.PlanPaymentStatus.CONFIRMED)
                throw new common_1.BadRequestException('Already paid.');
            authoritativeAmount = Number(req.amount);
        }
        else if (orderId.startsWith('GCARD-')) {
            const req = await this.prisma.gardenerPlanPaymentRequest.findUnique({
                where: { id: orderId.replace('GCARD-', '') },
                select: { gardenerId: true, amount: true, status: true },
            });
            if (!req)
                throw new common_1.NotFoundException('Garden Card request not found.');
            if (!isStaff && req.gardenerId !== user.id)
                throw new common_1.ForbiddenException('Unauthorized payment access.');
            if (req.status === client_1.PlanPaymentStatus.CONFIRMED)
                throw new common_1.BadRequestException('Already paid.');
            authoritativeAmount = Number(req.amount);
        }
        else if (orderId.startsWith('WALLET-')) {
            const walletMatch = /^WALLET-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})-/i.exec(orderId);
            const ownerId = walletMatch?.[1];
            if (!ownerId || (!isStaff && ownerId !== user.id)) {
                throw new common_1.ForbiddenException('You can only recharge your own wallet.');
            }
            const reqAmt = Number(dto.amount ?? 0);
            if (!Number.isFinite(reqAmt) || reqAmt < 1 || reqAmt > 100000) {
                throw new common_1.BadRequestException('Wallet top-up amount must be between ₹1 and ₹1,00,000.');
            }
            authoritativeAmount = Number(reqAmt.toFixed(2));
        }
        else {
            const order = await this.prisma.customerOrder.findUnique({
                where: { orderNumber: orderId },
                select: { customerId: true, totalAmount: true, paymentStatus: true },
            });
            if (!order)
                throw new common_1.NotFoundException('Store order not found.');
            if (!isStaff && order.customerId !== user.id)
                throw new common_1.ForbiddenException('Unauthorized store order access.');
            if (order.paymentStatus === 'PAID')
                throw new common_1.BadRequestException('Order is already paid.');
            authoritativeAmount = Number(order.totalAmount);
        }
        if (!Number.isFinite(authoritativeAmount) || authoritativeAmount <= 0) {
            throw new common_1.BadRequestException('Payable order amount must be greater than zero.');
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
    async createPaymentLink(dto) {
        const creds = await this.getCredentials();
        const authHeader = await this.getBasicAuthHeader();
        const safeRefId = String(dto.orderId || '').slice(0, 40);
        const rawDigits = String(dto.customerPhone || '').replace(/\D/g, '');
        const normalizedContact = rawDigits.length === 10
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
            throw new common_1.BadRequestException(data?.error?.description || 'Failed to initialize Razorpay payment link');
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
    async checkPaymentLinkByReferenceId(referenceId) {
        try {
            const authHeader = await this.getBasicAuthHeader();
            const safeRefId = String(referenceId || '').slice(0, 40);
            const res = await fetch(`https://api.razorpay.com/v1/payment_links?reference_id=${encodeURIComponent(safeRefId)}`, {
                method: 'GET',
                headers: { Authorization: authHeader },
            });
            if (!res.ok)
                return { paid: false, status: 'UNKNOWN' };
            const data = await res.json();
            const links = Array.isArray(data?.payment_links) ? data.payment_links : Array.isArray(data?.items) ? data.items : [];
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
        }
        catch {
            return { paid: false, status: 'UNKNOWN' };
        }
    }
    async getCredentials() {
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
        }
        catch {
        }
        return {
            keyId: this.keyId,
            keySecret: this.keySecret,
            webhookSecret: this.webhookSecret,
        };
    }
    async getBasicAuthHeader() {
        const creds = await this.getCredentials();
        if (!creds.keyId || !creds.keySecret) {
            throw new common_1.BadRequestException('Razorpay credentials are not configured. Please contact support.');
        }
        return 'Basic ' + Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64');
    }
    async createStandardOrder(dto) {
        const creds = await this.getCredentials();
        const authHeader = await this.getBasicAuthHeader();
        const payload = {
            amount: Math.round(dto.amount * 100),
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
                throw new common_1.BadRequestException(data.error?.description || 'Failed to initialize Razorpay payment');
            }
            return {
                orderId: dto.orderId,
                razorpayOrderId: data.id,
                amount: dto.amount,
                currency: 'INR',
                keyId: creds.keyId,
            };
        }
        catch (err) {
            this.logger.error('Error creating Razorpay order', err);
            throw new common_1.BadRequestException(err.message || 'Razorpay initialization failed');
        }
    }
    async createSubscription(dto) {
        const creds = await this.getCredentials();
        const authHeader = await this.getBasicAuthHeader();
        try {
            const planPayload = {
                period: dto.intervalType || 'monthly',
                interval: 1,
                item: {
                    name: dto.planName,
                    amount: Math.round(dto.amount * 100),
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
                throw new common_1.BadRequestException(planData.error?.description || 'Failed to create subscription plan on Razorpay');
            }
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
                throw new common_1.BadRequestException(subData.error?.description || 'Failed to initialize Razorpay subscription');
            }
            return {
                subscriptionId: subData.id,
                planId: planData.id,
                shortUrl: subData.short_url,
                status: subData.status,
                amount: dto.amount,
                keyId: creds.keyId,
            };
        }
        catch (err) {
            this.logger.error('Error creating Razorpay subscription', err);
            throw new common_1.BadRequestException(err.message || 'Razorpay subscription creation failed');
        }
    }
    async verifyPayment(dto, caller) {
        const creds = await this.getCredentials();
        if (!creds.keySecret) {
            throw new common_1.UnauthorizedException('Razorpay verification secret is not configured.');
        }
        const body = `${dto.razorpayOrderId}|${dto.razorpayPaymentId}`;
        const expectedSignature = crypto
            .createHmac('sha256', creds.keySecret)
            .update(body)
            .digest('hex');
        const expectedBuf = Buffer.from(expectedSignature, 'utf8');
        const actualBuf = Buffer.from(dto.razorpaySignature || '', 'utf8');
        if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
            throw new common_1.BadRequestException('Invalid Razorpay payment signature');
        }
        try {
            const authHeader = await this.getBasicAuthHeader();
            const orderRes = await fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(dto.razorpayOrderId)}`, {
                method: 'GET',
                headers: { Authorization: authHeader },
            });
            if (orderRes.ok) {
                const orderData = await orderRes.json();
                const internalOrderId = orderData?.receipt || orderData?.notes?.orderId || dto.orderId;
                const notesCustomerId = orderData?.notes?.customerId;
                const isStaff = caller ? (0, auth_user_util_1.hasActiveRole)(caller, client_1.Role.ADMIN) || (0, auth_user_util_1.hasActiveRole)(caller, client_1.Role.SUPER_ADMIN) : false;
                if (caller && !isStaff && notesCustomerId && notesCustomerId !== caller.id) {
                    throw new common_1.ForbiddenException('You can only verify your own payment.');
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
        }
        catch (err) {
            if (err instanceof common_1.ForbiddenException)
                throw err;
            this.logger.warn(`Razorpay order API verify notice: ${err?.message}`);
        }
        return {
            success: true,
            message: 'Payment signature verified successfully',
            orderId: dto.orderId,
        };
    }
    verifyWebhookSignature(rawBody, signature, secret) {
        if (!signature || !secret)
            return false;
        try {
            const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
            return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
        }
        catch {
            return false;
        }
    }
    async handleWebhook(rawBody, signatureHeader) {
        const creds = await this.getCredentials();
        const webhookSecret = creds.webhookSecret?.trim();
        if (!webhookSecret || webhookSecret === 'rzp_webhook_secret' || !signatureHeader) {
            throw new common_1.UnauthorizedException('Razorpay webhook signature or secret verification failed.');
        }
        const isValid = this.verifyWebhookSignature(rawBody, signatureHeader, webhookSecret);
        if (!isValid) {
            this.logger.warn('Razorpay webhook signature verification failed');
            throw new common_1.UnauthorizedException('Invalid Razorpay webhook signature.');
        }
        let payload;
        try {
            payload = typeof rawBody === 'string' ? JSON.parse(rawBody) : rawBody;
        }
        catch {
            payload = rawBody;
        }
        const event = payload?.event;
        this.logger.log(`Received Razorpay webhook event: ${event}`);
        if (event === 'payment.captured' || event === 'order.paid' || event === 'payment_link.paid') {
            const paymentLinkEntity = payload?.payload?.payment_link?.entity;
            const paymentEntity = payload?.payload?.payment?.entity || payload?.payload?.order?.entity || paymentLinkEntity;
            const receipt = paymentLinkEntity?.reference_id || paymentEntity?.receipt || paymentEntity?.notes?.orderId;
            if (receipt) {
                await this.handleFulfillment(receipt, paymentEntity);
            }
        }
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
    async handleFulfillment(orderId, paymentData, isRecurringCharge = false) {
        if (orderId.startsWith('PLAN-')) {
            await this.handlePlanPaymentSuccess(orderId, paymentData, isRecurringCharge);
        }
        else if (orderId.startsWith('GCARD-')) {
            await this.handleGardenerPlanPaymentSuccess(orderId, paymentData);
        }
        else if (this.ordersService) {
            const paidAmountRupees = Number(paymentData?.amount ?? 0) / 100;
            await this.ordersService.fulfillPaidOrder(orderId, {
                gatewayOrderId: paymentData?.id ? `RZP-${paymentData.id}` : orderId,
                state: 'PAID',
                paidAmount: paidAmountRupees > 0 ? paidAmountRupees : undefined,
                source: 'RAZORPAY',
            });
        }
    }
    async handlePlanPaymentSuccess(orderId, paymentData, isRecurring) {
        const requestId = orderId.replace('PLAN-', '');
        const req = await this.prisma.farmerPlanPaymentRequest.findUnique({
            where: { id: requestId },
            select: { amount: true },
        });
        if (!req)
            return;
        const paidAmountRupees = Number(paymentData?.amount ?? 0) / 100;
        if (Number(req.amount) > 0 && paidAmountRupees + 0.01 < Number(req.amount)) {
            this.logger.error(`Razorpay amount mismatch for ${orderId}: paid=${paidAmountRupees}, expected=${req.amount}`);
            return;
        }
        const utr = paymentData?.id ? `RZP-${paymentData.id}` : (isRecurring ? 'RZP-AUTOPAY' : 'RZP-PAID');
        await this.farmerPlanPaymentsService?.fulfillPaymentRequest(requestId, utr, { isRecurring });
        this.logger.log(`Fulfilled Razorpay plan payment ${requestId}`);
    }
    async handleGardenerPlanPaymentSuccess(orderId, paymentData) {
        const requestId = orderId.replace('GCARD-', '');
        const request = await this.prisma.gardenerPlanPaymentRequest.findUnique({
            where: { id: requestId },
        });
        if (!request || request.status !== 'PENDING')
            return;
        const paidAmountRupees = Number(paymentData?.amount ?? 0) / 100;
        if (Number(request.amount) > 0 && paidAmountRupees + 0.01 < Number(request.amount)) {
            this.logger.error(`Razorpay amount mismatch for ${orderId}: paid=${paidAmountRupees}, expected=${request.amount}`);
            return;
        }
        await this.prisma.$transaction(async (tx) => {
            await tx.gardenerPlanPaymentRequest.update({
                where: { id: requestId },
                data: { status: client_1.PlanPaymentStatus.CONFIRMED, paidAt: new Date() },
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
};
exports.RazorpayService = RazorpayService;
exports.RazorpayService = RazorpayService = RazorpayService_1 = __decorate([
    (0, common_1.Injectable)(),
    __param(2, (0, common_1.Optional)()),
    __param(2, (0, common_1.Inject)((0, common_1.forwardRef)(() => app_settings_service_1.AppSettingsService))),
    __param(3, (0, common_1.Optional)()),
    __param(3, (0, common_1.Inject)((0, common_1.forwardRef)(() => farmer_plan_payments_service_1.FarmerPlanPaymentsService))),
    __param(4, (0, common_1.Optional)()),
    __param(4, (0, common_1.Inject)((0, common_1.forwardRef)(() => orders_service_1.OrdersService))),
    __param(5, (0, common_1.Optional)()),
    __metadata("design:paramtypes", [config_1.ConfigService,
        prisma_service_1.PrismaService,
        app_settings_service_1.AppSettingsService,
        farmer_plan_payments_service_1.FarmerPlanPaymentsService,
        orders_service_1.OrdersService,
        referrals_service_1.ReferralsService])
], RazorpayService);
//# sourceMappingURL=razorpay.service.js.map