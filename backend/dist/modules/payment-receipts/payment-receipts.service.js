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
Object.defineProperty(exports, "__esModule", { value: true });
exports.PaymentReceiptsService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const effective_farmer_util_1 = require("../../common/utils/effective-farmer.util");
let PaymentReceiptsService = class PaymentReceiptsService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    async findOneOrThrow(user, id) {
        const farmerId = (0, effective_farmer_util_1.getEffectiveFarmerId)(user);
        const receipt = await this.prisma.paymentReceipt.findUnique({ where: { id } });
        if (!receipt) {
            throw new common_1.NotFoundException('Receipt not found.');
        }
        if (receipt.farmerId !== farmerId && receipt.farmerId !== user.id) {
            throw new common_1.ForbiddenException('This receipt does not belong to you.');
        }
        return receipt;
    }
    async countMine(user) {
        const farmerId = (0, effective_farmer_util_1.getEffectiveFarmerId)(user);
        const count = await this.prisma.paymentReceipt.count({ where: { farmerId } });
        return { count };
    }
    async getPaymentHistory(user, fromDate, toDate) {
        const farmerId = (0, effective_farmer_util_1.getEffectiveFarmerId)(user);
        const now = new Date();
        const start = fromDate
            ? new Date(`${fromDate.slice(0, 10)}T00:00:00.000Z`)
            : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
        const end = toDate
            ? new Date(`${toDate.slice(0, 10)}T23:59:59.999Z`)
            : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999));
        const [receipts, unlinkedPartyPayments, labourPayments, expenses, saleBills] = await Promise.all([
            this.prisma.paymentReceipt.findMany({
                where: { farmerId, createdAt: { gte: start, lte: end } },
                orderBy: { createdAt: 'desc' },
            }),
            this.prisma.partyLedgerEntry.findMany({
                where: {
                    party: { ownerId: farmerId, deletedAt: null },
                    paymentReceiptId: null,
                    saleBillId: null,
                    type: { in: [client_1.PartyLedgerEntryType.SALE_PAYMENT, client_1.PartyLedgerEntryType.EXPENSE_PAYMENT] },
                    createdAt: { gte: start, lte: end },
                },
                include: { party: { select: { id: true, name: true } } },
                orderBy: { createdAt: 'desc' },
            }),
            this.prisma.labourPayment.findMany({
                where: { farmerId, deletedAt: null, paymentDate: { gte: start, lte: end } },
                include: { worker: { select: { id: true, name: true } } },
                orderBy: { paymentDate: 'desc' },
            }),
            this.prisma.expense.findMany({
                where: {
                    deletedAt: null,
                    partyId: null,
                    plot: { farm: { ownerId: farmerId, deletedAt: null } },
                    expenseDate: { gte: start, lte: end },
                },
                include: { category: { select: { labelEn: true } } },
                orderBy: { expenseDate: 'desc' },
            }),
            this.prisma.saleBill.findMany({
                where: {
                    farmerId,
                    isCash: true,
                    amountReceived: { gt: 0 },
                    createdAt: { gte: start, lte: end },
                },
                orderBy: { createdAt: 'desc' },
            }),
        ]);
        const entries = [];
        for (const r of receipts) {
            const amt = Math.abs(Number(r.paymentAmount || 0));
            if (amt <= 0)
                continue;
            entries.push({
                id: `rct_${r.id}`,
                direction: r.isReceived ? 'IN' : 'OUT',
                category: r.isReceived ? 'PARTY_RECEIPT' : 'PARTY_PAYMENT',
                title: r.partyName,
                subtitle: r.isReceived ? 'Payment Received (Receipt)' : 'Payment Paid',
                refNo: r.receiptNo,
                amount: amt,
                date: r.createdAt.toISOString(),
                partyId: r.partyId,
                paymentReceiptId: r.id,
            });
        }
        for (const p of unlinkedPartyPayments) {
            const amt = Math.abs(Number(p.amount || 0));
            if (amt <= 0)
                continue;
            const isIn = p.type === client_1.PartyLedgerEntryType.SALE_PAYMENT;
            entries.push({
                id: `ple_${p.id}`,
                direction: isIn ? 'IN' : 'OUT',
                category: isIn ? 'PARTY_RECEIPT' : 'PARTY_PAYMENT',
                title: p.party?.name || 'Party',
                subtitle: p.reason || (isIn ? 'Payment Received' : 'Payment Paid'),
                amount: amt,
                date: p.createdAt.toISOString(),
                partyId: p.partyId,
            });
        }
        for (const lp of labourPayments) {
            const rawAmt = Number(lp.amount || 0);
            const amt = Math.abs(rawAmt);
            if (amt <= 0)
                continue;
            const isIn = rawAmt < 0;
            entries.push({
                id: `lab_${lp.id}`,
                direction: isIn ? 'IN' : 'OUT',
                category: 'LABOUR',
                title: lp.worker?.name || 'Labour Worker',
                subtitle: lp.notes || (isIn ? 'Received from Worker' : `Labour Payment (${lp.paymentMode})`),
                amount: amt,
                date: lp.paymentDate.toISOString(),
            });
        }
        for (const ex of expenses) {
            const amt = Math.abs(Number(ex.amount || 0));
            if (amt <= 0)
                continue;
            entries.push({
                id: `exp_${ex.id}`,
                direction: 'OUT',
                category: 'EXPENSE',
                title: ex.category?.labelEn || 'Farm Expense',
                subtitle: ex.description || 'Paid Expense',
                amount: amt,
                date: ex.expenseDate.toISOString(),
            });
        }
        for (const sb of saleBills) {
            const amt = Math.abs(Number(sb.amountReceived || 0));
            if (amt <= 0)
                continue;
            entries.push({
                id: `sb_${sb.id}`,
                direction: 'IN',
                category: 'SALE_RECEIPT',
                title: sb.partyName || 'Cash Buyer',
                subtitle: `Sale Bill #${sb.billNo} (${sb.amountReceivedMode || 'CASH'})`,
                refNo: sb.billNo,
                amount: amt,
                date: sb.createdAt.toISOString(),
                partyId: sb.partyId || undefined,
                saleBillId: sb.id,
            });
        }
        entries.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        const totalIn = Math.round(entries.filter((e) => e.direction === 'IN').reduce((s, e) => s + e.amount, 0) * 100) / 100;
        const totalOut = Math.round(entries.filter((e) => e.direction === 'OUT').reduce((s, e) => s + e.amount, 0) * 100) / 100;
        return {
            totalIn,
            totalOut,
            netFlow: Math.round((totalIn - totalOut) * 100) / 100,
            entries,
        };
    }
};
exports.PaymentReceiptsService = PaymentReceiptsService;
exports.PaymentReceiptsService = PaymentReceiptsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], PaymentReceiptsService);
//# sourceMappingURL=payment-receipts.service.js.map