import { BadRequestException, ForbiddenException, Inject, Injectable, Logger, NotFoundException, Optional, forwardRef } from '@nestjs/common';
import { CropAdvisorReviewStatus, FarmerSubscriptionPlan, HiringModelType, NotificationType, PlanCouponCategory, PlanPaymentStatus, Role, WalletTransactionType } from '@prisma/client';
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
import { ReferralsService } from '../referrals/referrals.service';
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
    @Inject(forwardRef(() => CashfreeService)) private readonly cashfreeService: CashfreeService,
    @Inject(forwardRef(() => RazorpayService)) private readonly razorpayService: RazorpayService,
    @Inject(forwardRef(() => PhonePeService)) private readonly phonePeService: PhonePeService,
    @Optional() private readonly referralsService?: ReferralsService,
  ) {}

  private resolveMonthlyTierMeta(
    doctor: { feeVipMonthly?: any; feeAdditionalCropMonthly?: any; monthlyIncludedCrops?: number | null },
    docSettings: Record<string, any>,
    tierNum = 1,
  ): { tier: 1 | 2 | 3; fee: number; cropsLimit: number } {
    const parseFee = (val: unknown): number => {
      if (val === null || val === undefined || val === '') return 0;
      const num = Number(val);
      return Number.isFinite(num) && num >= 0 ? num : 0;
    };
    const p1Fee =
      parseFee(docSettings.monthlyPlan1Fee) ||
      parseFee(docSettings.monthlyFee) ||
      parseFee(doctor.feeVipMonthly) ||
      parseFee((doctor as any).monthlyFee);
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

  /**
   * Option A (Pro-rated credit + fresh cycle) quote for upgrading a Crop Care Monthly Plan
   * from a smaller crop-limit tier to a larger tier while preserving all existing linked crops.
   */
  async getCropCareUpgradeQuote(farmerId: string, doctorId: string, monthlyPlanTier = 1, billingPeriodDays = 30) {
    if (!doctorId) {
      throw new BadRequestException('doctorId is required.');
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
      throw new NotFoundException('Selected Crop Doctor was not found.');
    }

    const appSettings = await this.appSettingsService.get();
    const docSettings = ((appSettings?.featureFlags as any)?.doctorSettings?.[doctor.id] as any) || {};
    const targetMeta = this.resolveMonthlyTierMeta(doctor, docSettings, monthlyPlanTier);
    const monthsMultiplier = Math.max(1, Math.round((billingPeriodDays || 30) / 30));
    const targetTierFee = targetMeta.fee * monthsMultiplier;

    const now = new Date();
    const activeSub = await this.prisma.advisorSubscription.findFirst({
      where: {
        farmerId,
        status: 'ACTIVE' as any,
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

    // Server-side authoritative pricing calculation (NEVER trust client customAmount)
    let baseAmount = 0;
    let feeBreakdown: {
      advisorFee: number;
      platformFee: number;
      platformFeePercent: number;
      gstTax: number;
      gstPercent: number;
      totalPayable: number;
    } | null = null;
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
        throw new NotFoundException('Selected Crop Doctor/Advisor was not found.');
      }

      const inferredModel =
        dto.hiringModel ||
        (daysGranted <= 1
          ? 'PAY_PER_CONSULTATION'
          : daysGranted <= 31
          ? 'MONTHLY_SUBSCRIPTION'
          : 'PER_CROP');

      const parseStrictFee = (val: any): number => {
        if (val === null || val === undefined || val === '') return 0;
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
              status: 'ACTIVE' as any,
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
            advisorReviewStatus: { in: [CropAdvisorReviewStatus.PENDING, CropAdvisorReviewStatus.ACCEPTED] },
            status: { notIn: ['COMPLETED', 'DEACTIVE', 'FAILED'] as any },
            stage: { not: 'COMPLETED' as any },
            hiringModel: 'MONTHLY_SUBSCRIPTION' as any,
            plot: { farm: { ownerId: targetFarmerId, deletedAt: null } },
          },
        });
        if (activeAssign && activeUnderDoc < includedCap) {
          advisorFee = 0;
        } else {
          advisorFee = parseStrictFee(doctor.feeAdditionalCropMonthly);
          if (advisorFee <= 0) {
            throw new BadRequestException('Selected doctor has not configured an additional crop monthly fee.');
          }
        }
      } else if (inferredModel === 'ADDITIONAL_CROP') {
        advisorFee = parseStrictFee(doctor.feeAdditionalCropMonthly);
        if (advisorFee <= 0) {
          throw new BadRequestException('Selected doctor has not configured an additional crop monthly fee.');
        }
      } else if (inferredModel === 'MONTHLY_SUBSCRIPTION') {
        const docSettings = ((appSettings?.featureFlags as any)?.doctorSettings?.[doctor.id] as any) || {};
        if (docSettings.monthlyPlanEnabled === false) {
          throw new BadRequestException('Selected doctor does not offer Monthly Care Plan.');
        }
        const quote = await this.getCropCareUpgradeQuote(
          targetFarmerId,
          doctor.id,
          dto.monthlyPlanTier ?? 1,
          daysGranted,
        );
        if (quote.targetTierFee <= 0) {
          throw new BadRequestException('Selected doctor does not offer Monthly Care Plan.');
        }
        advisorFee = quote.isUpgrade ? quote.netAdvisorFee : quote.targetTierFee;
        monthlyUpgradeMetaTag = `[${quote.isUpgrade ? 'UPGRADE_TIER' : 'MONTHLY_TIER'}:${quote.targetTier}|CROPS:${quote.targetCropsLimit}|FEE:${quote.targetTierFee}]`;
      } else if (inferredModel === 'PAY_PER_CONSULTATION') {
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
                hiringModel: { in: ['PER_CROP', 'MONTHLY_SUBSCRIPTION'] as any },
                advisorReviewStatus: { in: [CropAdvisorReviewStatus.PENDING, CropAdvisorReviewStatus.ACCEPTED] },
              },
              select: { id: true },
            })
          : null;
        if (hasMonthlyWithDoc || hasSeasonalCropWithDoc) {
          throw new BadRequestException(
            'You already have an active Monthly or Seasonal plan with this doctor. Free SOS consultation is already included!',
          );
        }
        advisorFee = parseStrictFee(doctor.feePerConsultation ?? doctor.doctorConsultationFee);
        if (advisorFee <= 0) {
          throw new BadRequestException('Selected doctor does not offer Single Consultation.');
        }
      } else {
        advisorFee = parseStrictFee(doctor.feePerCropSeason);
        if (advisorFee <= 0) {
          throw new BadRequestException('Selected doctor does not offer Crop-Wise Care Plan.');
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
      } else {
        feeBreakdown = {
          advisorFee: 0,
          platformFee: 0,
          platformFeePercent: Number(appSettings?.advisorPlatformFeePercent ?? 10),
          gstTax: 0,
          gstPercent: 18,
          totalPayable: 0,
        };
      }
    } else {
      if (!pricing) {
        throw new BadRequestException('Pricing for this plan is not configured yet. Please contact support.');
      }
      let annualBase = Number(pricing.price);
      const planConfig = (appSettings?.featureFlags as any)?.farmerPlanConfigs?.[dto.targetPlan];
      if (planConfig?.offer?.enabled && Number(planConfig.offer?.offerPrice) > 0) {
        annualBase = Number(planConfig.offer.offerPrice);
      }
      if (daysGranted >= 1095) {
        const discountPct = Math.min(90, Math.max(0, Number(planConfig?.threeYearDiscountPercent ?? 10)));
        baseAmount = Math.round(annualBase * 3 * (1 - discountPct / 100));
      } else {
        baseAmount = annualBase;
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

    // Wallet Points Redemption: Paid plans (Farmer Plan & Crop Care / Doctor) allow up to 100% of plan price in points.
    // NOTE: Points are held logically and ONLY debited once the plan activates inside fulfillPaymentRequest().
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

    // Record selected crop temporarily on CropCycle.notes (untouched visually until payment succeeds)
    const targetDocForCrop = dto.selectedDoctorId || dto.selectedAdvisorId || '';
    if (dto.cropCycleId) {
      const targetCrop = await this.prisma.cropCycle.findFirst({
        where: { id: dto.cropCycleId, deletedAt: null, plot: { farm: { ownerId: targetFarmerId, deletedAt: null } } },
        select: { id: true, notes: true },
      });
      if (targetCrop) {
        const inferredModel =
          daysGranted === 1
            ? HiringModelType.PAY_PER_CONSULTATION
            : daysGranted === 30
              ? HiringModelType.MONTHLY_SUBSCRIPTION
              : HiringModelType.PER_CROP;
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

    // If fully covered by Wallet Points / Free Tier (₹0 payable), activate immediately!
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
        const rzpRes: any = await this.razorpayService.createPaymentLink({
          orderId: `PLAN-${request.id}`,
          amount,
          customerPhone: farmer.mobile,
          customerName: farmer.name,
          callbackUrl: redirectCallbackUrl,
          notes: { farmerPlanPaymentRequestId: request.id },
        });
        razorpayShortUrl = rzpRes?.shortUrl || rzpRes?.short_url || rzpRes?.paymentLink || null;
        paymentLink = razorpayShortUrl;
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
      breakdown: feeBreakdown,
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

    const holdMatch = request.utr?.match(/\[WALLET_HOLD:[0-9.]+\]/);
    const mergedUtr = [dto.utr, holdMatch?.[0]].filter(Boolean).join(' ').trim() || request.utr;
    const updated = await this.prisma.farmerPlanPaymentRequest.update({
      where: { id },
      data: { status: PlanPaymentStatus.SUBMITTED, submittedAt: new Date(), utr: mergedUtr, screenshotUrl: dto.screenshotUrl },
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

  /**
   * Idempotent wallet credit helper for Doctor/Advisor payouts (never double-credits).
   */
  private async creditDoctorOrAdvisorShare(
    request: { id: string; farmerId: string; amount: any; targetPlan: FarmerSubscriptionPlan; selectedDoctorId: string | null; selectedAdvisorId: string | null; utr?: string | null },
    farmerName: string,
    overrideDoctorFee?: number,
  ) {
    const docFeeMatch = request.utr?.match(/\[DOC_FEE:([0-9.]+)\]/);
    const doctorFee =
      overrideDoctorFee && overrideDoctorFee > 0
        ? overrideDoctorFee
        : docFeeMatch
          ? Number(docFeeMatch[1])
          : Number(request.amount || 0);
    if (doctorFee <= 0) return;

    const alreadyPaid = await this.prisma.walletTransaction.findFirst({
      where: { reason: { contains: `(PaymentRef: ${request.id})` } },
      select: { id: true },
    });
    if (alreadyPaid) return;

    const appSettings = await this.prisma.appSetting.findUnique({ where: { id: 'default' } });
    const adminFeePercent = Number(appSettings?.advisorAdminFeePercent ?? 10.0);
    const adminFee = Math.round(doctorFee * (adminFeePercent / 100));
    const doctorAdvisorPayout = Math.max(0, doctorFee - adminFee);
    if (doctorAdvisorPayout <= 0) return;

    if (request.selectedDoctorId && request.selectedAdvisorId) {
      const advisorCut = Math.round(doctorAdvisorPayout * 0.50);
      const doctorCut = doctorAdvisorPayout - advisorCut;
      await this.walletService.credit(
        request.selectedAdvisorId,
        advisorCut,
        `Advisor consultation share (Net: ₹${advisorCut}, Doctor Fee: ₹${doctorFee}, Admin Fee: ${adminFeePercent}%) for ${request.targetPlan} plan by ${farmerName} (PaymentRef: ${request.id})`,
        { relatedUserId: request.farmerId },
      );
      await this.walletService.credit(
        request.selectedDoctorId,
        doctorCut,
        `Doctor consultation share (Net: ₹${doctorCut}, Doctor Fee: ₹${doctorFee}, Admin Fee: ${adminFeePercent}%) for ${request.targetPlan} plan by ${farmerName} (PaymentRef: ${request.id})`,
        { relatedUserId: request.farmerId },
      );
    } else if (request.selectedDoctorId) {
      await this.walletService.credit(
        request.selectedDoctorId,
        doctorAdvisorPayout,
        `Crop Doctor consultation payout (Net: ₹${doctorAdvisorPayout}, Doctor Fee: ₹${doctorFee}, Admin Fee: ${adminFeePercent}%) for ${request.targetPlan} plan by ${farmerName} (PaymentRef: ${request.id})`,
        { relatedUserId: request.farmerId },
      );
    } else if (request.selectedAdvisorId) {
      await this.walletService.credit(
        request.selectedAdvisorId,
        doctorAdvisorPayout,
        `Farm Advisor consultation payout (Net: ₹${doctorAdvisorPayout}, Doctor Fee: ₹${doctorFee}, Admin Fee: ${adminFeePercent}%) for ${request.targetPlan} plan by ${farmerName} (PaymentRef: ${request.id})`,
        { relatedUserId: request.farmerId },
      );
    }
  }

  /**
   * Unified idempotent fulfillment for ALL payment paths (PhonePe, Cashfree, Razorpay, Wallet Points, Admin UPI Confirm):
   * 1. Marks request CONFIRMED
   * 2. Immediately activates plan + hires selected Doctor as ACTIVE (no Doctor hire acceptance step!)
   * 3. Submits any linked CropCycle to the Doctor's PENDING queue so Doctor sees it & sends 1st dose
   * 4. Holds doctor payout in escrow on pending crop acceptance (releases immediately if no crop linked)
   */
  async fulfillPaymentRequest(
    requestId: string,
    utrRef?: string,
    opts?: { confirmedById?: string; isRecurring?: boolean; allowRepair?: boolean },
  ) {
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
    const cleanUtr =
      (utrRef || request.utr || 'GATEWAY-PAID')
        .replace(/\[WALLET_HOLD:[^\]]+\]/g, '')
        .replace(/\[DOC_FEE:[^\]]+\]/g, '')
        .trim() || 'GATEWAY-PAID';

    const claimed = await this.prisma.$transaction(async (tx) => {
      const claimRes = await tx.farmerPlanPaymentRequest.updateMany({
        where: { id: requestId, status: { not: PlanPaymentStatus.CONFIRMED } },
        data: {
          status: PlanPaymentStatus.CONFIRMED,
          utr: cleanUtr,
          submittedAt: request.submittedAt ?? now,
          confirmedAt: now,
          ...(opts?.confirmedById ? { confirmedById: opts.confirmedById } : {}),
        },
      });
      if (claimRes.count > 0 && heldPoints > 0) {
        await tx.$executeRaw`SELECT "id" FROM "users" WHERE "id" = ${request.farmerId} FOR UPDATE`;
        const [credits, debits] = await Promise.all([
          tx.walletTransaction.aggregate({
            where: { userId: request.farmerId, type: WalletTransactionType.CREDIT },
            _sum: { amount: true },
          }),
          tx.walletTransaction.aggregate({
            where: { userId: request.farmerId, type: WalletTransactionType.DEBIT },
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
              type: WalletTransactionType.DEBIT,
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

    const isAdvisorPlan = Boolean(
      targetAdvisorOrDoctorId ||
      request.targetPlan === FarmerSubscriptionPlan.SMART ||
      request.targetPlan === FarmerSubscriptionPlan.SUPER ||
      request.targetPlan === FarmerSubscriptionPlan.GOLD ||
      request.targetPlan === FarmerSubscriptionPlan.ROYAL,
    );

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
      const prefix = request.targetPlan === FarmerSubscriptionPlan.PRO ? 'FB' : request.targetPlan === FarmerSubscriptionPlan.SMART ? 'FP' : 'FS';
      const code = `${prefix}${Math.floor(100000 + Math.random() * 900000)}`;
      coupon = await this.prisma.farmerPlanCoupon.create({
        data: {
          code,
          category: isAdvisorPlan ? PlanCouponCategory.DOCTOR_CONSULTATION : PlanCouponCategory.FARMER_PLAN,
          plan: request.targetPlan,
          daysGranted: request.daysGranted,
          assignedFarmerId: request.farmerId,
          assignedAdvisorId: targetAdvisorOrDoctorId ?? undefined,
          doctorKingId: request.doctorKingId ?? null,
          advisorKingId: request.advisorKingId ?? null,
          createdById: opts?.confirmedById ?? request.selectedDoctorId ?? request.farmerId,
          createdByRole: Role.ADMIN,
          isUsed: true,
          usedAt: now,
          usedByFarmerId: request.farmerId,
          generationCostAmount: request.amount,
        },
      });
    }

    const result = await this.farmerPlansService.applyPlanChange(
      request.farmerId,
      request.targetPlan,
      request.daysGranted,
      coupon.id,
      targetAdvisorOrDoctorId,
    );

    // Activate or upgrade AdvisorSubscription for Monthly Crop Care Plan while keeping existing linked crops intact
    let advisorSubEndDate: Date | null = null;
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
            status: 'ACTIVE' as any,
            startDate: now,
            notes: 'Monthly Crop Care Plan activated',
          },
        });
      } else if (assignment.status !== ('ACTIVE' as any)) {
        assignment = await this.prisma.advisorAssignment.update({
          where: { id: assignment.id },
          data: { status: 'ACTIVE' as any, startDate: now },
        });
      }

      const existingSub = await this.prisma.advisorSubscription.findFirst({
        where: { farmerId: request.farmerId, advisorAssignment: { id: assignment.id } },
        orderBy: { endDate: 'desc' },
      });
      // When extending the same active plan (not a tier upgrade), extend directly from existing endDate
      const extendBaseDate =
        existingSub && !isUpgradeTierTag && existingSub.status === ('ACTIVE' as any) && existingSub.endDate && existingSub.endDate > now
          ? existingSub.endDate
          : now;
      const subEndDate = new Date(extendBaseDate.getTime() + request.daysGranted * DAY_MS);
      advisorSubEndDate = subEndDate;
      const cleanTierNote = tierTagMatch ? `[MONTHLY_TIER:${tierTagMatch[1]}|CROPS:${tierTagMatch[2]}${tierTagMatch[3] ? `|FEE:${tierTagMatch[3]}` : ''}]` : '';
      // Resolve a valid AdvisorPlan.id (FK -> advisor_plans), never FarmerPlan.id
      let advisorPlanRecord =
        (await this.prisma.advisorPlan.findFirst({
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
            hiringModel: HiringModelType.MONTHLY_SUBSCRIPTION,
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
            status: 'ACTIVE' as any,
            startDate: !isUpgradeTierTag && existingSub.status === ('ACTIVE' as any) && existingSub.startDate ? existingSub.startDate : now,
            endDate: subEndDate,
            planId: advisorPlanRecord.id,
            notes: [cleanedExistingNotes, cleanTierNote].filter(Boolean).join(' ').trim() || null,
          },
        });
      } else {
        await this.prisma.advisorSubscription.create({
          data: {
            farmerId: request.farmerId,
            advisorAssignment: { connect: { id: assignment.id } },
            planId: advisorPlanRecord.id,
            status: 'ACTIVE' as any,
            startDate: now,
            endDate: subEndDate,
            notes: cleanTierNote || null,
          },
        });
      }
    }

    // Activate any CropCycle tagged with [PENDING_PLAN_PAYMENT:${requestId}|...] -> submit to Doctor's PENDING queue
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
      const taggedModel = (match?.[2]?.trim() as HiringModelType) || HiringModelType.PER_CROP;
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
          advisorReviewStatus: CropAdvisorReviewStatus.PENDING,
          submittedToAdvisorAt: now,
          advisorAcceptedAt: null,
          notes: nextNotes,
        },
      });

      if (taggedDocId) {
        await this.notificationsService.create(
          taggedDocId,
          NotificationType.SYSTEM,
          `Pending Crop: ${crop.cropName} (Paid)`,
          `${request.farmer.name} hired you and sent "${crop.cropName}" for review. Please accept the crop and prescribe the 1st dose.`,
          { cropCycleId: crop.id, farmerId: request.farmerId },
        );
      }
    }

    // Escrow rule: if a pending crop is waiting doctor acceptance, hold payout until acceptByAdvisor(); otherwise credit immediately
    if (pendingTaggedCrops.length === 0) {
      await this.creditDoctorOrAdvisorShare(request, request.farmer.name, doctorBaseFee);
    }

    if (!isAlreadyConfirmed && totalAmount > 0 && this.referralsService) {
      await this.referralsService
        .creditLifetimeRoyalty(
          request.farmerId,
          totalAmount,
          targetAdvisorOrDoctorId ? 'SERVICE_HIRE' : 'PLAN_PURCHASE',
          `PLANPAY-${requestId}`,
        )
        .catch((err) => this.logger.warn(`Lifetime royalty notice for PLANPAY-${requestId}: ${err?.message}`));
    }

    const updated = await this.prisma.farmerPlanPaymentRequest.findUnique({ where: { id: requestId }, include: DETAIL_INCLUDE });

    if (!isAlreadyConfirmed) {
      await this.notificationsService.create(
        request.farmerId,
        NotificationType.SYSTEM,
        opts?.isRecurring ? '🔄 Auto-Debit Successful' : '✅ Payment Confirmed',
        pendingTaggedCrops.length > 0
          ? `Payment of ₹${request.amount} confirmed! Your Crop Doctor is hired and "${pendingTaggedCrops[0].cropName}" has been sent to the doctor's pending list for review & 1st dose.`
          : `Your payment of ₹${request.amount} was confirmed! ${result.plan.plan} plan is active until ${(advisorSubEndDate ?? result.newEndDate).toLocaleDateString('en-IN')}.${targetAdvisorOrDoctorId ? ' Your Crop Doctor is now hired and active.' : ''}`,
        { farmerPlanPaymentRequestId: requestId, couponCode: coupon.code },
      );
    }

    return { request: updated ?? request, coupon, ...result, submittedCropsCount: pendingTaggedCrops.length };
  }

  /** Live gateway verification called on browser redirect or app return to guarantee instant activation without waiting for webhooks. */
  async verifyPaymentStatus(user: AuthUser, id: string) {
    const request = await this.findOwnedOrThrow(user, id);

    if (request.status === PlanPaymentStatus.CONFIRMED) {
      const targetDoc = request.selectedDoctorId || request.selectedAdvisorId;
      let needsRepair = false;
      if (targetDoc && request.daysGranted >= 28) {
        const activeAssign = await this.prisma.advisorAssignment.findFirst({
          where: { farmerId: request.farmerId, advisorId: targetDoc, status: 'ACTIVE', deletedAt: null },
          select: { id: true },
        });
        if (!activeAssign) needsRepair = true;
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

    if (request.status === PlanPaymentStatus.REJECTED) {
      return { verified: false, status: 'REJECTED', request };
    }

    // Check PhonePe status live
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
            data: { status: PlanPaymentStatus.REJECTED, rejectedAt: new Date(), rejectionReason: 'PhonePe payment failed or cancelled.' },
            include: DETAIL_INCLUDE,
          });
          return { verified: false, status: 'REJECTED', request: rejected };
        }
      } catch {
        // Order may belong to another gateway
      }
    }

    // Check Cashfree status live
    try {
      const cfStatus: any = await this.cashfreeService.verifyPayment(`PLAN-${id}`, user);
      if (cfStatus?.order_status === 'PAID' || cfStatus?.status === 'PAID') {
        const fulfilled = await this.fulfillPaymentRequest(id, 'CASHFREE-AUTO');
        return { verified: true, status: 'CONFIRMED', request: fulfilled?.request ?? request };
      }
    } catch {
      // Order may belong to another gateway
    }

    // Check Razorpay Payment Link status live
    try {
      const rzpStatus = await this.razorpayService.checkPaymentLinkByReferenceId(`PLAN-${id}`);
      if (rzpStatus.paid) {
        const fulfilled = await this.fulfillPaymentRequest(id, `RAZORPAY-${rzpStatus.paymentId || 'AUTO'}`);
        return { verified: true, status: 'CONFIRMED', request: fulfilled?.request ?? request };
      }
    } catch {
      // Order may belong to another gateway
    }

    return { verified: false, status: request.status, request };
  }

  /** Admin has verified the UPI payment manually and confirms it — activates plan, hires doctor, submits pending crop & releases/holds escrow. */
  async confirm(admin: AuthUser, id: string) {
    const request = await this.prisma.farmerPlanPaymentRequest.findUnique({ where: { id }, include: DETAIL_INCLUDE });
    if (!request) {
      throw new NotFoundException('Payment request not found.');
    }
    if (request.status !== PlanPaymentStatus.SUBMITTED) {
      throw new BadRequestException('Only submitted payment requests can be confirmed.');
    }

    const fulfilled = await this.fulfillPaymentRequest(id, request.utr || 'UPI-CONFIRMED', {
      confirmedById: admin.id,
    });
    if (!fulfilled) {
      throw new NotFoundException('Payment request could not be fulfilled.');
    }

    return { request: fulfilled.request, coupon: (fulfilled as any).coupon, plan: (fulfilled as any).plan, newEndDate: (fulfilled as any).newEndDate, advisorHired: (fulfilled as any).advisorHired ?? false };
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
