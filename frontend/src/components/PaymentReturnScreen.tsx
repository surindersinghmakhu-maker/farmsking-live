import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { verifyCashfreePayment } from '@/src/services/cashfree-payment';
import { verifyFarmerPlanPayment } from '@/src/api/farmerPlanPayments.api';
import { useAuth } from '@/src/store/auth-context';
import { FONT, RADIUS } from '@/constants/theme';

export function PaymentReturnScreen({ title = 'Payment Status' }: { title?: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, refreshUser } = useAuth();
  const params = useLocalSearchParams<{
    order_id?: string;
    plan_payment_id?: string;
    status?: string;
  }>();

  const [checking, setChecking] = useState(true);
  const [statusLabel, setStatusLabel] = useState<'SUCCESS' | 'PENDING' | 'FAILED'>('PENDING');
  const [message, setMessage] = useState('Confirming your payment with the gateway. Please wait...');
  const [retryTrigger, setRetryTrigger] = useState(0);

  useEffect(() => {
    let active = true;
    async function verify() {
      setChecking(true);
      try {
        const planPaymentId = params.plan_payment_id
          ? String(params.plan_payment_id)
          : params.order_id && String(params.order_id).startsWith('PLAN-')
            ? String(params.order_id).replace('PLAN-', '')
            : null;

        const maxAttempts = planPaymentId || params.order_id ? 5 : 1;
        let finalState: 'SUCCESS' | 'PENDING' | 'FAILED' = 'PENDING';
        let finalMsg = 'Your payment is still pending confirmation.';

        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
          if (!active) return;

          if (planPaymentId) {
            const res = await verifyFarmerPlanPayment(planPaymentId);
            if (!active) return;
            const st = String(res?.status || '').toUpperCase();
            if (res?.verified || st === 'CONFIRMED') {
              finalState = 'SUCCESS';
              finalMsg = 'Service Activated! Your Crop Doctor plan is now active and your selected crop has been sent to the doctor for review.';
              break;
            } else if (st === 'REJECTED' || st === 'FAILED') {
              finalState = 'FAILED';
              finalMsg = 'Payment was declined or failed. Please try again from Crop Care.';
              break;
            } else {
              finalState = 'PENDING';
              finalMsg = 'Payment is still syncing with the bank/gateway. Tap "Verify Again" in a few seconds.';
            }
          } else if (params.order_id) {
            const res = await verifyCashfreePayment(String(params.order_id));
            if (!active) return;
            const st = String(res?.orderStatus || res?.status || '').toUpperCase();
            if (st === 'PAID' || st === 'SUCCESS' || st === 'COMPLETED') {
              finalState = 'SUCCESS';
              finalMsg = 'Order Payment Confirmed! Your payment has been verified and your order is confirmed.';
              break;
            } else if (st === 'FAILED' || st === 'CANCELLED') {
              finalState = 'FAILED';
              finalMsg = 'Payment was not completed. You can retry from your Orders page.';
              break;
            } else {
              finalState = 'PENDING';
              finalMsg = 'Your payment is being confirmed by the bank. Please tap "Verify Again" shortly.';
            }
          } else if (params.status === 'success') {
            finalState = 'SUCCESS';
            finalMsg = 'Payment confirmed! Your service or order status has been updated.';
            break;
          } else {
            finalState = 'PENDING';
            finalMsg = 'Returned from payment gateway. Tap "Verify Again" or continue to your dashboard.';
            break;
          }

          if (attempt < maxAttempts) {
            await new Promise((resolve) => setTimeout(resolve, 2000));
          }
        }

        if (!active) return;
        setStatusLabel(finalState);
        setMessage(finalMsg);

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

        if (active && finalState === 'SUCCESS' && planPaymentId && user) {
          setTimeout(() => {
            if (!active) return;
            const roles = [user.role, ...(user.roles || [])];
            const isPartner = roles.some((r) => ['AGENT', 'ADVISOR', 'FARM_ADVISOR', 'GARDEN_ADVISOR'].includes(r));
            if (!isPartner) {
              router.replace('/(user)/(tabs)/farm?subtab=CROP_CARE' as any);
            }
          }, 1200);
        }
      } catch {
        if (!active) return;
        setStatusLabel('PENDING');
        setMessage('Could not confirm payment yet. Please tap "Verify Again" to check live status.');
      } finally {
        if (active) setChecking(false);
      }
    }
    verify();
    return () => {
      active = false;
    };
  }, [params.order_id, params.plan_payment_id, params.status, retryTrigger]);

  const handleGoHome = () => {
    // Never redirect a logged-in user to the public website home page '/'
    if (user) {
      const roles = [user.role, ...(user.roles || [])];
      if (roles.includes('ADMIN') || roles.includes('SUPER_ADMIN')) {
        router.replace('/admin' as any);
        return;
      }
      if (roles.includes('SELLER') && !roles.some((r) => ['FARMER', 'GARDENER', 'TRADER'].includes(r))) {
        router.replace('/seller-dashboard' as any);
        return;
      }
      const isPartner = roles.some((r) => ['AGENT', 'ADVISOR', 'FARM_ADVISOR', 'GARDEN_ADVISOR'].includes(r));
      const isPlanBooking = Boolean(params.plan_payment_id || (params.order_id && String(params.order_id).startsWith('PLAN-')));
      if (!isPartner && isPlanBooking) {
        router.replace('/(user)/(tabs)/farm?subtab=CROP_CARE' as any);
        return;
      }
      router.replace((isPartner ? '/(partner)/(tabs)' : '/(user)/(tabs)') as any);
    } else {
      router.replace('/(auth)/login' as any);
    }
  };

  const handleGoOrders = () => {
    if (user) {
      router.replace('/(user)/(tabs)/orders' as any);
    } else {
      router.replace('/order-tracking' as any);
    }
  };

  const iconName =
    statusLabel === 'SUCCESS'
      ? 'checkmark-circle'
      : statusLabel === 'FAILED'
      ? 'close-circle'
      : 'time';
  const iconColor =
    statusLabel === 'SUCCESS'
      ? '#16a34a'
      : statusLabel === 'FAILED'
      ? '#dc2626'
      : '#d97706';

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        <View style={styles.card}>
          {checking ? (
            <ActivityIndicator size="large" color="#16a34a" style={{ marginBottom: 16 }} />
          ) : (
            <Ionicons name={iconName} size={56} color={iconColor} style={{ marginBottom: 12 }} />
          )}

          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>

          {params.order_id ? (
            <Text style={styles.meta}>Order Ref: {params.order_id}</Text>
          ) : null}

          <View style={styles.actions}>
            {!checking && statusLabel === 'PENDING' ? (
              <TouchableOpacity
                style={[styles.primaryBtn, { backgroundColor: '#2563eb' }]}
                onPress={() => setRetryTrigger((c) => c + 1)}
                activeOpacity={0.85}
              >
                <Text style={styles.primaryBtnText}>Verify Payment Again</Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              style={[styles.primaryBtn, checking && { opacity: 0.5 }]}
              disabled={checking}
              onPress={handleGoHome}
              activeOpacity={0.85}
            >
              <Text style={styles.primaryBtnText}>
                {checking
                  ? 'Confirming Payment...'
                  : (params.plan_payment_id || (params.order_id && String(params.order_id).startsWith('PLAN-')))
                    ? 'Back to Crop Doctor'
                    : 'Go to My Dashboard'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.secondaryBtn} onPress={handleGoOrders} activeOpacity={0.85}>
              <Text style={styles.secondaryBtnText}>View Orders</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#070c18',
  },
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#0f172a',
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 24,
    alignItems: 'center',
    ...(Platform.OS === 'web' ? ({ boxShadow: '0 20px 50px rgba(0,0,0,0.45)' } as any) : {}),
  },
  title: {
    fontSize: 20,
    fontFamily: FONT.bold,
    color: '#f8fafc',
    marginBottom: 8,
    textAlign: 'center',
  },
  message: {
    fontSize: 13.5,
    fontFamily: FONT.medium,
    color: '#cbd5e1',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 12,
  },
  meta: {
    fontSize: 12,
    fontFamily: FONT.semiBold,
    color: '#94a3b8',
    marginBottom: 16,
  },
  actions: {
    width: '100%',
    gap: 10,
    marginTop: 8,
  },
  primaryBtn: {
    width: '100%',
    backgroundColor: '#16a34a',
    paddingVertical: 13,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontFamily: FONT.bold,
  },
  secondaryBtn: {
    width: '100%',
    backgroundColor: '#1e293b',
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  secondaryBtnText: {
    color: '#e2e8f0',
    fontSize: 13.5,
    fontFamily: FONT.semiBold,
  },
});
