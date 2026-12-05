import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { FONT, SPACING, premiumShadow } from '@/constants/theme';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { RegisteredCropField, useCrops } from '@/src/store/crops-context';
import {
  buildCropActivityMediaBatches,
  computeDaysRemaining,
  CropMediaHistoryBatch,
  fetchCropMediaFromStore,
  fetchCropRemarkFromStore,
  formatMediaTimestamp,
  getCalendarWeekRange,
  isLocalGpsMediaActive,
  MEDIA_DISPLAY_DAYS,
  resolveCropMediaDisplayUri,
} from '@/src/utils/crop-media';

interface MediaRecordHubViewProps {
  headerComponent?: React.ReactNode;
  crops: RegisteredCropField[];
  refreshSignal?: number;
  onOpenMediaRecord: (crop: RegisteredCropField, initialTab?: 'CURRENT' | 'ARCHIVE') => void;
  onOpenCropActivities?: (crop: RegisteredCropField) => void;
}

interface CropRecordStatus {
  isActiveCycle: boolean;
  daysRemaining: number;
  expiresAt: string | null;
  activePhotos: string[];
  activePhotoCount: number;
  hasActiveVideo: boolean;
  activeVideoUrl: string | null;
  hasActiveAudio: boolean;
  hasActiveRemark: boolean;
  totalBatches: number;
  pastBatchCount: number;
  latestSavedAt: string | null;
}

export const MediaRecordHubView: React.FC<MediaRecordHubViewProps> = ({
  headerComponent,
  crops,
  refreshSignal = 0,
  onOpenMediaRecord,
  onOpenCropActivities,
}) => {
  const { isDark } = useExecutiveTheme();
  const { cropGpsDataMap } = useCrops();

  const [statusMap, setStatusMap] = useState<Record<string, CropRecordStatus>>({});
  const [isLoadingStatuses, setIsLoadingStatuses] = useState<boolean>(false);

  const cardBg = isDark ? '#0b1322' : '#ffffff';
  const cardBorder = isDark ? 'rgba(255,255,255,0.1)' : '#e2e8f0';
  const innerBg = isDark ? '#111c30' : '#f8fafc';
  const textColor = isDark ? '#f8fafc' : '#0f172a';
  const subTextColor = isDark ? '#94a3b8' : '#475569';

  useEffect(() => {
    let cancelled = false;
    if (!crops || crops.length === 0) {
      setStatusMap({});
      return;
    }

    // Immediate optimistic status from local GPS cache
    const initial: Record<string, CropRecordStatus> = {};
    crops.forEach((c) => {
      const gps = cropGpsDataMap[c.id] || c.gpsData;
      const localActive = isLocalGpsMediaActive(gps);
      const days = localActive
        ? computeDaysRemaining(gps?.mediaDisplayExpiresAt, gps?.mediaCycleSavedAt || gps?.updatedAt)
        : 0;
      const hadPrior = Boolean(
        gps &&
          ((gps.fieldPhotos && gps.fieldPhotos.length > 0) ||
            gps.fieldVideo ||
            gps.fieldAudio ||
            gps.farmerRemarks),
      );
      const localPhotos = localActive ? gps?.fieldPhotos || [] : [];
      initial[c.id] = {
        isActiveCycle: localActive && days > 0 && gps?.saveMediaToCropRecord !== false,
        daysRemaining: days,
        expiresAt: gps?.mediaDisplayExpiresAt || null,
        activePhotos: localPhotos,
        activePhotoCount: localPhotos.length,
        hasActiveVideo: localActive && Boolean(gps?.fieldVideo),
        activeVideoUrl: localActive ? gps?.fieldVideo || null : null,
        hasActiveAudio: localActive && Boolean(gps?.fieldAudio),
        hasActiveRemark: localActive && Boolean(gps?.farmerRemarks?.trim()),
        totalBatches: hadPrior ? 1 : 0,
        pastBatchCount: !localActive && hadPrior ? 1 : 0,
        latestSavedAt: gps?.mediaCycleSavedAt || gps?.updatedAt || null,
      };
    });
    setStatusMap(initial);

    // Sync accurate server statuses across active crops
    setIsLoadingStatuses(true);
    Promise.all(
      crops.map(async (c) => {
        try {
          const [mediaRes, remarkRes] = await Promise.all([
            fetchCropMediaFromStore(c.id),
            fetchCropRemarkFromStore(c.id),
          ]);
          const batches: CropMediaHistoryBatch[] = buildCropActivityMediaBatches(
            mediaRes.rawRows,
            remarkRes.history || [],
          );
          const pastCount = batches.filter((b) => !b.isActiveDisplay).length;
          const activeBatch = (batches || [])?.find((b) => b.isActiveDisplay);
          const gps = cropGpsDataMap[c.id] || c.gpsData;
          const localActive = isLocalGpsMediaActive(gps);
          const expiry =
            mediaRes.activeWindowExpiresAt ||
            remarkRes.expiresAt ||
            activeBatch?.expiresAt ||
            (localActive ? gps?.mediaDisplayExpiresAt || null : null);
          const remDays = expiry ? computeDaysRemaining(expiry) : 0;
          const activeFlag =
            (mediaRes.isActiveWindowLocked ||
              remarkRes.isActiveDisplay ||
              (localActive && gps?.saveMediaToCropRecord !== false)) &&
            remDays > 0;

          const resolvedPhotos = activeFlag
            ? (mediaRes.photos.length > 0 ? mediaRes.photos : (localActive ? gps?.fieldPhotos || [] : []))
            : [];
          const resolvedVideo = activeFlag
            ? (mediaRes.video || (localActive ? gps?.fieldVideo || null : null))
            : null;

          const status: CropRecordStatus = {
            isActiveCycle: activeFlag,
            daysRemaining: activeFlag ? remDays : 0,
            expiresAt: expiry,
            activePhotos: resolvedPhotos,
            activePhotoCount: activeFlag ? resolvedPhotos.length : 0,
            hasActiveVideo: activeFlag && (Boolean(mediaRes.video) || (localActive && Boolean(gps?.fieldVideo))),
            activeVideoUrl: resolvedVideo,
            hasActiveAudio: activeFlag && (Boolean(mediaRes.audio) || (localActive && Boolean(gps?.fieldAudio))),
            hasActiveRemark:
              activeFlag &&
              (Boolean(remarkRes.remarksText) || (localActive && Boolean(gps?.farmerRemarks?.trim()))),
            totalBatches: batches.length || (localActive ? 1 : 0),
            pastBatchCount: pastCount,
            latestSavedAt: activeBatch?.savedAt || batches[0]?.savedAt || gps?.updatedAt || null,
          };
          return [c.id, status] as const;
        } catch {
          return [c.id, initial[c.id]] as const;
        }
      }),
    )
      .then((entries) => {
        if (cancelled) return;
        const next: Record<string, CropRecordStatus> = {};
        entries.forEach(([id, st]) => {
          if (st) next[id] = st;
        });
        setStatusMap(next);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingStatuses(false);
      });

    return () => {
      cancelled = true;
    };
  }, [crops, cropGpsDataMap, refreshSignal]);

  const summary = Object.values(statusMap).reduce(
    (acc, s) => {
      if (s.isActiveCycle) acc.activeRecords += 1;
      else acc.readyForNew += 1;
      acc.totalBatches += s.totalBatches;
      return acc;
    },
    { activeRecords: 0, readyForNew: 0, totalBatches: 0 },
  );

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingBottom: 42 }}
      showsVerticalScrollIndicator={false}
    >
      {headerComponent}

      <View style={styles.container}>
        {/* SLEEK COMPACT CROP GALLERY OVERVIEW STRIP */}
        <LinearGradient
          colors={['#090e17', '#0f172a', '#062817']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroCard}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="images" size={16} color="#4ade80" />
              <Text style={styles.heroTitle}>Crop Gallery</Text>
              <Text style={styles.heroSubtitle}>
                · 7-Day Field Photo Records
              </Text>
            </View>
            {(() => {
              const cw = getCalendarWeekRange();
              return (
                <View style={{ backgroundColor: 'rgba(74, 222, 128, 0.18)', paddingHorizontal: 8, paddingVertical: 2.5, borderRadius: 5, borderWidth: 1, borderColor: '#4ade80' }}>
                  <Text style={{ fontSize: 9.5, fontFamily: FONT.extraBold, color: '#4ade80', letterSpacing: 0.3 }}>
                    DAY {cw.dayNumber}/7 ({cw.dayName.toUpperCase()}) · {cw.daysRemaining}D LEFT
                  </Text>
                </View>
              );
            })()}
          </View>
        </LinearGradient>

        {/* SECTION HEADING */}
        <View style={styles.sectionHeaderRow}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={[styles.sectionTitle, { color: textColor }]}>
              Active Crops ({crops.length})
            </Text>
          </View>
          {isLoadingStatuses ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <ActivityIndicator size="small" color="#16a34a" />
              <Text style={{ fontSize: 10.5, fontFamily: FONT.semiBold, color: subTextColor }}>
                Syncing...
              </Text>
            </View>
          ) : null}
        </View>

        {crops.length === 0 ? (
          <View style={[styles.emptyHubBox, { backgroundColor: cardBg, borderColor: cardBorder }]}>
            <Ionicons name="leaf-outline" size={30} color={subTextColor} />
            <Text style={[styles.emptyHubTitle, { color: textColor }]}>No Active Crops Found</Text>
            <Text style={[styles.emptyHubSub, { color: subTextColor }]}>
              Add a crop first in the Active Crops tab to record weekly photos.
            </Text>
          </View>
        ) : (
          <View style={styles.cardsGrid}>
            {crops.map((crop) => {
              const cw = getCalendarWeekRange();
              const st = statusMap[crop.id] || {
                isActiveCycle: false,
                daysRemaining: 0,
                expiresAt: null,
                activePhotos: [],
                activePhotoCount: 0,
                hasActiveVideo: false,
                activeVideoUrl: null,
                hasActiveAudio: false,
                hasActiveRemark: false,
                totalBatches: 0,
                pastBatchCount: 0,
                latestSavedAt: null,
              };

              const hasUploadedPhotosThisWeek = Boolean(st.activePhotos && st.activePhotos.length > 0);
              const dayOfCycle = cw.dayNumber;

              return (
                <View
                  key={crop.id}
                  style={[
                    styles.cropRecordCard,
                    {
                      backgroundColor: cardBg,
                      borderColor: hasUploadedPhotosThisWeek
                        ? isDark
                          ? 'rgba(74, 222, 128, 0.35)'
                          : '#86efac'
                        : cardBorder,
                      ...premiumShadow(hasUploadedPhotosThisWeek ? '#16a34a' : '#000000', 'xs'),
                    },
                  ]}
                >
                  {/* TOP ROW: CROP TITLE + STATUS BADGE */}
                  <View style={styles.cropCardHeader}>
                    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <Text style={[styles.cropTitle, { color: textColor }]} numberOfLines={1}>
                        {crop.cropName}
                      </Text>
                      <Text style={[styles.cropSub, { color: subTextColor }]} numberOfLines={1}>
                        · {crop.fieldName}{crop.area ? ` (${crop.area})` : ''}
                      </Text>
                    </View>

                    {hasUploadedPhotosThisWeek ? (
                      <View style={styles.statusPillActive}>
                        <Ionicons name="checkmark-circle" size={11} color="#15803d" />
                        <Text style={styles.statusPillActiveText}>
                          {st.activePhotoCount}/5 Photos{st.hasActiveVideo ? ' · Video' : ''}
                        </Text>
                      </View>
                    ) : (
                      <View style={[styles.statusPillReady, { backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : '#fef3c7', borderColor: isDark ? cardBorder : '#fde68a' }]}>
                        <Ionicons name="time-outline" size={11} color="#b45309" />
                        <Text style={styles.statusPillReadyText}>Pending</Text>
                      </View>
                    )}
                  </View>

                  {/* MIDDLE ROW: MINI THUMBNAILS OR SINGLE-LINE PROMPT */}
                  {hasUploadedPhotosThisWeek ? (
                    <View style={styles.cardPhotoStrip}>
                      {st.activePhotos.slice(0, 5).map((photoUrl, pIdx) => {
                        const resolved = resolveCropMediaDisplayUri(photoUrl) || photoUrl;
                        return (
                          <TouchableOpacity
                            key={`hub_p_${crop.id}_${pIdx}`}
                            style={styles.cardPhotoThumbWrap}
                            activeOpacity={0.85}
                            onPress={() => onOpenMediaRecord(crop, 'CURRENT')}
                          >
                            <Image
                              source={{ uri: resolved }}
                              style={styles.cardPhotoThumbImg}
                              resizeMode="cover"
                            />
                          </TouchableOpacity>
                        );
                      })}
                      {st.hasActiveVideo && (
                        <View style={styles.mediaTypeIndicator}>
                          <Ionicons name="videocam" size={10} color="#ef4444" />
                          <Text style={styles.mediaTypeText}>Video</Text>
                        </View>
                      )}
                      {st.hasActiveAudio && (
                        <View style={styles.mediaTypeIndicator}>
                          <Ionicons name="mic" size={10} color="#0284c7" />
                        </View>
                      )}
                      {st.activePhotos.length < 5 ? (
                        <TouchableOpacity
                          style={styles.cardAddPhotoSlot}
                          activeOpacity={0.8}
                          onPress={() => onOpenMediaRecord(crop, 'CURRENT')}
                        >
                          <Ionicons name="add" size={13} color="#15803d" />
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  ) : (
                    <View style={[styles.cardMiniEmptyStrip, { backgroundColor: innerBg, borderColor: cardBorder }]}>
                      <Ionicons name="camera-outline" size={13} color={subTextColor} />
                      <Text style={[styles.cardMiniEmptyText, { color: subTextColor }]}>
                        No uploads this week · Day {dayOfCycle}/7 ({cw.dayName})
                      </Text>
                    </View>
                  )}

                  {/* BOTTOM ROW: CYCLE DAYS & COMPACT ACTION BUTTONS */}
                  <View style={styles.cardActionsRow}>
                    <Text style={[styles.cycleDateText, { color: subTextColor, flexShrink: 1 }]} numberOfLines={1}>
                      Day {dayOfCycle}/7 · {cw.daysRemaining}d left
                    </Text>

                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', flexShrink: 1, marginLeft: 'auto' }}>
                      <TouchableOpacity
                        style={[
                          styles.primaryCardBtn,
                          { backgroundColor: hasUploadedPhotosThisWeek ? '#0f172a' : '#16a34a' },
                        ]}
                        activeOpacity={0.85}
                        onPress={() => onOpenMediaRecord(crop, 'CURRENT')}
                      >
                        <Ionicons
                          name={hasUploadedPhotosThisWeek ? 'eye' : 'camera'}
                          size={12}
                          color="#ffffff"
                        />
                        <Text style={styles.primaryCardBtnText}>
                          {hasUploadedPhotosThisWeek ? 'View' : 'Upload'}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[
                          styles.secondaryCardBtn,
                          {
                            backgroundColor: isDark ? '#1e293b' : '#f1f5f9',
                            borderColor: cardBorder,
                          },
                        ]}
                        activeOpacity={0.85}
                        onPress={() => onOpenMediaRecord(crop, 'ARCHIVE')}
                      >
                        <Ionicons name="archive-outline" size={11} color={textColor} />
                        <Text style={[styles.secondaryCardBtnText, { color: textColor }]}>
                          Archive ({st.totalBatches})
                        </Text>
                      </TouchableOpacity>

                      {onOpenCropActivities ? (
                        <TouchableOpacity
                          style={[
                            styles.iconOnlyBtn,
                            {
                              backgroundColor: isDark ? '#1e293b' : '#eff6ff',
                              borderColor: isDark ? 'rgba(56,189,248,0.35)' : '#bfdbfe',
                            },
                          ]}
                          activeOpacity={0.85}
                          onPress={() => onOpenCropActivities(crop)}
                          accessibilityLabel={`Crop Activities`}
                        >
                          <Ionicons name="calendar-outline" size={13} color="#0284c7" />
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    maxWidth: 1120,
    alignSelf: 'center',
    paddingHorizontal: SPACING.lg,
    paddingTop: 14,
    gap: 16,
  },
  heroCard: {
    borderRadius: 12,
    padding: 10,
    borderWidth: 1.2,
    borderColor: 'rgba(74, 222, 128, 0.28)',
    gap: 6,
  },
  heroTitle: {
    fontSize: 16,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
    letterSpacing: -0.2,
  },
  heroSubtitle: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#cbd5e1',
    lineHeight: 16,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 14.5,
    fontFamily: FONT.extraBold,
  },
  emptyHubBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    gap: 6,
  },
  emptyHubTitle: {
    fontSize: 14,
    fontFamily: FONT.bold,
  },
  emptyHubSub: {
    fontSize: 11.5,
    fontFamily: FONT.regular,
    textAlign: 'center',
    maxWidth: 420,
    lineHeight: 16,
  },
  cardsGrid: {
    flexDirection: Platform.OS === 'web' ? 'row' : 'column',
    flexWrap: 'wrap',
    gap: 12,
  },
  cropRecordCard: {
    width: Platform.OS === 'web' ? '48.8%' : '100%',
    minWidth: 290,
    flexGrow: 1,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  cropCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cropTitle: {
    fontSize: 14.5,
    fontFamily: FONT.extraBold,
  },
  cropSub: {
    fontSize: 11,
    fontFamily: FONT.medium,
  },
  statusPillActive: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#dcfce7',
    borderWidth: 1,
    borderColor: '#86efac',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  statusPillActiveText: {
    fontSize: 10,
    fontFamily: FONT.extraBold,
    color: '#15803d',
  },
  statusPillReady: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fde68a',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  statusPillReadyText: {
    fontSize: 10,
    fontFamily: FONT.extraBold,
    color: '#b45309',
  },
  cycleBox: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 9,
    gap: 6,
  },
  cycleLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  cycleLabel: {
    fontSize: 11,
    fontFamily: FONT.extraBold,
  },
  cycleDateText: {
    fontSize: 10,
    fontFamily: FONT.semiBold,
  },
  progressTrack: {
    height: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(148, 163, 184, 0.25)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#16a34a',
  },
  contentsChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  contentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(148, 163, 184, 0.12)',
    paddingHorizontal: 6,
    paddingVertical: 2.5,
    borderRadius: 5,
  },
  contentChipText: {
    fontSize: 9.5,
    fontFamily: FONT.bold,
    color: '#475569',
  },
  readyExplainText: {
    fontSize: 11,
    fontFamily: FONT.regular,
    lineHeight: 15,
  },
  cardActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  primaryCardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 8,
    flexShrink: 0,
  },
  primaryCardBtnText: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  secondaryCardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 7,
    paddingHorizontal: 9,
    borderRadius: 8,
    borderWidth: 1,
    flexShrink: 0,
  },
  secondaryCardBtnText: {
    fontSize: 11,
    fontFamily: FONT.bold,
  },
  iconOnlyBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardPhotoStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
    paddingVertical: 2,
  },
  cardPhotoThumbWrap: {
    width: 46,
    height: 46,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(74, 222, 128, 0.45)',
    backgroundColor: '#090e17',
    position: 'relative',
  },
  cardPhotoThumbImg: {
    width: '100%',
    height: '100%',
  },
  cardPhotoThumbBadge: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    backgroundColor: 'rgba(15, 23, 42, 0.88)',
    paddingHorizontal: 3,
    paddingVertical: 1,
    borderRadius: 3,
  },
  cardPhotoThumbBadgeText: {
    fontSize: 7,
    fontFamily: FONT.extraBold,
    color: '#4ade80',
  },
  cardAddPhotoSlot: {
    width: 46,
    height: 46,
    borderRadius: 8,
    borderWidth: 1.2,
    borderColor: '#16a34a',
    borderStyle: 'dashed',
    backgroundColor: 'rgba(22, 163, 74, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  cardAddPhotoSlotText: {
    fontSize: 8.5,
    fontFamily: FONT.bold,
    color: '#15803d',
  },
  cardEmptyPrompt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  cardEmptyPromptIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#dcfce7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardEmptyPromptTitle: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
  },
  cardEmptyPromptSub: {
    fontSize: 10,
    fontFamily: FONT.regular,
    lineHeight: 14,
  },
  cardUploadMiniBtn: {
    backgroundColor: '#16a34a',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  cardUploadMiniBtnText: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  mediaTypeIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: 'rgba(148, 163, 184, 0.14)',
  },
  mediaTypeText: {
    fontSize: 9.5,
    fontFamily: FONT.bold,
    color: '#ef4444',
  },
  cardMiniEmptyStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  cardMiniEmptyText: {
    fontSize: 10.5,
    fontFamily: FONT.medium,
  },
});

export const CropGalleryHubView = MediaRecordHubView;
export type CropGalleryHubViewProps = MediaRecordHubViewProps;

