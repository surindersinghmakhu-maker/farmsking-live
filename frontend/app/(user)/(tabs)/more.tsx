import { BrandLogo } from '@/src/components/BrandLogo';
import { useState, useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Modal, Linking, ActivityIndicator, TextInput, Alert, RefreshControl, Share } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useAuth } from '@/src/store/auth-context';
import { useRole } from '@/src/store/role-context';
import { useLanguage } from '@/src/store/language-context';
import { RoleThemes } from '@/constants/Colors';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { LanguagePickerModal } from '@/src/components/LanguagePickerModal';
import { TranslationKey, LANGUAGE_OPTIONS } from '@/src/constants/translations';
import { useAppSettings, useSupportContact, useUpdateAppSettings } from '@/src/hooks/useAppSettings';
import { useAdminDocsList, useDownloadAdminDoc } from '@/src/hooks/useFarmerPlan';
import { Avatar } from '@/src/components/Avatar';
import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { uploadPhoto } from '@/src/api/uploads.api';
import { apiClient } from '@/src/api/client';
import { deleteMyAccount, becomeFarmer, becomeGardener } from '@/src/api/users.api';
import { SwitchDashboardSection } from '@/src/components/SwitchDashboardSection';
import { SupervisorManagementModal } from '@/src/components/SupervisorManagementModal';
import { showToastError } from '@/src/components/GlobalToastHost';
import { DeleteAccountModal } from '@/src/components/DeleteAccountModal';
import { ContactUsModal, AboutFarmsKingModal } from '@/src/components/MoreInfoModals';
import { NotificationPreferencesModal } from '@/src/components/NotificationPreferencesModal';
import { FarmerPlanUpgradeModal } from '@/src/components/FarmerPlanUpgradeModal';
import { buildReferralShareLinksFooter } from '@/src/utils/referralTracking';
import Constants from 'expo-constants';
import { CaptchaChallenge, CaptchaRef } from '@/src/components/CaptchaChallenge';
import { useExecutiveTheme, EXECUTIVE_THEME_CONFIG, ExecutiveTheme } from '@/src/store/theme-context';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { usePullToRefresh } from '@/src/hooks/usePullToRefresh';

const theme = RoleThemes.FARMER;
const AI_LEAF_SCANNER_VISIBLE = true;
const AI_LEAF_SCANNER_ENABLED = false;

const getCleanMobile = (mobile?: string | null) => {
  if (!mobile || mobile.startsWith('G_')) return '';
  return mobile;
};

type AccountItem = { key: TranslationKey; label: string; icon: keyof typeof Ionicons.glyphMap; href?: string };

const MY_PROFILE_ITEM: AccountItem = { key: 'myProfile', label: 'My Profile', icon: 'person-outline', href: '/profile?tab=PROFILE' };
const CHANGE_PASSWORD_ITEM: AccountItem = { key: 'changePassword' as any, label: 'Change Login Password', icon: 'key-outline', href: '/profile?tab=PROFILE&openPassword=true' };
const MY_ADDRESSES_ITEM: AccountItem = { key: 'myAddresses' as any, label: 'My Addresses', icon: 'location-outline', href: '/profile?tab=ADDRESSES' };
const NOTIFICATIONS_ITEM: AccountItem = { key: 'notifications', label: 'Notification & Weather Preferences', icon: 'notifications-outline', href: '/notification-settings' };
const FARMER_ONLY_ITEM: AccountItem = { key: 'editFarmProfile', label: 'Farmer Special Profile', icon: 'flask-outline', href: '/farmer-profile-setup' };
const FARMER_WALLET_ITEM: AccountItem = { key: 'royalWallet' as any, label: 'FarmsKing Wallet', icon: 'wallet-outline', href: '/wallet' };
const LABOUR_ITEM: AccountItem = { key: 'tabLabour' as any, label: 'Labour & Worker Management', icon: 'people-outline', href: '/(user)/(tabs)/records' };
const ADVISOR_PROFILE_ITEM: AccountItem = { key: 'advisorProfile', label: 'Advisor Profile', icon: 'briefcase-outline', href: '/advisor-profile' };

const ADVISOR_BUSINESS_ITEMS: { key: TranslationKey; label: string; icon: keyof typeof Ionicons.glyphMap; href?: string }[] = [
  { key: 'tabAdvisorWallet', label: 'Advisor Wallet', icon: 'wallet-outline', href: '/(partner)/(tabs)/wallet' },
];

const SHOP_ITEMS: { key: TranslationKey; label: string; icon: keyof typeof Ionicons.glyphMap; href?: string }[] = [
  { key: 'browseCategories', label: 'Browse Categories', icon: 'grid-outline', href: '/(user)/(tabs)/shop' },
  { key: 'myCart', label: 'My Cart', icon: 'cart-outline', href: '/(user)/(tabs)/cart' },
  { key: 'myOrders', label: 'My Orders', icon: 'receipt-outline', href: '/(user)/(tabs)/orders' },
];



export default function MoreScreen() {
  const { refreshing, onRefresh } = usePullToRefresh();
  const { user, logout, refreshUser } = useAuth();
  const { role, setRole } = useRole();
  const { executiveTheme, setExecutiveTheme, colors } = useExecutiveTheme();
  const { data: appSettings } = useAppSettings();
  const updateAppSettings = useUpdateAppSettings();
  const isAdminRole = role === 'ADMIN' || role === 'SUPER_ADMIN';
  const hasFarmerRole =
    role === 'FARMER' ||
    user?.role === 'FARMER' ||
    (Array.isArray(user?.roles) && user.roles.includes('FARMER')) ||
    isAdminRole;
  const isGardener =
    role === 'GARDENER' ||
    user?.role === 'GARDENER' ||
    (Array.isArray(user?.roles) && user.roles.includes('GARDENER'));
  // Active-role flags ensure users holding multiple roles see Garden-only copy when switched to Garden mode
  const isActiveGardener = role === 'GARDENER';
  const isActiveGardenAdvisor = role === 'GARDEN_ADVISOR';
  const isActiveGardenMode = isActiveGardener || isActiveGardenAdvisor;
  const brandLogoUri = appSettings?.logoUrl ?? null;
  const { language, setLanguage, billsInSelectedLanguage, setBillsInSelectedLanguage, t } = useLanguage();
  const router = useRouter();

  // Self-Service Role Upgrade State ("I am also")
  const [isUpgradingRole, setIsUpgradingRole] = useState(false);

  const handleChooseRole = async (chosenRole: 'FARMER' | 'GARDENER') => {
    setIsUpgradingRole(true);
    try {
      if (chosenRole === 'FARMER') {
        await becomeFarmer();
      } else {
        await becomeGardener();
      }
      await refreshUser();
      setRole(chosenRole);
      Alert.alert(
        'Profile Activated ✅',
        chosenRole === 'FARMER'
          ? 'Welcome to the Farmer experience! Your farm tools, crops, and ledger records are now active.'
          : 'Welcome to the Gardener experience! Your garden care, plant health, and nursery tools are now active.'
      );
    } catch (err: any) {
      Alert.alert('Activation Error', err?.response?.data?.message || err?.message || 'Could not activate role. Please try again.');
    } finally {
      setIsUpgradingRole(false);
    }
  };
  const [showServerModal, setShowServerModal] = useState(false);
  const [showLanguageModal, setShowLanguageModal] = useState(false);
  const [showGuidesModal, setShowGuidesModal] = useState(false);
  const [showAboutModal, setShowAboutModal] = useState(false);
  const [showSupervisorModal, setShowSupervisorModal] = useState(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [showDeleteConfirmModal, setShowDeleteConfirmModal] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const captchaRef = useRef<CaptchaRef>(null);
  const [deleteKingIdInput, setDeleteKingIdInput] = useState('');
  const [deleteCaptchaError, setDeleteCaptchaError] = useState<string | null>(null);
  const [isSecurityVerified, setIsSecurityVerified] = useState(false);
  const [contactModalMode, setContactModalMode] = useState<'SUPPORT' | 'CONTACT' | null>(null);
  const [showContactUsModal, setShowContactUsModal] = useState(false);
  const [showAboutFarmsKingModal, setShowAboutFarmsKingModal] = useState(false);
  const [showNotifPrefsModal, setShowNotifPrefsModal] = useState(false);
  const [showFarmerPlansModal, setShowFarmerPlansModal] = useState(false);
  const appVersion = Constants.expoConfig?.version || '3.0.1';

  const handleShareApp = async () => {
    try {
      const myKingId = user?.kingId || '';
      const linksBlock = myKingId
        ? buildReferralShareLinksFooter(myKingId)
        : 'Download or visit: https://farmsking.in';
      const inviteLine = myKingId ? `\nMy Invite Code (King ID): ${myKingId}\n` : '\n';
      await Share.share({
        message: isActiveGardenMode
          ? `Join me on FarmsKing — plant care logs, watering schedules, garden consultants & weather alerts.${inviteLine}${linksBlock}`
          : `Join me on FarmsKing — farm records, crop doctors, live mandi rates & weather alerts.${inviteLine}${linksBlock}`,
      });
    } catch {}
  };

  const handleRateApp = () => {
    Linking.openURL('https://play.google.com/store/apps/details?id=com.farmsking.app').catch(() => {});
  };
  const [isAccountExpanded, setIsAccountExpanded] = useState(false);
  const [isAppThemesExpanded, setIsAppThemesExpanded] = useState(false);
  const [isSmartToolsExpanded, setIsSmartToolsExpanded] = useState(false);
  const [isGroupVoiceCallEnabled, setIsGroupVoiceCallEnabled] = useState(true);

  const [deletePincodeInput, setDeletePincodeInput] = useState('');
  const [deletePasswordInput, setDeletePasswordInput] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteOtpInput, setDeleteOtpInput] = useState('');
  const [deleteGeneratedOtp, setDeleteGeneratedOtp] = useState('');
  const [isDeleteOtpSent, setIsDeleteOtpSent] = useState(false);
  const [isSendingDeleteOtp, setIsSendingDeleteOtp] = useState(false);
  const [deleteOtpTimer, setDeleteOtpTimer] = useState(0);
  const [deleteBotStatusText, setDeleteBotStatusText] = useState<string | null>(null);

  useEffect(() => {
    let interval: any = null;
    if (showDeleteConfirmModal && deleteOtpTimer > 0) {
      interval = setInterval(() => setDeleteOtpTimer((t) => t - 1), 1000);
    }
    return () => clearInterval(interval);
  }, [showDeleteConfirmModal, deleteOtpTimer]);

  const handleSendDeleteOtp = async () => {
    setIsSendingDeleteOtp(true);
    setDeleteCaptchaError(null);
    setDeleteBotStatusText(null);
    const targetMobile = getCleanMobile(user?.mobile) || deleteKingIdInput.trim();
    const cleanMobile = targetMobile.replace(/\D/g, '').slice(-10);

    const generatedCode = Math.floor(1000 + Math.random() * 9000).toString();
    setDeleteGeneratedOtp(generatedCode);

    try {
      if (cleanMobile.length === 10) {
        await apiClient.post('/auth/send-otp', { mobile: cleanMobile, otp: generatedCode });
        setDeleteBotStatusText(`🟢 4-digit OTP sent to WhatsApp (+91 ${cleanMobile})!`);
      } else {
        setDeleteBotStatusText(`🟢 OTP generated for verification!`);
      }
      setIsDeleteOtpSent(true);
      setDeleteOtpTimer(30);
    } catch {
      setDeleteBotStatusText(`⚡ Bot Offline — Verification OTP: ${generatedCode}`);
      setIsDeleteOtpSent(true);
      setDeleteOtpTimer(30);
    } finally {
      setIsSendingDeleteOtp(false);
    }
  };

  const handleOpenDeleteModal = () => {
    setShowDeleteConfirmModal(true);
  };

  const showAdvisorBusinessSection =
    role === 'FARM_ADVISOR' || role === 'GARDEN_ADVISOR' || role === 'ADVISOR';

  const isFarmStaffRole =
    role === 'SUPERVISOR' ||
    role === 'LABOUR' ||
    user?.role === 'SUPERVISOR' ||
    user?.role === 'LABOUR' ||
    (Array.isArray(user?.roles) &&
      user.roles.some(
        (r: any) =>
          (r === 'SUPERVISOR' || r === 'LABOUR') &&
          !(Array.isArray((user as any)?.deactivatedRoles) && (user as any).deactivatedRoles.includes(r)),
      ));

  const isOnlyCustomer =
    role === 'CUSTOMER' ||
    (user?.role === 'CUSTOMER' &&
      (!Array.isArray(user?.roles) ||
        user.roles.length === 0 ||
        user.roles.every((r: any) => r === 'CUSTOMER')));

  const accountItems: AccountItem[] = [
    MY_PROFILE_ITEM,
    CHANGE_PASSWORD_ITEM,
    MY_ADDRESSES_ITEM,
    ...(hasFarmerRole && !isActiveGardenMode ? [FARMER_ONLY_ITEM] : []),
    NOTIFICATIONS_ITEM,
    ...(role === 'FARM_ADVISOR' || role === 'GARDEN_ADVISOR' || role === 'ADVISOR'
      ? [
          {
            key: 'tabAdvisorWallet' as any,
            label: isActiveGardenAdvisor ? 'Consultant Wallet & Payouts' : 'Advisor Wallet & Payouts',
            icon: 'wallet-outline' as const,
            href: '/(partner)/(tabs)/wallet',
          },
          ADVISOR_PROFILE_ITEM,
        ]
      : []),
    FARMER_WALLET_ITEM,
  ];

  return (
    <>
      <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        style={[styles.container, { backgroundColor: colors.bg }]}
        contentContainerStyle={{ paddingBottom: 110 }}
        showsVerticalScrollIndicator={false}
      >
        <LinearGradient
          colors={colors.headerGradient}
          style={styles.hero}
        >
          <View style={styles.heroRow}>
            <TouchableOpacity
              style={[
                styles.avatarCircle,
                {
                  borderColor: colors.isDark ? 'rgba(255,255,255,0.4)' : '#cbd5e1',
                  backgroundColor: colors.isDark ? 'rgba(255,255,255,0.18)' : '#f1f5f9',
                }
              ]}
              activeOpacity={0.85}
              onPress={() => router.push('/profile?tab=PROFILE')}
            >
              {user?.photoUrl ? (
                <Avatar uri={user.photoUrl} size={44} />
              ) : (
                <Ionicons name="person" size={20} color={colors.isDark ? '#ffffff' : '#0f172a'} />
              )}
            </TouchableOpacity>
            <View style={styles.heroInfo}>
              <Text style={[styles.name, { color: colors.isDark ? '#ffffff' : '#0f172a', textAlign: 'left' }]} numberOfLines={1} adjustsFontSizeToFit>{user?.name ?? t('farmsKingUser')}</Text>
              <View style={[
                styles.kingIdBadge,
                {
                  maxWidth: '100%',
                  backgroundColor: colors.isDark ? 'rgba(255,255,255,0.18)' : '#f1f5f9',
                  borderWidth: colors.isDark ? 0 : 1,
                  borderColor: '#cbd5e1',
                }
              ]}>
                <Ionicons name="key-outline" size={11} color={colors.isDark ? '#ffffff' : '#0f172a'} />
                <Text style={[styles.kingIdText, { color: colors.isDark ? '#ffffff' : '#0f172a', flexShrink: 1 }]} numberOfLines={1} adjustsFontSizeToFit>
                  KING ID: {user?.kingId ?? 'N/A'}{getCleanMobile(user?.mobile) ? ` · 📞 ${getCleanMobile(user?.mobile)}` : ''}
                </Text>
              </View>
            </View>
            {/* Always-visible quick Log Out button on right of compact More profile bar */}
            <TouchableOpacity
              style={styles.heroLogoutBtn}
              activeOpacity={0.8}
              onPress={() => logout()}
              accessibilityLabel="Logout"
            >
              <Ionicons name="log-out-outline" size={14} color="#fecaca" />
              <Text style={styles.heroLogoutText}>{t('logout')}</Text>
            </TouchableOpacity>
          </View>
        </LinearGradient>

        <View style={styles.body}>
          {/* Dashboard Switcher — Partner add-role card is disabled in Client login */}
          <SwitchDashboardSection allowAddPartnerRole={false} />

          {/* 🌾 FARMER / REGULAR USER MORE MENU */}
          


          {/* 🌟 "I am also" Section: strictly shown only when user does NOT have Farmer, Gardener, Supervisor, or Labour role */}
          {!hasFarmerRole && !isGardener && !isFarmStaffRole && (
            <View style={styles.section}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>I am also</Text>
                <View style={{ backgroundColor: colors.isDark ? 'rgba(16, 185, 129, 0.15)' : '#ecfdf5', borderColor: '#a7f3d0', borderWidth: 1, paddingHorizontal: 8, paddingVertical: 2, borderRadius: RADIUS.pill }}>
                  <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#059669' }}>Upgrade Profile</Text>
                </View>
              </View>

              <View style={[styles.sectionCard, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, padding: 14, gap: 12 }]}>
                <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: colors.textMuted, lineHeight: 18 }}>
                  Unlock dedicated agronomy tools, crop health diagnostics, and smart management by selecting your secondary profile:
                </Text>

                <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                  {/* Option 1: Farmer */}
                  <TouchableOpacity
                    style={{
                      flex: 1,
                      minWidth: 140,
                      backgroundColor: colors.isDark ? 'rgba(21, 128, 61, 0.15)' : '#f0fdf4',
                      borderColor: colors.isDark ? '#15803d' : '#86efac',
                      borderWidth: 1.5,
                      borderRadius: RADIUS.lg,
                      padding: 12,
                      gap: 6,
                    }}
                    activeOpacity={0.85}
                    disabled={isUpgradingRole}
                    onPress={() => handleChooseRole('FARMER')}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: '#15803d', alignItems: 'center', justifyContent: 'center' }}>
                        <Ionicons name="leaf" size={20} color="#ffffff" />
                      </View>
                      <View style={{ backgroundColor: '#dcfce7', paddingHorizontal: 7, paddingVertical: 2, borderRadius: RADIUS.pill }}>
                        <Text style={{ fontSize: 10, fontFamily: FONT.extraBold, color: '#16a34a' }}>+ ADD</Text>
                      </View>
                    </View>
                    <Text style={{ fontSize: 15, fontFamily: FONT.extraBold, color: colors.isDark ? '#ffffff' : '#0f172a' }}>Farmer</Text>
                    <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: colors.textMuted, lineHeight: 15 }}>
                      Crops, farm records, live mandi & satellite care
                    </Text>
                  </TouchableOpacity>

                  {/* Option 2: Gardener */}
                  <TouchableOpacity
                    style={{
                      flex: 1,
                      minWidth: 140,
                      backgroundColor: colors.isDark ? 'rgba(3, 105, 161, 0.15)' : '#f0f9ff',
                      borderColor: colors.isDark ? '#0284c7' : '#7dd3fc',
                      borderWidth: 1.5,
                      borderRadius: RADIUS.lg,
                      padding: 12,
                      gap: 6,
                    }}
                    activeOpacity={0.85}
                    disabled={isUpgradingRole}
                    onPress={() => handleChooseRole('GARDENER')}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: '#0284c7', alignItems: 'center', justifyContent: 'center' }}>
                        <Ionicons name="flower" size={20} color="#ffffff" />
                      </View>
                      <View style={{ backgroundColor: '#e0f2fe', paddingHorizontal: 7, paddingVertical: 2, borderRadius: RADIUS.pill }}>
                        <Text style={{ fontSize: 10, fontFamily: FONT.extraBold, color: '#0284c7' }}>+ ADD</Text>
                      </View>
                    </View>
                    <Text style={{ fontSize: 15, fontFamily: FONT.extraBold, color: colors.isDark ? '#ffffff' : '#0f172a' }}>Gardener</Text>
                    <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: colors.textMuted, lineHeight: 15 }}>
                      Gardens, home flora, terrace plants & care
                    </Text>
                  </TouchableOpacity>
                </View>

                {isUpgradingRole && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center', marginTop: 4 }}>
                    <ActivityIndicator size="small" color="#15803d" />
                    <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#15803d' }}>Activating profile & tools...</Text>
                  </View>
                )}
              </View>
            </View>
          )}

          {/* Account Section */}
              <View style={styles.section}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('accountSection')}</Text>
                <View style={[styles.sectionCard, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
                  {/* Account Sub-Items listed directly */}
                  {accountItems.map((item) => (
                    <TouchableOpacity key={item.key} style={[styles.row, { borderBottomColor: colors.cardBorder }]}
                      activeOpacity={0.7}
                      onPress={() => item.href && router.push(item.href as any)}
                    >
                      <View style={[styles.rowIconBg, !colors.isDark && { backgroundColor: '#f0fdf4' }]}>
                        <Ionicons name={item.icon} size={18} color={colors.isDark ? colors.primary : '#15803d'} />
                      </View>
                      <Text style={[styles.rowLabel, { color: colors.text }]}>{t(item.key, item.label)}</Text>
                      <Ionicons name="chevron-forward" size={18} color={colors.isDark ? '#64748b' : '#0f172a'} />
                    </TouchableOpacity>
                  ))}

                  {/* 🌐 Dedicated Language Selection Box inside Account Section */}
                  <View style={[styles.row, { borderBottomColor: colors.cardBorder, flexDirection: 'column', alignItems: 'stretch', gap: 10, paddingVertical: 12 }]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        <View style={[styles.rowIconBg, !colors.isDark && { backgroundColor: '#f0fdf4' }]}>
                          <Ionicons name="globe-outline" size={18} color={colors.isDark ? colors.primary : '#15803d'} />
                        </View>
                        <View>
                          <Text style={[styles.rowLabel, { color: colors.text }]}>{t('languageSwitchLabel', 'Language')}</Text>
                          <Text style={[styles.rowSubLabel, { color: colors.textMuted }]}>{t('languageSwitchSub', 'Select application language')}</Text>
                        </View>
                      </View>
                      <TouchableOpacity
                        style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.pill, backgroundColor: colors.isDark ? 'rgba(255,255,255,0.08)' : '#f1f5f9', borderWidth: 1, borderColor: colors.cardBorder }}
                        onPress={() => setShowLanguageModal(true)}
                        activeOpacity={0.75}
                      >
                        <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: colors.primary }}>More ›</Text>
                      </TouchableOpacity>
                    </View>

                    {/* Quick Switch Language Pills: Punjabi | Hindi | English */}
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <TouchableOpacity
                        style={[
                          styles.langOptionPill,
                          language === 'pa'
                            ? (colors.isDark ? styles.langOptionPillActiveDark : styles.langOptionPillActiveLight)
                            : (colors.isDark ? styles.langOptionPillInactiveDark : styles.langOptionPillInactiveLight),
                        ]}
                        activeOpacity={0.8}
                        onPress={() => setLanguage('pa')}
                      >
                        <Text style={[styles.langOptionPillText, language === 'pa' ? styles.langOptionPillTextActive : { color: colors.text }]}>
                          ਪੰਜਾਬੀ
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[
                          styles.langOptionPill,
                          language === 'hi'
                            ? (colors.isDark ? styles.langOptionPillActiveDark : styles.langOptionPillActiveLight)
                            : (colors.isDark ? styles.langOptionPillInactiveDark : styles.langOptionPillInactiveLight),
                        ]}
                        activeOpacity={0.8}
                        onPress={() => setLanguage('hi')}
                      >
                        <Text style={[styles.langOptionPillText, language === 'hi' ? styles.langOptionPillTextActive : { color: colors.text }]}>
                          हिंदी
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[
                          styles.langOptionPill,
                          language === 'en'
                            ? (colors.isDark ? styles.langOptionPillActiveDark : styles.langOptionPillActiveLight)
                            : (colors.isDark ? styles.langOptionPillInactiveDark : styles.langOptionPillInactiveLight),
                        ]}
                        activeOpacity={0.8}
                        onPress={() => setLanguage('en')}
                      >
                        <Text style={[styles.langOptionPillText, language === 'en' ? styles.langOptionPillTextActive : { color: colors.text }]}>
                          English
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {language !== 'en' && (
                      <View style={{ marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.cardBorder, gap: 6 }}>
                        <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: colors.textMuted }}>
                          {t('billsInSelectedLangLabel', 'Bills & Receipts Language')}
                        </Text>
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          <TouchableOpacity
                            style={[
                              styles.langOptionPill,
                              billsInSelectedLanguage
                                ? (colors.isDark ? styles.langOptionPillActiveDark : styles.langOptionPillActiveLight)
                                : (colors.isDark ? styles.langOptionPillInactiveDark : styles.langOptionPillInactiveLight),
                            ]}
                            activeOpacity={0.8}
                            onPress={() => setBillsInSelectedLanguage(true)}
                          >
                            <Text style={[styles.langOptionPillText, billsInSelectedLanguage ? styles.langOptionPillTextActive : { color: colors.text }]} numberOfLines={1}>
                              {t('billsLangOn', 'Selected Language')}
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[
                              styles.langOptionPill,
                              !billsInSelectedLanguage
                                ? (colors.isDark ? styles.langOptionPillActiveDark : styles.langOptionPillActiveLight)
                                : (colors.isDark ? styles.langOptionPillInactiveDark : styles.langOptionPillInactiveLight),
                            ]}
                            activeOpacity={0.8}
                            onPress={() => setBillsInSelectedLanguage(false)}
                          >
                            <Text style={[styles.langOptionPillText, !billsInSelectedLanguage ? styles.langOptionPillTextActive : { color: colors.text }]} numberOfLines={1}>
                              {t('billsLangOff', 'English Only')}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    )}
                  </View>

                  {/* 🛡️ Farm Supervisors Sub-Accounts (VIP Feature — Farmers only, hidden in Garden mode) */}
                  {!isOnlyCustomer && !isFarmStaffRole && !isActiveGardenMode && (
                    <TouchableOpacity style={[styles.row, { borderBottomColor: colors.cardBorder }]}
                      activeOpacity={0.7}
                      onPress={() => setShowSupervisorModal(true)}
                    >
                      <View style={[styles.rowIconBg, { backgroundColor: '#eef2ff' }]}>
                        <Ionicons name="shield-checkmark-outline" size={18} color="#4f46e5" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={[styles.rowLabel, { color: colors.text }]}>Supervisor Management</Text>
                          <View style={{ backgroundColor: '#f59e0b', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 3 }}>
                            <Text style={{ fontSize: 9, fontFamily: FONT.extraBold, color: '#ffffff' }}>VIP</Text>
                          </View>
                        </View>
                        <Text style={[styles.rowSubLabel, { color: colors.textMuted }]}>Add & Manage Supervisor Sub-Accounts</Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color="#64748b" />
                    </TouchableOpacity>
                  )}

                  {/* 🏪 DYNAMIC SELLER STORE / REGISTER STORE ITEM */}
                  {!isFarmStaffRole && (() => {
                    const isSellerRole = role === ('SELLER' as any) || user?.role === ('SELLER' as any) || (Array.isArray(user?.roles) && user.roles.includes('SELLER' as any)) || Boolean((user as any)?.isSeller) || Boolean((user as any)?.sellerStore);
                    return (
                      <TouchableOpacity
                        style={[styles.row, { borderBottomWidth: 0 }]}
                        activeOpacity={0.8}
                        onPress={() => {
                          if (isSellerRole) {
                            router.push('/seller-dashboard');
                          } else {
                            // Open seller registration on the website in the browser instead of the in-app form
                            Linking.openURL('https://farmsking.in/seller-dashboard').catch(() => {});
                          }
                        }}
                      >
                        <View style={[styles.rowIconBg, { backgroundColor: isSellerRole ? '#d1fae5' : '#fef3c7' }]}>
                          <Ionicons
                            name={isSellerRole ? 'storefront-outline' : 'leaf-outline'}
                            size={18}
                            color={isSellerRole ? '#059669' : '#d97706'}
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.rowLabel, { color: colors.text }]}>
                            {isSellerRole ? '🏪 Seller Portal' : '🌾 Register as Seller'}
                          </Text>
                          <Text style={[styles.rowSubLabel, { color: colors.textMuted }]}>
                            {isSellerRole
                              ? 'Add Products, Manage Orders & Cashfree Payouts'
                              : isActiveGardenMode
                                ? 'Start Selling Plants, Seeds, Pots & Garden Care Pan-India'
                                : 'Start Selling Farm Produce, Seeds & Organics Pan-India'}
                          </Text>
                        </View>
                        <View
                          style={{
                            backgroundColor: isSellerRole ? '#059669' : '#d97706',
                            paddingHorizontal: 10,
                            paddingVertical: 4,
                            borderRadius: RADIUS.pill,
                          }}
                        >
                          <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#ffffff' }}>
                            {isSellerRole ? 'Seller Portal' : 'Register Free'}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })()}
                </View>
              </View>

              {/* Dedicated App Parts: Gardening tools take precedence in active Gardener mode */}
              {isActiveGardener ? (
                <View style={styles.section}>
                  <Text style={[styles.sectionTitle, { color: colors.text }]}>GARDENING &amp; PLANT CARE</Text>
                  <View style={[styles.sectionCard, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
                    <TouchableOpacity
                      style={[styles.row, { borderBottomColor: colors.cardBorder }]}
                      activeOpacity={0.7}
                      onPress={() => router.push('/(user)/(tabs)/garden' as any)}
                    >
                      <View style={[styles.rowIconBg, { backgroundColor: '#dcfce7' }]}>
                        <Ionicons name="leaf-outline" size={18} color="#16a34a" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.rowLabel, { color: colors.text }]}>My Plantings</Text>
                        <Text style={[styles.rowSubLabel, { color: colors.textMuted }]}>Plants, Trees, Gardens, Logs &amp; Balance</Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color="#64748b" />
                    </TouchableOpacity>

                    {AI_LEAF_SCANNER_VISIBLE ? (
                      <TouchableOpacity
                        style={[
                          styles.row,
                          { borderBottomColor: colors.cardBorder },
                          !AI_LEAF_SCANNER_ENABLED && { opacity: 0.52 },
                        ]}
                        disabled={!AI_LEAF_SCANNER_ENABLED}
                        activeOpacity={0.7}
                        onPress={() => {
                          if (!AI_LEAF_SCANNER_ENABLED) return;
                          router.push('/(user)/(tabs)/crop-disease-scanner' as any);
                        }}
                      >
                        <View style={[styles.rowIconBg, { backgroundColor: AI_LEAF_SCANNER_ENABLED ? '#e0f2fe' : '#e2e8f0' }]}>
                          <Ionicons name="scan-outline" size={18} color={AI_LEAF_SCANNER_ENABLED ? '#0284c7' : '#64748b'} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.rowLabel, { color: colors.text }]}>AI Leaf Scan</Text>
                          <Text style={[styles.rowSubLabel, { color: colors.textMuted }]}>
                            {AI_LEAF_SCANNER_ENABLED ? 'Scan Plant Leaf for Instant Care & Tips' : 'Currently disabled'}
                          </Text>
                        </View>
                        <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999, backgroundColor: AI_LEAF_SCANNER_ENABLED ? 'transparent' : '#cbd5e1' }}>
                          {AI_LEAF_SCANNER_ENABLED ? (
                            <Ionicons name="chevron-forward" size={18} color="#64748b" />
                          ) : (
                            <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#475569' }}>Disabled</Text>
                          )}
                        </View>
                      </TouchableOpacity>
                    ) : null}

                    <TouchableOpacity
                      style={[styles.row, { borderBottomWidth: 0 }]}
                      activeOpacity={0.7}
                      onPress={() => router.push('/garden/advisors')}
                    >
                      <View style={[styles.rowIconBg, { backgroundColor: '#fef3c7' }]}>
                        <Ionicons name="school-outline" size={18} color="#d97706" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.rowLabel, { color: colors.text }]}>Get Consult (Consultants)</Text>
                        <Text style={[styles.rowSubLabel, { color: colors.textMuted }]}>Connect with Certified Consultants for Plant Care</Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color="#64748b" />
                    </TouchableOpacity>
                  </View>
                </View>
              ) : hasFarmerRole && !isActiveGardenAdvisor ? (
                <View style={styles.section}>
                  <Text style={[styles.sectionTitle, { color: colors.text }]}>FARMSKING APP PLANS</Text>
                  <View style={[styles.sectionCard, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
                    <TouchableOpacity style={[styles.row, { borderBottomColor: colors.cardBorder }]}
                      activeOpacity={0.7}
                      onPress={() => setShowFarmerPlansModal(true)}
                    >
                      <View style={[styles.rowIconBg, { backgroundColor: '#fef3c7' }]}>
                        <Ionicons name="ribbon-outline" size={18} color="#d97706" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.rowLabel, { color: colors.text }]}>FarmsKing App Plans</Text>
                        <Text style={[styles.rowSubLabel, { color: colors.textMuted }]}>Compare Farmer Plan features &amp; upgrades</Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color="#64748b" />
                    </TouchableOpacity>

                    <TouchableOpacity style={[styles.row, { borderBottomWidth: 0 }]}
                      activeOpacity={0.7}
                      onPress={() => router.push('/(user)/(tabs)/crop-disease-scanner' as any)}
                    >
                      <View style={[styles.rowIconBg, { backgroundColor: '#e0f2fe' }]}>
                        <Ionicons name="scan-outline" size={18} color="#0284c7" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.rowLabel, { color: colors.text }]}>AI Crop Disease Scanner</Text>
                        <Text style={[styles.rowSubLabel, { color: colors.textMuted }]}>Scan Leaf Photo for Instant Disease & Dosage</Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color="#64748b" />
                    </TouchableOpacity>
                  </View>
                </View>
              ) : isGardener && !isActiveGardenAdvisor ? (
                <View style={styles.section}>
                  <Text style={[styles.sectionTitle, { color: colors.text }]}>GARDENING &amp; ADVISORY</Text>
                  <View style={[styles.sectionCard, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
                    <TouchableOpacity
                      style={[styles.row, { borderBottomWidth: 0 }]}
                      activeOpacity={0.7}
                      onPress={() => router.push('/garden/advisors')}
                    >
                      <View style={[styles.rowIconBg, { backgroundColor: '#dcfce7' }]}>
                        <Ionicons name="school-outline" size={18} color="#16a34a" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.rowLabel, { color: colors.text }]}>Get Consult (Consultants)</Text>
                        <Text style={[styles.rowSubLabel, { color: colors.textMuted }]}>Connect with Certified Consultants for Plant Care</Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color="#64748b" />
                    </TouchableOpacity>
                  </View>
                </View>
              ) : null}

              {/* 💼 Dedicated Advisor Business & Earnings Section */}
              {showAdvisorBusinessSection ? (
                <View style={styles.section}>
                  <Text style={[styles.sectionTitle, { color: colors.text }]}>
                    {isActiveGardenAdvisor ? '💼 CONSULTANT BUSINESS & EARNINGS' : '💼 ADVISOR BUSINESS & EARNINGS'}
                  </Text>
                  <View style={[styles.sectionCard, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
                    <TouchableOpacity
                      style={[styles.row, { borderBottomColor: colors.cardBorder }]}
                      activeOpacity={0.7}
                      onPress={() => router.push('/(partner)/(tabs)/wallet' as any)}
                    >
                      <View style={[styles.rowIconBg, { backgroundColor: '#fef3c7' }]}>
                        <Ionicons name="wallet-outline" size={18} color="#d97706" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.rowLabel, { color: colors.text }]}>
                          {isActiveGardenAdvisor ? '💳 Consultant Wallet & Payouts' : '💳 Advisor Wallet & Payouts'}
                        </Text>
                        <Text style={[styles.rowSubLabel, { color: colors.textMuted }]}>View Consultation Earnings, Commission & Bank Payouts</Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color="#64748b" />
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.row, { borderBottomColor: colors.cardBorder }]}
                      activeOpacity={0.7}
                      onPress={() => router.push('/advisor-profile' as any)}
                    >
                      <View style={[styles.rowIconBg, { backgroundColor: '#dcfce7' }]}>
                        <Ionicons name="briefcase-outline" size={18} color="#16a34a" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.rowLabel, { color: colors.text }]}>
                          {isActiveGardenAdvisor ? 'Consultant Profile & Plant Care Status' : '🩺 Advisor Profile & Agronomy Status'}
                        </Text>
                        <Text style={[styles.rowSubLabel, { color: colors.textMuted }]}>
                          {isActiveGardenAdvisor
                            ? 'Garden Specialization, Working Hours & Consultation Rate'
                            : 'Specialization, Working Hours & Consultation Rate'}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color="#64748b" />
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.row, { borderBottomWidth: 0 }]}
                      activeOpacity={0.7}
                      onPress={() => router.push('/my-commission' as any)}
                    >
                      <View style={[styles.rowIconBg, { backgroundColor: '#f3e8ff' }]}>
                        <Ionicons name="ribbon-outline" size={18} color="#7c3aed" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.rowLabel, { color: colors.text }]}>{t('myCommission', 'My Commission')}</Text>
                        <Text style={[styles.rowSubLabel, { color: colors.textMuted }]}>
                          {t('myCommissionSub', 'Referrals, linked hisab & commission earnings')}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color="#64748b" />
                    </TouchableOpacity>
                  </View>
                </View>
              ) : null}

          {/* Developer & Support Section */}
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('devSupportSection')}</Text>
            <View style={[styles.sectionCard, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
              {__DEV__ ? (
                <TouchableOpacity style={[styles.row, { borderBottomColor: colors.cardBorder }]}
                  activeOpacity={0.7}
                  onPress={() => setShowServerModal(true)}
                >
                  <View style={[styles.rowIconBg, { backgroundColor: '#dcfce7' }]}>
                    <Ionicons name="hardware-chip-outline" size={18} color="#16a34a" />
                  </View>
                  <Text style={[styles.rowLabel, { color: colors.text }]}>{t('serverIpConfig')}</Text>
                  <Ionicons name="chevron-forward" size={18} color="#64748b" />
                </TouchableOpacity>
              ) : null}


              {/* Unified Legal Row 1: Terms & Conditions (includes User Agreement, Refunds, Shipping & Sec 79 IT Act) */}
              <TouchableOpacity style={[styles.row, { borderBottomColor: colors.cardBorder }]}
                activeOpacity={0.7}
                onPress={() => router.push('/terms')}
              >
                <View style={[styles.rowIconBg, { backgroundColor: '#eff6ff' }]}>
                  <Ionicons name="document-text-outline" size={18} color="#2563eb" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowLabel, { color: colors.text }]}>Terms &amp; Conditions</Text>
                  <Text style={[styles.rowSubLabel, { color: colors.textMuted }]}>User Agreement, Refunds, Shipping &amp; Compliance</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#64748b" />
              </TouchableOpacity>

              {/* Unified Legal Row 2: Privacy Policy (in-app screen per Rule 18) */}
              <TouchableOpacity style={[styles.row, { borderBottomColor: colors.cardBorder }]}
                activeOpacity={0.7}
                onPress={() => router.push('/privacy-policy')}
              >
                <View style={[styles.rowIconBg, { backgroundColor: '#f0fdf4' }]}>
                  <Ionicons name="shield-checkmark-outline" size={18} color="#16a34a" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowLabel, { color: colors.text }]}>Privacy Policy</Text>
                  <Text style={[styles.rowSubLabel, { color: colors.textMuted }]}>Data Protection, DPDPA 2023 &amp; App Security</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#64748b" />
              </TouchableOpacity>

              {/* Notification Preferences Row */}
              <TouchableOpacity style={[styles.row, { borderBottomColor: colors.cardBorder }]} activeOpacity={0.7} onPress={() => setShowNotifPrefsModal(true)}>
                <View style={[styles.rowIconBg, { backgroundColor: '#fef3c7' }]}>
                  <Ionicons name="notifications-outline" size={18} color="#b45309" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowLabel, { color: colors.text }]}>Notification Preferences</Text>
                  <Text style={[styles.rowSubLabel, { color: colors.textMuted }]}>
                    {isActiveGardenMode
                      ? 'Watering, fertilizer, weather & consultant alerts'
                      : 'Spray, weather, doctor & mandi alerts'}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#64748b" />
              </TouchableOpacity>

              {/* Share FarmsKing App Row */}
              <TouchableOpacity style={[styles.row, { borderBottomColor: colors.cardBorder }]} activeOpacity={0.7} onPress={handleShareApp}>
                <View style={[styles.rowIconBg, { backgroundColor: '#e0e7ff' }]}>
                  <Ionicons name="share-social-outline" size={18} color="#4338ca" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowLabel, { color: colors.text }]}>Share FarmsKing App</Text>
                  <Text style={[styles.rowSubLabel, { color: colors.textMuted }]}>
                    {isActiveGardenMode
                      ? 'Invite fellow gardeners & plant lovers'
                      : 'Invite fellow farmers & friends'}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#64748b" />
              </TouchableOpacity>

              {/* Rate Us on Play Store Row */}
              <TouchableOpacity style={[styles.row, { borderBottomColor: colors.cardBorder }]} activeOpacity={0.7} onPress={handleRateApp}>
                <View style={[styles.rowIconBg, { backgroundColor: '#fef9c3' }]}>
                  <Ionicons name="star-outline" size={18} color="#ca8a04" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowLabel, { color: colors.text }]}>Rate Us on Play Store</Text>
                  <Text style={[styles.rowSubLabel, { color: colors.textMuted }]}>Support FarmsKing with your review</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#64748b" />
              </TouchableOpacity>

              {/* Contact Us Row */}
              <TouchableOpacity style={[styles.row, { borderBottomColor: colors.cardBorder }]} activeOpacity={0.7} onPress={() => setShowContactUsModal(true)}>
                <View style={[styles.rowIconBg, { backgroundColor: '#dcfce7' }]}>
                  <Ionicons name="call-outline" size={18} color="#15803d" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowLabel, { color: colors.text }]}>Contact Us</Text>
                  <Text style={[styles.rowSubLabel, { color: colors.textMuted }]}>Helpline, WhatsApp, email &amp; office address</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#64748b" />
              </TouchableOpacity>

              {/* About FarmsKing Row (with live app version) */}
              <TouchableOpacity style={[styles.row, { borderBottomWidth: 0 }]} activeOpacity={0.7} onPress={() => setShowAboutFarmsKingModal(true)}>
                <View style={[styles.rowIconBg, { backgroundColor: '#e0f2fe' }]}>
                  <Ionicons name="information-circle-outline" size={18} color="#0284c7" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowLabel, { color: colors.text }]}>About</Text>
                  <Text style={[styles.rowSubLabel, { color: colors.textMuted }]}>Version {appVersion} · Platform &amp; company info</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#64748b" />
              </TouchableOpacity>
            </View>
          </View>

          <TouchableOpacity style={styles.logoutButton} activeOpacity={0.8} onPress={() => logout()}>
            <Ionicons name="log-out-outline" size={19} color="#dc2626" />
            <Text style={styles.logoutText}>{t('logout')}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <LanguagePickerModal visible={showLanguageModal} onClose={() => setShowLanguageModal(false)} />

      <UserGuidesModal visible={showGuidesModal} onClose={() => setShowGuidesModal(false)} />

      <AdminInfoModal visible={showAboutModal} onClose={() => setShowAboutModal(false)} />

      <SupervisorManagementModal visible={showSupervisorModal} onClose={() => setShowSupervisorModal(false)} />

      <ContactModal mode={contactModalMode} onClose={() => setContactModalMode(null)} />

      <ContactUsModal visible={showContactUsModal} onClose={() => setShowContactUsModal(false)} />

      <AboutFarmsKingModal visible={showAboutFarmsKingModal} onClose={() => setShowAboutFarmsKingModal(false)} />

      <NotificationPreferencesModal visible={showNotifPrefsModal} onClose={() => setShowNotifPrefsModal(false)} />

      <FarmerPlanUpgradeModal
        visible={showFarmerPlansModal}
        onClose={() => setShowFarmerPlansModal(false)}
        tiers={['PRO', 'SMART', 'SUPER']}
      />

      {/* ── Privacy Policy Modal ───────────────────────────────── */}
      <Modal visible={showPrivacyModal} transparent animationType="slide" onRequestClose={() => setShowPrivacyModal(false)}>
        <View style={pModalStyles.overlay}>
          <View style={[pModalStyles.card, { maxHeight: '88%', maxWidth: 460 }]}>
            <View style={pModalStyles.header}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={pModalStyles.title}>🛡️ Privacy Policy & Data Security</Text>
                <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#64748b', marginTop: 1 }}>
                  Updated September 2026 · Google Play Developer Policy Compliant
                </Text>
              </View>
              <TouchableOpacity onPress={() => setShowPrivacyModal(false)}>
                <Ionicons name="close-circle" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ marginVertical: 10 }}>
              <Text style={pModalStyles.pHead}>1. Account & Profile Information We Collect</Text>
              <Text style={pModalStyles.pBody}>
                FarmsKing collects essential account information required to provide smart farming services:{"\n"}
                • Account Credentials: Mobile Number, Full Name, Unique King ID, Password Hash.{"\n"}
                • Location & Region: Postal PIN Code, Post Office Branch, District, State, and Village for localized weather alerts & mandi rates.{"\n"}
                • Farming Details: Soil Type, Water Source (Borewell/Canal), Spray Tank Capacity (Liters), Farm Area & Plot Boundaries.{"\n"}
                • Labour & Worker Management: Worker Names, Mobile Numbers, Daily Attendance, Work Entries & Payment Ledgers.
              </Text>

              <Text style={pModalStyles.pHead}>2. Media, Camera, Audio & AI Data</Text>
              <Text style={pModalStyles.pBody}>
                • Camera & Photo Library: Crop photos uploaded for AI Disease Scanner diagnosis, disease treatments, and profile avatars.{"\n"}
                • Microphone & Audio: Real-time audio stream used strictly during active Live Group Doctor Voice Calls. Audio is never recorded in the background.{"\n"}
                • Satellite Coordinates: Field boundary markers used solely for ISRO/Satellite Heatmap & Soil Moisture monitoring.
              </Text>

              <Text style={pModalStyles.pHead}>3. How We Use & Protect Your Data</Text>
              <Text style={pModalStyles.pBody}>
                Your data is exclusively used for AI crop disease diagnosis, localized weather warnings, spray schedule tracking, e-commerce order fulfillment, and wallet transaction credits.{"\n"}
                • End-to-End Encryption: All transmissions use 256-bit SSL/TLS HTTPS protocols.{"\n"}
                • Zero Data Sale: FarmsKing strictly DOES NOT sell or monetize your personal data to ad networks or third-party data brokers.
              </Text>

              <Text style={pModalStyles.pHead}>4. Account & Personal Data Deletion Rights</Text>
              <Text style={pModalStyles.pBody}>
                In strict compliance with Google Play Developer Policy, you have full control over your personal data:{"\n"}
                • In-App Instant Deletion: You can initiate complete account and personal data deletion directly using the "Delete Account & Purge Data" button at the bottom of this Privacy Policy.{"\n"}
                • 3-Step Verification: For security, deletion requires King ID, Postal PIN Code & Security Captcha verification.{"\n"}
                • Data Removal: Upon confirmation, your active profile, wallet records, and farm data are soft-deleted immediately and permanently purged from server nodes. You can also request deletion by emailing farmskingindia@gmail.com.
              </Text>

              <Text style={pModalStyles.pHead}>5. Third-Party Integrations</Text>
              <Text style={pModalStyles.pBody}>
                Data is shared strictly with authorized partners solely for service delivery: Cashfree, Razorpay, PhonePe & NPCI UPI Payment Gateways (for UPI transactions) and WhatsApp OTP SMS services for secure login verification.
              </Text>

              {/* 🗑️ Permanent Delete Account Card at the very bottom of Privacy Policy */}
              <View style={{ marginTop: 18, marginBottom: 10, padding: 14, backgroundColor: '#fef2f2', borderRadius: RADIUS.md, borderWidth: 1, borderColor: '#fca5a5' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <Ionicons name="trash-bin-outline" size={18} color="#dc2626" />
                  <Text style={{ fontSize: 13.5, fontFamily: FONT.bold, color: '#991b1b' }}>Permanent Account & Data Deletion</Text>
                </View>
                <Text style={{ fontSize: 11.5, fontFamily: FONT.regular, color: '#7f1d1d', lineHeight: 16, marginBottom: 10 }}>
                  In accordance with Google Play Developer Policy, you have the right to permanently purge your account, mobile identity, and all associated farm records at any time.
                </Text>
                <TouchableOpacity
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    backgroundColor: '#dc2626',
                    paddingVertical: 10,
                    paddingHorizontal: 14,
                    borderRadius: RADIUS.sm,
                  }}
                  activeOpacity={0.85}
                  onPress={() => {
                    setShowPrivacyModal(false);
                    handleOpenDeleteModal();
                  }}
                >
                  <Ionicons name="trash-outline" size={16} color="#ffffff" />
                  <Text style={{ color: '#ffffff', fontSize: 13, fontFamily: FONT.bold }}>Delete Account & Purge Data</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>

            <TouchableOpacity style={pModalStyles.closeBtn} onPress={() => setShowPrivacyModal(false)}>
              <Text style={pModalStyles.closeBtnText}>I Understand & Accept</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <DeleteAccountModal visible={showDeleteConfirmModal} onClose={() => setShowDeleteConfirmModal(false)} portal="USER" />
    </>
  );
}



function ContactModal({ mode, onClose }: { mode: 'SUPPORT' | 'CONTACT' | null; onClose: () => void }) {
  const { data: contact, isLoading } = useSupportContact();

  return (
    <Modal visible={mode !== null} transparent animationType="fade" onRequestClose={onClose}>
      <View style={contactStyles.overlay}>
        <View style={contactStyles.card}>
          <View style={contactStyles.header}>
            <Text style={contactStyles.title}>{mode === 'SUPPORT' ? 'Support' : 'Contact Us'}</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close-circle" size={22} color="#64748b" />
            </TouchableOpacity>
          </View>

          {isLoading ? (
            <ActivityIndicator color={theme.primary} style={{ marginVertical: 20 }} />
          ) : !contact ? (
            <Text style={contactStyles.emptyText}>Contact details are not available right now.</Text>
          ) : (
            <>
              <Text style={contactStyles.subText}>
                {mode === 'SUPPORT'
                  ? 'Need help? Reach out to our Super Admin support directly.'
                  : 'Official Contact Details'}
              </Text>
              <View style={{ backgroundColor: '#f8fafc', borderRadius: RADIUS.md, padding: 10, marginBottom: 12, borderWidth: 1, borderColor: '#e2e8f0' }}>
                <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                  Super Admin Profile
                </Text>
                <Text style={[contactStyles.name, { marginBottom: 0, marginTop: 2 }]}>{contact.name}</Text>
              </View>

              <TouchableOpacity
                style={contactStyles.row}
                activeOpacity={0.7}
                onPress={() => Linking.openURL(`tel:${contact.mobile}`)}
              >
                <View style={contactStyles.rowIconBg}>
                  <Ionicons name="call" size={16} color="#16a34a" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 10, fontFamily: FONT.medium, color: '#64748b' }}>Mobile Number</Text>
                  <Text style={contactStyles.rowText}>{contact.mobile}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="#cbd5e1" />
              </TouchableOpacity>

              <TouchableOpacity
                style={contactStyles.row}
                activeOpacity={0.7}
                onPress={() => Linking.openURL(`mailto:${contact.email || 'farmskingindia@gmail.com'}`)}
              >
                <View style={[contactStyles.rowIconBg, { backgroundColor: '#eff6ff' }]}>
                  <Ionicons name="mail" size={16} color="#2563eb" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 10, fontFamily: FONT.medium, color: '#64748b' }}>Email Address</Text>
                  <Text style={contactStyles.rowText}>{contact.email || 'farmskingindia@gmail.com'}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="#cbd5e1" />
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const contactStyles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 400, backgroundColor: '#ffffff', borderRadius: RADIUS.xl, padding: SPACING.lg },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  title: { fontSize: 16, fontFamily: FONT.extraBold, color: '#0f172a' },
  subText: { fontSize: 12.5, fontFamily: FONT.medium, color: '#64748b', marginBottom: 10 },
  name: { fontSize: 14, fontFamily: FONT.bold, color: '#0f172a', marginBottom: 10 },
  emptyText: { fontSize: 12.5, fontFamily: FONT.medium, color: '#94a3b8', marginVertical: 20, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#f1f5f9' },
  rowIconBg: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#f0fdf4', alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, fontSize: 13, fontFamily: FONT.semiBold, color: '#0f172a' },
});

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.bg },
  hero: { paddingHorizontal: 12, paddingVertical: 10 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  heroInfo: { flex: 1, minWidth: 0, gap: 3 },
  heroLogoutBtn: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(220, 38, 38, 0.22)',
    borderWidth: 1,
    borderColor: 'rgba(254, 202, 202, 0.45)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    zIndex: 10,
  },
  heroLogoutText: {
    color: '#ffffff',
    fontSize: 11,
    fontFamily: FONT.bold,
  },
  avatarCircle: {
    width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 2, borderColor: 'rgba(255,255,255,0.4)',
    alignItems: 'center', justifyContent: 'center', flexShrink: 0, overflow: 'hidden',
  },
  name: { color: '#fff', fontSize: 15, fontFamily: FONT.extraBold, letterSpacing: -0.2 },
  mobile: { color: 'rgba(255,255,255,0.85)', fontSize: 11.5, fontFamily: FONT.medium, marginTop: 1 },
  kingIdBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: RADIUS.pill,
    paddingHorizontal: 8, paddingVertical: 2,
  },
  kingIdText: { color: '#ffffff', fontSize: 10.5, fontFamily: FONT.bold, letterSpacing: 0.3 },
  body: { paddingHorizontal: 12, paddingTop: 12, paddingBottom: 96 },
  section: { marginBottom: 12 },
  sectionTitle: { fontSize: 11, fontFamily: FONT.extraBold, color: '#1e293b', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 5 },
  sectionCard: {
    backgroundColor: '#ffffff', borderRadius: RADIUS.lg, borderWidth: 1, borderColor: '#cbd5e1', ...premiumShadow('#0f172a', 'sm'),
  },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12,
    borderBottomWidth: 1, borderBottomColor: '#e2e8f0',
  },
  rowIconBg: {
    width: 32, height: 32, borderRadius: 10, backgroundColor: theme.primaryLight,
    alignItems: 'center', justifyContent: 'center',
  },
  rowLabel: { flex: 1, fontSize: 13.5, fontFamily: FONT.bold, color: '#0f172a' },
  rowSubLabel: { fontSize: 10.5, fontFamily: FONT.medium, color: '#334155', marginTop: 1 },
  switchBadgeContainer: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  langBadgeTextActive: { fontSize: 11, fontFamily: FONT.bold, color: '#16a34a' },
  logoutButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: '#fef2f2', borderRadius: RADIUS.md, paddingVertical: 11,
    borderWidth: 1, borderColor: '#fecaca', marginTop: 4,
  },
  logoutText: { color: '#dc2626', fontFamily: FONT.bold, fontSize: 13.5 },
  langOptionPill: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  langOptionPillActiveDark: {
    backgroundColor: '#10b981',
    borderColor: '#34d399',
  },
  langOptionPillActiveLight: {
    backgroundColor: '#15803d',
    borderColor: '#166534',
  },
  langOptionPillInactiveDark: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  langOptionPillInactiveLight: {
    backgroundColor: '#f8fafc',
    borderColor: '#cbd5e1',
  },
  langOptionPillText: {
    fontSize: 12,
    fontFamily: FONT.bold,
  },
  langOptionPillTextActive: {
    color: '#ffffff',
    fontFamily: FONT.extraBold,
  },
});

/** Multi-Language User Guides & PDF Download Modal for More Tab */
export function UserGuidesModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { role } = useRole();
  const { user } = useAuth();
  const { data: rawDocsList = [], isLoading } = useAdminDocsList();
  const downloadDoc = useDownloadAdminDoc();

  const [selectedLang, setSelectedLang] = useState<'pa' | 'en' | 'hi'>('en');
  const [selectedDoc, setSelectedDoc] = useState<{ title: string; fileName: string; content: string } | null>(null);

  // Robust Role-Based User Guide Filtering (Supports multi-role users & all role variants)
  const userDeactivated = user?.deactivatedRoles ?? [];
  const userRoles: string[] = (Array.isArray(user?.roles) && user.roles.length > 0 ? user.roles : [user?.role || role])
    .filter((r) => r && !userDeactivated.includes(r as any)) as string[];

  const isAdmin = userRoles.includes('ADMIN') || userRoles.includes('SUPER_ADMIN') || user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
  const isAdvisor = userRoles.includes('ADVISOR') || userRoles.includes('FARM_ADVISOR') || userRoles.includes('GARDEN_ADVISOR') || user?.role === 'ADVISOR';
  const isPartner = userRoles.includes('AGENT') || user?.role === 'AGENT';

  const safeRawDocsList = Array.isArray(rawDocsList) ? rawDocsList : [];
  const docsList = safeRawDocsList.filter((doc: any) => {
    if (isAdmin) return true; // Admin gets access to ALL user guides
    if (doc.key === 'master' || doc.key === 'admin') return false; // Internal admin governance docs hidden for non-admins

    // Farmer Guide and Coupons Guide are available to all users
    if (doc.key === 'farmer' || doc.key === 'coupons') return true;

    // Advisor Guide for Advisors or multi-role users
    if (doc.key === 'advisor' && (isAdvisor || isPartner)) return true;

    // Agent Guide for Partners or multi-role users
    if (doc.key === 'partner' && (isPartner || isAdvisor)) return true;

    return true; // Fallback: show guide so no user ever gets an empty list
  });



  const handleDownloadPdf = async (docKey: string) => {
    try {
      const result: any = await downloadDoc.mutateAsync({ docKey, lang: selectedLang });
      const rawHtml = result.htmlPdfContent || `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${result.title}</title><style>body { font-family: system-ui, sans-serif; padding: 25px; line-height: 1.6; color: #0f172a; } h1 { color: #16a34a; } pre { white-space: pre-wrap; word-break: break-word; font-family: inherit; font-size: 14px; background: #f8fafc; padding: 16px; border-radius: 8px; border: 1px solid #e2e8f0; }</style></head><body><h1>${result.title}</h1><pre>${result.content}</pre></body></html>`;

      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        const printWindow = window.open('', '_blank');
        if (printWindow) {
          printWindow.document.write(rawHtml);
          printWindow.document.close();
          printWindow.focus();
          setTimeout(() => {
            printWindow.print();
          }, 300);
        }
      } else {
        const { uri } = await Print.printToFileAsync({ html: rawHtml });
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(uri, { UTI: '.pdf', mimeType: 'application/pdf', dialogTitle: `Download ${result.title}` });
        } else {
          setSelectedDoc(result);
        }
      }
    } catch {
      showToastError('Could not generate PDF download.');
    }
  };


  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={contactStyles.overlay}>
        <View style={[contactStyles.card, { maxWidth: 440, maxHeight: '85%' }]}>
          <View style={contactStyles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="book" size={20} color="#15803d" />
              <Text style={contactStyles.title}>User Guides & PDF Manuals</Text>
            </View>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close-circle" size={22} color="#64748b" />
            </TouchableOpacity>
          </View>

          {/* Multi-Language Selector Bar */}
          <View style={{ backgroundColor: '#f8fafc', padding: 8, borderRadius: RADIUS.md, borderWidth: 1, borderColor: '#e2e8f0', marginBottom: 12 }}>
            <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#475569', marginBottom: 6 }}>
              🌐 Select Guide Language for PDF Generation:
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {LANGUAGE_OPTIONS.map((lang) => (
                <TouchableOpacity
                  key={lang.code}
                  style={[
                    styles.row,
                    { paddingHorizontal: 10, paddingVertical: 6, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: '#cbd5e1' },
                    selectedLang === lang.code && { backgroundColor: '#15803d', borderColor: '#15803d' },
                  ]}
                  onPress={() => setSelectedLang(lang.code as any)}
                >
                  <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: selectedLang === lang.code ? '#ffffff' : '#334155' }}>
                    {lang.icon} {lang.nativeName} ({lang.englishName})
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>


          {isLoading ? (
            <ActivityIndicator color="#15803d" style={{ marginVertical: 20 }} />
          ) : (
            <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
              <View style={{ gap: 10 }}>
                {docsList.map((doc: any) => (
                  <View key={doc.key} style={{ backgroundColor: '#ffffff', borderRadius: RADIUS.md, padding: 12, borderWidth: 1, borderColor: '#e2e8f0', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: '#0f172a' }}>{doc.title}</Text>
                      <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#64748b', marginTop: 2 }}>{doc.description}</Text>
                    </View>

                    <TouchableOpacity
                      style={{ backgroundColor: '#15803d', borderRadius: RADIUS.sm, paddingHorizontal: 10, paddingVertical: 6 }}
                      onPress={() => handleDownloadPdf(doc.key)}
                      disabled={downloadDoc.isPending}
                    >
                      <Text style={{ color: '#ffffff', fontSize: 11, fontFamily: FONT.bold }}>📄 PDF</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            </ScrollView>
          )}

          {/* Reader Modal */}
          {selectedDoc && (
            <Modal visible={!!selectedDoc} transparent animationType="fade">
              <View style={contactStyles.overlay}>
                <View style={[contactStyles.card, { maxHeight: '90%' }]}>
                  <View style={contactStyles.header}>
                    <Text style={contactStyles.title}>{selectedDoc.title}</Text>
                    <TouchableOpacity onPress={() => setSelectedDoc(null)}>
                      <Ionicons name="close" size={22} color="#64748b" />
                    </TouchableOpacity>
                  </View>
                  <ScrollView style={{ flex: 1 }}>
                    <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: '#334155', lineHeight: 18 }}>{selectedDoc.content}</Text>
                  </ScrollView>
                </View>
              </View>
            </Modal>
          )}
        </View>
      </View>
    </Modal>
  );
}

/** Platform & Corporate Info Modal */
export function AdminInfoModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { data: appSettings } = useAppSettings();
  const { data: contact } = useSupportContact();
  const updateSettings = useUpdateAppSettings();
  const { role } = useRole();
  const { user, refreshUser } = useAuth();

  const userDeactivated = user?.deactivatedRoles ?? [];
  const userRoles: string[] = (Array.isArray(user?.roles) && user.roles.length > 0 ? user.roles : [user?.role || role])
    .filter((r) => r && !userDeactivated.includes(r as any)) as string[];

  const isAdmin = userRoles.includes('ADMIN') || userRoles.includes('SUPER_ADMIN') || user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN' || role === 'ADMIN' || role === 'SUPER_ADMIN';

  const [formAppName, setFormAppName] = useState('');
  const [formTagline, setFormTagline] = useState('');
  const [formLogoUrl, setFormLogoUrl] = useState('');
  const [formUpiId, setFormUpiId] = useState('');
  const [formUpiPayeeName, setFormUpiPayeeName] = useState('');
  const [formAdminName, setFormAdminName] = useState('');
  const [formAdminMobile, setFormAdminMobile] = useState('');
  const [formAdminEmail, setFormAdminEmail] = useState('');

  const [isEditing, setIsEditing] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);

  const handlePickLogo = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.9,
      });

      if (!result.canceled && result.assets?.[0]?.uri) {
        setIsUploadingLogo(true);
        const uploaded = await uploadPhoto(result.assets[0].uri);
        setFormLogoUrl(uploaded.fileUrl);
      }
    } catch {
      showToastError('Could not upload brand logo. Please try again.');
    } finally {
      setIsUploadingLogo(false);
    }
  };

  useEffect(() => {
    if (visible) {
      setFormAppName(appSettings?.appName || 'FarmsKing');
      setFormTagline(appSettings?.tagline || 'Agricultural & Farm Management Master Platform');
      setFormLogoUrl(appSettings?.logoUrl || '');
      setFormUpiId(appSettings?.upiId || 'surindersinghmakhu-5@oksbi');
      setFormUpiPayeeName(appSettings?.upiPayeeName || 'FARMSKING TECHNOLOGIES');
      setFormAdminName((appSettings as any)?.adminName || contact?.name || 'FarmsKing Super Admin');
      setFormAdminMobile((appSettings as any)?.adminMobile || contact?.mobile || user?.mobile || '9577622000');
      setFormAdminEmail((appSettings as any)?.adminEmail || contact?.email || 'farmskingindia@gmail.com');
      setSaveSuccess(false);
      // Default to editing mode for Admins so fields are immediately editable
      setIsEditing(isAdmin);
    }
  }, [visible, appSettings, contact, isAdmin]);

  const queryClient = useQueryClient();

  const handleSave = async () => {
    try {
      await updateSettings.mutateAsync({
        appName: formAppName,
        tagline: formTagline,
        logoUrl: formLogoUrl || undefined,
        upiId: formUpiId,
        upiPayeeName: formUpiPayeeName,
        adminName: formAdminName,
        adminMobile: formAdminMobile,
        adminEmail: formAdminEmail,
      });
      queryClient.invalidateQueries({ queryKey: ['app-settings'] });
      queryClient.invalidateQueries({ queryKey: ['app-settings', 'support-contact'] });
      queryClient.invalidateQueries({ queryKey: ['users', 'me'] });
      if (refreshUser) refreshUser();
      setSaveSuccess(true);
      setIsEditing(false);
      onClose();
    } catch (err: any) {
      console.error('Failed to update Admin Info:', err);
      const msg = err?.response?.data?.message || err?.message || 'Could not update info. Please try again.';
      showToastError(msg);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={contactStyles.overlay}>
        <View style={[contactStyles.card, { maxWidth: 480, maxHeight: '92%' }]}>
          <View style={contactStyles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="shield-checkmark" size={22} color="#2563eb" />
              <Text style={contactStyles.title}>👑 Admin Info & Settings</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              {isAdmin && (
                <TouchableOpacity
                  onPress={() => setIsEditing(!isEditing)}
                  style={{
                    backgroundColor: isEditing ? '#e0f2fe' : '#0284c7',
                    paddingHorizontal: 12,
                    paddingVertical: 5,
                    borderRadius: RADIUS.pill,
                    borderWidth: 1,
                    borderColor: isEditing ? '#0284c7' : 'transparent',
                  }}
                >
                  <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: isEditing ? '#0369a1' : '#ffffff' }}>
                    {isEditing ? '🔒 View Mode' : '✏️ Edit Mode'}
                  </Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity onPress={onClose}>
                <Ionicons name="close-circle" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingVertical: 4 }}>
            {saveSuccess && (
              <View style={{ backgroundColor: '#f0fdf4', borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#86efac', padding: 10, borderRadius: RADIUS.md, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="checkmark-circle" size={20} color="#16a34a" />
                <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: '#15803d' }}>Settings saved successfully in Database!</Text>
              </View>
            )}

            {/* Section 1: App Branding */}
            <View style={{ backgroundColor: '#f0f9ff', padding: 14, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: '#bae6fd' }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#0369a1', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                  👑 App Branding & Logo
                </Text>
                {isAdmin && !isEditing && (
                  <TouchableOpacity onPress={() => setIsEditing(true)} style={{ backgroundColor: '#0284c7', paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.pill }}>
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#fff' }}>✏️ Edit</Text>
                  </TouchableOpacity>
                )}
              </View>

              {isEditing ? (
                <View style={{ gap: 10 }}>
                  <View>
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#0369a1', marginBottom: 4 }}>App Name</Text>
                    <TextInput
                      style={{ borderWidth: 1, borderColor: '#bae6fd', borderRadius: RADIUS.md, paddingHorizontal: 10, paddingVertical: 6, fontSize: 13, fontFamily: FONT.bold, color: '#0f172a', backgroundColor: '#ffffff' }}
                      value={formAppName}
                      onChangeText={setFormAppName}
                      placeholder="e.g. FarmsKing"
                    />
                  </View>
                  <View>
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#0369a1', marginBottom: 4 }}>Tagline</Text>
                    <TextInput
                      style={{ borderWidth: 1, borderColor: '#bae6fd', borderRadius: RADIUS.md, paddingHorizontal: 10, paddingVertical: 6, fontSize: 12.5, fontFamily: FONT.medium, color: '#0f172a', backgroundColor: '#ffffff' }}
                      value={formTagline}
                      onChangeText={setFormTagline}
                      placeholder="e.g. Smart Farming, Better Future"
                    />
                  </View>
                  <View>
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#0369a1', marginBottom: 4 }}>Brand Logo Image URL</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <TextInput
                        style={{ flex: 1, borderWidth: 1, borderColor: '#bae6fd', borderRadius: RADIUS.md, paddingHorizontal: 10, paddingVertical: 6, fontSize: 12, fontFamily: FONT.regular, color: '#0f172a', backgroundColor: '#ffffff' }}
                        value={formLogoUrl}
                        onChangeText={setFormLogoUrl}
                        placeholder="https://... or click Browse to upload"
                      />
                      <TouchableOpacity
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#0284c7', paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADIUS.md }}
                        onPress={handlePickLogo}
                        disabled={isUploadingLogo}
                        activeOpacity={0.8}
                      >
                        {isUploadingLogo ? (
                          <ActivityIndicator color="#ffffff" size="small" />
                        ) : (
                          <>
                            <Ionicons name="folder-open-outline" size={15} color="#ffffff" />
                            <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#ffffff' }}>Browse</Text>
                          </>
                        )}
                      </TouchableOpacity>
                    </View>

                    {formLogoUrl ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, backgroundColor: '#ffffff', padding: 6, borderRadius: RADIUS.md, borderWidth: 1, borderColor: '#cbd5e1' }}>
                        <Avatar uri={formLogoUrl} size={36} />
                        <Text style={{ fontSize: 11, fontFamily: FONT.semiBold, color: '#16a34a', flex: 1 }} numberOfLines={1}>
                          ✓ Brand Logo Uploaded
                        </Text>
                        <TouchableOpacity onPress={() => setFormLogoUrl('')}>
                          <Ionicons name="close-circle" size={18} color="#ef4444" />
                        </TouchableOpacity>
                      </View>
                    ) : null}
                  </View>
                </View>
              ) : (
                <View style={{ alignItems: 'center', paddingVertical: 4 }}>
                  <BrandLogo size={56} useHdQuality style={{ marginBottom: 4 }} />
                  <Text style={{ fontSize: 18, fontFamily: FONT.extraBold, color: '#0369a1', marginTop: 4 }}>{formAppName}</Text>
                  <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: '#0284c7', textAlign: 'center', marginTop: 2 }}>{formTagline}</Text>
                </View>
              )}
            </View>

            {/* Section 2: UPI Receiver Settings */}
            <View style={{ backgroundColor: '#ffffff', padding: 14, borderRadius: RADIUS.md, borderWidth: 1, borderColor: '#e2e8f0', gap: 8 }}>
              <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#475569', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                💳 Official UPI Receiver (Database Registered)
              </Text>

              {isEditing ? (
                <View style={{ gap: 10 }}>
                  <View>
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#64748b', marginBottom: 4 }}>UPI ID (VPA)</Text>
                    <TextInput
                      style={{ borderWidth: 1, borderColor: '#cbd5e1', borderRadius: RADIUS.md, paddingHorizontal: 10, paddingVertical: 6, fontSize: 13, fontFamily: FONT.bold, color: '#0f172a', backgroundColor: '#ffffff' }}
                      value={formUpiId}
                      onChangeText={setFormUpiId}
                      placeholder="e.g. surindersinghmakhu-5@oksbi"
                    />
                  </View>
                  <View>
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#64748b', marginBottom: 4 }}>UPI Payee Name</Text>
                    <TextInput
                      style={{ borderWidth: 1, borderColor: '#cbd5e1', borderRadius: RADIUS.md, paddingHorizontal: 10, paddingVertical: 6, fontSize: 13, fontFamily: FONT.bold, color: '#0f172a', backgroundColor: '#ffffff' }}
                      value={formUpiPayeeName}
                      onChangeText={setFormUpiPayeeName}
                      placeholder="e.g. FarmsKing Admin"
                    />
                  </View>
                </View>
              ) : (
                <View style={{ backgroundColor: '#f8fafc', padding: 10, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: '#cbd5e1' }}>
                  <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#64748b' }}>UPI ID (VPA):</Text>
                  <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#0f172a', marginTop: 1 }}>{formUpiId}</Text>
                  <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#64748b', marginTop: 6 }}>PAYEE NAME:</Text>
                  <Text style={{ fontSize: 12.5, fontFamily: FONT.semiBold, color: '#475569', marginTop: 1 }}>{formUpiPayeeName}</Text>
                </View>
              )}
            </View>

            {/* Section 3: Super Admin Profile Details */}
            <View style={{ backgroundColor: '#ffffff', padding: 14, borderRadius: RADIUS.md, borderWidth: 1, borderColor: '#e2e8f0', gap: 8 }}>
              <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#475569', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                👑 Super Admin Contact Profile
              </Text>

              {isEditing ? (
                <View style={{ gap: 10 }}>
                  <View>
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#64748b', marginBottom: 4 }}>Admin Name</Text>
                    <TextInput
                      style={{ borderWidth: 1, borderColor: '#cbd5e1', borderRadius: RADIUS.md, paddingHorizontal: 10, paddingVertical: 6, fontSize: 13, fontFamily: FONT.bold, color: '#0f172a', backgroundColor: '#ffffff' }}
                      value={formAdminName}
                      onChangeText={setFormAdminName}
                      placeholder="e.g. FarmsKing Admin"
                    />
                  </View>
                  <View>
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#64748b', marginBottom: 4 }}>Mobile Number</Text>
                    <TextInput
                      style={{ borderWidth: 1, borderColor: '#cbd5e1', borderRadius: RADIUS.md, paddingHorizontal: 10, paddingVertical: 6, fontSize: 13, fontFamily: FONT.bold, color: '#0f172a', backgroundColor: '#ffffff' }}
                      value={formAdminMobile}
                      onChangeText={setFormAdminMobile}
                      placeholder="e.g. 9577622000"
                      keyboardType="phone-pad"
                    />
                  </View>
                  <View>
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#64748b', marginBottom: 4 }}>Email Address</Text>
                    <TextInput
                      style={{ borderWidth: 1, borderColor: '#cbd5e1', borderRadius: RADIUS.md, paddingHorizontal: 10, paddingVertical: 6, fontSize: 13, fontFamily: FONT.bold, color: '#0f172a', backgroundColor: '#ffffff' }}
                      value={formAdminEmail}
                      onChangeText={setFormAdminEmail}
                      placeholder="e.g. farmskingindia@gmail.com"
                      keyboardType="email-address"
                    />
                  </View>
                </View>
              ) : (
                <View style={{ gap: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: '#f0fdf4', alignItems: 'center', justifyContent: 'center' }}>
                      <Ionicons name="person" size={16} color="#16a34a" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 10, fontFamily: FONT.medium, color: '#64748b' }}>Admin Name</Text>
                      <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#0f172a' }}>{formAdminName}</Text>
                    </View>
                  </View>

                  <TouchableOpacity style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} onPress={() => Linking.openURL(`tel:${formAdminMobile}`)}>
                    <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: '#f0fdf4', alignItems: 'center', justifyContent: 'center' }}>
                      <Ionicons name="call" size={16} color="#16a34a" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 10, fontFamily: FONT.medium, color: '#64748b' }}>Mobile Number</Text>
                      <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#16a34a' }}>📞 {formAdminMobile}</Text>
                    </View>
                  </TouchableOpacity>

                  <TouchableOpacity style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} onPress={() => Linking.openURL(`mailto:${formAdminEmail}`)}>
                    <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: '#eff6ff', alignItems: 'center', justifyContent: 'center' }}>
                      <Ionicons name="mail" size={16} color="#2563eb" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 10, fontFamily: FONT.medium, color: '#64748b' }}>Email Address</Text>
                      <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#2563eb' }}>✉️ {formAdminEmail}</Text>
                    </View>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            {/* Action Buttons when editing */}
            {isEditing ? (
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 6, marginBottom: 8 }}>
                <TouchableOpacity
                  style={{ flex: 1, backgroundColor: '#f1f5f9', paddingVertical: 12, borderRadius: RADIUS.md, alignItems: 'center', borderWidth: 1, borderColor: '#cbd5e1' }}
                  onPress={() => setIsEditing(false)}
                >
                  <Text style={{ fontSize: 13.5, fontFamily: FONT.bold, color: '#475569' }}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={{ flex: 1.5, backgroundColor: '#16a34a', paddingVertical: 12, borderRadius: RADIUS.md, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 6, elevation: 2 }}
                  onPress={handleSave}
                  disabled={updateSettings.isPending}
                >
                  {updateSettings.isPending ? (
                    <ActivityIndicator color="#fff" size="small" />
                  ) : (
                    <>
                      <Ionicons name="save" size={18} color="#fff" />
                      <Text style={{ fontSize: 13.5, fontFamily: FONT.bold, color: '#fff' }}>💾 Save Settings</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            ) : isAdmin ? (
              <TouchableOpacity
                style={{ backgroundColor: '#0284c7', paddingVertical: 12, borderRadius: RADIUS.md, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 4, marginBottom: 4 }}
                onPress={() => setIsEditing(true)}
              >
                <Ionicons name="create-outline" size={18} color="#ffffff" />
                <Text style={{ fontSize: 13.5, fontFamily: FONT.bold, color: '#ffffff' }}>✏️ Edit Admin Info & Settings</Text>
              </TouchableOpacity>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const pModalStyles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.65)', justifyContent: 'center', alignItems: 'center', padding: SPACING.md },
  card: { width: '100%', maxWidth: 440, backgroundColor: '#ffffff', borderRadius: RADIUS.lg, padding: 18, elevation: 8 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  title: { fontSize: 16, fontFamily: FONT.bold, color: '#0f172a' },
  pHead: { fontSize: 13, fontFamily: FONT.bold, color: '#166534', marginTop: 10, marginBottom: 4 },
  pBody: { fontSize: 12, fontFamily: FONT.regular, color: '#334155', lineHeight: 18 },
  closeBtn: { backgroundColor: '#16a34a', paddingVertical: 10, borderRadius: RADIUS.md, alignItems: 'center', marginTop: 10 },
  closeBtnText: { color: '#ffffff', fontSize: 13, fontFamily: FONT.bold },
});

export { AdminInfoModal as AboutAppModal };


