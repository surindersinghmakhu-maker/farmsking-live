import React from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { useLanguage } from '@/src/store/language-context';
import { FONT, RADIUS } from '@/constants/theme';

export function StoreComingSoonBanner() {
  const { isDark } = useExecutiveTheme();
  const { t } = useLanguage();
  const { width } = useWindowDimensions();
  const isCompact = width < 768;

  return (
    <View
      style={[
        styles.banner,
        {
          backgroundColor: isDark ? '#2a0b0e' : '#fef2f2',
          borderBottomColor: isDark ? 'rgba(248, 113, 113, 0.35)' : '#fecaca',
          paddingHorizontal: isCompact ? 12 : 20,
          paddingVertical: isCompact ? 8 : 10,
        },
      ]}
    >
      <View
        style={[
          styles.statusPill,
          {
            backgroundColor: isDark ? 'rgba(239, 68, 68, 0.22)' : '#fee2e2',
            borderColor: isDark ? 'rgba(248, 113, 113, 0.45)' : '#fca5a5',
          },
        ]}
      >
        <Ionicons name="alert-circle" size={14} color={isDark ? '#f87171' : '#dc2626'} />
        <Text style={[styles.statusPillText, { color: isDark ? '#f87171' : '#dc2626' }]}>
          {t('storeComingSoonBadge', 'COMING SOON • UNDER MAINTENANCE')}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    width: '100%',
    borderBottomWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 20,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  statusPillText: {
    fontSize: 11.5,
    fontFamily: FONT.extraBold,
    letterSpacing: 0.6,
  },
});
