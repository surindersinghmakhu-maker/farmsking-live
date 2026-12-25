import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, TouchableOpacity, ActivityIndicator, Platform, Alert, TextInput, Modal, Linking, Image, useWindowDimensions } from 'react-native';
import { usePullToRefresh } from '@/src/hooks/usePullToRefresh';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from '@/src/utils/haptics';
import { useRouter } from 'expo-router';
import { RoleHeader } from './RoleHeader';
import { useAuth } from '@/src/store/auth-context';
import { RoleThemes } from '@/constants/Colors';
import { showAlert } from '@/src/utils/crossPlatformAlert';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import {
  useFarmerStats,
  useFarmersList,
  useSendRenewalReminder,
  useAcceptAssignment,
  useRejectAssignment,
  useMyAdvisorPlans,
  useSaveAdvisorPlan,
  useScheduleGroupCall,
  useSendGroupCallAlert,
  useAdvisorGroupEvents,
} from '@/src/hooks/useAdvisorAssignments';
import {
  useAdvisorDelayedSchedule,
  useAdvisorTodaySchedule,
  useRemindSchedule,
  useUpdateSchedule,
} from '@/src/hooks/useCropActivitySchedules';
import { useAcceptCropByAdvisor, useRejectCropByAdvisor, usePendingCropsForAdvisor, useAcceptedCropsForAdvisor, useCompleteCropRequirement, useUpdateCrop, useCropFullActivities } from '@/src/hooks/useCrops';
import {
  fetchCropMediaFromStore,
  fetchCropRemarkFromStore,
  buildCropActivityMediaBatches,
  uploadSingleCropMedia,
  HydratedCropMedia,
  CropRemarkResponse,
} from '@/src/utils/crop-media';
import { CropRemarksSection } from '@/components/CropRemarksSection';
import { useLanguage } from '@/src/store/language-context';
import { CROP_CATEGORIES } from '@/src/constants/cropCategories';
import { useMyCallRequests, useResolveCallRequest } from '@/src/hooks/useCallRequests';
import { useAdvisorWeatherAlerts, useUserWeather } from '@/src/hooks/useWeather';
import { useAssignedCropProblems, useRespondToCropProblem, useStartReviewCropProblem } from '@/src/hooks/useCropProblems';
import { useQuery } from '@tanstack/react-query';
import { apiClient, resolveMediaUrl } from '@/src/api/client';
import type { CallRequest } from '@/src/api/callRequests.api';
import type { FarmerWeatherAlert } from '@/src/api/weather.api';
import { CropActivitySchedule, AdvisorReviewCropCycle, CropProblem } from '@/src/types/api';
import { useGroupVoiceCall } from '@/src/hooks/useGroupVoiceCall';
import { GroupVoiceCallModal } from '@/src/components/chat/GroupVoiceCallModal';
import { DoctorMessengerModal } from '@/src/components/chat/DoctorMessengerModal';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { useAppSettings } from '@/src/hooks/useAppSettings';
import { useMyWallet } from '@/src/hooks/useWallet';
import { useDoctorSettings } from '@/src/hooks/useDoctorSettings';
import { AdvisorScheduleTimeline } from '@/src/components/AdvisorScheduleTimeline';
import { useMySprayItemTemplates } from '@/src/hooks/useSprayItemTemplates';
import { QuickAddDoseItemModal } from '@/src/components/QuickAddDoseItemModal';
import { ZoomablePhotoModal } from '@/src/components/ZoomablePhotoModal';
import { showAppToast } from '@/src/components/GlobalToastHost';
import { DatePickerField } from '@/src/components/DatePickerField';

type TabKey = 'SUBMISSIONS' | 'TODAY' | 'WEATHER' | 'NO_SCHEDULE' | 'RENEWAL';

const EDIT_AREA_UNITS: { value: string; label: string }[] = [
  { value: 'ACRE', label: 'Acre / Killa' },
  { value: 'KANAL', label: 'Kanal' },
  { value: 'MARLA', label: 'Marla' },
  { value: 'BIGHA', label: 'Bigha' },
  { value: 'BISWA', label: 'Biswa' },
  { value: 'KATTHA', label: 'Kattha' },
  { value: 'HECTARE', label: 'Hectare' },
  { value: 'GUNTA', label: 'Gunta' },
  { value: 'SQ_FT', label: 'Sq Ft / Gaj' },
];

const EDIT_GROWTH_STAGES: { value: string; label: string }[] = [
  { value: 'PLANTATION', label: 'Planting' },
  { value: 'VEGETATIVE', label: 'Vegetative' },
  { value: 'FLOWERING', label: 'Flowering' },
  { value: 'HARVESTING', label: 'Harvesting' },
];

function isScheduleFinishedOrMissing(crop: AdvisorReviewCropCycle): boolean {
  if (!crop.assignedSchedule || !crop.assignedSchedule.trim()) {
    return true;
  }
  const scheduleStr = crop.assignedSchedule;
  if (scheduleStr.toLowerCase().includes('completed') || scheduleStr.toLowerCase().includes('finished')) {
    return true;
  }
  const dateRegex = /\b(\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}|\d{4}-\d{2}-\d{2})\b/g;
  const matches = [...scheduleStr.matchAll(dateRegex)];
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (matches.length > 0) {
    let hasFutureDate = false;
    for (const match of matches) {
      const parsedDate = new Date(match[0]);
      if (!isNaN(parsedDate.getTime())) {
        parsedDate.setHours(0, 0, 0, 0);
        if (parsedDate.getTime() >= today.getTime()) {
          hasFutureDate = true;
          break;
        }
      }
    }
    if (!hasFutureDate) return true;
  }
  return false;
}

const SOIL_TYPE_LABELS: Record<string, string> = {
  ALLUVIAL: '🌾 Alluvial Soil',
  BLACK: '⬛ Black Soil',
  RED: '🔴 Red Soil',
  LATERITE: '🪨 Laterite Soil',
  SANDY: '⏳ Sandy Soil',
  CLAY: '🏺 Clay Soil',
  LOAMY: '🌱 Loamy Soil',
  SALINE_ALKALINE: '🧂 Saline / Alkaline Soil',
};

const WATER_TYPE_LABELS: Record<string, string> = {
  BOREWELL_TUBEWELL: '🚰 Tubewell / Borewell',
  CANAL: '🌊 Canal Water',
  RIVER: '🏞️ River Water',
  POND_LAKE: '💧 Pond / Lake',
  RAINFED: '🌧️ Rainfed',
  TAP_MUNICIPAL: '🚿 Drip / Tap Municipal',
};

function formatSoil(soil?: string | null): string {
  if (!soil) return 'Not Specified';
  return SOIL_TYPE_LABELS[soil.toUpperCase()] || soil;
}

function formatWater(water?: string | null): string {
  if (!water) return 'Not Specified';
  return WATER_TYPE_LABELS[water.toUpperCase()] || water;
}

function CropReviewWeatherSection({ farmerId, isLight, textColor, subTextColor }: { farmerId?: string; isLight: boolean; textColor: string; subTextColor: string }) {
  const { data: weather, isLoading } = useUserWeather(farmerId);

  return (
    <View style={[styles.proCardSection, { backgroundColor: isLight ? '#f0f9ff' : '#042238', borderColor: isLight ? '#bae6fd' : 'rgba(56, 189, 248, 0.25)' }]}>
      <View style={[styles.proCardSectionHeader, { borderBottomColor: isLight ? '#bae6fd' : 'rgba(255, 255, 255, 0.08)' }]}>
        <Ionicons name="partly-sunny" size={14} color="#0284c7" />
        <Text style={[styles.proCardSectionTitle, { color: '#0284c7' }]}>Farmer Live Weather Telemetry</Text>
        {weather?.locationLabel ? (
          <Text style={{ fontSize: 10, fontFamily: FONT.medium, color: subTextColor, marginLeft: 'auto' }}>
            📍 {weather.locationLabel}
          </Text>
        ) : null}
      </View>

      {isLoading ? (
        <View style={{ paddingVertical: 12, alignItems: 'center' }}>
          <ActivityIndicator size="small" color="#0284c7" />
        </View>
      ) : weather ? (
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons
                name={weather.isRaining ? 'rainy' : weather.condition?.toLowerCase().includes('cloud') ? 'cloudy' : 'sunny'}
                size={22}
                color={weather.isRaining ? '#0284c7' : '#f59e0b'}
              />
              <View>
                <Text style={{ fontSize: 14, fontFamily: FONT.extraBold, color: textColor }}>
                  {weather.temperatureC}°C <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: subTextColor }}>({weather.condition})</Text>
                </Text>
                <Text style={{ fontSize: 10, fontFamily: FONT.medium, color: subTextColor }}>
                  Feels like {weather.feelsLikeC}°C
                </Text>
              </View>
            </View>

            {weather.isRaining ? (
              <View style={{ backgroundColor: '#0284c7', paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.pill }}>
                <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#ffffff' }}>🌧️ Rain Active</Text>
              </View>
            ) : null}
          </View>

          <View style={{ flexDirection: 'row', gap: 6 }}>
            <View style={[styles.proGridBox, { flex: 1, backgroundColor: isLight ? '#ffffff' : '#082f49', borderColor: isLight ? '#e0f2fe' : 'rgba(56, 189, 248, 0.2)' }]}>
              <Text style={[styles.proGridLabel, { color: subTextColor }]}>💧 Humidity</Text>
              <Text style={[styles.proGridVal, { color: textColor }]}>{weather.humidityPct}%</Text>
            </View>

            <View style={[styles.proGridBox, { flex: 1, backgroundColor: isLight ? '#ffffff' : '#082f49', borderColor: isLight ? '#e0f2fe' : 'rgba(56, 189, 248, 0.2)' }]}>
              <Text style={[styles.proGridLabel, { color: subTextColor }]}>💨 Wind Speed</Text>
              <Text style={[styles.proGridVal, { color: textColor }]}>{(weather.windSpeedMs * 3.6).toFixed(1)} km/h</Text>
            </View>

            <View style={[styles.proGridBox, { flex: 1, backgroundColor: isLight ? '#ffffff' : '#082f49', borderColor: isLight ? '#e0f2fe' : 'rgba(56, 189, 248, 0.2)' }]}>
              <Text style={[styles.proGridLabel, { color: subTextColor }]}>🌧️ 3-Day Rain</Text>
              <Text style={[styles.proGridVal, { color: (weather.forecast ?? []).some(f => f.isRaining || f.precipitationMm >= 2) ? '#0284c7' : textColor }]}>
                {(weather.forecast ?? []).some(f => f.isRaining || f.precipitationMm >= 2) ? 'Expected' : 'None'}
              </Text>
            </View>
          </View>
        </View>
      ) : (
        <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: subTextColor, fontStyle: 'italic', paddingVertical: 4 }}>
          Live micro-climate telemetry unavailable for this plot.
        </Text>
      )}
    </View>
  );
}

const TAB_META: Record<TabKey, { label: string; icon: keyof typeof Ionicons.glyphMap; color: string; bg: string; border: string }> = {
  SUBMISSIONS: { label: 'Requests', icon: 'cloud-upload', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.12)', border: 'rgba(56, 189, 248, 0.35)' },
  TODAY: { label: 'Today Task', icon: 'today', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.12)', border: 'rgba(245, 158, 11, 0.35)' },
  WEATHER: { label: 'Weather', icon: 'rainy', color: '#0ea5e9', bg: 'rgba(14, 165, 233, 0.12)', border: 'rgba(14, 165, 233, 0.35)' },
  NO_SCHEDULE: { label: 'Unscheduled', icon: 'warning', color: '#fb923c', bg: 'rgba(251, 146, 60, 0.12)', border: 'rgba(251, 146, 60, 0.35)' },
  RENEWAL: { label: 'Renewal', icon: 'refresh-circle', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.12)', border: 'rgba(245, 158, 11, 0.35)' },
};
const TAB_ORDER: TabKey[] = ['SUBMISSIONS', 'TODAY', 'WEATHER', 'NO_SCHEDULE', 'RENEWAL'];

export interface AuditTableRow {
  id: string;
  requestId: string;
  type: 'CROPS' | 'CALLS' | 'FARMERS' | 'PROBLEMS';
  typeLabel: string;
  typeIcon: keyof typeof Ionicons.glyphMap;
  typeColor: string;
  farmerName: string;
  farmerMobile?: string;
  farmerKingId?: string;
  location?: string;
  title: string;
  details: string;
  dateStr: string;
  timeStr: string;
  dateTimestamp: number;
  status: string;
  severity?: string;
  raw: any;
}

const REQUEST_TYPE_PALETTE: Record<
  AuditTableRow['type'],
  { label: string; accent: string; lightBg: string; darkBg: string; badgeBgLight: string; badgeBgDark: string }
> = {
  CROPS: {
    label: 'CROP',
    accent: '#059669',
    lightBg: '#f0fdf4',
    darkBg: 'rgba(16, 185, 129, 0.11)',
    badgeBgLight: '#dcfce7',
    badgeBgDark: 'rgba(16, 185, 129, 0.24)',
  },
  CALLS: {
    label: 'CALL',
    accent: '#d97706',
    lightBg: '#fffbeb',
    darkBg: 'rgba(245, 158, 11, 0.11)',
    badgeBgLight: '#fef3c7',
    badgeBgDark: 'rgba(245, 158, 11, 0.24)',
  },
  FARMERS: {
    label: 'FARMER',
    accent: '#2563eb',
    lightBg: '#eff6ff',
    darkBg: 'rgba(59, 130, 246, 0.12)',
    badgeBgLight: '#dbeafe',
    badgeBgDark: 'rgba(59, 130, 246, 0.24)',
  },
  PROBLEMS: {
    label: 'SOS',
    accent: '#e11d48',
    lightBg: '#fff1f2',
    darkBg: 'rgba(244, 63, 94, 0.12)',
    badgeBgLight: '#ffe4e6',
    badgeBgDark: 'rgba(244, 63, 94, 0.24)',
  },
};

const theme = RoleThemes.FARM_ADVISOR;

export const AdvisorDashboardView: React.FC = () => {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768;
  const { colors: tConfig, isDark, isLight, cardBg, cardBorder, textColor, subTextColor, innerBg } = useExecutiveTheme();
  const router = useRouter();
  const { user } = useAuth();
  const { t } = useLanguage();
  const { data: wallet } = useMyWallet();
  const { data: appSettings } = useAppSettings();
  const platformFeePercent = appSettings?.advisorPlatformFeePercent ?? 10.0;
  const adminFeePercent = appSettings?.advisorAdminFeePercent ?? 10.0;
  const doctorPayoutPercent = Math.max(0, 100 - (platformFeePercent + adminFeePercent));
  const { data: farmerStats } = useFarmerStats();
  const stats = farmerStats ?? { total: 0, active: 0, inactive: 0 };

  const { data: todayScheduleRaw, isLoading: isLoadingToday } = useAdvisorTodaySchedule();
  const todaySchedule = useMemo(
    () => (todayScheduleRaw ?? []).filter((t) => t.status !== 'COMPLETED' && t.status !== 'SKIPPED'),
    [todayScheduleRaw],
  );
  const { data: delayedSchedule, isLoading: isLoadingDelayed } = useAdvisorDelayedSchedule();
  const pendingCropsQuery = usePendingCropsForAdvisor();
  const { data: pendingCrops, isLoading: isLoadingPendingCrops } = pendingCropsQuery;
  const { data: acceptedCrops, isLoading: isLoadingAcceptedCrops } = useAcceptedCropsForAdvisor();
  const acceptCrop = useAcceptCropByAdvisor();
  const rejectCrop = useRejectCropByAdvisor();
  const completeCropReq = useCompleteCropRequirement();
  const { data: callRequests, isLoading: isLoadingCallRequests } = useMyCallRequests();
  const pendingCallRequests = (callRequests ?? []).filter((r) => r.status === 'PENDING');
  const { data: weatherAlerts, isLoading: isLoadingWeatherAlerts } = useAdvisorWeatherAlerts();

  const noScheduleCrops = useMemo(() => (acceptedCrops ?? []).filter(isScheduleFinishedOrMissing), [acceptedCrops]);

  const { data: pendingFarmersList, isLoading: isLoadingPendingFarmers } = useFarmersList('PENDING');
  const { data: expiredFarmersList, isLoading: isLoadingExpiredFarmers } = useFarmersList('EXPIRED');
  const sendRenewalReminderMutation = useSendRenewalReminder();
  const { data: assignedProblems, isLoading: isLoadingProblems } = useAssignedCropProblems();
  const acceptAssignment = useAcceptAssignment();
  const rejectAssignment = useRejectAssignment();
  const respondProblem = useRespondToCropProblem();
  const startReviewProblem = useStartReviewCropProblem();

  const pendingFarmerRequests = pendingFarmersList ?? [];
  const pendingProblems = (assignedProblems ?? []).filter((p) => p.status === 'REPORTED' || p.status === 'UNDER_REVIEW');
  const resolvedProblems = (assignedProblems ?? []).filter((p) => p.status !== 'REPORTED' && p.status !== 'UNDER_REVIEW');

  const isGroupVoiceCallEnabled = (appSettings as any)?.groupVoiceCallEnabled ?? true;
  const { data: doctorSettings } = useDoctorSettings(user?.id);

  const voiceCallHook = useGroupVoiceCall();
  const [showVoiceCallModal, setShowVoiceCallModal] = useState(false);
  const [selectedReviewCrop, setSelectedReviewCrop] = useState<AdvisorReviewCropCycle | null>(null);
  const [reviewCropMedia, setReviewCropMedia] = useState<HydratedCropMedia | null>(null);
  const [reviewCropRemark, setReviewCropRemark] = useState<CropRemarkResponse | null>(null);
  const [isLoadingReviewMedia, setIsLoadingReviewMedia] = useState(false);
  const [previewGalleryPhotoUrl, setPreviewGalleryPhotoUrl] = useState<string | null>(null);
  const { data: reviewCropActivities, isLoading: isLoadingReviewActivities } = useCropFullActivities(
    selectedReviewCrop?.id,
    Boolean(selectedReviewCrop?.id),
  );

  useEffect(() => {
    if (!selectedReviewCrop?.id) {
      setReviewCropMedia(null);
      setReviewCropRemark(null);
      return;
    }
    let cancelled = false;
    setIsLoadingReviewMedia(true);
    Promise.all([
      fetchCropMediaFromStore(selectedReviewCrop.id).catch(() => null),
      fetchCropRemarkFromStore(selectedReviewCrop.id).catch(() => null),
    ]).then(([media, remark]) => {
      if (cancelled) return;
      setReviewCropMedia(media);
      setReviewCropRemark(remark);
      setIsLoadingReviewMedia(false);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedReviewCrop?.id]);
  const updateCropMutation = useUpdateCrop();
  const [isEditingReviewCrop, setIsEditingReviewCrop] = useState(false);
  const [editCategory, setEditCategory] = useState<string>('GRAINS');
  const [isEditCategoryDropdownOpen, setIsEditCategoryDropdownOpen] = useState(false);
  const [editCropName, setEditCropName] = useState('');
  const [editVariety, setEditVariety] = useState('');
  const [editArea, setEditArea] = useState('');
  const [editUnit, setEditUnit] = useState('ACRE');
  const [isEditUnitDropdownOpen, setIsEditUnitDropdownOpen] = useState(false);
  const [editSowingDate, setEditSowingDate] = useState('');
  const [editStage, setEditStage] = useState<string>('VEGETATIVE');
  const [isEditStageDropdownOpen, setIsEditStageDropdownOpen] = useState(false);
  const [editHarvestType, setEditHarvestType] = useState<'ONE_TIME' | 'CONTINUOUS'>('ONE_TIME');
  const [editPlantCount, setEditPlantCount] = useState('');
  const [editNotes, setEditNotes] = useState('');

  useEffect(() => {
    setIsEditingReviewCrop(false);
    setIsEditCategoryDropdownOpen(false);
    setIsEditUnitDropdownOpen(false);
    setIsEditStageDropdownOpen(false);
    if (selectedReviewCrop) {
      setEditCategory(selectedReviewCrop.category || 'GRAINS');
      setEditCropName(selectedReviewCrop.cropName || '');
      setEditVariety(selectedReviewCrop.variety || '');
      // Prefer crop-level area, falling back to plot-level area so existing value always pre-fills
      const resolvedArea = selectedReviewCrop.area ?? selectedReviewCrop.plot?.area;
      setEditArea(resolvedArea != null ? String(resolvedArea) : '');
      // Prefer crop-level areaUnit, falling back to plot-level areaUnit (never harvest unit like KG)
      setEditUnit((selectedReviewCrop as any).areaUnit || selectedReviewCrop.plot?.areaUnit || 'ACRE');
      setEditSowingDate(
        selectedReviewCrop.sowingDate ? new Date(selectedReviewCrop.sowingDate).toISOString().slice(0, 10) : '',
      );
      setEditStage(selectedReviewCrop.stage || 'VEGETATIVE');
      setEditHarvestType(selectedReviewCrop.harvestType === 'CONTINUOUS' ? 'CONTINUOUS' : 'ONE_TIME');
      setEditPlantCount(selectedReviewCrop.plantCount != null ? String(selectedReviewCrop.plantCount) : '');
      setEditNotes(selectedReviewCrop.notes || '');
    }
  }, [selectedReviewCrop?.id]);
  const [isPreviousRequestsOpen, setIsPreviousRequestsOpen] = useState(false);
  const [previousRequestsPage, setPreviousRequestsPage] = useState(1);
  const [expandedNoScheduleCropId, setExpandedNoScheduleCropId] = useState<string | null>(null);
  const [resolvingCallReq, setResolvingCallReq] = useState<CallRequest | null>(null);
  const [resolvingCallComment, setResolvingCallComment] = useState('');
  const resolveCallMutation = useResolveCallRequest();

  const [submissionSubFilter, setSubmissionSubFilter] = useState<'CROPS' | 'CALLS' | 'FARMERS' | 'PROBLEMS'>('CROPS');
  const [isProblemHistoryOpen, setIsProblemHistoryOpen] = useState(false);
  const [selectedProblemToRespond, setSelectedProblemToRespond] = useState<CropProblem | null>(null);
  const [problemModalMode, setProblemModalMode] = useState<'REVIEW' | 'RESPOND'>('REVIEW');

  useEffect(() => {
    if (selectedProblemToRespond) {
      setProblemModalMode('REVIEW');
      setSelectedSosDoseItems([]);
      setSosItemSearchQuery('');
      setShowSosItemPicker(false);
      if (selectedProblemToRespond.status === 'REPORTED') {
        startReviewProblem.mutate(selectedProblemToRespond.id);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProblemToRespond?.id]);
  const [selectedPreviewImage, setSelectedPreviewImage] = useState<string | null>(null);
  const [expandedProblemId, setExpandedProblemId] = useState<string | null>(null);
  const [expandedResolvedId, setExpandedResolvedId] = useState<string | null>(null);
  const [resolvedHistoryPage, setResolvedHistoryPage] = useState<number>(1);
  const [problemResponseText, setProblemResponseText] = useState('');
  const [problemProductText, setProblemProductText] = useState('');
  const SOS_DOSE_UNITS = ['ml', 'L', 'gm', 'kg', 'ml/L', 'gm/L', 'kg/Acre'] as const;
  type SosDoseUnit = (typeof SOS_DOSE_UNITS)[number];
  const { data: sosDoseTemplates } = useMySprayItemTemplates();
  const [selectedSosDoseItems, setSelectedSosDoseItems] = useState<Array<{ id: string; item: string; qty: string; unit: SosDoseUnit }>>([]);
  const [sosItemSearchQuery, setSosItemSearchQuery] = useState('');
  const [showSosItemPicker, setShowSosItemPicker] = useState(false);
  const [isSosQuickAddDoseOpen, setIsSosQuickAddDoseOpen] = useState(false);
  const [problemAudioUri, setProblemAudioUri] = useState<string | null>(null);
  const [isUploadingProblemAudio, setIsUploadingProblemAudio] = useState(false);
  const [problemFollowUpDate, setProblemFollowUpDate] = useState(() =>
    new Date(Date.now() + 86400000).toISOString().slice(0, 10),
  );
  const [viewingProblemPhoto, setViewingProblemPhoto] = useState<string | null>(null);

  const [pendingFarmerToConfirm, setPendingFarmerToConfirm] = useState<any | null>(null);
  const [selectedCropCareTier, setSelectedCropCareTier] = useState<'CROP_ADVISOR_5' | 'CROP_DOCTOR_5' | 'CROP_DOCTOR_10'>('CROP_ADVISOR_5');

  // Pre-acceptance calibration state (plant count & stage modification before accept)
  const [cropToAcceptConfirm, setCropToAcceptConfirm] = useState<AdvisorReviewCropCycle | null>(null);
  const [acceptPlantCount, setAcceptPlantCount] = useState<string>('');
  const [acceptStage, setAcceptStage] = useState<string>('VEGETATIVE');

  // Single Consultation solution dispatch state
  const [solutionModalCrop, setSolutionModalCrop] = useState<AdvisorReviewCropCycle | null>(null);
  const [solutionTitle, setSolutionTitle] = useState('');
  const [solutionDosage, setSolutionDosage] = useState('');
  const [solutionDate, setSolutionDate] = useState(new Date().toISOString().slice(0, 10));

  const handleInitiateAcceptCrop = (crop: AdvisorReviewCropCycle) => {
    // If it's one-time consultation, accept directly without modification prompt ("one time wale nu shad ke")
    if ((crop as any).hiringModel === 'PAY_PER_CONSULTATION') {
      acceptCrop.mutate(crop.id, {
        onSuccess: () => {
          if (selectedReviewCrop?.id === crop.id) setSelectedReviewCrop(null);
          const msg = `✅ Request Accepted!\nThe farmer has been notified that you are actively working on "${crop.cropName}".`;
          Platform.OS === 'web' ? showAppToast(msg, 'info') : showAlert('Request Accepted', msg);
        },
      });
      return;
    }

    // For continuous doctor adoption, allow doctor to adjust plants and stage before accepting!
    setAcceptPlantCount(crop.plantCount ? String(crop.plantCount) : '');
    setAcceptStage(crop.stage || 'VEGETATIVE');
    setCropToAcceptConfirm(crop);
  };

  const handleConfirmAcceptWithDetails = () => {
    if (!cropToAcceptConfirm) return;
    const id = cropToAcceptConfirm.id;
    const name = cropToAcceptConfirm.cropName;
    const parsedPlants = acceptPlantCount.trim() ? parseInt(acceptPlantCount.trim(), 10) : undefined;

    acceptCrop.mutate(
      {
        id,
        payload: {
          plantCount: parsedPlants && !isNaN(parsedPlants) && parsedPlants > 0 ? parsedPlants : undefined,
          stage: acceptStage,
        },
      },
      {
        onSuccess: () => {
          setCropToAcceptConfirm(null);
          if (selectedReviewCrop?.id === id) setSelectedReviewCrop(null);
          const msg = `✅ Crop Added to Doctor Care!\nNumber of plants (${parsedPlants ?? 'Standard'}) and Stage (${acceptStage}) have been calibrated and locked. The farmer has been notified.`;
          Platform.OS === 'web' ? showAppToast(msg, 'info') : showAlert('Doctor Care Accepted', msg);
        },
      }
    );
  };

  const RESOLVED_PAGE_SIZE = 10;
  const totalResolvedPages = Math.ceil(resolvedProblems.length / RESOLVED_PAGE_SIZE) || 1;
  const paginatedResolvedProblems = useMemo(() => {
    const start = (resolvedHistoryPage - 1) * RESOLVED_PAGE_SIZE;
    return resolvedProblems.slice(start, start + RESOLVED_PAGE_SIZE);
  }, [resolvedProblems, resolvedHistoryPage]);

  // Formats request timestamp into separate date/time strings for the left-aligned DATE & TIME column
  const formatRequestDateTime = (primary?: string | Date | null, fallback?: string | Date | null) => {
    const raw = primary || fallback;
    const parsed = raw ? new Date(raw) : new Date();
    const safeDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
    return {
      dateStr: safeDate.toLocaleDateString('en-IN'),
      timeStr: safeDate.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }),
      dateTimestamp: safeDate.getTime(),
    };
  };

  // Unified Request & Audit Rows: PENDING
  const pendingTableRows = useMemo<AuditTableRow[]>(() => {
    const rows: AuditTableRow[] = [];

    // 1. Pending Crops
    (pendingCrops ?? []).forEach((crop) => {
      const farmer = crop.plot?.farm?.owner;
      const loc = [farmer?.village, farmer?.district].filter(Boolean).join(', ') || crop.plot?.farm?.name || crop.plot?.name;
      const dt = formatRequestDateTime((crop as any).submittedToAdvisorAt || crop.updatedAt || crop.createdAt, crop.sowingDate);
      rows.push({
        id: `crop-${crop.id}`,
        requestId: crop.cropId || (crop.id.startsWith('CR-') ? crop.id : `CR-${crop.id.slice(0, 6).toUpperCase()}`),
        type: 'CROPS',
        typeLabel: 'Review Crop',
        typeIcon: 'leaf',
        typeColor: '#38bdf8',
        farmerName: farmer?.name || 'Farmer',
        farmerMobile: farmer?.mobile,
        farmerKingId: (farmer as any)?.kingId ?? undefined,
        location: loc,
        title: crop.cropName + (crop.variety ? ` (${crop.variety})` : ''),
        details: `${crop.category || 'General Crop'}${crop.sowingDate ? ` · Sown: ${new Date(crop.sowingDate).toLocaleDateString('en-IN')}` : ''}`,
        ...dt,
        status: 'Awaiting Audit',
        raw: crop,
      });
    });

    // 2. Pending Calls
    (pendingCallRequests ?? []).forEach((call) => {
      const loc = [(call.farmer as any)?.village, (call.farmer as any)?.district].filter(Boolean).join(', ');
      const dt = formatRequestDateTime(call.createdAt);
      rows.push({
        id: `call-${call.id}`,
        requestId: `CL-${call.id.slice(0, 6).toUpperCase()}`,
        type: 'CALLS',
        typeLabel: 'Answer Call',
        typeIcon: 'call',
        typeColor: '#f59e0b',
        farmerName: call.farmer?.name || 'Farmer',
        farmerMobile: call.farmer?.mobile,
        farmerKingId: call.farmer?.kingId ?? undefined,
        location: loc,
        title: (call as any).topic || (call as any).reason || 'Advisory Call Consultation',
        details: (call as any).notes || 'Requested phone assistance',
        ...dt,
        status: 'Call Pending',
        raw: call,
      });
    });

    // 3. Pending Farmer Hire
    (pendingFarmerRequests ?? []).forEach((req: any) => {
      const farmer = req.farmer;
      const loc = [farmer?.village, farmer?.district, farmer?.state].filter(Boolean).join(', ');
      const dt = formatRequestDateTime(req.createdAt);
      rows.push({
        id: `farmer-${req.id}`,
        requestId: `FM-${String(req.id).slice(0, 6).toUpperCase()}`,
        type: 'FARMERS',
        typeLabel: 'Approve Farmer',
        typeIcon: 'person-add',
        typeColor: '#10b981',
        farmerName: farmer?.name || 'Farmer',
        farmerMobile: farmer?.mobile,
        farmerKingId: farmer?.kingId,
        location: loc,
        title: 'Farmer Advisory Attachment',
        details: `Tier: ${req.tier || 'Crop Care Package'}`,
        ...dt,
        status: 'New Request',
        raw: req,
      });
    });

    // 4. Pending Problems
    (pendingProblems ?? []).forEach((prob) => {
      const loc = [(prob.reportedBy as any)?.village, (prob.reportedBy as any)?.district].filter(Boolean).join(', ');
      const dt = formatRequestDateTime(prob.createdAt);
      rows.push({
        id: `prob-${prob.id}`,
        requestId: `PR-${prob.id.slice(0, 6).toUpperCase()}`,
        type: 'PROBLEMS',
        typeLabel: 'Prescribe Fix',
        typeIcon: 'alert-circle',
        typeColor: '#ef4444',
        farmerName: prob.reportedBy?.name || 'Farmer',
        farmerMobile: prob.reportedBy?.mobile,
        farmerKingId: (prob.reportedBy as any)?.kingId ?? undefined,
        location: loc,
        title: prob.title,
        details: `${prob.cropCycle?.cropName ? prob.cropCycle.cropName + ' · ' : ''}${prob.description || 'Reported crop issue'}`,
        ...dt,
        status: prob.severity || 'Reported',
        severity: prob.severity ?? undefined,
        raw: prob,
      });
    });

    return rows.sort((a, b) => b.dateTimestamp - a.dateTimestamp);
  }, [pendingCrops, pendingCallRequests, pendingFarmerRequests, pendingProblems]);

  // Unified Request & Audit Rows: HISTORY
  const historyTableRows = useMemo<AuditTableRow[]>(() => {
    const rows: AuditTableRow[] = [];

    // 1. Accepted/Audited Crops
    (acceptedCrops ?? []).forEach((crop) => {
      const farmer = crop.plot?.farm?.owner;
      const loc = [farmer?.village, farmer?.district].filter(Boolean).join(', ') || crop.plot?.farm?.name || crop.plot?.name;
      const dt = formatRequestDateTime((crop as any).advisorAcceptedAt || (crop as any).submittedToAdvisorAt || crop.updatedAt, crop.createdAt);
      rows.push({
        id: `crop-${crop.id}`,
        requestId: crop.cropId || (crop.id.startsWith('CR-') ? crop.id : `CR-${crop.id.slice(0, 6).toUpperCase()}`),
        type: 'CROPS',
        typeLabel: 'Crop Audited',
        typeIcon: 'leaf',
        typeColor: '#10b981',
        farmerName: farmer?.name || 'Farmer',
        farmerMobile: farmer?.mobile,
        farmerKingId: (farmer as any)?.kingId ?? undefined,
        location: loc,
        title: crop.cropName + (crop.variety ? ` (${crop.variety})` : ''),
        details: `Field: ${crop.plot?.name || 'Main Plot'} · Verified & Monitored`,
        ...dt,
        status: 'Audited & Active',
        raw: crop,
      });
    });

    // 2. Resolved Calls
    (callRequests ?? []).filter((r) => r.status !== 'PENDING').forEach((call) => {
      const loc = [(call.farmer as any)?.village, (call.farmer as any)?.district].filter(Boolean).join(', ');
      const dt = formatRequestDateTime((call as any).updatedAt, call.createdAt);
      rows.push({
        id: `call-${call.id}`,
        requestId: `CL-${call.id.slice(0, 6).toUpperCase()}`,
        type: 'CALLS',
        typeLabel: 'Call Resolved',
        typeIcon: 'checkmark-circle',
        typeColor: '#38bdf8',
        farmerName: call.farmer?.name || 'Farmer',
        farmerMobile: call.farmer?.mobile,
        farmerKingId: call.farmer?.kingId ?? undefined,
        location: loc,
        title: (call as any).topic || 'Voice Advisory Call',
        details: call.resolvedComment || 'Call completed and documented',
        ...dt,
        status: 'Resolved',
        raw: call,
      });
    });

    // 3. Resolved Problems
    (resolvedProblems ?? []).forEach((prob) => {
      const loc = [(prob.reportedBy as any)?.village, (prob.reportedBy as any)?.district].filter(Boolean).join(', ');
      const dt = formatRequestDateTime(prob.updatedAt, prob.createdAt);
      rows.push({
        id: `prob-${prob.id}`,
        requestId: `PR-${prob.id.slice(0, 6).toUpperCase()}`,
        type: 'PROBLEMS',
        typeLabel: 'Problem Resolved',
        typeIcon: 'medkit',
        typeColor: '#8b5cf6',
        farmerName: prob.reportedBy?.name || 'Farmer',
        farmerMobile: prob.reportedBy?.mobile,
        farmerKingId: (prob.reportedBy as any)?.kingId ?? undefined,
        location: loc,
        title: prob.title,
        details: prob.advisorResponse || prob.diagnosis || 'Prescription provided & resolved',
        ...dt,
        status: 'Resolved',
        raw: prob,
      });
    });

    return rows.sort((a, b) => b.dateTimestamp - a.dateTimestamp);
  }, [acceptedCrops, callRequests, resolvedProblems]);

  const totalSubmissionsCount = (pendingCrops?.length ?? 0) + pendingCallRequests.length + pendingFarmerRequests.length + pendingProblems.length;

  const counts: Record<TabKey, number> = {
    SUBMISSIONS: totalSubmissionsCount,
    TODAY: (todaySchedule?.length ?? 0) + (delayedSchedule?.length ?? 0),
    WEATHER: weatherAlerts?.length ?? 0,
    NO_SCHEDULE: noScheduleCrops.length,
    RENEWAL: expiredFarmersList?.length ?? 0,
  };
  const isLoadingByTab: Record<TabKey, boolean> = {
    SUBMISSIONS: isLoadingPendingCrops || isLoadingCallRequests || isLoadingPendingFarmers || isLoadingProblems,
    TODAY: isLoadingToday || isLoadingDelayed,
    WEATHER: isLoadingWeatherAlerts,
    NO_SCHEDULE: isLoadingAcceptedCrops,
    RENEWAL: isLoadingExpiredFarmers,
  };

  const { data: myPlans = [], refetch: refetchMyPlans } = useMyAdvisorPlans();
  const savePlanMutation = useSaveAdvisorPlan();
  const { data: groupEvents = [], refetch: refetchGroupEvents } = useAdvisorGroupEvents();
  const scheduleGroupCallMutation = useScheduleGroupCall();
  const sendGroupAlertMutation = useSendGroupCallAlert();

  const [planForm, setPlanForm] = useState<Record<string, any>>({
    VIP_MONTHLY: { price: 299, callRequestLimit: 5, inAppCallLimit: 3, videoCallAllowed: false, videoCallLimit: 0, chatEnabled: true },
    PER_CROP: { price: 499, callRequestLimit: 10, inAppCallLimit: 5, videoCallAllowed: true, videoCallLimit: 2, chatEnabled: true },
    CONSULTATION: { price: 150, callRequestLimit: 1, inAppCallLimit: 1, videoCallAllowed: false, videoCallLimit: 0, chatEnabled: true },
  });

  const [groupCallForm, setGroupCallForm] = useState({
    title: '',
    scheduledAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 16),
    targetAudienceType: 'ALL_FARMERS',
    targetCropName: '',
    alertMessage: '',
  });

  // Sync loaded plans into form
  React.useEffect(() => {
    if (myPlans && myPlans.length > 0) {
      const updated = { ...planForm };
      myPlans.forEach((p: any) => {
        if (p.planType) {
          updated[p.planType] = {
            price: p.price,
            callRequestLimit: p.callRequestLimit ?? 5,
            inAppCallLimit: p.inAppCallLimit ?? 3,
            videoCallAllowed: p.videoCallAllowed ?? false,
            videoCallLimit: p.videoCallLimit ?? 0,
            chatEnabled: p.chatEnabled ?? true,
            approvalStatus: p.approvalStatus,
            adminNotes: p.adminNotes,
          };
        }
      });
      setPlanForm(updated);
    }
  }, [myPlans]);

  const sortedTabOrder = useMemo<TabKey[]>(() => {
    // Keep 'SUBMISSIONS' (Requests) pinned on the far left regardless of badge count.
    const rest = TAB_ORDER.filter((k) => k !== 'SUBMISSIONS').sort((a, b) => {
      const diff = (counts[b] ?? 0) - (counts[a] ?? 0);
      if (diff !== 0) return diff;
      return TAB_ORDER.indexOf(a) - TAB_ORDER.indexOf(b);
    });
    return ['SUBMISSIONS', ...rest];
  }, [
    counts.SUBMISSIONS,
    counts.TODAY,
    counts.WEATHER,
    counts.NO_SCHEDULE,
    counts.RENEWAL,
  ]);

  const defaultTab = useMemo<TabKey>(() => (Array.isArray(sortedTabOrder) ? sortedTabOrder?.find((k) => (counts?.[k] ?? 0) > 0) : undefined) ?? 'TODAY', []); // eslint-disable-line react-hooks/exhaustive-deps
  const [activeTab, setActiveTab] = useState<TabKey>(defaultTab);
  const [isMessengerOpen, setIsMessengerOpen] = useState(false);

  const handleReject = (cropId: string, cropName: string) => {
    const doReject = () => rejectCrop.mutate({ id: cropId });
    if (Platform.OS === 'web') {
      if (confirm(`Reject "${cropName}"? The farmer will be notified to review and resubmit.`)) doReject();
      return;
    }
    showAlert('Reject crop?', `"${cropName}" will be sent back to the farmer to review and resubmit.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reject', style: 'destructive', onPress: doReject },
    ]);
  };

  const activeMeta = TAB_META[activeTab];
  const { refreshing, onRefresh } = usePullToRefresh();

  return (
    <View style={{ flex: 1, backgroundColor: isLight ? '#f1f5f9' : (tConfig.bg || '#020d06') }}>
      <ScrollView
        style={[styles.container, { backgroundColor: isLight ? '#f1f5f9' : (tConfig.bg || '#020d06') }]}
        contentContainerStyle={{ flexGrow: 1, paddingBottom: isDesktop ? 32 : 115 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#16a34a"
            colors={['#16a34a', '#10b981']}
          />
        }
      >
        <RoleHeader
          currentRole="FARM_ADVISOR"
          profileName={user?.name || 'Advisor'}
          avatarUrl={user?.photoUrl || undefined}
          onMessengerPress={() => setIsMessengerOpen(true)}
        />

        <View style={styles.content}>
          {/* Executive Agronomy Command Console Banner */}
          <LinearGradient
            colors={isLight ? ['#ffffff', '#f0fdf4', '#dcfce7'] : (isDark ? ['#061a10', '#0a2e1d', '#03140c'] : [cardBg, tConfig.bg, cardBg])}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[
              styles.executiveHeroCard,
              {
                backgroundColor: isLight ? '#ffffff' : cardBg,
                borderColor: isLight ? '#bbf7d0' : cardBorder,
                shadowColor: tConfig.shadowColor || '#00ff87',
              },
            ]}
          >
            <View style={styles.heroTopRow}>
              <Text style={[styles.heroMainTitle, { color: textColor }]}>Agronomy Command Console</Text>
            </View>

            {/* Quick KPI Telemetry Grid (Single Row: Farmers, Crops, Balance) */}
            <View style={styles.kpiGrid}>
              {/* Card 1: Farmers */}
              <TouchableOpacity
                style={[
                  styles.kpiCard,
                  {
                    backgroundColor: isLight ? '#ffffff' : (isDark ? '#071f14' : cardBg),
                    borderColor: isLight ? '#bbf7d0' : (isDark ? 'rgba(0, 255, 135, 0.22)' : cardBorder),
                  },
                ]}
                activeOpacity={0.85}
                onPress={() => router.push('/(partner)/(tabs)/farmers' as never)}
              >
                <View style={styles.kpiContentCol}>
                  <View style={styles.kpiValueRow}>
                    <Text style={[styles.kpiVal, { color: textColor }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                      {stats.total}
                    </Text>
                    <View style={[styles.kpiTrendBadge, { backgroundColor: isLight ? '#dcfce7' : 'rgba(0, 255, 135, 0.12)' }]}>
                      <Text style={[styles.kpiTrendText, { color: isLight ? '#15803d' : '#00ff87' }]} numberOfLines={1}>
                        {stats.active} Active
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.kpiTitle, { color: subTextColor }]} numberOfLines={1}>Farmers</Text>
                </View>
              </TouchableOpacity>

              {/* Card 2: Crops */}
              <TouchableOpacity
                style={[
                  styles.kpiCard,
                  {
                    backgroundColor: isLight ? '#ffffff' : (isDark ? '#071f14' : cardBg),
                    borderColor: isLight ? '#bae6fd' : (isDark ? 'rgba(56, 189, 248, 0.22)' : cardBorder),
                  },
                ]}
                activeOpacity={0.85}
                onPress={() => {
                  setActiveTab('SUBMISSIONS');
                }}
              >
                <View style={styles.kpiContentCol}>
                  <View style={styles.kpiValueRow}>
                    <Text style={[styles.kpiVal, { color: textColor }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                      {acceptedCrops?.length ?? 0}
                    </Text>
                    <View style={[styles.kpiTrendBadge, { backgroundColor: pendingCrops?.length ? (isLight ? '#fef3c7' : 'rgba(245, 158, 11, 0.15)') : (isLight ? '#e0f2fe' : 'rgba(56, 189, 248, 0.12)') }]}>
                      <Text style={[styles.kpiTrendText, { color: pendingCrops?.length ? (isLight ? '#b45309' : '#fbbf24') : (isLight ? '#0369a1' : '#38bdf8') }]} numberOfLines={1}>
                        {pendingCrops?.length ? `${pendingCrops.length} New` : 'Audited'}
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.kpiTitle, { color: subTextColor }]} numberOfLines={1}>Crops</Text>
                </View>
              </TouchableOpacity>

              {/* Card 3: Balance / Wallet */}
              <TouchableOpacity
                style={[
                  styles.kpiCard,
                  {
                    backgroundColor: isLight ? '#ffffff' : (isDark ? '#071f14' : cardBg),
                    borderColor: isLight ? '#fef08a' : (isDark ? 'rgba(245, 158, 11, 0.22)' : cardBorder),
                  },
                ]}
                activeOpacity={0.85}
                onPress={() => router.push('/(partner)/(tabs)/wallet' as never)}
              >
                <View style={styles.kpiContentCol}>
                  <View style={styles.kpiValueRow}>
                    <Text style={[styles.kpiVal, { color: isLight ? '#b45309' : '#fbbf24', flexShrink: 1 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
                      ₹{(wallet?.balance ?? 0).toLocaleString('en-IN')}
                    </Text>
                    <View style={[styles.kpiTrendBadge, { backgroundColor: isLight ? '#dcfce7' : 'rgba(16, 185, 129, 0.15)' }]}>
                      <Text style={[styles.kpiTrendText, { color: isLight ? '#15803d' : '#34d399' }]} numberOfLines={1}>Wallet</Text>
                    </View>
                  </View>
                  <Text style={[styles.kpiTitle, { color: subTextColor }]} numberOfLines={1}>Balance</Text>
                </View>
              </TouchableOpacity>
            </View>
          </LinearGradient>

          <GroupVoiceCallModal
            visible={showVoiceCallModal}
            onClose={() => setShowVoiceCallModal(false)}
            voiceCallHook={voiceCallHook}
            currentUserId={user?.id}
            isHostOrAdmin={true}
          />

          <DoctorMessengerModal
            visible={isMessengerOpen}
            onClose={() => setIsMessengerOpen(false)}
            onOpenGroupCall={() => setShowVoiceCallModal(true)}
          />

          {/* Single tabbed card replaces 4 stacked sections — one clear focus at a time */}
          <View style={[styles.sectionCard, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#e2e8f0' : cardBorder, shadowColor: tConfig.shadowColor || '#00ff87' }]}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
              {sortedTabOrder.map((key) => {
                const meta = TAB_META[key];
                const isActive = activeTab === key;
                const count = counts[key] ?? 0;

                return (
                  <TouchableOpacity
                    key={key}
                    style={[
                      styles.tabChip,
                      {
                        backgroundColor: isActive
                          ? (isLight ? '#f0fdf4' : 'rgba(0, 255, 135, 0.16)')
                          : (isLight ? '#f8fafc' : '#072414'),
                        borderColor: isActive ? meta.color : (isLight ? '#e2e8f0' : 'rgba(0, 255, 135, 0.18)'),
                      },
                      isActive && {
                        borderWidth: 1.5,
                        shadowColor: meta.color,
                        shadowOpacity: isLight ? 0.15 : 0.35,
                        shadowRadius: 8,
                      },
                    ]}
                    activeOpacity={0.85}
                    onPress={() => {
                      if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setActiveTab(key);
                    }}
                  >
                    <Text
                      style={[
                        styles.tabChipText,
                        {
                          color: isActive ? (isLight ? '#15803d' : '#ffffff') : (isLight ? '#475569' : '#cbd5e1'),
                          fontFamily: isActive ? FONT.extraBold : FONT.semiBold,
                        },
                      ]}
                    >
                      {t(
                        key === 'SUBMISSIONS'
                          ? 'advisorRequestsTab'
                          : key === 'TODAY'
                            ? 'advisorTodayTab'
                            : key === 'WEATHER'
                              ? 'advisorWeatherTab'
                              : key === 'NO_SCHEDULE'
                                ? 'advisorUnscheduledTab'
                                : 'advisorRenewalTab',
                        meta.label,
                      )}
                    </Text>
                    {count > 0 ? (
                      <View
                        style={[
                          styles.tabChipCount,
                          {
                            backgroundColor: '#ef4444',
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.tabChipCountText,
                            {
                              color: '#ffffff',
                              fontFamily: FONT.extraBold,
                            },
                          ]}
                        >
                          {count}
                        </Text>
                      </View>
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <View style={[styles.tabBody, { borderTopColor: isLight ? '#e2e8f0' : 'rgba(255, 255, 255, 0.08)' }]}>
              {isLoadingByTab[activeTab] ? (
                <ActivityIndicator color={activeMeta.color} style={{ marginVertical: 16 }} />
              ) : activeTab === 'SUBMISSIONS' ? (
                (() => {
                  const PREV_PAGE_SIZE = 10;
                  const totalPrevPages = Math.max(1, Math.ceil(historyTableRows.length / PREV_PAGE_SIZE));
                  const safePrevPage = Math.min(Math.max(1, previousRequestsPage), totalPrevPages);
                  const paginatedHistoryRows = historyTableRows.slice(
                    (safePrevPage - 1) * PREV_PAGE_SIZE,
                    safePrevPage * PREV_PAGE_SIZE,
                  );

                  const renderAuditTable = (rows: AuditTableRow[], mode: 'PENDING' | 'HISTORY', emptyMsg: string) => {
                    if (rows.length === 0) {
                      return (
                        <View style={styles.emptyTableState}>
                          <Ionicons name="documents-outline" size={32} color={subTextColor} />
                          <Text style={[styles.emptyTableText, { color: subTextColor }]}>{emptyMsg}</Text>
                        </View>
                      );
                    }

                    return (
                      <View>
                        {/* Request Type Color Legend (shown only in active Pending Requests) */}
                        {mode === 'PENDING' ? (
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: isLight ? '#e2e8f0' : 'rgba(255, 255, 255, 0.08)' }}>
                          {(['CROPS', 'CALLS', 'FARMERS', 'PROBLEMS'] as const).map((tKey) => {
                            const pal = REQUEST_TYPE_PALETTE[tKey];
                            return (
                              <View
                                key={tKey}
                                style={{
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  gap: 5,
                                  backgroundColor: isLight ? pal.badgeBgLight : pal.badgeBgDark,
                                  paddingHorizontal: 8,
                                  paddingVertical: 3,
                                  borderRadius: 999,
                                  borderWidth: 1,
                                  borderColor: pal.accent,
                                }}
                              >
                                <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: pal.accent }} />
                                <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: isLight ? pal.accent : '#f8fafc' }}>
                                  {pal.label}
                                </Text>
                              </View>
                            );
                          })}
                        </View>
                        ) : null}

                        {width < 768 ? (
                          <View style={{ width: '100%' }}>
                            {rows.map((row) => {
                              const pal = REQUEST_TYPE_PALETTE[row.type];
                              return (
                                <View
                                  key={row.id}
                                  style={{
                                    padding: 12,
                                    gap: 8,
                                    backgroundColor: isLight ? pal.lightBg : pal.darkBg,
                                    borderLeftWidth: 4,
                                    borderLeftColor: pal.accent,
                                    borderBottomWidth: 1,
                                    borderBottomColor: isLight ? '#e2e8f0' : 'rgba(255, 255, 255, 0.08)',
                                  }}
                                >
                                  {/* Top Row: Type Badge + ID (left) & Date/Time (right) */}
                                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1, minWidth: 0 }}>
                                      <View
                                        style={{
                                          flexDirection: 'row',
                                          alignItems: 'center',
                                          gap: 4,
                                          backgroundColor: isLight ? pal.badgeBgLight : pal.badgeBgDark,
                                          paddingHorizontal: 7,
                                          paddingVertical: 2.5,
                                          borderRadius: 6,
                                          borderWidth: 1,
                                          borderColor: pal.accent,
                                        }}
                                      >
                                        <Ionicons name={row.typeIcon} size={10} color={isLight ? pal.accent : '#ffffff'} />
                                        <Text style={{ fontSize: 10, fontFamily: FONT.extraBold, color: isLight ? pal.accent : '#ffffff' }} numberOfLines={1}>
                                          {pal.label}
                                        </Text>
                                      </View>
                                      <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: isLight ? '#0f172a' : '#e2e8f0' }} numberOfLines={1}>
                                        #{row.requestId}
                                      </Text>
                                    </View>
                                    <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: subTextColor }} numberOfLines={1}>
                                      {row.dateStr} · {row.timeStr}
                                    </Text>
                                  </View>

                                  {/* Middle: Farmer, Contact, Location & Request Summary */}
                                  <View style={{ gap: 3, minWidth: 0 }}>
                                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                                      <Text style={[styles.tableFarmerName, { fontSize: 13, color: textColor, flexShrink: 1 }]} numberOfLines={1}>
                                        {row.farmerName}
                                      </Text>
                                      {row.farmerMobile ? (
                                        <TouchableOpacity
                                          onPress={() => Linking.openURL(`tel:${row.farmerMobile}`)}
                                          activeOpacity={0.7}
                                          style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                                        >
                                          <Ionicons name="call" size={11} color={isLight ? '#059669' : '#00ff87'} />
                                          <Text style={[styles.tableFarmerMobile, { fontSize: 11.5, color: isLight ? '#047857' : '#00ff87' }]} numberOfLines={1}>
                                            {row.farmerMobile}
                                          </Text>
                                        </TouchableOpacity>
                                      ) : null}
                                    </View>

                                    {row.location ? (
                                      <Text style={[styles.tableFarmerLocation, { fontSize: 11, color: isLight ? '#64748b' : '#94a3b8' }]} numberOfLines={1}>
                                        📍 {row.location}
                                      </Text>
                                    ) : null}

                                    {row.title ? (
                                      <Text style={{ fontSize: 12, fontFamily: FONT.semiBold, color: textColor, marginTop: 2 }} numberOfLines={2}>
                                        {row.title}
                                      </Text>
                                    ) : null}
                                    {row.details ? (
                                      <Text style={{ fontSize: 11, fontFamily: FONT.regular, color: subTextColor }} numberOfLines={2}>
                                        {row.details}
                                      </Text>
                                    ) : null}
                                  </View>

                                  {/* Bottom: Full-Width Responsive Action Buttons */}
                                  <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                                    {mode === 'PENDING' ? (
                                      row.type === 'CROPS' ? (
                                        <>
                                          <TouchableOpacity
                                            style={[
                                              styles.tableSecondaryBtn,
                                              {
                                                flex: 1,
                                                minWidth: 80,
                                                minHeight: 36,
                                                justifyContent: 'center',
                                                backgroundColor: isLight ? '#eff6ff' : 'rgba(59, 130, 246, 0.14)',
                                                borderColor: isLight ? '#bfdbfe' : 'rgba(96, 165, 250, 0.35)',
                                              },
                                            ]}
                                            onPress={() => setSelectedReviewCrop(row.raw)}
                                            activeOpacity={0.8}
                                          >
                                            <Ionicons name="eye-outline" size={13} color={isLight ? '#2563eb' : '#60a5fa'} />
                                            <Text style={[styles.tableSecondaryBtnText, { fontSize: 11.5, color: isLight ? '#1d4ed8' : '#93c5fd' }]}>View</Text>
                                          </TouchableOpacity>

                                          <TouchableOpacity
                                            style={[styles.tableActionBtn, { flex: 1, minWidth: 90, minHeight: 36, justifyContent: 'center', backgroundColor: '#059669' }]}
                                            disabled={acceptCrop.isPending || rejectCrop.isPending}
                                            onPress={() => handleInitiateAcceptCrop(row.raw)}
                                            activeOpacity={0.8}
                                          >
                                            <Ionicons name="checkmark" size={13} color="#ffffff" />
                                            <Text style={[styles.tableActionBtnText, { fontSize: 11.5 }]}>Accept</Text>
                                          </TouchableOpacity>

                                          <TouchableOpacity
                                            style={[styles.tableIconActionBtn, { width: 38, height: 36, backgroundColor: isLight ? '#fef2f2' : 'rgba(239, 68, 68, 0.12)', borderColor: isLight ? '#fecaca' : 'rgba(239, 68, 68, 0.32)' }]}
                                            disabled={rejectCrop.isPending || acceptCrop.isPending}
                                            onPress={() => handleReject(row.raw.id, row.raw.cropName)}
                                            activeOpacity={0.8}
                                          >
                                            <Ionicons name="close" size={15} color={isLight ? '#dc2626' : '#f87171'} />
                                          </TouchableOpacity>
                                        </>
                                      ) : row.type === 'CALLS' ? (
                                        <>
                                          <TouchableOpacity
                                            style={[
                                              styles.tableSecondaryBtn,
                                              {
                                                flex: 1,
                                                minWidth: 80,
                                                minHeight: 36,
                                                justifyContent: 'center',
                                                backgroundColor: isLight ? '#fffbeb' : 'rgba(245, 158, 11, 0.14)',
                                                borderColor: isLight ? '#fde68a' : 'rgba(245, 158, 11, 0.35)',
                                              },
                                            ]}
                                            onPress={() => {
                                              const info = `${row.title}\n${row.details}\nFarmer: ${row.farmerName}${row.farmerMobile ? ` (${row.farmerMobile})` : ''}`;
                                              Platform.OS === 'web' ? showAppToast(info, 'info') : showAlert(`Call #${row.requestId}`, info);
                                            }}
                                            activeOpacity={0.8}
                                          >
                                            <Ionicons name="eye-outline" size={13} color={isLight ? '#b45309' : '#fbbf24'} />
                                            <Text style={[styles.tableSecondaryBtnText, { fontSize: 11.5, color: isLight ? '#b45309' : '#fbbf24' }]}>View</Text>
                                          </TouchableOpacity>

                                          <TouchableOpacity
                                            style={[styles.tableIconActionBtn, { width: 38, height: 36, backgroundColor: isLight ? '#ecfdf5' : 'rgba(16, 185, 129, 0.14)', borderColor: isLight ? '#a7f3d0' : 'rgba(52, 211, 153, 0.35)' }]}
                                            onPress={() => Linking.openURL(`tel:${row.farmerMobile}`)}
                                            activeOpacity={0.8}
                                          >
                                            <Ionicons name="call" size={14} color={isLight ? '#059669' : '#34d399'} />
                                          </TouchableOpacity>

                                          <TouchableOpacity
                                            style={[styles.tableActionBtn, { flex: 1, minWidth: 90, minHeight: 36, justifyContent: 'center', backgroundColor: '#0284c7' }]}
                                            onPress={() => {
                                              setResolvingCallReq(row.raw);
                                              setResolvingCallComment('');
                                            }}
                                            activeOpacity={0.8}
                                          >
                                            <Ionicons name="checkmark-done" size={13} color="#ffffff" />
                                            <Text style={[styles.tableActionBtnText, { fontSize: 11.5 }]}>Resolve</Text>
                                          </TouchableOpacity>
                                        </>
                                      ) : row.type === 'FARMERS' ? (
                                        <>
                                          <TouchableOpacity
                                            style={[
                                              styles.tableSecondaryBtn,
                                              {
                                                flex: 1,
                                                minWidth: 80,
                                                minHeight: 36,
                                                justifyContent: 'center',
                                                backgroundColor: isLight ? '#eff6ff' : 'rgba(59, 130, 246, 0.14)',
                                                borderColor: isLight ? '#bfdbfe' : 'rgba(96, 165, 250, 0.35)',
                                              },
                                            ]}
                                            onPress={() => {
                                              const info = `${row.title}\n${row.details}\nFarmer: ${row.farmerName}${row.farmerMobile ? ` (${row.farmerMobile})` : ''}${row.location ? `\nLocation: ${row.location}` : ''}`;
                                              Platform.OS === 'web' ? showAppToast(info, 'info') : showAlert(`Farmer #${row.requestId}`, info);
                                            }}
                                            activeOpacity={0.8}
                                          >
                                            <Ionicons name="eye-outline" size={13} color={isLight ? '#2563eb' : '#60a5fa'} />
                                            <Text style={[styles.tableSecondaryBtnText, { fontSize: 11.5, color: isLight ? '#1d4ed8' : '#93c5fd' }]}>View</Text>
                                          </TouchableOpacity>

                                          <TouchableOpacity
                                            style={[styles.tableActionBtn, { flex: 1, minWidth: 90, minHeight: 36, justifyContent: 'center', backgroundColor: '#059669' }]}
                                            disabled={acceptAssignment.isPending || rejectAssignment.isPending}
                                            onPress={() => {
                                              setSelectedCropCareTier((user as any)?.isSeniorDoctor ? 'CROP_DOCTOR_5' : 'CROP_ADVISOR_5');
                                              setPendingFarmerToConfirm(row.raw);
                                            }}
                                            activeOpacity={0.8}
                                          >
                                            <Ionicons name="checkmark" size={13} color="#ffffff" />
                                            <Text style={[styles.tableActionBtnText, { fontSize: 11.5 }]}>Confirm</Text>
                                          </TouchableOpacity>

                                          <TouchableOpacity
                                            style={[styles.tableIconActionBtn, { width: 38, height: 36, backgroundColor: isLight ? '#fef2f2' : 'rgba(239, 68, 68, 0.12)', borderColor: isLight ? '#fecaca' : 'rgba(239, 68, 68, 0.32)' }]}
                                            disabled={rejectAssignment.isPending || acceptAssignment.isPending}
                                            onPress={() => rejectAssignment.mutate({ id: row.raw.id })}
                                            activeOpacity={0.8}
                                          >
                                            <Ionicons name="close" size={15} color={isLight ? '#dc2626' : '#f87171'} />
                                          </TouchableOpacity>
                                        </>
                                      ) : (
                                        <TouchableOpacity
                                          style={[styles.tableActionBtn, { flex: 1, minHeight: 38, justifyContent: 'center', backgroundColor: '#0284c7' }]}
                                          onPress={() => {
                                            setProblemModalMode('REVIEW');
                                            setSelectedProblemToRespond(row.raw);
                                            setProblemResponseText(row.raw.advisorResponse || '');
                                            setProblemProductText(row.raw.recommendedProduct || '');
                                          }}
                                          activeOpacity={0.8}
                                        >
                                          <Ionicons name="eye-outline" size={14} color="#ffffff" />
                                          <Text style={[styles.tableActionBtnText, { fontSize: 12 }]}>View SOS Details</Text>
                                        </TouchableOpacity>
                                      )
                                    ) : (
                                      <TouchableOpacity
                                        style={[
                                          styles.tableSecondaryBtn,
                                          {
                                            flex: 1,
                                            minHeight: 36,
                                            justifyContent: 'center',
                                            backgroundColor: isLight ? '#f1f5f9' : 'rgba(255, 255, 255, 0.08)',
                                            borderColor: isLight ? '#cbd5e1' : 'rgba(255, 255, 255, 0.18)',
                                          },
                                        ]}
                                        onPress={() => {
                                          if (row.type === 'CROPS') setSelectedReviewCrop(row.raw);
                                          else if (row.type === 'PROBLEMS') setSelectedProblemToRespond(row.raw);
                                          else {
                                            const info = `${row.title}\n${row.details}${row.raw?.resolvedComment ? `\nSummary: ${row.raw.resolvedComment}` : ''}`;
                                            Platform.OS === 'web' ? showAppToast(info, 'info') : showAlert(`Request #${row.requestId}`, info);
                                          }
                                        }}
                                        activeOpacity={0.8}
                                      >
                                        <Ionicons name="eye-outline" size={13} color={isLight ? '#475569' : '#cbd5e1'} />
                                        <Text style={[styles.tableSecondaryBtnText, { fontSize: 11.5, color: isLight ? '#334155' : '#e2e8f0' }]}>View</Text>
                                      </TouchableOpacity>
                                    )}
                                  </View>
                                </View>
                              );
                            })}
                          </View>
                        ) : (
                        <View style={{ width: '100%' }}>
                          {/* Table Header Row */}
                          <View style={[styles.tableHeaderRow, { paddingHorizontal: 8, gap: 6, backgroundColor: isLight ? '#f1f5f9' : '#03140c', borderBottomColor: isLight ? '#cbd5e1' : 'rgba(0, 255, 135, 0.15)' }]}>
                            <Text style={[styles.tableHeaderCell, { width: 84, color: isLight ? '#0f172a' : '#00ff87' }]} numberOfLines={1}>ID & TYPE</Text>
                            <Text style={[styles.tableHeaderCell, { width: 80, color: isLight ? '#0f172a' : '#00ff87' }]} numberOfLines={1}>REQUESTED ON</Text>
                            <Text style={[styles.tableHeaderCell, { flex: 1, minWidth: 90, color: isLight ? '#0f172a' : '#00ff87' }]} numberOfLines={1}>FARMER</Text>
                            <Text style={[styles.tableHeaderCell, { width: 108, textAlign: 'right', color: isLight ? '#0f172a' : '#00ff87' }]} numberOfLines={1}>ACTIONS</Text>
                          </View>

                          {/* Table Body Rows */}
                          {rows.map((row) => {
                            const pal = REQUEST_TYPE_PALETTE[row.type];
                            return (
                              <View
                                key={row.id}
                                style={[
                                  styles.tableRow,
                                  {
                                    paddingHorizontal: 8,
                                    gap: 6,
                                    backgroundColor: isLight ? pal.lightBg : pal.darkBg,
                                    borderLeftWidth: 4,
                                    borderLeftColor: pal.accent,
                                    borderBottomColor: isLight ? '#e2e8f0' : 'rgba(255, 255, 255, 0.06)',
                                  },
                                ]}
                              >
                                {/* ID & Type Column */}
                                <View style={[styles.tableCell, { width: 84, paddingHorizontal: 0, gap: 2 }]}>
                                  <View
                                    style={{
                                      alignSelf: 'flex-start',
                                      flexDirection: 'row',
                                      alignItems: 'center',
                                      gap: 3,
                                      backgroundColor: isLight ? pal.badgeBgLight : pal.badgeBgDark,
                                      paddingHorizontal: 5,
                                      paddingVertical: 1.5,
                                      borderRadius: 5,
                                      borderWidth: 1,
                                      borderColor: pal.accent,
                                    }}
                                  >
                                    <Ionicons name={row.typeIcon} size={9} color={isLight ? pal.accent : '#ffffff'} />
                                    <Text style={{ fontSize: 9, fontFamily: FONT.extraBold, color: isLight ? pal.accent : '#ffffff' }} numberOfLines={1}>
                                      {pal.label}
                                    </Text>
                                  </View>
                                  <Text style={{ fontSize: 10, fontFamily: FONT.extraBold, color: isLight ? '#0f172a' : '#e2e8f0' }} numberOfLines={1}>
                                    #{row.requestId}
                                  </Text>
                                </View>

                                {/* Requested On Column */}
                                <View style={[styles.tableCell, { width: 80, paddingHorizontal: 0, gap: 1 }]}>
                                  <Text style={[styles.tableDateText, { fontSize: 10.5, color: textColor }]} numberOfLines={1}>{row.dateStr}</Text>
                                  <Text style={[styles.tableTimeText, { fontSize: 9.5, color: subTextColor }]} numberOfLines={1}>{row.timeStr}</Text>
                                </View>

                                {/* Farmer & Contact Column */}
                                <View style={[styles.tableCell, { flex: 1, minWidth: 90, paddingHorizontal: 0, gap: 1 }]}>
                                  <Text style={[styles.tableFarmerName, { fontSize: 11.5, color: textColor }]} numberOfLines={1}>
                                    {row.farmerName}
                                  </Text>
                                  {row.farmerMobile ? (
                                    <TouchableOpacity
                                      onPress={() => Linking.openURL(`tel:${row.farmerMobile}`)}
                                      activeOpacity={0.7}
                                      style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}
                                    >
                                      <Ionicons name="call" size={9.5} color={isLight ? '#059669' : '#00ff87'} />
                                      <Text style={[styles.tableFarmerMobile, { fontSize: 10, color: isLight ? '#047857' : '#00ff87' }]} numberOfLines={1}>{row.farmerMobile}</Text>
                                    </TouchableOpacity>
                                  ) : null}
                                  {row.location ? (
                                    <Text style={[styles.tableFarmerLocation, { fontSize: 9.5, color: isLight ? '#64748b' : '#94a3b8' }]} numberOfLines={1}>
                                      📍 {row.location}
                                    </Text>
                                  ) : null}
                                </View>

                                {/* Actions Column */}
                                <View style={[styles.tableCell, { width: 108, paddingHorizontal: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4 }]}>
                                  {mode === 'PENDING' ? (
                                    row.type === 'CROPS' ? (
                                      <View style={{ width: '100%', gap: 4 }}>
                                        <TouchableOpacity
                                          style={[
                                            styles.tableSecondaryBtn,
                                            {
                                              justifyContent: 'center',
                                              backgroundColor: isLight ? '#eff6ff' : 'rgba(59, 130, 246, 0.14)',
                                              borderColor: isLight ? '#bfdbfe' : 'rgba(96, 165, 250, 0.35)',
                                            },
                                          ]}
                                          onPress={() => setSelectedReviewCrop(row.raw)}
                                          activeOpacity={0.8}
                                          hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                                        >
                                          <Ionicons name="eye-outline" size={11} color={isLight ? '#2563eb' : '#60a5fa'} />
                                          <Text style={[styles.tableSecondaryBtnText, { color: isLight ? '#1d4ed8' : '#93c5fd' }]}>View</Text>
                                        </TouchableOpacity>

                                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                          <TouchableOpacity
                                            style={[styles.tableActionBtn, { flex: 1, justifyContent: 'center', backgroundColor: '#059669' }]}
                                            disabled={acceptCrop.isPending || rejectCrop.isPending}
                                            onPress={() => handleInitiateAcceptCrop(row.raw)}
                                            activeOpacity={0.8}
                                            hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                                          >
                                            <Ionicons name="checkmark" size={11} color="#ffffff" />
                                            <Text style={styles.tableActionBtnText}>Accept</Text>
                                          </TouchableOpacity>

                                          <TouchableOpacity
                                            style={[styles.tableIconActionBtn, { backgroundColor: isLight ? '#fef2f2' : 'rgba(239, 68, 68, 0.12)', borderColor: isLight ? '#fecaca' : 'rgba(239, 68, 68, 0.32)' }]}
                                            disabled={rejectCrop.isPending || acceptCrop.isPending}
                                            onPress={() => handleReject(row.raw.id, row.raw.cropName)}
                                            activeOpacity={0.8}
                                            hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                                          >
                                            <Ionicons name="close" size={12} color={isLight ? '#dc2626' : '#f87171'} />
                                          </TouchableOpacity>
                                        </View>
                                      </View>
                                    ) : row.type === 'CALLS' ? (
                                      <View style={{ width: '100%', gap: 4 }}>
                                        <TouchableOpacity
                                          style={[
                                            styles.tableSecondaryBtn,
                                            {
                                              justifyContent: 'center',
                                              backgroundColor: isLight ? '#fffbeb' : 'rgba(245, 158, 11, 0.14)',
                                              borderColor: isLight ? '#fde68a' : 'rgba(245, 158, 11, 0.35)',
                                            },
                                          ]}
                                          onPress={() => {
                                            const info = `${row.title}\n${row.details}\nFarmer: ${row.farmerName}${row.farmerMobile ? ` (${row.farmerMobile})` : ''}`;
                                            Platform.OS === 'web' ? showAppToast(info, 'info') : showAlert(`Call #${row.requestId}`, info);
                                          }}
                                          activeOpacity={0.8}
                                          hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                                        >
                                          <Ionicons name="eye-outline" size={11} color={isLight ? '#b45309' : '#fbbf24'} />
                                          <Text style={[styles.tableSecondaryBtnText, { color: isLight ? '#b45309' : '#fbbf24' }]}>View</Text>
                                        </TouchableOpacity>

                                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                          <TouchableOpacity
                                            style={[styles.tableIconActionBtn, { backgroundColor: isLight ? '#ecfdf5' : 'rgba(16, 185, 129, 0.14)', borderColor: isLight ? '#a7f3d0' : 'rgba(52, 211, 153, 0.35)' }]}
                                            onPress={() => Linking.openURL(`tel:${row.farmerMobile}`)}
                                            activeOpacity={0.8}
                                            hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                                          >
                                            <Ionicons name="call" size={11} color={isLight ? '#059669' : '#34d399'} />
                                          </TouchableOpacity>

                                          <TouchableOpacity
                                            style={[styles.tableActionBtn, { flex: 1, justifyContent: 'center', backgroundColor: '#0284c7' }]}
                                            onPress={() => {
                                              setResolvingCallReq(row.raw);
                                              setResolvingCallComment('');
                                            }}
                                            activeOpacity={0.8}
                                            hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                                          >
                                            <Ionicons name="checkmark-done" size={11} color="#ffffff" />
                                            <Text style={styles.tableActionBtnText}>Resolve</Text>
                                          </TouchableOpacity>
                                        </View>
                                      </View>
                                    ) : row.type === 'FARMERS' ? (
                                      <View style={{ width: '100%', gap: 4 }}>
                                        <TouchableOpacity
                                          style={[
                                            styles.tableSecondaryBtn,
                                            {
                                              justifyContent: 'center',
                                              backgroundColor: isLight ? '#eff6ff' : 'rgba(59, 130, 246, 0.14)',
                                              borderColor: isLight ? '#bfdbfe' : 'rgba(96, 165, 250, 0.35)',
                                            },
                                          ]}
                                          onPress={() => {
                                            const info = `${row.title}\n${row.details}\nFarmer: ${row.farmerName}${row.farmerMobile ? ` (${row.farmerMobile})` : ''}${row.location ? `\nLocation: ${row.location}` : ''}`;
                                            Platform.OS === 'web' ? showAppToast(info, 'info') : showAlert(`Farmer #${row.requestId}`, info);
                                          }}
                                          activeOpacity={0.8}
                                          hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                                        >
                                          <Ionicons name="eye-outline" size={11} color={isLight ? '#2563eb' : '#60a5fa'} />
                                          <Text style={[styles.tableSecondaryBtnText, { color: isLight ? '#1d4ed8' : '#93c5fd' }]}>View</Text>
                                        </TouchableOpacity>

                                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                          <TouchableOpacity
                                            style={[styles.tableActionBtn, { flex: 1, justifyContent: 'center', backgroundColor: '#059669' }]}
                                            disabled={acceptAssignment.isPending || rejectAssignment.isPending}
                                            onPress={() => {
                                              setSelectedCropCareTier((user as any)?.isSeniorDoctor ? 'CROP_DOCTOR_5' : 'CROP_ADVISOR_5');
                                              setPendingFarmerToConfirm(row.raw);
                                            }}
                                            activeOpacity={0.8}
                                            hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                                          >
                                            <Ionicons name="checkmark" size={11} color="#ffffff" />
                                            <Text style={styles.tableActionBtnText}>Confirm</Text>
                                          </TouchableOpacity>

                                          <TouchableOpacity
                                            style={[styles.tableIconActionBtn, { backgroundColor: isLight ? '#fef2f2' : 'rgba(239, 68, 68, 0.12)', borderColor: isLight ? '#fecaca' : 'rgba(239, 68, 68, 0.32)' }]}
                                            disabled={rejectAssignment.isPending || acceptAssignment.isPending}
                                            onPress={() => rejectAssignment.mutate({ id: row.raw.id })}
                                            activeOpacity={0.8}
                                            hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                                          >
                                            <Ionicons name="close" size={12} color={isLight ? '#dc2626' : '#f87171'} />
                                          </TouchableOpacity>
                                        </View>
                                      </View>
                                    ) : (
                                      <TouchableOpacity
                                        style={[styles.tableActionBtn, { width: '100%', justifyContent: 'center', backgroundColor: '#0284c7' }]}
                                        onPress={() => {
                                          setProblemModalMode('REVIEW');
                                          setSelectedProblemToRespond(row.raw);
                                          setProblemResponseText(row.raw.advisorResponse || '');
                                          setProblemProductText(row.raw.recommendedProduct || '');
                                        }}
                                        activeOpacity={0.8}
                                        hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                                      >
                                        <Ionicons name="eye-outline" size={11} color="#ffffff" />
                                        <Text style={styles.tableActionBtnText}>View</Text>
                                      </TouchableOpacity>
                                    )
                                  ) : (
                                    <TouchableOpacity
                                      style={[
                                        styles.tableSecondaryBtn,
                                        {
                                          width: '100%',
                                          justifyContent: 'center',
                                          backgroundColor: isLight ? '#f1f5f9' : 'rgba(255, 255, 255, 0.08)',
                                          borderColor: isLight ? '#cbd5e1' : 'rgba(255, 255, 255, 0.18)',
                                        },
                                      ]}
                                      onPress={() => {
                                        if (row.type === 'CROPS') setSelectedReviewCrop(row.raw);
                                        else if (row.type === 'PROBLEMS') setSelectedProblemToRespond(row.raw);
                                        else {
                                          const info = `${row.title}\n${row.details}${row.raw?.resolvedComment ? `\nSummary: ${row.raw.resolvedComment}` : ''}`;
                                          Platform.OS === 'web' ? showAppToast(info, 'info') : showAlert(`Request #${row.requestId}`, info);
                                        }
                                      }}
                                      activeOpacity={0.8}
                                      hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                                    >
                                      <Ionicons name="eye-outline" size={11} color={isLight ? '#475569' : '#cbd5e1'} />
                                      <Text style={[styles.tableSecondaryBtnText, { color: isLight ? '#334155' : '#e2e8f0' }]}>View</Text>
                                    </TouchableOpacity>
                                  )}
                                </View>
                              </View>
                            );
                          })}
                        </View>
                        )}
                      </View>
                    );
                  };

                  return (
                    <View style={{ gap: 12 }}>
                      {/* Direct Active / Pending Requests Table */}
                      <View style={[styles.tableCard, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#e2e8f0' : cardBorder, shadowColor: tConfig.shadowColor || '#00ff87' }]}>
                        {renderAuditTable(pendingTableRows, 'PENDING', 'No pending requests found.')}
                      </View>

                      {/* Collapsible Previous Requests Section (10 per page) */}
                      <View style={[styles.tableCard, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#e2e8f0' : cardBorder, shadowColor: tConfig.shadowColor || '#00ff87' }]}>
                        <TouchableOpacity
                          onPress={() => {
                            if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                            setIsPreviousRequestsOpen((prev) => !prev);
                          }}
                          activeOpacity={0.8}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            paddingHorizontal: 14,
                            paddingVertical: 12,
                            minHeight: 46,
                            borderBottomWidth: isPreviousRequestsOpen ? 1 : 0,
                            borderBottomColor: isLight ? '#e2e8f0' : 'rgba(255, 255, 255, 0.08)',
                          }}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <Ionicons name="file-tray-full-outline" size={17} color={isLight ? '#059669' : '#00ff87'} />
                            <Text style={{ fontSize: 13.5, fontFamily: FONT.bold, color: textColor }}>
                              Previous Requests
                            </Text>
                            <View style={{
                              minWidth: 22,
                              height: 20,
                              borderRadius: 10,
                              paddingHorizontal: 6,
                              alignItems: 'center',
                              justifyContent: 'center',
                              backgroundColor: isLight ? '#f1f5f9' : 'rgba(255, 255, 255, 0.1)',
                            }}>
                              <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: isLight ? '#475569' : '#cbd5e1' }}>
                                {historyTableRows.length}
                              </Text>
                            </View>
                          </View>
                          <Ionicons
                            name={isPreviousRequestsOpen ? 'chevron-up' : 'chevron-down'}
                            size={18}
                            color={subTextColor}
                          />
                        </TouchableOpacity>

                        {isPreviousRequestsOpen ? (
                          <View>
                            {renderAuditTable(paginatedHistoryRows, 'HISTORY', 'No previous requests found.')}

                            {historyTableRows.length > 0 ? (
                              <View
                                style={{
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  paddingHorizontal: 14,
                                  paddingVertical: 10,
                                  borderTopWidth: 1,
                                  borderTopColor: isLight ? '#e2e8f0' : 'rgba(255, 255, 255, 0.08)',
                                  gap: 8,
                                }}
                              >
                                <TouchableOpacity
                                  disabled={safePrevPage <= 1}
                                  onPress={() => setPreviousRequestsPage((p) => Math.max(1, p - 1))}
                                  activeOpacity={0.8}
                                  style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    gap: 4,
                                    paddingHorizontal: 12,
                                    paddingVertical: 7,
                                    minHeight: 36,
                                    borderRadius: 8,
                                    borderWidth: 1,
                                    borderColor: isLight ? '#cbd5e1' : 'rgba(255, 255, 255, 0.18)',
                                    backgroundColor: isLight ? '#f8fafc' : 'rgba(255, 255, 255, 0.06)',
                                    opacity: safePrevPage <= 1 ? 0.45 : 1,
                                  }}
                                >
                                  <Ionicons name="chevron-back" size={14} color={textColor} />
                                  <Text style={{ fontSize: 12, fontFamily: FONT.semiBold, color: textColor }}>Prev</Text>
                                </TouchableOpacity>

                                <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: subTextColor }}>
                                  Page {safePrevPage} of {totalPrevPages}
                                </Text>

                                <TouchableOpacity
                                  disabled={safePrevPage >= totalPrevPages}
                                  onPress={() => setPreviousRequestsPage((p) => Math.min(totalPrevPages, p + 1))}
                                  activeOpacity={0.8}
                                  style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    gap: 4,
                                    paddingHorizontal: 12,
                                    paddingVertical: 7,
                                    minHeight: 36,
                                    borderRadius: 8,
                                    borderWidth: 1,
                                    borderColor: isLight ? '#cbd5e1' : 'rgba(255, 255, 255, 0.18)',
                                    backgroundColor: isLight ? '#f8fafc' : 'rgba(255, 255, 255, 0.06)',
                                    opacity: safePrevPage >= totalPrevPages ? 0.45 : 1,
                                  }}
                                >
                                  <Text style={{ fontSize: 12, fontFamily: FONT.semiBold, color: textColor }}>Next</Text>
                                  <Ionicons name="chevron-forward" size={14} color={textColor} />
                                </TouchableOpacity>
                              </View>
                            ) : null}
                          </View>
                        ) : null}
                      </View>
                    </View>
                  );
                })()
              ) : activeTab === 'WEATHER' ? (
                <WeatherAlertsList alerts={weatherAlerts} meta={activeMeta} />
              ) : activeTab === 'NO_SCHEDULE' ? (
                noScheduleCrops.length === 0 ? (
                  <Text style={[styles.emptyText, { color: subTextColor }]}>All active crops have valid upcoming schedules.</Text>
                ) : (
                  <View style={{ gap: 8 }}>
                    {noScheduleCrops.map((crop) => {
                      const farmer = crop.plot?.farm?.owner;
                      const locationStr = [farmer?.village, farmer?.district, farmer?.state].filter(Boolean).join(', ');
                      const isMissing = !crop.assignedSchedule || !crop.assignedSchedule.trim();
                      const isCardExpanded = expandedNoScheduleCropId === crop.id;
                      const displayCropId = crop.cropId || (crop.id.startsWith('CR-') ? crop.id : `CR-${crop.id.slice(0, 6).toUpperCase()}`);
                      const sownStr = crop.sowingDate
                        ? (() => {
                            const d = new Date(crop.sowingDate);
                            return Number.isNaN(d.getTime())
                              ? ''
                              : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
                          })()
                        : '';

                      return (
                        <View
                          key={crop.id}
                          style={[
                            styles.reviewCard,
                            {
                              borderColor: isLight ? '#fed7aa' : 'rgba(245, 158, 11, 0.3)',
                              backgroundColor: isLight ? '#fffbf5' : cardBg,
                              padding: 10,
                            },
                          ]}
                        >
                          <TouchableOpacity
                            activeOpacity={0.8}
                            onPress={() => {
                              if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                              setExpandedNoScheduleCropId((prev) => (prev === crop.id ? null : crop.id));
                            }}
                            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 44 }}
                          >
                            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                <Text style={[styles.reviewCropTitle, { color: textColor, flexShrink: 1 }]} numberOfLines={isCardExpanded ? undefined : 1}>
                                  🌾 {crop.cropName}{' '}
                                  <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: isLight ? '#1d4ed8' : '#60a5fa' }}>
                                    ({displayCropId})
                                  </Text>
                                </Text>
                                <View style={[styles.pendingBadge, { backgroundColor: '#fee2e2', borderColor: '#fca5a5', paddingHorizontal: 6, paddingVertical: 2 }]}>
                                  <Text style={[styles.pendingBadgeText, { color: '#dc2626', fontSize: 9.5 }]}>
                                    {isMissing ? 'Unscheduled' : 'Expired'}
                                  </Text>
                                </View>
                              </View>
                              <Text style={[styles.reviewCropCategory, { color: subTextColor }]} numberOfLines={1}>
                                👨‍🌾 {farmer?.name || 'Farmer'}
                                {crop.plot?.name ? ` · 📍 ${crop.plot.name}` : ''}
                              </Text>
                            </View>
                            <Ionicons name={isCardExpanded ? 'chevron-up' : 'chevron-down'} size={18} color={subTextColor} style={{ flexShrink: 0 }} />
                          </TouchableOpacity>

                          {isCardExpanded ? (
                            <View style={{ marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: isLight ? '#fde68a' : 'rgba(245, 158, 11, 0.2)', gap: 8 }}>
                              <View style={{ gap: 3 }}>
                                <Text style={[styles.reviewCropCategory, { color: subTextColor }]}>
                                  📂 {crop.category || 'General Crop'}
                                  {crop.variety ? ` · ${crop.variety}` : ''}
                                  {sownStr ? ` · 📅 ${sownStr}` : ''}
                                </Text>
                                <View style={[styles.submissionFarmerHighlight, { backgroundColor: isLight ? '#f8fafc' : '#072414', borderColor: isLight ? '#e2e8f0' : 'rgba(0, 255, 135, 0.2)' }]}>
                                  <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                                    <Text style={[styles.submissionFarmerText, { color: textColor }]}>
                                      👨‍🌾 <Text style={{ fontFamily: FONT.bold, color: isLight ? '#1e40af' : '#60a5fa' }}>{farmer?.name || 'Farmer'}</Text>
                                    </Text>
                                    {farmer?.mobile ? (
                                      <TouchableOpacity onPress={() => Linking.openURL(`tel:${farmer.mobile}`)} activeOpacity={0.75}>
                                        <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: isLight ? '#047857' : '#34d399' }}>
                                          📞 {farmer.mobile}
                                        </Text>
                                      </TouchableOpacity>
                                    ) : null}
                                  </View>
                                  {(crop.plot?.name || locationStr) ? (
                                    <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: subTextColor, marginTop: 2 }}>
                                      📍 {crop.plot?.name || 'Plot'}{locationStr ? ` · ${locationStr}` : ''}
                                    </Text>
                                  ) : null}
                                </View>
                              </View>

                              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                                <TouchableOpacity
                                  style={[styles.acceptCropBtn, { flex: 1, minWidth: 130, justifyContent: 'center', backgroundColor: '#10b981', paddingHorizontal: 10, minHeight: 38 }]}
                                  disabled={completeCropReq.isPending}
                                  onPress={() => {
                                    completeCropReq.mutate(
                                      { id: crop.id, notes: 'Advisory consultation finalized.' },
                                      {
                                        onSuccess: () => {
                                          const msg = `✅ Requirement Completed for "${crop.cropName}".`;
                                          Platform.OS === 'web' ? showAppToast(msg, 'info') : showAlert('Requirement Completed', msg);
                                        },
                                      }
                                    );
                                  }}
                                >
                                  {completeCropReq.isPending ? (
                                    <ActivityIndicator color="#ffffff" size="small" />
                                  ) : (
                                    <>
                                      <Ionicons name="checkmark-done-circle" size={15} color="#ffffff" />
                                      <Text style={styles.acceptCropBtnText} numberOfLines={1}>Complete</Text>
                                    </>
                                  )}
                                </TouchableOpacity>

                                <TouchableOpacity
                                  style={[styles.acceptCropBtn, { flex: 1, minWidth: 140, justifyContent: 'center', backgroundColor: theme.primary, paddingHorizontal: 10, minHeight: 38 }]}
                                  onPress={() => router.push('/(partner)/(tabs)/schedule' as never)}
                                >
                                  <Ionicons name="calendar-outline" size={15} color="#ffffff" />
                                  <Text style={styles.acceptCropBtnText} numberOfLines={1}>Assign Schedule</Text>
                                </TouchableOpacity>
                              </View>
                            </View>
                          ) : null}
                        </View>
                      );
                    })}
                  </View>
                )
              ) : activeTab === 'RENEWAL' ? (
                <View style={{ gap: 10 }}>
                  {!expiredFarmersList || expiredFarmersList.length === 0 ? (
                    <Text style={[styles.emptyText, { color: subTextColor }]}>No farmers with expired care plans right now.</Text>
                  ) : (
                    expiredFarmersList.map((item: any) => {
                      const f = item.farmer;
                      const expDate = item.subscription?.endDate
                        ? new Date(item.subscription.endDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
                        : 'Expired';
                      const planName = item.subscription?.plan?.name || 'Crop Care Plan';
                      return (
                        <View
                          key={item.id}
                          style={[
                            styles.reviewCard,
                            {
                              backgroundColor: isLight ? '#ffffff' : cardBg,
                              borderColor: isLight ? '#fde68a' : 'rgba(245,158,11,0.35)',
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              flexWrap: 'wrap',
                              gap: 10,
                            },
                          ]}
                        >
                          <View style={{ flex: 1, minWidth: 180, gap: 2 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <Text style={[styles.reviewCropTitle, { color: textColor }]}>{f?.name || 'Farmer'}</Text>
                              {f?.kingId ? (
                                <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#f59e0b' }}>#{f.kingId}</Text>
                              ) : null}
                            </View>
                            <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: subTextColor }}>
                              {planName} · Expired: {expDate}
                            </Text>
                          </View>
                          <TouchableOpacity
                            style={[styles.acceptCropBtn, { backgroundColor: '#f59e0b', paddingHorizontal: 12, height: 34 }]}
                            disabled={sendRenewalReminderMutation.isPending}
                            onPress={() => {
                              if (!f?.id) return;
                              sendRenewalReminderMutation.mutate(f.id, {
                                onSuccess: () => {
                                  showAlert('Reminder Sent', `Renewal push notification sent to ${f.name || 'farmer'}.`);
                                },
                                onError: (err: any) => {
                                  showAlert('Failed', err?.response?.data?.message || 'Could not send reminder.');
                                },
                              });
                            }}
                          >
                            <Ionicons name="notifications-outline" size={14} color="#ffffff" />
                            <Text style={styles.acceptCropBtnText}>Renew Care Plan</Text>
                          </TouchableOpacity>
                        </View>
                      );
                    })
                  )}
                </View>
              ) : (
                <View style={{ gap: 14 }}>
                  <ScheduleList
                    items={todaySchedule}
                    meta={activeMeta}
                    emptyText="No tasks scheduled for today."
                    isDelayed={false}
                  />

                  <View
                    style={{
                      paddingTop: 12,
                      borderTopWidth: 1,
                      borderTopColor: isLight ? '#e2e8f0' : 'rgba(255, 255, 255, 0.08)',
                      gap: 8,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: '#ef4444' }}>
                        Delayed Tasks ({delayedSchedule?.length ?? 0})
                      </Text>
                    </View>
                    <ScheduleList
                      items={delayedSchedule}
                      meta={{
                        ...activeMeta,
                        color: '#ef4444',
                        bg: 'rgba(239, 68, 68, 0.12)',
                        border: 'rgba(239, 68, 68, 0.35)',
                      }}
                      emptyText="No delayed tasks — everything is on track."
                      isDelayed={true}
                    />
                  </View>
                </View>
              )}
            </View>
          </View>
        </View>
      </ScrollView>

      {/* QUICK CALL RESOLUTION MODAL */}
      <Modal
        visible={Boolean(resolvingCallReq)}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setResolvingCallReq(null);
          setResolvingCallComment('');
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.proModalCard, { maxWidth: 440, backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#cbd5e1' : cardBorder }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderBottomWidth: 1, borderBottomColor: isLight ? '#e2e8f0' : 'rgba(255, 255, 255, 0.08)' }}>
              <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: isLight ? '#e0f2fe' : 'rgba(2, 132, 199, 0.2)', alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="call" size={17} color={isLight ? '#0284c7' : '#38bdf8'} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontFamily: FONT.bold, color: textColor }}>Resolve Call Request</Text>
                <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: subTextColor }}>
                  Farmer: {resolvingCallReq?.farmer?.name || 'Farmer'} {resolvingCallReq?.farmer?.mobile ? `(📞 ${resolvingCallReq.farmer.mobile})` : ''}
                </Text>
              </View>
            </View>

            <View style={{ padding: 14, gap: 8 }}>
              <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: subTextColor }}>
                Consultation Advice / Call Summary:
              </Text>
              <TextInput
                style={{
                  backgroundColor: isLight ? '#f8fafc' : '#0a1a12',
                  borderWidth: 1,
                  borderColor: isLight ? '#cbd5e1' : 'rgba(0, 255, 135, 0.3)',
                  borderRadius: RADIUS.sm,
                  padding: 10,
                  color: textColor,
                  fontSize: 12.5,
                  fontFamily: FONT.regular,
                  minHeight: 70,
                  textAlignVertical: 'top',
                }}
                placeholder="Enter spray recommendations, advice provided, or outcome..."
                placeholderTextColor={subTextColor}
                multiline
                value={resolvingCallComment}
                onChangeText={setResolvingCallComment}
              />

              <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'flex-end', marginTop: 6 }}>
                <TouchableOpacity
                  style={{ paddingVertical: 8, paddingHorizontal: 14, borderRadius: RADIUS.xs, backgroundColor: isLight ? '#f1f5f9' : 'rgba(255, 255, 255, 0.08)' }}
                  onPress={() => {
                    setResolvingCallReq(null);
                    setResolvingCallComment('');
                  }}
                >
                  <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: subTextColor }}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={{
                    paddingVertical: 8,
                    paddingHorizontal: 16,
                    borderRadius: RADIUS.xs,
                    backgroundColor: '#059669',
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    opacity: !resolvingCallComment.trim() ? 0.6 : 1,
                  }}
                  disabled={resolveCallMutation.isPending || !resolvingCallComment.trim()}
                  onPress={async () => {
                    if (!resolvingCallReq || !resolvingCallComment.trim()) return;
                    try {
                      await resolveCallMutation.mutateAsync({
                        id: resolvingCallReq.id,
                        comment: resolvingCallComment.trim(),
                      });
                      setResolvingCallReq(null);
                      setResolvingCallComment('');
                    } catch (err: any) {
                      const msg = err?.response?.data?.message || err?.message || 'Failed to resolve call';
                      Platform.OS === 'web' ? showAppToast(msg, 'info') : showAlert('Error', msg);
                    }
                  }}
                >
                  {resolveCallMutation.isPending ? (
                    <ActivityIndicator size="small" color="#ffffff" />
                  ) : (
                    <>
                      <Ionicons name="checkmark-done" size={14} color="#ffffff" />
                      <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#ffffff' }}>Save & Resolve</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* CROP CARE COUPON ASSIGNMENT & FARMER CONFIRMATION MODAL */}
      <Modal
        visible={!!pendingFarmerToConfirm}
        transparent
        animationType="fade"
        onRequestClose={() => setPendingFarmerToConfirm(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.proModalCard, { maxWidth: 460, backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#cbd5e1' : cardBorder }]}>
            <LinearGradient colors={['#1e3a8a', '#1d4ed8']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.proModalHeaderBanner}>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={styles.proModalHeaderTag}>CROP CARE VIP PASS PLAN</Text>
                <Text style={styles.proModalHeaderTitle} numberOfLines={1}>
                  🩺 Confirm & Attach Farmer
                </Text>
              </View>
              <TouchableOpacity style={styles.proModalCloseBtn} onPress={() => setPendingFarmerToConfirm(null)}>
                <Ionicons name="close" size={16} color="#ffffff" />
              </TouchableOpacity>
            </LinearGradient>

            {pendingFarmerToConfirm ? (
              <View style={{ padding: 16, gap: 14 }}>
                {/* Farmer Highlight */}
                <View style={[styles.proFarmerStrip, { backgroundColor: isLight ? '#f8fafc' : '#072414', borderLeftWidth: 3, borderLeftColor: '#2563eb' }]}>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text style={styles.proFarmerName}>
                      👨‍🌾 <Text style={{ fontFamily: FONT.extraBold, color: textColor }}>{pendingFarmerToConfirm.farmer?.name || 'Farmer'}</Text>
                    </Text>
                    <Text style={[styles.proFarmerMeta, { color: subTextColor }]} numberOfLines={1}>
                      📞 {pendingFarmerToConfirm.farmer?.mobile || 'No Mobile'} {pendingFarmerToConfirm.farmer?.kingId ? `· King ID: ${pendingFarmerToConfirm.farmer.kingId}` : ''}
                    </Text>
                  </View>
                </View>

                {/* Plan Selection Header */}
                <View style={{ gap: 4 }}>
                  <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: textColor }}>
                    Select "Crop Care" Coupon Plan:
                  </Text>
                  <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: subTextColor }}>
                    {(user as any)?.isSeniorDoctor
                      ? 'As a Crop Doctor (Senior Specialist), you have 2 Crop Care plan options:'
                      : 'As a Crop Doctor, assign the 5-Crop Crop Care plan:'}
                  </Text>
                </View>

                {/* Plan Options */}
                <View style={{ gap: 10 }}>
                  {(user as any)?.isSeniorDoctor ? (
                    <>
                      {/* Option 1: Senior Doctor 5 Crops */}
                      <TouchableOpacity
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 12,
                          padding: 12,
                          borderRadius: RADIUS.md,
                          borderWidth: 2,
                          borderColor: selectedCropCareTier === 'CROP_DOCTOR_5' ? '#2563eb' : '#e2e8f0',
                          backgroundColor: selectedCropCareTier === 'CROP_DOCTOR_5' ? '#eff6ff' : '#ffffff',
                        }}
                        activeOpacity={0.85}
                        onPress={() => setSelectedCropCareTier('CROP_DOCTOR_5')}
                      >
                        <Ionicons
                          name={selectedCropCareTier === 'CROP_DOCTOR_5' ? 'radio-button-on' : 'radio-button-off'}
                          size={20}
                          color={selectedCropCareTier === 'CROP_DOCTOR_5' ? '#2563eb' : '#94a3b8'}
                        />
                        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#1e3a8a' }}>
                              🩺 Crop Doctor (5 Crops)
                            </Text>
                            <View style={{ backgroundColor: '#fef08a', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6 }}>
                              <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: '#854d0e' }}>PRO 5 CROPS</Text>
                            </View>
                          </View>
                          <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#475569' }}>
                            Up to 5 active crops · Senior Doctor 1-on-1 Guidance
                          </Text>
                        </View>
                      </TouchableOpacity>

                      {/* Option 2: Senior Doctor 10 Crops */}
                      <TouchableOpacity
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 12,
                          padding: 12,
                          borderRadius: RADIUS.md,
                          borderWidth: 2,
                          borderColor: selectedCropCareTier === 'CROP_DOCTOR_10' ? '#2563eb' : '#e2e8f0',
                          backgroundColor: selectedCropCareTier === 'CROP_DOCTOR_10' ? '#eff6ff' : '#ffffff',
                        }}
                        activeOpacity={0.85}
                        onPress={() => setSelectedCropCareTier('CROP_DOCTOR_10')}
                      >
                        <Ionicons
                          name={selectedCropCareTier === 'CROP_DOCTOR_10' ? 'radio-button-on' : 'radio-button-off'}
                          size={20}
                          color={selectedCropCareTier === 'CROP_DOCTOR_10' ? '#2563eb' : '#94a3b8'}
                        />
                        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#1e3a8a' }}>
                              👑 Crop Doctor (10 Crops)
                            </Text>
                            <View style={{ backgroundColor: '#fbcfe8', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6 }}>
                              <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: '#9d174d' }}>VIP 10 CROPS</Text>
                            </View>
                          </View>
                          <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#475569' }}>
                            Up to 10 active crops · 360° VIP Doctor Advisory Care
                          </Text>
                        </View>
                      </TouchableOpacity>
                    </>
                  ) : (
                    /* Crop Advisor Option */
                    <TouchableOpacity
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 12,
                        padding: 12,
                        borderRadius: RADIUS.md,
                        borderWidth: 2,
                        borderColor: '#16a34a',
                        backgroundColor: '#f0fdf4',
                      }}
                      activeOpacity={1}
                    >
                      <Ionicons name="checkmark-circle" size={20} color="#16a34a" />
                      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#14532d' }}>
                            🌱 Crop Doctor (5 Crops)
                          </Text>
                          <View style={{ backgroundColor: '#bbf7d0', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6 }}>
                            <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: '#15803d' }}>5 CROPS</Text>
                          </View>
                        </View>
                        <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#166534' }}>
                          Up to 5 active crops · Personalized Crop Doctor Support
                        </Text>
                      </View>
                    </TouchableOpacity>
                  )}
                </View>

                {/* Submit Confirmation Button */}
                <TouchableOpacity
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    backgroundColor: '#16a34a',
                    paddingVertical: 12,
                    borderRadius: RADIUS.md,
                    marginTop: 4,
                  }}
                  activeOpacity={0.85}
                  disabled={acceptAssignment.isPending}
                  onPress={() => {
                    const reqId = pendingFarmerToConfirm.id;
                    const farmerName = pendingFarmerToConfirm.farmer?.name || 'Farmer';
                    acceptAssignment.mutate(reqId, {
                      onSuccess: () => {
                        setPendingFarmerToConfirm(null);
                        const msg = `✅ ${farmerName} has been attached and assigned the Crop Care plan!`;
                        Platform.OS === 'web' ? showAppToast(msg, 'info') : showAlert('Farmer Attached ✅', msg);
                      },
                    });
                  }}
                >
                  {acceptAssignment.isPending ? (
                    <ActivityIndicator color="#ffffff" size="small" />
                  ) : (
                    <>
                      <Ionicons name="checkmark-done-circle" size={18} color="#ffffff" />
                      <Text style={{ fontSize: 13.5, fontFamily: FONT.extraBold, color: '#ffffff' }}>
                        Confirm Attachment & Assign Crop Care Plan
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Fullscreen Photo Preview Modal */}
      <Modal visible={!!selectedPreviewImage} transparent animationType="fade" onRequestClose={() => setSelectedPreviewImage(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.9)', justifyContent: 'center', alignItems: 'center', padding: 16 }}>
          <TouchableOpacity
            style={{ position: 'absolute', top: 40, right: 20, zIndex: 10, backgroundColor: 'rgba(255,255,255,0.2)', padding: 8, borderRadius: 20 }}
            onPress={() => setSelectedPreviewImage(null)}
          >
            <Ionicons name="close" size={24} color="#ffffff" />
          </TouchableOpacity>
          {selectedPreviewImage ? (
            <Image source={{ uri: selectedPreviewImage }} style={{ width: '100%', height: '80%' }} resizeMode="contain" />
          ) : null}
        </View>
      </Modal>

      {/* CROP SUBMISSION FULL REVIEW MODAL (PROFESSIONAL & PREMIUM) */}
      <Modal
        visible={!!selectedReviewCrop}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedReviewCrop(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.proModalCard, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#cbd5e1' : cardBorder }]}>
            {/* Header Banner (Compact) */}
            <LinearGradient colors={['#1e3a8a', '#1d4ed8']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.proModalHeaderBanner}>
              <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <Text style={styles.proModalHeaderTag}>NEW CROP AUDIT</Text>
                <Text style={styles.proModalHeaderTitle} numberOfLines={1}>
                  🌾 {selectedReviewCrop?.cropName} {selectedReviewCrop?.variety ? `(${selectedReviewCrop.variety})` : ''}
                </Text>
                <Text style={styles.proModalHeaderCategory}>📂 {selectedReviewCrop?.category || 'General'}</Text>
              </View>
              <TouchableOpacity style={styles.proModalCloseBtn} onPress={() => setSelectedReviewCrop(null)}>
                <Ionicons name="close" size={16} color="#ffffff" />
              </TouchableOpacity>
            </LinearGradient>

            {selectedReviewCrop ? (
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10, padding: 14 }}>
                {/* Farmer Identity Strip */}
                <View style={[styles.proFarmerStrip, { backgroundColor: isLight ? '#f8fafc' : '#072414', borderColor: isLight ? '#e2e8f0' : 'rgba(0, 255, 135, 0.15)' }]}>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text style={styles.proFarmerName}>
                      👨‍🌾 <Text style={{ fontFamily: FONT.extraBold, color: textColor }}>{selectedReviewCrop.plot?.farm?.owner?.name || 'Farmer'}</Text>
                    </Text>
                    <Text style={[styles.proFarmerMeta, { color: subTextColor }]} numberOfLines={1}>
                      📍 {[selectedReviewCrop.plot?.farm?.owner?.village, selectedReviewCrop.plot?.farm?.owner?.district].filter(Boolean).join(', ') || 'Location not specified'}
                      {selectedReviewCrop.plot?.farm?.name ? ` · 🏡 ${selectedReviewCrop.plot.farm.name}` : ''}
                    </Text>
                  </View>
                  {selectedReviewCrop.plot?.farm?.owner?.mobile ? (
                    <TouchableOpacity
                      style={styles.proCallChip}
                      activeOpacity={0.85}
                      onPress={() => Linking.openURL(`tel:${selectedReviewCrop.plot?.farm?.owner?.mobile}`)}
                    >
                      <Ionicons name="call" size={12} color="#ffffff" />
                      <Text style={styles.proCallChipText}>Call</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>

                {/* Section 1: Crop Specifications Card */}
                <View style={[styles.proCardSection, { backgroundColor: isLight ? '#f8fafc' : '#072414', borderColor: isLight ? '#e2e8f0' : 'rgba(0, 255, 135, 0.15)' }]}>
                  <View style={[styles.proCardSectionHeader, { borderBottomColor: isLight ? '#e2e8f0' : 'rgba(255, 255, 255, 0.08)', justifyContent: 'space-between' }]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
                      <Ionicons name="leaf-outline" size={14} color={isLight ? '#15803d' : '#00ff87'} />
                      <Text style={[styles.proCardSectionTitle, { color: isLight ? '#15803d' : '#00ff87' }]}>Crop Technical Audit</Text>
                    </View>
                    <TouchableOpacity
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: RADIUS.pill,
                        backgroundColor: isEditingReviewCrop ? '#fee2e2' : (isLight ? '#eff6ff' : 'rgba(59, 130, 246, 0.2)'),
                        borderWidth: 1,
                        borderColor: isEditingReviewCrop ? '#fca5a5' : (isLight ? '#bfdbfe' : 'rgba(59, 130, 246, 0.4)'),
                      }}
                      activeOpacity={0.8}
                      onPress={() => setIsEditingReviewCrop((v) => !v)}
                    >
                      <Ionicons
                        name={isEditingReviewCrop ? 'close' : 'create-outline'}
                        size={12}
                        color={isEditingReviewCrop ? '#dc2626' : (isLight ? '#1d4ed8' : '#60a5fa')}
                      />
                      <Text
                        style={{
                          fontSize: 11,
                          fontFamily: FONT.bold,
                          color: isEditingReviewCrop ? '#dc2626' : (isLight ? '#1d4ed8' : '#60a5fa'),
                        }}
                      >
                        {isEditingReviewCrop ? 'Cancel' : 'Edit Crop'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {isEditingReviewCrop ? (
                    <View style={{ gap: 10, paddingTop: 4 }}>
                      {/* Field Name (Read-Only / Locked) */}
                      <View style={{ gap: 4 }}>
                        <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: subTextColor }}>
                          Field Name (Locked 🔒)
                        </Text>
                        <TextInput
                          value={selectedReviewCrop.plot?.name || 'Plot'}
                          editable={false}
                          style={{
                            borderWidth: 1,
                            borderColor: isLight ? '#cbd5e1' : '#334155',
                            backgroundColor: isLight ? '#e2e8f0' : 'rgba(255,255,255,0.04)',
                            color: subTextColor,
                            borderRadius: RADIUS.sm,
                            paddingHorizontal: 10,
                            paddingVertical: 8,
                            fontSize: 12.5,
                            fontFamily: FONT.bold,
                          }}
                        />
                        <Text style={{ fontSize: 10, color: subTextColor }}>
                          Field name cannot be edited during advisor review.
                        </Text>
                      </View>

                      {/* Crop Category */}
                      <View style={{ gap: 4 }}>
                        <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: subTextColor }}>Crop Category</Text>
                        <TouchableOpacity
                          activeOpacity={0.75}
                          onPress={() => setIsEditCategoryDropdownOpen(true)}
                          style={{
                            borderWidth: 1,
                            borderColor: isLight ? '#cbd5e1' : '#334155',
                            backgroundColor: isLight ? '#ffffff' : '#0b291a',
                            borderRadius: RADIUS.sm,
                            paddingHorizontal: 10,
                            paddingVertical: 9,
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                          }}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                            <Ionicons
                              name={
                                CROP_CATEGORIES.find((c) => c.value === editCategory)?.icon || 'leaf'
                              }
                              size={15}
                              color="#16a34a"
                            />
                            <Text
                              numberOfLines={1}
                              style={{
                                flex: 1,
                                fontSize: 12.5,
                                fontFamily: FONT.semiBold,
                                color: textColor,
                              }}
                            >
                              {CROP_CATEGORIES.find((c) => c.value === editCategory)?.label ||
                                editCategory ||
                                'Select Category'}
                            </Text>
                          </View>
                          <Ionicons name="chevron-down" size={14} color={subTextColor} />
                        </TouchableOpacity>
                        <Modal
                          visible={isEditCategoryDropdownOpen}
                          transparent
                          animationType="fade"
                          onRequestClose={() => setIsEditCategoryDropdownOpen(false)}
                        >
                          <TouchableOpacity
                            activeOpacity={1}
                            onPress={() => setIsEditCategoryDropdownOpen(false)}
                            style={{
                              flex: 1,
                              backgroundColor: 'rgba(0,0,0,0.55)',
                              justifyContent: 'center',
                              alignItems: 'center',
                              padding: 20,
                            }}
                          >
                            <TouchableOpacity
                              activeOpacity={1}
                              onPress={() => {}}
                              style={{
                                width: '100%',
                                maxWidth: 340,
                                maxHeight: '75%',
                                backgroundColor: isLight ? '#ffffff' : '#0f291e',
                                borderRadius: RADIUS.lg,
                                borderWidth: 1,
                                borderColor: isLight ? '#e2e8f0' : '#1e3a2f',
                                padding: 14,
                                gap: 8,
                              }}
                            >
                              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                                <Text style={{ fontSize: 14, fontFamily: FONT.extraBold, color: textColor }}>
                                  Select Crop Category
                                </Text>
                                <TouchableOpacity onPress={() => setIsEditCategoryDropdownOpen(false)} hitSlop={8}>
                                  <Ionicons name="close" size={18} color={subTextColor} />
                                </TouchableOpacity>
                              </View>
                              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 4 }}>
                                {CROP_CATEGORIES.map((cat) => {
                                  const isSelected = editCategory === cat.value;
                                  return (
                                    <TouchableOpacity
                                      key={cat.value}
                                      onPress={() => {
                                        setEditCategory(cat.value);
                                        setIsEditCategoryDropdownOpen(false);
                                      }}
                                      style={{
                                        flexDirection: 'row',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        paddingVertical: 10,
                                        paddingHorizontal: 12,
                                        borderRadius: RADIUS.sm,
                                        backgroundColor: isSelected
                                          ? isLight ? '#ecfdf5' : 'rgba(16,185,129,0.18)'
                                          : 'transparent',
                                        borderWidth: 1,
                                        borderColor: isSelected ? '#10b981' : 'transparent',
                                      }}
                                    >
                                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                                        <Ionicons
                                          name={cat.icon}
                                          size={15}
                                          color={isSelected ? '#10b981' : subTextColor}
                                        />
                                        <Text
                                          style={{
                                            fontSize: 13,
                                            fontFamily: isSelected ? FONT.extraBold : FONT.semiBold,
                                            color: isSelected ? '#10b981' : textColor,
                                          }}
                                        >
                                          {cat.label}
                                        </Text>
                                      </View>
                                      {isSelected && <Ionicons name="checkmark-circle" size={16} color="#10b981" />}
                                    </TouchableOpacity>
                                  );
                                })}
                              </ScrollView>
                            </TouchableOpacity>
                          </TouchableOpacity>
                        </Modal>
                      </View>

                      {/* Crop Name & Variety */}
                      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                        <View style={{ flex: 1, minWidth: 130, gap: 4 }}>
                          <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: subTextColor }}>Crop Name</Text>
                          <TextInput
                            value={editCropName}
                            onChangeText={setEditCropName}
                            placeholder="Crop name"
                            placeholderTextColor={subTextColor}
                            style={{
                              borderWidth: 1,
                              borderColor: isLight ? '#cbd5e1' : '#334155',
                              backgroundColor: isLight ? '#ffffff' : '#0b291a',
                              color: textColor,
                              borderRadius: RADIUS.sm,
                              paddingHorizontal: 10,
                              paddingVertical: 8,
                              fontSize: 12.5,
                              fontFamily: FONT.semiBold,
                            }}
                          />
                        </View>
                        <View style={{ flex: 1, minWidth: 130, gap: 4 }}>
                          <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: subTextColor }}>Variety</Text>
                          <TextInput
                            value={editVariety}
                            onChangeText={setEditVariety}
                            placeholder="Variety"
                            placeholderTextColor={subTextColor}
                            style={{
                              borderWidth: 1,
                              borderColor: isLight ? '#cbd5e1' : '#334155',
                              backgroundColor: isLight ? '#ffffff' : '#0b291a',
                              color: textColor,
                              borderRadius: RADIUS.sm,
                              paddingHorizontal: 10,
                              paddingVertical: 8,
                              fontSize: 12.5,
                              fontFamily: FONT.semiBold,
                            }}
                          />
                        </View>
                      </View>

                      {/* Area, Unit & Plant Count */}
                      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                        <View style={{ flex: 1, minWidth: 90, gap: 4 }}>
                          <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: subTextColor }}>Field Area</Text>
                          <TextInput
                            value={editArea}
                            onChangeText={setEditArea}
                            keyboardType="numeric"
                            placeholder="e.g. 2.5"
                            placeholderTextColor={subTextColor}
                            style={{
                              borderWidth: 1,
                              borderColor: isLight ? '#cbd5e1' : '#334155',
                              backgroundColor: isLight ? '#ffffff' : '#0b291a',
                              color: textColor,
                              borderRadius: RADIUS.sm,
                              paddingHorizontal: 10,
                              paddingVertical: 8,
                              fontSize: 12.5,
                              fontFamily: FONT.semiBold,
                            }}
                          />
                        </View>
                        <View style={{ flex: 1, minWidth: 110, gap: 4 }}>
                          <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: subTextColor }}>Unit</Text>
                          <TouchableOpacity
                            activeOpacity={0.75}
                            onPress={() => setIsEditUnitDropdownOpen(true)}
                            style={{
                              borderWidth: 1,
                              borderColor: isLight ? '#cbd5e1' : '#334155',
                              backgroundColor: isLight ? '#ffffff' : '#0b291a',
                              borderRadius: RADIUS.sm,
                              paddingHorizontal: 10,
                              paddingVertical: 9,
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 6,
                            }}
                          >
                            <Text
                              numberOfLines={1}
                              style={{
                                flex: 1,
                                fontSize: 12.5,
                                fontFamily: FONT.semiBold,
                                color: textColor,
                              }}
                            >
                              {EDIT_AREA_UNITS.find(
                                (u) => u.value.toUpperCase() === editUnit.trim().toUpperCase(),
                              )?.label || editUnit || 'Select Unit'}
                            </Text>
                            <Ionicons name="chevron-down" size={14} color={subTextColor} />
                          </TouchableOpacity>
                          <Modal
                            visible={isEditUnitDropdownOpen}
                            transparent
                            animationType="fade"
                            onRequestClose={() => setIsEditUnitDropdownOpen(false)}
                          >
                            <TouchableOpacity
                              activeOpacity={1}
                              onPress={() => setIsEditUnitDropdownOpen(false)}
                              style={{
                                flex: 1,
                                backgroundColor: 'rgba(0,0,0,0.55)',
                                justifyContent: 'center',
                                alignItems: 'center',
                                padding: 20,
                              }}
                            >
                              <TouchableOpacity
                                activeOpacity={1}
                                onPress={() => {}}
                                style={{
                                  width: '100%',
                                  maxWidth: 340,
                                  backgroundColor: isLight ? '#ffffff' : '#0f291e',
                                  borderRadius: RADIUS.lg,
                                  borderWidth: 1,
                                  borderColor: isLight ? '#e2e8f0' : '#1e3a2f',
                                  padding: 14,
                                  gap: 6,
                                }}
                              >
                                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                                  <Text style={{ fontSize: 14, fontFamily: FONT.extraBold, color: textColor }}>
                                    Select Field Area Unit
                                  </Text>
                                  <TouchableOpacity onPress={() => setIsEditUnitDropdownOpen(false)} hitSlop={8}>
                                    <Ionicons name="close" size={18} color={subTextColor} />
                                  </TouchableOpacity>
                                </View>
                                {EDIT_AREA_UNITS.map((unitOpt) => {
                                  const isSelected = editUnit.trim().toUpperCase() === unitOpt.value.toUpperCase();
                                  return (
                                    <TouchableOpacity
                                      key={unitOpt.value}
                                      onPress={() => {
                                        setEditUnit(unitOpt.value);
                                        setIsEditUnitDropdownOpen(false);
                                      }}
                                      style={{
                                        flexDirection: 'row',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        paddingVertical: 10,
                                        paddingHorizontal: 12,
                                        borderRadius: RADIUS.sm,
                                        backgroundColor: isSelected
                                          ? isLight ? '#ecfdf5' : 'rgba(16,185,129,0.18)'
                                          : 'transparent',
                                        borderWidth: 1,
                                        borderColor: isSelected ? '#10b981' : 'transparent',
                                      }}
                                    >
                                      <Text
                                        style={{
                                          fontSize: 13,
                                          fontFamily: isSelected ? FONT.extraBold : FONT.semiBold,
                                          color: isSelected ? '#10b981' : textColor,
                                        }}
                                      >
                                        {unitOpt.label}
                                      </Text>
                                      {isSelected && <Ionicons name="checkmark-circle" size={16} color="#10b981" />}
                                    </TouchableOpacity>
                                  );
                                })}
                              </TouchableOpacity>
                            </TouchableOpacity>
                          </Modal>
                        </View>
                        <View style={{ flex: 1, minWidth: 100, gap: 4 }}>
                          <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: subTextColor }}>Plants Count</Text>
                          <TextInput
                            value={editPlantCount}
                            onChangeText={setEditPlantCount}
                            keyboardType="numeric"
                            placeholder="Optional"
                            placeholderTextColor={subTextColor}
                            style={{
                              borderWidth: 1,
                              borderColor: isLight ? '#cbd5e1' : '#334155',
                              backgroundColor: isLight ? '#ffffff' : '#0b291a',
                              color: textColor,
                              borderRadius: RADIUS.sm,
                              paddingHorizontal: 10,
                              paddingVertical: 8,
                              fontSize: 12.5,
                              fontFamily: FONT.semiBold,
                            }}
                          />
                        </View>
                      </View>

                      {/* Sowing / Planting Date */}
                      <View style={{ gap: 4 }}>
                        <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: subTextColor }}>
                          Planting / Sowing Date
                        </Text>
                        <DatePickerField
                          value={editSowingDate}
                          onChange={setEditSowingDate}
                          title="Select Sowing Date"
                          backgroundColor={isLight ? '#ffffff' : '#0b291a'}
                          borderColor={isLight ? '#cbd5e1' : '#334155'}
                          textColor={textColor}
                        />
                      </View>

                      {/* Growth Stage */}
                      <View style={{ gap: 4 }}>
                        <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: subTextColor }}>Growth Stage</Text>
                        <TouchableOpacity
                          activeOpacity={0.75}
                          onPress={() => setIsEditStageDropdownOpen(true)}
                          style={{
                            borderWidth: 1,
                            borderColor: isLight ? '#cbd5e1' : '#334155',
                            backgroundColor: isLight ? '#ffffff' : '#0b291a',
                            borderRadius: RADIUS.sm,
                            paddingHorizontal: 10,
                            paddingVertical: 9,
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                          }}
                        >
                          <Text
                            numberOfLines={1}
                            style={{
                              flex: 1,
                              fontSize: 12.5,
                              fontFamily: FONT.semiBold,
                              color: textColor,
                            }}
                          >
                            {EDIT_GROWTH_STAGES.find((st) => st.value === editStage)?.label ||
                              editStage ||
                              'Select Growth Stage'}
                          </Text>
                          <Ionicons name="chevron-down" size={14} color={subTextColor} />
                        </TouchableOpacity>
                        <Modal
                          visible={isEditStageDropdownOpen}
                          transparent
                          animationType="fade"
                          onRequestClose={() => setIsEditStageDropdownOpen(false)}
                        >
                          <TouchableOpacity
                            activeOpacity={1}
                            onPress={() => setIsEditStageDropdownOpen(false)}
                            style={{
                              flex: 1,
                              backgroundColor: 'rgba(0,0,0,0.55)',
                              justifyContent: 'center',
                              alignItems: 'center',
                              padding: 20,
                            }}
                          >
                            <TouchableOpacity
                              activeOpacity={1}
                              onPress={() => {}}
                              style={{
                                width: '100%',
                                maxWidth: 340,
                                backgroundColor: isLight ? '#ffffff' : '#0f291e',
                                borderRadius: RADIUS.lg,
                                borderWidth: 1,
                                borderColor: isLight ? '#e2e8f0' : '#1e3a2f',
                                padding: 14,
                                gap: 6,
                              }}
                            >
                              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                                <Text style={{ fontSize: 14, fontFamily: FONT.extraBold, color: textColor }}>
                                  Select Growth Stage
                                </Text>
                                <TouchableOpacity onPress={() => setIsEditStageDropdownOpen(false)} hitSlop={8}>
                                  <Ionicons name="close" size={18} color={subTextColor} />
                                </TouchableOpacity>
                              </View>
                              {EDIT_GROWTH_STAGES.map((st) => {
                                const isSelected = editStage === st.value;
                                return (
                                  <TouchableOpacity
                                    key={st.value}
                                    onPress={() => {
                                      setEditStage(st.value);
                                      setIsEditStageDropdownOpen(false);
                                    }}
                                    style={{
                                      flexDirection: 'row',
                                      alignItems: 'center',
                                      justifyContent: 'space-between',
                                      paddingVertical: 10,
                                      paddingHorizontal: 12,
                                      borderRadius: RADIUS.sm,
                                      backgroundColor: isSelected
                                        ? isLight ? '#ecfdf5' : 'rgba(16,185,129,0.18)'
                                        : 'transparent',
                                      borderWidth: 1,
                                      borderColor: isSelected ? '#10b981' : 'transparent',
                                    }}
                                  >
                                    <Text
                                      style={{
                                        fontSize: 13,
                                        fontFamily: isSelected ? FONT.extraBold : FONT.semiBold,
                                        color: isSelected ? '#10b981' : textColor,
                                      }}
                                    >
                                      {st.label}
                                    </Text>
                                    {isSelected && <Ionicons name="checkmark-circle" size={16} color="#10b981" />}
                                  </TouchableOpacity>
                                );
                              })}
                            </TouchableOpacity>
                          </TouchableOpacity>
                        </Modal>
                      </View>

                      {/* Harvest Type */}
                      <View style={{ gap: 4 }}>
                        <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: subTextColor }}>Harvesting Type</Text>
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          {[
                            { value: 'ONE_TIME' as const, label: 'One-time' },
                            { value: 'CONTINUOUS' as const, label: 'Continuous' },
                          ].map((ht) => {
                            const selected = editHarvestType === ht.value;
                            return (
                              <TouchableOpacity
                                key={ht.value}
                                style={{
                                  flex: 1,
                                  alignItems: 'center',
                                  paddingVertical: 7,
                                  borderRadius: RADIUS.sm,
                                  borderWidth: 1,
                                  borderColor: selected ? '#1d4ed8' : (isLight ? '#cbd5e1' : '#334155'),
                                  backgroundColor: selected ? '#1d4ed8' : (isLight ? '#ffffff' : '#0b291a'),
                                }}
                                onPress={() => setEditHarvestType(ht.value)}
                              >
                                <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: selected ? '#ffffff' : textColor }}>
                                  {ht.label}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      </View>

                      {/* Notes */}
                      <View style={{ gap: 4 }}>
                        <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: subTextColor }}>Notes</Text>
                        <TextInput
                          value={editNotes}
                          onChangeText={setEditNotes}
                          multiline
                          numberOfLines={2}
                          placeholder="Crop notes..."
                          placeholderTextColor={subTextColor}
                          style={{
                            borderWidth: 1,
                            borderColor: isLight ? '#cbd5e1' : '#334155',
                            backgroundColor: isLight ? '#ffffff' : '#0b291a',
                            color: textColor,
                            borderRadius: RADIUS.sm,
                            paddingHorizontal: 10,
                            paddingVertical: 8,
                            fontSize: 12.5,
                            minHeight: 54,
                            textAlignVertical: 'top',
                          }}
                        />
                      </View>

                      {/* Save Crop Changes Button */}
                      <TouchableOpacity
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 6,
                          backgroundColor: '#16a34a',
                          paddingVertical: 11,
                          borderRadius: RADIUS.md,
                          marginTop: 2,
                        }}
                        activeOpacity={0.85}
                        disabled={updateCropMutation.isPending}
                        onPress={async () => {
                          if (!editCropName.trim()) {
                            showAlert('Missing Crop Name', 'Please enter a crop name before saving.');
                            return;
                          }
                          try {
                            const updated = await updateCropMutation.mutateAsync({
                              id: selectedReviewCrop.id,
                              payload: {
                                category: editCategory as any,
                                cropName: editCropName.trim(),
                                variety: editVariety.trim() || undefined,
                                area: editArea.trim() ? Number(editArea) : undefined,
                                unit: editUnit.trim() || undefined,
                                plantCount: editPlantCount.trim() ? Number(editPlantCount) : undefined,
                                sowingDate: editSowingDate.trim() || undefined,
                                stage: editStage as any,
                                harvestType: editHarvestType as any,
                                notes: editNotes.trim() || undefined,
                              },
                            });
                            setSelectedReviewCrop((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    category: updated.category ?? (editCategory as any),
                                    cropName: updated.cropName ?? editCropName.trim(),
                                    variety: updated.variety ?? (editVariety.trim() || null),
                                    area: updated.area ?? (editArea.trim() ? Number(editArea) : prev.area),
                                    unit: updated.unit ?? (editUnit.trim() || prev.unit),
                                    plantCount: updated.plantCount ?? (editPlantCount.trim() ? Number(editPlantCount) : prev.plantCount),
                                    sowingDate: updated.sowingDate ?? (editSowingDate.trim() || prev.sowingDate),
                                    stage: updated.stage ?? (editStage as any),
                                    harvestType: updated.harvestType ?? editHarvestType,
                                    notes: updated.notes ?? (editNotes.trim() || null),
                                  }
                                : null,
                            );
                            setIsEditingReviewCrop(false);
                            showAppToast('Crop details updated successfully!', 'success');
                          } catch (err: any) {
                            const msg = err?.response?.data?.message || 'Could not update crop details.';
                            showAlert('Update Failed', Array.isArray(msg) ? msg.join(', ') : msg);
                          }
                        }}
                      >
                        {updateCropMutation.isPending ? (
                          <ActivityIndicator size="small" color="#ffffff" />
                        ) : (
                          <>
                            <Ionicons name="checkmark-circle" size={16} color="#ffffff" />
                            <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: '#ffffff' }}>
                              Save Crop Changes
                            </Text>
                          </>
                        )}
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <>

                  <View style={styles.proGridContainer}>
                    <View style={[styles.proGridBox, { backgroundColor: isLight ? '#ffffff' : '#0b291a', borderColor: isLight ? '#e2e8f0' : 'rgba(0, 255, 135, 0.15)' }]}>
                      <Text style={[styles.proGridLabel, { color: subTextColor }]}>🌾 Crop Name</Text>
                      <Text style={[styles.proGridVal, { color: textColor }]}>
                        {selectedReviewCrop.cropName || 'Not specified'}
                      </Text>
                    </View>

                    <View style={[styles.proGridBox, { backgroundColor: isLight ? '#ffffff' : '#0b291a', borderColor: isLight ? '#e2e8f0' : 'rgba(0, 255, 135, 0.15)' }]}>
                      <Text style={[styles.proGridLabel, { color: subTextColor }]}>🏷️ Variety Name</Text>
                      <Text style={[styles.proGridVal, { color: textColor }]}>
                        {selectedReviewCrop.variety || 'Not specified'}
                      </Text>
                    </View>

                    <View style={[styles.proGridBox, { backgroundColor: isLight ? '#ffffff' : '#0b291a', borderColor: isLight ? '#e2e8f0' : 'rgba(0, 255, 135, 0.15)' }]}>
                      <Text style={[styles.proGridLabel, { color: subTextColor }]}>🗂️ Category</Text>
                      <Text style={[styles.proGridVal, { color: textColor }]}>
                        {selectedReviewCrop.category || 'Not specified'}
                      </Text>
                    </View>

                    <View style={[styles.proGridBox, { backgroundColor: isLight ? '#ffffff' : '#0b291a', borderColor: isLight ? '#e2e8f0' : 'rgba(0, 255, 135, 0.15)' }]}>
                      <Text style={[styles.proGridLabel, { color: subTextColor }]}>📍 Farm &amp; Plot</Text>
                      <Text style={[styles.proGridVal, { color: textColor }]}>
                        {[selectedReviewCrop.plot?.farm?.name, selectedReviewCrop.plot?.name].filter(Boolean).join(' · ') || 'Not specified'}
                      </Text>
                    </View>

                    <View style={[styles.proGridBox, { backgroundColor: isLight ? '#ffffff' : '#0b291a', borderColor: isLight ? '#e2e8f0' : 'rgba(0, 255, 135, 0.15)' }]}>
                      <Text style={[styles.proGridLabel, { color: subTextColor }]}>📐 Field Area</Text>
                      <Text style={[styles.proGridVal, { color: textColor }]}>
                        {selectedReviewCrop.area || selectedReviewCrop.plot?.area || '—'} {(selectedReviewCrop as any).areaUnit || selectedReviewCrop.plot?.areaUnit || 'ACRE'}
                      </Text>
                    </View>

                    <View style={[styles.proGridBox, { backgroundColor: isLight ? '#ffffff' : '#0b291a', borderColor: isLight ? '#e2e8f0' : 'rgba(0, 255, 135, 0.15)' }]}>
                      <Text style={[styles.proGridLabel, { color: subTextColor }]}>📅 Sowing Date</Text>
                      <Text style={[styles.proGridVal, { color: textColor }]}>
                        {selectedReviewCrop.sowingDate ? new Date(selectedReviewCrop.sowingDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Not specified'}
                      </Text>
                    </View>

                    <View style={[styles.proGridBox, { backgroundColor: isLight ? '#ffffff' : '#0b291a', borderColor: isLight ? '#e2e8f0' : 'rgba(0, 255, 135, 0.15)' }]}>
                      <Text style={[styles.proGridLabel, { color: subTextColor }]}>🌾 Harvesting Type</Text>
                      <Text style={[styles.proGridVal, { color: textColor }]}>
                        {selectedReviewCrop.harvestType === 'CONTINUOUS' ? 'Continuous' : 'One-time'}
                      </Text>
                    </View>

                    <View style={[styles.proGridBox, { backgroundColor: isLight ? '#ffffff' : '#0b291a', borderColor: isLight ? '#e2e8f0' : 'rgba(0, 255, 135, 0.15)' }]}>
                      <Text style={[styles.proGridLabel, { color: subTextColor }]}>📦 Harvest Unit</Text>
                      <Text style={[styles.proGridVal, { color: textColor }]}>
                        {selectedReviewCrop.unit || 'KG'}
                      </Text>
                    </View>

                    <View style={[styles.proGridBox, { backgroundColor: isLight ? '#ffffff' : '#0b291a', borderColor: isLight ? '#e2e8f0' : 'rgba(0, 255, 135, 0.15)' }]}>
                      <Text style={[styles.proGridLabel, { color: subTextColor }]}>🌿 Growth Stage</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                        <Text style={[styles.proGridVal, { color: textColor }]}>
                          {selectedReviewCrop.stage || 'Vegetative'}
                        </Text>
                        {selectedReviewCrop.advisorReviewStatus === 'ACCEPTED' && (
                          <View style={styles.lockedBadgeMini}>
                            <Text style={styles.lockedBadgeTextMini}>🔒 LOCKED</Text>
                          </View>
                        )}
                      </View>
                    </View>

                    <View style={[styles.proGridBox, { backgroundColor: isLight ? '#ffffff' : '#0b291a', borderColor: isLight ? '#e2e8f0' : 'rgba(0, 255, 135, 0.15)' }]}>
                      <Text style={[styles.proGridLabel, { color: subTextColor }]}>🌱 Number of Plants</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                        <Text style={[styles.proGridVal, { color: textColor }]}>
                          {selectedReviewCrop.plantCount ? `${selectedReviewCrop.plantCount} Plants` : 'Standard Acreage'}
                        </Text>
                        {selectedReviewCrop.advisorReviewStatus === 'ACCEPTED' && (
                          <View style={styles.lockedBadgeMini}>
                            <Text style={styles.lockedBadgeTextMini}>🔒 LOCKED</Text>
                          </View>
                        )}
                      </View>
                    </View>
                  </View>

                  {selectedReviewCrop.notes ? (
                    <View style={[styles.proNotesCard, { backgroundColor: isLight ? '#ffffff' : '#0b291a', borderColor: isLight ? '#e2e8f0' : 'rgba(0, 255, 135, 0.15)' }]}>
                      <Text style={[styles.proGridLabel, { color: subTextColor }]}>📝 Farmer Special Notes:</Text>
                      <Text style={[styles.proNotesContent, { color: textColor }]}>{selectedReviewCrop.notes}</Text>
                    </View>
                  ) : null}
                    </>
                  )}
                </View>

                {/* Section 3B: Farmer Crop Gallery (Photos, Video, Voice Note & Farmer Remarks) */}
                {(() => {
                  const activePhotos = reviewCropMedia?.photos || [];
                  const archivedBatches = reviewCropMedia?.rawRows?.length
                    ? buildCropActivityMediaBatches(reviewCropMedia.rawRows, reviewCropRemark?.history || [])
                    : [];
                  const allGalleryPhotos: string[] = activePhotos.length > 0
                    ? activePhotos
                    : archivedBatches.flatMap((b) => (b.photos || []).map((p: any) => (typeof p === 'string' ? p : p.url))).filter(Boolean);
                  const galleryVideo = reviewCropMedia?.video || archivedBatches.find((b) => b.video)?.video || null;
                  const galleryAudio = reviewCropMedia?.audio || archivedBatches.find((b) => b.audio)?.audio || null;
                  const galleryRemark = reviewCropRemark?.remarksText || archivedBatches.find((b) => b.remarksText)?.remarksText || '';

                  return (
                    <View style={[styles.proCardSection, { backgroundColor: isLight ? '#f8fafc' : '#072414', borderColor: isLight ? '#e2e8f0' : 'rgba(0, 255, 135, 0.15)', padding: 12 }]}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Ionicons name="images" size={16} color="#16a34a" />
                          <Text style={[styles.proGridLabel, { color: textColor, fontSize: 13, marginBottom: 0 }]}>
                            Farmer Crop Gallery ({allGalleryPhotos.length} Photo{allGalleryPhotos.length === 1 ? '' : 's'})
                          </Text>
                        </View>
                        {reviewCropMedia?.daysRemaining ? (
                          <View style={{ backgroundColor: isLight ? '#dcfce7' : 'rgba(22, 163, 74, 0.2)', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 }}>
                            <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#16a34a' }}>
                              {reviewCropMedia.daysRemaining}d Active
                            </Text>
                          </View>
                        ) : null}
                      </View>

                      {isLoadingReviewMedia ? (
                        <ActivityIndicator color="#16a34a" size="small" style={{ marginVertical: 12 }} />
                      ) : allGalleryPhotos.length === 0 && !galleryVideo && !galleryAudio && !galleryRemark ? (
                        <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: subTextColor }}>
                          Farmer has not uploaded Crop Gallery photos or remarks for this crop yet.
                        </Text>
                      ) : (
                        <View style={{ gap: 8 }}>
                          {allGalleryPhotos.length > 0 && (
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                              {allGalleryPhotos.map((uri, idx) => (
                                <TouchableOpacity
                                  key={`${uri}_${idx}`}
                                  activeOpacity={0.85}
                                  onPress={() => setPreviewGalleryPhotoUrl(uri)}
                                  style={{ borderRadius: 10, overflow: 'hidden', borderWidth: 1, borderColor: isLight ? '#cbd5e1' : 'rgba(255,255,255,0.16)' }}
                                >
                                  <Image source={{ uri }} style={{ width: 92, height: 92 }} resizeMode="cover" />
                                </TouchableOpacity>
                              ))}
                            </ScrollView>
                          )}

                          {(galleryVideo || galleryAudio) && (
                            <View style={{ gap: 8 }}>
                              {galleryVideo && (
                                <TouchableOpacity
                                  activeOpacity={0.85}
                                  onPress={() => Linking.openURL(galleryVideo).catch(() => {})}
                                  style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: isLight ? '#eff6ff' : 'rgba(59, 130, 246, 0.16)', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: '#3b82f6' }}
                                >
                                  <Ionicons name="videocam" size={14} color="#2563eb" />
                                  <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#2563eb' }}>Watch Field Video</Text>
                                </TouchableOpacity>
                              )}
                              {galleryAudio && (
                                <CropRemarksSection
                                  readOnly={true}
                                  remarksText=""
                                  audioUri={galleryAudio}
                                  cropName={selectedReviewCrop.cropName}
                                  farmerName={selectedReviewCrop.plot?.farm?.owner?.name || 'Farmer'}
                                />
                              )}
                            </View>
                          )}

                          {galleryRemark ? (
                            <View style={{ backgroundColor: isLight ? '#ffffff' : '#0b291a', padding: 8, borderRadius: 8, borderWidth: 1, borderColor: isLight ? '#e2e8f0' : 'rgba(255,255,255,0.1)' }}>
                              <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: subTextColor }}>Farmer Gallery Remark:</Text>
                              <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: textColor, marginTop: 2 }}>{galleryRemark}</Text>
                            </View>
                          ) : null}
                        </View>
                      )}
                    </View>
                  );
                })()}

                {/* Section 4: Crop Activities Detail (Sprays, Fertilizers, Irrigation & Field Tasks - Strictly Agronomy Only) */}
                <View style={[styles.proCardSection, { backgroundColor: isLight ? '#f8fafc' : '#072414', borderColor: isLight ? '#e2e8f0' : 'rgba(0, 255, 135, 0.15)', padding: 12 }]}>
                  <AdvisorScheduleTimeline
                    cropCycleId={selectedReviewCrop.id}
                    cropName={selectedReviewCrop.cropName}
                    farmerName={selectedReviewCrop.plot?.farm?.owner?.name}
                    sowingDate={selectedReviewCrop.sowingDate}
                    sprayTankSizeL={(selectedReviewCrop.plot?.farm?.owner as any)?.sprayTankSizeL ?? null}
                    cropArea={(selectedReviewCrop as any).area ?? selectedReviewCrop.plot?.area ?? null}
                    cropAreaUnit={(selectedReviewCrop as any).areaUnit ?? (selectedReviewCrop.plot as any)?.unit ?? null}
                  />

                  {/* Farmer Logged Activities (Sprays, Fertilizers, Irrigation, Harvest, Problems, Tasks) */}
                  <View style={{ marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: isLight ? '#e2e8f0' : 'rgba(255,255,255,0.12)' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                      <Ionicons name="list-circle" size={16} color="#0284c7" />
                      <Text style={[styles.proGridLabel, { color: textColor, fontSize: 12.5, marginBottom: 0 }]}>
                        All Farmer Crop Activities ({(reviewCropActivities || []).length})
                      </Text>
                    </View>
                    {isLoadingReviewActivities ? (
                      <ActivityIndicator color="#0284c7" size="small" style={{ marginVertical: 10 }} />
                    ) : !(reviewCropActivities?.length) ? (
                      <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: subTextColor }}>
                        No farmer field activities recorded yet for this crop.
                      </Text>
                    ) : (
                      <View style={{ gap: 6 }}>
                        {reviewCropActivities.slice(0, 25).map((act: any) => (
                          <View
                            key={act.id}
                            style={{
                              backgroundColor: isLight ? '#ffffff' : '#0b291a',
                              borderRadius: 8,
                              padding: 9,
                              borderWidth: 1,
                              borderColor: isLight ? '#e2e8f0' : 'rgba(255,255,255,0.1)',
                            }}
                          >
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                              <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: textColor, flex: 1 }} numberOfLines={1}>
                                {act.title}
                              </Text>
                              <Text style={{ fontSize: 10, fontFamily: FONT.semiBold, color: subTextColor }}>
                                {act.date ? new Date(act.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : ''}
                              </Text>
                            </View>
                            {act.subtitle ? (
                              <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: subTextColor, marginTop: 2 }}>
                                {act.subtitle}
                              </Text>
                            ) : null}
                          </View>
                        ))}
                      </View>
                    )}
                  </View>
                </View>

                {/* Professional Footer Buttons */}
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
                  {selectedReviewCrop.advisorReviewStatus === 'ACCEPTED' ? (
                    (() => {
                      const isSingle = (selectedReviewCrop as any).hiringModel === 'PAY_PER_CONSULTATION';
                      const isLocked = isSingle && (
                        selectedReviewCrop.notes?.includes('[SINGLE_CONSULTATION_LOCKED: true]') ||
                        selectedReviewCrop.notes?.includes('[DOCTOR_SOLUTION:')
                      );

                      if (isLocked) {
                        return (
                          <View style={{
                            flex: 1,
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 8,
                            backgroundColor: isLight ? '#f0fdf4' : 'rgba(16, 185, 129, 0.12)',
                            paddingVertical: 12,
                            paddingHorizontal: 14,
                            borderRadius: RADIUS.md,
                            borderWidth: 1.5,
                            borderColor: '#10b981',
                          }}>
                            <Ionicons name="lock-closed" size={16} color="#10b981" />
                            <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#10b981' }}>
                              🔒 Single Consultation Resolved & Locked (Advisory Dispatched)
                            </Text>
                          </View>
                        );
                      }

                      if (isSingle) {
                        return (
                          <View style={{ flex: 1, flexDirection: 'row', gap: 10 }}>
                            <TouchableOpacity
                              style={[styles.proAcceptBtn, { backgroundColor: '#10b981', flex: 1 }]}
                              activeOpacity={0.85}
                              onPress={() => {
                                setSolutionTitle(`Prescription: ${selectedReviewCrop.cropName} Care`);
                                setSolutionDosage('');
                                setSolutionDate(new Date().toISOString().slice(0, 10));
                                setSolutionModalCrop(selectedReviewCrop);
                              }}
                            >
                              <Ionicons name="medkit" size={17} color="#ffffff" />
                              <Text style={styles.proAcceptBtnText}>Provide Solution & Lock Consultation 🩺</Text>
                            </TouchableOpacity>
                          </View>
                        );
                      }

                      return (
                        <>
                          <TouchableOpacity
                            style={[styles.proRejectBtn, { borderColor: '#0284c7', backgroundColor: isLight ? '#f0f9ff' : 'rgba(2, 132, 199, 0.15)' }]}
                            activeOpacity={0.85}
                            onPress={() => {
                              setSelectedReviewCrop(null);
                              router.push('/(partner)/(tabs)/schedule' as never);
                            }}
                          >
                            <Ionicons name="calendar" size={16} color="#0284c7" />
                            <Text style={[styles.proRejectBtnText, { color: '#0284c7' }]}>Update Schedule</Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={[styles.proAcceptBtn, { backgroundColor: '#10b981' }]}
                            activeOpacity={0.85}
                            disabled={completeCropReq.isPending}
                            onPress={() => {
                              const id = selectedReviewCrop.id;
                              const name = selectedReviewCrop.cropName;
                              completeCropReq.mutate(
                                { id, notes: 'Agronomy advisory & treatment finalized.' },
                                {
                                  onSuccess: () => {
                                    setSelectedReviewCrop(null);
                                    const msg = `✅ Requirement Completed!\nConfirmation message and review request have been sent to the farmer for "${name}".`;
                                    Platform.OS === 'web' ? showAppToast(msg, 'info') : showAlert('Requirement Completed', msg);
                                  },
                                }
                              );
                            }}
                          >
                            {completeCropReq.isPending ? (
                              <ActivityIndicator color="#ffffff" size="small" />
                            ) : (
                              <>
                                <Ionicons name="checkmark-done-circle" size={18} color="#ffffff" />
                                <Text style={styles.proAcceptBtnText}>Complete Requirement ✅</Text>
                              </>
                            )}
                          </TouchableOpacity>
                        </>
                      );
                    })()
                  ) : (
                    <>
                      <TouchableOpacity
                        style={styles.proRejectBtn}
                        activeOpacity={0.85}
                        disabled={rejectCrop.isPending || acceptCrop.isPending}
                        onPress={() => {
                          const id = selectedReviewCrop.id;
                          const name = selectedReviewCrop.cropName;
                          setSelectedReviewCrop(null);
                          handleReject(id, name);
                        }}
                      >
                        {rejectCrop.isPending ? (
                          <ActivityIndicator color="#dc2626" size="small" />
                        ) : (
                          <>
                            <Ionicons name="close-circle" size={16} color="#dc2626" />
                            <Text style={styles.proRejectBtnText}>Reject</Text>
                          </>
                        )}
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.proAcceptBtn}
                        activeOpacity={0.85}
                        disabled={acceptCrop.isPending || rejectCrop.isPending}
                        onPress={() => {
                          handleInitiateAcceptCrop(selectedReviewCrop);
                        }}
                      >
                        {acceptCrop.isPending ? (
                          <ActivityIndicator color="#ffffff" size="small" />
                        ) : (
                          <>
                            <Ionicons name="checkmark-circle-sharp" size={18} color="#ffffff" />
                            <Text style={styles.proAcceptBtnText}>Accept & Start Work</Text>
                          </>
                        )}
                      </TouchableOpacity>
                    </>
                  )}
                </View>
              </ScrollView>
            ) : null}
          </View>
      {/* FULLSCREEN ZOOMABLE GALLERY PHOTO PREVIEW OVERLAY (kept inside Modal to avoid nested Modal issues) */}
      <ZoomablePhotoModal
        inlineOverlay={true}
        visible={!!previewGalleryPhotoUrl}
        uri={previewGalleryPhotoUrl}
        title="Crop Gallery Photo Inspection"
        onClose={() => setPreviewGalleryPhotoUrl(null)}
      />
        </View>
      </Modal>

      {/* CROP ADOPTION CALIBRATION & ACCEPT MODAL */}
      <Modal visible={!!cropToAcceptConfirm} transparent animationType="fade" onRequestClose={() => setCropToAcceptConfirm(null)}>
        <View style={styles.proModalBackdrop}>
          <View style={[styles.proModalCard, { backgroundColor: isLight ? '#ffffff' : '#071f13', borderColor: isLight ? '#e2e8f0' : 'rgba(0, 255, 135, 0.25)', maxWidth: 480 }]}>
            <LinearGradient colors={['#062817', '#0f172a']} style={styles.proModalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                <Ionicons name="shield-checkmark" size={18} color="#00ff87" />
                <View>
                  <Text style={styles.proModalTitle}>Calibrate & Accept Doctor Care</Text>
                  <Text style={styles.proModalSubtitle}>
                    {cropToAcceptConfirm?.cropName} · {cropToAcceptConfirm?.plot?.farm?.owner?.name || 'Farmer'}
                  </Text>
                </View>
              </View>
              <TouchableOpacity style={styles.proModalCloseBtn} onPress={() => setCropToAcceptConfirm(null)}>
                <Ionicons name="close" size={16} color="#ffffff" />
              </TouchableOpacity>
            </LinearGradient>

            <View style={{ padding: 18, gap: 14 }}>
              <View style={{ backgroundColor: isLight ? '#fffbeb' : 'rgba(245, 158, 11, 0.12)', borderWidth: 1, borderColor: isLight ? '#fde68a' : 'rgba(245, 158, 11, 0.3)', borderRadius: RADIUS.md, padding: 10, flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
                <Ionicons name="lock-closed" size={15} color="#f59e0b" style={{ marginTop: 1 }} />
                <Text style={{ flex: 1, fontSize: 11.5, fontFamily: FONT.medium, color: isLight ? '#92400e' : '#fde68a', lineHeight: 16 }}>
                  <Text style={{ fontFamily: FONT.bold }}>One-Time Calibration: </Text>
                  Verify plant count and growth stage — locked once accepted.
                </Text>
              </View>

              {/* Number of Plants Input */}
              <View style={{ gap: 5 }}>
                <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: textColor }}>
                  Estimated Number of Plants (Count)
                </Text>
                <TextInput
                  style={[
                    styles.acceptInput,
                    {
                      backgroundColor: isLight ? '#f8fafc' : '#04180d',
                      borderColor: isLight ? '#cbd5e1' : 'rgba(255, 255, 255, 0.15)',
                      color: textColor,
                    },
                  ]}
                  value={acceptPlantCount}
                  onChangeText={setAcceptPlantCount}
                  keyboardType="numeric"
                  placeholder="e.g. 2400"
                  placeholderTextColor={subTextColor}
                />
              </View>

              {/* Growth Stage Selector */}
              <View style={{ gap: 6 }}>
                <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: textColor }}>
                  Current Growth Stage
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {(['PLANTATION', 'VEGETATIVE', 'FLOWERING', 'HARVESTING'] as const).map((st) => {
                    const isSelected = acceptStage === st;
                    return (
                      <TouchableOpacity
                        key={st}
                        style={[
                          styles.stageChip,
                          isSelected && styles.stageChipSelected,
                          {
                            backgroundColor: isSelected
                              ? '#00ff87'
                              : isLight
                              ? '#f1f5f9'
                              : 'rgba(255, 255, 255, 0.05)',
                            borderColor: isSelected
                              ? '#00ff87'
                              : isLight
                              ? '#cbd5e1'
                              : 'rgba(255, 255, 255, 0.1)',
                          },
                        ]}
                        onPress={() => setAcceptStage(st)}
                      >
                        <Text
                          style={[
                            styles.stageChipText,
                            isSelected ? { color: '#090e17', fontFamily: FONT.extraBold } : { color: textColor },
                          ]}
                        >
                          {st === 'PLANTATION'
                            ? '🌱 Plantation'
                            : st === 'VEGETATIVE'
                            ? '🌿 Vegetative'
                            : st === 'FLOWERING'
                            ? '🌸 Flowering'
                            : '🌾 Harvesting'}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Footer Actions */}
              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
                <TouchableOpacity
                  style={[styles.proRejectBtn, { flex: 1 }]}
                  onPress={() => setCropToAcceptConfirm(null)}
                >
                  <Text style={styles.proRejectBtnText}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.proAcceptBtn, { flex: 2 }]}
                  disabled={acceptCrop.isPending}
                  onPress={handleConfirmAcceptWithDetails}
                >
                  {acceptCrop.isPending ? (
                    <ActivityIndicator color="#ffffff" size="small" />
                  ) : (
                    <>
                      <Ionicons name="checkmark-done-circle" size={16} color="#ffffff" />
                      <Text style={styles.proAcceptBtnText}>Confirm & Accept Care</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* DOCTOR SINGLE CONSULTATION SOLUTION DISPATCH MODAL */}
      <Modal visible={!!solutionModalCrop} transparent animationType="fade" onRequestClose={() => setSolutionModalCrop(null)}>
        <View style={styles.proModalBackdrop}>
          <View style={[styles.proModalCard, { backgroundColor: isLight ? '#ffffff' : '#071f13', borderColor: isLight ? '#e2e8f0' : 'rgba(0, 255, 135, 0.25)', maxWidth: 500 }]}>
            <LinearGradient colors={['#062817', '#0f172a']} style={styles.proModalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                <Ionicons name="medkit" size={18} color="#00ff87" />
                <View>
                  <Text style={styles.proModalTitle}>Provide Prescription & Solution</Text>
                  <Text style={styles.proModalSubtitle}>
                    {solutionModalCrop?.cropName} · {solutionModalCrop?.plot?.farm?.owner?.name || 'Farmer'}
                  </Text>
                </View>
              </View>
              <TouchableOpacity style={styles.proModalCloseBtn} onPress={() => setSolutionModalCrop(null)}>
                <Ionicons name="close" size={16} color="#ffffff" />
              </TouchableOpacity>
            </LinearGradient>

            <View style={{ padding: 18, gap: 14 }}>
              <View style={{ gap: 4 }}>
                <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: textColor }}>
                  Prescription / Treatment Title *
                </Text>
                <TextInput
                  style={[
                    styles.proModalInput,
                    {
                      backgroundColor: isLight ? '#f8fafc' : '#04180d',
                      borderColor: isLight ? '#cbd5e1' : 'rgba(255, 255, 255, 0.15)',
                      color: textColor,
                    },
                  ]}
                  value={solutionTitle}
                  onChangeText={setSolutionTitle}
                  placeholder="e.g. Chlorpyrifos 20% EC + Mancozeb Spray"
                  placeholderTextColor={subTextColor}
                />
              </View>

              <View style={{ gap: 4 }}>
                <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: textColor }}>
                  Dosage, Water Ratio & Application Instructions *
                </Text>
                <TextInput
                  style={[
                    styles.proModalInput,
                    {
                      backgroundColor: isLight ? '#f8fafc' : '#04180d',
                      borderColor: isLight ? '#cbd5e1' : 'rgba(255, 255, 255, 0.15)',
                      color: textColor,
                      minHeight: 75,
                      textAlignVertical: 'top',
                    },
                  ]}
                  value={solutionDosage}
                  onChangeText={setSolutionDosage}
                  multiline
                  placeholder="e.g. Mix 2.5ml per liter of water. Spray during cool evening hours. Repeat spray after 7 days if pest density exceeds threshold."
                  placeholderTextColor={subTextColor}
                />
              </View>

              <View style={{ gap: 4 }}>
                <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: textColor }}>
                  Scheduled Application Date
                </Text>
                <DatePickerField
                  value={solutionDate}
                  onChange={setSolutionDate}
                  title="Select Dose Date"
                  backgroundColor={isLight ? '#f8fafc' : '#04180d'}
                  borderColor={isLight ? '#cbd5e1' : 'rgba(255, 255, 255, 0.15)'}
                  textColor={textColor}
                />
              </View>

              <View style={{ backgroundColor: isLight ? '#f0fdf4' : 'rgba(16, 185, 129, 0.08)', borderRadius: RADIUS.md, padding: 10, borderWidth: 1, borderColor: isLight ? '#bbf7d0' : 'rgba(16, 185, 129, 0.2)' }}>
                <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: isLight ? '#15803d' : '#4ade80', lineHeight: 16 }}>
                  ℹ️ Once submitted, this prescription will appear as a Pending Activity in the farmer's calendar. The Single Consultation care will be permanently locked on your side.
                </Text>
              </View>

              <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
                <TouchableOpacity
                  style={[styles.proRejectBtn, { flex: 1 }]}
                  onPress={() => setSolutionModalCrop(null)}
                >
                  <Text style={styles.proRejectBtnText}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.proAcceptBtn, { flex: 2 }]}
                  disabled={completeCropReq.isPending}
                  onPress={() => {
                    if (!solutionTitle.trim()) {
                      const msg = 'Please enter a prescription / treatment title.';
                      Platform.OS === 'web' ? showAppToast(msg, 'info') : showAlert('Required', msg);
                      return;
                    }
                    if (!solutionModalCrop) return;
                    completeCropReq.mutate(
                      {
                        id: solutionModalCrop.id,
                        solutionTitle: solutionTitle.trim(),
                        solutionDosage: solutionDosage.trim(),
                        solutionDate: solutionDate.trim(),
                        notes: `Single consultation completed: ${solutionTitle.trim()}`,
                      },
                      {
                        onSuccess: () => {
                          setSolutionModalCrop(null);
                          setSelectedReviewCrop(null);
                          const msg = '✅ Solution Dispatched & Consultation Locked!\nThe prescription has been scheduled as a Pending activity for the farmer. Your consultation session is now locked.';
                          Platform.OS === 'web' ? showAppToast(msg, 'info') : showAlert('Solution Dispatched', msg);
                        },
                        onError: (err: any) => {
                          const msg = err?.response?.data?.message || err?.message || 'Could not dispatch solution.';
                          Platform.OS === 'web' ? showAppToast(msg, 'info') : showAlert('Error', msg);
                        },
                      }
                    );
                  }}
                >
                  {completeCropReq.isPending ? (
                    <ActivityIndicator color="#ffffff" size="small" />
                  ) : (
                    <>
                      <Ionicons name="send" size={15} color="#ffffff" />
                      <Text style={styles.proAcceptBtnText}>Dispatch & Lock Session 🔒</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* CROP PROBLEM REVIEW & RESPONSE MODAL */}
      <Modal
        visible={!!selectedProblemToRespond}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedProblemToRespond(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { maxWidth: 460, padding: 14, backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#cbd5e1' : cardBorder }]}>
            <View style={styles.modalHeaderRow}>
              <Text style={[styles.modalTitle, { color: textColor }]}>
                {selectedProblemToRespond && selectedProblemToRespond.status !== 'REPORTED' && selectedProblemToRespond.status !== 'UNDER_REVIEW'
                  ? '📋 Problem Record (Read-Only)'
                  : problemModalMode === 'REVIEW'
                    ? '🔍 Review SOS Problem Details'
                    : '💊 Prescribe Solution'}
              </Text>
              <TouchableOpacity style={styles.closeBtn} onPress={() => setSelectedProblemToRespond(null)}>
                <Ionicons name="close" size={18} color={subTextColor} />
              </TouchableOpacity>
            </View>
            <View style={[styles.modalHeaderDivider, { backgroundColor: isLight ? '#f1f5f9' : 'rgba(255,255,255,0.08)' }]} />

            {selectedProblemToRespond ? (
              <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 520 }} contentContainerStyle={{ gap: 10 }}>
                {/* Priority / Type / Severity Badges */}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <View style={{
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                    borderRadius: RADIUS.pill,
                    backgroundColor: selectedProblemToRespond.isOneTimeAppointment ? '#eff6ff' : '#fef2f2',
                    borderWidth: 1,
                    borderColor: selectedProblemToRespond.isOneTimeAppointment ? '#bfdbfe' : '#fecaca',
                  }}>
                    <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: selectedProblemToRespond.isOneTimeAppointment ? '#1d4ed8' : '#dc2626' }}>
                      {selectedProblemToRespond.isOneTimeAppointment ? '🩺 One-Time Appointment' : '⚡ Instant SOS'}
                    </Text>
                  </View>
                  {selectedProblemToRespond.severity ? (
                    <View style={{
                      paddingHorizontal: 8,
                      paddingVertical: 3,
                      borderRadius: RADIUS.pill,
                      backgroundColor: (selectedProblemToRespond.severity === 'HIGH' || selectedProblemToRespond.severity === 'CRITICAL') ? '#fef2f2' : '#fffbeb',
                      borderWidth: 1,
                      borderColor: (selectedProblemToRespond.severity === 'HIGH' || selectedProblemToRespond.severity === 'CRITICAL') ? '#fecaca' : '#fde68a',
                    }}>
                      <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: (selectedProblemToRespond.severity === 'HIGH' || selectedProblemToRespond.severity === 'CRITICAL') ? '#dc2626' : '#b45309' }}>
                        Severity: {selectedProblemToRespond.severity}
                      </Text>
                    </View>
                  ) : null}
                  <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: subTextColor }}>
                    📅 {new Date(selectedProblemToRespond.createdAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </Text>
                </View>

                {/* Issue Title, Farmer & Crop Details */}
                <View style={{ padding: 10, borderRadius: RADIUS.sm, backgroundColor: isLight ? '#f8fafc' : 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: isLight ? '#e2e8f0' : 'rgba(255,255,255,0.1)', gap: 4 }}>
                  <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: textColor }}>
                    ⚠️ {selectedProblemToRespond.title}
                  </Text>
                  <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: subTextColor }}>
                    👨‍🌾 Farmer: {selectedProblemToRespond.reportedBy?.name || 'Farmer'} · 📞 {selectedProblemToRespond.reportedBy?.mobile || 'N/A'}
                    {selectedProblemToRespond.reportedBy?.sprayTankSizeL ? ` · 🛢️ Tank: ${selectedProblemToRespond.reportedBy.sprayTankSizeL}L` : ''}
                  </Text>
                  {selectedProblemToRespond.cropCycle ? (
                    <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: subTextColor }}>
                      🌾 Crop: {selectedProblemToRespond.cropCycle.cropName}
                      {selectedProblemToRespond.cropCycle.variety ? ` (${selectedProblemToRespond.cropCycle.variety})` : ''}
                      {selectedProblemToRespond.cropCycle.stage ? ` · Stage: ${selectedProblemToRespond.cropCycle.stage}` : ''}
                      {selectedProblemToRespond.cropCycle.plot?.name ? ` · Plot: ${selectedProblemToRespond.cropCycle.plot.name}` : ''}
                    </Text>
                  ) : null}
                  {selectedProblemToRespond.cropCycle?.sowingDate ? (
                    <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: subTextColor }}>
                      🌱 Sown: {new Date(selectedProblemToRespond.cropCycle.sowingDate).toLocaleDateString('en-IN')}
                    </Text>
                  ) : null}
                </View>

                {/* Problem Description */}
                {selectedProblemToRespond.description ? (
                  <View style={{ padding: 10, borderRadius: RADIUS.sm, backgroundColor: isLight ? '#fff1f2' : 'rgba(244,63,94,0.08)', borderWidth: 1, borderColor: isLight ? '#fecdd3' : 'rgba(244,63,94,0.25)', gap: 3 }}>
                    <Text style={[styles.proGridLabel, { color: isLight ? '#be123c' : '#fda4af' }]}>Farmer Problem Description:</Text>
                    <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: textColor, lineHeight: 17 }}>
                      {selectedProblemToRespond.description}
                    </Text>
                  </View>
                ) : null}

                {/* Farmer Crop Photos / Video / Voice Message */}
                {(() => {
                  const allAttachments = (selectedProblemToRespond.photos || []).filter(
                    (p: { caption?: string | null }) => p.caption !== 'ADVISOR_SOLUTION_AUDIO',
                  );
                  const isVideoItem = (p: { photoUrl: string; caption?: string | null }) =>
                    p.caption === 'Crop Video' ||
                    /\.(mp4|mov|m4v|3gp|mkv)(\?|$)/i.test(p.photoUrl || '');
                  const isAudioItem = (p: { photoUrl: string; caption?: string | null }) =>
                    !isVideoItem(p) &&
                    (p.caption === 'Farmer Voice Note' ||
                      /\.(mp3|m4a|wav|ogg|aac|opus|webm)(\?|$)/i.test(p.photoUrl || ''));
                  const voiceItems = allAttachments.filter(isAudioItem);
                  const photoVideoItems = allAttachments.filter((p) => !isAudioItem(p));
                  const firstPhotoItem = photoVideoItems.find((p) => !isVideoItem(p));

                  return (
                    <View style={{ gap: 8 }}>
                      {photoVideoItems.length > 0 ? (
                        <View style={{ gap: 6 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                            <Text style={[styles.proGridLabel, { color: subTextColor }]}>
                              📷 Farmer Uploaded Media ({photoVideoItems.length}):
                            </Text>
                            {firstPhotoItem ? (
                              <TouchableOpacity
                                style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#0284c7', paddingHorizontal: 9, paddingVertical: 4, borderRadius: RADIUS.sm }}
                                onPress={() => {
                                  const firstUrl = resolveMediaUrl(firstPhotoItem.photoUrl);
                                  if (firstUrl) setViewingProblemPhoto(firstUrl);
                                }}
                              >
                                <Ionicons name="expand" size={12} color="#ffffff" />
                                <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#ffffff' }}>Show Photo</Text>
                              </TouchableOpacity>
                            ) : null}
                          </View>
                          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                            {photoVideoItems.map((p: { id?: string; photoUrl: string; caption?: string | null }, idx: number) => {
                              const fullUrl = resolveMediaUrl(p.photoUrl);
                              if (!fullUrl) return null;
                              const isVid = isVideoItem(p);
                              return (
                                <TouchableOpacity
                                  key={p.id || idx}
                                  activeOpacity={0.85}
                                  onPress={() => (isVid ? Linking.openURL(fullUrl) : setViewingProblemPhoto(fullUrl))}
                                  style={{ position: 'relative', borderRadius: 8, overflow: 'hidden', borderWidth: 1, borderColor: isLight ? '#cbd5e1' : '#334155' }}
                                >
                                  {isVid ? (
                                    <View style={{ width: 88, height: 88, backgroundColor: '#0f172a', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                                      <Ionicons name="play-circle" size={32} color="#38bdf8" />
                                      <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: '#e2e8f0' }}>Play Video</Text>
                                    </View>
                                  ) : (
                                    <Image source={{ uri: fullUrl }} style={{ width: 88, height: 88 }} />
                                  )}
                                  <View style={{ position: 'absolute', bottom: 3, right: 3, backgroundColor: 'rgba(0,0,0,0.65)', borderRadius: 6, padding: 2 }}>
                                    <Ionicons name={isVid ? 'open-outline' : 'expand'} size={11} color="#ffffff" />
                                  </View>
                                  {p.caption ? (
                                    <View style={{ position: 'absolute', top: 3, left: 3, backgroundColor: 'rgba(0,0,0,0.65)', borderRadius: 4, paddingHorizontal: 4, paddingVertical: 1 }}>
                                      <Text style={{ fontSize: 9, fontFamily: FONT.bold, color: '#ffffff' }}>{p.caption}</Text>
                                    </View>
                                  ) : null}
                                </TouchableOpacity>
                              );
                            })}
                          </ScrollView>
                        </View>
                      ) : voiceItems.length === 0 ? (
                        <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: subTextColor }}>No photos attached by farmer.</Text>
                      ) : null}

                      {voiceItems.map((v: { id?: string; photoUrl: string }, idx: number) => {
                        const voiceUrl = resolveMediaUrl(v.photoUrl);
                        if (!voiceUrl) return null;
                        return (
                          <View key={v.id || `voice_${idx}`} style={{ gap: 4 }}>
                            <Text style={[styles.proGridLabel, { color: subTextColor }]}>🎙️ Farmer Voice Message (Play In-App):</Text>
                            <CropRemarksSection
                              readOnly={true}
                              audioOnly={true}
                              maxAudioSeconds={120}
                              headingLabel="Farmer Voice Recording"
                              remarksText=""
                              audioUri={voiceUrl}
                              cropName={selectedProblemToRespond.cropCycle?.cropName || 'Crop'}
                              farmerName={selectedProblemToRespond.reportedBy?.name || 'Farmer'}
                            />
                          </View>
                        );
                      })}
                    </View>
                  );
                })()}

                {selectedProblemToRespond.status !== 'REPORTED' && selectedProblemToRespond.status !== 'UNDER_REVIEW' ? (
                  <>
                    <View style={{ gap: 4, backgroundColor: isLight ? '#f0fdf4' : 'rgba(16,185,129,0.1)', padding: 10, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: isLight ? '#bbf7d0' : 'rgba(16,185,129,0.3)' }}>
                      <Text style={[styles.proGridLabel, { color: isLight ? '#15803d' : '#34d399' }]}>
                        Advisor Solution / Advice:
                      </Text>
                      <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: textColor, lineHeight: 17 }}>
                        {selectedProblemToRespond.advisorResponse || 'No advice recorded.'}
                      </Text>
                    </View>
                    {selectedProblemToRespond.recommendedProduct ? (
                      <View style={{ gap: 4, backgroundColor: isLight ? '#f8fafc' : '#0a1a12', padding: 10, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: isLight ? '#e2e8f0' : 'rgba(0,255,135,0.2)' }}>
                        <Text style={[styles.proGridLabel, { color: subTextColor }]}>Recommended Product / Spray:</Text>
                        <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: textColor }}>
                          {selectedProblemToRespond.recommendedProduct}
                        </Text>
                      </View>
                    ) : null}
                    {(() => {
                      const doctorAudio = (selectedProblemToRespond.photos || []).find(
                        (p: any) => p.caption === 'ADVISOR_SOLUTION_AUDIO',
                      );
                      return doctorAudio ? (
                        <CropRemarksSection
                          readOnly={true}
                          audioOnly={true}
                          maxAudioSeconds={120}
                          headingLabel={t('doctorVoiceSolution', 'Doctor Voice Solution')}
                          remarksText=""
                          audioUri={doctorAudio.photoUrl}
                          cropName={selectedProblemToRespond.cropCycle?.cropName || 'Crop'}
                          farmerName={selectedProblemToRespond.reportedBy?.name || 'Farmer'}
                        />
                      ) : null;
                    })()}
                    <TouchableOpacity
                      style={[styles.acceptCropBtn, { height: 38, justifyContent: 'center', marginTop: 4 }]}
                      onPress={() => setSelectedProblemToRespond(null)}
                    >
                      <Text style={styles.acceptCropBtnText}>Close</Text>
                    </TouchableOpacity>
                  </>
                ) : problemModalMode === 'REVIEW' ? (
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                    <TouchableOpacity
                      style={[styles.rejectCropBtn, { flex: 1, height: 38 }]}
                      onPress={() => setSelectedProblemToRespond(null)}
                    >
                      <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#dc2626' }}>Close</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.acceptCropBtn, { flex: 2, height: 38, justifyContent: 'center', backgroundColor: '#e11d48' }]}
                      onPress={() => setProblemModalMode('RESPOND')}
                    >
                      <Ionicons name="medical" size={15} color="#ffffff" />
                      <Text style={styles.acceptCropBtnText}>Proceed to Prescribe →</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <>
                    <View style={{ gap: 4 }}>
                      <Text style={[styles.proGridLabel, { color: subTextColor }]}>Advisor Solution / Advice:</Text>
                      <TextInput
                        style={{
                          borderWidth: 1,
                          borderColor: isLight ? '#cbd5e1' : 'rgba(0, 255, 135, 0.25)',
                          borderRadius: RADIUS.sm,
                          padding: 8,
                          fontSize: 12,
                          minHeight: 60,
                          backgroundColor: isLight ? '#f8fafc' : '#0a1a12',
                          color: textColor,
                        }}
                        multiline
                        placeholder="Enter your expert advice..."
                        placeholderTextColor={subTextColor}
                        value={problemResponseText}
                        onChangeText={setProblemResponseText}
                      />
                    </View>

                    <View style={{ gap: 6 }}>
                      <Text style={[styles.proGridLabel, { color: subTextColor }]}>Recommended Dose Items (Optional):</Text>
                      <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={() => setShowSosItemPicker((v) => !v)}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          paddingHorizontal: 10,
                          paddingVertical: 9,
                          borderRadius: RADIUS.md,
                          backgroundColor: isLight ? '#f0fdf4' : 'rgba(16, 185, 129, 0.12)',
                          borderWidth: 1,
                          borderColor: isLight ? '#86efac' : 'rgba(16, 185, 129, 0.35)',
                        }}
                      >
                        <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: isLight ? '#15803d' : '#34d399' }}>
                          🧪 Select Dose Items ({selectedSosDoseItems.length} selected)
                        </Text>
                        <Ionicons name={showSosItemPicker ? 'chevron-up' : 'chevron-down'} size={16} color={isLight ? '#15803d' : '#34d399'} />
                      </TouchableOpacity>

                      {showSosItemPicker ? (
                        <View style={{ borderWidth: 1, borderColor: isLight ? '#cbd5e1' : 'rgba(148,163,184,0.28)', borderRadius: RADIUS.md, padding: 8, gap: 6, backgroundColor: isLight ? '#f8fafc' : '#0a1a12', maxHeight: 220 }}>
                          <TextInput
                            style={{
                              height: 36,
                              borderWidth: 1,
                              borderColor: isLight ? '#cbd5e1' : 'rgba(148,163,184,0.3)',
                              borderRadius: RADIUS.sm,
                              paddingHorizontal: 10,
                              fontSize: 12,
                              backgroundColor: isLight ? '#ffffff' : '#0f172a',
                              color: textColor,
                            }}
                            placeholder="Search items (e.g. NPK, Sulphur)..."
                            placeholderTextColor={subTextColor}
                            value={sosItemSearchQuery}
                            onChangeText={setSosItemSearchQuery}
                          />
                          <ScrollView nestedScrollEnabled style={{ maxHeight: 140 }} contentContainerStyle={{ gap: 4 }}>
                            {(sosDoseTemplates ?? [])
                              .filter((tpl) => !sosItemSearchQuery.trim() || tpl.item.toLowerCase().includes(sosItemSearchQuery.trim().toLowerCase()))
                              .map((tpl) => {
                                const checked = selectedSosDoseItems.some((s) => s.id === tpl.id);
                                return (
                                  <TouchableOpacity
                                    key={tpl.id}
                                    activeOpacity={0.8}
                                    onPress={() => {
                                      setSelectedSosDoseItems((prev) =>
                                        prev.some((s) => s.id === tpl.id)
                                          ? prev.filter((s) => s.id !== tpl.id)
                                          : [...prev, { id: tpl.id, item: tpl.item, qty: '1', unit: 'ml/L' }],
                                      );
                                    }}
                                    style={{
                                      flexDirection: 'row',
                                      alignItems: 'center',
                                      gap: 8,
                                      paddingVertical: 6,
                                      paddingHorizontal: 8,
                                      borderRadius: 6,
                                      backgroundColor: checked ? (isLight ? '#dcfce7' : 'rgba(22, 163, 74, 0.22)') : (isLight ? '#ffffff' : '#0f172a'),
                                      borderWidth: 1,
                                      borderColor: checked ? '#16a34a' : (isLight ? '#e2e8f0' : 'rgba(148,163,184,0.2)'),
                                    }}
                                  >
                                    <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={17} color={checked ? '#16a34a' : subTextColor} />
                                    <Text style={{ flex: 1, fontSize: 12, fontFamily: checked ? FONT.bold : FONT.medium, color: textColor }} numberOfLines={1}>
                                      {tpl.item}
                                    </Text>
                                  </TouchableOpacity>
                                );
                              })}
                            {(sosDoseTemplates ?? []).length === 0 ? (
                              <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: subTextColor, textAlign: 'center', paddingVertical: 8 }}>
                                No dose items yet. Tap + Add Dose Item below.
                              </Text>
                            ) : null}
                          </ScrollView>
                          <TouchableOpacity
                            activeOpacity={0.85}
                            onPress={() => setIsSosQuickAddDoseOpen(true)}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 5,
                              paddingVertical: 8,
                              borderRadius: RADIUS.sm,
                              backgroundColor: isLight ? '#eff6ff' : 'rgba(59, 130, 246, 0.16)',
                              borderWidth: 1,
                              borderColor: isLight ? '#bfdbfe' : 'rgba(96, 165, 250, 0.35)',
                              marginTop: 2,
                            }}
                          >
                            <Ionicons name="add-circle" size={15} color={isLight ? '#1d4ed8' : '#60a5fa'} />
                            <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: isLight ? '#1d4ed8' : '#60a5fa' }}>
                              + Add Dose Item
                            </Text>
                          </TouchableOpacity>
                        </View>
                      ) : null}

                      {selectedSosDoseItems.length > 0 ? (
                        <View style={{ gap: 5, borderWidth: 1, borderColor: isLight ? '#e2e8f0' : 'rgba(148,163,184,0.25)', borderRadius: RADIUS.md, padding: 8, backgroundColor: isLight ? '#ffffff' : '#0a1a12' }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                            <Text style={{ fontSize: 10.5, fontFamily: FONT.extraBold, color: subTextColor }}>Selected Item</Text>
                            <Text style={{ fontSize: 10.5, fontFamily: FONT.extraBold, color: subTextColor }}>Qty · Tap Unit</Text>
                          </View>
                          {selectedSosDoseItems.map((row) => (
                            <View key={row.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <Text style={{ flex: 1, fontSize: 12, fontFamily: FONT.bold, color: textColor }} numberOfLines={1}>
                                {row.item}
                              </Text>
                              <TextInput
                                style={{
                                  width: 54,
                                  height: 32,
                                  borderWidth: 1,
                                  borderColor: isLight ? '#cbd5e1' : 'rgba(148,163,184,0.35)',
                                  borderRadius: 6,
                                  textAlign: 'center',
                                  fontSize: 12,
                                  fontFamily: FONT.bold,
                                  color: textColor,
                                  backgroundColor: isLight ? '#f8fafc' : '#0f172a',
                                }}
                                keyboardType="numeric"
                                value={row.qty}
                                onChangeText={(v) => setSelectedSosDoseItems((prev) => prev.map((p) => (p.id === row.id ? { ...p, qty: v } : p)))}
                                placeholder="1"
                                placeholderTextColor={subTextColor}
                              />
                              <TouchableOpacity
                                onPress={() => {
                                  setSelectedSosDoseItems((prev) =>
                                    prev.map((p) => {
                                      if (p.id !== row.id) return p;
                                      const idx = SOS_DOSE_UNITS.indexOf(p.unit);
                                      const nextUnit = SOS_DOSE_UNITS[(idx + 1) % SOS_DOSE_UNITS.length];
                                      return { ...p, unit: nextUnit };
                                    }),
                                  );
                                }}
                                style={{ minWidth: 62, height: 32, borderRadius: 6, backgroundColor: isLight ? '#eff6ff' : 'rgba(59,130,246,0.2)', borderWidth: 1, borderColor: isLight ? '#93c5fd' : 'rgba(96,165,250,0.4)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}
                              >
                                <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: isLight ? '#1d4ed8' : '#93c5fd' }}>{row.unit}</Text>
                              </TouchableOpacity>
                              <TouchableOpacity onPress={() => setSelectedSosDoseItems((prev) => prev.filter((s) => s.id !== row.id))}>
                                <Ionicons name="close-circle" size={18} color="#ef4444" />
                              </TouchableOpacity>
                            </View>
                          ))}
                        </View>
                      ) : null}
                    </View>

                    {/* 2-Minute Doctor Voice Solution below Recommended Text Box */}
                    <View style={{ gap: 4 }}>
                      <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: subTextColor }}>
                        {t('doctorVoiceSolutionHint', 'Record voice explanation so farmer can listen easily')}
                      </Text>
                      <CropRemarksSection
                        audioOnly={true}
                        maxAudioSeconds={120}
                        headingLabel={t('doctorVoiceSolution', 'Doctor Voice Solution (2 Min)')}
                        remarksText=""
                        audioUri={problemAudioUri}
                        onChangeAudioUri={setProblemAudioUri}
                        cropName={selectedProblemToRespond.cropCycle?.cropName || 'Crop'}
                        farmerName={selectedProblemToRespond.reportedBy?.name || 'Farmer'}
                      />
                    </View>

                    <View style={{ gap: 6 }}>
                      <Text style={[styles.proGridLabel, { color: subTextColor }]}>
                        Recommended Dose Date (Added to Farmer Schedule):
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                        {[
                          { label: 'Today', offset: 0 },
                          { label: 'Tomorrow', offset: 1 },
                          { label: '+3 Days', offset: 3 },
                        ].map((opt) => {
                          const targetStr = new Date(Date.now() + opt.offset * 86400000).toISOString().slice(0, 10);
                          const active = problemFollowUpDate === targetStr;
                          return (
                            <TouchableOpacity
                              key={opt.label}
                              activeOpacity={0.8}
                              onPress={() => setProblemFollowUpDate(targetStr)}
                              style={{
                                paddingHorizontal: 10,
                                paddingVertical: 5,
                                borderRadius: RADIUS.pill,
                                borderWidth: 1,
                                borderColor: active ? '#16a34a' : (isLight ? '#cbd5e1' : 'rgba(0,255,135,0.25)'),
                                backgroundColor: active ? '#16a34a' : (isLight ? '#f8fafc' : '#0a1a12'),
                              }}
                            >
                              <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: active ? '#ffffff' : textColor }}>
                                {opt.label}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                      <DatePickerField
                        value={problemFollowUpDate}
                        onChange={setProblemFollowUpDate}
                        title="Select Recommended Dose Date"
                        backgroundColor={isLight ? '#f8fafc' : '#0a1a12'}
                        borderColor={isLight ? '#cbd5e1' : 'rgba(0, 255, 135, 0.25)'}
                        textColor={textColor}
                      />
                    </View>

                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                      <TouchableOpacity
                        style={[styles.rejectCropBtn, { flex: 1, height: 38 }]}
                        onPress={() => setProblemModalMode('REVIEW')}
                      >
                        <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#475569' }}>← Back to Review</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[styles.acceptCropBtn, { flex: 2, height: 38, justifyContent: 'center' }]}
                        disabled={respondProblem.isPending || isUploadingProblemAudio}
                        onPress={async () => {
                          if (!problemResponseText.trim() && !problemAudioUri) return;
                          try {
                            let uploadedAudioUrl: string | undefined;
                            if (problemAudioUri) {
                              setIsUploadingProblemAudio(true);
                              uploadedAudioUrl = await uploadSingleCropMedia(problemAudioUri, {
                                cropId: selectedProblemToRespond.cropCycleId || undefined,
                                mediaType: 'AUDIO',
                                filenamePrefix: 'doctor_solution_voice',
                                sourceType: 'LIVE',
                              });
                            }
                            const parsedFollowUp = problemFollowUpDate.trim() ? new Date(problemFollowUpDate.trim()) : null;
                            const followUpIso =
                              parsedFollowUp && !Number.isNaN(parsedFollowUp.getTime())
                                ? parsedFollowUp.toISOString()
                                : undefined;
                            const formattedSosDoseItems = selectedSosDoseItems
                              .filter((x) => x.item.trim())
                              .map((x) => `${x.item.trim()} (${(x.qty || '1').trim()} ${x.unit})`)
                              .join(', ');
                            await respondProblem.mutateAsync({
                              id: selectedProblemToRespond.id,
                              payload: {
                                advisorResponse: problemResponseText.trim() || 'Voice solution recorded by Crop Doctor (listen to audio note).',
                                recommendedProduct: formattedSosDoseItems || problemProductText.trim() || undefined,
                                advisorAudioUrl: uploadedAudioUrl,
                                followUpDate: followUpIso,
                                status: 'ADVISOR_RESPONDED',
                              },
                            });
                            setSelectedProblemToRespond(null);
                            setProblemResponseText('');
                            setProblemProductText('');
                            setSelectedSosDoseItems([]);
                            setShowSosItemPicker(false);
                            setSosItemSearchQuery('');
                            setProblemAudioUri(null);
                            setProblemFollowUpDate(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
                          } catch (err: any) {
                            const msg = err?.response?.data?.message || err?.message || 'Could not submit solution.';
                            Platform.OS === 'web' ? showAppToast(msg, 'error') : showAlert('Submit Failed', msg);
                          } finally {
                            setIsUploadingProblemAudio(false);
                          }
                        }}
                      >
                        {respondProblem.isPending || isUploadingProblemAudio ? (
                          <ActivityIndicator color="#ffffff" size="small" />
                        ) : (
                          <Text style={styles.acceptCropBtnText}>Submit Solution</Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  </>
                )}
              </ScrollView>
            ) : null}
          </View>
      {/* FULLSCREEN ZOOMABLE CROP PROBLEM PHOTO OVERLAY (kept inside Modal to avoid nested Modal issues) */}
      <ZoomablePhotoModal
        inlineOverlay={true}
        visible={!!viewingProblemPhoto}
        uri={viewingProblemPhoto}
        title="SOS Problem Photo Inspection"
        onClose={() => setViewingProblemPhoto(null)}
      />
        </View>
      </Modal>
      <QuickAddDoseItemModal
        visible={isSosQuickAddDoseOpen}
        themeColor={RoleThemes.FARM_ADVISOR.primary}
        onClose={() => setIsSosQuickAddDoseOpen(false)}
        onCreated={(created) => {
          const itemKey = `new_${created.item}`;
          setSelectedSosDoseItems((prev) =>
            prev.some((s) => s.item.toLowerCase() === created.item.toLowerCase())
              ? prev
              : [...prev, { id: itemKey, item: created.item, qty: '1', unit: 'ml/L' }],
          );
          setShowSosItemPicker(false);
        }}
      />
    </View>
  );
};

function CallRequestsPanel({
  requests,
  meta,
}: {
  requests: CallRequest[] | undefined;
  meta: { label: string; icon: keyof typeof Ionicons.glyphMap; color: string; bg: string; border: string };
}) {
  const { isLight, textColor, subTextColor, cardBg, cardBorder, innerBg } = useExecutiveTheme();
  const resolve = useResolveCallRequest();
  const [subTab, setSubTab] = useState<'PENDING' | 'HISTORY'>('PENDING');
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [comment, setComment] = useState('');

  const pending = (requests ?? []).filter((r) => r.status === 'PENDING');
  const history = (requests ?? []).filter((r) => r.status === 'RESOLVED');
  const active = subTab === 'PENDING' ? pending : history;

  const handleResolve = async (id: string) => {
    if (!comment.trim()) return;
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await resolve.mutateAsync({ id, comment: comment.trim() });
      setResolvingId(null);
      setComment('');
    } catch (err: any) {
      const message = err?.response?.data?.message ?? 'Could not resolve this request.';
      Platform.OS === 'web' ? showAppToast(message, 'info') : showAlert('Error', message);
    }
  };

  return (
    <View style={{ gap: 10 }}>
      {/* Category Header with Compact Mini Switch */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 2 }}>
        <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: textColor }}>
          📞 Call Requests
        </Text>

        <View style={{ flexDirection: 'row', backgroundColor: isLight ? '#f8fafc' : '#072414', borderRadius: RADIUS.pill, padding: 2, borderWidth: 1, borderColor: isLight ? '#cbd5e1' : 'rgba(0, 255, 135, 0.2)' }}>
          <TouchableOpacity
            style={[
              { paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.pill, flexDirection: 'row', alignItems: 'center', gap: 5 },
              subTab === 'PENDING' && { backgroundColor: meta.color },
            ]}
            onPress={() => setSubTab('PENDING')}
          >
            <Text style={[{ fontSize: 10, fontFamily: FONT.bold, color: subTextColor }, subTab === 'PENDING' && { color: '#ffffff' }]}>
              Pending
            </Text>
            <View style={[{ minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: isLight ? '#e2e8f0' : 'rgba(255,255,255,0.1)' }, subTab === 'PENDING' && { backgroundColor: 'rgba(255,255,255,0.25)' }]}>
              <Text style={[{ fontSize: 11, fontFamily: FONT.extraBold, color: isLight ? '#475569' : '#cbd5e1' }, subTab === 'PENDING' && { color: '#ffffff' }]}>
                {pending.length}
              </Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              { paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.pill, flexDirection: 'row', alignItems: 'center', gap: 5 },
              subTab === 'HISTORY' && { backgroundColor: meta.color },
            ]}
            onPress={() => setSubTab('HISTORY')}
          >
            <Text style={[{ fontSize: 10, fontFamily: FONT.bold, color: subTextColor }, subTab === 'HISTORY' && { color: '#ffffff' }]}>
              History
            </Text>
            <View style={[{ minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: isLight ? '#e2e8f0' : 'rgba(255,255,255,0.1)' }, subTab === 'HISTORY' && { backgroundColor: 'rgba(255,255,255,0.25)' }]}>
              <Text style={[{ fontSize: 11, fontFamily: FONT.extraBold, color: isLight ? '#475569' : '#cbd5e1' }, subTab === 'HISTORY' && { color: '#ffffff' }]}>
                {history.length}
              </Text>
            </View>
          </TouchableOpacity>
        </View>
      </View>

      {active.length === 0 ? (
        <Text style={[styles.emptyText, { color: subTextColor }]}>{subTab === 'PENDING' ? 'No pending call requests.' : 'No resolved requests yet.'}</Text>
      ) : (
        <ScrollView style={{ maxHeight: 320 }} nestedScrollEnabled showsVerticalScrollIndicator={false}>
          <View style={{ gap: 8 }}>
            {active.map((req) => {
              const isExpanded = resolvingId === req.id;
              const mobile = req.farmer?.mobile;
              const kingId = req.farmer?.kingId;

              if (req.status === 'RESOLVED') {
                const summaryText = req.resolvedComment?.trim();
                const isGeneric = !summaryText || summaryText.toLowerCase() === 'call completed' || summaryText.toLowerCase() === 'call completed and resolved.' || summaryText.toLowerCase() === 'done';

                return (
                  <View
                    key={req.id}
                    style={{
                      backgroundColor: isLight ? '#f8fafc' : innerBg,
                      paddingHorizontal: 10,
                      paddingVertical: 8,
                      borderRadius: RADIUS.sm,
                      borderWidth: 1,
                      borderColor: isLight ? '#e2e8f0' : cardBorder,
                      gap: 4,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', flex: 1 }}>
                        <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: textColor }} numberOfLines={1}>
                          👨‍🌾 {req.farmer?.name ?? 'Farmer'}
                        </Text>
                        {kingId ? (
                          <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: isLight ? '#1d4ed8' : '#38bdf8' }}>
                            🔑 {kingId}
                          </Text>
                        ) : null}
                        {mobile ? (
                          <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: subTextColor }}>
                            · 📞 {mobile}
                          </Text>
                        ) : null}
                      </View>

                      <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: subTextColor }}>
                        {new Date(req.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                      </Text>
                    </View>

                    {/* Call Summary Box */}
                    {!isGeneric && summaryText ? (
                      <View style={{ backgroundColor: isLight ? '#f0fdf4' : 'rgba(0, 255, 135, 0.08)', padding: 6, borderRadius: RADIUS.xs, borderWidth: 1, borderColor: isLight ? '#bbf7d0' : 'rgba(0, 255, 135, 0.25)', marginTop: 2 }}>
                        <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: isLight ? '#15803d' : '#00ff87', marginBottom: 1 }}>
                          📋 Call Summary:
                        </Text>
                        <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: isLight ? '#166534' : '#dcfce7', lineHeight: 15 }}>
                          {summaryText}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                );
              }

              return (
                <View key={req.id} style={[styles.reviewCard, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#e2e8f0' : cardBorder }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <Text style={[styles.reviewCropTitle, { color: textColor }]} numberOfLines={1}>
                          📞 {req.farmer?.name ?? 'Farmer Call Request'}
                        </Text>
                        {kingId ? (
                          <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: isLight ? '#1d4ed8' : '#38bdf8' }}>
                            🔑 {kingId}
                          </Text>
                        ) : null}
                      </View>
                      {mobile ? (
                        <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: subTextColor }}>
                          📱 {mobile}
                        </Text>
                      ) : null}
                    </View>

                    <Text style={{ fontSize: 10, fontFamily: FONT.medium, color: subTextColor }}>
                      {new Date(req.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                    </Text>
                  </View>

                  <View style={{ gap: 6, marginTop: 8 }}>
                    <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'flex-end' }}>
                      {mobile ? (
                        <TouchableOpacity
                          style={[styles.proCallChip, { height: 32, paddingHorizontal: 12 }]}
                          activeOpacity={0.85}
                          onPress={() => {
                            if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                            Linking.openURL(`tel:${mobile}`);
                          }}
                        >
                          <Ionicons name="call" size={13} color="#ffffff" />
                          <Text style={styles.proCallChipText}>Call Now</Text>
                        </TouchableOpacity>
                      ) : null}

                      <TouchableOpacity
                        style={[styles.acceptCropBtn, { backgroundColor: isExpanded ? (isLight ? '#64748b' : '#475569') : (isLight ? '#2563eb' : '#1d4ed8'), height: 32, paddingHorizontal: 12 }]}
                        activeOpacity={0.85}
                        onPress={() => {
                          if (isExpanded) {
                            setResolvingId(null);
                            setComment('');
                          } else {
                            setResolvingId(req.id);
                            setComment('');
                          }
                        }}
                      >
                        <Ionicons name={isExpanded ? 'close-circle' : 'checkmark-done-circle'} size={14} color="#ffffff" />
                        <Text style={styles.acceptCropBtnText}>{isExpanded ? 'Cancel' : 'Resolve Call'}</Text>
                      </TouchableOpacity>
                    </View>

                    {isExpanded ? (
                      <View style={{ gap: 6, marginTop: 4, backgroundColor: isLight ? '#f8fafc' : innerBg, padding: 8, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: isLight ? '#e2e8f0' : cardBorder }}>
                        <TextInput
                          style={{ borderWidth: 1, borderColor: isLight ? '#cbd5e1' : 'rgba(0, 255, 135, 0.25)', borderRadius: RADIUS.xs, padding: 6, fontSize: 11.5, backgroundColor: isLight ? '#ffffff' : '#0a1a12', color: textColor, minHeight: 48 }}
                          placeholder="Enter call notes / summary..."
                          placeholderTextColor={subTextColor}
                          value={comment}
                          onChangeText={setComment}
                          multiline
                        />
                        <TouchableOpacity
                          style={[styles.acceptCropBtn, { height: 32, backgroundColor: '#16a34a', justifyContent: 'center' }]}
                          disabled={resolve.isPending || !comment.trim()}
                          onPress={() => handleResolve(req.id)}
                        >
                          {resolve.isPending ? (
                            <ActivityIndicator color="#ffffff" size="small" />
                          ) : (
                            <Text style={styles.acceptCropBtnText}>Submit Notes & Resolve</Text>
                          )}
                        </TouchableOpacity>
                      </View>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

function ScheduleList({
  items,
  meta,
  emptyText,
  isDelayed = false,
}: {
  items: CropActivitySchedule[] | undefined;
  meta: { label: string; icon: keyof typeof Ionicons.glyphMap; color: string; bg: string; border: string };
  emptyText: string;
  isDelayed?: boolean;
}) {
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(new Set());
  const visibleItems = (items ?? []).filter((item) => !hiddenIds.has(item.id));

  if (visibleItems.length === 0) {
    return <Text style={styles.emptyText}>{emptyText}</Text>;
  }
  return (
    <View style={{ gap: 8 }}>
      {visibleItems.map((item) => (
        <ScheduleTaskRow
          key={item.id}
          item={item}
          meta={meta}
          isDelayed={isDelayed}
          onHide={() => setHiddenIds((prev) => new Set(prev).add(item.id))}
        />
      ))}
    </View>
  );
}

function ScheduleTaskRow({
  item,
  meta,
  isDelayed,
  onHide,
}: {
  item: CropActivitySchedule;
  meta: { label: string; icon: keyof typeof Ionicons.glyphMap; color: string; bg: string; border: string };
  isDelayed: boolean;
  onHide: () => void;
}) {
  const { isLight, textColor, subTextColor } = useExecutiveTheme();
  const remind = useRemindSchedule();
  const updateSchedule = useUpdateSchedule();
  const [sent, setSent] = useState(false);

  const handleRemind = async () => {
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await remind.mutateAsync(item.id);
      setSent(true);
      setTimeout(onHide, 900);
    } catch (err: any) {
      const message = err?.response?.data?.message ?? 'Could not send reminder.';
      Platform.OS === 'web' ? showAppToast(message, 'info') : showAlert('Error', message);
    }
  };

  const handleIgnore = async () => {
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onHide();
    try {
      await updateSchedule.mutateAsync({
        id: item.id,
        payload: { status: 'SKIPPED' },
      });
    } catch (err: any) {
      const message = err?.response?.data?.message ?? 'Could not ignore delayed entry.';
      Platform.OS === 'web' ? showAppToast(message, 'error') : showAlert('Error', message);
    }
  };

  const schedDay = new Date(item.scheduledDate);
  schedDay.setHours(0, 0, 0, 0);
  const todayDay = new Date();
  todayDay.setHours(0, 0, 0, 0);
  const daysDelayed = Math.floor((todayDay.getTime() - schedDay.getTime()) / (1000 * 60 * 60 * 24));
  const showRemindBtn = daysDelayed <= 3;

  return (
    <View style={[styles.taskRow, { backgroundColor: isLight ? '#f8fafc' : meta.bg, borderColor: isLight ? '#e2e8f0' : meta.border }]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={styles.taskRowTop}>
          <Text style={[styles.taskFarmer, { color: textColor }]} numberOfLines={1}>
            👨‍🌾 {item.cropCycle?.plot?.farm?.owner?.name ?? 'Farmer'}
          </Text>
          <Text style={[styles.taskDate, { color: meta.color }]}>
            {new Date(item.scheduledDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
          </Text>
        </View>
        <Text style={[styles.taskTitle, { color: isLight ? '#1e293b' : '#e2e8f0' }]}>{item.title}</Text>
        <Text style={[styles.taskPlot, { color: subTextColor }]} numberOfLines={1}>
          📍 {item.cropCycle?.plot?.name} · 🌾 {item.cropCycle?.cropName}
        </Text>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 }}>
        {showRemindBtn ? (
          <TouchableOpacity
            style={[styles.remindBtn, { borderColor: meta.color }, sent && styles.remindBtnSent]}
            activeOpacity={0.8}
            disabled={remind.isPending || updateSchedule.isPending || sent}
            onPress={handleRemind}
          >
            {remind.isPending ? (
              <ActivityIndicator size="small" color={meta.color} />
            ) : sent ? (
              <>
                <Ionicons name="checkmark" size={12} color="#16a34a" />
                <Text style={[styles.remindBtnText, { color: '#16a34a' }]}>Sent</Text>
              </>
            ) : (
              <>
                <Ionicons name="notifications-outline" size={12} color={meta.color} />
                <Text style={[styles.remindBtnText, { color: meta.color }]}>Remind</Text>
              </>
            )}
          </TouchableOpacity>
        ) : null}

        {isDelayed ? (
          <TouchableOpacity
            style={[styles.remindBtn, { borderColor: '#64748b', backgroundColor: isLight ? '#f1f5f9' : 'rgba(100, 116, 139, 0.16)' }]}
            activeOpacity={0.8}
            disabled={updateSchedule.isPending}
            onPress={handleIgnore}
          >
            <Ionicons name="eye-off-outline" size={12} color="#64748b" />
            <Text style={[styles.remindBtnText, { color: '#64748b' }]}>Ignore</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

const TRIGGER_META: Record<FarmerWeatherAlert['triggers'][number], { label: (a: FarmerWeatherAlert) => string; icon: keyof typeof Ionicons.glyphMap; color: string }> = {
  RAIN: { label: () => 'Rain expected', icon: 'rainy', color: '#0284c7' },
  MIN_TEMP: { label: (a) => `Below min ${a.minTempC}°C`, icon: 'snow', color: '#2563eb' },
  MAX_TEMP: { label: (a) => `Above max ${a.maxTempC}°C`, icon: 'sunny', color: '#ea580c' },
  WIND: { label: () => 'High wind expected', icon: 'flag', color: '#ca8a04' },
};

function WeatherAlertsList({
  alerts,
  meta,
}: {
  alerts: FarmerWeatherAlert[] | undefined;
  meta: { label: string; icon: keyof typeof Ionicons.glyphMap; color: string; bg: string; border: string };
}) {
  const { isLight, textColor, subTextColor } = useExecutiveTheme();
  if (!alerts || alerts.length === 0) {
    return <Text style={[styles.emptyText, { color: subTextColor }]}>No farmers currently crossing their weather-alert limits.</Text>;
  }
  return (
    <View style={{ gap: 8 }}>
      {alerts.map((alert) => (
        <View key={alert.farmerId} style={[styles.weatherRow, { backgroundColor: isLight ? '#f0fdf4' : meta.bg, borderColor: isLight ? '#bbf7d0' : meta.border }]}>
          <View style={styles.weatherRowTop}>
            <Text style={[styles.taskFarmer, { color: textColor }]} numberOfLines={1}>👨‍🌾 {alert.farmerName}</Text>
            <View style={[styles.weatherTempPill, isLight && { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e2e8f0' }]}>
              <Ionicons name={alert.isRaining ? 'rainy' : 'thermometer-outline'} size={12} color={meta.color} />
              <Text style={[styles.weatherTempText, { color: meta.color }]}>{alert.currentTemperatureC}°C · {alert.condition}</Text>
            </View>
          </View>
          <Text style={[styles.taskPlot, { color: subTextColor }]} numberOfLines={1}>📍 {alert.locationLabel}</Text>
          <View style={styles.weatherChipRow}>
            {alert.triggers.map((trigger) => {
              const t = TRIGGER_META[trigger];
              return (
                <View key={trigger} style={[styles.weatherChip, { borderColor: t.color, backgroundColor: isLight ? '#ffffff' : 'rgba(255, 255, 255, 0.08)' }]}>
                  <Ionicons name={t.icon} size={11} color={t.color} />
                  <Text style={[styles.weatherChipText, { color: t.color }]}>{t.label(alert)}</Text>
                </View>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: SPACING.xxl },

  executiveHeroCard: {
    borderRadius: RADIUS.md,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderWidth: 1.2,
    borderColor: 'rgba(0, 255, 135, 0.30)',
    gap: 5,
    ...premiumShadow('#00ff87', 'xs'),
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 0,
  },
  heroMainTitle: {
    fontSize: 13,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
    letterSpacing: -0.2,
  },

  /* KPI Grid */
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    gap: 6,
  },
  kpiGridDesktop: {
    flexWrap: 'nowrap',
  },
  kpiCard: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#071f14',
    borderRadius: RADIUS.xs,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.22)',
    gap: 6,
  },
  kpiIconBox: {
    width: 26,
    height: 26,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  kpiContentCol: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  kpiValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  kpiTrendBadge: {
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: RADIUS.pill,
  },
  kpiTrendText: {
    fontSize: 11,
    fontFamily: FONT.bold,
  },
  kpiVal: {
    fontSize: 14,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
    letterSpacing: -0.3,
    lineHeight: 16,
  },
  kpiTitle: {
    fontSize: 10,
    fontFamily: FONT.bold,
    color: '#cbd5e1',
    marginTop: 0.5,
    lineHeight: 12,
  },
  kpiMeta: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    marginTop: 1,
    lineHeight: 10,
  },

  /* Quick Precision Tools Ribbon */
  quickToolsContainer: {
    backgroundColor: '#04160c',
    borderRadius: RADIUS.lg,
    padding: 12,
    borderWidth: 1.2,
    borderColor: 'rgba(0, 255, 135, 0.20)',
    gap: 10,
    ...premiumShadow('#00ff87', 'xs'),
  },
  quickToolsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  quickToolsTitle: {
    fontSize: 11,
    fontFamily: FONT.extraBold,
    color: '#00ff87',
    letterSpacing: 0.4,
  },
  quickToolsSub: {
    fontSize: 10.5,
    fontFamily: FONT.medium,
    color: '#64748b',
  },
  quickToolsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  quickToolsRowDesktop: {
    flexWrap: 'nowrap',
  },
  quickToolBtn: {
    flex: 1,
    minWidth: 150,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#071f14',
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.18)',
  },
  quickToolBtnCallActive: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderColor: '#ef4444',
  },
  quickToolIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickToolBtnTitle: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  quickToolBtnMeta: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#94a3b8',
  },

  sectionCard: {
    backgroundColor: '#04160c',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1.2,
    borderColor: 'rgba(0, 255, 135, 0.20)',
    ...premiumShadow('#00ff87', 'sm'),
  },
  tabRow: { gap: 6, paddingBottom: 10 },
  tabChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.18)',
    backgroundColor: '#072414',
  },
  tabChipText: { fontSize: 11.5, fontFamily: FONT.bold },
  tabChipCount: { minWidth: 16, height: 16, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  tabChipCountActive: { backgroundColor: 'rgba(255,255,255,0.25)' },
  tabChipCountText: { fontSize: 11, fontFamily: FONT.extraBold },
  tabBody: { borderTopWidth: 1, borderTopColor: 'rgba(255, 255, 255, 0.08)', paddingTop: 10 },

  emptyText: { fontSize: 12, fontFamily: FONT.medium, color: '#94a3b8', paddingVertical: 20, textAlign: 'center' },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: RADIUS.md,
    padding: 11,
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.18)',
    backgroundColor: '#072414',
  },
  taskRowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  taskFarmer: { flex: 1, fontSize: 12, fontFamily: FONT.bold, color: '#ffffff' },
  taskDate: { fontSize: 11, fontFamily: FONT.extraBold },
  taskTitle: { fontSize: 12.5, fontFamily: FONT.semiBold, color: '#e2e8f0', marginTop: 3 },
  taskPlot: { fontSize: 11, fontFamily: FONT.medium, color: '#94a3b8', marginTop: 2 },
  remindBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 9,
    paddingVertical: 6,
    minWidth: 66,
    justifyContent: 'center',
  },
  remindBtnSent: { borderColor: '#86efac', backgroundColor: '#f0fdf4' },
  remindBtnText: { fontSize: 10.5, fontFamily: FONT.bold },
  acceptCropBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#1d4ed8', paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADIUS.pill },
  acceptCropBtnText: { color: '#ffffff', fontSize: 11.5, fontFamily: FONT.bold },
  rejectCropBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fca5a5',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
  },
  callSubTabRow: { flexDirection: 'row', gap: 6 },
  callSubTabChip: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: RADIUS.pill, borderWidth: 1.5, borderColor: '#e2e8f0', backgroundColor: '#f8fafc' },
  callSubTabChipText: { fontSize: 11.5, fontFamily: FONT.bold, color: '#334155' },
  callListRow: { borderRadius: RADIUS.md, borderWidth: 1, backgroundColor: '#ffffff', paddingHorizontal: 10, paddingVertical: 7 },
  callListRowMain: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  callListDot: { width: 6, height: 6, borderRadius: 3, flex: 0 },
  callListName: { fontSize: 12.5, fontFamily: FONT.bold, color: '#0f172a' },
  callListMobile: { fontSize: 10.5, fontFamily: FONT.medium, color: '#94a3b8', marginTop: 1 },
  callListDate: { fontSize: 10, fontFamily: FONT.semiBold, color: '#94a3b8' },
  callListResolvedNote: { fontSize: 10.5, fontFamily: FONT.medium, color: '#16a34a', marginTop: 4, marginLeft: 14 },
  callCommentInput: {
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: RADIUS.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12.5,
    fontFamily: FONT.medium,
    color: '#0f172a',
    backgroundColor: '#ffffff',
    minHeight: 60,
    textAlignVertical: 'top',
  },
  callResolveBtn: { paddingVertical: 8, borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },

  weatherRow: { borderRadius: RADIUS.md, padding: 11, borderWidth: 1, gap: 4 },
  weatherRowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  weatherTempPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#ffffff', borderRadius: RADIUS.pill, paddingHorizontal: 8, paddingVertical: 3 },
  weatherTempText: { fontSize: 10.5, fontFamily: FONT.extraBold },
  weatherChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  weatherChip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: RADIUS.pill, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: '#ffffff' },
  weatherChipText: { fontSize: 10, fontFamily: FONT.bold },

  submissionNotificationBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#fef2f2',
    borderWidth: 1.5,
    borderColor: '#fca5a5',
    borderRadius: RADIUS.lg,
    padding: 12,
  },
  notificationBellBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#dc2626',
    alignItems: 'center',
    justifyContent: 'center',
  },
  notificationBannerTitle: {
    fontSize: 12.5,
    fontFamily: FONT.extraBold,
    color: '#991b1b',
  },
  notificationBannerSub: {
    fontSize: 10.5,
    fontFamily: FONT.medium,
    color: '#b91c1c',
    marginTop: 1,
  },
  notificationBannerActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: '#dc2626',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  notificationBannerActionText: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  submissionPulseTabChip: {
    borderColor: '#fca5a5',
    backgroundColor: '#fff1f2',
  },
  pendingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  pendingBadgeText: {
    fontSize: 11,
    fontFamily: FONT.extraBold,
    color: '#b45309',
    letterSpacing: 0.3,
  },
  submissionFarmerHighlight: {
    backgroundColor: '#04160c',
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.20)',
    borderRadius: RADIUS.md,
    padding: 7,
    gap: 2,
    marginTop: 3,
  },
  submissionFarmerText: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  submissionLocText: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#94a3b8',
  },
  reviewCard: {
    backgroundColor: '#04160c',
    borderRadius: RADIUS.lg,
    padding: 12,
    gap: 10,
    borderWidth: 1.2,
    borderColor: 'rgba(0, 255, 135, 0.20)',
    ...premiumShadow('#00ff87', 'sm'),
  },
  reviewCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  reviewCropTitle: {
    fontSize: 14.5,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
  reviewCropVariety: {
    fontSize: 13,
    fontFamily: FONT.semiBold,
    color: '#94a3b8',
  },
  reviewCropCategory: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: '#94a3b8',
  },
  landProfileBox: {
    backgroundColor: '#072414',
    borderRadius: RADIUS.md,
    padding: 10,
    gap: 6,
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.15)',
  },
  landProfileHeaderTitle: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
    color: '#00ff87',
  },
  landProfileGrid: {
    gap: 4,
  },
  landProfileItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  landProfileLabel: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#94a3b8',
    width: 130,
  },
  landProfileVal: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: '#ffffff',
    flex: 1,
  },
  reviewCardActionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  fullReviewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  fullReviewBtnText: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#1d4ed8',
  },
  reviewModalSection: {
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.md,
    padding: 12,
    gap: 8,
  },
  reviewModalSectionTitle: {
    fontSize: 13,
    fontFamily: FONT.extraBold,
    color: '#0f172a',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingBottom: 6,
  },
  reviewDetailGrid: {
    gap: 6,
  },
  reviewDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  reviewDetailLabel: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#475569',
  },
  reviewDetailVal: {
    fontSize: 12,
    fontFamily: FONT.medium,
    color: '#0f172a',
  },
  reviewDetailValBold: {
    fontSize: 12.5,
    fontFamily: FONT.extraBold,
    color: '#0f172a',
  },
  highlightedProfileRow: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: RADIUS.xs,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    marginVertical: 1,
  },
  reviewNotesText: {
    fontSize: 12,
    fontFamily: FONT.medium,
    color: '#334155',
    backgroundColor: '#f8fafc',
    padding: 8,
    borderRadius: RADIUS.xs,
    width: '100%',
    marginTop: 2,
  },
  modalHeaderDivider: {
    height: 1,
    backgroundColor: '#f1f5f9',
    marginVertical: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(2, 13, 6, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.md,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#04160c',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    maxHeight: '90%',
    borderWidth: 1.2,
    borderColor: 'rgba(0, 255, 135, 0.25)',
    ...premiumShadow('#00ff87', 'lg'),
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 15,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
  closeBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  proModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 13, 6, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.md,
  },
  proModalCard: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: '#04160c',
    borderRadius: RADIUS.xl,
    overflow: 'hidden',
    maxHeight: '88%',
    borderWidth: 1.2,
    borderColor: 'rgba(0, 255, 135, 0.25)',
    ...premiumShadow('#00ff87', 'lg'),
  },
  proModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  proModalTitle: {
    fontSize: 15,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
  proModalSubtitle: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    marginTop: 2,
  },
  proModalHeaderBanner: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  proModalHeaderTag: {
    fontSize: 11,
    fontFamily: FONT.extraBold,
    color: '#93c5fd',
    letterSpacing: 0.4,
    backgroundColor: 'rgba(255,255,255,0.15)',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: RADIUS.xs,
  },
  proModalHeaderCategory: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#ffffff',
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: RADIUS.xs,
  },
  proModalHeaderTitle: {
    fontSize: 13.5,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
  proModalCloseBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
  },
  proModalInput: {
    borderWidth: 1.5,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    fontFamily: FONT.medium,
  },
  proFarmerStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#072414',
    borderRadius: RADIUS.md,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.15)',
  },
  proFarmerName: {
    fontSize: 12,
    fontFamily: FONT.medium,
    color: '#ffffff',
  },
  proFarmerMeta: {
    fontSize: 10.5,
    fontFamily: FONT.medium,
    color: '#94a3b8',
  },
  proCallChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#16a34a',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  proCallChipText: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  proCardSection: {
    backgroundColor: '#072414',
    borderRadius: RADIUS.md,
    padding: 8,
    gap: 6,
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.15)',
  },
  proCardSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
    paddingBottom: 4,
  },
  proCardSectionTitle: {
    fontSize: 11,
    fontFamily: FONT.extraBold,
    color: '#00ff87',
  },
  proGridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  proGridBox: {
    width: '48%',
    backgroundColor: '#0b291a',
    borderRadius: RADIUS.sm,
    padding: 6,
    gap: 1,
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.15)',
  },
  proGridLabel: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#94a3b8',
    textTransform: 'uppercase',
  },
  proGridVal: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  proNotesCard: {
    backgroundColor: '#0b291a',
    borderRadius: RADIUS.sm,
    padding: 6,
    marginTop: 2,
    gap: 1,
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.15)',
  },
  proNotesContent: {
    fontSize: 10.5,
    fontFamily: FONT.medium,
    color: '#e2e8f0',
  },
  proHighlightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0b291a',
    borderRadius: RADIUS.sm,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.15)',
  },
  proHighlightLabel: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
    color: '#cbd5e1',
  },
  proHighlightValGreen: {
    fontSize: 11,
    fontFamily: FONT.extraBold,
    color: '#047857',
  },
  proHighlightValBlue: {
    fontSize: 11,
    fontFamily: FONT.extraBold,
    color: '#0284c7',
  },
  proHighlightValSlate: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#334155',
  },
  proRejectBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#fef2f2',
    borderWidth: 1.5,
    borderColor: '#fca5a5',
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
  },
  proRejectBtnText: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
    color: '#dc2626',
  },
  proAcceptBtn: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#16a34a',
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
  },
  proAcceptBtnText: {
    fontSize: 12,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
  subFilterRow: {
    flexDirection: 'row',
    backgroundColor: '#072414',
    borderRadius: RADIUS.md,
    padding: 3,
    gap: 3,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.18)',
  },
  subFilterChip: {
    flex: 1,
    flexDirection: 'row',
    paddingVertical: 7,
    paddingHorizontal: 2,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  subFilterChipActive: {
    backgroundColor: '#0d3820',
    borderWidth: 1,
    borderColor: '#00ff87',
    elevation: 2,
    shadowColor: '#00ff87',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  subFilterText: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
    color: '#94a3b8',
    textAlign: 'center',
  },
  subFilterTextActive: {
    color: '#1d4ed8',
    fontFamily: FONT.extraBold,
  },
  subFilterBadge: {
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  subFilterBadgeActive: {
    backgroundColor: '#1d4ed8',
  },
  subFilterBadgeInactive: {
    backgroundColor: '#e2e8f0',
  },
  subFilterBadgeText: {
    fontSize: 11,
    fontFamily: FONT.extraBold,
  },
  subFilterBadgeTextActive: {
    color: '#ffffff',
  },
  subFilterBadgeTextInactive: {
    color: '#475569',
  },
  performanceAuditStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    marginBottom: SPACING.sm,
  },
  perfLeftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  perfRatingText: {
    fontSize: 13,
    fontFamily: FONT.extraBold,
    color: '#fde047',
  },
  perfReviewsCount: {
    fontSize: 11,
    fontFamily: FONT.semiBold,
    color: '#dcfce7',
  },
  perfBadgeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.xs,
  },
  perfBadgeText: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  perfResponseTime: {
    fontSize: 11,
    fontFamily: FONT.semiBold,
    color: '#bbf7d0',
  },

  /* Requests & Audits Unified Table Styles */
  tableCard: {
    borderRadius: RADIUS.md,
    backgroundColor: '#04160c',
    borderWidth: 1.2,
    borderColor: 'rgba(0, 255, 135, 0.20)',
    overflow: 'hidden',
    padding: 12,
    gap: 10,
    ...premiumShadow('#00ff87', 'xs'),
  },
  requestsMainTabsRow: {
    flexDirection: 'row',
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
    paddingBottom: 10,
  },
  requestsMainTabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  requestsMainTabBtnActive: {
    backgroundColor: 'rgba(0, 255, 135, 0.12)',
    borderColor: 'rgba(0, 255, 135, 0.4)',
  },
  requestsMainTabText: {
    fontSize: 13,
    fontFamily: FONT.bold,
    color: '#94a3b8',
  },
  requestsMainTabTextActive: {
    color: '#ffffff',
  },
  requestsMainTabBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: RADIUS.pill,
  },
  requestsMainTabBadgeActive: {
    backgroundColor: '#00ff87',
  },
  requestsMainTabBadgeInactive: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  requestsMainTabBadgeText: {
    fontSize: 10,
    fontFamily: FONT.extraBold,
    color: '#94a3b8',
  },
  requestsMainTabBadgeTextActive: {
    color: '#04160c',
  },
  typeFilterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  typePill: {
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  typePillActive: {
    backgroundColor: 'rgba(0, 255, 135, 0.15)',
    borderColor: 'rgba(0, 255, 135, 0.35)',
  },
  typePillText: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#94a3b8',
  },
  typePillTextActive: {
    color: '#00ff87',
    fontFamily: FONT.bold,
  },
  tableHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#03140c',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 6,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0, 255, 135, 0.15)',
  },
  tableHeaderCell: {
    fontSize: 10,
    fontFamily: FONT.extraBold,
    color: '#00ff87',
    letterSpacing: 0.5,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.05)',
    backgroundColor: '#05190f',
  },
  tableRowEven: {
    backgroundColor: '#071f14',
  },
  tableCell: {
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  typeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2.5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  typeBadgeText: {
    fontSize: 10,
    fontFamily: FONT.bold,
  },
  tableFarmerName: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  tableFarmerMobile: {
    fontSize: 10.5,
    fontFamily: FONT.semiBold,
    color: '#00ff87',
  },
  tableFarmerKingId: {
    fontSize: 10,
    fontFamily: FONT.medium,
    color: '#94a3b8',
  },
  tableFarmerLocation: {
    fontSize: 11,
    fontFamily: FONT.regular,
    color: '#64748b',
  },
  tableTitleText: {
    fontSize: 12,
    fontFamily: FONT.semiBold,
    color: '#e2e8f0',
  },
  tableDetailsText: {
    fontSize: 10.5,
    fontFamily: FONT.regular,
    color: '#94a3b8',
  },
  tableDateText: {
    fontSize: 10.5,
    fontFamily: FONT.medium,
    color: '#cbd5e1',
  },
  tableTimeText: {
    fontSize: 10,
    fontFamily: FONT.regular,
    color: '#94a3b8',
  },
  statusBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  statusBadgeText: {
    fontSize: 11,
    fontFamily: FONT.extraBold,
    letterSpacing: 0.2,
  },
  tableActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3.5,
    paddingHorizontal: 9,
    paddingVertical: 4.5,
    borderRadius: 999,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.14,
    shadowRadius: 2,
    elevation: 1,
  },
  tableActionBtnText: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
    color: '#ffffff',
    letterSpacing: 0.15,
  },
  tableSecondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3.5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  tableSecondaryBtnText: {
    fontSize: 10.5,
    fontFamily: FONT.semiBold,
    letterSpacing: 0.1,
  },
  tableIconActionBtn: {
    width: 24,
    height: 24,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  emptyTableState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 36,
    gap: 8,
  },
  emptyTableText: {
    fontSize: 12,
    fontFamily: FONT.medium,
    color: '#64748b',
  },
  acceptInput: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    fontFamily: FONT.bold,
  },
  stageChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  stageChipSelected: {
    borderColor: '#00ff87',
  },
  stageChipText: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
  },
  lockedBadgeMini: {
    backgroundColor: 'rgba(234, 179, 8, 0.15)',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    borderWidth: 0.5,
    borderColor: 'rgba(234, 179, 8, 0.4)',
  },
  lockedBadgeTextMini: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#eab308',
  },
});

