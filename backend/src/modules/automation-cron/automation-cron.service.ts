import { Injectable, Logger, Optional } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  CropAdvisorReviewStatus,
  FarmerPlanRecordStatus,
  FarmerSubscriptionPlan,
  GardenerSubscriptionPlan,
  NotificationType,
  PlanPaymentStatus,
  Role,
  SellerPayoutStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { KingConnectService } from '../king-connect/king-connect.service';
import { MediaStoreService } from '../media-store/media-store.service';
import { WalletService } from '../wallet/wallet.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

@Injectable()
export class AutomationCronService {
  private readonly logger = new Logger(AutomationCronService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationsService: NotificationsService,
    @Optional() private readonly kingConnectService?: KingConnectService,
    @Optional() private readonly mediaStoreService?: MediaStoreService,
    @Optional() private readonly walletService?: WalletService,
  ) {}

  /** Hourly check: send Farmer/Gardener plan pre-expiry warnings and mark lapsed plans for grace transition */
  @Cron(CronExpression.EVERY_HOUR)
  async handlePlanExpiryAndWarnings() {
    try {
      const settings = await this.prisma.appSetting.findUnique({ where: { id: 'default' } });
      const warningDays = Number(settings?.farmerPlanExpiryWarningDays ?? 7);
      const now = new Date();
      const warningHorizon = new Date(now.getTime() + warningDays * DAY_MS);
      const dedupeWindow = new Date(now.getTime() - DAY_MS);

      // 1. Mark newly lapsed FarmerPlans (sets expiredAt to start the 2-day grace period)
      const lapsedFarmerPlans = await this.prisma.farmerPlan.findMany({
        where: {
          plan: { not: FarmerSubscriptionPlan.FREE },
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
          .create(
            fp.farmerId,
            NotificationType.PAYMENT_DUE,
            `Plan Expired: ${fp.plan}`,
            `Your ${fp.plan} plan expired on ${fp.endDate?.toLocaleDateString('en-IN')}. Renew within 2 days to keep continuous benefits.`,
            { farmerPlanId: fp.id, plan: fp.plan },
          )
          .catch(() => null);
      }

      // Sync lapsed FarmerPlanHistory ACTIVE entries past endDate
      await this.prisma.farmerPlanHistory.updateMany({
        where: {
          status: FarmerPlanRecordStatus.ACTIVE,
          endDate: { not: null, lt: now },
        },
        data: { status: FarmerPlanRecordStatus.EXPIRED },
      });

      // 2. Mark newly lapsed GardenerPlans
      const lapsedGardenerPlans = await this.prisma.gardenerPlan.findMany({
        where: {
          plan: { not: GardenerSubscriptionPlan.FREE },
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
          .create(
            gp.gardenerId,
            NotificationType.PAYMENT_DUE,
            `Garden Plan Expired: ${gp.plan}`,
            `Your Garden ${gp.plan} plan expired. Renew now to retain premium garden care access.`,
            { gardenerPlanId: gp.id, plan: gp.plan },
          )
          .catch(() => null);
      }

      // 3. Pre-expiry warnings within configured warning window
      const expiringFarmerPlans = await this.prisma.farmerPlan.findMany({
        where: {
          plan: { not: FarmerSubscriptionPlan.FREE },
          endDate: { gt: now, lte: warningHorizon },
        },
        select: { id: true, farmerId: true, plan: true, endDate: true },
        take: 200,
      });

      for (const fp of expiringFarmerPlans) {
        if (!fp.endDate) continue;
        const recent = await this.prisma.notification.findFirst({
          where: {
            userId: fp.farmerId,
            type: NotificationType.PAYMENT_DUE,
            title: { startsWith: 'Plan Renewal Reminder:' },
            createdAt: { gte: dedupeWindow },
          },
          select: { id: true },
        });
        if (recent) continue;

        const daysLeft = Math.max(1, Math.ceil((fp.endDate.getTime() - now.getTime()) / DAY_MS));
        await this.notificationsService
          .create(
            fp.farmerId,
            NotificationType.PAYMENT_DUE,
            `Plan Renewal Reminder: ${daysLeft} day(s) left`,
            `Your ${fp.plan} plan expires in ${daysLeft} day(s) (${fp.endDate.toLocaleDateString('en-IN')}). Renew early to avoid interruption.`,
            { farmerPlanId: fp.id, plan: fp.plan, daysLeft },
          )
          .catch(() => null);
      }
    } catch (err: any) {
      this.logger.warn(`[PlanExpiry Cron] Failed: ${err?.message}`);
    }
  }

  /** Every 30 minutes: notify doctors and escalate to admins when crop reviews exceed 12h SLA */
  @Cron(CronExpression.EVERY_30_MINUTES)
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
          advisorReviewStatus: CropAdvisorReviewStatus.PENDING,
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

      if (overdueCrops.length === 0) return;

      const admins = await this.prisma.user.findMany({
        where: { role: { in: [Role.SUPER_ADMIN, Role.ADMIN] }, deletedAt: null },
        select: { id: true },
      });

      for (const crop of overdueCrops) {
        if (!crop.assignedAdvisorId) continue;
        const recentAlert = await this.prisma.notification.findFirst({
          where: {
            userId: crop.assignedAdvisorId,
            type: NotificationType.SYSTEM,
            title: { contains: `SLA Alert: ${crop.cropName}` },
            createdAt: { gte: alertDedupeWindow },
          },
          select: { id: true },
        });
        if (recentAlert) continue;

        const hoursPending = crop.submittedToAdvisorAt
          ? Math.round((now.getTime() - crop.submittedToAdvisorAt.getTime()) / HOUR_MS)
          : slaHours;

        await this.notificationsService
          .create(
            crop.assignedAdvisorId,
            NotificationType.SYSTEM,
            `SLA Alert: ${crop.cropName} awaiting review (${hoursPending}h)`,
            `Crop "${crop.cropName}" has been pending for ${hoursPending}h (SLA limit: ${slaHours}h). Please accept and prescribe the 1st dose urgently.`,
            { cropCycleId: crop.id },
          )
          .catch(() => null);

        for (const admin of admins) {
          await this.notificationsService
            .create(
              admin.id,
              NotificationType.SYSTEM,
              `Doctor SLA Breached (${hoursPending}h): ${crop.cropName}`,
              `Farmer ${crop.plot?.farm?.owner?.name || 'Farmer'} crop "${crop.cropName}" has exceeded the ${slaHours}h Doctor SLA. Review or reassign if needed.`,
              { cropCycleId: crop.id, advisorId: crop.assignedAdvisorId },
            )
            .catch(() => null);
        }
      }
    } catch (err: any) {
      this.logger.warn(`[DoctorSLA Cron] Failed: ${err?.message}`);
    }
  }

  /** Hourly payout release check after configurable 3-day hold window */
  @Cron(CronExpression.EVERY_HOUR)
  async handlePayoutHoldRelease() {
    try {
      const settings = await this.prisma.appSetting.findUnique({ where: { id: 'default' } });
      const holdDays = Number(settings?.doctorPayoutHoldDays ?? 3);
      const now = new Date();
      const holdCutoff = new Date(now.getTime() - holdDays * DAY_MS);

      // 1. Release any held [ESCROW_PAYOUT:<reqId>] on accepted crops past hold window
      if (this.walletService) {
        const heldAcceptedCrops = await this.prisma.cropCycle.findMany({
          where: {
            deletedAt: null,
            advisorReviewStatus: CropAdvisorReviewStatus.ACCEPTED,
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
          if (!requestId) continue;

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
                await this.walletService.credit(
                  req.selectedAdvisorId,
                  advCut,
                  `Advisor share after ${holdDays}d hold for "${crop.cropName}" (Net: ₹${advCut}, Doctor Fee: ₹${doctorFee}, Admin Fee: ${adminFeePct}%) for ${req.targetPlan} plan by ${farmerName} (PaymentRef: ${requestId})`,
                  { relatedUserId: req.farmerId },
                );
                await this.walletService.credit(
                  req.selectedDoctorId,
                  docCut,
                  `Doctor share after ${holdDays}d hold for "${crop.cropName}" (Net: ₹${docCut}, Doctor Fee: ₹${doctorFee}, Admin Fee: ${adminFeePct}%) for ${req.targetPlan} plan by ${farmerName} (PaymentRef: ${requestId})`,
                  { relatedUserId: req.farmerId },
                );
              } else if (recipientId && netPayout > 0) {
                await this.walletService.credit(
                  recipientId,
                  netPayout,
                  `Crop Doctor payout released after ${holdDays}d hold for "${crop.cropName}" (Net: ₹${netPayout}, Doctor Fee: ₹${doctorFee}, Admin Fee: ${adminFeePct}%) for ${req.targetPlan} plan by ${farmerName} (PaymentRef: ${requestId})`,
                  { relatedUserId: req.farmerId },
                );
              }
            }
          }

          await this.prisma.cropCycle.update({
            where: { id: crop.id },
            data: { notes: cleanedNotes },
          });
        }
      }

      // 2. Promote SellerPayout rows older than holdDays (where items are delivered) from PENDING to PROCESSING
      const eligiblePayouts = await this.prisma.sellerPayout.findMany({
        where: {
          status: SellerPayoutStatus.PENDING,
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
        if (payout.orderItems.length === 0) continue;
        const storeSubOrders = payout.orderItems.flatMap((item) =>
          (item.order?.subOrders || []).filter((so) => so.sellerStoreId === payout.sellerStoreId),
        );
        if (storeSubOrders.length === 0) continue;
        const hasPendingOrUndelivered = storeSubOrders.some(
          (so) => so.orderStatus !== 'DELIVERED',
        );
        if (hasPendingOrUndelivered) continue;

        await this.prisma.sellerPayout.update({
          where: { id: payout.id },
          data: { status: SellerPayoutStatus.PROCESSING },
        });
      }

      // 3. Alert admins for submitted CropCycleInstallments held beyond hold window
      const overdueInstallments = await this.prisma.cropCycleInstallment.count({
        where: {
          status: PlanPaymentStatus.SUBMITTED,
          updatedAt: { lte: holdCutoff },
        },
      });
      if (overdueInstallments > 0) {
        this.logger.log(`[PayoutHold Cron] ${overdueInstallments} submitted crop installment(s) exceed ${holdDays}d hold window.`);
      }
    } catch (err: any) {
      this.logger.warn(`[PayoutHold Cron] Failed: ${err?.message}`);
    }
  }

  /** Hourly cleanup of expired KingConnect sync/demand/payment requests */
  @Cron(CronExpression.EVERY_HOUR)
  async handleKingConnectExpiry() {
    if (!this.kingConnectService) return;
    try {
      const res = await this.kingConnectService.expireStaleRequests();
      if (res.syncs + res.demands + res.payments > 0) {
        this.logger.log(`[KingConnect Cron] Expired requests: ${JSON.stringify(res)}`);
      }
    } catch (err: any) {
      this.logger.warn(`[KingConnect Cron] Failed: ${err?.message}`);
    }
  }

  /** Daily 3 AM cleanup of expired temporary media-store files and rows */
  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async handleMediaStoreCleanup() {
    if (!this.mediaStoreService) return;
    await this.mediaStoreService.cleanupExpiredMedia();
  }
}
