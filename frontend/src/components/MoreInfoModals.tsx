import React from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Linking,
  Platform,
} from 'react-native';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useSupportContact } from '@/src/hooks/useAppSettings';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { FONT, RADIUS } from '@/constants/theme';
import { BrandLogo } from '@/src/components/BrandLogo';

const COMPANY_LEGAL = {
  name: 'FARMSKING TECHNOLOGIES PRIVATE LIMITED',
  address:
    'C/o BALDEV SINGH, VILLAGE BOOH, Kapurthala, Kapurthala, Kapurthala - 144601, Punjab',
  cin: 'U62013PB2026PTC070389',
  pan: 'AAHCF3566C',
  tan: 'AMRF11527F',
  defaultPhone: '9577622000',
  defaultEmail: 'farmskingindia@gmail.com',
  website: 'https://farmsking.in',
};

function formatDisplayPhone(raw?: string | null): string {
  const digits = (raw || COMPANY_LEGAL.defaultPhone).replace(/\D/g, '').slice(-10);
  if (digits.length === 10) return `+91 ${digits.slice(0, 5)}-${digits.slice(5)}`;
  return `+91 ${COMPANY_LEGAL.defaultPhone}`;
}

/**
 * Premium Contact Us modal shared across Farmer/User and Partner More screens.
 * Displays official phone, WhatsApp, email, support hours, grievance contact,
 * and statutory corporate details aligned with company records.
 */
export function ContactUsModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const { data: contact } = useSupportContact();
  const { isLight } = useExecutiveTheme();
  const isDark = !isLight;

  const rawPhone = (contact?.mobile || COMPANY_LEGAL.defaultPhone).replace(/\D/g, '').slice(-10);
  const displayPhone = formatDisplayPhone(rawPhone);
  const email = contact?.email || COMPANY_LEGAL.defaultEmail;

  const surfaceBg = isDark ? '#0f172a' : '#ffffff';
  const cardBg = isDark ? '#1e293b' : '#f8fafc';
  const borderCol = isDark ? 'rgba(255,255,255,0.10)' : '#e2e8f0';
  const textMain = isDark ? '#f8fafc' : '#0f172a';
  const textSub = isDark ? '#94a3b8' : '#64748b';

  const handleOpenContactPage = () => {
    onClose();
    router.push('/contact-us' as any);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.sheet, { backgroundColor: surfaceBg, borderColor: borderCol }]}>
          <LinearGradient
            colors={['#0f766e', '#15803d']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.heroBanner}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.heroTitle}>Contact Us</Text>
              <Text style={styles.heroSubtitle}>
                Direct help for farmers, gardeners, doctors &amp; sellers
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeIconBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityLabel="Close Contact Us"
            >
              <Ionicons name="close" size={20} color="#ffffff" />
            </TouchableOpacity>
          </LinearGradient>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollBody}
          >
            {/* Quick Contact Actions */}
            <TouchableOpacity
              style={[styles.actionRow, { backgroundColor: cardBg, borderColor: borderCol }]}
              activeOpacity={0.78}
              onPress={() => Linking.openURL(`tel:${rawPhone}`)}
            >
              <View style={[styles.iconCircle, { backgroundColor: '#dcfce7' }]}>
                <Ionicons name="call" size={18} color="#15803d" />
              </View>
              <View style={styles.actionTextWrap}>
                <Text style={[styles.actionLabel, { color: textSub }]}>Call Helpline</Text>
                <Text style={[styles.actionValue, { color: textMain }]}>{displayPhone}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={textSub} />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.actionRow, { backgroundColor: cardBg, borderColor: borderCol }]}
              activeOpacity={0.78}
              onPress={() =>
                Linking.openURL(
                  `https://wa.me/91${rawPhone}?text=${encodeURIComponent(
                    'Hello FarmsKing Team, I need help with my account or crop advisory.',
                  )}`,
                )
              }
            >
              <View style={[styles.iconCircle, { backgroundColor: '#d1fae5' }]}>
                <Ionicons name="logo-whatsapp" size={19} color="#059669" />
              </View>
              <View style={styles.actionTextWrap}>
                <Text style={[styles.actionLabel, { color: textSub }]}>WhatsApp Support</Text>
                <Text style={[styles.actionValue, { color: textMain }]}>Chat with our team</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={textSub} />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.actionRow, { backgroundColor: cardBg, borderColor: borderCol }]}
              activeOpacity={0.78}
              onPress={() => Linking.openURL(`mailto:${email}?subject=FarmsKing%20Support`)}
            >
              <View style={[styles.iconCircle, { backgroundColor: '#dbeafe' }]}>
                <Ionicons name="mail" size={18} color="#2563eb" />
              </View>
              <View style={styles.actionTextWrap}>
                <Text style={[styles.actionLabel, { color: textSub }]}>Email Support</Text>
                <Text style={[styles.actionValue, { color: textMain }]} numberOfLines={1}>
                  {email}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={textSub} />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.actionRow, { backgroundColor: cardBg, borderColor: borderCol }]}
              activeOpacity={0.78}
              onPress={() => Linking.openURL(COMPANY_LEGAL.website)}
            >
              <View style={[styles.iconCircle, { backgroundColor: '#fef3c7' }]}>
                <Ionicons name="globe-outline" size={18} color="#b45309" />
              </View>
              <View style={styles.actionTextWrap}>
                <Text style={[styles.actionLabel, { color: textSub }]}>Official Website</Text>
                <Text style={[styles.actionValue, { color: textMain }]}>farmsking.in</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={textSub} />
            </TouchableOpacity>

            {/* Support Hours & Grievance */}
            <View style={[styles.infoBox, { backgroundColor: cardBg, borderColor: borderCol }]}>
              <Text style={[styles.sectionTitle, { color: textMain }]}>Support Hours</Text>
              <Text style={[styles.infoBody, { color: textSub }]}>
                Monday to Saturday · 9:00 AM to 6:00 PM IST{'\n'}
                Grievance responses within 48 hours (resolution within 15 days).
              </Text>
            </View>

            {/* Statutory Registered Office */}
            <View style={[styles.infoBox, { backgroundColor: cardBg, borderColor: borderCol }]}>
              <Text style={[styles.sectionTitle, { color: textMain }]}>Registered Office</Text>
              <Text style={[styles.companyName, { color: textMain }]}>{COMPANY_LEGAL.name}</Text>
              <Text style={[styles.infoBody, { color: textSub }]}>{COMPANY_LEGAL.address}</Text>
              <Text style={[styles.legalMeta, { color: textSub }]}>
                CIN: {COMPANY_LEGAL.cin} · PAN: {COMPANY_LEGAL.pan} · TAN: {COMPANY_LEGAL.tan}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.primaryBtn}
              activeOpacity={0.85}
              onPress={handleOpenContactPage}
            >
              <Ionicons name="chatbox-ellipses-outline" size={17} color="#ffffff" />
              <Text style={styles.primaryBtnText}>Send Written Inquiry</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/**
 * Premium About FarmsKing modal showing platform overview, live app version
 * (dynamically read from app.json), quality standards, and statutory company details.
 */
export function AboutFarmsKingModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const { isLight } = useExecutiveTheme();
  const isDark = !isLight;

  // Read live version metadata directly from app.json so OTA/AAB versions stay accurate
  const appVersion = Constants.expoConfig?.version || '3.0.1';
  const buildCode =
    Platform.OS === 'ios'
      ? Constants.expoConfig?.ios?.buildNumber
      : Constants.expoConfig?.android?.versionCode;
  const runtimeVer =
    typeof Constants.expoConfig?.runtimeVersion === 'string'
      ? Constants.expoConfig.runtimeVersion
      : null;

  const surfaceBg = isDark ? '#0f172a' : '#ffffff';
  const cardBg = isDark ? '#1e293b' : '#f8fafc';
  const borderCol = isDark ? 'rgba(255,255,255,0.10)' : '#e2e8f0';
  const textMain = isDark ? '#f8fafc' : '#0f172a';
  const textSub = isDark ? '#94a3b8' : '#64748b';

  const features = [
    { icon: 'leaf-outline' as const, text: 'Farm records, crop logs, expenses & bahi-khata' },
    { icon: 'medkit-outline' as const, text: 'Certified Crop Doctors & Crop Care plans' },
    { icon: 'scan-outline' as const, text: 'AI Crop Doctor & disease photo diagnosis' },
    { icon: 'trending-up-outline' as const, text: 'Live mandi rates & weather spray guidance' },
    { icon: 'storefront-outline' as const, text: 'Verified agri-store products & orders' },
  ];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.sheet, { backgroundColor: surfaceBg, borderColor: borderCol }]}>
          <LinearGradient
            colors={['#0f172a', '#15803d']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.aboutHero}
          >
            <TouchableOpacity
              onPress={onClose}
              style={[styles.closeIconBtn, styles.aboutCloseAbs]}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityLabel="Close About"
            >
              <Ionicons name="close" size={20} color="#ffffff" />
            </TouchableOpacity>
            <View style={styles.logoWrap}>
              <BrandLogo size={38} emblem round />
            </View>
            <Text style={styles.aboutBrand}>FarmsKing</Text>
            <Text style={styles.aboutTagline}>Smart Agriculture &amp; Crop Advisory Platform</Text>
            <View style={styles.versionPill}>
              <Ionicons name="sparkles-outline" size={12} color="#bbf7d0" />
              <Text style={styles.versionPillText}>
                App Version {appVersion}
                {buildCode ? ` (Build ${buildCode})` : ''}
                {runtimeVer && Platform.OS !== 'web' ? ` · RT ${runtimeVer}` : ''}
              </Text>
            </View>
          </LinearGradient>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollBody}
          >
            <View style={[styles.infoBox, { backgroundColor: cardBg, borderColor: borderCol }]}>
              <Text style={[styles.sectionTitle, { color: textMain }]}>About FarmsKing</Text>
              <Text style={[styles.infoBody, { color: textSub }]}>
                FarmsKing helps farmers, home gardeners, certified crop doctors, and verified
                agri-input sellers work together in one reliable platform for smarter crop care,
                accurate farm accounting, live market rates, and timely advisory.
              </Text>
            </View>

            <View style={[styles.infoBox, { backgroundColor: cardBg, borderColor: borderCol }]}>
              <Text style={[styles.sectionTitle, { color: textMain }]}>Key Capabilities</Text>
              <View style={{ gap: 8, marginTop: 4 }}>
                {features.map((item) => (
                  <View key={item.text} style={styles.featureRow}>
                    <Ionicons name={item.icon} size={16} color="#16a34a" />
                    <Text style={[styles.featureText, { color: textSub }]}>{item.text}</Text>
                  </View>
                ))}
              </View>
            </View>

            <View style={styles.badgesRow}>
              <View style={[styles.badgeChip, { backgroundColor: '#ecfdf5', borderColor: '#bbf7d0' }]}>
                <Ionicons name="shield-checkmark" size={13} color="#15803d" />
                <Text style={styles.badgeText}>ISO 9001 Aligned</Text>
              </View>
              <View style={[styles.badgeChip, { backgroundColor: '#eff6ff', borderColor: '#bfdbfe' }]}>
                <Ionicons name="lock-closed" size={13} color="#1d4ed8" />
                <Text style={[styles.badgeText, { color: '#1d4ed8' }]}>ISO 27001 Aligned</Text>
              </View>
            </View>

            <View style={[styles.infoBox, { backgroundColor: cardBg, borderColor: borderCol }]}>
              <Text style={[styles.sectionTitle, { color: textMain }]}>Company Information</Text>
              <Text style={[styles.companyName, { color: textMain }]}>{COMPANY_LEGAL.name}</Text>
              <Text style={[styles.infoBody, { color: textSub }]}>{COMPANY_LEGAL.address}</Text>
              <Text style={[styles.legalMeta, { color: textSub }]}>
                CIN: {COMPANY_LEGAL.cin} · PAN: {COMPANY_LEGAL.pan} · TAN: {COMPANY_LEGAL.tan}
              </Text>
            </View>

            <View style={styles.legalLinksRow}>
              <TouchableOpacity
                style={[styles.linkPill, { backgroundColor: cardBg, borderColor: borderCol }]}
                activeOpacity={0.75}
                onPress={() => {
                  onClose();
                  router.push('/privacy-policy' as any);
                }}
              >
                <Text style={[styles.linkPillText, { color: textMain }]}>Privacy Policy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.linkPill, { backgroundColor: cardBg, borderColor: borderCol }]}
                activeOpacity={0.75}
                onPress={() => {
                  onClose();
                  router.push('/terms' as any);
                }}
              >
                <Text style={[styles.linkPillText, { color: textMain }]}>Terms of Service</Text>
              </TouchableOpacity>
            </View>

            <Text style={[styles.copyrightText, { color: textSub }]}>
              © 2026 {COMPANY_LEGAL.name}. All rights reserved.
            </Text>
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
  heroBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 16,
  },
  heroTitle: {
    fontSize: 19,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
  heroSubtitle: {
    fontSize: 12,
    fontFamily: FONT.medium,
    color: 'rgba(255,255,255,0.88)',
    marginTop: 2,
  },
  closeIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollBody: {
    padding: 16,
    gap: 10,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 54,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  actionLabel: {
    fontSize: 11,
    fontFamily: FONT.medium,
  },
  actionValue: {
    fontSize: 14,
    fontFamily: FONT.bold,
    marginTop: 1,
  },
  infoBox: {
    padding: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    gap: 4,
  },
  sectionTitle: {
    fontSize: 13,
    fontFamily: FONT.extraBold,
  },
  companyName: {
    fontSize: 12,
    fontFamily: FONT.bold,
    marginTop: 2,
  },
  infoBody: {
    fontSize: 12,
    fontFamily: FONT.medium,
    lineHeight: 18,
  },
  legalMeta: {
    fontSize: 10.5,
    fontFamily: FONT.semiBold,
    marginTop: 4,
    lineHeight: 16,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 46,
    borderRadius: RADIUS.md,
    backgroundColor: '#15803d',
    marginTop: 4,
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 13.5,
    fontFamily: FONT.extraBold,
  },
  aboutHero: {
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: 22,
    paddingBottom: 18,
    position: 'relative',
  },
  aboutCloseAbs: {
    position: 'absolute',
    top: 12,
    right: 12,
  },
  logoWrap: {
    marginBottom: 8,
    padding: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  aboutBrand: {
    fontSize: 22,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
    letterSpacing: -0.2,
  },
  aboutTagline: {
    fontSize: 12,
    fontFamily: FONT.medium,
    color: 'rgba(255,255,255,0.88)',
    marginTop: 2,
    textAlign: 'center',
  },
  versionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(187,247,208,0.45)',
  },
  versionPillText: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
    color: '#dcfce7',
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  featureText: {
    flex: 1,
    minWidth: 0,
    fontSize: 12,
    fontFamily: FONT.medium,
    lineHeight: 17,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  badgeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  badgeText: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#15803d',
  },
  legalLinksRow: {
    flexDirection: 'row',
    gap: 8,
  },
  linkPill: {
    flex: 1,
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  linkPillText: {
    fontSize: 12.5,
    fontFamily: FONT.bold,
  },
  copyrightText: {
    fontSize: 11,
    fontFamily: FONT.medium,
    textAlign: 'center',
    marginTop: 2,
    marginBottom: 4,
  },
});
