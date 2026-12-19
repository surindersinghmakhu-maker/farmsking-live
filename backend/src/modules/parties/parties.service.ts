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

  create(user: AuthUser, name: string, address: string, mobile?: string) {
    return this.prisma.party.create({
      data: { ownerId: this.getFarmerId(user), name: name.trim(), address: address.trim(), mobile: mobile?.trim() || null },
    });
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
      include: { ledgerEntries: { select: { id: true, type: true, amount: true, saleBillId: true, reason: true } } },
      orderBy: { name: 'asc' },
    });

    return parties.map(({ ledgerEntries, ...party }) => {
      return {
        ...party,
        balance: this.computeBalance(ledgerEntries),
      };
    });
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
      };
    }

    throw new NotFoundException('Party not found.');
  }

  async getStatement(user: AuthUser, partyId: string) {
    const party = await this.findOwnedOrThrow(user, partyId);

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

    // Auto-link unlinked ledger entries to sale bills if matching
    for (const entry of entries) {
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
          return timeDiff < 5 * 60 * 1000 && Number(b.amountReceived) === Number(entry.amount);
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

  /** Farmer records a payment RECEIVED from a party — reduces what that party owes (receivable). */
  async recordPaymentReceived(user: AuthUser, partyId: string, dto: RecordPaymentDto) {
    const before = await this.getStatement(user, partyId);
    const entry = await this.prisma.partyLedgerEntry.create({
      data: {
        partyId,
        type: PartyLedgerEntryType.SALE_PAYMENT,
        amount: dto.amount,
        reason: dto.reason?.trim() || 'Payment received',
      },
    });
    const afterBeforeLink = await this.getStatement(user, partyId);
    const farmerId = this.getFarmerId(user);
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
    const entry = await this.prisma.partyLedgerEntry.create({
      data: {
        partyId,
        type: PartyLedgerEntryType.EXPENSE_PAYMENT,
        amount: dto.amount,
        reason: dto.reason?.trim() || 'Payment made',
      },
    });
    const afterBeforeLink = await this.getStatement(user, partyId);
    const farmerId = this.getFarmerId(user);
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
    return this.prisma.unifiedParty.findMany({
      where,
      orderBy: { name: 'asc' },
    });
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
}


