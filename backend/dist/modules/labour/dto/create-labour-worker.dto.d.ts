export declare class CreateLabourWorkerDto {
    name: string;
    mobile?: string;
    address?: string;
    photoUrl?: string;
    relation?: string;
    defaultRate?: number;
    defaultUnit?: string;
    notes?: string;
    farmId?: string;
    openingBalance?: number;
    openingBalanceType?: 'PAYABLE' | 'RECEIVABLE';
}
export declare class UpdateLabourWorkerDto {
    name?: string;
    mobile?: string;
    address?: string;
    photoUrl?: string;
    relation?: string;
    defaultRate?: number;
    defaultUnit?: string;
    notes?: string;
}
