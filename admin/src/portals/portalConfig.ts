import { UserRole } from '@/constants/Colors';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export type PortalId = 'ADMIN_HQ' | 'STAFF';

export interface PortalTheme {
  name: string;
  tagline: string;
  badge: string;
  urlPrefix: string;
  primaryColor: string;
  accentColor: string;
  bgGradient: [string, string];
  sidebarBg: string;
  icon: string;
  allowedRoles: string[];
}

export const PORTALS: Record<PortalId, PortalTheme> = {
  ADMIN_HQ: {
    name: 'FarmsKing Command',
    tagline: 'Master Executive Control Center',
    badge: 'HQ',
    urlPrefix: '/admin/(tabs)',
    primaryColor: '#10b981',
    accentColor: '#34d399',
    bgGradient: ['#040f1c', '#061a30'],
    sidebarBg: '#040f1c',
    icon: 'shield-checkmark',
    allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'OPERATOR', 'TECHNICAL_TRAINER', 'ACCOUNTANT'],
  },
  STAFF: {
    name: 'Operations Desk',
    tagline: 'Command. Coordinate. Deliver.',
    badge: 'OPERATIONS',
    urlPrefix: '/staff/(tabs)',
    primaryColor: '#6366f1',
    accentColor: '#a78bfa',
    bgGradient: ['#0c0a21', '#141038'],
    sidebarBg: '#0c0a21',
    icon: 'people',
    allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'OPERATOR', 'TECHNICAL_TRAINER', 'ACCOUNTANT'],
  },
};

const LAST_PORTAL_STORAGE_KEY = 'farmsking_active_portal_v2';

/**
 * Determine default portal URL for a given role
 */
export function getPortalForRole(role?: string | null): PortalId {
  if (!role) return 'ADMIN_HQ';
  const r = role.toUpperCase();

  if (['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'OPERATOR', 'TECHNICAL_TRAINER', 'ACCOUNTANT'].includes(r)) {
    return 'ADMIN_HQ';
  }
  return 'STAFF';
}

/**
 * Save user's active portal preference
 */
export async function saveActivePortal(portalId: PortalId): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(LAST_PORTAL_STORAGE_KEY, portalId);
      }
    } else {
      await SecureStore.setItemAsync(LAST_PORTAL_STORAGE_KEY, portalId);
    }
  } catch (err) {
    console.warn('Failed to save active portal preference:', err);
  }
}

/**
 * Get user's saved portal preference
 */
export async function getSavedPortal(): Promise<PortalId | null> {
  try {
    let val: string | null = null;
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.localStorage) {
        val = window.localStorage.getItem(LAST_PORTAL_STORAGE_KEY);
      }
    } else {
      val = await SecureStore.getItemAsync(LAST_PORTAL_STORAGE_KEY);
    }
    if (val && Object.keys(PORTALS).includes(val)) {
      return val as PortalId;
    }
  } catch (err) {
    console.warn('Failed to read saved portal:', err);
  }
  return null;
}

/**
 * Verify if role is permitted in a portal
 */
export function isRoleAllowedInPortal(role: string | undefined | null, portalId: PortalId): boolean {
  if (!role) return false;
  const r = role.toUpperCase();
  if (['SUPER_ADMIN', 'ADMIN'].includes(r)) return true;
  return PORTALS[portalId]?.allowedRoles.includes(r) ?? false;
}
