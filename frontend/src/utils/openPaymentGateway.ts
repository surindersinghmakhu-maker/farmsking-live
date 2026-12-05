import { Linking, Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';

export interface PaymentGatewayReturnResult {
  verified?: boolean;
  status?: string;
  orderId?: string | null;
  planPaymentId?: string | null;
  closedManually?: boolean;
}

export type PaymentGatewayReturnCallback = (
  result?: PaymentGatewayReturnResult,
) => void | Promise<void>;

type HostOpenRequest = {
  url: string;
  onReturn?: PaymentGatewayReturnCallback;
};

type HostListener = (req: HostOpenRequest) => void;

const hostListeners = new Set<HostListener>();

export function registerPaymentGatewayHost(listener: HostListener): () => void {
  hostListeners.add(listener);
  return () => {
    hostListeners.delete(listener);
  };
}

/**
 * Opens an HTTP/HTTPS payment gateway (Cashfree, PhonePe, Razorpay).
 * - On Web: navigates the current tab to the gateway URL.
 * - On Native (Android/iOS): opens an in-app WebView modal via GlobalPaymentWebViewHost
 *   so the user never leaves the app, and automatically verifies & activates plans on return.
 */
export async function openPaymentGateway(
  url: string,
  onReturn?: PaymentGatewayReturnCallback,
): Promise<void> {
  if (!url) return;

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.location.href = url;
    return;
  }

  if (hostListeners.size > 0) {
    hostListeners.forEach((fn) => {
      try {
        fn({ url, onReturn });
      } catch {}
    });
    return;
  }

  try {
    await WebBrowser.openBrowserAsync(url, {
      showTitle: true,
      enableBarCollapsing: true,
    });
  } catch {
    await Linking.openURL(url);
  } finally {
    if (onReturn) {
      await Promise.resolve(onReturn({ closedManually: true })).catch(() => {});
    }
  }
}
