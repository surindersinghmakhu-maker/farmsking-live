import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PartyLedgerEntryType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../../common/types/auth-user.type';
import { getEffectiveFarmerId } from '../../common/utils/effective-farmer.util';

@Injectable()
export class PaymentReceiptsService {
  constructor(private readonly prisma: PrismaService) {}

  async findOneOrThrow(user: AuthUser, id: string) {
    const farmerId = getEffectiveFarmerId(user);
    const receipt = await this.prisma.paymentReceipt.findUnique({ where: { id } });
    if (!receipt) {
      throw new NotFoundException('Receipt not found.');
    }
    if (receipt.farmerId !== farmerId && receipt.farmerId !== user.id) {
      throw new ForbiddenException('This receipt does not belong to you.');
    }
    return receipt;
  }

  async countMine(user: AuthUser) {
    const farmerId = getEffectiveFarmerId(user);
    const count = await this.prisma.paymentReceipt.count({ where: { farmerId } });
    return { count };
  }

  /**
   * Unified Payment & Receipt History (all money IN and money OUT) filtered by date range (defaults to current month).
   */
  async getPaymentHistory(user: AuthUser, fromDate?: string, toDate?: string) {
    const farmerId = getEffectiveFarmerId(user);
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
          type: { in: [PartyLedgerEntryType.SALE_PAYMENT, PartyLedgerEntryType.EXPENSE_PAYMENT] },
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

    const entries: Array<{
      id: string;
      direction: 'IN' | 'OUT';
      category: 'PARTY_RECEIPT' | 'PARTY_PAYMENT' | 'LABOUR' | 'EXPENSE' | 'SALE_RECEIPT';
      title: string;
      subtitle: string;
      refNo?: string;
      amount: number;
      date: string;
      partyId?: string;
      paymentReceiptId?: string;
      saleBillId?: string;
    }> = [];

    for (const r of receipts) {
      const amt = Math.abs(Number(r.paymentAmount || 0));
      if (amt <= 0) continue;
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
      if (amt <= 0) continue;
      const isIn = p.type === PartyLedgerEntryType.SALE_PAYMENT;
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
      if (amt <= 0) continue;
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
      if (amt <= 0) continue;
      entries.push({
        id: `exp_${ex.id}`,
        direction: 'OUT',
        category: 'EXPENSE',
        title: (ex as any).category?.labelEn || 'Farm Expense',
        subtitle: ex.description || 'Paid Expense',
        amount: amt,
        date: ex.expenseDate.toISOString(),
      });
    }

    for (const sb of saleBills) {
      const amt = Math.abs(Number(sb.amountReceived || 0));
      if (amt <= 0) continue;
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
}
