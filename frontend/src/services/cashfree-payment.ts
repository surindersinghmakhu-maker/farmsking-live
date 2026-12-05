import { apiClient } from '../api/client';
import { openPaymentGateway } from '../utils/openPaymentGateway';

export interface CashfreeOrderParams {
  orderId: string;
  amount: number;
  purpose: 'PLAN_PURCHASE' | 'GARDEN_CARD' | 'PRODUCT_SHOPPING' | 'DOCTOR_CONSULTATION' | 'WALLET_TOPUP';
  customerName?: string;
  customerPhone?: string;
}

export interface CashfreeOrderResult {
  orderId: string;
  paymentSessionId: string;
  paymentLink?: string;
  orderStatus: string;
}

/** Resolve Cashfree hosted checkout base dynamically from EXPO_PUBLIC_CASHFREE_ENV (default: production). */
export function resolveCashfreeSessionCheckoutUrl(sessionId?: string | null): string | null {
  if (!sessionId) return null;
  const cfEnv = String(process.env.EXPO_PUBLIC_CASHFREE_ENV || '').toUpperCase();
  const base =
    cfEnv === 'SANDBOX' || cfEnv === 'TEST'
      ? 'https://payments-test.cashfree.com/order/#'
      : 'https://payments.cashfree.com/order/#';
  return `${base}${sessionId}`;
}

/** Pick backend-supplied payment link first, falling back dynamically to Cashfree session URL. */
export function resolveGatewayCheckoutUrl(res: any): string | null {
  if (!res) return null;
  return (
    res.paymentLink ||
    res.phonepeRedirectUrl ||
    res.cashfreePaymentLink ||
    res.razorpayShortUrl ||
    resolveCashfreeSessionCheckoutUrl(res.cashfreeSessionId || res.paymentSessionId) ||
    null
  );
}

/**
 * Initialize Cashfree payment order session from backend
 */
export const createCashfreePaymentOrder = async (
  params: CashfreeOrderParams,
): Promise<CashfreeOrderResult> => {
  const res = await apiClient.post<CashfreeOrderResult>('/cashfree/orders/create', {
    orderId: params.orderId,
    amount: params.amount,
    purpose: params.purpose,
    customerName: params.customerName,
    customerPhone: params.customerPhone,
  });
  return res.data;
};

/**
 * Verify Cashfree payment status after checkout return
 */
export const verifyCashfreePayment = async (orderId: string) => {
  const res = await apiClient.get(`/cashfree/orders/${orderId}/verify`);
  return res.data;
};

/**
 * Open Cashfree Checkout Web Gateway (prefers backend-returned paymentLink when available)
 */
export const launchCashfreeCheckout = async (
  sessionId: string,
  _orderId: string,
  paymentLink?: string | null,
) => {
  const checkoutUrl = paymentLink || resolveCashfreeSessionCheckoutUrl(sessionId);
  if (checkoutUrl) {
    await openPaymentGateway(checkoutUrl);
  }
};
