"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var PlanPaymentsService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.PlanPaymentsService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const advisor_assignment_service_1 = require("../advisor-assignment/advisor-assignment.service");
const plan_renewal_service_1 = require("../plan-renewal/plan-renewal.service");
const notifications_service_1 = require("../notifications/notifications.service");
const auth_user_util_1 = require("../../common/utils/auth-user.util");
const upi_util_1 = require("../../common/utils/upi.util");
const app_settings_service_1 = require("../app-settings/app-settings.service");
const referrals_service_1 = require("../referrals/referrals.service");
const wallet_service_1 = require("../wallet/wallet.service");
const DETAIL_INCLUDE = {
    farmer: { select: { id: true, name: true, mobile: true, kingId: true } },
    subscription: { include: { plan: true } },
};
function cycleDays(billingCycle) {
    return billingCycle === 'YEARLY' ? 365 : 30;
}
let PlanPaymentsService = PlanPaymentsService_1 = class PlanPaymentsService {
    constructor(prisma, advisorAssignmentService, planRenewalService, notificationsService, appSettingsService, referralsService, walletService) {
        this.prisma = prisma;
        this.advisorAssignmentService = advisorAssignmentService;
        this.planRenewalService = planRenewalService;
        this.notificationsService = notificationsService;
        this.appSettingsService = appSettingsService;
        this.referralsService = referralsService;
        this.walletService = walletService;
        this.logger = new common_1.Logger(PlanPaymentsService_1.name);
    }
    async initiate(user, farmerId) {
        const targetFarmerId = farmerId ?? ((0, auth_user_util_1.hasActiveRole)(user, client_1.Role.FARMER) ? user.id : undefined);
        if (!targetFarmerId) {
            throw new common_1.BadRequestException('A farmer must be specified to start a payment.');
        }
        if ((0, auth_user_util_1.hasActiveRole)(user, client_1.Role.ADVISOR) && targetFarmerId !== user.id) {
            await this.advisorAssignmentService.assertAdvisorAssignedToFarmerAnyExpiry(user.id, targetFarmerId);
        }
        const farmer = await this.prisma.user.findFirst({ where: { id: targetFarmerId, roles: { has: client_1.Role.FARMER }, deletedAt: null } });
        if (!farmer) {
            throw new common_1.NotFoundException('Farmer not found.');
        }
        const subscription = await this.prisma.advisorSubscription.findFirst({
            where: { farmerId: targetFarmerId, deletedAt: null },
            orderBy: { createdAt: 'desc' },
            include: { plan: true },
        });
        if (!subscription) {
            throw new common_1.BadRequestException('This farmer has no plan to pay for yet.');
        }
        const remark = farmer.kingId ?? farmer.id;
        const amount = Number(subscription.plan.price);
        const daysGranted = cycleDays(subscription.plan.billingCycle);
        const request = await this.prisma.planPaymentRequest.create({
            data: { farmerId: targetFarmerId, subscriptionId: subscription.id, amount, daysGranted },
            include: DETAIL_INCLUDE,
        });
        const settings = await this.appSettingsService.get();
        let upiId = settings.upiId;
        let upiPayeeName = settings.upiPayeeName;
        let activeGateway = 'UPI_DIRECT';
        try {
            const integrations = await this.appSettingsService.getIntegrations();
            activeGateway = integrations?.gateway?.routing?.advisorBookingGateway || integrations?.gateway?.activeGateway || 'UPI_DIRECT';
            if (integrations?.gateway?.providers?.upiDirect?.upiId) {
                upiId = integrations.gateway.providers.upiDirect.upiId;
            }
            if (integrations?.gateway?.providers?.upiDirect?.payeeName) {
                upiPayeeName = integrations.gateway.providers.upiDirect.payeeName;
            }
        }
        catch { }
        if (!upiId && activeGateway !== 'TEST_MODE') {
            throw new common_1.BadRequestException('UPI payment is not configured yet. Please contact support.');
        }
        const upiLink = (0, upi_util_1.buildUpiPaymentLink)({
            amount,
            note: remark,
            transactionRef: request.id,
            payeeVpa: upiId || 'surindersinghmakhu-8@okicici',
            payeeName: upiPayeeName ?? undefined,
        });
        return {
            ...request,
            activeGateway,
            upiLink,
            payeeVpa: upiId || 'surindersinghmakhu-8@okicici',
            payeeName: upiPayeeName || 'FarmsKing Technologies',
        };
    }
    listMine(user) {
        return this.prisma.planPaymentRequest.findMany({
            where: { farmerId: user.id },
            include: DETAIL_INCLUDE,
            orderBy: { requestedAt: 'desc' },
        });
    }
    async findOwnedOrThrow(user, id) {
        const request = await this.prisma.planPaymentRequest.findUnique({ where: { id }, include: DETAIL_INCLUDE });
        if (!request) {
            throw new common_1.NotFoundException('Payment request not found.');
        }
        const isOwner = request.farmerId === user.id;
        const staffRoles = [client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN];
        if (!isOwner && !staffRoles.includes(user.role)) {
            if (user.role === client_1.Role.ADVISOR) {
                await this.advisorAssignmentService.assertAdvisorAssignedToFarmerAnyExpiry(user.id, request.farmerId);
            }
            else {
                throw new common_1.ForbiddenException('You do not have access to this payment request.');
            }
        }
        return request;
    }
    async submit(user, id, dto) {
        const request = await this.findOwnedOrThrow(user, id);
        if (request.status !== client_1.PlanPaymentStatus.PENDING) {
            throw new common_1.BadRequestException('This payment request has already been submitted or resolved.');
        }
        const updated = await this.prisma.planPaymentRequest.update({
            where: { id },
            data: { status: client_1.PlanPaymentStatus.SUBMITTED, submittedAt: new Date(), utr: dto.utr },
            include: DETAIL_INCLUDE,
        });
        const integrations = await this.appSettingsService.getIntegrations();
        const activeGateway = integrations?.gateway?.routing?.advisorBookingGateway || integrations?.gateway?.activeGateway || 'UPI_DIRECT';
        const isTestPayment = (process.env.NODE_ENV !== 'production' || process.env.ALLOW_TEST_PAYMENTS === 'true') &&
            (activeGateway === 'TEST_MODE' || Boolean(integrations?.gateway?.providers?.testMode?.autoConfirmOnSubmit));
        if (isTestPayment) {
            const actualAdmin = await this.prisma.user.findFirst({ where: { role: { in: [client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN] }, deletedAt: null }, select: { id: true } });
            const adminId = actualAdmin?.id || user.id;
            const mockAdmin = { id: adminId, role: client_1.Role.ADMIN, roles: [client_1.Role.ADMIN] };
            const confirmResult = await this.confirm(mockAdmin, id);
            return {
                ...confirmResult.request,
                isAutoActivated: true,
                newEndDate: confirmResult.newEndDate,
            };
        }
        const admins = await this.prisma.user.findMany({ where: { role: { in: [client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN] }, deletedAt: null }, select: { id: true } });
        await Promise.all(admins.map((admin) => this.notificationsService.create(admin.id, client_1.NotificationType.PAYMENT_DUE, 'Plan payment awaiting verification', `${request.farmer.name} claims ₹${request.amount} was paid for their plan. Please verify and confirm.`, { planPaymentRequestId: id })));
        return updated;
    }
    listPending() {
        return this.prisma.planPaymentRequest.findMany({
            where: { status: client_1.PlanPaymentStatus.SUBMITTED },
            include: DETAIL_INCLUDE,
            orderBy: { submittedAt: 'asc' },
        });
    }
    async confirm(admin, id) {
        const request = await this.prisma.planPaymentRequest.findUnique({ where: { id }, include: DETAIL_INCLUDE });
        if (!request) {
            throw new common_1.NotFoundException('Payment request not found.');
        }
        if (request.status !== client_1.PlanPaymentStatus.SUBMITTED) {
            throw new common_1.BadRequestException('Only submitted payment requests can be confirmed.');
        }
        const { newEndDate } = await this.planRenewalService.grantDaysDirectly(request.farmerId, request.daysGranted);
        const updated = await this.prisma.planPaymentRequest.update({
            where: { id },
            data: { status: client_1.PlanPaymentStatus.CONFIRMED, confirmedAt: new Date(), confirmedById: admin.id },
            include: DETAIL_INCLUDE,
        });
        if (Number(request.amount) > 0) {
            await this.walletService?.processPaidPlanReferralBonus(request.farmerId).catch((err) => this.logger.warn(`Paid plan referral bonus skipped for ${id}: ${err?.message}`));
            await this.referralsService
                ?.creditLifetimeRoyalty(request.farmerId, Number(request.amount), 'SERVICE_HIRE', `SUBPAY-${id}`)
                .catch((err) => this.logger.warn(`Lifetime royalty skipped for SUBPAY-${id}: ${err?.message}`));
        }
        await this.notificationsService.create(request.farmerId, client_1.NotificationType.SYSTEM, 'Payment confirmed', `Your payment of ₹${request.amount} was confirmed. Plan extended to ${newEndDate.toLocaleDateString('en-IN')}.`, { planPaymentRequestId: id });
        return { request: updated, newEndDate };
    }
    async reject(admin, id, dto) {
        const request = await this.prisma.planPaymentRequest.findUnique({ where: { id } });
        if (!request) {
            throw new common_1.NotFoundException('Payment request not found.');
        }
        if (request.status !== client_1.PlanPaymentStatus.SUBMITTED) {
            throw new common_1.BadRequestException('Only submitted payment requests can be rejected.');
        }
        const updated = await this.prisma.planPaymentRequest.update({
            where: { id },
            data: { status: client_1.PlanPaymentStatus.REJECTED, rejectedAt: new Date(), rejectionReason: dto.reason },
            include: DETAIL_INCLUDE,
        });
        await this.notificationsService.create(request.farmerId, client_1.NotificationType.SYSTEM, 'Payment could not be verified', dto.reason ?? 'We could not verify your UPI payment. Please try again or contact support.', { planPaymentRequestId: id });
        return updated;
    }
};
exports.PlanPaymentsService = PlanPaymentsService;
exports.PlanPaymentsService = PlanPaymentsService = PlanPaymentsService_1 = __decorate([
    (0, common_1.Injectable)(),
    __param(5, (0, common_1.Optional)()),
    __param(6, (0, common_1.Optional)()),
    __param(6, (0, common_1.Inject)((0, common_1.forwardRef)(() => wallet_service_1.WalletService))),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        advisor_assignment_service_1.AdvisorAssignmentService,
        plan_renewal_service_1.PlanRenewalService,
        notifications_service_1.NotificationsService,
        app_settings_service_1.AppSettingsService,
        referrals_service_1.ReferralsService,
        wallet_service_1.WalletService])
], PlanPaymentsService);
//# sourceMappingURL=plan-payments.service.js.map