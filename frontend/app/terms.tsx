import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  useWindowDimensions,
  Platform,
 RefreshControl } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack, useRouter } from 'expo-router';
import { FONT, RADIUS, premiumShadow } from '@/constants/theme';
import PublicHeader from '@/components/PublicHeader';
import { usePullToRefresh } from '@/src/hooks/usePullToRefresh';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '@/src/store/auth-context';
import { useRole } from '@/src/store/role-context';

export default function TermsOfServiceScreen() {
  const { refreshing, onRefresh } = usePullToRefresh();
  const { user } = useAuth();
  const { role } = useRole();
  const activeRole = role || user?.role || null;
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
      const handleStorage = () => {
        const t = localStorage.getItem('farmsking_theme_mode');
        if (t === 'night' || t === 'day') setThemeMode(t);
      };
      window.addEventListener('storage', handleStorage);
      return () => window.removeEventListener('storage', handleStorage);
    }
  }, []);

  const toggleTheme = (mode: 'day' | 'night') => {
    setThemeMode(mode);
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      localStorage.setItem('farmsking_theme_mode', mode);
      window.dispatchEvent(new Event('storage'));
    }
  };

  const isDay = themeMode === 'day';

  return (
    <View style={[styles.root, isDay ? styles.rootDay : styles.rootNight]}>
      <Stack.Screen options={{ headerShown: false, title: 'Terms of Service • FarmsKing' }} />

      {/* Public Header only for logged-out visitors; logged-in users see an in-app Back button */}
      {!user && <PublicHeader themeMode={themeMode} onThemeToggle={toggleTheme} />}

      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
      <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={[styles.scrollContent, isMobile && styles.scrollContentMobile]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.container}>
          {/* Top Breadcrumb */}
          <TouchableOpacity
            style={styles.backRow}
            onPress={() => router.back()}
            activeOpacity={0.75}
          >
            <Ionicons name="arrow-back" size={16} color={isDay ? '#059669' : '#34d399'} />
            <Text style={[styles.backText, isDay ? styles.backTextDay : styles.backTextNight]}>
              Back to FarmsKing
            </Text>
          </TouchableOpacity>

          {/* Hero Banner */}
          <View style={[styles.heroCard, isDay ? styles.heroCardDay : styles.heroCardNight]}>
            <View style={styles.badgeRow}>
              <View style={[styles.govBadge, isDay ? styles.govBadgeDay : styles.govBadgeNight]}>
                <Ionicons name="shield-checkmark" size={14} color={isDay ? '#059669' : '#00ff87'} />
                <Text style={[styles.govBadgeText, isDay ? styles.govBadgeTextDay : styles.govBadgeTextNight]}>
                  COMPANIES ACT 2013 & IT ACT 2000 COMPLIANT
                </Text>
              </View>
              <View style={[styles.statuteBadge, isDay ? styles.statuteBadgeDay : styles.statuteBadgeNight]}>
                <Text style={[styles.statuteBadgeText, isDay ? styles.statuteBadgeTextDay : styles.statuteBadgeTextNight]}>
                  LEGAL FRAMEWORK
                </Text>
              </View>
            </View>

            <Text style={[styles.heroTitle, isDay ? styles.heroTitleDay : styles.heroTitleNight]}>
              FarmsKing Terms of Service
            </Text>
            <Text style={[styles.heroSubtitle, isDay ? styles.heroSubtitleDay : styles.heroSubtitleNight]}>
              Official Legal Agreement for Cultivators, Agronomists, Store Vendors, and Platform Members
            </Text>
            <Text style={[styles.effectiveDate, isDay ? styles.effectiveDateDay : styles.effectiveDateNight]}>
              Last Updated: December 2026 • FARMSKING TECHNOLOGIES PRIVATE LIMITED • CIN: U62013PB2026PTC070389 • PAN: AAHCF3566C • TAN: AMRF11527F
            </Text>
          </View>

          {!!user && activeRole && (
            <View style={[styles.sectionCard, isDay ? styles.sectionCardDay : styles.sectionCardNight]}>
              <View style={styles.cardHeaderRow}>
                <View style={[styles.iconCircle, { backgroundColor: isDay ? 'rgba(34,197,94,0.12)' : 'rgba(34,197,94,0.2)' }]}>
                  <Ionicons name="person-circle-outline" size={18} color={isDay ? '#15803d' : '#4ade80'} />
                </View>
                <Text style={[styles.cardTitle, isDay ? styles.cardTitleDay : styles.cardTitleNight]}>
                  Active Role Scope: {activeRole.replace('_', ' ')}
                </Text>
              </View>
              <Text style={[styles.bodyText, isDay ? styles.bodyTextDay : styles.bodyTextNight]}>
                {activeRole === 'GARDENER'
                  ? 'As a Gardener, these Terms govern your home garden & planting records, 5-day deletion vs finish history rules, growth photo uploads, shareable plant galleries (earning 0.01 wallet point per unique open, redeemable from 1 point = ₹1), AI Plant Doctor leaf scans, and Gardener Subscription Plans.'
                  : activeRole === 'GARDEN_ADVISOR'
                    ? 'As a Garden Consultant, these Terms govern your horticultural advisory scope, custom 30-day care schedules, dosage guidance, and Store coupon recommendations.'
                    : activeRole === 'FARMER'
                      ? 'As a Farmer, these Terms govern your farm & crop records, digital Bahi-Khata & Arhtiya ledger, farm labour attendance & wage entries, sale bills with your Farmer UPI ID QR code, satellite telemetry, GPS-based weather alerts, and Crop Care advisory subscriptions.'
                      : activeRole === 'LABOUR'
                        ? 'As a Worker, these Terms govern your view-only work & wage ledger recorded by your linked farmer(s), entry & balance notifications, and Store access.'
                        : activeRole === 'SELLER'
                          ? 'As a Store Partner, these Terms govern your product listings, pricing accuracy, GST invoicing, and order fulfillment.'
                          : 'These Terms govern your FarmsKing platform access, marketplace orders, and account usage.'}
              </Text>
            </View>
          )}

          {/* Section 1: Entity & Acceptance */}
          <View style={[styles.sectionCard, isDay ? styles.sectionCardDay : styles.sectionCardNight]}>
            <View style={styles.cardHeaderRow}>
              <View style={[styles.iconCircle, { backgroundColor: isDay ? 'rgba(5,150,105,0.1)' : 'rgba(52,211,153,0.15)' }]}>
                <Ionicons name="business-outline" size={18} color={isDay ? '#059669' : '#34d399'} />
              </View>
              <Text style={[styles.cardTitle, isDay ? styles.cardTitleDay : styles.cardTitleNight]}>
                1. Corporate Identity & Acceptance
              </Text>
            </View>
            <Text style={[styles.bodyText, isDay ? styles.bodyTextDay : styles.bodyTextNight]}>
              These Terms of Service ("Terms") govern your access to and use of the FarmsKing digital platform, mobile applications, APMC mandi price telemetry, AI Crop Doctor tools, and e-commerce services operated by <Text style={{ fontFamily: FONT.bold, color: isDay ? '#059669' : '#34d399' }}>FARMSKING TECHNOLOGIES PRIVATE LIMITED</Text> (incorporated under the Companies Act, 2013, Ministry of Corporate Affairs, Government of India).
            </Text>
            <Text style={[styles.bodyText, isDay ? styles.bodyTextDay : styles.bodyTextNight]}>
              By downloading, registering, browsing, or placing orders on farmsking.in or associated mobile apps, you enter into a legally binding contract in accordance with the Information Technology Act, 2000 and applicable digital commerce regulations.
            </Text>
          </View>

          {/* Section 2: APMC Mandi Telemetry */}
          <View style={[styles.sectionCard, isDay ? styles.sectionCardDay : styles.sectionCardNight]}>
            <View style={styles.cardHeaderRow}>
              <View style={[styles.iconCircle, { backgroundColor: isDay ? 'rgba(2,132,199,0.1)' : 'rgba(56,189,248,0.15)' }]}>
                <Ionicons name="trending-up" size={18} color={isDay ? '#0284c7' : '#38bdf8'} />
              </View>
              <Text style={[styles.cardTitle, isDay ? styles.cardTitleDay : styles.cardTitleNight]}>
                2. Mandi Price Telemetry & Market Intelligence
              </Text>
            </View>
            <Text style={[styles.bodyText, isDay ? styles.bodyTextDay : styles.bodyTextNight]}>
              FarmsKing aggregates agricultural commodity price data, historical trends, and market arrival insights from regulated Agricultural Produce Market Committees (APMCs) across Punjab, Haryana, Rajasthan, and throughout India.
            </Text>
            <View style={styles.bulletList}>
              <View style={styles.bulletItem}>
                <Text style={[styles.bulletDot, isDay ? styles.bulletDotDay : styles.bulletDotNight]}>•</Text>
                <Text style={[styles.bulletText, isDay ? styles.bulletTextDay : styles.bulletTextNight]}>
                  <Text style={{ fontFamily: FONT.bold }}>Advisory Nature: </Text>
                  Rates displayed represent recent verified mandi transactions and platform records. Physical trade settlements follow respective State APMC Acts.
                </Text>
              </View>
              <View style={styles.bulletItem}>
                <Text style={[styles.bulletDot, isDay ? styles.bulletDotDay : styles.bulletDotNight]}>•</Text>
                <Text style={[styles.bulletText, isDay ? styles.bulletTextDay : styles.bulletTextNight]}>
                  <Text style={{ fontFamily: FONT.bold }}>No Unregulated Speculation: </Text>
                  FarmsKing operates exclusively for physical trade discovery and transparent farmer connectivity without speculative commodity pooling.
                </Text>
              </View>
            </View>
          </View>

          {/* Section 3: AI Crop Doctor & Agronomy Advice */}
          <View style={[styles.sectionCard, isDay ? styles.sectionCardDay : styles.sectionCardNight]}>
            <View style={styles.cardHeaderRow}>
              <View style={[styles.iconCircle, { backgroundColor: isDay ? 'rgba(217,119,6,0.1)' : 'rgba(251,191,36,0.15)' }]}>
                <Ionicons name="medkit-outline" size={18} color={isDay ? '#d97706' : '#fbbf24'} />
              </View>
              <Text style={[styles.cardTitle, isDay ? styles.cardTitleDay : styles.cardTitleNight]}>
                3. AI Crop Doctor & Agronomic Advisory
              </Text>
            </View>
            <Text style={[styles.bodyText, isDay ? styles.bodyTextDay : styles.bodyTextNight]}>
              Our AI image diagnostics and FarmsKing Certified agronomist consultations provide scientific recommendations benchmarked against Indian Council of Agricultural Research (ICAR) protocols and State Agricultural University standards.
            </Text>
            <Text style={[styles.bodyText, isDay ? styles.bodyTextDay : styles.bodyTextNight]}>
              Because soil micro-climates, water salinity, and application timing vary per farm, cultivators must follow manufacturer label instructions and adhere strictly to statutory pre-harvest intervals (PHI).
            </Text>
          </View>

          {/* Section 4: Agri Store Marketplace */}
          <View style={[styles.sectionCard, isDay ? styles.sectionCardDay : styles.sectionCardNight]}>
            <View style={styles.cardHeaderRow}>
              <View style={[styles.iconCircle, { backgroundColor: isDay ? 'rgba(16,185,129,0.1)' : 'rgba(52,211,153,0.15)' }]}>
                <Ionicons name="storefront-outline" size={18} color={isDay ? '#059669' : '#34d399'} />
              </View>
              <Text style={[styles.cardTitle, isDay ? styles.cardTitleDay : styles.cardTitleNight]}>
                4. Agri Store, Marketplace & Product Compliance
              </Text>
            </View>
            <Text style={[styles.bodyText, isDay ? styles.bodyTextDay : styles.bodyTextNight]}>
              All hybrid seeds, bio-fertilizers, soluble nutrients, live nursery saplings, and organic inputs on FarmsKing Agri Store adhere to the Seeds Act (1966), Fertilizer Control Order (1985), and Insecticides Act (1968).
            </Text>
            <View style={styles.bulletList}>
              <View style={styles.bulletItem}>
                <Text style={[styles.bulletDot, isDay ? styles.bulletDotDay : styles.bulletDotNight]}>•</Text>
                <Text style={[styles.bulletText, isDay ? styles.bulletTextDay : styles.bulletTextNight]}>
                  <Text style={{ fontFamily: FONT.bold }}>Section 79 IT Act Intermediary Marketplace Disclaimer: </Text>
                  Verified third-party Vendors/Farmers act as Merchant of Record for their products, carry sole responsibility for statutory FSSAI / Seed / Insecticide / Fertilizer licenses, and issue GST Tax Invoices or Farm Bills of Supply.
                </Text>
              </View>
              <View style={styles.bulletItem}>
                <Text style={[styles.bulletDot, isDay ? styles.bulletDotDay : styles.bulletDotNight]}>•</Text>
                <Text style={[styles.bulletText, isDay ? styles.bulletTextDay : styles.bulletTextNight]}>
                  <Text style={{ fontFamily: FONT.bold }}>Payments, GST TCS & Income Tax TDS Disclosure: </Text>
                  Payments are processed via RBI-authorized gateways (Cashfree, Razorpay, PhonePe, UPI). For registered vendors, Partners, Agents, and Advisors, FarmsKing collects 0.5% CGST Section 52 TCS (where GSTIN applies) and deducts statutory Income Tax TDS (Section 194-O @ 0.1%, Section 194H @ 2%, Section 194J @ 10%; higher 5%/20% Sec 206AA rate if valid PAN is missing).
                </Text>
              </View>
              <View style={styles.bulletItem}>
                <Text style={[styles.bulletDot, isDay ? styles.bulletDotDay : styles.bulletDotNight]}>•</Text>
                <Text style={[styles.bulletText, isDay ? styles.bulletTextDay : styles.bulletTextNight]}>
                  <Text style={{ fontFamily: FONT.bold }}>Authentic Branded Inputs: </Text>
                  All vendors undergo upfront PAN, Bank/IFSC, Aadhaar, and license KYC prior to activation. Original inputs are manufacturer-sealed and shipped with digital invoices.
                </Text>
              </View>
            </View>
          </View>

          {/* Section 5: Data Privacy, DPDP Act 2023 & Play Store Data Safety */}
          <View style={[styles.sectionCard, isDay ? styles.sectionCardDay : styles.sectionCardNight]}>
            <View style={styles.cardHeaderRow}>
              <View style={[styles.iconCircle, { backgroundColor: isDay ? 'rgba(99,102,241,0.1)' : 'rgba(129,140,248,0.15)' }]}>
                <Ionicons name="lock-closed-outline" size={18} color={isDay ? '#4f46e5' : '#818cf8'} />
              </View>
              <Text style={[styles.cardTitle, isDay ? styles.cardTitleDay : styles.cardTitleNight]}>
                5. Data Protection (DPDP Act 2023) &amp; Play Store Safety
              </Text>
            </View>
            <Text style={[styles.bodyText, isDay ? styles.bodyTextDay : styles.bodyTextNight]}>
              Under the Digital Personal Data Protection Act (DPDPA), 2023 and IT (Reasonable Security Practices and Procedures and Sensitive Personal Data or Information) Rules, 2011, your personal credentials, farm GPS boundaries, financial ledgers, and transaction records remain strictly confidential. We never sell or monetize cultivator data to third-party data brokers.
            </Text>
            <View style={styles.bulletList}>
              <View style={styles.bulletItem}>
                <Text style={[styles.bulletDot, isDay ? styles.bulletDotDay : styles.bulletDotNight]}>•</Text>
                <Text style={[styles.bulletText, isDay ? styles.bulletTextDay : styles.bulletTextNight]}>
                  <Text style={{ fontFamily: FONT.bold }}>Consent-Based Permissions: </Text>
                  Camera, GPS Location, Microphone, Photo Library, and System Push Notifications are strictly optional and used only for their disclosed agricultural, advisory, order, and alert features. You may revoke any permission anytime from device settings.
                </Text>
              </View>
              <View style={styles.bulletItem}>
                <Text style={[styles.bulletDot, isDay ? styles.bulletDotDay : styles.bulletDotNight]}>•</Text>
                <Text style={[styles.bulletText, isDay ? styles.bulletTextDay : styles.bulletTextNight]}>
                  <Text style={{ fontFamily: FONT.bold }}>Right to Account &amp; Data Deletion: </Text>
                  In compliance with Google Play Data Safety and DPDP Act 2023, you can permanently delete your account and personal data anytime from Profile Settings or our Web Deletion Portal (subject only to mandatory GST/Income Tax statutory record retention).
                </Text>
              </View>
              <View style={styles.bulletItem}>
                <Text style={[styles.bulletDot, isDay ? styles.bulletDotDay : styles.bulletDotNight]}>•</Text>
                <Text style={[styles.bulletText, isDay ? styles.bulletTextDay : styles.bulletTextNight]}>
                  <Text style={{ fontFamily: FONT.bold }}>Age Eligibility: </Text>
                  Platform accounts and commercial transactions are intended for individuals aged 18 years or older (or under verified guardian supervision) in accordance with the Indian Contract Act, 1872.
                </Text>
              </View>
            </View>
          </View>

          {/* Section 6: Farmer Software Subscription Plans, Prorated Upgrades & 24-Hour Policy */}
          <View style={[styles.sectionCard, isDay ? styles.sectionCardDay : styles.sectionCardNight]}>
            <View style={styles.cardHeaderRow}>
              <View style={[styles.iconCircle, { backgroundColor: isDay ? 'rgba(16,185,129,0.1)' : 'rgba(52,211,153,0.15)' }]}>
                <Ionicons name="ribbon-outline" size={18} color={isDay ? '#16a34a' : '#34d399'} />
              </View>
              <Text style={[styles.cardTitle, isDay ? styles.cardTitleDay : styles.cardTitleNight]}>
                6. Platform Usage Subscription Plans &amp; Wallet Points Governance
              </Text>
            </View>
            <Text style={[styles.bodyText, isDay ? styles.bodyTextDay : styles.bodyTextNight]}>
              FarmsKing offers two distinct plan models: (1) <Text style={{ fontFamily: FONT.bold }}>Farmer Plan (Farm Records &amp; Account Management)</Text> for crop cultivation logs, acreage tracking, yield estimates, daily expenditure, digital Bahi-Khata bookkeeping, Arhtiya interest calculations, and mandi conversion records; and (2) <Text style={{ fontFamily: FONT.bold }}>Crop Care Plan (Doctor &amp; Advisor Consultation)</Text> where FarmsKing Certified Crop Doctors and Farm/Garden Advisors provide paid consultation, spray schedules, disease diagnosis, and treatment recommendations throughout the crop cycle:
            </Text>
            <View style={styles.bulletList}>
              <View style={styles.bulletItem}>
                <Text style={[styles.bulletDot, isDay ? styles.bulletDotDay : styles.bulletDotNight]}>•</Text>
                <Text style={[styles.bulletText, isDay ? styles.bulletTextDay : styles.bulletTextNight]}>
                  <Text style={{ fontFamily: FONT.bold }}>No Downgrades during Active Validity: </Text>
                  Users on higher tiers cannot downgrade to lower tiers while active.
                </Text>
              </View>
              <View style={styles.bulletItem}>
                <Text style={[styles.bulletDot, isDay ? styles.bulletDotDay : styles.bulletDotNight]}>•</Text>
                <Text style={[styles.bulletText, isDay ? styles.bulletTextDay : styles.bulletTextNight]}>
                  <Text style={{ fontFamily: FONT.bold }}>Prorated Upgrade Credit: </Text>
                  Unused active days are calculated from the actual price paid and deducted from higher plan upgrades.
                </Text>
              </View>
              <View style={styles.bulletItem}>
                <Text style={[styles.bulletDot, isDay ? styles.bulletDotDay : styles.bulletDotNight]}>•</Text>
                <Text style={[styles.bulletText, isDay ? styles.bulletTextDay : styles.bulletTextNight]}>
                  <Text style={{ fontFamily: FONT.bold }}>24-Hour Cancellation &amp; Wallet Points Credit: </Text>
                  Subscriptions activated by mistake can be cancelled within 24 hours. 100% of the paid fee is credited back to the user's FarmsKing Wallet as Points (1 Point = ₹1 INR). No cash or bank transfers are permitted.
                </Text>
              </View>
              <View style={styles.bulletItem}>
                <Text style={[styles.bulletDot, isDay ? styles.bulletDotDay : styles.bulletDotNight]}>•</Text>
                <Text style={[styles.bulletText, isDay ? styles.bulletTextDay : styles.bulletTextNight]}>
                  <Text style={{ fontFamily: FONT.bold }}>24-Hour Commission Hold: </Text>
                  Partner, doctor, and agent commissions from subscriptions remain on a 24-hour verification hold before final wallet settlement.
                </Text>
              </View>
              <View style={styles.bulletItem}>
                <Text style={[styles.bulletDot, isDay ? styles.bulletDotDay : styles.bulletDotNight]}>•</Text>
                <Text style={[styles.bulletText, isDay ? styles.bulletTextDay : styles.bulletTextNight]}>
                  <Text style={{ fontFamily: FONT.bold }}>Wallet Points Rules (1 Point = ₹1): </Text>
                  Wallet balances are non-withdrawable Points (1 Point = ₹1 INR). Paid Plans (Farmer, Crop Care / Doctor, Gardener) allow up to 100% of plan value in Points (deducted upon plan activation). AgriStore orders allow up to 100 Points or 10% of order value (whichever is lower); used Points are forfeited on order cancellation, and only the actual cash/online payment transferred is eligible for refund. Unused bonus Points expire after 180 days, and shopping referral bonuses credit 7 days after order delivery once the return window clears.
                </Text>
              </View>
              <View style={styles.bulletItem}>
                <Text style={[styles.bulletDot, isDay ? styles.bulletDotDay : styles.bulletDotNight]}>•</Text>
                <Text style={[styles.bulletText, isDay ? styles.bulletTextDay : styles.bulletTextNight]}>
                  <Text style={{ fontFamily: FONT.bold }}>Zero Cash on Delivery (COD) on Software Plans: </Text>
                  COD is exclusively restricted to physical AgriStore packages and is never available for software subscriptions.
                </Text>
              </View>
            </View>
          </View>

          {/* Section 7: Grievance Desk */}
          <View style={[styles.sectionCard, isDay ? styles.sectionCardDay : styles.sectionCardNight]}>
            <View style={styles.cardHeaderRow}>
              <View style={[styles.iconCircle, { backgroundColor: isDay ? 'rgba(5,150,105,0.1)' : 'rgba(52,211,153,0.15)' }]}>
                <Ionicons name="person-outline" size={18} color={isDay ? '#059669' : '#34d399'} />
              </View>
              <Text style={[styles.cardTitle, isDay ? styles.cardTitleDay : styles.cardTitleNight]}>
                7. Statutory Grievance Redressal Desk
              </Text>
            </View>
            <Text style={[styles.bodyText, isDay ? styles.bodyTextDay : styles.bodyTextNight]}>
              In compliance with the Information Technology Rules, 2021 and Consumer Protection (E-Commerce) Rules, 2020:
            </Text>
            <View style={[styles.officerBox, isDay ? styles.officerBoxDay : styles.officerBoxNight]}>
              <Text style={[styles.officerName, isDay ? styles.officerNameDay : styles.officerNameNight]}>
                Grievance Officer: Designated Grievance Redressal Officer
              </Text>
              <Text style={[styles.officerRole, isDay ? styles.officerRoleDay : styles.officerRoleNight]}>
                FARMSKING TECHNOLOGIES PRIVATE LIMITED • CIN: U62013PB2026PTC070389 • PAN: AAHCF3566C • TAN: AMRF11527F
              </Text>
              <Text style={[styles.officerDetail, isDay ? styles.officerDetailDay : styles.officerDetailNight]}>
                Email: farmskingindia@gmail.com
              </Text>
              <Text style={[styles.officerDetail, isDay ? styles.officerDetailDay : styles.officerDetailNight]}>
                Helpline: +91 95776-22000 (Farmer Support Desk • Mon–Sat 10:00 AM – 6:00 PM IST)
              </Text>
              <Text style={[styles.officerDetail, isDay ? styles.officerDetailDay : styles.officerDetailNight]}>
                SLA Timeline: Complaints acknowledged within 24 hours and resolved within 15 days (Consumer Protection E-Commerce Rules, 2020 &amp; IT Rules, 2021).
              </Text>
              <Text style={[styles.officerDetail, isDay ? styles.officerDetailDay : styles.officerDetailNight]}>
                Registered Office: C/o BALDEV SINGH, VILLAGE BOOH, Kapurthala, Kapurthala, Kapurthala - 144601, Punjab • Corporate HQ: Main Market, Makhu, District Ferozepur, Punjab - 142044 • Jurisdiction: Courts of Punjab, India
              </Text>
            </View>
          </View>

          {/* Section 8: Limitation of Liability, Indemnity & Arbitration */}
          <View style={[styles.sectionCard, isDay ? styles.sectionCardDay : styles.sectionCardNight]}>
            <View style={styles.cardHeaderRow}>
              <View style={[styles.iconCircle, { backgroundColor: isDay ? 'rgba(239,68,68,0.1)' : 'rgba(248,113,113,0.15)' }]}>
                <Ionicons name="shield-half-outline" size={18} color={isDay ? '#dc2626' : '#f87171'} />
              </View>
              <Text style={[styles.cardTitle, isDay ? styles.cardTitleDay : styles.cardTitleNight]}>
                8. Limitation of Liability, Indemnity &amp; Arbitration
              </Text>
            </View>
            <View style={styles.bulletList}>
              <View style={styles.bulletItem}>
                <Text style={[styles.bulletDot, isDay ? styles.bulletDotDay : styles.bulletDotNight]}>•</Text>
                <Text style={[styles.bulletText, isDay ? styles.bulletTextDay : styles.bulletTextNight]}>
                  <Text style={{ fontFamily: FONT.bold }}>Liability Cap: </Text>
                  To the maximum extent permitted by Indian law, FARMSKING TECHNOLOGIES PRIVATE LIMITED shall not be liable for any indirect, incidental, crop-yield, or market-price losses. Our total aggregate liability for any claim is strictly capped at the platform fees paid by you in the preceding 3 months.
                </Text>
              </View>
              <View style={styles.bulletItem}>
                <Text style={[styles.bulletDot, isDay ? styles.bulletDotDay : styles.bulletDotNight]}>•</Text>
                <Text style={[styles.bulletText, isDay ? styles.bulletTextDay : styles.bulletTextNight]}>
                  <Text style={{ fontFamily: FONT.bold }}>User &amp; Seller Indemnity: </Text>
                  You agree to indemnify and hold harmless FarmsKing, its directors, and employees against any claims, losses, or penalties arising from user-uploaded content, third-party seller listings, inaccurate KYC/farm data, or any off-platform cash/barter deals.
                </Text>
              </View>
              <View style={styles.bulletItem}>
                <Text style={[styles.bulletDot, isDay ? styles.bulletDotDay : styles.bulletDotNight]}>•</Text>
                <Text style={[styles.bulletText, isDay ? styles.bulletTextDay : styles.bulletTextNight]}>
                  <Text style={{ fontFamily: FONT.bold }}>Arbitration &amp; Exclusive Jurisdiction: </Text>
                  These Terms are governed by the laws of India. Any unresolved dispute shall be referred to a sole arbitrator under the Arbitration and Conciliation Act, 1996, seated at Kapurthala, Punjab, and courts in Kapurthala, Punjab shall have exclusive jurisdiction.
                </Text>
              </View>
            </View>
          </View>

          {/* Bottom Back Button */}
          <View style={styles.bottomCtaRow}>
            <TouchableOpacity
              style={styles.homeBtn}
              onPress={() => router.push('/')}
              activeOpacity={0.85}
            >
              <LinearGradient
                colors={isDay ? ['#059669', '#047857'] : ['#10b981', '#059669']}
                style={styles.homeBtnInner}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                <Ionicons name="home" size={17} color="#ffffff" />
                <Text style={styles.homeBtnText}>Return to FarmsKing Homepage</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  rootDay: {
    backgroundColor: '#f8fafc',
  },
  rootNight: {
    backgroundColor: '#040a17',
  },
  scrollContent: {
    paddingTop: 84,
    paddingBottom: 60,
  },
  scrollContentMobile: {
    paddingTop: 68,
    paddingBottom: 80,
  },
  container: {
    width: '92%',
    maxWidth: 960,
    alignSelf: 'center',
    gap: 18,
  },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  backText: {
    fontSize: 13,
    fontFamily: FONT.bold,
  },
  backTextDay: {
    color: '#059669',
  },
  backTextNight: {
    color: '#34d399',
  },
  heroCard: {
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    gap: 10,
  },
  heroCardDay: {
    backgroundColor: '#ffffff',
    borderColor: '#e2e8f0',
    ...premiumShadow('rgba(0,0,0,0.06)', 'md'),
  },
  heroCardNight: {
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    borderColor: 'rgba(255, 255, 255, 0.1)',
    ...premiumShadow('rgba(0,0,0,0.4)', 'md'),
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  govBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  govBadgeDay: {
    backgroundColor: 'rgba(5,150,105,0.1)',
  },
  govBadgeNight: {
    backgroundColor: 'rgba(0,255,135,0.12)',
  },
  govBadgeText: {
    fontSize: 10.5,
    fontFamily: FONT.extraBold,
    letterSpacing: 0.6,
  },
  govBadgeTextDay: {
    color: '#059669',
  },
  govBadgeTextNight: {
    color: '#34d399',
  },
  statuteBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: RADIUS.pill,
  },
  statuteBadgeDay: {
    backgroundColor: '#f1f5f9',
  },
  statuteBadgeNight: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  statuteBadgeText: {
    fontSize: 9.5,
    fontFamily: FONT.bold,
  },
  statuteBadgeTextDay: {
    color: '#64748b',
  },
  statuteBadgeTextNight: {
    color: '#94a3b8',
  },
  heroTitle: {
    fontSize: 24,
    fontFamily: FONT.extraBold,
    lineHeight: 30,
  },
  heroTitleDay: {
    color: '#0f172a',
  },
  heroTitleNight: {
    color: '#ffffff',
  },
  heroSubtitle: {
    fontSize: 13,
    fontFamily: FONT.medium,
    lineHeight: 19,
  },
  heroSubtitleDay: {
    color: '#475569',
  },
  heroSubtitleNight: {
    color: '#94a3b8',
  },
  effectiveDate: {
    fontSize: 11.5,
    fontFamily: FONT.semiBold,
  },
  effectiveDateDay: {
    color: '#059669',
  },
  effectiveDateNight: {
    color: '#6ee7b7',
  },
  sectionCard: {
    borderRadius: 18,
    padding: 22,
    borderWidth: 1,
    gap: 12,
  },
  sectionCardDay: {
    backgroundColor: '#ffffff',
    borderColor: '#e2e8f0',
    ...premiumShadow('rgba(0,0,0,0.04)', 'sm'),
  },
  sectionCardNight: {
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    borderColor: 'rgba(255, 255, 255, 0.08)',
    ...premiumShadow('rgba(0,0,0,0.3)', 'sm'),
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontSize: 16,
    fontFamily: FONT.bold,
    flex: 1,
  },
  cardTitleDay: {
    color: '#0f172a',
  },
  cardTitleNight: {
    color: '#f8fafc',
  },
  bodyText: {
    fontSize: 13.5,
    fontFamily: FONT.regular,
    lineHeight: 21,
  },
  bodyTextDay: {
    color: '#334155',
  },
  bodyTextNight: {
    color: '#cbd5e1',
  },
  bulletList: {
    gap: 8,
    marginTop: 4,
  },
  bulletItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  bulletDot: {
    fontSize: 14,
    fontFamily: FONT.bold,
    lineHeight: 20,
  },
  bulletDotDay: {
    color: '#059669',
  },
  bulletDotNight: {
    color: '#34d399',
  },
  bulletText: {
    flex: 1,
    fontSize: 13,
    fontFamily: FONT.regular,
    lineHeight: 20,
  },
  bulletTextDay: {
    color: '#475569',
  },
  bulletTextNight: {
    color: '#94a3b8',
  },
  officerBox: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
    marginTop: 4,
  },
  officerBoxDay: {
    backgroundColor: '#f0fdf4',
    borderColor: '#bbf7d0',
  },
  officerBoxNight: {
    backgroundColor: 'rgba(5, 150, 105, 0.1)',
    borderColor: 'rgba(52, 211, 153, 0.25)',
  },
  officerName: {
    fontSize: 15,
    fontFamily: FONT.extraBold,
  },
  officerNameDay: {
    color: '#166534',
  },
  officerNameNight: {
    color: '#34d399',
  },
  officerRole: {
    fontSize: 12.5,
    fontFamily: FONT.semiBold,
  },
  officerRoleDay: {
    color: '#15803d',
  },
  officerRoleNight: {
    color: '#a7f3d0',
  },
  officerDetail: {
    fontSize: 12,
    fontFamily: FONT.regular,
    lineHeight: 18,
  },
  officerDetailDay: {
    color: '#334155',
  },
  officerDetailNight: {
    color: '#cbd5e1',
  },
  bottomCtaRow: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  homeBtn: {
    borderRadius: RADIUS.pill,
    overflow: 'hidden',
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
  },
  homeBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  homeBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontFamily: FONT.bold,
  },
});
