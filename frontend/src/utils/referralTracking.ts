import { NativeModules, Platform } from 'react-native';
import * as SecureStore from '../lib/storage';

export const WEBSITE_BASE_URL = 'https://farmsking.in';
export const PLAY_STORE_APP_URL = 'https://play.google.com/store/apps/details?id=com.farmsking.app';

const PENDING_REF_STORAGE_KEY = 'fk_pending_referral_code_v1';
const PLAY_REFERRER_CHECKED_KEY = 'fk_play_install_referrer_checked_v1';
let inMemoryPendingRef: string | null = null;
let inFlightPlayReferrerPromise: Promise<string | null> | null = null;

/** Sanitize any incoming King ID, mobile, or referral/coupon code. */
export function sanitizeReferralCode(raw?: string | null): string | null {
  if (!raw) return null;
  let cleaned = String(raw).trim();
  if (!cleaned) return null;

  // Decode URL-encoded Google Play referrer payloads like "ref%3D10000123" (handles double-encoding too)
  for (let i = 0; i < 3 && cleaned.includes('%'); i += 1) {
    try {
      const dec = decodeURIComponent(cleaned);
      if (dec === cleaned) break;
      cleaned = dec;
    } catch {
      break;
    }
  }

  // Extract only supported referral query keys when Play Store passes key=value params
  if (cleaned.includes('=')) {
    try {
      const sp = new URLSearchParams(cleaned);
      const extracted =
        sp.get('ref') ||
        sp.get('referralCode') ||
        sp.get('referral') ||
        sp.get('kingId') ||
        sp.get('referrer');
      if (!extracted) return null;
      if (extracted.includes('=')) {
        return sanitizeReferralCode(extracted);
      }
      cleaned = extracted;
    } catch {
      const match = /(?:^|[&?])(?:ref|referralCode|referral|kingId)=([^&]+)/i.exec(cleaned);
      if (!match?.[1]) return null;
      cleaned = decodeURIComponent(match[1]);
    }
  }

  cleaned = cleaned.trim().replace(/[^\w+-]/g, '');
  if (!cleaned || cleaned.length < 3 || cleaned.length > 32) return null;
  return cleaned;
}

/** Extract referral code from any full URL or query string. */
export function extractReferralCodeFromUrl(url?: string | null): string | null {
  if (!url) return null;
  try {
    const queryIndex = url.indexOf('?');
    if (queryIndex === -1) return null;
    const queryStr = url.slice(queryIndex + 1).split('#')[0];
    const params = new URLSearchParams(queryStr);
    const direct =
      params.get('ref') ||
      params.get('referralCode') ||
      params.get('referral') ||
      params.get('referrer') ||
      params.get('kingId');
    return sanitizeReferralCode(direct);
  } catch {
    return null;
  }
}

/** Persist incoming referral code across web navigation, downloads, and app restarts. */
export async function saveIncomingReferralCode(rawCode?: string | null): Promise<string | null> {
  const clean = sanitizeReferralCode(rawCode);
  if (!clean) return null;
  inMemoryPendingRef = clean;
  try {
    await SecureStore.setItemAsync(PENDING_REF_STORAGE_KEY, clean);
  } catch {
    // ignore storage failures
  }
  return clean;
}

/** Capture referral code from current browser URL on Web, or from an incoming deep-link URL on mobile. */
export async function captureReferralCodeFromUrl(url?: string | null): Promise<string | null> {
  const targetUrl =
    url ||
    (Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.href : null);
  const extracted = extractReferralCodeFromUrl(targetUrl);
  if (extracted) {
    return saveIncomingReferralCode(extracted);
  }
  return null;
}

/** Synchronous peek (useful for web render paths after initial mount). */
export function getSyncPendingReferralCode(): string | null {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const fromUrl = extractReferralCodeFromUrl(window.location.href);
    if (fromUrl) {
      inMemoryPendingRef = fromUrl;
      try {
        localStorage.setItem(PENDING_REF_STORAGE_KEY, fromUrl);
      } catch {}
      return fromUrl;
    }
    if (inMemoryPendingRef) return inMemoryPendingRef;
    try {
      const saved = sanitizeReferralCode(localStorage.getItem(PENDING_REF_STORAGE_KEY));
      if (saved) inMemoryPendingRef = saved;
      return saved;
    } catch {
      return inMemoryPendingRef;
    }
  }
  return inMemoryPendingRef;
}

/** Read stored pending referral code across Web & Native Mobile. */
export async function getStoredReferralCode(): Promise<string | null> {
  const syncVal = getSyncPendingReferralCode();
  if (syncVal) return syncVal;
  try {
    const stored = await SecureStore.getItemAsync(PENDING_REF_STORAGE_KEY);
    const clean = sanitizeReferralCode(stored);
    if (clean) inMemoryPendingRef = clean;
    return clean;
  } catch {
    return inMemoryPendingRef;
  }
}

/** Read Google Play Install Referrer once on first Android app launch so Play Store links auto-fill King ID. */
export async function capturePlayInstallReferrerOnce(): Promise<string | null> {
  if (Platform.OS !== 'android') return null;

  if (inFlightPlayReferrerPromise) {
    return inFlightPlayReferrerPromise;
  }

  inFlightPlayReferrerPromise = (async () => {
    const existing = await getStoredReferralCode();
    if (existing) {
      try {
        await SecureStore.setItemAsync(PLAY_REFERRER_CHECKED_KEY, '1');
      } catch {}
      return existing;
    }

    try {
      const alreadyChecked = await SecureStore.getItemAsync(PLAY_REFERRER_CHECKED_KEY);
      if (alreadyChecked === '1') return null;
    } catch {}

    try {
      const nativeMod = (NativeModules as any)?.PlayInstallReferrer;
      if (!nativeMod || typeof nativeMod.getInstallReferrer !== 'function') {
        return null;
      }
      const details = await nativeMod.getInstallReferrer();
      try {
        await SecureStore.setItemAsync(PLAY_REFERRER_CHECKED_KEY, '1');
      } catch {}

      const rawReferrer = details?.installReferrer;
      if (!rawReferrer) return null;
      return await saveIncomingReferralCode(rawReferrer);
    } catch {
      return null;
    } finally {
      inFlightPlayReferrerPromise = null;
    }
  })();

  return inFlightPlayReferrerPromise;
}

/** Clear pending referral code after signup has completed cleanly. */
export async function clearStoredReferralCode(): Promise<void> {
  inMemoryPendingRef = null;
  try {
    await SecureStore.deleteItemAsync(PENDING_REF_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/** Resolve the best King ID to attach to outbound shared links. */
export function resolveShareKingId(
  user?: { kingId?: string | null; mobile?: string | null } | null,
  explicitCode?: string | null,
): string | null {
  const cleanExplicit = sanitizeReferralCode(explicitCode);
  if (cleanExplicit) return cleanExplicit;
  const cleanUserKingId = sanitizeReferralCode(user?.kingId);
  if (cleanUserKingId) return cleanUserKingId;
  return getSyncPendingReferralCode();
}

/** Build a website URL carrying the sharer's King ID (`?ref=...`). */
export function buildReferralWebsiteUrl(
  kingId?: string | null,
  path = '/register',
  extraParams?: Record<string, string>,
): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const params = new URLSearchParams();
  if (extraParams) {
    Object.entries(extraParams).forEach(([k, v]) => {
      if (v) params.set(k, v);
    });
  }
  const cleanId = sanitizeReferralCode(kingId);
  if (cleanId) {
    params.set('ref', cleanId);
  }
  const qs = params.toString();
  return `${WEBSITE_BASE_URL}${normalizedPath}${qs ? `?${qs}` : ''}`;
}

/** Build the Google Play Store app download URL carrying `&referrer=ref%3D<kingId>`. */
export function buildAppDownloadUrl(
  kingId?: string | null,
  customDownloadUrl?: string | null,
): string {
  const cleanId = sanitizeReferralCode(kingId);
  const trimmedCustom = customDownloadUrl?.trim();

  // If Admin configured a custom APK or Store URL, attach ref safely unless it is just bare root domain
  if (
    trimmedCustom &&
    trimmedCustom !== WEBSITE_BASE_URL &&
    trimmedCustom !== 'https://www.farmsking.in'
  ) {
    if (!cleanId) return trimmedCustom;
    if (trimmedCustom.includes('play.google.com')) {
      const sep = trimmedCustom.includes('?') ? '&' : '?';
      return `${trimmedCustom}${sep}referrer=${encodeURIComponent(`ref=${cleanId}`)}`;
    }
    const sep = trimmedCustom.includes('?') ? '&' : '?';
    return `${trimmedCustom}${sep}ref=${encodeURIComponent(cleanId)}`;
  }

  if (cleanId) {
    return `${PLAY_STORE_APP_URL}&referrer=${encodeURIComponent(`ref=${cleanId}`)}`;
  }
  return PLAY_STORE_APP_URL;
}

/** Build the FarmsKing `/app` web download hub URL with `?ref=<kingId>`. */
export function buildAppWebHubUrl(kingId?: string | null): string {
  return buildReferralWebsiteUrl(kingId, '/app');
}

/**
 * Standard footer appended to every website/app share action so recipients ALWAYS receive:
 * 1) Website Join Link with sharer's King ID (`?ref=KING_ID`)
 * 2) Android App Download Link (Play Store + `/app` hub with `ref=KING_ID`)
 * 3) Invite Code (King ID) for manual entry if needed
 */
export function buildReferralShareLinksFooter(
  kingId?: string | null,
  options?: {
    websitePath?: string;
    websiteLabel?: string;
    customAppUrl?: string | null;
  },
): string {
  const cleanId = sanitizeReferralCode(kingId);
  const websiteUrl = buildReferralWebsiteUrl(cleanId, options?.websitePath ?? '/register');
  const appUrl = buildAppDownloadUrl(cleanId, options?.customAppUrl);
  const webLabel = options?.websiteLabel || (cleanId ? 'Join on Website' : 'Visit FarmsKing Website');

  if (cleanId) {
    return (
      `🌐 *${webLabel}:* ${websiteUrl}\n` +
      `📲 *Download Android App:* ${appUrl}\n` +
      `🔑 *Invite Code (King ID):* \`${cleanId}\``
    );
  }

  return (
    `🌐 *${webLabel}:* ${websiteUrl}\n` +
    `📲 *Download Android App:* ${appUrl}`
  );
}
