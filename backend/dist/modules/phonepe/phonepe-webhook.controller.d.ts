import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PhonePeService } from './phonepe.service';
import { FarmerPlanPaymentsService } from '../farmer-plan-payments/farmer-plan-payments.service';
import { OrdersService } from '../orders/orders.service';
import { ReferralsService } from '../referrals/referrals.service';
interface PhonePeWebhookPayload {
    event: string;
    payload: {
        orderId: string;
        merchantOrderId: string;
        state: 'COMPLETED' | 'FAILED' | 'PENDING';
        amount: number;
    };
}
export declare class PhonePeWebhookController {
    private readonly prisma;
    private readonly phonePeService;
    private readonly notificationsService;
    private readonly farmerPlanPaymentsService;
    private readonly referralsService?;
    private readonly ordersService?;
    private readonly logger;
    constructor(prisma: PrismaService, phonePeService: PhonePeService, notificationsService: NotificationsService, farmerPlanPaymentsService: FarmerPlanPaymentsService, referralsService?: ReferralsService | undefined, ordersService?: OrdersService | undefined);
    getStatus(merchantOrderId: string): Promise<{
        orderId: string;
        state: string;
        amount: number;
        success: boolean;
        message?: undefined;
    } | {
        success: boolean;
        state: string;
        message: any;
    }>;
    handleWebhook(authorization: string | undefined, body: PhonePeWebhookPayload): Promise<{
        status: string;
    }>;
    private handleSuccessFulfillment;
}
export {};
