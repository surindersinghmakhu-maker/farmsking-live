import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Modal, Platform, TextInput, ActivityIndicator, Alert, Image, Linking, Animated, RefreshControl } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from '@/src/utils/haptics';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { RoleThemes } from '@/constants/Colors';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { useAuth } from '@/src/store/auth-context';
import { useRole } from '@/src/store/role-context';
import { useCreateAssistantDoctor, useMyAssistantDoctors } from '@/src/hooks/useUsersAdmin';
import { useFarmersList, useFarmerDetails, useAcceptAssignment, useRejectAssignment } from '@/src/hooks/useAdvisorAssignments';
import { useAssignedCropProblems, useRespondToCropProblem } from '@/src/hooks/useCropProblems';
import { useMyCallRequests, useResolveCallRequest } from '@/src/hooks/useCallRequests';
import { AdvisorScheduleTimeline } from '@/src/components/AdvisorScheduleTimeline';
import { ZoomablePhotoModal } from '@/src/components/ZoomablePhotoModal';
import { RenewModal } from '@/src/components/RenewPlanCard';
import { SprayScheduleCards } from '@/src/components/SprayScheduleCards';
import { SprayDetailCard } from '@/src/components/SprayDetailCard';
import { FarmerProfileModal } from '@/src/components/FarmerProfileModal';
import { DoctorBotanicalInspectionModal } from '@/src/components/DoctorBotanicalInspectionModal';
import { useMySprayItemTemplates } from '@/src/hooks/useSprayItemTemplates';
import { WeatherForecastModal } from '@/src/components/WeatherForecastModal';
import { CropActivitiesModal } from '@/components/CropActivitiesModal';
import { CropRemarksSection } from '@/components/CropRemarksSection';
import {
  fetchCropMediaFromStore,
  fetchCropRemarkFromStore,
  buildCropActivityMediaBatches,
  HydratedCropMedia,
  CropRemarkResponse,
} from '@/src/utils/crop-media';
import { RegisteredCropField } from '@/src/store/crops-context';
import { useUserWeather } from '@/src/hooks/useWeather';
import { useChatUnreadCount, useConversations, useConversationsPresenceSync } from '@/src/hooks/useChat';
import { apiClient, resolveMediaUrl } from '@/src/api/client';
import { CropProblem, SprayScheduleItem } from '@/src/types/api';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { RoleHeader } from '@/components/dashboards/RoleHeader';
import { ScheduleScreen } from './schedule';
import { usePullToRefresh } from '@/src/hooks/usePullToRefresh';

type FarmSubTab = 'PLOTS' | 'PROBLEMS' | 'CALL_REQUESTS' | 'ASSISTANTS';

const theme = RoleThemes.FARM_ADVISOR;

const tap = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};

interface PlotRow {
  key: string;
  farmerId: string;
  farmerName: string;
  farmerState?: string | null;
  farmerMobile?: string | null;
  farmerKingId?: string | null;
  farmerPhotoUrl?: string | null;
  plotName: string;
  cropCategory: string;
  variety: string;
  cropCycleId: string;
  cropCode?: string;
  cropName: string;
  stage?: string | null;
  area?: number | null;
  sowingDate?: string | null;
  farmerNotes?: string | null;
}

interface FarmerGroup {
  farmerId: string;
  farmerName: string;
  kingId?: string | null;
  mobile?: string | null;
  state?: string | null;
  photoUrl?: string | null;
  rows: PlotRow[];
}

type GroupByMode = 'FARMER_WISE' | 'CROP_WISE' | 'STATE_WISE' | 'DATE_WISE' | 'STAGE_WISE';

interface GroupByDropdownOption {
  key: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  groupByMode: GroupByMode;
  stageRadio?: string;
  isStageOption?: boolean;
}

const GROUP_BY_DROPDOWN_OPTIONS: GroupByDropdownOption[] = [
  { key: 'FARMER_WISE', label: '👨‍🌾 Farmer Wise', icon: 'person-outline', groupByMode: 'FARMER_WISE' },
  { key: 'CROP_WISE', label: '🌾 Crop Wise', icon: 'leaf-outline', groupByMode: 'CROP_WISE' },
  { key: 'STATE_WISE', label: '📍 State Wise', icon: 'location-outline', groupByMode: 'STATE_WISE' },
  { key: 'DATE_WISE', label: '📅 Plantation Date Wise', icon: 'calendar-outline', groupByMode: 'DATE_WISE' },
  { key: 'STAGE_ALL', label: '🌱 Stage: All Stages', icon: 'apps-outline', groupByMode: 'STAGE_WISE', stageRadio: 'ALL', isStageOption: true },
  { key: 'STAGE_PLANTATION', label: '🌱 Stage: Planting', icon: 'leaf-outline', groupByMode: 'STAGE_WISE', stageRadio: 'PLANTATION', isStageOption: true },
  { key: 'STAGE_VEGETATIVE', label: '🌱 Stage: Vegetative Growth', icon: 'trending-up-outline', groupByMode: 'STAGE_WISE', stageRadio: 'VEGETATIVE', isStageOption: true },
  { key: 'STAGE_FLOWERING', label: '🌱 Stage: Flowering & Budding', icon: 'flower-outline', groupByMode: 'STAGE_WISE', stageRadio: 'FLOWERING', isStageOption: true },
  { key: 'STAGE_HARVESTING', label: '🌱 Stage: Fruiting & Harvest', icon: 'basket-outline', groupByMode: 'STAGE_WISE', stageRadio: 'HARVESTING', isStageOption: true },
];

const STAGE_RADIO_OPTIONS = [
  { key: 'ALL', label: 'All Stages', icon: 'apps-outline' },
  { key: 'PLANTATION', label: 'Planting 🌿', icon: 'leaf-outline' },
  { key: 'VEGETATIVE', label: 'Vegetative Growth 🌱', icon: 'trending-up-outline' },
  { key: 'FLOWERING', label: 'Flowering & Budding 🌸', icon: 'flower-outline' },
  { key: 'HARVESTING', label: 'Fruiting & Harvest 🌾', icon: 'basket-outline' },
];

const SEVERITY_META: Record<string, { color: string; bg: string }> = {
  LOW: { color: '#15803d', bg: '#dcfce7' },
  MEDIUM: { color: '#b45309', bg: '#fef3c7' },
  HIGH: { color: '#c2410c', bg: '#ffedd5' },
  CRITICAL: { color: '#dc2626', bg: '#fee2e2' },
};

const AVATAR_PALETTE = ['#16a34a', '#0d9488', '#2563eb', '#9333ea', '#c2410c', '#be123c'];

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function colorForName(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

function InitialsAvatar({ name, photoUrl, size = 34 }: { name: string; photoUrl?: string | null; size?: number }) {
  const [imgError, setImgError] = useState(false);
  const resolvedUri = photoUrl ? resolveMediaUrl(photoUrl) : undefined;
  const bg = colorForName(name || '?');

  if (resolvedUri && !imgError) {
    return (
      <Image
        source={{ uri: resolvedUri }}
        style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#e2e8f0' }}
        resizeMode="cover"
        onError={() => setImgError(true)}
      />
    );
  }

  return (
    <View style={[styles.initialsAvatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: bg }]}>
      <Text style={[styles.initialsAvatarText, { fontSize: size * 0.38 }]}>{initialsOf(name)}</Text>
    </View>
  );
}

const WEATHER_ICON: Record<string, keyof typeof Ionicons.glyphMap> = {
  Clear: 'sunny',
  Clouds: 'cloudy',
  Rain: 'rainy',
  Drizzle: 'rainy',
  Thunderstorm: 'thunderstorm',
  Snow: 'snow',
  Mist: 'cloud-outline',
  Fog: 'cloud-outline',
  Haze: 'cloud-outline',
};

function FarmerWeatherChip({ farmerId }: { farmerId: string }) {
  const { data, isLoading, isError } = useUserWeather(farmerId);
  const [modalVisible, setModalVisible] = useState(false);
  const blinkAnim = useRef(new Animated.Value(1)).current;

  const alertInfo = useMemo(() => {
    if (!data) return null;
    const forecast = data.forecast ?? [];

    const isRain = data.isRaining || forecast.some((d) => d.isRaining || d.precipitationMm >= 3.0);
    const isHeat = forecast.some((d) => d.maxTempC >= 37);
    const isCold = forecast.some((d) => d.minTempC <= 10);
    const isWind = forecast.some((d) => d.windSpeedMs >= 7.0 || (d.windSpeedMs >= 25.0 && d.windSpeedMs < 100));

    const isHighRain = forecast.some((d) => d.precipitationMm >= 15.0) || (data.isRaining && forecast.some((d) => d.precipitationMm >= 10.0));
    const isHighHeat = forecast.some((d) => d.maxTempC >= 41);
    const isHighCold = forecast.some((d) => d.minTempC <= 5);
    const isHighWind = forecast.some((d) => d.windSpeedMs >= 15.0);

    if (isRain) return { icon: 'rainy' as const, text: `${data.temperatureC}°C 🌧️`, bg: '#0284c7', border: '#0369a1', textColor: '#ffffff', isHigh: isHighRain };
    if (isHeat) return { icon: 'sunny' as const, text: `${data.temperatureC}°C 🔥`, bg: '#dc2626', border: '#991b1b', textColor: '#ffffff', isHigh: isHighHeat };
    if (isCold) return { icon: 'snow' as const, text: `${data.temperatureC}°C ❄️`, bg: '#1d4ed8', border: '#1e40af', textColor: '#ffffff', isHigh: isHighCold };
    if (isWind) return { icon: 'flag' as const, text: `${data.temperatureC}°C 💨`, bg: '#d97706', border: '#b45309', textColor: '#ffffff', isHigh: isHighWind };

    return null;
  }, [data]);

  const shouldBlink = alertInfo?.isHigh === true;

  useEffect(() => {
    if (shouldBlink) {
      const animation = Animated.loop(
        Animated.sequence([
          Animated.timing(blinkAnim, {
            toValue: 0.15,
            duration: 450,
            useNativeDriver: true,
          }),
          Animated.timing(blinkAnim, {
            toValue: 1,
            duration: 450,
            useNativeDriver: true,
          }),
        ]),
      );
      animation.start();
      return () => animation.stop();
    } else {
      blinkAnim.setValue(1);
    }
  }, [shouldBlink, blinkAnim]);

  if (isLoading) return <ActivityIndicator size="small" color={theme.primary} style={{ marginHorizontal: 6 }} />;
  if (isError || !data) return null;
  return (
    <>
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={() => {
          tap();
          setModalVisible(true);
        }}
      >
        <Animated.View
          style={[
            styles.weatherChip,
            alertInfo
              ? { backgroundColor: alertInfo.bg, borderColor: alertInfo.border, opacity: shouldBlink ? blinkAnim : 1 }
              : null,
          ]}
        >
          <Ionicons
            name={alertInfo ? alertInfo.icon : (WEATHER_ICON[data.condition] ?? 'partly-sunny')}
            size={14}
            color={alertInfo ? alertInfo.textColor : '#0369a1'}
          />
          <Text
            style={[
              styles.weatherChipText,
              { color: alertInfo ? alertInfo.textColor : '#0369a1', fontFamily: FONT.extraBold },
            ]}
          >
            {alertInfo ? alertInfo.text : `${data.temperatureC}°C`}
          </Text>
        </Animated.View>
      </TouchableOpacity>

      <WeatherForecastModal visible={modalVisible} weather={data} onClose={() => setModalVisible(false)} />
    </>
  );
}

function CropCardItem({
  row,
  expandedCropCycleId,
  toggleExpand,
  openSprayDetail,
  router,
  showFarmerInfo = true,
  onOpenActivities,
  onOpenGallery,
}: {
  row: PlotRow;
  expandedCropCycleId: string | null;
  toggleExpand: (id: string) => void;
  openSprayDetail: (item: SprayScheduleItem, title: string) => void;
  router: any;
  showFarmerInfo?: boolean;
  onOpenActivities?: (row: PlotRow) => void;
  onOpenGallery?: (row: PlotRow) => void;
}) {
  const { isLight, cardBg, cardBorder, textColor, subTextColor } = useExecutiveTheme();
  const [isCardExpanded, setIsCardExpanded] = useState(false);
  const isExpanded = expandedCropCycleId === row.cropCycleId;
  const stageRaw = (row.stage || '').toUpperCase();
  const stageDisplay =
    stageRaw.includes('PLANT') || stageRaw.includes('SOW') ? '🌿 Sowing' :
    stageRaw.includes('VEG') ? '🌱 Vegetative' :
    stageRaw.includes('FLOWER') || stageRaw.includes('BUD') ? '🌸 Flowering' :
    stageRaw.includes('HARVEST') || stageRaw.includes('FRUIT') ? '🌾 Harvest' :
    row.stage || '🌱 Active Stage';
  const displayId = row.cropCode || (row.cropCycleId.startsWith('CR-') ? row.cropCycleId : `CR-${row.cropCycleId.slice(0, 6).toUpperCase()}`);

  return (
    <View style={[styles.cropCard, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#e2e8f0' : cardBorder }]}>
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => {
          tap();
          setIsCardExpanded((prev) => !prev);
        }}
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 44 }}
      >
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <Text style={[styles.cropCardTitle, { color: textColor, flexShrink: 1 }]} numberOfLines={isCardExpanded ? undefined : 1}>
              📍 {row.plotName} · 🌾 {row.cropName}{' '}
              <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: isLight ? '#1d4ed8' : '#60a5fa' }}>
                ({displayId})
              </Text>
            </Text>
            <View style={{ backgroundColor: isLight ? '#ecfdf5' : 'rgba(16, 185, 129, 0.15)', borderColor: isLight ? '#a7f3d0' : 'rgba(16, 185, 129, 0.35)', borderWidth: 1, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 }}>
              <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: isLight ? '#047857' : '#34d399' }}>{stageDisplay}</Text>
            </View>
          </View>

          <Text style={[styles.plotCardMeta, { color: subTextColor }]} numberOfLines={1}>
            {showFarmerInfo ? `👨‍🌾 ${row.farmerName} · ` : ''}
            {row.variety && row.variety !== '—' ? `${row.variety}` : row.cropCategory}
            {row.area ? ` · 📏 ${row.area}` : ''}
          </Text>
        </View>

        <Ionicons
          name={isCardExpanded ? 'chevron-up' : 'chevron-down'}
          size={18}
          color={subTextColor}
          style={{ flexShrink: 0 }}
        />
      </TouchableOpacity>

      {isCardExpanded ? (
        <View style={{ marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: isLight ? '#e2e8f0' : 'rgba(255, 255, 255, 0.08)', gap: 8 }}>
          <View style={{ gap: 4 }}>
            {showFarmerInfo ? (
              <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: isLight ? '#1e40af' : '#93c5fd' }}>
                👨‍🌾 {row.farmerName}{row.farmerMobile ? ` (📞 ${row.farmerMobile})` : ''}{row.farmerState ? ` · 📍 ${row.farmerState}` : ''}
              </Text>
            ) : null}
            <Text style={[styles.plotCardMeta, { color: subTextColor }]}>
              {row.cropCategory}{row.variety && row.variety !== '—' ? ` · ${row.variety}` : ''}
              {row.area ? ` · 📏 ${row.area}` : ''}
              {row.sowingDate ? ` · 📅 Sown: ${new Date(row.sowingDate).toLocaleDateString('en-IN')}` : ''}
            </Text>
            {row.farmerNotes ? (
              <View style={{ backgroundColor: isLight ? '#f8fafc' : 'rgba(255,255,255,0.03)', borderWidth: 1, borderColor: isLight ? '#cbd5e1' : 'rgba(255,255,255,0.08)', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 5, marginTop: 2 }}>
                <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: isLight ? '#334155' : '#cbd5e1' }} numberOfLines={3}>
                  💬 <Text style={{ fontFamily: FONT.bold }}>Farmer Note:</Text> "{row.farmerNotes}"
                </Text>
              </View>
            ) : null}
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, width: '100%' }}>
            <TouchableOpacity
              style={{
                flex: 1.25,
                minWidth: 0,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                backgroundColor: '#f0fdf4',
                borderWidth: 1.5,
                borderColor: '#86efac',
                paddingHorizontal: 6,
                paddingVertical: 7,
                minHeight: 36,
                borderRadius: RADIUS.pill,
              }}
              activeOpacity={0.85}
              onPress={() => {
                tap();
                if (onOpenActivities) {
                  onOpenActivities(row);
                }
              }}
            >
              <Ionicons name="pulse" size={12} color="#16a34a" style={{ flexShrink: 0 }} />
              <Text
                style={{ fontSize: 11, fontFamily: FONT.extraBold, color: '#15803d', flexShrink: 1 }}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                Crop Activities
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={{
                flex: 1,
                minWidth: 0,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                backgroundColor: '#f0f9ff',
                borderWidth: 1.5,
                borderColor: '#7dd3fc',
                paddingHorizontal: 6,
                paddingVertical: 7,
                minHeight: 36,
                borderRadius: RADIUS.pill,
              }}
              activeOpacity={0.85}
              onPress={() => {
                tap();
                if (onOpenGallery) {
                  onOpenGallery(row);
                }
              }}
            >
              <Ionicons name="images-outline" size={12} color="#0284c7" style={{ flexShrink: 0 }} />
              <Text
                style={{ fontSize: 11, fontFamily: FONT.extraBold, color: '#0369a1', flexShrink: 1 }}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                Gallery
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              disabled={true}
              style={{
                flex: 1,
                minWidth: 0,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                backgroundColor: '#f1f5f9',
                borderWidth: 1.5,
                borderColor: '#cbd5e1',
                paddingHorizontal: 6,
                paddingVertical: 7,
                minHeight: 36,
                borderRadius: RADIUS.pill,
                opacity: 0.65,
              }}
              activeOpacity={1}
            >
              <Text
                style={{ fontSize: 11, fontFamily: FONT.extraBold, color: '#64748b', flexShrink: 1 }}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                Satellite
              </Text>
            </TouchableOpacity>
          </View>

          <SprayScheduleCards
            cropCycleId={row.cropCycleId}
            accentColor={theme.primary}
            onViewDetail={(item) => openSprayDetail(item, `${row.plotName} (${row.cropName})`)}
          />

          <TouchableOpacity
            style={styles.viewTimelineBtn}
            activeOpacity={0.85}
            onPress={() => toggleExpand(row.cropCycleId)}
          >
            <Ionicons name={isExpanded ? 'chevron-up' : 'list-outline'} size={13} color={theme.primary} />
            <Text style={styles.viewTimelineBtnText}>{isExpanded ? 'Hide Full Timeline' : 'View Full Timeline'}</Text>
          </TouchableOpacity>

          {isExpanded ? (
            <View style={styles.expandedPanel}>
              <AdvisorScheduleTimeline cropCycleId={row.cropCycleId} cropName={row.cropName} farmerName={row.farmerName} />
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export default function AdvisorFarmsScreen() {
  const { refreshing, onRefresh } = usePullToRefresh();
  const router = useRouter();
  const { user } = useAuth();
  const { role: currentRole } = useRole();
  const { colors: tConfig, isLight, cardBg, cardBorder, textColor, subTextColor, innerBg } = useExecutiveTheme();
  const isGardenAdvisor = currentRole === 'GARDEN_ADVISOR';
  const [activeTab, setActiveTab] = useState<FarmSubTab>('PLOTS');
  const [expandedFarmerId, setExpandedFarmerId] = useState<string | null>(null);
  const [expandedCropCycleId, setExpandedCropCycleId] = useState<string | null>(null);
  const [isProblemHistoryOpen, setIsProblemHistoryOpen] = useState(false);
  const [historyPage, setHistoryPage] = useState<number>(1);
  const [sprayDetailItem, setSprayDetailItem] = useState<SprayScheduleItem | null>(null);
  const [sprayDetailTitle, setSprayDetailTitle] = useState('');
  const [profileModalFarmerId, setProfileModalFarmerId] = useState<string | null>(null);
  const [profileModalAssignmentId, setProfileModalAssignmentId] = useState<string | null>(null);

  const { data: activeAssignments, isLoading: isLoadingAssignments } = useFarmersList('ACTIVE');

  const activeCarePlanAssignments = useMemo(() => {
    return (activeAssignments ?? []).filter((a) => {
      if (a.status !== 'ACTIVE') return false;
      const endDate = a.subscription?.endDate ? new Date(a.subscription.endDate) : null;
      if (endDate && endDate.getTime() < Date.now()) return false;
      return true;
    });
  }, [activeAssignments]);

  const farmerIds = useMemo(() => activeCarePlanAssignments.map((a) => a.farmerId), [activeCarePlanAssignments]);
  const farmerDetailQueries = useFarmerDetails(farmerIds);
  const isLoadingDetails = farmerDetailQueries.some((q) => q.isLoading);

  const { data: assignedProblems, isLoading: isLoadingProblems } = useAssignedCropProblems();
  const { data: callRequests } = useMyCallRequests();
  const resolveCallRequest = useResolveCallRequest();
  const pendingCallRequests = useMemo(() => (callRequests ?? []).filter((r) => r.status === 'PENDING'), [callRequests]);
  const resolvedCallRequests = useMemo(() => (callRequests ?? []).filter((r) => r.status === 'RESOLVED'), [callRequests]);

  const activeProblems = useMemo(
    () => (assignedProblems ?? []).filter((p) => p.status === 'REPORTED' || p.status === 'UNDER_REVIEW'),
    [assignedProblems],
  );
  const historyProblems = useMemo(
    () => (assignedProblems ?? []).filter((p) => p.status !== 'REPORTED' && p.status !== 'UNDER_REVIEW'),
    [assignedProblems],
  );

  const { data: allAssignments } = useFarmersList('ALL');
  const { data: pendingAssignments } = useFarmersList('PENDING');
  const acceptAssignment = useAcceptAssignment();
  const rejectAssignment = useRejectAssignment();
  const expiredAssignments = useMemo(
    () =>
      (allAssignments ?? []).filter((a) => {
        const endDate = a.subscription?.endDate ? new Date(a.subscription.endDate) : null;
        return a.status === 'ACTIVE' && endDate && endDate.getTime() < Date.now();
      }),
    [allAssignments],
  );
  const [renewingFarmerId, setRenewingFarmerId] = useState<string | null>(null);

  const { data: chatUnreadData } = useChatUnreadCount();
  const unreadChatCount = chatUnreadData?.count ?? 0;
  const { data: conversationsList, isLoading: isLoadingConversations } = useConversations();

  const { defaultTab } = useLocalSearchParams<{ defaultTab?: string }>();
  const [mainTab, setMainTab] = useState<'FARMS' | 'SCHEDULE'>(defaultTab === 'SCHEDULE' ? 'SCHEDULE' : 'FARMS');
  const [groupByMode, setGroupByMode] = useState<GroupByMode>('FARMER_WISE');

  // Crop Activities Modal for Advisor View
  const [selectedCropForActivities, setSelectedCropForActivities] = useState<RegisteredCropField | null>(null);
  const [showActivitiesModal, setShowActivitiesModal] = useState(false);

  // Weekly Crop Gallery Modal for Advisor View
  const [galleryTargetRow, setGalleryTargetRow] = useState<PlotRow | null>(null);
  const [galleryMedia, setGalleryMedia] = useState<HydratedCropMedia | null>(null);
  const [galleryRemark, setGalleryRemark] = useState<CropRemarkResponse | null>(null);
  const [isLoadingGallery, setIsLoadingGallery] = useState(false);
  const [previewGalleryPhoto, setPreviewGalleryPhoto] = useState<string | null>(null);

  const handleOpenWeeklyGallery = (row: PlotRow) => {
    setGalleryTargetRow(row);
    setGalleryMedia(null);
    setGalleryRemark(null);
    setIsLoadingGallery(true);
    Promise.all([
      fetchCropMediaFromStore(row.cropCycleId).catch(() => null),
      fetchCropRemarkFromStore(row.cropCycleId).catch(() => null),
    ]).then(([media, remark]) => {
      setGalleryMedia(media);
      setGalleryRemark(remark);
      setIsLoadingGallery(false);
    });
  };

  const handleOpenActivities = (row: PlotRow) => {
    setSelectedCropForActivities({
      id: row.cropCycleId,
      cropName: row.cropName,
      categoryName: row.cropCategory || 'Crop',
      categoryColor: '#10b981',
      categoryBg: 'rgba(16, 185, 129, 0.12)',
      fieldName: row.plotName,
      area: row.area != null ? String(row.area) : '1',
      sowingDate: row.sowingDate ? new Date(row.sowingDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—',
      variety: row.variety,
      unit: 'Quintal',
      pricePerUnit: '0',
      stage: (row.stage as any) || 'GROWTH',
      status: 'ACTIVE',
      advisorStatus: 'ACCEPTED',
      farmerName: row.farmerName,
      farmerPhone: row.farmerMobile || undefined,
    });
    setShowActivitiesModal(true);
  };

  useEffect(() => {
    if (defaultTab === 'SCHEDULE') {
      setMainTab('SCHEDULE');
    }
  }, [defaultTab]);

  useConversationsPresenceSync(false);
  const [selectedStageRadio, setSelectedStageRadio] = useState<string>('ALL');
  const [isDropdownOpen, setDropdownOpen] = useState(false);
  const [expandedGroupKeys, setExpandedGroupKeys] = useState<Record<string, boolean>>({});

  const dropdownOptions = useMemo(() => {
    return GROUP_BY_DROPDOWN_OPTIONS.map((opt) => {
      if (opt.key === 'FARMER_WISE') {
        return { ...opt, label: isGardenAdvisor ? '🏡 Gardener Wise' : '👨‍🌾 Farmer Wise' };
      }
      if (opt.key === 'CROP_WISE') {
        return { ...opt, label: isGardenAdvisor ? '🪴 Plant / Flower Wise' : '🌾 Crop Wise' };
      }
      return opt;
    });
  }, [isGardenAdvisor]);

  const activeDropdownKey = useMemo(() => {
    if (groupByMode !== 'STAGE_WISE') return groupByMode;
    return `STAGE_${selectedStageRadio}`;
  }, [groupByMode, selectedStageRadio]);

  const currentOption = useMemo(() => {
    return dropdownOptions?.find((opt) => opt.key === activeDropdownKey) || dropdownOptions[0];
  }, [activeDropdownKey, dropdownOptions]);

  const toggleGroupCollapse = (groupKey: string) => {
    tap();
    setExpandedGroupKeys((prev) => ({ ...prev, [groupKey]: !prev[groupKey] }));
  };

  const plotRows = useMemo<PlotRow[]>(() => {
    const rows: PlotRow[] = [];
    farmerDetailQueries.forEach((query) => {
      const detail = query.data;
      if (!detail) return;
      detail.farmer.farms.forEach((farm) => {
        farm.plots.forEach((plot) => {
          plot.cropCycles.forEach((cropCycle) => {
            if (cropCycle.stage === 'COMPLETED' || cropCycle.status === 'COMPLETED' || cropCycle.status === 'FAILED') return;
            // Only show crops adopted (accepted) by the doctor under Crop Care Plan
            if (cropCycle.advisorReviewStatus !== 'ACCEPTED') return;

            rows.push({
              key: cropCycle.id,
              farmerId: detail.farmer.id,
              farmerName: detail.farmer.name,
              farmerState: detail.farmer.state,
              farmerMobile: detail.farmer.mobile,
              farmerKingId: detail.farmer.kingId,
              farmerPhotoUrl: detail.farmer.photoUrl,
              plotName: plot.name,
              cropCategory: cropCycle.category ?? '—',
              variety: cropCycle.variety ?? '—',
              cropCycleId: cropCycle.id,
              cropCode: cropCycle.cropId || (cropCycle.id.startsWith('CR-') ? cropCycle.id : `CR-${cropCycle.id.slice(0, 6).toUpperCase()}`),
              cropName: cropCycle.cropName,
              stage: cropCycle.stage,
              area: cropCycle.area,
              sowingDate: cropCycle.sowingDate,
              farmerNotes: (cropCycle as any).notes || null,
            });
          });
        });
      });
    });
    return rows;
  }, [farmerDetailQueries]);

  const cropsGroupedByName = useMemo(() => {
    const map = new Map<string, PlotRow[]>();
    plotRows.forEach((row) => {
      const name = row.cropName || 'Unspecified Crop';
      if (!map.has(name)) map.set(name, []);
      map.get(name)!.push(row);
    });
    return Array.from(map.entries()).sort((a, b) => b[1].length - a[1].length);
  }, [plotRows]);


  const cropsGroupedByDate = useMemo(() => {
    const groups: Record<string, PlotRow[]> = {
      'Sown in Last 15 Days (Recent Sowing)': [],
      '15 to 45 Days Ago (Vegetative Growth)': [],
      '45 to 90 Days Ago (Mid-Season)': [],
      'Older than 90 Days (Pre-Harvest)': [],
      'Plantation Date Not Specified': [],
    };

    const now = Date.now();
    plotRows.forEach((row) => {
      if (!row.sowingDate) {
        groups['Plantation Date Not Specified'].push(row);
        return;
      }
      const sown = new Date(row.sowingDate).getTime();
      if (isNaN(sown)) {
        groups['Plantation Date Not Specified'].push(row);
        return;
      }
      const diffDays = Math.floor((now - sown) / (1000 * 60 * 60 * 24));
      if (diffDays <= 15) {
        groups['Sown in Last 15 Days (Recent Sowing)'].push(row);
      } else if (diffDays <= 45) {
        groups['15 to 45 Days Ago (Vegetative Growth)'].push(row);
      } else if (diffDays <= 90) {
        groups['45 to 90 Days Ago (Mid-Season)'].push(row);
      } else {
        groups['Older than 90 Days (Pre-Harvest)'].push(row);
      }
    });

    return Object.entries(groups).filter(([_, list]) => list.length > 0);
  }, [plotRows]);

  const filteredByStageRows = useMemo(() => {
    if (selectedStageRadio === 'ALL') return plotRows;
    return plotRows.filter((row) => {
      const st = (row.stage || '').toUpperCase();
      if (selectedStageRadio === 'PLANTATION') return st.includes('PLANT') || st.includes('SOW') || st.includes('SEED');
      if (selectedStageRadio === 'VEGETATIVE') return st.includes('VEG') || st.includes('GROWTH');
      if (selectedStageRadio === 'FLOWERING') return st.includes('FLOWER') || st.includes('BUD');
      if (selectedStageRadio === 'HARVESTING') return st.includes('HARVEST') || st.includes('FRUIT');
      return st.includes(selectedStageRadio);
    });
  }, [plotRows, selectedStageRadio]);

  const farmerProfileById = useMemo(() => {
    const map = new Map<string, { kingId?: string | null; mobile?: string | null; state?: string | null; photoUrl?: string | null }>();
    farmerDetailQueries.forEach((query) => {
      const farmer = query.data?.farmer;
      if (farmer) map.set(farmer.id, { kingId: farmer.kingId, mobile: farmer.mobile, state: farmer.state, photoUrl: farmer.photoUrl });
    });
    return map;
  }, [farmerDetailQueries]);

  const farmerGroups = useMemo<FarmerGroup[]>(() => {
    const map = new Map<string, FarmerGroup>();

    activeCarePlanAssignments.forEach((assignment) => {
      const f = assignment.farmer;
      if (f && !map.has(f.id)) {
        map.set(f.id, {
          farmerId: f.id,
          farmerName: f.name ?? 'Farmer',
          kingId: f.kingId,
          mobile: f.mobile,
          state: f.state,
          photoUrl: f.photoUrl,
          rows: [],
        });
      }
    });

    plotRows.forEach((row) => {
      if (!map.has(row.farmerId)) {
        const profile = farmerProfileById.get(row.farmerId);
        map.set(row.farmerId, {
          farmerId: row.farmerId,
          farmerName: row.farmerName,
          kingId: profile?.kingId,
          mobile: profile?.mobile,
          state: profile?.state,
          photoUrl: profile?.photoUrl,
          rows: [],
        });
      }
      map.get(row.farmerId)!.rows.push(row);
    });
    return Array.from(map.values());
  }, [activeCarePlanAssignments, plotRows, farmerProfileById]);

  const farmersGroupedByState = useMemo(() => {
    const map = new Map<string, FarmerGroup[]>();
    farmerGroups.forEach((group) => {
      const state = group.state?.trim() || 'State Not Specified';
      if (!map.has(state)) map.set(state, []);
      map.get(state)!.push(group);
    });
    return Array.from(map.entries()).sort((a, b) => b[1].length - a[1].length);
  }, [farmerGroups]);

  const toggleExpand = (cropCycleId: string) => {
    tap();
    setExpandedCropCycleId((current) => (current === cropCycleId ? null : cropCycleId));
  };

  const toggleFarmerCollapse = (farmerId: string) => {
    tap();
    setExpandedFarmerId((current) => (current === farmerId ? null : farmerId));
  };

  const openSprayDetail = (item: SprayScheduleItem, title: string) => {
    setSprayDetailItem(item);
    setSprayDetailTitle(title);
  };

  return (
    <View style={[styles.container, { backgroundColor: isLight ? '#f1f5f9' : (tConfig.bg || '#020d06') }]}>
      {/* Unified Profile Header matching Home tab */}
      <RoleHeader
        currentRole={isGardenAdvisor ? 'GARDEN_ADVISOR' : 'FARM_ADVISOR'}
        profileName={user?.name || 'Advisor'}
        avatarUrl={user?.photoUrl || undefined}
      />

      {/* Theme-matched Section Title Strip */}
      <LinearGradient
        colors={isLight ? ['#ffffff', '#f0fdf4', '#dcfce7'] : ['#061a10', '#0a2e1d', '#03140c']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[
          styles.hero,
          {
            paddingTop: 12,
            paddingBottom: 12,
            borderBottomWidth: 1,
            borderBottomColor: isLight ? '#bbf7d0' : cardBorder,
          },
        ]}
      >
        <Text style={[styles.heroTitle, { color: isLight ? '#0f172a' : '#f8fafc' }]}>
          {isGardenAdvisor ? 'Gardens & Plants' : 'Farms & Crops'}
        </Text>
      </LinearGradient>

      {/* Main Farms & Crops view (Schedule & Calendar removed — available in dedicated Schedule tab) */}
        <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />} contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
          <View style={{ gap: 12 }}>
            {/* View & Grouping Dropdown Selector */}
            <View style={[styles.dropdownSelectorContainer, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#e2e8f0' : cardBorder }]}>
              <Text style={styles.dropdownSelectorHeaderLabel}>View & Filter By:</Text>
              <TouchableOpacity
                style={[styles.dropdownSelectorButton, { backgroundColor: isLight ? '#f8fafc' : innerBg, borderColor: isLight ? '#cbd5e1' : cardBorder }]}
                activeOpacity={0.8}
                onPress={() => { tap(); setDropdownOpen(true); }}
              >
                <View style={styles.dropdownSelectorLeft}>
                  <Ionicons name={currentOption.icon} size={18} color={theme.primary} />
                  <Text style={[styles.dropdownSelectorText, { color: textColor }]} numberOfLines={1}>
                    {currentOption.label}
                  </Text>
                </View>
                <Ionicons name="chevron-down" size={18} color={subTextColor} />
              </TouchableOpacity>
            </View>

            {/* FARMER / GARDENER WISE VIEW */}
            {groupByMode === 'FARMER_WISE' ? (
              <>
                {pendingAssignments && pendingAssignments.length > 0 ? (
                  <View style={[styles.pendingSection, { backgroundColor: isLight ? '#f0fdf4' : 'rgba(16, 185, 129, 0.1)', borderColor: isLight ? '#86efac' : 'rgba(16, 185, 129, 0.35)' }]}>
                    <Text style={styles.pendingTitle}>
                      🔔 New {isGardenAdvisor ? 'Garden Care' : 'Farmer'} Hire Requests ({pendingAssignments.length})
                    </Text>
                    {pendingAssignments.map((a) => (
                      <View key={a.id} style={[styles.pendingRow, { backgroundColor: isLight ? '#ffffff' : innerBg, borderColor: isLight ? '#dcfce7' : cardBorder }]}>
                        <TouchableOpacity
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}
                          activeOpacity={0.7}
                          onPress={() => {
                            tap();
                            setProfileModalFarmerId(a.farmerId);
                            setProfileModalAssignmentId(a.id);
                          }}
                        >
                          <InitialsAvatar name={a.farmer?.name ?? 'Farmer'} photoUrl={(a.farmer as any)?.photoUrl} size={32} />
                          <View style={{ flex: 1 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <Text style={[styles.pendingFarmerName, { color: textColor }]} numberOfLines={1}>{a.farmer?.name ?? 'Farmer'}</Text>
                              <View style={styles.viewProfileChip}>
                                <Ionicons name="eye-outline" size={10} color="#15803d" />
                                <Text style={styles.viewProfileChipText}>Profile</Text>
                              </View>
                            </View>
                            <Text style={[styles.pendingFarmerMeta, { color: subTextColor }]} numberOfLines={1}>
                              {a.farmer?.kingId ? `🔑 ${a.farmer.kingId} · ` : ''}{a.farmer?.mobile ? `📱 ${a.farmer.mobile}` : ''}
                            </Text>
                          </View>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.acceptBtn}
                          activeOpacity={0.85}
                          disabled={acceptAssignment.isPending}
                          onPress={() => {
                            tap();
                            acceptAssignment.mutate(a.id);
                          }}
                        >
                          <Ionicons name="checkmark-circle" size={14} color="#ffffff" />
                          <Text style={styles.acceptBtnText}>Accept</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.rejectBtn}
                          activeOpacity={0.85}
                          disabled={rejectAssignment.isPending}
                          onPress={() => {
                            tap();
                            rejectAssignment.mutate({ id: a.id });
                          }}
                        >
                          <Ionicons name="close-circle" size={14} color="#dc2626" />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                ) : null}

                {farmerGroups.map((group) => {
                  const isExpanded = expandedFarmerId === group.farmerId;
                  return (
                    <View key={group.farmerId} style={[styles.farmerCard, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#f1f5f9' : cardBorder }, premiumShadow('#0f172a', 'sm')]}>
                      <TouchableOpacity
                        style={styles.farmerCardHeader}
                        activeOpacity={0.75}
                        onPress={() => toggleFarmerCollapse(group.farmerId)}
                      >
                        <InitialsAvatar name={group.farmerName} photoUrl={group.photoUrl} size={36} />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <Text style={[styles.farmerCardName, { color: textColor }]}>{group.farmerName}</Text>
                            <TouchableOpacity
                              style={styles.viewProfileChip}
                              onPress={() => {
                                tap();
                                setProfileModalFarmerId(group.farmerId);
                              }}
                            >
                              <Ionicons name="eye-outline" size={10} color="#15803d" />
                              <Text style={styles.viewProfileChipText}>Profile</Text>
                            </TouchableOpacity>
                          </View>
                          <Text style={[styles.farmerCardMeta, { color: subTextColor }]}>
                            {group.kingId ? `🔑 ${group.kingId} · ` : ''}
                            {group.mobile ? `📱 ${group.mobile}` : ''}
                          </Text>
                          <View
                            style={{
                              backgroundColor: group.rows.length === 0 ? (isLight ? '#eff6ff' : 'rgba(59, 130, 246, 0.15)') : (isLight ? '#f0fdf4' : 'rgba(16, 185, 129, 0.15)'),
                              borderColor: group.rows.length === 0 ? (isLight ? '#93c5fd' : 'rgba(59, 130, 246, 0.35)') : (isLight ? '#86efac' : 'rgba(16, 185, 129, 0.35)'),
                              borderWidth: 1,
                              paddingHorizontal: 7,
                              paddingVertical: 3,
                              borderRadius: RADIUS.xs,
                              alignSelf: 'flex-start',
                              marginTop: 4,
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 10.5,
                                fontFamily: FONT.extraBold,
                                color: group.rows.length === 0 ? (isLight ? '#2563eb' : '#60a5fa') : (isLight ? '#15803d' : '#34d399'),
                              }}
                            >
                              {group.rows.length === 0 ? '🟦 0 Adopted Crops' : `🟩 ${group.rows.length} Adopted Crop${group.rows.length !== 1 ? 's' : ''}`}
                            </Text>
                          </View>
                        </View>
                        <FarmerWeatherChip farmerId={group.farmerId} />
                        <Ionicons name={isExpanded ? 'chevron-up' : 'chevron-down'} size={20} color={subTextColor} />
                      </TouchableOpacity>

                      {isExpanded && (
                        <View style={{ gap: 10, marginTop: 10 }}>
                          {group.rows.length === 0 ? (
                            <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: '#94a3b8', fontStyle: 'italic', paddingHorizontal: 12 }}>
                              No adopted crops listed for this farmer under your Crop Care Plan.
                            </Text>
                          ) : (
                            group.rows.map((row) => (
                              <CropCardItem
                                key={row.key}
                                row={row}
                                expandedCropCycleId={expandedCropCycleId}
                                toggleExpand={toggleExpand}
                                openSprayDetail={openSprayDetail}
                                router={router}
                                showFarmerInfo={false}
                                onOpenActivities={handleOpenActivities}
                                onOpenGallery={handleOpenWeeklyGallery}
                              />
                            ))
                          )}
                        </View>
                      )}
                    </View>
                  );
                })}
              </>
            ) : null}

            {/* CROP WISE VIEW */}
            {groupByMode === 'CROP_WISE' ? (
              <View style={{ gap: 12 }}>
                {cropsGroupedByName.map(([cropName, rows]) => {
                  const groupKey = `crop-${cropName}`;
                  const isExpanded = expandedGroupKeys[groupKey] !== false;
                  return (
                    <View key={cropName} style={[styles.farmerCard, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#f1f5f9' : cardBorder }, premiumShadow('#0f172a', 'sm')]}>
                      <TouchableOpacity
                        style={styles.collapsibleGroupHeader}
                        activeOpacity={0.75}
                        onPress={() => toggleGroupCollapse(groupKey)}
                      >
                        <Text style={[styles.groupHeaderTitle, { color: textColor }]}>🌾 {cropName} ({rows.length} Plot{rows.length !== 1 ? 's' : ''})</Text>
                        <Ionicons name={isExpanded ? 'chevron-up' : 'chevron-down'} size={18} color={subTextColor} />
                      </TouchableOpacity>

                      {isExpanded ? (
                        <View style={{ gap: 10, marginTop: 8 }}>
                          {rows.map((row) => (
                            <CropCardItem
                              key={row.key}
                              row={row}
                              expandedCropCycleId={expandedCropCycleId}
                              toggleExpand={toggleExpand}
                              openSprayDetail={openSprayDetail}
                              router={router}
                              showFarmerInfo={true}
                              onOpenActivities={handleOpenActivities}
                            />
                          ))}
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            ) : null}

            {/* STATE WISE VIEW (Only Farmer Details) */}
            {groupByMode === 'STATE_WISE' ? (
              <View style={{ gap: 12 }}>
                {farmersGroupedByState.map(([stateName, farmers]) => {
                  const groupKey = `state-${stateName}`;
                  const isExpanded = expandedGroupKeys[groupKey] !== false;
                  return (
                    <View key={stateName} style={[styles.farmerCard, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#f1f5f9' : cardBorder }, premiumShadow('#0f172a', 'sm')]}>
                      <TouchableOpacity
                        style={styles.collapsibleGroupHeader}
                        activeOpacity={0.75}
                        onPress={() => toggleGroupCollapse(groupKey)}
                      >
                        <Text style={[styles.groupHeaderTitle, { color: textColor }]}>
                          📍 {stateName} ({farmers.length} Farmer{farmers.length !== 1 ? 's' : ''})
                        </Text>
                        <Ionicons name={isExpanded ? 'chevron-up' : 'chevron-down'} size={18} color={subTextColor} />
                      </TouchableOpacity>

                      {isExpanded ? (
                        <View style={{ gap: 10, marginTop: 8 }}>
                          {farmers.map((farmer) => (
                            <View
                              key={farmer.farmerId}
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 10,
                                padding: 10,
                                borderRadius: RADIUS.md,
                                borderWidth: 1,
                                borderColor: isLight ? '#e2e8f0' : cardBorder,
                                backgroundColor: isLight ? '#f8fafc' : innerBg,
                              }}
                            >
                              <InitialsAvatar name={farmer.farmerName} photoUrl={farmer.photoUrl} size={38} />
                              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                  <Text style={[styles.farmerCardName, { color: textColor }]}>{farmer.farmerName}</Text>
                                  <TouchableOpacity
                                    style={styles.viewProfileChip}
                                    onPress={() => {
                                      tap();
                                      setProfileModalFarmerId(farmer.farmerId);
                                    }}
                                  >
                                    <Ionicons name="eye-outline" size={10} color="#15803d" />
                                    <Text style={styles.viewProfileChipText}>Profile</Text>
                                  </TouchableOpacity>
                                </View>
                                <Text style={[styles.farmerCardMeta, { color: subTextColor }]}>
                                  {farmer.kingId ? `🔑 ${farmer.kingId}` : '🔑 King ID: N/A'}
                                  {farmer.mobile ? ` · 📱 ${farmer.mobile}` : ''}
                                </Text>
                                <Text style={[styles.farmerCardMeta, { color: subTextColor }]}>
                                  📍 {farmer.state || stateName}
                                </Text>
                              </View>
                              <FarmerWeatherChip farmerId={farmer.farmerId} />
                            </View>
                          ))}
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            ) : null}

            {/* PLANTATION DATE WISE VIEW */}
            {groupByMode === 'DATE_WISE' ? (
              <View style={{ gap: 12 }}>
                {cropsGroupedByDate.map(([groupLabel, rows]) => {
                  const groupKey = `date-${groupLabel}`;
                  const isExpanded = expandedGroupKeys[groupKey] !== false;
                  return (
                    <View key={groupLabel} style={[styles.farmerCard, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#f1f5f9' : cardBorder }, premiumShadow('#0f172a', 'sm')]}>
                      <TouchableOpacity
                        style={styles.collapsibleGroupHeader}
                        activeOpacity={0.75}
                        onPress={() => toggleGroupCollapse(groupKey)}
                      >
                        <Text style={[styles.groupHeaderTitle, { color: textColor }]}>📅 {groupLabel} ({rows.length})</Text>
                        <Ionicons name={isExpanded ? 'chevron-up' : 'chevron-down'} size={18} color={subTextColor} />
                      </TouchableOpacity>

                      {isExpanded ? (
                        <View style={{ gap: 10, marginTop: 8 }}>
                          {rows.map((row) => (
                            <CropCardItem
                              key={row.key}
                              row={row}
                              expandedCropCycleId={expandedCropCycleId}
                              toggleExpand={toggleExpand}
                              openSprayDetail={openSprayDetail}
                              router={router}
                              showFarmerInfo={true}
                              onOpenActivities={handleOpenActivities}
                            />
                          ))}
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            ) : null}

            {/* STAGE WISE VIEW */}
            {groupByMode === 'STAGE_WISE' ? (
              <View style={{ gap: 12 }}>
                {filteredByStageRows.length === 0 ? (
                  <View style={styles.emptyCenter}>
                    <Ionicons name="leaf-outline" size={36} color="#cbd5e1" />
                    <Text style={[styles.emptyTitle, { color: textColor }]}>No Crops in Selected Stage</Text>
                    <Text style={[styles.emptySub, { color: subTextColor }]}>No active crop cycles match this growth stage.</Text>
                  </View>
                ) : (
                  (() => {
                    const groupKey = `stage-${selectedStageRadio}`;
                    const isExpanded = expandedGroupKeys[groupKey] !== false;
                    const stageLabel = STAGE_RADIO_OPTIONS?.find((s) => s.key === selectedStageRadio)?.label || 'Growth Stage';
                    return (
                      <View style={[styles.farmerCard, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#f1f5f9' : cardBorder }, premiumShadow('#0f172a', 'sm')]}>
                        <TouchableOpacity
                          style={styles.collapsibleGroupHeader}
                          activeOpacity={0.75}
                          onPress={() => toggleGroupCollapse(groupKey)}
                        >
                          <Text style={[styles.groupHeaderTitle, { color: textColor }]}>🌱 {stageLabel} ({filteredByStageRows.length})</Text>
                          <Ionicons name={isExpanded ? 'chevron-up' : 'chevron-down'} size={18} color={subTextColor} />
                        </TouchableOpacity>

                        {isExpanded ? (
                          <View style={{ gap: 10, marginTop: 8 }}>
                            {filteredByStageRows.map((row) => (
                              <CropCardItem
                                key={row.key}
                                row={row}
                                expandedCropCycleId={expandedCropCycleId}
                                toggleExpand={toggleExpand}
                                openSprayDetail={openSprayDetail}
                                router={router}
                                showFarmerInfo={true}
                                onOpenActivities={handleOpenActivities}
                                onOpenGallery={handleOpenWeeklyGallery}
                              />
                            ))}
                          </View>
                        ) : null}
                      </View>
                    );
                  })()
                )}
              </View>
            ) : null}
          </View>
        </ScrollView>

      <RenewModal
        visible={!!renewingFarmerId}
        farmerId={renewingFarmerId ?? undefined}
        onClose={() => setRenewingFarmerId(null)}
      />

      <CropActivitiesModal
        visible={showActivitiesModal}
        crop={selectedCropForActivities}
        onClose={() => {
          setShowActivitiesModal(false);
          setSelectedCropForActivities(null);
        }}
        isAdvisorView={true}
      />

      {/* Weekly Crop Gallery Modal for Doctor */}
      <Modal
        visible={!!galleryTargetRow}
        transparent
        animationType="slide"
        onRequestClose={() => setGalleryTargetRow(null)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'flex-end' }}>
          <View style={{
            backgroundColor: isLight ? '#ffffff' : cardBg,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            maxHeight: '86%',
            padding: 18,
            paddingBottom: 28,
            width: '100%',
            maxWidth: 720,
            alignSelf: 'center',
          }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: 16, fontFamily: FONT.extraBold, color: textColor }} numberOfLines={1}>
                  Weekly Crop Gallery · {galleryTargetRow?.cropName}
                </Text>
                <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: subTextColor }} numberOfLines={1}>
                  {galleryTargetRow?.farmerName} · {galleryTargetRow?.plotName}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setGalleryTargetRow(null)}
                style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: isLight ? '#f1f5f9' : '#1e293b', alignItems: 'center', justifyContent: 'center' }}
              >
                <Ionicons name="close" size={20} color={textColor} />
              </TouchableOpacity>
            </View>

            {isLoadingGallery ? (
              <ActivityIndicator color="#16a34a" size="large" style={{ marginVertical: 32 }} />
            ) : (() => {
              const weeklyPhotos = galleryMedia?.photos || [];
              const weeklyBatches = galleryMedia?.rawRows?.length
                ? buildCropActivityMediaBatches(galleryMedia.rawRows, galleryRemark?.history || [])
                : [];
              const displayPhotos: string[] = weeklyPhotos.length > 0
                ? weeklyPhotos
                : weeklyBatches
                    .filter((b) => b.isActiveDisplay)
                    .flatMap((b) => (b.photos || []).map((p: any) => (typeof p === 'string' ? p : p.url)))
                    .filter(Boolean);
              const videoUrl = galleryMedia?.video || null;
              const audioUrl = galleryMedia?.audio || null;
              const remarkText = galleryRemark?.remarksText || '';

              return (
                <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: isLight ? '#f0fdf4' : 'rgba(22, 163, 74, 0.14)', padding: 10, borderRadius: RADIUS.md, borderWidth: 1, borderColor: isLight ? '#bbf7d0' : 'rgba(22, 163, 74, 0.35)' }}>
                    <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#15803d' }}>
                      Current 7-Day Weekly Gallery
                    </Text>
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#16a34a' }}>
                      {galleryMedia?.daysRemaining ? `${galleryMedia.daysRemaining}d left` : `${displayPhotos.length} Photo(s)`}
                    </Text>
                  </View>

                  {displayPhotos.length === 0 ? (
                    <View style={{ padding: 24, borderRadius: RADIUS.md, backgroundColor: isLight ? '#f8fafc' : innerBg, borderWidth: 1, borderColor: isLight ? '#e2e8f0' : cardBorder, alignItems: 'center', gap: 6 }}>
                      <Ionicons name="image-outline" size={32} color={subTextColor} />
                      <Text style={{ fontSize: 14, fontFamily: FONT.extraBold, color: textColor }}>No Photo</Text>
                      <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: subTextColor, textAlign: 'center' }}>
                        Farmer has not uploaded any photos this week for this crop.
                      </Text>
                    </View>
                  ) : (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                      {displayPhotos.map((uri, idx) => (
                        <TouchableOpacity
                          key={`${uri}_${idx}`}
                          activeOpacity={0.85}
                          onPress={() => setPreviewGalleryPhoto(uri)}
                          style={{ borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: isLight ? '#cbd5e1' : cardBorder }}
                        >
                          <Image source={{ uri }} style={{ width: 120, height: 120 }} resizeMode="cover" />
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  )}

                  {videoUrl && (
                    <TouchableOpacity
                      activeOpacity={0.85}
                      onPress={() => Linking.openURL(videoUrl).catch(() => {})}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', backgroundColor: isLight ? '#eff6ff' : 'rgba(59, 130, 246, 0.16)', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: '#3b82f6' }}
                    >
                      <Ionicons name="videocam" size={16} color="#2563eb" />
                      <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#2563eb' }}>Watch Weekly Field Video</Text>
                    </TouchableOpacity>
                  )}

                  {audioUrl && (
                    <CropRemarksSection
                      readOnly={true}
                      remarksText=""
                      audioUri={audioUrl}
                      cropName={galleryTargetRow?.cropName || 'Crop'}
                      farmerName={galleryTargetRow?.farmerName || 'Farmer'}
                    />
                  )}

                  {remarkText ? (
                    <View style={{ backgroundColor: isLight ? '#f8fafc' : innerBg, padding: 10, borderRadius: RADIUS.md, borderWidth: 1, borderColor: isLight ? '#e2e8f0' : cardBorder }}>
                      <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: subTextColor }}>Farmer Remarks:</Text>
                      <Text style={{ fontSize: 12.5, fontFamily: FONT.medium, color: textColor, marginTop: 2 }}>{remarkText}</Text>
                    </View>
                  ) : null}
                </ScrollView>
              );
            })()}
          </View>
        </View>
      </Modal>

      {/* Fullscreen Zoomable Weekly Gallery Photo Inspection */}
      <ZoomablePhotoModal
        visible={!!previewGalleryPhoto}
        uri={previewGalleryPhoto}
        title={galleryTargetRow ? `${galleryTargetRow.cropName} · Weekly Gallery` : 'Crop Photo Inspection'}
        onClose={() => setPreviewGalleryPhoto(null)}
      />

      {/* Farmer Profile Modal (for Agricultural Advisors) */}
      <FarmerProfileModal
        visible={!!profileModalFarmerId && !isGardenAdvisor}
        farmerId={profileModalFarmerId}
        assignmentId={profileModalAssignmentId}
        onClose={() => {
          setProfileModalFarmerId(null);
          setProfileModalAssignmentId(null);
        }}
      />

      {/* Gardener Botanical Inspection Modal (for Garden Doctors & Horticulturists) */}
      <DoctorBotanicalInspectionModal
        visible={!!profileModalFarmerId && isGardenAdvisor}
        gardenerId={profileModalFarmerId}
        onClose={() => {
          setProfileModalFarmerId(null);
          setProfileModalAssignmentId(null);
        }}
      />

      <Modal visible={!!sprayDetailItem} transparent animationType="slide" onRequestClose={() => setSprayDetailItem(null)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#e2e8f0' : cardBorder }]}>
            <View style={styles.modalHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.modalTitle, { color: textColor }]}>🧪 Schedule Detail</Text>
                <Text style={styles.modalSub}>{sprayDetailTitle}</Text>
              </View>
              <TouchableOpacity style={[styles.closeBtn, { backgroundColor: isLight ? '#f1f5f9' : innerBg }]} onPress={() => setSprayDetailItem(null)}>
                <Ionicons name="close" size={20} color={subTextColor} />
              </TouchableOpacity>
            </View>
            <View style={[styles.modalHeaderDivider, { backgroundColor: isLight ? '#f1f5f9' : cardBorder }]} />

            {sprayDetailItem ? (
              <ScrollView showsVerticalScrollIndicator={false}>
                <SprayDetailCard item={sprayDetailItem} />
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Dropdown Options Modal */}
      <Modal
        visible={isDropdownOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setDropdownOpen(false)}
      >
        <TouchableOpacity
          style={styles.dropdownModalOverlay}
          activeOpacity={1}
          onPress={() => setDropdownOpen(false)}
        >
          <TouchableOpacity activeOpacity={1} style={[styles.dropdownModalCard, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#e2e8f0' : cardBorder }]}>
            <View style={styles.dropdownModalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="filter" size={18} color={theme.primary} />
                <Text style={[styles.dropdownModalTitle, { color: textColor }]}>Select View & Filter</Text>
              </View>
              <TouchableOpacity
                style={[styles.closeBtn, { backgroundColor: isLight ? '#f1f5f9' : innerBg }]}
                onPress={() => setDropdownOpen(false)}
              >
                <Ionicons name="close" size={18} color={subTextColor} />
              </TouchableOpacity>
            </View>
            <View style={[styles.modalHeaderDivider, { backgroundColor: isLight ? '#f1f5f9' : cardBorder }]} />

            <ScrollView style={{ maxHeight: 400 }} showsVerticalScrollIndicator={false}>
              <Text style={styles.dropdownSectionTitle}>GENERAL VIEWS</Text>
              {dropdownOptions.filter((o) => !o.isStageOption).map((opt) => {
                const isSelected = activeDropdownKey === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    style={[styles.dropdownItem, isSelected ? styles.dropdownItemActive : { backgroundColor: isLight ? '#f8fafc' : innerBg }]}
                    onPress={() => {
                      tap();
                      setGroupByMode(opt.groupByMode);
                      if (opt.stageRadio) setSelectedStageRadio(opt.stageRadio);
                      setDropdownOpen(false);
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                      <Ionicons name={opt.icon} size={18} color={isSelected ? theme.primary : subTextColor} />
                      <Text style={[styles.dropdownItemText, isSelected ? styles.dropdownItemTextActive : { color: textColor }]}>
                        {opt.label}
                      </Text>
                    </View>
                    {isSelected ? (
                      <Ionicons name="checkmark-circle" size={20} color={theme.primary} />
                    ) : null}
                  </TouchableOpacity>
                );
              })}

              <Text style={[styles.dropdownSectionTitle, { marginTop: 14 }]}>GROWTH STAGE FILTERS</Text>
              {dropdownOptions.filter((o) => o.isStageOption).map((opt) => {
                const isSelected = activeDropdownKey === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    style={[styles.dropdownItem, isSelected ? styles.dropdownItemActive : { backgroundColor: isLight ? '#f8fafc' : innerBg }]}
                    onPress={() => {
                      tap();
                      setGroupByMode(opt.groupByMode);
                      if (opt.stageRadio) setSelectedStageRadio(opt.stageRadio);
                      setDropdownOpen(false);
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                      <Ionicons name={opt.icon} size={18} color={isSelected ? theme.primary : subTextColor} />
                      <Text style={[styles.dropdownItemText, isSelected ? styles.dropdownItemTextActive : { color: textColor }]}>
                        {opt.label}
                      </Text>
                    </View>
                    {isSelected ? (
                      <Ionicons name="checkmark-circle" size={20} color={theme.primary} />
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  hero: { paddingTop: 14, paddingBottom: 12, paddingHorizontal: SPACING.lg },
  heroTitle: { color: '#fff', fontSize: 17, fontFamily: FONT.extraBold, letterSpacing: -0.2 },
  heroSubtitle: { color: 'rgba(255,255,255,0.85)', fontSize: 11, fontFamily: FONT.medium, marginTop: 1 },
  list: { padding: SPACING.md, gap: 8, paddingBottom: SPACING.xl },
  subGroupChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  subGroupChipActive: {
    backgroundColor: theme.primary,
    borderColor: theme.primary,
  },
  subGroupChipText: {
    fontSize: 11.5,
    fontFamily: FONT.semiBold,
    color: '#475569',
  },
  subGroupChipTextActive: {
    color: '#ffffff',
    fontFamily: FONT.bold,
  },
  stageTabContainer: {
    backgroundColor: '#ffffff',
    padding: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginTop: 2,
  },
  stageTabHeaderTitle: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  stageTabChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  stageTabChipActive: {
    backgroundColor: theme.primary,
    borderColor: theme.primary,
  },
  stageTabChipText: {
    fontSize: 11,
    fontFamily: FONT.semiBold,
    color: theme.primary,
  },
  stageTabChipTextActive: {
    color: '#ffffff',
    fontFamily: FONT.bold,
  },
  pendingSection: { backgroundColor: '#f0fdf4', borderRadius: RADIUS.md, padding: 10, borderWidth: 1.5, borderColor: '#86efac', gap: 8 },
  pendingTitle: { fontSize: 12.5, fontFamily: FONT.extraBold, color: '#15803d' },
  pendingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#ffffff', padding: 8, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: '#dcfce7' },
  pendingFarmerName: { fontSize: 12.5, fontFamily: FONT.bold, color: '#0f172a' },
  pendingFarmerMeta: { fontSize: 10.5, fontFamily: FONT.medium, color: '#64748b', marginTop: 1 },
  viewProfileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#dcfce7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  viewProfileChipText: {
    fontSize: 10,
    fontFamily: FONT.bold,
    color: '#15803d',
  },
  acceptBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#16a34a', paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.pill },
  acceptBtnText: { color: '#ffffff', fontSize: 11, fontFamily: FONT.bold },
  rejectBtn: { padding: 4 },
  farmerCard: { backgroundColor: '#ffffff', borderRadius: RADIUS.md, borderWidth: 1, borderColor: '#f1f5f9', padding: 12, gap: 8 },
  farmerCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  farmerCardName: { fontSize: 14, fontFamily: FONT.extraBold, color: '#0f172a' },
  farmerCardMeta: { fontSize: 11, fontFamily: FONT.medium, color: '#64748b', marginTop: 1 },
  collapsibleGroupHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 },
  groupHeaderTitle: { fontSize: 13, fontFamily: FONT.extraBold, color: '#0f172a' },
  emptyCenter: { alignItems: 'center', justifyContent: 'center', padding: 30, gap: 6 },
  emptyTitle: { fontSize: 14, fontFamily: FONT.bold, color: '#334155' },
  emptySub: { fontSize: 11.5, fontFamily: FONT.medium, color: '#94a3b8', textAlign: 'center' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  modalCard: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    gap: 4,
    ...premiumShadow('#000000', 'lg'),
  },
  modalHeaderRow: { flexDirection: 'row', alignItems: 'center' },
  modalHeaderDivider: { height: 1, backgroundColor: '#f1f5f9', marginTop: 10, marginBottom: 8 },
  modalTitle: { fontSize: 16, fontFamily: FONT.extraBold, color: '#0f172a' },
  modalSub: { fontSize: 12, fontFamily: FONT.bold, color: theme.primary, marginTop: 2 },
  closeBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#f1f5f9', alignItems: 'center', justifyContent: 'center' },
  mainTabHeaderContainer: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    padding: 5,
    marginHorizontal: 12,
    marginTop: 10,
    marginBottom: 4,
    borderRadius: RADIUS.lg,
    gap: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    ...premiumShadow('#000000', 'sm'),
  },
  mainTabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: RADIUS.md,
    backgroundColor: '#f8fafc',
  },
  mainTabBtnActive: {
    backgroundColor: theme.primary,
  },
  mainTabBtnText: {
    fontSize: 12.5,
    fontFamily: FONT.bold,
    color: '#475569',
  },
  mainTabBtnTextActive: {
    color: '#ffffff',
  },
  dropdownSelectorContainer: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 6,
    ...premiumShadow('#000000', 'sm'),
  },
  dropdownSelectorHeaderLabel: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  dropdownSelectorButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  dropdownSelectorLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  dropdownSelectorText: {
    fontSize: 13.5,
    fontFamily: FONT.bold,
    color: '#0f172a',
  },
  dropdownModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.md,
  },
  dropdownModalCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.xl,
    padding: SPACING.md,
    gap: 4,
    ...premiumShadow('#000000', 'lg'),
  },
  dropdownModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dropdownModalTitle: {
    fontSize: 15,
    fontFamily: FONT.extraBold,
    color: '#0f172a',
  },
  dropdownSectionTitle: {
    fontSize: 11,
    fontFamily: FONT.extraBold,
    color: '#94a3b8',
    letterSpacing: 0.8,
    marginBottom: 6,
    marginLeft: 4,
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: RADIUS.sm,
    marginBottom: 4,
    backgroundColor: '#f8fafc',
  },
  dropdownItemActive: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  dropdownItemText: {
    fontSize: 13.5,
    fontFamily: FONT.semiBold,
    color: '#334155',
  },
  dropdownItemTextActive: {
    fontFamily: FONT.bold,
    color: theme.primary,
  },
  viewTimelineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    marginTop: 6,
  },
  viewTimelineBtnText: {
    fontSize: 12,
    fontFamily: FONT.semiBold,
    color: theme.primary,
  },
  expandedPanel: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  initialsAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#0284c7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  initialsAvatarText: {
    color: '#ffffff',
    fontSize: 13,
    fontFamily: FONT.bold,
  },
  weatherChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#f0f9ff',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: '#bae6fd',
  },
  weatherChipText: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#0369a1',
  },
  cropCard: {
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.lg,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginTop: 8,
  },
  cropCardHeaderRow: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 10,
  },
  cropCardTitle: {
    fontSize: 13.5,
    fontFamily: FONT.extraBold,
    color: '#0f172a',
  },
  plotCardMeta: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: '#64748b',
    marginTop: 2,
  },
});
