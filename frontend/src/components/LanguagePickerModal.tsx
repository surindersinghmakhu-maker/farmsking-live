import React, { useState } from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { useLanguage } from '@/src/store/language-context';
import { LANGUAGE_OPTIONS } from '@/src/constants/translations';
import { useExecutiveTheme } from '@/src/store/theme-context';

export function LanguagePickerModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { language, setLanguage, billsInSelectedLanguage, setBillsInSelectedLanguage, isRemoteLoading, t } = useLanguage();
  const { colors } = useExecutiveTheme();
  const [regionTab, setRegionTab] = useState<'REGIONAL' | 'WORLD'>('REGIONAL');

  const regionalOptions = LANGUAGE_OPTIONS.filter((o) => o.region !== 'WORLD');
  const worldOptions = LANGUAGE_OPTIONS.filter((o) => o.region === 'WORLD');
  const visibleOptions = regionTab === 'REGIONAL' ? regionalOptions : worldOptions;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: colors.text }]}>{t('language')}</Text>
            <TouchableOpacity style={[styles.closeBtn, { backgroundColor: colors.bg }]} onPress={onClose}>
              <Ionicons name="close" size={20} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <View style={{ flexDirection: 'row', gap: 6, marginBottom: 8 }}>
            <TouchableOpacity
              onPress={() => setRegionTab('REGIONAL')}
              style={{
                flex: 1,
                paddingVertical: 7,
                borderRadius: RADIUS.md,
                alignItems: 'center',
                backgroundColor: regionTab === 'REGIONAL' ? colors.primary : colors.bg,
                borderWidth: 1,
                borderColor: regionTab === 'REGIONAL' ? colors.primary : colors.cardBorder,
              }}
            >
              <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: regionTab === 'REGIONAL' ? '#fff' : colors.text }}>
                🇮🇳 India & Neighbors ({regionalOptions.length})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setRegionTab('WORLD')}
              style={{
                flex: 1,
                paddingVertical: 7,
                borderRadius: RADIUS.md,
                alignItems: 'center',
                backgroundColor: regionTab === 'WORLD' ? colors.primary : colors.bg,
                borderWidth: 1,
                borderColor: regionTab === 'WORLD' ? colors.primary : colors.cardBorder,
              }}
            >
              <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: regionTab === 'WORLD' ? '#fff' : colors.text }}>
                🌍 Worldwide ({worldOptions.length})
              </Text>
            </TouchableOpacity>
          </View>

          {isRemoteLoading ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 }}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: colors.textMuted }}>Loading language pack...</Text>
            </View>
          ) : null}

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 4 }}>
            {visibleOptions.map((option) => {
              const isSelected = language === option.code;
              return (
                <TouchableOpacity
                  key={option.code}
                  style={[
                    styles.optionRow,
                    {
                      backgroundColor: isSelected ? colors.primaryLight : colors.bg,
                      borderColor: isSelected ? colors.primary : colors.borderColor || colors.cardBorder,
                    },
                  ]}
                  activeOpacity={0.7}
                  onPress={async () => {
                    await setLanguage(option.code);
                    onClose();
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.optionNative, { color: isSelected ? colors.primary : colors.text }]}>
                      {option.icon} {option.nativeName}
                    </Text>
                    <Text style={[styles.optionEnglish, { color: isSelected ? colors.primary : colors.textMuted }]}>
                      {option.englishName} · {option.currencySymbol} · {option.defaultUnit}{option.isRTL ? ' · RTL' : ''}
                    </Text>
                  </View>
                  {isSelected ? <Ionicons name="checkmark-circle" size={22} color={colors.primary} /> : null}
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {language !== 'en' && (
            <View style={{ marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.cardBorder, gap: 6 }}>
              <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: colors.textMuted }}>
                {t('billsInSelectedLangLabel', 'Bills & Receipts Language')}
              </Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TouchableOpacity
                  style={{
                    flex: 1,
                    paddingVertical: 8,
                    borderRadius: RADIUS.md,
                    borderWidth: 1,
                    alignItems: 'center',
                    backgroundColor: billsInSelectedLanguage ? colors.primary : colors.bg,
                    borderColor: billsInSelectedLanguage ? colors.primary : colors.cardBorder,
                  }}
                  activeOpacity={0.8}
                  onPress={() => setBillsInSelectedLanguage(true)}
                >
                  <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: billsInSelectedLanguage ? '#ffffff' : colors.text }} numberOfLines={1}>
                    {t('billsLangOn', 'Selected Language')}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={{
                    flex: 1,
                    paddingVertical: 8,
                    borderRadius: RADIUS.md,
                    borderWidth: 1,
                    alignItems: 'center',
                    backgroundColor: !billsInSelectedLanguage ? colors.primary : colors.bg,
                    borderColor: !billsInSelectedLanguage ? colors.primary : colors.cardBorder,
                  }}
                  activeOpacity={0.8}
                  onPress={() => setBillsInSelectedLanguage(false)}
                >
                  <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: !billsInSelectedLanguage ? '#ffffff' : colors.text }} numberOfLines={1}>
                    {t('billsLangOff', 'English Only')}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    maxHeight: '80%',
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    borderWidth: 1,
    ...premiumShadow('#000000', 'lg'),
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  title: { fontSize: 16, fontFamily: FONT.extraBold },
  closeBtn: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  optionNative: { fontSize: 15, fontFamily: FONT.bold },
  optionEnglish: { fontSize: 11.5, fontFamily: FONT.medium, marginTop: 1 },
});
