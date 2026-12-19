import React from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { useLanguage } from '@/src/store/language-context';
import { FONT, RADIUS, premiumShadow } from '@/constants/theme';

const CATEGORY_CHIPS = [
  { id: 'farming', icon: 'leaf-outline' as const, key: 'storeCatFarming', fallback: 'Farming Products', color: '#16a34a' },
  { id: 'pure-foods', icon: 'nutrition-outline' as const, key: 'storeCatPureFoods', fallback: 'Farmer-Made Pure Foods', color: '#d97706' },
  { id: 'gardening', icon: 'flower-outline' as const, key: 'storeCatGardening', fallback: 'Gardening Products', color: '#0d9488' },
];

export function StoreComingSoonBanner() {
  const { isDark } = useExecutiveTheme();
  const { t } = useLanguage();
  const { width } = useWindowDimensions();
  const isCompact = width < 768;

  return (
    <LinearGradient
      colors={
        isDark
          ? ['#1e1b0f', '#0f172a']
          : ['#fffbeb', '#f0fdf4']
      }
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={[
        styles.banner,
        {
          borderBottomColor: isDark ? 'rgba(245, 158, 11, 0.35)' : '#fde68a',
          paddingHorizontal: isCompact ? 12 : 20,
          paddingVertical: isCompact ? 10 : 12,
        },
        !isDark && premiumShadow('#0f172a', 'sm'),
      ]}
    >
      <View style={styles.inner}>
        <View style={styles.topRow}>
          <View
            style={[
              styles.iconWrap,
              {
                backgroundColor: isDark ? 'rgba(245, 158, 11, 0.18)' : '#fef3c7',
                borderColor: isDark ? 'rgba(245, 158, 11, 0.4)' : '#fcd34d',
              },
            ]}
          >
            <Ionicons name="construct-outline" size={18} color="#d97706" />
          </View>

          <View style={styles.textCol}>
            <View style={styles.titleRow}>
              <View
                style={[
                  styles.statusPill,
                  {
                    backgroundColor: isDark ? 'rgba(245, 158, 11, 0.22)' : '#fef3c7',
                  },
                ]}
              >
                <Text style={styles.statusPillText}>{t('storeComingSoonBadge', 'COMING SOON • UNDER MAINTENANCE')}</Text>
              </View>
            </View>
            <Text
              style={[
                styles.messageText,
                { color: isDark ? '#e2e8f0' : '#1e293b' },
              ]}
            >
              {t('storeComingSoonBannerText', 'Browse-only preview. Farming, Farmer-Made Pure Foods & Gardening products will be available to order soon.')}
            </Text>
          </View>
        </View>

        <View style={styles.chipsRow}>
          {CATEGORY_CHIPS.map((chip) => (
            <View
              key={chip.id}
              style={[
                styles.chip,
                {
                  backgroundColor: isDark ? 'rgba(15, 23, 42, 0.7)' : '#ffffff',
                  borderColor: isDark ? 'rgba(148, 163, 184, 0.22)' : '#e2e8f0',
                },
              ]}
            >
              <Ionicons name={chip.icon} size={13} color={chip.color} />
              <Text
                style={[
                  styles.chipText,
                  { color: isDark ? '#f1f5f9' : '#0f172a' },
                ]}
              >
                {t(chip.key, chip.fallback)}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  banner: {
    width: '100%',
    borderBottomWidth: 1.5,
    zIndex: 20,
  },
  inner: {
    width: '100%',
    maxWidth: 1200,
    alignSelf: 'center',
    gap: 8,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  textCol: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  statusPillText: {
    fontSize: 10.5,
    fontFamily: FONT.extraBold,
    color: '#d97706',
    letterSpacing: 0.5,
  },
  messageText: {
    fontSize: 12.5,
    fontFamily: FONT.semiBold ?? FONT.medium,
    lineHeight: 18,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 11,
    fontFamily: FONT.bold,
  },
});
