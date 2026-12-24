import { ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { ArhtiyaTransactionType, MandiUnit, PartyLedgerEntryType, PartyRole, PartyType, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../../common/types/auth-user.type';
import { RecordSaleLedgerDto } from './dto/record-sale-ledger.dto';
import { RecordPaymentDto } from './dto/record-payment.dto';
import { CreateUnifiedPartyDto } from './dto/create-unified-party.dto';
import { RecordArhtiyaAdvanceDto } from './dto/record-arhtiya-advance.dto';
import { RecordArhtiyaCropSaleDto } from './dto/record-arhtiya-crop-sale.dto';
import { ChatGateway } from '../chat/chat.gateway';
import { MarketRatesService } from '../market-rates/market-rates.service';
import { getEffectiveFarmerId } from '../../common/utils/effective-farmer.util';


/** Sign each ledger entry type contributes to a party's balance: + = party owes the farmer, - = farmer owes the party. */
const SIGN: Record<PartyLedgerEntryType, 1 | -1> = {
  SALE_CREDIT: 1,
  SALE_PAYMENT: -1,
  EXPENSE_CREDIT: -1,
  EXPENSE_PAYMENT: 1,
};

@Injectable()
export class PartiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly chatGateway: ChatGateway,
    @Optional() private readonly marketRatesService?: MarketRatesService,
  ) {}

  private getFarmerId(user: AuthUser): string {
    return getEffectiveFarmerId(user);
  }

  async create(
    user: AuthUser,
    name: string,
    address: string,
    mobile?: string,
    openingBalance?: number,
    openingBalanceType?: 'PAYABLE' | 'RECEIVABLE',
  ) {
    const party = await this.prisma.party.create({
      data: { ownerId: this.getFarmerId(user), name: name.trim(), address: address.trim(), mobile: mobile?.trim() || null },
    });
    const amt = Number(openingBalance || 0);
    if (amt > 0) {
      const isPayable = openingBalanceType === 'PAYABLE';
      await this.prisma.partyLedgerEntry.create({
        data: {
          partyId: party.id,
          type: isPayable ? PartyLedgerEntryType.EXPENSE_CREDIT : PartyLedgerEntryType.SALE_CREDIT,
          amount: amt,
          reason: isPayable ? 'Opening Balance (Payable)' : 'Opening Balance (Receivable)',
        },
      });
    }
    return party;
  }

  async update(user: AuthUser, partyId: string, dto: { name?: string; address?: string; mobile?: string }) {
    const party = await this.findOwnedOrThrow(user, partyId);
    if ((party as any).isUnified) {
      return this.prisma.unifiedParty.update({
        where: { id: party.id },
        data: {
          ...(dto.name && { name: dto.name.trim() }),
          ...(dto.address !== undefined && { address: dto.address.trim() }),
          ...(dto.mobile !== undefined && { mobile: dto.mobile.trim() || null }),
        },
      });
    }
    return this.prisma.party.update({
      where: { id: party.id },
      data: {
        ...(dto.name && { name: dto.name.trim() }),
        ...(dto.address !== undefined && { address: dto.address.trim() }),
        ...(dto.mobile !== undefined && { mobile: dto.mobile.trim() || null }),
      },
    });
  }

  private computeBalance(entries: { type: PartyLedgerEntryType; amount: unknown }[]): number {
    return entries.reduce((sum, e) => sum + SIGN[e.type] * Number(e.amount), 0);
  }

  async listMine(user: AuthUser) {
    const parties = await this.prisma.party.findMany({
      where: { ownerId: this.getFarmerId(user), deletedAt: null },
      include: {
        ledgerEntries: {
          select: { id: true, type: true, amount: true, saleBillId: true, reason: true, createdAt: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    // Resolve profile photos for parties whose mobile matches a registered user
    const mobileTenSet = new Set<string>();
    const mobileQueries: string[] = [];
    parties.forEach((p) => {
      const clean = (p.mobile || '').replace(/\D/g, '').slice(-10);
      if (clean.length === 10 && !mobileTenSet.has(clean)) {
        mobileTenSet.add(clean);
        mobileQueries.push(clean, `+91${clean}`, `91${clean}`, `0${clean}`);
      }
    });

    const photoByMobile10 = new Map<string, string>();
    if (mobileQueries.length > 0) {
      const matchedUsers = await this.prisma.user.findMany({
        where: { mobile: { in: mobileQueries }, deletedAt: null, photoUrl: { not: null } },
        select: { mobile: true, photoUrl: true },
      });
      matchedUsers.forEach((u) => {
        const clean = (u.mobile || '').replace(/\D/g, '').slice(-10);
        if (clean.length === 10 && u.photoUrl && !photoByMobile10.has(clean)) {
          photoByMobile10.set(clean, u.photoUrl);
        }
      });
    }

    const mapped = parties.map(({ ledgerEntries, ...party }) => {
      const clean = (party.mobile || '').replace(/\D/g, '').slice(-10);
      const photoUrl = (clean.length === 10 ? photoByMobile10.get(clean) : undefined) ?? null;
      let latestMs = party.createdAt ? new Date(party.createdAt).getTime() : 0;
      for (const e of ledgerEntries) {
        const ms = e.createdAt ? new Date(e.createdAt).getTime() : 0;
        if (ms > latestMs) latestMs = ms;
      }
      return {
        ...party,
        photoUrl,
        balance: this.computeBalance(ledgerEntries),
        lastTransactionAt: new Date(latestMs).toISOString(),
      };
    });

    return mapped.sort(
      (a, b) => new Date(b.lastTransactionAt).getTime() - new Date(a.lastTransactionAt).getTime(),
    );
  }

  private async findOwnedOrThrow(user: AuthUser, partyId: string) {
    const ownerId = this.getFarmerId(user);
    const party = await this.prisma.party.findFirst({ where: { id: partyId, deletedAt: null } });
    if (party) {
      if (party.ownerId !== ownerId) {
        throw new ForbiddenException('This party does not belong to you.');
      }
      return { ...party, isUnified: false };
    }

    const unified = await this.prisma.unifiedParty.findFirst({
      where: {
        OR: [{ id: partyId }, { kingId: partyId }],
        ownerFarmerId: ownerId,
        deletedAt: null,
      },
    });

    if (unified) {
      return {
        id: unified.id,
        ownerId: unified.ownerFarmerId,
        name: unified.name,
        address: unified.address || '',
        mobile: unified.mobile || null,
        createdAt: unified.createdAt,
        kingId: unified.kingId,
        isUnified: true,
        isWorker: false,
      };
    }

    const worker = await this.prisma.labourWorker.findFirst({
      where: { id: partyId, farmerId: ownerId, deletedAt: null },
    });
    if (worker) {
      return {
        id: worker.id,
        ownerId: worker.farmerId,
        name: worker.name,
        address: worker.address || 'Labour Worker',
        mobile: worker.mobile || null,
        createdAt: worker.createdAt,
        isUnified: false,
        isWorker: true,
      };
    }

    throw new NotFoundException('Party not found.');
  }

  async getStatement(user: AuthUser, partyId: string) {
    const party = await this.findOwnedOrThrow(user, partyId);

    if ((party as any).isWorker) {
      const farmerId = this.getFarmerId(user);
      const [workEntries, payments] = await Promise.all([
        this.prisma.labourWorkEntry.findMany({
          where: { workerId: party.id, farmerId, deletedAt: null },
          orderBy: { workDate: 'desc' },
        }),
        this.prisma.labourPayment.findMany({
          where: { workerId: party.id, farmerId, deletedAt: null },
          orderBy: { paymentDate: 'desc' },
        }),
      ]);

      const mappedEntries = [
        ...workEntries.map((e) => ({
          id: e.id,
          partyId: party.id,
          type: PartyLedgerEntryType.EXPENSE_CREDIT,
          amount: e.totalAmount,
          reason: `${e.workType || 'Labour Wage'} (${Number(e.quantity || 0)} × ₹${Number(e.rate || 0)})${e.notes ? ` · ${e.notes}` : ''}`,
          saleBillId: null,
          paymentReceiptId: null,
          createdAt: e.workDate,
        })),
        ...payments.map((p) => {
          const isSaleDeduction = Boolean(p.notes?.includes('[SALE_BILL:'));
          const billMatch = p.notes?.match(/\[SALE_BILL:([^\]]+)\]/);
          const rawAmt = Number(p.amount);
          const isWorkerReceiptIn = !isSaleDeduction && rawAmt < 0;
          return {
            id: p.id,
            partyId: party.id,
            type: isSaleDeduction
              ? PartyLedgerEntryType.SALE_CREDIT
              : isWorkerReceiptIn
                ? PartyLedgerEntryType.SALE_PAYMENT
                : PartyLedgerEntryType.EXPENSE_PAYMENT,
            amount: isWorkerReceiptIn ? Math.abs(rawAmt) : p.amount,
            reason: (p.notes || 'Worker Payment').replace(/\[SALE_BILL:[^\]]+\]\s*/g, '').trim() || 'Worker Payment',
            saleBillId: billMatch?.[1] && billMatch[1] !== 'DIRECT' ? billMatch[1] : null,
            paymentReceiptId: null,
            createdAt: p.paymentDate,
          };
        }),
      ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      return { party, balance: this.computeBalance(mappedEntries as any), entries: mappedEntries };
    }

    const partyIds = new Set<string>([partyId, party.id]);
    if ((party as any).kingId) {
      partyIds.add((party as any).kingId);
    }

    if (party.mobile) {
      const matchParties = await this.prisma.party.findMany({
        where: { ownerId: this.getFarmerId(user), mobile: party.mobile, deletedAt: null },
        select: { id: true },
      });
      matchParties.forEach((p) => partyIds.add(p.id));

      const matchUnified = await this.prisma.unifiedParty.findMany({
        where: { ownerFarmerId: this.getFarmerId(user), mobile: party.mobile, deletedAt: null },
        select: { id: true, kingId: true },
      });
      matchUnified.forEach((u) => {
        partyIds.add(u.id);
        if (u.kingId) partyIds.add(u.kingId);
      });
    }

    const entries = await this.prisma.partyLedgerEntry.findMany({
      where: {
        partyId: { in: Array.from(partyIds) },
      },
      include: {
        saleBill: {
          select: {
            id: true,
            billNo: true,
          },
        },
        paymentReceipt: {
          select: {
            id: true,
            receiptNo: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const saleBills = await this.prisma.saleBill.findMany({
      where: {
        farmerId: this.getFarmerId(user),
        OR: [
          { partyId: { in: Array.from(partyIds) } },
          { partyName: { equals: party.name, mode: 'insensitive' } },
        ],
      },
      orderBy: { createdAt: 'desc' },
    });

    // Clean up any orphaned entries where saleBillId is set but saleBill no longer exists,
    // OR unlinked sale entries with no matching sale bill
    const validEntries = entries;

    const existingBillIds = new Set(
      validEntries.map((e) => e.saleBillId).filter((id): id is string => Boolean(id))
    );

    // Auto-link unlinked ledger entries to sale bills ONLY when they are genuine bill entries
    // (never link standalone Payment Receipts or Old/Opening Balance entries to a SaleBill)
    for (const entry of entries) {
      const reasonLower = String(entry.reason || '').toLowerCase();
      const isOpeningOrOldBalance =
        reasonLower.includes('old balance') ||
        reasonLower.includes('opening balance') ||
        reasonLower.includes('previous balance');
      if (entry.paymentReceiptId || isOpeningOrOldBalance) continue;

      if (!entry.saleBillId && entry.type === PartyLedgerEntryType.SALE_CREDIT) {
        const match = saleBills.find((b) => {
          if (entry.reason && entry.reason.includes(b.billNo)) return true;
          const timeDiff = Math.abs(new Date(b.createdAt).getTime() - new Date(entry.createdAt).getTime());
          return timeDiff < 5 * 60 * 1000 && Number(b.totalAmount) === Number(entry.amount);
        });
        if (match) {
          (entry as any).saleBillId = match.id;
          (entry as any).saleBill = { id: match.id, billNo: match.billNo };
          existingBillIds.add(match.id);
        }
      } else if (!entry.saleBillId && entry.type === PartyLedgerEntryType.SALE_PAYMENT) {
        const match = saleBills.find((b) => {
          if (entry.reason && entry.reason.includes(b.billNo)) return true;
          const timeDiff = Math.abs(new Date(b.createdAt).getTime() - new Date(entry.createdAt).getTime());
          return (
            timeDiff < 5 * 60 * 1000 &&
            Number(b.amountReceived) > 0 &&
            Number(b.amountReceived) === Number(entry.amount)
          );
        });
        if (match) {
          (entry as any).saleBillId = match.id;
          (entry as any).saleBill = { id: match.id, billNo: match.billNo };
          existingBillIds.add(match.id);
        }
      }
    }

    const extraEntries: any[] = [];
    for (const bill of saleBills) {
      if (!existingBillIds.has(bill.id)) {
        extraEntries.push({
          id: `synth_credit_${bill.id}`,
          partyId: party.id,
          type: PartyLedgerEntryType.SALE_CREDIT,
          amount: bill.totalAmount,
          reason: `Sale Bill #${bill.billNo}`,
          saleBillId: bill.id,
          saleBill: {
            id: bill.id,
            billNo: bill.billNo,
          },
          createdAt: bill.createdAt,
        });

        if (Number(bill.amountReceived) > 0) {
          extraEntries.push({
            id: `synth_pay_${bill.id}`,
            partyId: party.id,
            type: PartyLedgerEntryType.SALE_PAYMENT,
            amount: bill.amountReceived,
            reason: `Amount received against: Sale Bill #${bill.billNo}`,
            saleBillId: bill.id,
            saleBill: {
              id: bill.id,
              billNo: bill.billNo,
            },
            createdAt: bill.createdAt,
          });
        }
      }
    }

    const allEntries = [...entries, ...extraEntries].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    return { party, balance: this.computeBalance(allEntries), entries: allEntries };
  }

  async recordSaleLedger(user: AuthUser, partyId: string, dto: RecordSaleLedgerDto) {
    const partyObj = await this.findOwnedOrThrow(user, partyId);
    const farmerId = this.getFarmerId(user);

    // If the buyer is a LabourWorker, deduct the unpaid crop sale credit from the worker's payable balance
    // so ₹500 Payable - ₹200 Crop Sale = ₹300 Payable (and > ₹500 flips cleanly to Receivable).
    if ((partyObj as any).isWorker) {
      const netSaleCredit = Math.max(0, Number(dto.totalAmount) - (Number(dto.amountReceived) || 0));
      const tag = `[SALE_BILL:${dto.saleBillId || 'DIRECT'}]`;
      const existingWorkerDeduction = dto.saleBillId
        ? await this.prisma.labourPayment.findFirst({
            where: {
              farmerId,
              workerId: partyObj.id,
              deletedAt: null,
              notes: { contains: tag },
            },
          })
        : null;

      if (netSaleCredit > 0) {
        const noteText = `${tag} Crop Sale: ${dto.reason}`;
        if (existingWorkerDeduction) {
          await this.prisma.labourPayment.update({
            where: { id: existingWorkerDeduction.id },
            data: { amount: netSaleCredit, notes: noteText },
          });
        } else {
          await this.prisma.labourPayment.create({
            data: {
              farmerId,
              workerId: partyObj.id,
              paymentDate: new Date(),
              amount: netSaleCredit,
              paymentMode: 'CREDIT',
              notes: noteText,
              recordedById: user.id,
            },
          });
        }
      } else if (existingWorkerDeduction) {
        await this.prisma.labourPayment.update({
          where: { id: existingWorkerDeduction.id },
          data: { deletedAt: new Date() },
        });
      }

      this.marketRatesService?.invalidateRatesCache();
      this.chatGateway.broadcastMarketRateUpdate({ source: 'farmer_sale_ledger' });
      return this.getStatement(user, partyId);
    }

    let targetPartyId = partyObj.id;
    const dbParty = await this.prisma.party.findFirst({ where: { id: partyObj.id, ownerId: farmerId, deletedAt: null } });
    if (!dbParty) {
      let existingParty = await this.prisma.party.findFirst({
        where: { ownerId: farmerId, name: partyObj.name, deletedAt: null },
      });
      if (!existingParty) {
        existingParty = await this.prisma.party.create({
          data: { ownerId: farmerId, name: partyObj.name, mobile: partyObj.mobile, address: partyObj.address },
        });
      }
      targetPartyId = existingParty.id;
    }

    let validSaleBillId: string | null = null;
    if (dto.saleBillId) {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(dto.saleBillId);
      let bill: any = null;
      if (isUuid) {
        bill = await this.prisma.saleBill.findUnique({ where: { id: dto.saleBillId } }).catch(() => null);
      }
      if (!bill) {
        bill = await this.prisma.saleBill.findFirst({ where: { farmerId, billNo: dto.saleBillId } }).catch(() => null);
      }
      if (bill) {
        validSaleBillId = bill.id;
      }
    }

    if (validSaleBillId) {
      const existingCreditEntry = await this.prisma.partyLedgerEntry.findFirst({
        where: { saleBillId: validSaleBillId, type: PartyLedgerEntryType.SALE_CREDIT },
      });

      if (existingCreditEntry) {
        await this.prisma.partyLedgerEntry.update({
          where: { id: existingCreditEntry.id },
          data: {
            partyId: targetPartyId,
            amount: dto.totalAmount,
            reason: dto.reason,
          },
        });

        const existingPaymentEntry = await this.prisma.partyLedgerEntry.findFirst({
          where: { saleBillId: validSaleBillId, type: PartyLedgerEntryType.SALE_PAYMENT },
        });

        if (dto.amountReceived && dto.amountReceived > 0) {
          if (existingPaymentEntry) {
            await this.prisma.partyLedgerEntry.update({
              where: { id: existingPaymentEntry.id },
              data: {
                partyId: targetPartyId,
                amount: dto.amountReceived,
                reason: `Amount received against: ${dto.reason}`,
              },
            });
          } else {
            await this.prisma.partyLedgerEntry.create({
              data: {
                partyId: targetPartyId,
                type: PartyLedgerEntryType.SALE_PAYMENT,
                amount: dto.amountReceived,
                reason: `Amount received against: ${dto.reason}`,
                saleBillId: validSaleBillId,
              },
            });
          }
        } else if (existingPaymentEntry) {
          await this.prisma.partyLedgerEntry.delete({
            where: { id: existingPaymentEntry.id },
          });
        }

        return this.getStatement(user, partyId);
      }
    }

    // Auto-create SaleBill if validSaleBillId was not provided so every sale has a DB SaleBill record
    if (!validSaleBillId) {
      try {
        const farmerObj = await this.prisma.user.findUnique({ where: { id: farmerId }, select: { name: true } });
        const billNo = `FK-${Date.now().toString().slice(-6)}`;
        const createdBill = await this.prisma.saleBill.create({
          data: {
            farmerId,
            billNo,
            farmerName: farmerObj?.name || 'Farmer',
            partyId: targetPartyId,
            partyName: partyObj.name,
            isCash: false,
            amountReceivedMode: 'CASH',
            items: [
              {
                cropName: dto.reason || 'Crop Sale',
                qty: 1,
                unit: 'item',
                rate: Number(dto.totalAmount),
              },
            ],
            totalItems: 1,
            totalAmount: dto.totalAmount,
            amountReceived: dto.amountReceived || 0,
            thisSaleBalance: Math.max(0, Number(dto.totalAmount) - (Number(dto.amountReceived) || 0)),
            previousBalance: 0,
            netReceivable: dto.totalAmount,
          },
        });
        validSaleBillId = createdBill.id;
      } catch (err) {
        console.warn('Could not auto-create SaleBill in recordSaleLedger:', err);
      }
    }

    await this.prisma.partyLedgerEntry.create({
      data: {
        partyId: targetPartyId,
        type: PartyLedgerEntryType.SALE_CREDIT,
        amount: dto.totalAmount,
        reason: dto.reason,
        saleBillId: validSaleBillId,
      },
    });

    if (dto.amountReceived && dto.amountReceived > 0) {
      await this.prisma.partyLedgerEntry.create({
        data: {
          partyId: targetPartyId,
          type: PartyLedgerEntryType.SALE_PAYMENT,
          amount: dto.amountReceived,
          reason: `Amount received against: ${dto.reason}`,
          saleBillId: validSaleBillId,
        },
      });
    }

    await this.recalculatePartyDocumentBalances(targetPartyId);
    this.marketRatesService?.invalidateRatesCache();
    this.chatGateway.broadcastMarketRateUpdate({ source: 'farmer_sale_ledger' });

    return this.getStatement(user, partyId);
  }

  /**
   * Recalculates chronological previousBalance & closing balance across all SaleBills and PaymentReceipts
   * for a party so viewing/downloading any historical bill or receipt always reflects edits to earlier entries.
   */
  private async recalculatePartyDocumentBalances(partyId: string) {
    try {
      const entries = await this.prisma.partyLedgerEntry.findMany({
        where: { partyId },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      });

      const groups: {
        saleBillId?: string;
        paymentReceiptId?: string;
        netDelta: number;
      }[] = [];
      const groupByKey = new Map<string, number>();

      for (const e of entries) {
        const sign = SIGN[e.type] ?? 1;
        const delta = Number(e.amount) * sign;
        const key = e.saleBillId
          ? `BILL_${e.saleBillId}`
          : e.paymentReceiptId
            ? `RCT_${e.paymentReceiptId}`
            : `SINGLE_${e.id}`;
        const existingIdx = groupByKey.get(key);
        if (existingIdx !== undefined) {
          groups[existingIdx].netDelta += delta;
        } else {
          groupByKey.set(key, groups.length);
          groups.push({
            saleBillId: e.saleBillId || undefined,
            paymentReceiptId: e.paymentReceiptId || undefined,
            netDelta: delta,
          });
        }
      }

      let running = 0;
      for (const g of groups) {
        const prevBalance = running;
        running += g.netDelta;
        if (g.saleBillId) {
          await this.prisma.saleBill
            .update({
              where: { id: g.saleBillId },
              data: { previousBalance: prevBalance, netReceivable: running },
            })
            .catch(() => {});
        } else if (g.paymentReceiptId) {
          await this.prisma.paymentReceipt
            .update({
              where: { id: g.paymentReceiptId },
              data: { previousBalance: prevBalance, netBalance: running },
            })
            .catch(() => {});
        }
      }
    } catch (err) {
      console.warn('[PartiesService] recalculatePartyDocumentBalances notice:', err);
    }
  }

  private async nextReceiptNo(farmerId: string): Promise<string> {
    const now = new Date();
    const fullYear = now.getFullYear();
    const yy = String(fullYear).slice(-2); // e.g. "26" for 2026
    const prefix = `${yy}-`;

    const startOfYear = new Date(fullYear, 0, 1);
    const endOfYear = new Date(fullYear, 11, 31, 23, 59, 59, 999);

    const countThisYear = await this.prisma.paymentReceipt.count({
      where: {
        farmerId,
        createdAt: {
          gte: startOfYear,
          lte: endOfYear,
        },
      },
    });

    let nextSeq = countThisYear + 1;
    let candidate = `${prefix}${nextSeq}`;

    let exists = await this.prisma.paymentReceipt.findFirst({
      where: { farmerId, receiptNo: candidate },
    });
    while (exists) {
      nextSeq++;
      candidate = `${prefix}${nextSeq}`;
      exists = await this.prisma.paymentReceipt.findFirst({
        where: { farmerId, receiptNo: candidate },
      });
    }

    return candidate;
  }

  private parseVoucherDate(dateStr?: string): Date {
    if (dateStr) {
      const parsed = new Date(dateStr);
      if (!isNaN(parsed.getTime())) return parsed;
    }
    return new Date();
  }

  /** Farmer records a payment RECEIVED from a party — reduces what that party owes (receivable). */
  async recordPaymentReceived(user: AuthUser, partyId: string, dto: RecordPaymentDto) {
    const before = await this.getStatement(user, partyId);
    const farmerId = this.getFarmerId(user);
    const txDate = this.parseVoucherDate(dto.date);
    if ((before.party as any).isWorker) {
      await this.prisma.labourPayment.create({
        data: {
          farmerId,
          workerId: before.party.id,
          paymentDate: txDate,
          amount: -Number(dto.amount),
          paymentMode: 'CASH',
          notes: `Payment received: ${dto.reason?.trim() || 'Settlement'}`,
          recordedById: user.id,
        },
      });
      const after = await this.getStatement(user, partyId);
      return { ...after, receiptNo: `WR-${Date.now().toString().slice(-6)}` };
    }
    const entry = await this.prisma.partyLedgerEntry.create({
      data: {
        partyId,
        type: PartyLedgerEntryType.SALE_PAYMENT,
        amount: dto.amount,
        reason: dto.reason?.trim() || 'Payment received',
        createdAt: txDate,
      },
    });
    const afterBeforeLink = await this.getStatement(user, partyId);
    const receipt = await this.prisma.paymentReceipt.create({
      data: {
        farmerId,
        receiptNo: await this.nextReceiptNo(farmerId),
        partyId,
        partyName: before.party.name,
        isReceived: true,
        previousBalance: before.balance,
        paymentAmount: dto.amount,
        netBalance: afterBeforeLink.balance,
        createdAt: txDate,
      },
    });
    await this.prisma.partyLedgerEntry.update({ where: { id: entry.id }, data: { paymentReceiptId: receipt.id } });
    await this.recalculatePartyDocumentBalances(partyId);
    const after = await this.getStatement(user, partyId);
    return { ...after, receiptNo: receipt.receiptNo };
  }

  /** Farmer records a payment MADE to a party — reduces what the farmer owes them (payable). */
  async recordPaymentMade(user: AuthUser, partyId: string, dto: RecordPaymentDto) {
    const before = await this.getStatement(user, partyId);
    const farmerId = this.getFarmerId(user);
    const txDate = this.parseVoucherDate(dto.date);
    if ((before.party as any).isWorker) {
      await this.prisma.labourPayment.create({
        data: {
          farmerId,
          workerId: before.party.id,
          paymentDate: txDate,
          amount: Number(dto.amount),
          paymentMode: 'CASH',
          notes: dto.reason?.trim() || 'Payment made',
          recordedById: user.id,
        },
      });
      const after = await this.getStatement(user, partyId);
      return { ...after, receiptNo: `WP-${Date.now().toString().slice(-6)}` };
    }
    const entry = await this.prisma.partyLedgerEntry.create({
      data: {
        partyId,
        type: PartyLedgerEntryType.EXPENSE_PAYMENT,
        amount: dto.amount,
        reason: dto.reason?.trim() || 'Payment made',
        createdAt: txDate,
      },
    });
    const afterBeforeLink = await this.getStatement(user, partyId);
    const receipt = await this.prisma.paymentReceipt.create({
      data: {
        farmerId,
        receiptNo: await this.nextReceiptNo(farmerId),
        partyId,
        partyName: before.party.name,
        isReceived: false,
        previousBalance: before.balance,
        paymentAmount: dto.amount,
        netBalance: afterBeforeLink.balance,
        createdAt: txDate,
      },
    });
    await this.prisma.partyLedgerEntry.update({ where: { id: entry.id }, data: { paymentReceiptId: receipt.id } });
    await this.recalculatePartyDocumentBalances(partyId);
    const after = await this.getStatement(user, partyId);
    return { ...after, receiptNo: receipt.receiptNo };
  }

  /** Update an existing party ledger entry (amount, reason, or date) and return refreshed statement. */
  async updateLedgerEntry(
    user: AuthUser,
    partyId: string,
    entryId: string,
    dto: { amount?: number; reason?: string; date?: string },
  ) {
    await this.getStatement(user, partyId);
    const entry = await this.prisma.partyLedgerEntry.findFirst({
      where: { id: entryId, partyId },
    });
    if (!entry) {
      throw new NotFoundException('Ledger entry not found');
    }

    const updateData: any = {};
    if (dto.amount !== undefined && !Number.isNaN(Number(dto.amount)) && Number(dto.amount) > 0) {
      updateData.amount = Number(dto.amount);
    }
    if (typeof dto.reason === 'string' && dto.reason.trim().length > 0) {
      updateData.reason = dto.reason.trim();
    }
    if (dto.date) {
      const parsed = new Date(dto.date);
      if (!Number.isNaN(parsed.getTime())) {
        updateData.createdAt = parsed;
      }
    }

    if (Object.keys(updateData).length > 0) {
      await this.prisma.partyLedgerEntry.update({
        where: { id: entryId },
        data: updateData,
      });

      if (entry.paymentReceiptId && updateData.amount !== undefined) {
        await this.prisma.paymentReceipt
          .update({
            where: { id: entry.paymentReceiptId },
            data: { paymentAmount: updateData.amount },
          })
          .catch(() => {});
      }

      if (entry.expenseId) {
        const expUpdate: any = {};
        if (updateData.amount !== undefined) expUpdate.amount = updateData.amount;
        if (updateData.reason !== undefined) expUpdate.notes = updateData.reason;
        if (Object.keys(expUpdate).length > 0) {
          await this.prisma.expense
            .update({
              where: { id: entry.expenseId },
              data: expUpdate,
            })
            .catch(() => {});
        }
      }

      await this.recalculatePartyDocumentBalances(partyId);
    }

    return this.getStatement(user, partyId);
  }

  /** Internal helper — called by ExpensesService when a CREDIT-mode expense is saved against a party. */
  async recordExpenseCredit(partyId: string, expenseId: string, amount: number, reason: string) {
    await this.prisma.partyLedgerEntry.create({
      data: { partyId, type: PartyLedgerEntryType.EXPENSE_CREDIT, amount, reason, expenseId },
    });
  }

  // ─── Unified Party System & King ID ───────────────────────────────────────

  private async generateKingId(): Promise<string> {
    let kingId = `FK-${Math.floor(100000 + Math.random() * 900000)}`;
    while (await this.prisma.unifiedParty.findUnique({ where: { kingId } })) {
      kingId = `FK-${Math.floor(100000 + Math.random() * 900000)}`;
    }
    return kingId;
  }

  async createUnifiedParty(user: AuthUser, dto: CreateUnifiedPartyDto) {
    const kingId = await this.generateKingId();
    return this.prisma.unifiedParty.create({
      data: {
        kingId,
        ownerFarmerId: this.getFarmerId(user),
        name: dto.name.trim(),
        type: dto.type ?? PartyType.INDIVIDUAL,
        roles: dto.roles && dto.roles.length > 0 ? dto.roles : [PartyRole.CUSTOMER],
        mandiName: dto.mandiName?.trim() || null,
        shopNumber: dto.shopNumber?.trim() || null,
        mobile: dto.mobile?.trim() || null,
        address: dto.address?.trim() || null,
        village: dto.village?.trim() || null,
        district: dto.district?.trim() || null,
        state: dto.state?.trim() || null,
      },
    });
  }

  async listUnifiedParties(user: AuthUser, role?: PartyRole) {
    const where: any = { ownerFarmerId: this.getFarmerId(user), deletedAt: null };
    if (role) {
      where.roles = { has: role };
    }
    const parties = await this.prisma.unifiedParty.findMany({
      where,
      include: {
        arhtiyaTransactions: {
          select: { createdAt: true },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const mobileTenSet = new Set<string>();
    const mobileQueries: string[] = [];
    parties.forEach((p) => {
      const clean = (p.mobile || '').replace(/\D/g, '').slice(-10);
      if (clean.length === 10 && !mobileTenSet.has(clean)) {
        mobileTenSet.add(clean);
        mobileQueries.push(clean, `+91${clean}`, `91${clean}`, `0${clean}`);
      }
    });

    const photoByMobile10 = new Map<string, string>();
    if (mobileQueries.length > 0) {
      const matchedUsers = await this.prisma.user.findMany({
        where: { mobile: { in: mobileQueries }, deletedAt: null, photoUrl: { not: null } },
        select: { mobile: true, photoUrl: true },
      });
      matchedUsers.forEach((u) => {
        const clean = (u.mobile || '').replace(/\D/g, '').slice(-10);
        if (clean.length === 10 && u.photoUrl && !photoByMobile10.has(clean)) {
          photoByMobile10.set(clean, u.photoUrl);
        }
      });
    }

    const mapped = parties.map(({ arhtiyaTransactions, ...p }) => {
      const clean = (p.mobile || '').replace(/\D/g, '').slice(-10);
      const photoUrl = (clean.length === 10 ? photoByMobile10.get(clean) : undefined) ?? null;
      const latestMs = Math.max(
        p.createdAt ? new Date(p.createdAt).getTime() : 0,
        arhtiyaTransactions?.[0]?.createdAt ? new Date(arhtiyaTransactions[0].createdAt).getTime() : 0,
      );
      return { ...p, photoUrl, lastTransactionAt: new Date(latestMs).toISOString() };
    });

    return mapped.sort(
      (a, b) => new Date(b.lastTransactionAt).getTime() - new Date(a.lastTransactionAt).getTime(),
    );
  }

  // ─── Arhtiya Management Module ───────────────────────────────────────────

  async recordArhtiyaAdvance(user: AuthUser, dto: RecordArhtiyaAdvanceDto) {
    const farmerId = this.getFarmerId(user);
    const party = await this.prisma.unifiedParty.findFirst({
      where: { id: dto.partyId, ownerFarmerId: farmerId, deletedAt: null },
    });
    if (!party) throw new NotFoundException('Arhtiya / Party not found.');

    return this.prisma.arhtiyaTransaction.create({
      data: {
        farmerId,
        partyId: dto.partyId,
        type: ArhtiyaTransactionType.ADVANCE_TAKEN,
        amount: dto.amount,
        interestRateMonthly: dto.interestRateMonthly ?? null,
        transactionDate: new Date(dto.transactionDate),
        notes: dto.notes?.trim() || null,
      },
    });
  }

  /** Convert input unit to Quintals */
  private convertToQuintals(quantity: number, unit: MandiUnit = MandiUnit.QUINTAL): number {
    switch (unit) {
      case MandiUnit.BAG_50KG:
        return (quantity * 50) / 100;
      case MandiUnit.BAG_35KG:
        return (quantity * 35) / 100;
      case MandiUnit.MANN:
        return (quantity * 40) / 100;
      case MandiUnit.KG:
        return quantity / 100;
      case MandiUnit.QUINTAL:
      default:
        return quantity;
    }
  }

  async recordArhtiyaCropSale(user: AuthUser, dto: RecordArhtiyaCropSaleDto) {
    const farmerId = this.getFarmerId(user);
    const party = await this.prisma.unifiedParty.findFirst({
      where: { id: dto.partyId, ownerFarmerId: farmerId, deletedAt: null },
    });
    if (!party) throw new NotFoundException('Arhtiya / Party not found.');

    const unit = dto.inputUnit ?? MandiUnit.QUINTAL;
    const quantityQuintals = this.convertToQuintals(dto.inputQuantity, unit);
    const grossAmount = Math.round(quantityQuintals * dto.ratePerQuintal * 100) / 100;

    const commissionPercent = dto.commissionPercent ?? 0;
    const commissionAmount = Math.round(((grossAmount * commissionPercent) / 100) * 100) / 100;
    const otherCharges = dto.otherCharges ?? 0;
    const netAmount = Math.max(0, Math.round((grossAmount - commissionAmount - otherCharges) * 100) / 100);

    const tx = await this.prisma.arhtiyaTransaction.create({
      data: {
        farmerId,
        partyId: dto.partyId,
        type: ArhtiyaTransactionType.CROP_SALE_CREDIT,
        amount: netAmount,
        transactionDate: new Date(dto.transactionDate),
        cropCycleId: dto.cropCycleId || null,
        cropName: dto.cropName.trim(),
        inputUnit: unit,
        inputQuantity: dto.inputQuantity,
        quantityQuintals,
        ratePerQuintal: dto.ratePerQuintal,
        grossAmount,
        commissionPercent,
        commissionAmount,
        otherCharges,
        netAmount,
        jFormNumber: dto.jFormNumber?.trim() || null,
        jFormDate: dto.jFormDate ? new Date(dto.jFormDate) : null,
        jFormPhotoUrl: dto.jFormPhotoUrl?.trim() || null,
        notes: dto.notes?.trim() || null,
      },
    });

    // Arhtiya transaction rates are intentionally excluded from live market rates.
    // We do NOT create a MarketRate record here to keep farmer market prices accurate.
    this.chatGateway.broadcastMarketRateUpdate({ source: 'arhtiya_crop_sale', transactionId: tx.id });

    return tx;
  }

  /** Calculate net settlement, auto interest, and transaction ledger for an Arhtiya */
  async getArhtiyaLedgerHisab(user: AuthUser, partyId: string) {
    const farmerId = this.getFarmerId(user);
    const party = await this.prisma.unifiedParty.findFirst({
      where: { id: partyId, ownerFarmerId: farmerId, deletedAt: null },
    });
    if (!party) throw new NotFoundException('Arhtiya / Party not found.');

    const transactions = await this.prisma.arhtiyaTransaction.findMany({
      where: { partyId, farmerId },
      orderBy: { transactionDate: 'asc' },
    });

    const now = new Date();
    let totalAdvances = 0;
    let totalInterestAccrued = 0;
    let totalCropSalesNet = 0;

    const processedTransactions = transactions.map((tx) => {
      let accruedInterest = 0;
      let daysElapsed = 0;

      if (tx.type === ArhtiyaTransactionType.ADVANCE_TAKEN && tx.interestRateMonthly) {
        const startDate = new Date(tx.transactionDate);
        const diffMs = now.getTime() - startDate.getTime();
        daysElapsed = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
        const monthlyRate = Number(tx.interestRateMonthly);
        const principal = Number(tx.amount);
        accruedInterest = Math.round(principal * (monthlyRate / 100) * (daysElapsed / 30) * 100) / 100;
        totalInterestAccrued += accruedInterest;
        totalAdvances += principal;
      } else if (tx.type === ArhtiyaTransactionType.ADVANCE_TAKEN) {
        totalAdvances += Number(tx.amount);
      } else if (tx.type === ArhtiyaTransactionType.CROP_SALE_CREDIT) {
        totalCropSalesNet += Number(tx.netAmount || tx.amount);
      }

      return {
        ...tx,
        accruedInterest,
        daysElapsed,
      };
    });

    const totalDebt = totalAdvances + totalInterestAccrued;
    const netBalance = Math.round((totalCropSalesNet - totalDebt) * 100) / 100;

    return {
      party,
      totalAdvances: Math.round(totalAdvances * 100) / 100,
      totalInterestAccrued: Math.round(totalInterestAccrued * 100) / 100,
      totalDebt: Math.round(totalDebt * 100) / 100,
      totalCropSalesNet: Math.round(totalCropSalesNet * 100) / 100,
      netBalance,
      status: netBalance >= 0 ? 'RECEIVABLE_FROM_ARHTIYA' : 'OWED_TO_ARHTIYA',
      transactions: processedTransactions,
    };
  }

  // ─── Entry Deletion & Clear Account Modules (Disabled) ───────────────────

  async clearAllEntries(user: AuthUser) {
    throw new ForbiddenException('Clearing transaction entries has been permanently disabled to protect your financial records.');
  }

  async clearPartyEntries(user: AuthUser, partyId: string) {
    throw new ForbiddenException('Clearing transaction entries has been permanently disabled to protect your financial records.');
  }

  // ─── Guest Buyer Statement Lookup (No Login Required) ───────────────────
  /**
   * Stage 1: Public Guest Statement Lookup.
   * Allows crop purchasers, shopkeepers, and grain buyers to view their bills, payments,
   * and balances with a specific farmer without prior app registration.
   *
   * Cross-checks both legacy Party records and UnifiedParty records, providing a single
   * consolidated accounting view of crop sales, credit balances, and interest calculations.
   *
   * @param buyerMobile - 10-digit mobile number of the purchaser (used as username)
   * @param farmerMobileOrKingId - 10-digit mobile number or 8-digit King ID of the farmer (used as verification token)
   * @returns Detailed statement containing farmer profile, purchaser details, ledger entries, and net balance
   * @throws NotFoundException if the buyer mobile format is invalid or farmer cannot be found
   */
  async lookupBuyerStatement(buyerMobile: string, farmerMobileOrKingId: string) {
    const rawFarmerDigits = farmerMobileOrKingId.replace(/\D/g, '');
    const cleanFarmerMobile = rawFarmerDigits.slice(-10);
    const cleanFarmerInput = farmerMobileOrKingId.trim();

    const rawBuyerDigits = buyerMobile.replace(/\D/g, '');
    const cleanBuyerMobile = rawBuyerDigits.slice(-10);

    if (cleanBuyerMobile.length !== 10) {
      throw new NotFoundException('Please provide a valid 10-digit buyer mobile number.');
    }

    const farmer = await this.prisma.user.findFirst({
      where: {
        OR: [
          ...(cleanFarmerMobile.length === 10
            ? [
                { mobile: cleanFarmerMobile },
                { mobile: `+91${cleanFarmerMobile}` },
                { mobile: { endsWith: cleanFarmerMobile } },
              ]
            : []),
          { kingId: { equals: cleanFarmerInput, mode: 'insensitive' } },
        ],
        deletedAt: null,
      },
      select: {
        id: true,
        name: true,
        mobile: true,
        kingId: true,
        village: true,
        district: true,
        state: true,
        farmName: true,
      },
    });

    if (!farmer) {
      throw new NotFoundException('Farmer account not found with this mobile or King ID.');
    }

    // Find party matching buyer mobile under this farmer
    const party = await this.prisma.party.findFirst({
      where: {
        ownerId: farmer.id,
        OR: [
          { mobile: cleanBuyerMobile },
          { mobile: `+91${cleanBuyerMobile}` },
          { mobile: { endsWith: cleanBuyerMobile } },
        ],
        deletedAt: null,
      },
    });

    const unifiedParty = await this.prisma.unifiedParty.findFirst({
      where: {
        ownerFarmerId: farmer.id,
        OR: [
          { mobile: cleanBuyerMobile },
          { mobile: `+91${cleanBuyerMobile}` },
          { mobile: { endsWith: cleanBuyerMobile } },
        ],
        deletedAt: null,
      },
    });

    if (!party && !unifiedParty) {
      return {
        found: false,
        farmer: {
          name: farmer.name,
          farmName: farmer.farmName || farmer.name,
          mobile: farmer.mobile,
          kingId: farmer.kingId,
          village: farmer.village,
          district: farmer.district,
        },
        buyerMobile: cleanBuyerMobile,
        message: 'No bills or ledger found between this buyer mobile and farmer.',
      };
    }

    const partyTargetId = party ? party.id : unifiedParty!.id;
    const fakeAuthUser: AuthUser = {
      id: farmer.id,
      mobile: farmer.mobile,
      name: farmer.name,
      role: Role.FARMER,
      roles: [Role.FARMER],
      deactivatedRoles: [],
      kingId: farmer.kingId,
    };
    const statement = await this.getStatement(fakeAuthUser, partyTargetId);

    let arhtiyaHisab: any = null;
    if (unifiedParty) {
      try {
        arhtiyaHisab = await this.getArhtiyaLedgerHisab(fakeAuthUser, unifiedParty.id);
      } catch (_) {}
    }

    return {
      found: true,
      farmer: {
        name: farmer.name,
        farmName: farmer.farmName || farmer.name,
        mobile: farmer.mobile ? `XXXXXX${farmer.mobile.slice(-4)}` : null,
        kingId: farmer.kingId,
        district: farmer.district,
        state: farmer.state,
      },
      buyerParty: {
        name: party?.name || unifiedParty?.name,
        mobile: `XXXXXX${cleanBuyerMobile.slice(-4)}`,
        kingId: unifiedParty?.kingId || null,
        shopNumber: unifiedParty?.shopNumber || null,
        mandiName: unifiedParty?.mandiName || null,
      },
      statement,
      arhtiyaHisab,
    };
  }

  // ─── Trader Multi-Farmer Master Dashboard ──────────────────────────────
  /**
   * Stage 2: Trader Multi-Farmer Master Aggregator.
   * Aggregates all crop purchases, udhari (credit) balances, payouts, and bills across
   * all registered farmers who have billed the authenticated trader's mobile number.
   *
   * @param user - Current authenticated user with TRADER role
   * @returns Multi-farmer portfolio summary with procurement totals, paid amounts, outstanding balances, and farmer-wise breakdown
   */
  async getTraderMasterLedger(user: AuthUser) {
    const rawDigits = user.mobile.replace(/\D/g, '');
    const cleanMobile = rawDigits.slice(-10);

    const [matchingParties, matchingUnified] = await Promise.all([
      this.prisma.party.findMany({
        where: {
          OR: [
            { mobile: cleanMobile },
            { mobile: user.mobile },
            { mobile: `+91${cleanMobile}` },
          ],
          deletedAt: null,
        },
        include: {
          owner: {
            select: { id: true, name: true, mobile: true, kingId: true, village: true, district: true, state: true, farmName: true },
          },
          ledgerEntries: {
            select: { id: true, type: true, amount: true, createdAt: true, reason: true },
          },
        },
      }),
      this.prisma.unifiedParty.findMany({
        where: {
          OR: [
            { mobile: cleanMobile },
            { mobile: user.mobile },
            { mobile: `+91${cleanMobile}` },
            { userId: user.id },
          ],
          deletedAt: null,
        },
        include: {
          ownerFarmer: {
            select: { id: true, name: true, mobile: true, kingId: true, village: true, district: true, state: true, farmName: true },
          },
          arhtiyaTransactions: {
            select: { id: true, type: true, amount: true, transactionDate: true, cropName: true, netAmount: true },
          },
        },
      }),
    ]);

    const farmerMap = new Map<string, any>();

    for (const p of matchingParties) {
      if (!p.owner) continue;
      const farmerId = p.owner.id;
      if (!farmerMap.has(farmerId)) {
        farmerMap.set(farmerId, {
          farmerId,
          farmerName: p.owner.name,
          farmName: p.owner.farmName || p.owner.name,
          farmerMobile: p.owner.mobile,
          kingId: p.owner.kingId,
          location: [p.owner.village, p.owner.district, p.owner.state].filter(Boolean).join(', '),
          totalPurchases: 0,
          totalPaid: 0,
          balanceDue: 0,
          billCount: 0,
          lastTransactionDate: null as Date | null,
        });
      }
      const record = farmerMap.get(farmerId);
      for (const entry of p.ledgerEntries) {
        const amt = Number(entry.amount);
        if (entry.type === PartyLedgerEntryType.SALE_CREDIT) {
          record.totalPurchases += amt;
          record.balanceDue += amt;
          record.billCount += 1;
        } else if (entry.type === PartyLedgerEntryType.SALE_PAYMENT) {
          record.totalPaid += amt;
          record.balanceDue -= amt;
        } else if (entry.type === PartyLedgerEntryType.EXPENSE_CREDIT) {
          record.balanceDue -= amt;
        } else if (entry.type === PartyLedgerEntryType.EXPENSE_PAYMENT) {
          record.balanceDue += amt;
        }
        if (!record.lastTransactionDate || new Date(entry.createdAt) > new Date(record.lastTransactionDate)) {
          record.lastTransactionDate = entry.createdAt;
        }
      }
    }

    for (const u of matchingUnified) {
      if (!u.ownerFarmer) continue;
      const farmerId = u.ownerFarmer.id;
      if (!farmerMap.has(farmerId)) {
        farmerMap.set(farmerId, {
          farmerId,
          farmerName: u.ownerFarmer.name,
          farmName: u.ownerFarmer.farmName || u.ownerFarmer.name,
          farmerMobile: u.ownerFarmer.mobile,
          kingId: u.ownerFarmer.kingId,
          location: [u.ownerFarmer.village, u.ownerFarmer.district, u.ownerFarmer.state].filter(Boolean).join(', '),
          totalPurchases: 0,
          totalPaid: 0,
          balanceDue: 0,
          billCount: 0,
          lastTransactionDate: null as Date | null,
        });
      }
      const record = farmerMap.get(farmerId);
      for (const tx of u.arhtiyaTransactions) {
        const amt = Number(tx.netAmount || tx.amount);
        if (tx.type === ArhtiyaTransactionType.CROP_SALE_CREDIT) {
          record.totalPurchases += amt;
          record.balanceDue += amt;
          record.billCount += 1;
        } else if (tx.type === ArhtiyaTransactionType.SETTLEMENT_PAYOUT) {
          record.totalPaid += amt;
          record.balanceDue -= amt;
        }
        if (!record.lastTransactionDate || new Date(tx.transactionDate) > new Date(record.lastTransactionDate)) {
          record.lastTransactionDate = tx.transactionDate;
        }
      }
    }

    const farmersList = Array.from(farmerMap.values()).map((f) => ({
      ...f,
      totalPurchases: Math.round(f.totalPurchases * 100) / 100,
      totalPaid: Math.round(f.totalPaid * 100) / 100,
      balanceDue: Math.round(f.balanceDue * 100) / 100,
    }));

    const totalProcurement = farmersList.reduce((sum, f) => sum + f.totalPurchases, 0);
    const totalPaid = farmersList.reduce((sum, f) => sum + f.totalPaid, 0);
    const totalBalance = farmersList.reduce((sum, f) => sum + f.balanceDue, 0);

    const traderUser = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { id: true, name: true, mobile: true, kingId: true, farmName: true, district: true, state: true },
    });

    return {
      trader: {
        id: user.id,
        name: traderUser?.name || 'Trader',
        shopName: traderUser?.farmName || null,
        mobile: traderUser?.mobile || user.mobile,
        kingId: traderUser?.kingId || null,
      },
      summary: {
        totalFarmersCount: farmersList.length,
        totalProcurementAmount: Math.round(totalProcurement * 100) / 100,
        totalPaidAmount: Math.round(totalPaid * 100) / 100,
        totalBalanceDue: Math.round(totalBalance * 100) / 100,
      },
      farmers: farmersList.sort((a, b) => b.totalPurchases - a.totalPurchases),
    };
  }

  // ─── Linked / Opposite Party Accounts (Counterparty Mirror View) ─────────
  private mobileMatchClauses(mobile?: string | null) {
    const rawDigits = (mobile || '').replace(/\D/g, '');
    const clean10 = rawDigits.slice(-10);
    if (!clean10 || clean10.length < 7) return [];
    return [
      { mobile: clean10 },
      { mobile: mobile! },
      { mobile: `+91${clean10}` },
      { mobile: { endsWith: clean10 } },
    ];
  }

  private isMatchingUserMobile(user: AuthUser, candidateMobile?: string | null): boolean {
    const uDigits = (user.mobile || '').replace(/\D/g, '').slice(-10);
    const cDigits = (candidateMobile || '').replace(/\D/g, '').slice(-10);
    return Boolean(uDigits && cDigits && uDigits === cDigits);
  }

  /**
   * Returns all accounts maintained by OTHER farmers/users that are linked to the current user's mobile or userId.
   * Balances are strictly inverted from the owner's perspective:
   * - Owner's Receivable (+) => Current user's Payable (-)
   * - Owner's Payable (-)    => Current user's Receivable (+)
   */
  async getLinkedOppositeAccounts(user: AuthUser) {
    const myFarmerId = this.getFarmerId(user);
    const mobileOr = this.mobileMatchClauses(user.mobile);
    if (mobileOr.length === 0) {
      return { totalReceivable: 0, totalPayable: 0, netBalance: 0, accounts: [] };
    }

    const [linkedParties, linkedUnified, linkedWorkers] = await Promise.all([
      this.prisma.party.findMany({
        where: {
          ownerId: { not: myFarmerId },
          deletedAt: null,
          OR: mobileOr,
        },
        include: {
          owner: {
            select: { id: true, name: true, farmName: true, mobile: true, kingId: true, village: true, district: true, photoUrl: true },
          },
          ledgerEntries: {
            select: { id: true, type: true, amount: true, createdAt: true },
          },
        },
      }),
      this.prisma.unifiedParty.findMany({
        where: {
          ownerFarmerId: { not: myFarmerId },
          deletedAt: null,
          OR: [{ userId: user.id }, ...mobileOr],
        },
        include: {
          ownerFarmer: {
            select: { id: true, name: true, farmName: true, mobile: true, kingId: true, village: true, district: true, photoUrl: true },
          },
          arhtiyaTransactions: {
            select: { id: true, type: true, amount: true, netAmount: true, transactionDate: true },
          },
        },
      }),
      this.prisma.labourWorker.findMany({
        where: {
          farmerId: { not: myFarmerId },
          deletedAt: null,
          OR: mobileOr,
        },
        include: {
          farmer: {
            select: { id: true, name: true, farmName: true, mobile: true, kingId: true, village: true, district: true, photoUrl: true },
          },
          workEntries: {
            where: { deletedAt: null },
            select: { id: true, totalAmount: true, workDate: true },
          },
          payments: {
            where: { deletedAt: null },
            select: { id: true, amount: true, paymentDate: true },
          },
        },
      }),
    ]);

    const accounts: any[] = [];

    for (const p of linkedParties) {
      if (!p.owner) continue;
      const ownerBalance = this.computeBalance(p.ledgerEntries);
      const oppositeBalance = Math.round(-ownerBalance * 100) / 100;
      const lastDate = p.ledgerEntries.reduce<Date | null>(
        (latest, e) => (!latest || new Date(e.createdAt) > latest ? new Date(e.createdAt) : latest),
        null,
      );
      accounts.push({
        id: p.id,
        sourceType: 'PARTY',
        counterpartyId: p.owner.id,
        counterpartyName: p.owner.farmName || p.owner.name,
        counterpartyPhotoUrl: p.owner.photoUrl || null,
        ownerName: p.owner.name,
        counterpartyMobile: p.owner.mobile,
        counterpartyKingId: p.owner.kingId || null,
        location: [p.owner.village, p.owner.district].filter(Boolean).join(', ') || null,
        partyNameInOwnerBook: p.name,
        balance: oppositeBalance,
        ownerPerspectiveBalance: Math.round(ownerBalance * 100) / 100,
        entryCount: p.ledgerEntries.length,
        lastTransactionDate: lastDate,
      });
    }

    for (const u of linkedUnified) {
      if (!u.ownerFarmer) continue;
      // In Arhtiya/Unified ledger, CROP_SALE_CREDIT is Farmer Receivable (+), SETTLEMENT_PAYOUT/ADVANCE reduces Farmer Receivable (-)
      let ownerBalance = 0;
      let lastDate: Date | null = null;
      for (const tx of u.arhtiyaTransactions) {
        const amt = Number(tx.netAmount ?? tx.amount ?? 0);
        if (tx.type === ArhtiyaTransactionType.CROP_SALE_CREDIT) {
          ownerBalance += amt;
        } else {
          ownerBalance -= amt;
        }
        const d = new Date(tx.transactionDate);
        if (!lastDate || d > lastDate) lastDate = d;
      }
      // Also include any PartyLedgerEntry rows mapped to this unified id/kingId
      const extraEntries = await this.prisma.partyLedgerEntry.findMany({
        where: { partyId: { in: [u.id, u.kingId].filter(Boolean) as string[] } },
        select: { type: true, amount: true, createdAt: true },
      });
      ownerBalance += this.computeBalance(extraEntries);
      for (const e of extraEntries) {
        const d = new Date(e.createdAt);
        if (!lastDate || d > lastDate) lastDate = d;
      }

      const oppositeBalance = Math.round(-ownerBalance * 100) / 100;
      accounts.push({
        id: u.id,
        sourceType: 'UNIFIED',
        counterpartyId: u.ownerFarmer.id,
        counterpartyName: u.ownerFarmer.farmName || u.ownerFarmer.name,
        counterpartyPhotoUrl: u.ownerFarmer.photoUrl || null,
        ownerName: u.ownerFarmer.name,
        counterpartyMobile: u.ownerFarmer.mobile,
        counterpartyKingId: u.ownerFarmer.kingId || null,
        location: [u.ownerFarmer.village, u.ownerFarmer.district].filter(Boolean).join(', ') || null,
        partyNameInOwnerBook: u.name,
        balance: oppositeBalance,
        ownerPerspectiveBalance: Math.round(ownerBalance * 100) / 100,
        entryCount: u.arhtiyaTransactions.length + extraEntries.length,
        lastTransactionDate: lastDate,
      });
    }

    for (const w of linkedWorkers) {
      if (!w.farmer) continue;
      const totalEarned = w.workEntries.reduce((s, e) => s + Number(e.totalAmount || 0), 0);
      const totalPaid = w.payments.reduce((s, p) => s + Number(p.amount || 0), 0);
      // Owner owes worker (totalEarned - totalPaid), so Owner balance = -(totalEarned - totalPaid)
      // Therefore Worker's (Opposite) balance = +(totalEarned - totalPaid)
      const oppositeBalance = Math.round((totalEarned - totalPaid) * 100) / 100;
      const ownerBalance = Math.round(-oppositeBalance * 100) / 100;
      let lastDate: Date | null = null;
      for (const e of w.workEntries) {
        const d = new Date(e.workDate);
        if (!lastDate || d > lastDate) lastDate = d;
      }
      for (const p of w.payments) {
        const d = new Date(p.paymentDate);
        if (!lastDate || d > lastDate) lastDate = d;
      }
      accounts.push({
        id: w.id,
        sourceType: 'WORKER',
        counterpartyId: w.farmer.id,
        counterpartyName: w.farmer.farmName || w.farmer.name,
        counterpartyPhotoUrl: w.farmer.photoUrl || null,
        ownerName: w.farmer.name,
        counterpartyMobile: w.farmer.mobile,
        counterpartyKingId: w.farmer.kingId || null,
        location: [w.farmer.village, w.farmer.district].filter(Boolean).join(', ') || null,
        partyNameInOwnerBook: `${w.name} (Worker)`,
        balance: oppositeBalance,
        ownerPerspectiveBalance: ownerBalance,
        entryCount: w.workEntries.length + w.payments.length,
        lastTransactionDate: lastDate,
      });
    }

    accounts.sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance));
    const totalReceivable = Math.round(accounts.filter((a) => a.balance > 0).reduce((s, a) => s + a.balance, 0) * 100) / 100;
    const totalPayable = Math.round(accounts.filter((a) => a.balance < 0).reduce((s, a) => s + Math.abs(a.balance), 0) * 100) / 100;
    const netBalance = Math.round((totalReceivable - totalPayable) * 100) / 100;

    return { totalReceivable, totalPayable, netBalance, accounts };
  }

  /**
   * Returns full chronological statement for a linked opposite-party account,
   * with all entry deltas and running balances inverted for the logged-in counterparty.
   */
  async getLinkedOppositeStatement(user: AuthUser, sourceType: string, recordId: string) {
    const typeUpper = String(sourceType || '').toUpperCase();
    const myFarmerId = this.getFarmerId(user);
    const rawEntries: { id: string; date: Date; label: string; reason: string; delta: number }[] = [];
    let accountMeta: any = null;

    if (typeUpper === 'PARTY') {
      const p = await this.prisma.party.findFirst({
        where: { id: recordId, deletedAt: null },
        include: {
          owner: { select: { id: true, name: true, farmName: true, mobile: true, kingId: true, village: true, district: true } },
          ledgerEntries: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
        },
      });
      if (!p || p.ownerId === myFarmerId || !this.isMatchingUserMobile(user, p.mobile)) {
        throw new ForbiddenException('Linked party account not accessible.');
      }
      accountMeta = {
        id: p.id,
        sourceType: 'PARTY',
        counterpartyName: p.owner.farmName || p.owner.name,
        ownerName: p.owner.name,
        counterpartyMobile: p.owner.mobile,
        counterpartyKingId: p.owner.kingId || null,
        partyNameInOwnerBook: p.name,
      };
      for (const e of p.ledgerEntries) {
        const amt = Number(e.amount);
        // Invert owner's SIGN for opposite party
        const oppositeDelta = -(SIGN[e.type] * amt);
        const label =
          e.type === PartyLedgerEntryType.SALE_CREDIT
            ? 'Crop / Goods Purchased (Payable)'
            : e.type === PartyLedgerEntryType.SALE_PAYMENT
              ? 'Payment Paid'
              : e.type === PartyLedgerEntryType.EXPENSE_CREDIT
                ? 'Sale / Service Credit (Receivable)'
                : 'Payment Received';
        rawEntries.push({
          id: e.id,
          date: new Date(e.createdAt),
          label,
          reason: e.reason || label,
          delta: oppositeDelta,
        });
      }
    } else if (typeUpper === 'UNIFIED') {
      const u = await this.prisma.unifiedParty.findFirst({
        where: { id: recordId, deletedAt: null },
        include: {
          ownerFarmer: { select: { id: true, name: true, farmName: true, mobile: true, kingId: true, village: true, district: true } },
          arhtiyaTransactions: { orderBy: [{ transactionDate: 'asc' }, { id: 'asc' }] },
        },
      });
      if (!u || u.ownerFarmerId === myFarmerId || (u.userId !== user.id && !this.isMatchingUserMobile(user, u.mobile))) {
        throw new ForbiddenException('Linked account not accessible.');
      }
      accountMeta = {
        id: u.id,
        sourceType: 'UNIFIED',
        counterpartyName: u.ownerFarmer?.farmName || u.ownerFarmer?.name || 'Farmer',
        ownerName: u.ownerFarmer?.name || 'Farmer',
        counterpartyMobile: u.ownerFarmer?.mobile || null,
        counterpartyKingId: u.ownerFarmer?.kingId || null,
        partyNameInOwnerBook: u.name,
      };
      for (const tx of u.arhtiyaTransactions) {
        const amt = Number(tx.netAmount ?? tx.amount ?? 0);
        const ownerDelta = tx.type === ArhtiyaTransactionType.CROP_SALE_CREDIT ? amt : -amt;
        const oppositeDelta = -ownerDelta;
        const label =
          tx.type === ArhtiyaTransactionType.CROP_SALE_CREDIT
            ? `Crop Purchased${tx.cropName ? ` (${tx.cropName})` : ''}`
            : 'Settlement / Advance';
        rawEntries.push({
          id: tx.id,
          date: new Date(tx.transactionDate),
          label,
          reason: tx.notes || label,
          delta: oppositeDelta,
        });
      }
      const extraEntries = await this.prisma.partyLedgerEntry.findMany({
        where: { partyId: { in: [u.id, u.kingId].filter(Boolean) as string[] } },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      });
      for (const e of extraEntries) {
        const amt = Number(e.amount);
        rawEntries.push({
          id: e.id,
          date: new Date(e.createdAt),
          label: e.type.replace(/_/g, ' '),
          reason: e.reason || 'Ledger Entry',
          delta: -(SIGN[e.type] * amt),
        });
      }
    } else if (typeUpper === 'WORKER') {
      const w = await this.prisma.labourWorker.findFirst({
        where: { id: recordId, deletedAt: null },
        include: {
          farmer: { select: { id: true, name: true, farmName: true, mobile: true, kingId: true, village: true, district: true } },
          workEntries: { where: { deletedAt: null }, orderBy: [{ workDate: 'asc' }, { id: 'asc' }] },
          payments: { where: { deletedAt: null }, orderBy: [{ paymentDate: 'asc' }, { id: 'asc' }] },
        },
      });
      if (!w || w.farmerId === myFarmerId || !this.isMatchingUserMobile(user, w.mobile)) {
        throw new ForbiddenException('Linked worker account not accessible.');
      }
      accountMeta = {
        id: w.id,
        sourceType: 'WORKER',
        counterpartyName: w.farmer.farmName || w.farmer.name,
        ownerName: w.farmer.name,
        counterpartyMobile: w.farmer.mobile,
        counterpartyKingId: w.farmer.kingId || null,
        partyNameInOwnerBook: `${w.name} (Worker)`,
      };
      for (const e of w.workEntries) {
        rawEntries.push({
          id: e.id,
          date: new Date(e.workDate),
          label: `${e.workType || 'Work'} (${Number(e.quantity || 0)} × ₹${Number(e.rate || 0)})`,
          reason: e.notes || e.workType || 'Work Earned',
          delta: Number(e.totalAmount || 0), // Worker earned (+)
        });
      }
      for (const p of w.payments) {
        const isSale = Boolean(p.notes?.includes('[SALE_BILL:'));
        rawEntries.push({
          id: p.id,
          date: new Date(p.paymentDate),
          label: isSale ? 'Crop Purchased (Deducted)' : 'Payment Received',
          reason: (p.notes || (isSale ? 'Crop Purchase' : 'Payment Received')).replace(/\[SALE_BILL:[^\]]+\]\s*/g, '').trim(),
          delta: -Number(p.amount || 0), // Payment / Crop purchase reduces worker receivable (-)
        });
      }
    } else {
      throw new NotFoundException('Unknown linked account type.');
    }

    rawEntries.sort((a, b) => a.date.getTime() - b.date.getTime());
    let runningBalance = 0;
    const entriesChrono = rawEntries.map((item) => {
      runningBalance = Math.round((runningBalance + item.delta) * 100) / 100;
      return {
        ...item,
        runningBalance,
      };
    });

    return {
      account: accountMeta,
      balance: runningBalance,
      entries: entriesChrono.reverse(), // newest first for display
    };
  }
}


