import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PaymentMode, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { FarmsService } from '../farms/farms.service';
import { PlotsService } from '../plots/plots.service';
import { CropsService } from '../crops/crops.service';
import { PartiesService } from '../parties/parties.service';
import { AuthUser } from '../../common/types/auth-user.type';
import { getEffectiveFarmerId } from '../../common/utils/effective-farmer.util';
import { hasActiveRole } from '../../common/utils/auth-user.util';
import { assertSupervisorPermission } from '../../common/utils/supervisor-permission.util';
import { CreateExpenseDto } from './dto/create-expense.dto';
import { UpdateExpenseDto } from './dto/update-expense.dto';

@Injectable()
export class ExpensesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly farmsService: FarmsService,
    private readonly plotsService: PlotsService,
    private readonly cropsService: CropsService,
    private readonly partiesService: PartiesService,
  ) {}

  private async assertRelationsBelongToFarm(user: AuthUser, farmId: string, plotId?: string, cropCycleId?: string) {
    if (plotId) {
      const plot = await this.plotsService.findOneOrThrow(user, plotId);
      if (plot.farmId !== farmId) {
        throw new BadRequestException('The selected plot does not belong to the selected farm.');
      }
    }

    if (cropCycleId) {
      const cropCycle = await this.cropsService.findOneOrThrow(user, cropCycleId);
      if (plotId && cropCycle.plotId !== plotId) {
        throw new BadRequestException('The selected crop does not belong to the selected plot.');
      }
      if (cropCycle.plot.farmId !== farmId) {
        throw new BadRequestException('The selected crop does not belong to the selected farm.');
      }
    }
  }

  listCategories() {
    return this.prisma.expenseCategory.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });
  }

  listAllCategoriesForAdmin() {
    return this.prisma.expenseCategory.findMany({
      orderBy: { sortOrder: 'asc' },
    });
  }

  async createCategory(dto: { key: string; labelEn: string; labelHi?: string; sortOrder?: number }) {
    const existing = await this.prisma.expenseCategory.findUnique({ where: { key: dto.key } });
    if (existing) {
      throw new BadRequestException('Expense category key already exists.');
    }
    return this.prisma.expenseCategory.create({
      data: {
        key: dto.key,
        labelEn: dto.labelEn,
        labelHi: dto.labelHi || dto.labelEn,
        sortOrder: dto.sortOrder ?? 10,
        isSystem: false,
        isActive: true,
      },
    });
  }

  async updateCategory(id: string, dto: { labelEn?: string; labelHi?: string; sortOrder?: number; isActive?: boolean }) {
    const existing = await this.prisma.expenseCategory.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Expense category not found.');
    return this.prisma.expenseCategory.update({
      where: { id },
      data: dto,
    });
  }

  async deleteCategory(id: string) {
    const existing = await this.prisma.expenseCategory.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Expense category not found.');
    return this.prisma.expenseCategory.update({
      where: { id },
      data: { isActive: false },
    });
  }

  private async resolveCategoryId(categoryId?: string): Promise<string> {
    if (!categoryId) {
      const first = await this.prisma.expenseCategory.findFirst({ where: { isActive: true } });
      return first ? first.id : (categoryId as string);
    }

    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(categoryId);
    if (isUuid) {
      const byId = await this.prisma.expenseCategory.findUnique({ where: { id: categoryId } });
      if (byId) return byId.id;
    }

    const cleanKey = categoryId.replace(/^cat_/, '').toLowerCase();
    const byKey = await this.prisma.expenseCategory.findFirst({
      where: {
        OR: [
          { key: categoryId },
          { key: cleanKey },
        ],
      },
    });
    if (byKey) return byKey.id;

    const fallback = await this.prisma.expenseCategory.findFirst({ where: { isActive: true } });
    return fallback ? fallback.id : categoryId;
  }

  async create(user: AuthUser, dto: CreateExpenseDto) {
    await assertSupervisorPermission(this.prisma, user, 'labour', 'entry');
    await this.farmsService.findOneOrThrow(user, dto.farmId);
    
    const validCategoryId = await this.resolveCategoryId(dto.categoryId);

    let validPartyId: string | undefined = undefined;
    let validWorkerId: string | undefined = undefined;
    const ownerId = getEffectiveFarmerId(user);
    if (dto.partyId) {
      const cleanPartyId = dto.partyId.replace(/^labour_/, '');
      const partyExists = await this.prisma.party.findFirst({
        where: { id: cleanPartyId, ownerId, deletedAt: null },
      });
      if (partyExists) {
        validPartyId = partyExists.id;
      } else {
        const workerExists = await this.prisma.labourWorker.findFirst({
          where: { id: cleanPartyId, farmerId: ownerId, deletedAt: null },
        });
        if (!workerExists) {
          throw new BadRequestException('Selected buyer/vendor party does not belong to your farm.');
        }
        validWorkerId = workerExists.id;
      }
    }

    let validCropCycleId: string | undefined = undefined;
    if (dto.cropCycleId) {
      const cropExists = await this.prisma.cropCycle.findFirst({ where: { id: dto.cropCycleId, deletedAt: null } });
      if (cropExists) validCropCycleId = cropExists.id;
    }

    await this.assertRelationsBelongToFarm(user, dto.farmId, dto.plotId, validCropCycleId);

    const { expenseDate, categoryId, partyId, cropCycleId, ...rest } = dto;
    const expense = await this.prisma.expense.create({
      data: {
        ...rest,
        categoryId: validCategoryId,
        partyId: validPartyId,
        cropCycleId: validCropCycleId,
        expenseDate: new Date(expenseDate),
        recordedById: user.id,
      },
      include: { category: true, cropCycle: { select: { id: true, cropName: true } } },
    });

    if (dto.paymentMode === PaymentMode.CREDIT && validPartyId) {
      await this.partiesService.recordExpenseCredit(
        validPartyId,
        expense.id,
        Number(expense.amount),
        dto.notes?.trim() || dto.vendorName?.trim() || expense.category.labelEn,
      );
    } else if (dto.paymentMode === PaymentMode.CREDIT && validWorkerId) {
      await this.prisma.labourWorkEntry.create({
        data: {
          farmerId: ownerId,
          workerId: validWorkerId,
          farmId: dto.farmId,
          plotId: dto.plotId ?? undefined,
          cropCycleId: validCropCycleId,
          workDate: new Date(expenseDate),
          workType: expense.category.labelEn || 'Expense Credit',
          unit: 'FIXED',
          quantity: 1,
          rate: Number(expense.amount),
          totalAmount: Number(expense.amount),
          notes: `[EXPENSE:${expense.id}] ${dto.notes?.trim() || dto.vendorName?.trim() || expense.category.labelEn}`,
          recordedById: user.id,
        },
      });
    }

    return expense;
  }

  async findAllForFarm(user: AuthUser, farmId: string) {
    await assertSupervisorPermission(this.prisma, user, 'labour', 'view');
    await this.farmsService.findOneOrThrow(user, farmId);
    return this.prisma.expense.findMany({
      where: { farmId, deletedAt: null },
      include: { category: true, cropCycle: { select: { id: true, cropName: true } } },
      orderBy: { expenseDate: 'desc' },
    });
  }

  findAllForAdmin() {
    return this.prisma.expense.findMany({
      where: { deletedAt: null },
      include: {
        category: true,
        farm: {
          select: {
            id: true,
            name: true,
            owner: {
              select: {
                id: true,
                name: true,
                mobile: true,
                state: true,
                district: true,
                village: true,
              },
            },
          },
        },
        recordedBy: {
          select: {
            id: true,
            name: true,
            mobile: true,
            state: true,
            district: true,
            village: true,
          },
        },
        cropCycle: { select: { id: true, cropName: true } },
        plot: { select: { id: true, name: true } },
        party: { select: { id: true, name: true, mobile: true } },
      },
      orderBy: { expenseDate: 'desc' },
    });
  }

  async findOneOrThrow(user: AuthUser, id: string) {
    await assertSupervisorPermission(this.prisma, user, 'labour', 'view');
    const expense = await this.prisma.expense.findFirst({
      where: { id, deletedAt: null },
      include: { category: true, farm: true, cropCycle: { select: { id: true, cropName: true } } },
    });

    const ownerId = getEffectiveFarmerId(user);
    const isAdmin = hasActiveRole(user, Role.ADMIN) || hasActiveRole(user, Role.SUPER_ADMIN);
    if (!expense || (!isAdmin && expense.farm.ownerId !== ownerId)) {
      throw new NotFoundException('Expense not found.');
    }

    return expense;
  }

  async update(user: AuthUser, id: string, dto: UpdateExpenseDto) {
    await assertSupervisorPermission(this.prisma, user, 'labour', 'entry');
    const existing = await this.findOneOrThrow(user, id);

    let validCategoryId = existing.categoryId;
    if (dto.categoryId) {
      validCategoryId = await this.resolveCategoryId(dto.categoryId);
    }

    let validPartyId = existing.partyId ?? undefined;
    if (dto.partyId !== undefined) {
      if (dto.partyId) {
        const cleanPartyId = dto.partyId.replace(/^labour_/, '');
        const ownerId = getEffectiveFarmerId(user);
        const partyExists = await this.prisma.party.findFirst({
          where: { id: cleanPartyId, ownerId, deletedAt: null },
        });
        if (partyExists) {
          validPartyId = partyExists.id;
        } else {
          const workerExists = await this.prisma.labourWorker.findFirst({
            where: { id: cleanPartyId, farmerId: ownerId, deletedAt: null },
          });
          if (!workerExists) {
            throw new BadRequestException('Selected buyer/vendor party does not belong to your farm.');
          }
          validPartyId = undefined;
        }
      } else {
        validPartyId = undefined;
      }
    }

    let validCropCycleId = existing.cropCycleId ?? undefined;
    if (dto.cropCycleId !== undefined) {
      if (dto.cropCycleId) {
        const cropExists = await this.prisma.cropCycle.findFirst({ where: { id: dto.cropCycleId, deletedAt: null } });
        validCropCycleId = cropExists ? cropExists.id : undefined;
      } else {
        validCropCycleId = undefined;
      }
    }

    await this.assertRelationsBelongToFarm(
      user,
      existing.farmId,
      dto.plotId ?? existing.plotId ?? undefined,
      validCropCycleId,
    );

    const { expenseDate, categoryId, partyId, cropCycleId, ...rest } = dto;
    return this.prisma.expense.update({
      where: { id },
      data: {
        ...rest,
        categoryId: validCategoryId,
        partyId: validPartyId,
        cropCycleId: validCropCycleId,
        ...(expenseDate ? { expenseDate: new Date(expenseDate) } : {}),
      },
      include: { category: true, cropCycle: { select: { id: true, cropName: true } } },
    });
  }

  async remove(user: AuthUser, id: string) {
    await assertSupervisorPermission(this.prisma, user, 'labour', 'entry');
    const expense = await this.findOneOrThrow(user, id);
    // Delete any linked party ledger entries or worker work entries for this expense to avoid orphaned entries
    await this.prisma.partyLedgerEntry.deleteMany({
      where: { expenseId: expense.id },
    });
    await this.prisma.labourWorkEntry.updateMany({
      where: {
        notes: { contains: `[EXPENSE:${expense.id}]` },
        deletedAt: null,
      },
      data: { deletedAt: new Date() },
    });
    return this.prisma.expense.update({ where: { id: expense.id }, data: { deletedAt: new Date() } });
  }
}
