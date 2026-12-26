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
exports.CropActivitySchedulesService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const crops_service_1 = require("../crops/crops.service");
const advisor_assignment_service_1 = require("../advisor-assignment/advisor-assignment.service");
const notifications_service_1 = require("../notifications/notifications.service");
const chat_service_1 = require("../chat/chat.service");
const chat_gateway_1 = require("../chat/chat.gateway");
const auth_user_util_1 = require("../../common/utils/auth-user.util");
const effective_farmer_util_1 = require("../../common/utils/effective-farmer.util");
const supervisor_permission_util_1 = require("../../common/utils/supervisor-permission.util");
let CropActivitySchedulesService = class CropActivitySchedulesService {
    constructor(prisma, cropsService, advisorAssignmentService, notificationsService, chatService, chatGateway) {
        this.prisma = prisma;
        this.cropsService = cropsService;
        this.advisorAssignmentService = advisorAssignmentService;
        this.notificationsService = notificationsService;
        this.chatService = chatService;
        this.chatGateway = chatGateway;
        this.ADVISOR_SCHEDULE_INCLUDE = {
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
        };
    }
    assertCropCycleNotLocked(cropCycle) {
        if (cropCycle.status === client_1.CropStatus.COMPLETED) {
            throw new common_1.ForbiddenException('This crop is completed and locked — no schedule changes allowed.');
        }
    }
    async assertAdvisorAssignedToCropCycle(advisorId, cropCycleId) {
        const cropCycle = await this.prisma.cropCycle.findFirst({
            where: { id: cropCycleId, deletedAt: null },
            include: { plot: { include: { farm: true } } },
        });
        if (!cropCycle) {
            throw new common_1.NotFoundException('Crop cycle not found.');
        }
        if (cropCycle.assignedAdvisorId !== advisorId) {
            await this.advisorAssignmentService.assertAdvisorAssignedToFarmer(advisorId, cropCycle.plot.farm.ownerId);
        }
        return cropCycle;
    }
    async create(user, dto) {
        const isAdvisor = (0, auth_user_util_1.hasActiveRole)(user, client_1.Role.ADVISOR);
        let cropCycle;
        if (isAdvisor) {
            cropCycle = await this.assertAdvisorAssignedToCropCycle(user.id, dto.cropCycleId);
        }
        else if ((0, auth_user_util_1.hasActiveRole)(user, client_1.Role.FARMER) || (0, auth_user_util_1.hasActiveRole)(user, client_1.Role.SUPERVISOR)) {
            await (0, supervisor_permission_util_1.assertSupervisorPermission)(this.prisma, user, 'spray', 'entry');
            const owned = await this.cropsService.findOneOrThrow(user, dto.cropCycleId);
            cropCycle = owned;
        }
        else {
            throw new common_1.ForbiddenException('You do not have permission to log crop activities.');
        }
        this.assertCropCycleNotLocked(cropCycle);
        const { scheduledDate, status, ...rest } = dto;
        const isCompleted = status === client_1.ActivityStatus.COMPLETED;
        const activity = await this.prisma.cropActivitySchedule.create({
            data: {
                ...rest,
                scheduledDate: new Date(scheduledDate),
                status: status ?? client_1.ActivityStatus.PENDING,
                ...(isCompleted ? { completedAt: new Date(), completedById: user.id } : {}),
                createdByAdvisorId: user.id,
            },
            include: {
                createdByAdvisor: { select: { id: true, name: true, role: true } },
            },
        });
        if (isAdvisor) {
            await this.notificationsService.create(cropCycle.plot.farm.ownerId, client_1.NotificationType.SPRAY_REMINDER, 'New schedule added', `Your advisor scheduled "${dto.title}" for ${cropCycle.cropName} on ${new Date(scheduledDate).toLocaleDateString('en-IN')}.`, { cropCycleId: cropCycle.id, activityId: activity.id });
        }
        return activity;
    }
    async bulkCreate(user, dto) {
        const cropCycle = await this.assertAdvisorAssignedToCropCycle(user.id, dto.cropCycleId);
        this.assertCropCycleNotLocked(cropCycle);
        const created = await this.prisma.$transaction(dto.items.map((item) => this.prisma.cropActivitySchedule.create({
            data: {
                cropCycleId: dto.cropCycleId,
                activityType: item.activityType,
                title: item.title,
                description: item.description,
                scheduledDate: new Date(item.scheduledDate),
                notes: item.notes,
                createdByAdvisorId: user.id,
            },
        })));
        await this.notificationsService.create(cropCycle.plot.farm.ownerId, client_1.NotificationType.SPRAY_REMINDER, 'New schedule added', `Your advisor added ${created.length} new schedule task(s) for ${cropCycle.cropName}.`, { cropCycleId: cropCycle.id });
        return created;
    }
    async findAllForCropCycle(user, cropCycleId) {
        const isAdmin = (0, auth_user_util_1.hasActiveRole)(user, client_1.Role.ADMIN) || (0, auth_user_util_1.hasActiveRole)(user, client_1.Role.SUPER_ADMIN);
        if (!isAdmin) {
            if ((0, auth_user_util_1.hasActiveRole)(user, client_1.Role.FARMER) || (0, auth_user_util_1.hasActiveRole)(user, client_1.Role.SUPERVISOR)) {
                await (0, supervisor_permission_util_1.assertSupervisorPermission)(this.prisma, user, 'spray', 'view');
                await this.cropsService.findOneOrThrow(user, cropCycleId);
            }
            else if ((0, auth_user_util_1.hasActiveRole)(user, client_1.Role.ADVISOR)) {
                await this.assertAdvisorAssignedToCropCycle(user.id, cropCycleId);
            }
            else {
                throw new common_1.ForbiddenException('You do not have permission to view this crop schedule.');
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
    getIstDayBounds(offsetDays = 0) {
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
    async findTodayForFarmer(user) {
        await (0, supervisor_permission_util_1.assertSupervisorPermission)(this.prisma, user, 'spray', 'view');
        const { startUtcMidnight, endUtcMidnight } = this.getIstDayBounds(0);
        const ownerId = (0, effective_farmer_util_1.getEffectiveFarmerId)(user);
        return this.prisma.cropActivitySchedule.findMany({
            where: {
                deletedAt: null,
                status: { notIn: [client_1.ActivityStatus.COMPLETED, client_1.ActivityStatus.SKIPPED] },
                scheduledDate: { gte: startUtcMidnight, lte: endUtcMidnight },
                cropCycle: { plot: { farm: { ownerId } } },
            },
            include: { cropCycle: { select: { id: true, cropName: true } } },
            orderBy: { scheduledDate: 'asc' },
        });
    }
    advisorScopedWhere(advisorId) {
        return {
            deletedAt: null,
            cropCycle: {
                plot: {
                    farm: {
                        owner: {
                            advisorAssignmentsAsFarmer: {
                                some: {
                                    advisorId,
                                    status: 'ACTIVE',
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
    findTodayForAdvisor(user) {
        const { startUtcMidnight, endUtcMidnight } = this.getIstDayBounds(0);
        return this.prisma.cropActivitySchedule.findMany({
            where: {
                ...this.advisorScopedWhere(user.id),
                status: { notIn: [client_1.ActivityStatus.COMPLETED, client_1.ActivityStatus.SKIPPED] },
                scheduledDate: { gte: startUtcMidnight, lte: endUtcMidnight },
            },
            include: this.ADVISOR_SCHEDULE_INCLUDE,
            orderBy: { scheduledDate: 'asc' },
        });
    }
    findUpcomingForAdvisor(user) {
        const { endUtcMidnight: endOfToday } = this.getIstDayBounds(0);
        const { endUtcMidnight: sevenDaysOut } = this.getIstDayBounds(7);
        return this.prisma.cropActivitySchedule.findMany({
            where: { ...this.advisorScopedWhere(user.id), scheduledDate: { gt: endOfToday, lte: sevenDaysOut } },
            include: this.ADVISOR_SCHEDULE_INCLUDE,
            orderBy: { scheduledDate: 'asc' },
        });
    }
    async findDelayedForAdvisor(user) {
        const { startUtcMidnight: startOfToday } = this.getIstDayBounds(0);
        const { startUtcMidnight: threeDaysAgo } = this.getIstDayBounds(-3);
        const { endUtcMidnight: twoDaysOutEnd } = this.getIstDayBounds(2);
        const delayed = await this.prisma.cropActivitySchedule.findMany({
            where: {
                ...this.advisorScopedWhere(user.id),
                status: client_1.ActivityStatus.PENDING,
                scheduledDate: { gte: threeDaysAgo, lt: startOfToday },
            },
            include: this.ADVISOR_SCHEDULE_INCLUDE,
            orderBy: { scheduledDate: 'asc' },
        });
        if (delayed.length === 0)
            return delayed;
        const cycleIds = Array.from(new Set(delayed.map((t) => t.cropCycleId)));
        const imminentUpcoming = await this.prisma.cropActivitySchedule.findMany({
            where: {
                deletedAt: null,
                cropCycleId: { in: cycleIds },
                status: client_1.ActivityStatus.PENDING,
                scheduledDate: { gte: startOfToday, lte: twoDaysOutEnd },
            },
            select: { cropCycleId: true },
        });
        if (imminentUpcoming.length === 0)
            return delayed;
        const skipCycleIds = new Set(imminentUpcoming.map((u) => u.cropCycleId));
        const toSkipIds = delayed.filter((t) => skipCycleIds.has(t.cropCycleId)).map((t) => t.id);
        if (toSkipIds.length > 0) {
            await this.prisma.cropActivitySchedule.updateMany({
                where: { id: { in: toSkipIds } },
                data: { status: client_1.ActivityStatus.SKIPPED },
            });
        }
        return delayed.filter((t) => !skipCycleIds.has(t.cropCycleId));
    }
    async findOneOrThrow(id) {
        const activity = await this.prisma.cropActivitySchedule.findFirst({
            where: { id, deletedAt: null },
            include: { cropCycle: { include: { plot: { include: { farm: true } } } } },
        });
        if (!activity) {
            throw new common_1.NotFoundException('Scheduled activity not found.');
        }
        return activity;
    }
    async remind(user, id) {
        const activity = await this.findOneOrThrow(id);
        if (activity.cropCycle.assignedAdvisorId !== user.id) {
            await this.advisorAssignmentService.assertAdvisorAssignedToFarmer(user.id, activity.cropCycle.plot.farm.ownerId);
        }
        const farmerId = activity.cropCycle.plot.farm.ownerId;
        const dueDate = new Date(activity.scheduledDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
        const reminderText = `Reminder: "${activity.title}" for ${activity.cropCycle.cropName} was scheduled for ${dueDate}. Please complete it soon.`;
        await this.notificationsService.create(farmerId, client_1.NotificationType.SPRAY_REMINDER, `Reminder from your advisor`, reminderText, { cropCycleId: activity.cropCycleId, activityId: id, isReminder: true });
        const message = await this.chatService.sendMessage(user, farmerId, reminderText);
        this.chatGateway.server.to((0, chat_gateway_1.userRoom)(user.id)).to((0, chat_gateway_1.userRoom)(farmerId)).emit('new_message', message);
        return { success: true };
    }
    async update(user, id, dto) {
        const activity = await this.findOneOrThrow(id);
        this.assertCropCycleNotLocked(activity.cropCycle);
        const ownerId = (0, effective_farmer_util_1.getEffectiveFarmerId)(user);
        const isFarmerOwner = activity.cropCycle.plot.farm.ownerId === ownerId && !(0, auth_user_util_1.hasActiveRole)(user, client_1.Role.ADVISOR);
        if (isFarmerOwner) {
            await (0, supervisor_permission_util_1.assertSupervisorPermission)(this.prisma, user, 'spray', 'entry');
            const nextStatus = dto.status;
            return this.prisma.cropActivitySchedule.update({
                where: { id },
                data: {
                    ...(nextStatus ? { status: nextStatus } : {}),
                    ...(nextStatus === client_1.ActivityStatus.COMPLETED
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
        await this.notificationsService.create(activity.cropCycle.plot.farm.ownerId, client_1.NotificationType.SPRAY_REMINDER, 'Schedule updated', `Your advisor updated the schedule "${updated.title}" for ${activity.cropCycle.cropName}.`, { cropCycleId: activity.cropCycleId, activityId: id });
        return updated;
    }
    async complete(user, id, dto) {
        await (0, supervisor_permission_util_1.assertSupervisorPermission)(this.prisma, user, 'spray', 'entry');
        const activity = await this.findOneOrThrow(id);
        const ownerId = (0, effective_farmer_util_1.getEffectiveFarmerId)(user);
        if (activity.cropCycle.plot.farm.ownerId !== ownerId) {
            throw new common_1.NotFoundException('Scheduled activity not found.');
        }
        this.assertCropCycleNotLocked(activity.cropCycle);
        return this.prisma.cropActivitySchedule.update({
            where: { id },
            data: {
                status: client_1.ActivityStatus.COMPLETED,
                completedAt: new Date(),
                completedById: user.id,
                ...(dto.notes ? { notes: dto.notes } : {}),
            },
        });
    }
    async remove(user, id) {
        const activity = await this.findOneOrThrow(id);
        if ((0, auth_user_util_1.hasActiveRole)(user, client_1.Role.ADVISOR)) {
            if (activity.cropCycle.assignedAdvisorId !== user.id) {
                await this.advisorAssignmentService.assertAdvisorAssignedToFarmer(user.id, activity.cropCycle.plot.farm.ownerId);
            }
        }
        else if ((0, auth_user_util_1.hasActiveRole)(user, client_1.Role.FARMER) || (0, auth_user_util_1.hasActiveRole)(user, client_1.Role.SUPERVISOR)) {
            await (0, supervisor_permission_util_1.assertSupervisorPermission)(this.prisma, user, 'spray', 'entry');
            const ownerId = (0, effective_farmer_util_1.getEffectiveFarmerId)(user);
            if (activity.cropCycle.plot.farm.ownerId !== ownerId || activity.createdByAdvisorId !== user.id) {
                throw new common_1.ForbiddenException('You can only delete activities that you logged yourself.');
            }
        }
        else {
            throw new common_1.ForbiddenException('You do not have permission to delete this activity.');
        }
        this.assertCropCycleNotLocked(activity.cropCycle);
        return this.prisma.cropActivitySchedule.update({ where: { id }, data: { deletedAt: new Date() } });
    }
};
exports.CropActivitySchedulesService = CropActivitySchedulesService;
exports.CropActivitySchedulesService = CropActivitySchedulesService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        crops_service_1.CropsService,
        advisor_assignment_service_1.AdvisorAssignmentService,
        notifications_service_1.NotificationsService,
        chat_service_1.ChatService,
        chat_gateway_1.ChatGateway])
], CropActivitySchedulesService);
//# sourceMappingURL=crop-activity-schedules.service.js.map