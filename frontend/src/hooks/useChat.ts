import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as api from '../api/chat.api';
import { getChatSocket } from '../lib/socket';
import { ChatConversation, ChatMessage } from '../types/api';
import { useAuth } from '../store/auth-context';

export function useConversations() {
  return useQuery({ queryKey: ['chat', 'conversations'], queryFn: api.listConversations, refetchInterval: 20_000 });
}

/** Live-patches the conversations cache in place as `presence_update` events arrive, so the
 * online/offline dot updates instantly instead of waiting for the next 20s refetch. */
export function useConversationsPresenceSync(enabled: boolean) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let detach: (() => void) | undefined;

    getChatSocket().then((socket) => {
      if (cancelled) return;
      const handler = ({ userId, isOnline }: { userId: string; isOnline: boolean }) => {
        queryClient.setQueryData<ChatConversation[]>(['chat', 'conversations'], (prev) =>
          prev?.map((c) => (c.partner.id === userId ? { ...c, isOnline } : c)),
        );
      };
      socket.on('presence_update', handler);
      detach = () => socket.off('presence_update', handler);
    });

    return () => {
      cancelled = true;
      detach?.();
    };
  }, [enabled, queryClient]);
}

/** Live online/offline status for one specific user (e.g. the chat-thread header), seeded from the
 * REST endpoint and kept fresh via `presence_update` socket events. */
export function useOnlineStatus(userId: string | undefined) {
  const [isOnline, setIsOnline] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    let detach: (() => void) | undefined;

    api.getUserOnlineStatus(userId).then((res) => {
      if (!cancelled) setIsOnline(res.isOnline);
    });

    getChatSocket().then((socket) => {
      if (cancelled) return;
      const handler = (payload: { userId: string; isOnline: boolean }) => {
        if (payload.userId !== userId) return;
        setIsOnline(payload.isOnline);
      };
      socket.on('presence_update', handler);
      detach = () => socket.off('presence_update', handler);
    });

    return () => {
      cancelled = true;
      detach?.();
    };
  }, [userId]);

  return isOnline;
}

export function useChatUnreadCount(enabled: boolean = true) {
  return useQuery({ queryKey: ['chat', 'unread-count'], queryFn: api.getChatUnreadCount, staleTime: 20_000, refetchInterval: 45_000, enabled });
}

/**
 * Keeps the shared chat socket connected and the unread-count/conversations queries fresh in real time,
 * app-wide — not just while a specific thread screen is open. Mount once near the app root.
 */
export function useGlobalChatUnreadSync(enabled: boolean) {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let detach: (() => void) | undefined;

    getChatSocket().then((socket) => {
      if (cancelled) return;
      const handler = () => {
        queryClient.invalidateQueries({ queryKey: ['chat', 'unread-count'] });
        queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
      };
      const adminChatHandler = () => {
        queryClient.invalidateQueries({ queryKey: ['adminChatMessages'] });
        queryClient.invalidateQueries({ queryKey: ['adminConversations'] });
      };
      const problemHandler = () => {
        queryClient.invalidateQueries({ queryKey: ['crop-problems'] });
      };
      socket.on('new_message', handler);
      socket.on('messages_read', handler);
      socket.on('admin_chat_message', adminChatHandler);
      socket.on('crop_problem_updated', problemHandler);
      detach = () => {
        socket.off('new_message', handler);
        socket.off('messages_read', handler);
        socket.off('admin_chat_message', adminChatHandler);
        socket.off('crop_problem_updated', problemHandler);
      };
    });

    return () => {
      cancelled = true;
      detach?.();
    };
  }, [enabled, queryClient]);
}


/** Message history for one thread, kept live via the shared chat WebSocket with REST fallback. */
export function useChatThread(otherUserId: string | undefined) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const queryKey = ['chat', 'with', otherUserId];

  const query = useQuery({
    queryKey,
    queryFn: () => api.getMessagesWith(otherUserId as string),
    enabled: !!otherUserId,
    staleTime: 10_000,
  });

  // Opening a thread marks its unread messages as read server-side — refresh the tab badge and
  // conversation list right away instead of waiting for the next 20s poll.
  useEffect(() => {
    if (!query.isSuccess) return;
    queryClient.invalidateQueries({ queryKey: ['chat', 'unread-count'] });
    queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
  }, [query.isSuccess, query.dataUpdatedAt, queryClient]);

  useEffect(() => {
    if (!otherUserId) return;
    let cancelled = false;
    let detach: (() => void) | undefined;

    getChatSocket().then((socket) => {
      if (cancelled) return;
      const onNewMessage = (message: ChatMessage) => {
        if (message.senderId !== otherUserId && message.receiverId !== otherUserId) return;
        queryClient.setQueryData<ChatMessage[]>(queryKey, (prev) => {
          const filtered = (prev ?? []).filter((m) => !m.id.startsWith('temp-') || m.content !== message.content);
          if (filtered.some((m) => m.id === message.id)) return filtered;
          return [...filtered, message];
        });
        if (message.senderId === otherUserId && socket.connected) {
          socket.emit('mark_read', { otherUserId });
        }
        queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
        queryClient.invalidateQueries({ queryKey: ['chat', 'unread-count'] });
      };

      const onMessagesRead = (payload: { readerId: string; readAt: string }) => {
        if (payload.readerId !== otherUserId) return;
        queryClient.setQueryData<ChatMessage[]>(queryKey, (prev) =>
          prev?.map((m) =>
            m.senderId === user?.id && !m.isRead ? { ...m, isRead: true, readAt: payload.readAt } : m,
          ),
        );
      };

      socket.on('new_message', onNewMessage);
      socket.on('messages_read', onMessagesRead);
      detach = () => {
        socket.off('new_message', onNewMessage);
        socket.off('messages_read', onMessagesRead);
      };
    });

    return () => {
      cancelled = true;
      detach?.();
    };
  }, [otherUserId, queryClient, user?.id]);

  const sendMessage = async (content: string) => {
    const trimmed = content.trim();
    if (!otherUserId || !trimmed) return;

    const tempId = `temp-${Date.now()}`;
    const optimistic: ChatMessage = {
      id: tempId,
      senderId: user?.id ?? '',
      receiverId: otherUserId,
      content: trimmed,
      isRead: false,
      readAt: null,
      createdAt: new Date().toISOString(),
    };
    queryClient.setQueryData<ChatMessage[]>(queryKey, (prev) => [...(prev ?? []), optimistic]);

    const replaceTemp = (realMsg: ChatMessage) => {
      queryClient.setQueryData<ChatMessage[]>(queryKey, (prev) => {
        const list = prev ?? [];
        const withoutTemp = list.filter((m) => m.id !== tempId);
        if (withoutTemp.some((m) => m.id === realMsg.id)) return withoutTemp;
        return [...withoutTemp, realMsg];
      });
      queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
    };

    try {
      const socket = await getChatSocket();
      if (socket.connected) {
        const ack = await new Promise<{ status: 'ok' | 'error'; message?: ChatMessage | string }>((resolve) => {
          socket
            .timeout(5000)
            .emit('send_message', { receiverId: otherUserId, content: trimmed }, (err: unknown, response: any) => {
              if (err) {
                resolve({ status: 'error', message: 'TIMEOUT' });
                return;
              }
              resolve(response);
            });
        });
        if (ack.status === 'ok' && ack.message && typeof ack.message === 'object') {
          replaceTemp(ack.message as ChatMessage);
          return;
        }
        if (ack.status === 'error' && ack.message !== 'TIMEOUT') {
          throw new Error(typeof ack.message === 'string' ? ack.message : 'Could not send message.');
        }
      }

      // Automatic REST fallback when WebSocket is disconnected or timed out
      const saved = await api.sendMessageRest(otherUserId, trimmed);
      replaceTemp(saved);
    } catch (err) {
      queryClient.setQueryData<ChatMessage[]>(queryKey, (prev) => (prev ?? []).filter((m) => m.id !== tempId));
      throw err;
    }
  };

  return { ...query, sendMessage };
}
