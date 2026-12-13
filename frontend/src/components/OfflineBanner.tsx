import React, { useEffect, useState } from 'react';
import { AppState, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FONT } from '@/constants/theme';

const HEALTH_PING_URL = 'https://api.farmsking.in/api/v1/health';
const PING_INTERVAL_MS = 25000;

/**
 * Slim, non-blocking offline indicator banner.
 * Uses browser online/offline events on web and a lightweight abortable health ping on native
 * so no extra native module (or fresh .aab build) is required.
 */
export function OfflineBanner() {
  const [isOffline, setIsOffline] = useState(false);

  const checkConnectivity = async () => {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined') {
      if (navigator.onLine === false) {
        setIsOffline(true);
        return;
      }
      setIsOffline(false);
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      await fetch(HEALTH_PING_URL, {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
      });
      setIsOffline(false);
    } catch {
      setIsOffline(true);
    } finally {
      clearTimeout(timeout);
    }
  };

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const handleOffline = () => setIsOffline(true);
      const handleOnline = () => setIsOffline(false);
      setIsOffline(typeof navigator !== 'undefined' && navigator.onLine === false);
      window.addEventListener('offline', handleOffline);
      window.addEventListener('online', handleOnline);
      return () => {
        window.removeEventListener('offline', handleOffline);
        window.removeEventListener('online', handleOnline);
      };
    }

    void checkConnectivity();
    const interval = setInterval(() => {
      void checkConnectivity();
    }, PING_INTERVAL_MS);

    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void checkConnectivity();
    });

    return () => {
      clearInterval(interval);
      appStateSub.remove();
    };
  }, []);

  if (!isOffline) return null;

  return (
    <View style={styles.banner} accessibilityRole="alert">
      <Ionicons name="cloud-offline-outline" size={15} color="#78350f" />
      <Text style={styles.text} numberOfLines={1}>
        No internet connection. Showing saved data.
      </Text>
      <TouchableOpacity
        style={styles.retryBtn}
        activeOpacity={0.75}
        onPress={() => void checkConnectivity()}
      >
        <Text style={styles.retryText}>Retry</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fef3c7',
    borderBottomWidth: 1,
    borderBottomColor: '#fcd34d',
    paddingHorizontal: 14,
    paddingVertical: 7,
    zIndex: 999,
  },
  text: {
    flex: 1,
    minWidth: 0,
    fontSize: 12,
    fontFamily: FONT.semiBold,
    color: '#78350f',
  },
  retryBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#d97706',
  },
  retryText: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
});
