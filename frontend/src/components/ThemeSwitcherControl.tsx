import React, { useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  EXECUTIVE_THEME_CONFIG,
  ExecutiveTheme,
  THEME_ORDER,
  useExecutiveTheme,
} from '@/src/store/theme-context';

interface ThemeSwitcherControlProps {
  compact?: boolean;
}

export function ThemeSwitcherControl({ compact = false }: ThemeSwitcherControlProps) {
  const {
    executiveTheme,
    setExecutiveTheme,
    cycleNextTheme,
    resetToDefaultTheme,
    colors,
    isDark,
  } = useExecutiveTheme();
  const [previewOpen, setPreviewOpen] = useState(false);

  const lightThemes = THEME_ORDER.filter((id) => !EXECUTIVE_THEME_CONFIG[id].isDark);
  const darkThemes = THEME_ORDER.filter((id) => EXECUTIVE_THEME_CONFIG[id].isDark);

  const renderThemeTile = (id: ExecutiveTheme) => {
    const cfg = EXECUTIVE_THEME_CONFIG[id];
    const isActive = executiveTheme === id;

    return (
      <TouchableOpacity
        key={id}
        activeOpacity={0.8}
        onPress={() => setExecutiveTheme(id, { showFeedback: true })}
        accessibilityRole="button"
        accessibilityLabel={`Select ${cfg.name} theme`}
        accessibilityState={{ selected: isActive }}
        style={[
          styles.themeTile,
          {
            backgroundColor: colors.tokens.surfaceSecondary,
            borderColor: isActive ? colors.primary : colors.cardBorder,
            borderWidth: isActive ? 2 : 1,
          },
        ]}
      >
        <View style={styles.swatchRow}>
          <View style={[styles.swatchCircle, { backgroundColor: cfg.bg, borderColor: colors.cardBorder }]} />
          <View style={[styles.swatchCircle, { backgroundColor: cfg.cardBg, borderColor: colors.cardBorder }]} />
          <View style={[styles.swatchCircle, { backgroundColor: cfg.primary, borderColor: 'transparent' }]} />
          <View style={{ flex: 1 }} />
          {isActive ? (
            <Ionicons name="checkmark-circle" size={16} color={colors.primary} />
          ) : (
            <View
              style={[
                styles.modeBadge,
                { backgroundColor: cfg.isDark ? 'rgba(15,23,42,0.75)' : 'rgba(226,232,240,0.85)' },
              ]}
            >
              <Text style={[styles.modeBadgeText, { color: cfg.isDark ? '#e2e8f0' : '#334155' }]}>
                {cfg.isDark ? 'DARK' : 'LIGHT'}
              </Text>
            </View>
          )}
        </View>
        <Text style={[styles.themeName, { color: colors.text }]} numberOfLines={1}>
          {cfg.name}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.wrapper}>
      {/* One-Tap Cycle Button */}
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={cycleNextTheme}
        accessibilityRole="button"
        accessibilityLabel={`Switch theme (Current: ${colors.name})`}
        style={[
          styles.controlBtn,
          compact ? styles.controlBtnCompact : styles.controlBtnRegular,
          {
            backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : colors.tokens.surfaceSecondary,
            borderColor: colors.cardBorder,
          },
        ]}
      >
        <Ionicons
          name={colors.icon}
          size={15}
          color={isDark ? colors.primary : colors.primary}
        />
        {!compact && (
          <Text style={[styles.btnLabel, { color: colors.text }]} numberOfLines={1}>
            {colors.shortName || colors.name}
          </Text>
        )}
      </TouchableOpacity>

      {/* Live Preview Panel Trigger */}
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => setPreviewOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="Open live theme preview panel"
        style={[
          styles.previewIconBtn,
          compact && styles.previewIconBtnCompact,
          {
            backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : colors.tokens.surfaceSecondary,
            borderColor: colors.cardBorder,
          },
        ]}
      >
        <Ionicons name="color-palette-outline" size={16} color={colors.primary} />
      </TouchableOpacity>

      {/* Compact Live Theme Preview Modal */}
      <Modal
        visible={previewOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setPreviewOpen(false)}>
          <Pressable
            style={[
              styles.panel,
              {
                backgroundColor: colors.tokens.modalBg,
                borderColor: colors.cardBorder,
              },
            ]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={[styles.panelHeader, { borderBottomColor: colors.tokens.borderSecondary }]}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.panelTitle, { color: colors.text }]}>Theme Studio</Text>
                <Text style={[styles.panelSubtitle, { color: colors.textMuted }]} numberOfLines={1}>
                  {THEME_ORDER.length} themes available · Active: {colors.shortName || colors.name}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setPreviewOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Close theme preview"
                style={[styles.closeBtn, { backgroundColor: colors.tokens.surfaceSecondary }]}
              >
                <Ionicons name="close" size={18} color={colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.scrollArea}
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
            >
              <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
                LIGHT THEMES ({lightThemes.length})
              </Text>
              <View style={styles.grid}>{lightThemes.map(renderThemeTile)}</View>

              <Text style={[styles.sectionLabel, { color: colors.textMuted, marginTop: 12 }]}>
                DARK THEMES ({darkThemes.length})
              </Text>
              <View style={styles.grid}>{darkThemes.map(renderThemeTile)}</View>
            </ScrollView>

            <View style={[styles.panelFooter, { borderTopColor: colors.tokens.borderSecondary }]}>
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={resetToDefaultTheme}
                style={[
                  styles.footerBtn,
                  {
                    backgroundColor: colors.tokens.surfaceSecondary,
                    borderColor: colors.cardBorder,
                  },
                ]}
              >
                <Ionicons name="refresh-outline" size={15} color={colors.text} />
                <Text style={[styles.footerBtnText, { color: colors.text }]}>Reset to Default</Text>
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={cycleNextTheme}
                style={[styles.footerBtn, { backgroundColor: colors.primary, borderColor: colors.primary }]}
              >
                <Ionicons name="arrow-forward-circle-outline" size={15} color={colors.btnText} />
                <Text style={[styles.footerBtnText, { color: colors.btnText }]}>Next Theme</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  controlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    minHeight: 34,
  },
  controlBtnRegular: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    maxWidth: 148,
  },
  controlBtnCompact: {
    width: 34,
    height: 34,
    paddingHorizontal: 0,
  },
  btnLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  previewIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewIconBtnCompact: {
    width: 32,
    height: 32,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  panel: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '82%',
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    ...(Platform.OS === 'web'
      ? { boxShadow: '0 20px 50px rgba(0, 0, 0, 0.35)' }
      : { elevation: 12 }),
  },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  panelTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  panelSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollArea: {
    flexGrow: 0,
  },
  scrollContent: {
    padding: 14,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginBottom: 8,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  themeTile: {
    width: '48.5%',
    minWidth: 136,
    flexGrow: 1,
    borderRadius: 12,
    padding: 10,
    gap: 8,
  },
  swatchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  swatchCircle: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1,
  },
  modeBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  modeBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  themeName: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  panelFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  footerBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 38,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  footerBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
});
