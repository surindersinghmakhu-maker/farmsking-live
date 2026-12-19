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
Object.defineProperty(exports, "__esModule", { value: true });
exports.WalletService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const whatsapp_service_1 = require("../whatsapp/whatsapp.service");
let WalletService = class WalletService {
    constructor(prisma, whatsappBotService) {
        this.prisma = prisma;
        this.whatsappBotService = whatsappBotService;
    }
    credit(userId, amount, reason, meta) {
        return this.prisma.walletTransaction.create({
            data: { userId, type: client_1.WalletTransactionType.CREDIT, amount, reason, ...meta },
        });
    }
    async debit(userId, amount, reason, meta) {
        const safeAmount = Number(amount);
        if (!Number.isFinite(safeAmount) || safeAmount <= 0) {
            throw new common_1.BadRequestException('Debit amount must be greater than zero.');
        }
        return this.prisma.$transaction(async (tx) => {
            await tx.$executeRaw `SELECT "id" FROM "users" WHERE "id" = ${userId} FOR UPDATE`;
            const [credits, debits] = await Promise.all([
                tx.walletTransaction.aggregate({
                    where: { userId, type: client_1.WalletTransactionType.CREDIT },
                    _sum: { amount: true },
                }),
                tx.walletTransaction.aggregate({
                    where: { userId, type: client_1.WalletTransactionType.DEBIT },
                    _sum: { amount: true },
                }),
            ]);
            const balance = Number(credits._sum.amount ?? 0) - Number(debits._sum.amount ?? 0);
            if (balance + 0.0001 < safeAmount) {
                throw new common_1.BadRequestException(`Insufficient wallet points balance (available: ${Math.max(0, Math.floor(balance))}, required: ${safeAmount}).`);
            }
            return tx.walletTransaction.create({
                data: { userId, type: client_1.WalletTransactionType.DEBIT, amount: safeAmount, reason, ...meta },
            });
        });
    }
    async expireStaleBonusPoints(userId) {
        const expiryDays = 180;
        const cutoff = new Date(Date.now() - expiryDays * 24 * 60 * 60 * 1000);
        try {
            return await this.prisma.$transaction(async (tx) => {
                await tx.$executeRaw `SELECT "id" FROM "users" WHERE "id" = ${userId} FOR UPDATE`;
                const [allCredits, debitsAgg] = await Promise.all([
                    tx.walletTransaction.findMany({
                        where: { userId, type: client_1.WalletTransactionType.CREDIT },
                        orderBy: { createdAt: 'asc' },
                        select: { amount: true, reason: true, createdAt: true },
                    }),
                    tx.walletTransaction.aggregate({
                        where: { userId, type: client_1.WalletTransactionType.DEBIT },
                        _sum: { amount: true },
                    }),
                ]);
                let remainingDebits = Number(debitsAgg._sum.amount ?? 0);
                let expirable = 0;
                for (const c of allCredits) {
                    const amt = Number(c.amount ?? 0);
                    if (amt <= 0)
                        continue;
                    const used = Math.min(amt, remainingDebits);
                    remainingDebits = Math.max(0, remainingDebits - used);
                    const unspent = amt - used;
                    const reasonLower = (c.reason || '').toLowerCase();
                    const isPromoBonus = reasonLower.includes('welcome') ||
                        reasonLower.includes('referral') ||
                        reasonLower.includes('bonus') ||
                        reasonLower.includes('offer');
                    if (unspent > 0 && isPromoBonus && c.createdAt < cutoff) {
                        expirable += unspent;
                    }
                }
                const toExpire = Math.floor(expirable * 100) / 100;
                if (toExpire >= 1) {
                    await tx.walletTransaction.create({
                        data: {
                            userId,
                            type: client_1.WalletTransactionType.DEBIT,
                            amount: toExpire,
                            reason: '⏳ Bonus Points Expired (180-day validity)',
                        },
                    });
                    return toExpire;
                }
                return 0;
            });
        }
        catch {
            return 0;
        }
    }
    async getBalance(userId) {
        const [credits, debits] = await Promise.all([
            this.prisma.walletTransaction.aggregate({
                where: { userId, type: client_1.WalletTransactionType.CREDIT },
                _sum: { amount: true },
            }),
            this.prisma.walletTransaction.aggregate({
                where: { userId, type: client_1.WalletTransactionType.DEBIT },
                _sum: { amount: true },
            }),
        ]);
        return Number(credits._sum.amount ?? 0) - Number(debits._sum.amount ?? 0);
    }
    async ensureWelcomeBonus(userId) {
        try {
            await this.prisma.$transaction(async (tx) => {
                await tx.$executeRaw `SELECT "id" FROM "users" WHERE "id" = ${userId} FOR UPDATE`;
                const dbUser = await tx.user.findUnique({
                    where: { id: userId },
                    select: { id: true, name: true, kingId: true, referredById: true, deletedAt: true },
                });
                if (!dbUser || dbUser.deletedAt || !dbUser.referredById)
                    return;
                const referrerUserId = dbUser.referredById;
                if (referrerUserId !== userId) {
                    const secondLockId = referrerUserId;
                    await tx.$executeRaw `SELECT "id" FROM "users" WHERE "id" = ${secondLockId} FOR UPDATE`;
                }
                const [settings, referrer, existingWelcomeTx, existingReferrerTx] = await Promise.all([
                    tx.appSetting.findUnique({ where: { id: 'default' } }),
                    tx.user.findUnique({
                        where: { id: referrerUserId },
                        select: { id: true, role: true, roles: true },
                    }),
                    tx.walletTransaction.findFirst({
                        where: { userId, type: client_1.WalletTransactionType.CREDIT, reason: { contains: 'Welcome' } },
                        select: { id: true },
                    }),
                    tx.walletTransaction.findFirst({
                        where: {
                            userId: referrerUserId,
                            type: client_1.WalletTransactionType.CREDIT,
                            relatedUserId: userId,
                            reason: { contains: 'Referral Income' },
                        },
                        select: { id: true },
                    }),
                ]);
                if (existingWelcomeTx && existingReferrerTx)
                    return;
                const flags = settings?.featureFlags || {};
                const stdReferralBonus = Number(settings?.referralSignupBonusAmount ?? 10);
                const stdNewUserBonus = Number(settings?.newUserSignupBonusAmount ?? 10);
                const partnerReferralBonus = Number(flags.partnerReferralCommissionAmount ?? settings?.partnerReferralCommissionAmount ?? 100);
                const partnerRefereeBonus = Number(flags.partnerRefereeSignupBonusAmount ?? settings?.partnerRefereeSignupBonusAmount ?? 20);
                const isPartner = referrer?.role === 'AGENT' || (Array.isArray(referrer?.roles) && referrer.roles.includes('AGENT'));
                const todayStr = new Date().toISOString().split('T')[0];
                const stdCampaignFlag = Boolean(flags.referralOfferSchemeEnabled ?? settings?.referralOfferSchemeEnabled);
                const stdExpiry = flags.referralOfferExpiryDate || settings?.referralOfferExpiryDate;
                const isStdCampaignActive = stdCampaignFlag && (!stdExpiry || stdExpiry >= todayStr);
                const partnerCampaignFlag = Boolean(flags.partnerOfferSchemeEnabled ?? settings?.partnerOfferSchemeEnabled);
                const partnerExpiry = flags.partnerOfferExpiryDate || settings?.partnerOfferExpiryDate;
                const isPartnerCampaignActive = partnerCampaignFlag && (!partnerExpiry || partnerExpiry >= todayStr);
                const activeNewUserBonus = isPartner
                    ? isPartnerCampaignActive
                        ? Number(flags.partnerOfferNewUserBonus ?? partnerRefereeBonus)
                        : partnerRefereeBonus
                    : isStdCampaignActive
                        ? Number(flags.referralOfferNewUserBonus ?? stdNewUserBonus)
                        : stdNewUserBonus;
                if (!existingWelcomeTx && activeNewUserBonus > 0) {
                    await tx.walletTransaction.create({
                        data: {
                            userId,
                            type: client_1.WalletTransactionType.CREDIT,
                            amount: activeNewUserBonus,
                            reason: '🎁 Welcome Offer Bonus (Referral Signup)',
                            relatedUserId: referrerUserId,
                        },
                    });
                }
                const activeBonus = isPartner
                    ? isPartnerCampaignActive
                        ? Number(flags.partnerOfferReferrerBonus ?? partnerReferralBonus)
                        : partnerReferralBonus
                    : isStdCampaignActive
                        ? Number(flags.referralOfferReferrerBonus ?? stdReferralBonus)
                        : stdReferralBonus;
                if (!existingReferrerTx && activeBonus > 0 && referrer) {
                    await tx.walletTransaction.create({
                        data: {
                            userId: referrerUserId,
                            type: client_1.WalletTransactionType.CREDIT,
                            amount: activeBonus,
                            reason: `🎉 Referral Income (${isPartner ? 'Agent Commission' : 'New user joined'}: ${dbUser.name || dbUser.kingId || 'User'})`,
                            relatedUserId: userId,
                        },
                    });
                }
            });
        }
        catch (e) {
            console.warn('Failed to ensure welcome bonus:', e);
        }
    }
    async syncAllUserReferralBonuses() {
        try {
            const referredUsers = await this.prisma.user.findMany({
                where: { referredById: { not: null }, deletedAt: null },
                select: { id: true },
                orderBy: { createdAt: 'desc' },
                take: 500,
            });
            for (const u of referredUsers) {
                await this.ensureWelcomeBonus(u.id);
            }
        }
        catch (e) {
            console.warn('Failed to sync all referral bonuses:', e);
        }
    }
    async getMyWallet(user) {
        await this.ensureWelcomeBonus(user.id);
        await this.expireStaleBonusPoints(user.id);
        return this.getWalletForUser(user.id);
    }
    async processDeliveredOrderReferralBonus(customerId) {
        try {
            const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
            await this.prisma.$transaction(async (tx) => {
                const dbUser = await tx.user.findUnique({
                    where: { id: customerId },
                    select: { id: true, name: true, kingId: true, referredById: true },
                });
                if (!dbUser || !dbUser.referredById)
                    return;
                const referrerId = dbUser.referredById;
                await tx.$executeRaw `SELECT "id" FROM "users" WHERE "id" = ${referrerId} FOR UPDATE`;
                const [alreadyCredited, maturedOrder, settings, referrer] = await Promise.all([
                    tx.walletTransaction.findFirst({
                        where: {
                            userId: referrerId,
                            type: client_1.WalletTransactionType.CREDIT,
                            relatedUserId: customerId,
                            reason: { contains: 'Shopping Referral Bonus' },
                        },
                        select: { id: true },
                    }),
                    tx.customerOrder.findFirst({
                        where: {
                            customerId,
                            status: 'DELIVERED',
                            OR: [
                                { deliveryDate: { lte: sevenDaysAgo } },
                                { deliveryDate: null, orderDate: { lte: sevenDaysAgo } },
                            ],
                        },
                        orderBy: { orderDate: 'asc' },
                        select: { id: true, orderNumber: true },
                    }),
                    tx.appSetting.findUnique({ where: { id: 'default' } }),
                    tx.user.findUnique({ where: { id: referrerId }, select: { id: true, role: true, roles: true } }),
                ]);
                if (alreadyCredited || !maturedOrder || !referrer)
                    return;
                const flags = settings?.featureFlags || {};
                const isPartner = referrer.role === 'AGENT' || (Array.isArray(referrer.roles) && referrer.roles.includes('AGENT'));
                const bonusPoints = isPartner
                    ? Number(flags.partnerShoppingReferralBonus ?? settings?.referralPaidPlanBonusAmount ?? 50)
                    : Number(flags.shoppingReferralBonus ?? settings?.referralSignupBonusAmount ?? 10);
                if (bonusPoints > 0) {
                    await tx.walletTransaction.create({
                        data: {
                            userId: referrerId,
                            type: client_1.WalletTransactionType.CREDIT,
                            amount: bonusPoints,
                            reason: `🛍️ Shopping Referral Bonus (7-day return window cleared · Order #${maturedOrder.orderNumber}: ${dbUser.name || dbUser.kingId || 'User'})`,
                            relatedUserId: customerId,
                        },
                    });
                }
            });
        }
        catch (e) {
            console.warn('Failed to process 7-day delivered order referral bonus:', e);
        }
    }
    async processAllMaturedOrderReferralBonuses() {
        const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        const maturedOrders = await this.prisma.customerOrder.findMany({
            where: {
                status: 'DELIVERED',
                customer: { referredById: { not: null }, deletedAt: null },
                OR: [
                    { deliveryDate: { lte: sevenDaysAgo } },
                    { deliveryDate: null, orderDate: { lte: sevenDaysAgo } },
                ],
            },
            select: { customerId: true },
            distinct: ['customerId'],
            take: 200,
        });
        for (const o of maturedOrders) {
            await this.processDeliveredOrderReferralBonus(o.customerId);
        }
    }
    async getWalletForUser(userId) {
        const [balance, transactions, allCredits] = await Promise.all([
            this.getBalance(userId),
            this.prisma.walletTransaction.findMany({
                where: { userId },
                orderBy: { createdAt: 'desc' },
                take: 200,
                include: { relatedUser: { select: { id: true, name: true, kingId: true, mobile: true } } },
            }),
            this.prisma.walletTransaction.findMany({
                where: { userId, type: client_1.WalletTransactionType.CREDIT },
                select: { amount: true, reason: true },
            }),
        ]);
        let welcomeEarnings = 0;
        let referralEarnings = 0;
        let commissionEarnings = 0;
        for (const tx of allCredits) {
            const amt = Number(tx.amount || 0);
            const r = tx.reason.toLowerCase();
            if (r.includes('welcome')) {
                welcomeEarnings += amt;
            }
            else if (r.includes('referral') || r.includes('joined') || r.includes('plan bonus')) {
                referralEarnings += amt;
            }
            else {
                commissionEarnings += amt;
            }
        }
        return {
            balance,
            welcomeEarnings,
            referralEarnings,
            commissionEarnings,
            transactions,
        };
    }
    async getAdminBonusReport() {
        const bonusTxs = await this.prisma.walletTransaction.findMany({
            where: {
                type: client_1.WalletTransactionType.CREDIT,
                OR: [
                    { reason: { contains: 'Welcome' } },
                    { reason: { contains: 'Referral' } },
                    { reason: { contains: 'Bonus' } },
                    { reason: { contains: 'Offer' } },
                    { reason: { contains: 'Reward' } },
                ],
            },
            orderBy: { createdAt: 'desc' },
            take: 300,
            include: {
                user: { select: { id: true, name: true, mobile: true, kingId: true, role: true } },
                relatedUser: { select: { id: true, name: true, mobile: true, kingId: true, role: true } },
            },
        });
        let totalWelcome = 0, countWelcome = 0;
        let totalReferralSignup = 0, countReferralSignup = 0;
        let totalReferralPlan = 0, countReferralPlan = 0;
        let totalOtherBonus = 0, countOtherBonus = 0;
        const formattedTxs = bonusTxs.map((tx) => {
            const numAmt = Number(tx.amount || 0);
            const r = tx.reason.toLowerCase();
            let category = 'OTHER';
            if (r.includes('welcome')) {
                category = 'WELCOME';
                totalWelcome += numAmt;
                countWelcome++;
            }
            else if (r.includes('referral income') || (r.includes('referral') && r.includes('joined'))) {
                category = 'REFERRAL_SIGNUP';
                totalReferralSignup += numAmt;
                countReferralSignup++;
            }
            else if (r.includes('plan bonus') || (r.includes('referral') && r.includes('plan'))) {
                category = 'REFERRAL_PLAN';
                totalReferralPlan += numAmt;
                countReferralPlan++;
            }
            else {
                totalOtherBonus += numAmt;
                countOtherBonus++;
            }
            return {
                id: tx.id,
                amount: numAmt,
                reason: tx.reason,
                createdAt: tx.createdAt,
                category,
                user: tx.user,
                relatedUser: tx.relatedUser,
            };
        });
        const totalBonusIssued = totalWelcome + totalReferralSignup + totalReferralPlan + totalOtherBonus;
        const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        const [allCredits, allDebits, expiredDebits, recentDeliveredOrders] = await Promise.all([
            this.prisma.walletTransaction.aggregate({
                where: { type: client_1.WalletTransactionType.CREDIT },
                _sum: { amount: true },
            }),
            this.prisma.walletTransaction.aggregate({
                where: { type: client_1.WalletTransactionType.DEBIT },
                _sum: { amount: true },
            }),
            this.prisma.walletTransaction.aggregate({
                where: { type: client_1.WalletTransactionType.DEBIT, reason: { contains: 'Expired' } },
                _sum: { amount: true },
            }),
            this.prisma.customerOrder.count({
                where: {
                    status: 'DELIVERED',
                    customer: { referredById: { not: null }, deletedAt: null },
                    OR: [
                        { deliveryDate: { gt: sevenDaysAgo } },
                        { deliveryDate: null, orderDate: { gt: sevenDaysAgo } },
                    ],
                },
            }),
        ]);
        const totalWalletLiability = Number(allCredits._sum.amount ?? 0) - Number(allDebits._sum.amount ?? 0);
        const totalExpiredPoints = Number(expiredDebits._sum.amount ?? 0);
        return {
            summary: {
                totalBonusIssued,
                totalWelcome,
                countWelcome,
                totalReferralSignup,
                countReferralSignup,
                totalReferralPlan,
                countReferralPlan,
                totalOtherBonus,
                countOtherBonus,
                totalWalletLiability: Math.max(0, totalWalletLiability),
                totalExpiredPoints,
                pendingSevenDayOrderCount: recentDeliveredOrders,
                totalBonusTransactions: bonusTxs.length,
            },
            transactions: formattedTxs,
        };
    }
    async getAdminAutomatedReport() {
        const users = await this.prisma.user.findMany({
            where: { deletedAt: null },
            select: {
                id: true,
                name: true,
                mobile: true,
                kingId: true,
                role: true,
                upiId: true,
                bankAccountNumber: true,
                bankIfsc: true,
                createdAt: true,
            },
        });
        const userIds = users.map((u) => u.id);
        const [credits, debits, withdrawals, manualTxs, inAppUseTxs, creditTxs] = await Promise.all([
            this.prisma.walletTransaction.groupBy({
                by: ['userId'],
                where: { userId: { in: userIds }, type: client_1.WalletTransactionType.CREDIT },
                _sum: { amount: true },
            }),
            this.prisma.walletTransaction.groupBy({
                by: ['userId'],
                where: { userId: { in: userIds }, type: client_1.WalletTransactionType.DEBIT },
                _sum: { amount: true },
            }),
            this.prisma.withdrawalRequest.findMany({
                include: {
                    businessPartner: { select: { id: true, name: true, mobile: true, kingId: true, upiId: true, bankAccountNumber: true, bankIfsc: true } },
                },
                orderBy: { requestedAt: 'desc' },
            }),
            this.prisma.walletTransaction.findMany({
                where: {
                    OR: [
                        { reason: { contains: 'Manual', mode: 'insensitive' } },
                        { reason: { contains: 'Admin', mode: 'insensitive' } },
                        { reason: { contains: 'Deduct', mode: 'insensitive' } },
                        { reason: { contains: 'Credit', mode: 'insensitive' } },
                        { reason: { contains: 'Adjustment', mode: 'insensitive' } },
                    ],
                },
                orderBy: { createdAt: 'desc' },
                take: 300,
                include: { user: { select: { id: true, name: true, mobile: true, kingId: true, role: true } } },
            }),
            this.prisma.walletTransaction.findMany({
                where: {
                    type: client_1.WalletTransactionType.DEBIT,
                    OR: [
                        { reason: { contains: 'Plan', mode: 'insensitive' } },
                        { reason: { contains: 'Store', mode: 'insensitive' } },
                        { reason: { contains: 'Purchase', mode: 'insensitive' } },
                        { reason: { contains: 'Coupon', mode: 'insensitive' } },
                        { reason: { contains: 'Service', mode: 'insensitive' } },
                    ],
                },
                orderBy: { createdAt: 'desc' },
                take: 300,
                include: { user: { select: { id: true, name: true, mobile: true, kingId: true, role: true } } },
            }),
            this.prisma.walletTransaction.findMany({
                where: { userId: { in: userIds }, type: client_1.WalletTransactionType.CREDIT },
                select: { userId: true, amount: true, reason: true },
            }),
        ]);
        const creditMap = new Map(credits.map((c) => [c.userId, Number(c._sum.amount ?? 0)]));
        const debitMap = new Map(debits.map((d) => [d.userId, Number(d._sum.amount ?? 0)]));
        const welcomeMap = new Map();
        const referralMap = new Map();
        const commissionMap = new Map();
        creditTxs.forEach((tx) => {
            const amt = Number(tx.amount || 0);
            const r = tx.reason.toLowerCase();
            if (r.includes('welcome')) {
                welcomeMap.set(tx.userId, (welcomeMap.get(tx.userId) || 0) + amt);
            }
            else if (r.includes('referral') || r.includes('joined') || r.includes('plan bonus')) {
                referralMap.set(tx.userId, (referralMap.get(tx.userId) || 0) + amt);
            }
            else {
                commissionMap.set(tx.userId, (commissionMap.get(tx.userId) || 0) + amt);
            }
        });
        const activeBalanceUsers = users
            .map((u) => {
            const totalCredit = creditMap.get(u.id) || 0;
            const totalDebit = debitMap.get(u.id) || 0;
            const balance = totalCredit - totalDebit;
            const welcomeEarnings = welcomeMap.get(u.id) || 0;
            const referralEarnings = referralMap.get(u.id) || 0;
            const commissionEarnings = commissionMap.get(u.id) || 0;
            return { ...u, balance, totalCredit, totalDebit, welcomeEarnings, referralEarnings, commissionEarnings };
        })
            .filter((u) => u.balance > 0)
            .sort((a, b) => b.balance - a.balance);
        const totalSystemLiability = activeBalanceUsers.reduce((sum, u) => sum + u.balance, 0);
        let totalPendingWithdrawals = 0;
        let countPendingWithdrawals = 0;
        let totalApprovedWithdrawals = 0;
        let countApprovedWithdrawals = 0;
        let totalRejectedWithdrawals = 0;
        let countRejectedWithdrawals = 0;
        withdrawals.forEach((w) => {
            const amt = Number(w.approvedAmount || w.requestedAmount || 0);
            if (w.status === 'PENDING') {
                totalPendingWithdrawals += Number(w.requestedAmount || 0);
                countPendingWithdrawals++;
            }
            else if (w.status === 'APPROVED') {
                totalApprovedWithdrawals += amt;
                countApprovedWithdrawals++;
            }
            else if (w.status === 'REJECTED') {
                totalRejectedWithdrawals += Number(w.requestedAmount || 0);
                countRejectedWithdrawals++;
            }
        });
        const totalManualCredits = manualTxs
            .filter((t) => t.type === client_1.WalletTransactionType.CREDIT)
            .reduce((sum, t) => sum + Number(t.amount || 0), 0);
        const totalManualDebits = manualTxs
            .filter((t) => t.type === client_1.WalletTransactionType.DEBIT)
            .reduce((sum, t) => sum + Number(t.amount || 0), 0);
        const totalInAppSpending = inAppUseTxs.reduce((sum, t) => sum + Number(t.amount || 0), 0);
        return {
            generatedAt: new Date().toISOString(),
            summary: {
                totalActiveBalanceUsers: activeBalanceUsers.length,
                totalSystemLiability,
                totalWithdrawalsCount: withdrawals.length,
                totalPendingWithdrawals,
                countPendingWithdrawals,
                totalApprovedWithdrawals,
                countApprovedWithdrawals,
                totalRejectedWithdrawals,
                countRejectedWithdrawals,
                totalManualCredits,
                totalManualDebits,
                totalInAppSpending,
            },
            activeBalanceUsers,
            withdrawals,
            manualTransactions: manualTxs,
            inAppUsageTransactions: inAppUseTxs,
        };
    }
    async adminCreditWallet(admin, userId, amount, reason) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user) {
            throw new common_1.NotFoundException('User not found.');
        }
        const creditReason = reason?.trim() || `Manual credit by admin (${admin.id})`;
        await this.credit(userId, amount, creditReason);
        if (user.mobile && this.whatsappBotService) {
            try {
                const formattedAmount = `₹${Number(amount).toLocaleString('en-IN')}`;
                const isTrainerOrStaff = user.role === 'TECHNICAL_STAFF' || (Array.isArray(user.roles) && user.roles.includes('TECHNICAL_STAFF'));
                const title = isTrainerOrStaff ? '🎓 *FarmsKing Technical Staff Payout*' : '💳 *FarmsKing Wallet Credit Notice*';
                const message = `${title}\n\nHello *${user.name || 'User'}*,\nAdmin has credited *${formattedAmount}* to your FarmsKing Wallet.\n\n📌 *Reason / Note*: ${creditReason}\n\nYour updated wallet balance is now ready for withdrawal or in-app usage. Thank you!`;
                await this.whatsappBotService.sendDirectTextMessage(user.mobile, message);
            }
            catch (err) {
                console.warn('Failed to send WhatsApp credit alert:', err);
            }
        }
        return this.getWalletForUser(userId);
    }
    async adminDebitWallet(admin, userId, amount, reason) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user) {
            throw new common_1.NotFoundException('User not found.');
        }
        await this.debit(userId, amount, reason?.trim() || `Manual debit by admin (${admin.id})`);
        return this.getWalletForUser(userId);
    }
    async processPaidPlanReferralBonus(referredUserId) {
        try {
            await this.prisma.$transaction(async (tx) => {
                const dbUser = await tx.user.findUnique({
                    where: { id: referredUserId },
                    select: { id: true, name: true, kingId: true, referredById: true },
                });
                if (!dbUser || !dbUser.referredById)
                    return;
                const referrerId = dbUser.referredById;
                await tx.$executeRaw `SELECT "id" FROM "users" WHERE "id" = ${referrerId} FOR UPDATE`;
                const [alreadyPaidPlanBonus, settings, referrer] = await Promise.all([
                    tx.walletTransaction.findFirst({
                        where: {
                            userId: referrerId,
                            type: client_1.WalletTransactionType.CREDIT,
                            relatedUserId: referredUserId,
                            reason: { contains: 'Plan Bonus' },
                        },
                        select: { id: true },
                    }),
                    tx.appSetting.findUnique({ where: { id: 'default' } }),
                    tx.user.findUnique({
                        where: { id: referrerId },
                        select: { id: true, role: true, roles: true },
                    }),
                ]);
                if (alreadyPaidPlanBonus || !referrer)
                    return;
                const flags = settings?.featureFlags || {};
                const todayStr = new Date().toISOString().split('T')[0];
                const isPartner = referrer.role === 'AGENT' || (Array.isArray(referrer.roles) && referrer.roles.includes('AGENT'));
                const stdCampaignFlag = Boolean(flags.referralOfferSchemeEnabled ?? settings?.referralOfferSchemeEnabled);
                const stdExpiry = flags.referralOfferExpiryDate || settings?.referralOfferExpiryDate;
                const isStdCampaignActive = stdCampaignFlag && (!stdExpiry || stdExpiry >= todayStr);
                const partnerCampaignFlag = Boolean(flags.partnerOfferSchemeEnabled ?? settings?.partnerOfferSchemeEnabled);
                const partnerExpiry = flags.partnerOfferExpiryDate || settings?.partnerOfferExpiryDate;
                const isPartnerCampaignActive = partnerCampaignFlag && (!partnerExpiry || partnerExpiry >= todayStr);
                const stdPlanBonus = isStdCampaignActive && flags.referralOfferPaidPlanBonus !== undefined
                    ? Number(flags.referralOfferPaidPlanBonus)
                    : Number(settings?.referralPaidPlanBonusAmount ?? flags.referralPlanUpgradeBonusAmount ?? 50);
                const partnerPlanBonus = isPartnerCampaignActive && flags.partnerOfferPaidPlanBonus !== undefined
                    ? Number(flags.partnerOfferPaidPlanBonus)
                    : Number(flags.partnerReferralPaidPlanBonusAmount ?? settings?.partnerReferralPaidPlanBonusAmount ?? 100);
                const activePlanBonus = isPartner ? partnerPlanBonus : stdPlanBonus;
                if (activePlanBonus > 0) {
                    await tx.walletTransaction.create({
                        data: {
                            userId: referrerId,
                            type: client_1.WalletTransactionType.CREDIT,
                            amount: activePlanBonus,
                            reason: `👑 Referral Paid Plan Bonus (${isPartner ? 'Agent Bonus' : 'Referee upgraded plan'}: ${dbUser.name || dbUser.kingId || 'User'})`,
                            relatedUserId: referredUserId,
                        },
                    });
                }
            });
        }
        catch (e) {
            console.warn('Failed to process paid plan referral bonus:', e);
        }
    }
    async getReferralStatement(userId) {
        await this.ensureWelcomeBonus(userId);
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
            select: {
                id: true,
                name: true,
                kingId: true,
                referredById: true,
                referredBy: {
                    select: {
                        id: true,
                        name: true,
                        kingId: true,
                        mobile: true,
                    },
                },
            },
        });
        if (!user) {
            throw new common_1.NotFoundException('User not found.');
        }
        const settings = await this.prisma.appSetting.findUnique({ where: { id: 'default' } });
        const signupBonusAmount = Number(settings?.referralSignupBonusAmount ?? 10);
        const welcomeBonusAmount = Number(settings?.newUserSignupBonusAmount ?? 10);
        const planUpgradeBonusAmount = Number(settings?.referralPaidPlanBonusAmount ?? settings?.referralPlanUpgradeBonusAmount ?? 0);
        const referees = await this.prisma.user.findMany({
            where: { referredById: userId, deletedAt: null },
            select: {
                id: true,
                name: true,
                kingId: true,
                createdAt: true,
                farmerPlan: {
                    select: {
                        plan: true,
                        startDate: true,
                    },
                },
                farmerPlanHistory: {
                    select: {
                        id: true,
                        plan: true,
                    },
                    take: 1,
                },
            },
            orderBy: { createdAt: 'desc' },
        });
        const refereeIds = referees.map((r) => r.id);
        const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        const [walletTxs, deliveredOrders] = await Promise.all([
            this.prisma.walletTransaction.findMany({
                where: {
                    userId,
                    type: client_1.WalletTransactionType.CREDIT,
                    relatedUserId: { in: refereeIds },
                },
                select: {
                    amount: true,
                    reason: true,
                    relatedUserId: true,
                    createdAt: true,
                },
            }),
            refereeIds.length > 0
                ? this.prisma.customerOrder.findMany({
                    where: {
                        customerId: { in: refereeIds },
                        status: 'DELIVERED',
                    },
                    select: { customerId: true, deliveryDate: true, orderDate: true },
                    orderBy: { orderDate: 'asc' },
                })
                : Promise.resolve([]),
        ]);
        const refereeStatement = referees.map((referee) => {
            const refereeTxs = walletTxs.filter((tx) => tx.relatedUserId === referee.id);
            const signupTx = refereeTxs.find((tx) => tx.reason.includes('Referral Income') || tx.reason.includes('joined'));
            const planTx = refereeTxs.find((tx) => tx.reason.includes('Plan Bonus'));
            const shoppingTx = refereeTxs.find((tx) => tx.reason.includes('Shopping Referral Bonus'));
            const refDeliveredOrder = deliveredOrders.find((o) => o.customerId === referee.id);
            const deliveredAt = refDeliveredOrder?.deliveryDate || refDeliveredOrder?.orderDate;
            const shoppingBonusStatus = shoppingTx
                ? 'CREDITED'
                : refDeliveredOrder && deliveredAt && deliveredAt > sevenDaysAgo
                    ? 'PENDING_7_DAYS'
                    : null;
            const hasPaidPlan = (referee.farmerPlan && referee.farmerPlan.plan !== 'FREE') ||
                Boolean(planTx) ||
                referee.farmerPlanHistory.some((h) => h.plan !== 'FREE');
            const signupBonusIssued = signupTx ? Number(signupTx.amount) : signupBonusAmount;
            const planBonusIssued = planTx ? Number(planTx.amount) : (hasPaidPlan ? planUpgradeBonusAmount : 0);
            const issuedAmount = signupBonusIssued + planBonusIssued;
            const pendingAmount = hasPaidPlan || planTx ? 0 : planUpgradeBonusAmount;
            const status = hasPaidPlan || planTx ? 'SUCCESS' : 'PENDING';
            return {
                refereeId: referee.id,
                refereeName: referee.name || 'User',
                refereeKingId: referee.kingId || 'N/A',
                registrationDate: referee.createdAt.toISOString(),
                issuedAmount,
                signupBonusIssued,
                planBonusIssued,
                pendingAmount,
                status,
                shoppingBonusStatus,
                referenceCodeUsed: referee.kingId ? `REF-${referee.kingId}` : 'DIRECT',
            };
        });
        let myReferralInfo = null;
        if (user.referredBy) {
            const myPlanRecord = await this.prisma.farmerPlan.findUnique({
                where: { farmerId: userId },
                select: { plan: true },
            });
            const hasPaidPlan = myPlanRecord && myPlanRecord.plan !== 'FREE';
            myReferralInfo = {
                referredByName: user.referredBy.name || 'Sponsor',
                referredByKingId: user.referredBy.kingId || 'N/A',
                referenceCode: user.referredBy.kingId ? `REF-${user.referredBy.kingId}` : 'DIRECT',
                welcomeBonusIssued: welcomeBonusAmount,
                planBonusPending: hasPaidPlan ? 0 : planUpgradeBonusAmount,
                status: hasPaidPlan ? 'SUCCESS' : 'PENDING',
            };
        }
        return {
            summary: {
                totalReferees: refereeStatement.length,
                totalIssuedBonus: refereeStatement.reduce((sum, r) => sum + r.issuedAmount, 0),
                totalPendingBonus: refereeStatement.reduce((sum, r) => sum + r.pendingAmount, 0),
                signupBonusAmount,
                welcomeBonusAmount,
                planUpgradeBonusAmount,
            },
            myReferralInfo,
            referees: refereeStatement,
        };
    }
    async getAdminAllWallets(search, role, page = 1, limit = 50) {
        const skip = (page - 1) * limit;
        const where = { deletedAt: null };
        if (role && role !== 'ALL') {
            where.role = role;
        }
        if (search && search.trim()) {
            const q = search.trim();
            where.OR = [
                { name: { contains: q, mode: 'insensitive' } },
                { mobile: { contains: q } },
                { kingId: { contains: q, mode: 'insensitive' } },
            ];
        }
        const [total, users] = await Promise.all([
            this.prisma.user.count({ where }),
            this.prisma.user.findMany({
                where,
                select: {
                    id: true,
                    name: true,
                    mobile: true,
                    kingId: true,
                    role: true,
                    roles: true,
                    upiId: true,
                    bankAccountNumber: true,
                    bankIfsc: true,
                    createdAt: true,
                },
                orderBy: { createdAt: 'desc' },
                skip,
                take: limit,
            }),
        ]);
        const userIds = users.map((u) => u.id);
        const [credits, debits, pendingWithdrawals, creditTxs] = await Promise.all([
            this.prisma.walletTransaction.groupBy({
                by: ['userId'],
                where: { userId: { in: userIds }, type: client_1.WalletTransactionType.CREDIT },
                _sum: { amount: true },
            }),
            this.prisma.walletTransaction.groupBy({
                by: ['userId'],
                where: { userId: { in: userIds }, type: client_1.WalletTransactionType.DEBIT },
                _sum: { amount: true },
            }),
            this.prisma.withdrawalRequest.findMany({
                where: { businessPartnerId: { in: userIds }, status: 'PENDING' },
                select: { businessPartnerId: true, requestedAmount: true, id: true },
            }),
            this.prisma.walletTransaction.findMany({
                where: { userId: { in: userIds }, type: client_1.WalletTransactionType.CREDIT },
                select: { userId: true, amount: true, reason: true },
            }),
        ]);
        const creditMap = new Map(credits.map((c) => [c.userId, Number(c._sum.amount ?? 0)]));
        const debitMap = new Map(debits.map((d) => [d.userId, Number(d._sum.amount ?? 0)]));
        const pendingMap = new Map();
        pendingWithdrawals.forEach((pw) => {
            const current = pendingMap.get(pw.businessPartnerId) || 0;
            pendingMap.set(pw.businessPartnerId, current + Number(pw.requestedAmount || 0));
        });
        const welcomeMap = new Map();
        const referralMap = new Map();
        const commissionMap = new Map();
        creditTxs.forEach((tx) => {
            const amt = Number(tx.amount || 0);
            const r = tx.reason.toLowerCase();
            if (r.includes('welcome')) {
                welcomeMap.set(tx.userId, (welcomeMap.get(tx.userId) || 0) + amt);
            }
            else if (r.includes('referral') || r.includes('joined') || r.includes('plan bonus')) {
                referralMap.set(tx.userId, (referralMap.get(tx.userId) || 0) + amt);
            }
            else {
                commissionMap.set(tx.userId, (commissionMap.get(tx.userId) || 0) + amt);
            }
        });
        const items = users.map((u) => {
            const totalCredit = creditMap.get(u.id) || 0;
            const totalDebit = debitMap.get(u.id) || 0;
            const balance = totalCredit - totalDebit;
            const pendingWithdrawal = pendingMap.get(u.id) || 0;
            const welcomeEarnings = welcomeMap.get(u.id) || 0;
            const referralEarnings = referralMap.get(u.id) || 0;
            const commissionEarnings = commissionMap.get(u.id) || 0;
            return {
                ...u,
                balance,
                totalCredit,
                totalDebit,
                pendingWithdrawal,
                welcomeEarnings,
                referralEarnings,
                commissionEarnings,
            };
        });
        return {
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
            items,
        };
    }
    async getUsersWithExpiringBonusPoints(daysBefore = 7) {
        const expiryDays = 180;
        const warnCutoff = new Date(Date.now() - (expiryDays - daysBefore) * 24 * 60 * 60 * 1000);
        const hardCutoff = new Date(Date.now() - expiryDays * 24 * 60 * 60 * 1000);
        const candidateTxs = await this.prisma.walletTransaction.findMany({
            where: {
                type: client_1.WalletTransactionType.CREDIT,
                createdAt: { gte: hardCutoff, lte: warnCutoff },
                user: { deletedAt: null, notificationsEnabled: true },
            },
            select: {
                userId: true,
                amount: true,
                reason: true,
                user: { select: { preferredLanguage: true } },
            },
            take: 1000,
        });
        const userMap = new Map();
        for (const tx of candidateTxs) {
            const r = (tx.reason || '').toLowerCase();
            if (r.includes('welcome') || r.includes('referral') || r.includes('bonus') || r.includes('offer')) {
                const cur = userMap.get(tx.userId) || { rawBonus: 0, preferredLanguage: tx.user?.preferredLanguage ?? null };
                cur.rawBonus += Number(tx.amount ?? 0);
                userMap.set(tx.userId, cur);
            }
        }
        const results = [];
        for (const [userId, info] of userMap.entries()) {
            const bal = await this.getBalance(userId);
            const expiringPoints = Math.floor(Math.min(bal, info.rawBonus));
            if (expiringPoints >= 1) {
                results.push({ userId, expiringPoints, preferredLanguage: info.preferredLanguage });
            }
        }
        return results;
    }
};
exports.WalletService = WalletService;
exports.WalletService = WalletService = __decorate([
    (0, common_1.Injectable)(),
    __param(1, (0, common_1.Optional)()),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        whatsapp_service_1.WhatsappBotService])
], WalletService);
//# sourceMappingURL=wallet.service.js.map