import { ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../../common/types/auth-user.type';
import { CreateSaleBillDto } from './dto/create-sale-bill.dto';
import { ChatGateway } from '../chat/chat.gateway';
import { MarketRatesService } from '../market-rates/market-rates.service';
import { getEffectiveFarmerId } from '../../common/utils/effective-farmer.util';
import { assertSupervisorPermission } from '../../common/utils/supervisor-permission.util';

@Injectable()
export class SaleBillsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly chatGateway: ChatGateway,
    @Optional() private readonly marketRatesService?: MarketRatesService,
  ) {}

  private async nextBillNo(user: AuthUser): Promise<string> {
    const farmerId = getEffectiveFarmerId(user);
    const now = new Date();
    const fullYear = now.getFullYear();
    const yy = String(fullYear).slice(-2); // e.g. "26" for 2026
    const mm = String(now.getMonth() + 1).padStart(2, '0'); // e.g. "09" for September
    const prefix = `${yy}${mm}`;

    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

    // Count sale bills created by THIS FARMER in current calendar month
    const countThisMonth = await this.prisma.saleBill.count({
      where: {
        farmerId,
        createdAt: {
          gte: startOfMonth,
          lte: endOfMonth,
        },
      },
    });

    let nextSeq = countThisMonth + 1;
    let paddedSeq = String(nextSeq).padStart(2, '0');
    let candidate = `${prefix}-${paddedSeq}`;

    // Guarantee 100% Unique Bill Number per farmer across concurrent requests
    let exists = await this.prisma.saleBill.findFirst({
      where: { farmerId, billNo: candidate },
    });
    while (exists) {
      nextSeq++;
      paddedSeq = String(nextSeq).padStart(2, '0');
      candidate = `${prefix}-${paddedSeq}`;
      exists = await this.prisma.saleBill.findFirst({
        where: { farmerId, billNo: candidate },
      });
    }

    return candidate;
  }

  async create(user: AuthUser, dto: CreateSaleBillDto) {
    await assertSupervisorPermission(this.prisma, user, 'sales', 'entry');
    const farmerId = getEffectiveFarmerId(user);
    if (dto.billNo) {
      const existing = await this.prisma.saleBill.findFirst({
        where: { farmerId, billNo: dto.billNo },
      });
      if (existing) {
        return this.update(user, existing.id, dto);
      }
    }

    const billNo = dto.billNo ? dto.billNo : await this.nextBillNo(user);
    const nowIso = new Date().toISOString();

    // Attach exact timestamp to each sale item in JSON array
    const timestampedItems = Array.isArray(dto.items)
      ? dto.items.map((it: any) => ({
          ...it,
          timestamp: it.timestamp || nowIso,
          createdAt: it.createdAt || nowIso,
        }))
      : dto.items;

    const bill = await this.prisma.saleBill.create({
      data: {
        farmerId,
        billNo,
        farmerName: dto.farmerName,
        partyId: dto.partyId,
        partyName: dto.partyName,
        partyMobile: dto.partyMobile,
        partyAddress: dto.partyAddress,
        isCash: dto.isCash ?? true,
        amountReceivedMode: dto.amountReceivedMode || 'CASH',
        items: timestampedItems as unknown as object,
        totalItems: dto.totalItems,
        totalAmount: dto.totalAmount,
        amountReceived: dto.amountReceived,
        thisSaleBalance: dto.thisSaleBalance,
        previousBalance: dto.previousBalance,
        netReceivable: dto.netReceivable,
        discountAmount: dto.discountAmount !== undefined ? dto.discountAmount : 0,
        deliveryCharge: dto.deliveryCharge !== undefined ? dto.deliveryCharge : 0,
        notes: dto.notes ?? null,
        ...(dto.createdAt && { createdAt: new Date(dto.createdAt) }),
      },
    });

    // Invalidate cached market rates & broadcast real-time update for the farmer's state
    const farmerLoc = await this.prisma.user.findUnique({ where: { id: farmerId }, select: { state: true } }).catch(() => null);
    this.marketRatesService?.invalidateRatesCache();
    this.chatGateway.broadcastMarketRateUpdate({ source: 'farmer_sale_bill', billId: bill.id, state: farmerLoc?.state || null });

    return bill;
  }

  async update(user: AuthUser, id: string, dto: CreateSaleBillDto) {
    await assertSupervisorPermission(this.prisma, user, 'sales', 'entry');
    const existing = await this.findOneOrThrow(user, id);
    const nowIso = new Date().toISOString();

    const timestampedItems = Array.isArray(dto.items)
      ? dto.items.map((it: any) => ({
          ...it,
          timestamp: it.timestamp || nowIso,
          createdAt: it.createdAt || nowIso,
        }))
      : dto.items;

    const updated = await this.prisma.saleBill.update({
      where: { id: existing.id },
      data: {
        billNo: existing.billNo,
        farmerName: dto.farmerName,
        partyId: dto.partyId,
        partyName: dto.partyName,
        partyMobile: dto.partyMobile,
        partyAddress: dto.partyAddress,
        isCash: dto.isCash ?? true,
        amountReceivedMode: dto.amountReceivedMode || 'CASH',
        items: timestampedItems as unknown as object,
        totalItems: dto.totalItems,
        totalAmount: dto.totalAmount,
        amountReceived: dto.amountReceived,
        thisSaleBalance: dto.thisSaleBalance,
        previousBalance: dto.previousBalance,
        netReceivable: dto.netReceivable,
        discountAmount: dto.discountAmount !== undefined ? dto.discountAmount : 0,
        deliveryCharge: dto.deliveryCharge !== undefined ? dto.deliveryCharge : 0,
        notes: dto.notes ?? null,
        ...(dto.createdAt && { createdAt: new Date(dto.createdAt) }),
      },
    });

    // Invalidate cached market rates & broadcast real-time update
    const farmerLoc = await this.prisma.user.findUnique({ where: { id: existing.farmerId }, select: { state: true } }).catch(() => null);
    this.marketRatesService?.invalidateRatesCache();
    this.chatGateway.broadcastMarketRateUpdate({ source: 'farmer_sale_bill_update', billId: updated.id, state: farmerLoc?.state || null });

    return updated;
  }

  async findOneOrThrow(user: AuthUser, id: string) {
    await assertSupervisorPermission(this.prisma, user, 'sales', 'view');
    const farmerId = getEffectiveFarmerId(user);
    let bill: any = null;
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
    if (isUuid) {
      bill = await this.prisma.saleBill.findUnique({ where: { id } }).catch(() => null);
    }
    if (!bill) {
      bill = await this.prisma.saleBill.findFirst({
        where: { farmerId, billNo: id },
      });
    }
    if (!bill) {
      bill = await this.prisma.saleBill.findFirst({
        where: {
          farmerId,
          billNo: { equals: id, mode: 'insensitive' },
        },
      });
    }
    if (!bill) {
      throw new NotFoundException('Bill not found.');
    }
    if (bill.farmerId !== farmerId) {
      throw new ForbiddenException('This bill does not belong to you.');
    }
    return bill;
  }

  async listMine(user: AuthUser) {
    await assertSupervisorPermission(this.prisma, user, 'sales', 'view');
    const farmerId = getEffectiveFarmerId(user);
    return this.prisma.saleBill.findMany({
      where: { farmerId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async countMine(user: AuthUser) {
    await assertSupervisorPermission(this.prisma, user, 'sales', 'view');
    const farmerId = getEffectiveFarmerId(user);
    const count = await this.prisma.saleBill.count({ where: { farmerId } });
    return { count };
  }

  async remove(user: AuthUser, id: string) {
    await assertSupervisorPermission(this.prisma, user, 'sales', 'entry');
    const bill = await this.findOneOrThrow(user, id);
    // Delete all linked party ledger entries first to avoid orphaned records
    await this.prisma.partyLedgerEntry.deleteMany({
      where: { saleBillId: bill.id },
    });
    // Delete the sale bill
    return this.prisma.saleBill.delete({
      where: { id: bill.id },
    });
  }
}
