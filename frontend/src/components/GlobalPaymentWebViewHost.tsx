import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { WebView } from 'react-native-webview';
import { useQueryClient } from '@tanstack/react-query';
import { FONT } from '@/constants/theme';
import { useAuth } from '@/src/store/auth-context';
import { verifyCashfreePayment } from '@/src/services/cashfree-payment';
import { verifyFarmerPlanPayment } from '@/src/api/farmerPlanPayments.api';
import {
  PaymentGatewayReturnCallback,
  PaymentGatewayReturnResult,
  registerPaymentGatewayHost,
} from '@/src/utils/openPaymentGateway';

const UPI_INTENT_PREFIXES = [
  'upi://',
  'phonepe://',
  'tez://',
  'paytmmp://',
  'gpay://',
  'bhim://',
  'intent://',
];

function isReturnUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    lower.includes('/payment/return') ||
    lower.includes('payment-return') ||
    lower.includes('payment-status') ||
    lower.includes('plan_payment_id=') ||
    lower.includes('razorpay_payment_link_status=') ||
    (lower.includes('/orders') && (lower.includes('status=') || lower.includes('order_id='))) ||
    lower.startsWith('farmsking://')
  );
}

function parseQueryParam(url: string, key: string): string | null {
  try {
    const queryPart = url.split('?')[1]?.split('#')[0] || '';
    const params = new URLSearchParams(queryPart);
    return params.get(key);
  } catch {
    return null;
  }
}

export function GlobalPaymentWebViewHost() {
  const queryClient = useQueryClient();
  const { refreshUser } = useAuth();

  const [gatewayUrl, setGatewayUrl] = useState<string | null>(null);
  const [pageLoading, setPageLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);

  const onReturnRef = useRef<PaymentGatewayReturnCallback | undefined>(undefined);
  const handledReturnRef = useRef(false);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    return registerPaymentGatewayHost(({ url, onReturn }) => {
      handledReturnRef.current = false;
      onReturnRef.current = onReturn;
      setPageLoading(true);
      setVerifying(false);
      setGatewayUrl(url);
    });
  }, []);

  const invalidateAllAppCaches = useCallback(async () => {
    await Promise.allSettled([
      queryClient.invalidateQueries({ queryKey: ['my-orders'] }),
      queryClient.invalidateQueries({ queryKey: ['farmer-plan-payments'] }),
      queryClient.invalidateQueries({ queryKey: ['farmerPlan'] }),
      queryClient.invalidateQueries({ queryKey: ['advisor-assignments'] }),
      queryClient.invalidateQueries({ queryKey: ['crops'] }),
      queryClient.invalidateQueries({ queryKey: ['my-crops'] }),
      queryClient.invalidateQueries({ queryKey: ['subscriptions'] }),
      queryClient.invalidateQueries({ queryKey: ['plan-payments'] }),
      queryClient.invalidateQueries({ queryKey: ['subscription-status'] }),
      queryClient.invalidateQueries({ queryKey: ['wallet'] }),
      refreshUser?.(),
    ]);
  }, [queryClient, refreshUser]);

  const finishAndClose = useCallback(
    async (result?: PaymentGatewayReturnResult) => {
      setGatewayUrl(null);
      setVerifying(false);
      await invalidateAllAppCaches();
      const cb = onReturnRef.current;
      onReturnRef.current = undefined;
      if (cb) {
        await Promise.resolve(cb(result)).catch(() => {});
      }
    },
    [invalidateAllAppCaches],
  );

  const handleDetectedReturnUrl = useCallback(
    async (returnUrl: string) => {
      if (handledReturnRef.current) return;
      handledReturnRef.current = true;
      setVerifying(true);

      const rawOrderId = parseQueryParam(returnUrl, 'order_id');
      const rawPlanPaymentId = parseQueryParam(returnUrl, 'plan_payment_id');
      const rawStatus = parseQueryParam(returnUrl, 'status');

      const planPaymentId = rawPlanPaymentId
        ? rawPlanPaymentId
        : rawOrderId && rawOrderId.startsWith('PLAN-')
          ? rawOrderId.replace('PLAN-', '')
          : null;

      let result: PaymentGatewayReturnResult = {
        orderId: rawOrderId,
        planPaymentId,
        status: rawStatus || undefined,
      };

      // Poll up to 5 times (every 2s) when gateway is still settling so payment is confirmed before closing/redirecting
      const maxAttempts = 5;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          if (planPaymentId) {
            const res = await verifyFarmerPlanPayment(planPaymentId);
            const st = String(res?.status || '').toUpperCase();
            result = {
              ...result,
              verified: Boolean(res?.verified || st === 'CONFIRMED'),
              status: st || result.status,
            };
          } else if (rawOrderId) {
            const res = await verifyCashfreePayment(rawOrderId);
            const st = String(res?.orderStatus || res?.status || '').toUpperCase();
            result = {
              ...result,
              verified: st === 'PAID' || st === 'SUCCESS' || st === 'COMPLETED',
              status: st || result.status,
            };
          } else {
            break;
          }
        } catch {
          // Retry on transient network error
        }

        const upperStatus = String(result.status || '').toUpperCase();
        const isTerminalFailure = upperStatus === 'FAILED' || upperStatus === 'CANCELLED' || upperStatus === 'REJECTED';
        if (result.verified || isTerminalFailure || attempt === maxAttempts) {
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }

      await finishAndClose(result);
    },
    [finishAndClose],
  );

  if (Platform.OS === 'web' || !gatewayUrl) return null;

  return (
    <Modal
      visible={Boolean(gatewayUrl)}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={() => {
        if (!handledReturnRef.current) {
          handledReturnRef.current = true;
          void finishAndClose({ closedManually: true });
        }
      }}
    >
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Ionicons name="shield-checkmark" size={18} color="#16a34a" />
            <Text style={styles.headerTitle}>Secure Payment</Text>
          </View>
          <TouchableOpacity
            style={styles.closeBtn}
            activeOpacity={0.8}
            onPress={() => {
              if (!handledReturnRef.current) {
                handledReturnRef.current = true;
                void finishAndClose({ closedManually: true });
              }
            }}
          >
            <Ionicons name="close" size={20} color="#0f172a" />
          </TouchableOpacity>
        </View>

        <View style={styles.webviewWrap}>
          <WebView
            source={{ uri: gatewayUrl }}
            style={styles.webview}
            javaScriptEnabled
            domStorageEnabled
            onLoadStart={() => setPageLoading(true)}
            onLoadEnd={() => setPageLoading(false)}
            onNavigationStateChange={(navState) => {
              if (navState?.url && isReturnUrl(navState.url)) {
                void handleDetectedReturnUrl(navState.url);
              }
            }}
            onShouldStartLoadWithRequest={(req) => {
              const reqUrl = req?.url || '';
              if (!reqUrl) return false;
              if (isReturnUrl(reqUrl)) {
                void handleDetectedReturnUrl(reqUrl);
                return false;
              }
              const lower = reqUrl.toLowerCase();
              if (UPI_INTENT_PREFIXES.some((prefix) => lower.startsWith(prefix))) {
                Linking.openURL(reqUrl).catch(() => {});
                return false;
              }
              return true;
            }}
          />

          {(pageLoading || verifying) && (
            <View style={styles.loadingOverlay} pointerEvents="none">
              <View style={styles.loadingCard}>
                <ActivityIndicator size="small" color="#16a34a" />
                <Text style={styles.loadingText}>
                  {verifying ? 'Confirming payment...' : 'Loading secure payment...'}
                </Text>
              </View>
            </View>
          )}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    backgroundColor: '#ffffff',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 15,
    fontFamily: FONT.extraBold,
    color: '#0f172a',
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  webviewWrap: {
    flex: 1,
    position: 'relative',
  },
  webview: {
    flex: 1,
  },
  loadingOverlay: {
    position: 'absolute',
    top: 12,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  loadingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.96)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  loadingText: {
    fontSize: 12,
    fontFamily: FONT.semiBold,
    color: '#334155',
  },
});
