import type { AuthUser } from '../../common/types/auth-user.type';
import { CropProblemsService } from './crop-problems.service';
import { CreateCropProblemDto } from './dto/create-crop-problem.dto';
import { RespondCropProblemDto } from './dto/respond-crop-problem.dto';
import { UpdateCropProblemStatusDto } from './dto/update-crop-problem-status.dto';
export declare class CropProblemsController {
    private readonly cropProblemsService;
    constructor(cropProblemsService: CropProblemsService);
    create(user: AuthUser, dto: CreateCropProblemDto): Promise<{
        cropCycle: {
            plot: {
                id: string;
                name: string;
                farmId: string;
            };
            id: string;
            spraySchedules: {
                id: string;
                createdAt: Date;
                updatedAt: Date;
                deletedAt: Date | null;
                status: import(".prisma/client").$Enums.SprayScheduleStatus;
                notes: string | null;
                cropCycleId: string;
                recommendedProduct: string | null;
                sprayType: import(".prisma/client").$Enums.SprayType | null;
                scheduledDate: Date;
                dosageInstructions: string | null;
                alternativeOption: string | null;
                alternativeOption2: string | null;
                createdByAdvisorId: string;
                completedSprayId: string | null;
            }[];
            notes: string | null;
            cropName: string;
            variety: string | null;
            sowingDate: Date | null;
            stage: import(".prisma/client").$Enums.CropCycleStage;
            fertilizerLogs: never;
            irrigationLogs: never;
        };
        assignedAdvisor: {
            id: string;
            mobile: string;
            name: string;
        } | null;
        reportedBy: {
            id: string;
            mobile: string;
            name: string;
            sprayTankSizeL: number | null;
        };
        photos: {
            id: string;
            photoUrl: string;
            caption: string | null;
            uploadedAt: Date;
            cropProblemId: string;
        }[];
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        deletedAt: Date | null;
        description: string;
        title: string;
        status: import(".prisma/client").$Enums.CropProblemStatus;
        cancelledAt: Date | null;
        cropCycleId: string;
        reportedById: string;
        severity: import(".prisma/client").$Enums.CropProblemSeverity | null;
        advisorResponse: string | null;
        recommendedProduct: string | null;
        farmerRating: number | null;
        farmerFeedback: string | null;
        followUpDate: Date | null;
        forwardedToSeniorAt: Date | null;
        forwardedFromJuniorId: string | null;
        resolvedAt: Date | null;
        isOneTimeAppointment: boolean;
        appointmentFee: import("@prisma/client/runtime/library").Decimal | null;
        paidViaWallet: boolean;
        underReviewAt: Date | null;
        lastReminderAt: Date | null;
        reminderCount: number;
        refundedAt: Date | null;
        refundAmount: import("@prisma/client/runtime/library").Decimal | null;
        closedAt: Date | null;
        assignedAdvisorId: string | null;
    }>;
    findMine(user: AuthUser): import(".prisma/client").Prisma.PrismaPromise<({
        cropCycle: {
            plot: {
                id: string;
                name: string;
                farmId: string;
            };
            id: string;
            spraySchedules: {
                id: string;
                createdAt: Date;
                updatedAt: Date;
                deletedAt: Date | null;
                status: import(".prisma/client").$Enums.SprayScheduleStatus;
                notes: string | null;
                cropCycleId: string;
                recommendedProduct: string | null;
                sprayType: import(".prisma/client").$Enums.SprayType | null;
                scheduledDate: Date;
                dosageInstructions: string | null;
                alternativeOption: string | null;
                alternativeOption2: string | null;
                createdByAdvisorId: string;
                completedSprayId: string | null;
            }[];
            notes: string | null;
            cropName: string;
            variety: string | null;
            sowingDate: Date | null;
            stage: import(".prisma/client").$Enums.CropCycleStage;
            fertilizerLogs: never;
            irrigationLogs: never;
        };
        assignedAdvisor: {
            id: string;
            mobile: string;
            name: string;
        } | null;
        reportedBy: {
            id: string;
            mobile: string;
            name: string;
            sprayTankSizeL: number | null;
        };
        photos: {
            id: string;
            photoUrl: string;
            caption: string | null;
            uploadedAt: Date;
            cropProblemId: string;
        }[];
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        deletedAt: Date | null;
        description: string;
        title: string;
        status: import(".prisma/client").$Enums.CropProblemStatus;
        cancelledAt: Date | null;
        cropCycleId: string;
        reportedById: string;
        severity: import(".prisma/client").$Enums.CropProblemSeverity | null;
        advisorResponse: string | null;
        recommendedProduct: string | null;
        farmerRating: number | null;
        farmerFeedback: string | null;
        followUpDate: Date | null;
        forwardedToSeniorAt: Date | null;
        forwardedFromJuniorId: string | null;
        resolvedAt: Date | null;
        isOneTimeAppointment: boolean;
        appointmentFee: import("@prisma/client/runtime/library").Decimal | null;
        paidViaWallet: boolean;
        underReviewAt: Date | null;
        lastReminderAt: Date | null;
        reminderCount: number;
        refundedAt: Date | null;
        refundAmount: import("@prisma/client/runtime/library").Decimal | null;
        closedAt: Date | null;
        assignedAdvisorId: string | null;
    })[]>;
    findAssigned(user: AuthUser): Promise<({
        cropCycle: {
            plot: {
                id: string;
                name: string;
                farmId: string;
            };
            id: string;
            spraySchedules: {
                id: string;
                createdAt: Date;
                updatedAt: Date;
                deletedAt: Date | null;
                status: import(".prisma/client").$Enums.SprayScheduleStatus;
                notes: string | null;
                cropCycleId: string;
                recommendedProduct: string | null;
                sprayType: import(".prisma/client").$Enums.SprayType | null;
                scheduledDate: Date;
                dosageInstructions: string | null;
                alternativeOption: string | null;
                alternativeOption2: string | null;
                createdByAdvisorId: string;
                completedSprayId: string | null;
            }[];
            notes: string | null;
            cropName: string;
            variety: string | null;
            sowingDate: Date | null;
            stage: import(".prisma/client").$Enums.CropCycleStage;
            fertilizerLogs: never;
            irrigationLogs: never;
        };
        assignedAdvisor: {
            id: string;
            mobile: string;
            name: string;
        } | null;
        reportedBy: {
            id: string;
            mobile: string;
            name: string;
            sprayTankSizeL: number | null;
        };
        photos: {
            id: string;
            photoUrl: string;
            caption: string | null;
            uploadedAt: Date;
            cropProblemId: string;
        }[];
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        deletedAt: Date | null;
        description: string;
        title: string;
        status: import(".prisma/client").$Enums.CropProblemStatus;
        cancelledAt: Date | null;
        cropCycleId: string;
        reportedById: string;
        severity: import(".prisma/client").$Enums.CropProblemSeverity | null;
        advisorResponse: string | null;
        recommendedProduct: string | null;
        farmerRating: number | null;
        farmerFeedback: string | null;
        followUpDate: Date | null;
        forwardedToSeniorAt: Date | null;
        forwardedFromJuniorId: string | null;
        resolvedAt: Date | null;
        isOneTimeAppointment: boolean;
        appointmentFee: import("@prisma/client/runtime/library").Decimal | null;
        paidViaWallet: boolean;
        underReviewAt: Date | null;
        lastReminderAt: Date | null;
        reminderCount: number;
        refundedAt: Date | null;
        refundAmount: import("@prisma/client/runtime/library").Decimal | null;
        closedAt: Date | null;
        assignedAdvisorId: string | null;
    })[]>;
    findOne(user: AuthUser, id: string): Promise<{
        cropCycle: {
            plot: {
                id: string;
                name: string;
                farmId: string;
            };
            id: string;
            spraySchedules: {
                id: string;
                createdAt: Date;
                updatedAt: Date;
                deletedAt: Date | null;
                status: import(".prisma/client").$Enums.SprayScheduleStatus;
                notes: string | null;
                cropCycleId: string;
                recommendedProduct: string | null;
                sprayType: import(".prisma/client").$Enums.SprayType | null;
                scheduledDate: Date;
                dosageInstructions: string | null;
                alternativeOption: string | null;
                alternativeOption2: string | null;
                createdByAdvisorId: string;
                completedSprayId: string | null;
            }[];
            notes: string | null;
            cropName: string;
            variety: string | null;
            sowingDate: Date | null;
            stage: import(".prisma/client").$Enums.CropCycleStage;
            fertilizerLogs: never;
            irrigationLogs: never;
        };
        assignedAdvisor: {
            id: string;
            mobile: string;
            name: string;
        } | null;
        reportedBy: {
            id: string;
            mobile: string;
            name: string;
            sprayTankSizeL: number | null;
        };
        photos: {
            id: string;
            photoUrl: string;
            caption: string | null;
            uploadedAt: Date;
            cropProblemId: string;
        }[];
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        deletedAt: Date | null;
        description: string;
        title: string;
        status: import(".prisma/client").$Enums.CropProblemStatus;
        cancelledAt: Date | null;
        cropCycleId: string;
        reportedById: string;
        severity: import(".prisma/client").$Enums.CropProblemSeverity | null;
        advisorResponse: string | null;
        recommendedProduct: string | null;
        farmerRating: number | null;
        farmerFeedback: string | null;
        followUpDate: Date | null;
        forwardedToSeniorAt: Date | null;
        forwardedFromJuniorId: string | null;
        resolvedAt: Date | null;
        isOneTimeAppointment: boolean;
        appointmentFee: import("@prisma/client/runtime/library").Decimal | null;
        paidViaWallet: boolean;
        underReviewAt: Date | null;
        lastReminderAt: Date | null;
        reminderCount: number;
        refundedAt: Date | null;
        refundAmount: import("@prisma/client/runtime/library").Decimal | null;
        closedAt: Date | null;
        assignedAdvisorId: string | null;
    }>;
    startReview(user: AuthUser, id: string): Promise<{
        cropCycle: {
            plot: {
                id: string;
                name: string;
                farmId: string;
            };
            id: string;
            spraySchedules: {
                id: string;
                createdAt: Date;
                updatedAt: Date;
                deletedAt: Date | null;
                status: import(".prisma/client").$Enums.SprayScheduleStatus;
                notes: string | null;
                cropCycleId: string;
                recommendedProduct: string | null;
                sprayType: import(".prisma/client").$Enums.SprayType | null;
                scheduledDate: Date;
                dosageInstructions: string | null;
                alternativeOption: string | null;
                alternativeOption2: string | null;
                createdByAdvisorId: string;
                completedSprayId: string | null;
            }[];
            notes: string | null;
            cropName: string;
            variety: string | null;
            sowingDate: Date | null;
            stage: import(".prisma/client").$Enums.CropCycleStage;
            fertilizerLogs: never;
            irrigationLogs: never;
        };
        assignedAdvisor: {
            id: string;
            mobile: string;
            name: string;
        } | null;
        reportedBy: {
            id: string;
            mobile: string;
            name: string;
            sprayTankSizeL: number | null;
        };
        photos: {
            id: string;
            photoUrl: string;
            caption: string | null;
            uploadedAt: Date;
            cropProblemId: string;
        }[];
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        deletedAt: Date | null;
        description: string;
        title: string;
        status: import(".prisma/client").$Enums.CropProblemStatus;
        cancelledAt: Date | null;
        cropCycleId: string;
        reportedById: string;
        severity: import(".prisma/client").$Enums.CropProblemSeverity | null;
        advisorResponse: string | null;
        recommendedProduct: string | null;
        farmerRating: number | null;
        farmerFeedback: string | null;
        followUpDate: Date | null;
        forwardedToSeniorAt: Date | null;
        forwardedFromJuniorId: string | null;
        resolvedAt: Date | null;
        isOneTimeAppointment: boolean;
        appointmentFee: import("@prisma/client/runtime/library").Decimal | null;
        paidViaWallet: boolean;
        underReviewAt: Date | null;
        lastReminderAt: Date | null;
        reminderCount: number;
        refundedAt: Date | null;
        refundAmount: import("@prisma/client/runtime/library").Decimal | null;
        closedAt: Date | null;
        assignedAdvisorId: string | null;
    }>;
    respond(user: AuthUser, id: string, dto: RespondCropProblemDto): Promise<{
        insertedScheduleDate: Date | null;
        cropCycle: {
            plot: {
                id: string;
                name: string;
                farmId: string;
            };
            id: string;
            spraySchedules: {
                id: string;
                createdAt: Date;
                updatedAt: Date;
                deletedAt: Date | null;
                status: import(".prisma/client").$Enums.SprayScheduleStatus;
                notes: string | null;
                cropCycleId: string;
                recommendedProduct: string | null;
                sprayType: import(".prisma/client").$Enums.SprayType | null;
                scheduledDate: Date;
                dosageInstructions: string | null;
                alternativeOption: string | null;
                alternativeOption2: string | null;
                createdByAdvisorId: string;
                completedSprayId: string | null;
            }[];
            notes: string | null;
            cropName: string;
            variety: string | null;
            sowingDate: Date | null;
            stage: import(".prisma/client").$Enums.CropCycleStage;
            fertilizerLogs: never;
            irrigationLogs: never;
        };
        assignedAdvisor: {
            id: string;
            mobile: string;
            name: string;
        } | null;
        reportedBy: {
            id: string;
            mobile: string;
            name: string;
            sprayTankSizeL: number | null;
        };
        photos: {
            id: string;
            photoUrl: string;
            caption: string | null;
            uploadedAt: Date;
            cropProblemId: string;
        }[];
        id: string;
        createdAt: Date;
        updatedAt: Date;
        deletedAt: Date | null;
        description: string;
        title: string;
        status: import(".prisma/client").$Enums.CropProblemStatus;
        cancelledAt: Date | null;
        cropCycleId: string;
        reportedById: string;
        severity: import(".prisma/client").$Enums.CropProblemSeverity | null;
        advisorResponse: string | null;
        recommendedProduct: string | null;
        farmerRating: number | null;
        farmerFeedback: string | null;
        followUpDate: Date | null;
        forwardedToSeniorAt: Date | null;
        forwardedFromJuniorId: string | null;
        resolvedAt: Date | null;
        isOneTimeAppointment: boolean;
        appointmentFee: import("@prisma/client/runtime/library").Decimal | null;
        paidViaWallet: boolean;
        underReviewAt: Date | null;
        lastReminderAt: Date | null;
        reminderCount: number;
        refundedAt: Date | null;
        refundAmount: import("@prisma/client/runtime/library").Decimal | null;
        closedAt: Date | null;
        assignedAdvisorId: string | null;
    }>;
    sendReminder(user: AuthUser, id: string): Promise<{
        cropCycle: {
            plot: {
                id: string;
                name: string;
                farmId: string;
            };
            id: string;
            spraySchedules: {
                id: string;
                createdAt: Date;
                updatedAt: Date;
                deletedAt: Date | null;
                status: import(".prisma/client").$Enums.SprayScheduleStatus;
                notes: string | null;
                cropCycleId: string;
                recommendedProduct: string | null;
                sprayType: import(".prisma/client").$Enums.SprayType | null;
                scheduledDate: Date;
                dosageInstructions: string | null;
                alternativeOption: string | null;
                alternativeOption2: string | null;
                createdByAdvisorId: string;
                completedSprayId: string | null;
            }[];
            notes: string | null;
            cropName: string;
            variety: string | null;
            sowingDate: Date | null;
            stage: import(".prisma/client").$Enums.CropCycleStage;
            fertilizerLogs: never;
            irrigationLogs: never;
        };
        assignedAdvisor: {
            id: string;
            mobile: string;
            name: string;
        } | null;
        reportedBy: {
            id: string;
            mobile: string;
            name: string;
            sprayTankSizeL: number | null;
        };
        photos: {
            id: string;
            photoUrl: string;
            caption: string | null;
            uploadedAt: Date;
            cropProblemId: string;
        }[];
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        deletedAt: Date | null;
        description: string;
        title: string;
        status: import(".prisma/client").$Enums.CropProblemStatus;
        cancelledAt: Date | null;
        cropCycleId: string;
        reportedById: string;
        severity: import(".prisma/client").$Enums.CropProblemSeverity | null;
        advisorResponse: string | null;
        recommendedProduct: string | null;
        farmerRating: number | null;
        farmerFeedback: string | null;
        followUpDate: Date | null;
        forwardedToSeniorAt: Date | null;
        forwardedFromJuniorId: string | null;
        resolvedAt: Date | null;
        isOneTimeAppointment: boolean;
        appointmentFee: import("@prisma/client/runtime/library").Decimal | null;
        paidViaWallet: boolean;
        underReviewAt: Date | null;
        lastReminderAt: Date | null;
        reminderCount: number;
        refundedAt: Date | null;
        refundAmount: import("@prisma/client/runtime/library").Decimal | null;
        closedAt: Date | null;
        assignedAdvisorId: string | null;
    }>;
    cancelAndRefund(user: AuthUser, id: string): Promise<{
        cropCycle: {
            plot: {
                id: string;
                name: string;
                farmId: string;
            };
            id: string;
            spraySchedules: {
                id: string;
                createdAt: Date;
                updatedAt: Date;
                deletedAt: Date | null;
                status: import(".prisma/client").$Enums.SprayScheduleStatus;
                notes: string | null;
                cropCycleId: string;
                recommendedProduct: string | null;
                sprayType: import(".prisma/client").$Enums.SprayType | null;
                scheduledDate: Date;
                dosageInstructions: string | null;
                alternativeOption: string | null;
                alternativeOption2: string | null;
                createdByAdvisorId: string;
                completedSprayId: string | null;
            }[];
            notes: string | null;
            cropName: string;
            variety: string | null;
            sowingDate: Date | null;
            stage: import(".prisma/client").$Enums.CropCycleStage;
            fertilizerLogs: never;
            irrigationLogs: never;
        };
        assignedAdvisor: {
            id: string;
            mobile: string;
            name: string;
        } | null;
        reportedBy: {
            id: string;
            mobile: string;
            name: string;
            sprayTankSizeL: number | null;
        };
        photos: {
            id: string;
            photoUrl: string;
            caption: string | null;
            uploadedAt: Date;
            cropProblemId: string;
        }[];
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        deletedAt: Date | null;
        description: string;
        title: string;
        status: import(".prisma/client").$Enums.CropProblemStatus;
        cancelledAt: Date | null;
        cropCycleId: string;
        reportedById: string;
        severity: import(".prisma/client").$Enums.CropProblemSeverity | null;
        advisorResponse: string | null;
        recommendedProduct: string | null;
        farmerRating: number | null;
        farmerFeedback: string | null;
        followUpDate: Date | null;
        forwardedToSeniorAt: Date | null;
        forwardedFromJuniorId: string | null;
        resolvedAt: Date | null;
        isOneTimeAppointment: boolean;
        appointmentFee: import("@prisma/client/runtime/library").Decimal | null;
        paidViaWallet: boolean;
        underReviewAt: Date | null;
        lastReminderAt: Date | null;
        reminderCount: number;
        refundedAt: Date | null;
        refundAmount: import("@prisma/client/runtime/library").Decimal | null;
        closedAt: Date | null;
        assignedAdvisorId: string | null;
    }>;
    submitMedia(user: AuthUser, id: string, dto: {
        photoUrls?: string[];
        videoUrl?: string;
    }): Promise<{
        cropCycle: {
            plot: {
                id: string;
                name: string;
                farmId: string;
            };
            id: string;
            spraySchedules: {
                id: string;
                createdAt: Date;
                updatedAt: Date;
                deletedAt: Date | null;
                status: import(".prisma/client").$Enums.SprayScheduleStatus;
                notes: string | null;
                cropCycleId: string;
                recommendedProduct: string | null;
                sprayType: import(".prisma/client").$Enums.SprayType | null;
                scheduledDate: Date;
                dosageInstructions: string | null;
                alternativeOption: string | null;
                alternativeOption2: string | null;
                createdByAdvisorId: string;
                completedSprayId: string | null;
            }[];
            notes: string | null;
            cropName: string;
            variety: string | null;
            sowingDate: Date | null;
            stage: import(".prisma/client").$Enums.CropCycleStage;
            fertilizerLogs: never;
            irrigationLogs: never;
        };
        assignedAdvisor: {
            id: string;
            mobile: string;
            name: string;
        } | null;
        reportedBy: {
            id: string;
            mobile: string;
            name: string;
            sprayTankSizeL: number | null;
        };
        photos: {
            id: string;
            photoUrl: string;
            caption: string | null;
            uploadedAt: Date;
            cropProblemId: string;
        }[];
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        deletedAt: Date | null;
        description: string;
        title: string;
        status: import(".prisma/client").$Enums.CropProblemStatus;
        cancelledAt: Date | null;
        cropCycleId: string;
        reportedById: string;
        severity: import(".prisma/client").$Enums.CropProblemSeverity | null;
        advisorResponse: string | null;
        recommendedProduct: string | null;
        farmerRating: number | null;
        farmerFeedback: string | null;
        followUpDate: Date | null;
        forwardedToSeniorAt: Date | null;
        forwardedFromJuniorId: string | null;
        resolvedAt: Date | null;
        isOneTimeAppointment: boolean;
        appointmentFee: import("@prisma/client/runtime/library").Decimal | null;
        paidViaWallet: boolean;
        underReviewAt: Date | null;
        lastReminderAt: Date | null;
        reminderCount: number;
        refundedAt: Date | null;
        refundAmount: import("@prisma/client/runtime/library").Decimal | null;
        closedAt: Date | null;
        assignedAdvisorId: string | null;
    }>;
    updateStatus(user: AuthUser, id: string, dto: UpdateCropProblemStatusDto): Promise<{
        cropCycle: {
            plot: {
                id: string;
                name: string;
                farmId: string;
            };
            id: string;
            spraySchedules: {
                id: string;
                createdAt: Date;
                updatedAt: Date;
                deletedAt: Date | null;
                status: import(".prisma/client").$Enums.SprayScheduleStatus;
                notes: string | null;
                cropCycleId: string;
                recommendedProduct: string | null;
                sprayType: import(".prisma/client").$Enums.SprayType | null;
                scheduledDate: Date;
                dosageInstructions: string | null;
                alternativeOption: string | null;
                alternativeOption2: string | null;
                createdByAdvisorId: string;
                completedSprayId: string | null;
            }[];
            notes: string | null;
            cropName: string;
            variety: string | null;
            sowingDate: Date | null;
            stage: import(".prisma/client").$Enums.CropCycleStage;
            fertilizerLogs: never;
            irrigationLogs: never;
        };
        assignedAdvisor: {
            id: string;
            mobile: string;
            name: string;
        } | null;
        reportedBy: {
            id: string;
            mobile: string;
            name: string;
            sprayTankSizeL: number | null;
        };
        photos: {
            id: string;
            photoUrl: string;
            caption: string | null;
            uploadedAt: Date;
            cropProblemId: string;
        }[];
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        deletedAt: Date | null;
        description: string;
        title: string;
        status: import(".prisma/client").$Enums.CropProblemStatus;
        cancelledAt: Date | null;
        cropCycleId: string;
        reportedById: string;
        severity: import(".prisma/client").$Enums.CropProblemSeverity | null;
        advisorResponse: string | null;
        recommendedProduct: string | null;
        farmerRating: number | null;
        farmerFeedback: string | null;
        followUpDate: Date | null;
        forwardedToSeniorAt: Date | null;
        forwardedFromJuniorId: string | null;
        resolvedAt: Date | null;
        isOneTimeAppointment: boolean;
        appointmentFee: import("@prisma/client/runtime/library").Decimal | null;
        paidViaWallet: boolean;
        underReviewAt: Date | null;
        lastReminderAt: Date | null;
        reminderCount: number;
        refundedAt: Date | null;
        refundAmount: import("@prisma/client/runtime/library").Decimal | null;
        closedAt: Date | null;
        assignedAdvisorId: string | null;
    }>;
    rate(user: AuthUser, id: string, dto: {
        rating: number;
        feedback?: string;
    }): Promise<{
        cropCycle: {
            plot: {
                id: string;
                name: string;
                farmId: string;
            };
            id: string;
            spraySchedules: {
                id: string;
                createdAt: Date;
                updatedAt: Date;
                deletedAt: Date | null;
                status: import(".prisma/client").$Enums.SprayScheduleStatus;
                notes: string | null;
                cropCycleId: string;
                recommendedProduct: string | null;
                sprayType: import(".prisma/client").$Enums.SprayType | null;
                scheduledDate: Date;
                dosageInstructions: string | null;
                alternativeOption: string | null;
                alternativeOption2: string | null;
                createdByAdvisorId: string;
                completedSprayId: string | null;
            }[];
            notes: string | null;
            cropName: string;
            variety: string | null;
            sowingDate: Date | null;
            stage: import(".prisma/client").$Enums.CropCycleStage;
            fertilizerLogs: never;
            irrigationLogs: never;
        };
        assignedAdvisor: {
            id: string;
            mobile: string;
            name: string;
        } | null;
        reportedBy: {
            id: string;
            mobile: string;
            name: string;
            sprayTankSizeL: number | null;
        };
        photos: {
            id: string;
            photoUrl: string;
            caption: string | null;
            uploadedAt: Date;
            cropProblemId: string;
        }[];
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        deletedAt: Date | null;
        description: string;
        title: string;
        status: import(".prisma/client").$Enums.CropProblemStatus;
        cancelledAt: Date | null;
        cropCycleId: string;
        reportedById: string;
        severity: import(".prisma/client").$Enums.CropProblemSeverity | null;
        advisorResponse: string | null;
        recommendedProduct: string | null;
        farmerRating: number | null;
        farmerFeedback: string | null;
        followUpDate: Date | null;
        forwardedToSeniorAt: Date | null;
        forwardedFromJuniorId: string | null;
        resolvedAt: Date | null;
        isOneTimeAppointment: boolean;
        appointmentFee: import("@prisma/client/runtime/library").Decimal | null;
        paidViaWallet: boolean;
        underReviewAt: Date | null;
        lastReminderAt: Date | null;
        reminderCount: number;
        refundedAt: Date | null;
        refundAmount: import("@prisma/client/runtime/library").Decimal | null;
        closedAt: Date | null;
        assignedAdvisorId: string | null;
    }>;
    forwardToSeniorDoctor(user: AuthUser, id: string): Promise<{
        cropCycle: {
            plot: {
                id: string;
                name: string;
                farmId: string;
            };
            id: string;
            spraySchedules: {
                id: string;
                createdAt: Date;
                updatedAt: Date;
                deletedAt: Date | null;
                status: import(".prisma/client").$Enums.SprayScheduleStatus;
                notes: string | null;
                cropCycleId: string;
                recommendedProduct: string | null;
                sprayType: import(".prisma/client").$Enums.SprayType | null;
                scheduledDate: Date;
                dosageInstructions: string | null;
                alternativeOption: string | null;
                alternativeOption2: string | null;
                createdByAdvisorId: string;
                completedSprayId: string | null;
            }[];
            notes: string | null;
            cropName: string;
            variety: string | null;
            sowingDate: Date | null;
            stage: import(".prisma/client").$Enums.CropCycleStage;
            fertilizerLogs: never;
            irrigationLogs: never;
        };
        assignedAdvisor: {
            id: string;
            mobile: string;
            name: string;
        } | null;
        reportedBy: {
            id: string;
            mobile: string;
            name: string;
            sprayTankSizeL: number | null;
        };
        photos: {
            id: string;
            photoUrl: string;
            caption: string | null;
            uploadedAt: Date;
            cropProblemId: string;
        }[];
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        deletedAt: Date | null;
        description: string;
        title: string;
        status: import(".prisma/client").$Enums.CropProblemStatus;
        cancelledAt: Date | null;
        cropCycleId: string;
        reportedById: string;
        severity: import(".prisma/client").$Enums.CropProblemSeverity | null;
        advisorResponse: string | null;
        recommendedProduct: string | null;
        farmerRating: number | null;
        farmerFeedback: string | null;
        followUpDate: Date | null;
        forwardedToSeniorAt: Date | null;
        forwardedFromJuniorId: string | null;
        resolvedAt: Date | null;
        isOneTimeAppointment: boolean;
        appointmentFee: import("@prisma/client/runtime/library").Decimal | null;
        paidViaWallet: boolean;
        underReviewAt: Date | null;
        lastReminderAt: Date | null;
        reminderCount: number;
        refundedAt: Date | null;
        refundAmount: import("@prisma/client/runtime/library").Decimal | null;
        closedAt: Date | null;
        assignedAdvisorId: string | null;
    }>;
}
