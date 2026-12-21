import React, { useState } from 'react';
import { ActivityIndicator, FlatList, Platform, StyleSheet, Text, TouchableOpacity, View, RefreshControl } from 'react-native';
import { NotificationPreferencesModal } from '@/src/components/NotificationPreferencesModal';
import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import { RoleThemes } from '@/constants/Colors';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { useMarkAllNotificationsRead, useMarkNotificationRead, useMyNotifications } from '@/src/hooks/useNotifications';
import { AppNotification, NotificationType } from '@/src/types/api';
import { usePullToRefresh } from '@/src/hooks/usePullToRefresh';
import { useLanguage } from '@/src/store/language-context';

const theme = RoleThemes.FARMER;

const TYPE_ICON: Record<NotificationType, keyof typeof Ionicons.glyphMap> = {
  SPRAY_REMINDER: 'water',
  PAYMENT_DUE: 'card',
  ADVISOR_MESSAGE: 'chatbubble-ellipses',
  CROP_PROBLEM_UPDATE: 'medkit',
  MARKET_RATE_ALERT: 'trending-up',
  SYSTEM: 'information-circle',
};

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export default function NotificationsScreen() {
  const { refreshing, onRefresh } = usePullToRefresh();
  const router = useRouter();
  const { t } = useLanguage();
  const { data: notifications, isLoading } = useMyNotifications();
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();
  const [showPrefsModal, setShowPrefsModal] = useState(false);

  const notifList = Array.isArray(notifications) ? notifications : (notifications as any)?.items || (notifications as any)?.notifications || [];
  // Hide notifications that have already been read
  const visibleNotifList = notifList.filter((n: any) => !n.isRead);
  const hasUnread = visibleNotifList.length > 0;

  const renderItem = ({ item }: { item: AppNotification }) => {
    const data = (item.data || {}) as Record<string, any>;
    const cropName = typeof data.cropName === 'string' && data.cropName.trim() ? data.cropName.trim() : null;
    const isChatNotif =
      item.type === 'ADVISOR_MESSAGE' ||
      data.kind === 'WHATSAPP_CHAT' ||
      Boolean(data.senderId) ||
      (typeof data.route === 'string' && data.route.startsWith('/chat-thread/'));

    return (
      <TouchableOpacity
        style={[styles.card, !item.isRead && styles.cardUnread]}
        activeOpacity={0.8}
        onPress={() => {
          if (!item.isRead) markRead.mutate(item.id);
          if (isChatNotif) {
            const targetUserId = typeof data.senderId === 'string' && data.senderId
              ? data.senderId
              : (typeof data.route === 'string' ? data.route.replace('/chat-thread/', '').split('?')[0] : '');
            if (targetUserId) {
              router.push({
                pathname: '/chat-thread/[userId]',
                params: { userId: targetUserId, name: data.senderName || item.title },
              } as any);
              return;
            }
          }
          if (typeof data.productId === 'string' && data.productId) {
            router.push(`/(user)/(tabs)/shop?productId=${encodeURIComponent(data.productId)}` as any);
          } else if (typeof data.route === 'string' && data.route.startsWith('/')) {
            router.push(data.route as any);
          }
        }}
      >
        <View style={[styles.iconBg, !item.isRead && { backgroundColor: theme.primary }]}>
          <Ionicons name={TYPE_ICON[item.type] ?? 'notifications'} size={17} color={!item.isRead ? '#ffffff' : theme.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <View style={styles.titleRow}>
            <Text style={styles.title} numberOfLines={1}>{item.title}</Text>
            {cropName ? (
              <View style={{ backgroundColor: '#dcfce7', borderColor: '#86efac', borderWidth: 1, paddingHorizontal: 6, paddingVertical: 1.5, borderRadius: 6 }}>
                <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#15803d' }} numberOfLines={1}>
                  🌾 {cropName}
                </Text>
              </View>
            ) : null}
            {!item.isRead ? <View style={styles.unreadDot} /> : null}
          </View>
          <Text style={styles.body}>{item.body}</Text>
          <Text style={styles.time}>{timeAgo(item.createdAt)}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()} activeOpacity={0.75}>
          <Ionicons name="arrow-back" size={18} color="#0f172a" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('notificationsTitle', 'Notifications')}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {hasUnread ? (
            <TouchableOpacity onPress={() => markAllRead.mutate()}>
              <Text style={styles.markAllText}>{t('markAllRead', 'Mark all read')}</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity
            style={styles.backButton}
            activeOpacity={0.75}
            onPress={() => setShowPrefsModal(true)}
            accessibilityLabel="Notification Preferences"
          >
            <Ionicons name="settings-outline" size={18} color="#0f172a" />
          </TouchableOpacity>
        </View>
      </View>

      {isLoading ? (
        <ActivityIndicator color={theme.primary} style={{ marginTop: 40 }} />
      ) : (
        <FlatList refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          data={visibleNotifList}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={styles.emptyCenter}>
              <Ionicons name="notifications-off-outline" size={40} color="#cbd5e1" />
              <Text style={styles.emptyText}>{t('noNotifications', 'No notifications yet.')}</Text>
            </View>
          }
        />
      )}
      <NotificationPreferencesModal visible={showPrefsModal} onClose={() => setShowPrefsModal(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingTop: Platform.OS === 'web' ? 18 : 50,
    paddingBottom: SPACING.md,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  backButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 16, fontFamily: FONT.extraBold, color: '#0f172a' },
  markAllText: { fontSize: 12, fontFamily: FONT.bold, color: theme.primary },
  list: { padding: SPACING.lg, gap: 10 },
  card: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    ...premiumShadow('#0f172a', 'sm'),
  },
  cardUnread: { borderColor: theme.primary, borderWidth: 1.5 },
  iconBg: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    backgroundColor: theme.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { flex: 1, fontSize: 13.5, fontFamily: FONT.bold, color: '#0f172a' },
  unreadDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: theme.primary },
  body: { fontSize: 12.5, fontFamily: FONT.medium, color: '#475569', marginTop: 3, lineHeight: 18 },
  time: { fontSize: 10.5, fontFamily: FONT.medium, color: '#94a3b8', marginTop: 5 },
  emptyCenter: { alignItems: 'center', justifyContent: 'center', padding: 60, gap: 8 },
  emptyText: { fontSize: 13.5, fontFamily: FONT.medium, color: '#94a3b8' },
});
