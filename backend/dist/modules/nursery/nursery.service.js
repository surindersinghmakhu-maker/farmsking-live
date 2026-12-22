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
exports.NurseryService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const effective_farmer_util_1 = require("../../common/utils/effective-farmer.util");
let NurseryService = class NurseryService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    num(v, fallback = 0) {
        const n = Number(v);
        return Number.isFinite(n) ? n : fallback;
    }
    async createLinkedSaleBill(tx, ownerId, opts) {
        try {
            const farmer = await tx.user.findUnique({
                where: { id: ownerId },
                select: { name: true, farmName: true },
            });
            const billNo = `NR-SB-${new Date().getFullYear().toString().slice(-2)}-${Math.floor(10000 + Math.random() * 90000)}`;
            const paid = Math.min(opts.totalAmount, Math.max(0, opts.paidAmount));
            const bal = Math.max(0, Math.round((opts.totalAmount - paid) * 100) / 100);
            const bill = await tx.saleBill.create({
                data: {
                    farmerId: ownerId,
                    billNo,
                    farmerName: farmer?.farmName || farmer?.name || 'Nursery Farm',
                    partyId: opts.partyId || null,
                    partyName: opts.partyName?.trim() || 'Cash Buyer',
                    partyMobile: opts.partyMobile || null,
                    partyAddress: opts.partyAddress || null,
                    isCash: !opts.partyId,
                    amountReceivedMode: (opts.paymentMode || 'CASH').toUpperCase(),
                    items: [
                        {
                            cropName: opts.itemName,
                            qty: opts.qty,
                            unit: 'Plants',
                            rate: opts.rate,
                            total: opts.totalAmount,
                        },
                    ],
                    totalItems: 1,
                    totalAmount: new client_1.Prisma.Decimal(opts.totalAmount),
                    amountReceived: new client_1.Prisma.Decimal(paid),
                    thisSaleBalance: new client_1.Prisma.Decimal(bal),
                    previousBalance: new client_1.Prisma.Decimal(0),
                    netReceivable: new client_1.Prisma.Decimal(bal),
                    discountAmount: new client_1.Prisma.Decimal(0),
                    deliveryCharge: new client_1.Prisma.Decimal(0),
                    notes: opts.notes || 'Nursery Sale',
                },
            });
            return bill.id;
        }
        catch {
            return null;
        }
    }
    async getDashboard(user) {
        const ownerId = (0, effective_farmer_util_1.getEffectiveFarmerId)(user);
        const [plots, batches, doses, labourTasks, inventoryItems, stockLossLogs, seedLots, bookings, transactions, farmPlots,] = await Promise.all([
            this.prisma.nurseryPlot.findMany({
                where: { ownerId },
                include: { beds: { orderBy: { bedCode: 'asc' } } },
                orderBy: { createdAt: 'asc' },
            }),
            this.prisma.nurseryBatch.findMany({
                where: { ownerId },
                orderBy: { createdAt: 'desc' },
            }),
            this.prisma.nurseryDoseSchedule.findMany({
                where: { ownerId },
                orderBy: { scheduledDate: 'asc' },
            }),
            this.prisma.nurseryLabourTask.findMany({
                where: { ownerId },
                orderBy: { dueDate: 'asc' },
            }),
            this.prisma.nurseryInventoryItem.findMany({
                where: { ownerId },
                orderBy: { updatedAt: 'desc' },
            }),
            this.prisma.nurseryStockLossLog.findMany({
                where: { ownerId },
                orderBy: { lossDate: 'desc' },
                take: 30,
            }),
            this.prisma.seedProductionLot.findMany({
                where: { ownerId },
                orderBy: { harvestDate: 'desc' },
            }),
            this.prisma.nurseryBookingOrder.findMany({
                where: {
                    OR: [{ nurseryOwnerId: ownerId }, { bookedByUserId: ownerId }],
                },
                orderBy: { createdAt: 'desc' },
            }),
            this.prisma.nurseryTransaction.findMany({
                where: { ownerId },
                orderBy: { txDate: 'desc' },
            }),
            this.prisma.plot.findMany({
                where: { deletedAt: null, farm: { ownerId, deletedAt: null } },
                select: {
                    id: true,
                    name: true,
                    area: true,
                    cropCycles: {
                        where: { deletedAt: null },
                        select: { id: true, cropName: true, variety: true, status: true },
                        orderBy: { createdAt: 'desc' },
                        take: 5,
                    },
                },
                orderBy: { name: 'asc' },
            }),
        ]);
        const allBeds = plots.flatMap((p) => p.beds);
        const totalBeds = allBeds.length;
        const freeBeds = allBeds.filter((b) => b.status === 'FREE').length;
        const activeBeds = totalBeds - freeBeds;
        const totalReadyPlants = inventoryItems.reduce((s, i) => s + i.availableQty, 0);
        const totalDeadPlants = inventoryItems.reduce((s, i) => s + i.deadQty, 0);
        const totalMortalityLoss = inventoryItems.reduce((s, i) => s + this.num(i.totalMortalityLoss), 0);
        const ownSaleProfit = transactions
            .filter((t) => t.flowType === 'OWN_SALE')
            .reduce((s, t) => s + this.num(t.netProfit), 0);
        const tradingProfit = transactions
            .filter((t) => t.flowType === 'DIRECT_TRADE')
            .reduce((s, t) => s + this.num(t.netProfit), 0);
        const commissionEarned = transactions
            .filter((t) => t.flowType === 'COMMISSION_HISSA')
            .reduce((s, t) => s + this.num(t.commissionAmount), 0);
        const seedProfit = transactions
            .filter((t) => t.flowType === 'SEED_SALE')
            .reduce((s, t) => s + this.num(t.netProfit), 0);
        const totalBatchCosts = batches.reduce((s, b) => s +
            this.num(b.seedCost) +
            this.num(b.graftingCost) +
            this.num(b.bedOtherCost) +
            this.num(b.labourCost), 0);
        const grossProfit = ownSaleProfit + tradingProfit + commissionEarned + seedProfit;
        const netProfit = Math.round((grossProfit - totalMortalityLoss) * 100) / 100;
        return {
            summary: {
                totalPlots: plots.length,
                totalBeds,
                freeBeds,
                activeBeds,
                totalReadyPlants,
                totalDeadPlants,
                totalMortalityLoss: Math.round(totalMortalityLoss * 100) / 100,
                ownSaleProfit: Math.round(ownSaleProfit * 100) / 100,
                tradingProfit: Math.round(tradingProfit * 100) / 100,
                commissionEarned: Math.round(commissionEarned * 100) / 100,
                seedProfit: Math.round(seedProfit * 100) / 100,
                totalBatchCosts: Math.round(totalBatchCosts * 100) / 100,
                netProfit,
                pendingDoses: doses.filter((d) => d.status === 'PENDING').length,
                pendingLabourTasks: labourTasks.filter((t) => t.status === 'PENDING').length,
                pendingBookings: bookings.filter((b) => b.status === 'PENDING' || b.status === 'CONFIRMED' || b.status === 'READY').length,
            },
            plots,
            batches,
            doses,
            labourTasks,
            inventoryItems,
            stockLossLogs,
            seedLots,
            bookings,
            transactions,
            farmPlots,
        };
    }
    async createPlot(user, dto) {
        if (!dto.name?.trim())
            throw new common_1.BadRequestException('Plot name is required');
        const bedCount = Math.max(0, Math.min(100, Number(dto.bedCount || 0)));
        return this.prisma.$transaction(async (tx) => {
            const plot = await tx.nurseryPlot.create({
                data: {
                    ownerId: user.id,
                    name: dto.name.trim(),
                    totalArea: dto.totalArea ? Number(dto.totalArea) : null,
                    areaUnit: dto.areaUnit || 'SQFT',
                    plotType: dto.plotType || 'SHADE_NET',
                    location: dto.location?.trim() || null,
                },
            });
            if (bedCount > 0) {
                const bedsData = Array.from({ length: bedCount }, (_, i) => ({
                    ownerId: user.id,
                    plotId: plot.id,
                    bedCode: `B-${String(i + 1).padStart(2, '0')}`,
                    dimensions: dto.bedDimensions?.trim() || null,
                    capacityQty: dto.bedCapacity ? Number(dto.bedCapacity) : null,
                    status: 'FREE',
                }));
                await tx.nurseryBed.createMany({ data: bedsData });
            }
            return tx.nurseryPlot.findUnique({
                where: { id: plot.id },
                include: { beds: { orderBy: { bedCode: 'asc' } } },
            });
        });
    }
    async createBed(user, dto) {
        const plot = await this.prisma.nurseryPlot.findFirst({ where: { id: dto.plotId, ownerId: user.id } });
        if (!plot)
            throw new common_1.NotFoundException('Nursery plot not found');
        return this.prisma.nurseryBed.create({
            data: {
                ownerId: user.id,
                plotId: plot.id,
                bedCode: dto.bedCode.trim(),
                dimensions: dto.dimensions?.trim() || null,
                capacityQty: dto.capacityQty ? Number(dto.capacityQty) : null,
                status: 'FREE',
            },
        });
    }
    async startBatch(user, dto) {
        if (!dto.cropName?.trim())
            throw new common_1.BadRequestException('Crop name is required');
        const plantedQty = Math.max(1, Math.round(Number(dto.plantedQty || 0)));
        return this.prisma.$transaction(async (tx) => {
            let seedCost = this.num(dto.seedCost);
            if (dto.seedLotId) {
                const lot = await tx.seedProductionLot.findFirst({ where: { id: dto.seedLotId, ownerId: user.id } });
                if (!lot)
                    throw new common_1.NotFoundException('Seed lot not found');
                const useQty = Math.max(0, this.num(dto.useOwnSeedQty));
                if (useQty > lot.availableQty) {
                    throw new common_1.BadRequestException(`Insufficient seed stock (${lot.availableQty} ${lot.unitLabel} available)`);
                }
                if (useQty > 0) {
                    await tx.seedProductionLot.update({
                        where: { id: lot.id },
                        data: {
                            availableQty: { decrement: useQty },
                            usedInNurseryQty: { increment: useQty },
                        },
                    });
                    if (seedCost <= 0) {
                        seedCost = Math.round(useQty * this.num(lot.costPerUnit) * 100) / 100;
                    }
                }
            }
            const batch = await tx.nurseryBatch.create({
                data: {
                    ownerId: user.id,
                    plotId: dto.plotId,
                    bedId: dto.bedId || null,
                    sourceType: dto.sourceType || 'SEED_PANEERI',
                    cropName: dto.cropName.trim(),
                    variety: dto.variety?.trim() || null,
                    seedSupplierPartyId: dto.seedSupplierPartyId || null,
                    seedLotId: dto.seedLotId || null,
                    seedLotNo: dto.seedLotNo?.trim() || null,
                    seedCost: new client_1.Prisma.Decimal(seedCost),
                    bedOtherCost: new client_1.Prisma.Decimal(this.num(dto.bedOtherCost)),
                    plantedDate: dto.plantedDate ? new Date(dto.plantedDate) : new Date(),
                    expectedGermDays: Math.max(1, Number(dto.expectedGermDays || 10)),
                    plantedQty,
                    status: 'GROWING',
                    notes: dto.notes?.trim() || null,
                },
            });
            if (dto.bedId) {
                await tx.nurseryBed.update({
                    where: { id: dto.bedId },
                    data: { status: 'GROWING' },
                });
            }
            if (dto.seedSupplierPartyId && seedCost > 0 && dto.isCreditPurchase !== false) {
                await tx.partyLedgerEntry.create({
                    data: {
                        partyId: dto.seedSupplierPartyId,
                        type: client_1.PartyLedgerEntryType.EXPENSE_CREDIT,
                        amount: new client_1.Prisma.Decimal(seedCost),
                        reason: `Nursery Seed/Rootstock (${dto.cropName.trim()})`,
                    },
                });
            }
            return batch;
        });
    }
    async updateBatchGermination(user, batchId, dto) {
        const batch = await this.prisma.nurseryBatch.findFirst({ where: { id: batchId, ownerId: user.id } });
        if (!batch)
            throw new common_1.NotFoundException('Nursery batch not found');
        const nextStatus = dto.markReady ? 'READY' : batch.status;
        return this.prisma.$transaction(async (tx) => {
            const updated = await tx.nurseryBatch.update({
                where: { id: batchId },
                data: {
                    germinatedQty: Math.max(0, Math.round(Number(dto.germinatedQty || 0))),
                    damagedQty: Math.max(0, Math.round(Number(dto.damagedQty || 0))),
                    actualGermDate: dto.actualGermDate ? new Date(dto.actualGermDate) : new Date(),
                    status: nextStatus,
                },
            });
            if (batch.bedId && dto.markReady) {
                await tx.nurseryBed.update({ where: { id: batch.bedId }, data: { status: 'READY' } });
            }
            return updated;
        });
    }
    async logBatchGrafting(user, batchId, dto) {
        const batch = await this.prisma.nurseryBatch.findFirst({ where: { id: batchId, ownerId: user.id } });
        if (!batch)
            throw new common_1.NotFoundException('Nursery batch not found');
        const graftCost = this.num(dto.graftingCost);
        return this.prisma.$transaction(async (tx) => {
            let labourAdd = 0;
            if (dto.workerId && graftCost > 0) {
                const worker = await tx.labourWorker.findFirst({ where: { id: dto.workerId, farmerId: user.id } });
                if (worker) {
                    await tx.labourWorkEntry.create({
                        data: {
                            farmerId: user.id,
                            workerId: worker.id,
                            workDate: dto.graftingDate ? new Date(dto.graftingDate) : new Date(),
                            workType: `Grafting (${dto.graftedVariety})`,
                            unit: 'PER_GRAFT',
                            quantity: Math.max(1, Number(dto.graftedQty || 1)),
                            rate: new client_1.Prisma.Decimal(graftCost / Math.max(1, Number(dto.graftedQty || 1))),
                            totalAmount: new client_1.Prisma.Decimal(graftCost),
                            recordedById: user.id,
                            notes: `Nursery Batch: ${batch.cropName}`,
                        },
                    });
                    labourAdd = graftCost;
                }
            }
            return tx.nurseryBatch.update({
                where: { id: batchId },
                data: {
                    isGrafted: true,
                    graftedVariety: dto.graftedVariety.trim(),
                    graftingDate: dto.graftingDate ? new Date(dto.graftingDate) : new Date(),
                    graftedQty: Math.max(0, Math.round(Number(dto.graftedQty || 0))),
                    graftingFailedQty: Math.max(0, Math.round(Number(dto.graftingFailedQty || 0))),
                    graftingCost: labourAdd > 0 ? batch.graftingCost : new client_1.Prisma.Decimal(this.num(batch.graftingCost) + graftCost),
                    labourCost: new client_1.Prisma.Decimal(this.num(batch.labourCost) + labourAdd),
                },
            });
        });
    }
    async completeBatch(user, batchId, dto) {
        const ownerId = (0, effective_farmer_util_1.getEffectiveFarmerId)(user);
        const batch = await this.prisma.nurseryBatch.findFirst({ where: { id: batchId, ownerId } });
        if (!batch)
            throw new common_1.NotFoundException('Nursery batch not found');
        const sellQty = Math.max(0, Math.round(Number(dto.sellNowQty || 0)));
        const stockQty = Math.max(0, Math.round(Number(dto.moveToStockQty || 0)));
        const totalOut = sellQty + stockQty;
        const shiftingCost = Math.max(0, this.num(dto.shiftingCost));
        const totalCost = this.num(batch.seedCost) +
            this.num(batch.graftingCost) +
            this.num(batch.bedOtherCost) +
            this.num(batch.labourCost) +
            shiftingCost;
        const survivingBase = Math.max(1, totalOut ||
            (batch.isGrafted
                ? Math.max(1, batch.graftedQty - batch.graftingFailedQty)
                : Math.max(1, (batch.germinatedQty || batch.plantedQty) - batch.damagedQty)));
        const unitCost = Math.round((totalCost / survivingBase) * 100) / 100;
        return this.prisma.$transaction(async (tx) => {
            let saleTotal = 0;
            if (sellQty > 0) {
                const rate = this.num(dto.sellRate);
                saleTotal = Math.round(sellQty * rate * 100) / 100;
                const costForSold = Math.round(sellQty * unitCost * 100) / 100;
                const profit = Math.round((saleTotal - costForSold) * 100) / 100;
                await tx.nurseryTransaction.create({
                    data: {
                        ownerId: user.id,
                        flowType: 'OWN_SALE',
                        buyerPartyId: dto.buyerPartyId || null,
                        buyerName: dto.buyerName?.trim() || 'Direct Buyer',
                        batchId: batch.id,
                        itemName: `${batch.cropName}${batch.graftedVariety ? ` (${batch.graftedVariety})` : batch.variety ? ` (${batch.variety})` : ''}`,
                        qty: sellQty,
                        buyRate: new client_1.Prisma.Decimal(unitCost),
                        sellRate: new client_1.Prisma.Decimal(rate),
                        totalAmount: new client_1.Prisma.Decimal(saleTotal),
                        netProfit: new client_1.Prisma.Decimal(profit),
                        paymentMode: dto.paymentMode || 'CASH',
                        paidAmount: new client_1.Prisma.Decimal(this.num(dto.paidAmount, saleTotal)),
                        notes: dto.notes?.trim() || 'Direct sale on bed completion',
                    },
                });
                if (dto.buyerPartyId && saleTotal > 0) {
                    await tx.partyLedgerEntry.create({
                        data: {
                            partyId: dto.buyerPartyId,
                            type: client_1.PartyLedgerEntryType.SALE_CREDIT,
                            amount: new client_1.Prisma.Decimal(saleTotal),
                            reason: `Nursery Plants: ${batch.cropName} (${sellQty} pcs)`,
                        },
                    });
                    const paid = this.num(dto.paidAmount);
                    if (paid > 0) {
                        await tx.partyLedgerEntry.create({
                            data: {
                                partyId: dto.buyerPartyId,
                                type: client_1.PartyLedgerEntryType.SALE_PAYMENT,
                                amount: new client_1.Prisma.Decimal(paid),
                                reason: `Payment received for ${batch.cropName}`,
                            },
                        });
                    }
                }
            }
            if (stockQty > 0) {
                const displayName = batch.cropName;
                const varietyName = batch.graftedVariety || batch.variety || null;
                const existingItem = await tx.nurseryInventoryItem.findFirst({
                    where: {
                        ownerId: user.id,
                        plantName: displayName,
                        variety: varietyName,
                        isGrafted: batch.isGrafted,
                    },
                });
                if (existingItem) {
                    const oldVal = existingItem.availableQty * this.num(existingItem.avgCostPerPlant);
                    const newVal = stockQty * unitCost;
                    const newAvail = existingItem.availableQty + stockQty;
                    const blendedCost = newAvail > 0 ? Math.round(((oldVal + newVal) / newAvail) * 100) / 100 : unitCost;
                    await tx.nurseryInventoryItem.update({
                        where: { id: existingItem.id },
                        data: {
                            totalAddedQty: { increment: stockQty },
                            availableQty: { increment: stockQty },
                            avgCostPerPlant: new client_1.Prisma.Decimal(blendedCost),
                            ...(dto.locationTag?.trim() ? { locationTag: dto.locationTag.trim() } : {}),
                            ...(dto.sellingPricePerPlant ? { sellingPricePerPlant: new client_1.Prisma.Decimal(this.num(dto.sellingPricePerPlant)) } : {}),
                        },
                    });
                }
                else {
                    await tx.nurseryInventoryItem.create({
                        data: {
                            ownerId,
                            batchId: batch.id,
                            plantName: displayName,
                            variety: varietyName,
                            plantType: dto.plantType || (batch.isGrafted ? 'GRAFTED' : 'PANEERI'),
                            isGrafted: batch.isGrafted,
                            totalAddedQty: stockQty,
                            availableQty: stockQty,
                            avgCostPerPlant: new client_1.Prisma.Decimal(unitCost),
                            sellingPricePerPlant: new client_1.Prisma.Decimal(this.num(dto.sellingPricePerPlant, unitCost * 1.4)),
                            locationTag: dto.locationTag?.trim() || null,
                        },
                    });
                }
            }
            const updatedBatch = await tx.nurseryBatch.update({
                where: { id: batch.id },
                data: {
                    soldQty: { increment: sellQty },
                    keptInStockQty: { increment: stockQty },
                    revenueEarned: { increment: new client_1.Prisma.Decimal(saleTotal) },
                    status: 'COMPLETED',
                },
            });
            if (batch.bedId) {
                await tx.nurseryBed.update({
                    where: { id: batch.bedId },
                    data: { status: 'FREE' },
                });
            }
            return updatedBatch;
        });
    }
    async createDoseSchedule(user, dto) {
        return this.prisma.nurseryDoseSchedule.create({
            data: {
                ownerId: user.id,
                plotId: dto.plotId || null,
                bedId: dto.bedId || null,
                batchId: dto.batchId || null,
                title: dto.title.trim(),
                category: dto.category || 'DRENCHING',
                productName: dto.productName?.trim() || null,
                dosePerLitre: dto.dosePerLitre?.trim() || null,
                scheduledDate: new Date(dto.scheduledDate),
                notes: dto.notes?.trim() || null,
            },
        });
    }
    async updateDoseStatus(user, id, status) {
        const dose = await this.prisma.nurseryDoseSchedule.findFirst({ where: { id, ownerId: user.id } });
        if (!dose)
            throw new common_1.NotFoundException('Dose schedule not found');
        return this.prisma.nurseryDoseSchedule.update({
            where: { id },
            data: {
                status,
                completedAt: status === 'DONE' ? new Date() : null,
            },
        });
    }
    async createLabourTask(user, dto) {
        const worker = await this.prisma.labourWorker.findFirst({ where: { id: dto.workerId, farmerId: user.id, deletedAt: null } });
        if (!worker)
            throw new common_1.NotFoundException('Worker not found in your Labour list');
        return this.prisma.nurseryLabourTask.create({
            data: {
                ownerId: user.id,
                workerId: worker.id,
                workerName: worker.name,
                plotId: dto.plotId || null,
                bedId: dto.bedId || null,
                batchId: dto.batchId || null,
                title: dto.title.trim(),
                taskType: dto.taskType || 'BED_WORK',
                dueDate: new Date(dto.dueDate),
                wageAmount: new client_1.Prisma.Decimal(this.num(dto.wageAmount)),
                wageMode: dto.wageMode || 'DAILY',
                notes: dto.notes?.trim() || null,
            },
        });
    }
    async completeLabourTask(user, taskId) {
        const task = await this.prisma.nurseryLabourTask.findFirst({ where: { id: taskId, ownerId: user.id } });
        if (!task)
            throw new common_1.NotFoundException('Task not found');
        if (task.status === 'COMPLETED')
            return task;
        return this.prisma.$transaction(async (tx) => {
            const wage = this.num(task.wageAmount);
            let workEntryId = null;
            if (wage > 0) {
                const entry = await tx.labourWorkEntry.create({
                    data: {
                        farmerId: user.id,
                        workerId: task.workerId,
                        workDate: new Date(),
                        workType: `Nursery: ${task.title}`,
                        unit: task.wageMode || 'DAILY',
                        quantity: 1,
                        rate: new client_1.Prisma.Decimal(wage),
                        totalAmount: new client_1.Prisma.Decimal(wage),
                        recordedById: user.id,
                        notes: task.notes || 'Auto-logged from Nursery Labour Task',
                    },
                });
                workEntryId = entry.id;
            }
            if (task.batchId && wage > 0) {
                await tx.nurseryBatch.update({
                    where: { id: task.batchId },
                    data: { labourCost: { increment: new client_1.Prisma.Decimal(wage) } },
                });
            }
            return tx.nurseryLabourTask.update({
                where: { id: task.id },
                data: {
                    status: 'COMPLETED',
                    completedAt: new Date(),
                    labourWorkEntryId: workEntryId,
                },
            });
        });
    }
    async logStockLoss(user, itemId, dto) {
        const item = await this.prisma.nurseryInventoryItem.findFirst({ where: { id: itemId, ownerId: user.id } });
        if (!item)
            throw new common_1.NotFoundException('Stock item not found');
        const qty = Math.max(1, Math.round(Number(dto.qty || 0)));
        if (qty > item.availableQty)
            throw new common_1.BadRequestException(`Only ${item.availableQty} plants available in stock`);
        const lossValue = Math.round(qty * this.num(item.avgCostPerPlant) * 100) / 100;
        return this.prisma.$transaction(async (tx) => {
            await tx.nurseryStockLossLog.create({
                data: {
                    ownerId: user.id,
                    inventoryItemId: item.id,
                    qty,
                    lossValue: new client_1.Prisma.Decimal(lossValue),
                    reason: dto.reason.trim() || 'Mortality / Damage',
                    notes: dto.notes?.trim() || null,
                },
            });
            return tx.nurseryInventoryItem.update({
                where: { id: item.id },
                data: {
                    availableQty: { decrement: qty },
                    deadQty: { increment: qty },
                    totalMortalityLoss: { increment: new client_1.Prisma.Decimal(lossValue) },
                },
            });
        });
    }
    async createSeedLot(user, dto) {
        const unitLabel = dto.unitLabel === 'PACKET' ? 'PACKET' : 'KG';
        const avail = unitLabel === 'PACKET' ? Math.max(1, Number(dto.totalPackets || 0)) : Math.max(0.1, Number(dto.cleanWeightKg || 0));
        const prodCost = this.num(dto.productionCost);
        const costPerUnit = Math.round((prodCost / avail) * 100) / 100;
        return this.prisma.seedProductionLot.create({
            data: {
                ownerId: user.id,
                plotId: dto.plotId || null,
                cropName: dto.cropName.trim(),
                variety: dto.variety?.trim() || null,
                lotNumber: dto.lotNumber?.trim() || `LOT-${Date.now().toString().slice(-5)}`,
                harvestDate: dto.harvestDate ? new Date(dto.harvestDate) : new Date(),
                rawWeightKg: this.num(dto.rawWeightKg),
                cleanWeightKg: this.num(dto.cleanWeightKg),
                packetSizeGrams: dto.packetSizeGrams ? this.num(dto.packetSizeGrams) : null,
                totalPackets: dto.totalPackets ? Math.round(dto.totalPackets) : null,
                availableQty: avail,
                unitLabel,
                productionCost: new client_1.Prisma.Decimal(prodCost),
                costPerUnit: new client_1.Prisma.Decimal(costPerUnit),
                sellingPricePerUnit: new client_1.Prisma.Decimal(this.num(dto.sellingPricePerUnit)),
                germinationPct: dto.germinationPct ? this.num(dto.germinationPct) : null,
                notes: dto.notes?.trim() || null,
            },
        });
    }
    async recordTransaction(user, dto) {
        const ownerId = (0, effective_farmer_util_1.getEffectiveFarmerId)(user);
        const qty = Math.max(0.01, this.num(dto.qty));
        const buyRate = this.num(dto.buyRate);
        const sellRate = this.num(dto.sellRate);
        const transport = this.num(dto.transportCost);
        return this.prisma.$transaction(async (tx) => {
            let totalAmount = 0;
            let netProfit = 0;
            let commissionAmount = 0;
            let effectiveBuyRate = buyRate;
            if (dto.flowType === 'OWN_SALE') {
                if (dto.inventoryItemId) {
                    const item = await tx.nurseryInventoryItem.findFirst({ where: { id: dto.inventoryItemId, ownerId: user.id } });
                    if (!item)
                        throw new common_1.NotFoundException('Stock item not found');
                    if (qty > item.availableQty)
                        throw new common_1.BadRequestException(`Only ${item.availableQty} available in stock`);
                    effectiveBuyRate = this.num(item.avgCostPerPlant);
                    totalAmount = Math.round(qty * sellRate * 100) / 100;
                    netProfit = Math.round((totalAmount - qty * effectiveBuyRate - transport) * 100) / 100;
                    await tx.nurseryInventoryItem.update({
                        where: { id: item.id },
                        data: {
                            availableQty: { decrement: Math.round(qty) },
                            soldQty: { increment: Math.round(qty) },
                            totalRevenue: { increment: new client_1.Prisma.Decimal(totalAmount) },
                        },
                    });
                }
                else {
                    totalAmount = Math.round(qty * sellRate * 100) / 100;
                    netProfit = Math.round((totalAmount - qty * effectiveBuyRate - transport) * 100) / 100;
                }
            }
            else if (dto.flowType === 'STOCK_PURCHASE') {
                totalAmount = Math.round(qty * buyRate * 100) / 100;
                const existing = await tx.nurseryInventoryItem.findFirst({
                    where: { ownerId: user.id, plantName: dto.itemName.trim(), variety: dto.variety?.trim() || null },
                });
                if (existing) {
                    const oldVal = existing.availableQty * this.num(existing.avgCostPerPlant);
                    const newQty = existing.availableQty + Math.round(qty);
                    const blended = newQty > 0 ? Math.round(((oldVal + totalAmount) / newQty) * 100) / 100 : buyRate;
                    await tx.nurseryInventoryItem.update({
                        where: { id: existing.id },
                        data: {
                            totalAddedQty: { increment: Math.round(qty) },
                            availableQty: { increment: Math.round(qty) },
                            avgCostPerPlant: new client_1.Prisma.Decimal(blended),
                            ...(dto.locationTag?.trim() ? { locationTag: dto.locationTag.trim() } : {}),
                            ...(sellRate > 0 ? { sellingPricePerPlant: new client_1.Prisma.Decimal(sellRate) } : {}),
                        },
                    });
                }
                else {
                    await tx.nurseryInventoryItem.create({
                        data: {
                            ownerId,
                            plantName: dto.itemName.trim(),
                            variety: dto.variety?.trim() || null,
                            plantType: dto.plantType || 'SAPLING',
                            totalAddedQty: Math.round(qty),
                            availableQty: Math.round(qty),
                            avgCostPerPlant: new client_1.Prisma.Decimal(buyRate),
                            sellingPricePerPlant: new client_1.Prisma.Decimal(sellRate > 0 ? sellRate : buyRate * 1.3),
                            locationTag: dto.locationTag?.trim() || null,
                        },
                    });
                }
            }
            else if (dto.flowType === 'DIRECT_TRADE') {
                totalAmount = Math.round(qty * sellRate * 100) / 100;
                const purchaseTotal = Math.round(qty * buyRate * 100) / 100;
                netProfit = Math.round((totalAmount - purchaseTotal - transport) * 100) / 100;
                if (dto.supplierPartyId && purchaseTotal > 0) {
                    await tx.partyLedgerEntry.create({
                        data: {
                            partyId: dto.supplierPartyId,
                            type: client_1.PartyLedgerEntryType.EXPENSE_CREDIT,
                            amount: new client_1.Prisma.Decimal(purchaseTotal),
                            reason: `Direct Trade Purchase: ${dto.itemName} (${qty})`,
                        },
                    });
                }
            }
            else if (dto.flowType === 'COMMISSION_HISSA') {
                const saleTotal = Math.round(qty * sellRate * 100) / 100;
                const cRate = this.num(dto.commissionRate);
                if (dto.commissionType === 'PERCENT') {
                    commissionAmount = Math.round((saleTotal * cRate) / 100 * 100) / 100;
                }
                else if (dto.commissionType === 'PER_PLANT') {
                    commissionAmount = Math.round(qty * cRate * 100) / 100;
                }
                else {
                    commissionAmount = cRate;
                }
                totalAmount = saleTotal;
                netProfit = commissionAmount;
                if (dto.supplierPartyId && commissionAmount > 0) {
                    await tx.partyLedgerEntry.create({
                        data: {
                            partyId: dto.supplierPartyId,
                            type: client_1.PartyLedgerEntryType.SALE_CREDIT,
                            amount: new client_1.Prisma.Decimal(commissionAmount),
                            reason: `Nursery Hissa/Commission: ${dto.itemName} (${qty})`,
                        },
                    });
                }
            }
            else if (dto.flowType === 'SEED_SALE') {
                if (!dto.seedLotId)
                    throw new common_1.BadRequestException('Seed lot is required');
                const lot = await tx.seedProductionLot.findFirst({ where: { id: dto.seedLotId, ownerId: user.id } });
                if (!lot)
                    throw new common_1.NotFoundException('Seed lot not found');
                if (qty > lot.availableQty)
                    throw new common_1.BadRequestException(`Only ${lot.availableQty} ${lot.unitLabel} available`);
                effectiveBuyRate = this.num(lot.costPerUnit);
                totalAmount = Math.round(qty * sellRate * 100) / 100;
                netProfit = Math.round((totalAmount - qty * effectiveBuyRate - transport) * 100) / 100;
                await tx.seedProductionLot.update({
                    where: { id: lot.id },
                    data: {
                        availableQty: { decrement: qty },
                        soldQty: { increment: qty },
                    },
                });
            }
            if (dto.flowType === 'STOCK_PURCHASE' && dto.supplierPartyId && totalAmount > 0) {
                await tx.partyLedgerEntry.create({
                    data: {
                        partyId: dto.supplierPartyId,
                        type: client_1.PartyLedgerEntryType.EXPENSE_CREDIT,
                        amount: new client_1.Prisma.Decimal(totalAmount),
                        reason: `Stock Purchase: ${dto.itemName} (${qty})`,
                    },
                });
                const paid = this.num(dto.paidAmount);
                if (paid > 0) {
                    await tx.partyLedgerEntry.create({
                        data: {
                            partyId: dto.supplierPartyId,
                            type: client_1.PartyLedgerEntryType.EXPENSE_PAYMENT,
                            amount: new client_1.Prisma.Decimal(paid),
                            reason: `Paid for ${dto.itemName}`,
                        },
                    });
                }
            }
            let saleBillId = null;
            if ((dto.flowType === 'OWN_SALE' || dto.flowType === 'DIRECT_TRADE' || dto.flowType === 'SEED_SALE') &&
                totalAmount > 0) {
                const cRate = this.num(dto.commissionRate);
                if (dto.agentPartyId && cRate > 0) {
                    commissionAmount =
                        dto.commissionType === 'PER_PLANT'
                            ? Math.round(qty * cRate * 100) / 100
                            : Math.round(((totalAmount * cRate) / 100) * 100) / 100;
                    netProfit = Math.round((netProfit - commissionAmount) * 100) / 100;
                    await tx.partyLedgerEntry.create({
                        data: {
                            partyId: dto.agentPartyId,
                            type: client_1.PartyLedgerEntryType.EXPENSE_CREDIT,
                            amount: new client_1.Prisma.Decimal(commissionAmount),
                            reason: `Agent Commission (${cRate}%): ${dto.itemName} (${qty})`,
                        },
                    });
                }
                const paid = this.num(dto.paidAmount, totalAmount);
                saleBillId = await this.createLinkedSaleBill(tx, ownerId, {
                    partyId: dto.buyerPartyId || null,
                    partyName: dto.buyerName || 'Cash Buyer',
                    itemName: dto.itemName,
                    qty,
                    rate: sellRate,
                    totalAmount,
                    paidAmount: paid,
                    paymentMode: dto.paymentMode,
                    notes: dto.notes,
                });
                if (dto.buyerPartyId) {
                    await tx.partyLedgerEntry.create({
                        data: {
                            partyId: dto.buyerPartyId,
                            type: client_1.PartyLedgerEntryType.SALE_CREDIT,
                            amount: new client_1.Prisma.Decimal(totalAmount),
                            saleBillId,
                            reason: `${dto.flowType.replace('_', ' ')}: ${dto.itemName} (${qty})`,
                        },
                    });
                    if (paid > 0) {
                        await tx.partyLedgerEntry.create({
                            data: {
                                partyId: dto.buyerPartyId,
                                type: client_1.PartyLedgerEntryType.SALE_PAYMENT,
                                amount: new client_1.Prisma.Decimal(paid),
                                saleBillId,
                                reason: `Received for ${dto.itemName}`,
                            },
                        });
                    }
                }
            }
            return tx.nurseryTransaction.create({
                data: {
                    ownerId,
                    flowType: dto.flowType,
                    supplierPartyId: dto.supplierPartyId || null,
                    supplierName: dto.supplierName?.trim() || null,
                    buyerPartyId: dto.buyerPartyId || null,
                    buyerName: dto.buyerName?.trim() || null,
                    agentPartyId: dto.agentPartyId || null,
                    agentName: dto.agentName?.trim() || null,
                    saleBillId,
                    inventoryItemId: dto.inventoryItemId || null,
                    seedLotId: dto.seedLotId || null,
                    itemName: dto.itemName.trim(),
                    qty,
                    buyRate: new client_1.Prisma.Decimal(effectiveBuyRate),
                    sellRate: new client_1.Prisma.Decimal(sellRate),
                    transportCost: new client_1.Prisma.Decimal(transport),
                    commissionType: dto.commissionType || null,
                    commissionRate: new client_1.Prisma.Decimal(this.num(dto.commissionRate)),
                    commissionAmount: new client_1.Prisma.Decimal(commissionAmount),
                    totalAmount: new client_1.Prisma.Decimal(totalAmount),
                    netProfit: new client_1.Prisma.Decimal(netProfit),
                    paymentMode: dto.paymentMode || 'CASH',
                    paidAmount: new client_1.Prisma.Decimal(this.num(dto.paidAmount, totalAmount)),
                    txDate: dto.txDate ? new Date(dto.txDate) : new Date(),
                    notes: dto.notes?.trim() || null,
                },
            });
        });
    }
    async lookupKingIdUser(query) {
        const clean = (query || '').trim();
        if (!clean)
            return null;
        const digits = clean.replace(/\D/g, '').slice(-10);
        return this.prisma.user.findFirst({
            where: {
                deletedAt: null,
                OR: [
                    { kingId: { equals: clean, mode: 'insensitive' } },
                    ...(digits.length === 10
                        ? [{ mobile: digits }, { mobile: `+91${digits}` }, { mobile: clean }]
                        : [{ mobile: clean }]),
                ],
            },
            select: { id: true, name: true, kingId: true, mobile: true, village: true, district: true },
        });
    }
    async createBookingOrder(user, dto) {
        let resolvedNurseryOwnerId = dto.nurseryOwnerId;
        if (!resolvedNurseryOwnerId && dto.nurseryKingIdOrMobile?.trim()) {
            const q = dto.nurseryKingIdOrMobile.trim();
            const digits = q.replace(/\D/g, '').slice(-10);
            const targetNursery = await this.prisma.user.findFirst({
                where: {
                    deletedAt: null,
                    OR: [
                        { kingId: { equals: q, mode: 'insensitive' } },
                        ...(digits.length === 10
                            ? [{ mobile: digits }, { mobile: `+91${digits}` }, { mobile: { endsWith: digits } }]
                            : []),
                    ],
                },
                select: { id: true },
            });
            if (!targetNursery) {
                throw new common_1.NotFoundException('Nursery Owner not found for the given King ID or mobile.');
            }
            resolvedNurseryOwnerId = targetNursery.id;
        }
        const orderStatus = dto.status === 'ENQUIRY' ? 'ENQUIRY' : 'CONFIRMED';
        const qty = Math.max(1, Math.round(Number(dto.qty || 0)));
        const rate = this.num(dto.ratePerPlant);
        const discount = this.num(dto.discountAmount);
        const totalAmount = Math.max(0, Math.round((qty * rate - discount) * 100) / 100);
        const advancePaid = orderStatus === 'ENQUIRY' ? 0 : Math.min(totalAmount, Math.max(0, this.num(dto.advancePaid)));
        const balanceDue = Math.round((totalAmount - advancePaid) * 100) / 100;
        const commType = dto.commissionType || 'NONE';
        const commRate = this.num(dto.commissionRate);
        const isThirdParty = Boolean(dto.isThirdPartyOrder);
        const supplierRate = this.num(dto.supplierRate);
        let commissionAmount = 0;
        if (isThirdParty) {
            commissionAmount = Math.max(0, Math.round((totalAmount - qty * supplierRate) * 100) / 100);
        }
        else if (commType === 'PERCENT') {
            commissionAmount = Math.round(((totalAmount * commRate) / 100) * 100) / 100;
        }
        else if (commType === 'PER_PLANT') {
            commissionAmount = Math.round(qty * commRate * 100) / 100;
        }
        const bookingCode = `${orderStatus === 'ENQUIRY' ? 'NQ' : 'NR'}-${new Date().getFullYear().toString().slice(-2)}-${Math.floor(1000 + Math.random() * 9000)}`;
        return this.prisma.$transaction(async (tx) => {
            if (orderStatus !== 'ENQUIRY' && !isThirdParty && dto.inventoryItemId) {
                const item = await tx.nurseryInventoryItem.findUnique({ where: { id: dto.inventoryItemId } });
                if (item && item.availableQty >= qty) {
                    await tx.nurseryInventoryItem.update({
                        where: { id: item.id },
                        data: { reservedQty: { increment: qty } },
                    });
                }
            }
            else if (orderStatus !== 'ENQUIRY' && !isThirdParty && dto.batchId) {
                await tx.nurseryBatch.update({
                    where: { id: dto.batchId },
                    data: { reservedQty: { increment: qty } },
                });
            }
            return tx.nurseryBookingOrder.create({
                data: {
                    bookingCode,
                    nurseryOwnerId: resolvedNurseryOwnerId || (0, effective_farmer_util_1.getEffectiveFarmerId)(user),
                    bookedByUserId: user.id,
                    bookedByKingId: user.kingId || null,
                    bookedByName: user.name,
                    isOnBehalf: Boolean(dto.isOnBehalf),
                    buyerName: dto.buyerName.trim(),
                    buyerMobile: dto.buyerMobile?.trim() || null,
                    buyerKingId: dto.buyerKingId?.trim() || null,
                    buyerVillage: dto.buyerVillage?.trim() || null,
                    buyerPartyId: dto.buyerPartyId || null,
                    commissionPartyId: dto.commissionPartyId || null,
                    isThirdPartyOrder: isThirdParty,
                    supplierPartyId: dto.supplierPartyId || null,
                    supplierName: dto.supplierName?.trim() || null,
                    supplierRate: new client_1.Prisma.Decimal(supplierRate),
                    inventoryItemId: dto.inventoryItemId || null,
                    batchId: dto.batchId || null,
                    plantName: dto.plantName.trim(),
                    variety: dto.variety?.trim() || null,
                    qty,
                    ratePerPlant: new client_1.Prisma.Decimal(rate),
                    discountAmount: new client_1.Prisma.Decimal(discount),
                    totalAmount: new client_1.Prisma.Decimal(totalAmount),
                    advancePaid: new client_1.Prisma.Decimal(advancePaid),
                    balanceDue: new client_1.Prisma.Decimal(balanceDue),
                    paymentMode: dto.paymentMode || 'CASH',
                    commissionType: commType,
                    commissionRate: new client_1.Prisma.Decimal(commRate),
                    commissionAmount: new client_1.Prisma.Decimal(commissionAmount),
                    expectedDeliveryDate: dto.expectedDeliveryDate ? new Date(dto.expectedDeliveryDate) : null,
                    status: orderStatus,
                    notes: dto.notes?.trim() || null,
                },
            });
        });
    }
    async completeBookingOrder(user, bookingId, dto) {
        const ownerId = (0, effective_farmer_util_1.getEffectiveFarmerId)(user);
        const order = await this.prisma.nurseryBookingOrder.findFirst({
            where: { id: bookingId, nurseryOwnerId: ownerId },
        });
        if (!order)
            throw new common_1.NotFoundException('Booking order not found');
        if (order.status === 'COMPLETED')
            return order;
        const finalQty = dto.deliveredQty !== undefined ? Math.max(1, Math.round(Number(dto.deliveredQty))) : order.qty;
        const finalRate = dto.ratePerPlant !== undefined ? this.num(dto.ratePerPlant) : this.num(order.ratePerPlant);
        const finalDiscount = dto.discountAmount !== undefined ? this.num(dto.discountAmount) : this.num(order.discountAmount);
        const finalTotal = Math.max(0, Math.round((finalQty * finalRate - finalDiscount) * 100) / 100);
        let finalCommAmt = this.num(order.commissionAmount);
        if (order.isThirdPartyOrder) {
            finalCommAmt = Math.max(0, Math.round((finalTotal - finalQty * this.num(order.supplierRate)) * 100) / 100);
        }
        else if (order.commissionType === 'PERCENT') {
            finalCommAmt = Math.round(((finalTotal * this.num(order.commissionRate)) / 100) * 100) / 100;
        }
        else if (order.commissionType === 'PER_PLANT') {
            finalCommAmt = Math.round(finalQty * this.num(order.commissionRate) * 100) / 100;
        }
        return this.prisma.$transaction(async (tx) => {
            let costPerPlant = order.isThirdPartyOrder ? this.num(order.supplierRate) : 0;
            if (!order.isThirdPartyOrder && order.inventoryItemId) {
                const item = await tx.nurseryInventoryItem.findUnique({ where: { id: order.inventoryItemId } });
                if (item) {
                    costPerPlant = this.num(item.avgCostPerPlant);
                    await tx.nurseryInventoryItem.update({
                        where: { id: item.id },
                        data: {
                            availableQty: { decrement: Math.min(item.availableQty, finalQty) },
                            reservedQty: { decrement: Math.min(item.reservedQty, order.qty) },
                            soldQty: { increment: finalQty },
                            totalRevenue: { increment: new client_1.Prisma.Decimal(finalTotal) },
                        },
                    });
                }
            }
            else if (!order.isThirdPartyOrder && order.batchId) {
                await tx.nurseryBatch.update({
                    where: { id: order.batchId },
                    data: {
                        reservedQty: { decrement: order.qty },
                        soldQty: { increment: finalQty },
                        revenueEarned: { increment: new client_1.Prisma.Decimal(finalTotal) },
                    },
                });
            }
            const finalPay = this.num(dto.finalPaymentReceived);
            const totalPaid = Math.min(finalTotal, this.num(order.advancePaid) + finalPay);
            const remainingDue = Math.round((finalTotal - totalPaid) * 100) / 100;
            const netProfit = order.isThirdPartyOrder
                ? finalCommAmt
                : Math.round((finalTotal - finalQty * costPerPlant - finalCommAmt) * 100) / 100;
            const saleBillId = await this.createLinkedSaleBill(tx, ownerId, {
                partyId: order.buyerPartyId || null,
                partyName: order.buyerName,
                partyMobile: order.buyerMobile,
                partyAddress: order.buyerVillage,
                itemName: `${order.plantName}${order.variety ? ` (${order.variety})` : ''} [${order.bookingCode}]`,
                qty: finalQty,
                rate: finalRate,
                totalAmount: finalTotal,
                paidAmount: totalPaid,
                paymentMode: dto.paymentMode || order.paymentMode,
                notes: dto.notes || `Order ${order.bookingCode} cleared`,
            });
            await tx.nurseryTransaction.create({
                data: {
                    ownerId,
                    flowType: order.isThirdPartyOrder ? 'COMMISSION_HISSA' : 'OWN_SALE',
                    supplierPartyId: order.supplierPartyId || null,
                    supplierName: order.supplierName || null,
                    buyerPartyId: order.buyerPartyId || null,
                    buyerName: order.buyerName,
                    saleBillId,
                    inventoryItemId: order.inventoryItemId || null,
                    batchId: order.batchId || null,
                    itemName: `${order.plantName}${order.variety ? ` (${order.variety})` : ''} [${order.bookingCode}]`,
                    qty: finalQty,
                    buyRate: new client_1.Prisma.Decimal(costPerPlant),
                    sellRate: new client_1.Prisma.Decimal(finalRate),
                    commissionType: order.commissionType,
                    commissionRate: order.commissionRate,
                    commissionAmount: new client_1.Prisma.Decimal(finalCommAmt),
                    totalAmount: new client_1.Prisma.Decimal(finalTotal),
                    netProfit: new client_1.Prisma.Decimal(netProfit),
                    paymentMode: dto.paymentMode || order.paymentMode,
                    paidAmount: new client_1.Prisma.Decimal(totalPaid),
                    notes: dto.notes || `Completed Booking ${order.bookingCode}`,
                },
            });
            if (order.buyerPartyId && finalTotal > 0) {
                await tx.partyLedgerEntry.create({
                    data: {
                        partyId: order.buyerPartyId,
                        type: client_1.PartyLedgerEntryType.SALE_CREDIT,
                        amount: new client_1.Prisma.Decimal(finalTotal),
                        saleBillId,
                        reason: `Nursery Order ${order.bookingCode}: ${order.plantName} (${finalQty})`,
                    },
                });
                if (totalPaid > 0) {
                    await tx.partyLedgerEntry.create({
                        data: {
                            partyId: order.buyerPartyId,
                            type: client_1.PartyLedgerEntryType.SALE_PAYMENT,
                            amount: new client_1.Prisma.Decimal(totalPaid),
                            saleBillId,
                            reason: `Payment for Order ${order.bookingCode}`,
                        },
                    });
                }
            }
            if (order.isThirdPartyOrder && order.supplierPartyId) {
                const supplierPayable = Math.round(finalQty * this.num(order.supplierRate) * 100) / 100;
                if (supplierPayable > 0) {
                    await tx.partyLedgerEntry.create({
                        data: {
                            partyId: order.supplierPartyId,
                            type: client_1.PartyLedgerEntryType.EXPENSE_CREDIT,
                            amount: new client_1.Prisma.Decimal(supplierPayable),
                            reason: `Third-Party Order ${order.bookingCode}: ${order.plantName} (${finalQty})`,
                        },
                    });
                }
            }
            let commAdded = false;
            if (!order.isThirdPartyOrder && finalCommAmt > 0) {
                let targetPartyId = order.commissionPartyId;
                if (!targetPartyId && order.bookedByUserId !== user.id) {
                    const existingParty = await tx.party.findFirst({
                        where: { ownerId, name: order.bookedByName, deletedAt: null },
                    });
                    if (existingParty) {
                        targetPartyId = existingParty.id;
                    }
                    else {
                        const createdParty = await tx.party.create({
                            data: {
                                ownerId,
                                name: order.bookedByName,
                                address: order.bookedByKingId ? `King ID: ${order.bookedByKingId}` : 'Booking Partner',
                            },
                        });
                        targetPartyId = createdParty.id;
                    }
                }
                if (targetPartyId) {
                    await tx.partyLedgerEntry.create({
                        data: {
                            partyId: targetPartyId,
                            type: client_1.PartyLedgerEntryType.EXPENSE_CREDIT,
                            amount: new client_1.Prisma.Decimal(finalCommAmt),
                            reason: `Booking Commission (${order.bookingCode}) - ${order.plantName}`,
                        },
                    });
                    commAdded = true;
                }
            }
            return tx.nurseryBookingOrder.update({
                where: { id: order.id },
                data: {
                    qty: finalQty,
                    ratePerPlant: new client_1.Prisma.Decimal(finalRate),
                    discountAmount: new client_1.Prisma.Decimal(finalDiscount),
                    totalAmount: new client_1.Prisma.Decimal(finalTotal),
                    commissionAmount: new client_1.Prisma.Decimal(finalCommAmt),
                    advancePaid: new client_1.Prisma.Decimal(totalPaid),
                    balanceDue: new client_1.Prisma.Decimal(remainingDue),
                    saleBillId,
                    commissionAddedToOutstanding: commAdded,
                    status: 'COMPLETED',
                    completedAt: new Date(),
                },
            });
        });
    }
    async transferToOwnFarm(user, dto) {
        const ownerId = (0, effective_farmer_util_1.getEffectiveFarmerId)(user);
        const qty = Math.max(1, Math.round(Number(dto.qty || 0)));
        const [item, plot] = await Promise.all([
            this.prisma.nurseryInventoryItem.findFirst({ where: { id: dto.inventoryItemId, ownerId } }),
            this.prisma.plot.findFirst({ where: { id: dto.farmPlotId, deletedAt: null, farm: { ownerId, deletedAt: null } } }),
        ]);
        if (!item)
            throw new common_1.NotFoundException('Nursery stock item not found.');
        if (!plot)
            throw new common_1.NotFoundException('Farm plot not found.');
        if (qty > item.availableQty)
            throw new common_1.BadRequestException(`Only ${item.availableQty} available in stock.`);
        const internalCost = Math.round(qty * this.num(item.avgCostPerPlant) * 100) / 100;
        return this.prisma.$transaction(async (tx) => {
            await tx.nurseryInventoryItem.update({
                where: { id: item.id },
                data: { availableQty: { decrement: qty } },
            });
            const crop = await tx.cropCycle.create({
                data: {
                    plotId: plot.id,
                    cropName: dto.cropName?.trim() || item.plantName,
                    variety: dto.variety?.trim() || item.variety || null,
                    plantCount: qty,
                    sowingDate: new Date(),
                    transplantDate: new Date(),
                    status: client_1.CropStatus.ACTIVE,
                    stage: client_1.CropCycleStage.PLANTATION,
                    notes: dto.notes?.trim() || `Transferred from Own Nursery (${qty} plants)`,
                },
            });
            if (internalCost > 0) {
                const cat = await tx.expenseCategory.findFirst({ where: { isActive: true } });
                if (cat) {
                    await tx.expense.create({
                        data: {
                            farmId: plot.farmId,
                            plotId: plot.id,
                            cropCycleId: crop.id,
                            categoryId: cat.id,
                            amount: new client_1.Prisma.Decimal(internalCost),
                            expenseDate: new Date(),
                            notes: `🌱 Own Nursery Transfer: ${item.plantName} (${qty} pcs)`,
                            paymentMode: client_1.PaymentMode.CASH,
                            recordedById: user.id,
                        },
                    });
                }
            }
            return { crop, transferredQty: qty, internalCost };
        });
    }
    async getMyCommissions(user) {
        const clean10 = (user.mobile || '').replace(/\D/g, '').slice(-10);
        const mobileQueries = clean10.length === 10 ? [clean10, `+91${clean10}`, `91${clean10}`, `0${clean10}`] : [];
        const matchedParties = mobileQueries.length > 0
            ? await this.prisma.party.findMany({
                where: { mobile: { in: mobileQueries }, deletedAt: null },
                select: { id: true, ownerId: true, name: true },
            })
            : [];
        const matchedPartyIds = matchedParties.map((p) => p.id);
        const [bookingComms, txComms] = await Promise.all([
            this.prisma.nurseryBookingOrder.findMany({
                where: {
                    OR: [
                        { bookedByUserId: user.id },
                        ...(matchedPartyIds.length > 0 ? [{ commissionPartyId: { in: matchedPartyIds }, commissionAmount: { gt: 0 } }] : []),
                        { isThirdPartyOrder: true, nurseryOwnerId: user.id, commissionAmount: { gt: 0 } },
                    ],
                },
                orderBy: { createdAt: 'desc' },
                take: 100,
            }),
            this.prisma.nurseryTransaction.findMany({
                where: {
                    commissionAmount: { gt: 0 },
                    OR: [
                        ...(matchedPartyIds.length > 0 ? [{ agentPartyId: { in: matchedPartyIds } }] : []),
                        { flowType: 'COMMISSION_HISSA', ownerId: user.id },
                    ],
                },
                orderBy: { txDate: 'desc' },
                take: 100,
            }),
        ]);
        const ownerIds = Array.from(new Set([
            ...bookingComms.map((b) => b.nurseryOwnerId),
            ...txComms.map((t) => t.ownerId),
        ].filter(Boolean)));
        const owners = ownerIds.length > 0
            ? await this.prisma.user.findMany({
                where: { id: { in: ownerIds } },
                select: { id: true, name: true, farmName: true, kingId: true },
            })
            : [];
        const ownerMap = new Map(owners.map((o) => [o.id, o]));
        const entries = [
            ...bookingComms.map((b) => {
                const owner = ownerMap.get(b.nurseryOwnerId);
                return {
                    id: `bk_${b.id}`,
                    reference: `#${b.bookingCode}`,
                    sourceType: 'BOOKING',
                    nurseryName: owner?.farmName || owner?.name || 'FarmsKing Nursery',
                    nurseryKingId: owner?.kingId || null,
                    buyerName: b.buyerName,
                    buyerMobile: b.buyerMobile || null,
                    itemName: `${b.plantName}${b.variety ? ` (${b.variety})` : ''} (${b.qty})`,
                    date: (b.completedAt || b.createdAt).toISOString(),
                    commissionRate: this.num(b.commissionRate),
                    commissionAmount: this.num(b.commissionAmount),
                    status: b.status === 'ENQUIRY' ? 'ENQUIRY' : b.status === 'COMPLETED' ? (b.commissionAddedToOutstanding ? 'ADDED_TO_KHATA' : 'EARNED') : 'PENDING',
                };
            }),
            ...txComms.map((t) => {
                const owner = ownerMap.get(t.ownerId);
                return {
                    id: `tx_${t.id}`,
                    reference: t.saleBillId ? `BILL-${t.saleBillId.slice(-6).toUpperCase()}` : `TX-${t.id.slice(-6).toUpperCase()}`,
                    sourceType: 'SALE',
                    nurseryName: owner?.farmName || owner?.name || 'FarmsKing Nursery',
                    nurseryKingId: owner?.kingId || null,
                    buyerName: t.buyerName || 'Direct Buyer',
                    itemName: `${t.itemName} (${t.qty})`,
                    date: t.txDate.toISOString(),
                    commissionRate: this.num(t.commissionRate),
                    commissionAmount: this.num(t.commissionAmount),
                    status: 'ADDED_TO_KHATA',
                };
            }),
        ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        const totalCommission = entries.reduce((s, e) => s + e.commissionAmount, 0);
        const pendingCommission = entries.filter((e) => e.status === 'PENDING').reduce((s, e) => s + e.commissionAmount, 0);
        return {
            totalCommission: Math.round(totalCommission * 100) / 100,
            pendingCommission: Math.round(pendingCommission * 100) / 100,
            entries,
        };
    }
};
exports.NurseryService = NurseryService;
exports.NurseryService = NurseryService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], NurseryService);
//# sourceMappingURL=nursery.service.js.map