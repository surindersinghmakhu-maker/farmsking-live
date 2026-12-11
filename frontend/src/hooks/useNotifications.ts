import { useEffect, useRef } from 'react';
import { Alert, Platform } from 'react-native';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as notificationsApi from '../api/notifications.api';
import { showAppToast } from '@/src/components/GlobalToastHost';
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
    refetchInterval: 60_000,
  });
}

export function useUnreadNotificationCount(enabled = true) {
  return useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: notificationsApi.getUnreadCount,
    enabled,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
}

export function useMarkNotificationRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: notificationsApi.markNotificationRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: notificationsApi.markAllNotificationsRead,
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
      showAppToast(`${reminder.title}\n\n${reminder.body}`, 'info');
    } else {
      Alert.alert(reminder.title, reminder.body);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, notifications]);
}

/**
 * Registers device push tokens (on native when expo-notifications is present) and surfaces
 * real-time browser notifications on web whenever a new unread notification arrives.
 */
export function usePushNotifications(enabled: boolean) {
  const { data: notifications } = useMyNotifications(enabled);
  const { language } = useLanguage();
  const seenIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);
  const registeredNativeRef = useRef(false);

  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return;
    let sub: { remove?: () => void } | undefined;
    try {
      const Notifications = require('expo-notifications');
      sub = Notifications?.addNotificationResponseReceivedListener?.((response: any) => {
        const data = (response?.notification?.request?.content?.data || {}) as Record<string, any>;
        if (typeof data.productId === 'string' && data.productId) {
          try {
            router.push(`/(user)/(tabs)/shop?productId=${encodeURIComponent(data.productId)}` as any);
          } catch {}
          return;
        }
        const route = data.route;
        if (typeof route === 'string' && route.startsWith('/')) {
          try {
            router.push(route as any);
          } catch {}
        }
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

    if (Platform.OS === 'web' && typeof window !== 'undefined' && 'Notification' in window) {
      if (window.Notification.permission === 'default') {
        window.Notification.requestPermission().catch(() => {});
      }
      return;
    }

    if (Platform.OS !== 'web' && !registeredNativeRef.current) {
      registeredNativeRef.current = true;
      (async () => {
        try {
          const Notifications = require('expo-notifications');
          if (!Notifications?.getPermissionsAsync) return;

          if (Platform.OS === 'android' && Notifications.setNotificationChannelAsync) {
            await Notifications.setNotificationChannelAsync('default', {
              name: 'FarmsKing Alerts',
              importance: Notifications.AndroidImportance?.MAX ?? 5,
              vibrationPattern: [0, 250, 250, 250],
              lightColor: '#16a34a',
              sound: 'default',
              enableVibrate: true,
              showBadge: true,
              lockscreenVisibility: Notifications.AndroidNotificationVisibility?.PUBLIC ?? 1,
            });
          }

          const { status: existingStatus } = await Notifications.getPermissionsAsync();
          let finalStatus = existingStatus;
          if (existingStatus !== 'granted') {
            const { status } = await Notifications.requestPermissionsAsync();
            finalStatus = status;
          }
          if (finalStatus !== 'granted') return;

          const projectId =
            Constants.expoConfig?.extra?.eas?.projectId ??
            (Constants as any).easConfig?.projectId ??
            'ad9bd2ac-409b-4f76-b6cb-37bf1bec59dd';

          let registeredToken: string | undefined;
          try {
            const tokenData = await Notifications.getExpoPushTokenAsync?.(
              projectId ? { projectId } : undefined,
            );
            registeredToken = tokenData?.data;
          } catch {
            // Fallback to native FCM/APNs device token if Expo Push token is unavailable
            const deviceToken = await Notifications.getDevicePushTokenAsync?.();
            registeredToken = typeof deviceToken?.data === 'string' ? deviceToken.data : undefined;
          }
          if (registeredToken) {
            await notificationsApi.registerPushToken(registeredToken, Platform.OS, language);
          }
        } catch {
          // Push registration skipped if unavailable in current runtime
        }
      })();
    }
  }, [enabled]);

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
          const notif = new window.Notification(n.title, {
            body: n.body,
            icon: '/favicon.png',
          });
          notif.onclick = () => {
            try {
              window.focus();
              const data = (n.data || {}) as Record<string, any>;
              if (typeof data.productId === 'string' && data.productId) {
                router.push(`/(user)/(tabs)/shop?productId=${encodeURIComponent(data.productId)}` as any);
              } else if (typeof data.route === 'string' && data.route.startsWith('/')) {
                router.push(data.route as any);
              }
            } catch {}
          };
        } catch {
          // Ignore browser Notification constructor errors
        }
      } else if (Platform.OS !== 'web') {
        try {
          const Notifications = require('expo-notifications');
          Notifications?.scheduleNotificationAsync?.({
            content: {
              title: n.title,
              body: n.body,
              sound: 'default',
              data: n.data || {},
            },
            trigger: null,
          })?.catch?.(() => {});
        } catch {
          // Ignore if native module unavailable
        }
      }
    });
  }, [enabled, notifications]);
}
