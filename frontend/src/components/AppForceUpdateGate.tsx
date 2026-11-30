import React, { useEffect, useMemo } from 'react';
import { AppState, Linking, Modal, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { useAppSettings } from '@/src/hooks/useAppSettings';
import { FONT, RADIUS } from '@/constants/theme';

const PLAY_STORE_MARKET_URL = 'market://details?id=com.farmsking.app';
const PLAY_STORE_WEB_URL = 'https://play.google.com/store/apps/details?id=com.farmsking.app';

function compareSemver(a?: string | null, b?: string | null): number {
  const pa = String(a || '0.0.0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '0.0.0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const va = pa[i] || 0;
    const vb = pb[i] || 0;
    if (va < vb) return -1;
    if (va > vb) return 1;
  }
  return 0;
}

/**
 * Dual-Layer Mandatory App Update Gate:
 * 1. Google Play Native In-App Update (IMMEDIATE mode) — detects any new versionCode on Play Store
 *    and launches Google Play's full-screen mandatory update UI inside the app.
 * 2. Server-Driven minAppVersion / forceAppUpdate Gate — blocks outdated builds if the server
 *    requires a minimum app version and sends users directly to Google Play.
 */
export function AppForceUpdateGate() {
  const { data: settings } = useAppSettings();

  const currentVersion = Constants.expoConfig?.version || '2.0.34';
  const requiredVersion = useMemo(() => {
    const minVer = settings?.minAppVersion;
    if (minVer && compareSemver(currentVersion, minVer) < 0) {
      return minVer;
    }
    if (settings?.forceAppUpdate && settings?.latestAppVersion && compareSemver(currentVersion, settings.latestAppVersion) < 0) {
      return settings.latestAppVersion;
    }
    return null;
  }, [currentVersion, settings?.minAppVersion, settings?.forceAppUpdate, settings?.latestAppVersion]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;

    const checkPlayStoreUpdate = async () => {
      try {
        // Lazy-load native Play Core module so Web and Expo Go never crash
        const inAppUpdatesModule = require('sp-react-native-in-app-updates');
        const SpInAppUpdates = inAppUpdatesModule?.default;
        const IAUUpdateKind = inAppUpdatesModule?.IAUUpdateKind;
        if (!SpInAppUpdates || !IAUUpdateKind) return;

        const inAppUpdates = new SpInAppUpdates(false);
        const result = await inAppUpdates.checkNeedsUpdate();
        if (result?.shouldUpdate) {
          await inAppUpdates.startUpdate({
            updateType: IAUUpdateKind.IMMEDIATE,
          });
        }
      } catch {
        // Silently ignore on Expo Go, emulators without Play Store, or sideloaded builds
      }
    };

    checkPlayStoreUpdate();

    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        checkPlayStoreUpdate();
      }
    });
    return () => sub.remove();
  }, []);

  if (Platform.OS === 'web' || !requiredVersion) {
    return null;
  }

  const handleOpenPlayStore = async () => {
    try {
      const canOpenMarket = await Linking.canOpenURL(PLAY_STORE_MARKET_URL);
      if (canOpenMarket) {
        await Linking.openURL(PLAY_STORE_MARKET_URL);
        return;
      }
    } catch {}
    await Linking.openURL(PLAY_STORE_WEB_URL).catch(() => {});
  };

  return (
    <Modal visible={true} animationType="fade" transparent={false} onRequestClose={() => {}}>
      <View style={styles.container}>
        <View style={styles.card}>
          <View style={styles.iconCircle}>
            <Ionicons name="cloud-download" size={36} color="#16a34a" />
          </View>
          <Text style={styles.title}>App Update Required</Text>
          <Text style={styles.subtitle}>
            A newer version of FarmsKing is available on Google Play. Please update the app to continue using all features safely.
          </Text>

          <View style={styles.versionPill}>
            <Text style={styles.versionText}>
              Installed: v{currentVersion}  •  Required: v{requiredVersion}
            </Text>
          </View>

          <TouchableOpacity style={styles.updateBtn} onPress={handleOpenPlayStore} activeOpacity={0.85}>
            <Ionicons name="logo-google-playstore" size={18} color="#ffffff" />
            <Text style={styles.updateBtnText}>Update Now on Google Play</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#070c18',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#0f172a',
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 24,
    alignItems: 'center',
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(22, 163, 74, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(22, 163, 74, 0.35)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    fontFamily: FONT.extraBold,
    color: '#f8fafc',
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 13.5,
    fontFamily: FONT.medium,
    color: '#cbd5e1',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 16,
  },
  versionPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 6,
    marginBottom: 20,
  },
  versionText: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#4ade80',
  },
  updateBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#16a34a',
    paddingVertical: 14,
    borderRadius: RADIUS.md,
  },
  updateBtnText: {
    color: '#ffffff',
    fontSize: 14.5,
    fontFamily: FONT.bold,
  },
});
