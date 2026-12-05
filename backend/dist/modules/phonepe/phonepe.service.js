"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var PhonePeService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.PhonePeService = void 0;
const crypto_1 = require("crypto");
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const app_settings_service_1 = require("../app-settings/app-settings.service");
let PhonePeService = PhonePeService_1 = class PhonePeService {
    constructor(configService, appSettingsService) {
        this.configService = configService;
        this.appSettingsService = appSettingsService;
        this.logger = new common_1.Logger(PhonePeService_1.name);
        this.cachedToken = null;
    }
    async getConfig() {
        let providerCfg = null;
        try {
            const integrations = await this.appSettingsService?.getIntegrations();
            providerCfg = integrations?.gateway?.providers?.phonepe;
        }
        catch {
        }
        const clientId = (providerCfg?.clientId || this.configService.get('PHONEPE_CLIENT_ID') || '').trim();
        const clientSecret = (providerCfg?.clientSecret || this.configService.get('PHONEPE_CLIENT_SECRET') || '').trim();
        const clientVersion = String(providerCfg?.clientVersion || this.configService.get('PHONEPE_CLIENT_VERSION') || '1').trim();
        const webhookUsername = (providerCfg?.webhookUsername || this.configService.get('PHONEPE_WEBHOOK_USERNAME') || '').trim();
        const webhookPassword = (providerCfg?.webhookPassword || this.configService.get('PHONEPE_WEBHOOK_PASSWORD') || '').trim();
        const envRaw = (providerCfg?.env || this.configService.get('PHONEPE_ENV', 'SANDBOX') || 'SANDBOX').toUpperCase();
        const isSandbox = envRaw !== 'PRODUCTION';
        return {
            clientId,
            clientSecret,
            clientVersion,
            webhookUsername,
            webhookPassword,
            isSandbox,
            authBaseUrl: isSandbox
                ? 'https://api-preprod.phonepe.com/apis/pg-sandbox'
                : 'https://api.phonepe.com/apis/identity-manager',
            apiBaseUrl: isSandbox
                ? 'https://api-preprod.phonepe.com/apis/pg-sandbox'
                : 'https://api.phonepe.com/apis/pg',
        };
    }
    isConfigured() {
        return !!(this.configService.get('PHONEPE_CLIENT_ID') &&
            this.configService.get('PHONEPE_CLIENT_SECRET') &&
            this.configService.get('PHONEPE_CLIENT_VERSION'));
    }
    async getAccessToken() {
        const cfg = await this.getConfig();
        if (!cfg.clientId || !cfg.clientSecret || !cfg.clientVersion) {
            throw new common_1.BadRequestException('PhonePe payment gateway is not configured yet. Please contact support.');
        }
        const cacheKey = `${cfg.clientId}:${cfg.isSandbox ? 'sbx' : 'prod'}`;
        if (this.cachedToken &&
            this.cachedToken.cacheKey === cacheKey &&
            this.cachedToken.expiresAtMs > Date.now() + 30_000) {
            return { token: this.cachedToken.accessToken, apiBaseUrl: cfg.apiBaseUrl };
        }
        const body = new URLSearchParams({
            client_id: cfg.clientId,
            client_version: cfg.clientVersion,
            client_secret: cfg.clientSecret,
            grant_type: 'client_credentials',
        });
        const res = await fetch(`${cfg.authBaseUrl}/v1/oauth/token`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: body.toString(),
        });
        if (!res.ok) {
            const text = await res.text().catch(() => '');
            this.logger.error(`PhonePe token request failed: ${res.status} ${text}`);
            throw new common_1.BadRequestException('Could not connect to the payment gateway. Please try again.');
        }
        const data = (await res.json());
        this.cachedToken = { accessToken: data.access_token, expiresAtMs: data.expires_at * 1000, cacheKey };
        return { token: this.cachedToken.accessToken, apiBaseUrl: cfg.apiBaseUrl };
    }
    async createPayment(merchantOrderId, amountRupees, redirectUrl) {
        const { token, apiBaseUrl } = await this.getAccessToken();
        const res = await fetch(`${apiBaseUrl}/checkout/v2/pay`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `O-Bearer ${token}`,
            },
            body: JSON.stringify({
                merchantOrderId,
                amount: Math.round(amountRupees * 100),
                expireAfter: 1200,
                paymentFlow: {
                    type: 'PG_CHECKOUT',
                    merchantUrls: { redirectUrl },
                },
            }),
        });
        if (!res.ok) {
            const text = await res.text().catch(() => '');
            this.logger.error(`PhonePe create-payment failed: ${res.status} ${text}`);
            throw new common_1.BadRequestException('Could not start the online payment. Please try again.');
        }
        const data = (await res.json());
        return { orderId: data.orderId, state: data.state, redirectUrl: data.redirectUrl };
    }
    async checkStatus(merchantOrderId) {
        const { token, apiBaseUrl } = await this.getAccessToken();
        const res = await fetch(`${apiBaseUrl}/checkout/v2/order/${merchantOrderId}/status?details=false`, {
            method: 'GET',
            headers: { Authorization: `O-Bearer ${token}` },
        });
        if (!res.ok) {
            const text = await res.text().catch(() => '');
            this.logger.error(`PhonePe status check failed: ${res.status} ${text}`);
            throw new common_1.BadRequestException('Could not check payment status. Please try again.');
        }
        const data = (await res.json());
        return { orderId: data.orderId, state: data.state, amount: data.amount };
    }
    async verifyWebhookAuth(authorizationHeader) {
        const cfg = await this.getConfig();
        if (!cfg.webhookUsername || !cfg.webhookPassword || !authorizationHeader)
            return false;
        const expected = (0, crypto_1.createHash)('sha256').update(`${cfg.webhookUsername}:${cfg.webhookPassword}`).digest('hex');
        const a = Buffer.from(authorizationHeader.trim(), 'utf8');
        const b = Buffer.from(expected, 'utf8');
        if (a.length !== b.length)
            return false;
        const { timingSafeEqual } = require('crypto');
        return timingSafeEqual(a, b);
    }
};
exports.PhonePeService = PhonePeService;
exports.PhonePeService = PhonePeService = PhonePeService_1 = __decorate([
    (0, common_1.Injectable)(),
    __param(1, (0, common_1.Optional)()),
    __param(1, (0, common_1.Inject)((0, common_1.forwardRef)(() => app_settings_service_1.AppSettingsService))),
    __metadata("design:paramtypes", [config_1.ConfigService,
        app_settings_service_1.AppSettingsService])
], PhonePeService);
//# sourceMappingURL=phonepe.service.js.map