import { useEffect } from 'react';
import {
  Dimensions,
  FlatList,
  Keyboard,
  Platform,
  ScrollView,
  TextInput,
  findNodeHandle,
} from 'react-native';

/**
 * Global Native Mobile Keyboard Avoidance & Auto-Scroll Bridge:
 * - Enables `keyboardShouldPersistTaps="handled"` and `automaticallyAdjustKeyboardInsets` on all ScrollViews/FlatLists.
 * - Whenever the soft keyboard opens on Android/iOS, measures the currently focused TextInput and, if it would be
 *   covered by the keyboard, scrolls its nearest ancestor ScrollView so the tapped field stays clearly visible.
 */
export function NativeKeyboardGlobalizer() {
  useEffect(() => {
    if (Platform.OS === 'web') return;

    const svAny = ScrollView as any;
    svAny.defaultProps = {
      ...(svAny.defaultProps || {}),
      keyboardShouldPersistTaps: svAny.defaultProps?.keyboardShouldPersistTaps || 'handled',
      automaticallyAdjustKeyboardInsets: true,
    };

    const flAny = FlatList as any;
    flAny.defaultProps = {
      ...(flAny.defaultProps || {}),
      keyboardShouldPersistTaps: flAny.defaultProps?.keyboardShouldPersistTaps || 'handled',
      automaticallyAdjustKeyboardInsets: true,
    };

    const scrollFocusedInputIntoView = (keyboardHeight: number) => {
      try {
        const focused = (TextInput as any).State?.currentlyFocusedInput?.();
        if (!focused || typeof focused.measureInWindow !== 'function') return;

        const winHeight = Dimensions.get('window').height;
        const safeBottom = winHeight - keyboardHeight - 24;

        focused.measureInWindow((_x: number, y: number, _w: number, h: number) => {
          if (!Number.isFinite(y) || !Number.isFinite(h)) return;
          if (y + h <= safeBottom) return;

          // Walk React Fiber parent chain to find the nearest ScrollView and scroll the focused input above keyboard
          let fiber = focused._internalFiberInstanceHandleDEV || focused.__reactFiber$ || null;
          if (!fiber) {
            const keys = Object.keys(focused);
            const fiberKey = keys.find((k) => k.startsWith('__reactFiber'));
            if (fiberKey) fiber = focused[fiberKey];
          }

          let cur = fiber;
          let steps = 0;
          while (cur && steps < 40) {
            const inst = cur.stateNode;
            if (inst && typeof inst.scrollResponderScrollNativeHandleToKeyboard === 'function') {
              const nodeHandle = findNodeHandle(focused);
              if (nodeHandle) {
                inst.scrollResponderScrollNativeHandleToKeyboard(nodeHandle, 96, true);
                return;
              }
            }
            cur = cur.return;
            steps += 1;
          }
        });
      } catch {
        // Non-fatal: never interrupt user typing
      }
    };

    const showSub = Keyboard.addListener('keyboardDidShow', (e) => {
      const kbHeight = e?.endCoordinates?.height || 280;
      setTimeout(() => scrollFocusedInputIntoView(kbHeight), 60);
    });

    const willShowSub =
      Platform.OS === 'ios'
        ? Keyboard.addListener('keyboardWillShow', (e) => {
            const kbHeight = e?.endCoordinates?.height || 280;
            setTimeout(() => scrollFocusedInputIntoView(kbHeight), 40);
          })
        : null;

    return () => {
      showSub.remove();
      willShowSub?.remove();
    };
  }, []);

  return null;
}
