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
exports.LabourService = void 0;
const common_1 = require("@nestjs/common");
const argon2 = __importStar(require("argon2"));
const prisma_service_1 = require("../prisma/prisma.service");
const client_1 = require("@prisma/client");
const notifications_service_1 = require("../notifications/notifications.service");
const effective_farmer_util_1 = require("../../common/utils/effective-farmer.util");
const auth_user_util_1 = require("../../common/utils/auth-user.util");
const supervisor_permission_util_1 = require("../../common/utils/supervisor-permission.util");
let LabourService = class LabourService {
    constructor(prisma, notificationsService) {
        this.prisma = prisma;
        this.notificationsService = notificationsService;
    }
    async searchByMobile(mobile) {
        const rawDigits = mobile ? mobile.replace(/\D/g, '') : '';
        const cleanMobile = rawDigits.slice(-10);
        if (!cleanMobile || cleanMobile.length !== 10) {
            return { exists: false, user: null, profiles: [] };
        }
        const users = await this.prisma.user.findMany({
            where: {
                OR: [
                    { mobile: cleanMobile },
                    { mobile: `+91${cleanMobile}` },
                    { mobile: { endsWith: cleanMobile } },
                ],
            },
            select: {
                id: true,
                kingId: true,
                mobile: true,
                name: true,
                photoUrl: true,
                village: true,
                district: true,
                state: true,
            },
            take: 5,
        });
        const userIds = users.map((u) => u.id);
        const primaryUser = users[0] || null;
        const dbProfiles = await this.prisma.labourWorker.findMany({
            where: {
                OR: [
                    { mobile: cleanMobile },
                    { mobile: `+91${cleanMobile}` },
                    { mobile: { endsWith: cleanMobile } },
                    ...(userIds.length > 0 ? [{ userId: { in: userIds } }] : []),
                ],
                deletedAt: null,
            },
            include: {
                farmer: { select: { id: true, name: true, village: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 20,
        });
        const profileMap = new Map();
        for (const u of users) {
            if (u.name?.trim()) {
                const key = u.name.trim().toLowerCase();
                profileMap.set(key, {
                    id: `user-${u.id}`,
                    name: u.name.trim(),
                    relation: 'Head / Self',
                    mobile: `XXXXXX${cleanMobile.slice(-4)}`,
                    address: [u.district, u.state].filter(Boolean).join(', ') || null,
                    photoUrl: u.photoUrl,
                    defaultRate: null,
                    defaultUnit: 'Days',
                });
            }
        }
        for (const p of dbProfiles) {
            if (!p.name?.trim())
                continue;
            const key = p.name.trim().toLowerCase();
            if (!profileMap.has(key)) {
                profileMap.set(key, {
                    id: p.id,
                    name: p.name.trim(),
                    relation: p.relation || 'Member',
                    mobile: `XXXXXX${cleanMobile.slice(-4)}`,
                    address: null,
                    photoUrl: p.photoUrl,
                    defaultRate: null,
                    defaultUnit: p.defaultUnit || 'Days',
                    farmerName: null,
                });
            }
        }
        const profiles = Array.from(profileMap.values());
        return {
            exists: users.length > 0 || profiles.length > 0,
            user: primaryUser
                ? { id: primaryUser.id, kingId: primaryUser.kingId, name: primaryUser.name, photoUrl: primaryUser.photoUrl }
                : null,
            profiles,
        };
    }
    assertSupervisorLabourAccess(user, mode) {
        return (0, supervisor_permission_util_1.assertSupervisorPermission)(this.prisma, user, 'labour', mode);
    }
    async createWorker(user, dto) {
        await (0, supervisor_permission_util_1.assertSupervisorPermission)(this.prisma, user, 'labour', 'entry');
        let farmerId = (0, effective_farmer_util_1.getEffectiveFarmerId)(user);
        if ((0, auth_user_util_1.hasActiveRole)(user, client_1.Role.LABOUR)) {
            const myWorkerRecord = await this.prisma.labourWorker.findFirst({
                where: {
                    OR: [
                        { userId: user.id },
                        ...(user.mobile ? [{ mobile: user.mobile }] : []),
                    ],
                    deletedAt: null,
                },
            });
            if (myWorkerRecord?.farmerId) {
                farmerId = myWorkerRecord.farmerId;
            }
        }
        let userId = undefined;
        let sharedAddress = dto.address?.trim() || null;
        if (dto.mobile?.trim()) {
            const cleanMobile = dto.mobile.trim();
            const duplicateNameWorker = await this.prisma.labourWorker.findFirst({
                where: {
                    farmerId,
                    mobile: cleanMobile,
                    name: { equals: dto.name.trim(), mode: 'insensitive' },
                    deletedAt: null,
                },
            });
            if (duplicateNameWorker) {
                throw new common_1.BadRequestException(`Worker "${dto.name}" is already registered under mobile ${cleanMobile}. Duplicate names are not allowed.`);
            }
            const existingUser = await this.prisma.user.findFirst({
                where: { mobile: cleanMobile, deletedAt: null },
                select: { id: true, kingId: true, role: true, roles: true, passwordHash: true, photoUrl: true },
            });
            if (existingUser) {
                userId = existingUser.id;
                const nextRoles = Array.from(new Set([...(existingUser.roles || []), existingUser.role, client_1.Role.LABOUR].filter(Boolean)));
                const isPureWorkerOrNoPass = !existingUser.passwordHash ||
                    (existingUser.role === client_1.Role.LABOUR && nextRoles.every((r) => r === client_1.Role.LABOUR || r === client_1.Role.CUSTOMER));
                const workerPasswordHash = isPureWorkerOrNoPass ? await argon2.hash('12345678') : undefined;
                await this.prisma.user.update({
                    where: { id: existingUser.id },
                    data: {
                        roles: nextRoles,
                        ...(existingUser.role === client_1.Role.CUSTOMER ? { role: client_1.Role.LABOUR } : {}),
                        ...(workerPasswordHash ? { passwordHash: workerPasswordHash } : {}),
                        ...(!existingUser.kingId && !existingUser.photoUrl && dto.photoUrl?.trim()
                            ? { photoUrl: dto.photoUrl.trim() }
                            : {}),
                    },
                });
            }
            if (!sharedAddress) {
                const existingWithAddress = await this.prisma.labourWorker.findFirst({
                    where: { mobile: cleanMobile, address: { not: null } },
                });
                if (existingWithAddress?.address) {
                    sharedAddress = existingWithAddress.address;
                }
            }
        }
        const worker = await this.prisma.labourWorker.create({
            data: {
                farmerId,
                farmId: dto.farmId,
                userId,
                name: dto.name,
                mobile: dto.mobile?.trim() || null,
                address: dto.address?.trim() || null,
                photoUrl: dto.photoUrl?.trim() || null,
                relation: dto.relation?.trim() || null,
                defaultDailyWage: dto.defaultRate !== undefined ? dto.defaultRate : null,
                defaultRate: dto.defaultRate !== undefined ? dto.defaultRate : null,
                defaultUnit: dto.defaultUnit || 'DAILY',
                notes: dto.notes?.trim() || null,
            },
            include: {
                user: { select: { id: true, mobile: true } },
            },
        });
        const openingAmt = Number(dto.openingBalance || 0);
        if (openingAmt > 0) {
            if (dto.openingBalanceType === 'RECEIVABLE') {
                await this.prisma.labourPayment.create({
                    data: {
                        farmerId,
                        workerId: worker.id,
                        paymentDate: new Date(),
                        amount: openingAmt,
                        paymentMode: client_1.PaymentMode.CASH,
                        notes: 'Opening Advance Balance (Receivable)',
                        recordedById: user.id,
                    },
                });
            }
            else {
                await this.prisma.labourWorkEntry.create({
                    data: {
                        farmerId,
                        workerId: worker.id,
                        farmId: dto.farmId || null,
                        workDate: new Date(),
                        workType: 'Opening Balance (Payable)',
                        unit: 'FIXED',
                        quantity: 1,
                        rate: openingAmt,
                        totalAmount: openingAmt,
                        notes: 'Opening Pending Balance',
                        recordedById: user.id,
                    },
                });
            }
        }
        return worker;
    }
    async getWorkersForFarmer(user) {
        await (0, supervisor_permission_util_1.assertSupervisorPermission)(this.prisma, user, 'labour', 'view');
        let farmerId = (0, effective_farmer_util_1.getEffectiveFarmerId)(user);
        if ((0, auth_user_util_1.hasActiveRole)(user, client_1.Role.LABOUR)) {
            const myWorkerRecord = await this.prisma.labourWorker.findFirst({
                where: {
                    OR: [
                        { userId: user.id },
                        ...(user.mobile ? [{ mobile: user.mobile }] : []),
                    ],
                    deletedAt: null,
                },
            });
            if (myWorkerRecord?.farmerId) {
                farmerId = myWorkerRecord.farmerId;
            }
        }
        const workers = await this.prisma.labourWorker.findMany({
            where: { farmerId, deletedAt: null },
            include: {
                user: { select: { id: true, kingId: true, photoUrl: true } },
                workEntries: { where: { deletedAt: null } },
                payments: { where: { deletedAt: null } },
            },
            orderBy: { createdAt: 'desc' },
        });
        const mobileTenSet = new Set();
        const mobileQueries = [];
        workers.forEach((w) => {
            if (!w.user && w.mobile) {
                const clean = w.mobile.replace(/\D/g, '').slice(-10);
                if (clean.length === 10 && !mobileTenSet.has(clean)) {
                    mobileTenSet.add(clean);
                    mobileQueries.push(clean, `+91${clean}`, `91${clean}`, `0${clean}`);
                }
            }
        });
        const userByMobile10 = new Map();
        if (mobileQueries.length > 0) {
            const matchedUsers = await this.prisma.user.findMany({
                where: { mobile: { in: mobileQueries }, deletedAt: null },
                select: { id: true, mobile: true, kingId: true, photoUrl: true },
            });
            matchedUsers.forEach((u) => {
                const clean = (u.mobile || '').replace(/\D/g, '').slice(-10);
                if (clean.length === 10 && !userByMobile10.has(clean)) {
                    userByMobile10.set(clean, { id: u.id, kingId: u.kingId, photoUrl: u.photoUrl });
                }
            });
        }
        const mapped = workers.map((w) => {
            const totalEarned = w.workEntries.reduce((sum, e) => sum + Number(e.totalAmount), 0);
            const totalPaid = w.payments.reduce((sum, p) => sum + Number(p.amount), 0);
            const pendingBalance = totalEarned - totalPaid;
            let latestMs = w.createdAt ? new Date(w.createdAt).getTime() : 0;
            for (const e of w.workEntries) {
                const ms = new Date(e.createdAt || e.workDate).getTime();
                if (ms > latestMs)
                    latestMs = ms;
            }
            for (const p of w.payments) {
                const ms = new Date(p.createdAt || p.paymentDate).getTime();
                if (ms > latestMs)
                    latestMs = ms;
            }
            const clean = (w.mobile || '').replace(/\D/g, '').slice(-10);
            const resolvedUser = w.user ?? (clean.length === 10 ? userByMobile10.get(clean) : undefined);
            const globalPhotoUrl = resolvedUser?.photoUrl || w.photoUrl || null;
            const hasKingId = Boolean(resolvedUser?.kingId);
            const { workEntries, payments, user: _u, ...rest } = w;
            return {
                ...rest,
                photoUrl: globalPhotoUrl,
                hasKingId,
                totalEarned,
                totalPaid,
                pendingBalance,
                lastTransactionAt: new Date(latestMs).toISOString(),
            };
        });
        return mapped.sort((a, b) => new Date(b.lastTransactionAt).getTime() - new Date(a.lastTransactionAt).getTime());
    }
    async updateWorker(user, id, dto) {
        await (0, supervisor_permission_util_1.assertSupervisorPermission)(this.prisma, user, 'labour', 'entry');
        const existing = await this.prisma.labourWorker.findFirst({
            where: { id, deletedAt: null },
        });
        if (!existing) {
            throw new common_1.NotFoundException('Worker not found');
        }
        const isAdmin = (0, auth_user_util_1.hasActiveRole)(user, client_1.Role.ADMIN) || (0, auth_user_util_1.hasActiveRole)(user, client_1.Role.SUPER_ADMIN);
        const isSelfWorker = existing.userId === user.id || (existing.mobile && existing.mobile === user.mobile);
        if (!isAdmin && existing.farmerId !== (0, effective_farmer_util_1.getEffectiveFarmerId)(user) && !isSelfWorker) {
            throw new common_1.ForbiddenException('You can only update workers belonging to your own farm.');
        }
        let userId = existing.userId;
        const cleanMobile = dto.mobile !== undefined ? (dto.mobile?.trim() || null) : existing.mobile;
        if (dto.mobile !== undefined) {
            if (cleanMobile) {
                const existingUser = await this.prisma.user.findFirst({
                    where: { mobile: cleanMobile, deletedAt: null },
                    select: { id: true },
                });
                userId = existingUser?.id ?? null;
            }
            else {
                userId = null;
            }
        }
        const clean10 = cleanMobile ? cleanMobile.replace(/\D/g, '').slice(-10) : '';
        const linkedUser = userId
            ? await this.prisma.user.findUnique({
                where: { id: userId },
                select: { id: true, kingId: true, photoUrl: true },
            })
            : clean10.length === 10
                ? await this.prisma.user.findFirst({
                    where: {
                        deletedAt: null,
                        OR: [
                            { mobile: clean10 },
                            { mobile: `+91${clean10}` },
                            { mobile: { endsWith: clean10 } },
                        ],
                    },
                    select: { id: true, kingId: true, photoUrl: true },
                })
                : null;
        const isPhotoLockedByKingId = Boolean(linkedUser?.kingId) && user.id !== linkedUser?.id;
        const allowPhotoEdit = dto.photoUrl !== undefined && !isPhotoLockedByKingId;
        const updatedWorker = await this.prisma.labourWorker.update({
            where: { id },
            data: {
                userId,
                ...(dto.name && { name: dto.name.trim() }),
                ...(dto.mobile !== undefined && { mobile: dto.mobile?.trim() || null }),
                ...(dto.address !== undefined && { address: dto.address?.trim() || null }),
                ...(allowPhotoEdit && { photoUrl: dto.photoUrl?.trim() || null }),
                ...(dto.relation !== undefined && { relation: dto.relation?.trim() || null }),
                ...(dto.defaultRate !== undefined && { defaultRate: dto.defaultRate }),
                ...(dto.defaultUnit && { defaultUnit: dto.defaultUnit }),
                ...(dto.notes !== undefined && { notes: dto.notes?.trim() || null }),
            },
            include: {
                user: { select: { id: true, mobile: true, kingId: true, name: true, photoUrl: true } },
            },
        });
        if (allowPhotoEdit && userId && (!linkedUser?.kingId || user.id === linkedUser.id)) {
            const sharedCount = await this.prisma.labourWorker.count({
                where: { userId, deletedAt: null },
            });
            if (sharedCount <= 1 || updatedWorker.relation === 'Head / Self') {
                await this.prisma.user.update({
                    where: { id: userId },
                    data: { photoUrl: dto.photoUrl?.trim() || null },
                }).catch(() => { });
            }
        }
        return updatedWorker;
    }
    async deleteWorker(user, id) {
        await (0, supervisor_permission_util_1.assertSupervisorPermission)(this.prisma, user, 'labour', 'entry');
        const existing = await this.prisma.labourWorker.findFirst({
            where: { id, deletedAt: null },
        });
        if (!existing) {
            throw new common_1.NotFoundException('Worker not found');
        }
        const isAdmin = (0, auth_user_util_1.hasActiveRole)(user, client_1.Role.ADMIN) || (0, auth_user_util_1.hasActiveRole)(user, client_1.Role.SUPER_ADMIN);
        if (!isAdmin && existing.farmerId !== (0, effective_farmer_util_1.getEffectiveFarmerId)(user)) {
            throw new common_1.ForbiddenException('You can only delete workers belonging to your own farm.');
        }
        return this.prisma.labourWorker.update({
            where: { id },
            data: { deletedAt: new Date() },
        });
    }
    async createWorkEntry(farmerId, recordedById, dto) {
        const worker = await this.prisma.labourWorker.findFirst({
            where: { id: dto.workerId, farmerId, deletedAt: null },
        });
        if (!worker) {
            throw new common_1.BadRequestException('Labour worker not found or does not belong to farmer.');
        }
        const isLeave = String(dto.workType || '').trim().toLowerCase().includes('leave') || String(dto.workType || '').trim().toLowerCase() === 'absent';
        const effectiveRate = isLeave ? 0 : dto.rate;
        const effectiveQty = dto.quantity || 1;
        const totalAmount = isLeave ? 0 : effectiveQty * effectiveRate;
        const targetCropCycleIds = isLeave
            ? []
            : dto.cropCycleIds?.length
                ? Array.from(new Set(dto.cropCycleIds.filter(Boolean)))
                : dto.cropCycleId
                    ? [dto.cropCycleId]
                    : [];
        const primaryCropCycleId = isLeave ? null : (targetCropCycleIds[0] || dto.cropCycleId || null);
        const workEntry = await this.prisma.labourWorkEntry.create({
            data: {
                farmerId,
                workerId: dto.workerId,
                farmId: dto.farmId || worker.farmId,
                plotId: isLeave ? null : dto.plotId,
                cropCycleId: primaryCropCycleId,
                workDate: new Date(dto.workDate),
                workType: isLeave ? 'Leave / Absent' : dto.workType,
                unit: dto.unit || 'Days',
                quantity: effectiveQty,
                rate: effectiveRate,
                totalAmount,
                notes: dto.notes?.trim() || null,
                recordedById,
            },
            include: {
                worker: { select: { id: true, name: true } },
            },
        });
        if (targetCropCycleIds.length > 0) {
            try {
                let labourCat = await this.prisma.expenseCategory.findFirst({
                    where: {
                        OR: [
                            { key: { contains: 'labour', mode: 'insensitive' } },
                            { labelEn: { contains: 'Labour', mode: 'insensitive' } },
                            { labelHi: { contains: 'मजदूरी', mode: 'insensitive' } },
                        ],
                    },
                });
                if (!labourCat) {
                    labourCat = await this.prisma.expenseCategory.findFirst({ where: { isActive: true } });
                }
                if (labourCat) {
                    const plotCount = targetCropCycleIds.length;
                    const perPlotAmt = Math.round((totalAmount / plotCount) * 100) / 100;
                    for (let i = 0; i < plotCount; i++) {
                        const cycleId = targetCropCycleIds[i];
                        const splitAmt = i === plotCount - 1
                            ? Math.round((totalAmount - perPlotAmt * (plotCount - 1)) * 100) / 100
                            : perPlotAmt;
                        if (splitAmt <= 0 && totalAmount > 0)
                            continue;
                        const cropCycle = await this.prisma.cropCycle.findUnique({
                            where: { id: cycleId },
                            include: { plot: { select: { farmId: true } } },
                        });
                        if (!cropCycle)
                            continue;
                        const splitLabel = plotCount > 1 ? ` (Split ${i + 1}/${plotCount} plots)` : '';
                        await this.prisma.expense.create({
                            data: {
                                farmId: cropCycle.plot.farmId,
                                plotId: cropCycle.plotId,
                                cropCycleId: cycleId,
                                categoryId: labourCat.id,
                                amount: splitAmt,
                                expenseDate: new Date(dto.workDate),
                                notes: `👷 Labour Work: ${dto.workType} (${worker.name}) - ${dto.quantity} ${dto.unit} @ ₹${dto.rate}${splitLabel}`,
                                paymentMode: client_1.PaymentMode.CASH,
                                recordedById,
                            },
                        });
                    }
                }
            }
            catch (err) {
                console.error('Failed to auto-record crop expense for labour work entry:', err);
            }
        }
        if (worker.userId && this.notificationsService) {
            try {
                const farmer = await this.prisma.user.findUnique({
                    where: { id: farmerId },
                    select: { name: true },
                });
                await this.notificationsService.create(worker.userId, client_1.NotificationType.SYSTEM, 'New Work Entry Recorded', `${farmer?.name || 'Farmer'} recorded ${dto.workType} (${dto.quantity} ${dto.unit}) for ₹${totalAmount}.`, { kind: 'LABOUR_WORK_ENTRY', route: '/(user)/(tabs)' });
            }
            catch {
            }
        }
        return workEntry;
    }
    async getWorkEntries(farmerId, workerId) {
        return this.prisma.labourWorkEntry.findMany({
            where: {
                farmerId,
                ...(workerId && { workerId }),
                deletedAt: null,
            },
            include: {
                worker: { select: { id: true, name: true, mobile: true } },
            },
            orderBy: { workDate: 'desc' },
        });
    }
    async updateWorkEntry(farmerId, id, dto) {
        const existing = await this.prisma.labourWorkEntry.findFirst({
            where: { id, farmerId },
        });
        if (!existing) {
            throw new common_1.NotFoundException('Labour work entry not found.');
        }
        const quantity = dto.quantity !== undefined ? Number(dto.quantity) : Number(existing.quantity);
        const rate = dto.rate !== undefined ? Number(dto.rate) : Number(existing.rate);
        const totalAmount = quantity * rate;
        return this.prisma.labourWorkEntry.update({
            where: { id },
            data: {
                ...(dto.workDate ? { workDate: new Date(dto.workDate) } : {}),
                ...(dto.workType ? { workType: dto.workType } : {}),
                ...(dto.unit ? { unit: dto.unit } : {}),
                quantity,
                rate,
                totalAmount,
                ...(dto.cropCycleId !== undefined ? { cropCycleId: dto.cropCycleId || null } : {}),
                ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
            },
            include: {
                worker: { select: { id: true, name: true } },
            },
        });
    }
    async deleteWorkEntry(farmerId, id) {
        const existing = await this.prisma.labourWorkEntry.findFirst({
            where: { id, farmerId, deletedAt: null },
        });
        if (!existing) {
            throw new common_1.NotFoundException('Labour work entry not found.');
        }
        await this.prisma.labourWorkEntry.update({
            where: { id },
            data: { deletedAt: new Date() },
        });
        return { deleted: true, id };
    }
    async createPayment(farmerId, recordedById, dto) {
        const worker = await this.prisma.labourWorker.findFirst({
            where: { id: dto.workerId, farmerId, deletedAt: null },
        });
        if (!worker) {
            throw new common_1.BadRequestException('Labour worker not found.');
        }
        const payment = await this.prisma.labourPayment.create({
            data: {
                farmerId,
                workerId: dto.workerId,
                paymentDate: new Date(dto.paymentDate),
                amount: dto.amount,
                paymentMode: dto.paymentMode || 'CASH',
                notes: dto.notes?.trim() || null,
                recordedById,
            },
            include: {
                worker: { select: { id: true, name: true } },
            },
        });
        if (worker.userId && this.notificationsService) {
            try {
                const farmer = await this.prisma.user.findUnique({
                    where: { id: farmerId },
                    select: { name: true },
                });
                await this.notificationsService.create(worker.userId, client_1.NotificationType.SYSTEM, 'Payment Entry Recorded', `${farmer?.name || 'Farmer'} recorded a payment of ₹${dto.amount} (${dto.paymentMode || 'CASH'}).`, { kind: 'LABOUR_PAYMENT_ENTRY', route: '/(user)/(tabs)' });
            }
            catch {
            }
        }
        return payment;
    }
    async updatePayment(farmerId, id, dto) {
        const existing = await this.prisma.labourPayment.findFirst({
            where: { id, farmerId },
        });
        if (!existing) {
            throw new common_1.NotFoundException('Labour payment entry not found.');
        }
        return this.prisma.labourPayment.update({
            where: { id },
            data: {
                ...(dto.paymentDate ? { paymentDate: new Date(dto.paymentDate) } : {}),
                ...(dto.amount !== undefined ? { amount: Number(dto.amount) } : {}),
                ...(dto.paymentMode ? { paymentMode: dto.paymentMode } : {}),
                ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
            },
            include: {
                worker: { select: { id: true, name: true } },
            },
        });
    }
    async deletePayment(farmerId, id) {
        const existing = await this.prisma.labourPayment.findFirst({
            where: { id, farmerId, deletedAt: null },
        });
        if (!existing) {
            throw new common_1.NotFoundException('Labour payment entry not found.');
        }
        await this.prisma.labourPayment.update({
            where: { id },
            data: { deletedAt: new Date() },
        });
        return { deleted: true, id };
    }
    async getPayments(farmerId, workerId) {
        return this.prisma.labourPayment.findMany({
            where: {
                farmerId,
                ...(workerId && { workerId }),
                deletedAt: null,
            },
            include: {
                worker: { select: { id: true, name: true } },
            },
            orderBy: { paymentDate: 'desc' },
        });
    }
    async getWorkerStatement(farmerId, workerId) {
        const worker = await this.prisma.labourWorker.findFirst({
            where: { id: workerId, farmerId, deletedAt: null },
        });
        if (!worker) {
            throw new common_1.NotFoundException('Worker not found');
        }
        const workEntries = await this.prisma.labourWorkEntry.findMany({
            where: { workerId, deletedAt: null },
            orderBy: { workDate: 'asc' },
        });
        const payments = await this.prisma.labourPayment.findMany({
            where: { workerId, deletedAt: null },
            orderBy: { paymentDate: 'asc' },
        });
        const isLeaveType = (wt) => {
            const n = String(wt || '').trim().toLowerCase();
            return n.includes('leave') || n === 'absent';
        };
        const totalEarned = workEntries.reduce((sum, e) => sum + Number(e.totalAmount), 0);
        const totalPaid = payments.reduce((sum, p) => sum + Number(p.amount), 0);
        const pendingBalance = totalEarned - totalPaid;
        const totalWorkingDays = workEntries.filter((e) => !isLeaveType(e.workType)).length;
        const totalLeaves = workEntries.filter((e) => isLeaveType(e.workType)).length;
        const combined = [
            ...workEntries.map((w) => ({
                id: w.id,
                type: 'WORK',
                date: w.workDate,
                createdAt: w.createdAt,
                title: w.workType,
                workType: w.workType,
                unit: w.unit,
                quantity: Number(w.quantity),
                rate: Number(w.rate),
                cropCycleId: w.cropCycleId,
                description: `${w.quantity} ${w.unit} @ ₹${w.rate}/${w.unit}`,
                amount: Number(w.totalAmount),
                notes: w.notes,
            })),
            ...payments.map((p) => ({
                id: p.id,
                type: 'PAYMENT',
                date: p.paymentDate,
                createdAt: p.createdAt,
                title: `Payment (${p.paymentMode || 'CASH'})`,
                description: `Payment Received`,
                amount: Number(p.amount),
                notes: p.notes,
            })),
        ].sort((a, b) => {
            const dateDiff = new Date(a.date).getTime() - new Date(b.date).getTime();
            if (dateDiff !== 0)
                return dateDiff;
            return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        });
        let running = 0;
        const timeline = combined.map((entry) => {
            if (entry.type === 'WORK') {
                running += entry.amount;
            }
            else {
                running -= entry.amount;
            }
            return {
                ...entry,
                runningBalance: running,
            };
        });
        return {
            worker,
            totalEarned,
            totalPaid,
            pendingBalance,
            totalWorkingDays,
            totalLeaves,
            timeline: [...timeline].reverse(),
            workEntries,
            payments,
        };
    }
    async getLabourDashboard(userId) {
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, mobile: true, name: true, photoUrl: true },
        });
        if (!user) {
            throw new common_1.NotFoundException('User not found');
        }
        const workers = await this.prisma.labourWorker.findMany({
            where: {
                OR: [
                    { userId },
                    ...(user.mobile ? [{ mobile: user.mobile }] : []),
                ],
                deletedAt: null,
            },
            include: {
                farmer: { select: { id: true, name: true, mobile: true, village: true, photoUrl: true } },
                workEntries: { where: { deletedAt: null }, orderBy: { workDate: 'desc' } },
                payments: { where: { deletedAt: null }, orderBy: { paymentDate: 'desc' } },
            },
            orderBy: { createdAt: 'desc' },
        });
        if (workers.length === 0) {
            const fallbackProfile = {
                worker: {
                    id: user.id,
                    name: user.name,
                    mobile: user.mobile,
                    address: null,
                    photoUrl: user.photoUrl,
                    relation: 'Head / Self',
                    defaultRate: null,
                    defaultUnit: 'Days',
                    farmer: null,
                },
                summary: { totalEarned: 0, totalPaid: 0, pendingBalance: 0, totalWorkingDays: 0, totalLeaves: 0 },
                workEntries: [],
                payments: [],
            };
            return {
                worker: fallbackProfile.worker,
                summary: fallbackProfile.summary,
                workEntries: [],
                payments: [],
                profiles: [fallbackProfile],
            };
        }
        const isLeaveType = (wt) => {
            const n = String(wt || '').trim().toLowerCase();
            return n.includes('leave') || n === 'absent';
        };
        const profiles = workers.map((worker) => {
            const totalEarned = worker.workEntries.reduce((sum, e) => sum + Number(e.totalAmount), 0);
            const totalPaid = worker.payments.reduce((sum, p) => sum + Number(p.amount), 0);
            const pendingBalance = totalEarned - totalPaid;
            const totalWorkingDays = worker.workEntries.filter((e) => !isLeaveType(e.workType)).length;
            const totalLeaves = worker.workEntries.filter((e) => isLeaveType(e.workType)).length;
            return {
                worker: {
                    id: worker.id,
                    name: worker.name,
                    mobile: worker.mobile,
                    address: worker.address,
                    photoUrl: workers.length === 1 ? (worker.photoUrl || user.photoUrl) : worker.photoUrl,
                    relation: worker.relation,
                    defaultRate: worker.defaultRate,
                    defaultUnit: worker.defaultUnit,
                    farmer: worker.farmer,
                },
                summary: {
                    totalEarned,
                    totalPaid,
                    pendingBalance,
                    totalWorkingDays,
                    totalLeaves,
                },
                workEntries: worker.workEntries,
                payments: worker.payments,
            };
        });
        const primary = profiles[0];
        return {
            worker: primary.worker,
            summary: primary.summary,
            workEntries: primary.workEntries,
            payments: primary.payments,
            profiles,
        };
    }
};
exports.LabourService = LabourService;
exports.LabourService = LabourService = __decorate([
    (0, common_1.Injectable)(),
    __param(1, (0, common_1.Optional)()),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        notifications_service_1.NotificationsService])
], LabourService);
//# sourceMappingURL=labour.service.js.map