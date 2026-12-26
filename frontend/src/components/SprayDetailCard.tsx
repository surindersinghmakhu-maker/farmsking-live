import React, { useEffect, useMemo, useState } from 'react';
import { Image, Linking, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FONT, RADIUS, SPACING } from '@/constants/theme';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { useLanguage } from '@/src/store/language-context';
import { useRole } from '@/src/store/role-context';
import { resolveMediaUrl } from '@/src/api/client';
import { SprayScheduleItem } from '@/src/types/api';
import { useMySprayItemTemplates, useSprayItemTemplatesForMyAdvisor } from '@/src/hooks/useSprayItemTemplates';
import { DEFAULT_TASK_METHODS, findTaskMethod, loadTaskMethods, TaskMethodItem } from '@/src/utils/taskMethods';

const STATUS_META: Record<SprayScheduleItem['status'], { label: string; color: string; bg: string }> = {
  PENDING: { label: 'Pending', color: '#0369a1', bg: '#f0f9ff' },
  OVERDUE: { label: 'Overdue', color: '#b45309', bg: '#fffbeb' },
  COMPLETED: { label: 'Completed', color: '#15803d', bg: '#f0fdf4' },
  SKIPPED: { label: 'Skipped', color: '#dc2626', bg: '#fef2f2' },
};

function parseAltMeta(raw?: string | null): { name: string; photoUrl: string | null } {
  if (!raw) return { name: '', photoUrl: null };
  const m = raw.match(/\[IMG:([^\]]+)\]/);
  const photoUrl = m?.[1]?.trim() || null;
  const name = raw.replace(/\s*\[IMG:[^\]]+\]/g, '').trim();
  return { name, photoUrl };
}

/** Professional detail view for one schedule task (supports 1-20 items, per-item Qty/Unit,
 * Main + Alt1 + Alt2 photos with zoom, and an interactive checklist in EN/PA/HI). */
export function SprayDetailCard({ item }: { item: SprayScheduleItem }) {
  const { isDark } = useExecutiveTheme();
  const { language } = useLanguage();
  const { role } = useRole();
  const isPa = language === 'pa';
  const isHi = language === 'hi';
  const isAdvisor = role === 'ADVISOR' || role === 'FARM_ADVISOR' || role === 'GARDEN_ADVISOR';

  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});
  const [isChecklistOpen, setIsChecklistOpen] = useState(false);
  const [zoomUri, setZoomUri] = useState<string | null>(null);
  const [taskMethods, setTaskMethods] = useState<TaskMethodItem[]>(DEFAULT_TASK_METHODS);
  const [showHowTo, setShowHowTo] = useState(false);

  useEffect(() => {
    loadTaskMethods().then(setTaskMethods);
  }, []);

  const matchedMethod = useMemo(
    () => findTaskMethod(taskMethods, item.recommendedProduct, item.sprayType) || taskMethods[0],
    [taskMethods, item.recommendedProduct, item.sprayType],
  );

  const darkStatusMeta: Record<SprayScheduleItem['status'], { label: string; color: string; bg: string }> = {
    PENDING: { label: 'Pending', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.15)' },
    OVERDUE: { label: 'Overdue', color: '#fbbf24', bg: 'rgba(251, 191, 36, 0.15)' },
    COMPLETED: { label: 'Completed', color: '#4ade80', bg: 'rgba(74, 222, 128, 0.15)' },
    SKIPPED: { label: 'Skipped', color: '#f87171', bg: 'rgba(248, 113, 113, 0.15)' },
  };
  const statusMeta = isDark ? (darkStatusMeta[item.status] ?? darkStatusMeta.PENDING) : (STATUS_META[item.status] ?? STATUS_META.PENDING);
  const hasPrimary = !!item.recommendedProduct;
  const alternatives = [item.alternativeOption, item.alternativeOption2].filter(Boolean) as string[];
  const scheduledLabel = new Date(item.scheduledDate).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const shouldFetchTemplates = hasPrimary || Boolean(item.dosageInstructions);
  const { data: myDoseItems } = useMySprayItemTemplates(shouldFetchTemplates && isAdvisor);
  const { data: advisorDoseItems } = useSprayItemTemplatesForMyAdvisor(shouldFetchTemplates && !isAdvisor);
  const doseItems = isAdvisor ? myDoseItems : advisorDoseItems;

  // Parse 1-20 items from dosageInstructions ("Items: ...") or recommendedProduct
  const parsedItems = useMemo(() => {
    const desc = String(item.dosageInstructions || '');
    const itemsLineMatch = desc.match(/Items:\s*([^\n]+)/i);
    const sourceText = itemsLineMatch?.[1]?.trim() || item.recommendedProduct || '';
    if (!sourceText) return [];
    const tokens = sourceText
      .split(',')
      .map((s) => s.replace(/\s*\+\d+\s+more$/i, '').trim())
      .filter((s) => s && !/^\+\d+\s+more$/i.test(s));

    return tokens.map((tok, idx) => {
      const m = tok.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
      const cleanName = (m ? m[1] : tok).trim();
      const qtyUnit = m ? m[2].trim() : '';
      const tpl = (doseItems || []).find((d) => d.item.trim().toLowerCase() === cleanName.toLowerCase());
      const alt1 = parseAltMeta(tpl?.alternative1);
      const alt2 = parseAltMeta(tpl?.alternative2);
      return {
        key: `${cleanName}_${idx}`,
        cleanName,
        qtyUnit,
        mainPhoto: tpl?.photoUrl || null,
        alt1,
        alt2,
      };
    });
  }, [item.recommendedProduct, item.dosageInstructions, doseItems]);

  const checkedCount = parsedItems.filter((p) => checkedIds[p.key]).length;
  const altAdviceLabel = isPa
    ? 'ਜੇ ਨਾ ਮਿਲੇ, ਤਾਂ ਵਰਤੋ:'
    : isHi
      ? 'यदि उपलब्ध न हो, तो उपयोग करें:'
      : 'If unavailable, use:';
  const checklistTitle = isPa
    ? `ਸਮਾਨ ਦੀ ਸੂਚੀ (${checkedCount}/${parsedItems.length})`
    : isHi
      ? `सामग्री सूची (${checkedCount}/${parsedItems.length})`
      : `Items Checklist (${checkedCount}/${parsedItems.length})`;

  return (
    <View style={{ gap: 12 }}>
      <View style={styles.metaRow}>
        <View style={[styles.statusChip, { backgroundColor: statusMeta.bg }]}>
          <View style={[styles.statusDot, { backgroundColor: statusMeta.color }]} />
          <Text style={[styles.statusChipText, { color: statusMeta.color }]}>{statusMeta.label}</Text>
        </View>
        <View style={styles.metaItem}>
          <Ionicons name="calendar-outline" size={13} color="#64748b" />
          <Text style={styles.metaItemText}>{scheduledLabel}</Text>
        </View>
        {item.sprayType ? (
          <View style={styles.metaItem}>
            <Ionicons name="flask-outline" size={13} color="#64748b" />
            <Text style={styles.metaItemText}>{item.sprayType}</Text>
          </View>
        ) : null}
        {matchedMethod ? (
          <TouchableOpacity
            onPress={() => setShowHowTo(true)}
            activeOpacity={0.8}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              backgroundColor: isDark ? 'rgba(59,130,246,0.18)' : '#eff6ff',
              borderWidth: 1,
              borderColor: isDark ? 'rgba(96,165,250,0.4)' : '#bfdbfe',
              paddingHorizontal: 9,
              paddingVertical: 4,
              borderRadius: RADIUS.pill,
            }}
          >
            <Ionicons name="play-circle-outline" size={13} color={isDark ? '#60a5fa' : '#1d4ed8'} />
            <Text style={{ fontSize: 10.5, fontFamily: FONT.extraBold, color: isDark ? '#93c5fd' : '#1d4ed8' }}>
              How to Use
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {hasPrimary ? (
        <View style={[styles.primaryCard, { backgroundColor: isDark ? 'rgba(16, 185, 129, 0.12)' : '#f0fdf4', borderColor: isDark ? 'rgba(0, 255, 135, 0.3)' : '#bbf7d0' }]}>
          <Text style={styles.primaryEyebrow}>
            {isPa ? 'ਡਾਕਟਰ ਦੀ ਸਲਾਹ' : isHi ? 'डॉक्टर की सलाह' : 'Recommended Task'}
          </Text>
          <Text style={[styles.primaryProduct, { color: isDark ? '#ffffff' : '#0f172a' }]}>{item.recommendedProduct}</Text>
          {item.dosageInstructions ? (
            <View style={styles.dosageRow}>
              <Ionicons name="beaker-outline" size={13} color="#15803d" />
              <Text style={[styles.dosageText, { color: isDark ? '#a7f3d0' : '#166534' }]}>{item.dosageInstructions}</Text>
            </View>
          ) : null}
          {parsedItems.some((p) => p.mainPhoto) ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ marginTop: 8 }}
              contentContainerStyle={{ gap: 8 }}
            >
              {parsedItems.map((p) => {
                const photoUri = p.mainPhoto ? resolveMediaUrl(p.mainPhoto) || p.mainPhoto : null;
                if (!photoUri) return null;
                return (
                  <TouchableOpacity
                    key={`top_${p.key}`}
                    activeOpacity={0.85}
                    onPress={() => setZoomUri(photoUri)}
                    style={{
                      alignItems: 'center',
                      gap: 4,
                      backgroundColor: isDark ? '#0f172a' : '#ffffff',
                      padding: 5,
                      borderRadius: 8,
                      borderWidth: 1,
                      borderColor: isDark ? 'rgba(255,255,255,0.16)' : '#cbd5e1',
                      width: 78,
                    }}
                  >
                    <Image source={{ uri: photoUri }} style={{ width: 54, height: 54, borderRadius: 6 }} resizeMode="cover" />
                    <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: isDark ? '#e2e8f0' : '#0f172a', textAlign: 'center' }} numberOfLines={2}>
                      {p.cleanName}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          ) : null}
        </View>
      ) : (
        <View style={styles.missingCard}>
          <Ionicons name="alert-circle-outline" size={16} color="#b45309" />
          <Text style={styles.missingText}>No recommended item on file for this date.</Text>
        </View>
      )}

      {/* Full 1-20 Items List with Photos, Zoom, Alternatives & Checklist (Collapsible) */}
      {parsedItems.length > 0 ? (
        <View style={{ gap: 8 }}>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => setIsChecklistOpen((prev) => !prev)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingVertical: 8,
              paddingHorizontal: 10,
              borderRadius: RADIUS.md,
              backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#f8fafc',
              borderWidth: 1,
              borderColor: isDark ? 'rgba(255,255,255,0.14)' : '#e2e8f0',
            }}
          >
            <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: isDark ? '#e2e8f0' : '#0f172a' }}>
              ✅ {checklistTitle}
            </Text>
            <Ionicons
              name={isChecklistOpen ? 'chevron-up' : 'chevron-down'}
              size={16}
              color={isDark ? '#cbd5e1' : '#475569'}
            />
          </TouchableOpacity>
          {isChecklistOpen ? parsedItems.map((p, idx) => {
            const isChecked = Boolean(checkedIds[p.key]);
            const hasAlts = Boolean(p.alt1.name || p.alt2.name);
            return (
              <View
                key={p.key}
                style={{
                  borderWidth: 1,
                  borderColor: isChecked ? '#16a34a' : (isDark ? 'rgba(255,255,255,0.14)' : '#e2e8f0'),
                  backgroundColor: isChecked ? (isDark ? 'rgba(22,163,74,0.14)' : '#f0fdf4') : (isDark ? '#0f172a' : '#ffffff'),
                  borderRadius: RADIUS.md,
                  padding: 10,
                  gap: 6,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  {/* Left: Main Dose Item */}
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 150 }}>
                    <TouchableOpacity
                      onPress={() => setCheckedIds((prev) => ({ ...prev, [p.key]: !prev[p.key] }))}
                      hitSlop={6}
                    >
                      <Ionicons name={isChecked ? 'checkbox' : 'square-outline'} size={20} color={isChecked ? '#16a34a' : '#64748b'} />
                    </TouchableOpacity>

                    {p.mainPhoto ? (
                      <TouchableOpacity onPress={() => setZoomUri(resolveMediaUrl(p.mainPhoto) || p.mainPhoto)}>
                        <Image
                          source={{ uri: resolveMediaUrl(p.mainPhoto) || p.mainPhoto }}
                          style={{ width: 38, height: 38, borderRadius: 8, borderWidth: 1, borderColor: '#cbd5e1' }}
                          resizeMode="cover"
                        />
                      </TouchableOpacity>
                    ) : null}

                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: isDark ? '#ffffff' : '#0f172a', textDecorationLine: isChecked ? 'line-through' : 'none' }} numberOfLines={2}>
                        {idx + 1}. {p.cleanName}
                      </Text>
                      {p.qtyUnit ? (
                        <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#16a34a' }}>
                          {p.qtyUnit}
                        </Text>
                      ) : null}
                    </View>
                  </View>

                  {/* Right: Stacked Alt 1 & Alt 2 ("🔄 Or Buy") */}
                  {hasAlts ? (
                    <View style={{ alignItems: 'flex-end', gap: 4, maxWidth: '50%', flexShrink: 1 }}>
                      <Text style={{ fontSize: 9.5, fontFamily: FONT.extraBold, color: '#7c3aed' }}>
                        {isPa ? '🔄 ਜਾਂ ਖਰੀਦੋ:' : isHi ? '🔄 या खरीदें:' : '🔄 Or Buy:'}
                      </Text>
                      {[
                        { tag: 'Alt 1', data: p.alt1 },
                        { tag: 'Alt 2', data: p.alt2 },
                      ]
                        .filter((a) => Boolean(a.data.name))
                        .map((a) => (
                          <TouchableOpacity
                            key={a.tag}
                            activeOpacity={a.data.photoUrl ? 0.8 : 1}
                            onPress={() => {
                              if (a.data.photoUrl) setZoomUri(resolveMediaUrl(a.data.photoUrl) || a.data.photoUrl);
                            }}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 5,
                              backgroundColor: isDark ? 'rgba(124,58,237,0.16)' : '#faf5ff',
                              borderWidth: 1,
                              borderColor: isDark ? 'rgba(167,139,250,0.3)' : '#e9d5ff',
                              borderRadius: 8,
                              paddingHorizontal: 6,
                              paddingVertical: 3,
                              maxWidth: '100%',
                            }}
                          >
                            {a.data.photoUrl ? (
                              <Image
                                source={{ uri: resolveMediaUrl(a.data.photoUrl) || a.data.photoUrl }}
                                style={{ width: 20, height: 20, borderRadius: 5 }}
                                resizeMode="cover"
                              />
                            ) : null}
                            <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: isDark ? '#e9d5ff' : '#6b21a8', flexShrink: 1 }} numberOfLines={1}>
                              {a.data.name}
                            </Text>
                          </TouchableOpacity>
                        ))}
                    </View>
                  ) : null}
                </View>
              </View>
            );
          }) : null}
        </View>
      ) : null}

      {alternatives.length > 0 ? (
        <View style={[styles.altCard, !hasPrimary && styles.altCardPromoted]}>
          <View style={styles.altHeaderRow}>
            <Ionicons name="swap-horizontal-outline" size={14} color={hasPrimary ? '#1d4ed8' : '#15803d'} />
            <Text style={[styles.altEyebrow, { color: hasPrimary ? '#1d4ed8' : '#15803d' }]}>
              {hasPrimary ? altAdviceLabel : 'Use This Instead'}
            </Text>
          </View>
          {alternatives.map((alt, idx) => (
            <View key={idx} style={styles.altItemRow}>
              <View style={[styles.altBullet, { backgroundColor: hasPrimary ? '#1d4ed8' : '#15803d' }]} />
              <Text style={styles.altItemText}>{alt}</Text>
            </View>
          ))}
        </View>
      ) : !hasPrimary ? (
        <View style={styles.missingCard}>
          <Ionicons name="close-circle-outline" size={16} color="#dc2626" />
          <Text style={[styles.missingText, { color: '#b91c1c' }]}>No alternative spray has been set either. Please contact your advisor.</Text>
        </View>
      ) : null}

      {/* How to Use & Sample Video Modal */}
      <Modal visible={showHowTo} transparent animationType="fade" onRequestClose={() => setShowHowTo(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', padding: 18 }}>
          <View style={{ backgroundColor: isDark ? '#0f172a' : '#ffffff', borderRadius: RADIUS.lg, padding: 16, maxHeight: '80%', gap: 10, borderWidth: 1, borderColor: isDark ? 'rgba(255,255,255,0.12)' : '#e2e8f0' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: 15, fontFamily: FONT.extraBold, color: isDark ? '#ffffff' : '#0f172a', flex: 1 }}>
                📖 {matchedMethod?.name || 'How to Use'}
              </Text>
              <TouchableOpacity onPress={() => setShowHowTo(false)}>
                <Ionicons name="close-circle" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              <Text style={{ fontSize: 12.5, fontFamily: FONT.medium, color: isDark ? '#cbd5e1' : '#334155', lineHeight: 19 }}>
                {matchedMethod?.tips || 'Follow your advisor instructions carefully.'}
              </Text>
              {matchedMethod?.videoUrl ? (
                <TouchableOpacity
                  style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#1d4ed8', paddingVertical: 10, borderRadius: RADIUS.md }}
                  onPress={() => Linking.openURL(matchedMethod.videoUrl!)}
                >
                  <Ionicons name="play-circle" size={17} color="#ffffff" />
                  <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: '#ffffff' }}>Watch Sample Video</Text>
                </TouchableOpacity>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Fullscreen Photo Zoom Modal */}
      <Modal visible={Boolean(zoomUri)} transparent animationType="fade" onRequestClose={() => setZoomUri(null)}>
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setZoomUri(null)}
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.88)', justifyContent: 'center', alignItems: 'center', padding: 20 }}
        >
          {zoomUri ? (
            <Image source={{ uri: zoomUri }} style={{ width: '100%', maxWidth: 360, height: 360, borderRadius: 14 }} resizeMode="contain" />
          ) : null}
          <Text style={{ color: '#ffffff', fontSize: 12, fontFamily: FONT.bold, marginTop: 12 }}>Tap anywhere to close</Text>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  metaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  statusChip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: RADIUS.pill },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusChipText: { fontSize: 10.5, fontFamily: FONT.extraBold, textTransform: 'uppercase', letterSpacing: 0.3 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaItemText: { fontSize: 11.5, fontFamily: FONT.semiBold, color: '#64748b' },

  primaryCard: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    gap: 4,
  },
  primaryEyebrow: { fontSize: 10, fontFamily: FONT.extraBold, color: '#15803d', textTransform: 'uppercase', letterSpacing: 0.4 },
  primaryProduct: { fontSize: 15, fontFamily: FONT.extraBold, color: '#0f172a' },
  dosageRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  dosageText: { fontSize: 12, fontFamily: FONT.semiBold, color: '#166534', flex: 1 },

  missingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  missingText: { flex: 1, fontSize: 12, fontFamily: FONT.semiBold, color: '#92400e', lineHeight: 17 },

  altCard: {
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    gap: 6,
  },
  altCardPromoted: {
    backgroundColor: '#f0fdf4',
    borderColor: '#86efac',
  },
  altHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  altEyebrow: { fontSize: 10.5, fontFamily: FONT.extraBold, textTransform: 'uppercase', letterSpacing: 0.3 },
  altItemRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 2 },
  altBullet: { width: 6, height: 6, borderRadius: 3 },
  altItemText: { fontSize: 13.5, fontFamily: FONT.bold, color: '#0f172a', flex: 1 },
});
