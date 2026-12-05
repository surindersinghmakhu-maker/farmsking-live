import React from 'react';
import {
  Modal,
  Platform,
  PermissionsAndroid,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FONT, RADIUS, THEME_4D } from '@/constants/theme';
import { useExecutiveTheme } from '@/src/store/theme-context';

export interface LocationDisclosureModalProps {
  visible: boolean;
  onAccept: () => void;
  onDecline: () => void;
}

/**
 * Requests Android foreground location permission safely after prominent disclosure.
 * Never requests background location (Google Play Location Policy compliant).
 */
export async function requestForegroundLocationPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    const alreadyGranted = await PermissionsAndroid.check(
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION
    );
    if (alreadyGranted) return true;

    const granted = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      {
        title: 'FarmsKing Foreground Location Access',
        message:
          'FarmsKing uses your foreground location only when you request local farm weather, GPS plot mapping, or nearby mandi rates.',
        buttonPositive: 'Allow',
        buttonNegative: 'Not Now',
      }
    );
    return granted === PermissionsAndroid.RESULTS.GRANTED;
  } catch {
    return false;
  }
}

/**
 * Google Play Prominent Disclosure Modal shown BEFORE any system location prompt.
 */
export function LocationDisclosureModal({
  visible,
  onAccept,
  onDecline,
}: LocationDisclosureModalProps) {
  const { isDark } = useExecutiveTheme();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onDecline}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.card,
            isDark
              ? { backgroundColor: '#0f172a', borderColor: 'rgba(16, 185, 129, 0.35)' }
              : { backgroundColor: '#ffffff', borderColor: '#cbd5e1' },
          ]}
        >
          <View style={styles.iconCircle}>
            <Ionicons name="location" size={26} color="#10b981" />
          </View>

          <Text style={[styles.title, { color: isDark ? '#ffffff' : '#0f172a' }]}>
            Location Access Disclosure
          </Text>

          <Text style={[styles.body, { color: isDark ? '#cbd5e1' : '#334155' }]}>
            FarmsKing collects your <Text style={styles.bold}>foreground device location</Text> only
            when you choose to detect your farm GPS coordinates to enable:
          </Text>

          <View
            style={[
              styles.bulletBox,
              {
                backgroundColor: isDark ? 'rgba(16, 185, 129, 0.08)' : '#f0fdf4',
                borderColor: isDark ? 'rgba(16, 185, 129, 0.25)' : '#bbf7d0',
              },
            ]}
          >
            <Text style={[styles.bullet, { color: isDark ? '#a7f3d0' : '#14532d' }]}>
              • Hyper-local weather & spray-window forecasts
            </Text>
            <Text style={[styles.bullet, { color: isDark ? '#a7f3d0' : '#14532d' }]}>
              • Farm plot GPS boundary & satellite field health
            </Text>
            <Text style={[styles.bullet, { color: isDark ? '#a7f3d0' : '#14532d' }]}>
              • Nearby APMC mandi rates & store serviceability
            </Text>
          </View>

          <Text style={[styles.note, { color: isDark ? '#94a3b8' : '#64748b' }]}>
            Foreground only — FarmsKing never accesses your location in the background. You can also
            skip GPS and enter your 6-digit PIN code manually at any time.
          </Text>

          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={[
                styles.declineBtn,
                {
                  backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#f1f5f9',
                  borderColor: isDark ? 'rgba(255,255,255,0.12)' : '#cbd5e1',
                },
              ]}
              onPress={onDecline}
              activeOpacity={0.8}
            >
              <Text style={[styles.declineText, { color: isDark ? '#cbd5e1' : '#475569' }]}>
                Use PIN Instead
              </Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.acceptBtn} onPress={onAccept} activeOpacity={0.85}>
              <Text style={styles.acceptText}>Continue & Allow</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
    padding: 20,
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 17,
    fontFamily: FONT.extraBold,
    textAlign: 'center',
  },
  body: {
    fontSize: 13,
    fontFamily: FONT.medium,
    lineHeight: 19,
    textAlign: 'center',
  },
  bold: {
    fontFamily: FONT.extraBold,
    color: THEME_4D.neonEmerald,
  },
  bulletBox: {
    width: '100%',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  bullet: {
    fontSize: 12,
    fontFamily: FONT.semiBold,
    lineHeight: 17,
  },
  note: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    lineHeight: 16,
    textAlign: 'center',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    marginTop: 4,
  },
  declineBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  declineText: {
    fontSize: 12.5,
    fontFamily: FONT.bold,
  },
  acceptBtn: {
    flex: 1.3,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    backgroundColor: '#16a34a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  acceptText: {
    fontSize: 12.5,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
});
