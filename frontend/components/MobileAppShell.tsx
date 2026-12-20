import React, { ReactNode, useEffect, useState } from 'react';
import { View, StyleSheet, Platform, Keyboard } from 'react-native';
import { useExecutiveTheme } from '@/src/store/theme-context';

interface MobileAppShellProps {
  children: ReactNode;
}

/**
 * MobileAppShell
 * Provides root styling, theme canvas, and global Android keyboard avoidance (for Android 15 edge-to-edge).
 * - On Web: 100% full-width responsive canvas that scales naturally across laptop/PC and mobile screens.
 * - On Native Mobile: full screen container that lifts content above the soft keyboard globally.
 */
export const MobileAppShell: React.FC<MobileAppShellProps> = ({ children }) => {
  const { colors } = useExecutiveTheme();
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const showSub = Keyboard.addListener('keyboardDidShow', (e) => {
      const h = e?.endCoordinates?.height ?? 0;
      if (h > 0) setKeyboardHeight(h);
    });
    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      setKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  return (
    <View
      style={[
        styles.canvas,
        { backgroundColor: colors.bg },
        Platform.OS === 'android' && keyboardHeight > 0 ? { paddingBottom: keyboardHeight } : null,
      ]}
    >
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  canvas: {
    flex: 1,
    width: '100%',
    minHeight: '100%',
    ...(Platform.OS === 'web'
      ? ({
          minHeight: '100vh',
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
        } as any)
      : {}),
  },
});
