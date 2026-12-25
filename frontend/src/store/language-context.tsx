import React, { createContext, useContext, useState, useEffect, ReactNode, useMemo } from 'react';
import * as SecureStore from 'expo-secure-store';
import { I18nManager, NativeModules, Platform } from 'react-native';
import { Language, TranslationKey, translations, LANGUAGE_OPTIONS } from '@/src/constants/translations';
import { apiClient } from '@/src/api/client';

const LANGUAGE_STORAGE_KEY = 'farmsking_user_language';
const BILLS_LANG_STORAGE_KEY = 'farmsking_bills_in_selected_lang';
const REMOTE_CACHE_PREFIX = 'farmsking_i18n_pack_';
const VALID_LANGUAGES = new Set<string>(LANGUAGE_OPTIONS.map((opt) => opt.code));
const BUNDLED_LANGS = new Set<string>(Object.keys(translations));

async function readRemotePackCache(lang: string): Promise<Record<string, string> | null> {
  try {
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(`${REMOTE_CACHE_PREFIX}${lang}`);
      return raw ? JSON.parse(raw) : null;
    }
    const fs = require('expo-file-system');
    const dir = fs?.documentDirectory || fs?.Paths?.document?.uri;
    if (dir && fs?.readAsStringAsync) {
      const raw = await fs.readAsStringAsync(`${dir}i18n_${lang}.json`);
      return raw ? JSON.parse(raw) : null;
    }
  } catch {
    // Cache miss or unavailable
  }
  return null;
}

async function writeRemotePackCache(lang: string, dict: Record<string, string>): Promise<void> {
  try {
    const serialized = JSON.stringify(dict);
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      localStorage.setItem(`${REMOTE_CACHE_PREFIX}${lang}`, serialized);
      return;
    }
    const fs = require('expo-file-system');
    const dir = fs?.documentDirectory || fs?.Paths?.document?.uri;
    if (dir && fs?.writeAsStringAsync) {
      await fs.writeAsStringAsync(`${dir}i18n_${lang}.json`, serialized);
    }
  } catch {
    // Non-fatal cache write error
  }
}

async function fetchOrBuildRemotePack(lang: string): Promise<Record<string, string>> {
  // 1. Try backend / CDN hosted JSON pack first
  try {
    const base = String(apiClient.defaults.baseURL || '').replace(/\/+$/, '');
    if (base) {
      const res = await fetch(`${base}/i18n/${lang}.json`);
      if (res.ok) {
        const json = await res.json();
        if (json && typeof json === 'object') return json;
      }
    }
  } catch {
    // Fall through to on-demand translation pack builder
  }

  // 2. Fallback: build pack from translations.en on-demand in chunks & cache it locally
  const enDict = translations.en as Record<string, string>;
  const keys = Object.keys(enDict);
  const result: Record<string, string> = { ...enDict };
  const BATCH = 30;
  for (let i = 0; i < keys.length; i += BATCH) {
    const chunkKeys = keys.slice(i, i + BATCH);
    const joined = chunkKeys.map((k) => enDict[k]).join('\n|||\n');
    try {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(lang)}&dt=t&q=${encodeURIComponent(joined)}`;
      const r = await fetch(url);
      if (!r.ok) continue;
      const data = await r.json();
      const full = (data[0] || []).map((seg: any) => seg[0] || '').join('');
      const parts = full.split(/\s*\|\|\|\s*/);
      if (parts.length === chunkKeys.length) {
        chunkKeys.forEach((k, idx) => {
          if (parts[idx]?.trim()) result[k] = parts[idx].trim();
        });
      }
    } catch {
      // Keep English fallback for failed chunk
    }
  }
  return result;
}

export function detectDeviceLanguage(): Language {
  try {
    let rawLocale = '';
    if (Platform.OS === 'web' && typeof navigator !== 'undefined') {
      rawLocale = navigator.language || (Array.isArray(navigator.languages) ? navigator.languages[0] : '') || '';
    } else if (Platform.OS === 'ios') {
      const settings = NativeModules?.SettingsManager?.settings;
      rawLocale = settings?.AppleLocale || settings?.AppleLanguages?.[0] || '';
    } else {
      rawLocale = NativeModules?.I18nManager?.localeIdentifier || '';
    }
    if (!rawLocale && typeof Intl !== 'undefined') {
      rawLocale = Intl.DateTimeFormat().resolvedOptions().locale || '';
    }
    const base = String(rawLocale).split(/[-_]/)[0].toLowerCase();
    if (VALID_LANGUAGES.has(base)) {
      return base as Language;
    }
  } catch {
    // Fallback to English
  }
  return 'en';
}

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => Promise<void>;
  billsInSelectedLanguage: boolean;
  setBillsInSelectedLanguage: (enabled: boolean) => Promise<void>;
  isRTL: boolean;
  currencySymbol: string;
  currencyCode: string;
  defaultLandUnit: string;
  isRemoteLoading: boolean;
  t: (key: TranslationKey | string, fallback?: string) => string;
  tBill: (key: TranslationKey | string, fallback?: string) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({ children }: { children: ReactNode }) {
  // Default language is English ('en') strictly
  const [language, setLanguageState] = useState<Language>('en');
  // By default, Bills & Receipts follow the selected language; farmer can opt for English-only when language !== 'en'
  const [billsInSelectedLanguage, setBillsInSelectedLanguageState] = useState<boolean>(true);
  const [remoteDicts, setRemoteDicts] = useState<Record<string, Record<string, string>>>({});
  const [isRemoteLoading, setIsRemoteLoading] = useState<boolean>(false);

  const ensureRemotePackLoaded = async (lang: Language) => {
    if (BUNDLED_LANGS.has(lang) || remoteDicts[lang]) return;
    setIsRemoteLoading(true);
    try {
      const cached = await readRemotePackCache(lang);
      if (cached) {
        setRemoteDicts((prev) => ({ ...prev, [lang]: cached }));
        return;
      }
      const built = await fetchOrBuildRemotePack(lang);
      setRemoteDicts((prev) => ({ ...prev, [lang]: built }));
      await writeRemotePackCache(lang, built);
    } finally {
      setIsRemoteLoading(false);
    }
  };

  useEffect(() => {
    // Load saved language on startup — English is default unless explicitly chosen
    const loadSavedLanguage = async () => {
      try {
        let savedLang: string | null = null;
        let isExplicit: string | null = null;
        let savedBillsLang: string | null = null;
        if (Platform.OS === 'web') {
          savedLang = localStorage.getItem(LANGUAGE_STORAGE_KEY);
          isExplicit = localStorage.getItem('farmsking_user_language_explicit');
          savedBillsLang = localStorage.getItem(BILLS_LANG_STORAGE_KEY);
        } else {
          savedLang = await SecureStore.getItemAsync(LANGUAGE_STORAGE_KEY);
          isExplicit = await SecureStore.getItemAsync('farmsking_user_language_explicit');
          savedBillsLang = await SecureStore.getItemAsync(BILLS_LANG_STORAGE_KEY);
        }
        setBillsInSelectedLanguageState(savedBillsLang !== 'false');

        // Only switch to saved choice if explicitly selected; otherwise follow device language (English fallback)
        const targetLang: Language =
          savedLang && VALID_LANGUAGES.has(savedLang.toLowerCase()) && isExplicit === 'true'
            ? (savedLang.toLowerCase() as Language)
            : detectDeviceLanguage();

        setLanguageState(targetLang);
        if (!BUNDLED_LANGS.has(targetLang)) {
          void ensureRemotePackLoaded(targetLang);
        }
      } catch (err) {
        console.warn('Failed to load language preference:', err);
        setLanguageState('en');
      }
    };
    loadSavedLanguage();

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const handleStorageChange = () => {
        try {
          const isExplicit = localStorage.getItem('farmsking_user_language_explicit');
          const l = localStorage.getItem(LANGUAGE_STORAGE_KEY);
          if (l && VALID_LANGUAGES.has(l.toLowerCase()) && isExplicit === 'true') {
            setLanguageState(l.toLowerCase() as Language);
          } else {
            setLanguageState('en');
          }
        } catch {}
      };
      const handleCustomLang = (e: any) => {
        const raw = e?.detail || localStorage.getItem(LANGUAGE_STORAGE_KEY);
        if (raw) {
          const lower = String(raw).toLowerCase();
          if (VALID_LANGUAGES.has(lower)) {
            setLanguageState(lower as Language);
          }
        }
      };

      window.addEventListener('storage', handleStorageChange);
      window.addEventListener('farmsking_language_change', handleCustomLang);
      return () => {
        window.removeEventListener('storage', handleStorageChange);
        window.removeEventListener('farmsking_language_change', handleCustomLang);
      };
    }
  }, []);

  const activeMeta = useMemo(
    () => LANGUAGE_OPTIONS.find((o) => o.code === language) || LANGUAGE_OPTIONS[0],
    [language],
  );
  const isRTL = Boolean(activeMeta.isRTL);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.documentElement.dir = isRTL ? 'rtl' : 'ltr';
      document.documentElement.lang = language;
    } else if (Platform.OS !== 'web' && I18nManager.isRTL !== isRTL) {
      try {
        I18nManager.allowRTL(isRTL);
        I18nManager.forceRTL(isRTL);
      } catch {}
    }
  }, [isRTL, language]);

  const setLanguage = async (newLang: Language) => {
    setLanguageState(newLang);
    if (!BUNDLED_LANGS.has(newLang)) {
      void ensureRemotePackLoaded(newLang);
    }
    try {
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        localStorage.setItem(LANGUAGE_STORAGE_KEY, newLang);
        localStorage.setItem('farmsking_user_language_explicit', 'true');
        window.dispatchEvent(new Event('storage'));
        window.dispatchEvent(new CustomEvent('farmsking_language_change', { detail: newLang.toUpperCase() }));
      } else {
        await SecureStore.setItemAsync(LANGUAGE_STORAGE_KEY, newLang);
        await SecureStore.setItemAsync('farmsking_user_language_explicit', 'true');
      }
      // Best-effort sync to backend profile so push notifications match user's active language
      apiClient.patch('/auth/me', { preferredLanguage: newLang }).catch(() => {});
    } catch (err) {
      console.warn('Failed to save language preference:', err);
    }
  };

  const setBillsInSelectedLanguage = async (enabled: boolean) => {
    setBillsInSelectedLanguageState(enabled);
    try {
      const val = enabled ? 'true' : 'false';
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        localStorage.setItem(BILLS_LANG_STORAGE_KEY, val);
      } else {
        await SecureStore.setItemAsync(BILLS_LANG_STORAGE_KEY, val);
      }
    } catch (err) {
      console.warn('Failed to save bills language preference:', err);
    }
  };

  const t = (key: TranslationKey | string, fallback?: string): string => {
    const langDict =
      (translations as Record<string, Record<string, string>>)[language] ||
      remoteDicts[language] ||
      translations.en;
    if (key in langDict) {
      return langDict[key];
    }
    if (key in translations.en) {
      return (translations.en as Record<string, string>)[key];
    }
    return fallback || String(key);
  };

  const tBill = (key: TranslationKey | string, fallback?: string): string => {
    if (language !== 'en' && !billsInSelectedLanguage) {
      if (key in translations.en) {
        return (translations.en as Record<string, string>)[key];
      }
      return fallback || String(key);
    }
    return t(key, fallback);
  };

  const value: LanguageContextType = {
    language,
    setLanguage,
    billsInSelectedLanguage,
    setBillsInSelectedLanguage,
    isRTL,
    currencySymbol: activeMeta.currencySymbol,
    currencyCode: activeMeta.currencyCode,
    defaultLandUnit: activeMeta.defaultUnit,
    isRemoteLoading,
    t,
    tBill,
  };

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextType {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
}
