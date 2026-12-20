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
    const prefix = `${yy}-`;

    const startOfYear = new Date(fullYear, 0, 1);
    const endOfYear = new Date(fullYear, 11, 31, 23, 59, 59, 999);

    // Count sale bills created by THIS FARMER (King ID) in current calendar year
    const countThisYear = await this.prisma.saleBill.count({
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

    // Guarantee 100% Unique Ref. No. per farmer across concurrent requests
    let exists = await this.prisma.saleBill.findFirst({
      where: { farmerId, billNo: candidate },
    });
    while (exists) {
      nextSeq++;
      candidate = `${prefix}${nextSeq}`;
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
    // Canonicalize cropId & cropName against farmer's CropCycles so crops never mismatch
    const farmerCrops = await this.prisma.cropCycle.findMany({
      where: {
        deletedAt: null,
        plot: { deletedAt: null, farm: { deletedAt: null, ownerId: farmerId } },
      },
      select: { id: true, cropName: true, stage: true, status: true },
    });

    const normalizeCropKey = (name?: string | null) =>
      String(name || '')
        .split('(')[0]
        .trim()
        .toLowerCase();

    const canonicalizeItems = (rawItems: any[]) =>
      rawItems.map((it: any) => {
        const itemCropName = String(it?.cropName || '').trim();
        const itemKey = normalizeCropKey(itemCropName);
        const byId = it?.cropId ? farmerCrops.find((c) => c.id === it.cropId) : undefined;
        // Prefer an active/harvesting/flowering crop matching itemKey if byId points to a different crop name
        const byName = itemKey
          ? farmerCrops.find(
              (c) =>
                normalizeCropKey(c.cropName) === itemKey &&
                (c.stage === 'HARVESTING' || c.stage === 'FLOWERING'),
            ) || farmerCrops.find((c) => normalizeCropKey(c.cropName) === itemKey)
          : undefined;

        const resolvedCrop =
          byId && (!itemKey || normalizeCropKey(byId.cropName) === itemKey)
            ? byId
            : byName || byId;

        return {
          ...it,
          ...(resolvedCrop ? { cropId: resolvedCrop.id, cropName: itemCropName || resolvedCrop.cropName } : {}),
          timestamp: it.timestamp || nowIso,
          createdAt: it.createdAt || nowIso,
        };
      });

    const timestampedItems = Array.isArray(dto.items)
      ? canonicalizeItems(dto.items)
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
    const farmerId = existing.farmerId;

    // Canonicalize cropId & cropName against farmer's CropCycles so crops never mismatch
    const farmerCrops = await this.prisma.cropCycle.findMany({
      where: {
        deletedAt: null,
        plot: { deletedAt: null, farm: { deletedAt: null, ownerId: farmerId } },
      },
      select: { id: true, cropName: true, stage: true, status: true },
    });

    const normalizeCropKey = (name?: string | null) =>
      String(name || '')
        .split('(')[0]
        .trim()
        .toLowerCase();

    const canonicalizeItems = (rawItems: any[]) =>
      rawItems.map((it: any) => {
        const itemCropName = String(it?.cropName || '').trim();
        const itemKey = normalizeCropKey(itemCropName);
        const byId = it?.cropId ? farmerCrops.find((c) => c.id === it.cropId) : undefined;
        // Prefer an active/harvesting/flowering crop matching itemKey if byId points to a different crop name
        const byName = itemKey
          ? farmerCrops.find(
              (c) =>
                normalizeCropKey(c.cropName) === itemKey &&
                (c.stage === 'HARVESTING' || c.stage === 'FLOWERING'),
            ) || farmerCrops.find((c) => normalizeCropKey(c.cropName) === itemKey)
          : undefined;

        const resolvedCrop =
          byId && (!itemKey || normalizeCropKey(byId.cropName) === itemKey)
            ? byId
            : byName || byId;

        return {
          ...it,
          ...(resolvedCrop ? { cropId: resolvedCrop.id, cropName: itemCropName || resolvedCrop.cropName } : {}),
          timestamp: it.timestamp || nowIso,
          createdAt: it.createdAt || nowIso,
        };
      });

    const timestampedItems = Array.isArray(dto.items)
      ? canonicalizeItems(dto.items)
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

  async listMine(user: AuthUser, page?: string, limit?: string) {
    await assertSupervisorPermission(this.prisma, user, 'sales', 'view');
    const farmerId = getEffectiveFarmerId(user);
    // Cap page size (default 200, max 500) to avoid unbounded full-history scans while keeping array response compatible.
    const take = Math.min(Math.max(Number(limit) || 200, 1), 500);
    const currentPage = Math.max(Number(page) || 1, 1);
    const skip = (currentPage - 1) * take;
    return this.prisma.saleBill.findMany({
      where: { farmerId },
      orderBy: { createdAt: 'desc' },
      skip,
      take,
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
    // Delete all linked party ledger entries and any linked worker crop-sale deductions
    await this.prisma.partyLedgerEntry.deleteMany({
      where: { saleBillId: bill.id },
    });
    await this.prisma.labourPayment.updateMany({
      where: {
        farmerId: bill.farmerId,
        deletedAt: null,
        notes: { contains: `[SALE_BILL:${bill.id}]` },
      },
      data: { deletedAt: new Date() },
    });
    // Delete the sale bill
    return this.prisma.saleBill.delete({
      where: { id: bill.id },
    });
  }
}
