import React, { useEffect, useState } from 'react';
import {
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
  sprayReminders: boolean;
  weatherAlerts: boolean;
  doctorReplies: boolean;
  mandiPriceAlerts: boolean;
}

const DEFAULT_PREFS: NotificationCategoryPrefs = {
  sprayReminders: true,
  weatherAlerts: true,
  doctorReplies: true,
  mandiPriceAlerts: true,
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

const CATEGORY_ITEMS: {
  key: keyof NotificationCategoryPrefs;
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  tint: string;
  bg: string;
}[] = [
  {
    key: 'sprayReminders',
    title: 'Spray Reminders',
    subtitle: 'Scheduled crop care, fertilizer & irrigation alerts',
    icon: 'water-outline',
    tint: '#0284c7',
    bg: '#e0f2fe',
  },
  {
    key: 'weatherAlerts',
    title: 'Weather Alerts',
    subtitle: 'Rain warnings, high wind & spray-safe updates',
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
];

/**
 * Per-user Notification Preferences modal allowing farmers and partners to toggle
 * alert categories without requiring OS-level revocation.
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
  const [enabling, setEnabling] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    void loadNotificationPrefs(user?.id).then((loaded) => {
      if (active) setPrefs(loaded);
    });
    return () => {
      active = false;
    };
  }, [visible, user?.id]);

  const toggleCategory = async (key: keyof NotificationCategoryPrefs) => {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    await saveNotificationPrefs(user?.id, next);
  };

  const handleEnableDeviceAlerts = async () => {
    setEnabling(true);
    try {
      const granted = await ensureNotificationPermissionAndRegister({
        language,
        promptSettingsIfDenied: true,
      });
      if (granted) {
        showAppToast('Notifications are turned on for this device.', 'success');
      }
    } finally {
      setEnabling(false);
    }
  };

  const surfaceBg = isDark ? '#0f172a' : '#ffffff';
  const cardBg = isDark ? '#1e293b' : '#f8fafc';
  const borderCol = isDark ? 'rgba(255,255,255,0.10)' : '#e2e8f0';
  const textMain = isDark ? '#f8fafc' : '#0f172a';
  const textSub = isDark ? '#94a3b8' : '#64748b';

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
              <Text style={styles.headerTitle}>Notification Preferences</Text>
              <Text style={styles.headerSub}>Choose which alerts you want to receive</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityLabel="Close Notification Preferences"
            >
              <Ionicons name="close" size={20} color="#ffffff" />
            </TouchableOpacity>
          </LinearGradient>

          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            {CATEGORY_ITEMS.map((item) => (
              <View
                key={item.key}
                style={[styles.row, { backgroundColor: cardBg, borderColor: borderCol }]}
              >
                <View style={[styles.iconBox, { backgroundColor: item.bg }]}>
                  <Ionicons name={item.icon} size={18} color={item.tint} />
                </View>
                <View style={styles.textWrap}>
                  <Text style={[styles.rowTitle, { color: textMain }]}>{item.title}</Text>
                  <Text style={[styles.rowSub, { color: textSub }]}>{item.subtitle}</Text>
                </View>
                <Switch
                  value={prefs[item.key]}
                  onValueChange={() => void toggleCategory(item.key)}
                  trackColor={{ false: '#cbd5e1', true: '#86efac' }}
                  thumbColor={prefs[item.key] ? '#15803d' : '#f1f5f9'}
                />
              </View>
            ))}

            <TouchableOpacity
              style={styles.enableBtn}
              activeOpacity={0.85}
              disabled={enabling}
              onPress={() => void handleEnableDeviceAlerts()}
            >
              <Ionicons name="notifications-outline" size={17} color="#ffffff" />
              <Text style={styles.enableBtnText}>
                {enabling ? 'Checking Permission...' : 'Verify Device Notification Permission'}
              </Text>
            </TouchableOpacity>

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
    maxHeight: '86%',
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
    gap: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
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
    fontSize: 11.5,
    fontFamily: FONT.medium,
    marginTop: 1,
    lineHeight: 15,
  },
  enableBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 44,
    borderRadius: RADIUS.md,
    backgroundColor: '#15803d',
    marginTop: 4,
  },
  enableBtnText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontFamily: FONT.extraBold,
  },
  doneBtn: {
    minHeight: 42,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneBtnText: {
    fontSize: 13,
    fontFamily: FONT.bold,
  },
});
