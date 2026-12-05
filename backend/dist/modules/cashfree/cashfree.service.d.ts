import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { AppSettingsService } from '../app-settings/app-settings.service';
import { FarmerPlanPaymentsService } from '../farmer-plan-payments/farmer-plan-payments.service';
import { OrdersService } from '../orders/orders.service';
import { NurseryService } from '../nursery/nursery.service';
import { ReferralsService } from '../referrals/referrals.service';
import { CreateCashfreeVendorDto, CreateSplitOrderDto } from './dto/cashfree.dto';
import type { AuthUser } from '../../common/types/auth-user.type';
export declare class CashfreeService {
    private readonly configService;
    private readonly prisma;
    private readonly farmerPlanPaymentsService?;
    private readonly referralsService?;
    private readonly appSettingsService?;
    private readonly ordersService?;
    private readonly nurseryService?;
    private readonly logger;
    private readonly appId;
    private readonly secretKey;
    private readonly baseUrl;
    constructor(configService: ConfigService, prisma: PrismaService, farmerPlanPaymentsService?: FarmerPlanPaymentsService | undefined, referralsService?: ReferralsService | undefined, appSettingsService?: AppSettingsService | undefined, ordersService?: OrdersService | undefined, nurseryService?: NurseryService | undefined);
    private getConfig;
    getCheckoutBaseUrl(): string;
    private getDynamicHeaders;
    private getHeaders;
    createOrderForCaller(user: AuthUser, dto: {
        orderId: string;
        amount?: number;
        customerName?: string;
        customerPhone?: string;
    }): Promise<{
        orderId: any;
        paymentSessionId: any;
        paymentLink: string;
        orderStatus: any;
    }>;
    createVendorOnCashfree(dto: CreateCashfreeVendorDto): Promise<any>;
    createSplitOrder(dto: CreateSplitOrderDto): Promise<{
        orderId: any;
        paymentSessionId: any;
        paymentLink: string;
        orderStatus: any;
    }>;
    createStandardOrder(dto: {
        orderId: string;
        amount: number;
        customerId: string;
        customerPhone: string;
        customerName?: string;
    }): Promise<{
        orderId: any;
        paymentSessionId: any;
        paymentLink: string;
        orderStatus: any;
    }>;
    createSubscription(dto: {
        subscriptionId: string;
        planName: string;
        amount: number;
        intervalType?: 'MONTH' | 'YEAR';
        customerId: string;
        customerPhone: string;
        customerEmail?: string;
        customerName?: string;
    }): Promise<{
        subscriptionId: any;
        paymentSessionId: any;
        subscriptionLink: any;
    }>;
    verifyPayment(orderId: string, caller?: AuthUser): Promise<any>;
    handlePaymentSuccess(orderId: string, cashfreeData: any): Promise<void>;
    handleWebhook(body: any, signature?: string, timestamp?: string, rawBody?: string): Promise<{
        status: string;
    }>;
    handleWalletTopupSuccess(orderId: string, cashfreeData: any): Promise<void>;
    handleDoctorConsultationSuccess(orderId: string): Promise<void>;
    handlePlanPaymentSuccess(orderId: string, cashfreeData?: any): Promise<void>;
    handleGardenerPlanPaymentSuccess(orderId: string, cashfreeData?: any): Promise<void>;
}
