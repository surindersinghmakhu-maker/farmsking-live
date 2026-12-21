import type { AuthUser } from '../../common/types/auth-user.type';
import { WalletService } from './wallet.service';
import { CreditWalletDto } from './dto/credit-wallet.dto';
export declare class WalletController {
    private readonly walletService;
    constructor(walletService: WalletService);
    getMyWallet(user: AuthUser): Promise<{
        balance: number;
        welcomeEarnings: number;
        referralEarnings: number;
        commissionEarnings: number;
        transactions: ({
            relatedUser: {
                id: string;
                kingId: string | null;
                mobile: string;
                name: string;
            } | null;
        } & {
            id: string;
            createdAt: Date;
            type: import(".prisma/client").$Enums.WalletTransactionType;
            userId: string;
            amount: import("@prisma/client/runtime/library").Decimal;
            reason: string;
            couponRedemptionId: string | null;
            withdrawalRequestId: string | null;
            relatedUserId: string | null;
        })[];
    }>;
    claimWelcomeBonus(user: AuthUser): Promise<{
        balance: number;
        welcomeEarnings: number;
        referralEarnings: number;
        commissionEarnings: number;
        transactions: ({
            relatedUser: {
                id: string;
                kingId: string | null;
                mobile: string;
                name: string;
            } | null;
        } & {
            id: string;
            createdAt: Date;
            type: import(".prisma/client").$Enums.WalletTransactionType;
            userId: string;
            amount: import("@prisma/client/runtime/library").Decimal;
            reason: string;
            couponRedemptionId: string | null;
            withdrawalRequestId: string | null;
            relatedUserId: string | null;
        })[];
    }>;
    getReferralStatement(user: AuthUser): Promise<{
        summary: {
            totalReferees: number;
            totalIssuedBonus: number;
            totalPendingBonus: number;
            signupBonusAmount: number;
            welcomeBonusAmount: number;
            planUpgradeBonusAmount: number;
        };
        myReferralInfo: any;
        referees: {
            refereeId: string;
            refereeName: string;
            refereeKingId: string;
            registrationDate: string;
            issuedAmount: number;
            signupBonusIssued: number;
            planBonusIssued: number;
            pendingAmount: number;
            status: string;
            shoppingBonusStatus: "CREDITED" | "PENDING_7_DAYS" | null;
            referenceCodeUsed: string;
        }[];
    }>;
    getAdminAllWallets(search?: string, role?: string, page?: string, limit?: string): Promise<{
        total: number;
        page: number;
        limit: number;
        totalPages: number;
        items: {
            balance: number;
            totalCredit: number;
            totalDebit: number;
            pendingWithdrawal: number;
            welcomeEarnings: number;
            referralEarnings: number;
            commissionEarnings: number;
            roles: import(".prisma/client").$Enums.Role[];
            id: string;
            kingId: string | null;
            mobile: string;
            role: import(".prisma/client").$Enums.Role;
            name: string;
            upiId: string | null;
            bankAccountNumber: string | null;
            bankIfsc: string | null;
            createdAt: Date;
        }[];
    }>;
    getAdminBonusReport(): Promise<{
        summary: {
            totalBonusIssued: number;
            totalWelcome: number;
            countWelcome: number;
            totalReferralSignup: number;
            countReferralSignup: number;
            totalReferralPlan: number;
            countReferralPlan: number;
            totalOtherBonus: number;
            countOtherBonus: number;
            totalWalletLiability: number;
            totalExpiredPoints: number;
            pendingSevenDayOrderCount: number;
            totalBonusTransactions: number;
        };
        transactions: {
            id: string;
            amount: number;
            reason: string;
            createdAt: Date;
            category: "OTHER" | "WELCOME" | "REFERRAL_SIGNUP" | "REFERRAL_PLAN";
            user: {
                id: string;
                kingId: string | null;
                mobile: string;
                role: import(".prisma/client").$Enums.Role;
                name: string;
            };
            relatedUser: {
                id: string;
                kingId: string | null;
                mobile: string;
                role: import(".prisma/client").$Enums.Role;
                name: string;
            } | null;
        }[];
    }>;
    getAdminAutomatedReport(): Promise<{
        generatedAt: string;
        summary: {
            totalActiveBalanceUsers: number;
            totalSystemLiability: number;
            totalWithdrawalsCount: number;
            totalPendingWithdrawals: number;
            countPendingWithdrawals: number;
            totalApprovedWithdrawals: number;
            countApprovedWithdrawals: number;
            totalRejectedWithdrawals: number;
            countRejectedWithdrawals: number;
            totalManualCredits: number;
            totalManualDebits: number;
            totalInAppSpending: number;
        };
        activeBalanceUsers: {
            balance: number;
            totalCredit: number;
            totalDebit: number;
            welcomeEarnings: number;
            referralEarnings: number;
            commissionEarnings: number;
            id: string;
            kingId: string | null;
            mobile: string;
            role: import(".prisma/client").$Enums.Role;
            name: string;
            upiId: string | null;
            bankAccountNumber: string | null;
            bankIfsc: string | null;
            createdAt: Date;
        }[];
        withdrawals: ({
            businessPartner: {
                id: string;
                kingId: string | null;
                mobile: string;
                name: string;
                upiId: string | null;
                bankAccountNumber: string | null;
                bankIfsc: string | null;
            };
        } & {
            id: string;
            status: import(".prisma/client").$Enums.WithdrawalStatus;
            notes: string | null;
            businessPartnerId: string;
            platformExpense: boolean;
            requestedAmount: import("@prisma/client/runtime/library").Decimal;
            approvedAmount: import("@prisma/client/runtime/library").Decimal | null;
            platformFeeAmount: import("@prisma/client/runtime/library").Decimal | null;
            gstAmount: import("@prisma/client/runtime/library").Decimal | null;
            netPayableAmount: import("@prisma/client/runtime/library").Decimal | null;
            requestedAt: Date;
            processedAt: Date | null;
            processedById: string | null;
        })[];
        manualTransactions: ({
            user: {
                id: string;
                kingId: string | null;
                mobile: string;
                role: import(".prisma/client").$Enums.Role;
                name: string;
            };
        } & {
            id: string;
            createdAt: Date;
            type: import(".prisma/client").$Enums.WalletTransactionType;
            userId: string;
            amount: import("@prisma/client/runtime/library").Decimal;
            reason: string;
            couponRedemptionId: string | null;
            withdrawalRequestId: string | null;
            relatedUserId: string | null;
        })[];
        inAppUsageTransactions: ({
            user: {
                id: string;
                kingId: string | null;
                mobile: string;
                role: import(".prisma/client").$Enums.Role;
                name: string;
            };
        } & {
            id: string;
            createdAt: Date;
            type: import(".prisma/client").$Enums.WalletTransactionType;
            userId: string;
            amount: import("@prisma/client/runtime/library").Decimal;
            reason: string;
            couponRedemptionId: string | null;
            withdrawalRequestId: string | null;
            relatedUserId: string | null;
        })[];
    }>;
    getWalletForUser(userId: string): Promise<{
        balance: number;
        welcomeEarnings: number;
        referralEarnings: number;
        commissionEarnings: number;
        transactions: ({
            relatedUser: {
                id: string;
                kingId: string | null;
                mobile: string;
                name: string;
            } | null;
        } & {
            id: string;
            createdAt: Date;
            type: import(".prisma/client").$Enums.WalletTransactionType;
            userId: string;
            amount: import("@prisma/client/runtime/library").Decimal;
            reason: string;
            couponRedemptionId: string | null;
            withdrawalRequestId: string | null;
            relatedUserId: string | null;
        })[];
    }>;
    creditWallet(admin: AuthUser, userId: string, dto: CreditWalletDto): Promise<{
        balance: number;
        welcomeEarnings: number;
        referralEarnings: number;
        commissionEarnings: number;
        transactions: ({
            relatedUser: {
                id: string;
                kingId: string | null;
                mobile: string;
                name: string;
            } | null;
        } & {
            id: string;
            createdAt: Date;
            type: import(".prisma/client").$Enums.WalletTransactionType;
            userId: string;
            amount: import("@prisma/client/runtime/library").Decimal;
            reason: string;
            couponRedemptionId: string | null;
            withdrawalRequestId: string | null;
            relatedUserId: string | null;
        })[];
    }>;
    debitWallet(admin: AuthUser, userId: string, dto: CreditWalletDto): Promise<{
        balance: number;
        welcomeEarnings: number;
        referralEarnings: number;
        commissionEarnings: number;
        transactions: ({
            relatedUser: {
                id: string;
                kingId: string | null;
                mobile: string;
                name: string;
            } | null;
        } & {
            id: string;
            createdAt: Date;
            type: import(".prisma/client").$Enums.WalletTransactionType;
            userId: string;
            amount: import("@prisma/client/runtime/library").Decimal;
            reason: string;
            couponRedemptionId: string | null;
            withdrawalRequestId: string | null;
            relatedUserId: string | null;
        })[];
    }>;
}
