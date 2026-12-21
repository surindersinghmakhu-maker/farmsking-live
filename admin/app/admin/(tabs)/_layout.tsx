import { Tabs, useRouter, usePathname, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, View, StyleSheet, Text, TouchableOpacity, useWindowDimensions, ScrollView, Animated, Pressable, Alert } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { HapticTab } from '@/components/HapticTab';
import TabBarBackground from '@/components/ui/TabBarBackground';
import { AnimatedPurpleBottomBar } from '@/components/ui/AnimatedPurpleBottomBar';
import { RoleThemes, UserRole } from '@/constants/Colors';
import { FONT, RADIUS, THEME_4D, neonGlow, premiumShadow } from '@/constants/theme';
import { useRole } from '@/src/store/role-context';
import { useAuth } from '@/src/store/auth-context';
import { useLanguage } from '@/src/store/language-context';
import { useChatUnreadCount, useGlobalChatUnreadSync } from '@/src/hooks/useChat';
import { useAdminConversations } from '@/src/hooks/useAdminChat';
import { TranslationKey } from '@/src/constants/translations';
import { useCart } from '@/src/store/cart-context';
import { BrandLogo } from '@/src/components/BrandLogo';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { GlobalCommandSearchModal } from '@/components/GlobalCommandSearchModal';
import { AdminLiveToastNotification, showAdminToast } from '@/components/AdminLiveToastNotification';
import { AdminHealthRadarModal } from '@/components/AdminHealthRadarModal';
import { AdminImpersonationBanner, ImpersonationTarget } from '@/components/AdminImpersonationBanner';
import { AppMenuDrawer } from '@/components/AppMenuDrawer';
import { ADMIN_PILLARS, detectPillarFromRoute, getPillarsForRole, NavigationPillar, SubTabItem } from '@/constants/navigationPillars';

import { Ionicons } from '@expo/vector-icons';
import { PortalGuard } from '@/src/portals/PortalGuard';
import { UniversalCommandPalette } from '@/src/portals/UniversalCommandPalette';

const theme = RoleThemes.FARMER;

const CHAT_CAPABLE_ROLES = new Set(['FARMER', 'GARDENER', 'ADVISOR', 'ADMIN', 'SUPER_ADMIN']);

/** Small red dot overlaid on a tab icon when there's an unread chat message. */
function TabIconWithUnreadDot({ children, showDot }: { children: React.ReactNode; showDot: boolean }) {
  return (
    <View>
      {children}
      {showDot ? <View style={badgeStyles.dot} /> : null}
    </View>
  );
}

/** Cart item-count badge overlaid on the cart tab icon. */
function TabIconWithCartCount({ children, count }: { children: React.ReactNode; count: number }) {
  return (
    <View>
      {children}
      {count > 0 ? (
        <View style={badgeStyles.countBadge}>
          <Text style={badgeStyles.countBadgeText}>{count > 99 ? '99+' : count}</Text>
        </View>
      ) : null}
    </View>
  );
}

const badgeStyles = StyleSheet.create({
  dot: {
    position: 'absolute',
    top: -1,
    right: -3,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#fb7185',
    borderWidth: 1.5,
    borderColor: '#ffffff',
  },
  countBadge: {
    position: 'absolute',
    top: -4,
    right: -8,
    minWidth: 15,
    height: 15,
    borderRadius: 8,
    paddingHorizontal: 2,
    backgroundColor: '#fb7185',
    borderWidth: 1.5,
    borderColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  countBadgeText: {
    color: '#ffffff',
    fontSize: 9,
    fontFamily: FONT.bold,
    lineHeight: 11,
  },
});

type TabName =
  | 'index' | 'shop' | 'admin_shop' | 'farm' | 'records' | 'market' | 'more' | 'admin_more'
  | 'categories' | 'cart' | 'orders'
  | 'farmers' | 'schedule' | 'chat'
  | 'referrals' | 'wallet'
  | 'admin-orders' | 'admin-products'
  | 'crop-disease-scanner'
  | 'super-users' | 'super-coupons' | 'super-accounts' | 'cpanel' | 'super-settings'
  | 'super-orders' | 'super-audit-log' | 'super-crop-edit'
  | 'operator-orders' | 'trainer-dashboard' | 'garden' | 'legal-compliance' | 'seller-payouts' | 'admin-sellers' | 'partners';

const ROLE_TABS: Record<string, { tabs: TabName[] }> = {
  SUPER_ADMIN: { tabs: ['index', 'admin-products', 'super-accounts', 'super-users', 'super-settings'] },
  ADMIN: { tabs: ['index', 'admin-products', 'super-accounts', 'super-users', 'super-settings'] },
  OPERATOR: { tabs: ['index', 'operator-orders', 'admin_more'] },
  TECHNICAL_TRAINER: { tabs: ['index', 'super-users', 'admin_more'] },
  MANAGER: { tabs: ['index', 'super-coupons', 'super-accounts', 'admin_more'] },
  MARKET_MANAGER: { tabs: ['index', 'super-coupons', 'super-accounts', 'admin_more'] },
  ACCOUNTANT: { tabs: ['index', 'super-accounts', 'seller-payouts', 'admin-sellers', 'admin_more'] },
  ADVISOR: { tabs: ['index', 'crop-disease-scanner', 'chat', 'admin_more'] },
  FARM_ADVISOR: { tabs: ['index', 'crop-disease-scanner', 'chat', 'admin_more'] },
  DOCTOR: { tabs: ['index', 'crop-disease-scanner', 'chat', 'admin_more'] },
};

const TAB_META: Record<Exclude<TabName, 'index' | 'more' | 'admin_more'>, { key: TranslationKey; title: string; icon: keyof typeof Ionicons.glyphMap; iconFilled: keyof typeof Ionicons.glyphMap }> = {
  shop: { key: 'tabCustomerHome', title: 'Store', icon: 'bag-outline', iconFilled: 'bag' },
  admin_shop: { key: 'agristoreHub' as any, title: 'E-Commerce', icon: 'storefront-outline', iconFilled: 'storefront' },
  farm: { key: 'tabCrops', title: 'Crops', icon: 'leaf-outline', iconFilled: 'leaf' },
  records: { key: 'tabRecords', title: 'Accounts', icon: 'document-text-outline', iconFilled: 'document-text' },
  market: { key: 'tabMyAdvisor', title: 'Crop Doctor', icon: 'school-outline', iconFilled: 'school' },
  categories: { key: 'tabCategories', title: 'Categories', icon: 'grid-outline', iconFilled: 'grid' },
  cart: { key: 'tabCart', title: 'Cart', icon: 'cart-outline', iconFilled: 'cart' },
  orders: { key: 'tabOrders', title: 'Orders', icon: 'receipt-outline', iconFilled: 'receipt' },
  farmers: { key: 'tabFarms', title: 'Farms', icon: 'leaf-outline', iconFilled: 'leaf' },
  schedule: { key: 'tabSchedule', title: 'Schedule', icon: 'calendar-outline', iconFilled: 'calendar' },
  chat: { key: 'tabChat', title: 'Chat', icon: 'chatbubble-outline', iconFilled: 'chatbubble' },
  referrals: { key: 'tabReferrals', title: 'Referrals', icon: 'people-outline', iconFilled: 'people' },
  wallet: { key: 'tabMyBusiness', title: 'Wallet', icon: 'wallet-outline', iconFilled: 'wallet' },
  'admin-orders': { key: 'tabOrders', title: 'Orders', icon: 'receipt-outline', iconFilled: 'receipt' },
  'admin-products': { key: 'tabMarket' as any, title: 'Store', icon: 'storefront-outline', iconFilled: 'storefront' },
  'crop-disease-scanner': { key: 'tabCrops' as any, title: 'Agri-Hub', icon: 'leaf-outline', iconFilled: 'leaf' },
  'super-users': { key: 'tabUsers', title: 'Users', icon: 'people-outline', iconFilled: 'people' },
  'super-coupons': { key: 'tabCoupons', title: 'Coupons', icon: 'ticket-outline', iconFilled: 'ticket' },
  'super-accounts': { key: 'tabAccounts', title: 'Finance', icon: 'cash-outline', iconFilled: 'cash' },
  cpanel: { key: 'tabFeatures', title: 'C-Panel', icon: 'options-outline', iconFilled: 'options' },
  'super-settings': { key: 'tabSettings' as any, title: 'Setting', icon: 'settings-outline', iconFilled: 'settings' },
  'super-orders': { key: 'superSaleManagement', title: 'Sale / Order Management', icon: 'receipt-outline', iconFilled: 'receipt' },
  'super-audit-log': { key: 'superAuditLog', title: 'Audit Log', icon: 'time-outline', iconFilled: 'time' },
  'super-crop-edit': { key: 'tabCrops', title: 'Edit Crop', icon: 'leaf-outline', iconFilled: 'leaf' },
  'operator-orders': { key: 'tabFulfillment', title: 'Fulfillment', icon: 'cube-outline', iconFilled: 'cube' },
  'trainer-dashboard': { key: 'tabFarms', title: 'Trainer', icon: 'school-outline', iconFilled: 'school' },
  garden: { key: 'tabFarms', title: 'Garden Care', icon: 'flower-outline', iconFilled: 'flower' },
  'admin-sellers': { key: 'tabSellers' as any, title: 'Sellers', icon: 'storefront-outline', iconFilled: 'storefront' },
  'seller-payouts': { key: 'tabPayouts' as any, title: 'Payouts', icon: 'card-outline', iconFilled: 'card' },
  'legal-compliance': { key: 'tabLegal' as any, title: 'Legal Desk', icon: 'shield-checkmark-outline', iconFilled: 'shield-checkmark' },
  partners: { key: 'tabPartners' as any, title: 'Partners', icon: 'briefcase-outline', iconFilled: 'briefcase' },
};

const ALL_TABS: TabName[] = [
  'index', 'shop', 'admin_shop', 'farm', 'records', 'market',
  'categories', 'cart', 'orders',
  'farmers', 'schedule', 'chat',
  'referrals', 'wallet',
  'admin-orders', 'admin-products',
  'crop-disease-scanner',
  'super-users', 'super-coupons', 'super-accounts', 'cpanel', 'super-settings',
  'super-orders', 'super-audit-log', 'super-crop-edit',
  'operator-orders', 'trainer-dashboard', 'garden', 'legal-compliance', 'seller-payouts', 'admin-sellers', 'partners',
  'more', 'admin_more',
];

export default function TabLayout() {
  const router = useRouter();
  const pathname = usePathname();
  const localParams = useLocalSearchParams();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768 && (Platform.OS !== 'web' || (typeof window !== 'undefined' && window.innerWidth >= 768)); // Desktop breakpoint

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isHealthRadarOpen, setIsHealthRadarOpen] = useState(false);
  const [isPillarsMenuOpen, setIsPillarsMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [impersonationTarget, setImpersonationTarget] = useState<ImpersonationTarget | null>(null);
  const [selectedPillarId, setSelectedPillarId] = useState<string>(() =>
    detectPillarFromRoute(pathname, localParams)
  );

  const fadeAnim = useRef(new Animated.Value(1)).current;
  const tabLayouts = useRef<{ [key: string]: { x: number; width: number } }>({});
  const slideAnim = useRef(new Animated.Value(0)).current;
  const widthAnim = useRef(new Animated.Value(0)).current;
  const trailAnim = useRef(new Animated.Value(0)).current;

  const triggerTabsAnimation = () => {
    fadeAnim.setValue(0.35);
    Animated.spring(fadeAnim, {
      toValue: 1,
      friction: 6,
      tension: 70,
      useNativeDriver: true,
    }).start();
  };

  // Keep active pillar synchronized with URL changes (Deep-linking & Back/Forward browser navigation)
  useEffect(() => {
    const matchingPillar = detectPillarFromRoute(pathname, localParams, selectedPillarId);
    if (matchingPillar && matchingPillar !== selectedPillarId) {
      setSelectedPillarId(matchingPillar);
      triggerTabsAnimation();
    }
  }, [pathname, localParams]);

  useEffect(() => {
    const handleOpenSearch = () => setIsSearchOpen(true);
    const handleOpenHealthRadar = () => setIsHealthRadarOpen(true);
    const handleOpenPillarsMenu = () => setIsPillarsMenuOpen(true);
    const handleStartImpersonation = (e: any) => {
      if (e.detail) {
        setImpersonationTarget(e.detail);
      }
    };

    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('open-command-search', handleOpenSearch);
      window.addEventListener('admin-open-health-radar', handleOpenHealthRadar);
      window.addEventListener('admin-open-pillars-menu', handleOpenPillarsMenu);
      window.addEventListener('admin-start-impersonation', handleStartImpersonation);
    }
    return () => {
      if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('open-command-search', handleOpenSearch);
        window.removeEventListener('admin-open-health-radar', handleOpenHealthRadar);
        window.removeEventListener('admin-open-pillars-menu', handleOpenPillarsMenu);
        window.removeEventListener('admin-start-impersonation', handleStartImpersonation);
      }
    };
  }, []);

  const { role } = useRole();
  const { t, language, setLanguage } = useLanguage();
  const { user, logout } = useAuth();

  const handleLogout = () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const confirmed = window.confirm('Are you sure you want to log out of FarmsKing Admin?');
      if (confirmed) {
        logout();
      }
    } else {
      Alert.alert(
        'Log Out',
        'Are you sure you want to log out of FarmsKing Admin?',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Log Out', style: 'destructive', onPress: () => logout() },
        ]
      );
    }
  };
  const { colors, themeMode, setThemeMode } = useExecutiveTheme();
  const config = ROLE_TABS[role] || ROLE_TABS.OPERATOR;
  const visible = new Set(config ? config.tabs : ['index', 'admin_more']);

  const isChatCapable = !!user && CHAT_CAPABLE_ROLES.has(user.role);
  useGlobalChatUnreadSync(isChatCapable);
  const { data: chatUnreadData } = useChatUnreadCount(isChatCapable);
  const { data: adminConvs = [] } = useAdminConversations();
  const adminSupportUnread = adminConvs.reduce((sum: number, c: any) => sum + (c.unreadCount || 0), 0);
  const hasUnreadChat = (chatUnreadData?.count ?? 0) > 0 || adminSupportUnread > 0;

  const prevAdminUnreadRef = useRef<number>(-1);
  useEffect(() => {
    if (!isChatCapable) return;
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.title =
        adminSupportUnread > 0
          ? `(${adminSupportUnread}) FarmsKing Admin — Live Concierge Alert`
          : 'FarmsKing Admin HQ';
    }
    const prev = prevAdminUnreadRef.current;
    prevAdminUnreadRef.current = adminSupportUnread;

    if (adminSupportUnread > 0 && (prev === -1 || adminSupportUnread > prev)) {
      showAdminToast(
        'ALERT',
        'Live Concierge Alert',
        `${adminSupportUnread} unread support message${adminSupportUnread > 1 ? 's' : ''} awaiting response.`
      );
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        try {
          const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
          if (AudioCtx) {
            const ctx = new AudioCtx();
            const playTone = (freq: number, start: number, dur: number) => {
              const osc = ctx.createOscillator();
              const gain = ctx.createGain();
              osc.type = 'sine';
              osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
              gain.gain.setValueAtTime(0.12, ctx.currentTime + start);
              gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + dur);
              osc.connect(gain);
              gain.connect(ctx.destination);
              osc.start(ctx.currentTime + start);
              osc.stop(ctx.currentTime + start + dur);
            };
            playTone(880, 0, 0.14);
            playTone(1174.66, 0.16, 0.2);
          }
        } catch {}
        try {
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            new Notification('FarmsKing Live Concierge Alert', {
              body: `${adminSupportUnread} unread farmer support message${adminSupportUnread > 1 ? 's' : ''} waiting.`,
            });
          } else if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
            Notification.requestPermission().catch(() => {});
          }
        } catch {}
      }
    }
  }, [adminSupportUnread, isChatCapable]);
  const { itemCount: cartItemCount } = useCart();

  const getHomeTitle = (userRole: UserRole): string => {
    if (userRole === 'ADMIN' || userRole === 'SUPER_ADMIN') return 'Dashboard';
    return t('tabHome', 'Home');
  };

  const getTabTitle = (name: TabName): string => {
    if (name === 'index') return getHomeTitle(role);
    if (name === 'more' || name === 'admin_more') return t('tabMore', 'More');
    if (name === 'farmers') return role === 'GARDEN_ADVISOR' ? t('tabGardens', 'Gardens') : t('tabFarmers', 'Farmers');
    if ((name === 'shop' || name === 'admin_shop') && (role === 'ADMIN' || role === 'SUPER_ADMIN')) return 'E-Commerce';
    if (name === 'admin-products') return 'Store';
    if (name === 'super-accounts') return 'Finance';
    if (name === 'crop-disease-scanner') return 'Agri-Hub';
    if (name === 'super-settings') return 'Setting';
    const meta = TAB_META[name as Exclude<TabName, 'index' | 'more' | 'admin_more'>];
    return meta ? t(meta.key, meta.title) : name;
  };

  const getTabIcon = (name: TabName, focused: boolean): keyof typeof Ionicons.glyphMap => {
    if (name === 'index') {
      if (role === 'ADMIN' || role === 'SUPER_ADMIN') return focused ? 'analytics' : 'analytics-outline';
      return focused ? 'home' : 'home-outline';
    }
    if (name === 'more' || name === 'admin_more') return focused ? 'grid' : 'grid-outline';
    if (name === 'farmers') return focused ? 'leaf' : 'leaf-outline';
    if (name === 'admin-products') return focused ? 'storefront' : 'storefront-outline';
    if (name === 'super-accounts') return focused ? 'cash' : 'cash-outline';
    if (name === 'crop-disease-scanner') return focused ? 'leaf' : 'leaf-outline';
    if (name === 'super-settings') return focused ? 'settings' : 'settings-outline';
    const meta = TAB_META[name as Exclude<TabName, 'index' | 'more' | 'admin_more'>];
    return meta ? (focused ? meta.iconFilled : meta.icon) : 'square-outline';
  };

  const handleNavigate = (tabName: TabName) => {
    if (tabName === 'index') {
      router.push('/admin/(tabs)' as any);
    } else {
      router.push(`/admin/(tabs)/${tabName}` as any);
    }
  };

  const rolePillars = getPillarsForRole(role) || [];
  const activePillar = (rolePillars || [])?.find((p) => p?.id === selectedPillarId) || rolePillars[0] || ADMIN_PILLARS[0];

  const activeSubTab = (activePillar?.subTabs || [])?.find((tab) => {
    const isIndexActive = tab.path === '/admin/(tabs)' && (pathname === '/' || pathname === '/(tabs)' || pathname === '/(tabs)/index');
    const isOtherActive = tab.path !== '/admin/(tabs)' && pathname.includes(tab.path.split('/').pop() || '');
    const currentFilter = localParams?.filter || (typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('filter') : undefined);
    const currentGroup = localParams?.group || (typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('group') : undefined);
    const currentSection = localParams?.section || (typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('section') : undefined);
    const isFilterMatch = !tab.params?.filter || (currentFilter === tab.params.filter);
    const isGroupMatch = !tab.params?.group || (currentGroup === tab.params.group);
    const currentTab = localParams?.tab || (typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('tab') : undefined);
    const isSectionMatch =
      !tab.params?.section ||
      (currentSection === tab.params.section) ||
      ((currentSection === 'TOOLS' || currentSection === 'API' || !currentSection) && tab.params.section === 'MASTER_DATA');
    const isTabMatch = !tab.params?.tab || (currentTab === tab.params.tab);
    return (isIndexActive || isOtherActive) && isFilterMatch && isGroupMatch && isSectionMatch && isTabMatch;
  }) || activePillar.subTabs[0];

  useEffect(() => {
    if (activeSubTab && tabLayouts.current[activeSubTab.id]) {
      const { x, width: w } = tabLayouts.current[activeSubTab.id];
      Animated.parallel([
        Animated.spring(slideAnim, {
          toValue: x,
          tension: 75,
          friction: 9,
          useNativeDriver: false,
        }),
        Animated.spring(widthAnim, {
          toValue: w,
          tension: 75,
          friction: 9,
          useNativeDriver: false,
        }),
        Animated.sequence([
          Animated.timing(trailAnim, {
            toValue: 1,
            duration: 100,
            useNativeDriver: false,
          }),
          Animated.timing(trailAnim, {
            toValue: 0,
            duration: 450,
            useNativeDriver: false,
          }),
        ]),
      ]).start();
    }
  }, [activeSubTab?.id, selectedPillarId, pathname, localParams]);

  const handleTabLayout = (tabId: string, layout: { x: number; width: number }) => {
    tabLayouts.current[tabId] = layout;
    if (activeSubTab?.id === tabId) {
      slideAnim.setValue(layout.x);
      widthAnim.setValue(layout.width);
    }
  };

  const handleSelectPillar = (pillar: NavigationPillar) => {
    setSelectedPillarId(pillar.id);
    triggerTabsAnimation();

    if (pillar.subTabs && pillar.subTabs.length > 0) {
      const firstTab = pillar.subTabs[0];
      const isAlreadyOnFirstTab =
        (firstTab.path === pathname || (firstTab.path === '/admin/(tabs)' && (pathname === '/' || pathname === '/(tabs)' || pathname === '/(tabs)/index'))) &&
        (!firstTab.params?.filter || localParams?.filter === firstTab.params.filter);

      if (!isAlreadyOnFirstTab) {
        if (firstTab.params) {
          router.setParams(firstTab.params);
          const queryString = new URLSearchParams(firstTab.params as Record<string, string>).toString();
          router.push(`${firstTab.path}?${queryString}` as any);
        } else {
          router.push(firstTab.path as any);
        }
      }
    }
  };

  const handleSelectSubTab = (tab: SubTabItem) => {
    if (tab.params) {
      router.setParams(tab.params);
      const queryString = new URLSearchParams(tab.params as Record<string, string>).toString();
      router.push(`${tab.path}?${queryString}` as any);
    } else {
      router.push(tab.path as any);
    }
  };

  const isLight = themeMode === 'LIGHT';
  const isDarkTheme = themeMode === 'DARK';

  return (
    <PortalGuard portalId="ADMIN_HQ">
      <View style={[layoutStyles.rootContainer, { backgroundColor: colors.bg, flexDirection: isDesktop ? 'row' : 'column' }]}>
      {/* 🖥️ EXECUTIVE COLLAPSIBLE LEFT SIDEBAR (Desktop >= 768px) */}
      {isDesktop && (
        <View
          style={{
            width: sidebarCollapsed ? 72 : 244,
            backgroundColor: isLight ? '#ffffff' : '#090e17',
            borderRightWidth: 1,
            borderRightColor: isLight ? '#e2e8f0' : 'rgba(148, 163, 184, 0.16)',
            paddingVertical: 14,
            paddingHorizontal: sidebarCollapsed ? 8 : 12,
            justifyContent: 'space-between',
          }}
        >
          <View style={{ flex: 1, minHeight: 0 }}>
            {/* Sidebar Brand & Collapse Button */}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: sidebarCollapsed ? 'center' : 'space-between', marginBottom: 14, paddingHorizontal: 4 }}>
              {!sidebarCollapsed && (
                <TouchableOpacity onPress={() => router.push('/admin/(tabs)')} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <BrandLogo height={26} width={88} useHdQuality={true} dark={!isLight} resizeMode="contain" />
                  <View style={{ backgroundColor: isLight ? '#dcfce7' : 'rgba(16, 185, 129, 0.18)', borderWidth: 1, borderColor: isLight ? '#86efac' : 'rgba(16, 185, 129, 0.4)', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 }}>
                    <Text style={{ fontSize: 9.5, fontFamily: FONT.extraBold, color: isLight ? '#15803d' : '#34d399', letterSpacing: 0.5 }}>ISO HQ</Text>
                  </View>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                onPress={() => setSidebarCollapsed((v) => !v)}
                style={{ width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: isLight ? '#f1f5f9' : 'rgba(255,255,255,0.06)' }}
                accessibilityLabel="Toggle Sidebar"
              >
                <Ionicons name={sidebarCollapsed ? 'chevron-forward' : 'chevron-back'} size={16} color={isLight ? '#475569' : '#94a3b8'} />
              </TouchableOpacity>
            </View>

            {/* Quick Search Button */}
            <TouchableOpacity
              onPress={() => setIsSearchOpen(true)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: sidebarCollapsed ? 'center' : 'space-between',
                backgroundColor: isLight ? '#f8fafc' : '#0f172a',
                borderWidth: 1,
                borderColor: isLight ? '#e2e8f0' : 'rgba(148,163,184,0.2)',
                borderRadius: 10,
                paddingHorizontal: 10,
                height: 40,
                marginBottom: 12,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="search" size={15} color={isLight ? '#64748b' : '#94a3b8'} />
                {!sidebarCollapsed && <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: isLight ? '#64748b' : '#94a3b8' }}>Search...</Text>}
              </View>
              {!sidebarCollapsed && (
                <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: isLight ? '#94a3b8' : '#64748b', backgroundColor: isLight ? '#e2e8f0' : 'rgba(255,255,255,0.08)', paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4 }}>
                  Ctrl+K
                </Text>
              )}
            </TouchableOpacity>

            {/* Pillars Navigation List */}
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 4 }}>
              {rolePillars.map((pillar) => {
                const isActive = pillar.id === activePillar?.id;
                return (
                  <View key={pillar.id}>
                    <TouchableOpacity
                      onPress={() => handleSelectPillar(pillar)}
                      activeOpacity={0.8}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: sidebarCollapsed ? 'center' : 'space-between',
                        paddingHorizontal: sidebarCollapsed ? 0 : 10,
                        height: 42,
                        borderRadius: 10,
                        backgroundColor: isActive
                          ? isLight ? '#ecfdf5' : 'rgba(16, 185, 129, 0.16)'
                          : 'transparent',
                        borderWidth: isActive ? 1 : 0,
                        borderColor: isActive ? (isLight ? '#a7f3d0' : 'rgba(16, 185, 129, 0.35)') : 'transparent',
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: sidebarCollapsed ? 0 : 1, minWidth: 0 }}>
                        <Ionicons
                          name={isActive ? pillar.iconFilled : pillar.icon}
                          size={17}
                          color={isActive ? (isLight ? '#059669' : '#34d399') : (isLight ? '#64748b' : '#94a3b8')}
                        />
                        {!sidebarCollapsed && (
                          <Text
                            numberOfLines={1}
                            style={{
                              fontSize: 13,
                              fontFamily: isActive ? FONT.bold : FONT.semiBold,
                              color: isActive ? (isLight ? '#065f46' : '#ecfdf5') : (isLight ? '#334155' : '#cbd5e1'),
                              flex: 1,
                            }}
                          >
                            {pillar.shortTitle || pillar.title}
                          </Text>
                        )}
                      </View>
                    </TouchableOpacity>

                    {/* Expanded Sub-Tabs for Active Pillar */}
                    {isActive && !sidebarCollapsed && pillar.subTabs?.length > 0 && (
                      <View style={{ marginLeft: 18, marginTop: 3, marginBottom: 6, paddingLeft: 10, borderLeftWidth: 1, borderLeftColor: isLight ? '#cbd5e1' : 'rgba(148,163,184,0.2)', gap: 2 }}>
                        {pillar.subTabs.map((sub) => {
                          const isSubActive = pathname === sub.path || (sub.path === '/admin/(tabs)' && (pathname === '/' || pathname === '/admin' || pathname === '/admin/(tabs)/index'));
                          return (
                            <TouchableOpacity
                              key={sub.id}
                              onPress={() => handleSelectSubTab(sub)}
                              style={{ paddingVertical: 6, paddingHorizontal: 8, borderRadius: 7, backgroundColor: isSubActive ? (isLight ? '#f1f5f9' : 'rgba(255,255,255,0.06)') : 'transparent' }}
                            >
                              <Text
                                numberOfLines={1}
                                style={{
                                  fontSize: 11.5,
                                  fontFamily: isSubActive ? FONT.bold : FONT.medium,
                                  color: isSubActive ? (isLight ? '#0f172a' : '#f8fafc') : (isLight ? '#64748b' : '#94a3b8'),
                                }}
                              >
                                {sub.shortTitle || sub.title}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    )}
                  </View>
                );
              })}
            </ScrollView>
          </View>

          {/* Sidebar Footer: Health Radar */}
          <TouchableOpacity
            onPress={() => setIsHealthRadarOpen(true)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: sidebarCollapsed ? 'center' : 'flex-start',
              gap: 8,
              paddingHorizontal: 10,
              height: 40,
              borderRadius: 10,
              backgroundColor: isLight ? '#f0fdf4' : 'rgba(16, 185, 129, 0.10)',
              borderWidth: 1,
              borderColor: isLight ? '#bbf7d0' : 'rgba(16, 185, 129, 0.25)',
            }}
          >
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#10b981' }} />
            {!sidebarCollapsed && (
              <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: isLight ? '#15803d' : '#34d399' }}>
                System Health OK
              </Text>
            )}
          </TouchableOpacity>
        </View>
      )}

      {/* Main Content Wrapper */}
      <View style={{ flex: 1, minWidth: 0, flexDirection: 'column' }}>
      {/* 📱 DEDICATED MOBILE EXECUTIVE APP HEADER (Visible on Mobile < 768px) */}
        {!isDesktop && (
          <View
            style={[
              mobileStyles.mobileTopBar,
              {
                backgroundColor: isLight ? '#ffffff' : isDarkTheme ? '#0b1329' : '#020b06',
                borderBottomColor: isLight ? 'rgba(22, 163, 74, 0.18)' : isDarkTheme ? 'rgba(56, 189, 248, 0.2)' : 'rgba(0, 255, 135, 0.18)',
                shadowColor: colors.shadowColor,
              },
            ]}
          >
            {/* Left: FarmsKing Logo + Title */}
                        {/* ☰ Mobile App Menu Hamburger Button */}
            <TouchableOpacity
              style={[
                mobileStyles.menuButton,
                isLight && { backgroundColor: '#f1f5f9', borderColor: '#cbd5e1' },
                isDarkTheme && { backgroundColor: 'rgba(255, 255, 255, 0.06)', borderColor: 'rgba(56, 189, 248, 0.25)' },
              ]}
              onPress={() => setIsPillarsMenuOpen(true)}
              activeOpacity={0.7}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="menu" size={20} color={isLight ? '#16a34a' : isDarkTheme ? '#38bdf8' : '#00ff87'} />
            </TouchableOpacity>

            <TouchableOpacity
              style={mobileStyles.brandBox}
              onPress={() => router.push('/admin/(tabs)')}
              activeOpacity={0.8}
            >
              <BrandLogo size={28} emblem={true} dark={!isLight} />
              <View style={{ marginLeft: 6, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <Text style={[mobileStyles.brandTitle, isLight && { color: '#0f172a' }]}>
                  FarmsKing
                </Text>
                <View
                  style={[
                    mobileStyles.brandBadgeBox,
                    isLight && {
                      backgroundColor: 'rgba(22, 163, 74, 0.12)',
                      borderColor: 'rgba(22, 163, 74, 0.35)',
                    },
                    isDarkTheme && {
                      backgroundColor: 'rgba(56, 189, 248, 0.15)',
                      borderColor: 'rgba(56, 189, 248, 0.4)',
                    },
                  ]}
                >
                  <Text
                    style={[
                      mobileStyles.brandBadge,
                      isLight && { color: '#16a34a' },
                      isDarkTheme && { color: '#38bdf8' },
                    ]}
                  >
                    ISO HQ
                  </Text>
                </View>
              </View>
            </TouchableOpacity>

            {/* Center: Domain Pillar Selector Button (Global on mobile for admins) */}
            {(role === 'SUPER_ADMIN' || role === 'ADMIN' || role === 'OPERATOR' || role === 'TECHNICAL_TRAINER' || role === 'ACCOUNTANT' || (role as string) === 'MARKET_MANAGER') && (
              <TouchableOpacity
                style={[
                  mobileStyles.pillarSelectorPill,
                  isLight && {
                    backgroundColor: '#f0fdf4',
                    borderColor: '#16a34a',
                  },
                  isDarkTheme && {
                    backgroundColor: 'rgba(56, 189, 248, 0.14)',
                    borderColor: '#38bdf8',
                  },
                ]}
                onPress={() => setIsPillarsMenuOpen(true)}
                activeOpacity={0.75}
                hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
              >
                <Ionicons
                  name={activePillar.iconFilled || activePillar.icon}
                  size={13}
                  color={isLight ? '#16a34a' : isDarkTheme ? '#38bdf8' : '#00ff87'}
                />
                <Text
                  style={[
                    mobileStyles.pillarSelectorText,
                    isLight && { color: '#16a34a' },
                    isDarkTheme && { color: '#38bdf8' },
                  ]}
                  numberOfLines={1}
                >
                  {activePillar.shortTitle || activePillar.title}
                </Text>
                <Ionicons
                  name="chevron-down"
                  size={12}
                  color={isLight ? '#16a34a' : isDarkTheme ? '#38bdf8' : '#00ff87'}
                />
              </TouchableOpacity>
            )}

            {/* Right: Actions Group (Quick Search, Health Radar, Light/Dark Toggle) */}
            <View style={mobileStyles.actionsGroup}>
              <TouchableOpacity
                style={[
                  mobileStyles.actionBtn,
                  isLight && { backgroundColor: '#f1f5f9', borderColor: '#cbd5e1' },
                  isDarkTheme && { backgroundColor: 'rgba(255, 255, 255, 0.06)', borderColor: 'rgba(56, 189, 248, 0.25)' },
                ]}
                onPress={() => setIsSearchOpen(true)}
                activeOpacity={0.7}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="search" size={15} color={isLight ? '#16a34a' : isDarkTheme ? '#38bdf8' : '#00ff87'} />
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  mobileStyles.actionBtn,
                  isLight && { backgroundColor: '#f1f5f9', borderColor: '#cbd5e1' },
                  isDarkTheme && { backgroundColor: 'rgba(255, 255, 255, 0.06)', borderColor: 'rgba(56, 189, 248, 0.25)' },
                ]}
                onPress={() => setIsHealthRadarOpen(true)}
                activeOpacity={0.7}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <View
                  style={[
                    mobileStyles.radarDot,
                    isLight && { backgroundColor: '#16a34a' },
                    isDarkTheme && { backgroundColor: '#38bdf8' },
                  ]}
                />
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  mobileStyles.actionBtn,
                  isLight && { backgroundColor: '#f1f5f9', borderColor: '#cbd5e1' },
                  isDarkTheme && { backgroundColor: 'rgba(255, 255, 255, 0.06)', borderColor: 'rgba(56, 189, 248, 0.25)' },
                ]}
                onPress={() => setThemeMode(isLight ? 'DARK' : 'LIGHT')}
                activeOpacity={0.7}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons
                  name={isLight ? 'sunny' : 'moon'}
                  size={15}
                  color={isLight ? '#d97706' : isDarkTheme ? '#38bdf8' : '#00ff87'}
                />
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* 💻 TOP WORKSPACE SUB-TABS HEADER BAR (Visible on Desktop & Mobile for Admins) */}
        {(role === 'SUPER_ADMIN' || role === 'ADMIN' || role === 'ACCOUNTANT') && (
          <View
            style={[
              desktopStyles.topTabsHeaderBar,
              !isDesktop && { height: 36, paddingVertical: 2, paddingHorizontal: 4 },
              {
                backgroundColor: isLight ? '#ffffff' : isDarkTheme ? '#0b1329' : '#03140a',
                borderBottomColor: isLight ? 'rgba(22, 163, 74, 0.18)' : isDarkTheme ? 'rgba(56, 189, 248, 0.2)' : 'rgba(0, 255, 135, 0.2)',
                shadowColor: colors.shadowColor,
              },
            ]}
          >
            <View style={desktopStyles.topTabsHeaderInner}>
              {/* ☰ Desktop App Menu Button + FarmsKing Brand */}
              {isDesktop && (
                <View style={desktopStyles.desktopMenuBrandGroup}>
                  <TouchableOpacity
                    style={[
                      desktopStyles.menuTriggerBtn,
                      isLight && { backgroundColor: '#f0fdf4', borderColor: 'rgba(22, 163, 74, 0.3)' },
                      isDarkTheme && { backgroundColor: 'rgba(56, 189, 248, 0.12)', borderColor: 'rgba(56, 189, 248, 0.35)' },
                    ]}
                    onPress={() => setIsPillarsMenuOpen(true)}
                    activeOpacity={0.75}
                  >
                    <Ionicons name="menu" size={17} color={isLight ? '#16a34a' : isDarkTheme ? '#38bdf8' : '#00ff87'} />
                    <Text
                      style={[
                        desktopStyles.menuTriggerBtnText,
                        isLight && { color: '#16a34a' },
                        isDarkTheme && { color: '#38bdf8' },
                      ]}
                    >
                      Menu
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={desktopStyles.desktopBrandBlock}
                    onPress={() => router.push('/admin/(tabs)')}
                    activeOpacity={0.8}
                  >
                    <BrandLogo
                      height={28}
                      width={96}
                      useHdQuality={true}
                      dark={!isLight}
                      resizeMode="contain"
                    />
                    <View
                      style={[
                        desktopStyles.desktopBrandBadgeBox,
                        isLight && {
                          backgroundColor: 'rgba(22, 163, 74, 0.10)',
                          borderColor: 'rgba(22, 163, 74, 0.3)',
                        },
                        isDarkTheme && {
                          backgroundColor: 'rgba(56, 189, 248, 0.15)',
                          borderColor: 'rgba(56, 189, 248, 0.4)',
                        },
                      ]}
                    >
                      <Text
                        style={[
                          desktopStyles.desktopBrandBadge,
                          isLight && { color: '#16a34a' },
                          isDarkTheme && { color: '#38bdf8' },
                        ]}
                      >
                        ISO HQ
                      </Text>
                    </View>
                  </TouchableOpacity>
                </View>
              )}

              <View style={{ flex: 1 }} />

              <View style={desktopStyles.topHeaderRightGroup}>
                {/* 🎨 Global Theme Switcher Pill (Visible on Desktop Header) */}
              {isDesktop && (
                <View
                  style={[
                    desktopStyles.topThemeBox,
                    isLight && { backgroundColor: '#f1f5f9', borderColor: 'rgba(22, 163, 74, 0.25)' },
                    isDarkTheme && { backgroundColor: 'rgba(56, 189, 248, 0.08)', borderColor: 'rgba(56, 189, 248, 0.3)' },
                  ]}
                >
                  <TouchableOpacity
                    style={[
                      desktopStyles.topThemeBtn,
                      themeMode === 'LIGHT' && desktopStyles.topThemeBtnActiveLight,
                    ]}
                    onPress={() => setThemeMode('LIGHT')}
                    activeOpacity={0.8}
                  >
                    <Ionicons
                      name="sunny"
                      size={13}
                      color={themeMode === 'LIGHT' ? '#ffffff' : (isLight ? '#64748b' : '#94a3b8')}
                    />
                    <Text
                      style={[
                        desktopStyles.topThemeBtnText,
                        themeMode === 'LIGHT' && { color: '#ffffff', fontWeight: '800' },
                      ]}
                    >
                      Light
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      desktopStyles.topThemeBtn,
                      themeMode === 'DARK' && desktopStyles.topThemeBtnActiveDark,
                    ]}
                    onPress={() => setThemeMode('DARK')}
                    activeOpacity={0.8}
                  >
                    <Ionicons
                      name="moon"
                      size={13}
                      color={themeMode === 'DARK' ? '#020d06' : (isLight ? '#64748b' : '#94a3b8')}
                    />
                    <Text
                      style={[
                        desktopStyles.topThemeBtnText,
                        themeMode === 'DARK' && { color: '#020d06', fontWeight: '800' },
                      ]}
                    >
                      Dark
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            
                {/* 👤 Admin Profile Quick Link (Desktop) */}
                {isDesktop && (
                  <TouchableOpacity
                    style={[
                      desktopStyles.topProfileBtn,
                      isLight && desktopStyles.topProfileBtnLight,
                      isDarkTheme && desktopStyles.topProfileBtnDark,
                    ]}
                    onPress={() => router.push('/profile')}
                    activeOpacity={0.8}
                    accessibilityLabel="Admin Profile Settings"
                  >
                    <View style={[desktopStyles.topProfileAvatar, isLight && { backgroundColor: '#e0f2fe' }]}>
                      <Ionicons name="person" size={12} color={isLight ? '#0284c7' : '#38bdf8'} />
                    </View>
                    <Text style={[desktopStyles.topProfileName, isLight && { color: '#0f172a' }]} numberOfLines={1}>
                      {user?.name || (role === 'SUPER_ADMIN' ? 'Super Admin' : 'Admin')}
                    </Text>
                  </TouchableOpacity>
                )}

                {/* 🚪 Desktop Sign Out Button */}
                {isDesktop && (
                  <TouchableOpacity
                    style={[
                      desktopStyles.topLogoutBtn,
                      isLight && desktopStyles.topLogoutBtnLight,
                      isDarkTheme && desktopStyles.topLogoutBtnDark,
                    ]}
                    onPress={handleLogout}
                    activeOpacity={0.8}
                    accessibilityLabel="Log Out"
                  >
                    <Ionicons name="log-out-outline" size={14} color="#ef4444" />
                    <Text style={desktopStyles.topLogoutBtnText}>Logout</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          </View>
        )}

        {/* 👁️ Shopify-Style Safe Executive Impersonation Banner */}
        <AdminImpersonationBanner
          target={impersonationTarget}
          onExit={() => setImpersonationTarget(null)}
        />


        {/* Tabs fills all remaining vertical space after the top sub-tabs header bar.
             The AnimatedPurpleBottomBar auto-hides on desktop (isDesktop check inside it).
             contentStyle gives each screen:
               - flex:1 so it fills all available height
               - paddingBottom on mobile so content clears the 64px floating tab bar
             On desktop paddingBottom is 0 (sidebar navigation, no tab bar). */}
        {/* 📱 TABS VIEW CONTAINER (Animated 4D Smooth Motion on tab switch) */}
        <Animated.View style={{ flex: 1, opacity: fadeAnim }}>
          <Tabs
            tabBar={(props: any) => (
              <AnimatedPurpleBottomBar
                {...props}
                onTabPressTrigger={triggerTabsAnimation}
              />
            )}
            screenOptions={{
            headerShown: false,
            animation: 'fade',
            sceneStyle: {
              flex: 1,
              // Mobile: reserve space at bottom for the floating tab bar (height 54-66 + safe area)
              paddingBottom: isDesktop ? 0 : (Platform.OS === 'ios' ? 70 : 58),
            },
          }}
        >
          {ALL_TABS.map((name) => {
            const isShown = visible.has(name);
            if (name === 'index') {
              const isOverview = role === 'ADMIN' || role === 'SUPER_ADMIN';
              return (
                <Tabs.Screen
                  key={name}
                  name="index"
                  options={{
                    title: getHomeTitle(role),
                    tabBarLabel: getHomeTitle(role),
                    href: isShown ? undefined : null,
                    tabBarIcon: ({ color, focused }) => (
                      <Ionicons
                        size={23}
                        name={isOverview ? (focused ? 'analytics' : 'analytics-outline') : (focused ? 'home' : 'home-outline')}
                        color={color}
                      />
                    ),
                  }}
                />
              );
            }
            if (name === 'more') {
              return (
                <Tabs.Screen
                  key={name}
                  name="more"
                  options={{
                    title: t('tabMore', 'More'),
                    href: isShown ? undefined : null,
                    tabBarIcon: ({ color, focused }) => (
                      <Ionicons size={23} name={focused ? 'grid' : 'grid-outline'} color={color} />
                    ),
                  }}
                />
              );
            }
            if (name === 'admin_more') {
              return (
                <Tabs.Screen
                  key={name}
                  name="admin_more"
                  options={{
                    title: t('tabMore', 'More'),
                    href: isShown ? undefined : null,
                    tabBarIcon: ({ color, focused }) => (
                      <Ionicons size={23} name={focused ? 'grid' : 'grid-outline'} color={color} />
                    ),
                  }}
                />
              );
            }
            if (name === 'farmers') {
              const isGardenAdvisor = role === 'GARDEN_ADVISOR';
              return (
                <Tabs.Screen
                  key={name}
                  name="farmers"
                  options={{
                    title: isGardenAdvisor ? t('tabGardens', 'Gardens') : t('tabFarmers', 'Farmers'),
                    href: isShown ? undefined : null,
                    tabBarIcon: ({ color, focused }) => (
                      <TabIconWithUnreadDot showDot={hasUnreadChat}>
                        <Ionicons size={23} name={focused ? 'leaf' : 'leaf-outline'} color={color} />
                      </TabIconWithUnreadDot>
                    ),
                  }}
                />
              );
            }
            const meta = TAB_META[name];
            const showUnreadDot = hasUnreadChat && (name === 'market' || name === 'chat');
            if (name === 'cart') {
              return (
                <Tabs.Screen
                  key={name}
                  name={name}
                  options={{
                    title: t(meta.key, meta.title),
                    href: isShown ? undefined : null,
                    tabBarIcon: ({ color, focused }) => (
                      <TabIconWithCartCount count={cartItemCount}>
                        <Ionicons size={23} name={focused ? meta.iconFilled : meta.icon} color={color} />
                      </TabIconWithCartCount>
                    ),
                  }}
                />
              );
            }
            if (name === 'admin-products') {
              return (
                <Tabs.Screen
                  key={name}
                  name="admin-products"
                  options={{
                    title: 'Store',
                    tabBarLabel: 'Store',
                    href: isShown ? undefined : null,
                    tabBarIcon: ({ color, focused }) => (
                      <Ionicons size={23} name={focused ? 'storefront' : 'storefront-outline'} color={color} />
                    ),
                  }}
                />
              );
            }
            if (name === 'super-accounts') {
              return (
                <Tabs.Screen
                  key={name}
                  name="super-accounts"
                  options={{
                    title: 'Finance',
                    tabBarLabel: 'Finance',
                    href: isShown ? undefined : null,
                    tabBarIcon: ({ color, focused }) => (
                      <Ionicons size={23} name={focused ? 'cash' : 'cash-outline'} color={color} />
                    ),
                  }}
                />
              );
            }
            if (name === 'crop-disease-scanner') {
              return (
                <Tabs.Screen
                  key={name}
                  name="crop-disease-scanner"
                  options={{
                    title: 'Agri-Hub',
                    tabBarLabel: 'Agri-Hub',
                    href: isShown ? undefined : null,
                    tabBarIcon: ({ color, focused }) => (
                      <Ionicons size={23} name={focused ? 'leaf' : 'leaf-outline'} color={color} />
                    ),
                  }}
                />
              );
            }
            if (name === 'super-settings') {
              return (
                <Tabs.Screen
                  key={name}
                  name="super-settings"
                  options={{
                    title: 'Setting',
                    tabBarLabel: 'Setting',
                    href: isShown ? undefined : null,
                    tabBarIcon: ({ color, focused }) => (
                      <Ionicons size={23} name={focused ? 'settings' : 'settings-outline'} color={color} />
                    ),
                  }}
                />
              );
            }
            return (
              <Tabs.Screen
                key={name}
                name={name}
                options={{
                  title: t(meta.key, meta.title),
                  href: isShown ? undefined : null,
                  tabBarIcon: ({ color, focused }) => (
                    <TabIconWithUnreadDot showDot={showUnreadDot}>
                      <Ionicons size={23} name={focused ? meta.iconFilled : meta.icon} color={color} />
                    </TabIconWithUnreadDot>
                  ),
                }}
              />
            );
          })}

          {/* Hidden tool screens — accessed via More tab, navigation shortcuts, and direct links */}
          <Tabs.Screen
            name="new-settings"
            options={{
              href: null,
            }}
          />
          <Tabs.Screen
            name="satellite-map"
            options={{
              href: null,
            }}
          />
          <Tabs.Screen
            name="memberships"
            options={{
              href: null,
            }}
          />
          <Tabs.Screen
            name="coupons"
            options={{
              href: null,
            }}
          />
          <Tabs.Screen
            name="crop-intelligence"
            options={{
              href: null,
            }}
          />
          <Tabs.Screen
            name="dose"
            options={{
              href: null,
            }}
          />
          <Tabs.Screen
            name="advisor-profile"
            options={{
              href: null,
            }}
          />
          <Tabs.Screen
            name="farmer-profile-setup"
            options={{
              href: null,
            }}
          />
          <Tabs.Screen
            name="admin-offers"
            options={{
              href: null,
            }}
          />
          <Tabs.Screen
            name="partners"
            options={{
              href: null,
            }}
          />
        </Tabs>
        </Animated.View>

        {/* 🌟 SUPER PREMIUM MODALS & TOAST NOTIFICATIONS */}
        <GlobalCommandSearchModal
          visible={isSearchOpen}
          onClose={() => setIsSearchOpen(false)}
          onOpenHealthRadar={() => setIsHealthRadarOpen(true)}
          onStartImpersonation={(target) => setImpersonationTarget(target)}
        />
        <AdminHealthRadarModal
          visible={isHealthRadarOpen}
          onClose={() => setIsHealthRadarOpen(false)}
        />
        <AppMenuDrawer
          visible={isPillarsMenuOpen}
          onClose={() => setIsPillarsMenuOpen(false)}
          activePillarId={selectedPillarId}
        />
        <AdminLiveToastNotification />
      </View>
      </View>
    <UniversalCommandPalette activePortalId="ADMIN_HQ" />
  </PortalGuard>
);
}

const desktopStyles = StyleSheet.create({
  desktopMenuBrandGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginRight: 6,
  },
  menuTriggerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0, 255, 135, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.3)',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.md,
  },
  menuTriggerBtnText: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#00ff87',
  },
  desktopBrandBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  desktopLogoBox: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  desktopBrandText: {
    fontSize: 13,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
    letterSpacing: -0.2,
  },
  desktopBrandBadgeBox: {
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.4)',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
    backgroundColor: 'rgba(0, 255, 135, 0.15)',
    marginLeft: 3,
  },
  desktopBrandBadge: {
    fontSize: 8.5,
    fontFamily: FONT.extraBold,
    color: '#00ff87',
    backgroundColor: 'rgba(0, 255, 135, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.4)',
    paddingHorizontal: 3.5,
    paddingVertical: 1,
    borderRadius: 3,
  },
  subTabsMenuBox: {
    marginLeft: 16,
    paddingLeft: 10,
    borderLeftWidth: 1.5,
    borderLeftColor: 'rgba(0, 255, 135, 0.25)',
    marginVertical: 4,
    gap: 3,
  },
  subTabMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  subTabBullet: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#64748b',
  },
  subTabMenuText: {
    fontSize: 12,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    flex: 1,
  },
  topThemeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1,
    padding: 2.5,
    borderColor: 'rgba(0, 255, 135, 0.25)',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  topThemeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 14,
  },
  topThemeBtnActiveLight: {
    backgroundColor: '#16a34a',
  },
  topThemeBtnActiveDark: {
    backgroundColor: '#00ff87',
  },
  topThemeBtnText: {
    fontSize: 11,
    fontFamily: FONT.semiBold,
    color: '#94a3b8',
  },
  topHeaderRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  topProfileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.25)',
  },
  topProfileBtnLight: {
    backgroundColor: '#f8fafc',
    borderColor: 'rgba(22, 163, 74, 0.2)',
  },
  topProfileBtnDark: {
    backgroundColor: 'rgba(56, 189, 248, 0.08)',
    borderColor: 'rgba(56, 189, 248, 0.3)',
  },
  topProfileAvatar: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(56, 189, 248, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topProfileName: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
    color: '#e2e8f0',
    maxWidth: 110,
  },
  topLogoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 18,
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
  },
  topLogoutBtnLight: {
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
  },
  topLogoutBtnDark: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderColor: 'rgba(239, 68, 68, 0.4)',
  },
  topLogoutBtnText: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
    color: '#ef4444',
  },

  sidebar: {
    width: 256,
    backgroundColor: '#020b06',
    borderRightWidth: 1,
    borderRightColor: 'rgba(0, 255, 135, 0.18)',
    paddingVertical: 12,
    shadowColor: '#00ff87',
    shadowOffset: { width: 3, height: 0 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 6,
    zIndex: 99,
    ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(20px)' } as any) : {}),
  },
  brandLogoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    marginBottom: 12,
    gap: 8,
  },
  brandTitle: {
    fontSize: 15,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
    letterSpacing: -0.3,
  },
  brandSubtitle: {
    fontSize: 9.5,
    fontFamily: FONT.medium,
    color: '#6ee7b7',
    marginTop: 1,
  },
  brandBadgeText: {
    fontSize: 9,
    fontFamily: FONT.extraBold,
    color: '#00ff87',
    backgroundColor: 'rgba(0, 255, 135, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.4)',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
  },
  sidebarSectionTitle: {
    fontSize: 9,
    fontFamily: FONT.extraBold,
    color: '#00ff87',
    letterSpacing: 1.1,
    marginLeft: 14,
    marginBottom: 6,
  },
  menuNavCol: {
    paddingHorizontal: 8,
    gap: 6,
    paddingBottom: 10,
  },
  pillarCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8.5,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.16)',
    marginBottom: 4,
    position: 'relative',
    overflow: 'hidden',
  },
  pillarCardActive: {
    backgroundColor: 'rgba(0, 255, 135, 0.15)',
    borderColor: '#00ff87',
    shadowColor: '#00ff87',
    shadowOffset: { width: 0, height: 1.5 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 3,
  },
  pillarCardHover: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderColor: 'rgba(0, 255, 135, 0.35)',
  },
  pillarActiveBar: {
    position: 'absolute',
    left: 0,
    top: 4,
    bottom: 4,
    width: 3,
    backgroundColor: '#00ff87',
    borderTopRightRadius: 2,
    borderBottomRightRadius: 2,
  },
  pillarIconWrap: {
    width: 26,
    height: 26,
    borderRadius: 7,
    backgroundColor: 'rgba(0, 255, 135, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillarIconWrapActive: {
    backgroundColor: '#00ff87',
    borderColor: '#00ff87',
  },
  pillarContentCol: {
    flex: 1,
    marginLeft: 7,
  },
  pillarTitle: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#cbd5e1',
    letterSpacing: 0.1,
  },
  pillarTitleActive: {
    color: '#00ff87',
    fontFamily: FONT.extraBold,
  },
  pillarBadge: {
    backgroundColor: 'rgba(0, 255, 135, 0.12)',
    paddingHorizontal: 4,
    paddingVertical: 0.5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.25)',
  },
  pillarBadgeActive: {
    backgroundColor: 'rgba(0, 255, 135, 0.25)',
    borderColor: '#00ff87',
  },
  pillarBadgeText: {
    fontSize: 8,
    fontFamily: FONT.bold,
    color: '#94a3b8',
  },
  pillarBadgeTextActive: {
    color: '#00ff87',
    fontFamily: FONT.extraBold,
  },
  settingsBottomBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 8,
    paddingVertical: 5.5,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.2)',
    marginBottom: 6,
  },
  settingsBottomBtnText: {
    flex: 1,
    fontSize: 11.5,
    fontFamily: FONT.bold,
    color: '#cbd5e1',
  },
  settingsBottomBadge: {
    backgroundColor: 'rgba(0, 255, 135, 0.12)',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.25)',
  },
  settingsBottomBadgeText: {
    fontSize: 9,
    fontFamily: FONT.bold,
    color: '#00ff87',
  },
  navMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: RADIUS.lg,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.16)',
  },
  navMenuItemActive: {
    backgroundColor: 'rgba(0, 255, 135, 0.15)',
    borderWidth: 1,
    borderColor: '#00ff87',
    shadowColor: '#00ff87',
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 3,
  },
  navIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(0, 255, 135, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  navIconWrapActive: {
    backgroundColor: '#00ff87',
    borderColor: '#00ff87',
  },
  navMenuItemText: {
    fontSize: 13,
    fontFamily: FONT.bold,
    color: '#cbd5e1',
  },
  navMenuItemTextActive: {
    color: '#00ff87',
    fontFamily: FONT.extraBold,
  },
  sidebarBottom: {
    paddingHorizontal: 14,
    marginTop: 'auto',
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0, 255, 135, 0.15)',
  },
  headerActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(0, 255, 135, 0.1)',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.3)',
  },
  themeSwitcherBox: {
    flexDirection: 'row',
    gap: 3,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    padding: 3,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.25)',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  themeSwitcherBoxLight: {
    backgroundColor: '#f1f5f9',
    borderColor: 'rgba(22, 163, 74, 0.25)',
  },
  themeSwitcherBoxDark: {
    backgroundColor: 'rgba(2, 6, 23, 0.75)',
    borderColor: 'rgba(56, 189, 248, 0.3)',
  },
  themeBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 4,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeBtnActiveLight: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: 'rgba(234, 179, 8, 0.5)',
    shadowColor: '#f59e0b',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  themeBtnActiveMedium: {
    backgroundColor: 'rgba(0, 255, 135, 0.22)',
    borderWidth: 1,
    borderColor: '#00ff87',
    shadowColor: '#00ff87',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 3,
  },
  themeBtnActiveDark: {
    backgroundColor: 'rgba(56, 189, 248, 0.22)',
    borderWidth: 1,
    borderColor: '#38bdf8',
    shadowColor: '#38bdf8',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 3,
  },
  themeBtnText: {
    fontSize: 10,
    fontFamily: FONT.bold,
    color: '#94a3b8',
    letterSpacing: 0.1,
  },
  themeBtnTextActiveLight: {
    color: '#16a34a',
    fontFamily: FONT.extraBold,
  },
  themeBtnTextActiveMedium: {
    color: '#00ff87',
    fontFamily: FONT.extraBold,
  },
  themeBtnTextActiveDark: {
    color: '#38bdf8',
    fontFamily: FONT.extraBold,
  },
  topTabsHeaderBar: {
    backgroundColor: '#03140a',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0, 255, 135, 0.2)',
    paddingVertical: 8,
    paddingHorizontal: 16,
    zIndex: 90,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 3,
    width: '100%',
    maxWidth: '100%',
    overflow: 'hidden',
    ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(20px)', maxWidth: '100vw', overflowX: 'hidden' } as any) : {}),
  },
  topTabsHeaderInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    width: '100%',
    maxWidth: '100%',
    overflow: 'hidden',
  },
  topTabsAnimatedContainer: {
    flex: 1,
    minWidth: 0,
    maxWidth: '100%',
    overflow: 'hidden',
  },
  topTabsScrollContent: {
    alignItems: 'center',
    paddingRight: 12,
  },
  segmentedTabContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.2)',
    padding: 3.5,
    gap: 4,
  },
  segmentedTabItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6.5,
    minHeight: 32,
    borderRadius: RADIUS.sm,
    backgroundColor: 'transparent',
  },
  segmentedTabItemActive: {
    backgroundColor: '#00ff87',
    shadowColor: '#00ff87',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 3,
  },
  segmentedTabItemHover: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  segmentedTabText: {
    fontSize: 11.5,
    letterSpacing: 0.1,
  },
  segmentedTabTextInactive: {
    color: '#94a3b8',
    fontFamily: FONT.medium,
  },
  segmentedTabTextActive: {
    color: '#020d06',
    fontFamily: FONT.bold,
  },
  spotlightTriggerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0, 255, 135, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.3)',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    flexShrink: 0,
  },
  spotlightTriggerText: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#94a3b8',
  },
  kbdBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  kbdText: {
    fontSize: 9,
    fontFamily: FONT.bold,
    color: '#00ff87',
  },
  healthRadarTriggerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0, 255, 135, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.3)',
    paddingHorizontal: 10,
    paddingVertical: 5.5,
    borderRadius: RADIUS.pill,
    flexShrink: 0,
  },
  healthRadarDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#00ff87',
  },
  healthRadarText: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#00ff87',
  },
});

const layoutStyles = StyleSheet.create({
  rootContainer: {
    flex: 1,
    width: '100%',
    maxWidth: '100%',
    height: '100%',
    overflow: 'hidden' as any,
    ...(Platform.OS === 'web'
      ? {
          height: '100dvh' as any,
          maxHeight: '100dvh' as any,
          maxWidth: '100vw' as any,
          overflowX: 'hidden' as any,
        }
      : {}),
  },
});

const mobileStyles = StyleSheet.create({
  menuButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
  },
  mobileTopBar: {
    height: 48,
    width: '100%',
    maxWidth: '100%',
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0, 255, 135, 0.18)',
    zIndex: 95,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 4,
    ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(20px)', maxWidth: '100vw', overflowX: 'hidden' } as any) : {}),
  },
  brandBox: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  logoSquircle: {
    width: 26,
    height: 26,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
    elevation: 2,
  },
  brandTitle: {
    fontSize: 13,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
    letterSpacing: -0.3,
  },
  brandBadgeBox: {
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.4)',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 3,
    backgroundColor: 'rgba(0, 255, 135, 0.15)',
  },
  brandBadge: {
    fontSize: 8,
    fontFamily: FONT.extraBold,
    color: '#00ff87',
    backgroundColor: 'rgba(0, 255, 135, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.4)',
    paddingHorizontal: 3.5,
    paddingVertical: 0.5,
    borderRadius: 3,
  },
  pillarSelectorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    minHeight: 28,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(0, 255, 135, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.35)',
    maxWidth: 140,
  },
  pillarSelectorText: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
    color: '#00ff87',
    letterSpacing: 0.1,
  },
  actionsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  actionBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radarDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#00ff87',
  },
});

