import React, { useMemo, useState, useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform, Alert, Image, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FONT, RADIUS, premiumShadow } from '@/constants/theme';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { useLanguage } from '@/src/store/language-context';
import { useSprayScheduleForCrop, useUpdateSprayScheduleItem } from '@/src/hooks/useSpraySchedules';
import { useSchedulesForCropCycle, useUpdateSchedule } from '@/src/hooks/useCropActivitySchedules';
import { useSprayItemTemplatesForMyAdvisor } from '@/src/hooks/useSprayItemTemplates';
import { resolveMediaUrl } from '@/src/api/client';
import { SprayScheduleItem } from '@/src/types/api';
import { showAppToast } from '@/src/components/GlobalToastHost';

function toLocalCalendarDate(value: string): Date {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})T00:00:00/);
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  const d = new Date(value);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Which of the 3 outcome colors a completed/skipped spray item earns, based on how close its last
 * update landed to the originally scheduled date (>3 days late = delayed blue, SKIPPED = red, <=3 days = green). */
export function pastSprayOutcome(item: SprayScheduleItem, isDark = false): { color: string; bg: string; border: string; label: string } {
  if (isDark) {
    if (item.status === 'SKIPPED') return { color: '#f87171', bg: 'rgba(220, 38, 38, 0.15)', border: 'rgba(220, 38, 38, 0.35)', label: 'Skipped' };
    const scheduled = toLocalCalendarDate(item.scheduledDate);
    const updated = new Date(item.updatedAt);
    updated.setHours(0, 0, 0, 0);
    const diffDays = Math.round((updated.getTime() - scheduled.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays > 3) return { color: '#60a5fa', bg: 'rgba(37, 99, 235, 0.15)', border: 'rgba(37, 99, 235, 0.35)', label: 'Delayed' };
    return { color: '#4ade80', bg: 'rgba(22, 163, 74, 0.15)', border: 'rgba(22, 163, 74, 0.35)', label: 'Completed' };
  }
  if (item.status === 'SKIPPED') {
    return { color: '#dc2626', bg: '#fef2f2', border: '#fecaca', label: 'Skipped' };
  }
  const scheduled = toLocalCalendarDate(item.scheduledDate);
  const updated = new Date(item.updatedAt);
  updated.setHours(0, 0, 0, 0);
  const diffDays = Math.round((updated.getTime() - scheduled.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays > 3) {
    return { color: '#2563eb', bg: '#eff6ff', border: '#bfdbfe', label: 'Delayed' };
  }
  return { color: '#16a34a', bg: '#f0fdf4', border: '#bbf7d0', label: 'Completed' };
}

/** Two-card spray-schedule summary for one crop cycle: a "Previous Schedule" card (last completed/skipped
 * item, color-coded by how on-time it was) and a highlighted "Upcoming Schedule" card (next pending item).
 * Includes Mark as Done & Skip action buttons for items due Today or up to 5 days late.
 * Automatically marks items as SKIPPED on the 6th day (after 5 days late).
 * Shared between the farmer's "My Advisor" view and the advisor's "Farmers" roster. */
export function SprayScheduleCards({
  cropCycleId,
  accentColor,
  onViewDetail,
  onPromptRating,
}: {
  cropCycleId: string;
  accentColor: string;
  onViewDetail: (item: SprayScheduleItem) => void;
  onPromptRating?: (cropCycleId: string) => void;
}) {
  const { colors, isDark } = useExecutiveTheme();
  const { t } = useLanguage();
  const { data: itemsRaw } = useSprayScheduleForCrop(cropCycleId);
  const { data: activitySchedulesRaw } = useSchedulesForCropCycle(cropCycleId);
  const { data: advisorDoseItems } = useSprayItemTemplatesForMyAdvisor(true);
  const updateItemMutation = useUpdateSprayScheduleItem();
  const updateActivityMutation = useUpdateSchedule();

  const items = useMemo(() => {
    const sprayList = (itemsRaw ?? []).map((item) => ({ ...item, _source: 'SPRAY_SCHEDULE' as const }));
    const activityList = (activitySchedulesRaw ?? []).map((task) => ({
      id: task.id,
      cropCycleId: task.cropCycleId,
      scheduledDate: task.scheduledDate,
      sprayType: task.activityType || 'TASK',
      recommendedProduct: task.title || task.activityType || 'Task',
      dosageInstructions: task.description || '',
      alternativeOption: null,
      alternativeOption2: null,
      status: (String(task.status) === 'DELAYED' ? 'OVERDUE' : task.status) as SprayScheduleItem['status'],
      updatedAt: task.updatedAt || task.createdAt || task.scheduledDate,
      createdAt: task.createdAt || task.scheduledDate,
      _source: 'ACTIVITY_SCHEDULE' as const,
    })) as unknown as Array<SprayScheduleItem & { _source: 'SPRAY_SCHEDULE' | 'ACTIVITY_SCHEDULE' }>;

    return [...sprayList, ...activityList].sort(
      (a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime(),
    );
  }, [itemsRaw, activitySchedulesRaw]);
  const [isAltRevealed, setIsAltRevealed] = useState(false);
  const [showMoreUpcoming, setShowMoreUpcoming] = useState(false);

  const autoSkippedIdsRef = useRef<Set<string>>(new Set());

  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  // Keep delayed task pending for up to 3 days (hiding upcoming), UNLESS an upcoming task is < 3 days away (<= 2 days),
  // in which case auto-skip the delayed task so the upcoming task is shown immediately.
  const shouldAutoSkipDelayed = useMemo(() => {
    const DAY_MS = 1000 * 60 * 60 * 24;
    const nextFutureTask = items.find((i) => {
      if (i.status !== 'PENDING' && i.status !== 'OVERDUE') return false;
      const diffDays = Math.round((toLocalCalendarDate(i.scheduledDate).getTime() - today.getTime()) / DAY_MS);
      return diffDays >= 0;
    });
    const daysUntilNext = nextFutureTask
      ? Math.round((toLocalCalendarDate(nextFutureTask.scheduledDate).getTime() - today.getTime()) / DAY_MS)
      : Infinity;

    return (item: (typeof items)[number]) => {
      if (item.status !== 'PENDING' && item.status !== 'OVERDUE') return false;
      const daysLate = Math.round((today.getTime() - toLocalCalendarDate(item.scheduledDate).getTime()) / DAY_MS);
      if (daysLate <= 0) return false;
      if (daysLate > 3) return true;
      return daysUntilNext <= 2;
    };
  }, [items, today]);

  const processedItems = useMemo(() => {
    return items.map((item) => (shouldAutoSkipDelayed(item) ? { ...item, status: 'SKIPPED' as const } : item));
  }, [items, shouldAutoSkipDelayed]);

  // Persist auto-skipped items to backend DB once per item
  useEffect(() => {
    if (!items.length) return;
    items.forEach((item: any) => {
      if (shouldAutoSkipDelayed(item) && !autoSkippedIdsRef.current.has(item.id)) {
        autoSkippedIdsRef.current.add(item.id);
        if (item._source === 'ACTIVITY_SCHEDULE') {
          updateActivityMutation.mutate({ id: item.id, payload: { status: 'SKIPPED' } });
        } else {
          updateItemMutation.mutate({ id: item.id, payload: { status: 'SKIPPED' } });
        }
      }
    });
  }, [items, shouldAutoSkipDelayed]);

  if (items.length === 0) {
    return (
      <View style={[styles.linkBtn, { borderColor: accentColor, backgroundColor: accentColor + '14', justifyContent: 'center' }]}>
        <Ionicons name="flask-outline" size={14} color={accentColor} />
        <Text style={[styles.linkText, { color: accentColor }]}>No schedule available</Text>
      </View>
    );
  }

  const upcomingIdx = processedItems.findIndex((i) => i.status === 'PENDING' || i.status === 'OVERDUE');
  const upcoming = upcomingIdx === -1 ? null : processedItems[upcomingIdx];
  const laterUpcoming =
    upcomingIdx === -1
      ? []
      : processedItems.slice(upcomingIdx + 1).filter((i) => i.status === 'PENDING' || i.status === 'OVERDUE');
  const pastItems = upcomingIdx === -1 ? processedItems : processedItems.slice(0, upcomingIdx);
  const previous = pastItems.length > 0 ? pastItems[pastItems.length - 1] : null;

  const upcomingDaysLate = upcoming
    ? Math.round((today.getTime() - toLocalCalendarDate(upcoming.scheduledDate).getTime()) / (1000 * 60 * 60 * 24))
    : -1;

  const upcomingDiffDays = upcoming
    ? Math.round((toLocalCalendarDate(upcoming.scheduledDate).getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
    : 0;
  const upcomingDateLabel = upcoming
    ? toLocalCalendarDate(upcoming.scheduledDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : '';
  const upcomingPendingLabel =
    upcoming?.status === 'OVERDUE' || upcomingDaysLate > 0
      ? `Pending · ${upcomingDaysLate}d Late`
      : upcomingDiffDays === 0
        ? 'Today'
        : `${upcomingDiffDays} Days Left`;

  const previousOutcome = previous ? pastSprayOutcome(previous) : null;
  const previousDateLabel = previous ? toLocalCalendarDate(previous.scheduledDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : '';

  const hasAlt = !!(upcoming?.alternativeOption || upcoming?.alternativeOption2);
  const altText = upcoming ? [upcoming.alternativeOption, upcoming.alternativeOption2].filter(Boolean).join(', ') : '';
  const upcomingItemsCount = (() => {
    if (!upcoming) return 0;
    const desc = String(upcoming.dosageInstructions || '');
    const itemsLineMatch = desc.match(/Items:\s*([^\n]+)/i);
    const sourceText = itemsLineMatch?.[1]?.trim() || '';
    if (!sourceText) return 0;
    return sourceText
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s && !/^\+\d+\s+more$/i.test(s)).length;
  })();
  const upcomingDosePhotos = useMemo(() => {
    if (!upcoming) return [];
    const desc = String(upcoming.dosageInstructions || '');
    const itemsLineMatch = desc.match(/Items:\s*([^\n]+)/i);
    const sourceText = itemsLineMatch?.[1]?.trim() || upcoming.recommendedProduct || '';
    if (!sourceText) return [];
    const tokens = sourceText
      .split(',')
      .map((s) => s.replace(/\s*\+\d+\s+more$/i, '').trim())
      .filter((s) => s && !/^\+\d+\s+more$/i.test(s));
    return tokens.map((tok, idx) => {
      const m = tok.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
      const cleanName = (m ? m[1] : tok).trim();
      const tpl = (advisorDoseItems || []).find((d) => d.item.trim().toLowerCase() === cleanName.toLowerCase());
      const photoUrl = tpl?.photoUrl ? resolveMediaUrl(tpl.photoUrl) || tpl.photoUrl : null;
      return { key: `${cleanName}_${idx}`, label: tok, photoUrl };
    });
  }, [upcoming, advisorDoseItems]);

  const upcomingSummaryTitle = (() => {
    if (!upcoming) return 'Spray Item';
    if (upcomingItemsCount > 0) {
      const taskLabel = upcoming.sprayType && String(upcoming.sprayType) !== 'TASK' ? String(upcoming.sprayType) : 'Task';
      return `${taskLabel} · ${upcomingItemsCount} ${upcomingItemsCount === 1 ? 'Item' : 'Items'}`;
    }
    return upcoming.recommendedProduct || 'Spray Item';
  })();
  const webHoverProps =
    Platform.OS === 'web'
      ? { onMouseEnter: () => setIsAltRevealed(true), onMouseLeave: () => setIsAltRevealed(false) }
      : {};

  const handleMarkDone = async (item: any, daysLate: number) => {
    try {
      if (item._source === 'ACTIVITY_SCHEDULE') {
        await updateActivityMutation.mutateAsync({ id: item.id, payload: { status: 'COMPLETED' } });
      } else {
        await updateItemMutation.mutateAsync({
          id: item.id,
          payload: { status: 'COMPLETED' },
        });
      }
      if (onPromptRating) {
        onPromptRating(cropCycleId);
      } else {
        const note = daysLate > 3 ? '✔️ Marked as Done! (Status: Delayed)' : '✔️ Marked as Done!';
        if (Platform.OS === 'web') showAppToast(note, 'info');
        else Alert.alert('Status Updated', note);
      }
    } catch {
      if (Platform.OS === 'web') showAppToast('Could not update status. Please try again.', 'error');
      else Alert.alert('Error', 'Could not update status. Please try again.');
    }
  };

  const handleSkip = async (item: any) => {
    try {
      if (item._source === 'ACTIVITY_SCHEDULE') {
        await updateActivityMutation.mutateAsync({ id: item.id, payload: { status: 'SKIPPED' } });
      } else {
        await updateItemMutation.mutateAsync({
          id: item.id,
          payload: { status: 'SKIPPED' },
        });
      }
      if (Platform.OS === 'web') showAppToast('✕ Marked as Skipped!', 'success');
      else Alert.alert('Status Updated', '✕ Marked as Skipped!');
    } catch {
      if (Platform.OS === 'web') showAppToast('Could not update status. Please try again.', 'error');
      else Alert.alert('Error', 'Could not update status. Please try again.');
    }
  };

  return (
    <View style={styles.dualCardRow}>
      {upcoming ? (
        <View
          style={[styles.sprayCard, styles.sprayCardHighlighted, { backgroundColor: isDark ? '#062615' : accentColor, borderColor: isDark ? '#00ff87' : accentColor, ...premiumShadow(isDark ? 'transparent' : accentColor, 'sm') }]}
        >
          <View style={styles.sprayCardHeaderRow}>
            <TouchableOpacity
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, paddingRight: 6 }}
              activeOpacity={hasAlt ? 0.7 : 1}
              disabled={!hasAlt}
              onPress={() => setIsAltRevealed((v) => !v)}
              {...webHoverProps}
            >
              <Text style={[styles.sprayCardEyebrow, { color: '#ffffff' }]}>
                {upcomingDaysLate > 0 ? 'Pending Crop Task:' : 'Upcoming Crop Task:'}
              </Text>
              <Text style={[styles.sprayCardProductInline, { color: '#ffffff' }]} numberOfLines={2}>
                {upcomingSummaryTitle}
              </Text>
              {hasAlt ? <Ionicons name="information-circle-outline" size={13} color="rgba(255,255,255,0.9)" /> : null}
            </TouchableOpacity>

            <TouchableOpacity style={styles.detailBtn} activeOpacity={0.8} onPress={() => onViewDetail(upcoming)}>
              <Text style={styles.detailBtnText}>{upcomingItemsCount > 0 ? t('viewDetailsAndPhotos', 'View Details & Photos') : 'View Details'}</Text>
              <Ionicons name="chevron-forward" size={12} color="#ffffff" />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            activeOpacity={hasAlt ? 0.7 : 1}
            disabled={!hasAlt}
            onPress={() => setIsAltRevealed((v) => !v)}
            {...webHoverProps}
          >
            <View style={styles.highlightBadge}>
              <View style={styles.dateContrastBox}>
                <Ionicons name="calendar" size={12} color="#ca8a04" />
                <Text style={styles.dateContrastText}>{upcomingDateLabel}</Text>
              </View>
              <View style={styles.pendingContrastBox}>
                <Ionicons name="time-outline" size={12} color="#ffffff" />
                <Text style={styles.pendingContrastText}>{upcomingPendingLabel}</Text>
              </View>
            </View>
            {upcoming.dosageInstructions ? (
              <View style={styles.doseRow}>
                <Ionicons name="flask-outline" size={12} color="#ffffff" style={{ marginTop: 2 }} />
                <Text style={[styles.doseText, { lineHeight: 16 }]}>
                  {upcoming.dosageInstructions}
                </Text>
              </View>
            ) : null}
            {upcomingDosePhotos.some((d) => d.photoUrl) ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginTop: 6 }}
                contentContainerStyle={{ gap: 8 }}
              >
                {upcomingDosePhotos.map((d) => (
                  <TouchableOpacity
                    key={d.key}
                    activeOpacity={0.85}
                    onPress={() => onViewDetail(upcoming)}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                      backgroundColor: 'rgba(255,255,255,0.16)',
                      borderRadius: 8,
                      padding: 4,
                      paddingRight: 8,
                      borderWidth: 1,
                      borderColor: 'rgba(255,255,255,0.28)',
                    }}
                  >
                    {d.photoUrl ? (
                      <Image
                        source={{ uri: d.photoUrl }}
                        style={{ width: 32, height: 32, borderRadius: 6, backgroundColor: '#ffffff' }}
                        resizeMode="cover"
                      />
                    ) : (
                      <View style={{ width: 32, height: 32, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' }}>
                        <Ionicons name="flask" size={15} color="#ffffff" />
                      </View>
                    )}
                    <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#ffffff', maxWidth: 120 }} numberOfLines={2}>
                      {d.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            ) : null}
            {hasAlt ? (
              <Text style={[styles.sprayCardAlt, { color: 'rgba(255,255,255,0.92)', marginTop: 4 }]}>
                Alt: {altText}
              </Text>
            ) : null}
          </TouchableOpacity>

          {/* Action Row: Shown when due Today or up to 5 days late (0 <= upcomingDaysLate <= 5) */}
          {upcomingDaysLate >= 0 && upcomingDaysLate <= 5 ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.25)' }}>
              <TouchableOpacity
                style={{
                  flex: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 4,
                  backgroundColor: '#ffffff',
                  paddingVertical: 6,
                  paddingHorizontal: 10,
                  borderRadius: RADIUS.pill,
                }}
                activeOpacity={0.8}
                disabled={updateItemMutation.isPending}
                onPress={() => handleMarkDone(upcoming, upcomingDaysLate)}
              >
                <Ionicons name="checkmark-circle" size={15} color={upcomingDaysLate > 3 ? '#2563eb' : '#16a34a'} />
                <Text style={{ fontSize: 11.5, fontFamily: FONT.extraBold, color: upcomingDaysLate > 3 ? '#2563eb' : '#16a34a' }}>
                  {upcomingDaysLate > 3 ? '✓ Mark Done (Delayed)' : '✓ Mark as Done'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={{
                  flex: 0.8,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 4,
                  backgroundColor: 'rgba(239, 68, 68, 0.95)',
                  paddingVertical: 6,
                  paddingHorizontal: 10,
                  borderRadius: RADIUS.pill,
                  borderWidth: 1,
                  borderColor: 'rgba(255, 255, 255, 0.4)',
                }}
                activeOpacity={0.8}
                disabled={updateItemMutation.isPending}
                onPress={() => handleSkip(upcoming)}
              >
                <Ionicons name="close-circle" size={15} color="#ffffff" />
                <Text style={{ fontSize: 11.5, fontFamily: FONT.extraBold, color: '#ffffff' }}>
                  ✕ Skip
                </Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>
      ) : (
        <View style={[styles.sprayCard, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.03)' : '#f8fafc', borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#e2e8f0' }]}>
          <Text style={[styles.sprayCardEyebrow, { color: '#94a3b8' }]}>Upcoming Schedule</Text>
          <Text style={[styles.sprayCardMeta, { color: '#94a3b8', marginTop: 6 }]}>Nothing scheduled</Text>
        </View>
      )}

      {/* Next Upcoming Tasks Preview (so farmer can arrange medicines in advance) */}
      {laterUpcoming.length > 0 ? (
        <View style={{ borderRadius: RADIUS.md, borderWidth: 1, borderColor: isDark ? 'rgba(255,255,255,0.12)' : '#cbd5e1', backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : '#f8fafc', padding: 10, gap: 6 }}>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => setShowMoreUpcoming((v) => !v)}
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
          >
            <Text style={{ fontSize: 11.5, fontFamily: FONT.extraBold, color: isDark ? '#e2e8f0' : '#0f172a' }}>
              📅 {t('nextUpcomingTasks', 'Next Upcoming Tasks')} ({laterUpcoming.length})
            </Text>
            <Ionicons name={showMoreUpcoming ? 'chevron-up' : 'chevron-down'} size={15} color={isDark ? '#cbd5e1' : '#475569'} />
          </TouchableOpacity>
          {showMoreUpcoming ? (
            <View style={{ gap: 6, marginTop: 2 }}>
              {laterUpcoming.map((nextItem) => {
                const dLabel = toLocalCalendarDate(nextItem.scheduledDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
                return (
                  <View
                    key={nextItem.id}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: 8,
                      borderRadius: RADIUS.sm,
                      backgroundColor: isDark ? '#0f172a' : '#ffffff',
                      borderWidth: 1,
                      borderColor: isDark ? 'rgba(255,255,255,0.1)' : '#e2e8f0',
                    }}
                  >
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: isDark ? '#f8fafc' : '#0f172a' }}>
                        {nextItem.recommendedProduct || 'Scheduled Task'} ({dLabel})
                      </Text>
                      {nextItem.dosageInstructions ? (
                        <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: isDark ? '#94a3b8' : '#475569' }}>
                          {nextItem.dosageInstructions}
                        </Text>
                      ) : null}
                    </View>
                    <TouchableOpacity
                      onPress={() => onViewDetail(nextItem)}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: RADIUS.pill,
                        backgroundColor: accentColor,
                      }}
                    >
                      <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#ffffff' }}>Details</Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          ) : null}
        </View>
      ) : null}

      {previous && previousOutcome ? (
        <View style={[styles.sprayCard, { backgroundColor: previousOutcome.bg, borderColor: previousOutcome.border }]}>
          <View style={styles.sprayCardHeaderRow}>
            <Text style={[styles.sprayCardEyebrow, { color: previousOutcome.color }]}>Previous Schedule</Text>
            <View style={[styles.outcomeDot, { backgroundColor: previousOutcome.color }]} />
          </View>
          <Text style={[styles.sprayCardProduct, { color: previousOutcome.color }]} numberOfLines={1}>
            {previous.recommendedProduct || 'Spray Item'}
          </Text>
          <Text style={[styles.sprayCardMeta, { color: previousOutcome.color }]}>
            📅 {previousDateLabel} · {previousOutcome.label}
          </Text>
        </View>
      ) : (
        <View style={[styles.sprayCardCollapsed, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.03)' : '#f8fafc', borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#e2e8f0' }]}>
          <Text style={[styles.sprayCardCollapsedText, { color: isDark ? colors.textMuted : '#334155' }]}>Previous Schedule · No history yet</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  linkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginTop: 8,
  },
  linkText: { fontSize: 11.5, fontFamily: FONT.bold },
  dualCardRow: { flexDirection: 'column', gap: 8, marginTop: 8 },
  sprayCard: {
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    padding: 10,
    minHeight: 68,
  },
  sprayCardHighlighted: {},
  sprayCardHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sprayCardEyebrow: { fontSize: 9.5, fontFamily: FONT.extraBold, textTransform: 'uppercase', letterSpacing: 0.3 },
  detailBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  detailBtnText: { fontSize: 10, fontFamily: FONT.bold, color: '#ffffff' },
  outcomeDot: { width: 7, height: 7, borderRadius: 3.5 },
  sprayCardProduct: { fontSize: 12.5, fontFamily: FONT.bold, marginTop: 5 },
  sprayCardProductInline: {
    fontSize: 12.5,
    fontFamily: FONT.bold,
    flexShrink: 1,
  },
  sprayCardMeta: { fontSize: 10.5, fontFamily: FONT.semiBold, marginTop: 2 },
  sprayCardAlt: { fontSize: 9.5, fontFamily: FONT.medium, marginTop: 2 },
  highlightBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    marginTop: 6,
  },
  dateContrastBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fef9c3',
    borderWidth: 1,
    borderColor: '#fef08a',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  dateContrastText: {
    fontSize: 11,
    fontFamily: FONT.extraBold,
    color: '#854d0e',
  },
  pendingContrastBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.4)',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  pendingContrastText: {
    fontSize: 11,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
  doseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
  },
  doseText: {
    fontSize: 11,
    fontFamily: FONT.semiBold,
    color: 'rgba(255, 255, 255, 0.95)',
    flexShrink: 1,
  },
  sprayCardCollapsed: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    paddingVertical: 7,
    paddingHorizontal: 10,
  },
  sprayCardCollapsedText: { fontSize: 10, fontFamily: FONT.semiBold, color: '#94a3b8' },
});
