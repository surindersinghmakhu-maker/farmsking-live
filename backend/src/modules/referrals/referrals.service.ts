import { Injectable } from '@nestjs/common';
import { FarmerSubscriptionPlan, PlanCouponCategory, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { WalletService } from '../wallet/wallet.service';
import { AuthUser } from '../../common/types/auth-user.type';



@Injectable()
export class ReferralsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly walletService: WalletService,
  ) {}

  /** Link a new user to their referrer using King ID (e.g. 100238), Mobile, Coupon Code, or User ID */
  async linkReferralOnSignUp(referredUserId: string, referrerKingId: string) {
    if (!referrerKingId) return null;

    const cleanInput = referrerKingId.trim();
    const rawDigits = cleanInput.replace(/\D/g, '');
    const cleanMobile = rawDigits.slice(-10);

    let referrer = await this.prisma.user.findFirst({
      where: {
        OR: [
          { id: cleanInput },
          { kingId: { equals: cleanInput, mode: 'insensitive' } },
          ...(rawDigits
            ? [
                { kingId: rawDigits },
                { kingId: rawDigits.padStart(8, '0') },
                { kingId: { endsWith: rawDigits } },
              ]
            : []),
          ...(cleanMobile.length === 10
            ? [{ mobile: cleanMobile }, { mobile: `+91${cleanMobile}` }, { mobile: { endsWith: cleanMobile } }]
            : []),
        ],
        deletedAt: null,
      },
    });

    if (!referrer) {
      const coupon = await this.prisma.coupon.findFirst({
        where: { code: { equals: cleanInput, mode: 'insensitive' } },
        select: { createdById: true, businessPartnerId: true },
      });
      const ownerId = coupon?.createdById || coupon?.businessPartnerId;
      if (ownerId) {
        referrer = await this.prisma.user.findFirst({
          where: { id: ownerId, deletedAt: null },
        });
      }
    }


    if (!referrer || referrer.id === referredUserId) {
      return null;
    }

    // Check if already referred
    const existing = await this.prisma.userReferral.findUnique({
      where: { referredUserId },
    });
    if (existing) return existing;

    // Create Level 1 Direct Referral and sync referredById on User
    const directRef = await this.prisma.userReferral.create({
      data: {
        referrerId: referrer.id,
        referredUserId,
        level: 1,
        trustScoreBonus: 10,
      },
    });

    await this.prisma.user.updateMany({
      where: { id: referredUserId, referredById: null },
      data: { referredById: referrer.id },
    });

    // Check if referrer was also referred (Level 2 Grandparent Referral)
    const grandparentRef = await this.prisma.userReferral.findUnique({
      where: { referredUserId: referrer.id },
    });

    if (grandparentRef) {
      await this.prisma.userReferral.create({
        data: {
          referrerId: grandparentRef.referrerId,
          referredUserId,
          level: 2,
          trustScoreBonus: 5,
        },
      }).catch(() => null);
    }

    // 20-Referral Milestone Reward: Check if referrer reached 20 referrals to issue 1 Free Admin Plan Coupon
    await this.checkAndRewardMilestoneFreeCoupon(referrer.id).catch(() => null);

    return directRef;
  }


  /** Trigger idempotent Lifetime Royalty cashback when a referred user pays for a plan, store order, or doctor care */
  async creditLifetimeRoyalty(
    sourceUserId: string,
    purchaseAmount: number,
    royaltyType: 'PLAN_PURCHASE' | 'STORE_PURCHASE' | 'SERVICE_HIRE',
    referenceCode?: string,
  ) {
    if (!sourceUserId || !purchaseAmount || purchaseAmount <= 0) return;

    const sourceUser = await this.prisma.user.findUnique({
      where: { id: sourceUserId },
      select: { id: true, name: true, kingId: true, referredById: true },
    });
    if (!sourceUser) return;

    // Find referrers (Level 1 & Level 2); fall back to User.referredById if UserReferral row was missing
    let referrals: Array<{ referrerId: string; level: number }> = await this.prisma.userReferral.findMany({
      where: { referredUserId: sourceUserId },
      select: { referrerId: true, level: true },
    });
    if (referrals.length === 0 && sourceUser.referredById && sourceUser.referredById !== sourceUserId) {
      referrals = [{ referrerId: sourceUser.referredById, level: 1 }];
    }
    if (referrals.length === 0) return;

    const sourceLabel = `${sourceUser.name} (${sourceUser.kingId || 'Farmer'})`;
    const actionLabel =
      royaltyType === 'PLAN_PURCHASE'
        ? 'plan renewal'
        : royaltyType === 'SERVICE_HIRE'
        ? 'doctor care'
        : 'shopping';

    for (const ref of referrals) {
      if (!ref.referrerId || ref.referrerId === sourceUserId) continue;

      // Plan purchases = 1% (L1) / 0.5% (L2). Store shopping / Doctor care = 0.01% (L1) / 0.005% (L2)
      let rate = 0;
      if (royaltyType === 'PLAN_PURCHASE') {
        rate = ref.level === 1 ? 0.01 : 0.005;
      } else {
        rate = ref.level === 1 ? 0.0001 : 0.00005;
      }

      const royaltyAmount = Math.round(purchaseAmount * rate * 100) / 100;
      if (royaltyAmount <= 0) continue;

      const label = royaltyType === 'PLAN_PURCHASE' ? (ref.level === 1 ? '1%' : '0.5%') : (ref.level === 1 ? '0.01%' : '0.005%');
      await this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT "id" FROM "users" WHERE "id" = ${ref.referrerId} FOR UPDATE`;

        if (referenceCode) {
          const existing = await tx.referralRoyalty.findFirst({
            where: {
              userId: ref.referrerId,
              sourceUserId,
              royaltyType,
              referenceCode,
            },
            select: { id: true },
          });
          if (existing) return;
        }

        await tx.referralRoyalty.create({
          data: {
            userId: ref.referrerId,
            sourceUserId,
            amount: royaltyAmount,
            royaltyType,
            referenceCode: referenceCode || null,
          },
        });

        await tx.walletTransaction.create({
          data: {
            userId: ref.referrerId,
            type: 'CREDIT',
            amount: royaltyAmount,
            reason: `Lifetime Royalty (${label}) for ${actionLabel} by ${sourceLabel}`,
            relatedUserId: sourceUserId,
          },
        });
      });
    }
  }

  /** Check 20-referral milestone for a referrer and auto-generate 1 Free Admin Coupon in their account */
  async checkAndRewardMilestoneFreeCoupon(referrerId: string, planTier: FarmerSubscriptionPlan = FarmerSubscriptionPlan.PRO) {
    const threshold = 20; // 20 referrals threshold rule
    const directCount = await this.prisma.userReferral.count({
      where: { referrerId, level: 1 },
    });

    if (directCount > 0 && directCount % threshold === 0) {
      const superAdmin = await this.prisma.user.findFirst({
        where: { role: Role.SUPER_ADMIN, deletedAt: null },
        select: { id: true },
      });
      if (!superAdmin) return;

      const prefix = planTier === FarmerSubscriptionPlan.PRO ? 'FB' : planTier === FarmerSubscriptionPlan.SMART ? 'FP' : 'FS';
      const digits = Math.floor(100000 + Math.random() * 900000);
      const code = `${prefix}${digits}`;

      return this.prisma.farmerPlanCoupon.create({
        data: {
          code,
          category: PlanCouponCategory.FARMER_PLAN,
          plan: planTier,
          daysGranted: 365,
          assignedFarmerId: referrerId,
          createdById: superAdmin.id,
          createdByRole: Role.SUPER_ADMIN,
          generationCostAmount: null, // ₹0 Admin reward
        },
      });
    }
  }

  /** Get calling user's Farm Network Circle, referrals, and lifetime royalty income */
  async getMyReferralNetwork(user: AuthUser) {
    const directReferrals = await this.prisma.userReferral.findMany({
      where: { referrerId: user.id, level: 1 },
      include: {
        referredUser: {
          select: { id: true, name: true, kingId: true, mobile: true, createdAt: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const extendedReferrals = await this.prisma.userReferral.findMany({
      where: { referrerId: user.id, level: 2 },
      include: {
        referredUser: {
          select: { id: true, name: true, kingId: true, createdAt: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const royalties = await this.prisma.referralRoyalty.findMany({
      where: { userId: user.id },
      include: {
        sourceUser: { select: { id: true, name: true, kingId: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const totalRoyaltiesEarned = royalties.reduce((sum, r) => sum + Number(r.amount), 0);

    const currentUser = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { kingId: true },
    });

    const inviteKingId = currentUser?.kingId || user.id;
    const inviteUrl = `https://farmsking.in/register?ref=${inviteKingId}`;
    const appDownloadUrl = `https://play.google.com/store/apps/details?id=com.farmsking.app&referrer=${encodeURIComponent(`ref=${inviteKingId}`)}`;
    const appWebDownloadUrl = `https://farmsking.in/app?ref=${encodeURIComponent(inviteKingId)}`;

    return {
      kingId: inviteKingId,
      inviteUrl,
      appDownloadUrl,
      appWebDownloadUrl,
      directCount: directReferrals.length,
      extendedCount: extendedReferrals.length,
      totalNetworkCount: directReferrals.length + extendedReferrals.length,
      totalRoyaltiesEarned: Math.round(totalRoyaltiesEarned * 100) / 100,
      directReferrals,
      extendedReferrals,
      royaltiesHistory: royalties,
    };
  }
}
