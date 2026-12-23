import { CropProblemStatus } from '@prisma/client';
export declare class RespondCropProblemDto {
    advisorResponse: string;
    recommendedProduct?: string;
    advisorAudioUrl?: string;
    followUpDate?: string;
    status?: CropProblemStatus;
}
