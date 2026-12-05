import React, { useEffect, useRef } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Platform,
  Pressable,
  Animated,
  useWindowDimensions,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { FONT, RADIUS } from '@/constants/theme';
import { getPillarsForRole, NavigationPillar } from '@/constants/navigationPillars';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { BrandLogo } from '@/src/components/BrandLogo';
import { useAuth } from '@/src/store/auth-context';
import { useRole } from '@/src/store/role-context';

interface AppMenuDrawerProps {
  visible: boolean;
  onClose: () => void;
  activePillarId?: string;
}

export const AppMenuDrawer: React.FC<AppMenuDrawerProps> = ({
  visible,
  onClose,
  activePillarId,
}) => {
  const router = useRouter();
  const { width } = useWindowDimensions();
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
  const { role } = useRole();
  const { themeMode, setThemeMode, isLight, isDarkTheme } = useExecutiveTheme();

  // Compact width: 250px max (or 75% on narrow mobile)
  const drawerWidth = Math.min(250, Math.floor(width * 0.75));
  const slideAnim = useRef(new Animated.Value(-drawerWidth)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.spring(slideAnim, {
          toValue: 0,
          tension: 75,
          friction: 9,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 0,
          duration: 150,
          useNativeDriver: true,
        }),
        Animated.timing(slideAnim, {
          toValue: -drawerWidth,
          duration: 170,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible, drawerWidth]);

  const handleSelectPillar = (pillar: NavigationPillar) => {
    onClose();
    if (pillar.subTabs && pillar.subTabs.length > 0) {
      const firstTab = pillar.subTabs[0];
      if (firstTab.params) {
        const queryString = new URLSearchParams(firstTab.params as Record<string, string>).toString();
        router.push(`${firstTab.path}?${queryString}` as any);
      } else {
        router.push(firstTab.path as any);
      }
    }
  };

  const isSellerRole =
    (role as string) === 'SELLER' ||
    (user?.role as string) === 'SELLER' ||
    Boolean((user as any)?.isSeller);

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
    >
      <View style={styles.modalRoot}>
        {/* Semi-transparent Backdrop with Fade */}
        <Animated.View style={[styles.backdrop, { opacity: fadeAnim }]}>
          <Pressable style={styles.backdropPressable} onPress={onClose} />
        </Animated.View>

        {/* Compact Slide-out Left Drawer Panel */}
        <Animated.View
          style={[
            styles.drawerPanel,
            { width: drawerWidth },
            isLight ? styles.drawerPanelLight : isDarkTheme ? styles.drawerPanelDark : styles.drawerPanelNeon,
            { transform: [{ translateX: slideAnim }] },
          ]}
        >
          {/* Drawer Top Header Row - Compact */}
          <View
            style={[
              styles.drawerHeader,
              isLight && styles.drawerHeaderLight,
              isDarkTheme && styles.drawerHeaderDark,
            ]}
          >
            <View style={styles.brandRow}>
              <View
                style={[
                  styles.logoBox,
                  {
                    backgroundColor: isLight ? '#16a34a' : isDarkTheme ? '#38bdf8' : '#00ff87',
                  },
                ]}
              >
                <BrandLogo size={18} useFavicon={true} iconColor={isLight ? '#ffffff' : isDarkTheme ? '#020617' : '#020d06'} />
              </View>
              <View style={styles.brandTextCol}>
                <Text style={[styles.brandTitleText, isLight && { color: '#0f172a' }]}>
                  FarmsKing{' '}
                  <Text
                    style={[
                      styles.brandBadge,
                      isLight && {
                        color: '#16a34a',
                        backgroundColor: 'rgba(22, 163, 74, 0.12)',
                        borderColor: 'rgba(234, 179, 8, 0.4)',
                      },
                      isDarkTheme && {
                        color: '#38bdf8',
                        backgroundColor: 'rgba(56, 189, 248, 0.15)',
                        borderColor: 'rgba(56, 189, 248, 0.4)',
                      },
                    ]}
                  >
                    4D
                  </Text>
                </Text>
                <Text
                  style={[
                    styles.brandSubtitleText,
                    isLight && { color: '#64748b' },
                    isDarkTheme && { color: '#94a3b8' },
                  ]}
                >
                  Command Menu
                </Text>
              </View>
            </View>

            {/* Close Button */}
            <TouchableOpacity
              style={[
                styles.closeButton,
                isLight && { backgroundColor: '#f1f5f9', borderColor: '#e2e8f0' },
              ]}
              onPress={onClose}
              activeOpacity={0.7}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="close" size={16} color={isLight ? '#475569' : '#94a3b8'} />
            </TouchableOpacity>
          </View>

          {/* Hubs Section Title - Compact */}
          <View style={styles.sectionHeadingRow}>
            <Text
              style={[
                styles.sectionHeadingText,
                isLight && { color: '#16a34a' },
                isDarkTheme && { color: '#38bdf8' },
              ]}
            >
              COMMAND HUBS
            </Text>
            <View
              style={[
                styles.hubsCountPill,
                isLight && { backgroundColor: 'rgba(22, 163, 74, 0.1)', borderColor: 'rgba(22, 163, 74, 0.25)' },
                isDarkTheme && { backgroundColor: 'rgba(56, 189, 248, 0.12)', borderColor: 'rgba(56, 189, 248, 0.25)' },
              ]}
            >
              <Text
                style={[
                  styles.hubsCountText,
                  isLight && { color: '#16a34a' },
                  isDarkTheme && { color: '#38bdf8' },
                ]}
              >
                {getPillarsForRole(role).length}
              </Text>
            </View>
          </View>

          {/* Navigation Hubs ScrollView (Compact 6 Main Menu items) */}
          <ScrollView
            style={styles.drawerScroll}
            contentContainerStyle={styles.drawerScrollContent}
            showsVerticalScrollIndicator={false}
          >
            {getPillarsForRole(role).map((pillar) => {
              const isActivePillar = pillar.id === activePillarId;

              return (
                <TouchableOpacity
                  key={pillar.id}
                  style={[
                    styles.pillarWrapper,
                    isLight && {
                      backgroundColor: '#f8fafc',
                      borderColor: 'rgba(22, 163, 74, 0.12)',
                    },
                    isDarkTheme && {
                      backgroundColor: 'rgba(255, 255, 255, 0.03)',
                      borderColor: 'rgba(56, 189, 248, 0.14)',
                    },
                    isActivePillar && (
                      isLight
                        ? {
                            backgroundColor: '#f0fdf4',
                            borderColor: '#16a34a',
                            shadowColor: '#16a34a',
                            shadowOffset: { width: 0, height: 1 },
                            shadowOpacity: 0.12,
                            shadowRadius: 4,
                            elevation: 2,
                          }
                        : isDarkTheme
                        ? {
                            backgroundColor: 'rgba(56, 189, 248, 0.14)',
                            borderColor: '#38bdf8',
                          }
                        : {
                            backgroundColor: 'rgba(0, 255, 135, 0.14)',
                            borderColor: '#00ff87',
                          }
                    ),
                  ]}
                  activeOpacity={0.75}
                  onPress={() => handleSelectPillar(pillar)}
                >
                  <View
                    style={[
                      styles.pillarIconSquircle,
                      { borderColor: `${pillar.color}45` },
                      isActivePillar && { backgroundColor: `${pillar.color}25` },
                      isLight && { backgroundColor: 'rgba(241, 245, 249, 0.95)' },
                    ]}
                  >
                    <Ionicons
                      name={isActivePillar ? pillar.iconFilled : pillar.icon}
                      size={15}
                      color={pillar.color}
                    />
                  </View>

                  <View style={styles.pillarInfoCol}>
                    <Text
                      style={[
                        styles.pillarTitleText,
                        isLight && { color: '#0f172a' },
                        isActivePillar && {
                          color: isLight ? '#16a34a' : isDarkTheme ? '#38bdf8' : '#00ff87',
                          fontFamily: FONT.bold,
                        },
                      ]}
                      numberOfLines={1}
                    >
                      {pillar.title}
                    </Text>
                  </View>

                  <View style={styles.pillarRightCol}>
                    <View
                      style={[
                        styles.badgePill,
                        {
                          borderColor: `${pillar.color}35`,
                          backgroundColor: `${pillar.color}12`,
                        },
                      ]}
                    >
                      <Text style={[styles.badgePillText, { color: pillar.color }]}>
                        {pillar.badge}
                      </Text>
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={13}
                      color={
                        isActivePillar
                          ? isLight
                            ? '#16a34a'
                            : isDarkTheme
                            ? '#38bdf8'
                            : '#00ff87'
                          : isLight
                          ? '#94a3b8'
                          : '#64748b'
                      }
                    />
                  </View>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Drawer Footer: Global Theme Switcher - Compact */}
          <View
            style={[
              styles.drawerFooter,
              isLight && styles.drawerFooterLight,
              isDarkTheme && styles.drawerFooterDark,
            ]}
          >
            {isSellerRole && (
              <TouchableOpacity
                style={[
                  styles.sellerHubBtn,
                  isLight && { backgroundColor: '#f0fdf4', borderColor: 'rgba(22, 163, 74, 0.25)' },
                  isDarkTheme && { backgroundColor: 'rgba(56, 189, 248, 0.1)', borderColor: 'rgba(56, 189, 248, 0.25)' },
                ]}
                onPress={() => {
                  onClose();
                  router.push('/admin/(tabs)/admin-sellers' as any);
                }}
                activeOpacity={0.8}
              >
                <Ionicons name="storefront-outline" size={13} color={isDarkTheme ? '#38bdf8' : '#16a34a'} />
                <Text
                  style={[
                    styles.sellerHubText,
                    isDarkTheme && { color: '#38bdf8' },
                  ]}
                >
                  🏪 Seller Hub
                </Text>
              </TouchableOpacity>
            )}

            {/* Global Theme Selector */}
            <View
              style={[
                styles.themeBox,
                isLight && styles.themeBoxLight,
                isDarkTheme && styles.themeBoxDark,
              ]}
            >
              <TouchableOpacity
                style={[
                  styles.themeBtn,
                  themeMode === 'LIGHT' && styles.themeBtnActiveLight,
                ]}
                onPress={() => setThemeMode('LIGHT')}
                activeOpacity={0.8}
              >
                <Ionicons
                  name={themeMode === 'LIGHT' ? 'sunny' : 'sunny-outline'}
                  size={12}
                  color={themeMode === 'LIGHT' ? '#16a34a' : isLight ? '#64748b' : '#94a3b8'}
                />
                <Text
                  style={[
                    styles.themeBtnText,
                    isLight && { color: '#64748b' },
                    themeMode === 'LIGHT' && styles.themeBtnTextActiveLight,
                  ]}
                >
                  Light
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.themeBtn,
                  themeMode === 'DARK' && styles.themeBtnActiveDark,
                ]}
                onPress={() => setThemeMode('DARK')}
                activeOpacity={0.8}
              >
                <Ionicons
                  name={themeMode === 'DARK' ? 'leaf' : 'leaf-outline'}
                  size={12}
                  color={themeMode === 'DARK' ? '#22c55e' : isLight ? '#64748b' : '#94a3b8'}
                />
                <Text
                  style={[
                    styles.themeBtnText,
                    isLight && { color: '#64748b' },
                    themeMode === 'DARK' && styles.themeBtnTextActiveDark,
                  ]}
                >
                  Dark
                </Text>
              </TouchableOpacity>
            </View>

            {/* 🚪 User Profile & Session Logout */}
            <View
              style={[
                styles.userSessionCard,
                isLight && styles.userSessionCardLight,
                isDarkTheme && styles.userSessionCardDark,
              ]}
            >
              <View style={styles.userSessionInfo}>
                <View
                  style={[
                    styles.userSessionAvatar,
                    isLight && { backgroundColor: 'rgba(22, 163, 74, 0.12)' },
                    isDarkTheme && { backgroundColor: 'rgba(56, 189, 248, 0.15)' },
                  ]}
                >
                  <Text
                    style={[
                      styles.userSessionAvatarText,
                      isLight && { color: '#16a34a' },
                      isDarkTheme && { color: '#38bdf8' },
                    ]}
                  >
                    {(user?.name || user?.mobile || 'Admin').charAt(0).toUpperCase()}
                  </Text>
                </View>
                <View style={styles.userSessionMeta}>
                  <Text style={[styles.userSessionName, isLight && { color: '#0f172a' }]} numberOfLines={1}>
                    {user?.name || 'Administrator'}
                  </Text>
                  <Text
                    style={[
                      styles.userSessionRole,
                      isLight && { color: '#16a34a' },
                      isDarkTheme && { color: '#38bdf8' },
                    ]}
                  >
                    {user?.role === 'SUPER_ADMIN'
                      ? '👑 Super Admin'
                      : user?.role === 'ACCOUNTANT'
                        ? '📊 Accountant (CA)'
                        : '🛡️ Admin'}
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={[
                  styles.drawerLogoutBtn,
                  isLight && styles.drawerLogoutBtnLight,
                  isDarkTheme && styles.drawerLogoutBtnDark,
                ]}
                onPress={() => {
                  onClose();
                  handleLogout();
                }}
                activeOpacity={0.8}
              >
                <Ionicons name="log-out-outline" size={15} color="#ef4444" />
                <Text style={styles.drawerLogoutBtnText}>Sign Out</Text>
              </TouchableOpacity>
            </View>

            {/* Quick Dismiss Link */}
            <TouchableOpacity
              style={styles.closeBottomBtn}
              onPress={onClose}
              activeOpacity={0.7}
            >
              <Text style={[styles.closeBottomText, isLight && { color: '#64748b' }]}>
                ✕ Close
              </Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    flexDirection: 'row',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(6px)' } as any) : {}),
  },
  backdropPressable: {
    flex: 1,
  },
  drawerPanel: {
    height: '100%',
    zIndex: 1000,
    display: 'flex',
    flexDirection: 'column',
    shadowColor: '#000000',
    shadowOffset: { width: 4, height: 0 },
    shadowOpacity: 0.28,
    shadowRadius: 14,
    elevation: 8,
    ...(Platform.OS === 'web'
      ? ({
          height: '100dvh',
          maxHeight: '100dvh',
        } as any)
      : {}),
  },
  drawerPanelLight: {
    backgroundColor: '#ffffff',
    borderRightWidth: 1,
    borderRightColor: 'rgba(22, 163, 74, 0.18)',
  },
  drawerPanelDark: {
    backgroundColor: '#0b1329',
    borderRightWidth: 1,
    borderRightColor: 'rgba(56, 189, 248, 0.22)',
  },
  drawerPanelNeon: {
    backgroundColor: '#020905',
    borderRightWidth: 1,
    borderRightColor: 'rgba(0, 255, 135, 0.22)',
  },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingTop: Platform.OS === 'ios' ? 44 : 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0, 255, 135, 0.12)',
  },
  drawerHeaderLight: {
    borderBottomColor: 'rgba(22, 163, 74, 0.12)',
  },
  drawerHeaderDark: {
    borderBottomColor: 'rgba(56, 189, 248, 0.15)',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  logoBox: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTextCol: {
    flex: 1,
  },
  brandTitleText: {
    fontSize: 13.5,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
    letterSpacing: -0.2,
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
  brandSubtitleText: {
    fontSize: 9,
    fontFamily: FONT.medium,
    color: '#6ee7b7',
    marginTop: 0.5,
  },
  closeButton: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 6,
  },
  sectionHeadingText: {
    fontSize: 8.5,
    fontFamily: FONT.extraBold,
    color: '#00ff87',
    letterSpacing: 1,
  },
  hubsCountPill: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.3)',
    backgroundColor: 'rgba(0, 255, 135, 0.1)',
  },
  hubsCountText: {
    fontSize: 8,
    fontFamily: FONT.bold,
    color: '#00ff87',
  },
  drawerScroll: {
    flex: 1,
  },
  drawerScrollContent: {
    paddingHorizontal: 8,
    paddingBottom: 8,
    gap: 4,
  },
  pillarWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.14)',
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    gap: 7,
  },
  pillarIconSquircle: {
    width: 26,
    height: 26,
    borderRadius: 7,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
  },
  pillarInfoCol: {
    flex: 1,
  },
  pillarTitleText: {
    fontSize: 11.5,
    fontFamily: FONT.semiBold,
    color: '#e2e8f0',
  },
  pillarRightCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  badgePill: {
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  badgePillText: {
    fontSize: 8,
    fontFamily: FONT.bold,
  },
  drawerFooter: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0, 255, 135, 0.12)',
    gap: 6,
  },
  drawerFooterLight: {
    borderTopColor: 'rgba(22, 163, 74, 0.12)',
  },
  drawerFooterDark: {
    borderTopColor: 'rgba(56, 189, 248, 0.15)',
  },
  sellerHubBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: 'rgba(0, 255, 135, 0.1)',
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.25)',
  },
  sellerHubText: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
    color: '#16a34a',
  },
  themeBox: {
    flexDirection: 'row',
    gap: 2,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    padding: 2,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.2)',
  },
  themeBoxLight: {
    backgroundColor: '#f1f5f9',
    borderColor: 'rgba(22, 163, 74, 0.2)',
  },
  themeBoxDark: {
    backgroundColor: 'rgba(2, 6, 23, 0.75)',
    borderColor: 'rgba(56, 189, 248, 0.25)',
  },
  themeBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 3,
    paddingVertical: 4,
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
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 2,
  },
  themeBtnActiveDark: {
    backgroundColor: 'rgba(0, 255, 135, 0.22)',
    borderWidth: 1,
    borderColor: '#00ff87',
    shadowColor: '#00ff87',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 2,
  },
  themeBtnText: {
    fontSize: 9.5,
    fontFamily: FONT.bold,
    color: '#94a3b8',
  },
  themeBtnTextActiveLight: {
    color: '#16a34a',
    fontFamily: FONT.extraBold,
  },
  themeBtnTextActiveDark: {
    color: '#00ff87',
    fontFamily: FONT.extraBold,
  },
  closeBottomBtn: {
    alignItems: 'center',
    paddingVertical: 2,
  },
  userSessionCard: {
    marginTop: 8,
    marginBottom: 6,
    padding: 8,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.15)',
    gap: 8,
  },
  userSessionCardLight: {
    backgroundColor: '#ffffff',
    borderColor: '#e2e8f0',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  userSessionCardDark: {
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderColor: 'rgba(56, 189, 248, 0.18)',
  },
  userSessionInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  userSessionAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0, 255, 135, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  userSessionAvatarText: {
    fontSize: 12,
    fontFamily: FONT.extraBold,
    color: '#00ff87',
  },
  userSessionMeta: {
    flex: 1,
    minWidth: 0,
  },
  userSessionName: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  userSessionRole: {
    fontSize: 9.5,
    fontFamily: FONT.semiBold,
    color: '#00ff87',
  },
  drawerLogoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
  },
  drawerLogoutBtnLight: {
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
  },
  drawerLogoutBtnDark: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderColor: 'rgba(239, 68, 68, 0.4)',
  },
  drawerLogoutBtnText: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#ef4444',
  },
  closeBottomText: {
    fontSize: 10,
    fontFamily: FONT.medium,
    color: '#94a3b8',
  },
});
