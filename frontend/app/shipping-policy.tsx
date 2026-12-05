import React, { useEffect, useState } from 'react';
import {
  Platform,
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  useWindowDimensions,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack, useRouter } from 'expo-router';
import { FONT } from '@/constants/theme';
import PublicHeader from '@/components/PublicHeader';
import { usePullToRefresh } from '@/src/hooks/usePullToRefresh';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function ShippingPolicyScreen() {
  const { refreshing, onRefresh } = usePullToRefresh();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isMobile = width <= 768;
  const [themeMode, setThemeMode] = useState<'day' | 'night'>('day');

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      const savedTheme = localStorage.getItem('farmsking_theme_mode');
      if (savedTheme === 'night' || savedTheme === 'day') {
        setThemeMode(savedTheme);
      }
    }
  }, []);

  const toggleTheme = (mode: 'day' | 'night') => {
    setThemeMode(mode);
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      localStorage.setItem('farmsking_theme_mode', mode);
    }
  };

  const isDay = themeMode === 'day';

  return (
    <View style={[styles.root, isDay ? styles.rootDay : styles.rootNight]}>
      <Stack.Screen options={{ headerShown: false, title: 'Shipping & Delivery Policy • FarmsKing' }} />
      <PublicHeader themeMode={themeMode} onThemeToggle={toggleTheme} />

      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
      <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={[styles.scrollContent, isMobile && styles.scrollContentMobile]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.container}>
          <TouchableOpacity style={styles.backRow} onPress={() => router.back()} activeOpacity={0.75}>
            <Ionicons name="arrow-back" size={16} color={isDay ? '#059669' : '#34d399'} />
            <Text style={[styles.backText, isDay ? styles.backTextDay : styles.backTextNight]}>
              Back to FarmsKing
            </Text>
          </TouchableOpacity>

          <View style={[styles.heroCard, isDay ? styles.heroCardDay : styles.heroCardNight]}>
            <View style={styles.badgeRow}>
              <View style={[styles.govBadge, isDay ? styles.govBadgeDay : styles.govBadgeNight]}>
                <Ionicons name="cube-outline" size={14} color={isDay ? '#059669' : '#00ff87'} />
                <Text style={[styles.govBadgeText, isDay ? styles.govBadgeTextDay : styles.govBadgeTextNight]}>
                  PAN-INDIA AGRI LOGISTICS PROTOCOL
                </Text>
              </View>
            </View>
            <Text style={[styles.heroTitle, isDay ? styles.heroTitleDay : styles.heroTitleNight]}>
              Shipping & Delivery Policy
            </Text>
            <Text style={[styles.heroSubtitle, isDay ? styles.heroSubtitleDay : styles.heroSubtitleNight]}>
              Dispatch SLAs, Courier Partners, Delivery Windows & Packaging Standards for Certified Agri Inputs
            </Text>
            <Text style={[styles.effectiveDate, isDay ? styles.effectiveDateDay : styles.effectiveDateNight]}>
              FARMSKING TECHNOLOGIES PRIVATE LIMITED • CIN: U62013PB2026PTC070389 • PAN: AAHCF3566C • Pan-India Fulfillment
            </Text>
          </View>

          <View style={[styles.sectionCard, isDay ? styles.sectionCardDay : styles.sectionCardNight]}>
            <Text style={[styles.cardTitle, isDay ? styles.cardTitleDay : styles.cardTitleNight]}>
              1. Order Processing & Dispatch Window
            </Text>
            <Text style={[styles.bodyText, isDay ? styles.bodyTextDay : styles.bodyTextNight]}>
              • Orders are processed only after payment/order verification and seller confirmation during regular working days (Monday to Saturday, excluding public holidays).{'\n'}
              • Dispatch timelines are indicative and may vary depending on inventory readiness, seller location, and operational conditions.
            </Text>
          </View>

          <View style={[styles.sectionCard, isDay ? styles.sectionCardDay : styles.sectionCardNight]}>
            <Text style={[styles.cardTitle, isDay ? styles.cardTitleDay : styles.cardTitleNight]}>
              2. Estimated Delivery & Logistics Partners
            </Text>
            <Text style={[styles.bodyText, isDay ? styles.bodyTextDay : styles.bodyTextNight]}>
              • Deliveries are fulfilled through independent third-party courier and transport partners. Typical delivery windows are <Text style={{ fontFamily: FONT.bold }}>3 to 8 business days</Text> (or longer for remote/rural PIN codes).{'\n'}
              • All delivery dates are approximate estimates; FarmsKing is not liable for transit delays caused by courier operations, weather, regional restrictions, or force majeure events.
            </Text>
          </View>

          <View style={[styles.sectionCard, isDay ? styles.sectionCardDay : styles.sectionCardNight]}>
            <Text style={[styles.cardTitle, isDay ? styles.cardTitleDay : styles.cardTitleNight]}>
              3. Shipping Charges & Serviceability
            </Text>
            <Text style={[styles.bodyText, isDay ? styles.bodyTextDay : styles.bodyTextNight]}>
              • Applicable shipping, handling, or weight-based fees (if any) are shown at checkout prior to order confirmation.{'\n'}
              • Bulk, heavy, liquid, or specialized agricultural items may require prepaid checkout and remain subject to courier serviceability.
            </Text>
          </View>

          <View style={[styles.sectionCard, isDay ? styles.sectionCardDay : styles.sectionCardNight]}>
            <Text style={[styles.cardTitle, isDay ? styles.cardTitleDay : styles.cardTitleNight]}>
              4. Address Accuracy, RTO & Claim Verification
            </Text>
            <Text style={[styles.bodyText, isDay ? styles.bodyTextDay : styles.bodyTextNight]}>
              • Customers must ensure accurate address, PIN code, and reachable phone details. Orders returned due to incorrect details, unavailability, or refusal (RTO) may incur forward/return shipping deductions.{'\n'}
              • Any transit damage or discrepancy must be reported within 24 hours of delivery with a continuous, unedited unboxing video. All claims remain subject to verification and company discretion.
            </Text>
          </View>

          <View style={[styles.sectionCard, isDay ? styles.sectionCardDay : styles.sectionCardNight]}>
            <Text style={[styles.cardTitle, isDay ? styles.cardTitleDay : styles.cardTitleNight]}>
              5. Logistics Support & Registered Fulfillment Desk
            </Text>
            <Text style={[styles.bodyText, isDay ? styles.bodyTextDay : styles.bodyTextNight]}>
              Entity: FARMSKING TECHNOLOGIES PRIVATE LIMITED (CIN: U62013PB2026PTC070389, PAN: AAHCF3566C){'\n'}
              Registered Office: C/o BALDEV SINGH, VILLAGE BOOH, Kapurthala, Kapurthala - 144601, Punjab, India{'\n'}
              Operational HQ: Main Market, Makhu, Tehsil Zira, Ferozepur, Punjab - 142044{'\n'}
              Support Email: farmskingindia@gmail.com • Logistics Helpline: +91 95776-22000 (Mon–Sat, 10 AM – 6 PM IST)
            </Text>
          </View>

          <TouchableOpacity style={styles.homeBtn} onPress={() => router.push('/')} activeOpacity={0.85}>
            <LinearGradient
              colors={isDay ? ['#059669', '#047857'] : ['#10b981', '#059669']}
              style={styles.homeBtnInner}
            >
              <Ionicons name="home" size={17} color="#ffffff" />
              <Text style={styles.homeBtnText}>Return to FarmsKing Homepage</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  rootDay: { backgroundColor: '#f8fafc' },
  rootNight: { backgroundColor: '#040a17' },
  scrollContent: { paddingTop: 84, paddingBottom: 60 },
  scrollContentMobile: { paddingTop: 68, paddingBottom: 80 },
  container: { width: '92%', maxWidth: 960, alignSelf: 'center', gap: 18 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  backText: { fontSize: 13, fontFamily: FONT.bold },
  backTextDay: { color: '#059669' },
  backTextNight: { color: '#34d399' },
  heroCard: { borderRadius: 20, padding: 24, borderWidth: 1, gap: 10 },
  heroCardDay: { backgroundColor: '#ffffff', borderColor: '#e2e8f0' },
  heroCardNight: { backgroundColor: '#0c1322', borderColor: 'rgba(16,185,129,0.22)' },
  badgeRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  govBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  govBadgeDay: { backgroundColor: '#ecfdf5' },
  govBadgeNight: { backgroundColor: 'rgba(16,185,129,0.14)' },
  govBadgeText: { fontSize: 10, fontFamily: FONT.extraBold, letterSpacing: 0.6 },
  govBadgeTextDay: { color: '#047857' },
  govBadgeTextNight: { color: '#34d399' },
  heroTitle: { fontSize: 26, fontFamily: FONT.extraBold },
  heroTitleDay: { color: '#0f172a' },
  heroTitleNight: { color: '#f8fafc' },
  heroSubtitle: { fontSize: 14, fontFamily: FONT.medium },
  heroSubtitleDay: { color: '#475569' },
  heroSubtitleNight: { color: '#94a3b8' },
  effectiveDate: { fontSize: 11.5, fontFamily: FONT.bold },
  effectiveDateDay: { color: '#059669' },
  effectiveDateNight: { color: '#10b981' },
  sectionCard: { borderRadius: 16, padding: 20, borderWidth: 1, gap: 8 },
  sectionCardDay: { backgroundColor: '#ffffff', borderColor: '#e2e8f0' },
  sectionCardNight: { backgroundColor: '#0f172a', borderColor: 'rgba(255,255,255,0.08)' },
  cardTitle: { fontSize: 16, fontFamily: FONT.extraBold },
  cardTitleDay: { color: '#0f172a' },
  cardTitleNight: { color: '#f8fafc' },
  bodyText: { fontSize: 13.5, fontFamily: FONT.regular, lineHeight: 21 },
  bodyTextDay: { color: '#334155' },
  bodyTextNight: { color: '#cbd5e1' },
  homeBtn: { borderRadius: 14, overflow: 'hidden', alignSelf: 'center', marginTop: 8 },
  homeBtnInner: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 22, paddingVertical: 13 },
  homeBtnText: { color: '#ffffff', fontSize: 14, fontFamily: FONT.extraBold },
});

