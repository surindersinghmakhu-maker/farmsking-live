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
var FarmerPlanPaymentsService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.FarmerPlanPaymentsService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const advisor_assignment_service_1 = require("../advisor-assignment/advisor-assignment.service");
const notifications_service_1 = require("../notifications/notifications.service");
const app_settings_service_1 = require("../app-settings/app-settings.service");
const farmer_plans_service_1 = require("../farmer-plans/farmer-plans.service");
const auth_user_util_1 = require("../../common/utils/auth-user.util");
const upi_util_1 = require("../../common/utils/upi.util");
const wallet_service_1 = require("../wallet/wallet.service");
const referrals_service_1 = require("../referrals/referrals.service");
const cashfree_service_1 = require("../cashfree/cashfree.service");
const razorpay_service_1 = require("../razorpay/razorpay.service");
const phonepe_service_1 = require("../phonepe/phonepe.service");
const DAY_MS = 24 * 60 * 60 * 1000;
const DETAIL_INCLUDE = {
    farmer: { select: { id: true, name: true, mobile: true, kingId: true } },
};
let FarmerPlanPaymentsService = FarmerPlanPaymentsService_1 = class FarmerPlanPaymentsService {
    constructor(prisma, advisorAssignmentService, notificationsService, appSettingsService, farmerPlansService, walletService, cashfreeService, razorpayService, phonePeService, referralsService) {
        this.prisma = prisma;
        this.advisorAssignmentService = advisorAssignmentService;
        this.notificationsService = notificationsService;
        this.appSettingsService = appSettingsService;
        this.farmerPlansService = farmerPlansService;
        this.walletService = walletService;
        this.cashfreeService = cashfreeService;
        this.razorpayService = razorpayService;
        this.phonePeService = phonePeService;
        this.referralsService = referralsService;
        this.logger = new common_1.Logger(FarmerPlanPaymentsService_1.name);
    }
    resolveMonthlyTierMeta(doctor, docSettings, tierNum = 1) {
        const parseFee = (val) => {
            if (val === null || val === undefined || val === '')
                return 0;
            const num = Number(val);
            return Number.isFinite(num) && num >= 0 ? num : 0;
        };
        const p1Fee = parseFee(docSettings.monthlyPlan1Fee) ||
            parseFee(docSettings.monthlyFee) ||
            parseFee(doctor.feeVipMonthly) ||
            parseFee(doctor.monthlyFee);
        const p2Fee = parseFee(docSettings.monthlyPlan2Fee);
        const p3Fee = parseFee(docSettings.monthlyPlan3Fee);
        const fallbackAny = p1Fee || p2Fee || p3Fee || parseFee(doctor.feeAdditionalCropMonthly) || 299;
        if (tierNum === 3) {
            return {
                tier: 3,
                fee: p3Fee || p2Fee || fallbackAny,
                cropsLimit: Number(docSettings.monthlyPlan3CropsLimit ?? 10),
            };
        }
        if (tierNum === 2) {
            return {
                tier: 2,
                fee: p2Fee || fallbackAny,
                cropsLimit: Number(docSettings.monthlyPlan2CropsLimit ?? 5),
            };
        }
        return {
            tier: 1,
            fee: p1Fee || fallbackAny,
            cropsLimit: Number(docSettings.monthlyPlan1CropsLimit ?? doctor.monthlyIncludedCrops ?? 3),
        };
    }
    async getCropCareUpgradeQuote(farmerId, doctorId, monthlyPlanTier = 1, billingPeriodDays = 30) {
        if (!doctorId) {
            throw new common_1.BadRequestException('doctorId is required.');
        }
        const doctor = await this.prisma.user.findFirst({
            where: { id: doctorId, deletedAt: null },
            select: {
                id: true,
                feeVipMonthly: true,
                feeAdditionalCropMonthly: true,
                monthlyIncludedCrops: true,
            },
        });
        if (!doctor) {
            throw new common_1.NotFoundException('Selected Crop Doctor was not found.');
        }
        const appSettings = await this.appSettingsService.get();
        const docSettings = appSettings?.featureFlags?.doctorSettings?.[doctor.id] || {};
        const targetMeta = this.resolveMonthlyTierMeta(doctor, docSettings, monthlyPlanTier);
        const monthsMultiplier = Math.max(1, Math.round((billingPeriodDays || 30) / 30));
        const targetTierFee = targetMeta.fee * monthsMultiplier;
        const now = new Date();
        const activeSub = await this.prisma.advisorSubscription.findFirst({
            where: {
                farmerId,
                status: 'ACTIVE',
                endDate: { gt: now },
                advisorAssignment: { advisorId: doctor.id },
            },
            orderBy: { endDate: 'desc' },
            select: { id: true, startDate: true, endDate: true, notes: true },
        });
        let isUpgrade = false;
        let daysRemaining = 0;
        let currentTier = 0;
        let currentCropsLimit = 0;
        let currentTierFee = 0;
        let unusedCredit = 0;
        if (activeSub?.endDate && activeSub.endDate > now) {
            const match = activeSub.notes?.match(/\[(?:MONTHLY|UPGRADE)_TIER:(\d+)\|CROPS:(\d+)(?:\|FEE:([\d.]+))?\]/);
            currentTier = match ? Number(match[1]) : 1;
            const currentMeta = this.resolveMonthlyTierMeta(doctor, docSettings, currentTier);
            currentCropsLimit = match ? Number(match[2]) : currentMeta.cropsLimit;
            currentTierFee = match?.[3] ? Number(match[3]) : currentMeta.fee;
            if (targetMeta.cropsLimit > currentCropsLimit || targetMeta.tier > currentTier) {
                isUpgrade = true;
                daysRemaining = Math.max(0, Math.ceil((activeSub.endDate.getTime() - now.getTime()) / DAY_MS));
                const startMs = activeSub.startDate ? activeSub.startDate.getTime() : now.getTime() - 30 * DAY_MS;
                const totalDays = Math.max(1, Math.round((activeSub.endDate.getTime() - startMs) / DAY_MS));
                const rawCredit = currentMeta.fee > 0 ? (daysRemaining / 30) * currentMeta.fee : (daysRemaining / totalDays) * currentTierFee;
                unusedCredit = Math.round(Math.min(rawCredit, targetTierFee) * 100) / 100;
            }
        }
        const netAdvisorFee = Math.max(0, Math.round((targetTierFee - unusedCredit) * 100) / 100);
        const platformFeePct = Number(appSettings?.advisorPlatformFeePercent ?? 10);
        const platformFee = netAdvisorFee > 0 ? Math.max(1, Math.round((netAdvisorFee * platformFeePct) / 100)) : 0;
        const taxableBase = netAdvisorFee + platformFee;
        const gstTax = netAdvisorFee > 0 ? Math.max(1, Math.round((taxableBase * 18) / 100)) : 0;
        const totalPayable = taxableBase + gstTax;
        return {
            isUpgrade,
            currentTier,
            currentCropsLimit,
            currentTierFee,
            daysRemaining,
            targetTier: targetMeta.tier,
            targetCropsLimit: targetMeta.cropsLimit,
            targetTierFee,
            unusedCredit,
            netAdvisorFee,
            platformFee,
            gstTax,
            totalPayable,
            billingPeriodDays: monthsMultiplier * 30,
        };
    }
    async initiate(user, dto, farmerId) {
        const targetFarmerId = farmerId ?? user.id;
        if (!targetFarmerId) {
            throw new common_1.BadRequestException('A farmer must be specified to start a payment.');
        }
        if ((0, auth_user_util_1.hasActiveRole)(user, client_1.Role.ADVISOR) && targetFarmerId !== user.id) {
            await this.advisorAssignmentService.assertAdvisorAssignedToFarmerAnyExpiry(user.id, targetFarmerId);
        }
        const farmer = await this.prisma.user.findFirst({ where: { id: targetFarmerId, deletedAt: null } });
        if (!farmer) {
            throw new common_1.NotFoundException('Farmer account not found. Please log in again.');
        }
        const effective = await this.farmerPlansService.getEffectivePlan(targetFarmerId);
        const now = new Date();
        const currentPlanType = effective.plan ?? client_1.FarmerSubscriptionPlan.FREE;
        const currentRank = farmer_plans_service_1.PLAN_RANK[currentPlanType] ?? 0;
        const targetRank = farmer_plans_service_1.PLAN_RANK[dto.targetPlan] ?? 0;
        const isCurrentActive = currentPlanType !== client_1.FarmerSubscriptionPlan.FREE && !!effective.endDate && effective.endDate > now;
        const isAdvisorBooking = Boolean(dto.selectedDoctorId ||
            dto.selectedAdvisorId ||
            dto.doctorKingId ||
            dto.advisorKingId ||
            dto.targetPlan === client_1.FarmerSubscriptionPlan.GOLD ||
            dto.targetPlan === client_1.FarmerSubscriptionPlan.ROYAL);
        const requestedDays = !isAdvisorBooking ? 365 : (dto.billingPeriodDays ? Number(dto.billingPeriodDays) : undefined);
        let pricing = requestedDays
            ? await this.prisma.farmerPlanPricing.findFirst({
                where: { plan: dto.targetPlan, billingPeriodDays: requestedDays },
            })
            : null;
        if (!pricing) {
            pricing = await this.prisma.farmerPlanPricing.findFirst({
                where: { plan: dto.targetPlan },
                orderBy: { billingPeriodDays: 'desc' },
            });
        }
        const appSettings = await this.appSettingsService.get();
        const daysGranted = !isAdvisorBooking
            ? (Number(dto.billingPeriodDays) >= 1095 ? 1095 : 365)
            : (dto.billingPeriodDays ?? pricing?.billingPeriodDays ?? 365);
        let baseAmount = 0;
        let feeBreakdown = null;
        const explicitDoctorOrAdvisorId = dto.selectedDoctorId || dto.selectedAdvisorId || undefined;
        let monthlyUpgradeMetaTag = '';
        if (explicitDoctorOrAdvisorId) {
            const doctor = await this.prisma.user.findFirst({
                where: { id: explicitDoctorOrAdvisorId, deletedAt: null },
                select: {
                    id: true,
                    feePerConsultation: true,
                    feePerCropSeason: true,
                    feeVipMonthly: true,
                    feeAdditionalCropMonthly: true,
                    monthlyIncludedCrops: true,
                    doctorConsultationFee: true,
                },
            });
            if (!doctor) {
                throw new common_1.NotFoundException('Selected Crop Doctor/Advisor was not found.');
            }
            const inferredModel = dto.hiringModel ||
                (daysGranted <= 1
                    ? 'PAY_PER_CONSULTATION'
                    : daysGranted <= 31
                        ? 'MONTHLY_SUBSCRIPTION'
                        : 'PER_CROP');
            const parseStrictFee = (val) => {
                if (val === null || val === undefined || val === '')
                    return 0;
                const n = Number(val);
                return Number.isFinite(n) && n > 0 ? n : 0;
            };
            let advisorFee = 0;
            if (inferredModel === 'INCLUDED_FREE') {
                const [activeAssign, activeSub] = await Promise.all([
                    this.prisma.advisorAssignment.findFirst({
                        where: { farmerId: targetFarmerId, advisorId: doctor.id, status: 'ACTIVE', deletedAt: null },
                        select: { id: true },
                    }),
                    this.prisma.advisorSubscription.findFirst({
                        where: {
                            farmerId: targetFarmerId,
                            status: 'ACTIVE',
                            endDate: { gt: new Date() },
                            advisorAssignment: { advisorId: doctor.id },
                        },
                        select: { notes: true },
                    }),
                ]);
                const tierCropsMatch = activeSub?.notes?.match(/\[(?:MONTHLY|UPGRADE)_TIER:\d+\|CROPS:(\d+)/);
                const includedCap = tierCropsMatch ? Number(tierCropsMatch[1]) : Number(doctor.monthlyIncludedCrops ?? 3);
                const activeUnderDoc = await this.prisma.cropCycle.count({
                    where: {
                        deletedAt: null,
                        assignedAdvisorId: doctor.id,
                        advisorReviewStatus: { in: [client_1.CropAdvisorReviewStatus.PENDING, client_1.CropAdvisorReviewStatus.ACCEPTED] },
                        status: { notIn: ['COMPLETED', 'DEACTIVE', 'FAILED'] },
                        stage: { not: 'COMPLETED' },
                        hiringModel: 'MONTHLY_SUBSCRIPTION',
                        plot: { farm: { ownerId: targetFarmerId, deletedAt: null } },
                    },
                });
                if (activeAssign && activeUnderDoc < includedCap) {
                    advisorFee = 0;
                }
                else {
                    advisorFee = parseStrictFee(doctor.feeAdditionalCropMonthly);
                    if (advisorFee <= 0) {
                        throw new common_1.BadRequestException('Selected doctor has not configured an additional crop monthly fee.');
                    }
                }
            }
            else if (inferredModel === 'ADDITIONAL_CROP') {
                advisorFee = parseStrictFee(doctor.feeAdditionalCropMonthly);
                if (advisorFee <= 0) {
                    throw new common_1.BadRequestException('Selected doctor has not configured an additional crop monthly fee.');
                }
            }
            else if (inferredModel === 'MONTHLY_SUBSCRIPTION') {
                const docSettings = appSettings?.featureFlags?.doctorSettings?.[doctor.id] || {};
                if (docSettings.monthlyPlanEnabled === false) {
                    throw new common_1.BadRequestException('Selected doctor does not offer Monthly Care Plan.');
                }
                const quote = await this.getCropCareUpgradeQuote(targetFarmerId, doctor.id, dto.monthlyPlanTier ?? 1, daysGranted);
                if (quote.targetTierFee <= 0) {
                    throw new common_1.BadRequestException('Selected doctor does not offer Monthly Care Plan.');
                }
                advisorFee = quote.isUpgrade ? quote.netAdvisorFee : quote.targetTierFee;
                monthlyUpgradeMetaTag = `[${quote.isUpgrade ? 'UPGRADE_TIER' : 'MONTHLY_TIER'}:${quote.targetTier}|CROPS:${quote.targetCropsLimit}|FEE:${quote.targetTierFee}]`;
            }
            else if (inferredModel === 'PAY_PER_CONSULTATION') {
                const hasMonthlyWithDoc = await this.prisma.advisorAssignment.findFirst({
                    where: {
                        farmerId: targetFarmerId,
                        advisorId: doctor.id,
                        status: 'ACTIVE',
                        deletedAt: null,
                    },
                    select: { id: true },
                });
                const hasSeasonalCropWithDoc = dto.cropCycleId
                    ? await this.prisma.cropCycle.findFirst({
                        where: {
                            id: dto.cropCycleId,
                            assignedAdvisorId: doctor.id,
                            deletedAt: null,
                            hiringModel: { in: ['PER_CROP', 'MONTHLY_SUBSCRIPTION'] },
                            advisorReviewStatus: { in: [client_1.CropAdvisorReviewStatus.PENDING, client_1.CropAdvisorReviewStatus.ACCEPTED] },
                        },
                        select: { id: true },
                    })
                    : null;
                if (hasMonthlyWithDoc || hasSeasonalCropWithDoc) {
                    throw new common_1.BadRequestException('You already have an active Monthly or Seasonal plan with this doctor. Free SOS consultation is already included!');
                }
                advisorFee = parseStrictFee(doctor.feePerConsultation ?? doctor.doctorConsultationFee);
                if (advisorFee <= 0) {
                    throw new common_1.BadRequestException('Selected doctor does not offer Single Consultation.');
                }
            }
            else {
                advisorFee = parseStrictFee(doctor.feePerCropSeason);
                if (advisorFee <= 0) {
                    throw new common_1.BadRequestException('Selected doctor does not offer Crop-Wise Care Plan.');
                }
            }
            if (advisorFee > 0) {
                const platformFeePct = Number(appSettings?.advisorPlatformFeePercent ?? 10);
                const platformFee = Math.max(1, Math.round((advisorFee * platformFeePct) / 100));
                const taxableBase = advisorFee + platformFee;
                const gstTax = Math.max(1, Math.round((taxableBase * 18) / 100));
                baseAmount = taxableBase + gstTax;
                feeBreakdown = {
                    advisorFee,
                    platformFee,
                    platformFeePercent: platformFeePct,
                    gstTax,
                    gstPercent: 18,
                    totalPayable: baseAmount,
                };
            }
            else {
                feeBreakdown = {
                    advisorFee: 0,
                    platformFee: 0,
                    platformFeePercent: Number(appSettings?.advisorPlatformFeePercent ?? 10),
                    gstTax: 0,
                    gstPercent: 18,
                    totalPayable: 0,
                };
            }
        }
        else {
            if (!pricing) {
                throw new common_1.BadRequestException('Pricing for this plan is not configured yet. Please contact support.');
            }
            let annualBase = Number(pricing.price);
            const planConfig = appSettings?.featureFlags?.farmerPlanConfigs?.[dto.targetPlan];
            if (planConfig?.offer?.enabled && Number(planConfig.offer?.offerPrice) > 0) {
                annualBase = Number(planConfig.offer.offerPrice);
            }
            if (daysGranted >= 1095) {
                const discountPct = Math.min(90, Math.max(0, Number(planConfig?.threeYearDiscountPercent ?? 10)));
                baseAmount = Math.round(annualBase * 3 * (1 - discountPct / 100));
            }
            else {
                baseAmount = annualBase;
            }
        }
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
        let walletPointsUsed = 0;
        if (dto.useWalletPoints) {
            const currentWalletPoints = await this.walletService.getBalance(targetFarmerId);
            if (currentWalletPoints > 0 && amount > 0) {
                const maxRedeemable = amount;
                walletPointsUsed = Math.min(currentWalletPoints, maxRedeemable);
                if (walletPointsUsed > 0) {
                    amount = Math.max(0, Math.round((amount - walletPointsUsed) * 100) / 100);
                }
            }
        }
        const docBaseFee = Number(feeBreakdown?.advisorFee || 0);
        const utrMetaTags = [
            walletPointsUsed > 0 ? `[WALLET_HOLD:${walletPointsUsed}]` : '',
            docBaseFee > 0 ? `[DOC_FEE:${docBaseFee}]` : '',
            monthlyUpgradeMetaTag,
        ]
            .filter(Boolean)
            .join(' ');
        const request = await this.prisma.farmerPlanPaymentRequest.create({
            data: {
                farmerId: targetFarmerId,
                targetPlan: dto.targetPlan,
                amount,
                daysGranted,
                utr: utrMetaTags || null,
                selectedDoctorId: dto.selectedDoctorId ?? null,
                selectedAdvisorId: dto.selectedAdvisorId ?? null,
                doctorKingId: dto.doctorKingId ?? null,
                advisorKingId: dto.advisorKingId ?? null,
            },
            include: DETAIL_INCLUDE,
        });
        const targetDocForCrop = dto.selectedDoctorId || dto.selectedAdvisorId || '';
        if (dto.cropCycleId) {
            const targetCrop = await this.prisma.cropCycle.findFirst({
                where: { id: dto.cropCycleId, deletedAt: null, plot: { farm: { ownerId: targetFarmerId, deletedAt: null } } },
                select: { id: true, notes: true },
            });
            if (targetCrop) {
                const inferredModel = daysGranted === 1
                    ? client_1.HiringModelType.PAY_PER_CONSULTATION
                    : daysGranted === 30
                        ? client_1.HiringModelType.MONTHLY_SUBSCRIPTION
                        : client_1.HiringModelType.PER_CROP;
                const cleanedNotes = (targetCrop.notes || '').replace(/\[PENDING_PLAN_PAYMENT:[^\]]+\]/g, '').trim();
                const tag = `[PENDING_PLAN_PAYMENT:${request.id}|${targetDocForCrop}|${inferredModel}]`;
                await this.prisma.cropCycle.update({
                    where: { id: targetCrop.id },
                    data: { notes: [cleanedNotes, tag].filter(Boolean).join('\n') },
                });
            }
        }
        const integrations = await this.appSettingsService.getIntegrations();
        const rawGateway = integrations.gateway?.activeGateway || integrations.gateway?.routing?.farmerPlanGateway || 'PHONEPE';
        const activeGateway = rawGateway === 'UPI_DIRECT' || rawGateway === 'TEST_MODE' ? 'PHONEPE' : rawGateway;
        const upiPayeeVpa = integrations.gateway.providers.upiDirect?.upiId || appSettings.upiId || 'surindersinghmakhu-5@oksbi';
        const upiPayeeName = integrations.gateway.providers.upiDirect?.payeeName || appSettings.upiPayeeName || 'FarmsKing Technologies';
        if (amount === 0) {
            const fulfilled = await this.fulfillPaymentRequest(request.id, 'WALLET-POINTS', {
                confirmedById: targetFarmerId,
            });
            return {
                ...(fulfilled?.request ?? request),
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
                message: 'Doctor Care activated immediately!',
            };
        }
        const upiLink = (0, upi_util_1.buildUpiPaymentLink)({
            amount,
            note: `FK-${dto.targetPlan}-${(farmer.kingId || farmer.id).slice(0, 8)}`,
            transactionRef: `PLAN-${request.id.slice(0, 12)}`,
            payeeVpa: upiPayeeVpa,
            payeeName: upiPayeeName,
        });
        let cashfreeSessionId = null;
        let cashfreePaymentLink = null;
        let phonepeRedirectUrl = null;
        let razorpayShortUrl = null;
        let paymentLink = null;
        const appBaseUrl = (process.env.APP_URL || 'https://farmsking.in').replace(/\/$/, '');
        const redirectCallbackUrl = `${appBaseUrl}/orders?plan_payment_id=${request.id}&status=success`;
        if (activeGateway === 'PHONEPE') {
            try {
                const phonePeRes = await this.phonePeService.createPayment(`PLAN-${request.id}`, amount, redirectCallbackUrl);
                phonepeRedirectUrl = phonePeRes.redirectUrl;
                paymentLink = phonePeRes.redirectUrl;
            }
            catch (err) {
                this.logger.error(`PhonePe createPayment error for PLAN-${request.id}: ${err?.message || err}`);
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
                }
                catch (cfErr) {
                    this.logger.error(`Cashfree fallback error for PLAN-${request.id}: ${cfErr?.message || cfErr}`);
                }
            }
        }
        else if (activeGateway === 'CASHFREE') {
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
            }
            catch (err) {
                this.logger.error(`Cashfree createStandardOrder error for PLAN-${request.id}: ${err?.message || err}`);
                try {
                    const phonePeRes = await this.phonePeService.createPayment(`PLAN-${request.id}`, amount, redirectCallbackUrl);
                    phonepeRedirectUrl = phonePeRes.redirectUrl;
                    paymentLink = phonePeRes.redirectUrl;
                }
                catch (peErr) {
                    this.logger.error(`PhonePe fallback error for PLAN-${request.id}: ${peErr?.message || peErr}`);
                }
            }
        }
        else if (activeGateway === 'RAZORPAY') {
            try {
                const rzpRes = await this.razorpayService.createPaymentLink({
                    orderId: `PLAN-${request.id}`,
                    amount,
                    customerPhone: farmer.mobile,
                    customerName: farmer.name,
                    callbackUrl: redirectCallbackUrl,
                    notes: { farmerPlanPaymentRequestId: request.id },
                });
                razorpayShortUrl = rzpRes?.shortUrl || rzpRes?.short_url || rzpRes?.paymentLink || null;
                paymentLink = razorpayShortUrl;
            }
            catch (err) {
                this.logger.error(`Razorpay createStandardOrder error for PLAN-${request.id}: ${err?.message || err}`);
                try {
                    const phonePeRes = await this.phonePeService.createPayment(`PLAN-${request.id}`, amount, redirectCallbackUrl);
                    phonepeRedirectUrl = phonePeRes.redirectUrl;
                    paymentLink = phonePeRes.redirectUrl;
                }
                catch (peErr) {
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
                    }
                    catch (cfErr) {
                        this.logger.error(`Cashfree fallback error for PLAN-${request.id}: ${cfErr?.message || cfErr}`);
                    }
                }
            }
        }
        const finalGatewayLink = paymentLink || cashfreePaymentLink || phonepeRedirectUrl || razorpayShortUrl;
        if (!finalGatewayLink) {
            throw new common_1.BadRequestException('Online payment gateway is temporarily unavailable. Please try again.');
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
            breakdown: feeBreakdown,
        };
    }
    listMine(user) {
        return this.prisma.farmerPlanPaymentRequest.findMany({
            where: { farmerId: user.id },
            include: DETAIL_INCLUDE,
            orderBy: { requestedAt: 'desc' },
        });
    }
    async findOwnedOrThrow(user, id) {
        const request = await this.prisma.farmerPlanPaymentRequest.findUnique({ where: { id }, include: DETAIL_INCLUDE });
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
        const holdMatch = request.utr?.match(/\[WALLET_HOLD:[0-9.]+\]/);
        const mergedUtr = [dto.utr, holdMatch?.[0]].filter(Boolean).join(' ').trim() || request.utr;
        const updated = await this.prisma.farmerPlanPaymentRequest.update({
            where: { id },
            data: { status: client_1.PlanPaymentStatus.SUBMITTED, submittedAt: new Date(), utr: mergedUtr, screenshotUrl: dto.screenshotUrl },
            include: DETAIL_INCLUDE,
        });
        const integrations = await this.appSettingsService.getIntegrations();
        const isAdvisorBooking = Boolean(request.selectedDoctorId || request.selectedAdvisorId || request.doctorKingId || request.advisorKingId);
        const activeGateway = isAdvisorBooking
            ? (integrations?.gateway?.routing?.advisorBookingGateway || integrations?.gateway?.activeGateway || 'UPI_DIRECT')
            : (integrations?.gateway?.routing?.farmerPlanGateway || integrations?.gateway?.activeGateway || 'UPI_DIRECT');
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
                coupon: confirmResult.coupon,
                plan: confirmResult.plan,
                newEndDate: confirmResult.newEndDate,
                advisorHired: confirmResult.advisorHired,
            };
        }
        const admins = await this.prisma.user.findMany({ where: { role: { in: [client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN] }, deletedAt: null }, select: { id: true } });
        await Promise.all(admins.map((admin) => this.notificationsService.create(admin.id, client_1.NotificationType.PAYMENT_DUE, 'Plan upgrade payment awaiting verification', `${request.farmer.name} claims ₹${request.amount} was paid to upgrade to ${request.targetPlan}. Please verify and confirm.`, { farmerPlanPaymentRequestId: id })));
        return updated;
    }
    listPending() {
        return this.prisma.farmerPlanPaymentRequest.findMany({
            where: { status: client_1.PlanPaymentStatus.SUBMITTED },
            include: DETAIL_INCLUDE,
            orderBy: { submittedAt: 'asc' },
        });
    }
    async creditDoctorOrAdvisorShare(request, farmerName, overrideDoctorFee) {
        const docFeeMatch = request.utr?.match(/\[DOC_FEE:([0-9.]+)\]/);
        const doctorFee = overrideDoctorFee && overrideDoctorFee > 0
            ? overrideDoctorFee
            : docFeeMatch
                ? Number(docFeeMatch[1])
                : Number(request.amount || 0);
        if (doctorFee <= 0)
            return;
        const alreadyPaid = await this.prisma.walletTransaction.findFirst({
            where: { reason: { contains: `(PaymentRef: ${request.id})` } },
            select: { id: true },
        });
        if (alreadyPaid)
            return;
        const appSettings = await this.prisma.appSetting.findUnique({ where: { id: 'default' } });
        const adminFeePercent = Number(appSettings?.advisorAdminFeePercent ?? 10.0);
        const adminFee = Math.round(doctorFee * (adminFeePercent / 100));
        const doctorAdvisorPayout = Math.max(0, doctorFee - adminFee);
        if (doctorAdvisorPayout <= 0)
            return;
        if (request.selectedDoctorId && request.selectedAdvisorId) {
            const advisorCut = Math.round(doctorAdvisorPayout * 0.50);
            const doctorCut = doctorAdvisorPayout - advisorCut;
            await this.walletService.credit(request.selectedAdvisorId, advisorCut, `Advisor consultation share (Net: ₹${advisorCut}, Doctor Fee: ₹${doctorFee}, Admin Fee: ${adminFeePercent}%) for ${request.targetPlan} plan by ${farmerName} (PaymentRef: ${request.id})`, { relatedUserId: request.farmerId });
            await this.walletService.credit(request.selectedDoctorId, doctorCut, `Doctor consultation share (Net: ₹${doctorCut}, Doctor Fee: ₹${doctorFee}, Admin Fee: ${adminFeePercent}%) for ${request.targetPlan} plan by ${farmerName} (PaymentRef: ${request.id})`, { relatedUserId: request.farmerId });
        }
        else if (request.selectedDoctorId) {
            await this.walletService.credit(request.selectedDoctorId, doctorAdvisorPayout, `Crop Doctor consultation payout (Net: ₹${doctorAdvisorPayout}, Doctor Fee: ₹${doctorFee}, Admin Fee: ${adminFeePercent}%) for ${request.targetPlan} plan by ${farmerName} (PaymentRef: ${request.id})`, { relatedUserId: request.farmerId });
        }
        else if (request.selectedAdvisorId) {
            await this.walletService.credit(request.selectedAdvisorId, doctorAdvisorPayout, `Farm Advisor consultation payout (Net: ₹${doctorAdvisorPayout}, Doctor Fee: ₹${doctorFee}, Admin Fee: ${adminFeePercent}%) for ${request.targetPlan} plan by ${farmerName} (PaymentRef: ${request.id})`, { relatedUserId: request.farmerId });
        }
    }
    async fulfillPaymentRequest(requestId, utrRef, opts) {
        const request = await this.prisma.farmerPlanPaymentRequest.findUnique({ where: { id: requestId }, include: DETAIL_INCLUDE });
        if (!request) {
            this.logger.warn(`FarmerPlanPaymentRequest ${requestId} not found for fulfillment.`);
            return null;
        }
        const now = new Date();
        const targetAdvisorOrDoctorId = request.selectedAdvisorId || request.selectedDoctorId || undefined;
        const walletHoldMatch = request.utr?.match(/\[WALLET_HOLD:([0-9.]+)\]/);
        const heldPoints = walletHoldMatch ? Number(walletHoldMatch[1]) : 0;
        const docFeeMatch = request.utr?.match(/\[DOC_FEE:([0-9.]+)\]/);
        const doctorBaseFee = docFeeMatch ? Number(docFeeMatch[1]) : Number(request.amount || 0);
        const cleanUtr = (utrRef || request.utr || 'GATEWAY-PAID')
            .replace(/\[WALLET_HOLD:[^\]]+\]/g, '')
            .replace(/\[DOC_FEE:[^\]]+\]/g, '')
            .trim() || 'GATEWAY-PAID';
        const claimed = await this.prisma.$transaction(async (tx) => {
            const claimRes = await tx.farmerPlanPaymentRequest.updateMany({
                where: { id: requestId, status: { not: client_1.PlanPaymentStatus.CONFIRMED } },
                data: {
                    status: client_1.PlanPaymentStatus.CONFIRMED,
                    utr: cleanUtr,
                    submittedAt: request.submittedAt ?? now,
                    confirmedAt: now,
                    ...(opts?.confirmedById ? { confirmedById: opts.confirmedById } : {}),
                },
            });
            if (claimRes.count > 0 && heldPoints > 0) {
                await tx.$executeRaw `SELECT "id" FROM "users" WHERE "id" = ${request.farmerId} FOR UPDATE`;
                const [credits, debits] = await Promise.all([
                    tx.walletTransaction.aggregate({
                        where: { userId: request.farmerId, type: client_1.WalletTransactionType.CREDIT },
                        _sum: { amount: true },
                    }),
                    tx.walletTransaction.aggregate({
                        where: { userId: request.farmerId, type: client_1.WalletTransactionType.DEBIT },
                        _sum: { amount: true },
                    }),
                ]);
                const liveBal = Math.max(0, Number(credits._sum.amount ?? 0) - Number(debits._sum.amount ?? 0));
                const actualDebit = Math.min(liveBal, heldPoints);
                if (actualDebit > 0) {
                    const docId = request.selectedDoctorId || request.selectedAdvisorId;
                    let debitReason = `Redeemed ₹${actualDebit} FarmsKing Points (max 10% of bill) for ${request.targetPlan} Plan (PlanPayRef: ${requestId})`;
                    if (docId) {
                        const docUser = await tx.user.findUnique({ where: { id: docId }, select: { name: true } });
                        debitReason = `Paid ₹${actualDebit} from Wallet for Crop Care (${request.daysGranted} Days) with Dr. ${docUser?.name || 'Doctor'} (PlanPayRef: ${requestId})`;
                    }
                    await tx.walletTransaction.create({
                        data: {
                            userId: request.farmerId,
                            type: client_1.WalletTransactionType.DEBIT,
                            amount: actualDebit,
                            reason: debitReason,
                            relatedUserId: request.farmerId,
                        },
                    });
                }
            }
            return claimRes;
        });
        const isAlreadyConfirmed = claimed.count === 0;
        if (isAlreadyConfirmed && !opts?.allowRepair) {
            return { request, alreadyConfirmed: true };
        }
        const isAdvisorPlan = Boolean(targetAdvisorOrDoctorId ||
            request.targetPlan === client_1.FarmerSubscriptionPlan.SMART ||
            request.targetPlan === client_1.FarmerSubscriptionPlan.SUPER ||
            request.targetPlan === client_1.FarmerSubscriptionPlan.GOLD ||
            request.targetPlan === client_1.FarmerSubscriptionPlan.ROYAL);
        let coupon = await this.prisma.farmerPlanCoupon.findFirst({
            where: {
                assignedFarmerId: request.farmerId,
                usedAt: { gte: new Date(request.requestedAt.getTime() - 5000) },
                plan: request.targetPlan,
                assignedAdvisorId: targetAdvisorOrDoctorId ?? null,
            },
            orderBy: { createdAt: 'desc' },
        });
        if (!coupon) {
            const prefix = request.targetPlan === client_1.FarmerSubscriptionPlan.PRO ? 'FB' : request.targetPlan === client_1.FarmerSubscriptionPlan.SMART ? 'FP' : 'FS';
            const code = `${prefix}${Math.floor(100000 + Math.random() * 900000)}`;
            coupon = await this.prisma.farmerPlanCoupon.create({
                data: {
                    code,
                    category: isAdvisorPlan ? client_1.PlanCouponCategory.DOCTOR_CONSULTATION : client_1.PlanCouponCategory.FARMER_PLAN,
                    plan: request.targetPlan,
                    daysGranted: request.daysGranted,
                    assignedFarmerId: request.farmerId,
                    assignedAdvisorId: targetAdvisorOrDoctorId ?? undefined,
                    doctorKingId: request.doctorKingId ?? null,
                    advisorKingId: request.advisorKingId ?? null,
                    createdById: opts?.confirmedById ?? request.selectedDoctorId ?? request.farmerId,
                    createdByRole: client_1.Role.ADMIN,
                    isUsed: true,
                    usedAt: now,
                    usedByFarmerId: request.farmerId,
                    generationCostAmount: request.amount,
                },
            });
        }
        const result = await this.farmerPlansService.applyPlanChange(request.farmerId, request.targetPlan, request.daysGranted, coupon.id, targetAdvisorOrDoctorId);
        let advisorSubEndDate = null;
        const tierTagMatch = request.utr?.match(/\[(?:MONTHLY|UPGRADE)_TIER:(\d+)\|CROPS:(\d+)(?:\|FEE:([\d.]+))?\]/);
        const isUpgradeTierTag = Boolean(request.utr?.match(/\[UPGRADE_TIER:/));
        if (targetAdvisorOrDoctorId && (tierTagMatch || request.daysGranted >= 28)) {
            let assignment = await this.prisma.advisorAssignment.findFirst({
                where: { farmerId: request.farmerId, advisorId: targetAdvisorOrDoctorId, deletedAt: null },
                orderBy: { startDate: 'desc' },
            });
            if (!assignment) {
                assignment = await this.prisma.advisorAssignment.create({
                    data: {
                        farmerId: request.farmerId,
                        advisorId: targetAdvisorOrDoctorId,
                        status: 'ACTIVE',
                        startDate: now,
                        notes: 'Monthly Crop Care Plan activated',
                    },
                });
            }
            else if (assignment.status !== 'ACTIVE') {
                assignment = await this.prisma.advisorAssignment.update({
                    where: { id: assignment.id },
                    data: { status: 'ACTIVE', startDate: now },
                });
            }
            const existingSub = await this.prisma.advisorSubscription.findFirst({
                where: { farmerId: request.farmerId, advisorAssignment: { id: assignment.id } },
                orderBy: { endDate: 'desc' },
            });
            const extendBaseDate = existingSub && !isUpgradeTierTag && existingSub.status === 'ACTIVE' && existingSub.endDate && existingSub.endDate > now
                ? existingSub.endDate
                : now;
            const subEndDate = new Date(extendBaseDate.getTime() + request.daysGranted * DAY_MS);
            advisorSubEndDate = subEndDate;
            const cleanTierNote = tierTagMatch ? `[MONTHLY_TIER:${tierTagMatch[1]}|CROPS:${tierTagMatch[2]}${tierTagMatch[3] ? `|FEE:${tierTagMatch[3]}` : ''}]` : '';
            let advisorPlanRecord = (await this.prisma.advisorPlan.findFirst({
                where: { advisorId: targetAdvisorOrDoctorId, isActive: true },
                orderBy: { createdAt: 'desc' },
            })) ||
                (await this.prisma.advisorPlan.findFirst({
                    where: { isActive: true },
                    orderBy: { createdAt: 'desc' },
                }));
            if (!advisorPlanRecord) {
                advisorPlanRecord = await this.prisma.advisorPlan.create({
                    data: {
                        advisorId: targetAdvisorOrDoctorId,
                        name: 'Monthly Crop Care Plan',
                        price: Number(request.amount || 0),
                        billingCycle: 'MONTHLY',
                        hiringModel: client_1.HiringModelType.MONTHLY_SUBSCRIPTION,
                        isActive: true,
                        approvalStatus: 'APPROVED',
                    },
                });
            }
            if (existingSub) {
                const cleanedExistingNotes = (existingSub.notes || '').replace(/\[(?:MONTHLY|UPGRADE)_TIER:[^\]]+\]/g, '').trim();
                await this.prisma.advisorSubscription.update({
                    where: { id: existingSub.id },
                    data: {
                        status: 'ACTIVE',
                        startDate: !isUpgradeTierTag && existingSub.status === 'ACTIVE' && existingSub.startDate ? existingSub.startDate : now,
                        endDate: subEndDate,
                        planId: advisorPlanRecord.id,
                        notes: [cleanedExistingNotes, cleanTierNote].filter(Boolean).join(' ').trim() || null,
                    },
                });
            }
            else {
                await this.prisma.advisorSubscription.create({
                    data: {
                        farmerId: request.farmerId,
                        advisorAssignment: { connect: { id: assignment.id } },
                        planId: advisorPlanRecord.id,
                        status: 'ACTIVE',
                        startDate: now,
                        endDate: subEndDate,
                        notes: cleanTierNote || null,
                    },
                });
            }
        }
        const pendingTaggedCrops = await this.prisma.cropCycle.findMany({
            where: {
                deletedAt: null,
                plot: { farm: { ownerId: request.farmerId } },
                notes: { contains: `[PENDING_PLAN_PAYMENT:${requestId}` },
            },
        });
        const totalAmount = Number(request.amount || 0);
        const escrowFee = doctorBaseFee > 0 ? doctorBaseFee : totalAmount;
        for (const crop of pendingTaggedCrops) {
            const match = crop.notes?.match(/\[PENDING_PLAN_PAYMENT:[^|\]]+\|([^|\]]*)\|([^\]]*)\]/);
            const taggedDocId = match?.[1]?.trim() || targetAdvisorOrDoctorId || null;
            const taggedModel = match?.[2]?.trim() || client_1.HiringModelType.PER_CROP;
            const baseNotes = (crop.notes || '')
                .replace(/\[PENDING_PLAN_PAYMENT:[^\]]+\]/g, '')
                .replace(/\[ADMIN_DECLINE_REVIEW:[^\]]+\]/g, '')
                .replace(/\[ESCROW_PAYOUT:[^\]]+\]/g, '')
                .trim();
            const escrowTag = escrowFee > 0 && taggedDocId ? `[ESCROW_PAYOUT:${requestId}|${escrowFee}]` : '';
            const nextNotes = [baseNotes, escrowTag].filter(Boolean).join('\n') || null;
            await this.prisma.cropCycle.update({
                where: { id: crop.id },
                data: {
                    assignedAdvisorId: taggedDocId,
                    hiringModel: taggedModel,
                    advisorReviewStatus: client_1.CropAdvisorReviewStatus.PENDING,
                    submittedToAdvisorAt: now,
                    advisorAcceptedAt: null,
                    notes: nextNotes,
                },
            });
            if (taggedDocId) {
                await this.notificationsService.create(taggedDocId, client_1.NotificationType.SYSTEM, `Pending Crop: ${crop.cropName} (Paid)`, `${request.farmer.name} hired you and sent "${crop.cropName}" for review. Please accept the crop and prescribe the 1st dose.`, { cropCycleId: crop.id, farmerId: request.farmerId });
            }
        }
        if (pendingTaggedCrops.length === 0) {
            await this.creditDoctorOrAdvisorShare(request, request.farmer.name, doctorBaseFee);
        }
        if (!isAlreadyConfirmed && totalAmount > 0 && this.referralsService) {
            await this.referralsService
                .creditLifetimeRoyalty(request.farmerId, totalAmount, targetAdvisorOrDoctorId ? 'SERVICE_HIRE' : 'PLAN_PURCHASE', `PLANPAY-${requestId}`)
                .catch((err) => this.logger.warn(`Lifetime royalty notice for PLANPAY-${requestId}: ${err?.message}`));
        }
        const updated = await this.prisma.farmerPlanPaymentRequest.findUnique({ where: { id: requestId }, include: DETAIL_INCLUDE });
        if (!isAlreadyConfirmed) {
            await this.notificationsService.create(request.farmerId, client_1.NotificationType.SYSTEM, opts?.isRecurring ? '🔄 Auto-Debit Successful' : '✅ Payment Confirmed', pendingTaggedCrops.length > 0
                ? `Payment of ₹${request.amount} confirmed! Your Crop Doctor is hired and "${pendingTaggedCrops[0].cropName}" has been sent to the doctor's pending list for review & 1st dose.`
                : `Your payment of ₹${request.amount} was confirmed! ${result.plan.plan} plan is active until ${(advisorSubEndDate ?? result.newEndDate).toLocaleDateString('en-IN')}.${targetAdvisorOrDoctorId ? ' Your Crop Doctor is now hired and active.' : ''}`, { farmerPlanPaymentRequestId: requestId, couponCode: coupon.code });
        }
        return { request: updated ?? request, coupon, ...result, submittedCropsCount: pendingTaggedCrops.length };
    }
    async verifyPaymentStatus(user, id) {
        const request = await this.findOwnedOrThrow(user, id);
        if (request.status === client_1.PlanPaymentStatus.CONFIRMED) {
            const targetDoc = request.selectedDoctorId || request.selectedAdvisorId;
            let needsRepair = false;
            if (targetDoc && request.daysGranted >= 28) {
                const activeAssign = await this.prisma.advisorAssignment.findFirst({
                    where: { farmerId: request.farmerId, advisorId: targetDoc, status: 'ACTIVE', deletedAt: null },
                    select: { id: true },
                });
                if (!activeAssign)
                    needsRepair = true;
            }
            const unfulfilledTagCrop = await this.prisma.cropCycle.findFirst({
                where: { deletedAt: null, notes: { contains: `[PENDING_PLAN_PAYMENT:${id}` } },
                select: { id: true },
            });
            if (unfulfilledTagCrop || needsRepair) {
                await this.fulfillPaymentRequest(id, request.utr || 'VERIFIED', { allowRepair: true });
            }
            return { verified: true, status: 'CONFIRMED', request };
        }
        if (request.status === client_1.PlanPaymentStatus.REJECTED) {
            return { verified: false, status: 'REJECTED', request };
        }
        if (this.phonePeService.isConfigured()) {
            try {
                const peStatus = await this.phonePeService.checkStatus(`PLAN-${id}`);
                if (peStatus.state === 'COMPLETED') {
                    const fulfilled = await this.fulfillPaymentRequest(id, `PHONEPE-${peStatus.orderId || 'PAID'}`);
                    return { verified: true, status: 'CONFIRMED', request: fulfilled?.request ?? request };
                }
                if (peStatus.state === 'FAILED') {
                    const rejected = await this.prisma.farmerPlanPaymentRequest.update({
                        where: { id },
                        data: { status: client_1.PlanPaymentStatus.REJECTED, rejectedAt: new Date(), rejectionReason: 'PhonePe payment failed or cancelled.' },
                        include: DETAIL_INCLUDE,
                    });
                    return { verified: false, status: 'REJECTED', request: rejected };
                }
            }
            catch {
            }
        }
        try {
            const cfStatus = await this.cashfreeService.verifyPayment(`PLAN-${id}`, user);
            if (cfStatus?.order_status === 'PAID' || cfStatus?.status === 'PAID') {
                const fulfilled = await this.fulfillPaymentRequest(id, 'CASHFREE-AUTO');
                return { verified: true, status: 'CONFIRMED', request: fulfilled?.request ?? request };
            }
        }
        catch {
        }
        try {
            const rzpStatus = await this.razorpayService.checkPaymentLinkByReferenceId(`PLAN-${id}`);
            if (rzpStatus.paid) {
                const fulfilled = await this.fulfillPaymentRequest(id, `RAZORPAY-${rzpStatus.paymentId || 'AUTO'}`);
                return { verified: true, status: 'CONFIRMED', request: fulfilled?.request ?? request };
            }
        }
        catch {
        }
        return { verified: false, status: request.status, request };
    }
    async confirm(admin, id) {
        const request = await this.prisma.farmerPlanPaymentRequest.findUnique({ where: { id }, include: DETAIL_INCLUDE });
        if (!request) {
            throw new common_1.NotFoundException('Payment request not found.');
        }
        if (request.status !== client_1.PlanPaymentStatus.SUBMITTED) {
            throw new common_1.BadRequestException('Only submitted payment requests can be confirmed.');
        }
        const fulfilled = await this.fulfillPaymentRequest(id, request.utr || 'UPI-CONFIRMED', {
            confirmedById: admin.id,
        });
        if (!fulfilled) {
            throw new common_1.NotFoundException('Payment request could not be fulfilled.');
        }
        return { request: fulfilled.request, coupon: fulfilled.coupon, plan: fulfilled.plan, newEndDate: fulfilled.newEndDate, advisorHired: fulfilled.advisorHired ?? false };
    }
    async reject(admin, id, dto) {
        const request = await this.prisma.farmerPlanPaymentRequest.findUnique({ where: { id } });
        if (!request) {
            throw new common_1.NotFoundException('Payment request not found.');
        }
        if (request.status !== client_1.PlanPaymentStatus.SUBMITTED) {
            throw new common_1.BadRequestException('Only submitted payment requests can be rejected.');
        }
        const updated = await this.prisma.farmerPlanPaymentRequest.update({
            where: { id },
            data: { status: client_1.PlanPaymentStatus.REJECTED, rejectedAt: new Date(), rejectionReason: dto.reason },
            include: DETAIL_INCLUDE,
        });
        await this.notificationsService.create(request.farmerId, client_1.NotificationType.SYSTEM, 'Payment could not be verified', dto.reason ?? 'We could not verify your UPI payment. Please try again or contact support.', { farmerPlanPaymentRequestId: id });
        return updated;
    }
};
exports.FarmerPlanPaymentsService = FarmerPlanPaymentsService;
exports.FarmerPlanPaymentsService = FarmerPlanPaymentsService = FarmerPlanPaymentsService_1 = __decorate([
    (0, common_1.Injectable)(),
    __param(6, (0, common_1.Inject)((0, common_1.forwardRef)(() => cashfree_service_1.CashfreeService))),
    __param(7, (0, common_1.Inject)((0, common_1.forwardRef)(() => razorpay_service_1.RazorpayService))),
    __param(8, (0, common_1.Inject)((0, common_1.forwardRef)(() => phonepe_service_1.PhonePeService))),
    __param(9, (0, common_1.Optional)()),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        advisor_assignment_service_1.AdvisorAssignmentService,
        notifications_service_1.NotificationsService,
        app_settings_service_1.AppSettingsService,
        farmer_plans_service_1.FarmerPlansService,
        wallet_service_1.WalletService,
        cashfree_service_1.CashfreeService,
        razorpay_service_1.RazorpayService,
        phonepe_service_1.PhonePeService,
        referrals_service_1.ReferralsService])
], FarmerPlanPaymentsService);
//# sourceMappingURL=farmer-plan-payments.service.js.map