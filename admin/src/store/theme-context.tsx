import React, { createContext, useContext, useState, useEffect, useMemo, ReactNode } from 'react';
import { Ionicons } from '@expo/vector-icons';
import * as AppStorage from '@/src/lib/storage';

export type AdminThemeMode = 'LIGHT' | 'DARK';

export type ExecutiveTheme =
  | 'LIGHT'
  | 'DARK'
  | 'MEDIUM'
  | 'EMERALD'
  | 'GOLD'
  | 'SAPPHIRE'
  | 'AMETHYST'
  | 'RUBY'
  | 'OCEAN'
  | 'PLATINUM'
  | 'PREMIUM_WHITE'
  | 'SOFT_NATURE'
  | 'WARM_PROFESSIONAL'
  | 'DEEP_FOREST'
  | 'MIDNIGHT_PROFESSIONAL'
  | 'DARK_GRAPHITE';

export interface ThemeConfig {
  name: string;
  icon: keyof typeof Ionicons.glyphMap;
  bg: string;
  cardBg: string;
  cardBorder: string;
  text: string;
  textMuted: string;
  primary: string;
  primaryLight: string;
  accent: string;
  headerBg: string;
  headerGradient: [string, string, string];
  shadowColor: string;
  tabBarBg: string;
  tabBarBorder: string;
  tabBarActive: string;
  tabBarInactive: string;
  btnBg: string;
  btnText: string;
  btnIconColor: string;
  titleColor: string;
  subColor: string;
  accentColor: string;
  borderColor: string;
  isDark: boolean;
  statusBarStyle: 'light' | 'dark';
}

/** Flagship 4D Dark Theme: Vivid Parrot Green (#22c55e) & Radiant Shaded Gold (#fbbf24) on deep cyber obsidian (#030f14) */
const DARK_PARROT_GOLD_THEME: ThemeConfig = {
  name: '4D Parrot & Shaded Gold Dark (ਸ਼ਾਹੀ ਪੈਰਟ ਤੇ ਸੁਨਹਿਰੀ)',
  icon: 'leaf',
  bg: '#030f14', // Deep obsidian emerald-forest cyber backdrop
  cardBg: 'rgba(6, 26, 30, 0.82)', // Shaded Parrot glassmorphism card
  cardBorder: 'rgba(34, 197, 94, 0.30)', // Parrot Green edge
  text: '#ffffff',
  textMuted: '#94a3b8',
  primary: '#22c55e', // Vibrant Parrot Green
  primaryLight: 'rgba(34, 197, 94, 0.18)',
  accent: '#fbbf24', // Shimmering Radiant Gold
  headerBg: '#030f14',
  headerGradient: ['#031018', '#052622', '#083828'], // Shaded cyber duo-tone parrot emerald
  shadowColor: '#22c55e', // Parrot Green luminous shadow
  tabBarBg: '#030f14',
  tabBarBorder: 'rgba(34, 197, 94, 0.25)',
  tabBarActive: '#22c55e', // Parrot Green active
  tabBarInactive: '#94a3b8',
  btnBg: '#22c55e', // Parrot Green primary button
  btnText: '#020d06', // Contrast text on parrot green
  btnIconColor: '#ffffff',
  titleColor: '#ffffff',
  subColor: '#cbd5e1',
  accentColor: '#fbbf24', // Radiant Gold highlight
  borderColor: 'rgba(251, 191, 36, 0.38)', // Shaded Gold rim border
  isDark: true,
  statusBarStyle: 'light',
};

/** Flagship 4D Light Theme: Pristine Porcelain White (#fbfdfa) with Green & Gold Accents - DEFAULT */
const LIGHT_GOLDEN_GREEN_THEME: ThemeConfig = {
  name: '4D Futuristic Light (ਲਾਈਟ ਗੋਲਡਨ ਗ੍ਰੀਨ)',
  icon: 'sunny',
  bg: '#fbfdfa',
  cardBg: '#ffffff',
  cardBorder: 'rgba(22, 163, 74, 0.20)',
  text: '#0f172a',
  textMuted: '#475569',
  primary: '#16a34a',
  primaryLight: '#f0fdf4',
  accent: '#f59e0b',
  headerBg: '#ffffff',
  headerGradient: ['#ffffff', '#f0fdf4', '#fefce8'],
  shadowColor: '#16a34a',
  tabBarBg: '#ffffff',
  tabBarBorder: 'rgba(22, 163, 74, 0.18)',
  tabBarActive: '#16a34a',
  tabBarInactive: '#64748b',
  btnBg: '#16a34a',
  btnText: '#ffffff',
  btnIconColor: '#ffffff',
  titleColor: '#0f172a',
  subColor: '#475569',
  accentColor: '#f59e0b',
  borderColor: 'rgba(234, 179, 8, 0.35)',
  isDark: false,
  statusBarStyle: 'dark',
};

export const EXECUTIVE_THEME_CONFIG: Record<ExecutiveTheme, ThemeConfig> = {
  LIGHT: LIGHT_GOLDEN_GREEN_THEME,
  DARK: DARK_PARROT_GOLD_THEME,
  MEDIUM: DARK_PARROT_GOLD_THEME,
  EMERALD: DARK_PARROT_GOLD_THEME,
  GOLD: {
    name: 'Golden Royal',
    icon: 'sparkles',
    bg: '#fffbeb',
    cardBg: '#ffffff',
    cardBorder: '#fde68a',
    text: '#1c1917',
    textMuted: '#78350f',
    primary: '#d97706',
    primaryLight: '#fef3c7',
    accent: '#f59e0b',
    headerBg: '#b45309',
    headerGradient: ['#b45309', '#d97706', '#f59e0b'],
    shadowColor: '#d97706',
    tabBarBg: '#ffffff',
    tabBarBorder: '#fde68a',
    tabBarActive: '#d97706',
    tabBarInactive: '#a16207',
    btnBg: '#ffffff',
    btnText: '#78350f',
    btnIconColor: '#d97706',
    titleColor: '#ffffff',
    subColor: 'rgba(255, 255, 255, 0.95)',
    accentColor: '#f59e0b',
    borderColor: '#fcd34d',
    isDark: false,
    statusBarStyle: 'dark',
  },
  SAPPHIRE: {
    name: 'Executive Sapphire',
    icon: 'briefcase',
    bg: '#f0f9ff',
    cardBg: '#ffffff',
    cardBorder: '#bae6fd',
    text: '#0f172a',
    textMuted: '#334155',
    primary: '#2563eb',
    primaryLight: '#e0f2fe',
    accent: '#3b82f6',
    headerBg: '#1e40af',
    headerGradient: ['#1e40af', '#2563eb', '#3b82f6'],
    shadowColor: '#2563eb',
    tabBarBg: '#ffffff',
    tabBarBorder: '#bae6fd',
    tabBarActive: '#2563eb',
    tabBarInactive: '#64748b',
    btnBg: '#ffffff',
    btnText: '#1e40af',
    btnIconColor: '#2563eb',
    titleColor: '#ffffff',
    subColor: 'rgba(255, 255, 255, 0.95)',
    accentColor: '#3b82f6',
    borderColor: '#7dd3fc',
    isDark: false,
    statusBarStyle: 'dark',
  },
  AMETHYST: {
    name: 'Velvet Amethyst',
    icon: 'diamond',
    bg: '#faf5ff',
    cardBg: '#ffffff',
    cardBorder: '#e9d5ff',
    text: '#1e1b4b',
    textMuted: '#581c87',
    primary: '#9333ea',
    primaryLight: '#f3e8ff',
    accent: '#a855f7',
    headerBg: '#6b21a8',
    headerGradient: ['#6b21a8', '#7e22ce', '#9333ea'],
    shadowColor: '#7e22ce',
    tabBarBg: '#ffffff',
    tabBarBorder: '#e9d5ff',
    tabBarActive: '#9333ea',
    tabBarInactive: '#a855f7',
    btnBg: '#ffffff',
    btnText: '#581c87',
    btnIconColor: '#9333ea',
    titleColor: '#ffffff',
    subColor: 'rgba(255, 255, 255, 0.95)',
    accentColor: '#a855f7',
    borderColor: '#c084fc',
    isDark: false,
    statusBarStyle: 'dark',
  },
  RUBY: {
    name: 'Imperial Ruby',
    icon: 'flame',
    bg: '#fff1f2',
    cardBg: '#ffffff',
    cardBorder: '#fecdd3',
    text: '#0f172a',
    textMuted: '#881337',
    primary: '#e11d48',
    primaryLight: '#ffe4e6',
    accent: '#f43f5e',
    headerBg: '#be123c',
    headerGradient: ['#be123c', '#e11d48', '#f43f5e'],
    shadowColor: '#e11d48',
    tabBarBg: '#ffffff',
    tabBarBorder: '#fecdd3',
    tabBarActive: '#e11d48',
    tabBarInactive: '#9f1239',
    btnBg: '#ffffff',
    btnText: '#881337',
    btnIconColor: '#e11d48',
    titleColor: '#ffffff',
    subColor: 'rgba(255, 255, 255, 0.95)',
    accentColor: '#f43f5e',
    borderColor: '#fda4af',
    isDark: false,
    statusBarStyle: 'dark',
  },
  OCEAN: {
    name: 'Deep Ocean Teal',
    icon: 'water',
    bg: '#f0fdfa',
    cardBg: '#ffffff',
    cardBorder: '#99f6e4',
    text: '#0f172a',
    textMuted: '#115e59',
    primary: '#0d9488',
    primaryLight: '#ccfbf1',
    accent: '#14b8a6',
    headerBg: '#0f766e',
    headerGradient: ['#0f766e', '#0d9488', '#14b8a6'],
    shadowColor: '#0d9488',
    tabBarBg: '#ffffff',
    tabBarBorder: '#99f6e4',
    tabBarActive: '#0d9488',
    tabBarInactive: '#0f766e',
    btnBg: '#ffffff',
    btnText: '#115e59',
    btnIconColor: '#0d9488',
    titleColor: '#ffffff',
    subColor: 'rgba(255, 255, 255, 0.95)',
    accentColor: '#14b8a6',
    borderColor: '#5eead4',
    isDark: false,
    statusBarStyle: 'dark',
  },
  PLATINUM: {
    name: 'Executive Platinum',
    icon: 'shield',
    bg: '#f8fafc',
    cardBg: '#ffffff',
    cardBorder: '#e2e8f0',
    text: '#0f172a',
    textMuted: '#334155',
    primary: '#475569',
    primaryLight: '#f1f5f9',
    accent: '#64748b',
    headerBg: '#334155',
    headerGradient: ['#334155', '#475569', '#64748b'],
    shadowColor: '#475569',
    tabBarBg: '#ffffff',
    tabBarBorder: '#e2e8f0',
    tabBarActive: '#334155',
    tabBarInactive: '#94a3b8',
    btnBg: '#ffffff',
    btnText: '#0f172a',
    btnIconColor: '#475569',
    titleColor: '#ffffff',
    subColor: 'rgba(255, 255, 255, 0.95)',
    accentColor: '#64748b',
    borderColor: '#cbd5e1',
    isDark: false,
    statusBarStyle: 'dark',
  },
  PREMIUM_WHITE: {
    name: 'Premium White',
    icon: 'partly-sunny',
    bg: '#F7F9F7',
    cardBg: '#FFFFFF',
    cardBorder: '#DCE3DC',
    text: '#1F2933',
    textMuted: '#52606D',
    primary: '#176B37',
    primaryLight: '#E8F3EC',
    accent: '#4F9A6A',
    headerBg: '#FFFFFF',
    headerGradient: ['#FFFFFF', '#F7F9F7', '#EDF4EE'],
    shadowColor: 'rgba(23, 107, 55, 0.08)',
    tabBarBg: '#FFFFFF',
    tabBarBorder: '#DCE3DC',
    tabBarActive: '#176B37',
    tabBarInactive: '#52606D',
    btnBg: '#176B37',
    btnText: '#FFFFFF',
    btnIconColor: '#FFFFFF',
    titleColor: '#1F2933',
    subColor: '#52606D',
    accentColor: '#176B37',
    borderColor: '#DCE3DC',
    isDark: false,
    statusBarStyle: 'dark',
  },
  SOFT_NATURE: {
    name: 'Soft Nature',
    icon: 'leaf-outline',
    bg: '#EAF5EE',
    cardBg: '#FFFFFF',
    cardBorder: '#C7DDD0',
    text: '#163826',
    textMuted: '#3E624D',
    primary: '#368653',
    primaryLight: '#DFF0E6',
    accent: '#6E9F7F',
    headerBg: '#FFFFFF',
    headerGradient: ['#FFFFFF', '#F2F9F4', '#E3F2E9'],
    shadowColor: 'rgba(54, 134, 83, 0.10)',
    tabBarBg: '#FFFFFF',
    tabBarBorder: '#C7DDD0',
    tabBarActive: '#368653',
    tabBarInactive: '#3E624D',
    btnBg: '#368653',
    btnText: '#FFFFFF',
    btnIconColor: '#FFFFFF',
    titleColor: '#163826',
    subColor: '#3E624D',
    accentColor: '#368653',
    borderColor: '#C7DDD0',
    isDark: false,
    statusBarStyle: 'dark',
  },
  WARM_PROFESSIONAL: {
    name: 'Warm Professional',
    icon: 'cafe',
    bg: '#F4F0E7',
    cardBg: '#FFFCF5',
    cardBorder: '#DDD5C4',
    text: '#24292E',
    textMuted: '#5C5A52',
    primary: '#52633A',
    primaryLight: '#EAECE0',
    accent: '#BFA982',
    headerBg: '#FFFCF5',
    headerGradient: ['#FFFCF5', '#F7F3EA', '#EDE7D9'],
    shadowColor: 'rgba(82, 99, 58, 0.09)',
    tabBarBg: '#FFFCF5',
    tabBarBorder: '#DDD5C4',
    tabBarActive: '#52633A',
    tabBarInactive: '#5C5A52',
    btnBg: '#52633A',
    btnText: '#FFFCF5',
    btnIconColor: '#FFFCF5',
    titleColor: '#24292E',
    subColor: '#5C5A52',
    accentColor: '#52633A',
    borderColor: '#DDD5C4',
    isDark: false,
    statusBarStyle: 'dark',
  },
  DEEP_FOREST: {
    name: 'Deep Forest',
    icon: 'leaf',
    bg: '#10291D',
    cardBg: '#1C382A',
    cardBorder: 'rgba(114, 203, 138, 0.22)',
    text: '#F1F7F3',
    textMuted: '#B2C8BC',
    primary: '#72CB8A',
    primaryLight: 'rgba(114, 203, 138, 0.16)',
    accent: '#9FE0B0',
    headerBg: '#132F21',
    headerGradient: ['#0E2419', '#143324', '#1C382A'],
    shadowColor: 'rgba(0, 0, 0, 0.35)',
    tabBarBg: '#10291D',
    tabBarBorder: 'rgba(114, 203, 138, 0.20)',
    tabBarActive: '#72CB8A',
    tabBarInactive: '#9BB5A7',
    btnBg: '#72CB8A',
    btnText: '#0E2419',
    btnIconColor: '#0E2419',
    titleColor: '#F1F7F3',
    subColor: '#B2C8BC',
    accentColor: '#72CB8A',
    borderColor: 'rgba(114, 203, 138, 0.22)',
    isDark: true,
    statusBarStyle: 'light',
  },
  MIDNIGHT_PROFESSIONAL: {
    name: 'Midnight Professional',
    icon: 'moon-outline',
    bg: '#151D2B',
    cardBg: '#222E40',
    cardBorder: 'rgba(148, 163, 184, 0.20)',
    text: '#E6ECF2',
    textMuted: '#A5B4C6',
    primary: '#55C99A',
    primaryLight: 'rgba(85, 201, 154, 0.16)',
    accent: '#6E93B8',
    headerBg: '#1A2436',
    headerGradient: ['#151D2B', '#1C273A', '#222E40'],
    shadowColor: 'rgba(0, 0, 0, 0.35)',
    tabBarBg: '#151D2B',
    tabBarBorder: 'rgba(148, 163, 184, 0.18)',
    tabBarActive: '#55C99A',
    tabBarInactive: '#94A3B8',
    btnBg: '#55C99A',
    btnText: '#0F172A',
    btnIconColor: '#0F172A',
    titleColor: '#E6ECF2',
    subColor: '#A5B4C6',
    accentColor: '#55C99A',
    borderColor: 'rgba(148, 163, 184, 0.20)',
    isDark: true,
    statusBarStyle: 'light',
  },
  DARK_GRAPHITE: {
    name: 'Dark Graphite',
    icon: 'contrast',
    bg: '#202326',
    cardBg: '#30363A',
    cardBorder: 'rgba(131, 201, 157, 0.20)',
    text: '#F2F4F5',
    textMuted: '#B3BCC2',
    primary: '#83C99D',
    primaryLight: 'rgba(131, 201, 157, 0.16)',
    accent: '#90AE9A',
    headerBg: '#25292D',
    headerGradient: ['#202326', '#282C30', '#30363A'],
    shadowColor: 'rgba(0, 0, 0, 0.35)',
    tabBarBg: '#202326',
    tabBarBorder: 'rgba(131, 201, 157, 0.18)',
    tabBarActive: '#83C99D',
    tabBarInactive: '#9AA4AB',
    btnBg: '#83C99D',
    btnText: '#1A1E21',
    btnIconColor: '#1A1E21',
    titleColor: '#F2F4F5',
    subColor: '#B3BCC2',
    accentColor: '#83C99D',
    borderColor: 'rgba(131, 201, 157, 0.20)',
    isDark: true,
    statusBarStyle: 'light',
  },
};

export const THEME_ORDER: ExecutiveTheme[] = [
  'LIGHT',
  'DARK',
  'MEDIUM',
  'EMERALD',
  'GOLD',
  'SAPPHIRE',
  'AMETHYST',
  'RUBY',
  'OCEAN',
  'PLATINUM',
  'PREMIUM_WHITE',
  'SOFT_NATURE',
  'WARM_PROFESSIONAL',
  'DEEP_FOREST',
  'MIDNIGHT_PROFESSIONAL',
  'DARK_GRAPHITE',
];

const THEME_STORAGE_KEY = 'farmsking_executive_theme_setting';

export interface ExecutiveThemeContextValue {
  themeMode: AdminThemeMode;
  setThemeMode: (mode: AdminThemeMode) => void;
  executiveTheme: ExecutiveTheme;
  setExecutiveTheme: (theme: ExecutiveTheme) => void;
  cycleNextTheme: () => ExecutiveTheme;
  resetToDefaultTheme: () => void;
  themeOrder: ExecutiveTheme[];
  colors: ThemeConfig;
  toggleThemeMode: () => void;
  isDark: boolean;
  isLight: boolean;
  isMedium: boolean;
  isDarkTheme: boolean;
  cardBg: string;
  cardBorder: string;
  textColor: string;
  subTextColor: string;
  innerBg: string;
}

export const ExecutiveThemeContext = createContext<ExecutiveThemeContextValue | undefined>(undefined);

function syncAdminCssVars(cfg: ThemeConfig) {
  if (typeof document === 'undefined' || !document.documentElement) return;
  try {
    const root = document.documentElement;
    root.style.setProperty('--app-background', cfg.bg);
    root.style.setProperty('--surface-primary', cfg.cardBg);
    root.style.setProperty('--surface-secondary', cfg.headerBg);
    root.style.setProperty('--text-primary', cfg.text);
    root.style.setProperty('--text-muted', cfg.textMuted);
    root.style.setProperty('--border-primary', cfg.cardBorder);
    root.style.setProperty('--primary', cfg.primary);
    root.style.setProperty('--primary-light', cfg.primaryLight);
    root.style.setProperty('--accent', cfg.accent);
    root.style.setProperty('--navigation-background', cfg.tabBarBg);
    root.style.setProperty('--navigation-active', cfg.tabBarActive);
    root.style.setProperty('--card-shadow', cfg.shadowColor);
    root.style.backgroundColor = cfg.bg;
    if (document.body) document.body.style.backgroundColor = cfg.bg;
  } catch {}
}

export function ExecutiveThemeProvider({ children }: { children: ReactNode }) {
  const [executiveTheme, setExecutiveThemeState] = useState<ExecutiveTheme>('PREMIUM_WHITE');

  useEffect(() => {
    let isMounted = true;
    (async () => {
      const saved = await AppStorage.getItemAsync(THEME_STORAGE_KEY);
      if (isMounted && saved) {
        if (saved in EXECUTIVE_THEME_CONFIG) {
          setExecutiveThemeState(saved as ExecutiveTheme);
        } else if (saved === 'dark' || saved === 'DARK' || saved === 'medium' || saved === 'MEDIUM') {
          setExecutiveThemeState('DARK');
        } else {
          setExecutiveThemeState('LIGHT');
        }
      }
    })();
    return () => {
      isMounted = false;
    };
  }, []);

  const setExecutiveTheme = (next: ExecutiveTheme) => {
    const safe = next in EXECUTIVE_THEME_CONFIG ? next : 'PREMIUM_WHITE';
    setExecutiveThemeState(safe);
    AppStorage.setItemAsync(THEME_STORAGE_KEY, safe);
    syncAdminCssVars(EXECUTIVE_THEME_CONFIG[safe]);
  };

  const colors = useMemo(
    () => EXECUTIVE_THEME_CONFIG[executiveTheme] || EXECUTIVE_THEME_CONFIG.PREMIUM_WHITE,
    [executiveTheme],
  );

  useEffect(() => {
    syncAdminCssVars(colors);
  }, [colors]);

  const cycleNextTheme = (): ExecutiveTheme => {
    const idx = THEME_ORDER.indexOf(executiveTheme);
    const next = THEME_ORDER[(idx === -1 ? 0 : idx + 1) % THEME_ORDER.length];
    setExecutiveTheme(next);
    return next;
  };

  const resetToDefaultTheme = () => setExecutiveTheme('PREMIUM_WHITE');

  const themeMode: AdminThemeMode = colors.isDark ? 'DARK' : 'LIGHT';
  const setThemeMode = (mode: AdminThemeMode) => {
    setExecutiveTheme(mode === 'LIGHT' ? 'PREMIUM_WHITE' : 'DEEP_FOREST');
  };

  const toggleThemeMode = () => {
    cycleNextTheme();
  };

  const isDark = colors.isDark;
  const isLight = !colors.isDark;
  const isMedium =
    executiveTheme === 'DARK' ||
    executiveTheme === 'MEDIUM' ||
    executiveTheme === 'DEEP_FOREST' ||
    executiveTheme === 'MIDNIGHT_PROFESSIONAL' ||
    executiveTheme === 'DARK_GRAPHITE';
  const isDarkTheme = colors.isDark;

  const cardBg = colors.cardBg;
  const cardBorder = colors.cardBorder;
  const textColor = colors.text;
  const subTextColor = colors.textMuted;
  const innerBg = colors.headerBg;

  const value = useMemo(
    () => ({
      themeMode,
      setThemeMode,
      executiveTheme,
      setExecutiveTheme,
      cycleNextTheme,
      resetToDefaultTheme,
      themeOrder: THEME_ORDER,
      colors,
      toggleThemeMode,
      isDark,
      isLight,
      isMedium,
      isDarkTheme,
      cardBg,
      cardBorder,
      textColor,
      subTextColor,
      innerBg,
    }),
    [themeMode, executiveTheme, colors, isDark, isLight, isMedium, isDarkTheme, cardBg, cardBorder, textColor, subTextColor, innerBg],
  );

  return <ExecutiveThemeContext.Provider value={value}>{children}</ExecutiveThemeContext.Provider>;
}

export function useExecutiveTheme(): ExecutiveThemeContextValue {
  const context = useContext(ExecutiveThemeContext);
  if (!context) {
    throw new Error('useExecutiveTheme must be used within an ExecutiveThemeProvider');
  }
  return context;
}
