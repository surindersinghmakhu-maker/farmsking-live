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
var CropsService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.CropsService = void 0;
const common_1 = require("@nestjs/common");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const plots_service_1 = require("../plots/plots.service");
const farmer_plans_service_1 = require("../farmer-plans/farmer-plans.service");
const advisor_assignment_service_1 = require("../advisor-assignment/advisor-assignment.service");
const notifications_service_1 = require("../notifications/notifications.service");
const app_settings_service_1 = require("../app-settings/app-settings.service");
const wallet_service_1 = require("../wallet/wallet.service");
const crop_id_util_1 = require("../../common/utils/crop-id.util");
const effective_farmer_util_1 = require("../../common/utils/effective-farmer.util");
const DATE_FIELDS = ['sowingDate', 'transplantDate', 'expectedHarvestDate', 'actualHarvestDate'];
const ACTIVE_STATUSES = [
    client_1.CropStatus.PLANNED,
    client_1.CropStatus.ACTIVE,
    client_1.CropStatus.HARVESTING,
];
function statusForStage(stage) {
    if (stage === client_1.CropCycleStage.COMPLETED)
        return client_1.CropStatus.DEACTIVE;
    if (stage === client_1.CropCycleStage.HARVESTING)
        return client_1.CropStatus.HARVESTING;
    return client_1.CropStatus.ACTIVE;
}
function toDateFields(dto) {
    const result = {};
    for (const field of DATE_FIELDS) {
        const value = dto[field];
        if (value) {
            const d = new Date(value);
            if (!isNaN(d.getTime())) {
                result[field] = d;
            }
        }
    }
    return result;
}
let CropsService = CropsService_1 = class CropsService {
    constructor(prisma, plotsService, farmerPlansService, advisorAssignmentService, notificationsService, appSettingsService, walletService) {
        this.prisma = prisma;
        this.plotsService = plotsService;
        this.farmerPlansService = farmerPlansService;
        this.advisorAssignmentService = advisorAssignmentService;
        this.notificationsService = notificationsService;
        this.appSettingsService = appSettingsService;
        this.walletService = walletService;
        this.logger = new common_1.Logger(CropsService_1.name);
    }
    async releasePaymentEscrowIfPending(cropCycle, farmerId, farmerName) {
        const escrowMatch = cropCycle.notes?.match(/\[ESCROW_PAYOUT:([^\|\]]+)(?:\|([0-9.]+))?\]/);
        if (!escrowMatch)
            return cropCycle.notes ?? null;
        const requestId = escrowMatch[1].trim();
        const cleanedNotes = (cropCycle.notes || '').replace(/\[ESCROW_PAYOUT:[^\]]+\]/g, '').trim() || null;
        const req = await this.prisma.farmerPlanPaymentRequest.findUnique({ where: { id: requestId } });
        if (!req)
            return cleanedNotes;
        const alreadyPaid = await this.prisma.walletTransaction.findFirst({
            where: { reason: { contains: `(PaymentRef: ${requestId})` } },
            select: { id: true },
        });
        if (alreadyPaid)
            return cleanedNotes;
        const docFeeFromReq = req.utr?.match(/\[DOC_FEE:([0-9.]+)\]/)?.[1];
        const doctorFee = escrowMatch[2]
            ? Number(escrowMatch[2])
            : docFeeFromReq
                ? Number(docFeeFromReq)
                : Number(req.amount || 0);
        if (doctorFee > 0) {
            const appSettings = await this.prisma.appSetting.findUnique({ where: { id: 'default' } });
            const adminFeePercent = Number(appSettings?.advisorAdminFeePercent ?? 10.0);
            const adminFee = Math.round(doctorFee * (adminFeePercent / 100));
            const doctorAdvisorPayout = Math.max(0, doctorFee - adminFee);
            const recipientDoctorId = req.selectedDoctorId || req.selectedAdvisorId;
            if (req.selectedDoctorId && req.selectedAdvisorId && doctorAdvisorPayout > 0) {
                const advisorCut = Math.round(doctorAdvisorPayout * 0.5);
                const doctorCut = doctorAdvisorPayout - advisorCut;
                await this.walletService.credit(req.selectedAdvisorId, advisorCut, `Advisor share on accepting "${cropCycle.cropName}" (Net: ₹${advisorCut}, Doctor Fee: ₹${doctorFee}, Admin Fee: ${adminFeePercent}%) for ${req.targetPlan} plan by ${farmerName} (PaymentRef: ${requestId})`, { relatedUserId: req.farmerId });
                await this.walletService.credit(req.selectedDoctorId, doctorCut, `Doctor share on accepting "${cropCycle.cropName}" (Net: ₹${doctorCut}, Doctor Fee: ₹${doctorFee}, Admin Fee: ${adminFeePercent}%) for ${req.targetPlan} plan by ${farmerName} (PaymentRef: ${requestId})`, { relatedUserId: req.farmerId });
            }
            else if (recipientDoctorId && doctorAdvisorPayout > 0) {
                await this.walletService.credit(recipientDoctorId, doctorAdvisorPayout, `Crop Doctor consultation payout on accepting "${cropCycle.cropName}" (Net: ₹${doctorAdvisorPayout}, Doctor Fee: ₹${doctorFee}, Admin Fee: ${adminFeePercent}%) for ${req.targetPlan} plan by ${farmerName} (PaymentRef: ${requestId})`, { relatedUserId: req.farmerId });
            }
        }
        return cleanedNotes;
    }
    async assertAdvanceProfileComplete(farmerId) {
        const farmer = await this.prisma.user.findUnique({
            where: { id: farmerId },
            select: { photoUrl: true, sprayTankSizeL: true, soilType: true, waterType: true },
        });
        const isComplete = !!(farmer?.photoUrl && farmer?.sprayTankSizeL && farmer?.soilType && farmer?.waterType);
        if (!isComplete) {
            throw new common_1.ForbiddenException('Complete your Advance Profile (photo, spray tank size, soil & water type) before adding a crop.');
        }
    }
    async create(user, dto) {
        await this.plotsService.findOneOrThrow(user, dto.plotId);
        if (user.role === client_1.Role.FARMER) {
            const [{ plan }, farmerUser, planPricingList, appSettings] = await Promise.all([
                this.farmerPlansService.getEffectivePlan(user.id),
                this.prisma.user.findUnique({ where: { id: user.id }, select: { maxActiveCrops: true } }),
                this.prisma.farmerPlanPricing.findFirst({
                    where: { plan: (await this.farmerPlansService.getEffectivePlan(user.id)).plan },
                }),
                this.prisma.appSetting.findFirst(),
            ]);
            const dynamicFreeMax = appSettings?.freePlanMaxCrops ?? farmer_plans_service_1.FREE_PLAN_MAX_ACTIVE_CROPS;
            const planMaxActiveCrops = planPricingList?.maxActiveCrops ??
                (plan === client_1.FarmerSubscriptionPlan.FREE ? dynamicFreeMax : null);
            const effectiveMaxActiveCrops = farmerUser?.maxActiveCrops ?? planMaxActiveCrops;
            if (effectiveMaxActiveCrops != null && effectiveMaxActiveCrops > 0) {
                const activeCrops = await this.prisma.cropCycle.count({
                    where: {
                        deletedAt: null,
                        status: { in: ACTIVE_STATUSES },
                        stage: { not: client_1.CropCycleStage.COMPLETED },
                        plot: { farm: { ownerId: user.id, deletedAt: null } },
                    },
                });
                if (activeCrops >= effectiveMaxActiveCrops) {
                    const planName = plan === client_1.FarmerSubscriptionPlan.PRO
                        ? 'Farmer Basic'
                        : plan === client_1.FarmerSubscriptionPlan.SMART
                            ? 'Farmer Pro'
                            : plan === client_1.FarmerSubscriptionPlan.SUPER || plan === client_1.FarmerSubscriptionPlan.VIP
                                ? 'Farmer VIP'
                                : 'Free Plan';
                    const scopeLabel = farmerUser?.maxActiveCrops != null
                        ? 'Your account limit'
                        : `Your current plan (${planName})`;
                    throw new common_1.ForbiddenException(`${scopeLabel} allows a maximum of ${effectiveMaxActiveCrops} active crop(s) at a time. Please complete an existing crop or upgrade your limit to add more.`);
                }
            }
        }
        try {
            const { plotId, sowingDate, transplantDate, expectedHarvestDate, actualHarvestDate, ...rest } = dto;
            const cropId = await (0, crop_id_util_1.generateUniqueCropId)(this.prisma);
            return await this.prisma.cropCycle.create({
                data: {
                    ...rest,
                    cropId,
                    plotId,
                    status: dto.status ?? (dto.stage ? statusForStage(dto.stage) : undefined),
                    ...toDateFields(dto),
                },
            });
        }
        catch (err) {
            console.error('[CropsService.create] Database error:', err);
            throw new common_1.BadRequestException(`Failed to create crop cycle: ${err?.message || 'Database error'}`);
        }
    }
    async listMineForFarmer(user) {
        if (!user?.id)
            return [];
        try {
            const isGlobalAdmin = user.role === client_1.Role.ADMIN ||
                user.role === client_1.Role.SUPER_ADMIN ||
                (Array.isArray(user.roles) && (user.roles.includes(client_1.Role.ADMIN) || user.roles.includes(client_1.Role.SUPER_ADMIN)));
            const ownerFarmerId = (0, effective_farmer_util_1.getEffectiveFarmerId)(user);
            const userFarms = await this.prisma.farm.findMany({
                where: isGlobalAdmin ? { deletedAt: null } : { ownerId: ownerFarmerId, deletedAt: null },
                select: { id: true, plots: { where: { deletedAt: null }, select: { id: true } } },
            });
            const plotIds = userFarms.flatMap((f) => f.plots.map((p) => p.id));
            if (plotIds.length === 0)
                return [];
            const crops = await this.prisma.cropCycle.findMany({
                where: {
                    deletedAt: null,
                    plotId: { in: plotIds },
                },
                include: {
                    plot: true,
                    assignedAdvisor: {
                        select: {
                            id: true,
                            kingId: true,
                            name: true,
                            photoUrl: true,
                            mobile: true,
                            specialization: true,
                            qualification: true,
                            profileTitle: true,
                            feePerConsultation: true,
                            feePerCropSeason: true,
                            feeVipMonthly: true,
                            monthlyIncludedCrops: true,
                            feeAdditionalCropMonthly: true,
                        },
                    },
                },
                orderBy: { createdAt: 'desc' },
            });
            if (user.role === client_1.Role.FARMER) {
                const { plan } = await this.farmerPlansService.getEffectivePlan(user.id);
                if (plan === client_1.FarmerSubscriptionPlan.FREE) {
                    let activeCount = 0;
                    return crops.map((c) => {
                        const isActiveStatus = ACTIVE_STATUSES.includes(c.status);
                        if (isActiveStatus) {
                            activeCount++;
                            if (activeCount > farmer_plans_service_1.FREE_PLAN_MAX_ACTIVE_CROPS) {
                                return {
                                    ...c,
                                    isLockedByPlan: true,
                                    lockedReason: 'Plan limit exceeded: Only your 3 latest crops are active on Free Plan. Upgrade plan to edit older crops.',
                                };
                            }
                        }
                        return { ...c, isLockedByPlan: false };
                    });
                }
            }
            return crops || [];
        }
        catch (err) {
            console.error('[CropsService.listMineForFarmer] Safe fallback catch:', err);
            return [];
        }
    }
    findAllForPlot(user, plotId) {
        return this.plotsService.findOneOrThrow(user, plotId).then(() => this.prisma.cropCycle.findMany({
            where: { plotId, deletedAt: null },
            orderBy: { createdAt: 'desc' },
        }));
    }
    async lookupByCropId(cropId) {
        const rawCode = cropId.trim();
        const upperCode = rawCode.toUpperCase();
        const digitsOnly = rawCode.replace(/\D/g, '');
        const cropCycle = await this.prisma.cropCycle.findFirst({
            where: {
                OR: [
                    { cropId: upperCode },
                    { cropId: `C-${upperCode}` },
                    ...(digitsOnly ? [{ cropId: `C-${digitsOnly}` }, { cropId: digitsOnly }] : []),
                    { id: rawCode },
                ],
                deletedAt: null,
            },
            include: {
                plot: {
                    include: {
                        farm: { include: { owner: { select: { id: true, name: true, kingId: true, mobile: true } } } },
                    },
                },
            },
        });
        if (!cropCycle) {
            throw new common_1.NotFoundException(`No crop found with Crop ID "${cropId}".`);
        }
        return cropCycle;
    }
    async findOneOrThrow(user, id) {
        const cropCycle = await this.prisma.cropCycle.findFirst({
            where: { id, deletedAt: null },
            include: { plot: { include: { farm: true } } },
        });
        const ownerFarmerId = (0, effective_farmer_util_1.getEffectiveFarmerId)(user);
        const isAdmin = user.role === client_1.Role.ADMIN || user.role === client_1.Role.SUPER_ADMIN;
        const isOwner = Boolean(cropCycle && cropCycle.plot.farm.ownerId === ownerFarmerId);
        const isAdvisorRole = user.role === client_1.Role.ADVISOR ||
            (Array.isArray(user.roles) && user.roles.includes(client_1.Role.ADVISOR));
        let isAssignedAdvisor = false;
        if (cropCycle && isAdvisorRole && !isAdmin && !isOwner) {
            if (cropCycle.assignedAdvisorId === user.id) {
                isAssignedAdvisor = true;
            }
            else {
                const assignment = await this.prisma.advisorAssignment.findFirst({
                    where: {
                        advisorId: user.id,
                        farmerId: cropCycle.plot.farm.ownerId,
                        deletedAt: null,
                        status: { in: [client_1.AdvisorAssignmentStatus.ACTIVE, client_1.AdvisorAssignmentStatus.PENDING] },
                    },
                    select: { id: true },
                });
                isAssignedAdvisor = Boolean(assignment);
            }
        }
        if (!cropCycle || (!isAdmin && !isOwner && !isAssignedAdvisor)) {
            throw new common_1.NotFoundException('Crop cycle not found.');
        }
        if (user.role === client_1.Role.FARMER &&
            cropCycle.status === client_1.CropStatus.COMPLETED) {
            const { plan } = await this.farmerPlansService.getEffectivePlan(user.id);
            if (plan === client_1.FarmerSubscriptionPlan.FREE) {
                return {
                    ...cropCycle,
                    planGated: true,
                    planGatedMessage: 'Completed crop ki poori jaankari ke liye BASIC ya PREMIUM plan len. Coupon code se activate karein.',
                };
            }
        }
        return cropCycle;
    }
    async assertWithinCropWindow(cropCycle, action) {
        const settings = await this.appSettingsService.get();
        const windowDays = Number(settings.cropDeletionWindowDays ?? 7);
        const windowMs = windowDays * 24 * 60 * 60 * 1000;
        const createdAtMs = new Date(cropCycle.createdAt).getTime();
        const elapsedMs = Date.now() - createdAtMs;
        if (elapsedMs > windowMs) {
            const verb = action === 'edit' ? 'edited' : 'deleted';
            throw new common_1.ForbiddenException(`Crops can only be ${verb} within ${windowDays} days of registration. This crop was registered on ${new Date(cropCycle.createdAt).toLocaleDateString('en-IN')}. Please contact support or complete the crop instead.`);
        }
    }
    async update(user, id, dto) {
        const cropCycle = await this.findOneOrThrow(user, id);
        if (cropCycle.status === client_1.CropStatus.COMPLETED) {
            throw new common_1.ForbiddenException('This crop is completed and locked — no further changes allowed.');
        }
        const isGlobalAdmin = user.role === client_1.Role.ADMIN || user.role === client_1.Role.SUPER_ADMIN;
        const isAdvisorEditor = (user.role === client_1.Role.ADVISOR ||
            (Array.isArray(user.roles) && user.roles.includes(client_1.Role.ADVISOR))) &&
            cropCycle.plot.farm.ownerId !== (0, effective_farmer_util_1.getEffectiveFarmerId)(user);
        const isCoreEdit = dto.cropName !== undefined ||
            dto.variety !== undefined ||
            dto.area !== undefined ||
            dto.sowingDate !== undefined ||
            dto.transplantDate !== undefined ||
            dto.expectedHarvestDate !== undefined;
        if (!isGlobalAdmin && !isAdvisorEditor && isCoreEdit) {
            await this.assertWithinCropWindow(cropCycle, 'edit');
        }
        if (user.role === client_1.Role.FARMER) {
            const { plan } = await this.farmerPlansService.getEffectivePlan(user.id);
            if (plan === client_1.FarmerSubscriptionPlan.FREE && ACTIVE_STATUSES.includes(cropCycle.status)) {
                const newerActiveCrops = await this.prisma.cropCycle.count({
                    where: {
                        deletedAt: null,
                        status: { in: ACTIVE_STATUSES },
                        createdAt: { gt: cropCycle.createdAt },
                        plot: { farm: { ownerId: user.id, deletedAt: null } },
                    },
                });
                if (newerActiveCrops >= farmer_plans_service_1.FREE_PLAN_MAX_ACTIVE_CROPS) {
                    throw new common_1.ForbiddenException('This crop is locked in View-Only mode because your Free Plan active crop limit (3 max) is filled by newer crops. Please upgrade your plan to edit older crops.');
                }
            }
        }
        const { sowingDate, transplantDate, expectedHarvestDate, actualHarvestDate, ...rest } = dto;
        const isNowCompleted = dto.stage === client_1.CropCycleStage.COMPLETED ||
            dto.status === client_1.CropStatus.COMPLETED ||
            dto.status === client_1.CropStatus.DEACTIVE;
        const updated = await this.prisma.cropCycle.update({
            where: { id },
            data: {
                ...rest,
                status: dto.status ?? (dto.stage ? statusForStage(dto.stage) : undefined),
                ...toDateFields(dto),
                ...(isNowCompleted
                    ? {
                        advisorReviewStatus: client_1.CropAdvisorReviewStatus.NONE,
                        assignedAdvisorId: null,
                    }
                    : {}),
            },
        });
        if (isNowCompleted) {
            await this.purgeCropVideos(id);
            if (cropCycle.assignedAdvisorId) {
                await this.checkAndAutoPauseDoctorPlan(user.id, cropCycle.assignedAdvisorId, id);
            }
        }
        return updated;
    }
    async checkAndAutoPauseDoctorPlan(farmerId, advisorId, excludeCropId) {
        const remainingActiveCrops = await this.prisma.cropCycle.count({
            where: {
                plot: { farm: { ownerId: farmerId, deletedAt: null } },
                assignedAdvisorId: advisorId,
                status: { notIn: [client_1.CropStatus.COMPLETED, client_1.CropStatus.DEACTIVE, client_1.CropStatus.FAILED] },
                deletedAt: null,
                ...(excludeCropId ? { id: { not: excludeCropId } } : {}),
            },
        });
        if (remainingActiveCrops > 0)
            return;
        const activeSub = await this.prisma.advisorSubscription.findFirst({
            where: {
                farmerId,
                status: client_1.SubscriptionPlanStatus.ACTIVE,
                endDate: { gt: new Date() },
                advisorAssignment: { advisorId },
            },
        });
        if (activeSub && activeSub.endDate && !activeSub.notes?.includes('[SLEEP_MODE:')) {
            const now = new Date();
            const remainingDays = Math.max(0, Math.ceil((activeSub.endDate.getTime() - now.getTime()) / (24 * 60 * 60 * 1000)));
            const pauseTag = `\n[SLEEP_MODE:${now.toISOString()}|${remainingDays}]`;
            await this.prisma.advisorSubscription.update({
                where: { id: activeSub.id },
                data: {
                    notes: (activeSub.notes || '') + pauseTag,
                },
            });
            await this.notificationsService.create(farmerId, client_1.NotificationType.SYSTEM, 'Doctor Care Paused (Sleep Mode)', `No active crops remain under doctor care. Your ${remainingDays} remaining doctor care days are paused until you assign a crop.`, { subscriptionId: activeSub.id });
        }
    }
    async purgeCropVideos(cropId) {
        try {
            const rows = await this.prisma.$queryRawUnsafe(`SELECT "id", "provider", "storagePath" FROM "media_store" WHERE "cropId" = $1 AND ("mediaType" IN ('VIDEO', 'AUDIO') OR "mimeType" LIKE 'video/%' OR "mimeType" LIKE 'audio/%')`, cropId);
            for (const row of rows) {
                if (row.provider === 'LOCAL' && row.storagePath) {
                    const localFile = path.resolve(process.cwd(), 'uploads', row.storagePath);
                    if (localFile.startsWith(path.resolve(process.cwd(), 'uploads')) && fs.existsSync(localFile)) {
                        try {
                            fs.unlinkSync(localFile);
                        }
                        catch {
                        }
                    }
                }
            }
            const delResult = await this.prisma.$executeRawUnsafe(`DELETE FROM "media_store" WHERE "cropId" = $1 AND ("mediaType" IN ('VIDEO', 'AUDIO') OR "mimeType" LIKE 'video/%' OR "mimeType" LIKE 'audio/%')`, cropId);
            return Number(delResult);
        }
        catch (err) {
            console.warn(`[CropsService] Failed to purge field videos and audio for completed crop ${cropId}:`, err?.message);
            return 0;
        }
    }
    async remove(user, id) {
        const cropCycle = await this.findOneOrThrow(user, id);
        const isGlobalAdmin = user.role === client_1.Role.ADMIN || user.role === client_1.Role.SUPER_ADMIN;
        if (!isGlobalAdmin) {
            await this.assertWithinCropWindow(cropCycle, 'delete');
        }
        return this.prisma.cropCycle.update({ where: { id }, data: { deletedAt: new Date() } });
    }
    async submitToAdvisor(user, id, dto) {
        const cropCycle = await this.findOneOrThrow(user, id);
        let targetAdvisorId = dto?.advisorId;
        if (!targetAdvisorId) {
            const assignment = await this.prisma.advisorAssignment.findFirst({
                where: { farmerId: user.id, status: client_1.AdvisorAssignmentStatus.ACTIVE, deletedAt: null },
            });
            if (assignment) {
                targetAdvisorId = assignment.advisorId;
            }
        }
        if (!targetAdvisorId) {
            throw new common_1.BadRequestException('Please select a certified Crop Doctor to adopt and supervise this crop.');
        }
        if (cropCycle.assignedAdvisorId &&
            (cropCycle.advisorReviewStatus === client_1.CropAdvisorReviewStatus.ACCEPTED ||
                cropCycle.advisorReviewStatus === client_1.CropAdvisorReviewStatus.PENDING)) {
            if (cropCycle.assignedAdvisorId === targetAdvisorId) {
                throw new common_1.BadRequestException('This crop is already under care or pending review with this Crop Doctor.');
            }
            throw new common_1.BadRequestException('This crop is already linked with another Crop Doctor. Only one Crop Doctor can supervise a crop at a time.');
        }
        const advisor = await this.prisma.user.findFirst({
            where: { id: targetAdvisorId, deletedAt: null },
            select: {
                id: true,
                name: true,
                specializedCategories: true,
                specializedCrops: true,
            },
        });
        if (!advisor) {
            throw new common_1.NotFoundException('Selected Crop Doctor / Advisor was not found.');
        }
        if (advisor.specializedCategories && advisor.specializedCategories.length > 0 && cropCycle.category) {
            if (!advisor.specializedCategories.includes(cropCycle.category)) {
                throw new common_1.BadRequestException(`Doctor ${advisor.name} specializes in other crop categories and does not accept ${cropCycle.category} crops.`);
            }
        }
        const farmerComment = dto?.notes?.trim();
        if (cropCycle.notes?.includes(`[WITHDRAWN_FROM_DOCTOR:${targetAdvisorId}]`)) {
            throw new common_1.ForbiddenException(`This crop was previously withdrawn from Dr. ${advisor.name} and cannot be re-added to the same doctor. Please select another doctor.`);
        }
        const pendingWithdrawnMatch = cropCycle.notes?.match(new RegExp(`\\[WITHDRAWAL_PENDING:${targetAdvisorId}\\|[^|]+\\|([^\\]]+)\\]`));
        if (pendingWithdrawnMatch) {
            const expiresUndo = new Date(pendingWithdrawnMatch[1]);
            if (new Date() > expiresUndo) {
                const finalizedNotes = (cropCycle.notes || '').replace(pendingWithdrawnMatch[0], `[WITHDRAWN_FROM_DOCTOR:${targetAdvisorId}]`);
                await this.prisma.cropCycle.update({ where: { id }, data: { notes: finalizedNotes } });
                throw new common_1.ForbiddenException(`This crop was previously withdrawn from Dr. ${advisor.name} and the 7-day safety window has expired. It cannot be re-added to the same doctor. Please select another doctor.`);
            }
        }
        const activeSub = await this.prisma.advisorSubscription.findFirst({
            where: {
                farmerId: user.id,
                status: client_1.SubscriptionPlanStatus.ACTIVE,
                endDate: { gt: new Date() },
                advisorAssignment: { advisorId: targetAdvisorId },
            },
            select: { id: true, notes: true },
        });
        if (dto?.hiringModel === client_1.HiringModelType.MONTHLY_SUBSCRIPTION && activeSub) {
            const tierCropsMatch = activeSub.notes?.match(/\[(?:MONTHLY|UPGRADE)_TIER:\d+\|CROPS:(\d+)/);
            const maxIncluded = tierCropsMatch
                ? Number(tierCropsMatch[1])
                : Number(advisor.monthlyIncludedCrops ?? 3);
            const farmerActiveMonthlyCrops = await this.prisma.cropCycle.count({
                where: {
                    assignedAdvisorId: targetAdvisorId,
                    plot: { farm: { ownerId: user.id, deletedAt: null } },
                    deletedAt: null,
                    status: { notIn: [client_1.CropStatus.COMPLETED, client_1.CropStatus.DEACTIVE, client_1.CropStatus.FAILED] },
                    stage: { not: client_1.CropCycleStage.COMPLETED },
                    hiringModel: client_1.HiringModelType.MONTHLY_SUBSCRIPTION,
                    advisorReviewStatus: { in: [client_1.CropAdvisorReviewStatus.PENDING, client_1.CropAdvisorReviewStatus.ACCEPTED] },
                },
            });
            if (farmerActiveMonthlyCrops >= maxIncluded) {
                throw new common_1.ForbiddenException(`Your Monthly Plan limit (${maxIncluded} active crops) is full. Please upgrade your Monthly Plan or add this crop as a Seasonal (Crop-Wise) Care plan.`);
            }
        }
        if (activeSub) {
            const subRec = await this.prisma.advisorSubscription.findUnique({ where: { id: activeSub.id } });
            const sleepMatch = subRec?.notes?.match(/\[SLEEP_MODE:([^|]+)\|(\d+)\]/);
            if (sleepMatch) {
                const pausedDays = parseInt(sleepMatch[2], 10);
                const newEndDate = new Date(Date.now() + pausedDays * 24 * 60 * 60 * 1000);
                const cleanNotes = subRec.notes.replace(sleepMatch[0], '').trim();
                await this.prisma.advisorSubscription.update({
                    where: { id: activeSub.id },
                    data: {
                        endDate: newEndDate,
                        notes: cleanNotes,
                    },
                });
            }
        }
        const shouldAutoAccept = Boolean(dto?.autoActivate);
        try {
            const existingAssignment = await this.prisma.advisorAssignment.findFirst({
                where: { advisorId: targetAdvisorId, farmerId: user.id, deletedAt: null },
            });
            if (!existingAssignment) {
                await this.prisma.advisorAssignment.create({
                    data: {
                        advisorId: targetAdvisorId,
                        farmerId: user.id,
                        status: client_1.AdvisorAssignmentStatus.ACTIVE,
                        startDate: new Date(),
                        notes: `Doctor hired for "${cropCycle.cropName}"`,
                    },
                });
            }
            else if (existingAssignment.status !== client_1.AdvisorAssignmentStatus.ACTIVE) {
                await this.prisma.advisorAssignment.update({
                    where: { id: existingAssignment.id },
                    data: { status: client_1.AdvisorAssignmentStatus.ACTIVE, startDate: new Date() },
                });
            }
        }
        catch (err) {
            this.logger.warn(`Could not ensure active AdvisorAssignment on crop submit: ${err?.message || err}`);
        }
        const baseCleanedNotes = (farmerComment || cropCycle.notes || '').replace(/\[ADMIN_DECLINE_REVIEW:[^\]]+\]/g, '').trim() || null;
        const updated = await this.prisma.cropCycle.update({
            where: { id },
            data: {
                assignedAdvisorId: targetAdvisorId,
                hiringModel: dto?.hiringModel ?? client_1.HiringModelType.PER_CROP,
                subscriptionId: activeSub ? activeSub.id : undefined,
                notes: baseCleanedNotes,
                advisorReviewStatus: shouldAutoAccept
                    ? client_1.CropAdvisorReviewStatus.ACCEPTED
                    : client_1.CropAdvisorReviewStatus.PENDING,
                submittedToAdvisorAt: new Date(),
                advisorAcceptedAt: shouldAutoAccept ? new Date() : null,
            },
        });
        if (shouldAutoAccept) {
            await this.notificationsService.create(user.id, client_1.NotificationType.SYSTEM, '👨‍⚕️ Doctor Care Active!', `Dr. ${advisor.name} is now supervising "${updated.cropName}". Direct calling, chat, and custom spray schedules are unlocked!`, { cropCycleId: updated.id, advisorId: targetAdvisorId, status: 'ACCEPTED' });
            await this.notificationsService.create(targetAdvisorId, client_1.NotificationType.SYSTEM, '👨‍⚕️ New Crop In Your Care', `${user.name} added "${updated.cropName}" under your active Doctor Care. Full supervision is active.`, { cropCycleId: updated.id, farmerId: user.id, status: 'ACCEPTED' });
        }
        else {
            const notifMessage = farmerComment
                ? `${user.name} submitted "${updated.cropName}" for your professional supervision.\nFarmer Note: "${farmerComment}"`
                : `${user.name} sent "${updated.cropName}" for your professional supervision. Accept to add it to your roster.`;
            await this.notificationsService.create(targetAdvisorId, client_1.NotificationType.SYSTEM, 'New crop adoption request', notifMessage, { cropCycleId: updated.id, farmerId: user.id, farmerNotes: farmerComment });
        }
        return updated;
    }
    async cancelSubmission(user, id) {
        const cropCycle = await this.findOneOrThrow(user, id);
        if (cropCycle.advisorReviewStatus !== client_1.CropAdvisorReviewStatus.PENDING) {
            throw new common_1.BadRequestException('Only a request still awaiting your advisor\'s response can be cancelled.');
        }
        return this.prisma.cropCycle.update({
            where: { id },
            data: {
                advisorReviewStatus: client_1.CropAdvisorReviewStatus.NONE,
                assignedAdvisorId: null,
                submittedToAdvisorAt: null,
                advisorAcceptedAt: null,
            },
        });
    }
    async withdrawFromAdvisor(user, id) {
        const cropCycle = await this.findOneOrThrow(user, id);
        if (cropCycle.advisorReviewStatus !== client_1.CropAdvisorReviewStatus.ACCEPTED || !cropCycle.assignedAdvisorId) {
            throw new common_1.BadRequestException('Only active crops currently under Doctor Care can be withdrawn.');
        }
        const previousAdvisorId = cropCycle.assignedAdvisorId;
        const now = new Date();
        const expiresUndoAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
        const withdrawalTag = `\n[WITHDRAWAL_PENDING:${previousAdvisorId}|${now.toISOString()}|${expiresUndoAt.toISOString()}]`;
        const updated = await this.prisma.cropCycle.update({
            where: { id },
            data: {
                advisorReviewStatus: client_1.CropAdvisorReviewStatus.NONE,
                assignedAdvisorId: null,
                notes: (cropCycle.notes || '') + withdrawalTag,
            },
        });
        await this.notificationsService.create(previousAdvisorId, client_1.NotificationType.SYSTEM, 'Crop Withdrawn from Care', `${user.name} withdrew "${cropCycle.cropName}" from doctor care.`, { cropCycleId: id, farmerId: user.id });
        await this.checkAndAutoPauseDoctorPlan(user.id, previousAdvisorId, id);
        return updated;
    }
    async resumeCare(user, id) {
        const cropCycle = await this.findOneOrThrow(user, id);
        const match = cropCycle.notes?.match(/\[WITHDRAWAL_PENDING:([^|]+)\|([^|]+)\|([^\]]+)\]/);
        if (!match) {
            throw new common_1.BadRequestException('No pending withdrawal found for this crop.');
        }
        const [fullTag, advisorId, , expiresUndoAtStr] = match;
        const expiresUndoAt = new Date(expiresUndoAtStr);
        if (new Date() > expiresUndoAt) {
            const finalizedNotes = (cropCycle.notes || '').replace(fullTag, `[WITHDRAWN_FROM_DOCTOR:${advisorId}]`);
            await this.prisma.cropCycle.update({ where: { id }, data: { notes: finalizedNotes } });
            throw new common_1.BadRequestException('The 7-day safety window to resume care has expired. This crop cannot be re-added to this doctor.');
        }
        const cleanNotes = (cropCycle.notes || '').replace(fullTag, '').trim();
        const updated = await this.prisma.cropCycle.update({
            where: { id },
            data: {
                assignedAdvisorId: advisorId,
                advisorReviewStatus: client_1.CropAdvisorReviewStatus.ACCEPTED,
                notes: cleanNotes,
            },
        });
        await this.notificationsService.create(advisorId, client_1.NotificationType.SYSTEM, 'Crop Care Resumed', `${user.name} resumed doctor care for "${cropCycle.cropName}".`, { cropCycleId: id, farmerId: user.id });
        return updated;
    }
    async acceptByAdvisor(user, id, dto) {
        const cropCycle = await this.prisma.cropCycle.findFirst({
            where: { id, deletedAt: null },
            include: { plot: { include: { farm: { include: { owner: { select: { id: true, name: true } } } } } } },
        });
        if (!cropCycle) {
            throw new common_1.NotFoundException('Crop cycle not found.');
        }
        if (cropCycle.advisorReviewStatus !== client_1.CropAdvisorReviewStatus.PENDING) {
            throw new common_1.BadRequestException('This crop has not been submitted for review.');
        }
        const farmerId = cropCycle.plot.farm.ownerId;
        const farmerName = cropCycle.plot.farm.owner?.name || 'Farmer';
        if (cropCycle.assignedAdvisorId && cropCycle.assignedAdvisorId !== user.id) {
            throw new common_1.ForbiddenException('This crop adoption request was submitted to another advisor.');
        }
        const existingAssignment = await this.prisma.advisorAssignment.findFirst({
            where: { advisorId: user.id, farmerId, deletedAt: null },
        });
        if (!existingAssignment) {
            await this.prisma.advisorAssignment.create({
                data: {
                    advisorId: user.id,
                    farmerId,
                    status: client_1.AdvisorAssignmentStatus.ACTIVE,
                    startDate: new Date(),
                    notes: `Auto-linked on crop adoption for "${cropCycle.cropName}"`,
                },
            });
        }
        else if (existingAssignment.status !== client_1.AdvisorAssignmentStatus.ACTIVE) {
            await this.prisma.advisorAssignment.update({
                where: { id: existingAssignment.id },
                data: { status: client_1.AdvisorAssignmentStatus.ACTIVE, startDate: new Date() },
            });
        }
        const cleanedNotesAfterEscrow = await this.releasePaymentEscrowIfPending(cropCycle, farmerId, farmerName);
        const updateData = {
            assignedAdvisorId: user.id,
            advisorReviewStatus: client_1.CropAdvisorReviewStatus.ACCEPTED,
            advisorAcceptedAt: new Date(),
            notes: (cleanedNotesAfterEscrow || '').replace(/\[ADMIN_DECLINE_REVIEW:[^\]]+\]/g, '').trim() || null,
        };
        if (cropCycle.hiringModel !== client_1.HiringModelType.PAY_PER_CONSULTATION) {
            if (dto?.plantCount !== undefined && dto?.plantCount !== null) {
                const parsedPlants = Number(dto.plantCount);
                if (!isNaN(parsedPlants) && parsedPlants > 0) {
                    updateData.plantCount = Math.round(parsedPlants);
                }
            }
            if (dto?.stage && Object.values(client_1.CropCycleStage).includes(dto.stage)) {
                updateData.stage = dto.stage;
            }
        }
        const updated = await this.prisma.cropCycle.update({
            where: { id },
            data: updateData,
        });
        await this.notificationsService.create(farmerId, client_1.NotificationType.SYSTEM, 'Crop Accepted by Doctor', `Your crop "${cropCycle.cropName}" is accepted by Dr. ${user.name}. Your doctor is preparing your care schedule & 1st dose.`, { cropCycleId: updated.id, advisorId: user.id, status: 'ACCEPTED' });
        return updated;
    }
    async updateAssignedSchedule(user, id, assignedSchedule) {
        const cropCycle = await this.prisma.cropCycle.findFirst({
            where: { id, deletedAt: null },
            include: { plot: { include: { farm: true } } },
        });
        if (!cropCycle) {
            throw new common_1.NotFoundException('Crop cycle not found.');
        }
        if (cropCycle.advisorReviewStatus !== client_1.CropAdvisorReviewStatus.ACCEPTED) {
            throw new common_1.BadRequestException('You can only schedule crops that are under active advisor review.');
        }
        if (user.role === client_1.Role.ADVISOR) {
            await this.advisorAssignmentService.assertAdvisorAssignedToFarmer(user.id, cropCycle.plot.farm.ownerId);
        }
        else if (cropCycle.plot.farm.ownerId !== user.id && user.role !== client_1.Role.ADMIN && user.role !== client_1.Role.SUPER_ADMIN) {
            throw new common_1.NotFoundException('Crop cycle not found.');
        }
        const updated = await this.prisma.cropCycle.update({ where: { id }, data: { assignedSchedule } });
        await this.syncAssignedScheduleToSprayItems(cropCycle.id, cropCycle.sowingDate, assignedSchedule, user.id);
        await this.notificationsService.create(cropCycle.plot.farm.ownerId, client_1.NotificationType.SPRAY_REMINDER, '✅ Requirement Completed!', `Dr. ${user.name} has completed your agronomy requirement for "${cropCycle.cropName}" and published your day-wise treatment plan. Please review and confirm your experience.`, { cropCycleId: cropCycle.id, advisorId: user.id, action: 'CONFIRM_REVIEW' });
        return updated;
    }
    async completeRequirement(user, id, notes, schedule, solutionTitle, solutionDosage, solutionDate) {
        const cropCycle = await this.prisma.cropCycle.findFirst({
            where: { id, deletedAt: null },
            include: { plot: { include: { farm: true } }, assignedAdvisor: true },
        });
        if (!cropCycle) {
            throw new common_1.NotFoundException('Crop cycle not found.');
        }
        if (user.role === client_1.Role.ADVISOR && cropCycle.assignedAdvisorId && cropCycle.assignedAdvisorId !== user.id) {
            throw new common_1.ForbiddenException('You are not assigned to this crop.');
        }
        const farmerId = cropCycle.plot.farm.ownerId;
        let completionTag = `\n[REQUIREMENT_COMPLETED: ${new Date().toISOString()} by Dr. ${user.name}${notes ? ` - ${notes}` : ''}]`;
        if (solutionTitle || solutionDosage) {
            const cleanTitle = (solutionTitle || 'Doctor Prescription').trim();
            const cleanDosage = (solutionDosage || '').trim();
            completionTag += `\n[DOCTOR_SOLUTION: ${new Date().toISOString()} | ${cleanTitle} | ${cleanDosage}]`;
            if (cropCycle.hiringModel === 'PAY_PER_CONSULTATION') {
                completionTag += `\n[SINGLE_CONSULTATION_LOCKED: true]`;
            }
            const targetDate = solutionDate && !isNaN(Date.parse(solutionDate)) ? new Date(solutionDate) : new Date();
            await this.prisma.cropActivitySchedule.create({
                data: {
                    cropCycleId: id,
                    activityType: 'SPRAY',
                    title: cleanTitle,
                    description: cleanDosage || 'Apply doctor recommended prescription as directed.',
                    scheduledDate: targetDate,
                    status: 'PENDING',
                    createdByAdvisorId: user.id,
                },
            });
        }
        const updatedNotes = cropCycle.notes ? `${cropCycle.notes}${completionTag}` : completionTag.trim();
        let updatedSchedule = cropCycle.assignedSchedule;
        if (schedule && schedule.trim()) {
            updatedSchedule = schedule.trim();
            await this.syncAssignedScheduleToSprayItems(cropCycle.id, cropCycle.sowingDate, updatedSchedule, user.id);
        }
        const updated = await this.prisma.cropCycle.update({
            where: { id },
            data: {
                notes: updatedNotes,
                assignedSchedule: updatedSchedule,
            },
        });
        const notifBody = (solutionTitle || solutionDosage)
            ? `Dr. ${user.name} has provided a prescription solution for "${cropCycle.cropName}". It has been added to your Crop Activities as Pending. Please review and confirm your experience.`
            : `Dr. ${user.name} has completed your agronomy requirement for "${cropCycle.cropName}". Your diagnosis and advisory are ready. Please review and confirm your experience.`;
        await this.notificationsService.create(farmerId, client_1.NotificationType.SYSTEM, '✅ Doctor Solution Ready!', notifBody, { cropCycleId: id, advisorId: user.id, action: 'CONFIRM_REVIEW' });
        return updated;
    }
    async rateAdvisor(user, id, rating, feedback) {
        if (rating < 1 || rating > 5) {
            throw new common_1.BadRequestException('Rating must be between 1 and 5 stars.');
        }
        const cropCycle = await this.prisma.cropCycle.findFirst({
            where: { id, deletedAt: null },
            include: { plot: { include: { farm: true } }, assignedAdvisor: true },
        });
        if (!cropCycle) {
            throw new common_1.NotFoundException('Crop cycle not found.');
        }
        const farmerId = cropCycle.plot.farm.ownerId;
        if (farmerId !== user.id && user.role !== client_1.Role.ADMIN && user.role !== client_1.Role.SUPER_ADMIN) {
            throw new common_1.ForbiddenException('Only the crop owner can rate this consultation.');
        }
        const advisorId = cropCycle.assignedAdvisorId;
        if (!advisorId) {
            throw new common_1.BadRequestException('No advisor assigned to this crop.');
        }
        const ratingTag = `\n[FARMER_CONFIRMED_REVIEW: ${rating} Stars on ${new Date().toISOString()}${feedback ? ` - "${feedback}"` : ''}]`;
        const updatedNotes = cropCycle.notes ? `${cropCycle.notes}${ratingTag}` : ratingTag.trim();
        await this.prisma.cropCycle.update({
            where: { id },
            data: { notes: updatedNotes },
        });
        await this.prisma.cropProblem.create({
            data: {
                cropCycleId: cropCycle.id,
                reportedById: user.id,
                assignedAdvisorId: advisorId,
                title: `Advisory Consultation Review: ${cropCycle.cropName}`,
                description: `Farmer confirmed requirement completion for ${cropCycle.cropName}.`,
                status: client_1.CropProblemStatus.RESOLVED,
                resolvedAt: new Date(),
                advisorResponse: `Requirement completed & advisory provided.`,
                farmerRating: rating,
                farmerFeedback: feedback || 'Requirement completed successfully.',
            },
        });
        await this.notificationsService.create(advisorId, client_1.NotificationType.SYSTEM, '⭐ Farmer Review & Confirmation Received', `${user.name} confirmed your completed advisory for "${cropCycle.cropName}" and rated you ${rating}/5 stars${feedback ? `: "${feedback}"` : ''}.`, { cropCycleId: id, rating, farmerId: user.id });
        return {
            success: true,
            message: `Thank you! Your ${rating}-Star review and requirement confirmation have been recorded.`,
        };
    }
    async syncAssignedScheduleToSprayItems(cropCycleId, sowingDate, assignedScheduleStr, advisorId) {
        if (!assignedScheduleStr)
            return;
        const nowIst = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
        const baseUtcYear = nowIst.getUTCFullYear();
        const baseUtcMonth = nowIst.getUTCMonth();
        const baseUtcDay = nowIst.getUTCDate();
        const lines = assignedScheduleStr
            .split('\n')
            .map((l) => l.trim())
            .filter((l) => l.length > 0 && !l.toLowerCase().includes('schedule') && !l.toLowerCase().includes('plan'));
        await this.prisma.spraySchedule.deleteMany({
            where: { cropCycleId },
        });
        for (let idx = 0; idx < lines.length; idx += 1) {
            const line = lines[idx];
            const dayMatch = line.match(/(?:\[?Day\s*(\d+).*?\]?:\s*)(.*)/i);
            let taskName = line;
            let dayOffset = idx * 5;
            if (dayMatch) {
                const dayNum = parseInt(dayMatch[1], 10) || (idx + 1);
                dayOffset = dayNum - 1;
                taskName = dayMatch[2].trim();
            }
            const scheduledDate = new Date(Date.UTC(baseUtcYear, baseUtcMonth, baseUtcDay + dayOffset));
            if (taskName) {
                await this.prisma.spraySchedule.create({
                    data: {
                        cropCycleId,
                        recommendedProduct: taskName,
                        scheduledDate,
                        createdByAdvisorId: advisorId,
                    },
                }).catch(() => undefined);
                await this.prisma.cropActivitySchedule.create({
                    data: {
                        cropCycleId,
                        title: taskName,
                        activityType: 'SPRAY',
                        scheduledDate,
                        createdByAdvisorId: advisorId,
                    },
                }).catch(() => undefined);
            }
        }
    }
    async rejectByAdvisor(user, id, reason) {
        const cropCycle = await this.prisma.cropCycle.findFirst({
            where: { id, deletedAt: null },
            include: { plot: { include: { farm: { include: { owner: { select: { id: true, name: true } } } } } } },
        });
        if (!cropCycle) {
            throw new common_1.NotFoundException('Crop cycle not found.');
        }
        if (cropCycle.advisorReviewStatus !== client_1.CropAdvisorReviewStatus.PENDING) {
            throw new common_1.BadRequestException('This crop has not been submitted for review.');
        }
        const farmerId = cropCycle.plot.farm.ownerId;
        const farmerName = cropCycle.plot.farm.owner?.name || 'Farmer';
        if (cropCycle.assignedAdvisorId && cropCycle.assignedAdvisorId !== user.id) {
            throw new common_1.ForbiddenException('This crop adoption request was submitted to another advisor.');
        }
        const cleanReason = (reason || 'Crop specialty mismatch / unavailable').replace(/[\|\[\]]/g, '').trim();
        const escrowMatch = cropCycle.notes?.match(/\[ESCROW_PAYOUT:([^\|\]]+)/);
        const escrowReqId = escrowMatch ? escrowMatch[1].trim() : '';
        const existingNotesWithoutOldDecline = (cropCycle.notes || '').replace(/\[ADMIN_DECLINE_REVIEW:[^\]]+\]/g, '').trim();
        const declineTag = `[ADMIN_DECLINE_REVIEW:${user.id}|${(user.name || 'Doctor').replace(/[\|\[\]]/g, '')}|${escrowReqId}|${cleanReason}|${new Date().toISOString()}]`;
        const nextNotes = [existingNotesWithoutOldDecline, declineTag].filter(Boolean).join('\n');
        const updated = await this.prisma.cropCycle.update({
            where: { id },
            data: {
                advisorReviewStatus: client_1.CropAdvisorReviewStatus.NONE,
                assignedAdvisorId: null,
                submittedToAdvisorAt: null,
                advisorAcceptedAt: null,
                notes: nextNotes,
            },
        });
        await this.notificationsService.create(farmerId, client_1.NotificationType.SYSTEM, 'Crop Sent to Admin Review', `Dr. ${user.name} requested to decline "${cropCycle.cropName}" (${cleanReason}). Admin will assign a compatible Crop Doctor or approve a refund shortly.`, { cropCycleId: id, advisorId: user.id, escrowRequestId: escrowReqId || undefined });
        const admins = await this.prisma.user.findMany({
            where: { roles: { hasSome: [client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN] }, deletedAt: null },
            select: { id: true },
        });
        await Promise.all(admins.map((admin) => this.notificationsService.create(admin.id, client_1.NotificationType.SYSTEM, 'Doctor Declined Crop — Admin Action Needed', `Dr. ${user.name} declined "${cropCycle.cropName}" for farmer ${farmerName} (${cleanReason}). Open Admin Decline Reviews to reassign a compatible doctor or refund.`, { cropCycleId: id, farmerId, declinedAdvisorId: user.id, escrowRequestId: escrowReqId || undefined })));
        return updated;
    }
    async listDeclineReviewsForAdmin() {
        return this.prisma.cropCycle.findMany({
            where: {
                deletedAt: null,
                notes: { contains: '[ADMIN_DECLINE_REVIEW:' },
            },
            include: {
                plot: {
                    include: {
                        farm: {
                            include: {
                                owner: { select: { id: true, name: true, mobile: true, kingId: true } },
                            },
                        },
                    },
                },
            },
            orderBy: { updatedAt: 'desc' },
        });
    }
    async resolveDeclineReviewByAdmin(admin, id, dto) {
        const cropCycle = await this.prisma.cropCycle.findFirst({
            where: { id, deletedAt: null },
            include: { plot: { include: { farm: { include: { owner: { select: { id: true, name: true } } } } } } },
        });
        if (!cropCycle)
            throw new common_1.NotFoundException('Crop cycle not found.');
        const farmerId = cropCycle.plot.farm.ownerId;
        const farmerName = cropCycle.plot.farm.owner?.name || 'Farmer';
        const escrowMatch = cropCycle.notes?.match(/\[ESCROW_PAYOUT:([^\|\]]+)/);
        const declineMatch = cropCycle.notes?.match(/\[ADMIN_DECLINE_REVIEW:([^|]*)\|([^|]*)\|([^|]*)\|([^|\]]*)/);
        const requestId = escrowMatch?.[1]?.trim() || declineMatch?.[3]?.trim() || '';
        const stripReviewTags = (cropCycle.notes || '').replace(/\[ADMIN_DECLINE_REVIEW:[^\]]+\]/g, '').trim();
        if (dto.action === 'REASSIGN') {
            if (!dto.newAdvisorId) {
                throw new common_1.BadRequestException('Please select a compatible Crop Doctor to reassign this crop.');
            }
            const newDoc = await this.prisma.user.findFirst({
                where: { id: dto.newAdvisorId, deletedAt: null },
                select: { id: true, name: true, isSeniorDoctor: true, kingId: true },
            });
            if (!newDoc)
                throw new common_1.NotFoundException('Selected Crop Doctor not found.');
            await this.advisorAssignmentService.requestSpecificAdvisor(farmerId, newDoc.id, undefined, {
                bypassUnassignedCropCheck: true,
                forceActive: true,
            });
            if (requestId) {
                await this.prisma.farmerPlanPaymentRequest.updateMany({
                    where: { id: requestId },
                    data: {
                        selectedDoctorId: newDoc.isSeniorDoctor ? newDoc.id : null,
                        selectedAdvisorId: !newDoc.isSeniorDoctor ? newDoc.id : null,
                        doctorKingId: newDoc.isSeniorDoctor ? newDoc.kingId : null,
                        advisorKingId: !newDoc.isSeniorDoctor ? newDoc.kingId : null,
                    },
                });
            }
            const updated = await this.prisma.cropCycle.update({
                where: { id },
                data: {
                    assignedAdvisorId: newDoc.id,
                    advisorReviewStatus: client_1.CropAdvisorReviewStatus.PENDING,
                    submittedToAdvisorAt: new Date(),
                    advisorAcceptedAt: null,
                    notes: stripReviewTags || null,
                },
            });
            await Promise.all([
                this.notificationsService.create(farmerId, client_1.NotificationType.SYSTEM, 'Compatible Crop Doctor Assigned', `Admin assigned Dr. ${newDoc.name} to "${cropCycle.cropName}" at no extra cost. Sent to doctor's pending list for 1st dose.`, { cropCycleId: id, advisorId: newDoc.id }),
                this.notificationsService.create(newDoc.id, client_1.NotificationType.SYSTEM, `Admin Assigned Crop: ${cropCycle.cropName}`, `Admin reassigned "${cropCycle.cropName}" (${farmerName}) to your pending queue. Please review & prescribe the 1st dose.`, { cropCycleId: id, farmerId }),
            ]);
            return { action: 'REASSIGNED', cropCycle: updated, newDoctor: newDoc };
        }
        let refundedAmount = 0;
        if (requestId) {
            const paymentReq = await this.prisma.farmerPlanPaymentRequest.findUnique({ where: { id: requestId } });
            if (paymentReq && Number(paymentReq.amount) > 0) {
                const alreadyRefunded = await this.prisma.walletTransaction.findFirst({
                    where: { reason: { contains: `(RefundRef: ${requestId})` } },
                    select: { id: true },
                });
                if (!alreadyRefunded) {
                    refundedAmount = Number(paymentReq.amount);
                    await this.walletService.credit(farmerId, refundedAmount, `Refund for "${cropCycle.cropName}" Crop Care after Doctor decline (Approved by Admin ${admin.name}) (RefundRef: ${requestId})`, { relatedUserId: admin.id });
                    await this.prisma.farmerPlanPaymentRequest.update({
                        where: { id: requestId },
                        data: {
                            status: 'REJECTED',
                            rejectedAt: new Date(),
                            rejectionReason: dto.notes?.trim() || 'Refunded by Admin after doctor declined crop.',
                        },
                    });
                }
            }
        }
        const cleanedAll = stripReviewTags.replace(/\[ESCROW_PAYOUT:[^\]]+\]/g, '').trim() || null;
        const updated = await this.prisma.cropCycle.update({
            where: { id },
            data: {
                assignedAdvisorId: null,
                advisorReviewStatus: client_1.CropAdvisorReviewStatus.NONE,
                submittedToAdvisorAt: null,
                advisorAcceptedAt: null,
                notes: cleanedAll,
            },
        });
        await this.notificationsService.create(farmerId, client_1.NotificationType.SYSTEM, 'Crop Care Payment Refunded', refundedAmount > 0
            ? `Admin approved refund of ₹${refundedAmount} to your FarmsKing Wallet for "${cropCycle.cropName}".`
            : `Admin resolved the decline request for "${cropCycle.cropName}".`, { cropCycleId: id, refundedAmount });
        return { action: 'REFUNDED', refundedAmount, cropCycle: updated };
    }
    async listPendingForAdvisor(user) {
        return this.prisma.cropCycle.findMany({
            where: {
                deletedAt: null,
                status: { notIn: [client_1.CropStatus.COMPLETED, client_1.CropStatus.DEACTIVE] },
                advisorReviewStatus: client_1.CropAdvisorReviewStatus.PENDING,
                assignedAdvisorId: user.id,
            },
            include: {
                plot: {
                    select: {
                        id: true,
                        name: true,
                        area: true,
                        areaUnit: true,
                        soilType: true,
                        irrigationType: true,
                        waterSource: true,
                        farm: {
                            select: {
                                id: true,
                                name: true,
                                totalArea: true,
                                areaUnit: true,
                                soilType: true,
                                irrigationSource: true,
                                ownerId: true,
                                owner: { select: { id: true, name: true, mobile: true, village: true, district: true, state: true, sprayTankSizeL: true, soilType: true, waterType: true } },
                            },
                        },
                    },
                },
            },
            orderBy: { submittedToAdvisorAt: 'desc' },
        });
    }
    async listAcceptedForAdvisor(user) {
        return this.prisma.cropCycle.findMany({
            where: {
                deletedAt: null,
                status: { notIn: [client_1.CropStatus.COMPLETED, client_1.CropStatus.DEACTIVE] },
                advisorReviewStatus: client_1.CropAdvisorReviewStatus.ACCEPTED,
                assignedAdvisorId: user.id,
            },
            include: {
                plot: {
                    select: {
                        id: true,
                        name: true,
                        area: true,
                        areaUnit: true,
                        soilType: true,
                        irrigationType: true,
                        waterSource: true,
                        farm: {
                            select: {
                                id: true,
                                name: true,
                                totalArea: true,
                                areaUnit: true,
                                soilType: true,
                                irrigationSource: true,
                                ownerId: true,
                                owner: { select: { id: true, name: true, mobile: true, village: true, district: true, state: true, sprayTankSizeL: true, soilType: true, waterType: true } },
                            },
                        },
                    },
                },
            },
            orderBy: { advisorAcceptedAt: 'desc' },
        });
    }
    async getFullCropActivities(user, id) {
        const cropCycle = await this.prisma.cropCycle.findFirst({
            where: { id, deletedAt: null },
            include: {
                plot: { include: { farm: true } },
                assignedAdvisor: { select: { id: true, name: true } },
            },
        });
        if (!cropCycle) {
            throw new common_1.NotFoundException('Crop cycle not found.');
        }
        const farmerOwnerId = cropCycle.plot.farm.ownerId;
        const isAdmin = user.role === client_1.Role.ADMIN || user.role === client_1.Role.SUPER_ADMIN;
        const isAdvisorRole = user.role === client_1.Role.ADVISOR ||
            (Array.isArray(user.roles) && user.roles.includes(client_1.Role.ADVISOR));
        const isDoctorView = isAdvisorRole && !isAdmin && farmerOwnerId !== user.id;
        const isCropAssignedToThisDoctor = cropCycle.assignedAdvisorId === user.id;
        if (!isAdmin) {
            if (cropCycle.assignedAdvisorId === user.id) {
            }
            else if (isAdvisorRole) {
                await this.advisorAssignmentService.assertAdvisorAssignedToFarmer(user.id, farmerOwnerId);
            }
            else {
                await this.findOneOrThrow(user, id);
            }
        }
        const [expenses, sales, saleBills, labourWork, sprays, fertilizerUsages, irrigations, harvests, activitySchedules, spraySchedules, cropProblems,] = await Promise.all([
            this.prisma.expense.findMany({
                where: { cropCycleId: id, deletedAt: null },
                include: { category: { select: { labelEn: true } } },
                orderBy: { expenseDate: 'desc' },
            }),
            this.prisma.sale.findMany({
                where: { cropCycleId: id, deletedAt: null },
                include: { customer: { select: { name: true } }, items: true },
                orderBy: { saleDate: 'desc' },
            }),
            this.prisma.saleBill.findMany({
                where: { farmerId: farmerOwnerId },
                orderBy: { createdAt: 'desc' },
            }),
            this.prisma.labourWorkEntry.findMany({
                where: { cropCycleId: id, deletedAt: null },
                include: { worker: { select: { name: true } } },
                orderBy: { workDate: 'desc' },
            }),
            this.prisma.spray.findMany({
                where: { cropCycleId: id, deletedAt: null },
                orderBy: { sprayDate: 'desc' },
            }),
            this.prisma.fertilizerUsage.findMany({
                where: { cropCycleId: id, deletedAt: null },
                include: { fertilizer: { select: { name: true } } },
                orderBy: { applicationDate: 'desc' },
            }),
            this.prisma.irrigationRecord.findMany({
                where: { cropCycleId: id, deletedAt: null },
                orderBy: { irrigationDate: 'desc' },
            }),
            this.prisma.harvest.findMany({
                where: { cropCycleId: id, deletedAt: null },
                orderBy: { harvestDate: 'desc' },
            }),
            this.prisma.cropActivitySchedule.findMany({
                where: { cropCycleId: id, deletedAt: null },
                include: { createdByAdvisor: { select: { id: true, name: true, role: true } } },
                orderBy: { scheduledDate: 'desc' },
            }),
            this.prisma.spraySchedule.findMany({
                where: { cropCycleId: id, deletedAt: null },
                include: { createdByAdvisor: { select: { id: true, name: true, role: true } } },
                orderBy: { scheduledDate: 'desc' },
            }),
            this.prisma.cropProblem.findMany({
                where: { cropCycleId: id },
                include: { assignedAdvisor: { select: { id: true, name: true } } },
                orderBy: { createdAt: 'desc' },
            }),
        ]);
        const items = [];
        if (!isDoctorView || isCropAssignedToThisDoctor) {
            items.push({
                id: `life_created_${cropCycle.id}`,
                kind: 'LIFECYCLE',
                sourceLabel: 'Crop Added',
                title: `Crop Registered: ${cropCycle.cropName}${cropCycle.variety ? ` (${cropCycle.variety})` : ''}`,
                details: `${cropCycle.area ? `${cropCycle.area} ${cropCycle.plot.areaUnit || 'Acre'} · ` : ''}Plot: ${cropCycle.plot.name}`,
                date: (cropCycle.sowingDate || cropCycle.createdAt).toISOString(),
                status: 'COMPLETED',
            });
        }
        const doctorName = cropCycle.assignedAdvisor?.name ? `Dr. ${cropCycle.assignedAdvisor.name}` : 'Crop Doctor';
        if (cropCycle.submittedToAdvisorAt && (!isDoctorView || isCropAssignedToThisDoctor)) {
            items.push({
                id: `doc_sent_${cropCycle.id}`,
                kind: 'DOCTOR',
                sourceLabel: 'Crop Doctor',
                title: `Sent Crop to ${doctorName}`,
                details: cropCycle.hiringModel ? `Plan: ${cropCycle.hiringModel.replace(/_/g, ' ')}` : 'Submitted for crop care & guidance',
                date: cropCycle.submittedToAdvisorAt.toISOString(),
                status: 'COMPLETED',
            });
        }
        if (cropCycle.advisorAcceptedAt && (!isDoctorView || isCropAssignedToThisDoctor)) {
            items.push({
                id: `doc_acc_${cropCycle.id}`,
                kind: 'DOCTOR',
                sourceLabel: 'Doctor Accepted',
                title: `${doctorName} Accepted Crop`,
                details: 'Active doctor monitoring & treatment started',
                date: cropCycle.advisorAcceptedAt.toISOString(),
                status: 'COMPLETED',
            });
        }
        if (cropCycle.actualHarvestDate && (!isDoctorView || isCropAssignedToThisDoctor)) {
            items.push({
                id: `life_done_${cropCycle.id}`,
                kind: 'LIFECYCLE',
                sourceLabel: 'Completed',
                title: `Crop Completed: ${cropCycle.cropName}`,
                date: cropCycle.actualHarvestDate.toISOString(),
                status: 'COMPLETED',
            });
        }
        if (!isDoctorView) {
            for (const e of expenses) {
                const qtyTxt = e.quantity ? `${e.quantity} ${e.unit || ''}`.trim() : '';
                items.push({
                    id: `exp_${e.id}`,
                    kind: 'EXPENSE',
                    sourceLabel: 'Input',
                    title: e.category?.labelEn || 'Farm Input',
                    details: qtyTxt || e.description || 'Applied',
                    date: e.expenseDate.toISOString(),
                    status: 'COMPLETED',
                });
            }
            for (const s of sales) {
                const qtySummary = s.items
                    .map((it) => `${it.quantity} ${it.unit}`.trim())
                    .filter(Boolean)
                    .join(', ');
                items.push({
                    id: `sale_${s.id}`,
                    kind: 'SALE',
                    sourceLabel: 'Sale',
                    title: 'Crop Sold',
                    details: qtySummary || 'Harvest Sold',
                    date: s.saleDate.toISOString(),
                    status: 'COMPLETED',
                });
            }
            const cropNameLower = (cropCycle.cropName || '').trim().toLowerCase();
            for (const bill of saleBills) {
                const rawItems = Array.isArray(bill.items) ? bill.items : [];
                const matchingItems = rawItems.filter((it) => it?.cropId === cropCycle.id ||
                    (cropCycle.cropId && it?.cropId === cropCycle.cropId) ||
                    (cropNameLower && String(it?.cropName || '').trim().toLowerCase() === cropNameLower));
                if (matchingItems.length === 0)
                    continue;
                const qtyOnly = matchingItems
                    .map((it) => `${it?.qty ?? ''} ${it?.unit || ''}`.trim())
                    .filter(Boolean)
                    .join(' + ');
                items.push({
                    id: `sb_${bill.id}`,
                    kind: 'SALE',
                    sourceLabel: 'Sale',
                    title: 'Crop Sold',
                    details: qtyOnly || 'Harvest Sold',
                    date: bill.createdAt.toISOString(),
                    status: 'COMPLETED',
                });
            }
            for (const w of labourWork) {
                items.push({
                    id: `lab_${w.id}`,
                    kind: 'LABOUR',
                    sourceLabel: 'Labour',
                    title: w.workType,
                    details: `${w.quantity} ${w.unit}`.trim(),
                    date: w.workDate.toISOString(),
                    status: 'COMPLETED',
                });
            }
        }
        if (!isDoctorView || isCropAssignedToThisDoctor) {
            for (const sp of sprays) {
                items.push({
                    id: `sp_${sp.id}`,
                    kind: 'SPRAY',
                    sourceLabel: 'Spray Log',
                    title: `Spray: ${sp.productName}`,
                    details: [sp.quantity ? `${sp.quantity} ${sp.unit || ''}`.trim() : '', sp.notes].filter(Boolean).join(' · ') || undefined,
                    date: sp.sprayDate.toISOString(),
                    status: 'COMPLETED',
                });
            }
            for (const fu of fertilizerUsages) {
                items.push({
                    id: `fert_${fu.id}`,
                    kind: 'FERTILIZER',
                    sourceLabel: 'Fertilizer',
                    title: `Fertilizer: ${fu.fertilizer?.name || 'Nutrition'}`,
                    details: [`${fu.quantity} ${fu.unit}`, fu.applicationMethod, fu.notes].filter(Boolean).join(' · ') || undefined,
                    date: fu.applicationDate.toISOString(),
                    status: 'COMPLETED',
                });
            }
            for (const ir of irrigations) {
                items.push({
                    id: `irr_${ir.id}`,
                    kind: 'IRRIGATION',
                    sourceLabel: 'Watering',
                    title: `Watering · ${ir.waterSource || ir.method || 'Irrigation'}`,
                    details: [ir.durationMinutes ? `${ir.durationMinutes} min` : '', ir.notes].filter(Boolean).join(' · ') || undefined,
                    date: ir.irrigationDate.toISOString(),
                    status: 'COMPLETED',
                });
            }
        }
        if (!isDoctorView) {
            for (const hv of harvests) {
                items.push({
                    id: `harv_${hv.id}`,
                    kind: 'HARVEST',
                    sourceLabel: 'Harvest',
                    title: `Harvest: ${hv.totalQuantity} ${hv.unit}`,
                    details: hv.notes || undefined,
                    date: hv.harvestDate.toISOString(),
                    status: 'COMPLETED',
                });
            }
        }
        for (const prob of cropProblems) {
            if (prob.title === 'Doctor Consultation Review')
                continue;
            if (isDoctorView) {
                const belongsToThisDoctor = prob.assignedAdvisorId === user.id || (!prob.assignedAdvisorId && isCropAssignedToThisDoctor);
                if (!belongsToThisDoctor)
                    continue;
            }
            const isPending = prob.status === client_1.CropProblemStatus.REPORTED || prob.status === client_1.CropProblemStatus.UNDER_REVIEW;
            items.push({
                id: `sos_${prob.id}`,
                kind: 'SOS',
                sourceLabel: prob.isOneTimeAppointment ? 'Quick Consult' : 'Crop SOS',
                title: `SOS: ${prob.title}`,
                details: [
                    prob.description,
                    prob.assignedAdvisor?.name ? `Dr. ${prob.assignedAdvisor.name}` : '',
                    prob.advisorResponse ? `Rx: ${prob.advisorResponse}` : '',
                    prob.recommendedProduct ? `Product: ${prob.recommendedProduct}` : '',
                ]
                    .filter(Boolean)
                    .join(' · ') || undefined,
                date: prob.createdAt.toISOString(),
                status: isPending ? 'PENDING' : 'COMPLETED',
            });
        }
        for (const sched of activitySchedules) {
            const createdByAdvisorRole = sched.createdByAdvisor?.role === client_1.Role.ADVISOR;
            if (createdByAdvisorRole) {
                if (sched.status !== 'COMPLETED')
                    continue;
                if (isDoctorView && sched.createdByAdvisorId !== user.id)
                    continue;
                items.push({
                    id: `doc_sched_${sched.id}`,
                    kind: 'DOCTOR_DOSE_APPLIED',
                    sourceLabel: 'Doctor Dose Applied',
                    title: sched.title,
                    details: [sched.description, sched.notes].filter(Boolean).join(' · ') || undefined,
                    date: (sched.completedAt || sched.updatedAt || sched.scheduledDate).toISOString(),
                    status: 'COMPLETED',
                });
            }
            else {
                if (isDoctorView && !isCropAssignedToThisDoctor)
                    continue;
                let estExpense;
                let cleanNote;
                if (sched.notes && sched.notes.trim().startsWith('EST_RS:')) {
                    const val = Number(sched.notes.trim().slice(7));
                    if (!Number.isNaN(val) && val > 0)
                        estExpense = val;
                }
                else if (sched.notes) {
                    cleanNote = sched.notes;
                }
                items.push({
                    id: `sched_${sched.id}`,
                    backendScheduleId: sched.id,
                    kind: 'SELF_LOG',
                    sourceLabel: 'Self Log',
                    title: sched.title,
                    details: [sched.description, cleanNote].filter(Boolean).join(' · ') || undefined,
                    estExpense,
                    date: sched.scheduledDate.toISOString(),
                    status: sched.status === 'COMPLETED' ? 'COMPLETED' : 'PENDING',
                    canDelete: sched.createdByAdvisorId === user.id || user.role === client_1.Role.ADVISOR || isAdmin,
                });
            }
        }
        for (const spSched of spraySchedules) {
            if (spSched.status !== 'COMPLETED')
                continue;
            if (isDoctorView && spSched.createdByAdvisorId !== user.id)
                continue;
            items.push({
                id: `doc_sp_${spSched.id}`,
                kind: 'DOCTOR_DOSE_APPLIED',
                sourceLabel: 'Doctor Dose Applied',
                title: `Spray Applied: ${spSched.recommendedProduct || 'Doctor Dose'}`,
                details: [spSched.dosageInstructions, spSched.notes].filter(Boolean).join(' · ') || undefined,
                date: (spSched.updatedAt || spSched.scheduledDate).toISOString(),
                status: 'COMPLETED',
            });
        }
        items.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        return items;
    }
};
exports.CropsService = CropsService;
exports.CropsService = CropsService = CropsService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        plots_service_1.PlotsService,
        farmer_plans_service_1.FarmerPlansService,
        advisor_assignment_service_1.AdvisorAssignmentService,
        notifications_service_1.NotificationsService,
        app_settings_service_1.AppSettingsService,
        wallet_service_1.WalletService])
], CropsService);
//# sourceMappingURL=crops.service.js.map