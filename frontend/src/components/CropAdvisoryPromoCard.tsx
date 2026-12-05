import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Linking, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from '@/src/utils/haptics';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';

const tap = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};

interface CropAdvisoryPromoCardProps {
  onOpenLiveCall?: () => void;
  onExploreEngine?: () => void;
}

import { useLanguage } from '@/src/store/language-context';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { showAppToast } from '@/src/components/GlobalToastHost';

export const CropAdvisoryPromoCard: React.FC<CropAdvisoryPromoCardProps> = ({
  onOpenLiveCall,
  onExploreEngine,
}) => {
  const { language } = useLanguage();
  const { colors } = useExecutiveTheme();
  const lang = language === 'hi' || language === 'pa' ? language : 'en';

  const sharePromoWhatsApp = () => {
    tap();
    const promoText =
      `🌾 *FarmsKing Crop Advisory Service* 🌾\n\n` +
      `Want to get 2x to 3x higher mandi prices for your crops?\n\n` +
      `🔥 *Key Features:*\n` +
      `1️⃣ *Festival Demand & Sowing Timing*: Timely sowing advice based on Navratri, Diwali, Chhath, and Ramadan.\n` +
      `2️⃣ *AI Disease Scanner*: Take a leaf photo and get instant diagnostic advice.\n` +
      `3️⃣ *Live Doctor Consultation*: Direct phone/voice consultation with verified crop experts.\n` +
      `4️⃣ *Satellite Field Monitoring*: Monitor crop health (NDVI heatmaps) remotely.\n\n` +
      `🌐 *Visit https://farmsking.in today for free crop advisory!*`;

    const url = `whatsapp://send?text=${encodeURIComponent(promoText)}`;
    Linking.openURL(url).catch(() => {
      if (Platform.OS === 'web') showAppToast(promoText, 'info');
    });
  };

  return (
    <View
      style={[
        styles.cardContainer,
        {
          backgroundColor: colors.cardBg,
          borderColor: colors.isDark ? colors.cardBorder : '#86efac',
        },
        premiumShadow(colors.shadowColor || '#16a34a', 'sm'),
      ]}
    >
      {/* Top Banner Gradient Header */}
      <LinearGradient colors={['#14532d', '#15803d']} style={styles.gradientHeader}>
        <View style={styles.topBadgeRow}>
          <View style={styles.badgePill}>
            <Ionicons name="sparkles" size={12} color="#facc15" />
            <Text style={styles.badgeText}>📢 Free Crop Advisory</Text>
          </View>
        </View>

        <Text style={styles.promoTitle}>
          🌾 Smart Crop Advisory - Sow Right, Earn 2x-3x Higher Price!
        </Text>

        <Text style={styles.promoSub}>
          Plan crops by festive demand, satellite health scans & AI disease diagnostics.
        </Text>
      </LinearGradient>

      {/* Feature Highlights Grid */}
      <View style={styles.featuresContainer}>
        <View style={styles.featureRow}>
          <View style={[styles.iconBox, { backgroundColor: colors.isDark ? 'rgba(245, 158, 11, 0.16)' : '#fef3c7' }]}>
            <Ionicons name="trending-up" size={18} color={colors.isDark ? '#fbbf24' : '#b45309'} />
          </View>
          <View style={styles.featureTextGroup}>
            <Text style={[styles.featureTitle, { color: colors.text }]}>📈 2x-3x Mandi Rate Strategy</Text>

            <Text style={[styles.featureSub, { color: colors.textMuted }]}>
              Align sowing & harvest with high-demand festival dates for peak mandi rates.
            </Text>
          </View>
        </View>

        <View style={styles.featureRow}>
          <View style={[styles.iconBox, { backgroundColor: colors.isDark ? 'rgba(16, 185, 129, 0.16)' : '#dcfce7' }]}>
            <Ionicons name="scan" size={18} color={colors.isDark ? '#34d399' : '#15803d'} />
          </View>

          <View style={styles.featureTextGroup}>
            <Text style={[styles.featureTitle, { color: colors.text }]}>🔬 Instant AI Disease Scan</Text>

            <Text style={[styles.featureSub, { color: colors.textMuted }]}>
              Snap leaf photo to get instant diagnostic analysis and spray guidance.
            </Text>
          </View>
        </View>

        <View style={styles.featureRow}>
          <View style={[styles.iconBox, { backgroundColor: colors.isDark ? 'rgba(56, 189, 248, 0.16)' : '#e0f2fe' }]}>
            <Ionicons name="people" size={18} color={colors.isDark ? '#38bdf8' : '#0369a1'} />
          </View>

          <View style={styles.featureTextGroup}>
            <Text style={[styles.featureTitle, { color: colors.text }]}>🎙️ Live Expert Consultation</Text>

            <Text style={[styles.featureSub, { color: colors.textMuted }]}>
              Join live group voice calls with top FarmsKing Certified agricultural experts.
            </Text>
          </View>
        </View>
      </View>

      {/* Action Footer Buttons */}
      <View
        style={[
          styles.actionsBar,
          {
            backgroundColor: colors.isDark ? 'rgba(15, 23, 42, 0.65)' : '#f8fafc',
            borderTopColor: colors.cardBorder,
          },
        ]}
      >
        <TouchableOpacity
          style={styles.shareBtn}
          activeOpacity={0.85}
          onPress={sharePromoWhatsApp}
        >
          <Ionicons name="logo-whatsapp" size={16} color="#ffffff" />
          <Text style={styles.shareBtnText}>Share via WhatsApp</Text>
        </TouchableOpacity>

        {onOpenLiveCall ? (
          <TouchableOpacity
            style={[
              styles.callBtn,
              {
                backgroundColor: colors.isDark ? 'rgba(16, 185, 129, 0.15)' : '#f0fdf4',
                borderColor: colors.isDark ? 'rgba(52, 211, 153, 0.45)' : '#86efac',
              },
            ]}
            activeOpacity={0.85}
            onPress={() => {
              tap();
              onOpenLiveCall();
            }}
          >
            <Ionicons name="call" size={15} color={colors.isDark ? '#34d399' : '#15803d'} />
            <Text style={[styles.callBtnText, { color: colors.isDark ? '#34d399' : '#15803d' }]}>Call Expert</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  cardContainer: {
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#86efac',
    marginBottom: 8,
  },
  gradientHeader: {
    padding: 14,
    gap: 8,
  },
  topBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  badgeText: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  langSelectorRow: {
    flexDirection: 'row',
    gap: 4,
    backgroundColor: 'rgba(0,0,0,0.25)',
    padding: 2,
    borderRadius: RADIUS.pill,
  },
  langBtn: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  langBtnActive: {
    backgroundColor: '#ffffff',
  },
  langBtnText: {
    fontSize: 9.5,
    fontFamily: FONT.bold,
    color: 'rgba(255,255,255,0.85)',
  },
  langBtnTextActive: {
    color: '#14532d',
  },
  promoTitle: {
    fontSize: 14,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
    lineHeight: 19,
  },
  promoSub: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#bbf7d0',
    lineHeight: 15,
  },
  featuresContainer: {
    padding: 12,
    gap: 10,
    backgroundColor: '#f0fdf4',
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  iconBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  featureTextGroup: {
    flex: 1,
  },
  featureTitle: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#0f172a',
  },
  featureSub: {
    fontSize: 10.5,
    fontFamily: FONT.medium,
    color: '#475569',
    marginTop: 1,
    lineHeight: 14,
  },
  actionsBar: {
    flexDirection: 'row',
    padding: 10,
    gap: 8,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#dcfce7',
  },
  shareBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#16a34a',
    paddingVertical: 9,
    borderRadius: RADIUS.md,
  },
  shareBtnText: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  callBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#dcfce7',
    borderWidth: 1,
    borderColor: '#86efac',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: RADIUS.md,
  },
  callBtnText: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
    color: '#15803d',
  },
});
