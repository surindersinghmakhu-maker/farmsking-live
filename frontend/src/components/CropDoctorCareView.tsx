import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
  ScrollView,
  Image,
  Alert,
  Modal,
  ActivityIndicator,
  Linking,
  TextInput,
  useWindowDimensions,
  RefreshControl,
} from 'react-native';
import { usePullToRefresh } from '@/src/hooks/usePullToRefresh';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from '@/src/utils/haptics';
import * as ImagePicker from 'expo-image-picker';
import { RoleThemes } from '@/constants/Colors';
import { CropRemarksSection } from '@/components/CropRemarksSection';
import { uploadSingleCropMedia } from '@/src/utils/crop-media';
import { showAlert } from '@/src/utils/crossPlatformAlert';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { useCrops, RegisteredCropField } from '@/src/store/crops-context';
import { SOIL_TYPE_OPTIONS, WATER_TYPE_OPTIONS, SPRAY_TANK_SIZE_OPTIONS } from '@/src/constants/farmerProfileOptions';
import { useSubscriptionStatus } from '@/src/hooks/useSubscriptionStatus';
import { useMyAdvisor, useAvailableAdvisors, useMyPendingRequest, useCancelPendingRequest } from '@/src/hooks/useAdvisorAssignments';
import { useMyCrops, useSubmitCropToAdvisor, useCancelCropSubmission, useRateCropAdvisor, useWithdrawCropFromAdvisor, useResumeCropCare } from '@/src/hooks/useCrops';
import { useCreateCropProblem, useMyCropProblems, useRateCropProblem, useRemindCropProblem, useCancelRefundCropProblem } from '@/src/hooks/useCropProblems';
import { uploadPhoto } from '@/src/api/uploads.api';
import { RenewModal } from '@/src/components/RenewPlanCard';
import { useFarmerPlan, useChooseAdvisor } from '@/src/hooks/useFarmerPlan';
import { FarmerPlanUpgradeModal } from '@/src/components/FarmerPlanUpgradeModal';
import { CropCarePlanModal } from '@/src/components/CropCarePlanModal';
import { CropDoctorAdoptionModal } from '@/src/components/CropDoctorAdoptionModal';
import { OneTimeAppointmentModal } from '@/src/components/OneTimeAppointmentModal';
import { resolveMediaUrl } from '@/src/api/client';
import { AvailableAdvisor, CropProblem, SprayScheduleItem } from '@/src/types/api';
import { useChatUnreadCount } from '@/src/hooks/useChat';
import { SprayScheduleCards } from '@/src/components/SprayScheduleCards';
import { SprayDetailCard } from '@/src/components/SprayDetailCard';
import { useSprayItemTemplatesForMyAdvisor } from '@/src/hooks/useSprayItemTemplates';
import { useSprayScheduleForCrop } from '@/src/hooks/useSpraySchedules';
import { useSchedulesForCropCycle } from '@/src/hooks/useCropActivitySchedules';
import { useCreateCallRequest, useMyPendingCallRequest } from '@/src/hooks/useCallRequests';
import { useAuth } from '@/src/store/auth-context';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { useLanguage } from '@/src/store/language-context';
import { showAppToast } from '@/src/components/GlobalToastHost';

const theme = RoleThemes.FARMER;

const tap = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};

type HireStatus = 'NONE' | 'PENDING' | 'AWAITING_ADVISOR' | 'ACTIVE';

const FALLBACK_ADVISOR = {
  name: 'Your Advisor',
  specialization: 'Farm Advisor',
  avatarUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150',
};

function CompactUpcomingSchedulePreview({
  cropCycleId,
  isDark,
}: {
  cropCycleId: string;
  isDark: boolean;
}) {
  const { data: itemsRaw } = useSprayScheduleForCrop(cropCycleId);
  const { data: activitySchedulesRaw } = useSchedulesForCropCycle(cropCycleId);
  const nextUpcoming = useMemo(() => {
    const todayMs = new Date().setHours(0, 0, 0, 0);
    const merged = [
      ...(itemsRaw ?? []).map((item) => ({
        id: item.id,
        scheduledDate: item.scheduledDate,
        status: item.status,
        label:
          item.recommendedProduct?.trim() ||
          (item.sprayType ? item.sprayType.replace(/_/g, ' ') : '') ||
          'Scheduled Dose',
        instructions: item.dosageInstructions || '',
      })),
      ...(activitySchedulesRaw ?? []).map((task) => ({
        id: task.id,
        scheduledDate: task.scheduledDate,
        status: task.status,
        label: task.title?.trim() || task.activityType || 'Scheduled Task',
        instructions: task.description?.trim() || '',
      })),
    ];

    return merged
      .filter((item) => {
        if (item.status !== 'PENDING' && item.status !== 'OVERDUE') return false;
        const d = new Date(item.scheduledDate);
        if (Number.isNaN(d.getTime())) return false;
        d.setHours(0, 0, 0, 0);
        const daysLate = Math.round((todayMs - d.getTime()) / (1000 * 60 * 60 * 24));
        return daysLate < 6;
      })
      .sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime())[0];
  }, [itemsRaw, activitySchedulesRaw]);

  const dateStr = nextUpcoming?.scheduledDate
    ? (() => {
        const d = new Date(nextUpcoming.scheduledDate);
        if (Number.isNaN(d.getTime())) return '';
        return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      })()
    : '';

  const productLabel = nextUpcoming?.label || 'Scheduled Dose';

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        paddingHorizontal: 10,
        paddingVertical: 6,
        backgroundColor: isDark ? 'rgba(16, 185, 129, 0.08)' : '#f0fdf4',
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
        <Ionicons name="calendar-outline" size={13} color="#16a34a" />
        {nextUpcoming ? (
          <Text
            style={{ fontSize: 11, fontFamily: FONT.bold, color: isDark ? '#e2e8f0' : '#1e293b', flex: 1 }}
            numberOfLines={1}
          >
            Upcoming ({dateStr}):{' '}
            <Text style={{ fontFamily: FONT.semiBold, color: isDark ? '#86efac' : '#15803d' }}>
              {productLabel}
              {nextUpcoming.instructions ? ` · ${nextUpcoming.instructions}` : ''}
            </Text>
          </Text>
        ) : (
          <Text
            style={{ fontSize: 11, fontFamily: FONT.medium, color: isDark ? '#94a3b8' : '#64748b', flex: 1 }}
            numberOfLines={1}
          >
            No upcoming schedule
          </Text>
        )}
      </View>
    </View>
  );
}

export function CropDoctorCareView({
  headerComponent,
  controlledCareSubTab,
  onCareSubTabChange,
}: {
  headerComponent?: React.ReactNode;
  controlledCareSubTab?: 'DOCTOR' | 'CROPS';
  onCareSubTabChange?: (tab: 'DOCTOR' | 'CROPS') => void;
} = {}) {
  const router = useRouter();
  const { user } = useAuth();
  const { colors, isDark } = useExecutiveTheme();
  const { t } = useLanguage();
  const { refreshing, onRefresh } = usePullToRefresh();
  const { data: subscription, isLoading: isLoadingSubscription } = useSubscriptionStatus();
  const { data: myAdvisor } = useMyAdvisor();
  const { data: myPendingRequest } = useMyPendingRequest();
  const { data: rawCrops } = useMyCrops();
  const isCropCompleted = (c: any) =>
    c?.status === 'COMPLETED' ||
    c?.status === 'DEACTIVE' ||
    c?.status === 'FAILED' ||
    c?.stage === 'COMPLETED';

  const myCrops = useMemo(
    () => (Array.isArray(rawCrops) ? rawCrops.filter((c) => !isCropCompleted(c)) : []),
    [rawCrops]
  );
  const uncaredCropsCount = useMemo(
    () =>
      (myCrops ?? []).filter(
        (c) =>
          !c.assignedAdvisorId &&
          !c.assignedAdvisor &&
          c.advisorReviewStatus !== 'ACCEPTED' &&
          c.advisorReviewStatus !== 'PENDING'
      ).length,
    [myCrops]
  );
  const canHireNewDoctor = uncaredCropsCount > 0;
  const cancelPendingRequest = useCancelPendingRequest();
  const [isRenewModalOpen, setIsRenewModalOpen] = useState(false);
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
  const [isCropCareModalOpen, setIsCropCareModalOpen] = useState(false);
  const [preselectedCropId, setPreselectedCropId] = useState<string | null>(null);
  const [preselectedDoctorId, setPreselectedDoctorId] = useState<string | null>(null);
  const [planActionType, setPlanActionType] = useState<'EXTEND' | 'UPGRADE' | null>(null);
  const [upgradeChoiceDoctor, setUpgradeChoiceDoctor] = useState<{ id: string; name: string; hasHigherPlan: boolean } | null>(null);
  const [isReviewSectionExpanded, setIsReviewSectionExpanded] = useState(true);
  const [internalCareSubTab, setInternalCareSubTab] = useState<'DOCTOR' | 'CROPS'>('DOCTOR');
  const [doctorListTab, setDoctorListTab] = useState<'ACTIVE' | 'HIRE'>('ACTIVE');
  const careSubTab = controlledCareSubTab ?? internalCareSubTab;
  const setCareSubTab = (tab: 'DOCTOR' | 'CROPS') => {
    setInternalCareSubTab(tab);
    onCareSubTabChange?.(tab);
  };
  const [adoptionTargetCrop, setAdoptionTargetCrop] = useState<any | null>(null);
  const [lockedCareType, setLockedCareType] = useState<'MONTHLY_SUBSCRIPTION' | 'PER_CROP' | 'PAY_PER_CONSULTATION' | null>(null);
  const [isSecondOpinionMode, setIsSecondOpinionMode] = useState(false);

  const handleCancelHireRequest = async () => {
    tap();
    try {
      await cancelPendingRequest.mutateAsync();
      if (Platform.OS === 'web') showAppToast('✅ Hire request cancelled successfully.', 'success');
      else showAlert('Cancelled', 'Your hire request has been cancelled.');
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Could not cancel request.';
      if (Platform.OS === 'web') showAppToast(msg, 'info');
      else showAlert('Error', msg);
    }
  };

  const { plan, limits, endDate: farmerPlanEndDate } = useFarmerPlan();
  const advisorIncluded = limits?.advisorIncluded ?? (plan === 'SILVER' || plan === 'GOLD' || plan === 'ROYAL');

  const hasActiveCropAdvisor = useMemo(() => {
    return (myCrops ?? []).some((c) => c.advisorReviewStatus === 'ACCEPTED' && c.assignedAdvisor);
  }, [myCrops]);

  const hireStatus: HireStatus = (myAdvisor || hasActiveCropAdvisor)
    ? 'ACTIVE'
    : myPendingRequest
      ? 'AWAITING_ADVISOR'
      : subscription?.status === 'PENDING'
        ? 'PENDING'
        : 'NONE';

  const { cropFields } = useCrops();
  const { width: windowWidth } = useWindowDimensions();
  const isCompact = windowWidth < 640;

  const subMetrics = useMemo(() => {
    const endDate = subscription?.endDate ? new Date(subscription.endDate) : null;
    if (!endDate) {
      return { status: 'ACTIVE' as const, diffDays: null as number | null, formattedExpiry: null as string | null };
    }
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const exp = new Date(endDate);
    exp.setHours(0, 0, 0, 0);
    const diffDays = Math.ceil((exp.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

    const status: 'ACTIVE' | 'EXPIRING_SOON' | 'EXPIRED' = diffDays < 0 ? 'EXPIRED' : diffDays <= 5 ? 'EXPIRING_SOON' : 'ACTIVE';
    const formattedExpiry = exp.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

    return { diffDays, status, formattedExpiry };
  }, [subscription]);

  const isExpired = subMetrics.status === 'EXPIRED';
  const advisorName = myAdvisor?.advisor?.name ?? FALLBACK_ADVISOR.name;
  const advisorSpec = myAdvisor?.advisor?.specialization || FALLBACK_ADVISOR.specialization;
  const advisorAvatarUrl = resolveMediaUrl(myAdvisor?.advisor?.photoUrl) || FALLBACK_ADVISOR.avatarUrl;
  const advisorKingId = myAdvisor?.advisor?.kingId || 'FK-DOC-701';
  const doctorConsultFee = (myAdvisor?.advisor as any)?.doctorConsultationFee || (myAdvisor?.advisor as any)?.callConsultationFee || 150;

  const { data: chatUnread } = useChatUnreadCount(hireStatus === 'ACTIVE');
  const requestCall = useCreateCallRequest();
  const { data: pendingCallRequest, refetch: refetchPendingCallRequest } = useMyPendingCallRequest(hireStatus === 'ACTIVE');
  const [callRequestError, setCallRequestError] = useState<string | null>(null);
  const [requestingAdvisorId, setRequestingAdvisorId] = useState<string | null>(null);
  const pendingCallAdvisorId = (pendingCallRequest as any)?.advisorId ?? null;
  const isAdvisorCallPending = (advisorId: string) =>
    Boolean(pendingCallRequest && (!pendingCallAdvisorId || pendingCallAdvisorId === advisorId));

  const handleRequestCall = async (targetAdvisorId?: string) => {
    tap();
    setCallRequestError(null);
    setRequestingAdvisorId(targetAdvisorId ?? '__default__');
    try {
      await requestCall.mutateAsync(targetAdvisorId ? { advisorId: targetAdvisorId } : undefined);
      refetchPendingCallRequest();
    } catch (err: any) {
      setCallRequestError(err?.response?.data?.message ?? 'Could not send the request.');
    } finally {
      setRequestingAdvisorId(null);
    }
  };

  const handleVoipCall = (name?: string, id?: string) => {
    tap();
    const docName = name || advisorName;
    const docId = id || advisorKingId;
    const notice = `🔒 100% In-App VOIP Protected: Connecting securely to Doctor ${docName} (King ID: ${docId}). No direct mobile numbers are shared to safeguard privacy.`;
    if (Platform.OS === 'web') showAppToast(notice, 'info');
    else showAlert('FarmsKing In-App VOIP', notice);
  };

  // Mandatory Profile Setup State
  const [farmPhotoUri, setFarmPhotoUri] = useState<string | null>(
    'https://images.unsplash.com/photo-1592982537447-7440770cbfc9?w=300'
  );
  const [sprayTankSize, setSprayTankSize] = useState<number | null>(20);
  const [soilTypeVal, setSoilTypeVal] = useState<string | null>('LOAMY');
  const [waterTypeVal, setWaterTypeVal] = useState<string | null>('BOREWELL_TUBEWELL');

  // Spray Detail Modal State
  const [sprayDetailItem, setSprayDetailItem] = useState<SprayScheduleItem | null>(null);
  const [sprayDetailTitle, setSprayDetailTitle] = useState('');
  const openSprayItemDetail = (item: SprayScheduleItem, title: string) => {
    tap();
    setSprayDetailItem(item);
    setSprayDetailTitle(title);
  };

  // Farmer Crop Problem State
  const [isProblemTreatmentModalOpen, setIsProblemTreatmentModalOpen] = useState(false);
  const [selectedCropForProblem, setSelectedCropForProblem] = useState<string>('');
  const [problemHeading, setProblemHeading] = useState('');
  const [problemDescription, setProblemDescription] = useState('');
  const [problemPhotoUris, setProblemPhotoUris] = useState<string[]>([]);
  const [problemPhotoUrls, setProblemPhotoUrls] = useState<string[]>([]);
  const [problemAudioUri, setProblemAudioUri] = useState<string | null>(null);
  const [isUploadingProblemPhoto, setIsUploadingProblemPhoto] = useState(false);
  const [selectedRealCropId, setSelectedRealCropId] = useState<string>('');

  // Active advisors who currently have a plan with this farmer
  const activeAdvisors = useMemo(() => {
    const list: Array<{
      id: string;
      name: string;
      kingId: string;
      specialization: string;
      photoUrl: string;
      rating?: any;
      ratingLabel?: string;
      ratingCount?: number;
      isPrimary?: boolean;
      supervisedCrops: Array<{ id: string; name: string; plotName?: string; hiringModel?: string | null }>;
      monthlySupervisedCount?: number;
      monthlyIncludedCrops?: number;
      freeSlotsRemaining?: number;
    }> = [];

    const seenIds = new Set<string>();

    // 1. All active assigned advisors (multi-doctor support; keep visible even when plan expired)
    const activeAssignmentsList: any[] = Array.isArray((myAdvisor as any)?.allActiveAdvisors)
      ? (myAdvisor as any).allActiveAdvisors
      : myAdvisor?.advisor
        ? [myAdvisor]
        : [];

    activeAssignmentsList.forEach((assign: any, idx: number) => {
      const adv = assign?.advisor;
      if (!adv || seenIds.has(adv.id)) return;
      if (assign.status !== 'ACTIVE' && assign.status !== 'REVOKED') return;
      const latestSubNotes = assign?.subscriptions?.[0]?.notes as string | undefined;
      const tierCropsMatch = latestSubNotes?.match(/\[(?:MONTHLY|UPGRADE)_TIER:\d+\|CROPS:(\d+)/);
      const effectiveIncludedCrops = tierCropsMatch
        ? Number(tierCropsMatch[1])
        : Number((adv as any).monthlyIncludedCrops || 3);
      seenIds.add(adv.id);
      list.push({
        id: adv.id,
        name: adv.name,
        kingId: adv.kingId || `FK-DOC-${adv.id.slice(0, 4).toUpperCase()}`,
        specialization: adv.specialization || 'Farm Advisor',
        photoUrl: resolveMediaUrl(adv.photoUrl) || FALLBACK_ADVISOR.avatarUrl,
        rating: adv.rating,
        ratingLabel: adv.ratingLabel || 'No rating till now',
        ratingCount: adv.ratingCount,
        isPrimary: idx === 0,
        isPlanExpired: isExpired,
        supervisedCrops: [],
        monthlySupervisedCount: 0,
        monthlyIncludedCrops: effectiveIncludedCrops,
        freeSlotsRemaining: effectiveIncludedCrops,
      } as any);
    });

    // 2. Advisors assigned to active (non-completed) accepted or pending crops
    (myCrops || []).forEach((c) => {
      const isCropActive =
        c.status !== 'COMPLETED' &&
        c.status !== 'FAILED' &&
        String(c.status) !== 'DEACTIVE' &&
        c.stage !== 'COMPLETED';
      if (isCropActive && (c.advisorReviewStatus === 'ACCEPTED' || c.advisorReviewStatus === 'PENDING') && c.assignedAdvisor) {
        const adv = c.assignedAdvisor;
        const isMonthlyCrop = c.hiringModel === 'MONTHLY_SUBSCRIPTION';
        const cropInfo = {
          id: c.id,
          name: c.cropName || 'Crop',
          plotName: c.plot?.name,
          hiringModel: c.hiringModel,
        };

        const existing = (list || [])?.find((item) => item.id === adv.id);
        if (existing) {
          existing.supervisedCrops.push(cropInfo);
          if (isMonthlyCrop) {
            existing.monthlySupervisedCount = (existing.monthlySupervisedCount ?? 0) + 1;
          }
        } else if (!seenIds.has(adv.id)) {
          seenIds.add(adv.id);
          list.push({
            id: adv.id,
            name: adv.name,
            kingId: adv.kingId || (adv.id ? `FK-DOC-${adv.id.slice(0, 4).toUpperCase()}` : 'FK-DOC-701'),
            specialization: adv.specialization || 'Crop Doctor',
            photoUrl: resolveMediaUrl(adv.photoUrl) || FALLBACK_ADVISOR.avatarUrl,
            rating: (adv as any).rating,
            ratingLabel: (adv as any).ratingLabel || 'No rating till now',
            ratingCount: (adv as any).ratingCount,
            isPrimary: false,
            supervisedCrops: [cropInfo],
            monthlySupervisedCount: isMonthlyCrop ? 1 : 0,
            monthlyIncludedCrops: Number((adv as any).monthlyIncludedCrops || 3),
            freeSlotsRemaining: Number((adv as any).monthlyIncludedCrops || 3),
          });
        }
      }
    });

    list.forEach((adv) => {
      const max = adv.monthlyIncludedCrops || 3;
      const usedMonthly = adv.monthlySupervisedCount ?? 0;
      adv.freeSlotsRemaining = Math.max(0, max - usedMonthly);
    });

    return list;
  }, [myAdvisor, subMetrics.status, myCrops]);
  const createCropProblem = useCreateCropProblem();
  const { data: myCropProblems } = useMyCropProblems();
  const rateCropProblem = useRateCropProblem();
  const remindCropProblem = useRemindCropProblem();
  const cancelRefundCropProblem = useCancelRefundCropProblem();
  const [oneTimeTargetCrop, setOneTimeTargetCrop] = useState<any | null>(null);
  const oneTimeAppointments = useMemo(
    () => (myCropProblems ?? []).filter((p: any) => Boolean(p?.isOneTimeAppointment)),
    [myCropProblems],
  );
  const rateAdvisorMutation = useRateCropAdvisor();
  const [ratingCrop, setRatingCrop] = useState<any | null>(null);
  const [reviewStars, setReviewStars] = useState<number>(5);
  const [reviewFeedback, setReviewFeedback] = useState<string>('');
  const [viewingProblem, setViewingProblem] = useState<CropProblem | null>(null);
  const [viewingProblemPhoto, setViewingProblemPhoto] = useState<string | null>(null);
  const [farmerRatingVal, setFarmerRatingVal] = useState<number>(5);
  const [farmerFeedbackVal, setFarmerFeedbackVal] = useState<string>('');
  const [sosMarkedDoneIds, setSosMarkedDoneIds] = useState<Record<string, boolean>>({});
  const { data: advisorDoseItems } = useSprayItemTemplatesForMyAdvisor(true);

  const activeProblemByCropId = useMemo(() => {
    const map = new Map<string, CropProblem>();
    (myCropProblems ?? []).forEach((p) => {
      if (p.status === 'REPORTED' || p.status === 'UNDER_REVIEW') map.set(p.cropCycleId, p);
    });
    return map;
  }, [myCropProblems]);

  const unratedSolvedProblemByCropId = useMemo(() => {
    const map = new Map<string, CropProblem>();
    (myCropProblems ?? []).forEach((p) => {
      if ((p.status === 'ADVISOR_RESPONDED' || p.status === 'RESOLVED') && !p.farmerRating) {
        if (!map.has(p.cropCycleId)) map.set(p.cropCycleId, p);
      }
    });
    return map;
  }, [myCropProblems]);

  const submitCropToAdvisor = useSubmitCropToAdvisor();
  const cancelCropSubmission = useCancelCropSubmission();
  const withdrawCropMutation = useWithdrawCropFromAdvisor();
  const resumeCareMutation = useResumeCropCare();
  const [submittingCropId, setSubmittingCropId] = useState<string | null>(null);
  const [quotaPickerCrop, setQuotaPickerCrop] = useState<{ id: string; label: string } | null>(null);
  const [cancellingCropId, setCancellingCropId] = useState<string | null>(null);
  const [withdrawingCropId, setWithdrawingCropId] = useState<string | null>(null);
  const [expandedCropIds, setExpandedCropIds] = useState<Record<string, boolean>>({});
  const [resumingCropId, setResumingCropId] = useState<string | null>(null);

  const withdrawnCrops = useMemo(() => {
    return (Array.isArray(rawCrops) ? rawCrops : [])
      .map((c) => {
        if (!c.notes?.includes('[WITHDRAWAL_PENDING:')) return null;
        const match = c.notes.match(/\[WITHDRAWAL_PENDING:([^|]+)\|([^|]+)\|([^\]]+)\]/);
        if (!match) return null;
        const expiresUndo = new Date(match[3]);
        if (new Date() > expiresUndo) return null;
        const daysLeft = Math.max(0, Math.ceil((expiresUndo.getTime() - Date.now()) / 86400000));
        return { ...c, daysLeft };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [rawCrops]);

  const isSleepMode = useMemo(() => {
    return Boolean(subscription?.notes?.includes('[SLEEP_MODE:'));
  }, [subscription]);

  const sleepModeDaysPreserved = useMemo(() => {
    if (!subscription?.notes) return 0;
    const m = subscription.notes.match(/\[SLEEP_MODE:[^|]+\|(\d+)\]/);
    return m ? parseInt(m[1], 10) : 0;
  }, [subscription]);

  const isGracePeriod = useMemo(() => {
    if (!subscription?.endDate) return false;
    const end = new Date(subscription.endDate);
    const now = new Date();
    return now > end && now.getTime() <= end.getTime() + 7 * 86400000;
  }, [subscription]);

  const graceDaysRemaining = useMemo(() => {
    if (!subscription?.endDate) return 0;
    const end = new Date(subscription.endDate);
    return Math.max(0, Math.ceil((end.getTime() + 7 * 86400000 - Date.now()) / 86400000));
  }, [subscription]);

  const handleWithdrawCrop = (cropId: string, cropName: string) => {
    tap();
    const promptMsg = `Withdraw "${cropName}" from Doctor Care?\n\n• Immediately removed from doctor's active supervision.\n• 7 days safety window to resume care if done by mistake.\n• STRICT RULE: Once 7 days pass, this crop can NEVER be assigned to this same doctor again.`;
    const proceed = async () => {
      setWithdrawingCropId(cropId);
      try {
        await withdrawCropMutation.mutateAsync(cropId);
        const msg = `"${cropName}" has been withdrawn from Doctor Care.\nYou have 7 days to resume care if withdrawn by mistake.`;
        Platform.OS === 'web' ? showAppToast(msg, 'info') : showAlert('Withdrawn', msg);
      } catch (err: any) {
        const msg = err?.response?.data?.message || 'Could not withdraw crop.';
        Platform.OS === 'web' ? showAppToast(msg, 'info') : showAlert('Error', msg);
      } finally {
        setWithdrawingCropId(null);
      }
    };

    if (Platform.OS === 'web') {
      if (confirm(promptMsg)) proceed();
    } else {
      showAlert('Remove Crop Doctor?', promptMsg, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove Crop Doctor', style: 'destructive', onPress: proceed },
      ]);
    }
  };

  const handleResumeCare = async (cropId: string, cropName: string) => {
    tap();
    setResumingCropId(cropId);
    try {
      await resumeCareMutation.mutateAsync(cropId);
      const msg = `✅ Doctor Care resumed successfully for "${cropName}"!`;
      Platform.OS === 'web' ? showAppToast(msg, 'info') : showAlert('Care Resumed', msg);
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Could not resume care.';
      Platform.OS === 'web' ? showAppToast(msg, 'info') : showAlert('Error', msg);
    } finally {
      setResumingCropId(null);
    }
  };

  const shareableCrops = useMemo(
    () => (myCrops ?? []).filter((c) => c.status !== 'COMPLETED' && c.status !== 'FAILED' && c.advisorReviewStatus !== 'ACCEPTED'),
    [myCrops],
  );

  const acceptedRealCrops = useMemo(() => (myCrops ?? []).filter((c) => c.advisorReviewStatus === 'ACCEPTED'), [myCrops]);

  const handleRequestAdvisorReview = async (cropId: string, label: string, targetAdvisorId?: string) => {
    tap();
    if (hireStatus !== 'ACTIVE' && !targetAdvisorId) {
      setIsCropCareModalOpen(true);
      return;
    }
    setSubmittingCropId(cropId);
    try {
      const res: any = await submitCropToAdvisor.mutateAsync({
        id: cropId,
        payload: targetAdvisorId ? { advisorId: targetAdvisorId } : undefined,
      });
      const isAccepted = res?.advisorReviewStatus === 'ACCEPTED';
      const message = isAccepted
        ? `Your crop ${label} has been accepted by the doctor!`
        : `Request sent to the doctor for ${label}. You will be notified once the doctor accepts your crop.`;
      Platform.OS === 'web' ? showAppToast(message, 'info') : showAlert(isAccepted ? 'Crop Accepted' : 'Request Sent', message);
    } catch (err: any) {
      const message = err?.response?.data?.message ?? 'Could not send this request. Please try again.';
      Platform.OS === 'web' ? showAppToast(message, 'info') : showAlert('Error', message);
    } finally {
      setSubmittingCropId(null);
    }
  };

  const handleCancelAdvisorReview = async (cropId: string) => {
    tap();
    setCancellingCropId(cropId);
    try {
      await cancelCropSubmission.mutateAsync(cropId);
    } catch (err: any) {
      const message = err?.response?.data?.message ?? 'Could not cancel this request. Please try again.';
      Platform.OS === 'web' ? showAppToast(message, 'info') : showAlert('Error', message);
    } finally {
      setCancellingCropId(null);
    }
  };

  const soilTypeLabel = useMemo(() => (Array.isArray(SOIL_TYPE_OPTIONS) ? SOIL_TYPE_OPTIONS : [])?.find((o) => o.value === soilTypeVal)?.label, [soilTypeVal]);
  const waterTypeLabel = useMemo(() => (Array.isArray(WATER_TYPE_OPTIONS) ? WATER_TYPE_OPTIONS : [])?.find((o) => o.value === waterTypeVal)?.label, [waterTypeVal]);
  const isFarmProfileComplete = !!farmPhotoUri && !!sprayTankSize;

  const targetPlotForProblem = useMemo(() => {
    const idToFind = selectedCropForProblem || acceptedRealCrops[0]?.id;
    return (myCrops ?? [])?.find((c) => c.id === idToFind);
  }, [selectedCropForProblem, acceptedRealCrops, myCrops]);

  const chooseAdvisor = useChooseAdvisor();
  const { data: availableAdvisors, isLoading: isLoadingAvailableAdvisors } = useAvailableAdvisors(
    careSubTab === 'DOCTOR' || (!isLoadingSubscription && hireStatus === 'NONE' && advisorIncluded),
  );

  // Filter non-hired FarmsKing doctors related to the farmer's active crops & collect matching crop categories
  const recommendedUnhiredAdvisors = useMemo(() => {
    const all = Array.isArray(availableAdvisors) ? availableAdvisors : [];
    const hiredIds = new Set(activeAdvisors.map((a) => a.id));
    const unhired = all.filter((a: any) => !hiredIds.has(a.id));
    if (unhired.length === 0) return [];

    // Unique farmer crop names & categories (preserving display case)
    const farmerCropLabels: string[] = [];
    const seenFarmer = new Set<string>();
    (myCrops || []).forEach((c: any) => {
      [c.cropName, c.category].forEach((val: any) => {
        const clean = String(val || '').trim();
        const key = clean.toLowerCase();
        if (clean && !seenFarmer.has(key)) {
          seenFarmer.add(key);
          farmerCropLabels.push(clean);
        }
      });
    });

    if (farmerCropLabels.length === 0) {
      return unhired.map((adv: any) => ({ ...adv, matchedCrops: [] as string[] }));
    }

    const withMatches = unhired.map((adv: any) => {
      if (adv.allCropsSelected) {
        return { ...adv, matchedCrops: farmerCropLabels.slice(0, 4) };
      }
      const docItems: string[] = [
        ...(Array.isArray(adv.specializedCrops) ? adv.specializedCrops : []),
        ...(Array.isArray(adv.specializedCategories) ? adv.specializedCategories : []),
      ]
        .map((x) => String(x || '').trim())
        .filter(Boolean);

      const matched: string[] = [];
      const seenMatch = new Set<string>();
      farmerCropLabels.forEach((fLabel) => {
        const fKey = fLabel.toLowerCase();
        const isHit = docItems.some((dItem) => {
          const dKey = dItem.toLowerCase();
          return dKey === fKey || dKey.includes(fKey) || fKey.includes(dKey);
        });
        if (isHit && !seenMatch.has(fKey)) {
          seenMatch.add(fKey);
          matched.push(fLabel);
        }
      });

      return { ...adv, matchedCrops: matched };
    });

    const strictlyMatched = withMatches.filter((a: any) => a.matchedCrops.length > 0);
    return strictlyMatched.length > 0 ? strictlyMatched : withMatches;
  }, [availableAdvisors, activeAdvisors, myCrops]);

  const activePlanEndDateRaw = useMemo(() => {
    return (
      subscription?.endDate ||
      farmerPlanEndDate ||
      (myAdvisor as any)?.endDate ||
      (myAdvisor as any)?.expiresAt ||
      (myAdvisor as any)?.validUntil ||
      (myAdvisor as any)?.planEndDate ||
      (myAdvisor as any)?.subscription?.endDate ||
      null
    );
  }, [subscription?.endDate, farmerPlanEndDate, myAdvisor]);

  const activePlanEndDateLabel = useMemo(() => {
    if (!activePlanEndDateRaw) return null;
    const d = new Date(activePlanEndDateRaw);
    if (Number.isNaN(d.getTime())) return null;
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }, [activePlanEndDateRaw]);

  // 3-tier renewal rule:
  //  - 0..30 days after expiry  -> Extend Plan (30 Days)
  //  - 31..60 days after expiry -> Resume Plan (3 Months Required, covers inactive days)
  //  - >60 days after expiry    -> Reset card to fresh Hire Doctor action
  const doctorRenewalTier = useMemo<'ACTIVE' | 'EXTEND_30' | 'RESUME_3M' | 'RESET_HIRE'>(() => {
    if (!activePlanEndDateRaw) return 'ACTIVE';
    const endMs = new Date(activePlanEndDateRaw).getTime();
    if (Number.isNaN(endMs)) return 'ACTIVE';
    const diffDays = Math.floor((Date.now() - endMs) / 86400000);
    if (diffDays <= 0) return 'ACTIVE';
    if (diffDays <= 30) return 'EXTEND_30';
    if (diffDays <= 60) return 'RESUME_3M';
    return 'RESET_HIRE';
  }, [activePlanEndDateRaw]);

  const handleHire = () => {
    tap();
    if (!advisorIncluded) {
      setIsCropCareModalOpen(true);
    }
  };

  const handleChooseAdvisor = async (advisorId: string) => {
    tap();
    try {
      await chooseAdvisor.mutateAsync(advisorId);
    } catch (err: any) {
      const message = err?.response?.data?.message ?? 'Could not assign this advisor. Please try again.';
      Platform.OS === 'web' ? showAppToast(message, 'info') : showAlert('Error', message);
    }
  };

  const pickProblemPhoto = async () => {
    if (problemPhotoUrls.length >= 3) {
      const msg = 'Maximum 3 photos allowed.';
      Platform.OS === 'web' ? showAppToast(msg, 'info') : showAlert('Limit Reached', msg);
      return;
    }
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      showAlert('Permission needed', 'Please allow photo access to attach a picture.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.7,
      allowsEditing: true,
    });
    if (result.canceled || !result.assets[0]) return;

    const uri = result.assets[0].uri;
    setIsUploadingProblemPhoto(true);
    try {
      const uploaded = await uploadPhoto(uri);
      setProblemPhotoUris((prev) => [...prev, uri]);
      setProblemPhotoUrls((prev) => [...prev, uploaded.fileUrl]);
    } catch {
      const message = 'Could not upload the photo. Please try again.';
      Platform.OS === 'web' ? showAppToast(message, 'info') : showAlert('Upload failed', message);
    } finally {
      setIsUploadingProblemPhoto(false);
    }
  };

  const removeProblemPhoto = (index: number) => {
    tap();
    setProblemPhotoUris((prev) => prev.filter((_, i) => i !== index));
    setProblemPhotoUrls((prev) => prev.filter((_, i) => i !== index));
  };

  const handleApplyProblemRemedy = async () => {
    if (problemPhotoUrls.length === 0) {
      if (Platform.OS === 'web') {
        showAppToast('📸 Photo Upload Mandatory!\nPlease upload at least 1 photo of the affected crop.', 'error');
      } else {
        showAlert('Photo Mandatory 📸', 'Please upload at least 1 photo of the affected crop.');
      }
      return;
    }

    if (!selectedRealCropId) {
      const message = 'Please register a crop in your farm/plot first — only then can an alert be sent to your advisor.';
      Platform.OS === 'web' ? showAppToast(message, 'info') : showAlert('No Crop Found', message);
      return;
    }

    const hasVoice = Boolean(problemAudioUri);
    if (!hasVoice && problemDescription.trim().length < 30) {
      const message = 'Please write at least 30 characters OR record a Voice Message explaining your crop problem.';
      Platform.OS === 'web' ? showAppToast(message, 'info') : showAlert('Description or Voice Needed', message);
      return;
    }

    tap();
    try {
      let uploadedAudioUrl: string | undefined;
      if (problemAudioUri) {
        uploadedAudioUrl = await uploadSingleCropMedia(problemAudioUri, {
          cropId: selectedRealCropId,
          mediaType: 'AUDIO',
          filenamePrefix: 'sos_voice',
          sourceType: 'LIVE',
          skipOfflineQueue: true,
        });
        if (!uploadedAudioUrl || /^(file|content|ph|blob|idb):/i.test(uploadedAudioUrl)) {
          throw new Error('Voice note upload failed. Please check internet and try again.');
        }
      }
      const descText = problemDescription.trim() || 'Voice message recorded by farmer (listen to audio note).';
      await createCropProblem.mutateAsync({
        cropCycleId: selectedRealCropId,
        title: problemHeading.trim().slice(0, 20) || (problemDescription.trim() ? problemDescription.trim().slice(0, 20) : 'Voice SOS Alert'),
        description: descText,
        severity: 'MEDIUM',
        photoUrls: problemPhotoUrls,
        ...(uploadedAudioUrl ? { audioUrl: uploadedAudioUrl } : {}),
      });
      setProblemHeading('');
      setProblemDescription('');
      setProblemPhotoUris([]);
      setProblemPhotoUrls([]);
      setProblemAudioUri(null);
    } catch (err: any) {
      const message = err?.response?.data?.message ?? 'Could not send the problem request. Please try again.';
      Platform.OS === 'web' ? showAppToast(message, 'info') : showAlert('Error', message);
      return;
    }

    setIsProblemTreatmentModalOpen(false);
    const message = `Instant SOS alert sent directly to your assigned crop doctor for free emergency diagnosis. Your doctor will respond shortly.`;
    if (Platform.OS === 'web') {
      showAppToast(`⚡ Instant SOS Alert Sent!\n\n${message}`, 'success');
    } else {
      showAlert('Instant SOS Sent ⚡', message);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      {isLoadingSubscription ? (
        <ScrollView style={styles.activeScroll} contentContainerStyle={[styles.activeContent, { paddingBottom: 160, paddingHorizontal: 0, paddingTop: 0 }]} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
          {headerComponent}
          <View style={styles.body}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        </ScrollView>
      ) : null}

      {!isLoadingSubscription && hireStatus === 'NONE' && !advisorIncluded && (
        <ScrollView style={styles.activeScroll} contentContainerStyle={[styles.activeContent, { paddingBottom: 160, paddingHorizontal: 0, paddingTop: 0 }]} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
          {headerComponent}
          <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 12, paddingHorizontal: 16 }}>
            <TouchableOpacity
              style={{
                marginTop: 8,
                borderRadius: RADIUS.md,
                overflow: 'hidden',
                alignSelf: 'center',
                opacity: canHireNewDoctor ? 1 : 0.5,
                ...premiumShadow(isDark ? '#059669' : '#16a34a', 'sm'),
              }}
              activeOpacity={0.85}
              disabled={!canHireNewDoctor}
              onPress={() => {
                if (!canHireNewDoctor) return;
                tap();
                setPreselectedCropId(null);
                setIsCropCareModalOpen(true);
              }}
            >
              <LinearGradient
                colors={
                  canHireNewDoctor
                    ? isDark
                      ? ['#00ff87', '#059669']
                      : ['#16a34a', '#15803d']
                    : ['#64748b', '#475569']
                }
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingVertical: 9,
                  paddingHorizontal: 22,
                  gap: 8,
                }}
              >
                <Ionicons name="person-add" size={16} color="#ffffff" />
                <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#ffffff', letterSpacing: 0.2 }}>
                  Hire a New Doctor
                </Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>

          {/* SLEEP MODE (SEASONAL AUTO-PAUSED DAYS) BANNER */}
          {isSleepMode && (
            <View style={{
              marginHorizontal: SPACING.lg,
              marginTop: 12,
              backgroundColor: isDark ? 'rgba(56, 189, 248, 0.12)' : '#e0f2fe',
              borderWidth: 1,
              borderColor: isDark ? 'rgba(56, 189, 248, 0.35)' : '#bae6fd',
              borderRadius: RADIUS.md,
              padding: 12,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
            }}>
              <Ionicons name="pause-circle" size={24} color="#0284c7" />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: isDark ? '#38bdf8' : '#0369a1' }}>
                  Care Paused (Sleep Mode)
                </Text>
                <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: isDark ? '#cbd5e1' : '#0c4a6e', marginTop: 2 }}>
                  {sleepModeDaysPreserved} doctor days saved. Add a crop within 15 days to auto-resume.
                </Text>
              </View>
            </View>
          )}

          {/* GRACE PERIOD ACTIVE WARNING BANNER */}
          {isGracePeriod && (
            <View style={{
              marginHorizontal: SPACING.lg,
              marginTop: 12,
              backgroundColor: isDark ? 'rgba(239, 68, 68, 0.12)' : '#fef2f2',
              borderWidth: 1,
              borderColor: isDark ? 'rgba(239, 68, 68, 0.35)' : '#fecaca',
              borderRadius: RADIUS.md,
              padding: 12,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
            }}>
              <Ionicons name="alert-circle" size={24} color="#dc2626" />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: isDark ? '#f87171' : '#991b1b' }}>
                  Grace Period ({graceDaysRemaining}d left)
                </Text>
                <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: isDark ? '#cbd5e1' : '#7f1d1d', marginTop: 2 }}>
                  Care is active. Renew now to keep your plan uninterrupted.
                </Text>
              </View>
              <TouchableOpacity
                style={{
                  backgroundColor: '#dc2626',
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  borderRadius: RADIUS.sm,
                }}
                onPress={() => setIsRenewModalOpen(true)}
              >
                <Text style={{ color: '#ffffff', fontSize: 11.5, fontFamily: FONT.bold }}>Renew</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* MANDATORY 0-CROP GATE */}
          {(myCrops ?? []).length === 0 && (
            <View style={{
              marginHorizontal: SPACING.lg,
              marginTop: 16,
              backgroundColor: isDark ? 'rgba(255, 255, 255, 0.03)' : '#f8fafc',
              borderWidth: 1,
              borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#e2e8f0',
              borderRadius: RADIUS.lg,
              padding: 20,
              alignItems: 'center',
              gap: 10,
            }}>
              <View style={{ width: 50, height: 50, borderRadius: 25, backgroundColor: isDark ? 'rgba(16, 185, 129, 0.15)' : '#ecfdf5', alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="leaf" size={26} color="#10b981" />
              </View>
              <Text style={{ fontSize: 14, fontFamily: FONT.bold, color: colors.text }}>
                Add a Crop First
              </Text>
              <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: colors.textMuted, textAlign: 'center', maxWidth: 340 }}>
                Add at least 1 crop in the Farm tab to consult a Crop Doctor.
              </Text>
              <TouchableOpacity
                style={{
                  backgroundColor: colors.primary,
                  paddingHorizontal: 18,
                  paddingVertical: 10,
                  minHeight: 42,
                  borderRadius: RADIUS.md,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  marginTop: 4,
                }}
                onPress={() => router.push('/farm' as any)}
              >
                <Ionicons name="add-circle" size={16} color="#ffffff" />
                <Text style={{ color: '#ffffff', fontSize: 13, fontFamily: FONT.bold }}>Go to Farm Tab</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Crops — clean card layout: one status indicator per crop */}
          {(myCrops ?? []).length > 0 && (
            <View style={{ paddingHorizontal: SPACING.lg, marginTop: 16 }}>

              {/* Section header */}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                  <View style={{ width: 3, height: 18, borderRadius: 2, backgroundColor: colors.primary }} />
                  <Text style={{ fontSize: 14, fontFamily: FONT.bold, color: colors.text }}>
                    Your Crops
                  </Text>
                  <View style={{ backgroundColor: isDark ? 'rgba(99,102,241,0.18)' : '#ede9fe', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 10 }}>
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: isDark ? '#a5b4fc' : '#6d28d9' }}>
                      {myCrops?.length ?? 0}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={{ gap: 10 }}>
                {(myCrops ?? []).map((crop) => {
                  // ── derive one clean status per crop ──────────────────
                  const isAccepted = crop.advisorReviewStatus === 'ACCEPTED';
                  const isPending  = crop.advisorReviewStatus === 'PENDING';
                  const isAdminDeclineReview = Boolean(crop.notes?.includes('[ADMIN_DECLINE_REVIEW:'));
                  const reqCompleted = !!(crop.notes?.includes('[REQUIREMENT_COMPLETED') || crop.assignedSchedule);
                  const farmerConfirmed = !!crop.notes?.includes('[FARMER_CONFIRMED_REVIEW');
                  const hasFreeSlot = activeAdvisors.length > 0 && (activeAdvisors[0].freeSlotsRemaining ?? 0) > 0;
                  const hasDoctor   = activeAdvisors.length > 0;

                  return (
                    <View
                      key={crop.id}
                      style={{
                        backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : '#ffffff',
                        borderWidth: 1,
                        borderColor: isAccepted
                          ? (isDark ? 'rgba(16,185,129,0.3)' : '#bbf7d0')
                          : isPending
                          ? (isDark ? 'rgba(217,119,6,0.3)' : '#fde68a')
                          : (isDark ? 'rgba(255,255,255,0.08)' : '#e2e8f0'),
                        borderRadius: RADIUS.lg,
                        padding: 14,
                        gap: 10,
                      }}
                    >
                      {/* ── Top row: crop identity ───────────────────────── */}
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        {/* Crop icon pill */}
                        <View style={{
                          width: 36, height: 36, borderRadius: 10,
                          backgroundColor: isAccepted
                            ? (isDark ? 'rgba(16,185,129,0.15)' : '#dcfce7')
                            : isPending
                            ? (isDark ? 'rgba(217,119,6,0.15)' : '#fef3c7')
                            : (isDark ? 'rgba(99,102,241,0.15)' : '#ede9fe'),
                          alignItems: 'center', justifyContent: 'center',
                        }}>
                          <Ionicons
                            name="leaf"
                            size={18}
                            color={isAccepted ? '#10b981' : isPending ? '#d97706' : '#6366f1'}
                          />
                        </View>

                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 14, fontFamily: FONT.bold, color: colors.text }}>
                            {crop.cropName}
                            {crop.variety ? (
                              <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: colors.textMuted }}>
                                {' '}({crop.variety})
                              </Text>
                            ) : null}
                          </Text>
                          <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: colors.textMuted, marginTop: 1 }}>
                            {crop.plot?.name || 'Plot'} · Stage: {crop.stage}
                            {crop.category ? ` · ${crop.category}` : ''}
                          </Text>
                        </View>

                        {/* Status badge — compact, right-aligned */}
                        {isAccepted ? (
                          <View style={{
                            flexDirection: 'row', alignItems: 'center', gap: 4,
                            backgroundColor: isDark ? 'rgba(16,185,129,0.15)' : '#dcfce7',
                            paddingHorizontal: 8, paddingVertical: 4, borderRadius: RADIUS.pill,
                            borderWidth: 1, borderColor: isDark ? 'rgba(16,185,129,0.35)' : '#86efac',
                          }}>
                            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#10b981' }} />
                            <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: isDark ? '#34d399' : '#15803d' }}>
                              Under Care
                            </Text>
                          </View>
                        ) : isPending ? (
                          <View style={{
                            flexDirection: 'row', alignItems: 'center', gap: 4,
                            backgroundColor: isDark ? 'rgba(217,119,6,0.15)' : '#fef3c7',
                            paddingHorizontal: 8, paddingVertical: 4, borderRadius: RADIUS.pill,
                            borderWidth: 1, borderColor: isDark ? 'rgba(217,119,6,0.35)' : '#fde68a',
                          }}>
                            <Ionicons name="time-outline" size={11} color="#d97706" />
                            <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#d97706' }}>
                              Pending
                            </Text>
                          </View>
                        ) : isAdminDeclineReview ? (
                          <View style={{
                            flexDirection: 'row', alignItems: 'center', gap: 4,
                            backgroundColor: isDark ? 'rgba(245,158,11,0.16)' : '#fffbeb',
                            paddingHorizontal: 8, paddingVertical: 4, borderRadius: RADIUS.pill,
                            borderWidth: 1, borderColor: isDark ? 'rgba(245,158,11,0.4)' : '#fcd34d',
                          }}>
                            <Ionicons name="shield-outline" size={11} color="#d97706" />
                            <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#d97706' }}>
                              Admin Review
                            </Text>
                          </View>
                        ) : (
                          <View style={{
                            flexDirection: 'row', alignItems: 'center', gap: 4,
                            backgroundColor: isDark ? 'rgba(100,116,139,0.15)' : '#f1f5f9',
                            paddingHorizontal: 8, paddingVertical: 4, borderRadius: RADIUS.pill,
                            borderWidth: 1, borderColor: isDark ? 'rgba(100,116,139,0.3)' : '#cbd5e1',
                          }}>
                            <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: isDark ? '#94a3b8' : '#475569' }}>
                              No Doctor
                            </Text>
                          </View>
                        )}
                      </View>

                      {/* ── Bottom row: single clear action ─────────────── */}
                      {isAccepted ? (
                        farmerConfirmed ? (
                          /* Requirement confirmed — show info + secondary second-opinion link */
                          <View style={{
                            flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
                            backgroundColor: isDark ? 'rgba(14,165,233,0.08)' : '#f0f9ff',
                            borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 8,
                          }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                              <Ionicons name="checkmark-done" size={14} color="#0284c7" />
                              <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#0284c7', flex: 1 }}>
                                Confirmed · Dr. {crop.assignedAdvisor?.name || 'Doctor'}
                              </Text>
                            </View>
                            <TouchableOpacity
                              onPress={() => { tap(); setAdoptionTargetCrop(crop); setIsSecondOpinionMode(true); }}
                              activeOpacity={0.8}
                              style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                            >
                              <Ionicons name="medkit-outline" size={13} color={isDark ? '#38bdf8' : '#0284c7'} />
                              <Text style={{ fontSize: 11.5, fontFamily: FONT.semiBold, color: isDark ? '#38bdf8' : '#0284c7' }}>
                                2nd Opinion
                              </Text>
                            </TouchableOpacity>
                          </View>
                        ) : reqCompleted ? (
                          /* Requirement done — primary action: confirm & rate */
                          <TouchableOpacity
                            style={{
                              flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
                              backgroundColor: '#16a34a', borderRadius: RADIUS.md, paddingVertical: 10,
                              ...premiumShadow('#16a34a', 'sm'),
                            }}
                            activeOpacity={0.85}
                            onPress={() => { tap(); setRatingCrop(crop); setReviewStars(5); setReviewFeedback(''); }}
                          >
                            <Ionicons name="star" size={14} color="#ffffff" />
                            <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#ffffff' }}>
                              Done · Rate Dr. {crop.assignedAdvisor?.name?.split(' ')[0] || 'Doctor'}
                            </Text>
                          </TouchableOpacity>
                        ) : (
                          /* Doctor working — show doctor info + secondary options */
                          <View style={{
                            flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
                            backgroundColor: isDark ? 'rgba(16,185,129,0.08)' : '#f0fdf4',
                            borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 8,
                          }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
                              <Ionicons name="medkit" size={14} color={isDark ? '#34d399' : '#15803d'} />
                              <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: isDark ? '#34d399' : '#15803d', flex: 1 }} numberOfLines={1}>
                                Dr. {crop.assignedAdvisor?.name || 'Doctor'}
                              </Text>
                            </View>
                            <View style={{ flexDirection: 'row', gap: 6 }}>
                              <TouchableOpacity
                                onPress={() => { tap(); setAdoptionTargetCrop(crop); setIsSecondOpinionMode(true); }}
                                activeOpacity={0.8}
                                style={{
                                  flexDirection: 'row', alignItems: 'center', gap: 4,
                                  backgroundColor: isDark ? 'rgba(56,189,248,0.12)' : '#e0f2fe',
                                  paddingHorizontal: 9, paddingVertical: 5, borderRadius: RADIUS.sm,
                                }}
                              >
                                <Ionicons name="medkit-outline" size={12} color={isDark ? '#38bdf8' : '#0284c7'} />
                                <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: isDark ? '#38bdf8' : '#0284c7' }}>
                                  2nd Opinion
                                </Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                onPress={() => handleWithdrawCrop(crop.id, crop.cropName)}
                                disabled={withdrawingCropId === crop.id}
                                activeOpacity={0.8}
                                style={{
                                  flexDirection: 'row', alignItems: 'center', gap: 4,
                                  backgroundColor: isDark ? 'rgba(239,68,68,0.12)' : '#fee2e2',
                                  paddingHorizontal: 9, paddingVertical: 5, borderRadius: RADIUS.sm,
                                }}
                              >
                                {withdrawingCropId === crop.id
                                  ? <ActivityIndicator size="small" color="#dc2626" />
                                  : <>
                                      <Ionicons name="unlink-outline" size={12} color="#dc2626" />
                                      <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#dc2626', flexShrink: 1 }} numberOfLines={1}>
                                        Unlink {crop.assignedAdvisor?.name || 'Doctor'}
                                      </Text>
                                    </>
                                }
                              </TouchableOpacity>
                            </View>
                          </View>
                        )
                      ) : isPending ? (
                        /* Pending doctor review — show doctor + cancel */
                        <View style={{
                          flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
                          backgroundColor: isDark ? 'rgba(217,119,6,0.08)' : '#fffbeb',
                          borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 8,
                        }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                            <Ionicons name="hourglass-outline" size={14} color="#d97706" />
                            <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#d97706', flex: 1 }} numberOfLines={1}>
                              Sent to Dr. {crop.assignedAdvisor?.name || 'Doctor'} · Pending
                            </Text>
                          </View>
                          <TouchableOpacity
                            onPress={() => handleCancelAdvisorReview(crop.id)}
                            disabled={cancellingCropId === crop.id}
                            activeOpacity={0.8}
                            style={{
                              paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.sm,
                              backgroundColor: isDark ? 'rgba(239,68,68,0.12)' : '#fee2e2',
                            }}
                          >
                            {cancellingCropId === crop.id
                              ? <ActivityIndicator size="small" color="#dc2626" />
                              : <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#dc2626' }}>Cancel</Text>
                            }
                          </TouchableOpacity>
                        </View>
                      ) : hasFreeSlot ? (
                        /* No doctor, free slot available — primary CTA */
                        <TouchableOpacity
                          style={{
                            flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
                            backgroundColor: '#16a34a', borderRadius: RADIUS.md, paddingVertical: 10,
                            ...premiumShadow('#16a34a', 'sm'),
                          }}
                          activeOpacity={0.85}
                          onPress={() => { tap(); setAdoptionTargetCrop(crop); setIsSecondOpinionMode(false); }}
                        >
                          <Ionicons name="sparkles" size={14} color="#ffffff" />
                          <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#ffffff' }}>
                            Add Free ({activeAdvisors[0].freeSlotsRemaining} left)
                          </Text>
                        </TouchableOpacity>
                      ) : hasDoctor ? (
                        /* No doctor, hired doctor but no free slots — upgrade or add via modal */
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          <TouchableOpacity
                            style={{
                              flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
                              backgroundColor: '#7c3aed', borderRadius: RADIUS.md, paddingVertical: 10,
                            }}
                            activeOpacity={0.85}
                            onPress={() => { tap(); setIsCropCareModalOpen(true); }}
                          >
                            <Ionicons name="trending-up" size={14} color="#ffffff" />
                            <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#ffffff' }}>
                              Upgrade Plan
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={{
                              flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
                              backgroundColor: isDark ? 'rgba(99,102,241,0.15)' : '#ede9fe',
                              borderWidth: 1, borderColor: isDark ? 'rgba(99,102,241,0.3)' : '#c4b5fd',
                              borderRadius: RADIUS.md, paddingVertical: 10,
                            }}
                            activeOpacity={0.85}
                            onPress={() => { tap(); setAdoptionTargetCrop(crop); setIsSecondOpinionMode(false); }}
                          >
                            <Ionicons name="person-add-outline" size={14} color={isDark ? '#a5b4fc' : '#6d28d9'} />
                            <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: isDark ? '#a5b4fc' : '#6d28d9' }}>
                              Add Crop to Care
                            </Text>
                          </TouchableOpacity>
                        </View>
                      ) : isAdminDeclineReview ? (
                        <View style={{
                          flexDirection: 'row', alignItems: 'center', gap: 8,
                          backgroundColor: isDark ? 'rgba(245,158,11,0.1)' : '#fffbeb',
                          borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 9,
                          borderWidth: 1, borderColor: isDark ? 'rgba(245,158,11,0.35)' : '#fde68a',
                        }}>
                          <Ionicons name="shield-half-outline" size={15} color="#d97706" />
                          <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#d97706', flex: 1 }}>
                            Declined by doctor · Admin reviewing
                          </Text>
                        </View>
                      ) : (
                        /* No doctor hired at all — open unified CropCarePlanModal pre-selected for this crop */
                        <TouchableOpacity
                          style={{
                            flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
                            backgroundColor: colors.primary, borderRadius: RADIUS.md, paddingVertical: 10,
                          }}
                          activeOpacity={0.85}
                          onPress={() => {
                            tap();
                            setPreselectedCropId(crop.id);
                            setIsCropCareModalOpen(true);
                          }}
                        >
                          <Ionicons name="person-add-outline" size={14} color="#ffffff" />
                          <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#ffffff' }}>
                            Hire Doctor
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  );
                })}
              </View>
            </View>
          )}

          {/* Withdrawn Crops Section (7-Day Safety Net) */}
          {withdrawnCrops.length > 0 && (
            <View style={{ marginTop: SPACING.md, paddingHorizontal: SPACING.lg }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: SPACING.sm }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="time" size={16} color="#d97706" />
                  <Text style={[styles.sectionTitle, { fontSize: 14, color: isDark ? '#fbbf24' : '#b45309' }]}>
                    Removed Crops (7d Recovery)
                  </Text>
                </View>
                <View style={{ backgroundColor: isDark ? 'rgba(217, 119, 6, 0.2)' : '#fef3c7', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 }}>
                  <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#d97706' }}>
                    {withdrawnCrops.length} {withdrawnCrops.length === 1 ? 'Crop' : 'Crops'}
                  </Text>
                </View>
              </View>
              <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: colors.textMuted, marginBottom: 8 }}>
                Resume doctor care for free within 7 days.
              </Text>

              <View style={{ gap: 8 }}>
                {withdrawnCrops.map((wc) => (
                  <View
                    key={wc.id}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      backgroundColor: isDark ? 'rgba(30, 41, 59, 0.7)' : '#f8fafc',
                      borderColor: isDark ? 'rgba(217, 119, 6, 0.3)' : '#fde68a',
                      borderWidth: 1,
                      borderRadius: RADIUS.md,
                      padding: 10,
                    }}
                  >
                    <View style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
                      <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: colors.text }}>
                        {wc.cropName} {wc.variety ? `(${wc.variety})` : ''}
                      </Text>
                      <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#d97706', marginTop: 2 }}>
                        {wc.daysLeft}d left to resume
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                        backgroundColor: '#10b981',
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: RADIUS.sm,
                      }}
                      activeOpacity={0.8}
                      onPress={() => handleResumeCare(wc.id, wc.cropName)}
                    >
                      <Ionicons name="refresh" size={13} color="#ffffff" />
                      <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#ffffff' }}>
                        Resume
                      </Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            </View>
          )}
        </ScrollView>
      )}

      {!isLoadingSubscription && hireStatus === 'NONE' && advisorIncluded && (
        <ScrollView style={styles.activeScroll} contentContainerStyle={[styles.activeContent, { paddingBottom: 160, paddingHorizontal: 0, paddingTop: 0 }]} showsVerticalScrollIndicator={Platform.OS === 'web'} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
          {headerComponent}
          <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 10, paddingHorizontal: 16 }}>
            <Text style={{ fontSize: 18, fontFamily: FONT.extraBold, color: isDark ? '#ffffff' : '#0f172a', textAlign: 'center', letterSpacing: -0.2 }}>
              {t('chooseAdvisor', 'Choose Your Crop Doctor')}
            </Text>
            <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#475569', textAlign: 'center', marginTop: 4 }}>
              {t('chooseAdvisorSub', 'Pick a verified crop doctor below.')}
            </Text>
          </View>

          {isLoadingAvailableAdvisors ? (
            <ActivityIndicator size="small" color={colors.primary} style={{ alignSelf: 'center', marginTop: 20 }} />
          ) : !availableAdvisors || availableAdvisors.length === 0 ? (
            <Text style={[styles.description, { textAlign: 'center', marginTop: 12, color: isDark ? colors.textMuted : '#334155' }]}>
              No doctors available right now.
            </Text>
          ) : (
            <View style={{ gap: 12, paddingHorizontal: SPACING.lg }}>
              {availableAdvisors.map((advisor) => {
                const isSenior = !!advisor.isSeniorDoctor;
                const designation = 'Crop Doctor';
                const designationIcon = isSenior ? 'medical' : 'leaf';
                const buttonLabel = 'Hire Doctor';

                return (
                  <View
                    key={advisor.id}
                    style={[
                      styles.advisorPickCard,
                      {
                        backgroundColor: isDark ? colors.cardBg : '#ffffff',
                        borderColor: isDark ? colors.cardBorder : '#cbd5e1',
                        borderWidth: 1.5,
                        padding: 12,
                        borderRadius: RADIUS.md,
                      },
                      premiumShadow(isDark ? colors.shadowColor : '#0f172a', 'sm'),
                    ]}
                  >
                    <View style={{ position: 'relative' }}>
                      <Image source={{ uri: resolveMediaUrl(advisor.photoUrl) || FALLBACK_ADVISOR.avatarUrl }} style={styles.advisorAvatar} />
                      <View style={{ position: 'absolute', bottom: -1, right: -1, backgroundColor: isDark ? '#04160c' : '#ffffff', borderRadius: 8, padding: 1 }}>
                        <Ionicons name="checkmark-circle" size={15} color="#10b981" />
                      </View>
                    </View>

                    <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <Text style={[styles.advisorName, { color: isDark ? '#ffffff' : '#0f172a' }]}>{advisor.name}</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: isSenior ? (isDark ? 'rgba(37, 99, 235, 0.2)' : '#eff6ff') : (isDark ? 'rgba(22, 163, 74, 0.2)' : '#f0fdf4'), paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: isSenior ? (isDark ? 'rgba(59, 130, 246, 0.4)' : '#bfdbfe') : (isDark ? 'rgba(74, 222, 128, 0.4)' : '#bbf7d0') }}>
                          <Ionicons name={designationIcon} size={10} color={isSenior ? (isDark ? '#60a5fa' : '#1d4ed8') : (isDark ? '#4ade80' : '#15803d')} />
                          <Text style={{ fontSize: 9.5, fontFamily: FONT.extraBold, color: isSenior ? (isDark ? '#60a5fa' : '#1d4ed8') : (isDark ? '#4ade80' : '#15803d') }}>
                            {designation}
                          </Text>
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: isDark ? 'rgba(234, 179, 8, 0.15)' : '#fef9c3', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 6, borderWidth: 1, borderColor: isDark ? 'rgba(234, 179, 8, 0.3)' : '#fef08a' }}>
                          <Ionicons name="star" size={10} color="#eab308" />
                          <Text style={{ fontSize: 9.5, fontFamily: FONT.extraBold, color: isDark ? '#fef08a' : '#854d0e' }}>
                            {advisor.ratingLabel || (advisor.rating ? `${advisor.rating} ★ (${advisor.ratingCount || 1})` : 'No rating till now')}
                          </Text>
                        </View>
                      </View>

                      <Text style={[styles.advisorSpec, { color: isDark ? colors.textMuted : '#334155' }]} numberOfLines={1}>
                        🔬 {advisor.specialization || FALLBACK_ADVISOR.specialization}
                      </Text>
                    </View>

                    <TouchableOpacity
                      style={[styles.choosePickBtn, { backgroundColor: isSenior ? '#2563eb' : (isDark ? '#00ff87' : '#16a34a'), paddingHorizontal: 12 }]}
                      activeOpacity={0.85}
                      disabled={chooseAdvisor.isPending}
                      onPress={() => handleChooseAdvisor(advisor.id)}
                    >
                      {chooseAdvisor.isPending ? (
                        <ActivityIndicator color={isDark && !isSenior ? '#04160c' : '#ffffff'} size="small" />
                      ) : (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <Ionicons name="person-add-outline" size={13} color={isDark && !isSenior ? '#04160c' : '#ffffff'} />
                          <Text style={[styles.choosePickBtnText, { color: isDark && !isSenior ? '#04160c' : '#ffffff' }]}>{buttonLabel}</Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          )}
        </ScrollView>
      )}

      {hireStatus === 'PENDING' && (
        <ScrollView style={styles.activeScroll} contentContainerStyle={[styles.activeContent, { paddingBottom: 160, paddingHorizontal: 0, paddingTop: 0 }]} showsVerticalScrollIndicator={Platform.OS === 'web'} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
          {headerComponent}
          <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 14, paddingHorizontal: 16 }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: isDark ? 'rgba(217, 119, 6, 0.16)' : '#fef3c7', alignItems: 'center', justifyContent: 'center', marginBottom: 8 }}>
              <Ionicons name="hourglass-outline" size={24} color={isDark ? '#fbbf24' : '#d97706'} />
            </View>
            <Text style={{ fontSize: 17, fontFamily: FONT.extraBold, color: isDark ? '#ffffff' : '#0f172a', textAlign: 'center' }}>Request Sent to Admin</Text>
            <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#475569', textAlign: 'center', marginTop: 4, maxWidth: 360 }}>
              Awaiting admin approval. A doctor will be assigned soon.
            </Text>
            <View style={[styles.pendingChip, { backgroundColor: isDark ? 'rgba(217, 119, 6, 0.15)' : '#fffbeb', borderColor: isDark ? 'rgba(217, 119, 6, 0.3)' : '#fde68a', marginTop: 8 }]}>
              <Ionicons name="time-outline" size={14} color={isDark ? '#fbbf24' : '#b45309'} />
              <Text style={[styles.pendingChipText, { color: isDark ? '#fbbf24' : '#b45309' }]}>Pending Admin Review</Text>
            </View>
          </View>
        </ScrollView>
      )}

      {hireStatus === 'AWAITING_ADVISOR' && (
        <ScrollView style={styles.activeScroll} contentContainerStyle={[styles.activeContent, { paddingBottom: 160, paddingHorizontal: 0, paddingTop: 0 }]} showsVerticalScrollIndicator={Platform.OS === 'web'} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
          {headerComponent}
          <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 14, paddingHorizontal: 16 }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: isDark ? 'rgba(217, 119, 6, 0.16)' : '#fef3c7', alignItems: 'center', justifyContent: 'center', marginBottom: 8 }}>
              <Ionicons name="hourglass-outline" size={24} color={isDark ? '#fbbf24' : '#d97706'} />
            </View>
            <Text style={{ fontSize: 17, fontFamily: FONT.extraBold, color: isDark ? '#ffffff' : '#0f172a', textAlign: 'center' }}>Waiting for {myPendingRequest?.advisor?.name ?? 'Advisor'}</Text>
            <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#475569', textAlign: 'center', marginTop: 4, maxWidth: 360 }}>
              Request sent. Chat and schedules unlock once accepted.
            </Text>
            <View style={[styles.pendingChip, { backgroundColor: isDark ? 'rgba(217, 119, 6, 0.15)' : '#fffbeb', borderColor: isDark ? 'rgba(217, 119, 6, 0.3)' : '#fde68a', marginTop: 8 }]}>
              <Ionicons name="time-outline" size={14} color={isDark ? '#fbbf24' : '#b45309'} />
              <Text style={[styles.pendingChipText, { color: isDark ? '#fbbf24' : '#b45309' }]}>Awaiting Response</Text>
            </View>

            <TouchableOpacity
              style={{
                marginTop: 14,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                backgroundColor: isDark ? 'rgba(220, 38, 38, 0.15)' : '#fef2f2',
                borderWidth: 1,
                borderColor: isDark ? 'rgba(220, 38, 38, 0.3)' : '#fecaca',
                paddingVertical: 10,
                paddingHorizontal: 20,
                borderRadius: RADIUS.pill,
              }}
              disabled={cancelPendingRequest.isPending}
              onPress={handleCancelHireRequest}
            >
              {cancelPendingRequest.isPending ? (
                <ActivityIndicator size="small" color="#dc2626" />
              ) : (
                <>
                  <Ionicons name="close-circle" size={18} color="#dc2626" />
                  <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#dc2626' }}>Cancel Request</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      )}

      {hireStatus === 'ACTIVE' && (
        <ScrollView style={styles.activeScroll} contentContainerStyle={[styles.activeContent, { paddingBottom: 160, paddingHorizontal: 0, paddingTop: 0 }]} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
          {headerComponent}
          <View style={{ paddingHorizontal: SPACING.lg, gap: SPACING.md }}>
            {careSubTab === 'DOCTOR' && (
            <View style={{ marginTop: 4, marginBottom: 2 }}>
              <TouchableOpacity
                activeOpacity={0.85}
                disabled={!canHireNewDoctor}
                onPress={() => {
                  if (!canHireNewDoctor) return;
                  tap();
                  setPreselectedCropId(null);
                  setIsCropCareModalOpen(true);
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  paddingHorizontal: 14,
                  minHeight: 38,
                  paddingVertical: 8,
                  borderRadius: RADIUS.md,
                  backgroundColor: canHireNewDoctor
                    ? '#16a34a'
                    : isDark
                    ? 'rgba(100,116,139,0.28)'
                    : '#e2e8f0',
                  opacity: canHireNewDoctor ? 1 : 0.6,
                }}
              >
                <Ionicons
                  name="person-add"
                  size={14}
                  color={canHireNewDoctor ? '#ffffff' : colors.textMuted}
                />
                <Text
                  style={{
                    fontSize: 12.5,
                    fontFamily: FONT.extraBold,
                    color: canHireNewDoctor ? '#ffffff' : colors.textMuted,
                  }}
                >
                  Hire a New Doctor
                </Text>
              </TouchableOpacity>
            </View>
            )}

            {/* INNER SWITCHER (hidden when parent controls tabs via top Crop Care / Doctors buttons) */}
            {!controlledCareSubTab && (
            <View
              style={{
                flexDirection: 'row',
                backgroundColor: isDark ? 'rgba(0, 0, 0, 0.38)' : '#f1f5f9',
                borderRadius: 12,
                padding: 4,
                gap: 4,
                borderWidth: 1,
                borderColor: isDark ? colors.cardBorder : '#e2e8f0',
              }}
            >
              {[
                { key: 'DOCTOR' as const, label: 'My Doctor', icon: 'medkit-outline' as const },
                { key: 'CROPS' as const, label: `Under Care (${acceptedRealCrops.length})`, icon: 'leaf-outline' as const },
              ].map((tabItem) => {
                const active = careSubTab === tabItem.key;
                return (
                  <TouchableOpacity
                    key={tabItem.key}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      minHeight: 46,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      paddingVertical: 10,
                      paddingHorizontal: 10,
                      borderRadius: 10,
                      backgroundColor: active ? (isDark ? '#10b981' : '#15803d') : 'transparent',
                    }}
                    activeOpacity={0.85}
                    onPress={() => {
                      tap();
                      setCareSubTab(tabItem.key);
                    }}
                  >
                    <Ionicons
                      name={tabItem.icon}
                      size={16}
                      color={active ? '#ffffff' : colors.textMuted}
                    />
                    <Text
                      style={{
                        fontSize: 13,
                        fontFamily: active ? FONT.extraBold : FONT.bold,
                        color: active ? '#ffffff' : colors.textMuted,
                        includeFontPadding: false,
                      }}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.8}
                    >
                      {tabItem.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            )}

            {/* DOCTOR VIEW: SEPARATE ACTIVE DOCTORS & DOCTORS TO HIRE */}
            {careSubTab === 'DOCTOR' && (
              <View
                style={{
                  flexDirection: 'row',
                  gap: 6,
                  padding: 4,
                  borderRadius: 12,
                  backgroundColor: isDark ? 'rgba(0, 0, 0, 0.32)' : '#f1f5f9',
                  borderWidth: 1,
                  borderColor: isDark ? colors.cardBorder : '#e2e8f0',
                }}
              >
                {[
                  { key: 'ACTIVE' as const, label: `Active Doctors (${activeAdvisors.length})`, icon: 'shield-checkmark' as const, color: '#16a34a' },
                  { key: 'HIRE' as const, label: `Hire Doctor (${recommendedUnhiredAdvisors.length})`, icon: 'person-add' as const, color: '#2563eb' },
                ].map((t) => {
                  const isSel = doctorListTab === t.key;
                  return (
                    <TouchableOpacity
                      key={t.key}
                      activeOpacity={0.85}
                      onPress={() => {
                        tap();
                        setDoctorListTab(t.key);
                      }}
                      style={{
                        flex: 1,
                        minWidth: 0,
                        minHeight: 40,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        paddingHorizontal: 8,
                        borderRadius: 9,
                        backgroundColor: isSel ? t.color : 'transparent',
                      }}
                    >
                      <Ionicons name={t.icon} size={14} color={isSel ? '#ffffff' : colors.textMuted} />
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.8}
                        style={{
                          fontSize: 12.5,
                          fontFamily: isSel ? FONT.extraBold : FONT.bold,
                          color: isSel ? '#ffffff' : colors.textMuted,
                        }}
                      >
                        {t.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            {/* TAB 1A: ACTIVE DOCTORS */}
            {careSubTab === 'DOCTOR' && doctorListTab === 'ACTIVE' && (activeAdvisors.length > 0 ? (
              activeAdvisors.map((adv) => (
                <View
                  key={adv.id}
                  style={[
                    styles.advisorCard,
                    {
                      backgroundColor: isDark ? '#07150e' : '#ffffff',
                      borderColor: !isExpired && chatUnread && chatUnread.count > 0
                        ? '#16a34a'
                        : (isDark ? 'rgba(255, 255, 255, 0.1)' : '#e2e8f0'),
                      borderWidth: !isExpired && chatUnread && chatUnread.count > 0 ? 1.5 : 1,
                      borderLeftColor: !isExpired && chatUnread && chatUnread.count > 0 ? '#16a34a' : '#0284c7',
                      borderLeftWidth: 4,
                      borderRadius: 12,
                      padding: 0,
                      marginBottom: 8,
                      overflow: 'hidden',
                    },
                    premiumShadow(!isExpired && chatUnread && chatUnread.count > 0 ? '#16a34a' : '#0284c7', 'sm'),
                  ]}
                >
                  {/* Premium Compact Teal-Blue Doctor Header Strip */}
                  <LinearGradient
                    colors={['#0f766e', '#0369a1']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                      paddingHorizontal: 10,
                      paddingVertical: 7,
                    }}
                  >
                    <View style={{ position: 'relative', flexShrink: 0 }}>
                      <View
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: 19,
                          borderWidth: 1.5,
                          borderColor: 'rgba(255, 255, 255, 0.85)',
                          overflow: 'hidden',
                          backgroundColor: '#e2e8f0',
                        }}
                      >
                        <Image source={{ uri: adv.photoUrl }} style={{ width: '100%', height: '100%' }} />
                      </View>
                      <View
                        style={{
                          position: 'absolute',
                          bottom: -1,
                          right: -1,
                          backgroundColor: '#ffffff',
                          borderRadius: 9,
                          padding: 0.5,
                        }}
                      >
                        <Ionicons name="checkmark-circle" size={14} color="#10b981" />
                      </View>
                    </View>

                    <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text
                          style={{ fontSize: 14.5, fontFamily: FONT.extraBold, color: '#ffffff', flexShrink: 1 }}
                          numberOfLines={1}
                        >
                          {adv.name}
                        </Text>
                        <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: '#4ade80', borderWidth: 1, borderColor: 'rgba(255,255,255,0.6)', flexShrink: 0 }} />
                      </View>

                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        {adv.specialization ? (
                          <View
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 3,
                              backgroundColor: 'rgba(255, 255, 255, 0.2)',
                              paddingHorizontal: 7,
                              paddingVertical: 2,
                              borderRadius: 6,
                              borderWidth: 1,
                              borderColor: 'rgba(255, 255, 255, 0.3)',
                              maxWidth: '100%',
                            }}
                          >
                            <Ionicons name="school-outline" size={10} color="#ffffff" />
                            <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#ffffff' }} numberOfLines={1}>
                              {adv.specialization}
                            </Text>
                          </View>
                        ) : null}

                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 3,
                            backgroundColor: 'rgba(254, 240, 138, 0.22)',
                            paddingHorizontal: 6,
                            paddingVertical: 2,
                            borderRadius: 6,
                            borderWidth: 1,
                            borderColor: 'rgba(254, 240, 138, 0.45)',
                          }}
                        >
                          <Ionicons name="star" size={10} color="#fde047" />
                          <Text style={{ fontSize: 10, fontFamily: FONT.extraBold, color: '#fef9c3' }}>
                            {adv.ratingLabel || (adv.rating ? `${adv.rating} ★` : 'New')}
                          </Text>
                        </View>
                      </View>
                    </View>
                  </LinearGradient>

                  {/* Compact Body */}
                  <View style={{ padding: 8, gap: 5 }}>
                  {/* Plan Quota & Validity Details */}
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                    <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: colors.textMuted }}>
                      Quota:{' '}
                      <Text style={{ fontFamily: FONT.bold, color: colors.text }}>
                        {adv.monthlySupervisedCount ?? adv.supervisedCrops.length}/{adv.monthlyIncludedCrops || 3} Crops
                      </Text>
                    </Text>

                    {activePlanEndDateLabel ? (
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 4,
                          backgroundColor: isExpired
                            ? (isDark ? 'rgba(220,38,38,0.16)' : '#fef2f2')
                            : (isDark ? 'rgba(22, 163, 74, 0.15)' : '#dcfce7'),
                          paddingHorizontal: 8,
                          paddingVertical: 2.5,
                          borderRadius: RADIUS.pill,
                          borderWidth: 1,
                          borderColor: isExpired
                            ? (isDark ? 'rgba(248,113,113,0.35)' : '#fecaca')
                            : (isDark ? 'rgba(74, 222, 128, 0.3)' : '#86efac'),
                        }}
                      >
                        <Ionicons name="calendar-outline" size={10} color={isExpired ? '#dc2626' : '#16a34a'} />
                        <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: isExpired ? (isDark ? '#fca5a5' : '#b91c1c') : '#16a34a' }}>
                          {isExpired ? `Expired: ${activePlanEndDateLabel}` : `Until: ${activePlanEndDateLabel}`}
                        </Text>
                      </View>
                    ) : (adv.freeSlotsRemaining ?? 0) > 0 ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: isDark ? 'rgba(22, 163, 74, 0.15)' : '#dcfce7', paddingHorizontal: 7, paddingVertical: 2, borderRadius: RADIUS.pill, borderWidth: 1, borderColor: isDark ? 'rgba(74, 222, 128, 0.3)' : '#86efac' }}>
                        <Ionicons name="sparkles" size={10} color="#16a34a" />
                        <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#16a34a' }}>
                          {adv.freeSlotsRemaining} Free
                        </Text>
                      </View>
                    ) : (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: isDark ? 'rgba(234, 179, 8, 0.15)' : '#fef3c7', paddingHorizontal: 7, paddingVertical: 2, borderRadius: RADIUS.pill, borderWidth: 1, borderColor: isDark ? 'rgba(234, 179, 8, 0.3)' : '#fde68a' }}>
                        <Ionicons name="alert-circle" size={10} color="#b45309" />
                        <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#b45309' }}>
                          Quota Full ({adv.monthlyIncludedCrops}/{adv.monthlyIncludedCrops})
                        </Text>
                      </View>
                    )}
                    <TouchableOpacity
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: RADIUS.pill,
                        backgroundColor:
                          doctorRenewalTier === 'RESUME_3M'
                            ? '#d97706'
                            : doctorRenewalTier === 'RESET_HIRE'
                              ? '#0284c7'
                              : '#15803d',
                      }}
                      activeOpacity={0.85}
                      onPress={() => {
                        tap();
                        if (doctorRenewalTier === 'RESET_HIRE') {
                          setPreselectedDoctorId(adv.id);
                          setPlanActionType(null);
                          setIsCropCareModalOpen(true);
                        } else {
                          const matchedDoc = (Array.isArray(availableAdvisors) ? availableAdvisors : []).find((a: any) => a.id === adv.id);
                          const currentCap = Number(adv.monthlyIncludedCrops || matchedDoc?.quota?.monthlyIncludedCrops || 0);
                          const subPlansList = Array.isArray(matchedDoc?.monthlySubPlans) ? matchedDoc.monthlySubPlans : [];
                          const hasHigherPlan = subPlansList.some((p: any) => Number(p?.cropsLimit ?? 0) > currentCap);
                          setUpgradeChoiceDoctor({ id: adv.id, name: adv.name, hasHigherPlan });
                        }
                      }}
                    >
                      <Ionicons
                        name={
                          doctorRenewalTier === 'RESET_HIRE'
                            ? 'person-add-outline'
                            : doctorRenewalTier === 'RESUME_3M'
                              ? 'refresh-outline'
                              : 'trending-up-outline'
                        }
                        size={11}
                        color="#ffffff"
                      />
                      <Text style={{ color: '#ffffff', fontSize: 10.5, fontFamily: FONT.bold }}>
                        {doctorRenewalTier === 'RESUME_3M'
                          ? 'Resume'
                          : doctorRenewalTier === 'RESET_HIRE'
                            ? 'Hire'
                            : 'Upgrade'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {doctorRenewalTier !== 'ACTIVE' && (
                    <Text style={{ fontSize: 10.5, fontFamily: FONT.semiBold, color: doctorRenewalTier === 'RESUME_3M' ? '#b45309' : doctorRenewalTier === 'RESET_HIRE' ? '#dc2626' : colors.textMuted }}>
                      {doctorRenewalTier === 'EXTEND_30'
                        ? 'Plan expired within 30 days. Renew monthly.'
                        : doctorRenewalTier === 'RESUME_3M'
                          ? 'Inactive 31–60 days. 3-month resume required.'
                          : 'Inactive 60+ days. Hire doctor again to restart.'}
                    </Text>
                  )}

                  {/* Quota Full Upgrade Recommendation Strip */}
                  {(adv.freeSlotsRemaining ?? 0) <= 0 && (
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        backgroundColor: isDark ? 'rgba(124, 58, 237, 0.12)' : '#f5f3ff',
                        borderColor: isDark ? 'rgba(124, 58, 237, 0.3)' : '#ddd6fe',
                        borderWidth: 1,
                        borderRadius: RADIUS.md,
                        padding: 10,
                        marginTop: 8,
                        gap: 8,
                      }}
                    >
                      <View style={{ flex: 1, minWidth: 180 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <Ionicons name="trending-up" size={13} color="#7c3aed" />
                          <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: isDark ? '#c4b5fd' : '#6d28d9' }}>
                            Upgrade Dr. {adv.name.split(' ')[0]}'s Plan
                          </Text>
                        </View>
                        <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: colors.textMuted, marginTop: 2 }}>
                          Quota full ({adv.monthlySupervisedCount ?? adv.supervisedCrops.length}/{adv.monthlyIncludedCrops}). Upgrade to add more crops.
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={{
                          backgroundColor: '#7c3aed',
                          paddingHorizontal: 12,
                          paddingVertical: 6,
                          borderRadius: RADIUS.sm,
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 4,
                        }}
                        activeOpacity={0.85}
                        onPress={() => {
                          tap();
                          setIsCropCareModalOpen(true);
                        }}
                      >
                        <Ionicons name="sparkles" size={11} color="#ffffff" />
                        <Text style={{ color: '#ffffff', fontSize: 11, fontFamily: FONT.bold }}>Upgrade</Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {/* Supervised crops pill if any */}
                  {adv.supervisedCrops.length > 0 && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                      <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: colors.textMuted }}>Supervised Crops:</Text>
                      {adv.supervisedCrops.map((c) => (
                        <View key={c.id} style={{ backgroundColor: colors.primaryLight, paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.pill, borderWidth: 1, borderColor: colors.cardBorder }}>
                          <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: colors.primary }}>
                            🌾 {c.name} {c.plotName ? `(${c.plotName})` : ''}
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}

                  <View style={[styles.advisorDivider, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : colors.cardBorder, marginVertical: 0 }]} />

                  {/* Advisor Direct Contact Action Bar (Themed) */}
                  {isExpired ? (
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        backgroundColor: isDark ? 'rgba(220,38,38,0.14)' : '#fef2f2',
                        borderColor: isDark ? 'rgba(220,38,38,0.35)' : '#fecaca',
                        borderWidth: 1,
                        borderRadius: RADIUS.sm,
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        marginBottom: 8,
                      }}
                    >
                      <Ionicons name="lock-closed" size={13} color="#dc2626" />
                      <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: isDark ? '#fca5a5' : '#b91c1c', flex: 1 }}>
                        Adopted Doctor · Plan Expired (History Read-Only)
                      </Text>
                    </View>
                  ) : null}

                  <View style={[styles.advisorActionRow, { gap: 6, flexWrap: 'wrap' }]}>
                    {/* Call Request Button (strictly scoped per doctor) */}
                    {(() => {
                      const isThisCallPending = isAdvisorCallPending(adv.id);
                      const isThisCallLoading = requestCall.isPending && requestingAdvisorId === adv.id;
                      return (
                        <TouchableOpacity
                          style={[
                            styles.advisorActionBtn,
                            styles.advisorActionBtnFill,
                            {
                              minWidth: 96,
                              paddingHorizontal: 8,
                              paddingVertical: 9,
                              overflow: 'hidden',
                              backgroundColor: isExpired
                                ? (isDark ? 'rgba(100,116,139,0.12)' : '#f1f5f9')
                                : isThisCallPending
                                  ? (isDark ? 'rgba(16, 185, 129, 0.16)' : '#ecfdf5')
                                  : (isDark ? 'rgba(255, 255, 255, 0.04)' : '#f8fafc'),
                              borderColor: isThisCallPending && !isExpired ? '#10b981' : colors.cardBorder,
                              borderWidth: 1,
                              borderRadius: RADIUS.md,
                              opacity: isExpired ? 0.65 : 1,
                            },
                          ]}
                          activeOpacity={0.85}
                          disabled={!isExpired && (isThisCallLoading || isThisCallPending)}
                          onPress={() => {
                            if (isExpired) {
                              tap();
                              setIsRenewModalOpen(true);
                              return;
                            }
                            handleRequestCall(adv.id);
                          }}
                        >
                          {isThisCallLoading ? (
                            <ActivityIndicator color={colors.primary} size="small" />
                          ) : (
                            <>
                              <Ionicons
                                name={isExpired ? 'lock-closed' : 'call'}
                                size={14}
                                color={isExpired ? '#94a3b8' : isThisCallPending ? '#10b981' : colors.primary}
                              />
                              <Text
                                numberOfLines={1}
                                adjustsFontSizeToFit
                                minimumFontScale={0.78}
                                style={[
                                  styles.advisorActionBtnText,
                                  { flexShrink: 1, fontSize: 11.5, color: isExpired ? '#64748b' : isThisCallPending ? '#10b981' : colors.text },
                                ]}
                              >
                                {isExpired ? 'Call Locked' : isThisCallPending ? 'Requested' : 'Call Request'}
                              </Text>
                            </>
                          )}
                        </TouchableOpacity>
                      );
                    })()}

                    {/* In-App VoIP Call Button */}
                    <TouchableOpacity
                      style={[
                        styles.advisorActionBtn,
                        styles.advisorActionBtnFill,
                        {
                          minWidth: 92,
                          paddingHorizontal: 8,
                          paddingVertical: 9,
                          overflow: 'hidden',
                          backgroundColor: isExpired ? (isDark ? 'rgba(100,116,139,0.12)' : '#f1f5f9') : (isDark ? 'rgba(255, 255, 255, 0.04)' : '#f8fafc'),
                          borderColor: colors.cardBorder,
                          borderWidth: 1,
                          borderRadius: RADIUS.md,
                          opacity: isExpired ? 0.65 : 1,
                        },
                      ]}
                      activeOpacity={0.85}
                      onPress={() => {
                        if (isExpired) {
                          tap();
                          setIsRenewModalOpen(true);
                          return;
                        }
                        handleVoipCall(adv.name, adv.kingId);
                      }}
                    >
                      <Ionicons name={isExpired ? 'lock-closed' : 'headset'} size={14} color={isExpired ? '#94a3b8' : colors.primary} />
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.78}
                        style={[styles.advisorActionBtnText, { flexShrink: 1, fontSize: 11.5, color: isExpired ? '#64748b' : colors.text }]}
                      >
                        {isExpired ? 'SOS Locked' : 'In-App Call'}
                      </Text>
                    </TouchableOpacity>

                    {/* Chat Button (Very Highlighted when unread messages exist; Read-Only history when expired) */}
                    {(() => {
                      const hasUnreadChat = !isExpired && Boolean(chatUnread && chatUnread.count > 0);
                      return (
                        <TouchableOpacity
                          style={[
                            styles.advisorActionBtn,
                            styles.advisorActionBtnFill,
                            {
                              minWidth: 78,
                              paddingHorizontal: 8,
                              paddingVertical: 7,
                              overflow: 'hidden',
                              backgroundColor: hasUnreadChat
                                ? '#16a34a'
                                : (isDark ? 'rgba(255, 255, 255, 0.04)' : '#f8fafc'),
                              borderColor: hasUnreadChat ? '#4ade80' : colors.cardBorder,
                              borderWidth: hasUnreadChat ? 1.5 : 1,
                              borderRadius: RADIUS.md,
                            },
                            hasUnreadChat ? premiumShadow('#16a34a', 'sm') : undefined,
                          ]}
                          activeOpacity={0.85}
                          onPress={() =>
                            router.push({
                              pathname: '/chat-thread/[userId]',
                              params: { userId: adv.id, name: adv.name, ...(isExpired ? { readOnly: '1' } : {}) },
                            } as never)
                          }
                        >
                          <Ionicons name="chatbubble-ellipses" size={14} color={hasUnreadChat ? '#ffffff' : colors.primary} />
                          <Text
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.78}
                            style={[
                              styles.advisorActionBtnText,
                              { flexShrink: 1, fontSize: 11.5, color: hasUnreadChat ? '#ffffff' : colors.text },
                            ]}
                          >
                            {isExpired ? 'Chat History' : hasUnreadChat ? `Chat (${chatUnread?.count})` : 'Chat'}
                          </Text>
                          {hasUnreadChat ? (
                            <View style={{ backgroundColor: '#fde047', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 6 }}>
                              <Text style={{ fontSize: 9, fontFamily: FONT.extraBold, color: '#052e16' }}>NEW</Text>
                            </View>
                          ) : null}
                        </TouchableOpacity>
                      );
                    })()}
                  </View>

                  {isExpired ? (
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                      <TouchableOpacity
                        style={{
                          flex: 1,
                          minWidth: 130,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 6,
                          backgroundColor: '#16a34a',
                          paddingVertical: 10,
                          paddingHorizontal: 12,
                          borderRadius: RADIUS.md,
                        }}
                        activeOpacity={0.85}
                        onPress={() => {
                          tap();
                          setIsRenewModalOpen(true);
                        }}
                      >
                        <Ionicons name="refresh-circle" size={16} color="#ffffff" />
                        <Text style={{ color: '#ffffff', fontSize: 12.5, fontFamily: FONT.bold }}>Renew Same Doctor</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={{
                          flex: 1,
                          minWidth: 130,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 6,
                          backgroundColor: isDark ? 'rgba(56,189,248,0.14)' : '#eff6ff',
                          borderColor: isDark ? 'rgba(56,189,248,0.35)' : '#bfdbfe',
                          borderWidth: 1,
                          paddingVertical: 10,
                          paddingHorizontal: 12,
                          borderRadius: RADIUS.md,
                        }}
                        activeOpacity={0.85}
                        onPress={() => {
                          tap();
                          setPreselectedCropId(null);
                          setIsCropCareModalOpen(true);
                        }}
                      >
                        <Ionicons name="swap-horizontal" size={16} color={isDark ? '#38bdf8' : '#1d4ed8'} />
                        <Text style={{ color: isDark ? '#38bdf8' : '#1d4ed8', fontSize: 12.5, fontFamily: FONT.bold }}>Change Doctor</Text>
                      </TouchableOpacity>
                    </View>
                  ) : null}
                  </View>
                </View>
              ))
            ) : (
              <View style={[styles.advisorCard, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, padding: 14, alignItems: 'center', gap: 8 }]}>
                <Ionicons name="medkit-outline" size={24} color={colors.textMuted} />
                <Text style={{ fontSize: 13.5, fontFamily: FONT.bold, color: colors.text }}>No Active Doctor Yet</Text>
                <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: colors.textMuted, textAlign: 'center' }}>
                  Switch to Hire Doctor to choose a Crop Doctor for your crops.
                </Text>
                <TouchableOpacity
                  style={{ backgroundColor: '#2563eb', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 9 }}
                  activeOpacity={0.85}
                  onPress={() => {
                    tap();
                    setDoctorListTab('HIRE');
                  }}
                >
                  <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#ffffff' }}>Browse Doctors to Hire</Text>
                </TouchableOpacity>
              </View>
            ))}

            {/* TAB 1B: DOCTORS TO HIRE */}
            {careSubTab === 'DOCTOR' && doctorListTab === 'HIRE' && (
              <View style={{ gap: 8, marginTop: 2 }}>
                {isLoadingAvailableAdvisors ? <ActivityIndicator size="small" color={colors.primary} style={{ alignSelf: 'center', marginVertical: 8 }} /> : null}

                {recommendedUnhiredAdvisors.map((doc: any) => {
                  const docPhoto = resolveMediaUrl(doc.photoUrl) || FALLBACK_ADVISOR.avatarUrl;
                  return (
                    <View
                      key={doc.id}
                      style={[
                        styles.advisorCard,
                        {
                          backgroundColor: isDark ? '#07150e' : '#ffffff',
                          borderColor: isDark ? 'rgba(255, 255, 255, 0.1)' : '#e2e8f0',
                          borderLeftColor: '#475569',
                          borderLeftWidth: 4,
                          borderRadius: 14,
                          padding: 0,
                          overflow: 'hidden',
                        },
                        premiumShadow(colors.shadowColor, 'xs'),
                      ]}
                    >
                      <LinearGradient
                        colors={['#334155', '#0f766e']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 10,
                          paddingHorizontal: 12,
                          paddingVertical: 9,
                        }}
                      >
                        <View style={{ position: 'relative', flexShrink: 0 }}>
                          <View
                            style={{
                              width: 44,
                              height: 44,
                              borderRadius: 22,
                              borderWidth: 2,
                              borderColor: 'rgba(255, 255, 255, 0.8)',
                              overflow: 'hidden',
                              backgroundColor: '#e2e8f0',
                            }}
                          >
                            <Image source={{ uri: docPhoto }} style={{ width: '100%', height: '100%' }} />
                          </View>
                          <View style={{ position: 'absolute', bottom: -1, right: -1, backgroundColor: '#ffffff', borderRadius: 9, padding: 0.5 }}>
                            <Ionicons name="checkmark-circle" size={13} color="#10b981" />
                          </View>
                        </View>

                        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                          <Text style={{ fontSize: 14, fontFamily: FONT.extraBold, color: '#ffffff' }} numberOfLines={1}>
                            {doc.name}
                          </Text>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            {doc.specialization ? (
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' }}>
                                <Ionicons name="school-outline" size={10} color="#ffffff" />
                                <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#ffffff' }} numberOfLines={1}>
                                  {doc.specialization}
                                </Text>
                              </View>
                            ) : null}
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(254, 240, 138, 0.22)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: 'rgba(254, 240, 138, 0.45)' }}>
                              <Ionicons name="star" size={10} color="#fde047" />
                              <Text style={{ fontSize: 10, fontFamily: FONT.extraBold, color: '#fef9c3' }}>
                                {doc.ratingLabel || (doc.rating ? `${doc.rating} ★` : 'New')}
                              </Text>
                            </View>
                          </View>
                        </View>
                      </LinearGradient>

                      <View style={{ padding: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5 }}>
                          {Array.isArray(doc.matchedCrops) && doc.matchedCrops.length > 0 ? (
                            doc.matchedCrops.map((cropLabel: string) => (
                              <View
                                key={cropLabel}
                                style={{
                                  backgroundColor: isDark ? 'rgba(16, 185, 129, 0.16)' : '#f0fdf4',
                                  borderColor: isDark ? 'rgba(16, 185, 129, 0.35)' : '#bbf7d0',
                                  borderWidth: 1,
                                  paddingHorizontal: 7,
                                  paddingVertical: 2.5,
                                  borderRadius: 6,
                                }}
                              >
                                <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: isDark ? '#34d399' : '#15803d' }} numberOfLines={1}>
                                  🌾 {cropLabel}
                                </Text>
                              </View>
                            ))
                          ) : doc.allCropsSelected ? (
                            <View
                              style={{
                                backgroundColor: isDark ? 'rgba(16, 185, 129, 0.16)' : '#f0fdf4',
                                borderColor: isDark ? 'rgba(16, 185, 129, 0.35)' : '#bbf7d0',
                                borderWidth: 1,
                                paddingHorizontal: 7,
                                paddingVertical: 2.5,
                                borderRadius: 6,
                              }}
                            >
                              <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: isDark ? '#34d399' : '#15803d' }} numberOfLines={1}>
                                🌾 All Crops
                              </Text>
                            </View>
                          ) : (
                            <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: colors.textMuted }} numberOfLines={1}>
                              {Array.isArray(doc.specializedCategories) && doc.specializedCategories.length > 0
                                ? doc.specializedCategories.slice(0, 2).join(', ')
                                : 'All Crops'}
                            </Text>
                          )}
                        </View>
                        <TouchableOpacity
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 5,
                            backgroundColor: '#16a34a',
                            paddingHorizontal: 14,
                            minHeight: 34,
                            borderRadius: 9,
                            flexShrink: 0,
                          }}
                          activeOpacity={0.85}
                          onPress={() => {
                            tap();
                            setPreselectedCropId(null);
                            setPreselectedDoctorId(doc.id);
                            setIsCropCareModalOpen(true);
                          }}
                        >
                          <Ionicons name="person-add" size={13} color="#ffffff" />
                          <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#ffffff' }} numberOfLines={1}>
                            Hire Doctor
                          </Text>
                        </TouchableOpacity>
                      </View>

                      {/* Active Plans & Min–Max Fee Range Line */}
                      {(() => {
                        const plans: string[] = [];
                        const fees: number[] = [];
                        const pushFee = (val: any) => {
                          const n = Number(val);
                          if (Number.isFinite(n) && n > 0) fees.push(n);
                        };
                        const hasSingle = Boolean(doc.singleConsultationPlanEnabled ?? doc.availablePlans?.singleConsultation);
                        const hasMonthly = Boolean(doc.monthlyPlanEnabled ?? doc.availablePlans?.monthly);
                        const hasSeasonal = Boolean(doc.cropSeasonPlanEnabled ?? doc.availablePlans?.perCrop);
                        if (hasSingle) {
                          plans.push('Single Consult');
                          pushFee(doc.feePerConsultation ?? doc.doctorConsultationFee);
                        }
                        if (hasMonthly) {
                          plans.push('Monthly');
                          pushFee(doc.feeVipMonthly);
                          if (Array.isArray(doc.monthlySubPlans)) {
                            doc.monthlySubPlans.forEach((p: any) => pushFee(p?.fee));
                          }
                        }
                        if (hasSeasonal) {
                          plans.push('Seasonal Crop');
                          pushFee(doc.feePerCropSeason);
                        }
                        if (plans.length === 0) {
                          // Fallback: detect by non-zero fees if enable flags weren't returned
                          const s = Number(doc.feePerConsultation ?? doc.doctorConsultationFee);
                          const m = Number(doc.feeVipMonthly);
                          const c = Number(doc.feePerCropSeason);
                          if (Number.isFinite(s) && s > 0) { plans.push('Single Consult'); fees.push(s); }
                          if (Number.isFinite(m) && m > 0) { plans.push('Monthly'); fees.push(m); }
                          if (Number.isFinite(c) && c > 0) { plans.push('Seasonal Crop'); fees.push(c); }
                        }
                        const minFee = fees.length > 0 ? Math.min(...fees) : null;
                        const maxFee = fees.length > 0 ? Math.max(...fees) : null;
                        const priceText = minFee !== null && maxFee !== null
                          ? (maxFee > minFee
                              ? `₹${minFee.toLocaleString('en-IN')} – ₹${maxFee.toLocaleString('en-IN')}`
                              : `₹${minFee.toLocaleString('en-IN')}`)
                          : null;

                        if (plans.length === 0 && !priceText) return null;

                        return (
                          <View
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              flexWrap: 'wrap',
                              gap: 6,
                              paddingHorizontal: 10,
                              paddingVertical: 7,
                              borderTopWidth: 1,
                              borderTopColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#e2e8f0',
                              backgroundColor: isDark ? 'rgba(255, 255, 255, 0.03)' : '#f8fafc',
                            }}
                          >
                            <Text
                              style={{ fontSize: 10.5, fontFamily: FONT.semiBold, color: colors.textMuted, flex: 1, minWidth: 140 }}
                              numberOfLines={1}
                            >
                              {plans.length > 0 ? plans.join(' · ') : 'Plans Available'}
                            </Text>
                            {priceText ? (
                              <Text
                                style={{ fontSize: 11, fontFamily: FONT.extraBold, color: isDark ? '#34d399' : '#15803d', flexShrink: 0 }}
                                numberOfLines={1}
                              >
                                {priceText}
                              </Text>
                            ) : null}
                          </View>
                        );
                      })()}
                    </View>
                  );
                })}
              </View>
            )}

            {callRequestError ? <Text style={styles.callRequestError}>{callRequestError}</Text> : null}

          {/* RENEWAL ALERT BANNER */}
          {subMetrics.status !== 'ACTIVE' && (
            <View style={[
              styles.renewalBannerBox,
              {
                backgroundColor: isDark ? (isExpired ? 'rgba(220, 38, 38, 0.15)' : 'rgba(217, 119, 6, 0.15)') : (isExpired ? '#fef2f2' : '#fffbeb'),
                borderColor: isDark ? (isExpired ? 'rgba(220, 38, 38, 0.35)' : 'rgba(217, 119, 6, 0.35)') : (isExpired ? '#fca5a5' : '#fde68a'),
              }
            ]}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons
                    name={isExpired ? 'lock-closed' : 'alert-circle'}
                    size={17}
                    color={isExpired ? '#dc2626' : '#b45309'}
                  />
                  <Text style={[styles.renewalBannerTitle, isExpired && { color: '#dc2626' }]}>
                    {isExpired ? 'Plan Expired — Renew to Continue' : 'Plan Expiring Soon'}
                  </Text>
                </View>
                <Text style={[styles.renewalBannerSub, isExpired && { color: '#991b1b' }]}>
                  {isExpired
                    ? `Expired on ${subMetrics.formattedExpiry}. Renew to restore care.`
                    : `Expires ${subMetrics.formattedExpiry} (${subMetrics.diffDays}d left).`}
                </Text>
              </View>

              <TouchableOpacity
                style={[styles.renewBtn, isExpired && { backgroundColor: '#dc2626' }]}
                onPress={() => {
                  tap();
                  setIsRenewModalOpen(true);
                }}
                activeOpacity={0.85}
              >
                <Ionicons name="refresh-circle" size={16} color="#ffffff" />
                <Text style={styles.renewBtnText}>Renew Plan</Text>
              </TouchableOpacity>
            </View>
          )}

          <>
              {/* TAB 2: ACTIVE ADVISORY CROPS & SPRAY SCHEDULE */}
              {careSubTab === 'CROPS' && (
              <View style={[styles.progressCard, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, borderWidth: 1 }, premiumShadow(colors.shadowColor, 'sm')]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                  <Text style={{ fontSize: 16 }}>🟢</Text>
                  <Text style={[styles.progressTitle, { color: colors.text }]}>Active Advisory Crops ({acceptedRealCrops.length})</Text>
                </View>

                {acceptedRealCrops.length > 0 ? (
                  acceptedRealCrops.map((crop) => {
                    const isExpanded = Boolean(expandedCropIds[crop.id]);
                    const displayCropId = crop.cropId || (crop.id?.startsWith('CR-') ? crop.id : `CR-${crop.id?.slice(0, 6).toUpperCase()}`);
                    const stageAccent = '#16a34a';
                    const titleBarGradient: [string, string] = ['#16a34a', '#059669'];
                    const formattedSown = crop.sowingDate
                      ? (() => {
                          const d = new Date(crop.sowingDate);
                          if (Number.isNaN(d.getTime())) return String(crop.sowingDate);
                          const dd = String(d.getDate()).padStart(2, '0');
                          const mm = String(d.getMonth() + 1).padStart(2, '0');
                          const yyyy = d.getFullYear();
                          return `${dd}/${mm}/${yyyy}`;
                        })()
                      : '';
                    return (
                      <View
                        key={crop.id}
                        style={[
                          styles.acceptedPlotCard,
                          {
                            backgroundColor: isDark ? '#07150e' : '#ffffff',
                            borderColor: isDark ? 'rgba(255, 255, 255, 0.1)' : '#e2e8f0',
                            borderLeftColor: stageAccent,
                            borderLeftWidth: 3.5,
                            borderRadius: 12,
                            padding: 0,
                            paddingVertical: 0,
                            paddingHorizontal: 0,
                            overflow: 'hidden',
                            marginBottom: 7,
                          },
                          premiumShadow(stageAccent, 'sm'),
                        ]}
                      >
                        <TouchableOpacity
                          activeOpacity={0.85}
                          onPress={() => {
                            tap();
                            setExpandedCropIds((prev) => ({ ...prev, [crop.id]: !prev[crop.id] }));
                          }}
                        >
                          <LinearGradient
                            colors={titleBarGradient}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              flexWrap: 'nowrap',
                              gap: 6,
                              paddingHorizontal: 10,
                              paddingVertical: 6.5,
                            }}
                          >
                            <View
                              style={{
                                flex: 1,
                                minWidth: 0,
                                flexDirection: 'row',
                                alignItems: 'center',
                                flexWrap: 'nowrap',
                                gap: 6,
                              }}
                            >
                              <View
                                style={{
                                  backgroundColor: 'rgba(255, 255, 255, 0.22)',
                                  paddingHorizontal: 5,
                                  paddingVertical: 1.5,
                                  borderRadius: 5,
                                  borderWidth: 1,
                                  borderColor: 'rgba(255, 255, 255, 0.35)',
                                  flexShrink: 0,
                                }}
                              >
                                <Text style={{ fontSize: 10, fontFamily: FONT.extraBold, color: '#ffffff' }} numberOfLines={1}>
                                  {displayCropId}
                                </Text>
                              </View>
                              <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: '#ffffff', flexShrink: 1 }} numberOfLines={1}>
                                📍 {crop.plot.name}
                                {(crop.variety || crop.cropName) ? ` · ${crop.variety || crop.cropName}` : ''}
                              </Text>
                            </View>
                            <Ionicons
                              name={isExpanded ? 'chevron-up' : 'chevron-down'}
                              size={15}
                              color="#ffffff"
                            />
                          </LinearGradient>

                          {/* Compact Upfront Upcoming Schedule Preview */}
                          <CompactUpcomingSchedulePreview cropCycleId={crop.id} isDark={isDark} />
                        </TouchableOpacity>

                        {isExpanded && (
                        <View style={{ paddingHorizontal: 12, paddingBottom: 12, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.cardBorder, gap: 8 }}>

                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            {(() => {
                              const activeProb = activeProblemByCropId.get(crop.id);
                              const unratedSolvedProb = unratedSolvedProblemByCropId.get(crop.id);

                              return (
                                <TouchableOpacity
                                  style={[
                                    styles.problemReportChip,
                                    activeProb && styles.problemReportChipWaiting,
                                    unratedSolvedProb && styles.problemReportChipSolved,
                                  ]}
                                  activeOpacity={0.85}
                                  onPress={() => {
                                    tap();
                                    if (activeProb) {
                                      setViewingProblem(activeProb);
                                      return;
                                    }
                                    if (unratedSolvedProb) {
                                      setViewingProblem(unratedSolvedProb);
                                      return;
                                    }
                                    if (isExpired) {
                                      showAppToast('Plan expired — renew to submit new crop problems or SOS.', 'info');
                                      setIsRenewModalOpen(true);
                                      return;
                                    }
                                    setSelectedCropForProblem(crop.id);
                                    setProblemHeading('');
                                    setProblemPhotoUris([]);
                                    setProblemPhotoUrls([]);
                                    setProblemDescription('');
                                    setSelectedRealCropId(crop.id);
                                    setIsProblemTreatmentModalOpen(true);
                                  }}
                                >
                                  <Ionicons
                                    name={activeProb ? 'time-outline' : unratedSolvedProb ? 'checkmark-circle' : 'flash'}
                                    size={12}
                                    color={activeProb ? '#b45309' : unratedSolvedProb ? '#15803d' : '#dc2626'}
                                  />
                                  <Text
                                    style={[
                                      styles.problemReportChipText,
                                      activeProb && styles.problemReportChipTextWaiting,
                                      unratedSolvedProb && styles.problemReportChipTextSolved,
                                    ]}
                                  >
                                    {activeProb ? 'Pending' : unratedSolvedProb ? 'Solution' : 'Free SOS'}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })()}

                            <TouchableOpacity
                              style={[
                                styles.problemReportChip,
                                {
                                  borderColor: isDark ? 'rgba(239, 68, 68, 0.4)' : '#fca5a5',
                                  backgroundColor: isDark ? 'rgba(239, 68, 68, 0.1)' : '#fef2f2',
                                },
                              ]}
                              activeOpacity={0.85}
                              disabled={withdrawingCropId === crop.id}
                              onPress={() => handleWithdrawCrop(crop.id, crop.cropName)}
                            >
                              <Ionicons name="unlink-outline" size={12} color="#ef4444" />
                              <Text style={[styles.problemReportChipText, { color: '#ef4444', flexShrink: 1 }]} numberOfLines={1}>
                                {withdrawingCropId === crop.id ? 'Unlinking...' : `Unlink ${crop.assignedAdvisor?.name || 'Doctor'}`}
                              </Text>
                            </TouchableOpacity>
                          </View>

                        {/* Doctor Solution / Prescription History Banner */}
                        {crop.notes?.includes('[DOCTOR_SOLUTION:') && (() => {
                          const match = crop.notes.match(/\[DOCTOR_SOLUTION:[^|]+\|\s*([^|]+)\|\s*([^\]]+)\]/);
                          const solTitle = match ? match[1].trim() : 'Prescribed Advisory Solution';
                          const solDosage = match ? match[2].trim() : '';
                          return (
                            <View style={{
                              backgroundColor: isDark ? 'rgba(16, 185, 129, 0.1)' : '#f0fdf4',
                              borderColor: isDark ? 'rgba(16, 185, 129, 0.3)' : '#86efac',
                              borderWidth: 1,
                              borderRadius: RADIUS.md,
                              padding: 10,
                              marginBottom: 8,
                              gap: 4,
                            }}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                  <Ionicons name="medkit" size={15} color="#16a34a" />
                                  <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: isDark ? '#4ade80' : '#15803d' }}>
                                    Doctor Advisory Prescription
                                  </Text>
                                </View>
                                <View style={{ backgroundColor: isDark ? 'rgba(16, 185, 129, 0.2)' : '#dcfce7', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 12 }}>
                                  <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: '#16a34a' }}>🔒 RESOLVED & SENT</Text>
                                </View>
                              </View>
                              <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: colors.text }}>
                                💊 {solTitle}
                              </Text>
                              {solDosage ? (
                                <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: colors.textMuted, lineHeight: 15 }}>
                                  {solDosage}
                                </Text>
                              ) : null}
                            </View>
                          );
                        })()}

                        <SprayScheduleCards
                          cropCycleId={crop.id}
                          accentColor={colors.primary}
                          onViewDetail={(item) => openSprayItemDetail(item, `${crop.plot.name} (${crop.cropName})`)}
                          onPromptRating={(cId) => {
                            const target = (myCrops ?? []).find((x) => x.id === cId) || crop;
                            if (target) {
                              setRatingCrop(target);
                              setReviewStars(5);
                              setReviewFeedback('');
                            }
                          }}
                        />

                        {/* Doctor Badge */}
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#e2e8f0', flexWrap: 'wrap', gap: 8 }}>
                          {crop.assignedAdvisor ? (
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <Ionicons name="shield-checkmark" size={14} color="#00ff87" />
                              <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: isDark ? '#00ff87' : '#059669' }}>
                                Supervised by Dr. {crop.assignedAdvisor.name} {crop.assignedAdvisor.specialization ? `(${crop.assignedAdvisor.specialization})` : ''}
                              </Text>
                            </View>
                          ) : (
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <Ionicons name="shield-checkmark" size={14} color="#00ff87" />
                              <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: isDark ? '#00ff87' : '#059669' }}>
                                Supervised by {advisorName}
                              </Text>
                            </View>
                          )}
                        </View>
                        </View>
                        )}
                      </View>
                    );
                  })
                ) : (
                  <View style={styles.noAcceptedBox}>
                    <Ionicons name="leaf-outline" size={24} color={colors.textMuted} />
                    <Text style={[styles.noAcceptedText, { color: colors.text }]}>No active crops under care</Text>
                    <Text style={[styles.noAcceptedSub, { color: colors.textMuted }]}>Accepted crops and spray schedules appear here.</Text>
                  </View>
                )}
              </View>
              )}

              {/* SEND CROPS TO DOCTOR (SHOWN BELOW ACTIVE ADVISORY CROPS IN CROP CARE TAB) */}
              {careSubTab === 'CROPS' && (
              <View style={[styles.progressCard, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, borderWidth: 1 }, premiumShadow(colors.shadowColor, 'sm')]}>
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => {
                    tap();
                    setIsReviewSectionExpanded((prev) => !prev);
                  }}
                  style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
                    <Ionicons name="send" size={15} color={colors.primary} />
                    <Text style={[styles.progressTitle, { color: colors.text, flex: 1, flexShrink: 1 }]}>Send Crops to Doctor ({shareableCrops.length})</Text>
                  </View>
                  <Ionicons
                    name={isReviewSectionExpanded ? 'chevron-up' : 'chevron-down'}
                    size={20}
                    color={colors.textMuted}
                  />
                </TouchableOpacity>

                {isReviewSectionExpanded && (
                  <View style={{ marginTop: 10 }}>
                    {shareableCrops.length === 0 ? (
                      <View style={{ padding: 12, backgroundColor: colors.primaryLight, borderRadius: RADIUS.md, borderWidth: 1, borderColor: colors.cardBorder, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Ionicons name="checkmark-circle" size={18} color={colors.primary} />
                        <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: colors.primary, flex: 1 }}>
                          All your crops are already under care.
                        </Text>
                      </View>
                    ) : (
                      shareableCrops.map((crop) => {
                        const advStatus = crop.advisorReviewStatus || 'NONE';
                        const label = `${crop.plot.name} (${crop.cropName})`;
                        const displayCropId = crop.cropId || (crop.id?.startsWith('CR-') ? crop.id : `CR-${crop.id?.slice(0, 6).toUpperCase()}`);
                        const formattedSown = crop.sowingDate
                          ? (() => {
                              const cleaned = crop.sowingDate.replace(/\s*\([^)]*\)/g, '').trim();
                              if (/^\d{2}\/\d{2}\/\d{4}$/.test(cleaned)) return cleaned;
                              const isoMatch = cleaned.match(/^(\d{4})-(\d{2})-(\d{2})/);
                              if (isoMatch) return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
                              const d = new Date(cleaned);
                              if (Number.isNaN(d.getTime())) return cleaned;
                              const dd = String(d.getDate()).padStart(2, '0');
                              const mm = String(d.getMonth() + 1).padStart(2, '0');
                              const yyyy = d.getFullYear();
                              return `${dd}/${mm}/${yyyy}`;
                            })()
                          : '';

                        return (
                          <View
                            key={crop.id}
                            style={[
                              styles.cropShareItem,
                              {
                                backgroundColor: isDark ? '#07150e' : '#ffffff',
                                borderColor: isDark ? 'rgba(255, 255, 255, 0.1)' : '#e2e8f0',
                                borderLeftColor: '#dc2626',
                                borderLeftWidth: 4,
                                borderRadius: 14,
                                padding: 0,
                                paddingVertical: 0,
                                paddingHorizontal: 0,
                                overflow: 'hidden',
                                flexDirection: 'column',
                                alignItems: 'stretch',
                                marginBottom: 8,
                              },
                              premiumShadow('#dc2626', 'sm'),
                            ]}
                          >
                            {/* Full-Width Red Gradient Title Bar */}
                            <LinearGradient
                              colors={['#dc2626', '#b91c1c']}
                              start={{ x: 0, y: 0 }}
                              end={{ x: 1, y: 0 }}
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                flexWrap: 'wrap',
                                columnGap: 6,
                                rowGap: 3,
                                paddingHorizontal: 12,
                                paddingVertical: 9,
                              }}
                            >
                              <View
                                style={{
                                  backgroundColor: 'rgba(255, 255, 255, 0.22)',
                                  paddingHorizontal: 6,
                                  paddingVertical: 2,
                                  borderRadius: 6,
                                  borderWidth: 1,
                                  borderColor: 'rgba(255, 255, 255, 0.35)',
                                  flexShrink: 0,
                                }}
                              >
                                <Text style={{ fontSize: 10.5, fontFamily: FONT.extraBold, color: '#ffffff' }} numberOfLines={1}>
                                  ({displayCropId})
                                </Text>
                              </View>
                              <Text style={{ fontSize: 14, fontFamily: FONT.extraBold, color: '#ffffff', flexShrink: 1 }} numberOfLines={1}>
                                📍 {crop.plot.name}
                              </Text>
                              {(crop.variety || crop.cropName) ? (
                                <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: 'rgba(255, 255, 255, 0.92)', flexShrink: 1 }} numberOfLines={1}>
                                  · {crop.variety || crop.cropName}
                                </Text>
                              ) : null}
                            </LinearGradient>

                            <View style={{ padding: 12, gap: 8 }}>
                              {crop.area ? (
                                <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                                  <View style={{ backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#f8fafc', paddingHorizontal: 8, paddingVertical: 3.5, borderRadius: 8, borderWidth: 1, borderColor: isDark ? 'rgba(255,255,255,0.12)' : '#e2e8f0' }}>
                                    <Text style={{ fontSize: 10.5, fontFamily: FONT.semiBold, color: isDark ? '#e2e8f0' : '#334155' }} numberOfLines={1}>
                                      📐 {crop.area}
                                    </Text>
                                  </View>
                                </View>
                              ) : null}

                            {advStatus === 'NONE' && !crop.notes?.includes('[ADMIN_DECLINE_REVIEW:') && (() => {
                              const hasAnyFreeQuota = activeAdvisors.some((a) => (a.freeSlotsRemaining ?? 0) > 0);
                              return (
                              <View style={{ flexDirection: 'row', gap: 5, alignItems: 'center' }}>
                                {activeAdvisors.length > 0 && hasAnyFreeQuota ? (
                                  <TouchableOpacity
                                    style={[styles.shareBtn, { flex: 1, minWidth: 0, paddingHorizontal: 6, paddingVertical: 8, gap: 4, backgroundColor: '#16a34a' }]}
                                    activeOpacity={0.85}
                                    disabled={submittingCropId === crop.id}
                                    onPress={() => {
                                      tap();
                                      setQuotaPickerCrop({ id: crop.id, label });
                                    }}
                                  >
                                    {submittingCropId === crop.id ? (
                                      <ActivityIndicator color="#ffffff" size="small" />
                                    ) : (
                                      <>
                                        <Ionicons name="sparkles" size={12} color="#ffffff" style={{ flexShrink: 0 }} />
                                        <Text
                                          style={[styles.shareBtnText, { fontSize: 11, flexShrink: 1 }]}
                                          numberOfLines={1}
                                          adjustsFontSizeToFit
                                          minimumFontScale={0.75}
                                        >
                                          Add (Quota)
                                        </Text>
                                      </>
                                    )}
                                  </TouchableOpacity>
                                ) : activeAdvisors.length > 0 && !hasAnyFreeQuota ? (
                                  <TouchableOpacity
                                    style={[styles.shareBtn, { flex: 1, minWidth: 0, paddingHorizontal: 6, paddingVertical: 8, gap: 4, backgroundColor: '#7c3aed' }]}
                                    activeOpacity={0.85}
                                    onPress={() => {
                                      tap();
                                      setIsCropCareModalOpen(true);
                                    }}
                                  >
                                    <Ionicons name="trending-up" size={12} color="#ffffff" style={{ flexShrink: 0 }} />
                                    <Text
                                      style={[styles.shareBtnText, { fontSize: 11, flexShrink: 1 }]}
                                      numberOfLines={1}
                                      adjustsFontSizeToFit
                                      minimumFontScale={0.75}
                                    >
                                      Upgrade Plan
                                    </Text>
                                  </TouchableOpacity>
                                ) : null}

                                {(() => {
                                  const isOtherDrBtn = activeAdvisors.length > 0 && hasAnyFreeQuota;
                                  const isOtherDrDisabled = isOtherDrBtn && recommendedUnhiredAdvisors.length === 0;
                                  return (
                                    <TouchableOpacity
                                      disabled={isOtherDrDisabled}
                                      style={[
                                        styles.shareBtn,
                                        {
                                          flex: 1,
                                          minWidth: 0,
                                          paddingHorizontal: 6,
                                          paddingVertical: 8,
                                          gap: 4,
                                          opacity: isOtherDrDisabled ? 0.48 : 1,
                                          backgroundColor: isOtherDrDisabled
                                            ? (isDark ? 'rgba(148, 163, 184, 0.14)' : '#f1f5f9')
                                            : isOtherDrBtn
                                              ? (isDark ? 'rgba(56, 189, 248, 0.15)' : '#e0f2fe')
                                              : colors.primary,
                                          borderWidth: isOtherDrBtn ? 1 : 0,
                                          borderColor: isOtherDrDisabled
                                            ? (isDark ? '#475569' : '#cbd5e1')
                                            : (isDark ? 'rgba(56, 189, 248, 0.4)' : '#38bdf8'),
                                        },
                                      ]}
                                      activeOpacity={0.8}
                                      onPress={() => {
                                        if (isOtherDrDisabled) return;
                                        tap();
                                        setPreselectedCropId(crop.id);
                                        setIsCropCareModalOpen(true);
                                      }}
                                    >
                                      <Ionicons
                                        name="person-add-outline"
                                        size={12}
                                        style={{ flexShrink: 0 }}
                                        color={
                                          isOtherDrDisabled
                                            ? '#94a3b8'
                                            : isOtherDrBtn
                                              ? (isDark ? '#38bdf8' : '#0284c7')
                                              : '#ffffff'
                                        }
                                      />
                                      <Text
                                        style={[
                                          styles.shareBtnText,
                                          { fontSize: 11, flexShrink: 1 },
                                          isOtherDrDisabled
                                            ? { color: '#94a3b8' }
                                            : isOtherDrBtn && {
                                                color: isDark ? '#38bdf8' : '#0284c7',
                                              },
                                        ]}
                                        numberOfLines={1}
                                        adjustsFontSizeToFit
                                        minimumFontScale={0.75}
                                      >
                                        {isOtherDrBtn ? 'Other Dr' : 'Add to Care'}
                                      </Text>
                                    </TouchableOpacity>
                                  );
                                })()}

                                <TouchableOpacity
                                  style={[
                                    styles.shareBtn,
                                    {
                                      flex: 1,
                                      minWidth: 0,
                                      paddingHorizontal: 6,
                                      paddingVertical: 8,
                                      gap: 4,
                                      backgroundColor: isDark ? 'rgba(56, 189, 248, 0.15)' : '#e0f2fe',
                                      borderWidth: 1,
                                      borderColor: isDark ? 'rgba(56, 189, 248, 0.4)' : '#38bdf8',
                                    },
                                  ]}
                                  activeOpacity={0.8}
                                  onPress={() => {
                                    tap();
                                    setOneTimeTargetCrop(crop);
                                  }}
                                >
                                  <Ionicons name="medkit-outline" size={12} style={{ flexShrink: 0 }} color={isDark ? '#38bdf8' : '#0284c7'} />
                                  <Text
                                    style={[styles.shareBtnText, { fontSize: 11, flexShrink: 1, color: isDark ? '#38bdf8' : '#0284c7' }]}
                                    numberOfLines={1}
                                    adjustsFontSizeToFit
                                    minimumFontScale={0.75}
                                  >
                                    Quick Consult
                                  </Text>
                                </TouchableOpacity>
                              </View>
                              );
                            })()}

                            {crop.notes?.includes('[ADMIN_DECLINE_REVIEW:') ? (
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#fffbeb', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: '#fde68a', maxWidth: '100%', flexShrink: 1 }}>
                                <Ionicons name="shield-half-outline" size={13} color="#d97706" style={{ flexShrink: 0 }} />
                                <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#b45309', flex: 1, minWidth: 0, flexShrink: 1 }}>
                                  Admin Reviewing (Reassigning Doctor or Refund)
                                </Text>
                              </View>
                            ) : advStatus === 'PENDING' ? (
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, width: '100%', minWidth: 0 }}>
                                <View style={styles.pendingBadge}>
                                  <Ionicons name="time-outline" size={13} color="#d97706" style={{ flexShrink: 0 }} />
                                  <Text style={styles.pendingBadgeText}>
                                    Sent to {crop.assignedAdvisor?.name ? `Dr. ${crop.assignedAdvisor.name}` : 'Doctor'} · Waiting 1st Dose
                                  </Text>
                                </View>
                                <TouchableOpacity
                                  style={styles.cancelPendingBtn}
                                  activeOpacity={0.8}
                                  disabled={cancellingCropId === crop.id}
                                  onPress={() => handleCancelAdvisorReview(crop.id)}
                                >
                                  {cancellingCropId === crop.id ? (
                                    <ActivityIndicator color="#dc2626" size="small" />
                                  ) : (
                                    <Ionicons name="close" size={14} color="#dc2626" />
                                  )}
                                </TouchableOpacity>
                              </View>
                            ) : null}

                            {advStatus === 'ACCEPTED' && (
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                {crop.notes?.includes('[REQUIREMENT_COMPLETED') || !!crop.assignedSchedule ? (
                                  crop.notes?.includes('[FARMER_CONFIRMED_REVIEW') ? (
                                    <View
                                      style={{
                                        flexDirection: 'row',
                                        alignItems: 'center',
                                        gap: 5,
                                        backgroundColor: isDark ? 'rgba(14, 165, 233, 0.15)' : '#e0f2fe',
                                        paddingHorizontal: 9,
                                        paddingVertical: 4,
                                        borderRadius: RADIUS.md,
                                        borderWidth: 1,
                                        borderColor: isDark ? 'rgba(14, 165, 233, 0.3)' : '#7dd3fc',
                                        maxWidth: '100%',
                                        flexShrink: 1,
                                      }}
                                    >
                                      <Ionicons name="checkmark-done" size={13} color="#0284c7" style={{ flexShrink: 0 }} />
                                      <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#0284c7', flexShrink: 1 }}>
                                        Requirement Confirmed ✅ · Dr. {crop.assignedAdvisor?.name || 'Doctor'}
                                      </Text>
                                    </View>
                                  ) : (
                                    <TouchableOpacity
                                      style={{
                                        flexDirection: 'row',
                                        alignItems: 'center',
                                        gap: 5,
                                        backgroundColor: '#16a34a',
                                        paddingHorizontal: 12,
                                        paddingVertical: 6,
                                        borderRadius: RADIUS.md,
                                        maxWidth: '100%',
                                        flexShrink: 1,
                                      }}
                                      activeOpacity={0.85}
                                      onPress={() => {
                                        tap();
                                        setRatingCrop(crop);
                                        setReviewStars(5);
                                        setReviewFeedback('');
                                      }}
                                    >
                                      <Ionicons name="star" size={13} color="#ffffff" style={{ flexShrink: 0 }} />
                                      <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#ffffff', flexShrink: 1 }}>
                                        Requirement Completed · Review &amp; Confirm ⭐
                                      </Text>
                                    </TouchableOpacity>
                                  )
                                ) : (
                                  <View
                                    style={{
                                      flexDirection: 'row',
                                      alignItems: 'center',
                                      gap: 5,
                                      backgroundColor: isDark ? 'rgba(16, 185, 129, 0.15)' : '#dcfce7',
                                      paddingHorizontal: 9,
                                      paddingVertical: 5,
                                      borderRadius: RADIUS.md,
                                      borderWidth: 1,
                                      borderColor: isDark ? 'rgba(16, 185, 129, 0.3)' : '#86efac',
                                      maxWidth: '100%',
                                      flexShrink: 1,
                                    }}
                                  >
                                    <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#10b981', flexShrink: 0 }} />
                                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: isDark ? '#34d399' : '#15803d', flexShrink: 1 }}>
                                      👨‍⚕️ Dr. {crop.assignedAdvisor?.name || 'Doctor'} Working on Crop
                                    </Text>
                                  </View>
                                )}
                              </View>
                            )}
                            </View>
                          </View>
                        );
                      })
                    )}
                  </View>
                )}
              </View>
              )}

              {careSubTab === 'DOCTOR' && oneTimeAppointments.length > 0 && (
                <View style={[styles.sectionCard, { marginTop: 14 }]}>
                  <View style={styles.sectionHeader}>
                    <View style={styles.sectionIconBadge}>
                      <Ionicons name="medkit-outline" size={16} color="#38bdf8" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.sectionTitle}>Quick Consultations</Text>
                      <Text style={styles.sectionSubtitle}>
                        One-time checks without assigning your crop
                      </Text>
                    </View>
                  </View>

                  {oneTimeAppointments.map((appt: any) => {
                    const isOpen = appt.status === 'REPORTED' || appt.status === 'UNDER_REVIEW';
                    const isUnderReview = appt.status === 'UNDER_REVIEW';
                    const isClosed = appt.status === 'CLOSED' || appt.status === 'ADVISOR_RESPONDED' || appt.status === 'RESOLVED';
                    const isCancelled = appt.status === 'CANCELLED';

                    const baseRemindMs = new Date(appt.lastReminderAt || appt.createdAt).getTime();
                    const twoHoursMs = 2 * 60 * 60 * 1000;
                    const canRemind = isOpen && Date.now() - baseRemindMs >= twoHoursMs;

                    const twentyFourHoursMs = 24 * 60 * 60 * 1000;
                    const canCancelRefund = isOpen && Date.now() - new Date(appt.createdAt).getTime() >= twentyFourHoursMs;

                    const statusLabel = isUnderReview
                      ? 'Request Under Review'
                      : isClosed
                        ? 'Prescription Sent • Closed'
                        : isCancelled
                          ? 'Cancelled & Refunded'
                          : 'Waiting for Doctor';

                    const statusColor = isUnderReview
                      ? '#38bdf8'
                      : isClosed
                        ? '#10b981'
                        : isCancelled
                          ? '#f87171'
                          : '#f59e0b';

                    return (
                      <View
                        key={appt.id}
                        style={{
                          marginTop: 10,
                          padding: 12,
                          borderRadius: RADIUS.lg,
                          backgroundColor: isDark ? 'rgba(15, 23, 42, 0.7)' : '#f8fafc',
                          borderWidth: 1,
                          borderColor: isDark ? 'rgba(148, 163, 184, 0.2)' : '#e2e8f0',
                        }}
                      >
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: isDark ? '#f8fafc' : '#0f172a', flex: 1 }}>
                            {appt.cropCycle?.cropName ? `${appt.cropCycle.cropName} — ` : ''}{appt.title}
                          </Text>
                          <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.pill, backgroundColor: `${statusColor}22` }}>
                            <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: statusColor }}>{statusLabel}</Text>
                          </View>
                        </View>

                        <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: isDark ? '#94a3b8' : '#475569', marginTop: 4 }}>
                          Doctor: Dr. {appt.assignedAdvisor?.name || 'Assigned Doctor'}
                        </Text>

                        {(() => {
                          const doctorAudio = (appt.photos || []).find(
                            (p: any) => p.caption === 'ADVISOR_SOLUTION_AUDIO',
                          );
                          const hasSolution = Boolean(appt.advisorResponse || appt.recommendedProduct || doctorAudio);
                          if (!hasSolution) return null;
                          return (
                            <View style={{ marginTop: 8, padding: 8, borderRadius: RADIUS.md, backgroundColor: isDark ? 'rgba(16, 185, 129, 0.1)' : '#ecfdf5' }}>
                              <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#10b981' }}>Prescription & Remedy:</Text>
                              {appt.advisorResponse ? (
                                <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: isDark ? '#e2e8f0' : '#0f172a', marginTop: 2 }}>
                                  {appt.advisorResponse}
                                </Text>
                              ) : null}
                              {appt.recommendedProduct ? (
                                <View style={{ marginTop: 6, gap: 4 }}>
                                  <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: isDark ? '#38bdf8' : '#0284c7' }}>
                                    🧪 {t('recommendedDoseItems', 'Recommended Dose Items:')}
                                  </Text>
                                  <View style={{ gap: 6 }}>
                                    {appt.recommendedProduct
                                      .split(',')
                                      .map((part: string) => part.trim())
                                      .filter(Boolean)
                                      .map((itemText: string, idx: number) => {
                                        const m = itemText.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
                                        const cleanName = (m ? m[1] : itemText).trim();
                                        const tpl = (advisorDoseItems || []).find(
                                          (d) => d.item.trim().toLowerCase() === cleanName.toLowerCase(),
                                        );
                                        const itemPhoto = tpl?.photoUrl ? resolveMediaUrl(tpl.photoUrl) || tpl.photoUrl : null;
                                        return (
                                          <View
                                            key={`${appt.id}_rec_${idx}`}
                                            style={{
                                              flexDirection: 'row',
                                              alignItems: 'center',
                                              gap: 8,
                                              paddingHorizontal: 8,
                                              paddingVertical: 6,
                                              borderRadius: RADIUS.sm,
                                              backgroundColor: isDark ? 'rgba(56, 189, 248, 0.14)' : '#e0f2fe',
                                              borderWidth: 1,
                                              borderColor: isDark ? 'rgba(56, 189, 248, 0.35)' : '#7dd3fc',
                                            }}
                                          >
                                            {itemPhoto ? (
                                              <TouchableOpacity onPress={() => setViewingProblemPhoto(itemPhoto)}>
                                                <Image
                                                  source={{ uri: itemPhoto }}
                                                  style={{ width: 34, height: 34, borderRadius: 6, borderWidth: 1, borderColor: '#7dd3fc' }}
                                                  resizeMode="cover"
                                                />
                                              </TouchableOpacity>
                                            ) : null}
                                            <Text style={{ flex: 1, fontSize: 11.5, fontFamily: FONT.bold, color: isDark ? '#bae6fd' : '#0369a1' }}>
                                              • {itemText}
                                            </Text>
                                          </View>
                                        );
                                      })}
                                  </View>
                                </View>
                              ) : null}
                              {doctorAudio ? (
                                <View style={{ marginTop: 8 }}>
                                  <CropRemarksSection
                                    readOnly={true}
                                    audioOnly={true}
                                    maxAudioSeconds={120}
                                    headingLabel={t('doctorVoiceSolution', 'Doctor Voice Solution')}
                                    remarksText=""
                                    audioUri={resolveMediaUrl(doctorAudio.photoUrl) || doctorAudio.photoUrl}
                                    cropName={appt.cropCycle?.cropName || 'Crop'}
                                  />
                                </View>
                              ) : null}
                            </View>
                          );
                        })()}

                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                          {isOpen && (
                            <TouchableOpacity
                              style={{
                                paddingHorizontal: 10,
                                paddingVertical: 6,
                                borderRadius: RADIUS.md,
                                backgroundColor: canRemind ? 'rgba(245, 158, 11, 0.16)' : 'rgba(148, 163, 184, 0.12)',
                                borderWidth: 1,
                                borderColor: canRemind ? '#f59e0b' : 'rgba(148, 163, 184, 0.25)',
                              }}
                              disabled={remindCropProblem.isPending}
                              onPress={async () => {
                                tap();
                                try {
                                  await remindCropProblem.mutateAsync(appt.id);
                                  const msg = 'Urgent reminder sent to the doctor.';
                                  Platform.OS === 'web' ? showAppToast(msg, 'info') : showAlert('Reminder Sent', msg);
                                } catch (err: any) {
                                  const msg = err?.response?.data?.message || err?.message || 'Reminder available after 2 hours.';
                                  Platform.OS === 'web' ? showAppToast(msg, 'info') : showAlert('Reminder', msg);
                                }
                              }}
                            >
                              <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: canRemind ? '#f59e0b' : '#94a3b8' }}>
                                {canRemind ? 'Send Urgent Reminder' : 'Reminder (After 2h)'}
                              </Text>
                            </TouchableOpacity>
                          )}

                          {isOpen && (
                            <TouchableOpacity
                              style={{
                                paddingHorizontal: 10,
                                paddingVertical: 6,
                                borderRadius: RADIUS.md,
                                backgroundColor: canCancelRefund ? 'rgba(239, 68, 68, 0.16)' : 'rgba(148, 163, 184, 0.12)',
                                borderWidth: 1,
                                borderColor: canCancelRefund ? '#ef4444' : 'rgba(148, 163, 184, 0.25)',
                              }}
                              disabled={cancelRefundCropProblem.isPending}
                              onPress={async () => {
                                tap();
                                try {
                                  await cancelRefundCropProblem.mutateAsync(appt.id);
                                  const msg = 'Appointment cancelled and refund processed to your wallet.';
                                  Platform.OS === 'web' ? showAppToast(msg, 'info') : showAlert('Cancelled & Refunded', msg);
                                } catch (err: any) {
                                  const msg = err?.response?.data?.message || err?.message || 'Cancel & Refund available after 24 hours.';
                                  Platform.OS === 'web' ? showAppToast(msg, 'info') : showAlert('Cancel & Refund', msg);
                                }
                              }}
                            >
                              <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: canCancelRefund ? '#ef4444' : '#94a3b8' }}>
                                {canCancelRefund ? 'Cancel & Refund' : 'Cancel & Refund (After 24h)'}
                              </Text>
                            </TouchableOpacity>
                          )}

                          {isClosed && !appt.farmerRating && (
                            <TouchableOpacity
                              style={{
                                paddingHorizontal: 10,
                                paddingVertical: 6,
                                borderRadius: RADIUS.md,
                                backgroundColor: '#10b981',
                              }}
                              onPress={() => {
                                tap();
                                setViewingProblem(appt);
                                setFarmerRatingVal(5);
                                setFarmerFeedbackVal('');
                              }}
                            >
                              <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#ffffff' }}>
                                Rate Doctor
                              </Text>
                            </TouchableOpacity>
                          )}

                          {appt.farmerRating ? (
                            <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#f59e0b', alignSelf: 'center' }}>
                              Rated {appt.farmerRating}/5 ★
                            </Text>
                          ) : null}
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </>

            <RenewModal visible={isRenewModalOpen} onClose={() => setIsRenewModalOpen(false)} />
          </View>
        </ScrollView>
      )}

      {/* PLOT-SPECIFIC CROP PROBLEM REQUEST MODAL */}
      <Modal visible={isProblemTreatmentModalOpen} transparent animationType="slide" onRequestClose={() => setIsProblemTreatmentModalOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { maxHeight: '90%', backgroundColor: isDark ? '#061a0e' : '#ffffff', borderColor: isDark ? 'rgba(0, 255, 135, 0.25)' : '#cbd5e1', borderWidth: 1 }]}>
            <View style={styles.modalHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.modalTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>Instant Crop SOS</Text>
                <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: isDark ? '#94a3b8' : '#64748b' }}>
                  Free emergency check for your crop
                </Text>
              </View>
              <TouchableOpacity style={[styles.closeBtn, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#f1f5f9' }]} onPress={() => setIsProblemTreatmentModalOpen(false)}>
                <Ionicons name="close" size={20} color="#475569" />
              </TouchableOpacity>
            </View>

            {/* Continuous Care Free SOS Banner */}
            <View style={{
              backgroundColor: isDark ? 'rgba(16, 185, 129, 0.12)' : '#ecfdf5',
              borderWidth: 1,
              borderColor: isDark ? 'rgba(52, 211, 153, 0.35)' : '#a7f3d0',
              borderRadius: RADIUS.md,
              padding: 10,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              marginTop: 4,
              marginBottom: 4,
            }}>
              <Ionicons name="shield-checkmark" size={20} color="#10b981" />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: isDark ? '#34d399' : '#065f46' }}>
                  Free Under Doctor Care
                </Text>
                <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: isDark ? '#94a3b8' : '#047857' }}>
                  Sent directly to your assigned doctor at no extra fee.
                </Text>
              </View>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingVertical: 8 }}>
              {(!selectedCropForProblem && (myCrops?.length ?? 0) > 1) && (
                <View style={{ gap: 6 }}>
                  <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: '#0f172a' }}>
                    Which Crop? *
                  </Text>
                  <View style={{ gap: 6 }}>
                    {myCrops!.map((crop) => {
                      const isSelected = selectedRealCropId === crop.id;
                      return (
                        <TouchableOpacity
                          key={crop.id}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: 10,
                            borderRadius: RADIUS.md,
                            borderWidth: 1.5,
                            borderColor: isSelected ? '#dc2626' : '#cbd5e1',
                            backgroundColor: isSelected ? '#fff1f2' : '#ffffff',
                          }}
                          activeOpacity={0.85}
                          onPress={() => {
                            tap();
                            setSelectedRealCropId(crop.id);
                          }}
                        >
                          <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: isSelected ? '#dc2626' : '#0f172a', flex: 1 }}>
                            📍 {crop.plot.name} (ID: {crop.cropId || (crop.id?.startsWith('CR-') ? crop.id : `CR-${crop.id?.slice(0, 6).toUpperCase()}`)}) · 🌾 {crop.cropName}
                          </Text>
                          {isSelected && <Ionicons name="checkmark-circle" size={16} color="#dc2626" />}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}

              <View style={{ gap: 6 }}>
                <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: '#0f172a' }}>
                  Problem Heading
                </Text>
                <TextInput
                  style={{
                    borderWidth: 1.5,
                    borderColor: '#cbd5e1',
                    borderRadius: RADIUS.md,
                    padding: 10,
                    fontSize: 13,
                    fontFamily: FONT.medium,
                    color: '#0f172a',
                    backgroundColor: '#ffffff',
                  }}
                  placeholder="e.g. Yellow leaves (Max 20 letters)"
                  placeholderTextColor="#94a3b8"
                  maxLength={20}
                  value={problemHeading}
                  onChangeText={setProblemHeading}
                />
                <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: '#64748b' }}>
                  {problemHeading.length}/20 characters max
                </Text>
              </View>

              <View style={{ gap: 6 }}>
                <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: colors.text }}>
                  Describe Problem *
                </Text>
                <TextInput
                  style={{
                    borderWidth: 1.5,
                    borderColor: problemDescription.trim().length >= 30 ? colors.cardBorder : '#fca5a5',
                    borderRadius: RADIUS.md,
                    padding: 12,
                    fontSize: 13,
                    fontFamily: FONT.medium,
                    color: colors.text,
                    backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : '#ffffff',
                    minHeight: 90,
                    textAlignVertical: 'top',
                  }}
                  placeholder="Describe leaf color, spots, pests, or wilting..."
                  placeholderTextColor="#94a3b8"
                  value={problemDescription}
                  onChangeText={setProblemDescription}
                  multiline
                />
                <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: (problemDescription.trim().length >= 30 || Boolean(problemAudioUri)) ? '#16a34a' : '#dc2626' }}>
                  {problemAudioUri ? 'Voice message attached (typing optional)' : `${problemDescription.trim().length}/30 min characters (or record voice below)`}
                </Text>
              </View>

              {/* Voice Message Recorder for Farmers */}
              <View style={{ gap: 6 }}>
                <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: colors.text }}>
                  🎙️ Voice Message (Speak Instead of Typing)
                </Text>
                <CropRemarksSection
                  remarksText={problemDescription}
                  onChangeRemarksText={setProblemDescription}
                  audioUri={problemAudioUri}
                  onChangeAudioUri={setProblemAudioUri}
                  cropName={targetPlotForProblem?.cropName || 'Crop'}
                  fieldName={targetPlotForProblem?.plot?.name || 'Plot'}
                />
              </View>

              <View style={{ gap: 6 }}>
                <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: '#0f172a' }}>
                  Crop & Problem Photos
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, backgroundColor: '#fff1f2', padding: 10, borderRadius: RADIUS.md, borderWidth: 1.5, borderColor: '#fca5a5' }}>
                  {problemPhotoUris.map((uri, idx) => (
                    <View key={idx} style={{ position: 'relative' }}>
                      <Image source={{ uri }} style={{ width: 56, height: 56, borderRadius: RADIUS.sm }} />
                      <TouchableOpacity
                        style={{
                          position: 'absolute',
                          top: -6,
                          right: -6,
                          backgroundColor: '#dc2626',
                          width: 18,
                          height: 18,
                          borderRadius: 9,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                        onPress={() => removeProblemPhoto(idx)}
                      >
                        <Ionicons name="close" size={11} color="#ffffff" />
                      </TouchableOpacity>
                    </View>
                  ))}

                  <View style={{ flex: 1 }}>
                    {selectedCropForProblem && (
                      <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#dc2626' }} numberOfLines={1}>
                        📍 {targetPlotForProblem?.plot?.name} · 🌾 {targetPlotForProblem?.cropName}
                      </Text>
                    )}
                    {problemPhotoUrls.length < 3 && (
                      <TouchableOpacity
                        style={{ backgroundColor: '#dc2626', paddingHorizontal: 12, paddingVertical: 7, borderRadius: RADIUS.sm, opacity: isUploadingProblemPhoto ? 0.6 : 1, marginTop: 4, alignSelf: 'flex-start' }}
                        disabled={isUploadingProblemPhoto}
                        onPress={pickProblemPhoto}
                      >
                        <Text style={{ color: '#fff', fontSize: 11.5, fontFamily: FONT.bold }}>
                          {isUploadingProblemPhoto ? 'Uploading...' : `+ Add Photo (${problemPhotoUrls.length}/3)`}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
                {problemPhotoUrls.length === 0 && (
                  <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: '#dc2626' }}>
                    * Upload at least 1 photo (up to 3 photos allowed).
                  </Text>
                )}
              </View>
            </ScrollView>

            <TouchableOpacity
              style={[
                styles.modalSubmitBtn,
                {
                  backgroundColor:
                    problemPhotoUrls.length > 0 && (problemDescription.trim().length >= 30 || Boolean(problemAudioUri)) && !createCropProblem.isPending
                      ? '#dc2626'
                      : '#94a3b8',
                  marginTop: 10,
                },
              ]}
              activeOpacity={0.85}
              disabled={createCropProblem.isPending}
              onPress={handleApplyProblemRemedy}
            >
              {createCropProblem.isPending ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Ionicons name="send" size={16} color="#ffffff" />
              )}
              <Text style={styles.modalSubmitBtnText}>
                {createCropProblem.isPending ? 'Sending SOS...' : 'Send SOS Alert'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* FARMER VIEWING PROBLEM DETAIL MODAL */}
      <Modal
        visible={!!viewingProblem}
        transparent
        animationType="slide"
        onRequestClose={() => setViewingProblem(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { maxHeight: '90%' }]}>
            <View style={styles.modalHeaderRow}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <Text style={[styles.modalTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>Crop Issue Details</Text>
                  {viewingProblem && (
                    <View
                      style={{
                        backgroundColor:
                          viewingProblem.status === 'REPORTED' || viewingProblem.status === 'UNDER_REVIEW'
                            ? '#fef3c7'
                            : '#dcfce7',
                        paddingHorizontal: 8,
                        paddingVertical: 3,
                        borderRadius: RADIUS.pill,
                        borderWidth: 1,
                        borderColor:
                          viewingProblem.status === 'REPORTED' || viewingProblem.status === 'UNDER_REVIEW'
                            ? '#fde68a'
                            : '#86efac',
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 10.5,
                          fontFamily: FONT.bold,
                          color:
                            viewingProblem.status === 'REPORTED' || viewingProblem.status === 'UNDER_REVIEW'
                              ? '#b45309'
                              : '#15803d',
                        }}
                      >
                        {viewingProblem.status === 'REPORTED' || viewingProblem.status === 'UNDER_REVIEW'
                          ? '⌛ Waiting Advisor Response'
                          : '✅ Advisor Responded'}
                      </Text>
                    </View>
                  )}
                </View>
                <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: theme.primary, marginTop: 2 }}>
                  🌾 Crop: {viewingProblem?.cropCycle?.cropName || 'Farm Crop'}
                </Text>
              </View>
              <TouchableOpacity style={[styles.closeBtn, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#f1f5f9' }]} onPress={() => setViewingProblem(null)}>
                <Ionicons name="close" size={20} color="#475569" />
              </TouchableOpacity>
            </View>

            <View style={{ height: 1, backgroundColor: '#e2e8f0', marginVertical: 10 }} />

            {viewingProblem ? (
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingBottom: 10 }}>
                <View style={{ backgroundColor: '#f8fafc', padding: 12, borderRadius: RADIUS.md, borderWidth: 1, borderColor: '#e2e8f0', gap: 6 }}>
                  <Text style={{ fontSize: 14, fontFamily: FONT.extraBold, color: '#0f172a' }}>
                    📌 {viewingProblem.title}
                  </Text>
                  <Text style={{ fontSize: 12.5, fontFamily: FONT.medium, color: '#334155', lineHeight: 18 }}>
                    {viewingProblem.description}
                  </Text>
                </View>

                {(() => {
                  const allPhotos = viewingProblem.photos || [];
                  const isAudioCaption = (p: any) =>
                    p.caption === 'ADVISOR_SOLUTION_AUDIO' ||
                    p.caption === 'Farmer Voice Note' ||
                    /\.(mp3|m4a|wav|ogg|aac|opus)(\?|$)/i.test(p.photoUrl || '');
                  const diseasePhotos = allPhotos.filter((p: any) => !isAudioCaption(p));
                  const isPlayableRemoteOrLocal = (u?: string | null) => {
                    if (!u) return false;
                    const resolved = resolveMediaUrl(u) || u;
                    return !/^(file|content|ph):/i.test(resolved);
                  };
                  const farmerVoice = allPhotos.find(
                    (p: any) => p.caption === 'Farmer Voice Note' && isPlayableRemoteOrLocal(p.photoUrl),
                  );
                  return (
                    <>
                      {diseasePhotos.length > 0 ? (
                        <View style={{ gap: 6 }}>
                          <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#0f172a' }}>
                            📷 Attached Disease Photos ({diseasePhotos.length}):
                          </Text>
                          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                            {diseasePhotos.map((p: { id?: string; photoUrl: string }, idx: number) => {
                              const fullUrl = resolveMediaUrl(p.photoUrl);
                              return (
                                <TouchableOpacity
                                  key={p.id || idx}
                                  activeOpacity={0.85}
                                  onPress={() => fullUrl && setViewingProblemPhoto(fullUrl)}
                                  style={{ position: 'relative', borderRadius: RADIUS.md, overflow: 'hidden', borderWidth: 1.5, borderColor: '#cbd5e1' }}
                                >
                                  <Image source={{ uri: fullUrl }} style={{ width: 90, height: 90 }} />
                                  <View style={{ position: 'absolute', bottom: 4, right: 4, backgroundColor: 'rgba(0,0,0,0.65)', paddingHorizontal: 5, paddingVertical: 2, borderRadius: 10, flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                                    <Ionicons name="expand" size={11} color="#ffffff" />
                                    <Text style={{ color: '#fff', fontSize: 9, fontFamily: FONT.bold }}>Zoom</Text>
                                  </View>
                                </TouchableOpacity>
                              );
                            })}
                          </ScrollView>
                        </View>
                      ) : null}
                      {farmerVoice ? (
                        <CropRemarksSection
                          readOnly={true}
                          audioOnly={true}
                          maxAudioSeconds={120}
                          headingLabel="Your Voice Note"
                          remarksText=""
                          audioUri={resolveMediaUrl(farmerVoice.photoUrl) || farmerVoice.photoUrl}
                          cropName={viewingProblem.cropCycle?.cropName || 'Crop'}
                        />
                      ) : null}
                    </>
                  );
                })()}

                {(() => {
                  const doctorAudio = (viewingProblem.photos || []).find(
                    (p: any) =>
                      p.caption === 'ADVISOR_SOLUTION_AUDIO' &&
                      !/^(file|content|ph):/i.test(resolveMediaUrl(p.photoUrl) || p.photoUrl || ''),
                  );
                  const hasSolution = Boolean(viewingProblem.advisorResponse || viewingProblem.recommendedProduct || doctorAudio);
                  if (!hasSolution) return null;
                  return (
                    <View style={{ backgroundColor: '#f0fdf4', padding: 12, borderRadius: RADIUS.md, borderWidth: 1.5, borderColor: '#86efac', gap: 8 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Ionicons name="checkmark-circle" size={18} color="#16a34a" />
                        <Text style={{ fontSize: 13.5, fontFamily: FONT.extraBold, color: '#15803d' }}>
                          👨‍🌾 Advisor Solution & Prescription:
                        </Text>
                      </View>
                      {viewingProblem.advisorResponse ? (
                        <Text style={{ fontSize: 12.5, fontFamily: FONT.medium, color: '#166534', lineHeight: 18 }}>
                          {viewingProblem.advisorResponse}
                        </Text>
                      ) : null}

                      {viewingProblem.recommendedProduct ? (
                        <View style={{ gap: 4 }}>
                          <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#0369a1' }}>
                            🧪 {t('recommendedDoseItems', 'Recommended Dose Items:')}
                          </Text>
                          <View style={{ gap: 6 }}>
                            {viewingProblem.recommendedProduct
                              .split(',')
                              .map((part: string) => part.trim())
                              .filter(Boolean)
                              .map((itemText: string, idx: number) => {
                                const m = itemText.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
                                const cleanName = (m ? m[1] : itemText).trim();
                                const tpl = (advisorDoseItems || []).find(
                                  (d) => d.item.trim().toLowerCase() === cleanName.toLowerCase(),
                                );
                                const itemPhoto = tpl?.photoUrl ? resolveMediaUrl(tpl.photoUrl) || tpl.photoUrl : null;
                                const parseAlt = (raw?: string | null) => {
                                  if (!raw) return null;
                                  const imgM = raw.match(/\[IMG:([^\]]+)\]/);
                                  const pUrl = imgM?.[1]?.trim() ? resolveMediaUrl(imgM[1].trim()) || imgM[1].trim() : null;
                                  const name = raw.replace(/\s*\[IMG:[^\]]+\]/g, '').trim();
                                  return name ? { name, photoUrl: pUrl } : null;
                                };
                                const alts = [parseAlt(tpl?.alternative1), parseAlt(tpl?.alternative2)].filter(Boolean) as Array<{ name: string; photoUrl: string | null }>;
                                return (
                                  <View
                                    key={`prob_rec_${idx}`}
                                    style={{
                                      padding: 8,
                                      borderRadius: RADIUS.sm,
                                      backgroundColor: '#e0f2fe',
                                      borderWidth: 1,
                                      borderColor: '#7dd3fc',
                                      gap: 6,
                                    }}
                                  >
                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                      {itemPhoto ? (
                                        <TouchableOpacity onPress={() => setViewingProblemPhoto(itemPhoto)}>
                                          <Image
                                            source={{ uri: itemPhoto }}
                                            style={{ width: 42, height: 42, borderRadius: 8, borderWidth: 1, borderColor: '#38bdf8' }}
                                            resizeMode="cover"
                                          />
                                        </TouchableOpacity>
                                      ) : null}
                                      <Text style={{ flex: 1, fontSize: 12, fontFamily: FONT.extraBold, color: '#0369a1' }}>
                                        • {itemText}
                                      </Text>
                                    </View>
                                    {alts.length > 0 ? (
                                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingLeft: 4 }}>
                                        {alts.map((alt, aIdx) => (
                                          <TouchableOpacity
                                            key={aIdx}
                                            activeOpacity={alt.photoUrl ? 0.8 : 1}
                                            onPress={() => alt.photoUrl && setViewingProblemPhoto(alt.photoUrl)}
                                            style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#ffffff', paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6, borderWidth: 1, borderColor: '#bae6fd' }}
                                          >
                                            {alt.photoUrl ? (
                                              <Image source={{ uri: alt.photoUrl }} style={{ width: 18, height: 18, borderRadius: 4 }} resizeMode="cover" />
                                            ) : null}
                                            <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#0284c7' }}>
                                              Alt: {alt.name}
                                            </Text>
                                          </TouchableOpacity>
                                        ))}
                                      </View>
                                    ) : null}
                                  </View>
                                );
                              })}
                          </View>
                        </View>
                      ) : null}

                      {doctorAudio ? (
                        <CropRemarksSection
                          readOnly={true}
                          audioOnly={true}
                          maxAudioSeconds={120}
                          headingLabel={t('doctorVoiceSolution', 'Doctor Voice Solution')}
                          remarksText=""
                          audioUri={resolveMediaUrl(doctorAudio.photoUrl) || doctorAudio.photoUrl}
                          cropName={viewingProblem.cropCycle?.cropName || 'Crop'}
                        />
                      ) : null}

                    <View style={{ backgroundColor: '#ffffff', padding: 10, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: '#cbd5e1', marginTop: 6, gap: 8 }}>
                      <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#0f172a' }}>
                        ⭐ Rate & Feedback for Advisor:
                      </Text>

                      {viewingProblem.farmerRating ? (
                        <View style={{ gap: 4, backgroundColor: '#fffbeb', padding: 8, borderRadius: RADIUS.xs, borderWidth: 1, borderColor: '#fde68a' }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                            {[1, 2, 3, 4, 5].map((star) => (
                              <Ionicons
                                key={star}
                                name={star <= (viewingProblem.farmerRating || 0) ? 'star' : 'star-outline'}
                                size={16}
                                color="#d97706"
                              />
                            ))}
                            <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#b45309', marginLeft: 4 }}>
                              {viewingProblem.farmerRating}/5 Stars Rated
                            </Text>
                          </View>
                        </View>
                      ) : !sosMarkedDoneIds[viewingProblem.id] ? (
                        <View style={{ gap: 8 }}>
                          <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: '#475569' }}>
                            Apply the doctor's solution above, then tap Mark as Done to log it and rate the doctor.
                          </Text>
                          <TouchableOpacity
                            style={{
                              backgroundColor: '#16a34a',
                              paddingVertical: 10,
                              borderRadius: RADIUS.sm,
                              alignItems: 'center',
                              flexDirection: 'row',
                              justifyContent: 'center',
                              gap: 6,
                            }}
                            activeOpacity={0.85}
                            onPress={() => {
                              tap();
                              setSosMarkedDoneIds((prev) => ({ ...prev, [viewingProblem.id]: true }));
                            }}
                          >
                            <Ionicons name="checkmark-done-circle" size={18} color="#ffffff" />
                            <Text style={{ color: '#ffffff', fontSize: 12.5, fontFamily: FONT.extraBold }}>
                              {t('markAsDone', 'Mark as Done')}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      ) : (
                        <>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center' }}>
                            {[1, 2, 3, 4, 5].map((star) => (
                              <TouchableOpacity
                                key={star}
                                activeOpacity={0.8}
                                onPress={() => setFarmerRatingVal(star)}
                              >
                                <Ionicons
                                  name={star <= farmerRatingVal ? 'star' : 'star-outline'}
                                  size={26}
                                  color={star <= farmerRatingVal ? '#eab308' : '#cbd5e1'}
                                />
                              </TouchableOpacity>
                            ))}
                          </View>

                          <TextInput
                            style={{
                              borderWidth: 1,
                              borderColor: '#cbd5e1',
                              borderRadius: RADIUS.sm,
                              padding: 8,
                              fontSize: 12,
                              fontFamily: FONT.medium,
                              backgroundColor: '#f8fafc',
                              color: '#0f172a',
                              minHeight: 45,
                            }}
                            placeholder="Write your feedback..."
                            placeholderTextColor="#94a3b8"
                            value={farmerFeedbackVal}
                            onChangeText={setFarmerFeedbackVal}
                            multiline
                          />

                          <TouchableOpacity
                            style={{
                              backgroundColor: '#16a34a',
                              paddingVertical: 9,
                              borderRadius: RADIUS.sm,
                              alignItems: 'center',
                              flexDirection: 'row',
                              justifyContent: 'center',
                              gap: 6,
                              opacity: rateCropProblem.isPending ? 0.6 : 1,
                            }}
                            disabled={rateCropProblem.isPending}
                            onPress={async () => {
                              if (!viewingProblem) return;
                              tap();
                              try {
                                await rateCropProblem.mutateAsync({
                                  id: viewingProblem.id,
                                  rating: farmerRatingVal,
                                  feedback: farmerFeedbackVal,
                                });
                                setViewingProblem(null);
                                setFarmerFeedbackVal('');
                                setFarmerRatingVal(5);
                                const msg = '⭐ Rating & Feedback submitted successfully!';
                                Platform.OS === 'web' ? showAppToast(msg, 'info') : showAlert('Submitted ⭐', msg);
                              } catch (err: any) {
                                const msg = err?.response?.data?.message ?? 'Could not submit rating.';
                                Platform.OS === 'web' ? showAppToast(msg, 'info') : showAlert('Error', msg);
                              }
                            }}
                          >
                            {rateCropProblem.isPending ? (
                              <ActivityIndicator size="small" color="#ffffff" />
                            ) : (
                              <Ionicons name="star" size={14} color="#ffffff" />
                            )}
                            <Text style={{ color: '#ffffff', fontSize: 12, fontFamily: FONT.bold }}>
                              {rateCropProblem.isPending ? 'Submitting...' : 'Submit Rating & Mark Solved ⭐'}
                            </Text>
                          </TouchableOpacity>
                        </>
                      )}
                    </View>
                  </View>
                  );
                })()}
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Fullscreen Photo Zoom Modal */}
      <Modal visible={!!viewingProblemPhoto} transparent animationType="fade" onRequestClose={() => setViewingProblemPhoto(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'center', alignItems: 'center', padding: 16 }}>
          <TouchableOpacity
            style={{ position: 'absolute', top: 40, right: 20, zIndex: 10, backgroundColor: 'rgba(255,255,255,0.25)', padding: 10, borderRadius: 25 }}
            onPress={() => setViewingProblemPhoto(null)}
          >
            <Ionicons name="close" size={26} color="#ffffff" />
          </TouchableOpacity>
          {viewingProblemPhoto ? (
            <Image source={{ uri: viewingProblemPhoto }} style={{ width: '100%', height: '82%' }} resizeMode="contain" />
          ) : null}
        </View>
      </Modal>

      {/* SPRAY SCHEDULE ITEM DETAIL MODAL */}
      <Modal
        visible={!!sprayDetailItem}
        transparent
        animationType="slide"
        onRequestClose={() => setSprayDetailItem(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.tableModalCard, { backgroundColor: isDark ? '#061a0e' : '#ffffff', borderColor: isDark ? 'rgba(0, 255, 135, 0.25)' : '#cbd5e1', borderWidth: 1 }]}>
            <View style={styles.modalHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.modalTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>🧪 Task Detail</Text>
                <Text style={styles.modalSub}>{sprayDetailTitle}</Text>
              </View>
              <TouchableOpacity style={[styles.closeBtn, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#f1f5f9' }]} onPress={() => setSprayDetailItem(null)}>
                <Ionicons name="close" size={20} color="#475569" />
              </TouchableOpacity>
            </View>

            {sprayDetailItem ? (
              <ScrollView showsVerticalScrollIndicator={false}>
                <SprayDetailCard item={sprayDetailItem} />
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* SELECT ACTIVE DOCTOR FOR FREE QUOTA MODAL */}
      <Modal
        visible={!!quotaPickerCrop}
        transparent
        animationType="fade"
        onRequestClose={() => setQuotaPickerCrop(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { maxWidth: 440, backgroundColor: isDark ? '#0b1628' : '#ffffff', borderColor: isDark ? 'rgba(255,255,255,0.12)' : '#e2e8f0', borderWidth: 1 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: 16, fontFamily: FONT.extraBold, color: isDark ? '#ffffff' : '#0f172a' }}>
                  Select Active Doctor
                </Text>
                <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: isDark ? '#94a3b8' : '#64748b' }} numberOfLines={1}>
                  Choose which doctor should receive {quotaPickerCrop?.label || 'this crop'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setQuotaPickerCrop(null)}
                style={[styles.closeBtn, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#f1f5f9' }]}
              >
                <Ionicons name="close" size={18} color={isDark ? '#cbd5e1' : '#475569'} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 340 }} contentContainerStyle={{ gap: 10 }}>
              {activeAdvisors.map((adv) => {
                const activeCount = adv.monthlySupervisedCount ?? adv.supervisedCrops.length;
                const maxCount = adv.monthlyIncludedCrops || 3;
                const slotsLeft = adv.freeSlotsRemaining ?? Math.max(0, maxCount - activeCount);
                const isFull = slotsLeft <= 0;
                return (
                  <TouchableOpacity
                    key={adv.id}
                    activeOpacity={isFull ? 1 : 0.8}
                    disabled={isFull || submittingCropId === quotaPickerCrop?.id}
                    onPress={() => {
                      if (!quotaPickerCrop || isFull) return;
                      const target = quotaPickerCrop;
                      setQuotaPickerCrop(null);
                      handleRequestAdvisorReview(target.id, target.label, adv.id);
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 10,
                      padding: 12,
                      borderRadius: RADIUS.md,
                      borderWidth: 1,
                      borderColor: isFull
                        ? (isDark ? 'rgba(239,68,68,0.25)' : '#fecaca')
                        : (isDark ? 'rgba(16,185,129,0.35)' : '#bbf7d0'),
                      backgroundColor: isFull
                        ? (isDark ? 'rgba(239,68,68,0.06)' : '#fef2f2')
                        : (isDark ? 'rgba(16,185,129,0.08)' : '#f0fdf4'),
                      opacity: isFull ? 0.65 : 1,
                    }}
                  >
                    <Image
                      source={{ uri: adv.photoUrl }}
                      style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: '#e2e8f0' }}
                    />
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text style={{ fontSize: 13.5, fontFamily: FONT.bold, color: isDark ? '#ffffff' : '#0f172a' }} numberOfLines={1}>
                        Dr. {adv.name}
                      </Text>
                      <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: isDark ? '#94a3b8' : '#64748b' }} numberOfLines={1}>
                        {adv.specialization || 'Crop Doctor'}
                      </Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2, flexWrap: 'wrap' }}>
                        <View style={{ backgroundColor: isDark ? 'rgba(56,189,248,0.15)' : '#e0f2fe', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 }}>
                          <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: isDark ? '#38bdf8' : '#0369a1' }}>
                            {activeCount} / {maxCount} Active Crops
                          </Text>
                        </View>
                        <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: isFull ? '#dc2626' : '#16a34a' }}>
                          {isFull ? 'Quota Full' : `${slotsLeft} Free Slot${slotsLeft === 1 ? '' : 's'}`}
                        </Text>
                      </View>
                    </View>
                    {!isFull && (
                      <Ionicons name="chevron-forward" size={18} color="#16a34a" />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Extend vs Upgrade Choice Modal for Active Doctor */}
      <Modal
        visible={!!upgradeChoiceDoctor}
        transparent
        animationType="fade"
        onRequestClose={() => setUpgradeChoiceDoctor(null)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(0,0,0,0.55)',
            justifyContent: 'center',
            alignItems: 'center',
            padding: 20,
          }}
        >
          <View
            style={{
              width: '100%',
              maxWidth: 420,
              backgroundColor: isDark ? '#0f172a' : '#ffffff',
              borderRadius: 18,
              borderWidth: 1,
              borderColor: isDark ? 'rgba(255,255,255,0.12)' : '#e2e8f0',
              padding: 18,
              gap: 12,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: 16, fontFamily: FONT.extraBold, color: isDark ? '#ffffff' : '#0f172a' }} numberOfLines={1}>
                  Dr. {upgradeChoiceDoctor?.name}
                </Text>
                <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: colors.textMuted, marginTop: 2 }}>
                  Choose how you want to update this doctor plan
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setUpgradeChoiceDoctor(null)}
                style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#f1f5f9' }}
              >
                <Ionicons name="close" size={18} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => {
                if (!upgradeChoiceDoctor) return;
                tap();
                setPreselectedDoctorId(upgradeChoiceDoctor.id);
                setPlanActionType('EXTEND');
                setUpgradeChoiceDoctor(null);
                setIsCropCareModalOpen(true);
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                padding: 14,
                borderRadius: 14,
                borderWidth: 1.5,
                borderColor: '#16a34a',
                backgroundColor: isDark ? 'rgba(22, 163, 74, 0.14)' : '#f0fdf4',
              }}
            >
              <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: '#16a34a', alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="calendar-outline" size={20} color="#ffffff" />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: 14, fontFamily: FONT.extraBold, color: isDark ? '#86efac' : '#15803d' }}>
                  Extend Validity (Same Plan)
                </Text>
                <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: colors.textMuted, marginTop: 2 }}>
                  Keep your current plan and add 1, 3, 6, or 12 months directly from your expiry date.
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#16a34a" />
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.85}
              disabled={!upgradeChoiceDoctor?.hasHigherPlan}
              onPress={() => {
                if (!upgradeChoiceDoctor || !upgradeChoiceDoctor.hasHigherPlan) return;
                tap();
                setPreselectedDoctorId(upgradeChoiceDoctor.id);
                setPlanActionType('UPGRADE');
                setUpgradeChoiceDoctor(null);
                setIsCropCareModalOpen(true);
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                padding: 14,
                borderRadius: 14,
                borderWidth: 1.5,
                borderColor: upgradeChoiceDoctor?.hasHigherPlan ? '#7c3aed' : isDark ? '#334155' : '#cbd5e1',
                backgroundColor: upgradeChoiceDoctor?.hasHigherPlan
                  ? (isDark ? 'rgba(124, 58, 237, 0.14)' : '#f5f3ff')
                  : (isDark ? 'rgba(15, 23, 42, 0.5)' : '#f1f5f9'),
                opacity: upgradeChoiceDoctor?.hasHigherPlan ? 1 : 0.55,
              }}
            >
              <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: upgradeChoiceDoctor?.hasHigherPlan ? '#7c3aed' : '#94a3b8', alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={upgradeChoiceDoctor?.hasHigherPlan ? 'trending-up' : 'lock-closed'} size={20} color="#ffffff" />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: 14, fontFamily: FONT.extraBold, color: upgradeChoiceDoctor?.hasHigherPlan ? (isDark ? '#c4b5fd' : '#6d28d9') : colors.textMuted }}>
                  Upgrade Plan (More Crops)
                </Text>
                <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: colors.textMuted, marginTop: 2 }}>
                  {upgradeChoiceDoctor?.hasHigherPlan
                    ? 'Switch to a higher plan with more crop slots (unused days credit adjusted).'
                    : 'Already on the highest plan for this doctor. Use Extend Validity instead.'}
                </Text>
              </View>
              <Ionicons name={upgradeChoiceDoctor?.hasHigherPlan ? 'chevron-forward' : 'lock-closed-outline'} size={18} color={upgradeChoiceDoctor?.hasHigherPlan ? '#7c3aed' : '#94a3b8'} />
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <FarmerPlanUpgradeModal visible={isUpgradeModalOpen} onClose={() => setIsUpgradeModalOpen(false)} tiers={['PRO']} />
      <CropCarePlanModal
        visible={isCropCareModalOpen}
        initialCropId={preselectedCropId ?? undefined}
        initialDoctorId={preselectedDoctorId ?? undefined}
        initialPlanAction={planActionType}
        onClose={() => {
          setIsCropCareModalOpen(false);
          setPreselectedCropId(null);
          setPreselectedDoctorId(null);
          setPlanActionType(null);
        }}
      />
      <CropDoctorAdoptionModal
        visible={!!adoptionTargetCrop}
        crop={adoptionTargetCrop}
        lockedCareType={lockedCareType}
        availableCrops={lockedCareType ? (myCrops as any) : undefined}
        isSecondOpinion={isSecondOpinionMode}
        onClose={() => {
          setAdoptionTargetCrop(null);
          setLockedCareType(null);
          setIsSecondOpinionMode(false);
        }}
        onUpgradePlan={() => {
          setAdoptionTargetCrop(null);
          setLockedCareType(null);
          setIsSecondOpinionMode(false);
          setIsCropCareModalOpen(true);
        }}
      />
      <OneTimeAppointmentModal
        visible={!!oneTimeTargetCrop}
        crop={oneTimeTargetCrop}
        onClose={() => setOneTimeTargetCrop(null)}
      />

      {/* FARMER REQUIREMENT REVIEW & CONFIRMATION MODAL */}
      <Modal
        visible={!!ratingCrop}
        transparent
        animationType="fade"
        onRequestClose={() => setRatingCrop(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { maxWidth: 440, padding: 18, backgroundColor: isDark ? colors.cardBg : '#ffffff', borderColor: colors.cardBorder }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="checkmark-done-circle" size={24} color="#10b981" />
                <View>
                  <Text style={{ fontSize: 16, fontFamily: FONT.extraBold, color: colors.text }}>
                    Confirm Consultation
                  </Text>
                  <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: colors.textMuted }}>
                    Rate your doctor
                  </Text>
                </View>
              </View>
              <TouchableOpacity onPress={() => setRatingCrop(null)}>
                <Ionicons name="close" size={20} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            {ratingCrop ? (
              <View style={{ gap: 12 }}>
                <View style={{ backgroundColor: isDark ? 'rgba(255, 255, 255, 0.04)' : '#f8fafc', padding: 10, borderRadius: RADIUS.md, borderWidth: 1, borderColor: colors.cardBorder }}>
                  <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: colors.text }}>
                    🌾 {ratingCrop.cropName} {ratingCrop.variety ? `(${ratingCrop.variety})` : ''}
                  </Text>
                  <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: colors.textMuted, marginTop: 2 }}>
                    Doctor: Dr. {ratingCrop.assignedAdvisor?.name || 'FarmsKing Certified Specialist'}
                  </Text>
                  {ratingCrop.assignedSchedule ? (
                    <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#10b981', marginTop: 4 }}>
                      Spray schedule added to your calendar.
                    </Text>
                  ) : null}
                </View>

                {/* Rating Stars */}
                <View style={{ alignItems: 'center', gap: 6, marginVertical: 4 }}>
                  <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: colors.text }}>
                    Rate your consultation experience:
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {[1, 2, 3, 4, 5].map((star) => (
                      <TouchableOpacity
                        key={star}
                        activeOpacity={0.7}
                        onPress={() => {
                          tap();
                          setReviewStars(star);
                        }}
                      >
                        <Ionicons
                          name={star <= reviewStars ? 'star' : 'star-outline'}
                          size={28}
                          color={star <= reviewStars ? '#f59e0b' : (isDark ? '#64748b' : '#cbd5e1')}
                        />
                      </TouchableOpacity>
                    ))}
                  </View>
                  <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#f59e0b' }}>
                    {reviewStars === 5 ? '⭐⭐⭐⭐⭐ Excellent' :
                     reviewStars === 4 ? '⭐⭐⭐⭐ Very Good' :
                     reviewStars === 3 ? '⭐⭐⭐ Good' :
                     reviewStars === 2 ? '⭐⭐ Fair' : '⭐ Needs Improvement'}
                  </Text>
                </View>

                {/* Feedback notes */}
                <View style={{ gap: 4 }}>
                  <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: colors.text }}>
                    Doctor Feedback (Optional):
                  </Text>
                  <TextInput
                    style={{
                      borderWidth: 1,
                      borderColor: colors.cardBorder,
                      borderRadius: RADIUS.md,
                      padding: 10,
                      fontSize: 12.5,
                      fontFamily: FONT.medium,
                      color: colors.text,
                      backgroundColor: isDark ? 'rgba(255, 255, 255, 0.03)' : '#f8fafc',
                      minHeight: 65,
                      textAlignVertical: 'top',
                    }}
                    placeholder="e.g. Prompt response, excellent diagnosis and clear spray instructions..."
                    placeholderTextColor={colors.textMuted}
                    multiline
                    value={reviewFeedback}
                    onChangeText={setReviewFeedback}
                  />
                </View>

                {/* Submit button */}
                <TouchableOpacity
                  style={{
                    backgroundColor: '#16a34a',
                    paddingVertical: 12,
                    borderRadius: RADIUS.md,
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexDirection: 'row',
                    gap: 6,
                    marginTop: 4,
                  }}
                  disabled={rateAdvisorMutation.isPending}
                  onPress={() => {
                    rateAdvisorMutation.mutate(
                      { id: ratingCrop.id, rating: reviewStars, feedback: reviewFeedback },
                      {
                        onSuccess: (res: any) => {
                          setRatingCrop(null);
                          const msg = res?.message || '✅ Thank you! Your review and requirement confirmation have been recorded.';
                          Platform.OS === 'web' ? showAppToast(msg, 'info') : showAlert('Requirement Confirmed', msg);
                        },
                        onError: (err: any) => {
                          const msg = err?.response?.data?.message || err?.message || 'Could not submit review.';
                          Platform.OS === 'web' ? showAppToast(msg, 'info') : showAlert('Error', msg);
                        },
                      }
                    );
                  }}
                >
                  {rateAdvisorMutation.isPending ? (
                    <ActivityIndicator color="#ffffff" size="small" />
                  ) : (
                    <>
                      <Ionicons name="checkmark-circle" size={16} color="#ffffff" />
                      <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#ffffff' }}>
                        Confirm & Submit Review
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.bg },
  body: { flex: 1, alignItems: 'center', padding: SPACING.xxl, paddingTop: 40 },
  iconCircle: {
    width: 84, height: 84, borderRadius: 42, backgroundColor: theme.primaryLight,
    alignItems: 'center', justifyContent: 'center', marginBottom: 18,
  },
  title: { fontSize: 19, fontFamily: FONT.extraBold, color: '#0f172a' },
  description: {
    fontSize: 13.5, color: '#64748b', fontFamily: FONT.medium, textAlign: 'center',
    marginTop: 8, lineHeight: 20, maxWidth: 320,
  },
  hireBtnWrap: { width: '100%', maxWidth: 320, borderRadius: RADIUS.md, marginTop: 22, ...premiumShadow(theme.primary, 'sm') },
  hireBtn: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 14, borderRadius: RADIUS.md },
  hireBtnText: { color: '#fff', fontSize: 15, fontFamily: FONT.bold },
  pendingChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: '#fffbeb', borderWidth: 1, borderColor: '#fde68a',
    borderRadius: RADIUS.pill, paddingHorizontal: 14, paddingVertical: 8, marginTop: 22,
  },
  pendingChipText: { fontSize: 12.5, fontFamily: FONT.bold, color: '#b45309' },
  activeScroll: { flex: 1 },
  activeContent: { padding: 12, gap: 10, paddingBottom: SPACING.xxl },
  advisorCard: {
    backgroundColor: '#ffffff', borderRadius: RADIUS.md, padding: 10,
    borderWidth: 1, borderColor: '#f1f5f9',
  },
  advisorHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  advisorDivider: { height: 1, backgroundColor: '#f1f5f9', marginTop: 8, marginBottom: 6 },
  advisorActionRow: { flexDirection: 'row', alignItems: 'stretch' },
  advisorActionBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 6 },
  advisorActionBtnFill: { flex: 1 },
  advisorActionBtnPending: { backgroundColor: '#f0fdf4', borderRadius: RADIUS.md },
  advisorActionBtnText: { fontSize: 11.5, fontFamily: FONT.bold, color: '#334155' },
  advisorActionDivider: { width: 1, backgroundColor: '#f1f5f9' },
  advisorActionDot: { position: 'absolute', top: -2, right: -3, width: 7, height: 7, borderRadius: 3.5, backgroundColor: '#dc2626' },
  advisorAvatarRing: {
    width: 44, height: 44, borderRadius: 22,
    padding: 2, borderWidth: 1.5, borderColor: theme.primaryLight,
    alignItems: 'center', justifyContent: 'center',
  },
  advisorAvatar: { width: 38, height: 38, borderRadius: 19 },
  advisorNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  advisorName: { fontSize: 14.5, fontFamily: FONT.extraBold, color: '#0f172a', letterSpacing: -0.2, flexShrink: 1 },
  advisorMobileInline: { fontSize: 12, fontFamily: FONT.semiBold, color: '#64748b' },
  onlineDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: '#22c55e' },
  advisorRoleBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start',
    backgroundColor: theme.primaryLight, borderRadius: RADIUS.pill,
    paddingHorizontal: 8, paddingVertical: 2, marginTop: 4,
  },
  advisorRoleBadgeText: { fontSize: 11, fontFamily: FONT.bold, color: theme.primary },
  advisorSpec: { fontSize: 12.5, fontFamily: FONT.medium, color: '#64748b', marginTop: 2 },
  callRequestError: { fontSize: 11.5, fontFamily: FONT.medium, color: '#dc2626', marginTop: 8 },
  advisorPickCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#ffffff', borderRadius: RADIUS.lg, padding: SPACING.md,
  },
  choosePickBtn: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: RADIUS.pill, minWidth: 72, alignItems: 'center' },
  choosePickBtnText: { fontSize: 12.5, fontFamily: FONT.bold, color: '#ffffff' },
  renewalBannerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#fffbeb',
    borderColor: '#fde68a',
    borderWidth: 1.5,
    borderRadius: RADIUS.lg,
    padding: 12,
    gap: 10,
  },
  renewalBannerTitle: {
    fontSize: 13.5,
    fontFamily: FONT.bold,
    color: '#b45309',
  },
  renewalBannerSub: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: '#78350f',
    marginTop: 2,
    lineHeight: 16,
  },
  renewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#16a34a',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
  },
  renewBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontFamily: FONT.bold,
  },
  progressCard: { backgroundColor: '#ffffff', borderRadius: RADIUS.md, padding: 11 },
  progressTitle: { fontSize: 14, fontFamily: FONT.extraBold, color: '#0f172a' },
  acceptedPlotCard: {
    backgroundColor: '#f8fafc',
    borderRadius: RADIUS.md,
    padding: 10,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  acceptedPlotHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  acceptedPlotTitle: {
    fontSize: 13.5,
    fontFamily: FONT.bold,
    color: '#0f172a',
  },
  cropBadgeMini: {
    backgroundColor: '#f0fdf4',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.xs,
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  cropBadgeMiniText: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
    color: '#16a34a',
  },
  acceptedPlotSub: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: '#64748b',
    marginTop: 3,
  },
  problemReportChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fff1f2',
    borderWidth: 1,
    borderColor: '#fecdd3',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  problemReportChipText: {
    fontSize: 10,
    fontFamily: FONT.bold,
    color: '#dc2626',
  },
  problemReportChipWaiting: {
    backgroundColor: '#fffbeb',
    borderColor: '#fde68a',
  },
  problemReportChipTextWaiting: {
    color: '#b45309',
  },
  problemReportChipSolved: {
    backgroundColor: '#dcfce7',
    borderColor: '#86efac',
  },
  problemReportChipTextSolved: {
    color: '#15803d',
  },
  noAcceptedBox: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    gap: 4,
  },
  noAcceptedText: {
    fontSize: 12.5,
    fontFamily: FONT.bold,
    color: '#64748b',
  },
  noAcceptedSub: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    textAlign: 'center',
  },
  cropShareItem: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: '#f8fafc', padding: 12, borderRadius: RADIUS.md, borderWidth: 1, borderColor: '#e2e8f0', marginTop: 10, gap: 8,
  },
  cropSharePlot: { fontSize: 13, fontFamily: FONT.bold, color: '#0f172a' },
  cropShareName: { fontSize: 12, fontFamily: FONT.bold, color: '#16a34a' },
  cropShareMeta: { fontSize: 11, fontFamily: FONT.medium, color: '#64748b', marginTop: 2 },
  shareBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%', flexShrink: 1,
    backgroundColor: theme.primary, paddingHorizontal: 12, paddingVertical: 7, borderRadius: RADIUS.md,
  },
  shareBtnText: { color: '#ffffff', fontSize: 11.5, fontFamily: FONT.bold, flexShrink: 1 },
  pendingBadge: {
    flex: 1, minWidth: 0, flexShrink: 1,
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: '#fef3c7', paddingHorizontal: 9, paddingVertical: 6, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: '#fde68a',
  },
  pendingBadgeText: { fontSize: 10.5, fontFamily: FONT.bold, color: '#d97706', flex: 1, minWidth: 0, flexShrink: 1 },
  cancelPendingBtn: {
    width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', flexShrink: 0,
    backgroundColor: '#fef2f2', borderWidth: 1, borderColor: '#fca5a5',
  },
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
    ...premiumShadow('#000000', 'lg'),
  },
  tableModalCard: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '80%',
    backgroundColor: '#ffffff',
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.lg,
    paddingBottom: 24,
  },
  modalHeaderRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  modalTitle: { fontSize: 16, fontFamily: FONT.extraBold, color: '#0f172a' },
  modalSub: { fontSize: 11.5, fontFamily: FONT.medium, color: '#64748b', marginTop: 2 },
  closeBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#f1f5f9', alignItems: 'center', justifyContent: 'center' },
  modalSubmitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
  },
  modalSubmitBtnText: { color: '#ffffff', fontFamily: FONT.bold, fontSize: 13.5 },
  sectionCard: {
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sectionIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#e0f2fe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: {
    fontSize: 14,
    fontFamily: FONT.extraBold,
    color: '#0f172a',
  },
  sectionSubtitle: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: '#64748b',
    marginTop: 1,
  },
});
