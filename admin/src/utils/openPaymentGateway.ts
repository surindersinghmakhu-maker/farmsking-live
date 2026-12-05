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

export async function openPaymentGateway(
  url: string,
  onReturn?: PaymentGatewayReturnCallback,
): Promise<void> {
  if (!url) return;

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.location.href = url;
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
