import React, { useState } from 'react';
import { ActivityIndicator, Alert, View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from '@/src/utils/haptics';
import { RoleThemes, UserRole } from '../../constants/Colors';
import { FONT, RADIUS, SPACING, premiumShadow } from '../../constants/theme';
import { useRole } from '../store/role-context';
import { useAuth } from '../store/auth-context';
import { useBecomeFarmer, useBecomeGardener } from '../hooks/useBecomeRole';

import { BecomeFarmerModal } from './BecomeFarmerModal';
import { BecomeGardenerModal } from './BecomeGardenerModal';
import { PartnerSignupModal } from './PartnerSignupModal';
import { getPartnerApplySessionApi } from '../api/auth.api';
import { useExecutiveTheme } from '../store/theme-context';

const ROLE_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  CUSTOMER: 'cart',
  FARMER: 'leaf',
  GARDENER: 'flower',
  ADVISOR: 'medkit',
  FARM_ADVISOR: 'medkit',
  GARDEN_ADVISOR: 'flower-outline',
  AGENT: 'briefcase',
  SELLER: 'storefront',
  TRADER: 'swap-horizontal',
  ADMIN: 'shield-checkmark',
  SUPER_ADMIN: 'shield-half',
  MANAGER: 'options',
  OPERATOR: 'print',
  SUPERVISOR: 'shield',
  LABOUR: 'body',
  TECHNICAL_TRAINER: 'school',
};

const PARTNER_PORTAL_UI_ROLES: UserRole[] = ['AGENT', 'ADVISOR', 'FARM_ADVISOR', 'GARDEN_ADVISOR'];

const tap = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};

/**
 * Shows the dashboard-switch dropdown when this account holds more than one active workspace role
 * (e.g. Farmer + Agent, Farmer + Agent + Seller, Advisor + Agent).
 * For single-role Farm Staff (Supervisor / Labour), no switcher is shown.
 * For Customer-only accounts, offers "Become a Farmer" / "Become a Gardener".
 */
type ExtraRow = { key: string; label: string; icon: keyof typeof Ionicons.glyphMap; onPress: () => void };

export function SwitchDashboardSection({
  extraRows,
  allowAddPartnerRole,
}: {
  extraRows?: ExtraRow[];
  allowAddPartnerRole?: boolean;
} = {}) {
  const router = useRouter();
  const { role, setRole, assignedRoles, allAssignedRoles } = useRole();
  const { user, updateUser, setLoginPortal, loginPortal } = useAuth();
  const { colors, isLight, cardBg, cardBorder, textColor, subTextColor, innerBg } = useExecutiveTheme();
  const becomeFarmer = useBecomeFarmer();
  const becomeGardener = useBecomeGardener();
  const [pending, setPending] = useState<'FARMER' | 'GARDENER' | null>(null);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isFarmerModalOpen, setIsFarmerModalOpen] = useState(false);
  const [isGardenerModalOpen, setIsGardenerModalOpen] = useState(false);
  const [isPartnerSignupOpen, setIsPartnerSignupOpen] = useState(false);
  const [partnerSession, setPartnerSession] = useState<{
    mobile: string;
    partnerUploadToken: string;
    existingUserSummary: any;
    existingApplication: any;
  } | null>(null);
  const [loadingPartnerSession, setLoadingPartnerSession] = useState(false);

  // Only show "+ Add Another Partner Role" in Partner login, never in Client login
  const isPartnerLogin =
    allowAddPartnerRole !== undefined
      ? Boolean(allowAddPartnerRole)
      : loginPortal === 'PARTNER';

  const isFarmStaff = assignedRoles.some((r) => r === 'SUPERVISOR' || r === 'LABOUR');
  if (isFarmStaff) {
    return null;
  }

  const effectiveRoles = allAssignedRoles?.length ? allAssignedRoles : assignedRoles;
  const hasSellerRole = effectiveRoles.includes('SELLER');
  const isCustomerOnly = !effectiveRoles.some((r) => r !== 'CUSTOMER') && !hasSellerRole;

  const handleFarmerSuccess = async (updatedUser: any) => {
    setIsFarmerModalOpen(false);
    await updateUser(updatedUser);
    await setLoginPortal('CLIENT');
    setRole('FARMER');
  };

  const handleGardenerSuccess = async (updatedUser: any) => {
    setIsGardenerModalOpen(false);
    await updateUser(updatedUser);
    await setLoginPortal('CLIENT');
    setRole('GARDENER');
  };

  const grantRole = async (target: 'FARMER' | 'GARDENER') => {
    tap();
    if (target === 'FARMER') {
      setIsFarmerModalOpen(true);
      return;
    }
    if (target === 'GARDENER') {
      setIsGardenerModalOpen(true);
      return;
    }
  };

  const handleOpenAddRole = async () => {
    tap();
    setLoadingPartnerSession(true);
    try {
      const res = await getPartnerApplySessionApi();
      setPartnerSession(res);
      setIsPartnerSignupOpen(true);
    } catch {
      setPartnerSession({
        mobile: user?.mobile || '',
        partnerUploadToken: '',
        existingUserSummary: (user as any) || null,
        existingApplication: null,
      });
      setIsPartnerSignupOpen(true);
    } finally {
      setLoadingPartnerSession(false);
    }
  };

  if (isCustomerOnly) {
    return (
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Grow With FarmsKing</Text>
        <View style={[styles.card, premiumShadow('#0f172a', 'sm')]}>
          <TouchableOpacity
            style={[styles.row, styles.rowDivider]}
            activeOpacity={0.7}
            disabled={pending !== null}
            onPress={() => grantRole('FARMER')}
          >
            <View style={[styles.iconBg, { backgroundColor: RoleThemes.FARMER.primaryLight }]}>
              <Ionicons name="leaf" size={17} color={RoleThemes.FARMER.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowLabel}>Become a Farmer</Text>
              <Text style={styles.rowSub}>Track your farm, crops, and accounts</Text>
            </View>
            {pending === 'FARMER' ? <ActivityIndicator color={RoleThemes.FARMER.primary} size="small" /> : <Ionicons name="chevron-forward" size={18} color="#cbd5e1" />}
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.row, styles.rowDivider]}
            activeOpacity={0.7}
            disabled={pending !== null}
            onPress={() => grantRole('GARDENER')}
          >
            <View style={[styles.iconBg, { backgroundColor: RoleThemes.GARDENER.primaryLight }]}>
              <Ionicons name="flower" size={17} color={RoleThemes.GARDENER.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowLabel}>Become a Gardener</Text>
              <Text style={styles.rowSub}>Manage your home garden and plants</Text>
            </View>
            {pending === 'GARDENER' ? <ActivityIndicator color={RoleThemes.GARDENER.primary} size="small" /> : <Ionicons name="chevron-forward" size={18} color="#cbd5e1" />}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.row}
            activeOpacity={0.7}
            disabled={loadingPartnerSession}
            onPress={handleOpenAddRole}
          >
            <View style={[styles.iconBg, { backgroundColor: 'rgba(0, 255, 135, 0.14)' }]}>
              {loadingPartnerSession ? (
                <ActivityIndicator color="#00ff87" size="small" />
              ) : (
                <Ionicons name="briefcase" size={17} color="#00ff87" />
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowLabel}>Apply as Brand Promoter</Text>
              <Text style={styles.rowSub}>Join as Nursery Owner, Doctor, Seller or Brand Promoter</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#cbd5e1" />
          </TouchableOpacity>
        </View>

        <BecomeFarmerModal
          visible={isFarmerModalOpen}
          onClose={() => setIsFarmerModalOpen(false)}
          onSuccess={handleFarmerSuccess}
        />
        <BecomeGardenerModal
          visible={isGardenerModalOpen}
          onClose={() => setIsGardenerModalOpen(false)}
          onSuccess={handleGardenerSuccess}
        />
        <PartnerSignupModal
          visible={isPartnerSignupOpen}
          onClose={() => setIsPartnerSignupOpen(false)}
          initialMobile={partnerSession?.mobile || user?.mobile || ''}
          initialPartnerUploadToken={partnerSession?.partnerUploadToken || null}
          initialExistingUserSummary={partnerSession?.existingUserSummary || (user as any) || null}
          initialExistingApplication={partnerSession?.existingApplication || null}
        />
      </View>
    );
  }

  const switchableRoles = effectiveRoles.filter((r) => r !== 'CUSTOMER' && r !== 'SELLER');
  const totalOptionsCount = switchableRoles.length + (hasSellerRole ? 1 : 0) + (extraRows?.length ?? 0);
  const activeTheme = RoleThemes[role] || RoleThemes.FARM_ADVISOR || RoleThemes.FARMER;

  const handleSelectDashboard = async (nextRole: UserRole) => {
    tap();
    setIsDropdownOpen(false);
    if (nextRole === 'SELLER') {
      await setLoginPortal('PARTNER');
      router.push('/seller-dashboard' as any);
      return;
    }
    const isNextPartner = PARTNER_PORTAL_UI_ROLES.includes(nextRole);
    await setLoginPortal(isNextPartner ? 'PARTNER' : 'CLIENT');
    setRole(nextRole);
    if (isNextPartner) {
      router.replace('/(partner)/(tabs)' as any);
    } else if (nextRole === 'ADMIN' || nextRole === 'SUPER_ADMIN') {
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.open('https://admin.farmsking.in', '_blank');
      } else {
        Alert.alert('Admin Web Portal', 'Administrative controls are available on the secure web console at https://admin.farmsking.in.');
      }
    } else {
      router.replace('/(user)/(tabs)' as any);
    }
  };

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>
        {totalOptionsCount > 1 ? 'SWITCH DASHBOARD & ROLES' : 'ACTIVE WORKSPACE & ROLES'}
      </Text>

      {/* Dropdown Trigger Button */}
      {totalOptionsCount > 1 ? (
        <TouchableOpacity
          style={[styles.dropdownTrigger, { borderColor: activeTheme.primary }]}
          activeOpacity={0.85}
          onPress={() => {
            tap();
            setIsDropdownOpen(!isDropdownOpen);
          }}
        >
          <View style={[styles.iconBg, { backgroundColor: activeTheme.primaryLight }]}>
            <Ionicons name={ROLE_ICONS[role] || 'leaf'} size={17} color={activeTheme.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowLabel}>{activeTheme.name}</Text>
            <Text style={[styles.activeTagText, { color: activeTheme.primary }]}>Active Workspace · Tap to switch</Text>
          </View>
          <Ionicons name={isDropdownOpen ? 'chevron-up' : 'chevron-down'} size={18} color="#64748b" />
        </TouchableOpacity>
      ) : (
        <View style={[styles.dropdownTrigger, { borderColor: activeTheme.primary, backgroundColor: isLight ? '#ffffff' : '#04160c' }]}>
          <View style={[styles.iconBg, { backgroundColor: activeTheme.primaryLight }]}>
            <Ionicons name={ROLE_ICONS[role] || 'leaf'} size={17} color={activeTheme.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.rowLabel, { color: isLight ? '#0f172a' : '#ffffff' }]}>{activeTheme.name}</Text>
            <Text style={[styles.activeTagText, { color: activeTheme.primary }]}>Active Role: {activeTheme.name}</Text>
          </View>
          <View style={styles.activeBadge}>
            <Text style={styles.activeBadgeText}>Active</Text>
          </View>
        </View>
      )}

      {/* Dropdown Options List */}
      {isDropdownOpen ? (
        <View style={styles.dropdownMenu}>
          {switchableRoles.map((r) => {
            const theme = RoleThemes[r] || RoleThemes.FARM_ADVISOR || RoleThemes.FARMER;
            const isActive = r === role;
            return (
              <TouchableOpacity
                key={r}
                style={[
                  styles.dropdownMenuItem,
                  isActive && { backgroundColor: theme.primaryLight ?? '#f0fdf4' },
                ]}
                onPress={() => handleSelectDashboard(r)}
              >
                <View style={[styles.iconBg, { backgroundColor: theme.primaryLight }]}>
                  <Ionicons name={ROLE_ICONS[r] || 'grid'} size={16} color={theme.primary} />
                </View>
                <Text style={[styles.rowLabel, isActive && { color: theme.primary, fontFamily: FONT.bold }]}>
                  {theme.name}
                </Text>
                {isActive ? (
                  <View style={styles.activeBadge}>
                    <Text style={styles.activeBadgeText}>Active</Text>
                  </View>
                ) : (
                  <Ionicons name="checkmark-circle-outline" size={16} color="#cbd5e1" />
                )}
              </TouchableOpacity>
            );
          })}
          {hasSellerRole ? (
            <TouchableOpacity
              style={styles.dropdownMenuItem}
              onPress={() => handleSelectDashboard('SELLER')}
            >
              <View style={[styles.iconBg, { backgroundColor: RoleThemes.SELLER.primaryLight }]}>
                <Ionicons name="storefront" size={16} color={RoleThemes.SELLER.primary} />
              </View>
              <Text style={styles.rowLabel}>Seller Store & Orders</Text>
              <Ionicons name="open-outline" size={16} color={RoleThemes.SELLER.primary} />
            </TouchableOpacity>
          ) : null}
          {(extraRows ?? []).map((item) => (
            <TouchableOpacity
              key={item.key}
              style={styles.dropdownMenuItem}
              onPress={() => {
                tap();
                setIsDropdownOpen(false);
                item.onPress();
              }}
            >
              <View style={[styles.iconBg, { backgroundColor: activeTheme.primaryLight }]}>
                <Ionicons name={item.icon} size={16} color={activeTheme.primary} />
              </View>
              <Text style={styles.rowLabel}>{item.label}</Text>
              <Ionicons name="chevron-forward" size={16} color="#cbd5e1" />
            </TouchableOpacity>
          ))}
        </View>
      ) : null}

      {/* + Add Another Role Card — Strictly visible ONLY in Partner login, never in Client login */}
      {isPartnerLogin ? (
        <TouchableOpacity
          style={[
            styles.addRoleCard,
            {
              backgroundColor: isLight ? '#ffffff' : '#04160c',
              borderColor: isLight ? '#cbd5e1' : 'rgba(0, 255, 135, 0.28)',
            },
            premiumShadow(isLight ? '#000000' : '#00ff87', 'sm'),
          ]}
          activeOpacity={0.85}
          disabled={loadingPartnerSession}
          onPress={handleOpenAddRole}
        >
          <View style={[styles.iconBg, { backgroundColor: isLight ? '#dcfce7' : 'rgba(0, 255, 135, 0.14)' }]}>
            {loadingPartnerSession ? (
              <ActivityIndicator size="small" color="#16a34a" />
            ) : (
              <Ionicons name="add-circle" size={20} color="#16a34a" />
            )}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.rowLabel, { color: isLight ? '#0f172a' : '#ffffff' }]}>
              + Add Another Partner Role
            </Text>
            <Text style={[styles.rowSub, { color: isLight ? '#64748b' : '#94a3b8' }]}>
              Expand your profile: Seller, Crop Doctor, Nursery, or Brand Promoter with 1-click KYC reuse
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={isLight ? '#94a3b8' : '#64748b'} />
        </TouchableOpacity>
      ) : null}

      <PartnerSignupModal
        visible={isPartnerSignupOpen}
        onClose={() => setIsPartnerSignupOpen(false)}
        initialMobile={partnerSession?.mobile || user?.mobile || ''}
        initialPartnerUploadToken={partnerSession?.partnerUploadToken || null}
        initialExistingUserSummary={partnerSession?.existingUserSummary || (user as any) || null}
        initialExistingApplication={partnerSession?.existingApplication || null}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: SPACING.lg },
  sectionTitle: { fontSize: 12.5, fontFamily: FONT.bold, color: '#94a3b8', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.3 },
  userRolesText: { fontSize: 13.5, fontFamily: FONT.bold, color: '#ffffff', marginTop: -4, marginBottom: 8 },
  userRolesBracket: { fontSize: 12, fontFamily: FONT.medium, color: '#94a3b8' },
  dropdownTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: SPACING.md,
    backgroundColor: '#04160c',
    borderRadius: RADIUS.lg,
    borderWidth: 1.2,
    borderColor: 'rgba(0, 255, 135, 0.35)',
    ...premiumShadow('#00ff87', 'sm'),
  },
  activeTagText: {
    fontSize: 11,
    fontFamily: FONT.bold,
    marginTop: 1,
  },
  dropdownMenu: {
    backgroundColor: '#04160c',
    borderRadius: RADIUS.lg,
    marginTop: 6,
    overflow: 'hidden',
    borderWidth: 1.2,
    borderColor: 'rgba(0, 255, 135, 0.25)',
    ...premiumShadow('#00ff87', 'lg'),
  },
  dropdownMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.06)',
  },
  card: {
    backgroundColor: '#04160c',
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
    borderWidth: 1.2,
    borderColor: 'rgba(0, 255, 135, 0.20)',
    ...premiumShadow('#00ff87', 'sm'),
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, paddingHorizontal: SPACING.md },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: 'rgba(255, 255, 255, 0.06)' },
  iconBg: { width: 34, height: 34, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center' },
  rowLabel: { flex: 1, fontSize: 14, fontFamily: FONT.semiBold, color: '#ffffff' },
  rowSub: { fontSize: 11.5, fontFamily: FONT.medium, color: '#94a3b8', marginTop: 1 },
  activeBadge: { backgroundColor: 'rgba(0, 255, 135, 0.15)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.pill },
  activeBadgeText: { fontSize: 10.5, fontFamily: FONT.bold, color: '#00ff87' },
  addRoleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1.2,
    marginTop: 8,
  },
});
