import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, ReactNode } from 'react';
import { Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as AppStorage from '@/src/lib/storage';
import { showAppToast } from '@/src/components/GlobalToastHost';

export type ExecutiveTheme =
  // Existing preserved themes (9)
  | 'LIGHT'
  | 'EMERALD'
  | 'DARK'
  | 'GOLD'
  | 'SAPPHIRE'
  | 'AMETHYST'
  | 'RUBY'
  | 'OCEAN'
  | 'PLATINUM'
  // 6 new premium themes
  | 'PREMIUM_WHITE'
  | 'SOFT_NATURE'
  | 'WARM_PROFESSIONAL'
  | 'DEEP_FOREST'
  | 'MIDNIGHT_PROFESSIONAL'
  | 'DARK_GRAPHITE';

export type AdminThemeMode = 'LIGHT' | 'DARK';
export type AppDesignStyle = 'FRESH_NATURE' | 'CLASSIC';

export interface SemanticThemeTokens {
  surfaceSecondary: string;
  surfaceElevated: string;
  textSecondary: string;
  borderSecondary: string;
  primaryHover: string;
  success: string;
  warning: string;
  danger: string;
  info: string;
  inputBg: string;
  inputBorder: string;
  navBg: string;
  navActive: string;
  modalBg: string;
  chartColors: [string, string, string, string, string];
}

export interface ThemeConfig {
  id?: ExecutiveTheme;
  name: string;
  shortName?: string;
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
  tokens: SemanticThemeTokens;
}

const LIGHT_STATUS = {
  success: '#15803d',
  warning: '#b45309',
  danger: '#dc2626',
  info: '#0284c7',
};

const DARK_STATUS = {
  success: '#4ade80',
  warning: '#fbbf24',
  danger: '#f87171',
  info: '#38bdf8',
};

export const EXECUTIVE_THEME_CONFIG: Record<ExecutiveTheme, ThemeConfig> = {
  // ─── EXISTING PRESERVED THEMES (DO NOT REMOVE OR ALTER BASE COLORS) ─────────
  LIGHT: {
    name: 'Executive Daylight (Clean White)',
    shortName: 'Daylight',
    icon: 'sunny',
    bg: '#f1f5f9',
    cardBg: '#ffffff',
    cardBorder: '#cbd5e1',
    text: '#0f172a',
    textMuted: '#1e293b',
    primary: '#16a34a',
    primaryLight: '#f0fdf4',
    accent: '#d97706',
    headerBg: '#ffffff',
    headerGradient: ['#ffffff', '#f8fafc', '#ecfdf5'],
    shadowColor: 'rgba(0, 0, 0, 0.08)',
    tabBarBg: '#ffffff',
    tabBarBorder: '#cbd5e1',
    tabBarActive: '#15803d',
    tabBarInactive: '#0f172a',
    btnBg: '#16a34a',
    btnText: '#ffffff',
    btnIconColor: '#ffffff',
    titleColor: '#0f172a',
    subColor: '#0f172a',
    accentColor: '#16a34a',
    borderColor: '#cbd5e1',
    isDark: false,
    statusBarStyle: 'dark',
    tokens: {
      surfaceSecondary: '#f8fafc',
      surfaceElevated: '#ffffff',
      textSecondary: '#475569',
      borderSecondary: '#e2e8f0',
      primaryHover: '#15803d',
      ...LIGHT_STATUS,
      inputBg: '#ffffff',
      inputBorder: '#cbd5e1',
      navBg: '#ffffff',
      navActive: '#15803d',
      modalBg: '#ffffff',
      chartColors: ['#16a34a', '#0284c7', '#d97706', '#7c3aed', '#e11d48'],
    },
  },
  EMERALD: {
    name: 'Cyber Emerald (4D)',
    shortName: 'Cyber Emerald',
    icon: 'leaf',
    bg: '#020d06',
    cardBg: '#04160c',
    cardBorder: 'rgba(0, 255, 135, 0.22)',
    text: '#ffffff',
    textMuted: '#94a3b8',
    primary: '#00ff87',
    primaryLight: 'rgba(0, 255, 135, 0.15)',
    accent: '#10b981',
    headerBg: '#020b06',
    headerGradient: ['#020b06', '#041d0f', '#072e18'],
    shadowColor: '#00ff87',
    tabBarBg: '#020d06',
    tabBarBorder: 'rgba(0, 255, 135, 0.20)',
    tabBarActive: '#00ff87',
    tabBarInactive: '#94a3b8',
    btnBg: '#00ff87',
    btnText: '#020d06',
    btnIconColor: '#020d06',
    titleColor: '#ffffff',
    subColor: 'rgba(255, 255, 255, 0.90)',
    accentColor: '#00ff87',
    borderColor: 'rgba(0, 255, 135, 0.25)',
    isDark: true,
    statusBarStyle: 'light',
    tokens: {
      surfaceSecondary: '#072414',
      surfaceElevated: '#0a2e1a',
      textSecondary: '#cbd5e1',
      borderSecondary: 'rgba(0, 255, 135, 0.12)',
      primaryHover: '#34d399',
      ...DARK_STATUS,
      inputBg: '#061f11',
      inputBorder: 'rgba(0, 255, 135, 0.25)',
      navBg: '#020d06',
      navActive: '#00ff87',
      modalBg: '#04160c',
      chartColors: ['#00ff87', '#10b981', '#38bdf8', '#fbbf24', '#a855f7'],
    },
  },
  DARK: {
    name: 'Midnight Dark (4D)',
    shortName: 'Midnight Dark',
    icon: 'moon',
    bg: '#020617',
    cardBg: '#0a1024',
    cardBorder: 'rgba(56, 189, 248, 0.22)',
    text: '#f8fafc',
    textMuted: '#94a3b8',
    primary: '#38bdf8',
    primaryLight: 'rgba(56, 189, 248, 0.15)',
    accent: '#00ff87',
    headerBg: '#020617',
    headerGradient: ['#020617', '#081433', '#0e2354'],
    shadowColor: '#38bdf8',
    tabBarBg: '#020617',
    tabBarBorder: 'rgba(56, 189, 248, 0.22)',
    tabBarActive: '#38bdf8',
    tabBarInactive: '#94a3b8',
    btnBg: '#38bdf8',
    btnText: '#020617',
    btnIconColor: '#020617',
    titleColor: '#ffffff',
    subColor: 'rgba(248, 250, 252, 0.9)',
    accentColor: '#38bdf8',
    borderColor: 'rgba(56, 189, 248, 0.25)',
    isDark: true,
    statusBarStyle: 'light',
    tokens: {
      surfaceSecondary: '#0f172a',
      surfaceElevated: '#13203d',
      textSecondary: '#cbd5e1',
      borderSecondary: 'rgba(56, 189, 248, 0.12)',
      primaryHover: '#7dd3fc',
      ...DARK_STATUS,
      inputBg: '#0f172a',
      inputBorder: 'rgba(56, 189, 248, 0.25)',
      navBg: '#020617',
      navActive: '#38bdf8',
      modalBg: '#0a1024',
      chartColors: ['#38bdf8', '#4ade80', '#fbbf24', '#a78bfa', '#f87171'],
    },
  },
  GOLD: {
    name: 'Golden Royal (4D)',
    shortName: 'Golden Royal',
    icon: 'sparkles',
    bg: '#0c0802',
    cardBg: '#1c1305',
    cardBorder: 'rgba(245, 158, 11, 0.25)',
    text: '#ffffff',
    textMuted: '#cbd5e1',
    primary: '#fbbf24',
    primaryLight: 'rgba(251, 191, 36, 0.15)',
    accent: '#00ff87',
    headerBg: '#0c0802',
    headerGradient: ['#0c0802', '#241706', '#3b250a'],
    shadowColor: '#fbbf24',
    tabBarBg: '#0c0802',
    tabBarBorder: 'rgba(245, 158, 11, 0.25)',
    tabBarActive: '#fbbf24',
    tabBarInactive: '#94a3b8',
    btnBg: '#fbbf24',
    btnText: '#0c0802',
    btnIconColor: '#0c0802',
    titleColor: '#ffffff',
    subColor: 'rgba(255, 255, 255, 0.90)',
    accentColor: '#fbbf24',
    borderColor: 'rgba(245, 158, 11, 0.25)',
    isDark: true,
    statusBarStyle: 'light',
    tokens: {
      surfaceSecondary: '#241807',
      surfaceElevated: '#2e1f09',
      textSecondary: '#e2e8f0',
      borderSecondary: 'rgba(245, 158, 11, 0.12)',
      primaryHover: '#fcd34d',
      ...DARK_STATUS,
      inputBg: '#241807',
      inputBorder: 'rgba(245, 158, 11, 0.25)',
      navBg: '#0c0802',
      navActive: '#fbbf24',
      modalBg: '#1c1305',
      chartColors: ['#fbbf24', '#4ade80', '#38bdf8', '#fb923c', '#c084fc'],
    },
  },
  SAPPHIRE: {
    name: 'Executive Sapphire (4D)',
    shortName: 'Sapphire',
    icon: 'briefcase',
    bg: '#020817',
    cardBg: '#071330',
    cardBorder: 'rgba(59, 130, 246, 0.25)',
    text: '#ffffff',
    textMuted: '#94a3b8',
    primary: '#3b82f6',
    primaryLight: 'rgba(59, 130, 246, 0.15)',
    accent: '#00ff87',
    headerBg: '#020817',
    headerGradient: ['#020817', '#081d4a', '#0d2d70'],
    shadowColor: '#3b82f6',
    tabBarBg: '#020817',
    tabBarBorder: 'rgba(59, 130, 246, 0.25)',
    tabBarActive: '#3b82f6',
    tabBarInactive: '#94a3b8',
    btnBg: '#3b82f6',
    btnText: '#020817',
    btnIconColor: '#020817',
    titleColor: '#ffffff',
    subColor: 'rgba(255, 255, 255, 0.90)',
    accentColor: '#3b82f6',
    borderColor: 'rgba(59, 130, 246, 0.25)',
    isDark: true,
    statusBarStyle: 'light',
    tokens: {
      surfaceSecondary: '#0b1c45',
      surfaceElevated: '#10275c',
      textSecondary: '#cbd5e1',
      borderSecondary: 'rgba(59, 130, 246, 0.12)',
      primaryHover: '#60a5fa',
      ...DARK_STATUS,
      inputBg: '#0b1c45',
      inputBorder: 'rgba(59, 130, 246, 0.25)',
      navBg: '#020817',
      navActive: '#3b82f6',
      modalBg: '#071330',
      chartColors: ['#3b82f6', '#4ade80', '#fbbf24', '#38bdf8', '#c084fc'],
    },
  },
  AMETHYST: {
    name: 'Velvet Amethyst (4D)',
    shortName: 'Amethyst',
    icon: 'diamond',
    bg: '#070210',
    cardBg: '#130626',
    cardBorder: 'rgba(168, 85, 247, 0.25)',
    text: '#ffffff',
    textMuted: '#94a3b8',
    primary: '#a855f7',
    primaryLight: 'rgba(168, 85, 247, 0.15)',
    accent: '#00ff87',
    headerBg: '#070210',
    headerGradient: ['#070210', '#1c0838', '#2e0e5c'],
    shadowColor: '#a855f7',
    tabBarBg: '#070210',
    tabBarBorder: 'rgba(168, 85, 247, 0.25)',
    tabBarActive: '#a855f7',
    tabBarInactive: '#94a3b8',
    btnBg: '#a855f7',
    btnText: '#070210',
    btnIconColor: '#070210',
    titleColor: '#ffffff',
    subColor: 'rgba(255, 255, 255, 0.90)',
    accentColor: '#a855f7',
    borderColor: 'rgba(168, 85, 247, 0.25)',
    isDark: true,
    statusBarStyle: 'light',
    tokens: {
      surfaceSecondary: '#1c0a38',
      surfaceElevated: '#260e4d',
      textSecondary: '#cbd5e1',
      borderSecondary: 'rgba(168, 85, 247, 0.12)',
      primaryHover: '#c084fc',
      ...DARK_STATUS,
      inputBg: '#1c0a38',
      inputBorder: 'rgba(168, 85, 247, 0.25)',
      navBg: '#070210',
      navActive: '#a855f7',
      modalBg: '#130626',
      chartColors: ['#a855f7', '#38bdf8', '#4ade80', '#fbbf24', '#f472b6'],
    },
  },
  RUBY: {
    name: 'Imperial Ruby (4D)',
    shortName: 'Ruby',
    icon: 'flame',
    bg: '#100206',
    cardBg: '#21060e',
    cardBorder: 'rgba(244, 63, 94, 0.25)',
    text: '#ffffff',
    textMuted: '#94a3b8',
    primary: '#f43f5e',
    primaryLight: 'rgba(244, 63, 94, 0.15)',
    accent: '#00ff87',
    headerBg: '#100206',
    headerGradient: ['#100206', '#2b0713', '#450b1e'],
    shadowColor: '#f43f5e',
    tabBarBg: '#100206',
    tabBarBorder: 'rgba(244, 63, 94, 0.25)',
    tabBarActive: '#f43f5e',
    tabBarInactive: '#94a3b8',
    btnBg: '#f43f5e',
    btnText: '#100206',
    btnIconColor: '#100206',
    titleColor: '#ffffff',
    subColor: 'rgba(255, 255, 255, 0.90)',
    accentColor: '#f43f5e',
    borderColor: 'rgba(244, 63, 94, 0.25)',
    isDark: true,
    statusBarStyle: 'light',
    tokens: {
      surfaceSecondary: '#2d0814',
      surfaceElevated: '#3b0b1b',
      textSecondary: '#cbd5e1',
      borderSecondary: 'rgba(244, 63, 94, 0.12)',
      primaryHover: '#fb7185',
      ...DARK_STATUS,
      inputBg: '#2d0814',
      inputBorder: 'rgba(244, 63, 94, 0.25)',
      navBg: '#100206',
      navActive: '#f43f5e',
      modalBg: '#21060e',
      chartColors: ['#f43f5e', '#fbbf24', '#4ade80', '#38bdf8', '#c084fc'],
    },
  },
  OCEAN: {
    name: 'Deep Ocean Teal (4D)',
    shortName: 'Ocean Teal',
    icon: 'water',
    bg: '#010d0c',
    cardBg: '#041c19',
    cardBorder: 'rgba(20, 184, 166, 0.25)',
    text: '#ffffff',
    textMuted: '#94a3b8',
    primary: '#14b8a6',
    primaryLight: 'rgba(20, 184, 166, 0.15)',
    accent: '#00ff87',
    headerBg: '#010d0c',
    headerGradient: ['#010d0c', '#062924', '#0a3d36'],
    shadowColor: '#14b8a6',
    tabBarBg: '#010d0c',
    tabBarBorder: 'rgba(20, 184, 166, 0.25)',
    tabBarActive: '#14b8a6',
    tabBarInactive: '#94a3b8',
    btnBg: '#14b8a6',
    btnText: '#010d0c',
    btnIconColor: '#010d0c',
    titleColor: '#ffffff',
    subColor: 'rgba(255, 255, 255, 0.90)',
    accentColor: '#14b8a6',
    borderColor: 'rgba(20, 184, 166, 0.25)',
    isDark: true,
    statusBarStyle: 'light',
    tokens: {
      surfaceSecondary: '#062924',
      surfaceElevated: '#093832',
      textSecondary: '#cbd5e1',
      borderSecondary: 'rgba(20, 184, 166, 0.12)',
      primaryHover: '#2dd4bf',
      ...DARK_STATUS,
      inputBg: '#062924',
      inputBorder: 'rgba(20, 184, 166, 0.25)',
      navBg: '#010d0c',
      navActive: '#14b8a6',
      modalBg: '#041c19',
      chartColors: ['#14b8a6', '#38bdf8', '#4ade80', '#fbbf24', '#a78bfa'],
    },
  },
  PLATINUM: {
    name: 'Executive Platinum (4D)',
    shortName: 'Platinum',
    icon: 'shield',
    bg: '#070a0f',
    cardBg: '#111722',
    cardBorder: 'rgba(148, 163, 184, 0.25)',
    text: '#ffffff',
    textMuted: '#94a3b8',
    primary: '#94a3b8',
    primaryLight: 'rgba(148, 163, 184, 0.15)',
    accent: '#00ff87',
    headerBg: '#070a0f',
    headerGradient: ['#070a0f', '#151d2b', '#202b3d'],
    shadowColor: '#94a3b8',
    tabBarBg: '#070a0f',
    tabBarBorder: 'rgba(148, 163, 184, 0.25)',
    tabBarActive: '#94a3b8',
    tabBarInactive: '#64748b',
    btnBg: '#94a3b8',
    btnText: '#070a0f',
    btnIconColor: '#070a0f',
    titleColor: '#ffffff',
    subColor: 'rgba(255, 255, 255, 0.90)',
    accentColor: '#94a3b8',
    borderColor: 'rgba(148, 163, 184, 0.25)',
    isDark: true,
    statusBarStyle: 'light',
    tokens: {
      surfaceSecondary: '#171f2e',
      surfaceElevated: '#1f293b',
      textSecondary: '#cbd5e1',
      borderSecondary: 'rgba(148, 163, 184, 0.14)',
      primaryHover: '#cbd5e1',
      ...DARK_STATUS,
      inputBg: '#171f2e',
      inputBorder: 'rgba(148, 163, 184, 0.25)',
      navBg: '#070a0f',
      navActive: '#cbd5e1',
      modalBg: '#111722',
      chartColors: ['#94a3b8', '#4ade80', '#38bdf8', '#fbbf24', '#c084fc'],
    },
  },

  // ─── 6 NEW PREMIUM THEMES ───────────────────────────────────────────────────
  PREMIUM_WHITE: {
    name: 'Premium White',
    shortName: 'Premium White',
    icon: 'partly-sunny',
    bg: '#E3F2E5',
    cardBg: '#FFFFFF',
    cardBorder: '#B7DFC0',
    text: '#0F2217',
    textMuted: '#2C523E',
    primary: '#15803D',
    primaryLight: '#D5F0DA',
    accent: '#16A34A',
    headerBg: '#FFFFFF',
    headerGradient: ['#FFFFFF', '#F3FCF4', '#E3F6E6'],
    shadowColor: 'rgba(21, 128, 61, 0.10)',
    tabBarBg: '#FFFFFF',
    tabBarBorder: '#D4E8D7',
    tabBarActive: '#15803D',
    tabBarInactive: '#42604D',
    btnBg: '#15803D',
    btnText: '#FFFFFF',
    btnIconColor: '#FFFFFF',
    titleColor: '#0D2216',
    subColor: '#42604D',
    accentColor: '#15803D',
    borderColor: '#D4E8D7',
    isDark: false,
    statusBarStyle: 'dark',
    tokens: {
      surfaceSecondary: '#E9F5EB',
      surfaceElevated: '#FFFFFF',
      textSecondary: '#2C523E',
      borderSecondary: '#DDEEE0',
      primaryHover: '#166534',
      ...LIGHT_STATUS,
      inputBg: '#FFFFFF',
      inputBorder: '#BBDAC0',
      navBg: '#FFFFFF',
      navActive: '#15803D',
      modalBg: '#FFFFFF',
      chartColors: ['#15803D', '#22C55E', '#2563EB', '#EA580C', '#7C3AED'],
    },
  },
  SOFT_NATURE: {
    name: 'Soft Nature',
    shortName: 'Soft Nature',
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
    tokens: {
      surfaceSecondary: '#E1F0E7',
      surfaceElevated: '#FFFFFF',
      textSecondary: '#2C523E',
      borderSecondary: '#D5E7DC',
      primaryHover: '#2B6E43',
      ...LIGHT_STATUS,
      inputBg: '#FFFFFF',
      inputBorder: '#BCD4C6',
      navBg: '#FFFFFF',
      navActive: '#368653',
      modalBg: '#FFFFFF',
      chartColors: ['#368653', '#6E9F7F', '#0284C7', '#B45309', '#475569'],
    },
  },
  WARM_PROFESSIONAL: {
    name: 'Warm Professional',
    shortName: 'Warm Pro',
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
    tokens: {
      surfaceSecondary: '#EDE8DC',
      surfaceElevated: '#FFFCF5',
      textSecondary: '#47453D',
      borderSecondary: '#E6DFCF',
      primaryHover: '#414F2E',
      ...LIGHT_STATUS,
      inputBg: '#FFFCF5',
      inputBorder: '#D2C8B3',
      navBg: '#FFFCF5',
      navActive: '#52633A',
      modalBg: '#FFFCF5',
      chartColors: ['#52633A', '#BFA982', '#0284C7', '#B45309', '#78716C'],
    },
  },
  DEEP_FOREST: {
    name: 'Deep Forest',
    shortName: 'Deep Forest',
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
    tokens: {
      surfaceSecondary: '#163124',
      surfaceElevated: '#234534',
      textSecondary: '#D2E2D8',
      borderSecondary: 'rgba(114, 203, 138, 0.12)',
      primaryHover: '#8AD69E',
      ...DARK_STATUS,
      inputBg: '#152E22',
      inputBorder: 'rgba(114, 203, 138, 0.28)',
      navBg: '#10291D',
      navActive: '#72CB8A',
      modalBg: '#1C382A',
      chartColors: ['#72CB8A', '#9FE0B0', '#38BDF8', '#FBBF24', '#C084FC'],
    },
  },
  MIDNIGHT_PROFESSIONAL: {
    name: 'Midnight Professional',
    shortName: 'Midnight Pro',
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
    tokens: {
      surfaceSecondary: '#1B2536',
      surfaceElevated: '#2A394F',
      textSecondary: '#C8D3E0',
      borderSecondary: 'rgba(148, 163, 184, 0.12)',
      primaryHover: '#6ED4AA',
      ...DARK_STATUS,
      inputBg: '#1B2536',
      inputBorder: 'rgba(148, 163, 184, 0.26)',
      navBg: '#151D2B',
      navActive: '#55C99A',
      modalBg: '#222E40',
      chartColors: ['#55C99A', '#6E93B8', '#38BDF8', '#FBBF24', '#F87171'],
    },
  },
  DARK_GRAPHITE: {
    name: 'Dark Graphite',
    shortName: 'Dark Graphite',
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
    tokens: {
      surfaceSecondary: '#272C30',
      surfaceElevated: '#3A4146',
      textSecondary: '#D5DCDF',
      borderSecondary: 'rgba(255, 255, 255, 0.10)',
      primaryHover: '#99D5AE',
      ...DARK_STATUS,
      inputBg: '#262B2E',
      inputBorder: 'rgba(131, 201, 157, 0.25)',
      navBg: '#202326',
      navActive: '#83C99D',
      modalBg: '#30363A',
      chartColors: ['#83C99D', '#90AE9A', '#38BDF8', '#FBBF24', '#F87171'],
    },
  },
};

export const THEME_ORDER: ExecutiveTheme[] = [
  // Existing preserved themes
  'LIGHT',
  'EMERALD',
  'DARK',
  'GOLD',
  'SAPPHIRE',
  'AMETHYST',
  'RUBY',
  'OCEAN',
  'PLATINUM',
  // 6 new premium themes
  'PREMIUM_WHITE',
  'SOFT_NATURE',
  'WARM_PROFESSIONAL',
  'DEEP_FOREST',
  'MIDNIGHT_PROFESSIONAL',
  'DARK_GRAPHITE',
];

export const DEFAULT_THEME: ExecutiveTheme = 'PREMIUM_WHITE';
export const DEFAULT_DESIGN_STYLE: AppDesignStyle = 'FRESH_NATURE';

const THEME_STORAGE_KEY = 'farmsking_executive_theme_setting';
const USER_THEME_KEY_PREFIX = 'farmsking_executive_theme_user_';
const DESIGN_STYLE_STORAGE_KEY = 'farmsking_design_style_setting';
const USER_DESIGN_STYLE_KEY_PREFIX = 'farmsking_design_style_user_';

const LEGACY_THEME_MAP: Record<string, ExecutiveTheme> = {
  MEDIUM: 'EMERALD',
  DAY: 'LIGHT',
  NIGHT: 'DARK',
  CLEAN_WHITE: 'PREMIUM_WHITE',
};

function normalizeThemeKey(raw: string | null | undefined): ExecutiveTheme | null {
  if (!raw) return null;
  const upper = raw.trim().toUpperCase();
  if (upper in EXECUTIVE_THEME_CONFIG) return upper as ExecutiveTheme;
  if (upper in LEGACY_THEME_MAP) return LEGACY_THEME_MAP[upper];
  return null;
}

function getStorageKeyForUser(userId: string | null | undefined): string {
  return userId ? `${USER_THEME_KEY_PREFIX}${userId}` : THEME_STORAGE_KEY;
}

function applyWebCssVariables(cfg: ThemeConfig) {
  if (Platform.OS !== 'web' || typeof document === 'undefined' || !document.documentElement) return;
  try {
    const root = document.documentElement;
    const t = cfg.tokens;
    const vars: Record<string, string> = {
      '--app-background': cfg.bg,
      '--surface-primary': cfg.cardBg,
      '--surface-secondary': t.surfaceSecondary,
      '--surface-elevated': t.surfaceElevated,
      '--text-primary': cfg.text,
      '--text-secondary': t.textSecondary,
      '--text-muted': cfg.textMuted,
      '--border-primary': cfg.cardBorder,
      '--border-secondary': t.borderSecondary,
      '--primary': cfg.primary,
      '--primary-hover': t.primaryHover,
      '--primary-light': cfg.primaryLight,
      '--accent': cfg.accent,
      '--success': t.success,
      '--warning': t.warning,
      '--danger': t.danger,
      '--info': t.info,
      '--input-background': t.inputBg,
      '--input-border': t.inputBorder,
      '--navigation-background': t.navBg,
      '--navigation-active': t.navActive,
      '--card-shadow': cfg.shadowColor,
      '--modal-background': t.modalBg,
      '--chart-colors': t.chartColors.join(', '),
    };
    Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const transition = prefersReducedMotion ? 'none' : 'background-color 250ms ease, color 250ms ease, border-color 250ms ease';
    root.style.backgroundColor = cfg.bg;
    root.style.transition = transition;
    root.setAttribute('data-theme-mode', cfg.isDark ? 'dark' : 'light');
    if (document.body) {
      document.body.style.backgroundColor = cfg.bg;
      document.body.style.transition = transition;
    }
  } catch {}
}

export interface ExecutiveThemeContextValue {
  themeMode: AdminThemeMode;
  setThemeMode: (mode: AdminThemeMode) => void;
  executiveTheme: ExecutiveTheme;
  setExecutiveTheme: (theme: ExecutiveTheme, opts?: { showFeedback?: boolean }) => void;
  designStyle: AppDesignStyle;
  setDesignStyle: (style: AppDesignStyle, opts?: { showFeedback?: boolean }) => void;
  toggleDesignStyle: () => void;
  isFreshNature: boolean;
  cycleNextTheme: () => ExecutiveTheme;
  resetToDefaultTheme: () => void;
  themeOrder: ExecutiveTheme[];
  setActiveUserId: (userId: string | null) => void;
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

const getInitialTheme = (): ExecutiveTheme => {
  if (typeof window !== 'undefined') {
    try {
      const lastSaved = normalizeThemeKey(window.localStorage.getItem(THEME_STORAGE_KEY));
      if (lastSaved) return lastSaved;
    } catch {}
  }
  return DEFAULT_THEME;
};

const getInitialDesignStyle = (): AppDesignStyle => {
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(DESIGN_STYLE_STORAGE_KEY);
      if (raw === 'CLASSIC' || raw === 'FRESH_NATURE') return raw;
    } catch {}
  }
  return DEFAULT_DESIGN_STYLE;
};

export function ExecutiveThemeProvider({ children }: { children: ReactNode }) {
  const [executiveTheme, setExecutiveThemeState] = useState<ExecutiveTheme>(getInitialTheme);
  const [designStyle, setDesignStyleState] = useState<AppDesignStyle>(getInitialDesignStyle);
  const [activeUserId, setActiveUserIdState] = useState<string | null>(null);

  const loadThemeForUser = useCallback(async (userId: string | null) => {
    const userKey = getStorageKeyForUser(userId);
    const userDesignKey = userId ? `${USER_DESIGN_STYLE_KEY_PREFIX}${userId}` : DESIGN_STYLE_STORAGE_KEY;
    let resolved: ExecutiveTheme | null = null;
    let resolvedDesign: AppDesignStyle | null = null;

    if (typeof window !== 'undefined') {
      try {
        resolved = normalizeThemeKey(window.localStorage.getItem(userKey));
        const rawDesign = window.localStorage.getItem(userDesignKey);
        if (rawDesign === 'CLASSIC' || rawDesign === 'FRESH_NATURE') resolvedDesign = rawDesign;
      } catch {}
    }
    if (!resolved) {
      resolved = normalizeThemeKey(await AppStorage.getItemAsync(userKey));
    }
    if (!resolvedDesign) {
      const storedDesign = await AppStorage.getItemAsync(userDesignKey);
      if (storedDesign === 'CLASSIC' || storedDesign === 'FRESH_NATURE') resolvedDesign = storedDesign;
    }
    // Existing users migrating to per-user keys keep their previously saved global theme
    if (!resolved && userId) {
      if (typeof window !== 'undefined') {
        try {
          resolved = normalizeThemeKey(window.localStorage.getItem(THEME_STORAGE_KEY));
        } catch {}
      }
      if (!resolved) {
        resolved = normalizeThemeKey(await AppStorage.getItemAsync(THEME_STORAGE_KEY));
      }
    }

    if (resolved) {
      setExecutiveThemeState(resolved);
    } else if (!userId) {
      setExecutiveThemeState(DEFAULT_THEME);
    }

    if (resolvedDesign) {
      setDesignStyleState(resolvedDesign);
    } else if (!userId) {
      setDesignStyleState(DEFAULT_DESIGN_STYLE);
    }
  }, []);

  useEffect(() => {
    loadThemeForUser(activeUserId);
  }, [activeUserId, loadThemeForUser]);

  const setActiveUserId = useCallback((userId: string | null) => {
    setActiveUserIdState((prev) => (prev === userId ? prev : userId));
  }, []);

  const setExecutiveTheme = useCallback(
    (next: ExecutiveTheme, opts?: { showFeedback?: boolean }) => {
      const safeTheme = next in EXECUTIVE_THEME_CONFIG ? next : DEFAULT_THEME;
      setExecutiveThemeState(safeTheme);

      const userKey = getStorageKeyForUser(activeUserId);
      AppStorage.setItemAsync(userKey, safeTheme);
      // Keep global fallback key updated for pre-login/boot flash prevention
      AppStorage.setItemAsync(THEME_STORAGE_KEY, safeTheme);

      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(userKey, safeTheme);
          window.localStorage.setItem(THEME_STORAGE_KEY, safeTheme);
        } catch {}
      }

      applyWebCssVariables(EXECUTIVE_THEME_CONFIG[safeTheme]);

      if (opts?.showFeedback) {
        const cfg = EXECUTIVE_THEME_CONFIG[safeTheme];
        showAppToast(`Theme: ${cfg.name}`, 'info');
      }
    },
    [activeUserId],
  );

  const cycleNextTheme = useCallback((): ExecutiveTheme => {
    const idx = THEME_ORDER.indexOf(executiveTheme);
    const nextIdx = idx === -1 ? 0 : (idx + 1) % THEME_ORDER.length;
    const nextTheme = THEME_ORDER[nextIdx];
    setExecutiveTheme(nextTheme, { showFeedback: true });
    return nextTheme;
  }, [executiveTheme, setExecutiveTheme]);

  const resetToDefaultTheme = useCallback(() => {
    setExecutiveTheme(DEFAULT_THEME, { showFeedback: true });
  }, [setExecutiveTheme]);

  const colors = useMemo(
    () => EXECUTIVE_THEME_CONFIG[executiveTheme] || EXECUTIVE_THEME_CONFIG[DEFAULT_THEME],
    [executiveTheme],
  );

  useEffect(() => {
    applyWebCssVariables(colors);
  }, [colors]);

  // One-tap header toggle now cycles through ALL themes (existing + 6 new)
  const toggleThemeMode = useCallback(() => {
    cycleNextTheme();
  }, [cycleNextTheme]);

  const isDark = colors.isDark;
  const isLight = !colors.isDark;
  const isMedium =
    executiveTheme === 'EMERALD' ||
    executiveTheme === 'DARK' ||
    executiveTheme === 'DEEP_FOREST' ||
    executiveTheme === 'MIDNIGHT_PROFESSIONAL' ||
    executiveTheme === 'DARK_GRAPHITE';
  const isDarkTheme = colors.isDark;

  const themeMode: AdminThemeMode = isLight ? 'LIGHT' : 'DARK';
  const setThemeMode = useCallback(
    (mode: AdminThemeMode) => {
      setExecutiveTheme(mode === 'LIGHT' ? 'PREMIUM_WHITE' : 'DEEP_FOREST', { showFeedback: true });
    },
    [setExecutiveTheme],
  );

  const cardBg = colors.cardBg;
  const cardBorder = colors.cardBorder;
  const textColor = colors.text;
  const subTextColor = colors.textMuted;
  const innerBg = colors.tokens.surfaceSecondary;

  const setDesignStyle = useCallback(
    (next: AppDesignStyle, opts?: { showFeedback?: boolean }) => {
      setDesignStyleState(next);
      const userDesignKey = activeUserId ? `${USER_DESIGN_STYLE_KEY_PREFIX}${activeUserId}` : DESIGN_STYLE_STORAGE_KEY;
      AppStorage.setItemAsync(userDesignKey, next);
      AppStorage.setItemAsync(DESIGN_STYLE_STORAGE_KEY, next);
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(userDesignKey, next);
          window.localStorage.setItem(DESIGN_STYLE_STORAGE_KEY, next);
          document.documentElement?.setAttribute('data-design-style', next);
        } catch {}
      }
      if (opts?.showFeedback) {
        showAppToast(next === 'FRESH_NATURE' ? 'Design: Fresh Nature (New)' : 'Design: Classic (Old)', 'info');
      }
    },
    [activeUserId],
  );

  const toggleDesignStyle = useCallback(() => {
    const next: AppDesignStyle = designStyle === 'FRESH_NATURE' ? 'CLASSIC' : 'FRESH_NATURE';
    setDesignStyle(next, { showFeedback: true });
  }, [designStyle, setDesignStyle]);

  const isFreshNature = designStyle === 'FRESH_NATURE';

  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.setAttribute('data-design-style', designStyle);
    }
  }, [designStyle]);

  const value = useMemo(
    () => ({
      themeMode,
      setThemeMode,
      executiveTheme,
      setExecutiveTheme,
      designStyle,
      setDesignStyle,
      toggleDesignStyle,
      isFreshNature,
      cycleNextTheme,
      resetToDefaultTheme,
      themeOrder: THEME_ORDER,
      setActiveUserId,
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
    [
      themeMode,
      setThemeMode,
      executiveTheme,
      setExecutiveTheme,
      designStyle,
      setDesignStyle,
      toggleDesignStyle,
      isFreshNature,
      cycleNextTheme,
      resetToDefaultTheme,
      setActiveUserId,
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
    ],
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
