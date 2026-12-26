"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CropProblemsService = void 0;
const common_1 = require("@nestjs/common");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const crops_service_1 = require("../crops/crops.service");
const notifications_service_1 = require("../notifications/notifications.service");
const chat_service_1 = require("../chat/chat.service");
const chat_gateway_1 = require("../chat/chat.gateway");
const wallet_service_1 = require("../wallet/wallet.service");
const DETAIL_INCLUDE = {
    photos: true,
    reportedBy: { select: { id: true, name: true, mobile: true, sprayTankSizeL: true } },
    assignedAdvisor: { select: { id: true, name: true, mobile: true } },
    cropCycle: {
        select: {
            id: true,
            cropName: true,
            variety: true,
            stage: true,
            sowingDate: true,
            notes: true,
            plot: { select: { id: true, name: true, farmId: true } },
            spraySchedules: { orderBy: { scheduledDate: 'desc' }, take: 5 },
            fertilizerUsages: { orderBy: { applicationDate: 'desc' }, take: 5 },
            irrigationRecords: { orderBy: { irrigationDate: 'desc' }, take: 5 },
        },
    },
};
let CropProblemsService = class CropProblemsService {
    constructor(prisma, cropsService, notificationsService, chatService, chatGateway, walletService) {
        this.prisma = prisma;
        this.cropsService = cropsService;
        this.notificationsService = notificationsService;
        this.chatService = chatService;
        this.chatGateway = chatGateway;
        this.walletService = walletService;
    }
    async create(user, dto) {
        const cropCycle = await this.cropsService.findOneOrThrow(user, dto.cropCycleId);
        const isOneTime = Boolean(dto.isOneTimeAppointment);
        let targetAdvisorId = null;
        let appointmentFee = 0;
        let paidViaWallet = false;
        if (isOneTime) {
            if (cropCycle.assignedAdvisorId && cropCycle.advisorReviewStatus === client_1.CropAdvisorReviewStatus.ACCEPTED) {
                throw new common_1.BadRequestException('This crop already has an assigned Crop Doctor. One-time appointments are only for unassigned crops.');
            }
            if (!dto.advisorId) {
                throw new common_1.BadRequestException('Please select a Crop Doctor for the one-time appointment.');
            }
            const doctor = await this.prisma.user.findFirst({
                where: { id: dto.advisorId, deletedAt: null },
                select: { id: true, name: true, feePerConsultation: true },
            });
            if (!doctor) {
                throw new common_1.NotFoundException('Selected Crop Doctor not found.');
            }
            targetAdvisorId = doctor.id;
            appointmentFee =
                doctor.feePerConsultation !== null && doctor.feePerConsultation !== undefined
                    ? Number(doctor.feePerConsultation)
                    : 150;
            if (dto.payWithWallet) {
                throw new common_1.BadRequestException('Wallet balance can only be used for Shopping and Farmer Plan.');
            }
        }
        else {
            const activeAssignment = await this.prisma.advisorAssignment.findFirst({
                where: { farmerId: user.id, status: { in: ['ACTIVE', 'PENDING'] }, deletedAt: null },
                orderBy: { startDate: 'desc' },
            });
            targetAdvisorId = cropCycle.assignedAdvisorId || activeAssignment?.advisorId || null;
        }
        const { photoUrls, audioUrl, advisorId: _advId, isOneTimeAppointment: _oneTime, payWithWallet: _payWallet, awaitingMedia, ...rest } = dto;
        const mediaRows = [
            ...(photoUrls ?? []).map((photoUrl) => ({ photoUrl })),
            ...(audioUrl?.trim() ? [{ photoUrl: audioUrl.trim(), caption: 'Farmer Voice Note' }] : []),
        ];
        const problem = await this.prisma.cropProblem.create({
            data: {
                ...rest,
                reportedById: user.id,
                assignedAdvisorId: targetAdvisorId,
                isOneTimeAppointment: isOneTime,
                appointmentFee: isOneTime ? appointmentFee : null,
                paidViaWallet,
                photos: mediaRows.length > 0 ? { create: mediaRows } : undefined,
            },
            include: DETAIL_INCLUDE,
        });
        const shouldNotifyNow = Boolean(targetAdvisorId) && !(isOneTime && awaitingMedia && (!photoUrls || photoUrls.length === 0));
        if (shouldNotifyNow && targetAdvisorId) {
            await this.notificationsService.create(targetAdvisorId, client_1.NotificationType.CROP_PROBLEM_UPDATE, isOneTime ? 'New One-Time Appointment Request' : '⚡ Instant SOS Alert Received', isOneTime
                ? `${user.name} booked a one-time appointment for "${cropCycle.cropName}": "${dto.title}". Please review crop history and send prescription.`
                : `${user.name} reported an Instant SOS problem on adopted crop "${cropCycle.cropName}": "${dto.title}". Priority diagnosis requested.`, { cropProblemId: problem.id, cropCycleId: dto.cropCycleId, isOneTimeAppointment: isOneTime });
        }
        return problem;
    }
    async submitMediaAndSendToDoctor(user, id, dto) {
        const problem = await this.findOneOrThrow(user, id);
        if (problem.reportedById !== user.id) {
            throw new common_1.NotFoundException('Crop problem not found.');
        }
        const cleanPhotos = (dto.photoUrls ?? []).map((u) => u.trim()).filter(Boolean);
        const cleanVideo = dto.videoUrl?.trim() || '';
        const cleanAudio = dto.audioUrl?.trim() || '';
        if (cleanPhotos.length > 0) {
            await this.prisma.cropProblemPhoto.createMany({
                data: cleanPhotos.map((photoUrl) => ({ cropProblemId: id, photoUrl })),
            });
        }
        if (cleanVideo) {
            await this.prisma.cropProblemPhoto.create({
                data: { cropProblemId: id, photoUrl: cleanVideo, caption: 'Crop Video' },
            });
        }
        if (cleanAudio) {
            await this.prisma.cropProblemPhoto.create({
                data: { cropProblemId: id, photoUrl: cleanAudio, caption: 'Farmer Voice Note' },
            });
        }
        const updated = await this.findOneOrThrow(user, id);
        if (problem.assignedAdvisorId) {
            await this.notificationsService.create(problem.assignedAdvisorId, client_1.NotificationType.CROP_PROBLEM_UPDATE, 'New One-Time Appointment Request', `${user.name} uploaded crop photos/video for "${problem.title}". Please review crop history and send prescription.`, { cropProblemId: id, cropCycleId: problem.cropCycleId, isOneTimeAppointment: true });
        }
        return updated;
    }
    async findAllForFarmer(user) {
        const problems = await this.prisma.cropProblem.findMany({
            where: { reportedById: user.id, deletedAt: null },
            include: DETAIL_INCLUDE,
            orderBy: { createdAt: 'desc' },
        });
        const cycleIds = Array.from(new Set(problems.map((p) => p.cropCycleId).filter(Boolean)));
        const linkedSchedules = cycleIds.length > 0
            ? await this.prisma.spraySchedule.findMany({
                where: {
                    cropCycleId: { in: cycleIds },
                    notes: { contains: '[CROP_PROBLEM:' },
                },
                select: { id: true, status: true, notes: true },
            })
            : [];
        return problems.map((p) => {
            const match = linkedSchedules.find((s) => s.notes?.includes(`[CROP_PROBLEM:${p.id}]`));
            return {
                ...p,
                doseCompleted: match ? match.status === 'COMPLETED' : true,
            };
        });
    }
    async findAllForAdvisor(user) {
        const juniorDoctors = await this.prisma.user.findMany({
            where: { seniorDoctorId: user.id, deletedAt: null },
            select: { id: true },
        });
        const juniorIds = juniorDoctors.map((j) => j.id);
        return this.prisma.cropProblem.findMany({
            where: {
                OR: [
                    { assignedAdvisorId: user.id },
                    ...(juniorIds.length > 0 ? [{ forwardedFromJuniorId: { in: juniorIds } }] : []),
                ],
                deletedAt: null,
            },
            include: DETAIL_INCLUDE,
            orderBy: { createdAt: 'desc' },
        });
    }
    async findOneOrThrow(user, id) {
        const problem = await this.prisma.cropProblem.findFirst({
            where: { id, deletedAt: null },
            include: DETAIL_INCLUDE,
        });
        if (!problem ||
            (user.role !== client_1.Role.ADMIN &&
                user.role !== client_1.Role.SUPER_ADMIN &&
                problem.reportedById !== user.id &&
                problem.assignedAdvisorId !== user.id)) {
            throw new common_1.NotFoundException('Crop problem not found.');
        }
        return problem;
    }
    async pickSprayInsertDate(cropCycleId) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);
        const dayAfterTomorrow = new Date(today);
        dayAfterTomorrow.setDate(dayAfterTomorrow.getDate() + 2);
        const conflict = await this.prisma.spraySchedule.findFirst({
            where: {
                cropCycleId,
                deletedAt: null,
                scheduledDate: { gte: today, lt: dayAfterTomorrow },
            },
        });
        if (conflict) {
            const pushedDate = new Date(today);
            pushedDate.setDate(pushedDate.getDate() + 3);
            return pushedDate;
        }
        return tomorrow;
    }
    async startReview(user, id) {
        const problem = await this.findOneOrThrow(user, id);
        if (problem.assignedAdvisorId !== user.id) {
            throw new common_1.NotFoundException('Crop problem not found.');
        }
        if (problem.status !== client_1.CropProblemStatus.REPORTED) {
            return problem;
        }
        const updated = await this.prisma.cropProblem.update({
            where: { id },
            data: {
                status: client_1.CropProblemStatus.UNDER_REVIEW,
                underReviewAt: new Date(),
            },
            include: DETAIL_INCLUDE,
        });
        await this.notificationsService.create(problem.reportedById, client_1.NotificationType.CROP_PROBLEM_UPDATE, 'Request Under Review', `Dr. ${user.name} is reviewing your request "${problem.title}".`, { cropProblemId: id, status: client_1.CropProblemStatus.UNDER_REVIEW });
        this.chatGateway.server
            .to((0, chat_gateway_1.userRoom)(problem.reportedById))
            .emit('crop_problem_updated', { farmerId: problem.reportedById, cropProblemId: id, status: client_1.CropProblemStatus.UNDER_REVIEW });
        return updated;
    }
    async respond(user, id, dto) {
        const problem = await this.findOneOrThrow(user, id);
        if (problem.assignedAdvisorId !== user.id) {
            throw new common_1.NotFoundException('Crop problem not found.');
        }
        const { followUpDate, status, advisorAudioUrl, ...rest } = dto;
        const isOneTime = Boolean(problem.isOneTimeAppointment);
        const wasUnanswered = problem.status === client_1.CropProblemStatus.REPORTED || problem.status === client_1.CropProblemStatus.UNDER_REVIEW;
        if (!wasUnanswered) {
            throw new common_1.BadRequestException('This problem record is already resolved and cannot be edited.');
        }
        const nextStatus = isOneTime ? client_1.CropProblemStatus.CLOSED : (status ?? client_1.CropProblemStatus.ADVISOR_RESPONDED);
        if (advisorAudioUrl?.trim()) {
            await this.prisma.cropProblemPhoto.create({
                data: {
                    cropProblemId: id,
                    photoUrl: advisorAudioUrl.trim(),
                    caption: 'ADVISOR_SOLUTION_AUDIO',
                },
            });
        }
        const updated = await this.prisma.cropProblem.update({
            where: { id },
            data: {
                ...rest,
                status: nextStatus,
                followUpDate: followUpDate ? new Date(followUpDate) : undefined,
                resolvedAt: nextStatus === client_1.CropProblemStatus.RESOLVED || nextStatus === client_1.CropProblemStatus.CLOSED ? new Date() : undefined,
                closedAt: nextStatus === client_1.CropProblemStatus.CLOSED ? new Date() : undefined,
            },
            include: DETAIL_INCLUDE,
        });
        const fee = Number(problem.appointmentFee ?? 0);
        if (isOneTime && wasUnanswered && Boolean(problem.paidViaWallet) && fee > 0 && this.walletService) {
            const appSettings = await this.prisma.appSetting.findUnique({ where: { id: 'default' } });
            const adminFeePercent = Number(appSettings?.advisorAdminFeePercent ?? 10.0);
            const adminFee = Math.round(fee * (adminFeePercent / 100));
            const netFee = Math.max(0, fee - adminFee);
            if (netFee > 0) {
                await this.walletService.credit(user.id, netFee, `Quick Consultation fee (Net: ₹${netFee}, Doctor Fee: ₹${fee}, Admin Fee: ${adminFeePercent}%) for Quick Consult plan "${problem.title}"`, { relatedUserId: problem.reportedById });
            }
        }
        const insertedScheduleDate = null;
        await this.notificationsService.create(problem.reportedById, client_1.NotificationType.CROP_PROBLEM_UPDATE, isOneTime ? 'Prescription Ready - Request Closed' : '✅ SOS Solution Ready!', isOneTime
            ? `Dr. ${user.name} sent your prescription for "${problem.title}". Remedy: ${dto.advisorResponse ?? 'Check app for details'}. This request is now closed and you can rate the doctor.`
            : `Dr. ${user.name} sent the solution for "${problem.title}". Tap "Solution" to view, mark as done, and rate the doctor.`, { cropProblemId: id, action: 'CONFIRM_REVIEW', status: nextStatus });
        const chatText = dto.advisorResponse;
        const message = await this.chatService.sendMessage(user, problem.reportedById, chatText);
        this.chatGateway.server.to((0, chat_gateway_1.userRoom)(user.id)).to((0, chat_gateway_1.userRoom)(problem.reportedById)).emit('new_message', message);
        return { ...updated, insertedScheduleDate };
    }
    async updateStatus(user, id, dto) {
        const problem = await this.findOneOrThrow(user, id);
        const updated = await this.prisma.cropProblem.update({
            where: { id },
            data: {
                status: dto.status,
                resolvedAt: dto.status === client_1.CropProblemStatus.RESOLVED ? new Date() : undefined,
            },
            include: DETAIL_INCLUDE,
        });
        const isResolved = dto.status === client_1.CropProblemStatus.RESOLVED;
        const titleText = isResolved ? '✅ Problem Solved' : `Problem Status: ${dto.status}`;
        const bodyText = isResolved
            ? `Your reported crop problem "${problem.title}" has been marked as RESOLVED by ${user.name || 'Admin'}.`
            : `Your reported crop problem "${problem.title}" status is now ${dto.status}.`;
        await this.notificationsService.create(problem.reportedById, client_1.NotificationType.CROP_PROBLEM_UPDATE, titleText, bodyText, { cropProblemId: id, status: dto.status });
        const chatText = isResolved
            ? `✓ Problem Solved: Your crop problem "${problem.title}" has been resolved.`
            : `Problem Status Update: "${problem.title}" is now ${dto.status}.`;
        try {
            const message = await this.chatService.sendMessage(user, problem.reportedById, chatText);
            this.chatGateway.server.to((0, chat_gateway_1.userRoom)(user.id)).to((0, chat_gateway_1.userRoom)(problem.reportedById)).emit('new_message', message);
        }
        catch { }
        try {
            const adminMsg = await this.prisma.adminChatMessage.create({
                data: {
                    farmerId: problem.reportedById,
                    adminId: user.id,
                    senderRole: user.role === client_1.Role.ADMIN || user.role === client_1.Role.SUPER_ADMIN ? user.role : client_1.Role.ADMIN,
                    message: chatText,
                    isReadByFarmer: false,
                    isReadByAdmin: true,
                },
            });
            this.chatGateway.server
                .to((0, chat_gateway_1.userRoom)(problem.reportedById))
                .to('role:ADMIN_DESK')
                .emit('admin_chat_message', adminMsg);
        }
        catch { }
        this.chatGateway.server
            .to((0, chat_gateway_1.userRoom)(problem.reportedById))
            .to('role:ADMIN_DESK')
            .emit('crop_problem_updated', { farmerId: problem.reportedById, cropProblemId: id, status: dto.status });
        return updated;
    }
    async sendReminder(user, id) {
        const problem = await this.findOneOrThrow(user, id);
        if (problem.reportedById !== user.id) {
            throw new common_1.NotFoundException('Crop problem not found.');
        }
        if (problem.status !== client_1.CropProblemStatus.REPORTED && problem.status !== client_1.CropProblemStatus.UNDER_REVIEW) {
            throw new common_1.BadRequestException('Reminder can only be sent while the request is awaiting doctor response.');
        }
        if (!problem.assignedAdvisorId) {
            throw new common_1.BadRequestException('No Crop Doctor is assigned to this request.');
        }
        const twoHoursMs = 2 * 60 * 60 * 1000;
        const baseTime = (problem.lastReminderAt ? new Date(problem.lastReminderAt) : new Date(problem.createdAt)).getTime();
        const elapsedMs = Date.now() - baseTime;
        if (elapsedMs < twoHoursMs) {
            const minutesLeft = Math.ceil((twoHoursMs - elapsedMs) / 60000);
            throw new common_1.BadRequestException(`You can send an urgent reminder after 2 hours. Please wait ${minutesLeft} more minutes.`);
        }
        const updated = await this.prisma.cropProblem.update({
            where: { id },
            data: {
                lastReminderAt: new Date(),
                reminderCount: { increment: 1 },
            },
            include: DETAIL_INCLUDE,
        });
        await this.notificationsService.create(problem.assignedAdvisorId, client_1.NotificationType.CROP_PROBLEM_UPDATE, 'Urgent Appointment Reminder', `${user.name} sent an urgent reminder for "${problem.title}". Please review and send your solution soon.`, { cropProblemId: id, isReminder: true });
        return updated;
    }
    async cancelAndRefund(user, id) {
        const problem = await this.findOneOrThrow(user, id);
        if (problem.reportedById !== user.id) {
            throw new common_1.NotFoundException('Crop problem not found.');
        }
        if (problem.status !== client_1.CropProblemStatus.REPORTED && problem.status !== client_1.CropProblemStatus.UNDER_REVIEW) {
            throw new common_1.BadRequestException('Only unanswered requests can be cancelled.');
        }
        const twentyFourHoursMs = 24 * 60 * 60 * 1000;
        const elapsedMs = Date.now() - new Date(problem.createdAt).getTime();
        if (elapsedMs < twentyFourHoursMs) {
            const hoursLeft = Math.ceil((twentyFourHoursMs - elapsedMs) / (60 * 60 * 1000));
            throw new common_1.BadRequestException(`Cancel and refund is available if the doctor does not reply within 24 hours. Please wait ${hoursLeft} more hour(s).`);
        }
        const fee = Number(problem.appointmentFee ?? 0);
        const shouldRefund = fee > 0 && !problem.refundedAt;
        const updated = await this.prisma.cropProblem.update({
            where: { id },
            data: {
                status: client_1.CropProblemStatus.CANCELLED,
                cancelledAt: new Date(),
                closedAt: new Date(),
                ...(shouldRefund ? { refundedAt: new Date(), refundAmount: fee } : {}),
            },
            include: DETAIL_INCLUDE,
        });
        await this.notificationsService.create(user.id, client_1.NotificationType.CROP_PROBLEM_UPDATE, 'Appointment Cancelled & Refund Initiated', shouldRefund
            ? `Your appointment "${problem.title}" was cancelled. Real-money payment of ₹${fee} will be refunded to your original payment account.`
            : `Your appointment "${problem.title}" was cancelled after 24 hours without a reply.`, { cropProblemId: id, status: client_1.CropProblemStatus.CANCELLED, refundAmount: shouldRefund ? fee : 0 });
        if (problem.assignedAdvisorId) {
            await this.notificationsService.create(problem.assignedAdvisorId, client_1.NotificationType.CROP_PROBLEM_UPDATE, 'Appointment Cancelled (24h Timeout)', `${user.name} cancelled "${problem.title}" because no reply was sent within 24 hours.`, { cropProblemId: id, status: client_1.CropProblemStatus.CANCELLED });
        }
        return updated;
    }
    async rate(user, id, dto) {
        const problem = await this.findOneOrThrow(user, id);
        if (problem.reportedById !== user.id) {
            throw new common_1.NotFoundException('Crop problem not found.');
        }
        if (problem.status !== client_1.CropProblemStatus.ADVISOR_RESPONDED &&
            problem.status !== client_1.CropProblemStatus.RESOLVED &&
            problem.status !== client_1.CropProblemStatus.CLOSED) {
            throw new common_1.BadRequestException('You can rate the doctor only after they send a solution.');
        }
        const updated = await this.prisma.cropProblem.update({
            where: { id },
            data: {
                farmerRating: dto.rating,
                farmerFeedback: dto.feedback?.trim() || null,
                status: problem.isOneTimeAppointment ? client_1.CropProblemStatus.CLOSED : client_1.CropProblemStatus.RESOLVED,
                resolvedAt: problem.resolvedAt ?? new Date(),
            },
            include: DETAIL_INCLUDE,
        });
        await this.prisma.cropActivitySchedule.create({
            data: {
                cropCycleId: problem.cropCycleId,
                activityType: 'SPRAY',
                title: `SOS Done: ${problem.recommendedProduct?.trim() || problem.title || 'Doctor Solution'}`,
                description: problem.advisorResponse || 'Doctor SOS solution applied by farmer.',
                scheduledDate: new Date(),
                status: 'COMPLETED',
                completedAt: new Date(),
                completedById: user.id,
                createdByAdvisorId: problem.assignedAdvisorId || user.id,
                notes: `[SOS_LOG:${id}] Rating: ${dto.rating}/5${dto.feedback?.trim() ? ` · ${dto.feedback.trim()}` : ''}`,
            },
        });
        try {
            const sosMedia = await this.prisma.cropProblemPhoto.findMany({
                where: { cropProblemId: id },
                select: { photoUrl: true },
            });
            for (const m of sosMedia) {
                const rawUrl = String(m.photoUrl || '');
                const idx = rawUrl.indexOf('/uploads/');
                if (idx !== -1) {
                    const relPath = rawUrl.slice(idx + '/uploads/'.length).split('?')[0].replace(/^\/+/, '');
                    const absPath = path.resolve(process.cwd(), 'uploads', relPath);
                    const uploadsRoot = path.resolve(process.cwd(), 'uploads');
                    if (absPath.startsWith(uploadsRoot) && fs.existsSync(absPath)) {
                        fs.unlinkSync(absPath);
                    }
                }
            }
            await this.prisma.cropProblemPhoto.deleteMany({ where: { cropProblemId: id } });
        }
        catch {
        }
        if (problem.assignedAdvisorId) {
            await this.notificationsService.create(problem.assignedAdvisorId, client_1.NotificationType.CROP_PROBLEM_UPDATE, '⭐ Farmer Feedback & Rating Received', `${user.name} rated your solution ${dto.rating}/5 stars${dto.feedback ? `: "${dto.feedback}"` : ''}.`, { cropProblemId: id, rating: dto.rating });
        }
        return updated;
    }
    async forwardToSeniorDoctor(user, id) {
        const problem = await this.findOneOrThrow(user, id);
        const doctor = await this.prisma.user.findUnique({
            where: { id: user.id },
            select: { id: true, name: true, seniorDoctorId: true },
        });
        if (!doctor?.seniorDoctorId) {
            throw new common_1.BadRequestException('You do not have a Senior Doctor assigned.');
        }
        const updated = await this.prisma.cropProblem.update({
            where: { id },
            data: {
                assignedAdvisorId: doctor.seniorDoctorId,
                forwardedFromJuniorId: doctor.id,
                forwardedToSeniorAt: new Date(),
            },
            include: DETAIL_INCLUDE,
        });
        await this.notificationsService.create(doctor.seniorDoctorId, client_1.NotificationType.CROP_PROBLEM_UPDATE, '🚨 Crop Problem Forwarded by Junior Doctor', `Junior Doctor ${doctor.name} forwarded problem "${problem.title}" to you for resolution.`, { cropProblemId: id, juniorDoctorId: doctor.id });
        return updated;
    }
};
exports.CropProblemsService = CropProblemsService;
exports.CropProblemsService = CropProblemsService = __decorate([
    (0, common_1.Injectable)(),
    __param(5, (0, common_1.Optional)()),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        crops_service_1.CropsService,
        notifications_service_1.NotificationsService,
        chat_service_1.ChatService,
        chat_gateway_1.ChatGateway,
        wallet_service_1.WalletService])
], CropProblemsService);
//# sourceMappingURL=crop-problems.service.js.map