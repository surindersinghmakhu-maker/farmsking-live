import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import type { AuthUser } from '../../common/types/auth-user.type';
import { CreateLabourWorkerDto, UpdateLabourWorkerDto } from './dto/create-labour-worker.dto';
import { CreateWorkEntryDto } from './dto/create-work-entry.dto';
import { CreateLabourPaymentDto } from './dto/create-labour-payment.dto';
export declare class LabourService {
    private readonly prisma;
    private readonly notificationsService?;
    constructor(prisma: PrismaService, notificationsService?: NotificationsService | undefined);
    searchByMobile(mobile: string): Promise<{
        exists: boolean;
        user: {
            id: string;
            kingId: string | null;
            name: string;
            photoUrl: string | null;
        } | null;
        profiles: any[];
    }>;
    assertSupervisorLabourAccess(user: AuthUser, mode: 'view' | 'entry'): Promise<void>;
    createWorker(user: AuthUser, dto: CreateLabourWorkerDto): Promise<{
        user: {
            id: string;
            mobile: string;
        } | null;
    } & {
        id: string;
        mobile: string | null;
        name: string;
        photoUrl: string | null;
        createdAt: Date;
        updatedAt: Date;
        deletedAt: Date | null;
        userId: string | null;
        notes: string | null;
        farmerId: string;
        farmId: string | null;
        address: string | null;
        relation: string | null;
        defaultDailyWage: import("@prisma/client/runtime/library").Decimal | null;
        defaultRate: import("@prisma/client/runtime/library").Decimal | null;
        defaultUnit: string | null;
    }>;
    getWorkersForFarmer(user: AuthUser): Promise<{
        photoUrl: string | null;
        hasKingId: boolean;
        totalEarned: number;
        totalPaid: number;
        pendingBalance: number;
        lastTransactionAt: string;
        id: string;
        mobile: string | null;
        name: string;
        createdAt: Date;
        updatedAt: Date;
        deletedAt: Date | null;
        userId: string | null;
        notes: string | null;
        farmerId: string;
        farmId: string | null;
        address: string | null;
        relation: string | null;
        defaultDailyWage: import("@prisma/client/runtime/library").Decimal | null;
        defaultRate: import("@prisma/client/runtime/library").Decimal | null;
        defaultUnit: string | null;
    }[]>;
    updateWorker(user: AuthUser, id: string, dto: UpdateLabourWorkerDto): Promise<{
        user: {
            id: string;
            kingId: string | null;
            mobile: string;
            name: string;
            photoUrl: string | null;
        } | null;
    } & {
        id: string;
        mobile: string | null;
        name: string;
        photoUrl: string | null;
        createdAt: Date;
        updatedAt: Date;
        deletedAt: Date | null;
        userId: string | null;
        notes: string | null;
        farmerId: string;
        farmId: string | null;
        address: string | null;
        relation: string | null;
        defaultDailyWage: import("@prisma/client/runtime/library").Decimal | null;
        defaultRate: import("@prisma/client/runtime/library").Decimal | null;
        defaultUnit: string | null;
    }>;
    deleteWorker(user: AuthUser, id: string): Promise<{
        id: string;
        mobile: string | null;
        name: string;
        photoUrl: string | null;
        createdAt: Date;
        updatedAt: Date;
        deletedAt: Date | null;
        userId: string | null;
        notes: string | null;
        farmerId: string;
        farmId: string | null;
        address: string | null;
        relation: string | null;
        defaultDailyWage: import("@prisma/client/runtime/library").Decimal | null;
        defaultRate: import("@prisma/client/runtime/library").Decimal | null;
        defaultUnit: string | null;
    }>;
    createWorkEntry(farmerId: string, recordedById: string, dto: CreateWorkEntryDto): Promise<{
        worker: {
            id: string;
            name: string;
        };
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        deletedAt: Date | null;
        totalAmount: import("@prisma/client/runtime/library").Decimal;
        cropCycleId: string | null;
        plotId: string | null;
        unit: string;
        notes: string | null;
        farmerId: string;
        recordedById: string;
        quantity: number;
        farmId: string | null;
        workerId: string;
        workType: string;
        workDate: Date;
        rate: import("@prisma/client/runtime/library").Decimal;
    }>;
    getWorkEntries(farmerId: string, workerId?: string): Promise<({
        worker: {
            id: string;
            mobile: string | null;
            name: string;
        };
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        deletedAt: Date | null;
        totalAmount: import("@prisma/client/runtime/library").Decimal;
        cropCycleId: string | null;
        plotId: string | null;
        unit: string;
        notes: string | null;
        farmerId: string;
        recordedById: string;
        quantity: number;
        farmId: string | null;
        workerId: string;
        workType: string;
        workDate: Date;
        rate: import("@prisma/client/runtime/library").Decimal;
    })[]>;
    updateWorkEntry(farmerId: string, id: string, dto: Partial<CreateWorkEntryDto>): Promise<{
        worker: {
            id: string;
            name: string;
        };
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        deletedAt: Date | null;
        totalAmount: import("@prisma/client/runtime/library").Decimal;
        cropCycleId: string | null;
        plotId: string | null;
        unit: string;
        notes: string | null;
        farmerId: string;
        recordedById: string;
        quantity: number;
        farmId: string | null;
        workerId: string;
        workType: string;
        workDate: Date;
        rate: import("@prisma/client/runtime/library").Decimal;
    }>;
    deleteWorkEntry(farmerId: string, id: string): Promise<{
        deleted: boolean;
        id: string;
    }>;
    createPayment(farmerId: string, recordedById: string, dto: CreateLabourPaymentDto): Promise<{
        worker: {
            id: string;
            name: string;
        };
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        deletedAt: Date | null;
        notes: string | null;
        amount: import("@prisma/client/runtime/library").Decimal;
        paymentMode: import(".prisma/client").$Enums.PaymentMode | null;
        farmerId: string;
        recordedById: string;
        paymentDate: Date;
        workerId: string;
    }>;
    updatePayment(farmerId: string, id: string, dto: Partial<CreateLabourPaymentDto>): Promise<{
        worker: {
            id: string;
            name: string;
        };
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        deletedAt: Date | null;
        notes: string | null;
        amount: import("@prisma/client/runtime/library").Decimal;
        paymentMode: import(".prisma/client").$Enums.PaymentMode | null;
        farmerId: string;
        recordedById: string;
        paymentDate: Date;
        workerId: string;
    }>;
    deletePayment(farmerId: string, id: string): Promise<{
        deleted: boolean;
        id: string;
    }>;
    getPayments(farmerId: string, workerId?: string): Promise<({
        worker: {
            id: string;
            name: string;
        };
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        deletedAt: Date | null;
        notes: string | null;
        amount: import("@prisma/client/runtime/library").Decimal;
        paymentMode: import(".prisma/client").$Enums.PaymentMode | null;
        farmerId: string;
        recordedById: string;
        paymentDate: Date;
        workerId: string;
    })[]>;
    private mergeSplitWorkEntries;
    getWorkerStatement(farmerId: string, workerId: string): Promise<{
        worker: {
            id: string;
            mobile: string | null;
            name: string;
            photoUrl: string | null;
            createdAt: Date;
            updatedAt: Date;
            deletedAt: Date | null;
            userId: string | null;
            notes: string | null;
            farmerId: string;
            farmId: string | null;
            address: string | null;
            relation: string | null;
            defaultDailyWage: import("@prisma/client/runtime/library").Decimal | null;
            defaultRate: import("@prisma/client/runtime/library").Decimal | null;
            defaultUnit: string | null;
        };
        totalEarned: number;
        totalPaid: number;
        pendingBalance: number;
        totalWorkingDays: number;
        totalLeaves: number;
        timeline: {
            runningBalance: number;
            id: string;
            type: string;
            date: Date;
            createdAt: Date;
            title: string;
            description: string;
            amount: number;
            notes: string | null;
        }[];
        workEntries: {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            deletedAt: Date | null;
            totalAmount: import("@prisma/client/runtime/library").Decimal;
            cropCycleId: string | null;
            plotId: string | null;
            unit: string;
            notes: string | null;
            farmerId: string;
            recordedById: string;
            quantity: number;
            farmId: string | null;
            workerId: string;
            workType: string;
            workDate: Date;
            rate: import("@prisma/client/runtime/library").Decimal;
        }[];
        payments: {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            deletedAt: Date | null;
            notes: string | null;
            amount: import("@prisma/client/runtime/library").Decimal;
            paymentMode: import(".prisma/client").$Enums.PaymentMode | null;
            farmerId: string;
            recordedById: string;
            paymentDate: Date;
            workerId: string;
        }[];
    }>;
    getLabourDashboard(userId: string): Promise<{
        worker: {
            id: string;
            name: string;
            mobile: string;
            address: null;
            photoUrl: string | null;
            relation: string;
            defaultRate: null;
            defaultUnit: string;
            farmer: null;
        };
        summary: {
            totalEarned: number;
            totalPaid: number;
            pendingBalance: number;
            totalWorkingDays: number;
            totalLeaves: number;
        };
        workEntries: never[];
        payments: never[];
        profiles: {
            worker: {
                id: string;
                name: string;
                mobile: string;
                address: null;
                photoUrl: string | null;
                relation: string;
                defaultRate: null;
                defaultUnit: string;
                farmer: null;
            };
            summary: {
                totalEarned: number;
                totalPaid: number;
                pendingBalance: number;
                totalWorkingDays: number;
                totalLeaves: number;
            };
            workEntries: never[];
            payments: never[];
        }[];
    } | {
        worker: {
            id: string;
            name: string;
            mobile: string | null;
            address: string | null;
            photoUrl: string | null;
            relation: string | null;
            defaultRate: import("@prisma/client/runtime/library").Decimal | null;
            defaultUnit: string | null;
            farmer: {
                id: string;
                mobile: string;
                name: string;
                village: string | null;
                photoUrl: string | null;
            };
        };
        summary: {
            totalEarned: number;
            totalPaid: number;
            pendingBalance: number;
            totalWorkingDays: number;
            totalLeaves: number;
        };
        workEntries: {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            deletedAt: Date | null;
            totalAmount: import("@prisma/client/runtime/library").Decimal;
            cropCycleId: string | null;
            plotId: string | null;
            unit: string;
            notes: string | null;
            farmerId: string;
            recordedById: string;
            quantity: number;
            farmId: string | null;
            workerId: string;
            workType: string;
            workDate: Date;
            rate: import("@prisma/client/runtime/library").Decimal;
        }[];
        payments: {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            deletedAt: Date | null;
            notes: string | null;
            amount: import("@prisma/client/runtime/library").Decimal;
            paymentMode: import(".prisma/client").$Enums.PaymentMode | null;
            farmerId: string;
            recordedById: string;
            paymentDate: Date;
            workerId: string;
        }[];
        profiles: {
            worker: {
                id: string;
                name: string;
                mobile: string | null;
                address: string | null;
                photoUrl: string | null;
                relation: string | null;
                defaultRate: import("@prisma/client/runtime/library").Decimal | null;
                defaultUnit: string | null;
                farmer: {
                    id: string;
                    mobile: string;
                    name: string;
                    village: string | null;
                    photoUrl: string | null;
                };
            };
            summary: {
                totalEarned: number;
                totalPaid: number;
                pendingBalance: number;
                totalWorkingDays: number;
                totalLeaves: number;
            };
            workEntries: {
                id: string;
                createdAt: Date;
                updatedAt: Date;
                deletedAt: Date | null;
                totalAmount: import("@prisma/client/runtime/library").Decimal;
                cropCycleId: string | null;
                plotId: string | null;
                unit: string;
                notes: string | null;
                farmerId: string;
                recordedById: string;
                quantity: number;
                farmId: string | null;
                workerId: string;
                workType: string;
                workDate: Date;
                rate: import("@prisma/client/runtime/library").Decimal;
            }[];
            payments: {
                id: string;
                createdAt: Date;
                updatedAt: Date;
                deletedAt: Date | null;
                notes: string | null;
                amount: import("@prisma/client/runtime/library").Decimal;
                paymentMode: import(".prisma/client").$Enums.PaymentMode | null;
                farmerId: string;
                recordedById: string;
                paymentDate: Date;
                workerId: string;
            }[];
        }[];
    }>;
    private getIstDayBounds;
    private autoDelayAndFilterTasks;
    getMyWorkerTasks(userId: string): Promise<({
        worker: {
            id: string;
            mobile: string | null;
            name: string;
            photoUrl: string | null;
            farmerId: string;
        };
    } & {
        id: string;
        photoUrl: string | null;
        createdAt: Date;
        updatedAt: Date;
        deletedAt: Date | null;
        title: string;
        status: string;
        notes: string | null;
        cancelledAt: Date | null;
        farmerId: string;
        createdByRole: string;
        workerId: string;
        completedAt: Date | null;
        dueDate: Date;
        createdByUserId: string;
        delayedAt: Date | null;
    })[]>;
    getFarmerWorkerTasks(farmerId: string, workerId?: string): Promise<({
        worker: {
            id: string;
            mobile: string | null;
            name: string;
            photoUrl: string | null;
            farmerId: string;
        };
    } & {
        id: string;
        photoUrl: string | null;
        createdAt: Date;
        updatedAt: Date;
        deletedAt: Date | null;
        title: string;
        status: string;
        notes: string | null;
        cancelledAt: Date | null;
        farmerId: string;
        createdByRole: string;
        workerId: string;
        completedAt: Date | null;
        dueDate: Date;
        createdByUserId: string;
        delayedAt: Date | null;
    })[]>;
    private parsePlotContext;
    createLabourTask(user: AuthUser, dto: {
        workerId?: string;
        title: string;
        notes?: string;
        dueDate?: string;
        photoUrl?: string;
        asRole?: 'FARMER' | 'LABOUR';
        cropCycleId?: string;
        plotId?: string;
        plotName?: string;
        cropName?: string;
    }): Promise<{
        worker: {
            id: string;
            mobile: string | null;
            name: string;
            photoUrl: string | null;
            farmerId: string;
        };
    } & {
        id: string;
        photoUrl: string | null;
        createdAt: Date;
        updatedAt: Date;
        deletedAt: Date | null;
        title: string;
        status: string;
        notes: string | null;
        cancelledAt: Date | null;
        farmerId: string;
        createdByRole: string;
        workerId: string;
        completedAt: Date | null;
        dueDate: Date;
        createdByUserId: string;
        delayedAt: Date | null;
    }>;
    private findTaskWithAccessOrThrow;
    updateLabourTaskStatus(user: AuthUser, taskId: string, status: 'DONE' | 'DELAYED' | 'CANCELLED'): Promise<{
        worker: {
            id: string;
            mobile: string | null;
            name: string;
            photoUrl: string | null;
            farmerId: string;
        };
    } & {
        id: string;
        photoUrl: string | null;
        createdAt: Date;
        updatedAt: Date;
        deletedAt: Date | null;
        title: string;
        status: string;
        notes: string | null;
        cancelledAt: Date | null;
        farmerId: string;
        createdByRole: string;
        workerId: string;
        completedAt: Date | null;
        dueDate: Date;
        createdByUserId: string;
        delayedAt: Date | null;
    }>;
    updateLabourTaskPhoto(user: AuthUser, taskId: string, photoUrl: string): Promise<{
        worker: {
            id: string;
            mobile: string | null;
            name: string;
            photoUrl: string | null;
            farmerId: string;
        };
    } & {
        id: string;
        photoUrl: string | null;
        createdAt: Date;
        updatedAt: Date;
        deletedAt: Date | null;
        title: string;
        status: string;
        notes: string | null;
        cancelledAt: Date | null;
        farmerId: string;
        createdByRole: string;
        workerId: string;
        completedAt: Date | null;
        dueDate: Date;
        createdByUserId: string;
        delayedAt: Date | null;
    }>;
}
