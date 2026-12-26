import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AdvisorAssignmentStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSprayItemTemplateDto } from './dto/create-spray-item-template.dto';
import { UpdateSprayItemTemplateDto } from './dto/update-spray-item-template.dto';

@Injectable()
export class SprayItemTemplatesService {
  constructor(private readonly prisma: PrismaService) {}

  create(advisorId: string, dto: CreateSprayItemTemplateDto) {
    return this.prisma.sprayItemTemplate.create({ data: { ...dto, advisorId } });
  }

  listMine(advisorId: string) {
    return this.prisma.sprayItemTemplate.findMany({
      where: { advisorId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Farmer/Gardener: all assigned advisors' item libraries (hired advisor + per-crop assigned doctors + SOS doctors). */
  async listForMyAdvisor(farmerId: string) {
    const [assignments, cropCycles, problems] = await Promise.all([
      this.prisma.advisorAssignment.findMany({
        where: { farmerId, status: AdvisorAssignmentStatus.ACTIVE, deletedAt: null },
        select: { advisorId: true },
      }),
      this.prisma.cropCycle.findMany({
        where: {
          deletedAt: null,
          assignedAdvisorId: { not: null },
          plot: { farm: { ownerId: farmerId } },
        },
        select: { assignedAdvisorId: true },
      }),
      this.prisma.cropProblem.findMany({
        where: {
          reportedById: farmerId,
          assignedAdvisorId: { not: null },
        },
        select: { assignedAdvisorId: true },
      }),
    ]);

    const advisorIds = Array.from(
      new Set(
        [
          ...assignments.map((a) => a.advisorId),
          ...cropCycles.map((c) => c.assignedAdvisorId),
          ...problems.map((p) => p.assignedAdvisorId),
        ].filter((id): id is string => Boolean(id)),
      ),
    );
    if (advisorIds.length === 0) return [];
    return this.prisma.sprayItemTemplate.findMany({
      where: { advisorId: { in: advisorIds }, deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Super Admin: every advisor's templates, with the advisor's identity attached. */
  listAll() {
    return this.prisma.sprayItemTemplate.findMany({
      where: { deletedAt: null },
      include: { advisor: { select: { id: true, name: true, kingId: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  private async findOwned(advisorId: string, id: string) {
    const existing = await this.prisma.sprayItemTemplate.findFirst({ where: { id, deletedAt: null } });
    if (!existing) {
      throw new NotFoundException('Item template not found.');
    }
    if (existing.advisorId !== advisorId) {
      throw new ForbiddenException('You can only manage your own item templates.');
    }
    return existing;
  }

  async update(advisorId: string, id: string, dto: UpdateSprayItemTemplateDto) {
    await this.findOwned(advisorId, id);
    return this.prisma.sprayItemTemplate.update({ where: { id }, data: dto });
  }

  async remove(advisorId: string, id: string) {
    await this.findOwned(advisorId, id);
    return this.prisma.sprayItemTemplate.update({ where: { id }, data: { deletedAt: new Date() } });
  }
}
