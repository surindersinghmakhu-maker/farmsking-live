import React, { useEffect, useRef, useState } from 'react';
import { Animated, View, Text, StyleSheet, TouchableOpacity, Image, ImageBackground, Platform, PermissionsAndroid, useWindowDimensions, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { RoleThemes, UserRole } from '@/constants/Colors';
import { FONT, RADIUS, premiumShadow } from '@/constants/theme';
import { useUnreadNotificationCount } from '@/src/hooks/useNotifications';
import { useChatUnreadCount } from '@/src/hooks/useChat';
import { Avatar } from '@/src/components/Avatar';
import { BrandLogo } from '@/src/components/BrandLogo';
import { useAppSettings } from '@/src/hooks/useAppSettings';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { useAuth } from '@/src/store/auth-context';
import { useLanguage } from '@/src/store/language-context';
import { getCurrentWeather } from '@/src/api/weather.api';

interface RoleHeaderProps {
  currentRole: UserRole;
  profileName: string;
  subtitle?: string;
  avatarUrl?: string;
  secondaryAvatarUrl?: string;
  secondaryName?: string;
  /** Optional badge to render below the subtitle (e.g. plan name pill) */
  planBadge?: React.ReactNode;
  onAvatarPress?: () => void;
  onSecondaryAvatarPress?: () => void;
  onMessengerPress?: () => void;
}

const ROLE_DISPLAY: Record<string, { label: string; icon: string }> = {
  FARMER: { label: 'Farmer', icon: '🌾' },
  GARDENER: { label: 'Gardener', icon: '🏡' },
  FARM_ADVISOR: { label: 'Crop Doctor / Advisor', icon: '🩺' },
  GARDEN_ADVISOR: { label: 'Garden Consultant', icon: '🌱' },
  TECHNICAL_TRAINER: { label: 'Technical Trainer', icon: '🎓' },
  AGENT: { label: 'Agent', icon: '💼' },
  SELLER: { label: 'Seller Partner', icon: '🏪' },
  CUSTOMER: { label: 'Customer', icon: '🛒' },
  ADMIN: { label: 'Admin', icon: '🛡️' },
  SUPER_ADMIN: { label: 'Super Admin', icon: '👑' },
  OPERATOR: { label: 'Operator', icon: '⚙️' },
  LABOUR: { label: 'Labour / Worker', icon: '👷' },
};

function getTimeBasedGreetingKey(): 'goodMorning' | 'goodAfternoon' | 'goodEvening' | 'goodNight' {
  const hour = new Date().getHours();
  if (hour < 12) return 'goodMorning';
  if (hour < 17) return 'goodAfternoon';
  if (hour < 21) return 'goodEvening';
  return 'goodNight';
}

export const RoleHeader: React.FC<RoleHeaderProps> = ({
  currentRole,
  profileName,
  subtitle,
  avatarUrl,
  secondaryAvatarUrl,
  secondaryName,
  planBadge,
  onAvatarPress,
  onSecondaryAvatarPress,
  onMessengerPress,
}) => {
  const isDoctorRole = currentRole === 'FARM_ADVISOR' || currentRole === 'GARDEN_ADVISOR' || currentRole === 'ADVISOR';
  const { data: chatUnreadData } = useChatUnreadCount(isDoctorRole);
  const chatUnreadCount = chatUnreadData?.count ?? 0;
  const unreadBlinkAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (chatUnreadCount <= 0) {
      unreadBlinkAnim.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(unreadBlinkAnim, {
          toValue: 0.3,
          duration: 1200,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(unreadBlinkAnim, {
          toValue: 1,
          duration: 1200,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [chatUnreadCount, unreadBlinkAnim]);
  const theme = RoleThemes[currentRole] || RoleThemes.FARM_ADVISOR || RoleThemes.FARMER;
  const { colors, toggleThemeMode, isDark, isFreshNature } = useExecutiveTheme();
  const { t } = useLanguage();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768;
  const router = useRouter();
  
  const getGreeting = (): string => {
    const hour = new Date().getHours();
    if (hour < 12) return t('goodMorning', 'Good Morning');
    if (hour < 17) return t('goodAfternoon', 'Good Afternoon');
    if (hour < 21) return t('goodEvening', 'Good Evening');
    return t('goodNight', 'Good Night');
  };
  const greeting = getGreeting();
  const { data: unreadData } = useUnreadNotificationCount();
  const unreadCount = unreadData?.count ?? 0;
  const { data: settings } = useAppSettings();
  const { logout } = useAuth();

  const roleMeta = ROLE_DISPLAY[currentRole] || { label: currentRole, icon: '👤' };

  const getRoleLabel = (r: string): string => {
    switch (r) {
      case 'FARMER': return t('tabFarmers', 'Farmer');
      case 'GARDENER': return 'Gardener';
      case 'FARM_ADVISOR': return t('cropDoctor', 'Crop Doctor');
      case 'ADMIN': return t('tabAdminHome', 'Admin');
      case 'SUPER_ADMIN': return t('tabSuperAdminHome', 'Super Admin');
      case 'LABOUR': return t('tabLabour', 'Labour');
      case 'CUSTOMER': return t('tabCustomerHome', 'Customer');
      default: return roleMeta.label || r;
    }
  };

  const isRedundantSubtitle =
    !subtitle ||
    subtitle.trim().toLowerCase() === `${roleMeta.label.toLowerCase()} profile` ||
    subtitle.trim().toLowerCase() === roleMeta.label.toLowerCase();

  const isGardener = currentRole === 'GARDENER';
  const [workerWeather, setWorkerWeather] = useState<{ tempC: number | null; condition: string; icon: 'sunny' | 'partly-sunny' | 'cloudy' | 'rainy' }>({
    tempC: null,
    condition: 'Locating...',
    icon: 'partly-sunny',
  });

  const detectWorkerLocationWeather = async () => {
    const fallbackBackend = () => {
      getCurrentWeather()
        .then((cw) => {
          if (!cw || typeof cw.temperatureC !== 'number') return;
          const lower = (cw.condition || '').toLowerCase();
          const icon: 'sunny' | 'partly-sunny' | 'cloudy' | 'rainy' =
            cw.isRaining || lower.includes('rain')
              ? 'rainy'
              : lower.includes('cloud')
                ? 'partly-sunny'
                : 'sunny';
          setWorkerWeather({
            tempC: Math.round(cw.temperatureC),
            condition: cw.condition || 'Sunny',
            icon,
          });
        })
        .catch(() => {});
    };

    if (Platform.OS === 'android') {
      try {
        const fine = PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION;
        const coarse = PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION;
        const hasFine = await PermissionsAndroid.check(fine);
        const hasCoarse = await PermissionsAndroid.check(coarse);
        if (!hasFine && !hasCoarse) {
          const granted = await PermissionsAndroid.requestMultiple([fine, coarse]);
          if (
            granted[fine] !== PermissionsAndroid.RESULTS.GRANTED &&
            granted[coarse] !== PermissionsAndroid.RESULTS.GRANTED
          ) {
            fallbackBackend();
            return;
          }
        }
      } catch {}
    }

    const geo = (globalThis as any)?.navigator?.geolocation;
    if (geo && typeof geo.getCurrentPosition === 'function') {
      geo.getCurrentPosition(
        async (pos: any) => {
          try {
            const lat = pos?.coords?.latitude;
            const lon = pos?.coords?.longitude;
            if (typeof lat !== 'number' || typeof lon !== 'number') {
              fallbackBackend();
              return;
            }
            const res = await fetch(
              `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code`,
            );
            const json = await res.json();
            const temp = json?.current?.temperature_2m;
            const code = Number(json?.current?.weather_code ?? 0);
            if (typeof temp === 'number') {
              const icon: 'sunny' | 'partly-sunny' | 'cloudy' | 'rainy' =
                code >= 51 ? 'rainy' : code >= 45 ? 'cloudy' : code >= 1 && code <= 3 ? 'partly-sunny' : 'sunny';
              const condition =
                code >= 51 ? 'Rainy' : code >= 45 ? 'Cloudy' : code >= 1 && code <= 3 ? 'Partly Cloudy' : 'Sunny';
              setWorkerWeather({ tempC: Math.round(temp), condition, icon });
              return;
            }
          } catch {}
          fallbackBackend();
        },
        () => fallbackBackend(),
        { enableHighAccuracy: false, timeout: 6000, maximumAge: 300000 },
      );
      return;
    }
    fallbackBackend();
  };

  useEffect(() => {
    if (currentRole !== 'LABOUR') return;
    void detectWorkerLocationWeather();
  }, [currentRole]);

  const hasRightActions =
    isDoctorRole ||
    secondaryAvatarUrl !== undefined ||
    Boolean(secondaryName) ||
    Boolean(planBadge) ||
    currentRole === 'LABOUR';

  const innerContent = (
    <View style={[styles.userHeaderBlock, isDesktop && styles.userHeaderBlockDesktop]}>
      {isFreshNature ? (
        <View style={[styles.mainUserRow, { gap: 10, alignItems: 'center' }]}>
          {/* Premium Profile Capsule with Left Avatar (No Icon) */}
          <TouchableOpacity
            activeOpacity={currentRole === 'ADMIN' ? 1 : 0.85}
            disabled={currentRole === 'ADMIN'}
            onPress={onAvatarPress || (() => router.push('/profile'))}
            style={[
              styles.freshProfilePill,
              currentRole === 'LABOUR'
                ? {
                    maxWidth: isDesktop ? 460 : '100%',
                    backgroundColor: 'transparent',
                    borderWidth: 0,
                    borderRadius: 16,
                    overflow: 'hidden',
                  }
                : {
                    maxWidth: isDesktop ? 460 : '100%',
                    backgroundColor: isDark ? 'rgba(13, 35, 24, 0.90)' : 'rgba(255, 255, 255, 0.94)',
                    borderWidth: 1,
                    borderColor: isDark ? 'rgba(74, 222, 128, 0.30)' : 'rgba(22, 163, 74, 0.24)',
                    borderRadius: 16,
                    overflow: 'hidden',
                    ...premiumShadow(isDark ? '#000000' : '#15803d', 'sm'),
                  },
            ]}
          >
            {currentRole === 'LABOUR' ? (
              <LinearGradient
                colors={
                  isDark
                    ? ['rgba(9, 24, 16, 0.90)', 'rgba(9, 24, 16, 0.55)', 'rgba(9, 24, 16, 0)']
                    : ['rgba(255, 255, 255, 0.94)', 'rgba(255, 255, 255, 0.62)', 'rgba(255, 255, 255, 0)']
                }
                locations={[0, 0.62, 1]}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={StyleSheet.absoluteFill}
                pointerEvents="none"
              />
            ) : null}
            <View
              style={[
                styles.freshAvatarOuterRing,
                {
                  borderColor: isDark ? '#4ade80' : '#16a34a',
                  backgroundColor: isDark ? '#0f291c' : '#ffffff',
                },
              ]}
            >
              <Avatar uri={avatarUrl} size={isDesktop ? 46 : 42} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text
                style={[
                  styles.freshGreetingText,
                  { color: isDark ? '#86efac' : '#15803d' },
                ]}
                numberOfLines={1}
              >
                {t(getTimeBasedGreetingKey(), 'Good Morning')}
              </Text>
              <Text
                style={[
                  styles.freshNameText,
                  { color: isDark ? '#f1f7f3' : '#0d2216' },
                ]}
                numberOfLines={2}
                adjustsFontSizeToFit
                minimumFontScale={0.78}
              >
                {profileName}
              </Text>
              {/* Role badge (kept responsive across all roles including Farmer so card is balanced) */}
              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 3, maxWidth: '100%' }}>
                <View
                  style={[
                    styles.roleTagPill,
                    {
                      backgroundColor: isDark ? 'rgba(74,222,128,0.18)' : '#dcfce7',
                      borderColor: isDark ? 'rgba(74,222,128,0.35)' : '#86efac',
                      maxWidth: '100%',
                      flexShrink: 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.roleTagText,
                      { color: isDark ? '#bbf7d0' : '#14532d', flexShrink: 1 },
                    ]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.8}
                  >
                    {roleMeta.icon} {getRoleLabel(currentRole)}
                  </Text>
                </View>
              </View>
            </View>
          </TouchableOpacity>

          {/* Right Block: Messenger / Secondary Avatar / Plan Card (collapsed when empty so profile card expands) */}
          {hasRightActions ? (
            <View style={[styles.headerRightActions, !isDesktop && { maxWidth: '44%' }]}>
            {isDoctorRole && (
              <TouchableOpacity
                style={[styles.headerMessengerBtn, premiumShadow('#10b981', 'sm')]}
                activeOpacity={0.85}
                onPress={onMessengerPress ? onMessengerPress : () => router.push('/(partner)/(tabs)/chat' as never)}
              >
                <View style={styles.messengerIconBox}>
                  <Ionicons name="chatbubbles" size={16} color="#ffffff" />
                  {chatUnreadCount > 0 && (
                    <Animated.View style={[styles.messengerDot, { opacity: unreadBlinkAnim }]}>
                      <Text style={styles.messengerDotText}>{chatUnreadCount > 9 ? '9+' : chatUnreadCount}</Text>
                    </Animated.View>
                  )}
                </View>
                <Text style={styles.headerMessengerBtnText} numberOfLines={1}>Messenger</Text>
              </TouchableOpacity>
            )}
            {currentRole === 'LABOUR' ? (
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => void detectWorkerLocationWeather()}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  paddingHorizontal: 10,
                  paddingVertical: 7,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: isDark ? 'rgba(114, 203, 138, 0.35)' : 'rgba(255, 255, 255, 0.95)',
                  backgroundColor: isDark ? 'rgba(13, 35, 24, 0.85)' : 'rgba(255, 255, 255, 0.92)',
                }}
              >
                <Ionicons
                  name={workerWeather.icon}
                  size={16}
                  color={workerWeather.icon === 'rainy' ? '#0284c7' : '#f59e0b'}
                />
                <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: isDark ? '#f1f7f3' : '#0d2216' }}>
                  {workerWeather.tempC !== null ? `${workerWeather.tempC}°C` : '--°C'}
                </Text>
              </TouchableOpacity>
            ) : null}
            {secondaryAvatarUrl !== undefined || secondaryName ? (
              <View style={styles.secondaryAvatarBlock}>
                <TouchableOpacity
                  style={styles.secondaryAvatarRing}
                  activeOpacity={0.85}
                  onPress={onSecondaryAvatarPress}
                >
                  <Avatar uri={secondaryAvatarUrl} size={46} />
                  <View style={styles.farmerCropBadge}>
                    <Text style={{ fontSize: 8 }}>🌾</Text>
                  </View>
                </TouchableOpacity>
                <Text style={[styles.secondaryAvatarName, { color: isDark ? '#ffffff' : '#0f172a' }]} numberOfLines={1}>
                  {secondaryName || 'Farmer'}
                </Text>
              </View>
            ) : planBadge ? (
              <View style={styles.planRightBlock}>{planBadge}</View>
            ) : null}
            </View>
          ) : null}
        </View>
      ) : (
        <View style={styles.mainUserRow}>
          {/* Left Block: Greeting + Name + Assigned Role Tag + Subtitle */}
          <View style={styles.userInfoLeftBlock}>
            <Text style={[styles.greetingText, { color: colors.isDark ? 'rgba(255,255,255,0.85)' : '#0f172a' }]} numberOfLines={1}>{greeting}</Text>
            <Text
              style={[styles.nameText, { color: colors.isDark ? '#ffffff' : '#0f172a' }]}
              numberOfLines={2}
              adjustsFontSizeToFit
              minimumFontScale={0.78}
            >
              {profileName}
            </Text>
            
            {/* Role Tag Badge (hidden on Farmer profile card for cleaner header) */}
            {currentRole !== 'FARMER' ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginVertical: 3, flexWrap: 'wrap' }}>
                <View style={[
                  styles.roleTagPill,
                  {
                    backgroundColor: colors.isDark ? 'rgba(255, 255, 255, 0.22)' : '#dcfce7',
                    borderColor: colors.isDark ? 'rgba(255, 255, 255, 0.35)' : '#86efac',
                  }
                ]}>
                  <Text style={[styles.roleTagText, { color: colors.isDark ? '#ffffff' : '#14532d' }]} numberOfLines={1}>{roleMeta.icon} {getRoleLabel(currentRole)}</Text>
                </View>
              </View>
            ) : null}

            {!isRedundantSubtitle && currentRole !== 'FARMER' && !isDoctorRole ? (
              <Text style={[styles.subtitleText, { color: colors.isDark ? 'rgba(255,255,255,0.95)' : '#0f172a' }]} numberOfLines={1}>{subtitle}</Text>
            ) : null}
          </View>

          {/* Center Block: Profile Photo Avatar in the Center */}
          <View style={styles.avatarCenterBlock}>
            <View style={styles.avatarContainer}>
              <TouchableOpacity
                style={[
                  styles.avatarRing,
                  {
                    borderColor: colors.isDark ? 'rgba(255,255,255,0.2)' : '#cbd5e1',
                    borderWidth: 1.5,
                  }
                ]}
                activeOpacity={currentRole === 'ADMIN' ? 1 : 0.8}
                disabled={currentRole === 'ADMIN'}
                onPress={onAvatarPress || (() => router.push('/profile'))}
              >
                <Avatar uri={avatarUrl} size={isDesktop ? 58 : 52} />
                {currentRole === 'LABOUR' && (
                  <View style={styles.cameraIconBadge}>
                    <Ionicons name="camera" size={9} color="#ffffff" />
                  </View>
                )}
              </TouchableOpacity>

              {/* Verified Symbol Badge attached to Profile Photo */}
              {currentRole === 'FARM_ADVISOR' || currentRole === 'GARDEN_ADVISOR' ? (
                <View style={styles.verifiedBadge}>
                  <Ionicons name="checkmark-circle" size={16} color="#10b981" />
                </View>
              ) : null}
            </View>
          </View>

          {/* Right Block: Messenger Action Button on Right Side */}
          <View style={styles.headerRightActions}>
            {isDoctorRole && (
              <TouchableOpacity
                style={[
                  styles.headerMessengerBtn,
                  premiumShadow('#10b981', 'sm'),
                ]}
                activeOpacity={0.85}
                onPress={onMessengerPress ? onMessengerPress : () => router.push('/(partner)/(tabs)/chat' as never)}
              >
                <View style={styles.messengerIconBox}>
                  <Ionicons name="chatbubbles" size={16} color="#ffffff" />
                  {chatUnreadCount > 0 && (
                    <Animated.View style={[styles.messengerDot, { opacity: unreadBlinkAnim }]}>
                      <Text style={styles.messengerDotText}>{chatUnreadCount > 9 ? '9+' : chatUnreadCount}</Text>
                    </Animated.View>
                  )}
                </View>
                <Text style={styles.headerMessengerBtnText} numberOfLines={1}>Messenger</Text>
              </TouchableOpacity>
            )}
            {currentRole === 'LABOUR' ? (
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => void detectWorkerLocationWeather()}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  paddingHorizontal: 10,
                  paddingVertical: 7,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: isDark ? 'rgba(114, 203, 138, 0.35)' : 'rgba(255, 255, 255, 0.95)',
                  backgroundColor: isDark ? 'rgba(13, 35, 24, 0.85)' : 'rgba(255, 255, 255, 0.92)',
                }}
              >
                <Ionicons
                  name={workerWeather.icon}
                  size={16}
                  color={workerWeather.icon === 'rainy' ? '#0284c7' : '#f59e0b'}
                />
                <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: isDark ? '#f1f7f3' : '#0d2216' }}>
                  {workerWeather.tempC !== null ? `${workerWeather.tempC}°C` : '--°C'}
                </Text>
              </TouchableOpacity>
            ) : null}
            {secondaryAvatarUrl !== undefined || secondaryName ? (
              <View style={styles.secondaryAvatarBlock}>
                <TouchableOpacity
                  style={styles.secondaryAvatarRing}
                  activeOpacity={0.85}
                  onPress={onSecondaryAvatarPress}
                >
                  <Avatar uri={secondaryAvatarUrl} size={46} />
                  <View style={styles.farmerCropBadge}>
                    <Text style={{ fontSize: 8 }}>🌾</Text>
                  </View>
                </TouchableOpacity>
                <Text style={[styles.secondaryAvatarName, { color: colors.isDark ? '#ffffff' : '#0f172a' }]} numberOfLines={1}>
                  {secondaryName || 'Farmer'}
                </Text>
              </View>
            ) : planBadge ? (
              <View style={styles.planRightBlock}>
                {planBadge}
              </View>
            ) : null}
          </View>
        </View>
      )}
    </View>
  );

  if (isFreshNature) {
    return (
      <ImageBackground
        source={
          currentRole === 'LABOUR'
            ? require('@/assets/images/worker_farm_header.jpg')
            : require('@/assets/images/hero_farm_bg.jpg')
        }
        resizeMode="cover"
        style={[
          styles.headerContainer,
          styles.freshHeaderContainer,
          isDesktop && styles.headerContainerDesktop,
          { borderColor: isDark ? 'rgba(114,203,138,0.28)' : 'rgba(22,163,74,0.20)', borderWidth: isDesktop ? 1 : 0 },
        ]}
        imageStyle={{ borderBottomLeftRadius: 22, borderBottomRightRadius: 22 }}
      >
        <LinearGradient
          colors={
            isDark
              ? ['rgba(7, 24, 15, 0.78)', 'rgba(10, 32, 20, 0.58)', 'rgba(12, 36, 22, 0.36)']
              : ['rgba(255, 255, 255, 0.52)', 'rgba(240, 253, 244, 0.22)', 'rgba(255, 255, 255, 0.0)']
          }
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={StyleSheet.absoluteFill}
        />
        {innerContent}
      </ImageBackground>
    );
  }

  return (
    <LinearGradient colors={colors.headerGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.headerContainer, isDesktop && styles.headerContainerDesktop, { borderColor: colors.cardBorder, borderWidth: isDesktop ? 1 : 0 }]}>
      {innerContent}
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  headerContainer: {
    paddingTop: Platform.OS === 'web' ? 6 : 4,
    paddingHorizontal: 16,
    paddingBottom: 8,
    borderBottomLeftRadius: RADIUS.lg,
    borderBottomRightRadius: RADIUS.lg,
    overflow: 'hidden',
    position: 'relative',
  },
  freshHeaderContainer: {
    paddingTop: 10,
    paddingBottom: 14,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  freshProfilePill: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 7,
    paddingLeft: 6,
    paddingRight: 12,
    // Rounded squircle prevents clipping 3-line role badges (e.g. Crop Doctor)
    borderRadius: 20,
    borderWidth: 1.5,
    shadowColor: 'rgba(15, 81, 50, 0.20)',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 10,
    elevation: 4,
  },
  freshAvatarOuterRing: {
    borderRadius: 999,
    borderWidth: 2,
    padding: 2,
    overflow: 'hidden',
  },
  freshGreetingText: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  freshNameText: {
    fontSize: 14.5,
    fontFamily: FONT.extraBold,
    lineHeight: 18,
    marginTop: 1,
    flexShrink: 1,
  },
  headerContainerDesktop: {
    paddingTop: 14,
    paddingBottom: 14,
    paddingHorizontal: 20,
    borderRadius: RADIUS.lg,
    marginHorizontal: 16,
    marginTop: 12,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 0,
    marginBottom: 4,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandNameText: {
    fontSize: 16,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
    letterSpacing: -0.2,
  },
  actionsRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
  },
  logoutText: {
    color: '#fca5a5',
    fontSize: 11,
    fontFamily: FONT.bold,
  },
  iconButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  notifDot: {
    minWidth: 15,
    height: 15,
    borderRadius: 8,
    paddingHorizontal: 2,
    backgroundColor: '#fb7185',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.9)',
    position: 'absolute',
    top: 2,
    right: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifDotText: {
    color: '#ffffff',
    fontSize: 9,
    fontFamily: FONT.bold,
    lineHeight: 11,
  },
  userHeaderBlock: {
    marginTop: 2,
    marginBottom: 2,
  },
  userHeaderBlockDesktop: {
    marginTop: 0,
    marginBottom: 0,
  },
  mainUserRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  userInfoLeftBlock: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  greetingText: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 12,
    fontFamily: FONT.bold,
  },
  nameText: {
    color: '#ffffff',
    fontSize: 17,
    fontFamily: FONT.extraBold,
    letterSpacing: -0.3,
    lineHeight: 22,
    marginVertical: 1,
  },
  roleTagPill: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    flexShrink: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
    marginVertical: 2,
  },
  roleTagText: {
    color: '#ffffff',
    fontSize: 11,
    fontFamily: FONT.extraBold,
    letterSpacing: 0.2,
  },
  subtitleText: {
    color: 'rgba(255,255,255,0.95)',
    fontSize: 12,
    fontFamily: FONT.extraBold,
    marginTop: 2,
  },
  avatarCenterBlock: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  avatarContainer: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  avatarRing: {
    width: 62,
    height: 62,
    borderRadius: 31,
    padding: 2.5,
    backgroundColor: 'rgba(255,255,255,0.95)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifiedBadge: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    backgroundColor: '#ffffff',
    borderRadius: 8,
    padding: 1,
    elevation: 3,
  },
  planRightBlock: {
    flexShrink: 1,
    minWidth: 0,
    maxWidth: '100%',
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  cameraIconBadge: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    backgroundColor: '#16a34a',
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#ffffff',
  },
  secondaryAvatarBlock: {
    flex: 1,
    minWidth: 0,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  secondaryAvatarRing: {
    position: 'relative',
    width: 52,
    height: 52,
    borderRadius: 26,
    padding: 2,
    backgroundColor: 'rgba(255,255,255,0.95)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  farmerCropBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    backgroundColor: '#ffffff',
    width: 14,
    height: 14,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#16a34a',
  },
  secondaryAvatarName: {
    fontSize: 9.5,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
    marginTop: 2,
    maxWidth: 80,
    textAlign: 'center',
  },
  headerRightActions: {
    flexShrink: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
  },
  mobileThemeToggle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  mobileThemeToggleDark: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  mobileThemeToggleLight: {
    backgroundColor: '#ffffff',
    borderColor: '#cbd5e1',
  },
  headerMessengerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#10b981',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1.2,
    borderColor: '#34d399',
  },
  messengerIconBox: {
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  messengerDot: {
    position: 'absolute',
    top: -7,
    right: -9,
    backgroundColor: '#ef4444',
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: '#ffffff',
  },
  messengerDotText: {
    color: '#ffffff',
    fontSize: 11,
    fontFamily: FONT.extraBold,
  },
  headerMessengerBtnText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontFamily: FONT.bold,
  },
});
