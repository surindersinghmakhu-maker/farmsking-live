import { useEffect, useRef } from 'react';
import { Alert, AppState, Platform } from 'react-native';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as notificationsApi from '../api/notifications.api';
import { useLanguage } from '@/src/store/language-context';

// Configure foreground system notification presentation on native devices
if (Platform.OS !== 'web') {
  try {
    const Notifications = require('expo-notifications');
    Notifications?.setNotificationHandler?.({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
      }),
    });
  } catch {
    // Fallback if native module is unavailable
  }
}

export function useMyNotifications(enabled = true) {
  return useQuery({
    queryKey: ['notifications', 'mine'],
    queryFn: notificationsApi.listMyNotifications,
    enabled,
    staleTime: 30_000,
    refetchInterval: 30_000,
  });
}

export function useUnreadNotificationCount(enabled = true) {
  return useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: notificationsApi.getUnreadCount,
    enabled,
    staleTime: 30_000,
    refetchInterval: 30_000,
  });
}

export function useMarkNotificationRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: notificationsApi.markNotificationRead,
    onMutate: async (id: string) => {
      queryClient.setQueriesData({ queryKey: ['notifications'] }, (old: any) => {
        if (Array.isArray(old)) return old.filter((n: any) => n?.id !== id);
        if (Array.isArray(old?.items)) return { ...old, items: old.items.filter((n: any) => n?.id !== id) };
        if (Array.isArray(old?.notifications)) return { ...old, notifications: old.notifications.filter((n: any) => n?.id !== id) };
        if (typeof old?.count === 'number') return { ...old, count: Math.max(0, old.count - 1) };
        return old;
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: notificationsApi.markAllNotificationsRead,
    onMutate: async () => {
      queryClient.setQueriesData({ queryKey: ['notifications'] }, (old: any) => {
        if (Array.isArray(old)) return [];
        if (Array.isArray(old?.items)) return { ...old, items: [] };
        if (Array.isArray(old?.notifications)) return { ...old, notifications: [] };
        if (typeof old?.count === 'number') return { ...old, count: 0 };
        return old;
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

/**
 * Shows a blocking alert for the newest unread advisor reminder (SPRAY_REMINDER with data.isReminder)
 * the moment the app loads — mount once near the top of a role's home screen. Fires at most once per
 * mount so re-renders don't re-pop the same alert.
 */
export function useReminderAlertOnLoad(enabled: boolean) {
  const { data: notifications } = useMyNotifications();
  const markRead = useMarkNotificationRead();
  const hasShown = useRef(false);

  useEffect(() => {
    if (!enabled || hasShown.current || !notifications) return;

    const notifList = Array.isArray(notifications)
      ? notifications
      : Array.isArray((notifications as any)?.items)
        ? (notifications as any).items
        : Array.isArray((notifications as any)?.notifications)
          ? (notifications as any).notifications
          : [];
    const reminder = (notifList || [])?.find((n: any) => n?.type === 'SPRAY_REMINDER' && !n?.isRead && n?.data?.isReminder === true);
    if (!reminder) return;

    hasShown.current = true;
    markRead.mutate(reminder.id);

    if (Platform.OS === 'web') {
      alert(`${reminder.title}\n\n${reminder.body}`);
    } else {
      Alert.alert(reminder.title, reminder.body);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, notifications]);
}

let activePermissionRequest: Promise<boolean> | null = null;

export async function ensureNotificationPermissionAndRegister(options?: {
  language?: string;
  requestIfNotGranted?: boolean;
}): Promise<boolean> {
  if (activePermissionRequest) return activePermissionRequest;
  const language = options?.language ?? 'en';
  const requestIfNotGranted = options?.requestIfNotGranted ?? true;

  activePermissionRequest = (async () => {
    try {
      if (Platform.OS === 'web') {
        if (typeof window !== 'undefined' && 'Notification' in window) {
          let permission = window.Notification.permission;
          if (permission === 'default' && requestIfNotGranted) {
            permission = await window.Notification.requestPermission();
          }
          return permission === 'granted';
        }
        return false;
      }

      const Notifications = require('expo-notifications');
      if (!Notifications) return false;

      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync?.('default', {
          name: 'FarmsKing Admin Alerts',
          importance: Notifications.AndroidImportance?.MAX ?? 5,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#16a34a',
          sound: 'default',
          lockscreenVisibility: Notifications.AndroidNotificationVisibility?.PUBLIC ?? 1,
        }).catch(() => {});
      }

      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;
      if (existingStatus !== 'granted' && requestIfNotGranted) {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }
      if (finalStatus !== 'granted') return false;

      const projectId = Constants.expoConfig?.extra?.eas?.projectId || Constants.easConfig?.projectId;
      let registeredToken = '';
      try {
        const expoRes = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
        registeredToken = expoRes?.data || '';
      } catch {
        const devRes = await Notifications.getDevicePushTokenAsync?.().catch(() => null);
        registeredToken = typeof devRes?.data === 'string' ? devRes.data : '';
      }

      if (registeredToken) {
        await notificationsApi.registerPushToken(registeredToken, Platform.OS, language).catch(() => {});
      }
      return true;
    } catch {
      return false;
    } finally {
      activePermissionRequest = null;
    }
  })();

  return activePermissionRequest;
}

export function usePushNotifications(enabled: boolean) {
  const { language } = useLanguage();
  const { data: notifications } = useMyNotifications(enabled);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);
  const registeredNativeRef = useRef(false);

  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return;
    let sub: { remove?: () => void } | undefined;
    try {
      const Notifications = require('expo-notifications');
      sub = Notifications?.addNotificationResponseReceivedListener?.(() => {
        try {
          router.push('/notifications' as any);
        } catch {}
      });
    } catch {}
    return () => {
      try {
        sub?.remove?.();
      } catch {}
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      seenIdsRef.current.clear();
      initializedRef.current = false;
      registeredNativeRef.current = false;
      return;
    }
    if (!registeredNativeRef.current) {
      registeredNativeRef.current = true;
      void ensureNotificationPermissionAndRegister({ language, requestIfNotGranted: true });
    }
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void ensureNotificationPermissionAndRegister({ language, requestIfNotGranted: false });
      }
    });
    return () => {
      appStateSub.remove();
    };
  }, [enabled, language]);

  useEffect(() => {
    if (!enabled || !Array.isArray(notifications)) return;
    if (!initializedRef.current) {
      notifications.forEach((n) => {
        if (n?.id) seenIdsRef.current.add(n.id);
      });
      initializedRef.current = true;
      return;
    }
    const freshUnread = notifications.filter((n) => n?.id && !n.isRead && !seenIdsRef.current.has(n.id));
    freshUnread.forEach((n) => {
      seenIdsRef.current.add(n.id);
      if (
        Platform.OS === 'web' &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        window.Notification.permission === 'granted'
      ) {
        try {
          new window.Notification(n.title, { body: n.body, icon: '/favicon.png' });
        } catch {}
      } else if (Platform.OS !== 'web') {
        try {
          const Notifications = require('expo-notifications');
          Notifications?.scheduleNotificationAsync?.({
            content: { title: n.title, body: n.body, sound: 'default', data: n.data || {} },
            trigger: null,
          })?.catch?.(() => {});
        } catch {}
      }
    });
  }, [enabled, notifications]);
}
