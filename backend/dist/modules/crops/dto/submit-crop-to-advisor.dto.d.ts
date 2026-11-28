import { HiringModelType } from '@prisma/client';
export declare class SubmitCropToAdvisorDto {
    advisorId?: string;
    hiringModel?: HiringModelType;
    notes?: string;
    autoActivate?: boolean;
}
