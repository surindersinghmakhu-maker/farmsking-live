export declare class CreatePartyDto {
    name: string;
    address: string;
    mobile?: string;
    partyType?: string;
    kingId?: string;
    isVerified?: boolean;
    openingBalance?: number;
    openingBalanceType?: 'PAYABLE' | 'RECEIVABLE';
}
