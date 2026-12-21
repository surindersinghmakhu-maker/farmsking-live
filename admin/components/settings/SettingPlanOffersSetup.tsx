import React, { useState, useEffect, useMemo } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { FONT, RADIUS } from '@/constants/theme';
import { useAppSettings, useUpdateAppSettings } from '@/src/hooks/useAppSettings';
import {
  useFarmerPlanPricing,
  useUpdateFarmerPlanPricing,
  useAllFarmerPlanCoupons,
  useFarmerPlanConfigs,
  useUpdateFarmerPlanConfigs,
} from '@/src/hooks/useFarmerPlan';
import { useAllCoupons } from '@/src/hooks/useCoupons';
import { AppSettings, UpdateAppSettingsPayload } from '@/src/api/appSettings.api';
import { FarmerPlanPricing, FarmerPlanType, FarmerPlanTierConfig } from '@/src/api/farmerPlans.api';
import { formatInr } from '@/src/utils/formatInr';

const PLAN_FEATURE_KEYS: { key: string; label: string; description: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'bahiKhata', label: 'Digital Bahi-Khata & Khatavani Ledger', description: 'Comprehensive farmer bookkeeping, debit/credit logs & seasonal accounts', icon: 'book-outline' },
  { key: 'cropLogs', label: 'Crop Cultivation Logs & Acreage Tracking', description: 'Real-time crop stage tracking, seed quantity, and harvest estimates', icon: 'leaf-outline' },
  { key: 'voiceAiMic', label: 'Voice AI Assistant Mic Logging', description: 'Hands-free multilingual speech-to-text farm record entries', icon: 'mic-outline' },
  { key: 'weatherEnabled', label: 'Hyperlocal Weather Alerts & Spray Advisory', description: 'Precipitation radar, humidity, wind velocity, and optimal spray window', icon: 'cloudy-outline' },
  { key: 'arhtiyaCalc', label: 'Arhtiya Commission & Interest Calculator', description: 'Automated 1.5%/month monthly compounded mandi commission agent calculations', icon: 'calculator-outline' },
  { key: 'labourMgmt', label: 'Labour Wages & Daily Attendance Tracking', description: 'Daily worker logs, piece-rate wages, overtime, and advance payouts', icon: 'people-outline' },
  { key: 'workerLogin', label: 'Worker & Supervisor Sub-Account Login', description: 'Dedicated mobile logins for farm workers and supervisors without exposing finances', icon: 'key-outline' },
  { key: 'mandiAi', label: 'Live Mandi Rates & AI Price Predictions', description: 'Real-time APMC mandi commodity prices across Punjab, Haryana, Rajasthan, MP', icon: 'trending-up-outline' },
  { key: 'satelliteNDVI', label: 'Satellite NDVI Field Health Telemetry', description: 'ISRO / Sentinel multispectral plant moisture, chlorophyll, and canopy stress maps', icon: 'planet-outline' },
  { key: 'unlimitedCrops', label: 'Unlimited Crops Management', description: 'Permits managing unlimited simultaneous crop plots without 3-crop free ceiling', icon: 'grid-outline' },
  { key: 'advisorIncluded', label: 'Dedicated Certified Farm Advisor & Chat', description: 'Dedicated personal certified agronomy doctor consultation and direct chat thread', icon: 'medkit-outline' },
  { key: 'storeDiscount', label: 'Certified AgriStore VIP Product Discounts', description: 'Exclusive VIP partner factory-direct pricing on certified seeds, spray & machinery', icon: 'pricetag-outline' },
];

type PlanOffersCategoryFilter =
  | 'SUBSCRIPTION_PLANS'
  | 'MEMBERSHIP_PASSES'
  | 'URBAN_GARDEN'
  | 'REFERRAL_REWARDS'
  | 'DISCOUNT_COUPONS';

interface CategoryPill {
  key: PlanOffersCategoryFilter;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}

const CATEGORY_PILLS: CategoryPill[] = [
  { key: 'SUBSCRIPTION_PLANS', label: 'Subscription Plans & Trial', icon: 'ribbon-outline' },
  { key: 'MEMBERSHIP_PASSES', label: 'Membership Passes', icon: 'card-outline' },
  { key: 'URBAN_GARDEN', label: 'Urban Garden & Direct Sales', icon: 'flower-outline' },
  { key: 'REFERRAL_REWARDS', label: 'Referral Rewards', icon: 'gift-outline' },
  { key: 'DISCOUNT_COUPONS', label: 'Coupons & Market Deals', icon: 'pricetag-outline' },
];

export default function SettingPlanOffersSetup() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 860 && (Platform.OS !== 'web' || (typeof window !== 'undefined' && window.innerWidth >= 860));
  const { isLight, cardBg, cardBorder, textColor, subTextColor, innerBg } = useExecutiveTheme();

  // Queries
  const { data: rawAppSettings, isLoading: isAppLoading, refetch: refetchApp } = useAppSettings();
  const { data: pricingList, isLoading: isPricingLoading, refetch: refetchPricing } = useFarmerPlanPricing();
  const { data: couponsList } = useAllCoupons();
  const { data: farmerCouponsList } = useAllFarmerPlanCoupons();

  // Mutations
  const updateAppMutation = useUpdateAppSettings();
  const updatePricingMutation = useUpdateFarmerPlanPricing();

  // Farmer Plan Configurations & Feature Checkboxes
  const { data: configsData, refetch: refetchConfigs } = useFarmerPlanConfigs();
  const updateConfigsMutation = useUpdateFarmerPlanConfigs();

  const [tierConfigs, setTierConfigs] = useState<Record<string, any>>({});
  const [selectedTierTab, setSelectedTierTab] = useState<'PRO' | 'SMART' | 'SUPER'>('PRO');
  const [storeCodEnabled, setStoreCodEnabled] = useState(true);
  const [isSavingConfigs, setIsSavingConfigs] = useState(false);

  useEffect(() => {
    if (configsData) {
      if (configsData.configs) setTierConfigs(configsData.configs);
      if (typeof configsData.storeCodEnabled === 'boolean') setStoreCodEnabled(configsData.storeCodEnabled);
    }
  }, [configsData]);

  const handleToggleFeature = (tierKey: string, featureKey: string) => {
    setTierConfigs((prev) => {
      const currentTier = prev[tierKey] || {};
      const currentFeatures = currentTier.features || {};
      return {
        ...prev,
        [tierKey]: {
          ...currentTier,
          features: {
            ...currentFeatures,
            [featureKey]: !currentFeatures[featureKey],
          },
        },
      };
    });
  };

  const handleUpdateTierField = (tierKey: string, field: string, value: any) => {
    setTierConfigs((prev) => {
      const currentTier = prev[tierKey] || {};
      return {
        ...prev,
        [tierKey]: {
          ...currentTier,
          [field]: value,
        },
      };
    });
  };

  const handleUpdateTierOffer = (tierKey: string, field: string, value: any) => {
    setTierConfigs((prev) => {
      const currentTier = prev[tierKey] || {};
      const currentOffer = currentTier.offer || {};
      return {
        ...prev,
        [tierKey]: {
          ...currentTier,
          offer: {
            ...currentOffer,
            [field]: value,
          },
        },
      };
    });
  };

  const handleSaveTierConfigs = async () => {
    try {
      setIsSavingConfigs(true);
      await updateConfigsMutation.mutateAsync({
        configs: tierConfigs,
        storeCodEnabled,
      });
      await refetchConfigs();
      await refetchPricing();
      showToast('Farmer plan features, pricing & offers saved successfully!');
    } catch (err: any) {
      showToast(`Save failed: ${err?.message || 'Error updating configs'}`);
    } finally {
      setIsSavingConfigs(false);
    }
  };

  // Local state
  const [appForm, setAppForm] = useState<Partial<AppSettings>>({});
  const [activeCategory, setActiveCategory] = useState<PlanOffersCategoryFilter>('SUBSCRIPTION_PLANS');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Modal for editing plan pricing
  const [editingPricing, setEditingPricing] = useState<FarmerPlanPricing | null>(null);
  const [editPrice, setEditPrice] = useState('');
  const [editMrp, setEditMrp] = useState('');
  const [editDays, setEditDays] = useState('');
  const [editPartnerShare, setEditPartnerShare] = useState('');
  const [isSavingPricing, setIsSavingPricing] = useState(false);

  useEffect(() => {
    if (rawAppSettings) {
      setAppForm(rawAppSettings);
    }
  }, [rawAppSettings]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const updateAppField = (field: keyof UpdateAppSettingsPayload, val: any) => {
    setAppForm((prev) => ({ ...prev, [field]: val }));
  };

  const handleSaveSettings = async () => {
    try {
      setIsSaving(true);
      const payload: UpdateAppSettingsPayload = {
        // Free Trial
        freeTrialEnabled: Boolean(appForm.freeTrialEnabled ?? true),
        freeTrialDays: Number(appForm.freeTrialDays ?? 10),
        freeTrialPlan: ((appForm.freeTrialPlan as any) === 'FARMER_FREE' || !appForm.freeTrialPlan) ? 'SUPER' : appForm.freeTrialPlan,

        // Membership & Certification Fees
        gardenerProCardPrice: Number(appForm.gardenerProCardPrice ?? 299),
        gardenerVipCardPrice: Number(appForm.gardenerVipCardPrice ?? 999),
        advisorCertificationFee: Number(appForm.advisorCertificationFee ?? 999),
        advisorCertificationDiscount: Number(appForm.advisorCertificationDiscount ?? 0),

        // Urban Garden & Platform Direct Sales
        allowDirectPlatformSales: Boolean(appForm.allowDirectPlatformSales ?? false),
        gardenExpertPlatformFeePercent: Number(appForm.gardenExpertPlatformFeePercent ?? 20.0),

        // Crop Doctor & Farm Advisor Financial Split
        advisorPlatformFeePercent: Number(appForm.advisorPlatformFeePercent ?? 10.0),
        advisorAdminFeePercent: Number(appForm.advisorAdminFeePercent ?? 10.0),

        // Farmer Plan & Governance Settings
        freePlanMaxCrops: Number(appForm.freePlanMaxCrops ?? 3),
        farmerPlanExpiryWarningDays: Number(appForm.farmerPlanExpiryWarningDays ?? 7),
        farmerPlanGracePeriodDays: Number(appForm.farmerPlanGracePeriodDays ?? 5),
        cropDeletionWindowDays: Number(appForm.cropDeletionWindowDays ?? 7),
        maskPhoneNumbersBetweenUsers: Boolean(appForm.maskPhoneNumbersBetweenUsers ?? true),
        defaultArhtiyaInterestRateAnnual: Number(appForm.defaultArhtiyaInterestRateAnnual ?? 18.0),

        // Farmer Referral Rewards
        newUserSignupBonusAmount: Number(appForm.newUserSignupBonusAmount ?? 10),
        referralSignupBonusAmount: Number(appForm.referralSignupBonusAmount ?? 10),
        referralPaidPlanBonusAmount: Number(appForm.referralPaidPlanBonusAmount ?? 50),

        // Seasonal Referral Campaign
        referralOfferSchemeEnabled: Boolean(appForm.referralOfferSchemeEnabled),
        referralOfferSchemeName: appForm.referralOfferSchemeName || '',
        referralOfferExpiryDate: appForm.referralOfferExpiryDate || '',
        referralOfferReferrerBonus: Number(appForm.referralOfferReferrerBonus ?? 1),
        referralOfferNewUserBonus: Number(appForm.referralOfferNewUserBonus ?? 5),
        referralOfferPaidPlanBonus: Number(appForm.referralOfferPaidPlanBonus ?? 9),

        // Partner Schemes
        partnerRefereeSignupBonusAmount: Number(appForm.partnerRefereeSignupBonusAmount ?? 20),
        partnerReferralCommissionAmount: Number(appForm.partnerReferralCommissionAmount ?? 100),
        partnerReferralPaidPlanBonusAmount: Number(appForm.partnerReferralPaidPlanBonusAmount ?? 100),

        // Seasonal Partner Campaign
        partnerOfferSchemeEnabled: Boolean(appForm.partnerOfferSchemeEnabled),
        partnerOfferSchemeName: appForm.partnerOfferSchemeName || '',
        partnerOfferExpiryDate: appForm.partnerOfferExpiryDate || '',
        partnerOfferReferrerBonus: Number(appForm.partnerOfferReferrerBonus ?? 100),
        partnerOfferNewUserBonus: Number(appForm.partnerOfferNewUserBonus ?? 20),
        partnerOfferPaidPlanBonus: Number(appForm.partnerOfferPaidPlanBonus ?? 100),
      };

      await updateAppMutation.mutateAsync(payload);
      await refetchApp();
      showToast('All plan & offer settings saved successfully!');
    } catch (err: any) {
      const errorDetail = err?.response?.data?.message || err?.message || 'Network error';
      const msg = Array.isArray(errorDetail) ? errorDetail.join(', ') : String(errorDetail);
      showToast(`Save failed: ${msg}`);
    } finally {
      setIsSaving(false);
    }
  };

  const openPricingModal = (pricing: FarmerPlanPricing) => {
    setEditingPricing(pricing);
    setEditPrice(String(pricing.price || ''));
    setEditMrp(String(pricing.mrp || ''));
    setEditDays(String(pricing.billingPeriodDays || ''));
    setEditPartnerShare(String(pricing.partnerShareValue || ''));
  };

  const handleSavePricing = async () => {
    if (!editingPricing) return;
    try {
      setIsSavingPricing(true);
      await updatePricingMutation.mutateAsync({
        plan: editingPricing.plan,
        payload: {
          price: parseFloat(editPrice) || 0,
          mrp: parseFloat(editMrp) || 0,
          billingPeriodDays: parseInt(editDays, 10) || 30,
          partnerShareValue: parseFloat(editPartnerShare) || 0,
        },
      });
      await refetchPricing();
      setEditingPricing(null);
      showToast(`Updated pricing for ${editingPricing.plan} plan!`);
    } catch (err: any) {
      Alert.alert('Update Failed', err.message || 'Could not update pricing');
    } finally {
      setIsSavingPricing(false);
    }
  };

  const isVisible = (cat: PlanOffersCategoryFilter) => {
    return activeCategory === cat;
  };

  const totalCouponsCount = (couponsList?.length || 0) + (farmerCouponsList?.length || 0);

  return (
    <View style={styles.container}>
      {/* Toast Notification */}
      {toastMessage && (
        <View style={styles.toastContainer}>
          <View style={styles.toastCard}>
            <Ionicons name="checkmark-circle" size={18} color="#10b981" />
            <Text style={styles.toastText}>{toastMessage}</Text>
          </View>
        </View>
      )}

      {/* Top Action Bar */}
      <View
        style={[
          styles.topBarCard,
          {
            backgroundColor: cardBg,
            borderColor: cardBorder,
            flexDirection: isDesktop ? 'row' : 'column',
            alignItems: isDesktop ? 'center' : 'stretch',
          },
        ]}
      >
        <View style={styles.topBarLeft}>
          <View style={[styles.topBarIcon, { backgroundColor: isLight ? '#f3e8ff' : '#3b0764' }]}>
            <Ionicons name="pricetags" size={20} color="#9333ea" />
          </View>
          <View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={[styles.topBarTitle, { color: textColor }]}>Plan & Offers</Text>
              <View style={[styles.syncBadge, { backgroundColor: isLight ? '#dcfce7' : '#064e3b' }]}>
                <View style={styles.syncDot} />
                <Text style={[styles.syncText, { color: '#16a34a' }]}>Live Central Sync</Text>
              </View>
            </View>
            <Text style={[styles.topBarSubtitle, { color: subTextColor }]}>
              Subscription plans, free trials, VIP membership passes, referral rewards & promo schemes
            </Text>
          </View>
        </View>

        <View style={styles.topBarRight}>
          <TouchableOpacity
            style={[styles.saveBtn, isSaving && { opacity: 0.7 }]}
            onPress={handleSaveSettings}
            disabled={isSaving}
          >
            {isSaving ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <Ionicons name="checkmark-done-outline" size={16} color="#ffffff" />
            )}
            <Text style={styles.saveBtnText}>{isSaving ? 'Saving...' : 'Save All Changes'}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Category Filter Pills */}
      <View style={styles.categoryPillsWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryPillsScroll}>
          {CATEGORY_PILLS.map((pill) => {
            const isActive = activeCategory === pill.key;
            return (
              <TouchableOpacity
                key={pill.key}
                style={[
                  styles.categoryPill,
                  {
                    backgroundColor: isActive ? (isLight ? '#9333ea' : '#7e22ce') : isLight ? '#ffffff' : '#1e293b',
                    borderColor: isActive ? '#9333ea' : cardBorder,
                  },
                ]}
                onPress={() => setActiveCategory(pill.key)}
              >
                <Ionicons
                  name={pill.icon}
                  size={15}
                  color={isActive ? '#ffffff' : isLight ? '#475569' : '#94a3b8'}
                />
                <Text
                  style={[
                    styles.categoryPillText,
                    { color: isActive ? '#ffffff' : isLight ? '#334155' : '#cbd5e1' },
                  ]}
                >
                  {pill.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Main Content Sections */}
      <View style={{ gap: 16 }}>
        {/* 1. Free Trial & Subscription Plans */}
        {isVisible('SUBSCRIPTION_PLANS') && (
          <View style={[styles.card, { backgroundColor: cardBg, borderColor: cardBorder }]}>
            <View style={styles.cardHeader}>
              <View style={[styles.iconBox, { backgroundColor: '#fce7f3' }]}>
                <Ionicons name="ribbon" size={20} color="#db2777" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, { color: textColor }]}>Free Trial & Subscription Plans</Text>
                <Text style={[styles.cardSub, { color: subTextColor }]}>
                  Signup trial access duration, tier assignment and live farmer membership rates
                </Text>
              </View>
            </View>

            {/* Trial Toggle Row */}
            <View style={[styles.toggleRow, { borderBottomColor: cardBorder, borderBottomWidth: 1, paddingBottom: 12, marginBottom: 12 }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.toggleLabel, { color: textColor }]}>Enable Free Trial on Signup</Text>
                <Text style={[styles.toggleSub, { color: subTextColor }]}>
                  Automatically grant new farmers instant access upon registration
                </Text>
              </View>
              <Switch
                value={Boolean(appForm.freeTrialEnabled ?? true)}
                onValueChange={(v) => updateAppField('freeTrialEnabled', v)}
                trackColor={{ false: '#475569', true: '#db2777' }}
              />
            </View>

            <View style={styles.fieldsGrid}>
              <View style={styles.fieldItem}>
                <Text style={[styles.label, { color: textColor }]}>Free Trial Duration (Days)</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                  keyboardType="numeric"
                  value={String(appForm.freeTrialDays ?? 10)}
                  onChangeText={(t) => updateAppField('freeTrialDays', parseInt(t, 10) || 0)}
                />
              </View>
              <View style={styles.fieldItem}>
                <Text style={[styles.label, { color: textColor }]}>Trial Plan Tier</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                  value={String(appForm.freeTrialPlan || 'SUPER')}
                  placeholder="SUPER / SMART / PRO"
                  placeholderTextColor={subTextColor}
                  onChangeText={(t) => updateAppField('freeTrialPlan', t.toUpperCase() as any)}
                />
              </View>
            </View>

            {/* Farmer Software Plan Limits & Governance Controls */}
            <View style={{ marginTop: 16, borderTopWidth: 1, borderTopColor: cardBorder, paddingTop: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                <Ionicons name="options-outline" size={16} color="#0284c7" />
                <Text style={{ fontSize: 13, fontWeight: '700', color: textColor }}>
                  🌾 Farmer Software Plan Limits & Expiry Governance
                </Text>
              </View>
              <Text style={{ fontSize: 11, color: subTextColor, marginBottom: 12 }}>
                Dynamic controls for free-tier quotas, renewal reminder cadences, grace periods and financial ledger benchmarks.
              </Text>

              <View style={styles.fieldsGrid}>
                <View style={styles.fieldItem}>
                  <Text style={[styles.label, { color: textColor }]}>Free Plan Max Crops Quota</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                    keyboardType="numeric"
                    value={String(appForm.freePlanMaxCrops ?? 3)}
                    onChangeText={(t) => updateAppField('freePlanMaxCrops', parseInt(t, 10) || 3)}
                  />
                  <Text style={{ fontSize: 10, color: subTextColor, marginTop: 2 }}>Max active crops allowed without upgrading (default: 3)</Text>
                </View>

                <View style={styles.fieldItem}>
                  <Text style={[styles.label, { color: textColor }]}>Expiry Warning Trigger (Days Prior)</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                    keyboardType="numeric"
                    value={String(appForm.farmerPlanExpiryWarningDays ?? 7)}
                    onChangeText={(t) => updateAppField('farmerPlanExpiryWarningDays', parseInt(t, 10) || 7)}
                  />
                  <Text style={{ fontSize: 10, color: subTextColor, marginTop: 2 }}>Days before expiry to display warning banner & send WhatsApp</Text>
                </View>

                <View style={styles.fieldItem}>
                  <Text style={[styles.label, { color: textColor }]}>Plan Grace Period (Days After Expiry)</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                    keyboardType="numeric"
                    value={String(appForm.farmerPlanGracePeriodDays ?? 5)}
                    onChangeText={(t) => updateAppField('farmerPlanGracePeriodDays', parseInt(t, 10) || 5)}
                  />
                  <Text style={{ fontSize: 10, color: subTextColor, marginTop: 2 }}>Days of full read/write access before hard-locking data</Text>
                </View>

                <View style={styles.fieldItem}>
                  <Text style={[styles.label, { color: textColor }]}>Crop Deletion Window (Days After Creation)</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                    keyboardType="numeric"
                    value={String(appForm.cropDeletionWindowDays ?? 7)}
                    onChangeText={(t) => updateAppField('cropDeletionWindowDays', parseInt(t, 10) || 7)}
                  />
                  <Text style={{ fontSize: 10, color: subTextColor, marginTop: 2 }}>Days after crop registration within which farmer can delete it (default: 7)</Text>
                </View>

                <View style={styles.fieldItem}>
                  <Text style={[styles.label, { color: textColor }]}>Default Arhtiya Annual Interest (%)</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                    keyboardType="numeric"
                    value={String(appForm.defaultArhtiyaInterestRateAnnual ?? 18.0)}
                    onChangeText={(t) => updateAppField('defaultArhtiyaInterestRateAnnual', parseFloat(t) || 18.0)}
                  />
                  <Text style={{ fontSize: 10, color: subTextColor, marginTop: 2 }}>Standard commission agent interest rate benchmark (1.5%/mo = 18%)</Text>
                </View>
              </View>

              {/* Privacy & Phone Masking Toggle */}
              <View style={[styles.toggleRow, { marginTop: 12, borderTopColor: cardBorder, borderTopWidth: 1, paddingTop: 10 }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.toggleLabel, { color: textColor }]}>Mask Phone Numbers Between Farmer & Doctor</Text>
                  <Text style={[styles.toggleSub, { color: subTextColor }]}>
                    Strictly hide personal SIM cards on consultation cards — force in-app chat & in-app audio call to protect platform commissions
                  </Text>
                </View>
                <Switch
                  value={Boolean(appForm.maskPhoneNumbersBetweenUsers ?? true)}
                  onValueChange={(v) => updateAppField('maskPhoneNumbersBetweenUsers', v)}
                  trackColor={{ false: '#475569', true: '#0284c7' }}
                />
              </View>
            </View>

            {/* Live Pricing Tiers Table / Cards */}
            <View style={{ marginTop: 20 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                <View>
                  <Text style={[styles.sectionSubtitle, { color: textColor }]}>Live Farmer Membership Pricing</Text>
                  <Text style={{ fontSize: 12, color: subTextColor }}>Configured duration rates, MRP and partner commissions</Text>
                </View>
                <TouchableOpacity
                  style={[styles.smallLinkBtn, { borderColor: cardBorder }]}
                  onPress={() => router.push('/admin/(tabs)/super-coupons' as any)}
                >
                  <Ionicons name="open-outline" size={13} color="#9333ea" />
                  <Text style={{ fontSize: 12, color: '#9333ea', fontWeight: '600' }}>Manage Coupons</Text>
                </TouchableOpacity>
              </View>

              {isPricingLoading ? (
                <ActivityIndicator size="small" color="#9333ea" style={{ marginVertical: 16 }} />
              ) : !pricingList || pricingList.length === 0 ? (
                <View style={[styles.emptyBox, { borderColor: cardBorder }]}>
                  <Text style={{ color: subTextColor, fontSize: 13 }}>No pricing plans found. Configure via server seed.</Text>
                </View>
              ) : (
                <View style={[styles.pricingGrid, isDesktop && styles.pricingGridDesktop]}>
                  {pricingList.map((item) => (
                    <View
                      key={item.id}
                      style={[
                        styles.pricingCard,
                        { backgroundColor: isLight ? '#f8fafc' : '#0f172a', borderColor: cardBorder },
                      ]}
                    >
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <View>
                          <View style={styles.planBadge}>
                            <Text style={styles.planBadgeText}>{item.plan}</Text>
                          </View>
                          <Text style={[styles.pricingPeriod, { color: textColor }]}>
                            {item.billingPeriodDays} Days Duration
                          </Text>
                        </View>
                        <TouchableOpacity
                          style={[styles.editIconBtn, { backgroundColor: isLight ? '#f3e8ff' : '#3b0764' }]}
                          onPress={() => openPricingModal(item)}
                        >
                          <Ionicons name="pencil" size={13} color="#9333ea" />
                        </TouchableOpacity>
                      </View>

                      <View style={{ marginTop: 10, flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                        <Text style={[styles.pricingPrice, { color: textColor }]}>₹{item.price}</Text>
                        {item.mrp ? (
                          <Text style={[styles.pricingMrp, { color: subTextColor }]}>MRP ₹{item.mrp}</Text>
                        ) : null}
                      </View>

                      <View style={{ marginTop: 8, paddingTop: 8, borderTopColor: cardBorder, borderTopWidth: 1 }}>
                        <Text style={{ fontSize: 11, color: subTextColor }}>
                          Partner Share: {item.partnerShareType === 'PERCENTAGE' ? `${item.partnerShareValue}%` : `₹${item.partnerShareValue}`}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </View>

            {/* 🌾 Farmer Plan Features, Checkboxes & Promotional Offers Governance */}
            <View style={{ marginTop: 24, borderTopWidth: 2, borderTopColor: cardBorder, paddingTop: 18 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ width: 34, height: 34, borderRadius: 8, backgroundColor: isLight ? '#e0f2fe' : '#0369a1', alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name="checkbox-outline" size={18} color="#0284c7" />
                  </View>
                  <View>
                    <Text style={{ fontSize: 15, fontFamily: FONT.extraBold, color: textColor }}>
                      Farmer Plan Features, Checkboxes & Festival Offers
                    </Text>
                    <Text style={{ fontSize: 11.5, color: subTextColor }}>
                      Admin decides which features are active on which plan tier, custom rates & promotional discount offers
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  style={{
                    backgroundColor: '#15803d',
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                    borderRadius: RADIUS.md,
                    opacity: isSavingConfigs ? 0.7 : 1,
                  }}
                  onPress={handleSaveTierConfigs}
                  disabled={isSavingConfigs}
                >
                  {isSavingConfigs ? (
                    <ActivityIndicator size="small" color="#ffffff" />
                  ) : (
                    <Ionicons name="cloud-upload-outline" size={15} color="#ffffff" />
                  )}
                  <Text style={{ color: '#ffffff', fontFamily: FONT.bold, fontSize: 12 }}>
                    {isSavingConfigs ? 'Saving...' : 'Save Features & Offers'}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Tier Selection Tabs */}
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
                {[
                  { key: 'PRO' as const, label: '🌾 Farmer Basic (PRO)', color: '#0284c7', bg: isLight ? '#e0f2fe' : '#075985' },
                  { key: 'SMART' as const, label: '👷 Farmer Pro (SMART)', color: '#1d4ed8', bg: isLight ? '#dbeafe' : '#1e40af' },
                  { key: 'SUPER' as const, label: '👑 Farmer VIP (SUPER)', color: '#b45309', bg: isLight ? '#fef3c7' : '#78350f' },
                ].map((tierTab) => {
                  const isSelected = selectedTierTab === tierTab.key;
                  return (
                    <TouchableOpacity
                      key={tierTab.key}
                      style={{
                        flex: 1,
                        paddingVertical: 10,
                        paddingHorizontal: 12,
                        borderRadius: RADIUS.md,
                        borderWidth: 2,
                        borderColor: isSelected ? tierTab.color : cardBorder,
                        backgroundColor: isSelected ? (isLight ? '#ffffff' : '#1e293b') : innerBg,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                      onPress={() => setSelectedTierTab(tierTab.key)}
                    >
                      <Text
                        style={{
                          fontSize: 12.5,
                          fontFamily: isSelected ? FONT.extraBold : FONT.medium,
                          color: isSelected ? tierTab.color : subTextColor,
                        }}
                      >
                        {tierTab.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Active Tier Config Form */}
              {(() => {
                const activeTier = tierConfigs[selectedTierTab] || {};
                const activeOffer = activeTier.offer || {};
                const activeFeatures = activeTier.features || {};

                return (
                  <View style={{ gap: 16 }}>
                    {/* Basic Meta Grid */}
                    <View style={styles.fieldsGrid}>
                      <View style={styles.fieldItem}>
                        <Text style={[styles.label, { color: textColor }]}>Display Plan Name</Text>
                        <TextInput
                          style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                          value={String(activeTier.name || '')}
                          placeholder={selectedTierTab === 'PRO' ? 'Farmer Basic' : selectedTierTab === 'SMART' ? 'Farmer Pro' : 'Farmer VIP'}
                          placeholderTextColor="#94a3b8"
                          onChangeText={(v) => handleUpdateTierField(selectedTierTab, 'name', v)}
                        />
                      </View>

                      <View style={styles.fieldItem}>
                        <Text style={[styles.label, { color: textColor }]}>Badge Label</Text>
                        <TextInput
                          style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                          value={String(activeTier.badge || '')}
                          placeholder="POPULAR / RECOMMENDED / BEST VALUE"
                          placeholderTextColor="#94a3b8"
                          onChangeText={(v) => handleUpdateTierField(selectedTierTab, 'badge', v)}
                        />
                      </View>

                      <View style={styles.fieldItem}>
                        <Text style={[styles.label, { color: textColor }]}>Standard Price (₹)</Text>
                        <TextInput
                          style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                          keyboardType="numeric"
                          value={String(activeTier.price ?? '')}
                          placeholder="199"
                          placeholderTextColor="#94a3b8"
                          onChangeText={(v) => handleUpdateTierField(selectedTierTab, 'price', parseFloat(v) || 0)}
                        />
                      </View>

                      <View style={styles.fieldItem}>
                        <Text style={[styles.label, { color: textColor }]}>M.R.P. (₹ Strike-through)</Text>
                        <TextInput
                          style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                          keyboardType="numeric"
                          value={String(activeTier.mrp ?? '')}
                          placeholder="499"
                          placeholderTextColor="#94a3b8"
                          onChangeText={(v) => handleUpdateTierField(selectedTierTab, 'mrp', parseFloat(v) || 0)}
                        />
                      </View>

                      <View style={styles.fieldItem}>
                        <Text style={[styles.label, { color: textColor }]}>Billing Duration (Days)</Text>
                        <TextInput
                          style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                          keyboardType="numeric"
                          value={String(activeTier.billingPeriodDays ?? 365)}
                          placeholder="365"
                          placeholderTextColor="#94a3b8"
                          onChangeText={(v) => handleUpdateTierField(selectedTierTab, 'billingPeriodDays', parseInt(v, 10) || 365)}
                        />
                      </View>

                      <View style={styles.fieldItem}>
                        <Text style={[styles.label, { color: textColor }]}>3-Year Plan Discount (%)</Text>
                        <TextInput
                          style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                          keyboardType="numeric"
                          value={String(activeTier.threeYearDiscountPercent ?? 10)}
                          placeholder="10"
                          placeholderTextColor="#94a3b8"
                          onChangeText={(v) => {
                            const parsed = Math.min(90, Math.max(0, parseFloat(v) || 0));
                            handleUpdateTierField(selectedTierTab, 'threeYearDiscountPercent', parsed);
                          }}
                        />
                      </View>

                      <View style={styles.fieldItem}>
                        <Text style={[styles.label, { color: textColor }]}>Subtitle / Description</Text>
                        <TextInput
                          style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                          value={String(activeTier.subtitle || '')}
                          placeholder="Short summary of this plan"
                          placeholderTextColor="#94a3b8"
                          onChangeText={(v) => handleUpdateTierField(selectedTierTab, 'subtitle', v)}
                        />
                      </View>
                    </View>

                    {/* 🔥 Promotional / Special Occasion Festival Offer Section */}
                    <View
                      style={{
                        backgroundColor: isLight ? '#fffbeb' : '#291803',
                        borderWidth: 1.5,
                        borderColor: '#f59e0b',
                        borderRadius: RADIUS.lg,
                        padding: 14,
                        gap: 12,
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                          <Ionicons name="flame" size={20} color="#ea580c" />
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontSize: 13.5, fontFamily: FONT.extraBold, color: isLight ? '#92400e' : '#fef3c7' }}>
                              Special Occasion / Festival Offer Scheme
                            </Text>
                            <Text style={{ fontSize: 11, color: isLight ? '#b45309' : '#fde68a' }}>
                              Admin can set a special discount price, occasion name (e.g. Baisakhi Dhamaka, Diwali Offer) and expiry date
                            </Text>
                          </View>
                        </View>
                        <Switch
                          value={Boolean(activeOffer.enabled)}
                          onValueChange={(v) => handleUpdateTierOffer(selectedTierTab, 'enabled', v)}
                          trackColor={{ false: '#64748b', true: '#ea580c' }}
                        />
                      </View>

                      {activeOffer.enabled && (
                        <View style={[styles.fieldsGrid, { marginTop: 4 }]}>
                          <View style={styles.fieldItem}>
                            <Text style={[styles.label, { color: textColor }]}>Festival / Offer Name</Text>
                            <TextInput
                              style={[styles.input, { backgroundColor: isLight ? '#ffffff' : '#1e293b', borderColor: '#f59e0b', color: textColor }]}
                              value={String(activeOffer.name || '')}
                              placeholder="e.g. Baisakhi Special Dhamaka"
                              placeholderTextColor="#94a3b8"
                              onChangeText={(v) => handleUpdateTierOffer(selectedTierTab, 'name', v)}
                            />
                          </View>

                          <View style={styles.fieldItem}>
                            <Text style={[styles.label, { color: textColor }]}>Offer Price (₹ Payable by Farmer)</Text>
                            <TextInput
                              style={[styles.input, { backgroundColor: isLight ? '#ffffff' : '#1e293b', borderColor: '#f59e0b', color: textColor }]}
                              keyboardType="numeric"
                              value={String(activeOffer.offerPrice ?? '')}
                              placeholder="e.g. 149"
                              placeholderTextColor="#94a3b8"
                              onChangeText={(v) => handleUpdateTierOffer(selectedTierTab, 'offerPrice', parseFloat(v) || 0)}
                            />
                          </View>

                          <View style={styles.fieldItem}>
                            <Text style={[styles.label, { color: textColor }]}>Offer Valid Till (YYYY-MM-DD)</Text>
                            <TextInput
                              style={[styles.input, { backgroundColor: isLight ? '#ffffff' : '#1e293b', borderColor: '#f59e0b', color: textColor }]}
                              value={String(activeOffer.validTill || '')}
                              placeholder="e.g. 2026-05-31"
                              placeholderTextColor="#94a3b8"
                              onChangeText={(v) => handleUpdateTierOffer(selectedTierTab, 'validTill', v)}
                            />
                          </View>
                        </View>
                      )}
                    </View>

                    {/* Feature Checkboxes Grid */}
                    <View>
                      <View style={{ marginBottom: 10 }}>
                        <Text style={{ fontSize: 13.5, fontFamily: FONT.bold, color: textColor }}>
                          Features Checkboxes for {selectedTierTab} Plan
                        </Text>
                        <Text style={{ fontSize: 11, color: subTextColor }}>
                          Click any feature checkbox to toggle ON (included) or OFF (excluded) for this plan tier
                        </Text>
                      </View>

                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                        {PLAN_FEATURE_KEYS.map((item) => {
                          const isChecked = Boolean(activeFeatures[item.key]);
                          return (
                            <TouchableOpacity
                              key={item.key}
                              style={{
                                width: isDesktop ? '48.8%' : '100%',
                                flexDirection: 'row',
                                alignItems: 'flex-start',
                                gap: 10,
                                padding: 12,
                                borderRadius: RADIUS.md,
                                borderWidth: 1.5,
                                borderColor: isChecked ? '#16a34a' : cardBorder,
                                backgroundColor: isChecked ? (isLight ? '#f0fdf4' : '#052e16') : innerBg,
                              }}
                              onPress={() => handleToggleFeature(selectedTierTab, item.key)}
                              activeOpacity={0.7}
                            >
                              <Ionicons
                                name={isChecked ? 'checkbox' : 'square-outline'}
                                size={20}
                                color={isChecked ? '#16a34a' : '#94a3b8'}
                                style={{ marginTop: 1 }}
                              />
                              <View style={{ flex: 1 }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                  <Ionicons name={item.icon} size={14} color={isChecked ? '#16a34a' : subTextColor} />
                                  <Text
                                    style={{
                                      fontSize: 12.5,
                                      fontFamily: isChecked ? FONT.bold : FONT.medium,
                                      color: isChecked ? (isLight ? '#14532d' : '#86efac') : textColor,
                                    }}
                                  >
                                    {item.label}
                                  </Text>
                                </View>
                                <Text style={{ fontSize: 10.5, color: subTextColor, marginTop: 2, lineHeight: 14 }}>
                                  {item.description}
                                </Text>
                              </View>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>

                    {/* Store Cash on Delivery (COD) Control */}
                    <View
                      style={{
                        backgroundColor: isLight ? '#f1f5f9' : '#0f172a',
                        borderWidth: 1.5,
                        borderColor: cardBorder,
                        borderRadius: RADIUS.lg,
                        padding: 14,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, paddingRight: 12 }}>
                        <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: isLight ? '#e2e8f0' : '#1e293b', alignItems: 'center', justifyContent: 'center' }}>
                          <Ionicons name="bag-handle-outline" size={18} color="#0284c7" />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: textColor }}>
                            Enable Cash on Delivery (COD) for AgriStore
                          </Text>
                          <Text style={{ fontSize: 11, color: subTextColor }}>
                            COD is allowed strictly for physical store packages only (subject to weight/spray rules). Software subscription plans never permit COD.
                          </Text>
                        </View>
                      </View>
                      <Switch
                        value={storeCodEnabled}
                        onValueChange={(v) => setStoreCodEnabled(v)}
                        trackColor={{ false: '#64748b', true: '#0284c7' }}
                      />
                    </View>

                    {/* Action Save Button */}
                    <TouchableOpacity
                      style={{
                        backgroundColor: '#15803d',
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                        paddingVertical: 13,
                        borderRadius: RADIUS.md,
                        opacity: isSavingConfigs ? 0.7 : 1,
                      }}
                      onPress={handleSaveTierConfigs}
                      disabled={isSavingConfigs}
                    >
                      {isSavingConfigs ? (
                        <ActivityIndicator size="small" color="#ffffff" />
                      ) : (
                        <Ionicons name="checkmark-circle-outline" size={18} color="#ffffff" />
                      )}
                      <Text style={{ color: '#ffffff', fontFamily: FONT.bold, fontSize: 14 }}>
                        {isSavingConfigs ? 'Saving Plan Configurations...' : 'Save Plan Features, Offers & COD Settings'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                );
              })()}
            </View>
          </View>
        )}

        {/* 2. Membership Passes & Professional Certifications */}
        {isVisible('MEMBERSHIP_PASSES') && (
          <View style={[styles.card, { backgroundColor: cardBg, borderColor: cardBorder }]}>
            <View style={styles.cardHeader}>
              <View style={[styles.iconBox, { backgroundColor: '#dcfce7' }]}>
                <Ionicons name="card" size={20} color="#16a34a" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, { color: textColor }]}>Membership Passes & Certifications</Text>
                <Text style={[styles.cardSub, { color: subTextColor }]}>
                  Gardener Pro & VIP membership cards and agronomist verification exams
                </Text>
              </View>
            </View>

            <View style={styles.fieldsGrid}>
              <View style={styles.fieldItem}>
                <Text style={[styles.label, { color: textColor }]}>Gardener Pro Card Price (₹)</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                  keyboardType="numeric"
                  value={String(appForm.gardenerProCardPrice ?? 299)}
                  onChangeText={(t) => updateAppField('gardenerProCardPrice', parseFloat(t) || 0)}
                />
                <Text style={styles.fieldHint}>Annual membership card for urban home garden care</Text>
              </View>

              <View style={styles.fieldItem}>
                <Text style={[styles.label, { color: textColor }]}>Gardener VIP Lifetime Card Price (₹)</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                  keyboardType="numeric"
                  value={String(appForm.gardenerVipCardPrice ?? 999)}
                  onChangeText={(t) => updateAppField('gardenerVipCardPrice', parseFloat(t) || 0)}
                />
                <Text style={styles.fieldHint}>VIP membership with priority doctor appointments</Text>
              </View>

              <View style={styles.fieldItem}>
                <Text style={[styles.label, { color: textColor }]}>Advisor Certification Exam Fee (₹)</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                  keyboardType="numeric"
                  value={String(appForm.advisorCertificationFee ?? 999)}
                  onChangeText={(t) => updateAppField('advisorCertificationFee', parseFloat(t) || 0)}
                />
                <Text style={styles.fieldHint}>Licensing & background verification fee for plant doctors</Text>
              </View>

              <View style={styles.fieldItem}>
                <Text style={[styles.label, { color: textColor }]}>Certification Discount (%)</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                  keyboardType="numeric"
                  value={String(appForm.advisorCertificationDiscount ?? 0)}
                  onChangeText={(t) => updateAppField('advisorCertificationDiscount', parseFloat(t) || 0)}
                />
                <Text style={styles.fieldHint}>Early registration discount applied at exam checkout</Text>
              </View>
            </View>
          </View>
        )}

        {/* 3. Urban Garden & Platform Direct Sales */}
        {isVisible('URBAN_GARDEN') && (
          <View style={[styles.card, { backgroundColor: cardBg, borderColor: cardBorder }]}>
            <View style={styles.cardHeader}>
              <View style={[styles.iconBox, { backgroundColor: '#dcfce7' }]}>
                <Ionicons name="flower" size={20} color="#16a34a" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, { color: textColor }]}>Urban Garden & Platform Direct Sales</Text>
                <Text style={[styles.cardSub, { color: subTextColor }]}>Consultation commission, VIP cards & inventory dispatch</Text>
              </View>
            </View>

            <View style={[styles.toggleRow, { borderBottomColor: cardBorder, borderBottomWidth: 1, paddingBottom: 12 }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.toggleLabel, { color: textColor }]}>Allow Direct Platform Sales</Text>
                <Text style={[styles.toggleSub, { color: subTextColor }]}>Allow platform inventory sales alongside vendor products</Text>
              </View>
              <Switch
                value={Boolean(appForm.allowDirectPlatformSales ?? false)}
                onValueChange={(v) => updateAppField('allowDirectPlatformSales', v)}
                trackColor={{ false: '#475569', true: '#16a34a' }}
              />
            </View>

            <View style={styles.fieldsGrid}>
              <View style={styles.fieldItem}>
                <Text style={[styles.label, { color: textColor }]}>Garden Expert Fee Share (%)</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                  keyboardType="numeric"
                  value={String(appForm.gardenExpertPlatformFeePercent ?? 20.0)}
                  onChangeText={(t) => updateAppField('gardenExpertPlatformFeePercent', parseFloat(t) || 0)}
                />
                <Text style={styles.fieldHint}>Platform commission deducted from urban garden bookings</Text>
              </View>
              <View style={styles.fieldItem}>
                <Text style={[styles.label, { color: textColor }]}>Gardener Pro Card (₹)</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                  keyboardType="numeric"
                  value={String(appForm.gardenerProCardPrice ?? 299.0)}
                  onChangeText={(t) => updateAppField('gardenerProCardPrice', parseFloat(t) || 0)}
                />
                <Text style={styles.fieldHint}>Annual membership card for urban home garden care</Text>
              </View>
              <View style={styles.fieldItem}>
                <Text style={[styles.label, { color: textColor }]}>Gardener VIP Card (₹)</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                  keyboardType="numeric"
                  value={String(appForm.gardenerVipCardPrice ?? 999.0)}
                  onChangeText={(t) => updateAppField('gardenerVipCardPrice', parseFloat(t) || 0)}
                />
                <Text style={styles.fieldHint}>VIP membership with priority doctor appointments</Text>
              </View>

              <View style={styles.fieldItem}>
                <Text style={[styles.label, { color: textColor }]}>Crop Doctor Platform Fee (%)</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                  keyboardType="numeric"
                  value={String(appForm.advisorPlatformFeePercent ?? 10.0)}
                  onChangeText={(t) => updateAppField('advisorPlatformFeePercent', parseFloat(t) || 0)}
                />
                <Text style={styles.fieldHint}>Cloud servers, video consultation & NDVI satellite technology fee</Text>
              </View>

              <View style={styles.fieldItem}>
                <Text style={[styles.label, { color: textColor }]}>Crop Doctor Admin Fee (%)</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                  keyboardType="numeric"
                  value={String(appForm.advisorAdminFeePercent ?? 10.0)}
                  onChangeText={(t) => updateAppField('advisorAdminFeePercent', parseFloat(t) || 0)}
                />
                <Text style={styles.fieldHint}>Deducted from Doctor Fee before crediting Doctor Wallet (default 10%, e.g. ₹200 → ₹180 credited)</Text>
              </View>
            </View>
          </View>
        )}

        {/* 3. Farmer Referral Rewards */}
        {isVisible('REFERRAL_REWARDS') && (
          <View style={[styles.card, { backgroundColor: cardBg, borderColor: cardBorder }]}>
            <View style={styles.cardHeader}>
              <View style={[styles.iconBox, { backgroundColor: '#fef3c7' }]}>
                <Ionicons name="gift" size={20} color="#d97706" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, { color: textColor }]}>Farmer Referral & Welcome Rewards</Text>
                <Text style={[styles.cardSub, { color: subTextColor }]}>
                  Instant signup wallet credits and bonuses for inviting new farmers
                </Text>
              </View>
            </View>

            <View style={styles.fieldsGrid}>
              <View style={styles.fieldItem}>
                <Text style={[styles.label, { color: textColor }]}>New Farmer Welcome Bonus (₹)</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                  keyboardType="numeric"
                  value={String(appForm.newUserSignupBonusAmount ?? 10)}
                  onChangeText={(t) => updateAppField('newUserSignupBonusAmount', parseFloat(t) || 0)}
                />
                <Text style={styles.fieldHint}>Credited to new farmer wallet immediately on registration</Text>
              </View>

              <View style={styles.fieldItem}>
                <Text style={[styles.label, { color: textColor }]}>Referrer Farmer Bonus (₹)</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                  keyboardType="numeric"
                  value={String(appForm.referralSignupBonusAmount ?? 10)}
                  onChangeText={(t) => updateAppField('referralSignupBonusAmount', parseFloat(t) || 0)}
                />
                <Text style={styles.fieldHint}>Credited to referring farmer when their contact joins</Text>
              </View>

              <View style={styles.fieldItem}>
                <Text style={[styles.label, { color: textColor }]}>Paid Plan Upgrade Bonus (₹)</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                  keyboardType="numeric"
                  value={String(appForm.referralPaidPlanBonusAmount ?? 50)}
                  onChangeText={(t) => updateAppField('referralPaidPlanBonusAmount', parseFloat(t) || 0)}
                />
                <Text style={styles.fieldHint}>Reward when referred user buys their first subscription</Text>
              </View>
            </View>

            {/* Seasonal Referral Scheme */}
            <View style={[styles.subSchemeBox, { backgroundColor: isLight ? '#fffbeb' : '#1c1917', borderColor: '#fde68a' }]}>
              <View style={styles.toggleRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.toggleLabel, { color: textColor }]}>Seasonal Promotional Referral Campaign</Text>
                  <Text style={[styles.toggleSub, { color: subTextColor }]}>
                    Override standard rewards with a limited-time bonus scheme
                  </Text>
                </View>
                <Switch
                  value={Boolean(appForm.referralOfferSchemeEnabled)}
                  onValueChange={(v) => updateAppField('referralOfferSchemeEnabled', v)}
                  trackColor={{ false: '#475569', true: '#d97706' }}
                />
              </View>

              {appForm.referralOfferSchemeEnabled && (
                <View style={[styles.fieldsGrid, { marginTop: 12 }]}>
                  <View style={styles.fieldItem}>
                    <Text style={[styles.label, { color: textColor }]}>Campaign Scheme Name</Text>
                    <TextInput
                      style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                      value={appForm.referralOfferSchemeName || ''}
                      placeholder="e.g. Rabi Harvest Rewards 2026"
                      placeholderTextColor={subTextColor}
                      onChangeText={(t) => updateAppField('referralOfferSchemeName', t)}
                    />
                  </View>
                  <View style={styles.fieldItem}>
                    <Text style={[styles.label, { color: textColor }]}>Campaign Expiry Date</Text>
                    <TextInput
                      style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                      value={appForm.referralOfferExpiryDate || ''}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={subTextColor}
                      onChangeText={(t) => updateAppField('referralOfferExpiryDate', t)}
                    />
                  </View>
                  <View style={styles.fieldItem}>
                    <Text style={[styles.label, { color: textColor }]}>Campaign Referrer Bonus (₹)</Text>
                    <TextInput
                      style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                      keyboardType="numeric"
                      value={String(appForm.referralOfferReferrerBonus ?? 1)}
                      onChangeText={(t) => updateAppField('referralOfferReferrerBonus', parseFloat(t) || 0)}
                    />
                  </View>
                  <View style={styles.fieldItem}>
                    <Text style={[styles.label, { color: textColor }]}>Campaign New User Bonus (₹)</Text>
                    <TextInput
                      style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                      keyboardType="numeric"
                      value={String(appForm.referralOfferNewUserBonus ?? 5)}
                      onChangeText={(t) => updateAppField('referralOfferNewUserBonus', parseFloat(t) || 0)}
                    />
                  </View>
                </View>
              )}
            </View>
          </View>
        )}

        {/* 4. Discount Coupons & Market Deals Central Hub */}
        {isVisible('DISCOUNT_COUPONS') && (
          <View style={[styles.card, { backgroundColor: cardBg, borderColor: cardBorder }]}>
            <View style={styles.cardHeader}>
              <View style={[styles.iconBox, { backgroundColor: '#f3e8ff' }]}>
                <Ionicons name="pricetag" size={20} color="#9333ea" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, { color: textColor }]}>Promo Vouchers & Market Deals</Text>
                <Text style={[styles.cardSub, { color: subTextColor }]}>
                  Platform discount coupons, seed vouchers and AgriStore flash deals
                </Text>
              </View>
            </View>

            {/* Quick Stats Grid */}
            <View style={[styles.statsRow, !isDesktop && styles.statsRowMobile]}>
              <View style={[styles.statBox, { backgroundColor: isLight ? '#f8fafc' : '#0f172a', borderColor: cardBorder }]}>
                <Ionicons name="ticket-outline" size={20} color="#9333ea" />
                <View>
                  <Text style={[styles.statValue, { color: textColor }]}>{totalCouponsCount}</Text>
                  <Text style={[styles.statLabel, { color: subTextColor }]}>Coupons & Passes Active</Text>
                </View>
              </View>

              <View style={[styles.statBox, { backgroundColor: isLight ? '#f8fafc' : '#0f172a', borderColor: cardBorder }]}>
                <Ionicons name="flash-outline" size={20} color="#f59e0b" />
                <View>
                  <Text style={[styles.statValue, { color: textColor }]}>Live Deals</Text>
                  <Text style={[styles.statLabel, { color: subTextColor }]}>AgriStore Flash Offers</Text>
                </View>
              </View>
            </View>

            {/* Action Launchers */}
            <View style={[styles.launchersGrid, isDesktop && styles.launchersGridDesktop]}>
              <TouchableOpacity
                style={[styles.launcherCard, { backgroundColor: isLight ? '#ffffff' : '#1e293b', borderColor: cardBorder }]}
                onPress={() => router.push('/admin/(tabs)/super-coupons' as any)}
              >
                <View style={[styles.launcherIcon, { backgroundColor: isLight ? '#f3e8ff' : '#3b0764' }]}>
                  <Ionicons name="ticket" size={22} color="#9333ea" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.launcherTitle, { color: textColor }]}>Coupons & Subscription Passes</Text>
                  <Text style={[styles.launcherDesc, { color: subTextColor }]}>
                    Create promo codes, grant plan days, and issue partner coupon batches
                  </Text>
                </View>
                <Ionicons name="arrow-forward" size={18} color="#9333ea" />
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.launcherCard, { backgroundColor: isLight ? '#ffffff' : '#1e293b', borderColor: cardBorder }]}
                onPress={() => router.push('/admin/(tabs)/admin-offers' as any)}
              >
                <View style={[styles.launcherIcon, { backgroundColor: isLight ? '#fef3c7' : '#78350f' }]}>
                  <Ionicons name="flash" size={22} color="#d97706" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.launcherTitle, { color: textColor }]}>Market Offers & Flash Deals</Text>
                  <Text style={[styles.launcherDesc, { color: subTextColor }]}>
                    Configure flash sales, bundle discounts, and promotional banners
                  </Text>
                </View>
                <Ionicons name="arrow-forward" size={18} color="#d97706" />
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>

      {/* Pricing Edit Modal */}
      {editingPricing && (
        <Modal transparent animationType="fade" visible={Boolean(editingPricing)}>
          <View style={styles.modalOverlay}>
            <View style={[styles.modalCard, { backgroundColor: cardBg, borderColor: cardBorder }]}>
              <View style={styles.modalHeader}>
                <View>
                  <Text style={[styles.modalTitle, { color: textColor }]}>
                    Edit Pricing: {editingPricing.plan}
                  </Text>
                  <Text style={[styles.modalSub, { color: subTextColor }]}>
                    Adjust duration, subscriber price, and partner commission
                  </Text>
                </View>
                <TouchableOpacity onPress={() => setEditingPricing(null)}>
                  <Ionicons name="close" size={22} color={subTextColor} />
                </TouchableOpacity>
              </View>

              <View style={{ gap: 12, marginTop: 16 }}>
                <View>
                  <Text style={[styles.label, { color: textColor }]}>Billing Period (Days)</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                    keyboardType="numeric"
                    value={editDays}
                    onChangeText={setEditDays}
                  />
                </View>

                <View>
                  <Text style={[styles.label, { color: textColor }]}>Price (₹)</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                    keyboardType="numeric"
                    value={editPrice}
                    onChangeText={setEditPrice}
                  />
                </View>

                <View>
                  <Text style={[styles.label, { color: textColor }]}>MRP (₹)</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                    keyboardType="numeric"
                    value={editMrp}
                    onChangeText={setEditMrp}
                  />
                </View>

                <View>
                  <Text style={[styles.label, { color: textColor }]}>
                    Partner Share ({editingPricing.partnerShareType === 'PERCENTAGE' ? '%' : '₹'})
                  </Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: innerBg, borderColor: cardBorder, color: textColor }]}
                    keyboardType="numeric"
                    value={editPartnerShare}
                    onChangeText={setEditPartnerShare}
                  />
                </View>
              </View>

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={[styles.modalCancelBtn, { borderColor: cardBorder }]}
                  onPress={() => setEditingPricing(null)}
                >
                  <Text style={[styles.modalCancelText, { color: subTextColor }]}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.modalSaveBtn, isSavingPricing && { opacity: 0.7 }]}
                  onPress={handleSavePricing}
                  disabled={isSavingPricing}
                >
                  {isSavingPricing ? (
                    <ActivityIndicator size="small" color="#ffffff" />
                  ) : (
                    <Text style={styles.modalSaveText}>Update Pricing</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    paddingBottom: 40,
  },
  toastContainer: {
    position: 'absolute',
    top: 10,
    right: 10,
    zIndex: 9999,
  },
  toastCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#0f172a',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#334155',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  toastText: {
    color: '#f8fafc',
    fontSize: 13,
    fontWeight: '600',
  },
  topBarCard: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: 16,
    marginBottom: 16,
    justifyContent: 'space-between',
    gap: 12,
  },
  topBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  topBarIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarTitle: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  topBarSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  syncBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
  },
  syncDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#16a34a',
  },
  syncText: {
    fontSize: 11,
    fontWeight: '700',
  },
  topBarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#9333ea',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
  },
  saveBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  categoryPillsWrap: {
    marginBottom: 16,
  },
  categoryPillsScroll: {
    gap: 8,
    paddingVertical: 4,
  },
  categoryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  categoryPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  card: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: 16,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  cardSub: {
    fontSize: 12,
    marginTop: 2,
  },
  sectionSubtitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  smallLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  toggleLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  toggleSub: {
    fontSize: 11,
    marginTop: 2,
  },
  fieldsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  fieldItem: {
    flex: 1,
    minWidth: 240,
    gap: 4,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
  },
  fieldHint: {
    fontSize: 11,
    color: '#94a3b8',
    marginTop: 2,
  },
  pricingGrid: {
    gap: 10,
  },
  pricingGridDesktop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  pricingCard: {
    flex: 1,
    minWidth: 200,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 12,
  },
  planBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#9333ea',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    marginBottom: 4,
  },
  planBadgeText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
  },
  pricingPeriod: {
    fontSize: 12,
    fontWeight: '600',
  },
  pricingPrice: {
    fontSize: 18,
    fontWeight: '800',
  },
  pricingMrp: {
    fontSize: 12,
    textDecorationLine: 'line-through',
  },
  editIconBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBox: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: RADIUS.md,
    padding: 20,
    alignItems: 'center',
  },
  subSchemeBox: {
    marginTop: 16,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 12,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  statsRowMobile: {
    flexDirection: 'column',
  },
  statBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  statValue: {
    fontSize: 18,
    fontWeight: '800',
  },
  statLabel: {
    fontSize: 12,
  },
  launchersGrid: {
    gap: 12,
  },
  launchersGridDesktop: {
    flexDirection: 'row',
  },
  launcherCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  launcherIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  launcherTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  launcherDesc: {
    fontSize: 11,
    marginTop: 2,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 440,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  modalSub: {
    fontSize: 12,
    marginTop: 2,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 20,
  },
  modalCancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  modalCancelText: {
    fontSize: 13,
    fontWeight: '600',
  },
  modalSaveBtn: {
    backgroundColor: '#9333ea',
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: RADIUS.md,
  },
  modalSaveText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
});

