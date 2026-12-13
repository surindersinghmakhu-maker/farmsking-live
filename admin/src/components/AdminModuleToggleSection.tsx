import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFeatureFlags } from '../context/FeatureFlagContext';
import { CategoryFlag, FeatureFlagsMap, SubCategoryFlag } from '../types/feature-flags';
import { ADMIN_RADIUS, ADMIN_SPACING, useAdminTheme } from '@/src/constants/adminTheme';
import { FONT } from '@/constants/theme';

/**
 * Super Admin live module switch console.
 * Refactored from HTML/Tailwind into pure React Native StyleSheet connected to
 * `useAdminTheme()` for consistent light/dark rendering across web and native.
 */
export const AdminModuleToggleSection: React.FC = () => {
  const { flags, loading, updateFlags } = useFeatureFlags();
  const theme = useAdminTheme();
  const [localFlags, setLocalFlags] = useState<FeatureFlagsMap | null>(flags);
  const [saving, setSaving] = useState<boolean>(false);
  const [expandedCats, setExpandedCats] = useState<Record<string, boolean>>({
    shopping: true,
    telephony_comm: true,
    farmer_operations: true,
  });

  useEffect(() => {
    if (flags) {
      setLocalFlags(flags);
    }
  }, [flags]);

  const notify = (title: string, message: string) => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.alert(`${title}\n${message}`);
    } else {
      Alert.alert(title, message);
    }
  };

  if (loading || !localFlags) {
    return (
      <View
        style={[
          styles.loadingCard,
          { backgroundColor: theme.cardBg, borderColor: theme.cardBorder },
        ]}
      >
        <ActivityIndicator size="small" color={theme.primary} />
        <Text style={[styles.loadingText, { color: theme.textMuted }]}>
          Loading module switches...
        </Text>
      </View>
    );
  }

  const toggleCategory = (catKey: string) => {
    const currentCat = localFlags[catKey];
    if (!currentCat) return;
    setLocalFlags({
      ...localFlags,
      [catKey]: { ...currentCat, enabled: !currentCat.enabled },
    });
  };

  const toggleSubCategory = (catKey: string, subKey: string) => {
    const currentCat = localFlags[catKey];
    const currentSub = currentCat?.subCategories?.[subKey];
    if (!currentCat || !currentSub) return;

    setLocalFlags({
      ...localFlags,
      [catKey]: {
        ...currentCat,
        subCategories: {
          ...currentCat.subCategories,
          [subKey]: { ...currentSub, enabled: !currentSub.enabled },
        },
      },
    });
  };

  const toggleAccordion = (catKey: string) => {
    setExpandedCats((prev) => ({ ...prev, [catKey]: !prev[catKey] }));
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      await updateFlags(localFlags);
      notify('Saved', 'Module settings updated successfully.');
    } catch {
      notify('Error', 'Could not save module settings. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: theme.cardBg, borderColor: theme.cardBorder },
      ]}
    >
      {/* Header Row */}
      <View style={[styles.headerRow, { borderBottomColor: theme.cardBorder }]}>
        <View style={{ flex: 1, minWidth: 200 }}>
          <View
            style={[
              styles.badge,
              { backgroundColor: theme.primarySoft, borderColor: theme.primary },
            ]}
          >
            <Ionicons name="shield-checkmark" size={12} color={theme.primary} />
            <Text style={[styles.badgeText, { color: theme.primary }]}>
              SYSTEM MODULES
            </Text>
          </View>
          <Text style={[styles.heading, { color: theme.text }]}>
            Live Module Switches
          </Text>
          <Text style={[styles.subHeading, { color: theme.textMuted }]}>
            Turn app categories and features ON or OFF live.
          </Text>
        </View>

        <TouchableOpacity
          style={[
            styles.saveBtn,
            { backgroundColor: theme.primary, opacity: saving ? 0.7 : 1 },
          ]}
          activeOpacity={0.85}
          disabled={saving}
          onPress={() => void handleSave()}
        >
          {saving ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <Ionicons name="save-outline" size={16} color="#ffffff" />
          )}
          <Text style={styles.saveBtnText}>
            {saving ? 'Saving...' : 'Save Changes'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Categories List */}
      <View style={styles.list}>
        {Object.entries(localFlags).map(([catKey, category]: [string, CategoryFlag]) => {
          const isExpanded = !!expandedCats[catKey];
          const subEntries = Object.entries(category.subCategories || {});
          const activeSubCount = subEntries.filter(
            ([, sub]: [string, SubCategoryFlag]) => sub.enabled,
          ).length;

          return (
            <View
              key={catKey}
              style={[
                styles.catCard,
                {
                  backgroundColor: theme.innerBg,
                  borderColor: theme.cardBorder,
                  opacity: category.enabled ? 1 : 0.75,
                },
              ]}
            >
              <View style={styles.catHeader}>
                <TouchableOpacity
                  style={styles.catTitleWrap}
                  activeOpacity={0.75}
                  onPress={() => toggleAccordion(catKey)}
                >
                  <Ionicons
                    name={isExpanded ? 'chevron-down' : 'chevron-forward'}
                    size={18}
                    color={theme.textMuted}
                  />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.catTitle, { color: theme.text }]} numberOfLines={1}>
                      {category.nameEn || category.namePa}
                    </Text>
                    <Text style={[styles.catMeta, { color: theme.textMuted }]}>
                      {activeSubCount} / {subEntries.length} active
                    </Text>
                  </View>
                </TouchableOpacity>

                <View style={styles.catSwitchWrap}>
                  <View
                    style={[
                      styles.statusPill,
                      {
                        backgroundColor: category.enabled
                          ? theme.primarySoft
                          : theme.dangerSoft,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusPillText,
                        { color: category.enabled ? theme.primary : theme.danger },
                      ]}
                    >
                      {category.enabled ? 'ON' : 'OFF'}
                    </Text>
                  </View>
                  <Switch
                    value={category.enabled}
                    onValueChange={() => toggleCategory(catKey)}
                    trackColor={{ false: '#64748b', true: theme.primary }}
                    thumbColor="#ffffff"
                  />
                </View>
              </View>

              {isExpanded && subEntries.length > 0 ? (
                <View style={[styles.subGrid, { borderTopColor: theme.cardBorder }]}>
                  {subEntries.map(([subKey, subItem]: [string, SubCategoryFlag]) => {
                    const isSubOn = category.enabled && subItem.enabled;
                    return (
                      <View
                        key={subKey}
                        style={[
                          styles.subCard,
                          {
                            backgroundColor: theme.surface,
                            borderColor: theme.cardBorder,
                            opacity: isSubOn ? 1 : 0.65,
                          },
                        ]}
                      >
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text
                            style={[styles.subTitle, { color: theme.text }]}
                            numberOfLines={1}
                          >
                            {subItem.nameEn || subItem.namePa}
                          </Text>
                        </View>
                        <Switch
                          value={isSubOn}
                          disabled={!category.enabled}
                          onValueChange={() => toggleSubCategory(catKey, subKey)}
                          trackColor={{ false: '#64748b', true: theme.primary }}
                          thumbColor="#ffffff"
                        />
                      </View>
                    );
                  })}
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  loadingCard: {
    padding: ADMIN_SPACING.xl,
    borderRadius: ADMIN_RADIUS.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: ADMIN_SPACING.sm,
  },
  loadingText: {
    fontSize: 13,
    fontFamily: FONT.medium,
  },
  container: {
    borderRadius: ADMIN_RADIUS.lg,
    borderWidth: 1,
    padding: ADMIN_SPACING.lg,
    gap: ADMIN_SPACING.lg,
  },
  headerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: ADMIN_SPACING.md,
    paddingBottom: ADMIN_SPACING.md,
    borderBottomWidth: 1,
  },
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: ADMIN_RADIUS.pill,
    borderWidth: 1,
    marginBottom: 6,
  },
  badgeText: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
    letterSpacing: 0.4,
  },
  heading: {
    fontSize: 18,
    fontFamily: FONT.extraBold,
  },
  subHeading: {
    fontSize: 12.5,
    fontFamily: FONT.medium,
    marginTop: 2,
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: ADMIN_RADIUS.md,
  },
  saveBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontFamily: FONT.bold,
  },
  list: {
    gap: ADMIN_SPACING.md,
  },
  catCard: {
    borderRadius: ADMIN_RADIUS.md,
    borderWidth: 1,
    overflow: 'hidden',
  },
  catHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: ADMIN_SPACING.sm,
    padding: ADMIN_SPACING.md,
  },
  catTitleWrap: {
    flex: 1,
    minWidth: 160,
    flexDirection: 'row',
    alignItems: 'center',
    gap: ADMIN_SPACING.sm,
  },
  catTitle: {
    fontSize: 14.5,
    fontFamily: FONT.bold,
  },
  catMeta: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    marginTop: 1,
  },
  catSwitchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ADMIN_SPACING.sm,
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: ADMIN_RADIUS.pill,
  },
  statusPillText: {
    fontSize: 10.5,
    fontFamily: FONT.extraBold,
  },
  subGrid: {
    borderTopWidth: 1,
    padding: ADMIN_SPACING.md,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: ADMIN_SPACING.sm,
  },
  subCard: {
    flexGrow: 1,
    flexBasis: 220,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: ADMIN_SPACING.sm,
    paddingHorizontal: ADMIN_SPACING.md,
    paddingVertical: 10,
    borderRadius: ADMIN_RADIUS.md,
    borderWidth: 1,
  },
  subTitle: {
    fontSize: 13,
    fontFamily: FONT.semiBold,
  },
});
