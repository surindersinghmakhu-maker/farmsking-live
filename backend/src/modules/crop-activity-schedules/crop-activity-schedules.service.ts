import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ActivityStatus, CropStatus, NotificationType, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CropsService } from '../crops/crops.service';
import { AdvisorAssignmentService } from '../advisor-assignment/advisor-assignment.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ChatService } from '../chat/chat.service';
import { ChatGateway, userRoom } from '../chat/chat.gateway';
import { AuthUser } from '../../common/types/auth-user.type';
import { hasActiveRole } from '../../common/utils/auth-user.util';
import { getEffectiveFarmerId } from '../../common/utils/effective-farmer.util';
import { assertSupervisorPermission } from '../../common/utils/supervisor-permission.util';
import { CreateActivityScheduleDto } from './dto/create-activity-schedule.dto';
import { UpdateActivityScheduleDto } from './dto/update-activity-schedule.dto';
import { BulkCreateActivityScheduleDto } from './dto/bulk-create-activity-schedule.dto';
import { CompleteActivityDto } from './dto/complete-activity.dto';

@Injectable()
export class CropActivitySchedulesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cropsService: CropsService,
    private readonly advisorAssignmentService: AdvisorAssignmentService,
    private readonly notificationsService: NotificationsService,
    private readonly chatService: ChatService,
    private readonly chatGateway: ChatGateway,
  ) {}

  /** Once a crop cycle is COMPLETED, its schedule is frozen — no new/updated/removed activity items. */
  private assertCropCycleNotLocked(cropCycle: { status: CropStatus }) {
    if (cropCycle.status === CropStatus.COMPLETED) {
      throw new ForbiddenException('This crop is completed and locked — no schedule changes allowed.');
    }
  }

  /** Loads the crop cycle's owning farmer and confirms this advisor is actively assigned to them or to this crop. */
  private async assertAdvisorAssignedToCropCycle(advisorId: string, cropCycleId: string) {
    const cropCycle = await this.prisma.cropCycle.findFirst({
      where: { id: cropCycleId, deletedAt: null },
      include: { plot: { include: { farm: true } } },
    });
    if (!cropCycle) {
      throw new NotFoundException('Crop cycle not found.');
    }
    if (cropCycle.assignedAdvisorId !== advisorId) {
      await this.advisorAssignmentService.assertAdvisorAssignedToFarmer(advisorId, cropCycle.plot.farm.ownerId);
    }
    return cropCycle;
  }

  async create(user: AuthUser, dto: CreateActivityScheduleDto) {
    const isAdvisor = hasActiveRole(user, Role.ADVISOR);
    let cropCycle: { id: string; cropName: string; status: CropStatus; plot: { farm: { ownerId: string } } };

    if (isAdvisor) {
      cropCycle = await this.assertAdvisorAssignedToCropCycle(user.id, dto.cropCycleId);
    } else if (hasActiveRole(user, Role.FARMER) || hasActiveRole(user, Role.SUPERVISOR)) {
      await assertSupervisorPermission(this.prisma, user, 'spray', 'entry');
      const owned = await this.cropsService.findOneOrThrow(user, dto.cropCycleId);
      cropCycle = owned as any;
    } else {
      throw new ForbiddenException('You do not have permission to log crop activities.');
    }

    this.assertCropCycleNotLocked(cropCycle);
    const { scheduledDate, status, ...rest } = dto;
    const isCompleted = status === ActivityStatus.COMPLETED;
    const activity = await this.prisma.cropActivitySchedule.create({
      data: {
        ...rest,
        scheduledDate: new Date(scheduledDate),
        status: status ?? ActivityStatus.PENDING,
        ...(isCompleted ? { completedAt: new Date(), completedById: user.id } : {}),
        createdByAdvisorId: user.id,
      },
      include: {
        createdByAdvisor: { select: { id: true, name: true, role: true } },
      },
    });

    if (isAdvisor) {
      await this.notificationsService.create(
        cropCycle.plot.farm.ownerId,
        NotificationType.SPRAY_REMINDER,
        'New schedule added',
        `Your advisor scheduled "${dto.title}" for ${cropCycle.cropName} on ${new Date(scheduledDate).toLocaleDateString('en-IN')}.`,
        { cropCycleId: cropCycle.id, activityId: activity.id },
      );
    }

    return activity;
  }

  async bulkCreate(user: AuthUser, dto: BulkCreateActivityScheduleDto) {
    const cropCycle = await this.assertAdvisorAssignedToCropCycle(user.id, dto.cropCycleId);
    this.assertCropCycleNotLocked(cropCycle);
    const created = await this.prisma.$transaction(
      dto.items.map((item) =>
        this.prisma.cropActivitySchedule.create({
          data: {
            cropCycleId: dto.cropCycleId,
            activityType: item.activityType,
            title: item.title,
            description: item.description,
            scheduledDate: new Date(item.scheduledDate),
            notes: item.notes,
            createdByAdvisorId: user.id,
          },
        }),
      ),
    );

    await this.notificationsService.create(
      cropCycle.plot.farm.ownerId,
      NotificationType.SPRAY_REMINDER,
      'New schedule added',
      `Your advisor added ${created.length} new schedule task(s) for ${cropCycle.cropName}.`,
      { cropCycleId: cropCycle.id },
    );

    return created;
  }

  async findAllForCropCycle(user: AuthUser, cropCycleId: string) {
    const isAdmin = hasActiveRole(user, Role.ADMIN) || hasActiveRole(user, Role.SUPER_ADMIN);
    if (!isAdmin) {
      if (hasActiveRole(user, Role.FARMER) || hasActiveRole(user, Role.SUPERVISOR)) {
        await assertSupervisorPermission(this.prisma, user, 'spray', 'view');
        await this.cropsService.findOneOrThrow(user, cropCycleId);
      } else if (hasActiveRole(user, Role.ADVISOR)) {
        await this.assertAdvisorAssignedToCropCycle(user.id, cropCycleId);
      } else {
        throw new ForbiddenException('You do not have permission to view this crop schedule.');
      }
    }

    return this.prisma.cropActivitySchedule.findMany({
      where: { cropCycleId, deletedAt: null },
      include: {
        createdByAdvisor: { select: { id: true, name: true, role: true } },
      },
      orderBy: { scheduledDate: 'desc' },
    });
  }

  /** Returns exact UTC start/end bounds for an IST (Asia/Kolkata, UTC+05:30) calendar day. */
  private getIstDayBounds(offsetDays = 0) {
    const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
    const nowIst = new Date(Date.now() + IST_OFFSET_MS);
    const startUtcMs = Date.UTC(nowIst.getUTCFullYear(), nowIst.getUTCMonth(), nowIst.getUTCDate() + offsetDays);
    return {
      start: new Date(startUtcMs - IST_OFFSET_MS),
      end: new Date(startUtcMs + 24 * 60 * 60 * 1000 - 1 - IST_OFFSET_MS),
      startUtcMidnight: new Date(startUtcMs),
      endUtcMidnight: new Date(startUtcMs + 24 * 60 * 60 * 1000 - 1),
    };
  }

  async findTodayForFarmer(user: AuthUser) {
    await assertSupervisorPermission(this.prisma, user, 'spray', 'view');
    const { startUtcMidnight, endUtcMidnight } = this.getIstDayBounds(0);
    const ownerId = getEffectiveFarmerId(user);

    return this.prisma.cropActivitySchedule.findMany({
      where: {
        deletedAt: null,
        status: { notIn: [ActivityStatus.COMPLETED, ActivityStatus.SKIPPED] },
        scheduledDate: { gte: startUtcMidnight, lte: endUtcMidnight },
        cropCycle: { plot: { farm: { ownerId } } },
      },
      include: { cropCycle: { select: { id: true, cropName: true } } },
      orderBy: { scheduledDate: 'asc' },
    });
  }

  private readonly ADVISOR_SCHEDULE_INCLUDE = {
    cropCycle: {
      select: {
        id: true,
        cropName: true,
        plot: {
          select: {
            id: true,
            name: true,
            farm: { select: { id: true, name: true, owner: { select: { id: true, name: true, mobile: true } } } },
          },
        },
      },
    },
  } as const;

  /** Base filter: any non-deleted schedule for a crop cycle whose farmer currently has this advisor ACTIVE and not plan-expired. */
  private advisorScopedWhere(advisorId: string) {
    return {
      deletedAt: null,
      cropCycle: {
        plot: {
          farm: {
            owner: {
              advisorAssignmentsAsFarmer: {
                some: {
                  advisorId,
                  status: 'ACTIVE' as const,
                  deletedAt: null,
                  OR: [{ subscriptionId: null }, { subscription: { endDate: null } }, { subscription: { endDate: { gt: new Date() } } }],
                },
              },
            },
          },
        },
      },
    };
  }

  findTodayForAdvisor(user: AuthUser) {
    const { startUtcMidnight, endUtcMidnight } = this.getIstDayBounds(0);

    return this.prisma.cropActivitySchedule.findMany({
      where: {
        ...this.advisorScopedWhere(user.id),
        status: { notIn: [ActivityStatus.COMPLETED, ActivityStatus.SKIPPED] },
        scheduledDate: { gte: startUtcMidnight, lte: endUtcMidnight },
      },
      include: this.ADVISOR_SCHEDULE_INCLUDE,
      orderBy: { scheduledDate: 'asc' },
    });
  }

  findUpcomingForAdvisor(user: AuthUser) {
    const { endUtcMidnight: endOfToday } = this.getIstDayBounds(0);
    const { endUtcMidnight: sevenDaysOut } = this.getIstDayBounds(7);

    return this.prisma.cropActivitySchedule.findMany({
      where: { ...this.advisorScopedWhere(user.id), scheduledDate: { gt: endOfToday, lte: sevenDaysOut } },
      include: this.ADVISOR_SCHEDULE_INCLUDE,
      orderBy: { scheduledDate: 'asc' },
    });
  }

  async findDelayedForAdvisor(user: AuthUser) {
    const { startUtcMidnight: startOfToday } = this.getIstDayBounds(0);
    const { startUtcMidnight: threeDaysAgo } = this.getIstDayBounds(-3);
    const { endUtcMidnight: twoDaysOutEnd } = this.getIstDayBounds(2);

    const delayed = await this.prisma.cropActivitySchedule.findMany({
      where: {
        ...this.advisorScopedWhere(user.id),
        status: ActivityStatus.PENDING,
        scheduledDate: { gte: threeDaysAgo, lt: startOfToday },
      },
      include: this.ADVISOR_SCHEDULE_INCLUDE,
      orderBy: { scheduledDate: 'asc' },
    });

    if (delayed.length === 0) return delayed;

    // Auto-skip delayed tasks when an upcoming task for the same crop is < 3 days away (<= 2 days)
    const cycleIds = Array.from(new Set(delayed.map((t) => t.cropCycleId)));
    const imminentUpcoming = await this.prisma.cropActivitySchedule.findMany({
      where: {
        deletedAt: null,
        cropCycleId: { in: cycleIds },
        status: ActivityStatus.PENDING,
        scheduledDate: { gte: startOfToday, lte: twoDaysOutEnd },
      },
      select: { cropCycleId: true },
    });

    if (imminentUpcoming.length === 0) return delayed;

    const skipCycleIds = new Set(imminentUpcoming.map((u) => u.cropCycleId));
    const toSkipIds = delayed.filter((t) => skipCycleIds.has(t.cropCycleId)).map((t) => t.id);

    if (toSkipIds.length > 0) {
      await this.prisma.cropActivitySchedule.updateMany({
        where: { id: { in: toSkipIds } },
        data: { status: ActivityStatus.SKIPPED },
      });
    }

    return delayed.filter((t) => !skipCycleIds.has(t.cropCycleId));
  }

  private async findOneOrThrow(id: string) {
    const activity = await this.prisma.cropActivitySchedule.findFirst({
      where: { id, deletedAt: null },
      include: { cropCycle: { include: { plot: { include: { farm: true } } } } },
    });
    if (!activity) {
      throw new NotFoundException('Scheduled activity not found.');
    }
    return activity;
  }

  /**
   * Advisor nudges the farmer about a specific scheduled task — creates a SPRAY_REMINDER notification
   * (shown as a blocking alert the next time the farmer opens the app) and also sends it as a chat
   * message so it shows up in their conversation with the advisor.
   */
  async remind(user: AuthUser, id: string) {
    const activity = await this.findOneOrThrow(id);
    if (activity.cropCycle.assignedAdvisorId !== user.id) {
      await this.advisorAssignmentService.assertAdvisorAssignedToFarmer(user.id, activity.cropCycle.plot.farm.ownerId);
    }
    const farmerId = activity.cropCycle.plot.farm.ownerId;

    const dueDate = new Date(activity.scheduledDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
    const reminderText = `Reminder: "${activity.title}" for ${activity.cropCycle.cropName} was scheduled for ${dueDate}. Please complete it soon.`;

    await this.notificationsService.create(
      farmerId,
      NotificationType.SPRAY_REMINDER,
      `Reminder from your advisor`,
      reminderText,
      { cropCycleId: activity.cropCycleId, activityId: id, isReminder: true },
    );

    const message = await this.chatService.sendMessage(user, farmerId, reminderText);
    this.chatGateway.server.to(userRoom(user.id)).to(userRoom(farmerId)).emit('new_message', message);

    return { success: true };
  }

  async update(user: AuthUser, id: string, dto: UpdateActivityScheduleDto) {
    const activity = await this.findOneOrThrow(id);
    this.assertCropCycleNotLocked(activity.cropCycle);

    const ownerId = getEffectiveFarmerId(user);
    const isFarmerOwner = activity.cropCycle.plot.farm.ownerId === ownerId && !hasActiveRole(user, Role.ADVISOR);
    if (isFarmerOwner) {
      await assertSupervisorPermission(this.prisma, user, 'spray', 'entry');
      const nextStatus = dto.status;
      return this.prisma.cropActivitySchedule.update({
        where: { id },
        data: {
          ...(nextStatus ? { status: nextStatus } : {}),
          ...(nextStatus === ActivityStatus.COMPLETED
            ? { completedAt: new Date(), completedById: user.id }
            : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
        },
      });
    }

    if (activity.cropCycle.assignedAdvisorId !== user.id) {
      await this.advisorAssignmentService.assertAdvisorAssignedToFarmer(user.id, activity.cropCycle.plot.farm.ownerId);
    }

    const { scheduledDate, ...rest } = dto;
    const updated = await this.prisma.cropActivitySchedule.update({
      where: { id },
      data: { ...rest, ...(scheduledDate ? { scheduledDate: new Date(scheduledDate) } : {}) },
    });

    await this.notificationsService.create(
      activity.cropCycle.plot.farm.ownerId,
      NotificationType.SPRAY_REMINDER,
      'Schedule updated',
      `Your advisor updated the schedule "${updated.title}" for ${activity.cropCycle.cropName}.`,
      { cropCycleId: activity.cropCycleId, activityId: id },
    );

    return updated;
  }

  async complete(user: AuthUser, id: string, dto: CompleteActivityDto) {
    await assertSupervisorPermission(this.prisma, user, 'spray', 'entry');
    const activity = await this.findOneOrThrow(id);
    const ownerId = getEffectiveFarmerId(user);
    if (activity.cropCycle.plot.farm.ownerId !== ownerId) {
      throw new NotFoundException('Scheduled activity not found.');
    }
    this.assertCropCycleNotLocked(activity.cropCycle);

    return this.prisma.cropActivitySchedule.update({
      where: { id },
      data: {
        status: ActivityStatus.COMPLETED,
        completedAt: new Date(),
        completedById: user.id,
        ...(dto.notes ? { notes: dto.notes } : {}),
      },
    });
  }

  async remove(user: AuthUser, id: string) {
    const activity = await this.findOneOrThrow(id);
    if (hasActiveRole(user, Role.ADVISOR)) {
      if (activity.cropCycle.assignedAdvisorId !== user.id) {
      await this.advisorAssignmentService.assertAdvisorAssignedToFarmer(user.id, activity.cropCycle.plot.farm.ownerId);
    }
    } else if (hasActiveRole(user, Role.FARMER) || hasActiveRole(user, Role.SUPERVISOR)) {
      await assertSupervisorPermission(this.prisma, user, 'spray', 'entry');
      const ownerId = getEffectiveFarmerId(user);
      if (activity.cropCycle.plot.farm.ownerId !== ownerId || activity.createdByAdvisorId !== user.id) {
        throw new ForbiddenException('You can only delete activities that you logged yourself.');
      }
    } else {
      throw new ForbiddenException('You do not have permission to delete this activity.');
    }
    this.assertCropCycleNotLocked(activity.cropCycle);
    return this.prisma.cropActivitySchedule.update({ where: { id }, data: { deletedAt: new Date() } });
  }
}
