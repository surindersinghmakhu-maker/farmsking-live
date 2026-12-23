import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { AdvisorAssignmentStatus, CropAdvisorReviewStatus, CropCycleStage, CropProblemStatus, CropStatus, FarmerSubscriptionPlan, HiringModelType, NotificationType, Role, SubscriptionPlanStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PlotsService } from '../plots/plots.service';
import {
  FarmerPlansService,
  FREE_PLAN_MAX_ACTIVE_CROPS,
  FREE_PLAN_MAX_CROPS,
  PREMIUM_PLAN_MAX_ADVISOR_CROPS,
  STANDARD_PLAN_MAX_ADVISOR_CROPS,
} from '../farmer-plans/farmer-plans.service';
import { AdvisorAssignmentService } from '../advisor-assignment/advisor-assignment.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AppSettingsService } from '../app-settings/app-settings.service';
import { WalletService } from '../wallet/wallet.service';
import { AuthUser } from '../../common/types/auth-user.type';
import { generateUniqueCropId } from '../../common/utils/crop-id.util';
import { getEffectiveFarmerId } from '../../common/utils/effective-farmer.util';
import { CreateCropDto } from './dto/create-crop.dto';
import { UpdateCropDto } from './dto/update-crop.dto';
import { SubmitCropToAdvisorDto } from './dto/submit-crop-to-advisor.dto';

const DATE_FIELDS = ['sowingDate', 'transplantDate', 'expectedHarvestDate', 'actualHarvestDate'] as const;

/** Statuses that count as "active" (non-completed) for FREE plan limit check */
const ACTIVE_STATUSES: CropStatus[] = [
  CropStatus.PLANNED,
  CropStatus.ACTIVE,
  CropStatus.HARVESTING,
];

/** Derives the coarse CropStatus from the farmer-facing granular stage, when stage is provided and status isn't explicitly set. */
function statusForStage(stage: CropCycleStage): CropStatus {
  if (stage === CropCycleStage.COMPLETED) return CropStatus.DEACTIVE;
  if (stage === CropCycleStage.HARVESTING) return CropStatus.HARVESTING;
  return CropStatus.ACTIVE;
}

function toDateFields<T extends Partial<Record<(typeof DATE_FIELDS)[number], string>>>(dto: T) {
  const result: Record<string, Date> = {};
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

@Injectable()
export class CropsService {
  private readonly logger = new Logger(CropsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly plotsService: PlotsService,
    private readonly farmerPlansService: FarmerPlansService,
    private readonly advisorAssignmentService: AdvisorAssignmentService,
    private readonly notificationsService: NotificationsService,
    private readonly appSettingsService: AppSettingsService,
    private readonly walletService: WalletService,
  ) {}

  /** Releases any held FarmerPlanPaymentRequest escrow for a crop when accepted by Doctor (idempotent). */
  private async releasePaymentEscrowIfPending(
    cropCycle: { id: string; cropName: string; notes: string | null },
    farmerId: string,
    farmerName: string,
  ): Promise<string | null> {
    const escrowMatch = cropCycle.notes?.match(/\[ESCROW_PAYOUT:([^\|\]]+)(?:\|([0-9.]+))?\]/);
    if (!escrowMatch) return cropCycle.notes ?? null;

    const requestId = escrowMatch[1].trim();
    const cleanedNotes = (cropCycle.notes || '').replace(/\[ESCROW_PAYOUT:[^\]]+\]/g, '').trim() || null;

    const req = await this.prisma.farmerPlanPaymentRequest.findUnique({ where: { id: requestId } });
    if (!req) return cleanedNotes;

    const alreadyPaid = await this.prisma.walletTransaction.findFirst({
      where: { reason: { contains: `(PaymentRef: ${requestId})` } },
      select: { id: true },
    });
    if (alreadyPaid) return cleanedNotes;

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
        await this.walletService.credit(
          req.selectedAdvisorId,
          advisorCut,
          `Advisor share on accepting "${cropCycle.cropName}" (Net: ₹${advisorCut}, Doctor Fee: ₹${doctorFee}, Admin Fee: ${adminFeePercent}%) for ${req.targetPlan} plan by ${farmerName} (PaymentRef: ${requestId})`,
          { relatedUserId: req.farmerId },
        );
        await this.walletService.credit(
          req.selectedDoctorId,
          doctorCut,
          `Doctor share on accepting "${cropCycle.cropName}" (Net: ₹${doctorCut}, Doctor Fee: ₹${doctorFee}, Admin Fee: ${adminFeePercent}%) for ${req.targetPlan} plan by ${farmerName} (PaymentRef: ${requestId})`,
          { relatedUserId: req.farmerId },
        );
      } else if (recipientDoctorId && doctorAdvisorPayout > 0) {
        await this.walletService.credit(
          recipientDoctorId,
          doctorAdvisorPayout,
          `Crop Doctor consultation payout on accepting "${cropCycle.cropName}" (Net: ₹${doctorAdvisorPayout}, Doctor Fee: ₹${doctorFee}, Admin Fee: ${adminFeePercent}%) for ${req.targetPlan} plan by ${farmerName} (PaymentRef: ${requestId})`,
          { relatedUserId: req.farmerId },
        );
      }
    }

    return cleanedNotes;
  }

  /** The farmer's Advance Profile (photo, spray tank size, soil/water type) — an advisor needs these to give useful advice. */
  private async assertAdvanceProfileComplete(farmerId: string) {
    const farmer = await this.prisma.user.findUnique({
      where: { id: farmerId },
      select: { photoUrl: true, sprayTankSizeL: true, soilType: true, waterType: true },
    });
    const isComplete = !!(farmer?.photoUrl && farmer?.sprayTankSizeL && farmer?.soilType && farmer?.waterType);
    if (!isComplete) {
      throw new ForbiddenException('Complete your Advance Profile (photo, spray tank size, soil & water type) before adding a crop.');
    }
  }

  async create(user: AuthUser, dto: CreateCropDto) {
    // Verifies the plot exists and belongs to this user (or ADMIN) before allowing a crop cycle on it.
    await this.plotsService.findOneOrThrow(user, dto.plotId);

    // ── Dynamic Farmer & Plan Active Crop Limit Enforcement ─────────────────
    if (user.role === Role.FARMER) {
      const [{ plan }, farmerUser, planPricingList, appSettings] = await Promise.all([
        this.farmerPlansService.getEffectivePlan(user.id),
        this.prisma.user.findUnique({ where: { id: user.id }, select: { maxActiveCrops: true } }),
        this.prisma.farmerPlanPricing.findFirst({
          where: { plan: (await this.farmerPlansService.getEffectivePlan(user.id)).plan },
        }),
        this.prisma.appSetting.findFirst(),
      ]);

      const dynamicFreeMax = appSettings?.freePlanMaxCrops ?? FREE_PLAN_MAX_ACTIVE_CROPS;
      const planMaxActiveCrops =
        planPricingList?.maxActiveCrops ??
        (plan === FarmerSubscriptionPlan.FREE ? dynamicFreeMax : null);

      // Per-farmer limit overrides plan limit if configured by Admin
      const effectiveMaxActiveCrops = farmerUser?.maxActiveCrops ?? planMaxActiveCrops;

      if (effectiveMaxActiveCrops != null && effectiveMaxActiveCrops > 0) {
        const activeCrops = await this.prisma.cropCycle.count({
          where: {
            deletedAt: null,
            status: { in: ACTIVE_STATUSES },
            stage: { not: CropCycleStage.COMPLETED },
            plot: { farm: { ownerId: user.id, deletedAt: null } },
          },
        });
        if (activeCrops >= effectiveMaxActiveCrops) {
          const planName =
            plan === FarmerSubscriptionPlan.PRO
              ? 'Farmer Basic'
              : plan === FarmerSubscriptionPlan.SMART
                ? 'Farmer Pro'
                : plan === FarmerSubscriptionPlan.SUPER || plan === FarmerSubscriptionPlan.VIP
                  ? 'Farmer VIP'
                  : 'Free Plan';
          const scopeLabel =
            farmerUser?.maxActiveCrops != null
              ? 'Your account limit'
              : `Your current plan (${planName})`;
          throw new ForbiddenException(
            `${scopeLabel} allows a maximum of ${effectiveMaxActiveCrops} active crop(s) at a time. Please complete an existing crop or upgrade your limit to add more.`,
          );
        }
      }
    }
    // ── End dynamic plan enforcement ───────────────────────────────────────

    try {
      const { plotId, sowingDate, transplantDate, expectedHarvestDate, actualHarvestDate, ...rest } = dto;
      const cropId = await generateUniqueCropId(this.prisma);
      return await this.prisma.cropCycle.create({
        data: {
          ...rest,
          cropId,
          plotId,
          status: dto.status ?? (dto.stage ? statusForStage(dto.stage) : undefined),
          ...toDateFields(dto),
        },
      });
    } catch (err: any) {
      console.error('[CropsService.create] Database error:', err);
      throw new BadRequestException(`Failed to create crop cycle: ${err?.message || 'Database error'}`);
    }
  }

  /** Farmer: every active crop cycle across all their own farms/plots (for pickers that need a real crop, not a per-plot list). */
  async listMineForFarmer(user: AuthUser) {
    if (!user?.id) return [];
    try {
      const isGlobalAdmin =
        user.role === Role.ADMIN ||
        user.role === Role.SUPER_ADMIN ||
        (Array.isArray(user.roles) && (user.roles.includes(Role.ADMIN) || user.roles.includes(Role.SUPER_ADMIN)));

      const ownerFarmerId = getEffectiveFarmerId(user);
      // 1. Fetch all plot IDs for farms owned by this user (or all plots if global admin)
      const userFarms = await this.prisma.farm.findMany({
        where: isGlobalAdmin ? { deletedAt: null } : { ownerId: ownerFarmerId, deletedAt: null },
        select: { id: true, plots: { where: { deletedAt: null }, select: { id: true } } },
      });

      const plotIds = userFarms.flatMap((f) => f.plots.map((p) => p.id));
      if (plotIds.length === 0) return [];

      // 2. Fetch all crop cycles for these plots directly by plotIds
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

      if (user.role === Role.FARMER) {
        const { plan } = await this.farmerPlansService.getEffectivePlan(user.id);
        if (plan === FarmerSubscriptionPlan.FREE) {
          let activeCount = 0;
          return crops.map((c) => {
            const isActiveStatus = ACTIVE_STATUSES.includes(c.status);
            if (isActiveStatus) {
              activeCount++;
              if (activeCount > FREE_PLAN_MAX_ACTIVE_CROPS) {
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
    } catch (err: any) {
      console.error('[CropsService.listMineForFarmer] Safe fallback catch:', err);
      return [];
    }
  }

  findAllForPlot(user: AuthUser, plotId: string) {
    return this.plotsService.findOneOrThrow(user, plotId).then(() =>
      this.prisma.cropCycle.findMany({
        where: { plotId, deletedAt: null },
        orderBy: { createdAt: 'desc' },
      }),
    );
  }

  /** Admin/Super Admin: resolve a crop's short public Crop ID (e.g. "C-482910" or "482910") or UUID to its full record, for support/edit lookups. */
  async lookupByCropId(cropId: string) {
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
      throw new NotFoundException(`No crop found with Crop ID "${cropId}".`);
    }
    return cropCycle;
  }

  async findOneOrThrow(user: AuthUser, id: string) {
    const cropCycle = await this.prisma.cropCycle.findFirst({
      where: { id, deletedAt: null },
      include: { plot: { include: { farm: true } } },
    });

    const ownerFarmerId = getEffectiveFarmerId(user);
    const isAdmin = user.role === Role.ADMIN || user.role === Role.SUPER_ADMIN;
    const isOwner = Boolean(cropCycle && cropCycle.plot.farm.ownerId === ownerFarmerId);
    const isAdvisorRole =
      user.role === Role.ADVISOR ||
      (Array.isArray((user as any).roles) && (user as any).roles.includes(Role.ADVISOR));

    let isAssignedAdvisor = false;
    if (cropCycle && isAdvisorRole && !isAdmin && !isOwner) {
      if (cropCycle.assignedAdvisorId === user.id) {
        isAssignedAdvisor = true;
      } else {
        const assignment = await this.prisma.advisorAssignment.findFirst({
          where: {
            advisorId: user.id,
            farmerId: cropCycle.plot.farm.ownerId,
            deletedAt: null,
            status: { in: [AdvisorAssignmentStatus.ACTIVE, AdvisorAssignmentStatus.PENDING] },
          },
          select: { id: true },
        });
        isAssignedAdvisor = Boolean(assignment);
      }
    }

    if (!cropCycle || (!isAdmin && !isOwner && !isAssignedAdvisor)) {
      throw new NotFoundException('Crop cycle not found.');
    }

    // ── FREE plan gate for completed crop details ──────────────────────────
    if (
      user.role === Role.FARMER &&
      cropCycle.status === CropStatus.COMPLETED
    ) {
      const { plan } = await this.farmerPlansService.getEffectivePlan(user.id);
      if (plan === FarmerSubscriptionPlan.FREE) {
        // Return the crop with a planGated flag — full details are locked
        return {
          ...cropCycle,
          planGated: true,
          planGatedMessage:
            'Completed crop ki poori jaankari ke liye BASIC ya PREMIUM plan len. Coupon code se activate karein.',
        };
      }
    }
    // ── End plan gate ──────────────────────────────────────────────────────

    return cropCycle;
  }

  private async assertWithinCropWindow(cropCycle: { createdAt: Date }, action: 'edit' | 'delete') {
    const settings = await this.appSettingsService.get();
    const windowDays = Number(settings.cropDeletionWindowDays ?? 7);
    const windowMs = windowDays * 24 * 60 * 60 * 1000;
    const createdAtMs = new Date(cropCycle.createdAt).getTime();
    const elapsedMs = Date.now() - createdAtMs;

    if (elapsedMs > windowMs) {
      const verb = action === 'edit' ? 'edited' : 'deleted';
      throw new ForbiddenException(
        `Crops can only be ${verb} within ${windowDays} days of registration. This crop was registered on ${new Date(cropCycle.createdAt).toLocaleDateString('en-IN')}. Please contact support or complete the crop instead.`,
      );
    }
  }

  async update(user: AuthUser, id: string, dto: UpdateCropDto) {
    const cropCycle = await this.findOneOrThrow(user, id);
    if (cropCycle.status === CropStatus.COMPLETED) {
      throw new ForbiddenException('This crop is completed and locked — no further changes allowed.');
    }

    const isGlobalAdmin = user.role === Role.ADMIN || user.role === Role.SUPER_ADMIN;
    const isAdvisorEditor =
      (user.role === Role.ADVISOR ||
        (Array.isArray((user as any).roles) && (user as any).roles.includes(Role.ADVISOR))) &&
      cropCycle.plot.farm.ownerId !== getEffectiveFarmerId(user);
    const isCoreEdit =
      dto.cropName !== undefined ||
      dto.variety !== undefined ||
      dto.area !== undefined ||
      dto.sowingDate !== undefined ||
      dto.transplantDate !== undefined ||
      dto.expectedHarvestDate !== undefined;
    if (!isGlobalAdmin && !isAdvisorEditor && isCoreEdit) {
      await this.assertWithinCropWindow(cropCycle, 'edit');
    }

    if (user.role === Role.FARMER) {
      const { plan } = await this.farmerPlansService.getEffectivePlan(user.id);
      if (plan === FarmerSubscriptionPlan.FREE && ACTIVE_STATUSES.includes(cropCycle.status)) {
        const newerActiveCrops = await this.prisma.cropCycle.count({
          where: {
            deletedAt: null,
            status: { in: ACTIVE_STATUSES },
            createdAt: { gt: cropCycle.createdAt },
            plot: { farm: { ownerId: user.id, deletedAt: null } },
          },
        });
        if (newerActiveCrops >= FREE_PLAN_MAX_ACTIVE_CROPS) {
          throw new ForbiddenException(
            'This crop is locked in View-Only mode because your Free Plan active crop limit (3 max) is filled by newer crops. Please upgrade your plan to edit older crops.'
          );
        }
      }
    }

    const { sowingDate, transplantDate, expectedHarvestDate, actualHarvestDate, ...rest } = dto;
    const isNowCompleted =
      dto.stage === CropCycleStage.COMPLETED ||
      dto.status === CropStatus.COMPLETED ||
      dto.status === CropStatus.DEACTIVE;

    const updated = await this.prisma.cropCycle.update({
      where: { id },
      data: {
        ...rest,
        status: dto.status ?? (dto.stage ? statusForStage(dto.stage) : undefined),
        ...toDateFields(dto),
        ...(isNowCompleted
          ? {
              advisorReviewStatus: CropAdvisorReviewStatus.NONE,
              assignedAdvisorId: null,
            }
          : {}),
      },
    });

    if (isNowCompleted) {
      await this.purgeCropVideos(id);

      // Auto-pause Sleep Mode check if this doctor has 0 active crops remaining for this farmer
      if (cropCycle.assignedAdvisorId) {
        await this.checkAndAutoPauseDoctorPlan(user.id, cropCycle.assignedAdvisorId, id);
      }
    }

    return updated;
  }

  /**
   * Auto-pauses the farmer's active Doctor Care subscription ONLY when the doctor has
   * zero active assigned crops left for this farmer (e.g. after completion or withdrawal).
   * Adding normal/unassigned crops does not affect this state.
   */
  private async checkAndAutoPauseDoctorPlan(farmerId: string, advisorId: string, excludeCropId?: string) {
    const remainingActiveCrops = await this.prisma.cropCycle.count({
      where: {
        plot: { farm: { ownerId: farmerId, deletedAt: null } },
        assignedAdvisorId: advisorId,
        status: { notIn: [CropStatus.COMPLETED, CropStatus.DEACTIVE, CropStatus.FAILED] },
        deletedAt: null,
        ...(excludeCropId ? { id: { not: excludeCropId } } : {}),
      },
    });
    if (remainingActiveCrops > 0) return;

    const activeSub = await this.prisma.advisorSubscription.findFirst({
      where: {
        farmerId,
        status: SubscriptionPlanStatus.ACTIVE,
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
      await this.notificationsService.create(
        farmerId,
        NotificationType.SYSTEM,
        'Doctor Care Paused (Sleep Mode)',
        `No active crops remain under doctor care. Your ${remainingDays} remaining doctor care days are paused until you assign a crop.`,
        { subscriptionId: activeSub.id },
      );
    }
  }

  /**
   * Automatically purges heavy 60-second field videos and voice audio notes upon crop completion
   * to preserve server storage, while permanently retaining verified live photos, written remarks & financial records.
   */
  async purgeCropVideos(cropId: string): Promise<number> {
    try {
      const rows: any[] = await this.prisma.$queryRawUnsafe(
        `SELECT "id", "provider", "storagePath" FROM "media_store" WHERE "cropId" = $1 AND ("mediaType" IN ('VIDEO', 'AUDIO') OR "mimeType" LIKE 'video/%' OR "mimeType" LIKE 'audio/%')`,
        cropId,
      );

      for (const row of rows) {
        if (row.provider === 'LOCAL' && row.storagePath) {
          const localFile = path.resolve(process.cwd(), 'uploads', row.storagePath);
          if (localFile.startsWith(path.resolve(process.cwd(), 'uploads')) && fs.existsSync(localFile)) {
            try {
              fs.unlinkSync(localFile);
            } catch {
              // ignore file unlink failure
            }
          }
        }
      }

      const delResult = await this.prisma.$executeRawUnsafe(
        `DELETE FROM "media_store" WHERE "cropId" = $1 AND ("mediaType" IN ('VIDEO', 'AUDIO') OR "mimeType" LIKE 'video/%' OR "mimeType" LIKE 'audio/%')`,
        cropId,
      );

      return Number(delResult);
    } catch (err: any) {
      console.warn(`[CropsService] Failed to purge field videos and audio for completed crop ${cropId}:`, err?.message);
      return 0;
    }
  }

  async remove(user: AuthUser, id: string) {
    const cropCycle = await this.findOneOrThrow(user, id);

    const isGlobalAdmin = user.role === Role.ADMIN || user.role === Role.SUPER_ADMIN;
    if (!isGlobalAdmin) {
      await this.assertWithinCropWindow(cropCycle, 'delete');
    }

    return this.prisma.cropCycle.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  /** Farmer sends a crop to a certified crop doctor / advisor for review and adoption. */
  async submitToAdvisor(user: AuthUser, id: string, dto?: SubmitCropToAdvisorDto) {
    const cropCycle = await this.findOneOrThrow(user, id);

    let targetAdvisorId = dto?.advisorId;
    if (!targetAdvisorId) {
      const assignment = await this.prisma.advisorAssignment.findFirst({
        where: { farmerId: user.id, status: AdvisorAssignmentStatus.ACTIVE, deletedAt: null },
      });
      if (assignment) {
        targetAdvisorId = assignment.advisorId;
      }
    }

    if (!targetAdvisorId) {
      throw new BadRequestException('Please select a certified Crop Doctor to adopt and supervise this crop.');
    }

    // Verify if this crop is already supervised or pending by a Crop Doctor (strictly 1 doctor per crop)
    if (
      cropCycle.assignedAdvisorId &&
      (cropCycle.advisorReviewStatus === CropAdvisorReviewStatus.ACCEPTED ||
        cropCycle.advisorReviewStatus === CropAdvisorReviewStatus.PENDING)
    ) {
      if (cropCycle.assignedAdvisorId === targetAdvisorId) {
        throw new BadRequestException(
          'This crop is already under care or pending review with this Crop Doctor.',
        );
      }
      throw new BadRequestException(
        'This crop is already linked with another Crop Doctor. Only one Crop Doctor can supervise a crop at a time.',
      );
    }

    // Verify advisor exists and is active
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
      throw new NotFoundException('Selected Crop Doctor / Advisor was not found.');
    }

    // Agronomic specialization matching check
    if (advisor.specializedCategories && advisor.specializedCategories.length > 0 && cropCycle.category) {
      if (!advisor.specializedCategories.includes(cropCycle.category)) {
        throw new BadRequestException(
          `Doctor ${advisor.name} specializes in other crop categories and does not accept ${cropCycle.category} crops.`,
        );
      }
    }

    const farmerComment = dto?.notes?.trim();

    // Note: Single SOS / Pay-Per-Consultation has no pre-booking crop photo requirement;
    // photos and videos are uploaded by the farmer after booking/payment before sending to the doctor.

    // ── Check permanent withdrawal blacklist for this same doctor ──
    if (cropCycle.notes?.includes(`[WITHDRAWN_FROM_DOCTOR:${targetAdvisorId}]`)) {
      throw new ForbiddenException(
        `This crop was previously withdrawn from Dr. ${advisor.name} and cannot be re-added to the same doctor. Please select another doctor.`,
      );
    }
    const pendingWithdrawnMatch = cropCycle.notes?.match(new RegExp(`\\[WITHDRAWAL_PENDING:${targetAdvisorId}\\|[^|]+\\|([^\\]]+)\\]`));
    if (pendingWithdrawnMatch) {
      const expiresUndo = new Date(pendingWithdrawnMatch[1]);
      if (new Date() > expiresUndo) {
        const finalizedNotes = (cropCycle.notes || '').replace(pendingWithdrawnMatch[0], `[WITHDRAWN_FROM_DOCTOR:${targetAdvisorId}]`);
        await this.prisma.cropCycle.update({ where: { id }, data: { notes: finalizedNotes } });
        throw new ForbiddenException(
          `This crop was previously withdrawn from Dr. ${advisor.name} and the 7-day safety window has expired. It cannot be re-added to the same doctor. Please select another doctor.`,
        );
      }
    }

    // Doctors have unlimited total crop capacity across farmers.
    // Quota applies ONLY to THIS farmer's Monthly Plan; Seasonal (PER_CROP) & PAY_PER_CONSULTATION are always unlimited.
    const activeSub = await this.prisma.advisorSubscription.findFirst({
      where: {
        farmerId: user.id,
        status: SubscriptionPlanStatus.ACTIVE,
        endDate: { gt: new Date() },
        advisorAssignment: { advisorId: targetAdvisorId },
      },
      select: { id: true, notes: true },
    });

    if (dto?.hiringModel === HiringModelType.MONTHLY_SUBSCRIPTION && activeSub) {
      const tierCropsMatch = activeSub.notes?.match(/\[(?:MONTHLY|UPGRADE)_TIER:\d+\|CROPS:(\d+)/);
      const maxIncluded = tierCropsMatch
        ? Number(tierCropsMatch[1])
        : Number((advisor as any).monthlyIncludedCrops ?? 3);

      const farmerActiveMonthlyCrops = await this.prisma.cropCycle.count({
        where: {
          assignedAdvisorId: targetAdvisorId,
          plot: { farm: { ownerId: user.id, deletedAt: null } },
          deletedAt: null,
          status: { notIn: [CropStatus.COMPLETED, CropStatus.DEACTIVE, CropStatus.FAILED] },
          stage: { not: CropCycleStage.COMPLETED },
          hiringModel: HiringModelType.MONTHLY_SUBSCRIPTION,
          advisorReviewStatus: { in: [CropAdvisorReviewStatus.PENDING, CropAdvisorReviewStatus.ACCEPTED] },
        },
      });

      if (farmerActiveMonthlyCrops >= maxIncluded) {
        throw new ForbiddenException(
          `Your Monthly Plan limit (${maxIncluded} active crops) is full. Please upgrade your Monthly Plan or add this crop as a Seasonal (Crop-Wise) Care plan.`,
        );
      }
    }

    // If subscription was in Sleep Mode (auto-paused), unpause and resume days seamlessly!
    if (activeSub) {
      const subRec = await this.prisma.advisorSubscription.findUnique({ where: { id: activeSub.id } });
      const sleepMatch = subRec?.notes?.match(/\[SLEEP_MODE:([^|]+)\|(\d+)\]/);
      if (sleepMatch) {
        const pausedDays = parseInt(sleepMatch[2], 10);
        const newEndDate = new Date(Date.now() + pausedDays * 24 * 60 * 60 * 1000);
        const cleanNotes = subRec!.notes!.replace(sleepMatch[0], '').trim();
        await this.prisma.advisorSubscription.update({
          where: { id: activeSub.id },
          data: {
            endDate: newEndDate,
            notes: cleanNotes,
          },
        });
      }
    }

    // Ensure doctor assignment is ACTIVE immediately; crop remains PENDING until Doctor accepts & prescribes 1st dose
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
            status: AdvisorAssignmentStatus.ACTIVE,
            startDate: new Date(),
            notes: `Doctor hired for "${cropCycle.cropName}"`,
          },
        });
      } else if (existingAssignment.status !== AdvisorAssignmentStatus.ACTIVE) {
        await this.prisma.advisorAssignment.update({
          where: { id: existingAssignment.id },
          data: { status: AdvisorAssignmentStatus.ACTIVE, startDate: new Date() },
        });
      }
    } catch (err: any) {
      this.logger.warn(`Could not ensure active AdvisorAssignment on crop submit: ${err?.message || err}`);
    }

    const baseCleanedNotes = (farmerComment || cropCycle.notes || '').replace(/\[ADMIN_DECLINE_REVIEW:[^\]]+\]/g, '').trim() || null;

    const updated = await this.prisma.cropCycle.update({
      where: { id },
      data: {
        assignedAdvisorId: targetAdvisorId,
        hiringModel: dto?.hiringModel ?? HiringModelType.PER_CROP,
        subscriptionId: activeSub ? activeSub.id : undefined,
        notes: baseCleanedNotes,
        advisorReviewStatus: shouldAutoAccept
          ? CropAdvisorReviewStatus.ACCEPTED
          : CropAdvisorReviewStatus.PENDING,
        submittedToAdvisorAt: new Date(),
        advisorAcceptedAt: shouldAutoAccept ? new Date() : null,
      },
    });

    if (shouldAutoAccept) {
      await this.notificationsService.create(
        user.id,
        NotificationType.SYSTEM,
        '👨‍⚕️ Doctor Care Active!',
        `Dr. ${advisor.name} is now supervising "${updated.cropName}". Direct calling, chat, and custom spray schedules are unlocked!`,
        { cropCycleId: updated.id, advisorId: targetAdvisorId, status: 'ACCEPTED' },
      );

      await this.notificationsService.create(
        targetAdvisorId,
        NotificationType.SYSTEM,
        '👨‍⚕️ New Crop In Your Care',
        `${user.name} added "${updated.cropName}" under your active Doctor Care. Full supervision is active.`,
        { cropCycleId: updated.id, farmerId: user.id, status: 'ACCEPTED' },
      );
    } else {
      const notifMessage = farmerComment
        ? `${user.name} submitted "${updated.cropName}" for your professional supervision.\nFarmer Note: "${farmerComment}"`
        : `${user.name} sent "${updated.cropName}" for your professional supervision. Accept to add it to your roster.`;

      await this.notificationsService.create(
        targetAdvisorId,
        NotificationType.SYSTEM,
        'New crop adoption request',
        notifMessage,
        { cropCycleId: updated.id, farmerId: user.id, farmerNotes: farmerComment },
      );
    }

    return updated;
  }

  /** Farmer cancels their own still-PENDING crop submission before the advisor responds — frees up their advisor-review slot immediately. */
  async cancelSubmission(user: AuthUser, id: string) {
    const cropCycle = await this.findOneOrThrow(user, id);
    if (cropCycle.advisorReviewStatus !== CropAdvisorReviewStatus.PENDING) {
      throw new BadRequestException('Only a request still awaiting your advisor\'s response can be cancelled.');
    }

    return this.prisma.cropCycle.update({
      where: { id },
      data: {
        advisorReviewStatus: CropAdvisorReviewStatus.NONE,
        assignedAdvisorId: null,
        submittedToAdvisorAt: null,
        advisorAcceptedAt: null,
      },
    });
  }

  /** Farmer withdraws their active crop from Doctor Care. Hides instantly from doctor with a 7-day safety undo window. */
  async withdrawFromAdvisor(user: AuthUser, id: string) {
    const cropCycle = await this.findOneOrThrow(user, id);
    if (cropCycle.advisorReviewStatus !== CropAdvisorReviewStatus.ACCEPTED || !cropCycle.assignedAdvisorId) {
      throw new BadRequestException('Only active crops currently under Doctor Care can be withdrawn.');
    }

    const previousAdvisorId = cropCycle.assignedAdvisorId;
    const now = new Date();
    const expiresUndoAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000); // 7-day undo window
    const withdrawalTag = `\n[WITHDRAWAL_PENDING:${previousAdvisorId}|${now.toISOString()}|${expiresUndoAt.toISOString()}]`;

    const updated = await this.prisma.cropCycle.update({
      where: { id },
      data: {
        advisorReviewStatus: CropAdvisorReviewStatus.NONE,
        assignedAdvisorId: null,
        notes: (cropCycle.notes || '') + withdrawalTag,
      },
    });

    await this.notificationsService.create(
      previousAdvisorId,
      NotificationType.SYSTEM,
      'Crop Withdrawn from Care',
      `${user.name} withdrew "${cropCycle.cropName}" from doctor care.`,
      { cropCycleId: id, farmerId: user.id },
    );

    await this.checkAndAutoPauseDoctorPlan(user.id, previousAdvisorId, id);

    return updated;
  }

  /** Farmer resumes a withdrawn crop within the 7-day safety window back to the same doctor. */
  async resumeCare(user: AuthUser, id: string) {
    const cropCycle = await this.findOneOrThrow(user, id);
    const match = cropCycle.notes?.match(/\[WITHDRAWAL_PENDING:([^|]+)\|([^|]+)\|([^\]]+)\]/);
    if (!match) {
      throw new BadRequestException('No pending withdrawal found for this crop.');
    }

    const [fullTag, advisorId, , expiresUndoAtStr] = match;
    const expiresUndoAt = new Date(expiresUndoAtStr);
    if (new Date() > expiresUndoAt) {
      // 7-day window passed — finalize permanent lock!
      const finalizedNotes = (cropCycle.notes || '').replace(fullTag, `[WITHDRAWN_FROM_DOCTOR:${advisorId}]`);
      await this.prisma.cropCycle.update({ where: { id }, data: { notes: finalizedNotes } });
      throw new BadRequestException('The 7-day safety window to resume care has expired. This crop cannot be re-added to this doctor.');
    }

    const cleanNotes = (cropCycle.notes || '').replace(fullTag, '').trim();
    const updated = await this.prisma.cropCycle.update({
      where: { id },
      data: {
        assignedAdvisorId: advisorId,
        advisorReviewStatus: CropAdvisorReviewStatus.ACCEPTED,
        notes: cleanNotes,
      },
    });

    await this.notificationsService.create(
      advisorId,
      NotificationType.SYSTEM,
      'Crop Care Resumed',
      `${user.name} resumed doctor care for "${cropCycle.cropName}".`,
      { cropCycleId: id, farmerId: user.id },
    );

    return updated;
  }

  /** Advisor accepts a farmer's submitted crop — unlocks treatment/first dose and releases held payment escrow. */
  async acceptByAdvisor(user: AuthUser, id: string, dto?: { plantCount?: number; stage?: CropCycleStage }) {
    const cropCycle = await this.prisma.cropCycle.findFirst({
      where: { id, deletedAt: null },
      include: { plot: { include: { farm: { include: { owner: { select: { id: true, name: true } } } } } } },
    });
    if (!cropCycle) {
      throw new NotFoundException('Crop cycle not found.');
    }
    if (cropCycle.advisorReviewStatus !== CropAdvisorReviewStatus.PENDING) {
      throw new BadRequestException('This crop has not been submitted for review.');
    }

    const farmerId = cropCycle.plot.farm.ownerId;
    const farmerName = cropCycle.plot.farm.owner?.name || 'Farmer';
    if (cropCycle.assignedAdvisorId && cropCycle.assignedAdvisorId !== user.id) {
      throw new ForbiddenException('This crop adoption request was submitted to another advisor.');
    }

    // Ensure AdvisorAssignment record exists for general relations (chat, VOIP call, etc.)
    const existingAssignment = await this.prisma.advisorAssignment.findFirst({
      where: { advisorId: user.id, farmerId, deletedAt: null },
    });
    if (!existingAssignment) {
      await this.prisma.advisorAssignment.create({
        data: {
          advisorId: user.id,
          farmerId,
          status: AdvisorAssignmentStatus.ACTIVE,
          startDate: new Date(),
          notes: `Auto-linked on crop adoption for "${cropCycle.cropName}"`,
        },
      });
    } else if (existingAssignment.status !== AdvisorAssignmentStatus.ACTIVE) {
      await this.prisma.advisorAssignment.update({
        where: { id: existingAssignment.id },
        data: { status: AdvisorAssignmentStatus.ACTIVE, startDate: new Date() },
      });
    }

    const cleanedNotesAfterEscrow = await this.releasePaymentEscrowIfPending(cropCycle, farmerId, farmerName);

    const updateData: any = {
      assignedAdvisorId: user.id,
      advisorReviewStatus: CropAdvisorReviewStatus.ACCEPTED,
      advisorAcceptedAt: new Date(),
      notes: (cleanedNotesAfterEscrow || '').replace(/\[ADMIN_DECLINE_REVIEW:[^\]]+\]/g, '').trim() || null,
    };

    // If not one-time hiring, doctor can adjust number of plants and stage before accepting (locked afterwards)
    if (cropCycle.hiringModel !== HiringModelType.PAY_PER_CONSULTATION) {
      if (dto?.plantCount !== undefined && dto?.plantCount !== null) {
        const parsedPlants = Number(dto.plantCount);
        if (!isNaN(parsedPlants) && parsedPlants > 0) {
          updateData.plantCount = Math.round(parsedPlants);
        }
      }
      if (dto?.stage && Object.values(CropCycleStage).includes(dto.stage)) {
        updateData.stage = dto.stage;
      }
    }

    const updated = await this.prisma.cropCycle.update({
      where: { id },
      data: updateData,
    });

    await this.notificationsService.create(
      farmerId,
      NotificationType.SYSTEM,
      'Crop Accepted by Doctor',
      `Your crop "${cropCycle.cropName}" is accepted by Dr. ${user.name}. Your doctor is preparing your care schedule & 1st dose.`,
      { cropCycleId: updated.id, advisorId: user.id, status: 'ACCEPTED' },
    );

    return updated;
  }

  /** Sets/updates the day-wise advisory schedule text for an accepted crop — the assigned advisor writes the plan; the owning farmer can mark individual tasks done/skipped on it. */
  async updateAssignedSchedule(user: AuthUser, id: string, assignedSchedule: string) {
    const cropCycle = await this.prisma.cropCycle.findFirst({
      where: { id, deletedAt: null },
      include: { plot: { include: { farm: true } } },
    });
    if (!cropCycle) {
      throw new NotFoundException('Crop cycle not found.');
    }
    if (cropCycle.advisorReviewStatus !== CropAdvisorReviewStatus.ACCEPTED) {
      throw new BadRequestException('You can only schedule crops that are under active advisor review.');
    }

    if (user.role === Role.ADVISOR) {
      await this.advisorAssignmentService.assertAdvisorAssignedToFarmer(user.id, cropCycle.plot.farm.ownerId);
    } else if (cropCycle.plot.farm.ownerId !== user.id && user.role !== Role.ADMIN && user.role !== Role.SUPER_ADMIN) {
      throw new NotFoundException('Crop cycle not found.');
    }

    const updated = await this.prisma.cropCycle.update({ where: { id }, data: { assignedSchedule } });

    await this.syncAssignedScheduleToSprayItems(cropCycle.id, cropCycle.sowingDate, assignedSchedule, user.id);

    await this.notificationsService.create(
      cropCycle.plot.farm.ownerId,
      NotificationType.SPRAY_REMINDER,
      '✅ Requirement Completed!',
      `Dr. ${user.name} has completed your agronomy requirement for "${cropCycle.cropName}" and published your day-wise treatment plan. Please review and confirm your experience.`,
      { cropCycleId: cropCycle.id, advisorId: user.id, action: 'CONFIRM_REVIEW' },
    );

    return updated;
  }

  /** Doctor completes the crop advisory requirement and notifies the customer to review & confirm. */
  async completeRequirement(
    user: AuthUser,
    id: string,
    notes?: string,
    schedule?: string,
    solutionTitle?: string,
    solutionDosage?: string,
    solutionDate?: string,
  ) {
    const cropCycle = await this.prisma.cropCycle.findFirst({
      where: { id, deletedAt: null },
      include: { plot: { include: { farm: true } }, assignedAdvisor: true },
    });
    if (!cropCycle) {
      throw new NotFoundException('Crop cycle not found.');
    }
    if (user.role === Role.ADVISOR && cropCycle.assignedAdvisorId && cropCycle.assignedAdvisorId !== user.id) {
      throw new ForbiddenException('You are not assigned to this crop.');
    }

    const farmerId = cropCycle.plot.farm.ownerId;
    let completionTag = `\n[REQUIREMENT_COMPLETED: ${new Date().toISOString()} by Dr. ${user.name}${notes ? ` - ${notes}` : ''}]`;
    
    // If doctor provided a specific prescription/solution, log it and lock single consultation
    if (solutionTitle || solutionDosage) {
      const cleanTitle = (solutionTitle || 'Doctor Prescription').trim();
      const cleanDosage = (solutionDosage || '').trim();
      completionTag += `\n[DOCTOR_SOLUTION: ${new Date().toISOString()} | ${cleanTitle} | ${cleanDosage}]`;
      
      // Auto-lock on doctor's side if it is a single consultation
      if (cropCycle.hiringModel === 'PAY_PER_CONSULTATION') {
        completionTag += `\n[SINGLE_CONSULTATION_LOCKED: true]`;
      }

      // Automatically create a PENDING CropActivitySchedule so farmer sees it in pending activities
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

    await this.notificationsService.create(
      farmerId,
      NotificationType.SYSTEM,
      '✅ Doctor Solution Ready!',
      notifBody,
      { cropCycleId: id, advisorId: user.id, action: 'CONFIRM_REVIEW' },
    );

    return updated;
  }

  /** Farmer reviews and rates the doctor after requirement completion. */
  async rateAdvisor(user: AuthUser, id: string, rating: number, feedback?: string) {
    if (rating < 1 || rating > 5) {
      throw new BadRequestException('Rating must be between 1 and 5 stars.');
    }

    const cropCycle = await this.prisma.cropCycle.findFirst({
      where: { id, deletedAt: null },
      include: { plot: { include: { farm: true } }, assignedAdvisor: true },
    });
    if (!cropCycle) {
      throw new NotFoundException('Crop cycle not found.');
    }

    const farmerId = cropCycle.plot.farm.ownerId;
    if (farmerId !== user.id && user.role !== Role.ADMIN && user.role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException('Only the crop owner can rate this consultation.');
    }

    const advisorId = cropCycle.assignedAdvisorId;
    if (!advisorId) {
      throw new BadRequestException('No advisor assigned to this crop.');
    }

    const ratingTag = `\n[FARMER_CONFIRMED_REVIEW: ${rating} Stars on ${new Date().toISOString()}${feedback ? ` - "${feedback}"` : ''}]`;
    const updatedNotes = cropCycle.notes ? `${cropCycle.notes}${ratingTag}` : ratingTag.trim();

    await this.prisma.cropCycle.update({
      where: { id },
      data: { notes: updatedNotes },
    });

    // Record review in CropProblem so getDoctorRatingStats immediately aggregates the rating
    await this.prisma.cropProblem.create({
      data: {
        cropCycleId: cropCycle.id,
        reportedById: user.id,
        assignedAdvisorId: advisorId,
        title: `Advisory Consultation Review: ${cropCycle.cropName}`,
        description: `Farmer confirmed requirement completion for ${cropCycle.cropName}.`,
        status: CropProblemStatus.RESOLVED,
        resolvedAt: new Date(),
        advisorResponse: `Requirement completed & advisory provided.`,
        farmerRating: rating,
        farmerFeedback: feedback || 'Requirement completed successfully.',
      },
    });

    await this.notificationsService.create(
      advisorId,
      NotificationType.SYSTEM,
      '⭐ Farmer Review & Confirmation Received',
      `${user.name} confirmed your completed advisory for "${cropCycle.cropName}" and rated you ${rating}/5 stars${feedback ? `: "${feedback}"` : ''}.`,
      { cropCycleId: id, rating, farmerId: user.id },
    );

    return {
      success: true,
      message: `Thank you! Your ${rating}-Star review and requirement confirmation have been recorded.`,
    };
  }

  private async syncAssignedScheduleToSprayItems(
    cropCycleId: string,
    sowingDate: Date | null,
    assignedScheduleStr: string,
    advisorId: string,
  ) {
    if (!assignedScheduleStr) return;

    // Day 1 always counts as today's IST calendar date stored as UTC midnight (YYYY-MM-DDT00:00:00.000Z)
    // so both UTC servers and IST phones/browsers show the exact same calendar date.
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

  /** Advisor declines a farmer's submitted crop — notifies Admin & Farmer so Admin can reassign a compatible doctor or refund held amount. */
  async rejectByAdvisor(user: AuthUser, id: string, reason?: string) {
    const cropCycle = await this.prisma.cropCycle.findFirst({
      where: { id, deletedAt: null },
      include: { plot: { include: { farm: { include: { owner: { select: { id: true, name: true } } } } } } },
    });
    if (!cropCycle) {
      throw new NotFoundException('Crop cycle not found.');
    }
    if (cropCycle.advisorReviewStatus !== CropAdvisorReviewStatus.PENDING) {
      throw new BadRequestException('This crop has not been submitted for review.');
    }

    const farmerId = cropCycle.plot.farm.ownerId;
    const farmerName = cropCycle.plot.farm.owner?.name || 'Farmer';
    if (cropCycle.assignedAdvisorId && cropCycle.assignedAdvisorId !== user.id) {
      throw new ForbiddenException('This crop adoption request was submitted to another advisor.');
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
        advisorReviewStatus: CropAdvisorReviewStatus.NONE,
        assignedAdvisorId: null,
        submittedToAdvisorAt: null,
        advisorAcceptedAt: null,
        notes: nextNotes,
      },
    });

    await this.notificationsService.create(
      farmerId,
      NotificationType.SYSTEM,
      'Crop Sent to Admin Review',
      `Dr. ${user.name} requested to decline "${cropCycle.cropName}" (${cleanReason}). Admin will assign a compatible Crop Doctor or approve a refund shortly.`,
      { cropCycleId: id, advisorId: user.id, escrowRequestId: escrowReqId || undefined },
    );

    const admins = await this.prisma.user.findMany({
      where: { roles: { hasSome: [Role.ADMIN, Role.SUPER_ADMIN] }, deletedAt: null },
      select: { id: true },
    });
    await Promise.all(
      admins.map((admin) =>
        this.notificationsService.create(
          admin.id,
          NotificationType.SYSTEM,
          'Doctor Declined Crop — Admin Action Needed',
          `Dr. ${user.name} declined "${cropCycle.cropName}" for farmer ${farmerName} (${cleanReason}). Open Admin Decline Reviews to reassign a compatible doctor or refund.`,
          { cropCycleId: id, farmerId, declinedAdvisorId: user.id, escrowRequestId: escrowReqId || undefined },
        ),
      ),
    );

    return updated;
  }

  /** Admin list of declined crop requests waiting for reassignment or refund decision. */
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

  /** Admin resolves a declined crop: either reassign to a compatible doctor or refund held amount to farmer wallet. */
  async resolveDeclineReviewByAdmin(
    admin: AuthUser,
    id: string,
    dto: { action: 'REASSIGN' | 'REFUND'; newAdvisorId?: string; notes?: string },
  ) {
    const cropCycle = await this.prisma.cropCycle.findFirst({
      where: { id, deletedAt: null },
      include: { plot: { include: { farm: { include: { owner: { select: { id: true, name: true } } } } } } },
    });
    if (!cropCycle) throw new NotFoundException('Crop cycle not found.');

    const farmerId = cropCycle.plot.farm.ownerId;
    const farmerName = cropCycle.plot.farm.owner?.name || 'Farmer';
    const escrowMatch = cropCycle.notes?.match(/\[ESCROW_PAYOUT:([^\|\]]+)/);
    const declineMatch = cropCycle.notes?.match(/\[ADMIN_DECLINE_REVIEW:([^|]*)\|([^|]*)\|([^|]*)\|([^|\]]*)/);
    const requestId = escrowMatch?.[1]?.trim() || declineMatch?.[3]?.trim() || '';

    const stripReviewTags = (cropCycle.notes || '').replace(/\[ADMIN_DECLINE_REVIEW:[^\]]+\]/g, '').trim();

    if (dto.action === 'REASSIGN') {
      if (!dto.newAdvisorId) {
        throw new BadRequestException('Please select a compatible Crop Doctor to reassign this crop.');
      }
      const newDoc = await this.prisma.user.findFirst({
        where: { id: dto.newAdvisorId, deletedAt: null },
        select: { id: true, name: true, isSeniorDoctor: true, kingId: true },
      });
      if (!newDoc) throw new NotFoundException('Selected Crop Doctor not found.');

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
          advisorReviewStatus: CropAdvisorReviewStatus.PENDING,
          submittedToAdvisorAt: new Date(),
          advisorAcceptedAt: null,
          notes: stripReviewTags || null,
        },
      });

      await Promise.all([
        this.notificationsService.create(
          farmerId,
          NotificationType.SYSTEM,
          'Compatible Crop Doctor Assigned',
          `Admin assigned Dr. ${newDoc.name} to "${cropCycle.cropName}" at no extra cost. Sent to doctor's pending list for 1st dose.`,
          { cropCycleId: id, advisorId: newDoc.id },
        ),
        this.notificationsService.create(
          newDoc.id,
          NotificationType.SYSTEM,
          `Admin Assigned Crop: ${cropCycle.cropName}`,
          `Admin reassigned "${cropCycle.cropName}" (${farmerName}) to your pending queue. Please review & prescribe the 1st dose.`,
          { cropCycleId: id, farmerId },
        ),
      ]);

      return { action: 'REASSIGNED', cropCycle: updated, newDoctor: newDoc };
    }

    // REFUND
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
          await this.walletService.credit(
            farmerId,
            refundedAmount,
            `Refund for "${cropCycle.cropName}" Crop Care after Doctor decline (Approved by Admin ${admin.name}) (RefundRef: ${requestId})`,
            { relatedUserId: admin.id },
          );
          await this.prisma.farmerPlanPaymentRequest.update({
            where: { id: requestId },
            data: {
              status: 'REJECTED' as any,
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
        advisorReviewStatus: CropAdvisorReviewStatus.NONE,
        submittedToAdvisorAt: null,
        advisorAcceptedAt: null,
        notes: cleanedAll,
      },
    });

    await this.notificationsService.create(
      farmerId,
      NotificationType.SYSTEM,
      'Crop Care Payment Refunded',
      refundedAmount > 0
        ? `Admin approved refund of ₹${refundedAmount} to your FarmsKing Wallet for "${cropCycle.cropName}".`
        : `Admin resolved the decline request for "${cropCycle.cropName}".`,
      { cropCycleId: id, refundedAmount },
    );

    return { action: 'REFUNDED', refundedAmount, cropCycle: updated };
  }

  /** Advisor's list of crops pending their review, across all currently-assigned farmers and direct crop adoptions. */
  async listPendingForAdvisor(user: AuthUser) {
    return this.prisma.cropCycle.findMany({
      where: {
        deletedAt: null,
        status: { notIn: [CropStatus.COMPLETED, CropStatus.DEACTIVE] },
        advisorReviewStatus: CropAdvisorReviewStatus.PENDING,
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

  /** Advisor's list of crops they've already accepted, across all currently-assigned farmers and direct crop adoptions. */
  async listAcceptedForAdvisor(user: AuthUser) {
    return this.prisma.cropCycle.findMany({
      where: {
        deletedAt: null,
        status: { notIn: [CropStatus.COMPLETED, CropStatus.DEACTIVE] },
        advisorReviewStatus: CropAdvisorReviewStatus.ACCEPTED,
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

  /** Aggregates every farmer-facing activity & milestone linked to a CropCycle (excluding unapplied advisor entries). */
  async getFullCropActivities(user: AuthUser, id: string) {
    const cropCycle = await this.prisma.cropCycle.findFirst({
      where: { id, deletedAt: null },
      include: {
        plot: { include: { farm: true } },
        assignedAdvisor: { select: { id: true, name: true } },
      },
    });
    if (!cropCycle) {
      throw new NotFoundException('Crop cycle not found.');
    }

    const farmerOwnerId = cropCycle.plot.farm.ownerId;
    const isAdmin = user.role === Role.ADMIN || user.role === Role.SUPER_ADMIN;
    const isAdvisorRole =
      user.role === Role.ADVISOR ||
      (Array.isArray((user as any).roles) && (user as any).roles.includes(Role.ADVISOR));
    const isDoctorView = isAdvisorRole && !isAdmin && farmerOwnerId !== user.id;
    const isCropAssignedToThisDoctor = cropCycle.assignedAdvisorId === user.id;
    if (!isAdmin) {
      if (cropCycle.assignedAdvisorId === user.id) {
        // Directly assigned Crop Doctor (Quota / Direct Adoption / Quick Consult) has full access
      } else if (isAdvisorRole) {
        await this.advisorAssignmentService.assertAdvisorAssignedToFarmer(user.id, farmerOwnerId);
      } else {
        await this.findOneOrThrow(user, id);
      }
    }

    const [
      expenses,
      sales,
      saleBills,
      labourWork,
      sprays,
      fertilizerUsages,
      irrigations,
      harvests,
      activitySchedules,
      spraySchedules,
      cropProblems,
    ] = await Promise.all([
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

    const items: {
      id: string;
      kind: string;
      sourceLabel: string;
      title: string;
      details?: string;
      amount?: number;
      estExpense?: number;
      date: string;
      status: 'COMPLETED' | 'PENDING';
      backendScheduleId?: string;
      canDelete?: boolean;
    }[] = [];

    // 1. Crop Registration / Sowing milestone (hide from doctors not directly assigned to this crop)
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

    // 2. Doctor Hire / Crop Submitted & Accepted milestones (only if assigned to this doctor)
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

    // 3-6. Financial & Labour entries are strictly private to the Farmer/Admin (hidden in Doctor view)
    if (!isDoctorView) {
      // 3. Farmer Expenses for this crop (Privacy-safe: Category & Qty only, no vendor/price)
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

      // 4. Direct Sales linked to this crop (Privacy-safe: Date & Qty only, no buyer/amount)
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

      // 5. Sale Bills (Mandi / Party / Cash Bills) matching this crop (Privacy-safe: Date & Qty only)
      const cropNameLower = (cropCycle.cropName || '').trim().toLowerCase();
      for (const bill of saleBills) {
        const rawItems = Array.isArray(bill.items) ? (bill.items as any[]) : [];
        const matchingItems = rawItems.filter(
          (it) =>
            it?.cropId === cropCycle.id ||
            (cropCycle.cropId && it?.cropId === cropCycle.cropId) ||
            (cropNameLower && String(it?.cropName || '').trim().toLowerCase() === cropNameLower),
        );
        if (matchingItems.length === 0) continue;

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

      // 6. Labour Work Entries linked to this crop (Privacy-safe: Work Type & Qty only, no worker/wage)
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

    // 7. Spray Logs, Fertilizer Usage, Irrigation (only if crop is assigned to this doctor)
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

    // 7b. Crop SOS & Quick Consultation Requests (for doctors, only show SOS assigned to this doctor)
    for (const prob of cropProblems) {
      if (prob.title === 'Doctor Consultation Review') continue;
      if (isDoctorView) {
        const belongsToThisDoctor =
          prob.assignedAdvisorId === user.id || (!prob.assignedAdvisorId && isCropAssignedToThisDoctor);
        if (!belongsToThisDoctor) continue;
      }
      const isPending = prob.status === CropProblemStatus.REPORTED || prob.status === CropProblemStatus.UNDER_REVIEW;
      items.push({
        id: `sos_${prob.id}`,
        kind: 'SOS',
        sourceLabel: (prob as any).isOneTimeAppointment ? 'Quick Consult' : 'Crop SOS',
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

    // 8. Farmer +Log entries AND Applied Doctor Doses ONLY (Pending Doctor entries are strictly hidden!)
    for (const sched of activitySchedules) {
      const createdByAdvisorRole = sched.createdByAdvisor?.role === Role.ADVISOR;
      if (createdByAdvisorRole) {
        // Hide unapplied / pending doctor entries! Only show once Farmer marks Done / applies it.
        if (sched.status !== 'COMPLETED') continue;
        if (isDoctorView && sched.createdByAdvisorId !== user.id) continue;
        items.push({
          id: `doc_sched_${sched.id}`,
          kind: 'DOCTOR_DOSE_APPLIED',
          sourceLabel: 'Doctor Dose Applied',
          title: sched.title,
          details: [sched.description, sched.notes].filter(Boolean).join(' · ') || undefined,
          date: (sched.completedAt || sched.updatedAt || sched.scheduledDate).toISOString(),
          status: 'COMPLETED',
        });
      } else {
        if (isDoctorView && !isCropAssignedToThisDoctor) continue;
        let estExpense: number | undefined;
        let cleanNote: string | undefined;
        if (sched.notes && sched.notes.trim().startsWith('EST_RS:')) {
          const val = Number(sched.notes.trim().slice(7));
          if (!Number.isNaN(val) && val > 0) estExpense = val;
        } else if (sched.notes) {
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
          canDelete: sched.createdByAdvisorId === user.id || user.role === Role.ADVISOR || isAdmin,
        });
      }
    }

    // 9. Doctor Spray Schedules — ONLY show once Farmer marks Done / applied!
    for (const spSched of spraySchedules) {
      if (spSched.status !== 'COMPLETED') continue;
      if (isDoctorView && spSched.createdByAdvisorId !== user.id) continue;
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
}
