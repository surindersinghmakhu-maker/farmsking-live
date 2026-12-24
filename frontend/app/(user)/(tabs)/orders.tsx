import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View, Platform } from 'react-native';
import { usePullToRefresh } from '@/src/hooks/usePullToRefresh';
import { useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from '@/src/utils/haptics';
import { RoleThemes } from '@/constants/Colors';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { useCancelOrder, useMyOrders, useInitiateCashfreePayment } from '@/src/hooks/useOrders';
import { openPaymentGateway } from '@/src/utils/openPaymentGateway';
import { CustomerOrder, OrderStatus } from '@/src/types/api';
import { showAppToast } from '@/src/components/GlobalToastHost';
import { useLanguage } from '@/src/store/language-context';
import { translateOrderStatus } from '@/src/utils/farmerI18n';

const theme = RoleThemes.CUSTOMER;

const tap = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};

const STATUS_META: Record<OrderStatus, { label: string; bg: string; color: string }> = {
  PLACED: { label: 'Placed', bg: '#fef3c7', color: '#b45309' },
  CONFIRMED: { label: 'Confirmed', bg: '#d1fae5', color: '#047857' },
  PACKING: { label: 'Packing', bg: '#e0e7ff', color: '#4338ca' },
  PACKED: { label: 'Packed', bg: '#dbeafe', color: '#1d4ed8' },
  DISPATCHED: { label: 'Dispatched', bg: '#dbeafe', color: '#1d4ed8' },
  DELIVERED: { label: 'Delivered', bg: '#f1f5f9', color: '#334155' },
  CANCELLED: { label: 'Cancelled', bg: '#fee2e2', color: '#dc2626' },
};

export default function OrdersScreen() {
  const { data: orders, isLoading } = useMyOrders();
  const { t } = useLanguage();
  const { refreshing, onRefresh } = usePullToRefresh();
  const [filter, setFilter] = useState<'ALL' | 'ACTIVE' | 'DELIVERED' | 'CANCELLED'>('ALL');
  const slideAnim = useRef(new Animated.Value(0)).current;

  const allOrders = useMemo(() => orders || [], [orders]);
  const activeOrders = useMemo(
    () => allOrders.filter((o) => ['PLACED', 'CONFIRMED', 'PACKING', 'PACKED', 'DISPATCHED'].includes(o.status)),
    [allOrders]
  );
  const deliveredOrders = useMemo(
    () => allOrders.filter((o) => o.status === 'DELIVERED'),
    [allOrders]
  );
  const cancelledOrders = useMemo(
    () => allOrders.filter((o) => o.status === 'CANCELLED'),
    [allOrders]
  );

  const displayedOrders = useMemo(() => {
    if (filter === 'ACTIVE') return activeOrders;
    if (filter === 'DELIVERED') return deliveredOrders;
    if (filter === 'CANCELLED') return cancelledOrders;
    return allOrders;
  }, [filter, allOrders, activeOrders, deliveredOrders, cancelledOrders]);

  const ORDER_TABS: Array<{ id: 'ALL' | 'ACTIVE' | 'DELIVERED' | 'CANCELLED'; label: string; count: number; color: string }> = [
    { id: 'ALL', label: 'All', count: allOrders.length, color: theme.primary },
    { id: 'ACTIVE', label: 'Active', count: activeOrders.length, color: '#0284c7' },
    { id: 'DELIVERED', label: 'Delivered', count: deliveredOrders.length, color: '#16a34a' },
    { id: 'CANCELLED', label: 'Cancelled', count: cancelledOrders.length, color: '#dc2626' },
  ];

  useEffect(() => {
    const targetIdx = ORDER_TABS.findIndex((t) => t.id === filter);
    Animated.spring(slideAnim, {
      toValue: targetIdx >= 0 ? targetIdx : 0,
      friction: 9,
      tension: 65,
      useNativeDriver: false,
    }).start();
  }, [filter]);

  return (
    <View style={styles.container}>
      <View style={styles.hero}>
        <View style={styles.heroInner}>
          <Text style={styles.heroTitle}>{t('myOrdersTitle', 'My Orders')}</Text>
          <View style={styles.orderCountPill}>
            <Text style={styles.orderCountText}>{allOrders.length} Total</Text>
          </View>
        </View>
      </View>

      {/* Compact Sliding Segmented Tab Filter Bar */}
      <View style={styles.tabContainer}>
        <View style={styles.tabTrack}>
          <Animated.View
            style={[
              styles.slidingPill,
              {
                left: slideAnim.interpolate({
                  inputRange: [0, 1, 2, 3],
                  outputRange: ['0%', '25%', '50%', '75%'],
                }),
                backgroundColor: ORDER_TABS?.find((t) => t.id === filter)?.color || theme.primary,
                ...premiumShadow(ORDER_TABS?.find((t) => t.id === filter)?.color || theme.primary, 'xs'),
              },
            ]}
          />
          {ORDER_TABS.map((t) => {
            const isActive = filter === t.id;
            return (
              <TouchableOpacity
                key={t.id}
                style={styles.tabBtn}
                onPress={() => {
                  tap();
                  setFilter(t.id);
                }}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.tabBtnText,
                    isActive && styles.tabBtnTextActive,
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.78}
                >
                  {t.label} ({t.count})
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {isLoading ? (
        <ActivityIndicator color={theme.primary} style={{ marginTop: 30 }} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor="#16a34a"
              colors={['#16a34a', '#10b981']}
            />
          }
        >
          {displayedOrders.length === 0 ? (
            <View style={styles.emptyCenter}>
              <Ionicons name="receipt-outline" size={38} color="#cbd5e1" />
              <Text style={styles.emptyText}>
                {filter === 'ALL'
                  ? t('noOrdersYet', 'No orders yet.')
                  : `No ${filter.toLowerCase()} orders.`}
              </Text>
            </View>
          ) : (
            displayedOrders.map((order) => <OrderCard key={order.id} order={order} />)
          )}
        </ScrollView>
      )}
    </View>
  );
}

const ORDER_STEPS: { key: OrderStatus; label: string }[] = [
  { key: 'PLACED', label: 'Placed' },
  { key: 'CONFIRMED', label: 'Confirmed' },
  { key: 'PACKED', label: 'Packed' },
  { key: 'DISPATCHED', label: 'Shipped' },
  { key: 'DELIVERED', label: 'Delivered' },
];

function getOrderStepIndex(status: OrderStatus): number {
  if (status === 'PLACED') return 0;
  if (status === 'CONFIRMED') return 1;
  if (status === 'PACKING' || status === 'PACKED') return 2;
  if (status === 'DISPATCHED') return 3;
  if (status === 'DELIVERED') return 4;
  return -1;
}

function OrderCard({ order }: { order: CustomerOrder }) {
  const router = useRouter();
  const cancelOrder = useCancelOrder();
  const initiateCashfree = useInitiateCashfreePayment();
  const [expanded, setExpanded] = useState(false);

  const { language } = useLanguage();
  const rawMeta = STATUS_META[order.status] || { label: order.status, bg: '#f1f5f9', color: '#334155' };
  const meta = { ...rawMeta, label: translateOrderStatus(order.status, language) || rawMeta.label };
  const canCancel = order.status === 'PLACED';
  const canPayOnline = order.paymentMode === 'ONLINE' && order.paymentStatus !== 'PAID' && order.status !== 'CANCELLED';
  const totalQty = order.items.reduce((sum, i) => sum + Number(i.quantity || 1), 0);
  const dateLabel = new Date((order as any).createdAt || (order as any).date || Date.now()).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const deliveryAddress = (order as any).deliveryAddress as string | undefined;

  const handlePayNow = async () => {
    try {
      const res = await initiateCashfree.mutateAsync({ id: order.id });
      const checkoutUrl = (res as any)?.paymentLink || (res?.paymentSessionId ? `https://payments.cashfree.com/order/#${res.paymentSessionId}` : null);
      if (checkoutUrl) {
        await openPaymentGateway(checkoutUrl);
      }
    } catch {
      if (Platform.OS === 'web') showAppToast('Payment initiation failed.', 'error');
    }
  };

  return (
    <View style={[styles.card, premiumShadow('#0f172a', 'sm')]}>
      <TouchableOpacity
        style={styles.cardTopRow}
        activeOpacity={0.8}
        onPress={() => {
          tap();
          setExpanded((v) => !v);
        }}
      >
        <View style={styles.iconBg}>
          <Ionicons name="cube-outline" size={17} color={theme.primary} />
        </View>
        <View style={styles.info}>
          <Text style={styles.orderNum} numberOfLines={1} ellipsizeMode="tail">
            {order.orderNumber}
          </Text>
          <Text style={styles.orderMeta} numberOfLines={1} ellipsizeMode="tail">
            {dateLabel} · {totalQty} {totalQty === 1 ? 'item' : 'items'}
          </Text>
        </View>
        <View style={styles.right}>
          <Text style={styles.orderPrice} numberOfLines={1}>
            ₹{Number(order.totalAmount || 0).toLocaleString('en-IN')}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <View style={[styles.statusBadge, { backgroundColor: meta.bg }]}>
              <Text style={[styles.statusText, { color: meta.color }]} numberOfLines={1}>{meta.label}</Text>
            </View>
            <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={14} color="#64748b" />
          </View>
        </View>
      </TouchableOpacity>

      {expanded && (
        <View style={styles.expandedBody}>
          {/* Order Status Timeline */}
          <View style={styles.statusBox}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <Text style={styles.statusBoxTitle}>Order Status</Text>
              <View style={[styles.statusBadge, { backgroundColor: meta.bg }]}>
                <Text style={[styles.statusText, { color: meta.color }]}>{meta.label}</Text>
              </View>
            </View>
            {order.status === 'CANCELLED' ? (
              <Text style={{ fontSize: 11.5, fontFamily: FONT.semiBold, color: '#b91c1c' }}>
                This order has been cancelled.
              </Text>
            ) : (
              <View style={styles.timelineRow}>
                {ORDER_STEPS.map((step, idx) => {
                  const activeIdx = getOrderStepIndex(order.status);
                  const isDone = idx <= activeIdx;
                  const isCurrent = idx === activeIdx;
                  return (
                    <View key={step.key} style={styles.timelineStep}>
                      <View
                        style={[
                          styles.timelineDot,
                          isDone && styles.timelineDotDone,
                          isCurrent && styles.timelineDotCurrent,
                        ]}
                      >
                        {isDone ? <Ionicons name="checkmark" size={9} color="#ffffff" /> : null}
                      </View>
                      <Text
                        style={[styles.timelineLabel, isDone && styles.timelineLabelDone]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                      >
                        {step.label}
                      </Text>
                    </View>
                  );
                })}
              </View>
            )}
          </View>

          {/* Delivery Partner & Tracking Code (shown until order is delivered or cancelled) */}
          {order.status !== 'DELIVERED' && order.status !== 'CANCELLED' ? (
            <View style={styles.trackingCard}>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={styles.trackingCardTitle}>
                  {order.courierName ? `Delivery Partner: ${order.courierName}` : 'Delivery Partner Tracking'}
                </Text>
                <Text style={styles.trackingCodeText} numberOfLines={1}>
                  {order.trackingId
                    ? `Tracking Code: ${order.trackingId}`
                    : 'Tracking code will appear once dispatched.'}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                {order.trackingId ? (
                  <TouchableOpacity
                    style={styles.copyTrackBtn}
                    activeOpacity={0.8}
                    onPress={async () => {
                      await Clipboard.setStringAsync(String(order.trackingId));
                      showAppToast('Tracking code copied!', 'success');
                    }}
                  >
                    <Ionicons name="copy-outline" size={14} color="#1d4ed8" />
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity
                  style={styles.trackOrderBtn}
                  activeOpacity={0.85}
                  onPress={() => {
                    tap();
                    router.push(`/order-tracking?orderId=${encodeURIComponent(order.orderNumber || order.id)}` as any);
                  }}
                >
                  <Ionicons name="navigate-outline" size={13} color="#ffffff" />
                  <Text style={styles.trackOrderBtnText}>Track</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}

          <View style={styles.itemsList}>
            {order.items.map((item, idx) => (
              <View key={`${order.id}-${idx}`} style={styles.itemRow}>
                <Text style={styles.itemName} numberOfLines={1} ellipsizeMode="tail">
                  • {item.productName}
                </Text>
                <Text style={styles.itemQty}>×{item.quantity}</Text>
              </View>
            ))}
          </View>

          <View style={styles.detailMetaRow}>
            <Text style={styles.detailMetaText} numberOfLines={1}>
              Pay: {order.paymentMode || 'COD'}{order.paymentStatus ? ` (${order.paymentStatus})` : ''}
            </Text>
            {order.courierName ? (
              <Text style={styles.trackingText} numberOfLines={1} ellipsizeMode="tail">
                🚚 {order.courierName}{order.trackingId ? ` · ${order.trackingId}` : ''}
              </Text>
            ) : null}
          </View>

          {deliveryAddress ? (
            <Text style={styles.addressText} numberOfLines={2} ellipsizeMode="tail">
              📍 {deliveryAddress}
            </Text>
          ) : null}

          {(canPayOnline || canCancel) && (
            <View style={styles.actionsRow}>
              {canPayOnline && (
                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: '#16a34a' }]}
                  disabled={initiateCashfree.isPending}
                  onPress={handlePayNow}
                >
                  <Text style={[styles.actionBtnText, { color: '#ffffff' }]}>Pay Now</Text>
                </TouchableOpacity>
              )}
              {canCancel && (
                <TouchableOpacity
                  style={styles.actionBtn}
                  disabled={cancelOrder.isPending}
                  onPress={() => cancelOrder.mutate(order.id)}
                >
                  <Text style={styles.actionBtnText}>Cancel</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.bg },
  hero: { paddingVertical: 12, paddingHorizontal: 14, backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  heroInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', maxWidth: 880, width: '100%', alignSelf: 'center' },
  heroTitle: { fontSize: 18, fontFamily: FONT.extraBold, color: '#0f172a' },
  orderCountPill: { backgroundColor: '#f0fdf4', paddingHorizontal: 10, paddingVertical: 3, borderRadius: RADIUS.pill, borderWidth: 1, borderColor: '#bbf7d0' },
  orderCountText: { fontSize: 11, fontFamily: FONT.bold, color: '#15803d' },
  tabContainer: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  tabTrack: {
    flexDirection: 'row',
    position: 'relative',
    backgroundColor: '#f1f5f9',
    borderRadius: RADIUS.pill,
    padding: 3,
    height: 36,
    alignItems: 'center',
    maxWidth: 880,
    width: '100%',
    alignSelf: 'center',
  },
  slidingPill: {
    position: 'absolute',
    top: 3,
    bottom: 3,
    width: '25%',
    borderRadius: RADIUS.pill,
  },
  tabBtn: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 2,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
    height: '100%',
  },
  tabBtnText: {
    fontSize: 11,
    fontFamily: FONT.semiBold,
    color: '#64748b',
    includeFontPadding: false,
    textAlign: 'center',
  },
  tabBtnTextActive: {
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
  list: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 120, gap: 8, maxWidth: 880, width: '100%', alignSelf: 'center' },
  emptyCenter: { alignItems: 'center', justifyContent: 'center', padding: 48, gap: 8 },
  emptyText: { fontSize: 13, fontFamily: FONT.medium, color: '#94a3b8' },
  card: { backgroundColor: '#ffffff', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: '#e2e8f0', overflow: 'hidden' },
  cardTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10, width: '100%' },
  iconBg: { width: 34, height: 34, borderRadius: 10, backgroundColor: theme.primaryLight, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  info: { flex: 1, minWidth: 0, gap: 2 },
  orderNum: { fontSize: 13, fontFamily: FONT.bold, color: '#0f172a' },
  orderMeta: { fontSize: 11, color: '#64748b', fontFamily: FONT.medium },
  right: { alignItems: 'flex-end', gap: 4, flexShrink: 0 },
  orderPrice: { fontSize: 13.5, fontFamily: FONT.extraBold, color: '#0f172a' },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 2.5, borderRadius: RADIUS.pill },
  statusText: { fontSize: 10, fontFamily: FONT.bold },
  expandedBody: { marginTop: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#f1f5f9', gap: 6 },
  itemsList: { gap: 3 },
  itemRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  itemName: { flex: 1, minWidth: 0, fontSize: 11.5, fontFamily: FONT.medium, color: '#334155' },
  itemQty: { fontSize: 11.5, fontFamily: FONT.bold, color: '#0f172a', flexShrink: 0 },
  detailMetaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 },
  detailMetaText: { fontSize: 11, fontFamily: FONT.semiBold, color: '#475569' },
  trackingText: { fontSize: 11, fontFamily: FONT.bold, color: '#1d4ed8', flexShrink: 1 },
  statusBox: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: RADIUS.md,
    padding: 10,
    marginBottom: 8,
  },
  statusBoxTitle: { fontSize: 11.5, fontFamily: FONT.extraBold, color: '#0f172a' },
  timelineRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
  timelineStep: { flex: 1, alignItems: 'center', gap: 3, minWidth: 0 },
  timelineDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  timelineDotDone: { backgroundColor: '#16a34a' },
  timelineDotCurrent: { borderWidth: 2, borderColor: '#86efac' },
  timelineLabel: { fontSize: 9.5, fontFamily: FONT.medium, color: '#64748b' },
  timelineLabelDone: { color: '#15803d', fontFamily: FONT.bold },
  trackingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    borderRadius: RADIUS.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 8,
  },
  trackingCardTitle: { fontSize: 11.5, fontFamily: FONT.bold, color: '#1e3a8a' },
  trackingCodeText: { fontSize: 11, fontFamily: FONT.medium, color: '#1d4ed8' },
  copyTrackBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#dbeafe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackOrderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    minHeight: 30,
    borderRadius: 8,
    backgroundColor: '#2563eb',
  },
  trackOrderBtnText: { fontSize: 11, fontFamily: FONT.bold, color: '#ffffff' },
  addressText: { fontSize: 11, fontFamily: FONT.regular, color: '#64748b', lineHeight: 15 },
  actionsRow: { flexDirection: 'row', gap: 8, marginTop: 2 },
  actionBtn: { backgroundColor: '#fee2e2', paddingHorizontal: 12, paddingVertical: 6, borderRadius: RADIUS.pill },
  actionBtnText: { fontSize: 11, fontFamily: FONT.bold, color: '#dc2626' },
});
