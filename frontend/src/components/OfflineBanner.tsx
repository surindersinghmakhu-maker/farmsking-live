import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FONT } from '@/constants/theme';

/**
 * Slim offline indicator banner.
 * Uses only the browser's native online/offline events on web so it never produces
 * false-positive banners from API endpoint timeouts or HTTP status codes on mobile.
 */
export function OfflineBanner() {
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') {
      setIsOffline(false);
      return;
    }

    const handleOffline = () => setIsOffline(true);
    const handleOnline = () => setIsOffline(false);
    setIsOffline(typeof navigator !== 'undefined' && navigator.onLine === false);

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  if (!isOffline) return null;

  return (
    <View style={styles.banner} accessibilityRole="alert">
      <Ionicons name="cloud-offline-outline" size={15} color="#78350f" />
      <Text style={styles.text} numberOfLines={1}>
        No internet connection. Showing saved data.
      </Text>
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
});
