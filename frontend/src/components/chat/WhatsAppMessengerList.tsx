import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { FONT, RADIUS, SPACING } from '@/constants/theme';
import { useAuth } from '@/src/store/auth-context';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { useConversations, useConversationsPresenceSync } from '@/src/hooks/useChat';
import { Avatar } from '@/src/components/Avatar';
import { usePullToRefresh } from '@/src/hooks/usePullToRefresh';
import { ChatConversation } from '@/src/types/api';

function formatChatListTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  const isSameDay = d.toDateString() === now.toDateString();
  if (isSameDay) {
    return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

function cleanPreviewText(content?: string): string {
  if (!content) return 'Tap to start chatting';
  return content.replace(/^\[\[reply:[^\]]*\]\]\n?/, '').trim() || 'Tap to start chatting';
}

export function WhatsAppMessengerList({ title = 'FarmsKing Messenger' }: { title?: string }) {
  const router = useRouter();
  const { user } = useAuth();
  const { isLight, cardBg, cardBorder, textColor, subTextColor } = useExecutiveTheme();
  const { refreshing, onRefresh } = usePullToRefresh();
  const { data: conversations, isLoading } = useConversations();
  useConversationsPresenceSync(true);

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'ALL' | 'UNREAD'>('ALL');

  const unreadTotal = useMemo(
    () => (conversations ?? []).reduce((sum, c) => sum + (c.unreadCount || 0), 0),
    [conversations],
  );

  const filtered = useMemo(() => {
    let list = conversations ?? [];
    if (filter === 'UNREAD') list = list.filter((c) => c.unreadCount > 0);
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (c) =>
          c.partner.name.toLowerCase().includes(q) ||
          (c.partner.kingId && c.partner.kingId.toLowerCase().includes(q)) ||
          (c.lastMessage?.content && c.lastMessage.content.toLowerCase().includes(q)),
      );
    }
    return list;
  }, [conversations, filter, search]);

  const renderRow = ({ item: c }: { item: ChatConversation }) => {
    const isLastMine = c.lastMessage?.senderId === user?.id;
    const isUnread = c.unreadCount > 0;

    return (
      <TouchableOpacity
        style={[
          styles.row,
          {
            backgroundColor: isLight ? '#ffffff' : cardBg,
            borderBottomColor: isLight ? '#f1f5f9' : cardBorder,
          },
        ]}
        activeOpacity={0.72}
        onPress={() =>
          router.push({
            pathname: '/chat-thread/[userId]',
            params: {
              userId: c.partner.id,
              name: c.partner.name,
              mobile: c.partner.mobile ?? '',
              photoUrl: c.partner.photoUrl ?? '',
            },
          } as never)
        }
      >
        <View style={styles.avatarWrap}>
          <Avatar uri={c.partner.photoUrl} size={44} />
          <View
            style={[
              styles.presenceDot,
              {
                backgroundColor: c.isOnline ? '#25d366' : '#cbd5e1',
                borderColor: isLight ? '#ffffff' : cardBg,
              },
            ]}
          />
        </View>

        <View style={styles.infoCol}>
          <View style={styles.topLine}>
            <View style={styles.nameWrap}>
              <Text style={[styles.name, { color: textColor }]} numberOfLines={1}>
                {c.partner.name}
              </Text>
              {c.partner.kingId ? (
                <Text style={[styles.kingTag, { color: subTextColor }]} numberOfLines={1}>
                  #{c.partner.kingId}
                </Text>
              ) : null}
            </View>
            {c.lastMessage ? (
              <Text style={[styles.time, { color: isUnread ? '#25d366' : subTextColor }]}>
                {formatChatListTime(c.lastMessage.createdAt)}
              </Text>
            ) : null}
          </View>

          <View style={styles.bottomLine}>
            <View style={styles.previewWrap}>
              {isLastMine && c.lastMessage ? (
                <Ionicons
                  name="checkmark-done"
                  size={14}
                  color={c.lastMessage.isRead ? '#38bdf8' : subTextColor}
                  style={{ marginRight: 4 }}
                />
              ) : null}
              <Text
                style={[
                  styles.previewText,
                  { color: isUnread ? textColor : subTextColor },
                  isUnread && { fontFamily: FONT.semiBold },
                ]}
                numberOfLines={1}
              >
                {cleanPreviewText(c.lastMessage?.content)}
              </Text>
            </View>
            {isUnread ? (
              <View style={styles.unreadBadge}>
                <Text style={styles.unreadBadgeText}>{c.unreadCount > 99 ? '99+' : c.unreadCount}</Text>
              </View>
            ) : null}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: isLight ? '#ffffff' : '#0b141a' }]}>
      {/* Compact WhatsApp-style Header */}
      <View style={[styles.header, { backgroundColor: isLight ? '#075e54' : '#1f2c34' }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="chatbubbles" size={18} color="#25d366" />
            <Text style={styles.headerTitle}>{title}</Text>
          </View>
          {unreadTotal > 0 ? (
            <View style={styles.headerBadge}>
              <Text style={styles.headerBadgeText}>{unreadTotal} unread</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.searchRow}>
          <View style={[styles.searchBox, { backgroundColor: isLight ? 'rgba(255,255,255,0.16)' : '#111b21' }]}>
            <Ionicons name="search" size={14} color="rgba(255,255,255,0.75)" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search chat..."
              placeholderTextColor="rgba(255,255,255,0.65)"
              value={search}
              onChangeText={setSearch}
            />
            {search.length > 0 ? (
              <TouchableOpacity onPress={() => setSearch('')}>
                <Ionicons name="close-circle" size={15} color="rgba(255,255,255,0.75)" />
              </TouchableOpacity>
            ) : null}
          </View>
          <TouchableOpacity
            style={[styles.filterPill, filter === 'ALL' && styles.filterPillActive]}
            onPress={() => setFilter('ALL')}
          >
            <Text style={[styles.filterText, filter === 'ALL' && styles.filterTextActive]}>All</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.filterPill, filter === 'UNREAD' && styles.filterPillActive]}
            onPress={() => setFilter('UNREAD')}
          >
            <Text style={[styles.filterText, filter === 'UNREAD' && styles.filterTextActive]}>Unread</Text>
          </TouchableOpacity>
        </View>
      </View>

      {isLoading ? (
        <ActivityIndicator color="#075e54" style={{ marginTop: 30 }} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.partner.id}
          renderItem={renderRow}
          initialNumToRender={16}
          maxToRenderPerBatch={12}
          windowSize={6}
          removeClippedSubviews={Platform.OS !== 'web'}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <View style={styles.emptyCenter}>
              <Ionicons name="chatbubble-ellipses-outline" size={34} color="#94a3b8" />
              <Text style={[styles.emptyText, { color: subTextColor }]}>
                {filter === 'UNREAD' ? 'No unread messages.' : 'No active chats yet.'}
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingTop: Platform.OS === 'web' ? 12 : 14,
    paddingBottom: 10,
    paddingHorizontal: SPACING.md,
    gap: 8,
  },
  headerTitle: { fontSize: 17, fontFamily: FONT.extraBold, color: '#ffffff' },
  headerBadge: {
    backgroundColor: '#25d366',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  headerBadgeText: { fontSize: 11, fontFamily: FONT.bold, color: '#052e16' },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: Platform.OS === 'ios' ? 6 : 3,
    minWidth: 0,
  },
  searchInput: { flex: 1, fontSize: 13, fontFamily: FONT.medium, color: '#ffffff', paddingVertical: 3 },
  filterPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  filterPillActive: { backgroundColor: '#25d366' },
  filterText: { fontSize: 11.5, fontFamily: FONT.bold, color: '#ffffff' },
  filterTextActive: { color: '#052e16' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    gap: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  avatarWrap: { position: 'relative' },
  presenceDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 2,
  },
  infoCol: { flex: 1, minWidth: 0, gap: 3 },
  topLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  nameWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5, minWidth: 0 },
  name: { fontSize: 14.5, fontFamily: FONT.bold, flexShrink: 1 },
  kingTag: { fontSize: 11, fontFamily: FONT.medium },
  time: { fontSize: 11, fontFamily: FONT.semiBold },
  bottomLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  previewWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', minWidth: 0 },
  previewText: { fontSize: 12.5, fontFamily: FONT.medium, flex: 1 },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#25d366',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  unreadBadgeText: { fontSize: 10.5, fontFamily: FONT.extraBold, color: '#052e16' },
  emptyCenter: { alignItems: 'center', justifyContent: 'center', padding: 48, gap: 8 },
  emptyText: { fontSize: 13, fontFamily: FONT.medium, textAlign: 'center' },
});
