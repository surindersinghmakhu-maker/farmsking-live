import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
 RefreshControl } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import * as Haptics from '@/src/utils/haptics';
import { RoleThemes } from '@/constants/Colors';
import { FONT, RADIUS, SPACING } from '@/constants/theme';
import { useAuth } from '@/src/store/auth-context';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { useChatThread, useOnlineStatus } from '@/src/hooks/useChat';
import { useUserWeather } from '@/src/hooks/useWeather';
import { ChatMessage } from '@/src/types/api';
import { Avatar } from '@/src/components/Avatar';
import { usePullToRefresh } from '@/src/hooks/usePullToRefresh';
import { showAppToast } from '@/src/components/GlobalToastHost';

function parseReplyMessage(content: string): { replySender?: string; replySnippet?: string; text: string } {
  const match = content.match(/^\[\[reply:([^|\]]+)\|([^\]]*)\]\]\n?([\s\S]*)$/);
  if (!match) return { text: content };
  return { replySender: match[1], replySnippet: match[2], text: match[3] };
}

function encodeReplyMessage(replyTo: { senderName: string; snippet: string } | null, text: string): string {
  if (!replyTo) return text.trim();
  const safeSender = replyTo.senderName.replace(/[\[\]|]/g, ' ').trim();
  const safeSnippet = replyTo.snippet.replace(/[\[\]|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 70);
  return `[[reply:${safeSender}|${safeSnippet}]]\n${text.trim()}`;
}

const CONDITION_ICON: Record<string, keyof typeof Ionicons.glyphMap> = {
  Clear: 'sunny',
  Clouds: 'cloudy',
  Rain: 'rainy',
  Drizzle: 'rainy',
  Thunderstorm: 'thunderstorm',
  Snow: 'snow',
  Fog: 'cloud-outline',
};

const theme = RoleThemes.FARMER;

const tap = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};

type ThreadRow = { type: 'date'; key: string; label: string } | { type: 'message'; key: string; item: ChatMessage };

function dateLabelFor(iso: string): string {
  const d = new Date(iso);
  d.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.round((today.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function buildThreadRows(messages: ChatMessage[]): ThreadRow[] {
  const rows: ThreadRow[] = [];
  let lastDateKey = '';
  messages.forEach((item) => {
    const dateKey = new Date(item.createdAt).toDateString();
    if (dateKey !== lastDateKey) {
      rows.push({ type: 'date', key: `date-${dateKey}`, label: dateLabelFor(item.createdAt) });
      lastDateKey = dateKey;
    }
    rows.push({ type: 'message', key: item.id, item });
  });
  return rows;
}

export default function ChatThreadScreen() {
  const { refreshing, onRefresh } = usePullToRefresh();
  const { userId, name, mobile, photoUrl, readOnly } = useLocalSearchParams<{
    userId: string;
    name?: string;
    mobile?: string;
    photoUrl?: string;
    readOnly?: string;
  }>();
  const isReadOnly = readOnly === '1';
  const router = useRouter();
  const { user } = useAuth();
  const { isLight } = useExecutiveTheme();
  const { data: messages, isLoading, sendMessage } = useChatThread(userId);
  const isPartnerOnline = useOnlineStatus(userId);
  const [draft, setDraft] = useState('');
  const [replyingTo, setReplyingTo] = useState<{ id: string; senderName: string; snippet: string } | null>(null);
  const [isSending, setIsSending] = useState(false);
  const listRef = useRef<FlatList>(null);
  const threadRows = useMemo(() => buildThreadRows(messages ?? []), [messages]);

  // An advisor gets a peek at their farmer's/gardener's local weather right in the chat header.
  const isAdvisorViewer = user?.role === 'ADVISOR';
  const { data: partnerWeather } = useUserWeather(isAdvisorViewer ? userId : undefined);

  useEffect(() => {
    if (messages && messages.length > 0) {
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 50);
    }
  }, [messages?.length]);

  const handleSend = async () => {
    if (!draft.trim() || isSending) return;
    tap();
    const rawDraft = draft;
    const prevReply = replyingTo;
    const payload = encodeReplyMessage(prevReply, rawDraft);
    setDraft('');
    setReplyingTo(null);
    setIsSending(true);
    try {
      await sendMessage(payload);
    } catch (err: any) {
      setDraft(rawDraft);
      setReplyingTo(prevReply);
      const message = err?.message ?? 'Could not send message.';
      if (Platform.OS === 'web') {
        showAppToast(message, 'info');
      } else {
        Alert.alert('Message not sent', message);
      }
    } finally {
      setIsSending(false);
    }
  };

  const handleCall = () => {
    tap();
    if (mobile) {
      Linking.openURL(`tel:${mobile}`);
    } else {
      Alert.alert('Contact Number', 'Mobile number is not available for direct call.');
    }
  };

  const renderItem = ({ item: row }: { item: ThreadRow }) => {
    if (row.type === 'date') {
      return (
        <View style={styles.dateSeparatorRow}>
          <View style={styles.dateBadge}>
            <Text style={styles.dateSeparatorText}>{row.label}</Text>
          </View>
        </View>
      );
    }
    const item = row.item;
    const isMine = item.senderId === user?.id;
    const isPending = item.id.startsWith('temp-');
    const parsed = parseReplyMessage(item.content);
    const senderLabel = isMine ? 'You' : (name ?? 'Partner');

    return (
      <View style={[styles.bubbleRow, isMine ? styles.bubbleRowMine : styles.bubbleRowTheirs]}>
        <TouchableOpacity
          activeOpacity={0.9}
          onLongPress={() => {
            tap();
            setReplyingTo({ id: item.id, senderName: senderLabel, snippet: parsed.text });
          }}
          style={[
            styles.bubble,
            isMine
              ? { backgroundColor: isLight ? '#dcf8c6' : '#005c4b', borderBottomRightRadius: 2 }
              : {
                  backgroundColor: isLight ? '#ffffff' : '#1f2c34',
                  borderBottomLeftRadius: 2,
                  borderWidth: isLight ? 0.5 : 0,
                  borderColor: '#e2e8f0',
                },
          ]}
        >
          {parsed.replySender ? (
            <View
              style={[
                styles.quotedBox,
                {
                  backgroundColor: isLight ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.08)',
                  borderLeftColor: isMine ? '#059669' : '#0ea5e9',
                },
              ]}
            >
              <Text style={[styles.quotedSender, { color: isMine ? '#059669' : '#0ea5e9' }]} numberOfLines={1}>
                {parsed.replySender}
              </Text>
              <Text style={[styles.quotedText, { color: isLight ? '#475569' : '#cbd5e1' }]} numberOfLines={2}>
                {parsed.replySnippet}
              </Text>
            </View>
          ) : null}

          <Text style={[styles.bubbleText, { color: isLight ? '#111827' : '#f1f5f9' }]}>{parsed.text}</Text>
          <View style={styles.bubbleFooter}>
            <TouchableOpacity
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              onPress={() => {
                tap();
                setReplyingTo({ id: item.id, senderName: senderLabel, snippet: parsed.text });
              }}
              style={{ marginRight: 6 }}
            >
              <Ionicons name="arrow-undo-outline" size={11} color={isLight ? '#64748b' : '#94a3b8'} />
            </TouchableOpacity>
            <Text style={[styles.bubbleTime, { color: isLight ? '#64748b' : 'rgba(255,255,255,0.65)' }]}>
              {new Date(item.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
            </Text>
            {isMine && (
              <Ionicons
                name={isPending ? 'time-outline' : 'checkmark-done'}
                size={14}
                color={
                  isPending
                    ? (isLight ? '#64748b' : 'rgba(255,255,255,0.6)')
                    : item.isRead
                      ? '#38bdf8'
                      : (isLight ? '#64748b' : 'rgba(255,255,255,0.65)')
                }
                style={{ marginLeft: 3 }}
              />
            )}
          </View>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: isLight ? '#efeae2' : '#0b141a' }]}
      behavior={Platform.OS === 'web' ? undefined : 'padding'}
      keyboardVerticalOffset={0}
    >
      {/* Hide Expo Router's default raw route header ("chat-thread/[userId]") */}
      <Stack.Screen options={{ headerShown: false }} />

      {/* Compact WhatsApp-style Header Bar */}
      <View style={[styles.headerContainer, { backgroundColor: isLight ? '#075e54' : '#1f2c34', borderBottomColor: isLight ? '#064e3b' : '#2a3942' }]}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => {
            tap();
            router.back();
          }}
          activeOpacity={0.75}
        >
          <Ionicons name="arrow-back" size={20} color="#ffffff" />
        </TouchableOpacity>

        <TouchableOpacity style={styles.headerProfileWrap} activeOpacity={0.85}>
          <View style={styles.avatarWrapper}>
            <Avatar uri={photoUrl} size={36} />
            <View style={[styles.presenceDot, { backgroundColor: isPartnerOnline ? '#25d366' : '#94a3b8', borderColor: isLight ? '#075e54' : '#1f2c34' }]} />
          </View>
          <View style={styles.headerTextGroup}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {name ?? 'FarmsKing Chat'}
            </Text>
            <View style={styles.statusRow}>
              <Text style={[styles.headerStatusText, isPartnerOnline && { color: '#86efac', fontFamily: FONT.bold }]}>
                {isPartnerOnline ? 'online' : 'offline'}
              </Text>
            </View>
          </View>
        </TouchableOpacity>

        {mobile ? (
          <TouchableOpacity style={styles.callButton} activeOpacity={0.8} onPress={handleCall}>
            <Ionicons name="call" size={17} color="#ffffff" />
          </TouchableOpacity>
        ) : (
          <View style={{ width: 34 }} />
        )}
      </View>

      {/* Advisor Weather Strip */}
      {isAdvisorViewer && partnerWeather ? (
        <View style={styles.weatherStrip}>
          <Ionicons name={CONDITION_ICON[partnerWeather.condition] ?? 'partly-sunny'} size={16} color={theme.primary} />
          <Text style={styles.weatherText}>
            {partnerWeather.temperatureC}°C · {partnerWeather.condition} · 📍 {partnerWeather.locationLabel}
          </Text>
        </View>
      ) : null}

      {/* Chat Thread Messages */}
      {isLoading ? (
        <ActivityIndicator color={theme.primary} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          ref={listRef}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          data={threadRows}
          keyExtractor={(row) => row.key}
          renderItem={renderItem}
          initialNumToRender={20}
          maxToRenderPerBatch={15}
          windowSize={7}
          removeClippedSubviews={Platform.OS !== 'web'}
          contentContainerStyle={styles.listContent}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
          ListEmptyComponent={
            <View style={styles.emptyCenter}>
              <View style={styles.emptyIconCircle}>
                <Ionicons name="chatbubbles-outline" size={32} color="#075e54" />
              </View>
              <Text style={[styles.emptyTitle, { color: isLight ? '#0f172a' : '#f1f5f9' }]}>FarmsKing Messenger</Text>
              <Text style={styles.emptySub}>Send a message to consult on crops, schedules, or queries.</Text>
            </View>
          }
        />
      )}

      {/* Quoted Reply Preview + Compact Bottom Input Bar */}
      <View style={[styles.inputContainer, { backgroundColor: isLight ? '#f0f2f5' : '#1f2c34', borderTopColor: isLight ? '#e2e8f0' : '#2a3942' }]}>
        {replyingTo && !isReadOnly ? (
          <View style={[styles.replyBar, { backgroundColor: isLight ? '#ffffff' : '#111b21' }]}>
            <View style={styles.replyBarAccent} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.replyBarSender} numberOfLines={1}>{replyingTo.senderName}</Text>
              <Text style={[styles.replyBarSnippet, { color: isLight ? '#475569' : '#94a3b8' }]} numberOfLines={1}>
                {replyingTo.snippet}
              </Text>
            </View>
            <TouchableOpacity onPress={() => setReplyingTo(null)} style={{ padding: 4 }}>
              <Ionicons name="close" size={16} color={isLight ? '#64748b' : '#94a3b8'} />
            </TouchableOpacity>
          </View>
        ) : null}
        {isReadOnly ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, paddingHorizontal: 10, gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
              <Ionicons name="lock-closed" size={15} color="#dc2626" />
              <Text style={{ fontSize: 12.5, fontFamily: FONT.semiBold, color: isLight ? '#991b1b' : '#fca5a5', flex: 1 }}>
                Plan expired · Read-only chat history
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => router.back()}
              style={{ backgroundColor: '#16a34a', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14 }}
            >
              <Text style={{ color: '#ffffff', fontSize: 12, fontFamily: FONT.bold }}>Renew Plan</Text>
            </TouchableOpacity>
          </View>
        ) : (
        <View style={styles.inputRow}>
          <View style={[styles.inputCard, { backgroundColor: isLight ? '#ffffff' : '#2a3942', borderColor: isLight ? '#e2e8f0' : '#334155' }]}>
            <TextInput
              style={[styles.textInput, { color: isLight ? '#0f172a' : '#f1f5f9' }]}
              placeholder="Message"
              placeholderTextColor="#94a3b8"
              value={draft}
              onChangeText={setDraft}
              multiline
              returnKeyType="send"
              submitBehavior="submit"
              blurOnSubmit={false}
              onSubmitEditing={handleSend}
              onKeyPress={(e: any) => {
                if (Platform.OS === 'web' && e?.nativeEvent?.key === 'Enter' && !e?.nativeEvent?.shiftKey) {
                  e.preventDefault?.();
                  handleSend();
                }
              }}
            />
          </View>
          <TouchableOpacity
            style={[styles.sendButton, !draft.trim() && styles.sendButtonDisabled]}
            activeOpacity={0.85}
            onPress={handleSend}
            disabled={!draft.trim() || isSending}
          >
            {isSending ? (
              <ActivityIndicator color="#ffffff" size="small" />
            ) : (
              <Ionicons name="send" size={17} color="#ffffff" style={{ marginLeft: 2 }} />
            )}
          </TouchableOpacity>
        </View>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#efeae2',
  },
  headerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingTop: Platform.OS === 'web' ? 10 : 42,
    paddingBottom: 10,
    backgroundColor: '#075e54',
    borderBottomWidth: 1,
    zIndex: 10,
  },
  backButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerProfileWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 8,
    minWidth: 0,
  },
  avatarWrapper: {
    position: 'relative',
  },
  presenceDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: '#075e54',
  },
  headerTextGroup: {
    flex: 1,
    minWidth: 0,
  },
  headerTitle: {
    fontSize: 15,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 1,
  },
  headerStatusText: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: 'rgba(255,255,255,0.75)',
  },
  callButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  weatherStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING.md,
    paddingVertical: 5,
    backgroundColor: '#e0f2fe',
    borderBottomWidth: 1,
    borderBottomColor: '#bae6fd',
  },
  weatherText: {
    fontSize: 11,
    fontFamily: FONT.semiBold,
    color: '#0369a1',
  },
  listContent: {
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    paddingBottom: 14,
    gap: 4,
    flexGrow: 1,
  },
  dateSeparatorRow: {
    alignItems: 'center',
    marginVertical: 6,
  },
  dateBadge: {
    backgroundColor: 'rgba(15, 23, 42, 0.14)',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  dateSeparatorText: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
    color: '#334155',
  },
  emptyCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xxl,
    gap: 8,
  },
  emptyIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#dcfce7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 15,
    fontFamily: FONT.bold,
    color: '#0f172a',
  },
  emptySub: {
    fontSize: 12,
    fontFamily: FONT.medium,
    color: '#64748b',
    textAlign: 'center',
  },
  bubbleRow: {
    flexDirection: 'row',
    marginVertical: 1.5,
  },
  bubbleRowMine: {
    justifyContent: 'flex-end',
  },
  bubbleRowTheirs: {
    justifyContent: 'flex-start',
  },
  bubble: {
    maxWidth: '82%',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  quotedBox: {
    borderLeftWidth: 3,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginBottom: 4,
  },
  quotedSender: {
    fontSize: 11,
    fontFamily: FONT.bold,
  },
  quotedText: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
  },
  bubbleText: {
    fontSize: 13.5,
    fontFamily: FONT.medium,
    lineHeight: 18.5,
  },
  bubbleFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 2,
  },
  bubbleTime: {
    fontSize: 9.5,
    fontFamily: FONT.medium,
  },
  inputContainer: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 6,
    borderTopWidth: 1,
  },
  replyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    marginBottom: 6,
  },
  replyBarAccent: {
    width: 3,
    height: 28,
    borderRadius: 2,
    backgroundColor: '#25d366',
  },
  replyBarSender: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
    color: '#059669',
  },
  replyBarSnippet: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  inputCard: {
    flex: 1,
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'ios' ? 4 : 2,
  },
  textInput: {
    fontSize: 14,
    fontFamily: FONT.medium,
    maxHeight: 96,
    paddingVertical: 7,
  },
  sendButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#00a884',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: {
    opacity: 0.45,
  },
});

