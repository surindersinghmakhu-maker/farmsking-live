import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useExecutiveTheme } from '@/src/store/theme-context';

interface ThemeSwitcherControlProps {
  compact?: boolean;
}

export function ThemeSwitcherControl({ compact = false }: ThemeSwitcherControlProps) {
  const { setThemeMode, isDark } = useExecutiveTheme();

  return (
    <View style={styles.wrapper}>
      {/* Button 1: Dark / Light Toggle */}
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => setThemeMode(isDark ? 'LIGHT' : 'DARK')}
        accessibilityRole="button"
        accessibilityLabel={`Switch to ${isDark ? 'Light' : 'Dark'} mode`}
        style={[
          styles.iconBtn,
          compact && styles.iconBtnCompact,
          {
            backgroundColor: isDark ? 'rgba(255,255,255,0.10)' : '#ffffff',
            borderColor: isDark ? 'rgba(114,203,138,0.35)' : '#d4e8d7',
          },
        ]}
      >
        <Ionicons
          name={isDark ? 'sunny' : 'moon'}
          size={16}
          color={isDark ? '#facc15' : '#0f172a'}
        />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnCompact: {
    width: 32,
    height: 32,
  },
});
