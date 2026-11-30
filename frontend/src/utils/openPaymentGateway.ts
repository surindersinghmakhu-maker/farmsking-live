import { Linking, Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';

/**
 * Opens an external HTTP/HTTPS payment gateway (Cashfree, PhonePe, Razorpay).
 * - On Web: navigates the current tab to the gateway URL.
 * - On Native (Android/iOS): opens an in-app Custom Tab via expo-web-browser so
 *   returning from payment never leaves the user on a blank/orphaned external browser screen.
 */
export async function openPaymentGateway(
  url: string,
  onReturn?: () => void | Promise<void>,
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
      await Promise.resolve(onReturn()).catch(() => {});
    }
  }
}
