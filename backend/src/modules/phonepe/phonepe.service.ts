import { createHash } from 'crypto';
import { BadRequestException, Inject, Injectable, Logger, Optional, forwardRef } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppSettingsService } from '../app-settings/app-settings.service';

interface PhonePeToken {
  accessToken: string;
  expiresAtMs: number;
  cacheKey: string;
}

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

/**
 * PhonePe Standard Checkout v2 (server-to-server): OAuth client-credentials token (cached until
 * expiry), Create Payment, Order Status, and webhook auth verification.
 */
@Injectable()
export class PhonePeService {
  private readonly logger = new Logger(PhonePeService.name);
  private cachedToken: PhonePeToken | null = null;

  constructor(
    private readonly configService: ConfigService,
    @Optional() @Inject(forwardRef(() => AppSettingsService))
    private readonly appSettingsService?: AppSettingsService,
  ) {}

  private async getConfig() {
    let providerCfg: any = null;
    try {
      const integrations = await this.appSettingsService?.getIntegrations();
      providerCfg = integrations?.gateway?.providers?.phonepe;
    } catch {
      // fall back to .env
    }

    const clientId = (providerCfg?.clientId || this.configService.get<string>('PHONEPE_CLIENT_ID') || '').trim();
    const clientSecret = (providerCfg?.clientSecret || this.configService.get<string>('PHONEPE_CLIENT_SECRET') || '').trim();
    const clientVersion = String(
      providerCfg?.clientVersion || this.configService.get<string>('PHONEPE_CLIENT_VERSION') || '1',
    ).trim();
    const webhookUsername = (providerCfg?.webhookUsername || this.configService.get<string>('PHONEPE_WEBHOOK_USERNAME') || '').trim();
    const webhookPassword = (providerCfg?.webhookPassword || this.configService.get<string>('PHONEPE_WEBHOOK_PASSWORD') || '').trim();
    const envRaw = (providerCfg?.env || this.configService.get<string>('PHONEPE_ENV', 'SANDBOX') || 'SANDBOX').toUpperCase();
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

  isConfigured(): boolean {
    return !!(
      this.configService.get<string>('PHONEPE_CLIENT_ID') &&
      this.configService.get<string>('PHONEPE_CLIENT_SECRET') &&
      this.configService.get<string>('PHONEPE_CLIENT_VERSION')
    );
  }

  private async getAccessToken(): Promise<{ token: string; apiBaseUrl: string }> {
    const cfg = await this.getConfig();
    if (!cfg.clientId || !cfg.clientSecret || !cfg.clientVersion) {
      throw new BadRequestException('PhonePe payment gateway is not configured yet. Please contact support.');
    }

    const cacheKey = `${cfg.clientId}:${cfg.isSandbox ? 'sbx' : 'prod'}`;
    if (
      this.cachedToken &&
      this.cachedToken.cacheKey === cacheKey &&
      this.cachedToken.expiresAtMs > Date.now() + 30_000
    ) {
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
      throw new BadRequestException('Could not connect to the payment gateway. Please try again.');
    }

    const data = (await res.json()) as { access_token: string; expires_at: number };
    this.cachedToken = { accessToken: data.access_token, expiresAtMs: data.expires_at * 1000, cacheKey };
    return { token: this.cachedToken.accessToken, apiBaseUrl: cfg.apiBaseUrl };
  }

  /** Creates a Standard Checkout payment session. `amountRupees` is converted to paisa for PhonePe. */
  async createPayment(merchantOrderId: string, amountRupees: number, redirectUrl: string): Promise<CreatePaymentResult> {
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
      throw new BadRequestException('Could not start the online payment. Please try again.');
    }

    const data = (await res.json()) as { orderId: string; state: string; redirectUrl: string };
    return { orderId: data.orderId, state: data.state, redirectUrl: data.redirectUrl };
  }

  async checkStatus(merchantOrderId: string): Promise<OrderStatusResult> {
    const { token, apiBaseUrl } = await this.getAccessToken();

    const res = await fetch(`${apiBaseUrl}/checkout/v2/order/${merchantOrderId}/status?details=false`, {
      method: 'GET',
      headers: { Authorization: `O-Bearer ${token}` },
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      this.logger.error(`PhonePe status check failed: ${res.status} ${text}`);
      throw new BadRequestException('Could not check payment status. Please try again.');
    }

    const data = (await res.json()) as { orderId: string; state: string; amount: number };
    return { orderId: data.orderId, state: data.state, amount: data.amount };
  }

  /** Verifies the webhook's Authorization header against SHA256(username:password), per PhonePe's basic-auth webhook scheme. */
  async verifyWebhookAuth(authorizationHeader: string | undefined): Promise<boolean> {
    const cfg = await this.getConfig();
    if (!cfg.webhookUsername || !cfg.webhookPassword || !authorizationHeader) return false;

    const expected = createHash('sha256').update(`${cfg.webhookUsername}:${cfg.webhookPassword}`).digest('hex');
    const a = Buffer.from(authorizationHeader.trim(), 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length) return false;
    const { timingSafeEqual } = require('crypto') as typeof import('crypto');
    return timingSafeEqual(a, b);
  }
}
