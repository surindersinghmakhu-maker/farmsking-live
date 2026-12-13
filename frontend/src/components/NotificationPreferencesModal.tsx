import React, { useEffect, useState } from 'react';
import {
  AppState,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { FONT, RADIUS } from '@/constants/theme';
import { useAuth } from '@/src/store/auth-context';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { useLanguage } from '@/src/store/language-context';
import { ensureNotificationPermissionAndRegister } from '@/src/hooks/useNotifications';
import { showAppToast } from '@/src/components/GlobalToastHost';

export interface NotificationCategoryPrefs {
  pushEnabled: boolean;
  sprayReminders: boolean;
  weatherAlerts: boolean;
  doctorReplies: boolean;
  mandiPriceAlerts: boolean;
  orderUpdates: boolean;
  systemAlerts: boolean;
}

const DEFAULT_PREFS: NotificationCategoryPrefs = {
  pushEnabled: true,
  sprayReminders: true,
  weatherAlerts: true,
  doctorReplies: true,
  mandiPriceAlerts: true,
  orderUpdates: true,
  systemAlerts: true,
};

function storageKeyForUser(userId?: string | null): string {
  return `fk_notif_prefs_${userId || 'guest'}`;
}

export async function loadNotificationPrefs(userId?: string | null): Promise<NotificationCategoryPrefs> {
  const key = storageKeyForUser(userId);
  try {
    const raw =
      Platform.OS === 'web'
        ? typeof localStorage !== 'undefined'
          ? localStorage.getItem(key)
          : null
        : await SecureStore.getItemAsync(key);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_PREFS, ...parsed };
  } catch {
    return DEFAULT_PREFS;
  }
}

async function saveNotificationPrefs(userId: string | null | undefined, prefs: NotificationCategoryPrefs) {
  const key = storageKeyForUser(userId);
  const raw = JSON.stringify(prefs);
  try {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') localStorage.setItem(key, raw);
    } else {
      await SecureStore.setItemAsync(key, raw);
    }
  } catch {
    // Non-fatal persistence failure
  }
}

/** Reads the live OS/browser notification permission status without prompting the user. */
async function checkSystemNotificationPermission(): Promise<'granted' | 'denied' | 'undetermined'> {
  try {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && 'Notification' in window) {
        if (window.Notification.permission === 'granted') return 'granted';
        if (window.Notification.permission === 'denied') return 'denied';
      }
      return 'undetermined';
    }
    const Notifications = require('expo-notifications');
    const res = await Notifications?.getPermissionsAsync?.();
    if (res?.status === 'granted') return 'granted';
    if (res?.status === 'denied') return 'denied';
    return 'undetermined';
  } catch {
    return 'undetermined';
  }
}

const CATEGORY_ITEMS: {
  key: Exclude<keyof NotificationCategoryPrefs, 'pushEnabled'>;
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  tint: string;
  bg: string;
}[] = [
  {
    key: 'sprayReminders',
    title: 'Spray Reminders',
    subtitle: "Today's spray & missed/delayed spray alerts",
    icon: 'water-outline',
    tint: '#0284c7',
    bg: '#e0f2fe',
  },
  {
    key: 'weatherAlerts',
    title: 'Weather Alerts',
    subtitle: 'Rain warnings, high wind & morning spray updates',
    icon: 'rainy-outline',
    tint: '#15803d',
    bg: '#dcfce7',
  },
  {
    key: 'doctorReplies',
    title: 'Crop Doctor Replies',
    subtitle: 'Advisor messages, prescriptions & call updates',
    icon: 'medkit-outline',
    tint: '#7c3aed',
    bg: '#ede9fe',
  },
  {
    key: 'mandiPriceAlerts',
    title: 'Mandi Price Alerts',
    subtitle: 'Daily market rate movements for your crops',
    icon: 'trending-up-outline',
    tint: '#b45309',
    bg: '#fef3c7',
  },
  {
    key: 'orderUpdates',
    title: 'Order & Shop Updates',
    subtitle: 'Order confirmations, dispatch & delivery alerts',
    icon: 'cart-outline',
    tint: '#0f766e',
    bg: '#ccfbf1',
  },
  {
    key: 'systemAlerts',
    title: 'Account & System Alerts',
    subtitle: 'Plan renewals, security alerts & important notices',
    icon: 'shield-checkmark-outline',
    tint: '#334155',
    bg: '#e2e8f0',
  },
];

/**
 * Unified per-user Notification Preferences modal.
 * Syncs the master Push Notifications toggle with live OS/browser permission so if the user
 * blocks notifications in system settings, the toggle automatically flips OFF.
 */
export function NotificationPreferencesModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const { language } = useLanguage();
  const { isLight } = useExecutiveTheme();
  const isDark = !isLight;

  const [prefs, setPrefs] = useState<NotificationCategoryPrefs>(DEFAULT_PREFS);
  const [osPermStatus, setOsPermStatus] = useState<'granted' | 'denied' | 'undetermined'>('undetermined');
  const [isUpdatingMaster, setIsUpdatingMaster] = useState(false);

  const syncWithSystem = async () => {
    const [loaded, status] = await Promise.all([
      loadNotificationPrefs(user?.id),
      checkSystemNotificationPermission(),
    ]);
    setOsPermStatus(status);
    // Automatically turn master toggle OFF if system permission is blocked/not granted
    const synced: NotificationCategoryPrefs =
      status === 'granted' ? loaded : { ...loaded, pushEnabled: false };
    setPrefs(synced);
    if (status !== 'granted' && loaded.pushEnabled) {
      await saveNotificationPrefs(user?.id, synced);
    }
  };

  useEffect(() => {
    if (!visible) return;
    void syncWithSystem();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void syncWithSystem();
    });
    return () => {
      sub.remove();
    };
  }, [visible, user?.id]);

  const handleToggleMaster = async (nextValue: boolean) => {
    if (!nextValue) {
      const next = { ...prefs, pushEnabled: false };
      setPrefs(next);
      await saveNotificationPrefs(user?.id, next);
      showAppToast('Push notifications are now paused.', 'info');
      return;
    }

    setIsUpdatingMaster(true);
    try {
      const granted = await ensureNotificationPermissionAndRegister({
        language,
        promptSettingsIfDenied: true,
        requestIfNotGranted: true,
      });
      const updatedStatus = await checkSystemNotificationPermission();
      setOsPermStatus(updatedStatus);

      const next = { ...prefs, pushEnabled: granted };
      setPrefs(next);
      await saveNotificationPrefs(user?.id, next);

      if (granted) {
        showAppToast('Push notifications are enabled.', 'success');
      }
    } finally {
      setIsUpdatingMaster(false);
    }
  };

  const toggleCategory = async (key: Exclude<keyof NotificationCategoryPrefs, 'pushEnabled'>) => {
    if (!prefs.pushEnabled) return;
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    await saveNotificationPrefs(user?.id, next);
  };

  const surfaceBg = isDark ? '#0f172a' : '#ffffff';
  const cardBg = isDark ? '#1e293b' : '#f8fafc';
  const borderCol = isDark ? 'rgba(255,255,255,0.10)' : '#e2e8f0';
  const textMain = isDark ? '#f8fafc' : '#0f172a';
  const textSub = isDark ? '#94a3b8' : '#64748b';
  const masterActive = prefs.pushEnabled && osPermStatus === 'granted';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.sheet, { backgroundColor: surfaceBg, borderColor: borderCol }]}>
          <LinearGradient
            colors={['#0f766e', '#15803d']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.header}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.headerTitle}>Notification Settings</Text>
              <Text style={styles.headerSub}>Control all FarmsKing alerts from one place</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityLabel="Close Notification Settings"
            >
              <Ionicons name="close" size={20} color="#ffffff" />
            </TouchableOpacity>
          </LinearGradient>

          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            {/* Master Push Notifications Toggle synced with OS permission */}
            <View
              style={[
                styles.masterRow,
                {
                  backgroundColor: masterActive
                    ? isDark ? 'rgba(22,163,74,0.16)' : '#f0fdf4'
                    : isDark ? 'rgba(239,68,68,0.14)' : '#fef2f2',
                  borderColor: masterActive ? '#86efac' : '#fecaca',
                },
              ]}
            >
              <View
                style={[
                  styles.iconBox,
                  { backgroundColor: masterActive ? '#dcfce7' : '#fee2e2' },
                ]}
              >
                <Ionicons
                  name={masterActive ? 'notifications' : 'notifications-off'}
                  size={19}
                  color={masterActive ? '#15803d' : '#dc2626'}
                />
              </View>
              <View style={styles.textWrap}>
                <Text style={[styles.masterTitle, { color: textMain }]}>Push Notifications</Text>
                <Text
                  style={[
                    styles.rowSub,
                    { color: masterActive ? (isDark ? '#86efac' : '#166534') : '#b91c1c' },
                  ]}
                >
                  {masterActive
                    ? 'Allowed by device. Manage alerts below.'
                    : osPermStatus === 'denied'
                      ? 'Blocked in device settings. Turn ON to open settings.'
                      : 'Paused. Turn ON to receive live alerts.'}
                </Text>
              </View>
              <Switch
                value={masterActive}
                disabled={isUpdatingMaster}
                onValueChange={(val) => void handleToggleMaster(val)}
                trackColor={{ false: '#cbd5e1', true: '#86efac' }}
                thumbColor={masterActive ? '#15803d' : '#f1f5f9'}
              />
            </View>

            <Text style={[styles.groupLabel, { color: textSub }]}>Alert Categories</Text>

            {CATEGORY_ITEMS.map((item) => (
              <View
                key={item.key}
                style={[
                  styles.row,
                  {
                    backgroundColor: cardBg,
                    borderColor: borderCol,
                    opacity: masterActive ? 1 : 0.55,
                  },
                ]}
              >
                <View style={[styles.iconBox, { backgroundColor: item.bg }]}>
                  <Ionicons name={item.icon} size={18} color={item.tint} />
                </View>
                <View style={styles.textWrap}>
                  <Text style={[styles.rowTitle, { color: textMain }]}>{item.title}</Text>
                  <Text style={[styles.rowSub, { color: textSub }]}>{item.subtitle}</Text>
                </View>
                <Switch
                  value={masterActive && prefs[item.key]}
                  disabled={!masterActive}
                  onValueChange={() => void toggleCategory(item.key)}
                  trackColor={{ false: '#cbd5e1', true: '#86efac' }}
                  thumbColor={masterActive && prefs[item.key] ? '#15803d' : '#f1f5f9'}
                />
              </View>
            ))}

            <TouchableOpacity
              style={[styles.doneBtn, { borderColor: borderCol }]}
              activeOpacity={0.75}
              onPress={onClose}
            >
              <Text style={[styles.doneBtnText, { color: textMain }]}>Done</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  sheet: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '88%',
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 16,
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
  headerSub: {
    fontSize: 12,
    fontFamily: FONT.medium,
    color: 'rgba(255,255,255,0.88)',
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    padding: 16,
    gap: 9,
  },
  masterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
  },
  masterTitle: {
    fontSize: 14.5,
    fontFamily: FONT.extraBold,
  },
  groupLabel: {
    fontSize: 11,
    fontFamily: FONT.bold,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: 4,
    marginBottom: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: {
    flex: 1,
    minWidth: 0,
  },
  rowTitle: {
    fontSize: 13.5,
    fontFamily: FONT.bold,
  },
  rowSub: {
    fontSize: 11,
    fontFamily: FONT.medium,
    marginTop: 1,
    lineHeight: 15,
  },
  doneBtn: {
    minHeight: 42,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  doneBtnText: {
    fontSize: 13,
    fontFamily: FONT.bold,
  },
});
