import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  LayoutChangeEvent,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from '@/src/utils/haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { FONT, RADIUS, premiumShadow } from '@/constants/theme';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { useLanguage } from '@/src/store/language-context';
import { useRole } from '@/src/store/role-context';
import { useAccountsAccess } from '@/src/hooks/useAccountsAccess';
import { getTabsForRole, RoleTabItem } from '@/constants/RoleTabs';

export function AnimatedPurpleBottomBar({
  state,
  descriptors,
  navigation,
  allowedTabs,
  onTabPressTrigger,
}: any) {
  const { isDark, isFreshNature, colors } = useExecutiveTheme();
  const { t } = useLanguage();
  const { role } = useRole();
  const { isAccountsLocked, promptAddCropForAccounts } = useAccountsAccess();
  const roleTabs = getTabsForRole(role);
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const isDesktop = windowWidth >= 768;
  const pathname = usePathname();
  const insets = useSafeAreaInsets();

  // Expo Router registers folder-based tabs (e.g. garden/index.tsx) as "garden/index".
  // Normalize so allowedTabs=['index','garden','shop','more'] always matches properly.
  const normalizeTabName = (name: string) => (name || '').replace(/\/index$/, '');

  const getTranslatedLabel = (name: string, rawLabel: string) => {
    switch (normalizeTabName(name)) {
      case 'index': return t('tabHome', 'Home');
      case 'farm': return t('tabCrops', 'Crops');
      case 'records': return t('tabRecords', 'Accounts');
      case 'shop': return t('tabStore', 'Store');
      case 'more': return t('tabMore', 'More');
      case 'garden': return 'My Garden';
      case 'consultant': return 'Consult';
      case 'farmers': return t('tabFarmers', 'Farmers');
      case 'chat': return t('tabChat', 'Chat');
      case 'wallet': return t('tabMyBusiness', 'Wallet');
      case 'ai-doctor': return t('cropDoctor', 'AI Doctor');
      case 'categories': return t('tabCategories', 'Categories');
      case 'cart': return t('tabCart', 'Cart');
      case 'orders': return t('tabOrders', 'Orders');
      default: return typeof rawLabel === 'string' ? rawLabel : name;
    }
  };

  // Filter only visible routes. If allowedTabs is passed (e.g. ['index', 'farm', 'records', 'shop', 'more']),
  // strictly filter and order by allowedTabs so ONLY the exact configured dashboard tabs appear.
  let visibleRoutes = state.routes.filter((route: any) => {
    const baseName = normalizeTabName(route.name);
    if (allowedTabs && Array.isArray(allowedTabs)) {
      return allowedTabs.includes(baseName);
    }
    const { options } = descriptors[route.key];
    const opt = options as any;
    if (opt.href === null) return false;
    if (opt.tabBarItemStyle?.display === 'none') return false;
    return true;
  });

  if (allowedTabs && Array.isArray(allowedTabs)) {
    visibleRoutes.sort(
      (a: any, b: any) =>
        allowedTabs.indexOf(normalizeTabName(a.name)) -
        allowedTabs.indexOf(normalizeTabName(b.name))
    );
  }

  // Exact active tab identification matching URL pathname and navigation state with 100% precision
  const getActiveTabKey = (): string => {
    const isHome =
      !pathname ||
      pathname === '/' ||
      pathname === '/(user)/(tabs)' ||
      pathname === '/(user)/(tabs)/index' ||
      pathname === '/(partner)/(tabs)' ||
      pathname === '/(partner)/(tabs)/index';
    if (isHome) {
      return 'index';
    }

    // Match by pathname segments
    const segments = pathname.replace(/^\/+|\/+$/g, '').split('/');
    const matched = visibleRoutes?.find((r: any) => {
      const base = normalizeTabName(r.name);
      if (base === 'index') return false;
      return (
        segments.includes(base) ||
        pathname === `/${base}` ||
        pathname.startsWith(`/${base}/`) ||
        pathname.includes(`/(tabs)/${base}`)
      );
    });
    if (matched) return matched.name;

    // Fallback to active route in state
    const currentRoute = state.routes[state.index];
    if (currentRoute && visibleRoutes.some((r: any) => r.name === currentRoute.name)) {
      return currentRoute.name;
    }

    return visibleRoutes[0]?.name || 'index';
  };

  const activeTabKey = getActiveTabKey();
  const currentTab =
    (roleTabs || [])?.find((t) => t.tabName === normalizeTabName(activeTabKey)) ||
    (roleTabs || [])[0];

  // Direct pixel measurement of each tab item (zero math drift, zero index skip)
  const tabLayouts = useRef<{ [key: string]: { x: number; width: number } }>({});
  const slideAnim = useRef(new Animated.Value(0)).current;
  const widthAnim = useRef(new Animated.Value(0)).current;
  const pillOpacity = useRef(new Animated.Value(0)).current;

  const animatePillToKey = (key: string, immediate = false) => {
    const layout = tabLayouts.current[key];
    if (layout && layout.width > 0) {
      const targetX = layout.x + 3;
      const targetW = layout.width - 6;
      if (immediate) {
        slideAnim.setValue(targetX);
        widthAnim.setValue(targetW);
        pillOpacity.setValue(1);
      } else {
        Animated.parallel([
          Animated.spring(slideAnim, {
            toValue: targetX,
            tension: 80,
            friction: 9,
            useNativeDriver: false,
          }),
          Animated.spring(widthAnim, {
            toValue: targetW,
            tension: 80,
            friction: 9,
            useNativeDriver: false,
          }),
          Animated.timing(pillOpacity, {
            toValue: 1,
            duration: 120,
            useNativeDriver: false,
          }),
        ]).start();
      }
    }
  };

  useEffect(() => {
    animatePillToKey(activeTabKey, false);
  }, [activeTabKey]);

  // Don't render bottom tab bar on desktop where the top header menu is used
  if (isDesktop) return null;
  if (visibleRoutes.length === 0) return null;

  const screenHeight = Platform.OS === 'android' ? Dimensions.get('screen').height : windowHeight;
  const androidEdgeToEdgeSuspected =
    Platform.OS === 'android' &&
    insets.bottom === 0 &&
    Math.abs(screenHeight - windowHeight) <= (StatusBar.currentHeight ?? 36) + 8;
  const bottomInset =
    Platform.OS === 'web'
      ? 0
      : Math.max(
          insets.bottom,
          Platform.OS === 'ios' ? 14 : androidEdgeToEdgeSuspected ? 28 : 12,
        );

  return (
    <View
      style={[
        styles.barOuterWrapper,
        {
          backgroundColor: isFreshNature
            ? isDark
              ? 'rgba(16, 41, 29, 0.92)'
              : '#eef7ef'
            : isDark
            ? '#060e20'
            : '#ffffff',
        },
        isFreshNature && { paddingHorizontal: 10, paddingTop: 4, paddingBottom: Math.max(bottomInset, 8) },
      ]}
    >
      <View
        style={[
          styles.barContainer,
          isDark ? styles.barContainerDark : styles.barContainerLight,
          isFreshNature && {
            borderRadius: 24,
            borderWidth: 1,
            borderColor: isDark ? 'rgba(114,203,138,0.28)' : 'rgba(22,163,74,0.22)',
            backgroundColor: isDark ? '#143022' : '#ffffff',
            height: 58,
            paddingBottom: 0,
            shadowColor: isDark ? '#000000' : '#15803d',
            shadowOffset: { width: 0, height: 6 },
            shadowOpacity: isDark ? 0.35 : 0.16,
            shadowRadius: 14,
            elevation: 8,
          },
          !isFreshNature && { height: 58 + bottomInset, paddingBottom: bottomInset },
        ]}
      >
        {/* Continuous 4D Smooth Gliding Pill placed with 100% pixel precision on EXACT active tab */}
        <Animated.View
          style={[
            styles.activeIndicator,
            {
              left: slideAnim,
              width: widthAnim,
              top: 4,
              bottom: isFreshNature ? 4 : 4 + bottomInset,
              opacity: pillOpacity,
              borderRadius: isFreshNature ? 18 : RADIUS.pill,
              borderWidth: isFreshNature ? 0 : 1.2,
              backgroundColor: isFreshNature
                ? isDark
                  ? 'rgba(74, 222, 128, 0.20)'
                  : '#e3f6e6'
                : 'transparent',
              borderColor: currentTab?.border || (isDark ? 'rgba(0, 255, 135, 0.45)' : 'rgba(22, 163, 74, 0.45)'),
              shadowColor: isFreshNature ? 'transparent' : currentTab?.shadow || (isDark ? '#00ff87' : '#15803d'),
              shadowOpacity: isFreshNature ? 0 : 0.55,
              elevation: isFreshNature ? 0 : 4,
            },
          ]}
          pointerEvents="none"
        >
          {isFreshNature ? (
            <View
              style={{
                position: 'absolute',
                bottom: 0,
                left: 12,
                right: 12,
                height: 3,
                borderRadius: 99,
                backgroundColor: isDark ? '#4ade80' : '#15803d',
              }}
            />
          ) : (
            <>
              {/* Ambient Glass Glow matching the exact active tab metadata */}
              <LinearGradient
                colors={
                  (currentTab?.glow as [string, string, ...string[]]) ||
                  (isDark
                    ? ['rgba(16, 185, 129, 0.32)', 'rgba(5, 150, 105, 0.18)', 'rgba(16, 185, 129, 0.05)']
                    : ['rgba(16, 185, 129, 0.18)', 'rgba(5, 150, 105, 0.08)', 'transparent'])
                }
                style={styles.indicatorGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 0, y: 1 }}
              />
              {/* Top Glowing Laser Accent Bar matching the exact active tab */}
              <LinearGradient
                colors={
                  (currentTab?.laser as [string, string, ...string[]]) ||
                  (isDark ? ['#00ff87', '#10b981', '#059669'] : ['#10b981', '#059669', '#047857'])
                }
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.indicatorTopGlow}
              />
            </>
          )}
        </Animated.View>

        {/* Tab Items */}
        {visibleRoutes.map((route: any) => {
          const isFocused = route.name === activeTabKey;
          const { options } = descriptors[route.key];
          const tabMeta = (roleTabs || [])?.find((t) => t.tabName === normalizeTabName(route.name));

          const label =
            options.tabBarLabel !== undefined
              ? options.tabBarLabel
              : options.title !== undefined
              ? options.title
              : route.name;

          const baseRouteName = normalizeTabName(route.name);
          const isLockedAccountsTab = baseRouteName === 'records' && isAccountsLocked;

          const onPress = () => {
            if (isLockedAccountsTab) {
              promptAddCropForAccounts();
              return;
            }
            if (Platform.OS !== 'web') {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            }
            onTabPressTrigger?.();
            animatePillToKey(route.name, false);
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });

            if (!isFocused && !event.defaultPrevented) {
              navigation.navigate(route.name, route.params);
            }
          };

          const handleTabLayout = (e: LayoutChangeEvent) => {
            const { x, width } = e.nativeEvent.layout;
            if (width > 0) {
              tabLayouts.current[route.name] = { x, width };
              if (route.name === activeTabKey) {
                animatePillToKey(route.name, true);
              }
            }
          };

          return (
            <TabItemButton
              key={route.key}
              isFocused={isFocused}
              isDark={isDark}
              isFreshNature={isFreshNature}
              tabMeta={tabMeta}
              routeName={normalizeTabName(route.name)}
              options={options}
              label={getTranslatedLabel(route.name, typeof label === 'string' ? label : route.name)}
              onPress={onPress}
              onLayout={handleTabLayout}
              isDisabled={isLockedAccountsTab}
            />
          );
        })}
      </View>
    </View>
  );
}

function TabItemButton({
  isFocused,
  isDark,
  isFreshNature,
  tabMeta,
  routeName,
  options,
  label,
  onPress,
  onLayout,
  isDisabled,
}: {
  isFocused: boolean;
  isDark: boolean;
  isFreshNature: boolean;
  tabMeta?: RoleTabItem;
  routeName: string;
  options: any;
  label: string;
  onPress: () => void;
  onLayout: (e: LayoutChangeEvent) => void;
  isDisabled?: boolean;
}) {
  const animValue = useRef(new Animated.Value(isFocused ? 1 : 0)).current;

  useEffect(() => {
    Animated.spring(animValue, {
      toValue: isFocused ? 1 : 0,
      tension: 80,
      friction: 9,
      useNativeDriver: false,
    }).start();
  }, [isFocused]);

  const iconScale = animValue.interpolate({
    inputRange: [0, 1],
    outputRange: [1.0, 1.15],
  });

  const iconTranslateY = animValue.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -2],
  });

  const labelOpacity = animValue.interpolate({
    inputRange: [0, 1],
    outputRange: [isDark ? 0.75 : 0.95, 1.0],
  });

  const getActiveTabColor = () => {
    if (isFreshNature) return isDark ? '#4ade80' : '#15803d';
    if (isDark) return tabMeta?.color || '#00ff87';
    switch (routeName) {
      case 'index':
      case 'farm':
        return '#15803d';
      case 'records':
        return '#0284c7';
      case 'shop':
        return '#c2410c';
      case 'more':
      case 'admin_more':
        return '#7e22ce';
      default:
        return '#15803d';
    }
  };

  const activeColor = getActiveTabColor();
  const inactiveColor = isFreshNature
    ? isDark
      ? '#9bb5a7'
      : '#334155'
    : isDark
    ? '#94a3b8'
    : '#0f172a';

  return (
    <Pressable
      onPress={onPress}
      onLayout={onLayout}
      style={({ pressed }) => [
        styles.tabItem,
        isDisabled && { opacity: 0.42 },
        pressed && { transform: [{ scale: 0.92 }] },
      ]}
    >
      {/* Icon with smooth spring scale & subtle lift */}
      <Animated.View
        style={[
          styles.tabIconWrap,
          {
            transform: [{ scale: iconScale }, { translateY: iconTranslateY }],
          },
        ]}
      >
        {isFreshNature && (routeName === 'index' || routeName === 'farm' || routeName === 'garden' || routeName === 'farmers' || routeName === 'records' || routeName === 'shop') ? (
          <Text style={{ fontSize: 19, lineHeight: 22 }}>
            {routeName === 'index'
              ? '🏠'
              : routeName === 'garden'
              ? '🌱'
              : routeName === 'farm' || routeName === 'farmers'
              ? '🌿'
              : routeName === 'records'
              ? '📊'
              : '🏪'}
          </Text>
        ) : options.tabBarIcon ? (
          options.tabBarIcon({
            focused: isFocused,
            color: isFocused ? activeColor : inactiveColor,
            size: 20,
          })
        ) : null}
      </Animated.View>

      {/* Label with responsive styling */}
      <Animated.Text
        style={[
          styles.tabLabel,
          {
            color: isFocused ? activeColor : inactiveColor,
            fontFamily: isFocused ? FONT.extraBold : FONT.semiBold,
            opacity: labelOpacity,
            fontWeight: isFocused ? '800' : '600',
          },
        ]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.82}
      >
        {label}
      </Animated.Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  barOuterWrapper: {
    position: (Platform.OS === 'web' ? 'fixed' : 'absolute') as any,
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 9999,
    backgroundColor: 'transparent',
    pointerEvents: 'box-none',
  },
  barContainer: {
    flexDirection: 'row',
    minHeight: 58,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'space-around',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 4,
    paddingHorizontal: 6,
    position: 'relative',
  },
  barContainerDark: {
    backgroundColor: '#060e20',
    borderTopColor: 'rgba(16, 185, 129, 0.22)',
  },
  barContainerLight: {
    backgroundColor: '#ffffff',
    borderTopColor: 'rgba(15, 23, 42, 0.08)',
  },
  activeIndicator: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    borderRadius: RADIUS.pill,
    borderWidth: 1.2,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.55,
    shadowRadius: 10,
    elevation: 4,
    zIndex: 1,
  },
  indicatorGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  indicatorTopGlow: {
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
  tabItem: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    paddingHorizontal: 2,
    position: 'relative',
    zIndex: 2,
  },
  tabIconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 24,
    height: 24,
  },
  tabLabel: {
    fontSize: 10,
    marginTop: 2,
    textAlign: 'center',
    letterSpacing: -0.1,
    includeFontPadding: false,
  },
});
