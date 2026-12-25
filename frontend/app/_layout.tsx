import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
} from '@expo-google-fonts/manrope';
import { useFonts } from 'expo-font';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as Linking from 'expo-linking';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as Updates from 'expo-updates';
import { useEffect, useState } from 'react';
import { AppState, Dimensions, KeyboardAvoidingView, PixelRatio, Platform, Text, TouchableOpacity, View } from 'react-native';
import Constants from 'expo-constants';
import { apiClient } from '@/src/api/client';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import 'react-native-reanimated';

import { useColorScheme } from '@/hooks/useColorScheme';
import { AuthProvider, useAuth } from '@/src/store/auth-context';
import { RoleProvider } from '@/src/store/role-context';
import { CropsProvider } from '@/src/store/crops-context';
import { CartProvider } from '@/src/store/cart-context';
import { LanguageProvider } from '@/src/store/language-context';
import { ExecutiveThemeProvider, useExecutiveTheme } from '@/src/store/theme-context';
import { SplashView } from '@/components/SplashView';
import PublicBottomNav from '@/components/PublicBottomNav';
import { AppFaviconGlobalizer } from '@/src/hooks/useAppSettings';
import { AppTesterAccessModal } from '@/src/components/AppTesterAccessModal';
import { usePushNotifications } from '@/src/hooks/useNotifications';
import { WebKeyboardScrollGlobalizer } from '@/src/utils/webKeyboardScroll';
import { NativeKeyboardGlobalizer } from '@/src/components/NativeKeyboardGlobalizer';
import { StaffSessionGuardian } from '@/src/components/StaffSessionGuardian';
import { AppForceUpdateGate } from '@/src/components/AppForceUpdateGate';
import { FirebaseRecaptchaBridge } from '@/src/components/FirebaseRecaptchaBridge';
import { capturePlayInstallReferrerOnce, captureReferralCodeFromUrl } from '@/src/utils/referralTracking';
import { GlobalToastHost } from '@/src/components/GlobalToastHost';
import { OfflineSyncGlobalizer } from '@/src/components/OfflineSyncGlobalizer';
import { GlobalPaymentWebViewHost } from '@/src/components/GlobalPaymentWebViewHost';
import { OfflineBanner } from '@/src/components/OfflineBanner';
import { AppReactErrorBoundary, GlobalErrorBoundary } from '@/components/GlobalErrorBoundary';

// Auto-canonicalize www.farmsking.in to farmsking.in so Firebase Auth and reCAPTCHA domain matches 100%
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  if (window.location.hostname === 'www.farmsking.in') {
    window.location.replace(`https://farmsking.in${window.location.pathname}${window.location.search}${window.location.hash}`);
  }
}

// Prevent the splash screen from auto-hiding on native mobile until assets load; hide immediately on web.
if (Platform.OS !== 'web') {
  SplashScreen.preventAutoHideAsync().catch(() => {});
} else {
  SplashScreen.hideAsync().catch(() => {});
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      gcTime: 30 * 60 * 1000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      retry: 1,
    },
  },
});

const STAFF_ROLES = [
  'ADVISOR',
  'FARM_ADVISOR',
  'GARDEN_ADVISOR',
];

function RootNavigation() {
  const { user, loginPortal, isLoading } = useAuth();
  usePushNotifications(Boolean(user));
  const segments = useSegments();
  const router = useRouter();
  const segmentsPath = segments.join('/');

  // Automatically check, download, and apply production OTA updates on launch and resume (native release builds only)
  useEffect(() => {
    if (Platform.OS === 'web' || __DEV__ || !Updates.isEnabled) return;
    let isChecking = false;
    const syncOtaUpdate = async () => {
      if (isChecking) return;
      isChecking = true;
      try {
        const result = await Updates.checkForUpdateAsync();
        if (result.isAvailable) {
          const fetched = await Updates.fetchUpdateAsync();
          if (fetched.isNew) {
            await Updates.reloadAsync();
          }
        }
      } catch {
        // Ignore offline/transient OTA check errors so app boots cleanly
      } finally {
        isChecking = false;
      }
    };
    syncOtaUpdate();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') syncOtaUpdate();
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (isLoading) return;
    const currentGroup = segments[0] as string;
    const inAuthGroup = currentGroup === '(auth)';
    const isAtRootOrIndex = !currentGroup || currentGroup === '' || currentGroup === 'index';
    const isPublicRoute = (Platform.OS === 'web' && isAtRootOrIndex) || [
      'support',
      'contact-us',
      'shop',
      'dose',
      'you',
      'topic',
      'compliance',
      'crop-intelligence',
      'privacy-policy',
      'shipping-policy',
      'terms',
      'refund-policy',
      'order-tracking',
      'order-status',
      'payment-status',
      'orders',
      'account-deletion',
    ].includes(currentGroup);
    const isStaffSetupRoute = segmentsPath === 'staff-profile-setup';
    const isSubdomainAdmin = Platform.OS === 'web' && typeof window !== 'undefined' && (window.location.hostname === 'admin.farmsking.in' || window.location.hostname.startsWith('admin.'));

    if (isSubdomainAdmin) {
      // Admin subdomain renders AdminWebPortalScreen directly at root / (https://admin.farmsking.in/)
      if (!user && !isAtRootOrIndex && currentGroup !== 'admin' && !inAuthGroup) {
        // If navigating away on admin subdomain while logged out, keep at root /
      }
      return;
    }

    if (!user && !inAuthGroup && !isPublicRoute && !isSubdomainAdmin) {
      router.replace('/(auth)/login');
    } else if (user) {
      const deactivated = new Set(Array.isArray((user as any).deactivatedRoles) ? (user as any).deactivatedRoles : []);
      const userRoles = Array.from(new Set([user.role, ...(user.roles || [])])).filter((r) => !deactivated.has(r));
      const isAdminAccount = userRoles.includes('ADMIN') || userRoles.includes('SUPER_ADMIN');
      const needsMobileOtp = !isAdminAccount && (!user.mobile || String(user.mobile).startsWith('G_'));
      if (needsMobileOtp) {
        if (segmentsPath !== 'verify-mobile' && !inAuthGroup) {
          router.replace('/verify-mobile' as any);
        }
        return;
      }
      const isStaff = STAFF_ROLES.includes(user.role);
      const profileSubmitted = !!(user as any).staffProfileSubmitted || (user as any).profileStatus === 'UNDER_REVIEW' || (user as any).profileStatus === 'APPROVED';

      // Redirect unsubmitted staff to profile setup
      if (isStaff && !profileSubmitted && !isStaffSetupRoute && !inAuthGroup) {
        router.replace('/staff-profile-setup' as any);
        return;
      }

      const partnerTabRoles = ['AGENT', 'ADVISOR', 'FARM_ADVISOR', 'GARDEN_ADVISOR'];
      const hasPartnerTabsAccess = userRoles.some((r) => partnerTabRoles.includes(r));
      const hasAnyPartnerPortalAccess = hasPartnerTabsAccess || userRoles.includes('SELLER');
      const hasExplicitClientRole = userRoles.some((r) => ['FARMER', 'GARDENER', 'TRADER', 'SUPERVISOR', 'LABOUR'].includes(r));

      const resolveHomeRoute = (): string => {
        if (needsMobileOtp) return '/verify-mobile';
        if (userRoles.includes('ADMIN') || userRoles.includes('SUPER_ADMIN')) return '/admin';
        if (loginPortal === 'CLIENT') return '/(user)/(tabs)';
        if (loginPortal === 'PARTNER' && hasAnyPartnerPortalAccess) {
          return hasPartnerTabsAccess ? '/(partner)/(tabs)' : '/seller-dashboard';
        }
        if (hasExplicitClientRole && !partnerTabRoles.includes(user.role)) {
          return '/(user)/(tabs)';
        }
        if (hasPartnerTabsAccess) return '/(partner)/(tabs)';
        if (userRoles.includes('SELLER')) return '/seller-dashboard';
        return '/(user)/(tabs)';
      };

      if (isAtRootOrIndex) {
        router.replace(resolveHomeRoute() as any);
        return;
      }

      if (currentGroup === '(partner)') {
        if (!hasAnyPartnerPortalAccess) router.replace('/(user)/(tabs)');
      } else if (inAuthGroup) {
        router.replace(resolveHomeRoute() as any);
      }
    }
  }, [user, loginPortal, isLoading, segmentsPath]);

  useEffect(() => {
    if (isLoading) return;

    // If we are redirecting away from root/index to tabs or admin, wait until the destination is active
    const currentGroup = segments[0] as string;
    const isAtRootOrIndex = !currentGroup || currentGroup === '' || currentGroup === 'index';
    if (user && isAtRootOrIndex) {
      // In the middle of redirecting to dashboard; hold the splash overlay so no blank flash occurs
      return;
    }

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      requestAnimationFrame(() => {
        if ((window as any).__dismissFarmsKingSplash) {
          (window as any).__dismissFarmsKingSplash();
        }
      });
    }
  }, [user, isLoading, segmentsPath]);

  if (isLoading) {
    return <SplashView />;
  }

  return (
    <View style={{ flex: 1 }}>
      <StaffSessionGuardian />
      <Stack>
        <Stack.Screen name="index" options={{ headerShown: false, title: 'FarmsKing - Smart Farming' }} />
        <Stack.Screen name="(partner)" options={{ headerShown: false, title: 'FarmsKing - Smart Farming' }} />
        <Stack.Screen name="(user)" options={{ headerShown: false, title: 'FarmsKing - Smart Farming' }} />
        <Stack.Screen name="(auth)" options={{ headerShown: false, title: 'FarmsKing - Smart Farming' }} />
        <Stack.Screen name="shop" options={{ headerShown: false, title: 'FarmsKing - Smart Farming' }} />
        <Stack.Screen name="support" options={{ headerShown: false, title: 'FarmsKing - Smart Farming' }} />
        <Stack.Screen name="contact-us" options={{ headerShown: false, title: 'FarmsKing - Smart Farming' }} />
        <Stack.Screen name="dose" options={{ headerShown: false, title: 'FarmsKing - Smart Farming' }} />
        <Stack.Screen name="you" options={{ headerShown: false, title: 'FarmsKing - Smart Farming' }} />
        <Stack.Screen name="seller-dashboard" options={{ headerShown: false, title: 'FarmsKing - Smart Farming' }} />
        <Stack.Screen name="verify-mobile" options={{ headerShown: false, title: 'FarmsKing - Verify Mobile' }} />
        <Stack.Screen name="farmer-profile-setup" options={{ headerShown: false, title: 'FarmsKing - Smart Farming' }} />
        <Stack.Screen name="staff-profile-setup" options={{ headerShown: false, title: 'FarmsKing - Smart Farming' }} />
        <Stack.Screen name="crop-intelligence" options={{ headerShown: false, title: 'FarmsKing - Smart Farming' }} />
        <Stack.Screen name="topic/[id]" options={{ headerShown: false, title: 'FarmsKing - Smart Farming' }} />
        <Stack.Screen name="compliance" options={{ headerShown: false, title: 'FarmsKing - Smart Farming' }} />
        <Stack.Screen name="privacy-policy" options={{ headerShown: false, title: 'FarmsKing - Smart Farming' }} />
        <Stack.Screen name="shipping-policy" options={{ headerShown: false, title: 'FarmsKing - Smart Farming' }} />
        <Stack.Screen name="terms" options={{ headerShown: false, title: 'FarmsKing - Smart Farming' }} />
        <Stack.Screen name="refund-policy" options={{ headerShown: false, title: 'FarmsKing - Smart Farming' }} />
        <Stack.Screen name="order-tracking" options={{ headerShown: false, title: 'FarmsKing - Smart Farming' }} />
        <Stack.Screen name="order-status" options={{ headerShown: false, title: 'FarmsKing - Order Status' }} />
        <Stack.Screen name="payment-status" options={{ headerShown: false, title: 'FarmsKing - Payment Status' }} />
        <Stack.Screen name="orders" options={{ headerShown: false, title: 'FarmsKing - Orders' }} />
        <Stack.Screen name="account-deletion" options={{ headerShown: false, title: 'FarmsKing - Smart Farming' }} />
        <Stack.Screen name="+not-found" options={{ title: 'FarmsKing - Smart Farming' }} />
      </Stack>
      <PublicBottomNav />
    </View>
  );
}

import { MobileAppShell } from '@/components/MobileAppShell';
import { LiveWebsiteWebView } from '@/components/LiveWebsiteWebView';

let nativeVisitRecorded = false;
const nativeSessionId = `app-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

function GlobalVisitorTelemetryRecorder() {
  useEffect(() => {
    let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
    try {
      const timeZone =
        typeof Intl !== 'undefined'
          ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata'
          : 'Asia/Kolkata';

      if (Platform.OS !== 'web') {
        if (!nativeVisitRecorded) {
          nativeVisitRecorded = true;
          const winDim = Dimensions.get('window');
          const dpr = PixelRatio.get();
          const appVer = Constants.expoConfig?.version || '2.0.37';
          const isAndroid = Platform.OS === 'android';
          apiClient
            .post('/app-settings/record-visit', {
              platform: 'APP',
              sessionId: nativeSessionId,
              device: 'mobile',
              path: '/mobile-app',
              os: isAndroid ? 'Android' : 'iOS',
              browser: `FarmsKing App v${appVer}`,
              timezone: timeZone,
              screen: `${Math.round(winDim.width)} × ${Math.round(winDim.height)} (${dpr}x DPR)`,
              orientation: winDim.width > winDim.height ? 'Landscape' : 'Portrait',
              referrer: isAndroid ? 'Android Mobile App' : 'iOS Mobile App',
              language: 'en-IN',
            })
            .catch(() => {});
        }
        heartbeatTimer = setInterval(() => {
          if (AppState.currentState !== 'active') return;
          apiClient
            .post('/app-settings/record-visit', {
              platform: 'APP',
              sessionId: nativeSessionId,
              isHeartbeat: true,
            })
            .catch(() => {});
        }, 60 * 1000);
        return () => {
          if (heartbeatTimer) clearInterval(heartbeatTimer);
        };
      }

      if (typeof window === 'undefined') return;
      let webSessionId = sessionStorage.getItem('farmsking_session_id');
      if (!webSessionId) {
        webSessionId = `web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
        sessionStorage.setItem('farmsking_session_id', webSessionId);
      }

      heartbeatTimer = setInterval(() => {
        if (typeof document !== 'undefined' && document.hidden) return;
        apiClient
          .post('/app-settings/record-visit', {
            platform: 'WEB',
            sessionId: webSessionId,
            isHeartbeat: true,
          })
          .catch(() => {});
      }, 60 * 1000);

      if (sessionStorage.getItem('farmsking_session_visit_recorded')) {
        return () => {
          if (heartbeatTimer) clearInterval(heartbeatTimer);
        };
      }
      sessionStorage.setItem('farmsking_session_visit_recorded', '1');
      const isMobile = window.innerWidth < 768;

      const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
      let os = 'Windows';
      if (/Android/i.test(ua)) os = 'Android';
      else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
      else if (/Mac/i.test(ua)) os = 'macOS';
      else if (/Linux/i.test(ua)) os = 'Linux';

      let browser = 'Chrome';
      if (/Firefox/i.test(ua)) browser = 'Firefox';
      else if (/Safari/i.test(ua) && !/Chrome/i.test(ua)) browser = 'Safari';
      else if (/Edg/i.test(ua)) browser = 'Edge';

      const nav: any = typeof navigator !== 'undefined' ? navigator : {};
      const win: any = typeof window !== 'undefined' ? window : {};
      const scr = win.screen;

      const dpr = win.devicePixelRatio || 1;
      const screenText = scr ? `${scr.width} × ${scr.height} (${dpr}x DPR)` : '1920 × 1080 (FHD)';
      const orientation = win.innerWidth > win.innerHeight ? 'Landscape' : 'Portrait';

      const conn = nav.connection || nav.mozConnection || nav.webkitConnection;
      const connType = conn?.effectiveType ? `${conn.effectiveType.toUpperCase()} Mobile/Broadband` : undefined;
      const rttLatency = conn?.rtt ? String(conn.rtt) : undefined;
      const downlinkSpeed = conn?.downlink ? `${conn.downlink} Mbps` : undefined;

      const hardwareCores = nav.hardwareConcurrency ? `${nav.hardwareConcurrency} Cores` : undefined;
      const deviceMemory = nav.deviceMemory ? `${nav.deviceMemory} GB` : undefined;

      let referrer = document.referrer || '';
      if (!referrer) {
        referrer = 'Direct / PWA Home App';
      } else if (referrer.includes('whatsapp') || referrer.includes('wa.me')) {
        referrer = 'WhatsApp Agronomy Share';
      } else if (referrer.includes('google')) {
        referrer = 'Google Organic Search';
      }

      apiClient
        .post('/app-settings/record-visit', {
          platform: 'WEB',
          sessionId: webSessionId,
          device: isMobile ? 'mobile' : 'desktop',
          path: win.location?.pathname || '/',
          os,
          browser,
          timezone: timeZone,
          screen: screenText,
          orientation,
          referrer,
          hardwareCores,
          deviceMemory,
          connectionType: connType,
          rttLatency,
          downlinkSpeed,
          language: nav.language || 'en-IN',
        })
        .catch(() => {});
    } catch {}
    return () => {
      if (heartbeatTimer) clearInterval(heartbeatTimer);
    };
  }, []);
  return null;
}

function ThemedStatusBar() {
  const { isDark } = useExecutiveTheme();
  return <StatusBar style={isDark ? 'light' : 'dark'} />;
}

function WebAppTesterBanner() {
  const [dismissed, setDismissed] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [winWidth, setWinWidth] = useState(() => (typeof window !== 'undefined' ? window.innerWidth : 1024));

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onResize = () => setWinWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  if (Platform.OS !== 'web' || dismissed) return null;
  if (typeof window !== 'undefined' && window.location?.pathname?.startsWith('/app')) return null;

  const isDesktopWeb = winWidth >= 768;

  return (
    <>
      <View
        style={{
          backgroundColor: '#064e3b',
          borderBottomWidth: 1,
          borderBottomColor: 'rgba(74, 222, 128, 0.35)',
          paddingHorizontal: isDesktopWeb ? 24 : 12,
          paddingVertical: 7,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View
          style={{
            width: '100%',
            maxWidth: 1320,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: '#ffffff', fontSize: isDesktopWeb ? 12.5 : 11.5, fontWeight: '700' }} numberOfLines={1}>
              📲 FarmsKing Android App · Download Free on Google Play
            </Text>
            <Text style={{ color: '#a7f3d0', fontSize: isDesktopWeb ? 11 : 10 }} numberOfLines={1}>
              AI Crop Doctor, Live Mandi Rates, Bahi-Khata &amp; Organic Store — 1-Tap Install
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <TouchableOpacity
              onPress={() => {
                if (typeof window !== 'undefined') {
                  window.open('https://play.google.com/store/apps/details?id=com.farmsking.app', '_blank', 'noopener,noreferrer');
                }
              }}
              activeOpacity={0.85}
              style={{
                backgroundColor: '#22c55e',
                paddingHorizontal: isDesktopWeb ? 14 : 11,
                paddingVertical: isDesktopWeb ? 6 : 5,
                borderRadius: 999,
              }}
            >
              <Text style={{ color: '#052e16', fontSize: isDesktopWeb ? 12 : 11, fontWeight: '800' }}>⬇ Download App</Text>
            </TouchableOpacity>
            {isDesktopWeb ? (
              <TouchableOpacity
                onPress={() => setShowModal(true)}
                activeOpacity={0.85}
                style={{
                  backgroundColor: 'rgba(255,255,255,0.12)',
                  borderWidth: 1,
                  borderColor: 'rgba(167, 243, 208, 0.35)',
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 999,
                }}
              >
                <Text style={{ color: '#ecfdf5', fontSize: 11, fontWeight: '700' }}>Share Link</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              onPress={() => setDismissed(true)}
              activeOpacity={0.75}
              style={{ padding: 4 }}
            >
              <Text style={{ color: '#cbd5e1', fontSize: 13, fontWeight: '700' }}>✕</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
      <AppTesterAccessModal visible={showModal} onClose={() => setShowModal(false)} />
    </>
  );
}

function ThemeUserSyncBridge() {
  const { user } = useAuth();
  const { setActiveUserId } = useExecutiveTheme();
  useEffect(() => {
    setActiveUserId(user?.id ?? null);
  }, [user?.id, setActiveUserId]);
  return null;
}

function GlobalNavigationThemeBridge({ children }: { children: React.ReactNode }) {
  const { isDark } = useExecutiveTheme();
  return <ThemeProvider value={isDark ? DarkTheme : DefaultTheme}>{children}</ThemeProvider>;
}

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const [loaded, fontError] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });

  // Capture incoming ?ref=<kingId> from website URLs, deep links, or Play Store Install Referrer
  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      captureReferralCodeFromUrl(window.location.href).catch(() => {});
      return;
    }
    capturePlayInstallReferrerOnce().catch(() => {});
    Linking.getInitialURL()
      .then((initialUrl) => {
        if (initialUrl) {
          captureReferralCodeFromUrl(initialUrl).catch(() => {});
        }
      })
      .catch(() => {});
    const linkSub = Linking.addEventListener('url', ({ url }) => {
      if (url) {
        captureReferralCodeFromUrl(url).catch(() => {});
      }
    });
    return () => {
      linkSub.remove();
    };
  }, []);

  // Native mobile splash dismissal + refresh active payment/order state when returning from external UPI/browser apps
  const [fontTimeoutReached, setFontTimeoutReached] = useState(Platform.OS === 'web');
  useEffect(() => {
    if (Platform.OS !== 'web') {
      SplashScreen.hideAsync().catch(() => {});
      const t = setTimeout(() => setFontTimeoutReached(true), 1200);
      const sub = AppState.addEventListener('change', (nextState) => {
        if (nextState === 'active') {
          queryClient.invalidateQueries({ queryKey: ['my-orders'] });
          queryClient.invalidateQueries({ queryKey: ['farmer-plan-payments'] });
          queryClient.invalidateQueries({ queryKey: ['plan-payments'] });
          queryClient.invalidateQueries({ queryKey: ['subscription-status'] });
          queryClient.invalidateQueries({ queryKey: ['wallet'] });
        }
      });
      return () => {
        clearTimeout(t);
        sub.remove();
      };
    }
  }, []);

  const isReady = Platform.OS === 'web' || fontTimeoutReached || Boolean(loaded || fontError);

  if (!isReady) {
    return <SplashView />;
  }

  // If shortcut webview mode is enabled on native mobile build
  if (process.env.EXPO_PUBLIC_WEBVIEW_MODE === 'true' && Platform.OS !== 'web') {
    return <LiveWebsiteWebView uri="https://farmsking.in" />;
  }

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AppFaviconGlobalizer />
        <WebKeyboardScrollGlobalizer />
        <NativeKeyboardGlobalizer />
        <GlobalVisitorTelemetryRecorder />
        <LanguageProvider>
          <ExecutiveThemeProvider>
            <AuthProvider>
              <ThemeUserSyncBridge />
              <RoleProvider>
                <CropsProvider>
                  <CartProvider>
                    <GlobalNavigationThemeBridge>
                      <AppReactErrorBoundary>
                        <MobileAppShell>
                          <WebAppTesterBanner />
                          <FirebaseRecaptchaBridge />
                          <AppForceUpdateGate />
                          <OfflineBanner />
                          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                            <RootNavigation />
                          </KeyboardAvoidingView>
                          <ThemedStatusBar />
                        </MobileAppShell>
                      </AppReactErrorBoundary>
                    </GlobalNavigationThemeBridge>
                  </CartProvider>
                </CropsProvider>
              </RoleProvider>
              <GlobalPaymentWebViewHost />
            </AuthProvider>
          </ExecutiveThemeProvider>
        </LanguageProvider>
        <GlobalToastHost />
        <OfflineSyncGlobalizer />
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

export { GlobalErrorBoundary as ErrorBoundary };
