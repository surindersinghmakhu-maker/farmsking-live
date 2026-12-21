import type { AuthUser } from '../../common/types/auth-user.type';
import { PlanRenewalService } from './plan-renewal.service';
import { CreatePlanRenewalCouponDto } from './dto/create-plan-renewal-coupon.dto';
import { RedeemPlanRenewalCouponDto } from './dto/redeem-plan-renewal-coupon.dto';
import { GrantPlanDaysDto } from './dto/grant-plan-days.dto';
export declare class PlanRenewalController {
    private readonly planRenewalService;
    constructor(planRenewalService: PlanRenewalService);
    create(user: AuthUser, dto: CreatePlanRenewalCouponDto): Promise<{
        id: string;
        createdAt: Date;
        assignedAdvisorId: string | null;
        createdById: string;
        code: string;
        daysGranted: number;
        assignedFarmerId: string | null;
        isUsed: boolean;
        usedAt: Date | null;
        bonusDayApplied: boolean;
    }>;
    listAll(): import(".prisma/client").Prisma.PrismaPromise<({
        assignedAdvisor: {
            id: string;
            mobile: string;
            name: string;
        } | null;
        assignedFarmer: {
            id: string;
            mobile: string;
            name: string;
        } | null;
    } & {
        id: string;
        createdAt: Date;
        assignedAdvisorId: string | null;
        createdById: string;
        code: string;
        daysGranted: number;
        assignedFarmerId: string | null;
        isUsed: boolean;
        usedAt: Date | null;
        bonusDayApplied: boolean;
    })[]>;
    listMine(user: AuthUser): import(".prisma/client").Prisma.PrismaPromise<{
        id: string;
        createdAt: Date;
        assignedAdvisorId: string | null;
        createdById: string;
        code: string;
        daysGranted: number;
        assignedFarmerId: string | null;
        isUsed: boolean;
        usedAt: Date | null;
        bonusDayApplied: boolean;
    }[]>;
    getUpiLink(user: AuthUser, farmerId?: string): Promise<{
        upiLink: string;
        amount: number;
        farmerKingId: string;
        planName: string;
    }>;
    preview(user: AuthUser, code: string, farmerId?: string): Promise<{
        daysGranted: number;
        bonusDayApplied: boolean;
        newEndDate: Date;
        isFirstHire: boolean;
    }>;
    redeem(user: AuthUser, code: string, dto: RedeemPlanRenewalCouponDto): Promise<{
        subscription: {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            deletedAt: Date | null;
            startDate: Date | null;
            endDate: Date | null;
            status: import(".prisma/client").$Enums.SubscriptionPlanStatus;
            notes: string | null;
            cancelledAt: Date | null;
            requestedAt: Date;
            farmerId: string;
            planId: string;
            approvedAt: Date | null;
            approvedById: string | null;
        };
        daysAdded: number;
        bonusDayApplied: boolean;
        newEndDate: Date;
        isFirstHire: boolean;
    }>;
    grantDays(dto: GrantPlanDaysDto): Promise<{
        subscription: {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            deletedAt: Date | null;
            startDate: Date | null;
            endDate: Date | null;
            status: import(".prisma/client").$Enums.SubscriptionPlanStatus;
            notes: string | null;
            cancelledAt: Date | null;
            requestedAt: Date;
            farmerId: string;
            planId: string;
            approvedAt: Date | null;
            approvedById: string | null;
        };
        daysAdded: number;
        newEndDate: Date;
    }>;
}
