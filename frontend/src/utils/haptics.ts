import { Platform } from 'react-native';
import * as ExpoHaptics from 'expo-haptics';
import * as AppStorage from '@/src/lib/storage';

export const ImpactFeedbackStyle = ExpoHaptics.ImpactFeedbackStyle;
export const NotificationFeedbackType = ExpoHaptics.NotificationFeedbackType;
export const AndroidHaptics = ExpoHaptics.AndroidHaptics;

export type HapticsMode = 'DEVICE' | 'OFF';

const STORAGE_KEY = 'farmsking_haptics_mode';
let currentMode: HapticsMode = 'DEVICE';

// Hydrate persisted preference once on startup
AppStorage.getItemAsync(STORAGE_KEY)
  .then((val) => {
    if (val === 'OFF' || val === 'DEVICE') {
      currentMode = val;
    }
  })
  .catch(() => {});

export function getHapticsMode(): HapticsMode {
  return currentMode;
}

export async function setHapticsMode(mode: HapticsMode): Promise<void> {
  currentMode = mode;
  try {
    await AppStorage.setItemAsync(STORAGE_KEY, mode);
  } catch {
    // ignore storage errors
  }
}

/**
 * Device-aware haptic impact.
 * - On Android: uses `performAndroidHapticsAsync` (View.performHapticFeedback) instead of
 *   the legacy `Vibrator` API so it strictly respects the user's system Touch Feedback /
 *   Vibration settings and never vibrates when disabled in mobile settings.
 * - On iOS: delegates to `ExpoHaptics.impactAsync`, which respects System Haptics.
 * - On Web: no-op.
 */
export async function impactAsync(
  style: ExpoHaptics.ImpactFeedbackStyle = ExpoHaptics.ImpactFeedbackStyle.Light,
): Promise<void> {
  if (Platform.OS === 'web' || currentMode === 'OFF') return;
  try {
    if (Platform.OS === 'android') {
      const androidType =
        style === ExpoHaptics.ImpactFeedbackStyle.Heavy || style === ExpoHaptics.ImpactFeedbackStyle.Rigid
          ? ExpoHaptics.AndroidHaptics.Context_Click
          : ExpoHaptics.AndroidHaptics.Virtual_Key;
      await ExpoHaptics.performAndroidHapticsAsync(androidType);
      return;
    }
    await ExpoHaptics.impactAsync(style);
  } catch {
    // Never crash on devices without a haptic actuator
  }
}

/**
 * Device-aware notification haptic.
 * Uses Android's `Confirm` / `Reject` system haptic constants so it obeys device settings.
 */
export async function notificationAsync(
  type: ExpoHaptics.NotificationFeedbackType = ExpoHaptics.NotificationFeedbackType.Success,
): Promise<void> {
  if (Platform.OS === 'web' || currentMode === 'OFF') return;
  try {
    if (Platform.OS === 'android') {
      const androidType =
        type === ExpoHaptics.NotificationFeedbackType.Error ||
        type === ExpoHaptics.NotificationFeedbackType.Warning
          ? ExpoHaptics.AndroidHaptics.Reject
          : ExpoHaptics.AndroidHaptics.Confirm;
      await ExpoHaptics.performAndroidHapticsAsync(androidType);
      return;
    }
    await ExpoHaptics.notificationAsync(type);
  } catch {
    // ignore
  }
}

/**
 * Device-aware selection haptic.
 */
export async function selectionAsync(): Promise<void> {
  if (Platform.OS === 'web' || currentMode === 'OFF') return;
  try {
    if (Platform.OS === 'android') {
      await ExpoHaptics.performAndroidHapticsAsync(ExpoHaptics.AndroidHaptics.Segment_Tick);
      return;
    }
    await ExpoHaptics.selectionAsync();
  } catch {
    // ignore
  }
}

export async function performAndroidHapticsAsync(type: ExpoHaptics.AndroidHaptics): Promise<void> {
  if (Platform.OS !== 'android' || currentMode === 'OFF') return;
  try {
    await ExpoHaptics.performAndroidHapticsAsync(type);
  } catch {
    // ignore
  }
}
