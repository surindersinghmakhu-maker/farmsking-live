import { ConfigService } from '@nestjs/config';
import { AppSettingsService } from '../app-settings/app-settings.service';
interface CreatePaymentResult {
    orderId: string;
    state: string;
    redirectUrl: string;
}
interface OrderStatusResult {
    orderId: string;
    state: string;
    amount: number;
}
export declare class PhonePeService {
    private readonly configService;
    private readonly appSettingsService?;
    private readonly logger;
    private cachedToken;
    constructor(configService: ConfigService, appSettingsService?: AppSettingsService | undefined);
    private getConfig;
    isConfigured(): boolean;
    private getAccessToken;
    createPayment(merchantOrderId: string, amountRupees: number, redirectUrl: string): Promise<CreatePaymentResult>;
    checkStatus(merchantOrderId: string): Promise<OrderStatusResult>;
    verifyWebhookAuth(authorizationHeader: string | undefined): Promise<boolean>;
}
export {};
