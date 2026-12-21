import type { AuthUser } from '../../common/types/auth-user.type';
import { FarmerPlanPaymentsService } from './farmer-plan-payments.service';
import { InitiateFarmerPlanPaymentDto } from './dto/initiate-farmer-plan-payment.dto';
import { SubmitFarmerPlanPaymentDto } from './dto/submit-farmer-plan-payment.dto';
import { RejectFarmerPlanPaymentDto } from './dto/reject-farmer-plan-payment.dto';
export declare class FarmerPlanPaymentsController {
    private readonly farmerPlanPaymentsService;
    constructor(farmerPlanPaymentsService: FarmerPlanPaymentsService);
    initiate(user: AuthUser, dto: InitiateFarmerPlanPaymentDto, farmerId?: string): Promise<{
        status: string;
        confirmed: boolean;
        activated: boolean;
        activeGateway: string;
        paidViaPoints: number;
        paymentLink: null;
        phonepeRedirectUrl: null;
        cashfreeSessionId: null;
        cashfreePaymentLink: null;
        razorpayShortUrl: null;
        upiLink: null;
        payeeVpa: any;
        payeeName: any;
        message: string;
        farmer: {
            id: string;
            kingId: string | null;
            mobile: string;
            name: string;
        };
        id: string;
        rejectionReason: string | null;
        amount: import("@prisma/client/runtime/library").Decimal;
        requestedAt: Date;
        farmerId: string;
        daysGranted: number;
        targetPlan: import(".prisma/client").$Enums.FarmerSubscriptionPlan;
        utr: string | null;
        screenshotUrl: string | null;
        submittedAt: Date | null;
        confirmedAt: Date | null;
        confirmedById: string | null;
        selectedDoctorId: string | null;
        selectedAdvisorId: string | null;
        doctorKingId: string | null;
        advisorKingId: string | null;
        rejectedAt: Date | null;
    } | {
        activeGateway: "PHONEPE" | "CASHFREE" | "RAZORPAY" | "PAYU" | "STRIPE" | "PAYTM" | "CCAVENUE" | "INSTAMOJO" | "EASEBUZZ";
        paymentLink: string;
        phonepeRedirectUrl: string | null;
        cashfreeSessionId: string | null;
        cashfreePaymentLink: string | null;
        razorpayShortUrl: string | null;
        upiLink: null;
        payeeVpa: any;
        payeeName: any;
        breakdown: {
            advisorFee: number;
            platformFee: number;
            platformFeePercent: number;
            gstTax: number;
            gstPercent: number;
            totalPayable: number;
        } | null;
        farmer: {
            id: string;
            kingId: string | null;
            mobile: string;
            name: string;
        };
        id: string;
        status: import(".prisma/client").$Enums.PlanPaymentStatus;
        rejectionReason: string | null;
        amount: import("@prisma/client/runtime/library").Decimal;
        requestedAt: Date;
        farmerId: string;
        daysGranted: number;
        targetPlan: import(".prisma/client").$Enums.FarmerSubscriptionPlan;
        utr: string | null;
        screenshotUrl: string | null;
        submittedAt: Date | null;
        confirmedAt: Date | null;
        confirmedById: string | null;
        selectedDoctorId: string | null;
        selectedAdvisorId: string | null;
        doctorKingId: string | null;
        advisorKingId: string | null;
        rejectedAt: Date | null;
    }>;
    getCropCareUpgradeQuote(user: AuthUser, doctorId: string, monthlyPlanTier?: string, billingPeriodDays?: string): Promise<{
        isUpgrade: boolean;
        currentTier: number;
        currentCropsLimit: number;
        currentTierFee: number;
        daysRemaining: number;
        targetTier: 1 | 2 | 3;
        targetCropsLimit: number;
        targetTierFee: number;
        unusedCredit: number;
        netAdvisorFee: number;
        platformFee: number;
        gstTax: number;
        totalPayable: number;
        billingPeriodDays: number;
    }>;
    listMine(user: AuthUser): import(".prisma/client").Prisma.PrismaPromise<({
        farmer: {
            id: string;
            kingId: string | null;
            mobile: string;
            name: string;
        };
    } & {
        id: string;
        status: import(".prisma/client").$Enums.PlanPaymentStatus;
        rejectionReason: string | null;
        amount: import("@prisma/client/runtime/library").Decimal;
        requestedAt: Date;
        farmerId: string;
        daysGranted: number;
        targetPlan: import(".prisma/client").$Enums.FarmerSubscriptionPlan;
        utr: string | null;
        screenshotUrl: string | null;
        submittedAt: Date | null;
        confirmedAt: Date | null;
        confirmedById: string | null;
        selectedDoctorId: string | null;
        selectedAdvisorId: string | null;
        doctorKingId: string | null;
        advisorKingId: string | null;
        rejectedAt: Date | null;
    })[]>;
    listPending(): import(".prisma/client").Prisma.PrismaPromise<({
        farmer: {
            id: string;
            kingId: string | null;
            mobile: string;
            name: string;
        };
    } & {
        id: string;
        status: import(".prisma/client").$Enums.PlanPaymentStatus;
        rejectionReason: string | null;
        amount: import("@prisma/client/runtime/library").Decimal;
        requestedAt: Date;
        farmerId: string;
        daysGranted: number;
        targetPlan: import(".prisma/client").$Enums.FarmerSubscriptionPlan;
        utr: string | null;
        screenshotUrl: string | null;
        submittedAt: Date | null;
        confirmedAt: Date | null;
        confirmedById: string | null;
        selectedDoctorId: string | null;
        selectedAdvisorId: string | null;
        doctorKingId: string | null;
        advisorKingId: string | null;
        rejectedAt: Date | null;
    })[]>;
    submit(user: AuthUser, id: string, dto: SubmitFarmerPlanPaymentDto): Promise<({
        farmer: {
            id: string;
            kingId: string | null;
            mobile: string;
            name: string;
        };
    } & {
        id: string;
        status: import(".prisma/client").$Enums.PlanPaymentStatus;
        rejectionReason: string | null;
        amount: import("@prisma/client/runtime/library").Decimal;
        requestedAt: Date;
        farmerId: string;
        daysGranted: number;
        targetPlan: import(".prisma/client").$Enums.FarmerSubscriptionPlan;
        utr: string | null;
        screenshotUrl: string | null;
        submittedAt: Date | null;
        confirmedAt: Date | null;
        confirmedById: string | null;
        selectedDoctorId: string | null;
        selectedAdvisorId: string | null;
        doctorKingId: string | null;
        advisorKingId: string | null;
        rejectedAt: Date | null;
    }) | {
        isAutoActivated: boolean;
        coupon: any;
        plan: any;
        newEndDate: any;
        advisorHired: any;
        farmer: {
            id: string;
            kingId: string | null;
            mobile: string;
            name: string;
        };
        id: string;
        status: import(".prisma/client").$Enums.PlanPaymentStatus;
        rejectionReason: string | null;
        amount: import("@prisma/client/runtime/library").Decimal;
        requestedAt: Date;
        farmerId: string;
        daysGranted: number;
        targetPlan: import(".prisma/client").$Enums.FarmerSubscriptionPlan;
        utr: string | null;
        screenshotUrl: string | null;
        submittedAt: Date | null;
        confirmedAt: Date | null;
        confirmedById: string | null;
        selectedDoctorId: string | null;
        selectedAdvisorId: string | null;
        doctorKingId: string | null;
        advisorKingId: string | null;
        rejectedAt: Date | null;
    }>;
    verify(user: AuthUser, id: string): Promise<{
        verified: boolean;
        status: string;
        request: {
            farmer: {
                id: string;
                kingId: string | null;
                mobile: string;
                name: string;
            };
        } & {
            id: string;
            status: import(".prisma/client").$Enums.PlanPaymentStatus;
            rejectionReason: string | null;
            amount: import("@prisma/client/runtime/library").Decimal;
            requestedAt: Date;
            farmerId: string;
            daysGranted: number;
            targetPlan: import(".prisma/client").$Enums.FarmerSubscriptionPlan;
            utr: string | null;
            screenshotUrl: string | null;
            submittedAt: Date | null;
            confirmedAt: Date | null;
            confirmedById: string | null;
            selectedDoctorId: string | null;
            selectedAdvisorId: string | null;
            doctorKingId: string | null;
            advisorKingId: string | null;
            rejectedAt: Date | null;
        };
    }>;
    confirm(user: AuthUser, id: string): Promise<{
        request: {
            farmer: {
                id: string;
                kingId: string | null;
                mobile: string;
                name: string;
            };
        } & {
            id: string;
            status: import(".prisma/client").$Enums.PlanPaymentStatus;
            rejectionReason: string | null;
            amount: import("@prisma/client/runtime/library").Decimal;
            requestedAt: Date;
            farmerId: string;
            daysGranted: number;
            targetPlan: import(".prisma/client").$Enums.FarmerSubscriptionPlan;
            utr: string | null;
            screenshotUrl: string | null;
            submittedAt: Date | null;
            confirmedAt: Date | null;
            confirmedById: string | null;
            selectedDoctorId: string | null;
            selectedAdvisorId: string | null;
            doctorKingId: string | null;
            advisorKingId: string | null;
            rejectedAt: Date | null;
        };
        coupon: any;
        plan: any;
        newEndDate: any;
        advisorHired: any;
    }>;
    reject(user: AuthUser, id: string, dto: RejectFarmerPlanPaymentDto): Promise<{
        farmer: {
            id: string;
            kingId: string | null;
            mobile: string;
            name: string;
        };
    } & {
        id: string;
        status: import(".prisma/client").$Enums.PlanPaymentStatus;
        rejectionReason: string | null;
        amount: import("@prisma/client/runtime/library").Decimal;
        requestedAt: Date;
        farmerId: string;
        daysGranted: number;
        targetPlan: import(".prisma/client").$Enums.FarmerSubscriptionPlan;
        utr: string | null;
        screenshotUrl: string | null;
        submittedAt: Date | null;
        confirmedAt: Date | null;
        confirmedById: string | null;
        selectedDoctorId: string | null;
        selectedAdvisorId: string | null;
        doctorKingId: string | null;
        advisorKingId: string | null;
        rejectedAt: Date | null;
    }>;
}
