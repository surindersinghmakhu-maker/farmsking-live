import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PartyLedgerEntryType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../../common/types/auth-user.type';

@Injectable()
export class NurseryService {
  constructor(private readonly prisma: PrismaService) {}

  private num(v: unknown, fallback = 0): number {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  async getDashboard(user: AuthUser) {
    const ownerId = user.id;

    const [
      plots,
      batches,
      doses,
      labourTasks,
      inventoryItems,
      stockLossLogs,
      seedLots,
      bookings,
      transactions,
    ] = await Promise.all([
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

    const totalBatchCosts = batches.reduce(
      (s, b) =>
        s +
        this.num(b.seedCost) +
        this.num(b.graftingCost) +
        this.num(b.bedOtherCost) +
        this.num(b.labourCost),
      0,
    );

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
    };
  }

  async createPlot(
    user: AuthUser,
    dto: { name: string; totalArea?: number; areaUnit?: string; plotType?: string; location?: string; bedCount?: number; bedDimensions?: string; bedCapacity?: number },
  ) {
    if (!dto.name?.trim()) throw new BadRequestException('Plot name is required');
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

  async createBed(user: AuthUser, dto: { plotId: string; bedCode: string; dimensions?: string; capacityQty?: number }) {
    const plot = await this.prisma.nurseryPlot.findFirst({ where: { id: dto.plotId, ownerId: user.id } });
    if (!plot) throw new NotFoundException('Nursery plot not found');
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

  async startBatch(
    user: AuthUser,
    dto: {
      plotId: string;
      bedId?: string;
      sourceType?: string;
      cropName: string;
      variety?: string;
      seedSupplierPartyId?: string;
      seedLotId?: string;
      seedLotNo?: string;
      useOwnSeedQty?: number;
      seedCost?: number;
      bedOtherCost?: number;
      plantedDate?: string;
      expectedGermDays?: number;
      plantedQty: number;
      notes?: string;
      isCreditPurchase?: boolean;
    },
  ) {
    if (!dto.cropName?.trim()) throw new BadRequestException('Crop name is required');
    const plantedQty = Math.max(1, Math.round(Number(dto.plantedQty || 0)));

    return this.prisma.$transaction(async (tx) => {
      let seedCost = this.num(dto.seedCost);

      // If using own produced seed stock (Anup Kumar Ghosh model), deduct from SeedProductionLot
      if (dto.seedLotId) {
        const lot = await tx.seedProductionLot.findFirst({ where: { id: dto.seedLotId, ownerId: user.id } });
        if (!lot) throw new NotFoundException('Seed lot not found');
        const useQty = Math.max(0, this.num(dto.useOwnSeedQty));
        if (useQty > lot.availableQty) {
          throw new BadRequestException(`Insufficient seed stock (${lot.availableQty} ${lot.unitLabel} available)`);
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
          seedCost: new Prisma.Decimal(seedCost),
          bedOtherCost: new Prisma.Decimal(this.num(dto.bedOtherCost)),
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

      // Link to existing Party Khata if seed/rootstock bought on credit
      if (dto.seedSupplierPartyId && seedCost > 0 && dto.isCreditPurchase !== false) {
        await tx.partyLedgerEntry.create({
          data: {
            partyId: dto.seedSupplierPartyId,
            type: PartyLedgerEntryType.EXPENSE_CREDIT,
            amount: new Prisma.Decimal(seedCost),
            reason: `Nursery Seed/Rootstock (${dto.cropName.trim()})`,
          },
        });
      }

      return batch;
    });
  }

  async updateBatchGermination(
    user: AuthUser,
    batchId: string,
    dto: { germinatedQty: number; damagedQty?: number; actualGermDate?: string; markReady?: boolean },
  ) {
    const batch = await this.prisma.nurseryBatch.findFirst({ where: { id: batchId, ownerId: user.id } });
    if (!batch) throw new NotFoundException('Nursery batch not found');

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

  async logBatchGrafting(
    user: AuthUser,
    batchId: string,
    dto: {
      graftedVariety: string;
      graftingDate?: string;
      graftedQty: number;
      graftingFailedQty?: number;
      graftingCost?: number;
      workerId?: string;
    },
  ) {
    const batch = await this.prisma.nurseryBatch.findFirst({ where: { id: batchId, ownerId: user.id } });
    if (!batch) throw new NotFoundException('Nursery batch not found');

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
              rate: new Prisma.Decimal(graftCost / Math.max(1, Number(dto.graftedQty || 1))),
              totalAmount: new Prisma.Decimal(graftCost),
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
          graftingCost: labourAdd > 0 ? batch.graftingCost : new Prisma.Decimal(this.num(batch.graftingCost) + graftCost),
          labourCost: new Prisma.Decimal(this.num(batch.labourCost) + labourAdd),
        },
      });
    });
  }

  async completeBatch(
    user: AuthUser,
    batchId: string,
    dto: {
      sellNowQty?: number;
      sellRate?: number;
      buyerPartyId?: string;
      buyerName?: string;
      paidAmount?: number;
      paymentMode?: string;
      moveToStockQty?: number;
      sellingPricePerPlant?: number;
      plantType?: string;
      notes?: string;
    },
  ) {
    const batch = await this.prisma.nurseryBatch.findFirst({ where: { id: batchId, ownerId: user.id } });
    if (!batch) throw new NotFoundException('Nursery batch not found');

    const sellQty = Math.max(0, Math.round(Number(dto.sellNowQty || 0)));
    const stockQty = Math.max(0, Math.round(Number(dto.moveToStockQty || 0)));
    const totalOut = sellQty + stockQty;
    const totalCost =
      this.num(batch.seedCost) +
      this.num(batch.graftingCost) +
      this.num(batch.bedOtherCost) +
      this.num(batch.labourCost);
    const survivingBase = Math.max(
      1,
      totalOut ||
        (batch.isGrafted
          ? Math.max(1, batch.graftedQty - batch.graftingFailedQty)
          : Math.max(1, (batch.germinatedQty || batch.plantedQty) - batch.damagedQty)),
    );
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
            buyRate: new Prisma.Decimal(unitCost),
            sellRate: new Prisma.Decimal(rate),
            totalAmount: new Prisma.Decimal(saleTotal),
            netProfit: new Prisma.Decimal(profit),
            paymentMode: dto.paymentMode || 'CASH',
            paidAmount: new Prisma.Decimal(this.num(dto.paidAmount, saleTotal)),
            notes: dto.notes?.trim() || 'Direct sale on bed completion',
          },
        });

        if (dto.buyerPartyId && saleTotal > 0) {
          await tx.partyLedgerEntry.create({
            data: {
              partyId: dto.buyerPartyId,
              type: PartyLedgerEntryType.SALE_CREDIT,
              amount: new Prisma.Decimal(saleTotal),
              reason: `Nursery Plants: ${batch.cropName} (${sellQty} pcs)`,
            },
          });
          const paid = this.num(dto.paidAmount);
          if (paid > 0) {
            await tx.partyLedgerEntry.create({
              data: {
                partyId: dto.buyerPartyId,
                type: PartyLedgerEntryType.SALE_PAYMENT,
                amount: new Prisma.Decimal(paid),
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
              avgCostPerPlant: new Prisma.Decimal(blendedCost),
              ...(dto.sellingPricePerPlant ? { sellingPricePerPlant: new Prisma.Decimal(this.num(dto.sellingPricePerPlant)) } : {}),
            },
          });
        } else {
          await tx.nurseryInventoryItem.create({
            data: {
              ownerId: user.id,
              batchId: batch.id,
              plantName: displayName,
              variety: varietyName,
              plantType: dto.plantType || (batch.isGrafted ? 'GRAFTED' : 'PANEERI'),
              isGrafted: batch.isGrafted,
              totalAddedQty: stockQty,
              availableQty: stockQty,
              avgCostPerPlant: new Prisma.Decimal(unitCost),
              sellingPricePerPlant: new Prisma.Decimal(this.num(dto.sellingPricePerPlant, unitCost * 1.4)),
            },
          });
        }
      }

      const updatedBatch = await tx.nurseryBatch.update({
        where: { id: batch.id },
        data: {
          soldQty: { increment: sellQty },
          keptInStockQty: { increment: stockQty },
          revenueEarned: { increment: new Prisma.Decimal(saleTotal) },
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

  async createDoseSchedule(
    user: AuthUser,
    dto: { plotId?: string; bedId?: string; batchId?: string; title: string; category?: string; productName?: string; dosePerLitre?: string; scheduledDate: string; notes?: string },
  ) {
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

  async updateDoseStatus(user: AuthUser, id: string, status: string) {
    const dose = await this.prisma.nurseryDoseSchedule.findFirst({ where: { id, ownerId: user.id } });
    if (!dose) throw new NotFoundException('Dose schedule not found');
    return this.prisma.nurseryDoseSchedule.update({
      where: { id },
      data: {
        status,
        completedAt: status === 'DONE' ? new Date() : null,
      },
    });
  }

  async createLabourTask(
    user: AuthUser,
    dto: { workerId: string; plotId?: string; bedId?: string; batchId?: string; title: string; taskType?: string; dueDate: string; wageAmount: number; wageMode?: string; notes?: string },
  ) {
    const worker = await this.prisma.labourWorker.findFirst({ where: { id: dto.workerId, farmerId: user.id, deletedAt: null } });
    if (!worker) throw new NotFoundException('Worker not found in your Labour list');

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
        wageAmount: new Prisma.Decimal(this.num(dto.wageAmount)),
        wageMode: dto.wageMode || 'DAILY',
        notes: dto.notes?.trim() || null,
      },
    });
  }

  async completeLabourTask(user: AuthUser, taskId: string) {
    const task = await this.prisma.nurseryLabourTask.findFirst({ where: { id: taskId, ownerId: user.id } });
    if (!task) throw new NotFoundException('Task not found');
    if (task.status === 'COMPLETED') return task;

    return this.prisma.$transaction(async (tx) => {
      const wage = this.num(task.wageAmount);
      let workEntryId: string | null = null;

      if (wage > 0) {
        const entry = await tx.labourWorkEntry.create({
          data: {
            farmerId: user.id,
            workerId: task.workerId,
            workDate: new Date(),
            workType: `Nursery: ${task.title}`,
            unit: task.wageMode || 'DAILY',
            quantity: 1,
            rate: new Prisma.Decimal(wage),
            totalAmount: new Prisma.Decimal(wage),
            recordedById: user.id,
            notes: task.notes || 'Auto-logged from Nursery Labour Task',
          },
        });
        workEntryId = entry.id;
      }

      if (task.batchId && wage > 0) {
        await tx.nurseryBatch.update({
          where: { id: task.batchId },
          data: { labourCost: { increment: new Prisma.Decimal(wage) } },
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

  async logStockLoss(user: AuthUser, itemId: string, dto: { qty: number; reason: string; notes?: string }) {
    const item = await this.prisma.nurseryInventoryItem.findFirst({ where: { id: itemId, ownerId: user.id } });
    if (!item) throw new NotFoundException('Stock item not found');
    const qty = Math.max(1, Math.round(Number(dto.qty || 0)));
    if (qty > item.availableQty) throw new BadRequestException(`Only ${item.availableQty} plants available in stock`);

    const lossValue = Math.round(qty * this.num(item.avgCostPerPlant) * 100) / 100;

    return this.prisma.$transaction(async (tx) => {
      await tx.nurseryStockLossLog.create({
        data: {
          ownerId: user.id,
          inventoryItemId: item.id,
          qty,
          lossValue: new Prisma.Decimal(lossValue),
          reason: dto.reason.trim() || 'Mortality / Damage',
          notes: dto.notes?.trim() || null,
        },
      });

      return tx.nurseryInventoryItem.update({
        where: { id: item.id },
        data: {
          availableQty: { decrement: qty },
          deadQty: { increment: qty },
          totalMortalityLoss: { increment: new Prisma.Decimal(lossValue) },
        },
      });
    });
  }

  async createSeedLot(
    user: AuthUser,
    dto: {
      plotId?: string;
      cropName: string;
      variety?: string;
      lotNumber?: string;
      harvestDate?: string;
      rawWeightKg: number;
      cleanWeightKg: number;
      packetSizeGrams?: number;
      totalPackets?: number;
      unitLabel?: string;
      productionCost: number;
      sellingPricePerUnit: number;
      germinationPct?: number;
      notes?: string;
    },
  ) {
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
        productionCost: new Prisma.Decimal(prodCost),
        costPerUnit: new Prisma.Decimal(costPerUnit),
        sellingPricePerUnit: new Prisma.Decimal(this.num(dto.sellingPricePerUnit)),
        germinationPct: dto.germinationPct ? this.num(dto.germinationPct) : null,
        notes: dto.notes?.trim() || null,
      },
    });
  }

  async recordTransaction(
    user: AuthUser,
    dto: {
      flowType: 'OWN_SALE' | 'STOCK_PURCHASE' | 'DIRECT_TRADE' | 'COMMISSION_HISSA' | 'SEED_SALE';
      supplierPartyId?: string;
      supplierName?: string;
      buyerPartyId?: string;
      buyerName?: string;
      inventoryItemId?: string;
      seedLotId?: string;
      itemName: string;
      variety?: string;
      plantType?: string;
      qty: number;
      buyRate?: number;
      sellRate?: number;
      transportCost?: number;
      commissionType?: 'PERCENT' | 'PER_PLANT' | 'FLAT';
      commissionRate?: number;
      paymentMode?: string;
      paidAmount?: number;
      txDate?: string;
      notes?: string;
    },
  ) {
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
          if (!item) throw new NotFoundException('Stock item not found');
          if (qty > item.availableQty) throw new BadRequestException(`Only ${item.availableQty} available in stock`);
          effectiveBuyRate = this.num(item.avgCostPerPlant);
          totalAmount = Math.round(qty * sellRate * 100) / 100;
          netProfit = Math.round((totalAmount - qty * effectiveBuyRate - transport) * 100) / 100;

          await tx.nurseryInventoryItem.update({
            where: { id: item.id },
            data: {
              availableQty: { decrement: Math.round(qty) },
              soldQty: { increment: Math.round(qty) },
              totalRevenue: { increment: new Prisma.Decimal(totalAmount) },
            },
          });
        } else {
          totalAmount = Math.round(qty * sellRate * 100) / 100;
          netProfit = Math.round((totalAmount - qty * effectiveBuyRate - transport) * 100) / 100;
        }
      } else if (dto.flowType === 'STOCK_PURCHASE') {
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
              avgCostPerPlant: new Prisma.Decimal(blended),
              ...(sellRate > 0 ? { sellingPricePerPlant: new Prisma.Decimal(sellRate) } : {}),
            },
          });
        } else {
          await tx.nurseryInventoryItem.create({
            data: {
              ownerId: user.id,
              plantName: dto.itemName.trim(),
              variety: dto.variety?.trim() || null,
              plantType: dto.plantType || 'SAPLING',
              totalAddedQty: Math.round(qty),
              availableQty: Math.round(qty),
              avgCostPerPlant: new Prisma.Decimal(buyRate),
              sellingPricePerPlant: new Prisma.Decimal(sellRate > 0 ? sellRate : buyRate * 1.3),
            },
          });
        }
      } else if (dto.flowType === 'DIRECT_TRADE') {
        totalAmount = Math.round(qty * sellRate * 100) / 100;
        const purchaseTotal = Math.round(qty * buyRate * 100) / 100;
        netProfit = Math.round((totalAmount - purchaseTotal - transport) * 100) / 100;

        if (dto.supplierPartyId && purchaseTotal > 0) {
          await tx.partyLedgerEntry.create({
            data: {
              partyId: dto.supplierPartyId,
              type: PartyLedgerEntryType.EXPENSE_CREDIT,
              amount: new Prisma.Decimal(purchaseTotal),
              reason: `Direct Trade Purchase: ${dto.itemName} (${qty})`,
            },
          });
        }
      } else if (dto.flowType === 'COMMISSION_HISSA') {
        const saleTotal = Math.round(qty * sellRate * 100) / 100;
        const cRate = this.num(dto.commissionRate);
        if (dto.commissionType === 'PERCENT') {
          commissionAmount = Math.round((saleTotal * cRate) / 100 * 100) / 100;
        } else if (dto.commissionType === 'PER_PLANT') {
          commissionAmount = Math.round(qty * cRate * 100) / 100;
        } else {
          commissionAmount = cRate;
        }
        totalAmount = saleTotal;
        netProfit = commissionAmount;

        if (dto.supplierPartyId && commissionAmount > 0) {
          await tx.partyLedgerEntry.create({
            data: {
              partyId: dto.supplierPartyId,
              type: PartyLedgerEntryType.SALE_CREDIT,
              amount: new Prisma.Decimal(commissionAmount),
              reason: `Nursery Hissa/Commission: ${dto.itemName} (${qty})`,
            },
          });
        }
      } else if (dto.flowType === 'SEED_SALE') {
        if (!dto.seedLotId) throw new BadRequestException('Seed lot is required');
        const lot = await tx.seedProductionLot.findFirst({ where: { id: dto.seedLotId, ownerId: user.id } });
        if (!lot) throw new NotFoundException('Seed lot not found');
        if (qty > lot.availableQty) throw new BadRequestException(`Only ${lot.availableQty} ${lot.unitLabel} available`);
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

      // Khata entries for Supplier (STOCK_PURCHASE) or Buyer (OWN_SALE / DIRECT_TRADE / SEED_SALE)
      if (dto.flowType === 'STOCK_PURCHASE' && dto.supplierPartyId && totalAmount > 0) {
        await tx.partyLedgerEntry.create({
          data: {
            partyId: dto.supplierPartyId,
            type: PartyLedgerEntryType.EXPENSE_CREDIT,
            amount: new Prisma.Decimal(totalAmount),
            reason: `Stock Purchase: ${dto.itemName} (${qty})`,
          },
        });
        const paid = this.num(dto.paidAmount);
        if (paid > 0) {
          await tx.partyLedgerEntry.create({
            data: {
              partyId: dto.supplierPartyId,
              type: PartyLedgerEntryType.EXPENSE_PAYMENT,
              amount: new Prisma.Decimal(paid),
              reason: `Paid for ${dto.itemName}`,
            },
          });
        }
      } else if (
        (dto.flowType === 'OWN_SALE' || dto.flowType === 'DIRECT_TRADE' || dto.flowType === 'SEED_SALE') &&
        dto.buyerPartyId &&
        totalAmount > 0
      ) {
        await tx.partyLedgerEntry.create({
          data: {
            partyId: dto.buyerPartyId,
            type: PartyLedgerEntryType.SALE_CREDIT,
            amount: new Prisma.Decimal(totalAmount),
            reason: `${dto.flowType.replace('_', ' ')}: ${dto.itemName} (${qty})`,
          },
        });
        const paid = this.num(dto.paidAmount);
        if (paid > 0) {
          await tx.partyLedgerEntry.create({
            data: {
              partyId: dto.buyerPartyId,
              type: PartyLedgerEntryType.SALE_PAYMENT,
              amount: new Prisma.Decimal(paid),
              reason: `Received for ${dto.itemName}`,
            },
          });
        }
      }

      return tx.nurseryTransaction.create({
        data: {
          ownerId: user.id,
          flowType: dto.flowType,
          supplierPartyId: dto.supplierPartyId || null,
          supplierName: dto.supplierName?.trim() || null,
          buyerPartyId: dto.buyerPartyId || null,
          buyerName: dto.buyerName?.trim() || null,
          inventoryItemId: dto.inventoryItemId || null,
          seedLotId: dto.seedLotId || null,
          itemName: dto.itemName.trim(),
          qty,
          buyRate: new Prisma.Decimal(effectiveBuyRate),
          sellRate: new Prisma.Decimal(sellRate),
          transportCost: new Prisma.Decimal(transport),
          commissionType: dto.commissionType || null,
          commissionRate: new Prisma.Decimal(this.num(dto.commissionRate)),
          commissionAmount: new Prisma.Decimal(commissionAmount),
          totalAmount: new Prisma.Decimal(totalAmount),
          netProfit: new Prisma.Decimal(netProfit),
          paymentMode: dto.paymentMode || 'CASH',
          paidAmount: new Prisma.Decimal(this.num(dto.paidAmount, totalAmount)),
          txDate: dto.txDate ? new Date(dto.txDate) : new Date(),
          notes: dto.notes?.trim() || null,
        },
      });
    });
  }

  async lookupKingIdUser(query: string) {
    const clean = (query || '').trim();
    if (!clean) return null;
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

  async createBookingOrder(
    user: AuthUser,
    dto: {
      nurseryOwnerId?: string;
      isOnBehalf?: boolean;
      buyerName: string;
      buyerMobile?: string;
      buyerKingId?: string;
      buyerVillage?: string;
      buyerPartyId?: string;
      commissionPartyId?: string;
      inventoryItemId?: string;
      batchId?: string;
      plantName: string;
      variety?: string;
      qty: number;
      ratePerPlant: number;
      discountAmount?: number;
      advancePaid?: number;
      paymentMode?: string;
      commissionType?: 'NONE' | 'PERCENT' | 'PER_PLANT';
      commissionRate?: number;
      expectedDeliveryDate?: string;
      notes?: string;
    },
  ) {
    const qty = Math.max(1, Math.round(Number(dto.qty || 0)));
    const rate = this.num(dto.ratePerPlant);
    const discount = this.num(dto.discountAmount);
    const totalAmount = Math.max(0, Math.round((qty * rate - discount) * 100) / 100);
    const advancePaid = Math.min(totalAmount, Math.max(0, this.num(dto.advancePaid)));
    const balanceDue = Math.round((totalAmount - advancePaid) * 100) / 100;

    const commType = dto.commissionType || 'NONE';
    const commRate = this.num(dto.commissionRate);
    let commissionAmount = 0;
    if (commType === 'PERCENT') {
      commissionAmount = Math.round(((totalAmount * commRate) / 100) * 100) / 100;
    } else if (commType === 'PER_PLANT') {
      commissionAmount = Math.round(qty * commRate * 100) / 100;
    }

    const bookingCode = `NR-${new Date().getFullYear().toString().slice(-2)}-${Math.floor(1000 + Math.random() * 9000)}`;

    return this.prisma.$transaction(async (tx) => {
      if (dto.inventoryItemId) {
        const item = await tx.nurseryInventoryItem.findUnique({ where: { id: dto.inventoryItemId } });
        if (item && item.availableQty >= qty) {
          await tx.nurseryInventoryItem.update({
            where: { id: item.id },
            data: { reservedQty: { increment: qty } },
          });
        }
      } else if (dto.batchId) {
        await tx.nurseryBatch.update({
          where: { id: dto.batchId },
          data: { reservedQty: { increment: qty } },
        });
      }

      return tx.nurseryBookingOrder.create({
        data: {
          bookingCode,
          nurseryOwnerId: dto.nurseryOwnerId || user.id,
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
          inventoryItemId: dto.inventoryItemId || null,
          batchId: dto.batchId || null,
          plantName: dto.plantName.trim(),
          variety: dto.variety?.trim() || null,
          qty,
          ratePerPlant: new Prisma.Decimal(rate),
          discountAmount: new Prisma.Decimal(discount),
          totalAmount: new Prisma.Decimal(totalAmount),
          advancePaid: new Prisma.Decimal(advancePaid),
          balanceDue: new Prisma.Decimal(balanceDue),
          paymentMode: dto.paymentMode || 'CASH',
          commissionType: commType,
          commissionRate: new Prisma.Decimal(commRate),
          commissionAmount: new Prisma.Decimal(commissionAmount),
          expectedDeliveryDate: dto.expectedDeliveryDate ? new Date(dto.expectedDeliveryDate) : null,
          status: 'CONFIRMED',
          notes: dto.notes?.trim() || null,
        },
      });
    });
  }

  async completeBookingOrder(
    user: AuthUser,
    bookingId: string,
    dto: { finalPaymentReceived?: number; paymentMode?: string },
  ) {
    const order = await this.prisma.nurseryBookingOrder.findFirst({
      where: { id: bookingId, nurseryOwnerId: user.id },
    });
    if (!order) throw new NotFoundException('Booking order not found');
    if (order.status === 'COMPLETED') return order;

    return this.prisma.$transaction(async (tx) => {
      let costPerPlant = 0;
      if (order.inventoryItemId) {
        const item = await tx.nurseryInventoryItem.findUnique({ where: { id: order.inventoryItemId } });
        if (item) {
          costPerPlant = this.num(item.avgCostPerPlant);
          await tx.nurseryInventoryItem.update({
            where: { id: item.id },
            data: {
              availableQty: { decrement: Math.min(item.availableQty, order.qty) },
              reservedQty: { decrement: Math.min(item.reservedQty, order.qty) },
              soldQty: { increment: order.qty },
              totalRevenue: { increment: order.totalAmount },
            },
          });
        }
      } else if (order.batchId) {
        await tx.nurseryBatch.update({
          where: { id: order.batchId },
          data: {
            reservedQty: { decrement: order.qty },
            soldQty: { increment: order.qty },
            revenueEarned: { increment: order.totalAmount },
          },
        });
      }

      const finalPay = this.num(dto.finalPaymentReceived);
      const totalPaid = Math.min(this.num(order.totalAmount), this.num(order.advancePaid) + finalPay);
      const remainingDue = Math.round((this.num(order.totalAmount) - totalPaid) * 100) / 100;
      const netProfit = Math.round((this.num(order.totalAmount) - order.qty * costPerPlant - this.num(order.commissionAmount)) * 100) / 100;

      await tx.nurseryTransaction.create({
        data: {
          ownerId: user.id,
          flowType: 'OWN_SALE',
          buyerPartyId: order.buyerPartyId || null,
          buyerName: order.buyerName,
          inventoryItemId: order.inventoryItemId || null,
          batchId: order.batchId || null,
          itemName: `${order.plantName}${order.variety ? ` (${order.variety})` : ''} [${order.bookingCode}]`,
          qty: order.qty,
          buyRate: new Prisma.Decimal(costPerPlant),
          sellRate: order.ratePerPlant,
          commissionType: order.commissionType,
          commissionRate: order.commissionRate,
          commissionAmount: order.commissionAmount,
          totalAmount: order.totalAmount,
          netProfit: new Prisma.Decimal(netProfit),
          paymentMode: dto.paymentMode || order.paymentMode,
          paidAmount: new Prisma.Decimal(totalPaid),
          notes: `Completed Booking ${order.bookingCode}`,
        },
      });

      if (order.buyerPartyId && this.num(order.totalAmount) > 0) {
        await tx.partyLedgerEntry.create({
          data: {
            partyId: order.buyerPartyId,
            type: PartyLedgerEntryType.SALE_CREDIT,
            amount: order.totalAmount,
            reason: `Nursery Order ${order.bookingCode}: ${order.plantName} (${order.qty})`,
          },
        });
        if (totalPaid > 0) {
          await tx.partyLedgerEntry.create({
            data: {
              partyId: order.buyerPartyId,
              type: PartyLedgerEntryType.SALE_PAYMENT,
              amount: new Prisma.Decimal(totalPaid),
              reason: `Payment for Order ${order.bookingCode}`,
            },
          });
        }
      }

      // Auto-add commission to the Booking King ID's Outstanding Payable in Party Khata
      let commAdded = false;
      const commAmt = this.num(order.commissionAmount);
      if (commAmt > 0) {
        let targetPartyId = order.commissionPartyId;
        if (!targetPartyId && order.bookedByUserId !== user.id) {
          const existingParty = await tx.party.findFirst({
            where: { ownerId: user.id, name: order.bookedByName, deletedAt: null },
          });
          if (existingParty) {
            targetPartyId = existingParty.id;
          } else {
            const createdParty = await tx.party.create({
              data: {
                ownerId: user.id,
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
              type: PartyLedgerEntryType.EXPENSE_CREDIT,
              amount: new Prisma.Decimal(commAmt),
              reason: `Booking Commission (${order.bookingCode}) - ${order.plantName}`,
            },
          });
          commAdded = true;
        }
      }

      return tx.nurseryBookingOrder.update({
        where: { id: order.id },
        data: {
          advancePaid: new Prisma.Decimal(totalPaid),
          balanceDue: new Prisma.Decimal(remainingDue),
          commissionAddedToOutstanding: commAdded,
          status: 'COMPLETED',
          completedAt: new Date(),
        },
      });
    });
  }
}
