import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

/**
 * Google Play Native In-App Update Gate for FarmsKing Admin (admin.farmsking.in).
 * Automatically checks Play Store for a newer versionCode on launch and foreground resume,
 * launching Google Play's native IMMEDIATE update prompt when a Play Store update is available.
 */
export function AppForceUpdateGate() {
  useEffect(() => {
    if (Platform.OS !== 'android') return;

    const checkPlayStoreUpdate = async () => {
      try {
        // Lazy-load native Play Core module so Web and Expo Go never crash
        const inAppUpdatesModule = require('sp-react-native-in-app-updates');
        const SpInAppUpdates = inAppUpdatesModule?.default;
        const IAUUpdateKind = inAppUpdatesModule?.IAUUpdateKind;
        if (!SpInAppUpdates || !IAUUpdateKind) return;

        const inAppUpdates = new SpInAppUpdates(false);
        const result = await inAppUpdates.checkNeedsUpdate();
        if (result?.shouldUpdate) {
          await inAppUpdates.startUpdate({
            updateType: IAUUpdateKind.IMMEDIATE,
          });
        }
      } catch {
        // Silently ignore on Expo Go, emulators without Play Store, or sideloaded builds
      }
    };

    checkPlayStoreUpdate();

    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        checkPlayStoreUpdate();
      }
    });
    return () => sub.remove();
  }, []);

  return null;
}
