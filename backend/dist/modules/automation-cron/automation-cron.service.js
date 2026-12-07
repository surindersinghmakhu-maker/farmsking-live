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
var AutomationCronService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.AutomationCronService = void 0;
const common_1 = require("@nestjs/common");
const schedule_1 = require("@nestjs/schedule");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const notifications_service_1 = require("../notifications/notifications.service");
const king_connect_service_1 = require("../king-connect/king-connect.service");
const media_store_service_1 = require("../media-store/media-store.service");
const wallet_service_1 = require("../wallet/wallet.service");
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
let AutomationCronService = AutomationCronService_1 = class AutomationCronService {
    constructor(prisma, notificationsService, kingConnectService, mediaStoreService, walletService) {
        this.prisma = prisma;
        this.notificationsService = notificationsService;
        this.kingConnectService = kingConnectService;
        this.mediaStoreService = mediaStoreService;
        this.walletService = walletService;
        this.logger = new common_1.Logger(AutomationCronService_1.name);
    }
    async handlePlanExpiryAndWarnings() {
        try {
            const settings = await this.prisma.appSetting.findUnique({ where: { id: 'default' } });
            const warningDays = Number(settings?.farmerPlanExpiryWarningDays ?? 7);
            const now = new Date();
            const warningHorizon = new Date(now.getTime() + warningDays * DAY_MS);
            const dedupeWindow = new Date(now.getTime() - DAY_MS);
            const lapsedFarmerPlans = await this.prisma.farmerPlan.findMany({
                where: {
                    plan: { not: client_1.FarmerSubscriptionPlan.FREE },
                    endDate: { not: null, lt: now },
                    expiredAt: null,
                },
                select: { id: true, farmerId: true, plan: true, endDate: true },
                take: 200,
            });
            for (const fp of lapsedFarmerPlans) {
                await this.prisma.farmerPlan.update({
                    where: { id: fp.id },
                    data: { expiredAt: fp.endDate || now },
                });
                await this.notificationsService
                    .create(fp.farmerId, client_1.NotificationType.PAYMENT_DUE, `Plan Expired: ${fp.plan}`, `Your ${fp.plan} plan expired on ${fp.endDate?.toLocaleDateString('en-IN')}. Renew within 2 days to keep continuous benefits.`, { farmerPlanId: fp.id, plan: fp.plan })
                    .catch(() => null);
            }
            await this.prisma.farmerPlanHistory.updateMany({
                where: {
                    status: client_1.FarmerPlanRecordStatus.ACTIVE,
                    endDate: { not: null, lt: now },
                },
                data: { status: client_1.FarmerPlanRecordStatus.EXPIRED },
            });
            const lapsedGardenerPlans = await this.prisma.gardenerPlan.findMany({
                where: {
                    plan: { not: client_1.GardenerSubscriptionPlan.FREE },
                    endDate: { not: null, lt: now },
                    expiredAt: null,
                },
                select: { id: true, gardenerId: true, plan: true, endDate: true },
                take: 200,
            });
            for (const gp of lapsedGardenerPlans) {
                await this.prisma.gardenerPlan.update({
                    where: { id: gp.id },
                    data: { expiredAt: gp.endDate || now },
                });
                await this.notificationsService
                    .create(gp.gardenerId, client_1.NotificationType.PAYMENT_DUE, `Garden Plan Expired: ${gp.plan}`, `Your Garden ${gp.plan} plan expired. Renew now to retain premium garden care access.`, { gardenerPlanId: gp.id, plan: gp.plan })
                    .catch(() => null);
            }
            const expiringFarmerPlans = await this.prisma.farmerPlan.findMany({
                where: {
                    plan: { not: client_1.FarmerSubscriptionPlan.FREE },
                    endDate: { gt: now, lte: warningHorizon },
                },
                select: { id: true, farmerId: true, plan: true, endDate: true },
                take: 200,
            });
            for (const fp of expiringFarmerPlans) {
                if (!fp.endDate)
                    continue;
                const recent = await this.prisma.notification.findFirst({
                    where: {
                        userId: fp.farmerId,
                        type: client_1.NotificationType.PAYMENT_DUE,
                        title: { startsWith: 'Plan Renewal Reminder:' },
                        createdAt: { gte: dedupeWindow },
                    },
                    select: { id: true },
                });
                if (recent)
                    continue;
                const daysLeft = Math.max(1, Math.ceil((fp.endDate.getTime() - now.getTime()) / DAY_MS));
                await this.notificationsService
                    .create(fp.farmerId, client_1.NotificationType.PAYMENT_DUE, `Plan Renewal Reminder: ${daysLeft} day(s) left`, `Your ${fp.plan} plan expires in ${daysLeft} day(s) (${fp.endDate.toLocaleDateString('en-IN')}). Renew early to avoid interruption.`, { farmerPlanId: fp.id, plan: fp.plan, daysLeft })
                    .catch(() => null);
            }
        }
        catch (err) {
            this.logger.warn(`[PlanExpiry Cron] Failed: ${err?.message}`);
        }
    }
    async handleDoctorSlaOverdue() {
        try {
            const settings = await this.prisma.appSetting.findUnique({ where: { id: 'default' } });
            const slaHours = Number(settings?.doctorResponseSlaHours ?? 12);
            const now = new Date();
            const slaCutoff = new Date(now.getTime() - slaHours * HOUR_MS);
            const alertDedupeWindow = new Date(now.getTime() - 12 * HOUR_MS);
            const overdueCrops = await this.prisma.cropCycle.findMany({
                where: {
                    deletedAt: null,
                    advisorReviewStatus: client_1.CropAdvisorReviewStatus.PENDING,
                    assignedAdvisorId: { not: null },
                    submittedToAdvisorAt: { lt: slaCutoff },
                },
                select: {
                    id: true,
                    cropName: true,
                    assignedAdvisorId: true,
                    submittedToAdvisorAt: true,
                    plot: { select: { farm: { select: { owner: { select: { name: true } } } } } },
                },
                take: 100,
            });
            if (overdueCrops.length === 0)
                return;
            const admins = await this.prisma.user.findMany({
                where: { role: { in: [client_1.Role.SUPER_ADMIN, client_1.Role.ADMIN] }, deletedAt: null },
                select: { id: true },
            });
            for (const crop of overdueCrops) {
                if (!crop.assignedAdvisorId)
                    continue;
                const recentAlert = await this.prisma.notification.findFirst({
                    where: {
                        userId: crop.assignedAdvisorId,
                        type: client_1.NotificationType.SYSTEM,
                        title: { contains: `SLA Alert: ${crop.cropName}` },
                        createdAt: { gte: alertDedupeWindow },
                    },
                    select: { id: true },
                });
                if (recentAlert)
                    continue;
                const hoursPending = crop.submittedToAdvisorAt
                    ? Math.round((now.getTime() - crop.submittedToAdvisorAt.getTime()) / HOUR_MS)
                    : slaHours;
                await this.notificationsService
                    .create(crop.assignedAdvisorId, client_1.NotificationType.SYSTEM, `SLA Alert: ${crop.cropName} awaiting review (${hoursPending}h)`, `Crop "${crop.cropName}" has been pending for ${hoursPending}h (SLA limit: ${slaHours}h). Please accept and prescribe the 1st dose urgently.`, { cropCycleId: crop.id })
                    .catch(() => null);
                for (const admin of admins) {
                    await this.notificationsService
                        .create(admin.id, client_1.NotificationType.SYSTEM, `Doctor SLA Breached (${hoursPending}h): ${crop.cropName}`, `Farmer ${crop.plot?.farm?.owner?.name || 'Farmer'} crop "${crop.cropName}" has exceeded the ${slaHours}h Doctor SLA. Review or reassign if needed.`, { cropCycleId: crop.id, advisorId: crop.assignedAdvisorId })
                        .catch(() => null);
                }
            }
        }
        catch (err) {
            this.logger.warn(`[DoctorSLA Cron] Failed: ${err?.message}`);
        }
    }
    async handlePayoutHoldRelease() {
        try {
            const settings = await this.prisma.appSetting.findUnique({ where: { id: 'default' } });
            const holdDays = Number(settings?.doctorPayoutHoldDays ?? 3);
            const now = new Date();
            const holdCutoff = new Date(now.getTime() - holdDays * DAY_MS);
            if (this.walletService) {
                const heldAcceptedCrops = await this.prisma.cropCycle.findMany({
                    where: {
                        deletedAt: null,
                        advisorReviewStatus: client_1.CropAdvisorReviewStatus.ACCEPTED,
                        advisorAcceptedAt: { lte: holdCutoff },
                        notes: { contains: '[ESCROW_PAYOUT:' },
                    },
                    select: {
                        id: true,
                        cropName: true,
                        notes: true,
                        plot: { select: { farm: { select: { owner: { select: { name: true } } } } } },
                    },
                    take: 50,
                });
                for (const crop of heldAcceptedCrops) {
                    const match = crop.notes?.match(/\[ESCROW_PAYOUT:([^\|\]]+)(?:\|([0-9.]+))?\]/);
                    const requestId = match?.[1]?.trim();
                    const cleanedNotes = (crop.notes || '').replace(/\[ESCROW_PAYOUT:[^\]]+\]/g, '').trim() || null;
                    if (!requestId)
                        continue;
                    const alreadyCredited = await this.prisma.walletTransaction.findFirst({
                        where: { reason: { contains: `(PaymentRef: ${requestId})` } },
                        select: { id: true },
                    });
                    if (!alreadyCredited) {
                        const req = await this.prisma.farmerPlanPaymentRequest.findUnique({ where: { id: requestId } });
                        const docFeeFromReq = req?.utr?.match(/\[DOC_FEE:([0-9.]+)\]/)?.[1];
                        const doctorFee = match?.[2]
                            ? Number(match[2])
                            : docFeeFromReq
                                ? Number(docFeeFromReq)
                                : Number(req?.amount || 0);
                        if (req && doctorFee > 0) {
                            const adminFeePct = Number(settings?.advisorAdminFeePercent ?? 10);
                            const adminFee = Math.round(doctorFee * (adminFeePct / 100));
                            const netPayout = Math.max(0, doctorFee - adminFee);
                            const farmerName = crop.plot?.farm?.owner?.name || 'Farmer';
                            const recipientId = req.selectedDoctorId || req.selectedAdvisorId;
                            if (req.selectedDoctorId && req.selectedAdvisorId && netPayout > 0) {
                                const advCut = Math.round(netPayout * 0.5);
                                const docCut = netPayout - advCut;
                                await this.walletService.credit(req.selectedAdvisorId, advCut, `Advisor share after ${holdDays}d hold for "${crop.cropName}" (Net: ₹${advCut}, Doctor Fee: ₹${doctorFee}, Admin Fee: ${adminFeePct}%) for ${req.targetPlan} plan by ${farmerName} (PaymentRef: ${requestId})`, { relatedUserId: req.farmerId });
                                await this.walletService.credit(req.selectedDoctorId, docCut, `Doctor share after ${holdDays}d hold for "${crop.cropName}" (Net: ₹${docCut}, Doctor Fee: ₹${doctorFee}, Admin Fee: ${adminFeePct}%) for ${req.targetPlan} plan by ${farmerName} (PaymentRef: ${requestId})`, { relatedUserId: req.farmerId });
                            }
                            else if (recipientId && netPayout > 0) {
                                await this.walletService.credit(recipientId, netPayout, `Crop Doctor payout released after ${holdDays}d hold for "${crop.cropName}" (Net: ₹${netPayout}, Doctor Fee: ₹${doctorFee}, Admin Fee: ${adminFeePct}%) for ${req.targetPlan} plan by ${farmerName} (PaymentRef: ${requestId})`, { relatedUserId: req.farmerId });
                            }
                        }
                    }
                    await this.prisma.cropCycle.update({
                        where: { id: crop.id },
                        data: { notes: cleanedNotes },
                    });
                }
            }
            const eligiblePayouts = await this.prisma.sellerPayout.findMany({
                where: {
                    status: client_1.SellerPayoutStatus.PENDING,
                    createdAt: { lte: holdCutoff },
                },
                include: {
                    orderItems: {
                        select: {
                            id: true,
                            order: {
                                select: {
                                    subOrders: {
                                        where: {},
                                        select: { sellerStoreId: true, orderStatus: true },
                                    },
                                },
                            },
                        },
                    },
                },
                take: 100,
            });
            for (const payout of eligiblePayouts) {
                if (payout.orderItems.length === 0)
                    continue;
                const storeSubOrders = payout.orderItems.flatMap((item) => (item.order?.subOrders || []).filter((so) => so.sellerStoreId === payout.sellerStoreId));
                if (storeSubOrders.length === 0)
                    continue;
                const hasPendingOrUndelivered = storeSubOrders.some((so) => so.orderStatus !== 'DELIVERED');
                if (hasPendingOrUndelivered)
                    continue;
                await this.prisma.sellerPayout.update({
                    where: { id: payout.id },
                    data: { status: client_1.SellerPayoutStatus.PROCESSING },
                });
            }
            const overdueInstallments = await this.prisma.cropCycleInstallment.count({
                where: {
                    status: client_1.PlanPaymentStatus.SUBMITTED,
                    updatedAt: { lte: holdCutoff },
                },
            });
            if (overdueInstallments > 0) {
                this.logger.log(`[PayoutHold Cron] ${overdueInstallments} submitted crop installment(s) exceed ${holdDays}d hold window.`);
            }
        }
        catch (err) {
            this.logger.warn(`[PayoutHold Cron] Failed: ${err?.message}`);
        }
    }
    async handleKingConnectExpiry() {
        if (!this.kingConnectService)
            return;
        try {
            const res = await this.kingConnectService.expireStaleRequests();
            if (res.syncs + res.demands + res.payments > 0) {
                this.logger.log(`[KingConnect Cron] Expired requests: ${JSON.stringify(res)}`);
            }
        }
        catch (err) {
            this.logger.warn(`[KingConnect Cron] Failed: ${err?.message}`);
        }
    }
    async handleMediaStoreCleanup() {
        if (!this.mediaStoreService)
            return;
        await this.mediaStoreService.cleanupExpiredMedia();
    }
};
exports.AutomationCronService = AutomationCronService;
__decorate([
    (0, schedule_1.Cron)(schedule_1.CronExpression.EVERY_HOUR),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AutomationCronService.prototype, "handlePlanExpiryAndWarnings", null);
__decorate([
    (0, schedule_1.Cron)(schedule_1.CronExpression.EVERY_30_MINUTES),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AutomationCronService.prototype, "handleDoctorSlaOverdue", null);
__decorate([
    (0, schedule_1.Cron)(schedule_1.CronExpression.EVERY_HOUR),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AutomationCronService.prototype, "handlePayoutHoldRelease", null);
__decorate([
    (0, schedule_1.Cron)(schedule_1.CronExpression.EVERY_HOUR),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AutomationCronService.prototype, "handleKingConnectExpiry", null);
__decorate([
    (0, schedule_1.Cron)(schedule_1.CronExpression.EVERY_DAY_AT_3AM),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AutomationCronService.prototype, "handleMediaStoreCleanup", null);
exports.AutomationCronService = AutomationCronService = AutomationCronService_1 = __decorate([
    (0, common_1.Injectable)(),
    __param(2, (0, common_1.Optional)()),
    __param(3, (0, common_1.Optional)()),
    __param(4, (0, common_1.Optional)()),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        notifications_service_1.NotificationsService,
        king_connect_service_1.KingConnectService,
        media_store_service_1.MediaStoreService,
        wallet_service_1.WalletService])
], AutomationCronService);
//# sourceMappingURL=automation-cron.service.js.map