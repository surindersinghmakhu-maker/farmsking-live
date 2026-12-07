import { Alert, Platform } from 'react-native';
import { showAppToast } from '@/src/components/GlobalToastHost';

export interface CrossPlatformAlertButton {
  text?: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
}

/**
 * Cross-platform alert helper: uses native Alert.alert on iOS/Android
 * and falls back to window.confirm / GlobalToastHost on React Native Web
 * (where RN's Alert.alert is a no-op).
 */
export function showAlert(
  title: string,
  message?: string,
  buttons?: CrossPlatformAlertButton[],
) {
  if (Platform.OS !== 'web') {
    Alert.alert(title, message, buttons);
    return;
  }

  const actionable = (buttons ?? []).filter((b) => b.style !== 'cancel' && typeof b.onPress === 'function');
  const fullText = message ? `${title}\n\n${message}` : title;

  if (actionable.length > 0 && typeof window !== 'undefined' && typeof window.confirm === 'function') {
    const confirmed = window.confirm(fullText);
    if (confirmed) {
      actionable[0].onPress?.();
    } else {
      const cancelBtn = (buttons ?? []).find((b) => b.style === 'cancel');
      cancelBtn?.onPress?.();
    }
    return;
  }

  const toastType = title.toLowerCase().includes('error') || title.toLowerCase().includes('fail') ? 'error' : 'info';
  showAppToast(message || title, toastType);
}
