import { useEffect, useRef } from 'react';
import { Alert, AppState, Linking, Platform } from 'react-native';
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
let activePermissionRequest: Promise<boolean> | null = null;

/**
 * Checks notification permission, requests it when not yet granted, registers the push token
 * with the backend, and optionally guides the user to OS Settings if permanently disabled.
 * Called on app startup/update and again whenever the user updates their farm location.
 */
export async function ensureNotificationPermissionAndRegister(options?: {
  language?: string;
  promptSettingsIfDenied?: boolean;
  requestIfNotGranted?: boolean;
}): Promise<boolean> {
  if (activePermissionRequest) return activePermissionRequest;

  const language = options?.language ?? 'en';
  const promptSettingsIfDenied = options?.promptSettingsIfDenied ?? false;
  const requestIfNotGranted = options?.requestIfNotGranted ?? true;

  activePermissionRequest = (async () => {
    try {
      if (Platform.OS === 'web') {
        if (typeof window !== 'undefined' && 'Notification' in window) {
          let permission = window.Notification.permission;
          if (permission === 'default' && requestIfNotGranted) {
            permission = await window.Notification.requestPermission();
          }
          if (permission === 'denied' && promptSettingsIfDenied) {
            showAppToast(
              'Enable Notifications: Please allow notifications in your browser site settings for live alerts.',
              'info',
            );
          }
          return permission === 'granted';
        }
        return false;
      }

      const Notifications = require('expo-notifications');
      if (!Notifications?.getPermissionsAsync) return false;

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

      const existingPerm = await Notifications.getPermissionsAsync();
      let finalStatus = existingPerm?.status;
      const canAskAgain = existingPerm?.canAskAgain !== false;

      if (finalStatus !== 'granted' && canAskAgain && requestIfNotGranted) {
        const requested = await Notifications.requestPermissionsAsync();
        finalStatus = requested?.status;
      }

      if (finalStatus !== 'granted') {
        if (promptSettingsIfDenied) {
          Alert.alert(
            'Enable Notifications',
            'Turn on notifications to receive live crop doctor replies, weather alerts, and spray reminders.',
            [
              { text: 'Not Now', style: 'cancel' },
              {
                text: 'Open Settings',
                onPress: () => {
                  Linking.openSettings().catch(() => {});
                },
              },
            ],
          );
        }
        return false;
      }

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
      return true;
    } catch {
      return false;
    } finally {
      activePermissionRequest = null;
    }
  })();

  return activePermissionRequest;
}

export function navigateToNotificationTarget(
  input: { type?: string; title?: string; data?: Record<string, any> | null },
  options?: { role?: string | null; fallbackToList?: boolean },
) {
  const data = (input?.data || {}) as Record<string, any>;
  const notifType = String(input?.type || data.kind || data.type || '').toUpperCase();
  const roleUpper = String(options?.role || '').toUpperCase();
  const isAdvisor = roleUpper === 'ADVISOR' || roleUpper === 'FARM_ADVISOR' || roleUpper === 'GARDEN_ADVISOR';
  const isPartner = isAdvisor || roleUpper === 'AGENT' || roleUpper === 'NURSERY_OWNER';

  try {
    // 1. Direct Chat thread navigation
    const isChatNotif =
      notifType === 'ADVISOR_MESSAGE' ||
      data.kind === 'WHATSAPP_CHAT' ||
      Boolean(data.senderId) ||
      (typeof data.route === 'string' && data.route.startsWith('/chat-thread/'));
    if (isChatNotif) {
      const targetUserId =
        typeof data.senderId === 'string' && data.senderId
          ? data.senderId
          : typeof data.route === 'string'
            ? data.route.replace('/chat-thread/', '').split('?')[0]
            : '';
      if (targetUserId) {
        router.push({
          pathname: '/chat-thread/[userId]',
          params: { userId: targetUserId, name: data.senderName || input.title || 'Chat' },
        } as any);
        return;
      }
    }

    // 2. Product / Store item
    if (typeof data.productId === 'string' && data.productId) {
      router.push(`/(user)/(tabs)/shop?productId=${encodeURIComponent(data.productId)}` as any);
      return;
    }

    // 3. Explicit deep-link route
    if (typeof data.route === 'string' && data.route.startsWith('/')) {
      router.push(data.route as any);
      return;
    }

    // 4. Orders
    if (data.orderId || notifType.includes('ORDER')) {
      router.push('/(user)/orders' as any);
      return;
    }

    // 5. Nursery bookings / batches
    if (data.bookingId || data.nurseryOwnerId || data.batchId || notifType.includes('NURSERY')) {
      router.push((roleUpper === 'NURSERY_OWNER' ? '/(partner)/(tabs)/nursery' : '/(user)/(tabs)/nursery') as any);
      return;
    }

    // 6. Crop Problems / SOS
    if (notifType.includes('CROP_PROBLEM') || data.cropProblemId) {
      router.push((isAdvisor ? '/(partner)/(tabs)' : '/(user)/(tabs)/farm') as any);
      return;
    }

    // 7. Spray / Schedule reminders
    if (notifType.includes('SPRAY') || data.sprayScheduleId || data.cropCycleId) {
      router.push((isAdvisor ? '/(partner)/(tabs)/schedule' : '/(user)/(tabs)/farm') as any);
      return;
    }

    // 8. Payments / Wallet
    if (notifType.includes('PAYMENT') || data.walletId || data.payoutId) {
      router.push((isPartner ? '/(partner)/(tabs)/wallet' : '/(user)/(tabs)/records') as any);
      return;
    }

    // 9. Market rates
    if (notifType.includes('MARKET') || notifType.includes('MANDI')) {
      router.push('/(user)/(tabs)/market' as any);
      return;
    }

    // 10. Advisor / Doctor general
    if (notifType.includes('ADVISOR') || notifType.includes('DOCTOR')) {
      router.push((isAdvisor ? '/(partner)/(tabs)' : '/(user)/(tabs)/care') as any);
      return;
    }

    if (options?.fallbackToList) {
      router.push('/notifications' as any);
    } else {
      router.push((isPartner ? '/(partner)/(tabs)' : '/(user)/(tabs)') as any);
    }
  } catch {
    // Ignore navigation failures during early mount
  }
}

export function usePushNotifications(enabled: boolean) {
  const { data: notifications } = useMyNotifications(enabled);
  const { language } = useLanguage();
  const seenIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);
  const registeredNativeRef = useRef(false);

  // Centralized deep-link router used by foreground/background taps, cold-start taps, and web clicks
  const navigateFromNotificationData = (data: Record<string, any>) => {
    navigateToNotificationTarget({ type: data?.type, title: data?.title, data }, { fallbackToList: true });
  };

  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return;
    let sub: { remove?: () => void } | undefined;
    let cancelled = false;
    try {
      const Notifications = require('expo-notifications');

      // Handle taps when the app is in background or foreground
      sub = Notifications?.addNotificationResponseReceivedListener?.((response: any) => {
        const data = (response?.notification?.request?.content?.data || {}) as Record<string, any>;
        navigateFromNotificationData(data);
      });

      // Handle cold-start taps (user tapped a notification while the app was closed)
      Notifications?.getLastNotificationResponseAsync?.()
        ?.then((response: any) => {
          if (cancelled || !response) return;
          const id = response?.notification?.request?.identifier;
          if (id && seenIdsRef.current.has(`tap_${id}`)) return;
          if (id) seenIdsRef.current.add(`tap_${id}`);
          const data = (response?.notification?.request?.content?.data || {}) as Record<string, any>;
          setTimeout(() => {
            if (!cancelled) navigateFromNotificationData(data);
          }, 350);
        })
        ?.catch(() => {});
    } catch {}
    return () => {
      cancelled = true;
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
      void ensureNotificationPermissionAndRegister({
        language,
        promptSettingsIfDenied: true,
      });
    }

    // Re-sync push token whenever user returns to the app (e.g., after enabling notifications in Settings)
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void ensureNotificationPermissionAndRegister({
          language,
          promptSettingsIfDenied: false,
          requestIfNotGranted: false,
        });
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
          const notif = new window.Notification(n.title, {
            body: n.body,
            icon: '/favicon.png',
          });
          notif.onclick = () => {
            try {
              window.focus();
              const data = (n.data || {}) as Record<string, any>;
              navigateFromNotificationData(data);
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
