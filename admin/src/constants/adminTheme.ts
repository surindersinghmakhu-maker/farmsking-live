import { useExecutiveTheme } from '@/src/store/theme-context';

/**
 * Unified design tokens for the FarmsKing Admin Portal (`admin.farmsking.in`).
 * Connects directly to `useExecutiveTheme()` so Light Mode (Premium White) and
 * Dark Mode (deep obsidian `#090e17` / `#0f172a`) share one consistent emerald/slate
 * palette, 8px spacing grid, radii, and minimum 44px touch targets.
 */
export const ADMIN_SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const ADMIN_RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
} as const;

export const ADMIN_TOUCH = {
  minHeight: 44,
  iconBtn: 36,
} as const;

export interface AdminThemeTokens {
  isLight: boolean;
  isDark: boolean;
  bg: string;
  surface: string;
  cardBg: string;
  cardBorder: string;
  innerBg: string;
  text: string;
  textMuted: string;
  primary: string;
  primaryStrong: string;
  primarySoft: string;
  danger: string;
  dangerSoft: string;
  warning: string;
  warningSoft: string;
  headerGradient: [string, string];
  headerText: string;
  headerSubText: string;
  headerBorder: string;
}

export function useAdminTheme(): AdminThemeTokens {
  const { isLight } = useExecutiveTheme();
  const isDark = !isLight;

  if (isLight) {
    return {
      isLight: true,
      isDark: false,
      bg: '#f8fafc',
      surface: '#ffffff',
      cardBg: '#ffffff',
      cardBorder: '#e2e8f0',
      innerBg: '#f1f5f9',
      text: '#0f172a',
      textMuted: '#64748b',
      primary: '#15803d',
      primaryStrong: '#166534',
      primarySoft: '#ecfdf5',
      danger: '#dc2626',
      dangerSoft: '#fef2f2',
      warning: '#d97706',
      warningSoft: '#fffbeb',
      headerGradient: ['#0f172a', '#15803d'],
      headerText: '#ffffff',
      headerSubText: 'rgba(255,255,255,0.85)',
      headerBorder: '#e2e8f0',
    };
  }

  return {
    isLight: false,
    isDark: true,
    bg: '#090e17',
    surface: '#0f172a',
    cardBg: '#0f172a',
    cardBorder: 'rgba(148, 163, 184, 0.18)',
    innerBg: '#1e293b',
    text: '#f8fafc',
    textMuted: '#94a3b8',
    primary: '#10b981',
    primaryStrong: '#059669',
    primarySoft: 'rgba(16, 185, 129, 0.14)',
    danger: '#f87171',
    dangerSoft: 'rgba(239, 68, 68, 0.16)',
    warning: '#fbbf24',
    warningSoft: 'rgba(245, 158, 11, 0.16)',
    headerGradient: ['#090e17', '#064e3b'],
    headerText: '#f8fafc',
    headerSubText: 'rgba(226, 232, 240, 0.80)',
    headerBorder: 'rgba(148, 163, 184, 0.18)',
  };
}
