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
const weather_service_1 = require("../weather/weather.service");
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
function getTodayStartIst() {
    const istOffsetMs = 5.5 * 60 * 60 * 1000;
    const nowIst = new Date(Date.now() + istOffsetMs);
    return new Date(Date.UTC(nowIst.getUTCFullYear(), nowIst.getUTCMonth(), nowIst.getUTCDate()) - istOffsetMs);
}
function buildDailyLabourPushCopy(preferredLanguage) {
    const lang = preferredLanguage === 'pa' || preferredLanguage === 'hi' ? preferredLanguage : 'en';
    if (lang === 'pa') {
        return {
            title: '👷 ਸ਼ਾਮ 6 ਵਜੇ ਲੇਬਰ ਐਂਟਰੀ ਰੀਮਾਈਂਡਰ',
            body: 'ਕੀ ਅੱਜ ਖੇਤ ਵਿੱਚ ਲੇਬਰ ਲੱਗੀ ਸੀ? 10 ਸਕਿੰਟਾਂ ਵਿੱਚ ਅੱਜ ਦੀ ਹਾਜ਼ਰੀ ਅਤੇ ਦਿਹਾੜੀ ਦਰਜ ਕਰੋ।',
        };
    }
    if (lang === 'hi') {
        return {
            title: '👷 शाम 6 बजे लेबर एंट्री रिमाइंडर',
            body: 'क्या आज खेत में मजदूर लगे थे? 10 सेकंड में आज की हाजिरी और मजदूरी दर्ज करें।',
        };
    }
    return {
        title: '👷 6:00 PM Labour Entry Reminder',
        body: "Did you have workers on your farm today? Log today's labour attendance & wages in 10 seconds.",
    };
}
function buildCropHazardPushCopy(preferredLanguage, hazard, cropLabel, weather) {
    const lang = preferredLanguage === 'pa' || preferredLanguage === 'hi' ? preferredLanguage : 'en';
    const windKmh = Math.round((weather.windSpeedMs ?? 0) * 3.6);
    const place = weather.locationLabel || 'Your Farm';
    if (lang === 'pa') {
        if (hazard === 'HEAVY_RAIN') {
            return {
                title: `🌧️ ਫਸਲ ਮੌਸਮ ਅਲਰਟ: ${cropLabel}`,
                body: `${place} ਵਿੱਚ ਮੀਂਹ/ਤੂਫ਼ਾਨ (${weather.condition}) ਹੈ। ਸਪਰੇਅ ਰੋਕੋ ਅਤੇ ਖੇਤ ਵਿੱਚ ਪਾਣੀ ਨਿਕਾਸੀ ਚੈੱਕ ਕਰੋ।`,
            };
        }
        if (hazard === 'HIGH_WIND') {
            return {
                title: `💨 ਤੇਜ਼ ਹਵਾ ਅਲਰਟ: ${cropLabel}`,
                body: `${place} ਵਿੱਚ ਹਵਾ ${windKmh} km/h ਚੱਲ ਰਹੀ ਹੈ। ਸਪਰੇਅ ਨਾ ਕਰੋ ਅਤੇ ਨਾਜ਼ੁਕ ਫਸਲਾਂ ਦੀ ਸੰਭਾਲ ਕਰੋ।`,
            };
        }
        if (hazard === 'EXTREME_HEAT') {
            return {
                title: `🔥 ਤੇਜ਼ ਗਰਮੀ ਅਲਰਟ (${weather.temperatureC}°C): ${cropLabel}`,
                body: `${place} ਵਿੱਚ ਤਾਪਮਾਨ ${weather.temperatureC}°C ਹੈ। ਫਸਲ ਨੂੰ ਗਰਮੀ ਤੋਂ ਬਚਾਉਣ ਲਈ ਹਲਕੀ ਸਿੰਚਾਈ ਚੈੱਕ ਕਰੋ।`,
            };
        }
        return {
            title: `❄️ ਠੰਡ / ਪਾਲਾ ਅਲਰਟ (${weather.temperatureC}°C): ${cropLabel}`,
            body: `${place} ਵਿੱਚ ਤਾਪਮਾਨ ${weather.temperatureC}°C ਤੱਕ ਡਿੱਗ ਗਿਆ ਹੈ। ਫਸਲ ਨੂੰ ਪਾਲੇ ਤੋਂ ਬਚਾਉਣ ਲਈ ਸਿੰਚਾਈ ਜਾਂ ਢੱਕਣ ਦਾ ਪ੍ਰਬੰਧ ਕਰੋ।`,
        };
    }
    if (lang === 'hi') {
        if (hazard === 'HEAVY_RAIN') {
            return {
                title: `🌧️ फसल मौसम अलर्ट: ${cropLabel}`,
                body: `${place} में बारिश/तूफान (${weather.condition}) है। स्प्रे रोकें और खेत में जल निकासी की जांच करें।`,
            };
        }
        if (hazard === 'HIGH_WIND') {
            return {
                title: `💨 तेज हवा अलर्ट: ${cropLabel}`,
                body: `${place} में हवा ${windKmh} km/h चल रही है। स्प्रे न करें और नाजुक फसलों की सुरक्षा करें।`,
            };
        }
        if (hazard === 'EXTREME_HEAT') {
            return {
                title: `🔥 भीषण गर्मी अलर्ट (${weather.temperatureC}°C): ${cropLabel}`,
                body: `${place} में तापमान ${weather.temperatureC}°C है। फसल को लू से बचाने के लिए हल्की सिंचाई जांचें।`,
            };
        }
        return {
            title: `❄️ पाला / ठंड अलर्ट (${weather.temperatureC}°C): ${cropLabel}`,
            body: `${place} में तापमान ${weather.temperatureC}°C तक गिर गया है। फसल को पाले से बचाने के लिए सिंचाई या सुरक्षा करें।`,
        };
    }
    if (hazard === 'HEAVY_RAIN') {
        return {
            title: `🌧️ Crop Weather Alert: ${cropLabel}`,
            body: `${place} has ${weather.condition}. Pause spraying and check field drainage to protect your ${cropLabel}.`,
        };
    }
    if (hazard === 'HIGH_WIND') {
        return {
            title: `💨 High Wind Alert: ${cropLabel}`,
            body: `${place} winds reached ${windKmh} km/h. Avoid spraying and protect standing ${cropLabel}.`,
        };
    }
    if (hazard === 'EXTREME_HEAT') {
        return {
            title: `🔥 Heat Stress Alert (${weather.temperatureC}°C): ${cropLabel}`,
            body: `${place} hit ${weather.temperatureC}°C. Check soil moisture & light irrigation to protect ${cropLabel}.`,
        };
    }
    return {
        title: `❄️ Frost / Cold Alert (${weather.temperatureC}°C): ${cropLabel}`,
        body: `${place} dropped to ${weather.temperatureC}°C. Protect ${cropLabel} from frost injury with light irrigation or cover.`,
    };
}
function buildDailyWeatherPushCopy(preferredLanguage, weather, isSpraySafe) {
    const lang = preferredLanguage === 'pa' || preferredLanguage === 'hi' ? preferredLanguage : 'en';
    const temp = `${weather.temperatureC}°C`;
    const windKmh = Math.round((weather.windSpeedMs ?? 0) * 3.6);
    const place = weather.locationLabel || 'Your Farm';
    if (lang === 'pa') {
        return isSpraySafe
            ? {
                title: `☀️ ${temp} · ਅੱਜ ਸਪਰੇਅ ਲਈ ਮੌਸਮ ਵਧੀਆ ਹੈ`,
                body: `${place}: ${weather.condition}, ਹਵਾ ${windKmh} km/h। 24-ਘੰਟੇ ਦਾ ਮੌਸਮ ਦੇਖਣ ਲਈ ਟੈਪ ਕਰੋ।`,
            }
            : {
                title: `⚠️ ${temp} · ਅੱਜ ਸਪਰੇਅ ਤੋਂ ਬਚੋ (${weather.condition})`,
                body: `${place}: ਹਵਾ ${windKmh} km/h। ਅਗਲਾ ਸਹੀ ਸਪਰੇਅ ਸਮਾਂ ਦੇਖਣ ਲਈ ਟੈਪ ਕਰੋ।`,
            };
    }
    if (lang === 'hi') {
        return isSpraySafe
            ? {
                title: `☀️ ${temp} · आज स्प्रे के लिए मौसम सुरक्षित है`,
                body: `${place}: ${weather.condition}, हवा ${windKmh} km/h। 24 घंटे का मौसम देखने के लिए टैप करें।`,
            }
            : {
                title: `⚠️ ${temp} · आज स्प्रे से बचें (${weather.condition})`,
                body: `${place}: हवा ${windKmh} km/h। अगला सही स्प्रे समय देखने के लिए टैप करें।`,
            };
    }
    return isSpraySafe
        ? {
            title: `☀️ ${temp} · Spray Safe Today`,
            body: `${place}: ${weather.condition}, Wind ${windKmh} km/h. Tap to check your 24-hour farm forecast.`,
        }
        : {
            title: `⚠️ ${temp} · Avoid Spray Today (${weather.condition})`,
            body: `${place}: Wind ${windKmh} km/h. Tap to check the next safe spray window.`,
        };
}
let AutomationCronService = AutomationCronService_1 = class AutomationCronService {
    constructor(prisma, notificationsService, kingConnectService, mediaStoreService, walletService, weatherService) {
        this.prisma = prisma;
        this.notificationsService = notificationsService;
        this.kingConnectService = kingConnectService;
        this.mediaStoreService = mediaStoreService;
        this.walletService = walletService;
        this.weatherService = weatherService;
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
    async handleDailySprayReminders() {
        try {
            const todayStartIst = getTodayStartIst();
            const todayEndIst = new Date(todayStartIst.getTime() + 24 * 60 * 60 * 1000);
            const yesterdayStartIst = new Date(todayStartIst.getTime() - 24 * 60 * 60 * 1000);
            const pendingSprays = await this.prisma.spraySchedule.findMany({
                where: {
                    deletedAt: null,
                    status: 'PENDING',
                    scheduledDate: {
                        gte: yesterdayStartIst,
                        lt: todayEndIst,
                    },
                    cropCycle: {
                        deletedAt: null,
                        status: { not: client_1.CropStatus.COMPLETED },
                    },
                },
                include: {
                    cropCycle: {
                        select: {
                            id: true,
                            cropName: true,
                            plot: {
                                select: {
                                    farm: {
                                        select: {
                                            ownerId: true,
                                            owner: {
                                                select: {
                                                    id: true,
                                                    mobile: true,
                                                    notificationsEnabled: true,
                                                },
                                            },
                                        },
                                    },
                                },
                            },
                        },
                    },
                },
                take: 1000,
            });
            let todayCount = 0;
            let delayedCount = 0;
            for (const spray of pendingSprays) {
                try {
                    const owner = spray.cropCycle?.plot?.farm?.owner;
                    if (!owner || !owner.notificationsEnabled || owner.mobile?.includes('_del_')) {
                        continue;
                    }
                    const isToday = spray.scheduledDate >= todayStartIst;
                    const kind = isToday ? 'DAILY_TODAY_SPRAY' : 'DAILY_DELAYED_SPRAY';
                    const alreadySent = await this.prisma.notification.findFirst({
                        where: {
                            userId: owner.id,
                            type: client_1.NotificationType.SPRAY_REMINDER,
                            createdAt: { gte: todayStartIst },
                            AND: [
                                { data: { path: ['kind'], equals: kind } },
                                { data: { path: ['sprayScheduleId'], equals: spray.id } },
                            ],
                        },
                        select: { id: true },
                    });
                    if (alreadySent)
                        continue;
                    const cropName = spray.cropCycle?.cropName || 'your crop';
                    const product = spray.recommendedProduct?.trim() || 'scheduled spray';
                    const title = isToday ? "Today's Spray Reminder" : 'Missed Spray Reminder';
                    const body = isToday
                        ? `${cropName}: ${product} is scheduled for today. Tap to view your spray plan.`
                        : `Yesterday's spray (${product} for ${cropName}) was skipped. You can complete it today.`;
                    await this.notificationsService.create(owner.id, client_1.NotificationType.SPRAY_REMINDER, title, body, {
                        kind,
                        sprayScheduleId: spray.id,
                        cropCycleId: spray.cropCycle.id,
                        route: '/(user)/(tabs)/farm',
                    });
                    if (isToday)
                        todayCount += 1;
                    else
                        delayedCount += 1;
                }
                catch (sprayErr) {
                    this.logger.warn(`[Daily Spray Cron] Skipped spray ${spray.id}: ${sprayErr?.message}`);
                }
            }
            if (todayCount > 0 || delayedCount > 0) {
                this.logger.log(`[Daily Spray Cron] Sent ${todayCount} today reminders and ${delayedCount} missed-spray reminders.`);
            }
        }
        catch (err) {
            this.logger.warn(`[Daily Spray Cron] Failed: ${err?.message}`);
        }
    }
    async handleDailyMorningWeatherPush() {
        if (!this.weatherService)
            return;
        try {
            const todayStartIst = getTodayStartIst();
            const recipients = await this.prisma.user.findMany({
                where: {
                    notificationsEnabled: true,
                    morningWeatherAlertEnabled: true,
                    pushToken: { not: null },
                    role: { in: [client_1.Role.FARMER, client_1.Role.GARDENER, client_1.Role.LABOUR] },
                    NOT: { mobile: { contains: '_del_' } },
                    OR: undefined,
                    gpsLat: { not: null },
                    gpsLng: { not: null },
                },
                select: {
                    id: true,
                    preferredLanguage: true,
                    gpsLat: true,
                    gpsLng: true,
                    gpsLocationName: true,
                    pincode: true,
                    postOffice: true,
                    village: true,
                    district: true,
                    state: true,
                },
                take: 500,
            });
            let sentCount = 0;
            for (const user of recipients) {
                try {
                    const alreadySent = await this.prisma.notification.findFirst({
                        where: {
                            userId: user.id,
                            type: client_1.NotificationType.SYSTEM,
                            createdAt: { gte: todayStartIst },
                            data: { path: ['kind'], equals: 'DAILY_MORNING_WEATHER' },
                        },
                        select: { id: true },
                    });
                    if (alreadySent)
                        continue;
                    const weather = await this.weatherService.getWeatherForUserRecord({
                        gpsLat: user.gpsLat,
                        gpsLng: user.gpsLng,
                        gpsLocationName: user.gpsLocationName,
                    });
                    if (!weather)
                        continue;
                    const isSpraySafe = !weather.isRaining && (weather.windSpeedMs ?? 0) < 5.5 && weather.temperatureC < 38;
                    const { title, body } = buildDailyWeatherPushCopy(user.preferredLanguage, weather, isSpraySafe);
                    await this.notificationsService.create(user.id, client_1.NotificationType.SYSTEM, title, body, {
                        kind: 'DAILY_MORNING_WEATHER',
                        route: '/(user)/(tabs)',
                        isSpraySafe,
                    });
                    sentCount += 1;
                }
                catch (userErr) {
                    this.logger.warn(`[Morning Weather Cron] Skipped user ${user.id}: ${userErr?.message}`);
                }
            }
            if (sentCount > 0) {
                this.logger.log(`[Morning Weather Cron] Dispatched ${sentCount} daily weather notifications.`);
            }
        }
        catch (err) {
            this.logger.warn(`[Morning Weather Cron] Failed: ${err?.message}`);
        }
    }
    async handleDailyLabourEntryAlert() {
        try {
            const todayStartIst = getTodayStartIst();
            const recipients = await this.prisma.user.findMany({
                where: {
                    notificationsEnabled: true,
                    dailyLabourAlertEnabled: true,
                    pushToken: { not: null },
                    role: { in: [client_1.Role.FARMER, client_1.Role.GARDENER, client_1.Role.LABOUR] },
                    NOT: { mobile: { contains: '_del_' } },
                },
                select: { id: true, preferredLanguage: true },
                take: 500,
            });
            let sentCount = 0;
            for (const user of recipients) {
                try {
                    const [alreadySent, workToday, entryToday] = await Promise.all([
                        this.prisma.notification.findFirst({
                            where: {
                                userId: user.id,
                                type: client_1.NotificationType.SYSTEM,
                                createdAt: { gte: todayStartIst },
                                data: { path: ['kind'], equals: 'DAILY_LABOUR_ENTRY' },
                            },
                            select: { id: true },
                        }),
                        this.prisma.labourWorkEntry.findFirst({
                            where: { farmerId: user.id, createdAt: { gte: todayStartIst }, deletedAt: null },
                            select: { id: true },
                        }),
                        this.prisma.labourEntry.findFirst({
                            where: { farm: { ownerId: user.id }, createdAt: { gte: todayStartIst }, deletedAt: null },
                            select: { id: true },
                        }),
                    ]);
                    if (alreadySent || workToday || entryToday)
                        continue;
                    const { title, body } = buildDailyLabourPushCopy(user.preferredLanguage);
                    await this.notificationsService.create(user.id, client_1.NotificationType.SYSTEM, title, body, {
                        kind: 'DAILY_LABOUR_ENTRY',
                        route: '/(user)/(tabs)/records',
                    });
                    sentCount += 1;
                }
                catch (userErr) {
                    this.logger.warn(`[Daily Labour Cron] Skipped user ${user.id}: ${userErr?.message}`);
                }
            }
            if (sentCount > 0) {
                this.logger.log(`[Daily Labour Cron] Dispatched ${sentCount} 6 PM labour reminders.`);
            }
        }
        catch (err) {
            this.logger.warn(`[Daily Labour Cron] Failed: ${err?.message}`);
        }
    }
    async handleCropHarmfulWeatherAlerts() {
        if (!this.weatherService)
            return;
        try {
            const sixHoursAgo = new Date(Date.now() - 6 * HOUR_MS);
            const recipients = await this.prisma.user.findMany({
                where: {
                    notificationsEnabled: true,
                    cropWeatherAlertEnabled: true,
                    pushToken: { not: null },
                    role: { in: [client_1.Role.FARMER, client_1.Role.GARDENER, client_1.Role.LABOUR] },
                    NOT: { mobile: { contains: '_del_' } },
                    OR: undefined,
                    gpsLat: { not: null },
                    gpsLng: { not: null },
                    farms: {
                        some: {
                            deletedAt: null,
                            plots: {
                                some: {
                                    deletedAt: null,
                                    cropCycles: {
                                        some: { deletedAt: null, status: { in: [client_1.CropStatus.PLANNED, client_1.CropStatus.ACTIVE, client_1.CropStatus.HARVESTING] } },
                                    },
                                },
                            },
                        },
                    },
                },
                select: {
                    id: true,
                    preferredLanguage: true,
                    gpsLat: true,
                    gpsLng: true,
                    gpsLocationName: true,
                    pincode: true,
                    postOffice: true,
                    village: true,
                    district: true,
                    state: true,
                    weatherAlertMinTempC: true,
                    weatherAlertMaxTempC: true,
                    farms: {
                        where: { deletedAt: null },
                        select: {
                            plots: {
                                where: { deletedAt: null },
                                select: {
                                    cropCycles: {
                                        where: { deletedAt: null, status: { in: [client_1.CropStatus.PLANNED, client_1.CropStatus.ACTIVE, client_1.CropStatus.HARVESTING] } },
                                        select: { cropName: true },
                                        take: 5,
                                    },
                                },
                            },
                        },
                    },
                },
                take: 400,
            });
            let sentCount = 0;
            for (const user of recipients) {
                try {
                    const cropNames = Array.from(new Set(user.farms
                        .flatMap((f) => f.plots)
                        .flatMap((p) => p.cropCycles)
                        .map((c) => c.cropName?.trim())
                        .filter(Boolean)));
                    if (cropNames.length === 0)
                        continue;
                    const weather = await this.weatherService.getWeatherForUserRecord({
                        gpsLat: user.gpsLat,
                        gpsLng: user.gpsLng,
                        gpsLocationName: user.gpsLocationName,
                    });
                    if (!weather)
                        continue;
                    const maxTemp = user.weatherAlertMaxTempC ?? 40;
                    const minTemp = user.weatherAlertMinTempC ?? 4;
                    const todayPrecip = weather.forecast?.[0]?.precipitationMm ?? 0;
                    let hazard = null;
                    if (weather.isRaining || todayPrecip >= 15 || weather.condition === 'Thunderstorm') {
                        hazard = 'HEAVY_RAIN';
                    }
                    else if ((weather.windSpeedMs ?? 0) >= 7) {
                        hazard = 'HIGH_WIND';
                    }
                    else if (weather.temperatureC >= maxTemp) {
                        hazard = 'EXTREME_HEAT';
                    }
                    else if (weather.temperatureC <= minTemp) {
                        hazard = 'FROST_COLD';
                    }
                    if (!hazard)
                        continue;
                    const recentlySent = await this.prisma.notification.findFirst({
                        where: {
                            userId: user.id,
                            type: client_1.NotificationType.SYSTEM,
                            createdAt: { gte: sixHoursAgo },
                            data: { path: ['hazardKey'], equals: hazard },
                        },
                        select: { id: true },
                    });
                    if (recentlySent)
                        continue;
                    const cropLabel = cropNames.slice(0, 2).join(', ') + (cropNames.length > 2 ? ` +${cropNames.length - 2}` : '');
                    const { title, body } = buildCropHazardPushCopy(user.preferredLanguage, hazard, cropLabel, weather);
                    await this.notificationsService.create(user.id, client_1.NotificationType.SYSTEM, title, body, {
                        kind: 'CROP_HARMFUL_WEATHER',
                        hazardKey: hazard,
                        route: '/(user)/(tabs)',
                    });
                    sentCount += 1;
                }
                catch (userErr) {
                    this.logger.warn(`[Crop Weather Cron] Skipped user ${user.id}: ${userErr?.message}`);
                }
            }
            if (sentCount > 0) {
                this.logger.log(`[Crop Weather Cron] Dispatched ${sentCount} crop harmful-weather alerts.`);
            }
        }
        catch (err) {
            this.logger.warn(`[Crop Weather Cron] Failed: ${err?.message}`);
        }
    }
    async dispatchWorkerMorningBalanceReminders() {
        const todayStartIst = getTodayStartIst();
        const workers = await this.prisma.labourWorker.findMany({
            where: {
                deletedAt: null,
                userId: { not: null },
                user: { notificationsEnabled: true, NOT: { mobile: { contains: '_del_' } } },
            },
            select: {
                id: true,
                userId: true,
                farmer: { select: { name: true } },
                workEntries: { where: { deletedAt: null }, select: { totalAmount: true } },
                payments: { where: { deletedAt: null }, select: { amount: true } },
            },
            take: 500,
        });
        for (const w of workers) {
            if (!w.userId)
                continue;
            const earned = w.workEntries.reduce((s, e) => s + Number(e.totalAmount || 0), 0);
            const paid = w.payments.reduce((s, p) => s + Number(p.amount || 0), 0);
            const net = earned - paid;
            if (net === 0)
                continue;
            const isReceivable = net > 0;
            const kind = isReceivable ? 'WORKER_RECEIVABLE_MORNING' : 'WORKER_PAYABLE_MORNING';
            const alreadySent = await this.prisma.notification.findFirst({
                where: {
                    userId: w.userId,
                    type: client_1.NotificationType.SYSTEM,
                    createdAt: { gte: todayStartIst },
                    data: { path: ['kind'], equals: kind },
                },
                select: { id: true },
            });
            if (alreadySent)
                continue;
            const farmerName = w.farmer?.name || 'Farmer';
            const amount = Math.round(Math.abs(net));
            const title = isReceivable ? 'Pending Payment Reminder' : 'Advance Balance Reminder';
            const body = isReceivable
                ? `You have ₹${amount.toLocaleString('en-IN')} pending to receive from ${farmerName}.`
                : `You have ₹${amount.toLocaleString('en-IN')} advance balance to settle with ${farmerName}.`;
            await this.notificationsService.create(w.userId, client_1.NotificationType.SYSTEM, title, body, {
                kind,
                workerId: w.id,
                route: '/(user)/(tabs)',
            });
        }
    }
    async handleWorkerMorningBalanceReminder() {
        try {
            await this.dispatchWorkerMorningBalanceReminders();
        }
        catch (err) {
            this.logger.warn(`[Worker Morning Cron] Failed: ${err?.message}`);
        }
    }
    async handleMaturedOrderReferralBonuses() {
        if (!this.walletService)
            return;
        try {
            await this.walletService.processAllMaturedOrderReferralBonuses();
        }
        catch (err) {
            this.logger.warn(`[Order Referral Cron] Failed: ${err?.message}`);
        }
    }
    async handleExpiringWalletPointsWarning() {
        if (!this.walletService || !this.notificationsService)
            return;
        try {
            const candidates = await this.walletService.getUsersWithExpiringBonusPoints(7);
            const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
            for (const item of candidates) {
                const alreadyWarned = await this.prisma.notification.findFirst({
                    where: {
                        userId: item.userId,
                        createdAt: { gte: sevenDaysAgo },
                        title: { contains: 'Points' },
                        body: { contains: '7' },
                    },
                    select: { id: true },
                });
                if (alreadyWarned)
                    continue;
                const lang = item.preferredLanguage === 'pa' || item.preferredLanguage === 'hi' ? item.preferredLanguage : 'en';
                const copy = lang === 'pa'
                    ? {
                        title: '⏳ ਵਾਲਿਟ ਪੁਆਇੰਟ Expire ਚੇਤਾਵਨੀ',
                        body: `ਤੁਹਾਡੇ ${item.expiringPoints} ਵਾਲਿਟ ਪੁਆਇੰਟ (₹${item.expiringPoints}) 7 ਦਿਨਾਂ ਵਿੱਚ ਖਤਮ ਹੋ ਜਾਣਗੇ — ਪਲਾਨ ਜਾਂ ਐਗਰੀ ਸਟੋਰ 'ਤੇ ਵਰਤੋ।`,
                    }
                    : lang === 'hi'
                        ? {
                            title: '⏳ वॉलेट पॉइंट्स एक्सपायरी अलर्ट',
                            body: `आपके ${item.expiringPoints} वॉलेट पॉइंट्स (₹${item.expiringPoints}) 7 दिनों में समाप्त हो जाएंगे — प्लान या एग्री स्टोर पर उपयोग करें।`,
                        }
                        : {
                            title: '⏳ Wallet Points Expiring in 7 Days',
                            body: `Your ${item.expiringPoints} Wallet Points (₹${item.expiringPoints}) expire in 7 days — redeem them on a Paid Plan or AgriStore order.`,
                        };
                await this.notificationsService.create(item.userId, client_1.NotificationType.SYSTEM, copy.title, copy.body, {
                    kind: 'EXPIRING_POINTS_7D',
                    route: '/wallet',
                });
            }
        }
        catch (err) {
            this.logger.warn(`[Expiring Points Cron] Failed: ${err?.message}`);
        }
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
__decorate([
    (0, schedule_1.Cron)('0 6 * * *', { timeZone: 'Asia/Kolkata' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AutomationCronService.prototype, "handleDailySprayReminders", null);
__decorate([
    (0, schedule_1.Cron)('30 7 * * *', { timeZone: 'Asia/Kolkata' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AutomationCronService.prototype, "handleDailyMorningWeatherPush", null);
__decorate([
    (0, schedule_1.Cron)('0 18 * * *', { timeZone: 'Asia/Kolkata' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AutomationCronService.prototype, "handleDailyLabourEntryAlert", null);
__decorate([
    (0, schedule_1.Cron)('0 7-20 * * *', { timeZone: 'Asia/Kolkata' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AutomationCronService.prototype, "handleCropHarmfulWeatherAlerts", null);
__decorate([
    (0, schedule_1.Cron)('30 8 * * *', { timeZone: 'Asia/Kolkata' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AutomationCronService.prototype, "handleWorkerMorningBalanceReminder", null);
__decorate([
    (0, schedule_1.Cron)(schedule_1.CronExpression.EVERY_6_HOURS),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AutomationCronService.prototype, "handleMaturedOrderReferralBonuses", null);
__decorate([
    (0, schedule_1.Cron)('0 10 * * *', { timeZone: 'Asia/Kolkata' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AutomationCronService.prototype, "handleExpiringWalletPointsWarning", null);
exports.AutomationCronService = AutomationCronService = AutomationCronService_1 = __decorate([
    (0, common_1.Injectable)(),
    __param(2, (0, common_1.Optional)()),
    __param(3, (0, common_1.Optional)()),
    __param(4, (0, common_1.Optional)()),
    __param(5, (0, common_1.Optional)()),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        notifications_service_1.NotificationsService,
        king_connect_service_1.KingConnectService,
        media_store_service_1.MediaStoreService,
        wallet_service_1.WalletService,
        weather_service_1.WeatherService])
], AutomationCronService);
//# sourceMappingURL=automation-cron.service.js.map