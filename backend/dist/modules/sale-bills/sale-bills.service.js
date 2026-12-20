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
exports.SaleBillsService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const chat_gateway_1 = require("../chat/chat.gateway");
const market_rates_service_1 = require("../market-rates/market-rates.service");
const effective_farmer_util_1 = require("../../common/utils/effective-farmer.util");
const supervisor_permission_util_1 = require("../../common/utils/supervisor-permission.util");
let SaleBillsService = class SaleBillsService {
    constructor(prisma, chatGateway, marketRatesService) {
        this.prisma = prisma;
        this.chatGateway = chatGateway;
        this.marketRatesService = marketRatesService;
    }
    async nextBillNo(user) {
        const farmerId = (0, effective_farmer_util_1.getEffectiveFarmerId)(user);
        const now = new Date();
        const fullYear = now.getFullYear();
        const yy = String(fullYear).slice(-2);
        const prefix = `${yy}-`;
        const startOfYear = new Date(fullYear, 0, 1);
        const endOfYear = new Date(fullYear, 11, 31, 23, 59, 59, 999);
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
    async create(user, dto) {
        await (0, supervisor_permission_util_1.assertSupervisorPermission)(this.prisma, user, 'sales', 'entry');
        const farmerId = (0, effective_farmer_util_1.getEffectiveFarmerId)(user);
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
        const farmerCrops = await this.prisma.cropCycle.findMany({
            where: {
                deletedAt: null,
                plot: { deletedAt: null, farm: { deletedAt: null, ownerId: farmerId } },
            },
            select: { id: true, cropName: true, stage: true, status: true },
        });
        const normalizeCropKey = (name) => String(name || '')
            .split('(')[0]
            .trim()
            .toLowerCase();
        const canonicalizeItems = (rawItems) => rawItems.map((it) => {
            const itemCropName = String(it?.cropName || '').trim();
            const itemKey = normalizeCropKey(itemCropName);
            const byId = it?.cropId ? farmerCrops.find((c) => c.id === it.cropId) : undefined;
            const byName = itemKey
                ? farmerCrops.find((c) => normalizeCropKey(c.cropName) === itemKey &&
                    (c.stage === 'HARVESTING' || c.stage === 'FLOWERING')) || farmerCrops.find((c) => normalizeCropKey(c.cropName) === itemKey)
                : undefined;
            const resolvedCrop = byId && (!itemKey || normalizeCropKey(byId.cropName) === itemKey)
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
                items: timestampedItems,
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
        const farmerLoc = await this.prisma.user.findUnique({ where: { id: farmerId }, select: { state: true } }).catch(() => null);
        this.marketRatesService?.invalidateRatesCache();
        this.chatGateway.broadcastMarketRateUpdate({ source: 'farmer_sale_bill', billId: bill.id, state: farmerLoc?.state || null });
        return bill;
    }
    async update(user, id, dto) {
        await (0, supervisor_permission_util_1.assertSupervisorPermission)(this.prisma, user, 'sales', 'entry');
        const existing = await this.findOneOrThrow(user, id);
        const nowIso = new Date().toISOString();
        const farmerId = existing.farmerId;
        const farmerCrops = await this.prisma.cropCycle.findMany({
            where: {
                deletedAt: null,
                plot: { deletedAt: null, farm: { deletedAt: null, ownerId: farmerId } },
            },
            select: { id: true, cropName: true, stage: true, status: true },
        });
        const normalizeCropKey = (name) => String(name || '')
            .split('(')[0]
            .trim()
            .toLowerCase();
        const canonicalizeItems = (rawItems) => rawItems.map((it) => {
            const itemCropName = String(it?.cropName || '').trim();
            const itemKey = normalizeCropKey(itemCropName);
            const byId = it?.cropId ? farmerCrops.find((c) => c.id === it.cropId) : undefined;
            const byName = itemKey
                ? farmerCrops.find((c) => normalizeCropKey(c.cropName) === itemKey &&
                    (c.stage === 'HARVESTING' || c.stage === 'FLOWERING')) || farmerCrops.find((c) => normalizeCropKey(c.cropName) === itemKey)
                : undefined;
            const resolvedCrop = byId && (!itemKey || normalizeCropKey(byId.cropName) === itemKey)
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
                items: timestampedItems,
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
        const farmerLoc = await this.prisma.user.findUnique({ where: { id: existing.farmerId }, select: { state: true } }).catch(() => null);
        this.marketRatesService?.invalidateRatesCache();
        this.chatGateway.broadcastMarketRateUpdate({ source: 'farmer_sale_bill_update', billId: updated.id, state: farmerLoc?.state || null });
        return updated;
    }
    async findOneOrThrow(user, id) {
        await (0, supervisor_permission_util_1.assertSupervisorPermission)(this.prisma, user, 'sales', 'view');
        const farmerId = (0, effective_farmer_util_1.getEffectiveFarmerId)(user);
        let bill = null;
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
            throw new common_1.NotFoundException('Bill not found.');
        }
        if (bill.farmerId !== farmerId) {
            throw new common_1.ForbiddenException('This bill does not belong to you.');
        }
        return bill;
    }
    async listMine(user, page, limit) {
        await (0, supervisor_permission_util_1.assertSupervisorPermission)(this.prisma, user, 'sales', 'view');
        const farmerId = (0, effective_farmer_util_1.getEffectiveFarmerId)(user);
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
    async countMine(user) {
        await (0, supervisor_permission_util_1.assertSupervisorPermission)(this.prisma, user, 'sales', 'view');
        const farmerId = (0, effective_farmer_util_1.getEffectiveFarmerId)(user);
        const count = await this.prisma.saleBill.count({ where: { farmerId } });
        return { count };
    }
    async remove(user, id) {
        await (0, supervisor_permission_util_1.assertSupervisorPermission)(this.prisma, user, 'sales', 'entry');
        const bill = await this.findOneOrThrow(user, id);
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
        return this.prisma.saleBill.delete({
            where: { id: bill.id },
        });
    }
};
exports.SaleBillsService = SaleBillsService;
exports.SaleBillsService = SaleBillsService = __decorate([
    (0, common_1.Injectable)(),
    __param(2, (0, common_1.Optional)()),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        chat_gateway_1.ChatGateway,
        market_rates_service_1.MarketRatesService])
], SaleBillsService);
//# sourceMappingURL=sale-bills.service.js.map