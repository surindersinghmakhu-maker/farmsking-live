import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { AppSettingsService } from '../app-settings/app-settings.service';
import { FarmerPlanPaymentsService } from '../farmer-plan-payments/farmer-plan-payments.service';
import { OrdersService } from '../orders/orders.service';
import { ReferralsService } from '../referrals/referrals.service';
import { CreateRazorpayOrderDto, CreateRazorpaySubscriptionDto, VerifyRazorpayPaymentDto } from './dto/razorpay.dto';
import type { AuthUser } from '../../common/types/auth-user.type';
export declare class RazorpayService {
    private readonly configService;
    private readonly prisma;
    private readonly appSettingsService?;
    private readonly farmerPlanPaymentsService?;
    private readonly ordersService?;
    private readonly referralsService?;
    private readonly logger;
    private keyId;
    private keySecret;
    private webhookSecret;
    constructor(configService: ConfigService, prisma: PrismaService, appSettingsService?: AppSettingsService | undefined, farmerPlanPaymentsService?: FarmerPlanPaymentsService | undefined, ordersService?: OrdersService | undefined, referralsService?: ReferralsService | undefined);
    createOrderForCaller(user: AuthUser, dto: CreateRazorpayOrderDto): Promise<{
        orderId: string;
        razorpayOrderId: any;
        amount: number;
        currency: string;
        keyId: string;
    }>;
    createPaymentLink(dto: {
        orderId: string;
        amount: number;
        customerPhone?: string;
        customerName?: string;
        callbackUrl?: string;
        notes?: Record<string, any>;
    }): Promise<{
        orderId: string;
        razorpayOrderId: any;
        shortUrl: any;
        paymentLink: any;
        amount: number;
        keyId: string;
    }>;
    checkPaymentLinkByReferenceId(referenceId: string): Promise<{
        paid: boolean;
        status: string;
        paymentId?: string;
    }>;
    private getCredentials;
    private getBasicAuthHeader;
    createStandardOrder(dto: CreateRazorpayOrderDto): Promise<{
        orderId: string;
        razorpayOrderId: any;
        amount: number;
        currency: string;
        keyId: string;
    }>;
    createSubscription(dto: CreateRazorpaySubscriptionDto): Promise<{
        subscriptionId: any;
        planId: any;
        shortUrl: any;
        status: any;
        amount: number;
        keyId: string;
    }>;
    verifyPayment(dto: VerifyRazorpayPaymentDto, caller?: AuthUser): Promise<{
        success: boolean;
        message: string;
        orderId?: string;
    }>;
    verifyWebhookSignature(rawBody: string, signature: string, secret: string): boolean;
    handleWebhook(rawBody: string, signatureHeader?: string): Promise<{
        status: string;
        event: any;
    }>;
    private handleFulfillment;
    handlePlanPaymentSuccess(orderId: string, paymentData?: any, isRecurring?: boolean): Promise<void>;
    handleGardenerPlanPaymentSuccess(orderId: string, paymentData?: any): Promise<void>;
}
