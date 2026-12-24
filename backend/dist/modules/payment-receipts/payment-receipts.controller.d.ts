import type { AuthUser } from '../../common/types/auth-user.type';
import { PaymentReceiptsService } from './payment-receipts.service';
export declare class PaymentReceiptsController {
    private readonly paymentReceiptsService;
    constructor(paymentReceiptsService: PaymentReceiptsService);
    countMine(user: AuthUser): Promise<{
        count: number;
    }>;
    getHistory(user: AuthUser, fromDate?: string, toDate?: string): Promise<{
        totalIn: number;
        totalOut: number;
        netFlow: number;
        entries: {
            id: string;
            direction: "IN" | "OUT";
            category: "PARTY_RECEIPT" | "PARTY_PAYMENT" | "LABOUR" | "EXPENSE" | "SALE_RECEIPT";
            title: string;
            subtitle: string;
            refNo?: string;
            amount: number;
            date: string;
            partyId?: string;
            paymentReceiptId?: string;
            saleBillId?: string;
        }[];
    }>;
    findOne(user: AuthUser, id: string): Promise<{
        id: string;
        createdAt: Date;
        farmerId: string;
        partyId: string;
        partyName: string;
        previousBalance: import("@prisma/client/runtime/library").Decimal;
        receiptNo: string;
        isReceived: boolean;
        paymentAmount: import("@prisma/client/runtime/library").Decimal;
        netBalance: import("@prisma/client/runtime/library").Decimal;
    }>;
}
