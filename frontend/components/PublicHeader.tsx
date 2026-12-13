import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  useWindowDimensions,
  Platform,
  Modal,
  Linking,
  Animated as RNAnimated,
  LayoutChangeEvent,
} from 'react-native';
import { useRouter, usePathname } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/src/store/auth-context';
import { FONT, RADIUS, premiumShadow } from '@/constants/theme';
import { buildAppDownloadUrl, resolveShareKingId } from '@/src/utils/referralTracking';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandLogo } from '@/src/components/BrandLogo';

// ── Streamlined Top & Mobile Navigation: Single Source of Truth ──
export const MAIN_NAV_LINKS = [
  {
    id: 'home',
    label: 'Home',
    path: '/',
    icon: 'home-outline',
    activeIcon: 'home',
    image: null,
    color: '#10b981',
    bg: 'rgba(16,185,129,0.1)',
    bgNight: 'rgba(16,185,129,0.22)',
    glow: ['rgba(16, 185, 129, 0.24)', 'rgba(5, 150, 105, 0.12)', 'rgba(16, 185, 129, 0.02)'],
    glowNight: ['rgba(16, 185, 129, 0.35)', 'rgba(5, 150, 105, 0.20)', 'rgba(16, 185, 129, 0.06)'],
    laser: ['#00ff87', '#10b981', '#059669'],
    border: 'rgba(16, 185, 129, 0.5)',
    shadow: '#10b981',
    isAction: 'home',
  },
  {
    id: 'farming',
    label: 'Farming',
    path: '/topic/Farming',
    icon: 'leaf-outline',
    activeIcon: 'leaf',
    image: require('@/assets/images/icon_farming_3d_clean.png'),
    color: '#10b981',
    bg: 'rgba(16,185,129,0.1)',
    bgNight: 'rgba(16,185,129,0.22)',
    glow: ['rgba(16, 185, 129, 0.24)', 'rgba(5, 150, 105, 0.12)', 'rgba(16, 185, 129, 0.02)'],
    glowNight: ['rgba(16, 185, 129, 0.35)', 'rgba(5, 150, 105, 0.20)', 'rgba(16, 185, 129, 0.06)'],
    laser: ['#00ff87', '#10b981', '#059669'],
    border: 'rgba(16, 185, 129, 0.5)',
    shadow: '#10b981',
  },
  {
    id: 'doctors',
    label: 'Crop Doctors',
    path: '/topic/Crop-Doctors',
    icon: 'medkit-outline',
    activeIcon: 'medkit',
    image: require('@/assets/images/icon_cropdoctors_3d_clean.png'),
    color: '#06b6d4',
    bg: 'rgba(6,182,212,0.1)',
    bgNight: 'rgba(6,182,212,0.22)',
    glow: ['rgba(6, 182, 212, 0.24)', 'rgba(8, 145, 178, 0.12)', 'rgba(6, 182, 212, 0.02)'],
    glowNight: ['rgba(6, 182, 212, 0.35)', 'rgba(8, 145, 178, 0.20)', 'rgba(6, 182, 212, 0.06)'],
    laser: ['#38bdf8', '#06b6d4', '#0284c7'],
    border: 'rgba(6, 182, 212, 0.5)',
    shadow: '#06b6d4',
  },
  {
    id: 'gardening',
    label: 'Gardening',
    path: '/topic/Gardening',
    icon: 'flower-outline',
    activeIcon: 'flower',
    image: require('@/assets/images/icon_gardening_3d_clean.png'),
    color: '#e11d48',
    bg: 'rgba(225,29,72,0.1)',
    bgNight: 'rgba(225,29,72,0.22)',
    glow: ['rgba(225, 29, 72, 0.24)', 'rgba(190, 18, 60, 0.12)', 'rgba(225, 29, 72, 0.02)'],
    glowNight: ['rgba(225, 29, 72, 0.35)', 'rgba(190, 18, 60, 0.20)', 'rgba(225, 29, 72, 0.06)'],
    laser: ['#fb7185', '#e11d48', '#be123c'],
    border: 'rgba(225, 29, 72, 0.5)',
    shadow: '#e11d48',
  },
  {
    id: 'store',
    label: 'Agri Store',
    path: '/shop',
    aliases: ['/agristore'],
    icon: 'storefront-outline',
    activeIcon: 'storefront',
    image: require('@/assets/images/icon_agristore_3d_clean.png'),
    color: '#f97316',
    bg: 'rgba(249,115,22,0.1)',
    bgNight: 'rgba(249,115,22,0.22)',
    glow: ['rgba(249, 115, 22, 0.24)', 'rgba(234, 88, 12, 0.12)', 'rgba(249, 115, 22, 0.02)'],
    glowNight: ['rgba(249, 115, 22, 0.35)', 'rgba(234, 88, 12, 0.20)', 'rgba(249, 115, 22, 0.06)'],
    laser: ['#fb923c', '#f97316', '#ea580c'],
    border: 'rgba(249, 115, 22, 0.5)',
    shadow: '#f97316',
  },
];



export default function PublicHeader({
  onCartPress,
  cartItemCount,
  themeMode: propThemeMode,
  onThemeToggle,
}: {
  onCartPress?: () => void;
  cartItemCount?: number;
  themeMode?: 'day' | 'night';
  onThemeToggle?: (mode: 'day' | 'night') => void;
} = {}) {
  const router = useRouter();
  const pathname = usePathname();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isDesktop = width > 768;
  const isTablet = width > 768 && width <= 1024;
  const isMobile = width <= 768;
  const { user } = useAuth();

  const [helplineModalOpen, setHelplineModalOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);

  // Synchronized Theme state
  const [internalTheme, setInternalTheme] = useState<'day' | 'night'>('day');
  const activeTheme = propThemeMode || internalTheme;
  const isDay = activeTheme === 'day';

  // Synchronized Language state
  const [lang, setLang] = useState<'EN' | 'PA' | 'HI'>('EN');

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      const savedTheme = localStorage.getItem('farmsking_theme_mode');
      if (savedTheme === 'night' || savedTheme === 'day') {
        setInternalTheme(savedTheme);
      }
      const savedLang = localStorage.getItem('farmsking_user_language');
      const isExplicit = localStorage.getItem('farmsking_user_language_explicit');
      if (savedLang && isExplicit === 'true') {
        const u = savedLang.toUpperCase();
        if (u === 'EN' || u === 'PA' || u === 'HI') setLang(u as any);
      } else {
        setLang('EN');
      }
      const handleStorage = () => {
        const t = localStorage.getItem('farmsking_theme_mode');
        if (t === 'night' || t === 'day') setInternalTheme(t);
        const l = localStorage.getItem('farmsking_user_language');
        const exp = localStorage.getItem('farmsking_user_language_explicit');
        if (l && exp === 'true') {
          const u = l.toUpperCase();
          if (u === 'EN' || u === 'PA' || u === 'HI') setLang(u as any);
        } else {
          setLang('EN');
        }
      };
      window.addEventListener('storage', handleStorage);
      return () => window.removeEventListener('storage', handleStorage);
    }
  }, []);

  const handleToggleTheme = (mode: 'day' | 'night') => {
    setInternalTheme(mode);
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      localStorage.setItem('farmsking_theme_mode', mode);
      window.dispatchEvent(new Event('storage'));
    }
    if (onThemeToggle) onThemeToggle(mode);
  };

  const handleLanguageChange = (l: 'EN' | 'PA' | 'HI') => {
    setLang(l);
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      localStorage.setItem('farmsking_user_language', l.toLowerCase());
      localStorage.setItem('farmsking_user_language_explicit', 'true');
      window.dispatchEvent(new Event('storage'));
      window.dispatchEvent(new CustomEvent('farmsking_language_change', { detail: l }));
    }
  };

  // Animated Gliding Pill for Theme Toggle (Day / Night)
  const themeAnim = useRef(new RNAnimated.Value(isDay ? 0 : 1)).current;
  useEffect(() => {
    RNAnimated.spring(themeAnim, {
      toValue: isDay ? 0 : 1,
      tension: 100,
      friction: 10,
      useNativeDriver: false,
    }).start();
  }, [isDay]);

  // Animated Gliding Pill for Language Selector [ EN | PA | HI ]
  const langAnim = useRef(new RNAnimated.Value(lang === 'EN' ? 0 : lang === 'PA' ? 1 : 2)).current;
  useEffect(() => {
    const targetIdx = lang === 'EN' ? 0 : lang === 'PA' ? 1 : 2;
    RNAnimated.spring(langAnim, {
      toValue: targetIdx,
      tension: 100,
      friction: 10,
      useNativeDriver: false,
    }).start();
  }, [lang]);

  // Pulse animation on Login CTA when no user
  const pulseScale = useSharedValue(1);
  useEffect(() => {
    if (!user) {
      pulseScale.value = withRepeat(
        withSequence(withTiming(1.05, { duration: 1400 }), withTiming(1, { duration: 1400 })),
        -1,
        true
      );
    }
  }, [user]);
  const pulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulseScale.value }] }));

  // Live pulsing beacon animation for Sticky Helpline button
  const beaconScale = useSharedValue(1);
  const beaconOpacity = useSharedValue(0.7);
  useEffect(() => {
    beaconScale.value = withRepeat(
      withSequence(withTiming(1.5, { duration: 900 }), withTiming(1, { duration: 900 })),
      -1,
      true
    );
    beaconOpacity.value = withRepeat(
      withSequence(withTiming(0.2, { duration: 900 }), withTiming(0.85, { duration: 900 })),
      -1,
      true
    );
  }, []);
  const beaconAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: beaconScale.value }],
    opacity: beaconOpacity.value,
  }));

  const isActive = (path: string) =>
    pathname === path || (path === '/' && (pathname === '/index' || pathname === ''));

  const getNavActiveIndex = () => {
    if (helplineModalOpen) return -1;
    const foundIdx = MAIN_NAV_LINKS.findIndex((link) => {
      if (link.path === '/' || link.path === '') {
        return pathname === '/' || pathname === '/index' || pathname === '';
      }
      if ((link as any).aliases && (link as any).aliases.some((a: string) => pathname.startsWith(a))) {
        return true;
      }
      return pathname.startsWith(link.path);
    });
    return foundIdx !== -1 ? foundIdx : 0;
  };

  const navActiveIndex = getNavActiveIndex();
  const initialIndex = typeof window !== 'undefined' && (window as any).__fk_nav_index !== undefined
    ? (window as any).__fk_nav_index
    : navActiveIndex;
  const navSlideAnim = useRef(new RNAnimated.Value(initialIndex)).current;
  const [navMeasurements, setNavMeasurements] = useState<{ x: number; width: number }[]>([]);
  const [mobileMeasurements, setMobileMeasurements] = useState<{ x: number; width: number }[]>([]);
  const [mobileRibbonWidth, setMobileRibbonWidth] = useState(0);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as any).__fk_nav_index = navActiveIndex;
    }
    RNAnimated.spring(navSlideAnim, {
      toValue: navActiveIndex,
      tension: 68,
      friction: 10,
      useNativeDriver: false,
    }).start();
  }, [navActiveIndex, helplineModalOpen]);

  const handleNavLayout = (index: number, e: LayoutChangeEvent) => {
    const { x, width } = e.nativeEvent.layout;
    setNavMeasurements((prev) => {
      const next = [...prev];
      next[index] = { x, width };
      return next;
    });
  };

  const handleMobileNavLayout = (index: number, e: LayoutChangeEvent) => {
    const { x, width } = e.nativeEvent.layout;
    setMobileMeasurements((prev) => {
      const next = [...prev];
      next[index] = { x, width };
      return next;
    });
  };

  const goTo = (path: string) => {
    setMoreMenuOpen(false);
    try {
      router.push(path as any);
    } catch {
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        const target = path.startsWith('/(auth)') ? path.replace('/(auth)', '') : path;
        window.location.href = target || path;
      }
    }
  };

  const goToDashboard = () => {
    setMoreMenuOpen(false);
    const activeRoles = Array.from(
      new Set(
        [
          user?.role,
          ...(Array.isArray((user as any)?.roles) ? (user as any).roles : []),
        ].filter(Boolean)
      )
    );
    if (activeRoles.includes('ADMIN') || activeRoles.includes('SUPER_ADMIN')) {
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.open('https://admin.farmsking.in', '_blank');
      } else {
        router.push('/(partner)/(tabs)' as any);
      }
      return;
    }
    if (activeRoles.includes('SELLER')) {
      router.push('/seller-dashboard' as any);
      return;
    }
    if (
      ['AGENT', 'ADVISOR', 'FARM_ADVISOR', 'GARDEN_ADVISOR', 'TECHNICAL_TRAINER'].some((r) =>
        activeRoles.includes(r)
      )
    ) {
      router.push('/(partner)/(tabs)' as any);
      return;
    }
    router.push('/(user)/(tabs)' as any);
  };

  const handleNavClick = (link: (typeof MAIN_NAV_LINKS)[0]) => {
    setMoreMenuOpen(false);
    const targetIdx = MAIN_NAV_LINKS.findIndex((l) => l.id === link.id);

    // Immediately trigger fluid spring glider animation to the clicked tab!
    if (targetIdx !== -1) {
      if (typeof window !== 'undefined') {
        (window as any).__fk_nav_index = targetIdx;
      }
      RNAnimated.spring(navSlideAnim, {
        toValue: targetIdx,
        tension: 68,
        friction: 10,
        useNativeDriver: false,
      }).start();
    }

    if (link.isAction === 'home') {
      setHelplineModalOpen(false);
      if (pathname === '/' || pathname === '/index' || pathname === '') {
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
      }
      setTimeout(() => goTo('/'), 160);
      return;
    }

    if (link.isAction === 'helpline') {
      setHelplineModalOpen(true);
      return;
    }

    if (link.isAction === 'mandi') {
      setHelplineModalOpen(false);
      if (pathname === '/' || pathname === '/index' || pathname === '') {
        if (Platform.OS === 'web' && typeof document !== 'undefined') {
          const el = document.getElementById('mandi-rates') || document.querySelector('[data-mandi-rates="true"]');
          if (el) {
            el.scrollIntoView({ behavior: 'smooth' });
            return;
          }
        }
      }
      setTimeout(() => router.push('/#mandi-rates' as any), 160);
      return;
    }

    setHelplineModalOpen(false);
    // Smooth visual glide buffer allows the organic spring motion to be fully seen
    setTimeout(() => {
      goTo(link.path);
    }, 160);
  };

  const handleOpenWhatsApp = () => {
    const text = encodeURIComponent(
      'Hello FarmsKing Expert Team, I need immediate farming and crop guidance.'
    );
    const url = `https://wa.me/919577622000?text=${text}`;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(url, '_blank');
    } else {
      Linking.openURL(url);
    }
  };

  const handleOpenCall = () => {
    Linking.openURL('tel:9577622000');
  };

  const [appDownloadUrl, setAppDownloadUrl] = useState<string>('https://www.farmsking.in');

  useEffect(() => {
    import('@/src/api/appSettings.api')
      .then(({ getSupportContact }) => {
        getSupportContact()
          .then((contact) => {
            if (contact?.appDownloadUrl && contact.appDownloadUrl.trim()) {
              setAppDownloadUrl(contact.appDownloadUrl.trim());
            }
          })
          .catch(() => {});
      })
      .catch(() => {});
  }, []);

  const handleDownloadApp = () => {
    const resolvedDownloadUrl = buildAppDownloadUrl(resolveShareKingId(user), appDownloadUrl);
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(resolvedDownloadUrl, '_blank');
    } else {
      Linking.openURL(resolvedDownloadUrl).catch(() => {});
    }
  };

  // When a user is logged in, keep policy/terms/contact/tracking pages feeling like
  // native in-app screens with a Back button instead of showing the public website navbar.
  if (Boolean(user)) {
    const cleanPath = (pathname || '').toLowerCase();
    const pageTitle = cleanPath.includes('terms')
      ? 'Terms of Service'
      : cleanPath.includes('privacy')
        ? 'Privacy Policy'
        : cleanPath.includes('refund')
          ? 'Refund & Cancellation Policy'
          : cleanPath.includes('shipping')
            ? 'Shipping & Delivery Policy'
            : cleanPath.includes('contact')
              ? 'Contact Us'
              : cleanPath.includes('order-tracking')
                ? 'Track Order'
                : cleanPath.includes('account-deletion')
                  ? 'Account Deletion'
                  : 'FarmsKing';

    const handleInAppBack = () => {
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/(user)/(tabs)' as any);
      }
    };

    return (
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingTop: Math.max(insets.top + 8, 12),
          paddingBottom: 11,
          paddingHorizontal: 14,
          backgroundColor: isDay ? '#ffffff' : '#0f172a',
          borderBottomWidth: 1,
          borderBottomColor: isDay ? '#e2e8f0' : 'rgba(255,255,255,0.10)',
          zIndex: 100,
        }}
      >
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={handleInAppBack}
          accessibilityLabel="Go Back"
          style={{
            width: 36,
            height: 36,
            borderRadius: 18,
            backgroundColor: isDay ? '#f1f5f9' : 'rgba(255,255,255,0.10)',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="arrow-back" size={19} color={isDay ? '#0f172a' : '#f8fafc'} />
        </TouchableOpacity>
        <Text
          style={{
            flex: 1,
            textAlign: 'center',
            fontSize: 15.5,
            fontFamily: FONT.extraBold,
            color: isDay ? '#0f172a' : '#f8fafc',
            paddingHorizontal: 8,
          }}
          numberOfLines={1}
        >
          {pageTitle}
        </Text>
        <View style={{ width: 36 }} />
      </View>
    );
  }

  return (
    <>
      {/* ── Main Floating Capsule Header ── */}
      <View
        style={[
          styles.header,
          isDay ? styles.headerDay : styles.headerNight,
          isMobile && styles.headerMobile,
          isMobile && Platform.OS !== 'web' && { top: Math.max(insets.top + 4, 12) },
        ]}
      >
        {Platform.OS === 'web' && (
          <BlurView
            intensity={45}
            tint={isDay ? 'light' : 'dark'}
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { borderRadius: isMobile ? 20 : 28, pointerEvents: 'none' as any }]}
          />
        )}

        {/* Row 1: Logo, Streamlined Desktop Links & Right Controls */}
        <View style={[styles.topRow, isMobile && { flexWrap: 'nowrap' }]}>
          {/* Logo (Compact Favicon on Mobile to save space, Full Brand Logo on Desktop) */}
          <TouchableOpacity
            style={[
              styles.logo,
              !isDay && styles.logoNightPill,
              isMobile && { flexShrink: 0, paddingHorizontal: 4, paddingVertical: 2 },
            ]}
            onPress={() => goTo('/')}
            activeOpacity={0.8}
          >
            {isMobile ? (
              <Image
                source={require('@/assets/images/favicon.png')}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 9,
                  ...(Platform.OS === 'web' ? ({
                    filter: !isDay
                      ? 'drop-shadow(0 0 8px rgba(16, 185, 129, 0.45))'
                      : 'drop-shadow(0 2px 6px rgba(0, 0, 0, 0.15))',
                  } as any) : {}),
                }}
                resizeMode="contain"
              />
            ) : (
              <BrandLogo
                height={44}
                width={152}
                useHdQuality={true}
                dark={!isDay}
                resizeMode="contain"
                style={[
                  !isDay && Platform.OS === 'web' ? ({
                    filter: 'drop-shadow(0 2px 10px rgba(16, 185, 129, 0.28)) drop-shadow(0 0 16px rgba(245, 158, 11, 0.16))',
                  } as any) : {},
                ]}
              />
            )}
          </TouchableOpacity>

          {/* Desktop Nav: Streamlined Links with Smooth Gliding Colorful Spring Pill */}
          {isDesktop && (
            <View style={styles.navLinks}>
              {navMeasurements.length === MAIN_NAV_LINKS.length && (
                <RNAnimated.View
                  style={[
                    styles.desktopGlidingPill,
                    {
                      left: navSlideAnim.interpolate({
                        inputRange: MAIN_NAV_LINKS.map((_, i) => i),
                        outputRange: navMeasurements.map((m) => m?.x ?? 0),
                        extrapolate: 'clamp',
                      }),
                      width: navSlideAnim.interpolate({
                        inputRange: MAIN_NAV_LINKS.map((_, i) => i),
                        outputRange: navMeasurements.map((m) => m?.width ?? 0),
                        extrapolate: 'clamp',
                      }),
                      borderColor: MAIN_NAV_LINKS[navActiveIndex]?.border || 'rgba(16, 185, 129, 0.45)',
                      shadowColor: MAIN_NAV_LINKS[navActiveIndex]?.shadow || '#10b981',
                    },
                  ]}
                  pointerEvents="none"
                >
                  <LinearGradient
                    colors={
                      (isDay
                        ? MAIN_NAV_LINKS[navActiveIndex]?.glow || ['rgba(16,185,129,0.22)', 'rgba(5,150,105,0.06)']
                        : MAIN_NAV_LINKS[navActiveIndex]?.glowNight || ['rgba(16,185,129,0.35)', 'rgba(5,150,105,0.12)']) as [string, string, ...string[]]
                    }
                    start={{ x: 0, y: 0 }}
                    end={{ x: 0, y: 1 }}
                    style={StyleSheet.absoluteFill}
                  />
                  <LinearGradient
                    colors={(MAIN_NAV_LINKS[navActiveIndex]?.laser || ['#00ff87', '#10b981']) as [string, string, ...string[]]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.desktopLaserBar}
                  />
                </RNAnimated.View>
              )}

              {MAIN_NAV_LINKS.map((link, idx) => {
                const active = navActiveIndex === idx;
                return (
                  <TouchableOpacity
                    key={link.id}
                    onPress={() => handleNavClick(link)}
                    onLayout={(e) => handleNavLayout(idx, e)}
                    activeOpacity={0.8}
                    style={styles.navLinkWrap}
                  >
                    <View
                      style={[
                        styles.navLink,
                        isDay ? styles.navLinkDay : styles.navLinkNight,
                        styles.navLinkInner,
                        width < 1260 && { paddingHorizontal: 7, paddingVertical: 5 },
                        active && (isDay ? styles.navLinkActiveDay : styles.navLinkActiveNight),
                      ]}
                    >
                      {link.image ? (
                        <Image
                          source={link.image}
                          style={[
                            styles.navLinkIconImg,
                            Platform.OS === 'web'
                              ? ({
                                  transform: active ? 'scale(1.15)' : 'scale(1)',
                                  transition: 'transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1)',
                                } as any)
                              : active
                              ? { transform: [{ scale: 1.15 }] }
                              : {},
                          ]}
                          resizeMode="contain"
                        />
                      ) : (
                        <View
                          style={[
                            Platform.OS === 'web'
                              ? ({
                                  transform: active ? 'scale(1.18)' : 'scale(1)',
                                  transition: 'transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1)',
                                } as any)
                              : active
                              ? { transform: [{ scale: 1.15 }] }
                              : {},
                          ]}
                        >
                          <Ionicons
                            name={(active && link.activeIcon ? link.activeIcon : link.icon) as any}
                            size={15}
                            color={active ? link.color : isDay ? '#1e293b' : '#94a3b8'}
                          />
                        </View>
                      )}
                      <Text
                        style={[
                          styles.navLinkText,
                          isDay ? styles.navLinkTextDay : styles.navLinkTextNight,
                          width < 1260 && { fontSize: 12 },
                          active && { color: link.color, fontFamily: FONT.extraBold },
                          Platform.OS === 'web'
                            ? ({
                                transition: 'color 0.3s ease',
                              } as any)
                            : {},
                        ]}
                      >
                        {link.label}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* Right Actions: Sticky Helpline, Theme, Lang, Cart, Auth */}
          <View style={[styles.rightActions, isMobile && { gap: width < 380 ? 3 : 4, flexShrink: 0 }]}>
            {/* ── Sticky Quick Helpline: WhatsApp / Call 95776-22000 ── */}
            <TouchableOpacity
              style={[
                styles.stickyHelplineBtn,
                isDay ? styles.stickyHelplineBtnDay : styles.stickyHelplineBtnNight,
                isMobile && styles.stickyHelplineBtnMobile,
              ]}
              onPress={() => setHelplineModalOpen(true)}
              activeOpacity={0.85}
              accessibilityLabel="Farmer Quick Helpline 95776-22000"
            >
              <LinearGradient
                colors={['#10b981', '#059669']}
                style={[styles.stickyHelplineGradient, isMobile && { paddingHorizontal: width < 380 ? 6 : 8, paddingVertical: 4.5 }]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                {/* Live Pulsing Beacon */}
                <View style={styles.beaconWrap}>
                  <Animated.View style={[styles.beaconAura, beaconAnimStyle]} />
                  <View style={styles.beaconDot} />
                </View>

                {/* Dual Icons: WhatsApp & Call */}
                <View style={styles.helplineIcons}>
                  <Ionicons name="logo-whatsapp" size={isMobile ? 12 : 14} color="#ffffff" />
                  <Ionicons name="call" size={isMobile ? 11 : 12} color="#ffffff" style={{ marginLeft: 2 }} />
                </View>

                {/* Phone & Kicker */}
                {!isMobile ? (
                  width >= 1180 ? (
                    <View style={styles.helplineTextBox}>
                      <Text style={styles.helplineKicker}>QUICK HELPLINE</Text>
                      <Text style={styles.helplineNumber}>95776-22000</Text>
                    </View>
                  ) : (
                    <Text style={styles.helplineMobileNumber}>95776-22000</Text>
                  )
                ) : (
                  width >= 410 ? (
                    <Text style={styles.helplineMobileNumber}>
                      {width < 460 ? 'Helpline' : '95776-22000'}
                    </Text>
                  ) : null
                )}
              </LinearGradient>
            </TouchableOpacity>

            {/* Day / Night Theme Toggle */}
            {isMobile ? (
              <TouchableOpacity
                style={[
                  styles.themeMobileBtn,
                  isDay ? styles.themeMobileBtnDay : styles.themeMobileBtnNight,
                ]}
                onPress={() => handleToggleTheme(isDay ? 'night' : 'day')}
                activeOpacity={0.8}
                accessibilityLabel="Toggle Day or Night theme"
              >
                <Ionicons
                  name={isDay ? 'sunny' : 'moon'}
                  size={13}
                  color={isDay ? '#d97706' : '#38bdf8'}
                />
              </TouchableOpacity>
            ) : (
              <View
                style={[
                  styles.themeToggleBox,
                  isDay ? styles.themeToggleBoxDay : styles.themeToggleBoxNight,
                ]}
              >
                <RNAnimated.View
                  style={[
                    styles.slidingThemePill,
                    isDay ? styles.slidingThemePillDay : styles.slidingThemePillNight,
                    {
                      left: themeAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: ['2%', '51%'],
                      }),
                    },
                  ]}
                />
                <TouchableOpacity
                  style={styles.themeSegment}
                  onPress={() => handleToggleTheme('day')}
                  activeOpacity={0.85}
                >
                  <Ionicons name="sunny" size={11} color={isDay ? '#b45309' : '#94a3b8'} />
                  <Text style={[styles.themeSegmentText, isDay ? styles.themeSegmentTextActiveDay : styles.themeSegmentTextNight]}>
                    Day
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.themeSegment}
                  onPress={() => handleToggleTheme('night')}
                  activeOpacity={0.85}
                >
                  <Ionicons name="moon" size={10.5} color={!isDay ? '#38bdf8' : (isDay ? '#475569' : '#94a3b8')} />
                  <Text style={[styles.themeSegmentText, !isDay ? styles.themeSegmentTextActiveNight : styles.themeSegmentTextDay]}>
                    Night
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Language Selector */}
            {isMobile ? (
              <TouchableOpacity
                style={[
                  styles.langMobileBtn,
                  isDay ? styles.langMobileBtnDay : styles.langMobileBtnNight,
                ]}
                onPress={() => {
                  const nextLang = lang === 'EN' ? 'PA' : lang === 'PA' ? 'HI' : 'EN';
                  handleLanguageChange(nextLang);
                }}
                activeOpacity={0.8}
                accessibilityLabel="Switch language"
              >
                <Text
                  style={[
                    styles.langMobileText,
                    isDay ? styles.langMobileTextDay : styles.langMobileTextNight,
                  ]}
                >
                  {lang}
                </Text>
              </TouchableOpacity>
            ) : (
              <View
                style={[
                  styles.langPicker,
                  isDay ? styles.langPickerDay : styles.langPickerNight,
                ]}
              >
                <RNAnimated.View
                  style={[
                    styles.slidingLangPill,
                    isDay ? styles.slidingLangPillDay : styles.slidingLangPillNight,
                    {
                      left: langAnim.interpolate({
                        inputRange: [0, 1, 2],
                        outputRange: ['2%', '35%', '68%'],
                      }),
                    },
                  ]}
                />
                <TouchableOpacity style={styles.langSegment} onPress={() => handleLanguageChange('EN')} activeOpacity={0.85}>
                  <Text
                    style={[
                      styles.langOption,
                      isDay ? styles.langOptionDay : styles.langOptionNight,
                      lang === 'EN' && (isDay ? styles.langOptionActiveDay : styles.langOptionActiveNight),
                    ]}
                  >
                    English
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.langSegment} onPress={() => handleLanguageChange('PA')} activeOpacity={0.85}>
                  <Text
                    style={[
                      styles.langOption,
                      isDay ? styles.langOptionDay : styles.langOptionNight,
                      lang === 'PA' && (isDay ? styles.langOptionActiveDay : styles.langOptionActiveNight),
                    ]}
                  >
                    ਪੰਜਾਬੀ
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.langSegment} onPress={() => handleLanguageChange('HI')} activeOpacity={0.85}>
                  <Text
                    style={[
                      styles.langOption,
                      isDay ? styles.langOptionDay : styles.langOptionNight,
                      lang === 'HI' && (isDay ? styles.langOptionActiveDay : styles.langOptionActiveNight),
                    ]}
                  >
                    हिंदी
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Cart */}
            <TouchableOpacity
              style={[styles.iconBtn, isDay ? styles.iconBtnDay : styles.iconBtnNight]}
              onPress={onCartPress || (() => router.push('/shop'))}
              activeOpacity={0.8}
              accessibilityRole="link"
              {...(Platform.OS === 'web' ? { href: '/shop' } : {})}
            >
              <Ionicons name="cart-outline" size={17} color={isDay ? '#334155' : '#e2e8f0'} />
              {cartItemCount && cartItemCount > 0 ? (
                <View style={styles.cartBadge}>
                  <Text style={styles.cartBadgeText}>{cartItemCount}</Text>
                </View>
              ) : null}
            </TouchableOpacity>

            {/* Login / Dashboard */}
            {user ? (
              <TouchableOpacity
                style={[styles.userBtn, isDay ? styles.userBtnDay : styles.userBtnNight]}
                onPress={goToDashboard}
                activeOpacity={0.85}
              >
                <LinearGradient
                  colors={isDay ? ['#059669', '#047857'] : ['#10b981', '#059669']}
                  style={styles.userBtnInner}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                >
                  <View style={styles.userAvatarCircle}>
                    <Text style={styles.userAvatarInitials}>
                      {(user.name || user.mobile || 'U').charAt(0).toUpperCase()}
                    </Text>
                  </View>
                  <View style={styles.userBtnTextBox}>
                    <Text style={styles.userBtnName} numberOfLines={1}>
                      {user.name ? user.name.split(' ')[0] : (user.mobile || 'Account')}
                    </Text>
                    <View style={styles.dashboardCueRow}>
                      <Text style={styles.dashboardCueText}>Dashboard</Text>
                      <Ionicons name="arrow-forward" size={10} color="#a7f3d0" />
                    </View>
                  </View>
                </LinearGradient>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                accessibilityRole="link"
                // @ts-ignore
                href="/login"
                style={[
                  styles.loginBtn,
                  isDay ? styles.loginBtnDay : styles.loginBtnNight,
                  isMobile && { borderRadius: RADIUS.pill },
                  Platform.OS === 'web' ? ({ cursor: 'pointer' } as any) : null,
                ]}
                onPress={() => {
                  setMoreMenuOpen(false);
                  if (Platform.OS === 'web' && typeof window !== 'undefined') {
                    try {
                      router.push('/(auth)/login' as any);
                    } catch {}
                    setTimeout(() => {
                      if (window.location.pathname === '/' || window.location.pathname === '' || window.location.pathname === '/index') {
                        window.location.href = '/login';
                      }
                    }, 60);
                  } else {
                    try {
                      router.push('/(auth)/login' as any);
                    } catch {
                      router.push('/login' as any);
                    }
                  }
                }}
                activeOpacity={0.85}
              >
                <LinearGradient
                  colors={
                    isDay
                      ? ['rgba(16,185,129,0.12)', 'rgba(16,185,129,0.05)']
                      : ['rgba(16,185,129,0.22)', 'rgba(16,185,129,0.10)']
                  }
                  style={[
                    styles.loginBtnInner,
                    isMobile && { paddingHorizontal: 8, paddingVertical: 5 },
                    !isMobile && width < 1260 && { paddingHorizontal: 10, paddingVertical: 6 },
                  ]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                >
                  <Ionicons
                    name="person-circle-outline"
                    size={isMobile ? 15 : 17}
                    color={isDay ? '#059669' : '#34d399'}
                  />
                  <View style={styles.loginBtnTextBox}>
                    <Text
                      style={[
                        styles.loginBtnText,
                        isDay ? styles.loginBtnTextDay : styles.loginBtnTextNight,
                        isMobile && { fontSize: 11 },
                      ]}
                      numberOfLines={1}
                    >
                      {isMobile || width < 1120 ? 'Login' : 'Login / Register'}
                    </Text>
                    {!isMobile && width >= 1260 && (
                      <Text
                        style={[
                          styles.loginBtnSubText,
                          isDay ? styles.loginBtnSubTextDay : styles.loginBtnSubTextNight,
                        ]}
                      >
                        Farmer &amp; Partner Portal
                      </Text>
                    )}
                  </View>
                </LinearGradient>
              </TouchableOpacity>
            )}
          </View>
        </View>

              </View>

      {/* ── Farmer 1-Tap Emergency Helpline Modal ── */}
      <Modal
        visible={helplineModalOpen}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setHelplineModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setHelplineModalOpen(false)}
          />
          <View
            style={[
              styles.helplineModalCard,
              isDay ? styles.helplineModalCardDay : styles.helplineModalCardNight,
            ]}
          >
            {/* Header */}
            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderLeft}>
                <LinearGradient
                  colors={['#10b981', '#047857']}
                  style={styles.modalHeaderIconBadge}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                >
                  <Ionicons name="headset" size={20} color="#ffffff" />
                </LinearGradient>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text
                      style={[
                        styles.modalTitle,
                        isDay ? styles.modalTitleDay : styles.modalTitleNight,
                      ]}
                    >
                      Farmer Quick Helpline
                    </Text>
                    <View style={styles.liveTagBadge}>
                      <View style={styles.liveTagDot} />
                      <Text style={styles.liveTagText}>24x7</Text>
                    </View>
                  </View>
                  <Text
                    style={[
                      styles.modalSub,
                      isDay ? styles.modalSubDay : styles.modalSubNight,
                    ]}
                  >
                    Instant 1-Tap Agronomy & Emergency Desk
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => setHelplineModalOpen(false)}
                style={[
                  styles.modalCloseBtn,
                  isDay ? styles.modalCloseBtnDay : styles.modalCloseBtnNight,
                ]}
              >
                <Ionicons name="close" size={17} color={isDay ? '#475569' : '#cbd5e1'} />
              </TouchableOpacity>
            </View>

            {/* Direct 1-Tap Action Cards */}
            <View style={styles.modalActionsGrid}>
              {/* Option 1: WhatsApp Support */}
              <TouchableOpacity
                style={styles.modalActionCardWhatsApp}
                activeOpacity={0.88}
                onPress={handleOpenWhatsApp}
              >
                <LinearGradient
                  colors={['#25D366', '#128C7E']}
                  style={styles.modalActionGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                >
                  <View style={styles.modalActionIconWrap}>
                    <Ionicons name="logo-whatsapp" size={26} color="#ffffff" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.modalActionTitle}>WhatsApp Kisan Support</Text>
                    <Text style={styles.modalActionDesc}>
                      Send photo of diseased crop, get prescription & direct chat
                    </Text>
                    <View style={styles.modalActionPill}>
                      <Text style={styles.modalActionPillText}>Chat +91 95776-22000</Text>
                      <Ionicons name="paper-plane" size={10} color="#ffffff" />
                    </View>
                  </View>
                </LinearGradient>
              </TouchableOpacity>

              {/* Option 2: Direct Call */}
              <TouchableOpacity
                style={styles.modalActionCardCall}
                activeOpacity={0.88}
                onPress={handleOpenCall}
              >
                <LinearGradient
                  colors={['#059669', '#047857']}
                  style={styles.modalActionGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                >
                  <View style={styles.modalActionIconWrap}>
                    <Ionicons name="call" size={24} color="#ffffff" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.modalActionTitle}>Call Farmer Helpline</Text>
                    <Text style={styles.modalActionDesc}>
                      Speak directly with agronomists in Punjabi, Hindi or English
                    </Text>
                    <View style={styles.modalActionPill}>
                      <Text style={styles.modalActionPillText}>Dial 95776-22000</Text>
                      <Ionicons name="call" size={10} color="#ffffff" />
                    </View>
                  </View>
                </LinearGradient>
              </TouchableOpacity>
            </View>

            {/* Support Details Info Footer */}
            <View
              style={[
                styles.modalInfoFooter,
                isDay ? styles.modalInfoFooterDay : styles.modalInfoFooterNight,
              ]}
            >
              <View style={styles.modalInfoItem}>
                <Ionicons name="time-outline" size={14} color="#10b981" />
                <Text
                  style={[
                    styles.modalInfoText,
                    isDay ? styles.modalInfoTextDay : styles.modalInfoTextNight,
                  ]}
                >
                  Daily Operating Hours: 10:00 AM – 5:00 PM IST
                </Text>
              </View>
              <View style={styles.modalInfoItem}>
                <Ionicons name="language-outline" size={14} color="#38bdf8" />
                <Text
                  style={[
                    styles.modalInfoText,
                    isDay ? styles.modalInfoTextDay : styles.modalInfoTextNight,
                  ]}
                >
                  Languages Supported: Punjabi, Hindi, English
                </Text>
              </View>
              <View style={styles.modalInfoItem}>
                <Ionicons name="shield-checkmark-outline" size={14} color="#f59e0b" />
                <Text
                  style={[
                    styles.modalInfoText,
                    isDay ? styles.modalInfoTextDay : styles.modalInfoTextNight,
                  ]}
                >
                  100% Free Consultation for Indian Farmers
                </Text>
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Fixed Mobile Bottom Ribbon (100% Auto-Synced with MAIN_NAV_LINKS) ── */}
      {isMobile && (
        <View
          style={[
            styles.mobileBottomRibbon,
            isDay ? styles.mobileBottomRibbonDay : styles.mobileBottomRibbonNight,
            Platform.OS !== 'web' && { height: 58 + insets.bottom, paddingBottom: Math.max(insets.bottom, 6) },
          ]}
          onLayout={(e) => {
            const w = e.nativeEvent.layout.width;
            if (w > 0 && w !== mobileRibbonWidth) setMobileRibbonWidth(w);
          }}
        >
          {/* Continuous Sliding Glowing Pill Indicator */}
          {mobileRibbonWidth > 0 && navActiveIndex >= 0 && navActiveIndex < MAIN_NAV_LINKS.length && (
            <RNAnimated.View
              style={[
                styles.mobileRibbonGliderPill,
                {
                  width: Math.max(0, mobileRibbonWidth / MAIN_NAV_LINKS.length - 8),
                  transform: [
                    {
                      translateX: navSlideAnim.interpolate({
                        inputRange: MAIN_NAV_LINKS.map((_, i) => i),
                        outputRange: MAIN_NAV_LINKS.map(
                          (_, i) => i * (mobileRibbonWidth / MAIN_NAV_LINKS.length) + 4
                        ),
                        extrapolate: 'clamp',
                      }),
                    },
                  ],
                  borderColor: MAIN_NAV_LINKS[navActiveIndex]?.border || 'rgba(16, 185, 129, 0.45)',
                  shadowColor: MAIN_NAV_LINKS[navActiveIndex]?.shadow || '#10b981',
                },
              ]}
              pointerEvents="none"
            >
              <LinearGradient
                colors={
                  (isDay
                    ? MAIN_NAV_LINKS[navActiveIndex]?.glow || ['rgba(16,185,129,0.22)', 'rgba(5,150,105,0.06)']
                    : MAIN_NAV_LINKS[navActiveIndex]?.glowNight || ['rgba(16,185,129,0.35)', 'rgba(5,150,105,0.12)']) as [string, string, ...string[]]
                }
                start={{ x: 0, y: 0 }}
                end={{ x: 0, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              <LinearGradient
                colors={(MAIN_NAV_LINKS[navActiveIndex]?.laser || ['#00ff87', '#10b981']) as [string, string, ...string[]]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.mobileRibbonGliderLaser}
              />
            </RNAnimated.View>
          )}

          {/* Dynamic Tabs derived directly from MAIN_NAV_LINKS */}
          {MAIN_NAV_LINKS.map((link, idx) => {
            const isTabActive = navActiveIndex === idx;
            return (
              <TouchableOpacity
                key={link.id}
                style={styles.mobileRibbonTabItem}
                onPress={() => handleNavClick(link)}
                activeOpacity={0.8}
              >
                <View
                  style={[
                    styles.mobileRibbonIconWrap,
                    Platform.OS === 'web'
                      ? ({
                          transform: isTabActive ? 'scale(1.15)' : 'scale(1)',
                          transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
                        } as any)
                      : isTabActive
                      ? { transform: [{ scale: 1.15 }] }
                      : {},
                  ]}
                >
                  {link.image ? (
                    <Image
                      source={link.image}
                      style={[
                        styles.mobileRibbonIconImg,
                        { opacity: isTabActive ? 1 : isDay ? 0.85 : 0.75 },
                      ]}
                      resizeMode="contain"
                    />
                  ) : (
                    <Ionicons
                      name={(isTabActive && link.activeIcon ? link.activeIcon : link.icon) as any}
                      size={20}
                      color={isTabActive ? link.color : isDay ? '#64748b' : '#94a3b8'}
                    />
                  )}
                </View>
                <Text
                  style={[
                    styles.mobileRibbonTabText,
                    isDay ? styles.mobileRibbonTabTextDay : styles.mobileRibbonTabTextNight,
                    isTabActive && { color: link.color, fontFamily: FONT.extraBold },
                    Platform.OS === 'web' ? ({ transition: 'color 0.25s ease' } as any) : {},
                  ]}
                  numberOfLines={1}
                >
                  {link.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  // Header
  header: {
    position: 'absolute',
    top: 14,
    left: 0,
    right: 0,
    marginHorizontal: 'auto',
    alignSelf: 'center',
    width: '97%',
    maxWidth: 1420,
    flexDirection: 'column',
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 28,
    zIndex: 250,
    overflow: 'visible',
  },
  headerDay: {
    backgroundColor: 'rgba(255,255,255,0.98)',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.12)',
    ...premiumShadow('rgba(0,0,0,0.10)', 'lg'),
  },
  headerNight: {
    backgroundColor: 'rgba(15, 23, 42, 0.94)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    ...premiumShadow('rgba(0,0,0,0.45)', 'lg'),
  },
  headerMobile: {
    top: Platform.OS === 'ios' ? 46 : Platform.OS === 'android' ? 28 : 6,
    left: 0,
    right: 0,
    alignSelf: 'center',
    width: '96%',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 20,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    gap: 6,
  },
  mobileNavRow: {
    width: '100%',
    marginTop: 5,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: 'rgba(150, 150, 150, 0.15)',
  },
  mobileNavScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingRight: 10,
  },
  mobileGlidingPill: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    overflow: 'hidden',
    zIndex: 1,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
  },
  mobileLaserBar: {
    position: 'absolute',
    top: 0,
    left: 6,
    right: 6,
    height: 1.8,
    borderRadius: 1,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.9,
    shadowRadius: 4,
  },
  mobileNavPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    position: 'relative',
    zIndex: 2,
  },
  mobileNavPillDay: {
    backgroundColor: '#f1f5f9',
    borderColor: '#e2e8f0',
  },
  mobileNavPillNight: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  mobileNavPillText: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
  },
  mobileNavPillTextDay: {
    color: '#334155',
  },
  mobileNavPillTextNight: {
    color: '#e2e8f0',
  },

  // Mobile More Dropdown
  mobileMoreMenu: {
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(150, 150, 150, 0.15)',
    gap: 4,
  },
  mobileMoreMenuDay: {},
  mobileMoreMenuNight: {},
  mobileMoreMenuHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    paddingBottom: 4,
  },
  mobileMoreMenuTitle: {
    fontSize: 10,
    fontFamily: FONT.extraBold,
    letterSpacing: 0.5,
  },
  mobileMoreMenuTitleDay: { color: '#059669' },
  mobileMoreMenuTitleNight: { color: '#34d399' },
  mobileMoreMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 6,
    borderRadius: 8,
  },
  mobileMoreMenuItemDay: {
    backgroundColor: '#f8fafc',
  },
  mobileMoreMenuItemNight: {
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  mobileMoreIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mobileMoreLabel: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
  },
  mobileMoreLabelDay: { color: '#1e293b' },
  mobileMoreLabelNight: { color: '#f8fafc' },
  mobileMoreSub: {
    fontSize: 9.5,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    marginTop: 1,
  },

  // Logo
  logo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoNightCapsule: {
    backgroundColor: 'transparent',
  },
  logoNightPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
  },

  // Desktop Nav Links
  navLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    position: 'relative',
    paddingVertical: 2,
    paddingHorizontal: 2,
    borderRadius: 22,
  },
  desktopGlidingPill: {
    position: 'absolute',
    top: 2,
    bottom: 2,
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
    zIndex: 1,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.45,
    shadowRadius: 8,
  },
  desktopLaserBar: {
    position: 'absolute',
    top: 0,
    left: 8,
    right: 8,
    height: 2,
    borderRadius: 1,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.9,
    shadowRadius: 5,
  },
  navLinkWrap: { alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  navLink: {
    borderRadius: 20,
    paddingHorizontal: 11,
    paddingVertical: 5.5,
  },
  navLinkInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  navLinkIconImg: {
    width: 15,
    height: 15,
  },
  navLinkText: {
    fontSize: 13,
    fontFamily: FONT.semiBold,
  },
  navLinkTextDay: { color: '#0f172a', fontFamily: FONT.bold },
  navLinkTextNight: { color: '#94a3b8' },
  navLinkDay: {},
  navLinkNight: {},
  navLinkActiveDay: {},
  navLinkActiveNight: {},
  navLinkBar: { height: 2, borderRadius: 1, marginTop: 2, width: 22 },

  // More Dropdown Wrapper
  moreBtnWrapper: {
    position: 'relative',
    zIndex: 300,
  },
  moreBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  moreDropdownCard: {
    position: 'absolute',
    top: 36,
    right: 0,
    width: 310,
    maxWidth: '92%',
    borderRadius: 16,
    padding: 10,
    zIndex: 350,
  },
  moreDropdownCardDay: {
    backgroundColor: 'rgba(255, 255, 255, 0.98)',
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.08)',
    ...premiumShadow('rgba(0,0,0,0.12)', 'lg'),
  },
  moreDropdownCardNight: {
    backgroundColor: 'rgba(15, 23, 42, 0.98)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    ...premiumShadow('rgba(0,0,0,0.6)', 'lg'),
  },
  moreDropdownHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    paddingBottom: 6,
    marginBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(150, 150, 150, 0.15)',
  },
  moreDropdownHeaderTitle: {
    fontSize: 9.5,
    fontFamily: FONT.extraBold,
    letterSpacing: 0.8,
  },
  moreDropdownHeaderTitleDay: { color: '#059669' },
  moreDropdownHeaderTitleNight: { color: '#34d399' },
  moreDropdownGrid: { gap: 3 },
  moreDropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 7,
    paddingVertical: 6,
    borderRadius: 8,
  },
  moreDropdownItemDay: {
    backgroundColor: 'transparent',
  },
  moreDropdownItemNight: {
    backgroundColor: 'transparent',
  },
  moreDropdownItemIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreDropdownItemLabel: {
    fontSize: 12,
    fontFamily: FONT.bold,
  },
  moreDropdownItemLabelDay: { color: '#0f172a' },
  moreDropdownItemLabelNight: { color: '#f8fafc' },
  moreDropdownItemSub: {
    fontSize: 10,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    marginTop: 1,
  },

  // Right side
  rightActions: { flexDirection: 'row', alignItems: 'center', gap: 5 },

  // Sticky Quick Helpline Button
  stickyHelplineBtn: {
    borderRadius: RADIUS.pill,
    overflow: 'hidden',
    ...premiumShadow('rgba(16,185,129,0.3)', 'sm'),
  },
  stickyHelplineBtnDay: {
    borderWidth: 1,
    borderColor: 'rgba(5, 150, 105, 0.25)',
  },
  stickyHelplineBtnNight: {
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.4)',
  },
  stickyHelplineBtnMobile: {
    borderRadius: RADIUS.pill,
  },
  stickyHelplineGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5.5,
  },
  beaconWrap: {
    width: 8,
    height: 8,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  beaconAura: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#a7f3d0',
  },
  beaconDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#ffffff',
  },
  helplineIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  helplineTextBox: {
    flexDirection: 'column',
  },
  helplineKicker: {
    color: '#d1fae5',
    fontSize: 7.5,
    fontFamily: FONT.extraBold,
    letterSpacing: 0.5,
    lineHeight: 9,
  },
  helplineNumber: {
    color: '#ffffff',
    fontSize: 11.5,
    fontFamily: FONT.extraBold,
    letterSpacing: 0.3,
    lineHeight: 13,
  },
  helplineMobileNumber: {
    color: '#ffffff',
    fontSize: 10,
    fontFamily: FONT.extraBold,
    letterSpacing: 0.2,
  },

  // Theme Toggle Switch
  themeMobileBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  themeMobileBtnDay: {
    backgroundColor: '#fef3c7',
    borderColor: '#fcd34d',
  },
  themeMobileBtnNight: {
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    borderColor: 'rgba(56, 189, 248, 0.35)',
  },
  langMobileBtn: {
    paddingHorizontal: 7,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  langMobileBtnDay: {
    backgroundColor: '#ecfdf5',
    borderColor: '#a7f3d0',
  },
  langMobileBtnNight: {
    backgroundColor: 'rgba(16, 185, 129, 0.18)',
    borderColor: 'rgba(16, 185, 129, 0.35)',
  },
  langMobileText: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
  },
  langMobileTextDay: {
    color: '#047857',
  },
  langMobileTextNight: {
    color: '#34d399',
  },
  themeToggleBox: {
    position: 'relative',
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.pill,
    padding: 2,
    borderWidth: 1,
  },
  themeToggleBoxDay: {
    backgroundColor: '#f1f5f9',
    borderColor: '#cbd5e1',
  },
  themeToggleBoxNight: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  slidingThemePill: {
    position: 'absolute',
    top: 2,
    bottom: 2,
    width: '47%',
    borderRadius: RADIUS.pill,
    zIndex: 0,
  },
  slidingThemePillDay: {
    backgroundColor: '#ffffff',
    ...premiumShadow('#0f172a', 'xs'),
  },
  slidingThemePillNight: {
    backgroundColor: 'rgba(15, 23, 42, 0.95)',
    ...premiumShadow('#000000', 'xs'),
  },
  themeSegment: {
    position: 'relative',
    zIndex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  themeSegmentActiveDay: {
    backgroundColor: '#ffffff',
    ...premiumShadow('#0f172a', 'xs'),
  },
  themeSegmentActiveNight: {
    backgroundColor: 'rgba(15, 23, 42, 0.95)',
    ...premiumShadow('#000000', 'xs'),
  },
  themeSegmentText: {
    fontSize: 10,
    fontFamily: FONT.bold,
    color: '#94a3b8',
  },
  themeSegmentTextDay: {
    color: '#334155',
  },
  themeSegmentTextNight: {
    color: '#94a3b8',
  },
  themeSegmentTextActiveDay: {
    color: '#b45309',
  },
  themeSegmentTextActiveNight: {
    color: '#38bdf8',
  },

  // Language Picker
  langPicker: {
    position: 'relative',
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 2,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  langPickerDay: {
    backgroundColor: '#ffffff',
    borderColor: '#cbd5e1',
    ...premiumShadow('rgba(0,0,0,0.06)', 'xs'),
  },
  langPickerNight: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  langPickerMobile: {
    paddingHorizontal: 2,
    paddingVertical: 2,
    gap: 1,
  },
  slidingLangPill: {
    position: 'absolute',
    top: 2,
    bottom: 2,
    width: '30%',
    borderRadius: RADIUS.pill,
    zIndex: 0,
  },
  slidingLangPillDay: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.3)',
    ...premiumShadow('rgba(16,185,129,0.15)', 'xs'),
  },
  slidingLangPillNight: {
    backgroundColor: 'rgba(16,185,129,0.25)',
    borderWidth: 1,
    borderColor: 'rgba(52,211,153,0.45)',
  },
  langSegment: {
    position: 'relative',
    zIndex: 1,
    paddingHorizontal: 6,
    paddingVertical: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langOption: {
    fontSize: 10.5,
    fontFamily: FONT.medium,
  },
  langOptionDay: {
    color: '#0f172a',
    fontFamily: FONT.bold,
  },
  langOptionNight: {
    color: '#94a3b8',
  },
  langOptionActiveDay: {
    color: '#059669',
    fontFamily: FONT.bold,
  },
  langOptionActiveNight: {
    color: '#34d399',
    fontFamily: FONT.bold,
  },
  langDivider: {
    fontSize: 9.5,
  },
  langDividerDay: {
    color: '#cbd5e1',
  },
  langDividerNight: {
    color: '#475569',
  },

  // Icon Button
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnDay: {
    backgroundColor: 'rgba(0,0,0,0.03)',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.05)',
  },
  iconBtnNight: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  cartBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#ef4444',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#ffffff',
  },
  cartBadgeText: { color: '#fff', fontSize: 8.5, fontFamily: FONT.extraBold },

  // Login CTA
  loginBtn: {
    borderRadius: 99,
    overflow: 'hidden',
    borderWidth: 1,
  },
  loginBtnDay: {
    borderColor: 'rgba(5, 150, 105, 0.45)',
  },
  loginBtnNight: {
    borderColor: 'rgba(52,211,153,0.40)',
  },
  loginBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5.5,
  },
  loginBtnTextBox: { flexDirection: 'column' },
  loginBtnText: { fontSize: 12, fontFamily: FONT.bold, lineHeight: 15 },
  loginBtnTextDay: { color: '#047857' },
  loginBtnTextNight: { color: '#34d399' },
  loginBtnSubText: { fontSize: 8.5, fontFamily: FONT.bold, letterSpacing: 0.3 },
  loginBtnSubTextDay: { color: '#065f46' },
  loginBtnSubTextNight: { color: '#a7f3d0' },

  // User button (logged in)
  userBtn: {
    borderRadius: 99,
    overflow: 'hidden',
    borderWidth: 1,
    flexShrink: 0,
    ...premiumShadow('rgba(16,185,129,0.2)', 'sm'),
  },
  userBtnDay: {
    borderColor: 'rgba(16,185,129,0.3)',
  },
  userBtnNight: {
    borderColor: 'rgba(52,211,153,0.45)',
  },
  userBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 8,
    paddingVertical: 4.5,
    minWidth: 85,
    maxWidth: 165,
  },
  userAvatarCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  userAvatarInitials: { color: '#047857', fontSize: 12, fontFamily: FONT.extraBold },
  userBtnTextBox: { justifyContent: 'center', paddingRight: 4 },
  userBtnName: { color: '#ffffff', fontSize: 11.5, fontFamily: FONT.bold, lineHeight: 13 },
  dashboardCueRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  dashboardCueText: { color: '#a7f3d0', fontSize: 9, fontFamily: FONT.bold, letterSpacing: 0.3 },

  // ── Farmer Helpline Modal ──
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    zIndex: 9999,
  },
  helplineModalCard: {
    width: '100%',
    maxWidth: 480,
    borderRadius: 22,
    padding: 20,
    zIndex: 10000,
  },
  helplineModalCardDay: {
    backgroundColor: '#ffffff',
    ...premiumShadow('rgba(0,0,0,0.2)', 'xl'),
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.06)',
  },
  helplineModalCardNight: {
    backgroundColor: '#0f172a',
    ...premiumShadow('rgba(0,0,0,0.7)', 'xl'),
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  modalHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  modalHeaderIconBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    fontSize: 17,
    fontFamily: FONT.extraBold,
  },
  modalTitleDay: { color: '#0f172a' },
  modalTitleNight: { color: '#f8fafc' },
  liveTagBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16,185,129,0.15)',
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.3)',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: RADIUS.pill,
  },
  liveTagDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#10b981',
  },
  liveTagText: {
    color: '#059669',
    fontSize: 8.5,
    fontFamily: FONT.extraBold,
    letterSpacing: 0.5,
  },
  modalSub: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    marginTop: 2,
  },
  modalSubDay: { color: '#334155' },
  modalSubNight: { color: '#94a3b8' },
  modalCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseBtnDay: { backgroundColor: '#f1f5f9' },
  modalCloseBtnNight: { backgroundColor: 'rgba(255,255,255,0.08)' },
  modalActionsGrid: {
    gap: 10,
    marginBottom: 14,
  },
  modalActionCardWhatsApp: {
    borderRadius: 15,
    overflow: 'hidden',
    ...premiumShadow('rgba(37,211,102,0.25)', 'md'),
  },
  modalActionCardCall: {
    borderRadius: 15,
    overflow: 'hidden',
    ...premiumShadow('rgba(5,150,105,0.25)', 'md'),
  },
  modalActionCardApp: {
    borderRadius: 15,
    overflow: 'hidden',
    ...premiumShadow('rgba(2,132,199,0.25)', 'md'),
  },
  modalActionGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 13,
  },
  modalActionIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalActionTitle: {
    fontSize: 14.5,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
    letterSpacing: 0.2,
  },
  modalActionDesc: {
    fontSize: 10.5,
    fontFamily: FONT.medium,
    color: 'rgba(255,255,255,0.88)',
    marginTop: 2,
    lineHeight: 14,
  },
  modalActionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(0,0,0,0.18)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    marginTop: 5,
  },
  modalActionPillText: {
    color: '#ffffff',
    fontSize: 10.5,
    fontFamily: FONT.extraBold,
    letterSpacing: 0.3,
  },
  modalInfoFooter: {
    borderRadius: 12,
    padding: 9,
    gap: 5,
    borderWidth: 1,
  },
  modalInfoFooterDay: {
    backgroundColor: '#f8fafc',
    borderColor: '#e2e8f0',
  },
  modalInfoFooterNight: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderColor: 'rgba(255,255,255,0.08)',
  },
  modalInfoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  modalInfoText: {
    fontSize: 10.5,
    fontFamily: FONT.semiBold,
  },
  modalInfoTextDay: { color: '#1e293b' },
  modalInfoTextNight: { color: '#cbd5e1' },

  // Mobile Fixed Bottom Ribbon (Synchronized with MAIN_NAV_LINKS)
  mobileBottomRibbon: {
    position: (Platform.OS === 'web' ? 'fixed' : 'absolute') as any,
    bottom: 0,
    left: 0,
    right: 0,
    height: 60,
    backgroundColor: 'rgba(6, 14, 32, 0.95)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.12)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 6,
    paddingBottom: Platform.OS === 'ios' ? 14 : 2,
    zIndex: 9999,
    ...premiumShadow('#000000', 'lg'),
  },
  mobileBottomRibbonDay: {
    backgroundColor: 'rgba(255, 255, 255, 0.97)',
    borderTopColor: '#e2e8f0',
    ...premiumShadow('#0f172a', 'md'),
  },
  mobileBottomRibbonNight: {
    backgroundColor: 'rgba(10, 15, 28, 0.94)',
    borderTopColor: 'rgba(255, 255, 255, 0.12)',
  },
  mobileRibbonGliderPill: {
    position: 'absolute',
    top: 5,
    bottom: 5,
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
    zIndex: 1,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.45,
    shadowRadius: 8,
  },
  mobileRibbonGliderLaser: {
    position: 'absolute',
    top: 0,
    left: 8,
    right: 8,
    height: 2.5,
    borderRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.9,
    shadowRadius: 5,
  },
  mobileRibbonTabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 5,
    position: 'relative',
    zIndex: 2,
  },
  mobileRibbonIconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 24,
    height: 24,
  },
  mobileRibbonIconImg: {
    width: 21,
    height: 21,
  },
  mobileRibbonTabText: {
    fontSize: 10,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    marginTop: 2,
    textAlign: 'center',
  },
  mobileRibbonTabTextDay: {
    color: '#64748b',
  },
  mobileRibbonTabTextNight: {
    color: '#94a3b8',
  },
});
