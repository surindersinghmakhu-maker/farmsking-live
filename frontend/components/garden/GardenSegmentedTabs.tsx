import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { FONT, RADIUS } from '@/constants/theme';

export type GardenMainTab = 'PLANTS' | 'TREES' | 'SPACES';

interface GardenSegmentedTabsProps {
  activeTab: GardenMainTab;
  onSelect: (tab: GardenMainTab) => void;
  counts: { plants: number; trees: number; spaces: number };
  isDark: boolean;
}

/**
 * 1-word segmented tab bar: Plants | Trees | Spaces.
 */
export const GardenSegmentedTabs: React.FC<GardenSegmentedTabsProps> = ({
  activeTab,
  onSelect,
  counts,
  isDark,
}) => {
  const tabs: { key: GardenMainTab; label: string }[] = [
    { key: 'PLANTS', label: `Plants (${counts.plants})` },
    { key: 'TREES', label: `Trees (${counts.trees})` },
    { key: 'SPACES', label: `Spaces (${counts.spaces})` },
  ];

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: isDark ? '#111827' : '#e2e8f0',
          borderColor: isDark ? 'rgba(255,255,255,0.08)' : '#cbd5e1',
        },
      ]}
    >
      {tabs.map((t) => {
        const active = activeTab === t.key;
        return (
          <TouchableOpacity
            key={t.key}
            activeOpacity={0.85}
            onPress={() => onSelect(t.key)}
            style={[
              styles.tab,
              active && { backgroundColor: '#16a34a' },
            ]}
          >
            <Text
              style={[
                styles.label,
                { color: active ? '#ffffff' : isDark ? '#94a3b8' : '#475569' },
              ]}
              numberOfLines={1}
            >
              {t.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    gap: 4,
  },
  tab: {
    flex: 1,
    minHeight: 40,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  label: {
    fontSize: 12.5,
    fontFamily: FONT.extraBold,
  },
});
