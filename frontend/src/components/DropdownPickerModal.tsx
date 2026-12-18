import React, { useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { FONT, RADIUS, premiumShadow } from '@/constants/theme';
import { useExecutiveTheme } from '@/src/store/theme-context';

export interface DropdownOption<T = string> {
  value: T;
  label: string;
  subtitle?: string;
  badge?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  color?: string;
}

interface DropdownPickerModalProps<T = string> {
  visible: boolean;
  title: string;
  options: DropdownOption<T>[];
  selectedValue?: T | null;
  onSelect: (option: DropdownOption<T>) => void;
  onClose: () => void;
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyText?: string;
}

/**
 * Unified overlay dropdown picker modal for Web & Native Mobile.
 * Prevents z-index stacking bugs, layout shifting, and unclosable inline menus.
 */
export function DropdownPickerModal<T = string>({
  visible,
  title,
  options,
  selectedValue,
  onSelect,
  onClose,
  searchable = false,
  searchPlaceholder = 'Search...',
  emptyText = 'No options available.',
}: DropdownPickerModalProps<T>) {
  const { colors, isDark } = useExecutiveTheme();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.subtitle && o.subtitle.toLowerCase().includes(q)) ||
        (o.badge && o.badge.toLowerCase().includes(q)),
    );
  }, [options, query]);

  const handleClose = () => {
    setQuery('');
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
        <View
          style={[
            styles.card,
            {
              backgroundColor: isDark ? colors.cardBg : '#ffffff',
              borderColor: isDark ? colors.cardBorder : '#cbd5e1',
            },
            premiumShadow(isDark ? '#000000' : '#0f172a', 'lg'),
          ]}
        >
          <View style={[styles.header, { borderBottomColor: isDark ? colors.cardBorder : '#e2e8f0' }]}>
            <Text style={[styles.title, { color: isDark ? '#ffffff' : '#0f172a' }]} numberOfLines={1}>
              {title}
            </Text>
            <TouchableOpacity
              onPress={handleClose}
              style={[styles.closeBtn, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#f1f5f9' }]}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="close" size={18} color={isDark ? '#cbd5e1' : '#475569'} />
            </TouchableOpacity>
          </View>

          {searchable ? (
            <View
              style={[
                styles.searchRow,
                {
                  backgroundColor: isDark ? '#0b1329' : '#f8fafc',
                  borderColor: isDark ? colors.cardBorder : '#cbd5e1',
                },
              ]}
            >
              <Ionicons name="search" size={15} color={isDark ? '#94a3b8' : '#64748b'} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder={searchPlaceholder}
                placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                style={[styles.searchInput, { color: isDark ? '#ffffff' : '#0f172a' }]}
                autoFocus={Platform.OS === 'web'}
              />
              {query.length > 0 ? (
                <TouchableOpacity onPress={() => setQuery('')}>
                  <Ionicons name="close-circle" size={16} color="#94a3b8" />
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}

          <ScrollView style={styles.list} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {filtered.length === 0 ? (
              <Text style={[styles.emptyText, { color: isDark ? '#94a3b8' : '#64748b' }]}>{emptyText}</Text>
            ) : (
              filtered.map((opt, idx) => {
                const isSelected = selectedValue !== undefined && selectedValue !== null && opt.value === selectedValue;
                return (
                  <TouchableOpacity
                    key={`${String(opt.value)}_${idx}`}
                    activeOpacity={0.8}
                    onPress={() => {
                      if (Platform.OS !== 'web') {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      }
                      setQuery('');
                      onSelect(opt);
                      onClose();
                    }}
                    style={[
                      styles.optionRow,
                      {
                        backgroundColor: isSelected
                          ? isDark
                            ? 'rgba(22, 163, 74, 0.2)'
                            : '#f0fdf4'
                          : isDark
                          ? '#0b1329'
                          : '#f8fafc',
                        borderColor: isSelected ? '#16a34a' : isDark ? colors.cardBorder : '#e2e8f0',
                      },
                    ]}
                  >
                    {opt.icon ? (
                      <Ionicons
                        name={opt.icon}
                        size={17}
                        color={isSelected ? '#16a34a' : opt.color || (isDark ? '#94a3b8' : '#475569')}
                      />
                    ) : null}
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text
                        style={[
                          styles.optionLabel,
                          { color: isSelected ? colors.primary : isDark ? '#ffffff' : '#0f172a' },
                        ]}
                        numberOfLines={1}
                      >
                        {opt.label}
                      </Text>
                      {opt.subtitle ? (
                        <Text style={[styles.optionSub, { color: isDark ? '#94a3b8' : '#64748b' }]} numberOfLines={1}>
                          {opt.subtitle}
                        </Text>
                      ) : null}
                    </View>
                    {opt.badge ? (
                      <View
                        style={[
                          styles.badge,
                          { backgroundColor: isDark ? 'rgba(37, 99, 235, 0.2)' : '#eff6ff' },
                        ]}
                      >
                        <Text style={[styles.badgeText, { color: isDark ? '#60a5fa' : '#1d4ed8' }]} numberOfLines={1}>
                          {opt.badge}
                        </Text>
                      </View>
                    ) : null}
                    {isSelected ? <Ionicons name="checkmark-circle" size={18} color={colors.primary} /> : null}
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '75%',
    borderRadius: RADIUS.lg,
    borderWidth: 1.2,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 10,
  },
  title: {
    flex: 1,
    fontSize: 15,
    fontFamily: FONT.extraBold,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 12,
    marginTop: 10,
    paddingHorizontal: 10,
    height: 40,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    fontFamily: FONT.medium,
  },
  list: {
    padding: 12,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    minHeight: 44,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    marginBottom: 8,
  },
  optionLabel: {
    fontSize: 13,
    fontFamily: FONT.bold,
  },
  optionSub: {
    fontSize: 11,
    fontFamily: FONT.medium,
    marginTop: 1,
  },
  badge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    maxWidth: 110,
  },
  badgeText: {
    fontSize: 10,
    fontFamily: FONT.bold,
  },
  emptyText: {
    fontSize: 12.5,
    fontFamily: FONT.medium,
    textAlign: 'center',
    paddingVertical: 20,
  },
});
