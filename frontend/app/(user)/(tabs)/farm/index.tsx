import React, { useState, useMemo, useEffect } from 'react';
// Farm & Crop Advisory Dashboard — Vercel Deploy Sync v2.0
import {
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  TextInput,
  Modal,
  Platform,
  Alert,
  ScrollView,
  ActivityIndicator,
 RefreshControl } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from '@/src/utils/haptics';
import ViewShot from 'react-native-view-shot';
import { useAuth } from '@/src/store/auth-context';
import { useRole } from '@/src/store/role-context';
import { useCrops, CropStage, CropHistoryEntry, RegisteredCropField, CropSaleRecord, STAGE_ORDER } from '@/src/store/crops-context';
import { useFarmerPlan } from '@/src/hooks/useFarmerPlan';
import { useFetchSaleBill, useMySaleBillCount } from '@/src/hooks/useSaleBills';
import { BillPreview, useShareBillAsJpg, type SavedSaleInvoice } from '@/src/components/SaleBillPreview';
import { PartyPicker } from '@/src/components/PartyPicker';
import { useParties, useCreateParty } from '@/src/hooks/useParties';
import { Party } from '@/src/types/api';
import { RoleThemes } from '@/constants/Colors';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { CropCategorySelectorModal, CropFormValues } from '@/components/CropCategorySelectorModal';
import { FarmerPlanUpgradeModal } from '@/src/components/FarmerPlanUpgradeModal';
import { FarmLocationPickerModal } from '@/components/FarmLocationPickerModal';
import { CropMediaModal } from '@/components/CropMediaModal';
import { CropActivitiesModal } from '@/components/CropActivitiesModal';
import { CropLocationGuideModal } from '@/components/CropLocationGuideModal';
import { FarmLocationProfileModal } from '@/src/components/FarmLocationProfileModal';
import { PaymentVoucherModal, VoucherType } from '@/src/components/PaymentVoucherModal';
import { showAlert } from '@/src/utils/crossPlatformAlert';
import { useLabourWorkers, useLabourWorkEntries, useLabourPayments } from '@/src/hooks/useLabour';
import { useFarms } from '@/src/hooks/useFarms';
import { useExpensesForFarm } from '@/src/hooks/useExpenses';
import { useMyAdvisor, useAvailableAdvisors, useChooseAdvisor, useMyPendingRequest, useCancelPendingRequest } from '@/src/hooks/useAdvisorAssignments';
import { useSubmitCropToAdvisor, useCancelCropSubmission } from '@/src/hooks/useCrops';
import { CropCompletionReviewModal } from '@/src/components/CropCompletionReviewModal';
import { CropCompletionReview } from '@/src/store/crops-context';
import { CropDoctorCareView } from '@/src/components/CropDoctorCareView';
import { MediaRecordHubView } from '@/src/components/MediaRecordHubView';
import { CropCarePlanModal } from '@/src/components/CropCarePlanModal';
import { computeDaysRemaining, isLocalGpsMediaActive } from '@/src/utils/crop-media';
import { useAppSettings } from '@/src/hooks/useAppSettings';
import { UnderMaintenanceView } from '@/src/components/UnderMaintenanceView';
import { useLanguage } from '@/src/store/language-context';
import { translateCropStage } from '@/src/utils/farmerI18n';
import { usePullToRefresh } from '@/src/hooks/usePullToRefresh';
import { showAppToast } from '@/src/components/GlobalToastHost';
const theme = RoleThemes.FARMER;

const tap = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};

const STAGE_LABELS: Record<CropStage, string> = {
  PLANTATION: '🌱 Plantation',
  SOWING: '🌱 Plantation / Sowing',
  VEGETATIVE: '🌿 Vegetative',
  GROWTH: '🌿 Growing Stage',
  FLOWERING: '🌸 Flowering',
  HARVESTING: '🌾 Harvesting',
  COMPLETED: 'Completed',
};

const STAGE_PICKER_OPTIONS: { key: CropStage; label: string; color: string }[] = [
  { key: 'PLANTATION', label: '🌱 Plantation', color: '#d97706' },
  { key: 'VEGETATIVE', label: '🌿 Vegetative', color: '#0284c7' },
  { key: 'FLOWERING', label: '🌸 Flowering', color: '#e11d48' },
  { key: 'HARVESTING', label: '🌾 Harvesting', color: '#16a34a' },
  { key: 'COMPLETED', label: 'Completed', color: '#475569' },
];

const STAGE_META: Record<CropStage, { label: string; color: string }> = {
  PLANTATION: { label: '🌱 Plantation', color: '#64748b' },
  SOWING: { label: '🌱 Plantation', color: '#64748b' },
  VEGETATIVE: { label: '🌿 Vegetative', color: '#16a34a' },
  GROWTH: { label: '🌿 Vegetative', color: '#16a34a' },
  FLOWERING: { label: '🌸 Flowering', color: '#db2777' },
  HARVESTING: { label: '🌾 Harvesting', color: '#2563eb' },
  COMPLETED: { label: 'Completed', color: '#0f172a' },
};

const formatDateDDMMYYYY = (raw?: string | null): string => {
  if (!raw) return '';
  const cleaned = raw.replace(/\s*\([^)]*\)/g, '').trim();
  if (!cleaned) return '';
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(cleaned)) return cleaned;
  const isoMatch = cleaned.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  const parsed = new Date(cleaned);
  if (!Number.isNaN(parsed.getTime())) {
    const dd = String(parsed.getDate()).padStart(2, '0');
    const mm = String(parsed.getMonth() + 1).padStart(2, '0');
    const yyyy = parsed.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }
  return cleaned;
};

export default function FarmListScreen() {
  const { refreshing, onRefresh } = usePullToRefresh();
  const { colors, isDark } = useExecutiveTheme();
  const { t, language } = useLanguage();
  const router = useRouter();
  const { user } = useAuth();
  const { role: currentRole } = useRole();
  const isAdminOrSuperAdmin = currentRole === 'ADMIN' || currentRole === 'SUPER_ADMIN';
  const { cropFields, cropHistory, salesRecords, cropGpsDataMap, unlockedCropIds, lockCropGps, unlockCropDirectly, addCrop, editCrop, removeCrop, updateCropStage, recordSale, recordCompletionReview, gpsUnlockRequests, requestCropGpsUnlock } = useCrops();
  const { plan, limits } = useFarmerPlan();
  const isPaid = plan !== 'FREE';
  const { data: settings } = useAppSettings();

  const isMaintenanceOn = Boolean(settings?.agriMaintenanceMode);

  if (isMaintenanceOn && !isAdminOrSuperAdmin) {
    return <UnderMaintenanceView moduleName="Farmer & Agri Experts Module" />;
  }

  const { tab, subtab } = useLocalSearchParams<{ tab?: string; subtab?: string }>();

  const [activeSubTab, setActiveSubTab] = useState<'CROPS' | 'MEDIA_RECORDS' | 'CROP_CARE' | 'DOCTORS'>(() => {
    const raw = (tab || subtab || '').toUpperCase();
    if (raw === 'CROP_CARE' || raw === 'CROPCARE' || raw === 'DOCTOR' || raw === 'CARE') {
      return 'CROP_CARE';
    }
    if (raw === 'MEDIA_RECORDS' || raw === 'MEDIA' || raw === 'GALLERY') {
      return 'MEDIA_RECORDS';
    }
    return 'CROPS';
  });
  const [expandedActiveCropId, setExpandedActiveCropId] = useState<string | null>(null);
  const [cropSearchQuery, setCropSearchQuery] = useState('');
  const [isCropSearchOpen, setIsCropSearchOpen] = useState(false);

  useEffect(() => {
    const raw = (tab || subtab || '').toUpperCase();
    if (raw === 'CROP_CARE' || raw === 'CROPCARE' || raw === 'DOCTOR' || raw === 'CARE') {
      setActiveSubTab('CROP_CARE');
    } else if (raw === 'MEDIA_RECORDS' || raw === 'MEDIA' || raw === 'GALLERY') {
      setActiveSubTab('MEDIA_RECORDS');
    } else if (raw === 'CROPS') {
      setActiveSubTab('CROPS');
    }
  }, [tab, subtab]);
  const getStageLabel = (st: CropStage) => {
    switch (st) {
      case 'PLANTATION':
      case 'SOWING':
        return `🌱 ${t('plantation', 'Plantation')}`;
      case 'VEGETATIVE':
      case 'GROWTH':
        return `🌿 ${t('vegetative', 'Vegetative')}`;
      case 'FLOWERING':
        return `🌸 ${t('flowering', 'Flowering')}`;
      case 'HARVESTING':
        return `🌾 ${t('harvesting', 'Harvesting')}`;
      case 'COMPLETED':
        return t('completed', 'Completed');
      default:
        return translateCropStage(st, language) || STAGE_LABELS[st] || st;
    }
  };
  const [isChoosingAdvisor, setIsChoosingAdvisor] = useState(false);
  const { data: myAdvisorData } = useMyAdvisor();
  const { data: availableAdvisors = [] } = useAvailableAdvisors(true, 'FARM');
  const { data: myPendingRequest } = useMyPendingRequest();
  const chooseAdvisor = useChooseAdvisor();
  const cancelPendingRequest = useCancelPendingRequest();
  const submitCropToAdvisor = useSubmitCropToAdvisor();
  const cancelCropSubmission = useCancelCropSubmission();
  const activeAdvisor = myAdvisorData?.advisor;
  const [submittingCropId, setSubmittingCropId] = useState<string | null>(null);

  // Financial & Labour hooks for Crop History Metrics
  const { data: farms = [] } = useFarms();
  const firstFarmId = farms[0]?.id;
  const { data: expenses = [] } = useExpensesForFarm(firstFarmId);
  const { data: labourWorkEntries = [] } = useLabourWorkEntries();
  const { data: labourPayments = [] } = useLabourPayments();

  const handleSubmitCropForAdoption = async (cropId: string, cropName: string) => {
    tap();
    if (!activeAdvisor) {
      if (Platform.OS === 'web') {
        showAppToast(t('toastChooseDoctorFirst', '🩺 Please choose and assign a Crop Doctor first before adding crops to Doctor Care.'), 'info');
      } else {
        showAlert('Assign Doctor First', 'Please choose and assign a Crop Doctor first before adding crops to Doctor Care.');
      }
      setIsChoosingAdvisor(true);
      return;
    }
    setSubmittingCropId(cropId);
    try {
      await submitCropToAdvisor.mutateAsync(cropId);
      if (Platform.OS === 'web') showAppToast(`✅ Request sent to ${activeAdvisor.name} to add "${cropName}" to Doctor Care!`, 'success');
      else showAlert('Request Sent', `Request sent to ${activeAdvisor.name} to add "${cropName}" to Doctor Care!`);
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Could not submit crop to Doctor Care.';
      if (Platform.OS === 'web') showAppToast(msg, 'info');
      else showAlert('Error', msg);
    } finally {
      setSubmittingCropId(null);
    }
  };

  const handleCancelCropAdoptionRequest = async (cropId: string, cropName: string) => {
    tap();
    setSubmittingCropId(cropId);
    try {
      await cancelCropSubmission.mutateAsync(cropId);
      if (Platform.OS === 'web') showAppToast(`✅ Doctor Care request for "${cropName}" cancelled.`, 'success');
      else showAlert('Cancelled', `Doctor Care request for "${cropName}" cancelled.`);
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Could not cancel request.';
      if (Platform.OS === 'web') showAppToast(msg, 'info');
      else showAlert('Error', msg);
    } finally {
      setSubmittingCropId(null);
    }
  };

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


  const handleRequestAdvisor = async (advisorId: string) => {
    tap();
    try {
      await chooseAdvisor.mutateAsync(advisorId);
      setIsChoosingAdvisor(false);
      if (Platform.OS === 'web') showAppToast('✅ Hire request sent! Doctor will accept your hire request shortly.', 'success');
      else showAlert('Success', 'Hire request sent! Doctor will accept your hire request shortly.');
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Could not choose advisor.';
      if (Platform.OS === 'web') showAppToast(msg, 'info');
      else showAlert('Error', msg);
    }
  };

  const [isCropModalOpen, setIsCropModalOpen] = useState(false);
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
  const [editingCrop, setEditingCrop] = useState<RegisteredCropField | null>(null);
  const [isHistoryExpanded, setIsHistoryExpanded] = useState(false);
  const [isCropAdoptionExpanded, setIsCropAdoptionExpanded] = useState(false);
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [showLocationProfileModal, setShowLocationProfileModal] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [selectedCropForGps, setSelectedCropForGps] = useState<RegisteredCropField | null>(null);
  const [selectedCropForMedia, setSelectedCropForMedia] = useState<RegisteredCropField | null>(null);
  const [showCropMediaModal, setShowCropMediaModal] = useState(false);
  const [mediaModalInitialTab, setMediaModalInitialTab] = useState<'CURRENT' | 'ARCHIVE'>('CURRENT');
  const [mediaRefreshKey, setMediaRefreshKey] = useState(0);
  const [selectedCropForActivities, setSelectedCropForActivities] = useState<RegisteredCropField | null>(null);
  const [showActivitiesModal, setShowActivitiesModal] = useState(false);
  const [completionReviewModalVisible, setCompletionReviewModalVisible] = useState(false);
  const [cropToComplete, setCropToComplete] = useState<RegisteredCropField | null>(null);

  // Satellite Single Button & Operator Unlock Request Flow State
  const [lockedCropActionTarget, setLockedCropActionTarget] = useState<RegisteredCropField | null>(null);
  const [showLockedActionModal, setShowLockedActionModal] = useState(false);
  const [unlockedCropActionTarget, setUnlockedCropActionTarget] = useState<RegisteredCropField | null>(null);
  const [showUnlockedActionModal, setShowUnlockedActionModal] = useState(false);
  const [unlockRequestCrop, setUnlockRequestCrop] = useState<RegisteredCropField | null>(null);
  const [showUnlockReasonModal, setShowUnlockReasonModal] = useState(false);
  const [unlockReasonText, setUnlockReasonText] = useState('');
  const [pendingDetailModalCrop, setPendingDetailModalCrop] = useState<RegisteredCropField | null>(null);
  const [showPendingModal, setShowPendingModal] = useState(false);

  // Quick Payment Voucher Modal State
  const [showPaymentVoucherModal, setShowPaymentVoucherModal] = useState(false);
  const [voucherInitialType, setVoucherInitialType] = useState<VoucherType>('RECEIPT_IN');
  const { data: labourWorkers = [] } = useLabourWorkers();
  const { data: parties = [] } = useParties();

  // Share Bill preview for individual sale entries
  const fetchSaleBill = useFetchSaleBill();
  const { billShotRef, isSharingBill, shareInvoiceAsJpg: shareInvoiceAsJpgRaw } = useShareBillAsJpg();
  const [billPreviewInvoice, setBillPreviewInvoice] = useState<SavedSaleInvoice | null>(null);
  const [billPreviewVisible, setBillPreviewVisible] = useState(false);
  const [isLoadingBillPreview, setIsLoadingBillPreview] = useState(false);

  // Read-only Doctor Info Modal state
  const [viewingDoctorInfo, setViewingDoctorInfo] = useState<{
    name: string;
    specialization?: string;
    overallRating?: string;
    ratingCount?: number;
    cropDoctorRating?: string;
    cropName?: string;
    feedback?: string;
  } | null>(null);

  const handleOpenDoctorDialog = (hItem: RegisteredCropField, advisorName?: string | null) => {
    tap();
    const docName = advisorName || (hItem as any).completionReview?.doctorName || activeAdvisor?.name || 'Dr. Preet Singh';
    const spec = activeAdvisor?.specialization || 'Crop Protection & Plant Pathology Specialist';
    const overallRating = activeAdvisor?.ratingLabel || (activeAdvisor?.rating ? `${activeAdvisor.rating} ★` : '4.9 ★');

    const cropRatingNum = (hItem as any).completionReview?.doctorRating || 5;
    const cropRatingGrade = (hItem as any).completionReview?.doctorGrade || 'EXCELLENT';
    const cropDoctorRating = `${'⭐'.repeat(Math.min(5, Math.max(1, cropRatingNum)))} ${cropRatingNum}/5 Stars (Grade: ${cropRatingGrade})`;

    const cropFeedback = (hItem as any).completionReview?.doctorFeedback || (hItem as any).completionReview?.farmskingFeedback || 'Doctor provided full spray schedule & crop protection advice for this crop cycle.';

    setViewingDoctorInfo({
      name: docName,
      specialization: spec,
      overallRating,
      ratingCount: activeAdvisor?.ratingCount || 18,
      cropDoctorRating,
      cropName: hItem.cropName,
      feedback: cropFeedback,
    });
  };

  // FREE plan share limit — 50 bills, then prompt to upgrade.
  const FREE_SHARE_LIMIT = 50;
  const { data: billCountData } = useMySaleBillCount();
  const shareInvoiceAsJpg = async (fileName: string | undefined) => {
    if (!isPaid && (billCountData?.count ?? 0) >= FREE_SHARE_LIMIT) {
      const message = `Only ${FREE_SHARE_LIMIT} sale bills can be shared on the Free plan. Upgrade your plan to share more.`;
      if (Platform.OS === 'web') {
        if (confirm(`🔒 Upgrade Your Plan\n\n${message}\n\nWould you like to view plan comparison table & upgrade now?`)) {
          setIsUpgradeModalOpen(true);
        }
      } else {
        showAlert('🔒 Upgrade Your Plan', message, [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Upgrade Plan 👑', onPress: () => setIsUpgradeModalOpen(true) },
        ]);
      }
      return;
    }
    await shareInvoiceAsJpgRaw(fileName);
  };

  const openBillPreviewForSale = async (sale: CropSaleRecord) => {
    tap();
    if (sale.billId) {
      setIsLoadingBillPreview(true);
      try {
        const bill = await fetchSaleBill.mutateAsync(sale.billId);
        const rcvdAmt = bill.amountReceived !== undefined && bill.amountReceived !== null ? Number(bill.amountReceived) : 0;
        const totalAmt = Number(bill.totalAmount || 0);
        const prevBal = Number(bill.previousBalance || 0);
        const thisBal = bill.thisSaleBalance !== undefined ? Number(bill.thisSaleBalance) : Math.max(0, totalAmt - rcvdAmt);
        const netRecv = bill.netReceivable !== undefined ? Number(bill.netReceivable) : prevBal + thisBal;

        setBillPreviewInvoice({
          billNo: bill.billNo,
          farmerName: bill.farmerName,
          partyId: bill.partyId,
          partyName: bill.partyName,
          partyMobile: bill.partyMobile,
          partyAddress: bill.partyAddress,
          isCash: bill.isCash,
          amountReceivedMode: (bill as any).amountReceivedMode || 'CASH',
          items: (bill.items || []).map((i: any, idx: number) => ({ id: String(idx), ...i })),
          totalItems: bill.totalItems,
          totalAmount: totalAmt,
          amountReceived: rcvdAmt,
          thisSaleBalance: thisBal,
          previousBalance: prevBal,
          netReceivable: netRecv,
          date: new Date(bill.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
          time: new Date(bill.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        });
        setBillPreviewVisible(true);
      } catch {
        if (Platform.OS === 'web') {
          showAppToast('Could not load the saved bill for this sale.', 'error');
        } else {
          showAlert('Bill Not Found', 'Could not load the saved bill for this sale.');
        }
      } finally {
        setIsLoadingBillPreview(false);
      }
      return;
    }

    // Legacy sale with no linked bill — reconstruct a minimal single-item preview.
    const isCash = !sale.buyerName || sale.buyerName === 'Local Mandi Trader' || sale.buyerName === 'Cash Sale';
    const rcvdAmt = sale.amountReceived !== undefined && sale.amountReceived !== null ? Number(sale.amountReceived) : (isCash ? sale.totalAmount : 0);
    const prevBal = sale.previousBalance !== undefined ? Number(sale.previousBalance) : 0;
    const thisBal = Math.max(0, sale.totalAmount - rcvdAmt);

    setBillPreviewInvoice({
      billNo: `FK-${sale.saleDate ? sale.saleDate.replace(/-/g, '') : '260901'}`,
      farmerName: user?.name || 'Farmer',
      partyName: isCash ? 'Cash' : sale.buyerName,
      isCash,
      amountReceivedMode: sale.amountReceivedMode || 'CASH',
      items: [{ id: '0', cropId: sale.cropId, cropName: sale.cropName, unit: sale.unit, qty: Number(sale.quantity), rate: Number(sale.pricePerUnit), amount: sale.totalAmount }],
      totalItems: 1,
      totalAmount: sale.totalAmount,
      amountReceived: rcvdAmt,
      thisSaleBalance: thisBal,
      previousBalance: prevBal,
      netReceivable: prevBal + thisBal,
      date: sale.saleDate,
      time: '',
    });
    setBillPreviewVisible(true);
  };

  // Quick Sale Modal state
  const [saleModalVisible, setSaleModalVisible] = useState(false);
  const [selectedCropForSale, setSelectedCropForSale] = useState<RegisteredCropField | null>(null);
  const [saleQty, setSaleQty] = useState('');
  const [saleRate, setSaleRate] = useState('');
  const [buyerName, setBuyerName] = useState('');
  const [selectedSaleParty, setSelectedSaleParty] = useState<Party | null>(null);
  const { data: saleParties = [] } = useParties();
  const createParty = useCreateParty();
  const [saleNotice, setSaleNotice] = useState<string | null>(null);
  const [isCompletingWithSale, setIsCompletingWithSale] = useState(false);

  // Stage Change Warning Modal state
  const [stageConfirmModalVisible, setStageConfirmModalVisible] = useState(false);
  const [pendingStageUpdate, setPendingStageUpdate] = useState<{
    id: string;
    currentStage: CropStage;
    targetStage: CropStage;
    cropName: string;
    requiresEarlyReason?: boolean;
  } | null>(null);
  const [earlyCloseReason, setEarlyCloseReason] = useState<string>('');
  const [earlyCloseCustomReason, setEarlyCloseCustomReason] = useState<string>('');
  const [isEarlyReasonDropdownOpen, setIsEarlyReasonDropdownOpen] = useState<boolean>(false);
  const [earlyReasonError, setEarlyReasonError] = useState<string | null>(null);

  const EARLY_COMPLETION_REASONS = [
    'Crop Damaged / Weather Loss',
    'Pest / Disease Damage',
    'Used for Home / Self Consumption',
    'Used for Cattle Feed / Fodder',
    'Sold Offline / Not Recorded',
    'Other',
  ];

  // Update Stage picker modal state
  const [stagePickerVisible, setStagePickerVisible] = useState(false);
  const [stagePickerCrop, setStagePickerCrop] = useState<RegisteredCropField | null>(null);
  const [stageStartDatesMap, setStageStartDatesMap] = useState<Record<string, Partial<Record<CropStage, string>>>>({});

  const getStageStartDateLabel = (crop: RegisteredCropField, stageKey: CropStage): string => {
    const recorded = stageStartDatesMap[crop.id]?.[stageKey];
    if (recorded) return formatDateDDMMYYYY(recorded);

    // Check crop activities for stage transition logs
    const act = (((crop as any).activities || []) as any[]).find(
      (a: any) => a?.title?.toUpperCase().includes(stageKey) || a?.notes?.toUpperCase().includes(stageKey),
    );
    if (act?.date || act?.createdAt) return formatDateDDMMYYYY(act.date || act.createdAt);

    if (stageKey === 'PLANTATION') {
      return formatDateDDMMYYYY(crop.sowingDate || crop.createdAt) || 'Started';
    }
    if (STAGE_ORDER[stageKey] === STAGE_ORDER[crop.stage]) {
      return formatDateDDMMYYYY(crop.createdAt || crop.sowingDate) || 'Active';
    }
    return 'Completed';
  };

  // Completed Crop Full Details Modal state
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [selectedHistoryCrop, setSelectedHistoryCrop] = useState<CropHistoryEntry | null>(null);

  const openHistoryDetail = (hItem: CropHistoryEntry) => {
    if (!isPaid) {
      tap();
      if (Platform.OS === 'web') {
        if (confirm('🔒 Paid User Exclusive Feature\n\nFull crop audit breakdown & itemized sale transaction records are available exclusively for Subscribed / Paid Farmers.\n\nWould you like to view plan comparison table & upgrade now?')) {
          setIsUpgradeModalOpen(true);
        }
      } else {
        showAlert(
          '🔒 Paid User Exclusive Feature',
          'Full crop audit breakdown & itemized sale transaction records are available exclusively for Subscribed / Paid Farmers.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Upgrade Plan 👑', onPress: () => setIsUpgradeModalOpen(true) },
          ]
        );
      }
      return;
    }

    tap();
    setSelectedHistoryCrop(hItem);
    setDetailModalVisible(true);
  };

  const handleSaveCropForm = async (values: CropFormValues) => {
    tap();
    try {
      if (editingCrop) {
        const activeCropId = editingCrop.cropId || (editingCrop.id?.startsWith('C-') ? editingCrop.id : `C-${editingCrop.id?.slice(0, 6).toUpperCase()}`);
        await editCrop(editingCrop.id, values);
        if (Platform.OS === 'web') {
          showAppToast(`✅ Crop ID (${activeCropId}) updated successfully!`, 'success');
        } else {
          showAlert('Crop Updated', `Crop ID (${activeCropId}) updated successfully!`);
        }
      } else {
        await addCrop(values);
      }
      setEditingCrop(null);
      setIsCropModalOpen(false);
    } catch (err: any) {
      const message = err?.response?.data?.message ?? 'Could not save this crop. Please try again.';
      if (message.toLowerCase().includes('upgrade')) {
        if (Platform.OS === 'web') {
          if (confirm(`🔒 Upgrade Your Plan\n\n${message}\n\nWould you like to view plan comparison table & upgrade now?`)) {
            setIsUpgradeModalOpen(true);
          }
        } else {
          showAlert('🔒 Upgrade Your Plan', message, [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Upgrade Plan 👑', onPress: () => setIsUpgradeModalOpen(true) },
          ]);
        }
      } else {
        if (Platform.OS === 'web') {
          showAppToast(message, 'info');
        } else {
          showAlert('Could Not Save Crop', message);
        }
      }
    }
  };

  const cropDeletionWindowDays = Number(settings?.cropDeletionWindowDays ?? 7);

  const getDaysRemainingForDeletion = (crop: RegisteredCropField) => {
    if (!crop.createdAt) return cropDeletionWindowDays;
    const createdMs = new Date(crop.createdAt).getTime();
    if (isNaN(createdMs)) return cropDeletionWindowDays;
    const elapsedMs = Date.now() - createdMs;
    const windowMs = cropDeletionWindowDays * 24 * 60 * 60 * 1000;
    const remainingMs = windowMs - elapsedMs;
    if (remainingMs <= 0) return 0;
    return Math.ceil(remainingMs / (24 * 60 * 60 * 1000));
  };

  const handleDeleteCrop = (crop: RegisteredCropField) => {
    const daysLeft = getDaysRemainingForDeletion(crop);
    if (daysLeft <= 0) {
      const msg = `Crops can only be deleted within ${cropDeletionWindowDays} days of registration. This crop can no longer be deleted. You can mark it as Completed instead.`;
      if (Platform.OS === 'web') {
        showAppToast(msg, 'info');
      } else {
        showAlert('Deletion Window Closed', msg);
      }
      return;
    }

    const confirmMsg = `Are you sure you want to delete "${crop.cropName}"? You have ${daysLeft} day(s) left in the deletion window. This action cannot be undone.`;
    if (Platform.OS === 'web') {
      if (window.confirm(confirmMsg)) {
        removeCrop(crop.id).then(() => {
          showAppToast(`✅ ${t('toastCropDeleted', 'Crop deleted successfully!')}`, 'success');
        }).catch((err: any) => {
          showAppToast(err?.response?.data?.message || err?.message || 'Could not delete crop.', 'error');
        });
      }
    } else {
      showAlert('Delete Crop', confirmMsg, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            removeCrop(crop.id).then(() => {
              showAlert('Success', 'Crop deleted successfully!');
            }).catch((err: any) => {
              showAlert('Error', err?.response?.data?.message || err?.message || 'Could not delete crop.');
            });
          },
        },
      ]);
    }
  };

  const requestCropStageChange = (
    item: RegisteredCropField,
    currentStage: CropStage,
    targetStage: CropStage
  ) => {
    const currLevel = STAGE_ORDER[currentStage];
    const targetLevel = STAGE_ORDER[targetStage];

    if (targetLevel === currLevel) return;

    // STRICT ONE-WAY PROGRESSION RULE: Cannot go back to a lower stage level
    if (targetLevel < currLevel) {
      if (Platform.OS === 'web') {
        showAppToast(`🔒 ${t('toastStageLocked', 'Stage Locked! Once moved to the next stage, a crop cannot return to previous stages.')}`, 'error');
      } else {
        showAlert(
          'Stage Locked 🔒',
          'Once moved to the next stage, a crop cannot return to previous stages!'
        );
      }
      return;
    }

    // Direct COMPLETED stage chip press: triggers mandatory sale / completion flow
    if (targetStage === 'COMPLETED') {
      handleCompleteCropRequest(item);
      return;
    }

    // Show Confirmation Warning Modal before advancing
    tap();
    setPendingStageUpdate({ id: item.id, currentStage, targetStage, cropName: item.cropName });
    setStageConfirmModalVisible(true);
  };

  const confirmCropStageChange = async () => {
    if (!pendingStageUpdate) return;
    if (pendingStageUpdate.targetStage === 'COMPLETED' && pendingStageUpdate.requiresEarlyReason) {
      const resolvedReason = earlyCloseReason === 'Other' ? earlyCloseCustomReason.trim() : earlyCloseReason.trim();
      if (!earlyCloseReason || !resolvedReason) {
        setEarlyReasonError('Please select a reason for completing without a sale entry.');
        return;
      }
    }
    tap();
    const targetStage = pendingStageUpdate.targetStage;
    const targetCropId = pendingStageUpdate.id;
    setStageConfirmModalVisible(false);
    setPendingStageUpdate(null);
    setIsEarlyReasonDropdownOpen(false);
    setEarlyReasonError(null);

    if (targetStage === 'COMPLETED') {
      const cropItem = (cropFields || [])?.find((c) => c.id === targetCropId);
      if (cropItem) {
        setCropToComplete(cropItem);
        setCompletionReviewModalVisible(true);
        return;
      }
    }

    try {
      await updateCropStage(targetCropId, targetStage);
      const nowIso = new Date().toISOString();
      setStageStartDatesMap((prev) => ({
        ...prev,
        [targetCropId]: { ...(prev[targetCropId] || {}), [targetStage]: nowIso },
      }));
    } catch (err: any) {
      const message = err?.response?.data?.message ?? 'Could not update crop stage. Please try again.';
      if (Platform.OS === 'web') {
        showAppToast(message, 'info');
      } else {
        showAlert('Could Not Update Stage', message);
      }
    }
  };

  const handleReviewSubmitted = async (cropId: string, review: CropCompletionReview) => {
    try {
      await recordCompletionReview(cropId, review);
      await updateCropStage(cropId, 'COMPLETED');
    } catch (err: any) {
      const message = err?.response?.data?.message ?? 'Could not submit completion review.';
      if (Platform.OS === 'web') showAppToast(message, 'info');
      else showAlert('Review Error', message);
    }
  };

  const openSaleModal = (crop: RegisteredCropField, isFinalCompletion: boolean = false) => {
    if (crop.stage !== 'HARVESTING') {
      if (Platform.OS === 'web') {
        showAppToast(`🔒 ${crop.cropName} is not in Harvesting Stage! Change crop stage to "Harvesting Ready 🌾" to enable sale.`, 'error');
      } else {
        showAlert(
          'Sale Locked 🔒',
          `${crop.cropName} is not in Harvesting Stage! Change crop stage to "Harvesting Ready 🌾" first.`
        );
      }
      return;
    }

    tap();
    setSelectedCropForSale(crop);
    setSaleQty('');
    setSaleRate(crop.pricePerUnit || '');
    setBuyerName('');
    setIsCompletingWithSale(isFinalCompletion);
    setSaleNotice(null);
    setSaleModalVisible(true);
  };

  const handleCompleteCropRequest = (crop: RegisteredCropField) => {
    // Require at least 1 sale entry or a completion reason dropdown when completing early
    const hasExistingSale = salesRecords.some((s) => s.cropId === crop.id);
    tap();
    setEarlyCloseReason('');
    setEarlyCloseCustomReason('');
    setIsEarlyReasonDropdownOpen(false);
    setEarlyReasonError(null);
    setPendingStageUpdate({
      id: crop.id,
      currentStage: crop.stage,
      targetStage: 'COMPLETED',
      cropName: crop.cropName,
      requiresEarlyReason: !hasExistingSale,
    });
    setStageConfirmModalVisible(true);
  };

  const submitQuickSale = async () => {
    if (!saleQty.trim() || Number(saleQty) <= 0 || !saleRate.trim() || Number(saleRate) <= 0) {
      setSaleNotice('⚠️ Please enter valid sale quantity and rate.');
      return;
    }
    if (!selectedCropForSale) return;

    tap();
    try {
      // recordSale auto-completes ONE_TIME crops; CONTINUOUS (daily) crops remain ACTIVE for ongoing daily sales.
      await recordSale(selectedCropForSale.id, { quantity: saleQty, rate: saleRate, buyerName });
      setSaleModalVisible(false);
      setIsCompletingWithSale(false);
    } catch (err: any) {
      const message = err?.response?.data?.message ?? 'Could not record this sale. Please try again.';
      setSaleNotice(`⚠️ ${message}`);
    }
  };

  const getCompletedCropSummary = (cropId: string, hItem: CropHistoryEntry) => {
    const cropSales = salesRecords.filter((s) => s.cropId === cropId || (hItem.cropId && s.cropId === hItem.cropId));

    let totalWeightNum = 0;
    let totalSalesAmountNum = 0;

    if (cropSales.length > 0) {
      totalWeightNum = cropSales.reduce((sum, s) => sum + (Number(s.quantity) || 0), 0);
      totalSalesAmountNum = cropSales.reduce((sum, s) => sum + (Number(s.totalAmount) || 0), 0);
    } else if (hItem.soldQuantity) {
      totalWeightNum = Number(hItem.soldQuantity) || 0;
      totalSalesAmountNum = Number(hItem.totalRevenue) || 0;
    }

    const count = cropSales.length || (hItem.soldQuantity ? 1 : 0);

    // Expenses linked to this crop
    const cropExpenses = (expenses || []).filter(
      (e) =>
        e.cropCycleId === hItem.id ||
        e.cropCycleId === hItem.cropId ||
        (e.plotId && e.plotId === hItem.id) ||
        (e.description && e.description.toLowerCase().includes((hItem.cropName || '').toLowerCase()))
    );
    const totalExpensesNum = cropExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

    // Labour linked to this crop
    const cropLabourWork = (labourWorkEntries || []).filter(
      (l) => l.cropCycleId === hItem.id || l.cropCycleId === hItem.cropId || l.plotId === hItem.id
    );
    const totalLabourWorkNum = cropLabourWork.reduce((sum, l) => sum + (Number(l.totalAmount) || 0), 0);

    const cropLabourPay = (labourPayments || []).filter(
      (p) => (p as any).cropCycleId === hItem.id || (p as any).cropCycleId === hItem.cropId
    );
    const totalLabourPayNum = cropLabourPay.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

    const totalLabourNum = totalLabourWorkNum > 0 ? totalLabourWorkNum : totalLabourPayNum;

    const netProfitOrLossNum = totalSalesAmountNum - (totalExpensesNum + totalLabourNum);

    // Advisor status check
    const isAdvisorHired =
      hItem.advisorStatus === 'ACCEPTED' ||
      !!hItem.completionReview?.doctorName ||
      (activeAdvisor && hItem.advisorStatus !== 'NONE');

    const advisorName =
      hItem.completionReview?.doctorName ||
      (hItem.advisorStatus === 'ACCEPTED' ? activeAdvisor?.name : null) ||
      (isAdvisorHired ? activeAdvisor?.name || 'Assigned Doctor' : null);

    // Completion date format
    const completionDateStr =
      hItem.completedDate ||
      (hItem.completionReview?.completedAt
        ? new Date(hItem.completionReview.completedAt).toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          })
        : 'Completed');

    return {
      totalWeight: `${totalWeightNum.toLocaleString('en-IN')} ${hItem.unit}`,
      totalAmount: `₹${totalSalesAmountNum.toLocaleString('en-IN')}`,
      totalSalesAmountNum,
      totalExpensesNum,
      totalLabourNum,
      netProfitOrLossNum,
      count,
      isAdvisorHired,
      advisorName,
      completionDateStr,
      cropSales,
      cropExpenses,
      cropLabourWork,
      cropLabourPay,
    };
  };

  const handleOpenAddCropModal = () => {
    tap();
    const maxActiveCrops = limits?.maxActiveCrops;

    const planDisplayName =
      plan === 'VIP' || plan === 'SUPER'
        ? 'Farmer VIP 👑'
        : plan === 'PRO'
        ? 'Farmer Basic'
        : plan === 'SMART'
        ? 'Farmer Pro'
        : 'Free Plan';

    if (maxActiveCrops != null && maxActiveCrops > 0) {
      const activeCropsCount = cropFields.filter((c) => c.status === 'ACTIVE').length;
      if (activeCropsCount >= maxActiveCrops) {
        const message = `⚠️ Active Crop Limit Reached!\nYour account/plan (${planDisplayName}) allows a maximum of ${maxActiveCrops} active crop(s) at a time (${activeCropsCount}/${maxActiveCrops}).\n\nPlease upgrade your plan OR complete an old crop to register a new crop.`;
        if (Platform.OS === 'web') {
          if (confirm(`🔒 Active Crop Limit Reached!\n\n${message}\n\nWould you like to view plan comparison table & upgrade now?`)) {
            setIsUpgradeModalOpen(true);
          }
        } else {
          showAlert('🔒 Active Crop Limit Reached!', message, [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Upgrade Plan 👑', onPress: () => setIsUpgradeModalOpen(true) },
          ]);
        }
        return;
      }
    }

    setEditingCrop(null);
    setIsCropModalOpen(true);
  };

  const getStageStartDate = (crop: RegisteredCropField) => {
    if ((crop as any).stageStartDate) return (crop as any).stageStartDate;
    if ((crop as any).stageUpdatedAt) {
      return new Date((crop as any).stageUpdatedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    }
    if (crop.stage === 'PLANTATION' || crop.stage === 'SOWING') {
      return crop.sowingDate ? crop.sowingDate.replace(/\s*\([^)]*\)/g, '').trim() : 'Sowing Date';
    }
    if ((crop as any).updatedAt) {
      return new Date((crop as any).updatedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
    }
    return crop.sowingDate ? crop.sowingDate.replace(/\s*\([^)]*\)/g, '').trim() : 'Started Recently';
  };

  const getLastDoneTask = (crop: RegisteredCropField) => {
    if ((crop as any).lastDoneTask) return (crop as any).lastDoneTask;
    if ((crop as any).previousActivity) return (crop as any).previousActivity;

    switch (crop.stage) {
      case 'PLANTATION':
      case 'SOWING':
        return 'Soil Preparation & Sowing Done';
      case 'VEGETATIVE':
      case 'GROWTH':
        return 'Fertilizer & NPK Drenching Done';
      case 'FLOWERING':
        return 'Fungicide & Blossom Care Spray Done';
      case 'HARVESTING':
        return 'Primary Harvesting & Grading Done';
      case 'COMPLETED':
        return 'Final Harvest & Field Clearing Done';
      default:
        return 'Sowing & Field Prep Done';
    }
  };

  const activeCropFields = useMemo(
    () => cropFields.filter((crop) => crop.status === 'ACTIVE' && crop.stage !== 'COMPLETED'),
    [cropFields]
  );

  const filteredActiveCropFields = useMemo(() => {
    const q = cropSearchQuery.trim().toLowerCase();
    if (!q) return activeCropFields;
    return activeCropFields.filter((crop) => {
      const displayCropId = (
        crop.cropId || (crop.id?.startsWith('CR-') ? crop.id : `CR-${crop.id?.slice(0, 6).toUpperCase()}`)
      ).toLowerCase();
      return (
        displayCropId.includes(q) ||
        (crop.id || '').toLowerCase().includes(q) ||
        (crop.cropName || '').toLowerCase().includes(q) ||
        (crop.variety || '').toLowerCase().includes(q) ||
        (crop.fieldName || '').toLowerCase().includes(q)
      );
    });
  }, [activeCropFields, cropSearchQuery]);

  const adoptedCropFields = useMemo(
    () => activeCropFields.filter((crop) => crop.advisorStatus === 'ACCEPTED'),
    [activeCropFields]
  );

  const renderHeroHeader = () => {
    return (
      <LinearGradient
        colors={isDark ? ['#030f08', '#061d10', '#092d19'] : ['#f0fdf4', '#dcfce7', '#bbf7d0']}
        style={[styles.hero, { gap: 10, marginHorizontal: SPACING.md, borderRadius: 16, marginTop: 8, paddingHorizontal: 16, paddingVertical: 12, borderWidth: 1, borderColor: isDark ? 'rgba(16, 185, 129, 0.25)' : '#bbf7d0' }]}
      >
        {/* Ambient Glow Orbs */}
        <View pointerEvents="none" style={{ position: 'absolute', width: 220, height: 220, borderRadius: 110, backgroundColor: isDark ? 'rgba(0,255,135,0.06)' : 'rgba(22,163,74,0.07)', top: -80, right: -60 }} />
        <View pointerEvents="none" style={{ position: 'absolute', width: 150, height: 150, borderRadius: 75, backgroundColor: isDark ? 'rgba(0,255,135,0.04)' : 'rgba(22,163,74,0.04)', bottom: -40, left: -30 }} />

        {/* Row 3: Sub-Tab Switcher (Highlighted 2-Tab Segmented Pill) */}
        <View
          style={[
            styles.subTabBar,
            {
              backgroundColor: isDark ? 'rgba(15, 23, 42, 0.58)' : 'rgba(226, 232, 240, 0.85)',
              borderColor: isDark ? 'rgba(52, 211, 153, 0.25)' : 'rgba(203, 213, 225, 0.9)',
              borderWidth: 1,
              borderRadius: 14,
              padding: 4,
              maxWidth: 560,
              width: '100%',
              alignSelf: 'center',
              marginTop: 6,
              gap: 4,
            },
          ]}
        >
          {(
            [
              {
                key: 'CROPS' as const,
                label: t('activeCropsTab', 'Active Crops'),
                hint: t('myFieldsHint', 'My Fields'),
                icon: 'leaf' as const,
                accent: '#16a34a',
                lightBg: '#ecfdf5',
                lightBorder: '#86efac',
                darkBg: 'rgba(22, 163, 74, 0.16)',
                darkBorder: 'rgba(74, 222, 128, 0.45)',
              },
              {
                key: 'CROP_CARE' as const,
                label: t('cropCareTab', 'Crop Care'),
                hint: t('scheduleSosHint', 'Schedule & SOS'),
                icon: 'medical' as const,
                accent: '#2563eb',
                lightBg: '#eff6ff',
                lightBorder: '#93c5fd',
                darkBg: 'rgba(37, 99, 235, 0.18)',
                darkBorder: 'rgba(96, 165, 250, 0.45)',
              },
              {
                key: 'DOCTORS' as const,
                label: t('doctorsTab', 'Doctors'),
                hint: t('hireChatHint', 'Hire & Chat'),
                icon: 'medkit' as const,
                accent: '#ea580c',
                lightBg: '#fff7ed',
                lightBorder: '#fdba74',
                darkBg: 'rgba(234, 88, 12, 0.18)',
                darkBorder: 'rgba(251, 146, 60, 0.45)',
              },
            ]
          ).map((tab) => {
            const isActive = activeSubTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                style={[
                  styles.subTabItem,
                  {
                    flex: 1,
                    minWidth: 0,
                    minHeight: 54,
                    borderRadius: 12,
                    borderWidth: isActive ? 1.5 : 1,
                    borderColor: isActive ? tab.accent : (isDark ? tab.darkBorder : tab.lightBorder),
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    paddingHorizontal: 6,
                    paddingVertical: 8,
                    backgroundColor: isActive
                      ? tab.accent
                      : (isDark ? tab.darkBg : tab.lightBg),
                  },
                  isActive && premiumShadow(tab.accent, 'sm'),
                ]}
                activeOpacity={0.85}
                onPress={() => {
                  tap();
                  setActiveSubTab(tab.key);
                }}
              >
                <View
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: 13,
                    flexShrink: 0,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: isActive ? 'rgba(255,255,255,0.22)' : `${tab.accent}20`,
                  }}
                >
                  <Ionicons
                    name={tab.icon}
                    size={15}
                    color={isActive ? '#ffffff' : tab.accent}
                  />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.78}
                    style={[
                      styles.subTabText,
                      {
                        color: isActive ? '#ffffff' : (isDark ? '#f8fafc' : '#0f172a'),
                        fontSize: 12.5,
                        fontFamily: isActive ? FONT.extraBold : FONT.bold,
                      },
                    ]}
                  >
                    {tab.label}
                  </Text>
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.78}
                    style={{
                      fontSize: 10,
                      fontFamily: FONT.semiBold,
                      color: isActive ? 'rgba(255,255,255,0.9)' : (isDark ? '#94a3b8' : '#475569'),
                    }}
                  >
                    {tab.hint}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </LinearGradient>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      {activeSubTab === 'CROPS' ? (
        /* Main Active Crops & Completed History List */
        <FlatList refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          data={filteredActiveCropFields}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            <View>
              {renderHeroHeader()}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: isCropSearchOpen ? 8 : 10, marginTop: 14, paddingHorizontal: SPACING.md }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flexShrink: 1, minWidth: 0 }}>
                  <Ionicons name="leaf" size={15} color={isDark ? '#4ade80' : '#16a34a'} />
                  <Text style={[styles.sectionTitle, { color: isDark ? '#ffffff' : '#0f172a', marginBottom: 0, flexShrink: 1 }]} numberOfLines={1}>{t('activeCrops', 'Active Crops')}</Text>
                  <View style={{ backgroundColor: isDark ? 'rgba(74,222,128,0.18)' : 'rgba(22,163,74,0.12)', paddingHorizontal: 7, paddingVertical: 2.5, borderRadius: 9, borderWidth: 1, borderColor: isDark ? 'rgba(74,222,128,0.35)' : 'rgba(22,163,74,0.3)' }}>
                    <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: isDark ? '#4ade80' : '#16a34a' }}>{filteredActiveCropFields.length}</Text>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <TouchableOpacity
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 19,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: isCropSearchOpen || cropSearchQuery.trim()
                        ? '#16a34a'
                        : (isDark ? 'rgba(255,255,255,0.08)' : '#f1f5f9'),
                      borderWidth: 1,
                      borderColor: isCropSearchOpen || cropSearchQuery.trim()
                        ? '#16a34a'
                        : (isDark ? 'rgba(255,255,255,0.14)' : '#cbd5e1'),
                    }}
                    activeOpacity={0.85}
                    accessibilityRole="button"
                    accessibilityLabel="Search crops by ID or name"
                    onPress={() => {
                      tap();
                      setIsCropSearchOpen((prev) => {
                        if (prev && cropSearchQuery) setCropSearchQuery('');
                        return !prev;
                      });
                    }}
                  >
                    <Ionicons
                      name={isCropSearchOpen ? 'close' : 'search'}
                      size={17}
                      color={isCropSearchOpen || cropSearchQuery.trim() ? '#ffffff' : (isDark ? '#e2e8f0' : '#334155')}
                    />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.topAddCropBtn, { backgroundColor: '#e11d48', shadowColor: '#e11d48', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.35, shadowRadius: 8, elevation: 5, maxWidth: '100%' }]}
                    activeOpacity={0.85}
                    onPress={handleOpenAddCropModal}
                  >
                    <Ionicons name="add-circle" size={15} color="#ffffff" />
                    <Text style={[styles.topAddCropBtnText, { color: '#ffffff' }]}>{t('addNewCrop', '+ Add Crop')}</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {isCropSearchOpen ? (
                <View style={{ paddingHorizontal: SPACING.md, marginBottom: 10 }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                      minHeight: 42,
                      borderRadius: 12,
                      paddingHorizontal: 12,
                      backgroundColor: isDark ? '#07150e' : '#ffffff',
                      borderWidth: 1.5,
                      borderColor: isDark ? 'rgba(74, 222, 128, 0.35)' : '#86efac',
                    }}
                  >
                    <Ionicons name="search" size={16} color={isDark ? '#4ade80' : '#16a34a'} />
                    <TextInput
                      style={{
                        flex: 1,
                        fontSize: 13,
                        fontFamily: FONT.medium,
                        color: isDark ? '#ffffff' : '#0f172a',
                        paddingVertical: 8,
                      }}
                      placeholder={t('searchCropsPlaceholder', 'Search by Crop ID, Crop Name, Variety or Plot...')}
                      placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                      value={cropSearchQuery}
                      onChangeText={setCropSearchQuery}
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                    {cropSearchQuery.length > 0 ? (
                      <TouchableOpacity
                        onPress={() => setCropSearchQuery('')}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <Ionicons name="close-circle" size={17} color={isDark ? '#94a3b8' : '#64748b'} />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>
              ) : null}
            </View>
          }
          ListEmptyComponent={
            <View style={[styles.center, { paddingTop: 24, gap: 10 }]}>
              <View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: isDark ? 'rgba(22,163,74,0.14)' : 'rgba(22,163,74,0.1)', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: isDark ? 'rgba(74,222,128,0.4)' : 'rgba(22,163,74,0.3)', shadowColor: '#16a34a', shadowOffset: { width: 0, height: 0 }, shadowOpacity: isDark ? 0.55 : 0.25, shadowRadius: 18, elevation: 10 }}>
                <Ionicons name="leaf" size={36} color={isDark ? '#4ade80' : '#16a34a'} />
              </View>
              <Text style={{ fontSize: 17, fontFamily: FONT.extraBold, color: isDark ? '#ffffff' : '#0f172a', textAlign: 'center' }}>
                {cropSearchQuery.trim() ? 'No Matching Crops Found' : 'No Active Crops'}
              </Text>
              <Text style={{ fontSize: 12.5, fontFamily: FONT.medium, color: isDark ? 'rgba(255,255,255,0.55)' : '#475569', textAlign: 'center', lineHeight: 18, maxWidth: 300 }}>
                {cropSearchQuery.trim()
                  ? `No active crop matched "${cropSearchQuery.trim()}". Try another Crop ID, Name, Variety, or Plot.`
                  : 'Register your first crop plot to start tracking yield, expenses & AI-powered care plans.'}
              </Text>
              {cropSearchQuery.trim() ? (
                <TouchableOpacity
                  style={{ backgroundColor: '#16a34a', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 24, flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}
                  activeOpacity={0.85}
                  onPress={() => setCropSearchQuery('')}
                >
                  <Ionicons name="close-circle-outline" size={17} color="#ffffff" />
                  <Text style={{ color: '#ffffff', fontFamily: FONT.extraBold, fontSize: 13 }}>Clear Search</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={{ backgroundColor: '#e11d48', paddingHorizontal: 22, paddingVertical: 11, borderRadius: 24, flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 4, shadowColor: '#e11d48', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 10, elevation: 6 }}
                  activeOpacity={0.85}
                  onPress={handleOpenAddCropModal}
                >
                  <Ionicons name="add-circle" size={18} color="#ffffff" />
                  <Text style={{ color: '#ffffff', fontFamily: FONT.extraBold, fontSize: 13.5 }}>+ Register First Crop</Text>
                </TouchableOpacity>
              )}
            </View>
          }
          renderItem={({ item }) => {
            const isHarvestingReady = item.stage === 'HARVESTING';
            const daysRemaining = getDaysRemainingForDeletion(item);
            const isWithin7DayWindow = daysRemaining > 0;
            const isAdvisorHired = item.advisorStatus === 'ACCEPTED' || (activeAdvisor && item.advisorStatus !== 'NONE');
            const isLinkedToDoctor = Boolean(isAdvisorHired || item.advisorStatus === 'PENDING');
            const canEditOrDelete = !isLinkedToDoctor || isAdminOrSuperAdmin;
            const advisorName = (item.advisorStatus === 'ACCEPTED' ? activeAdvisor?.name : null) || (isAdvisorHired ? activeAdvisor?.name || 'Assigned Doctor' : null);

            const stageAccent = item.stage === 'PLANTATION' || item.stage === 'SOWING' ? '#64748b'
              : item.stage === 'VEGETATIVE' || item.stage === 'GROWTH' ? '#16a34a'
              : item.stage === 'FLOWERING' ? '#db2777'
              : item.stage === 'HARVESTING' ? '#2563eb'
              : '#0f172a';
            const titleBarGradient: [string, string] = item.stage === 'PLANTATION' || item.stage === 'SOWING' ? ['#64748b', '#475569']
              : item.stage === 'VEGETATIVE' || item.stage === 'GROWTH' ? ['#16a34a', '#15803d']
              : item.stage === 'FLOWERING' ? ['#ec4899', '#db2777']
              : item.stage === 'HARVESTING' ? ['#2563eb', '#1d4ed8']
              : ['#0f172a', '#000000'];
            return (
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: isDark ? '#07150e' : '#ffffff',
                    borderColor: isDark ? 'rgba(255, 255, 255, 0.1)' : '#e2e8f0',
                    borderLeftColor: stageAccent,
                    borderLeftWidth: 4,
                    borderRadius: 14,
                    padding: 0,
                    marginBottom: 10,
                    marginHorizontal: SPACING.md,
                    overflow: 'hidden',
                  },
                  premiumShadow(stageAccent, 'sm'),
                ]}
              >
                {/* ── Block 1A: Responsive Colorful Gradient Title Bar ((Crop ID) + Field Name + Variety + Expand/Edit) ── */}
                {(() => {
                  const isCropExpanded = expandedActiveCropId === item.id;
                  return (
                    <>
                <LinearGradient
                  colors={titleBarGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'nowrap',
                    gap: 8,
                    paddingHorizontal: 12,
                    paddingVertical: 9,
                  }}
                >
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => {
                      tap();
                      setExpandedActiveCropId((prev) => (prev === item.id ? null : item.id));
                    }}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      flexDirection: 'row',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      columnGap: 6,
                      rowGap: 3,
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
                      <Text
                        style={{ fontSize: 10.5, fontFamily: FONT.extraBold, color: '#ffffff' }}
                        numberOfLines={1}
                      >
                        ({item.cropId || (item.id?.startsWith('CR-') ? item.id : `CR-${item.id?.slice(0, 6).toUpperCase()}`)})
                      </Text>
                    </View>

                    <Text
                      style={{ fontSize: 14, fontFamily: FONT.extraBold, color: '#ffffff', flexShrink: 1 }}
                      numberOfLines={1}
                    >
                      📍 {item.fieldName}
                    </Text>

                    {(item.variety || item.cropName) ? (
                      <Text
                        style={{ fontSize: 12, fontFamily: FONT.bold, color: 'rgba(255, 255, 255, 0.92)', flexShrink: 1 }}
                        numberOfLines={1}
                      >
                        · {item.variety || item.cropName}
                      </Text>
                    ) : null}
                  </TouchableOpacity>

                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    <TouchableOpacity
                      style={{
                        width: 30,
                        height: 30,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: canEditOrDelete ? 'rgba(255, 255, 255, 0.22)' : 'rgba(255, 255, 255, 0.12)',
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: canEditOrDelete ? 'rgba(255, 255, 255, 0.4)' : 'rgba(255, 255, 255, 0.22)',
                        flexShrink: 0,
                      }}
                      hitSlop={6}
                      activeOpacity={0.8}
                      accessibilityRole="button"
                      accessibilityLabel={canEditOrDelete ? 'Edit crop' : 'Crop editing locked (linked to Crop Doctor)'}
                      onPress={() => {
                        tap();
                        if (!canEditOrDelete) {
                          const msg = 'Editing is locked because this crop is linked to a Crop Doctor.';
                          if (Platform.OS === 'web') showAppToast(msg, 'error');
                          else showAlert('Editing Locked', msg);
                          return;
                        }
                        setEditingCrop(item);
                        setIsCropModalOpen(true);
                      }}
                    >
                      <Ionicons name={canEditOrDelete ? 'pencil' : 'lock-closed'} size={14} color="#ffffff" />
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={{
                        width: 28,
                        height: 28,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: 'rgba(255, 255, 255, 0.18)',
                        borderRadius: 8,
                      }}
                      hitSlop={6}
                      activeOpacity={0.8}
                      onPress={() => {
                        tap();
                        setExpandedActiveCropId((prev) => (prev === item.id ? null : item.id));
                      }}
                    >
                      <Ionicons name={isCropExpanded ? 'chevron-up' : 'chevron-down'} size={15} color="#ffffff" />
                    </TouchableOpacity>
                  </View>
                </LinearGradient>

                {/* ── Card Body ── */}
                {(item.area || item.plantCount || item.sowingDate || isCropExpanded) ? (
                <View style={{ paddingHorizontal: 10, paddingVertical: 8, gap: 8 }}>

                {/* ── Block 1B: Area, Plants & Sown Date Row (balanced responsive pills) ── */}
                {(item.area || item.plantCount || item.sowingDate) ? (
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => {
                      tap();
                      setExpandedActiveCropId((prev) => (prev === item.id ? null : item.id));
                    }}
                    style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'nowrap', gap: 6 }}
                  >
                    {item.area ? (
                      <View style={{ flex: 1, minWidth: 0, alignItems: 'center', backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#f8fafc', paddingHorizontal: 6, paddingVertical: 3.5, borderRadius: 8, borderWidth: 1, borderColor: isDark ? 'rgba(255,255,255,0.12)' : '#e2e8f0' }}>
                        <Text style={{ fontSize: 10.5, fontFamily: FONT.semiBold, color: isDark ? '#e2e8f0' : '#334155' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78}>
                          📐 {item.area}
                        </Text>
                      </View>
                    ) : null}

                    {item.plantCount ? (
                      <View style={{ flex: 1, minWidth: 0, alignItems: 'center', backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#f8fafc', paddingHorizontal: 6, paddingVertical: 3.5, borderRadius: 8, borderWidth: 1, borderColor: isDark ? 'rgba(255,255,255,0.12)' : '#e2e8f0' }}>
                        <Text style={{ fontSize: 10.5, fontFamily: FONT.semiBold, color: isDark ? '#cbd5e1' : '#334155' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78}>
                          🌱 {item.plantCount} Plants
                        </Text>
                      </View>
                    ) : null}

                    {item.sowingDate ? (
                      <View style={{ flex: 1, minWidth: 0, alignItems: 'center', backgroundColor: isDark ? 'rgba(56, 189, 248, 0.12)' : '#f0f9ff', paddingHorizontal: 6, paddingVertical: 3.5, borderRadius: 8, borderWidth: 1, borderColor: isDark ? 'rgba(56, 189, 248, 0.25)' : '#bae6fd' }}>
                        <Text style={{ fontSize: 10.5, fontFamily: FONT.semiBold, color: isDark ? '#7dd3fc' : '#0369a1' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78}>
                          📅 {formatDateDDMMYYYY(item.sowingDate)}
                        </Text>
                      </View>
                    ) : null}
                  </TouchableOpacity>
                ) : null}

                {/* ── Expanded Details (Stage, Doctor Status, Gallery, Satellite, Crop Log) ── */}
                {isCropExpanded ? (
                  <>

                {/* ── Block 1C: Stage & Activities Row ── */}
                <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>

                    {/* Stage Badge (tap to update) */}
                    {(() => {
                      const st = STAGE_META[item.stage] || { color: '#16a34a', label: 'Active' };
                      const canUpdate = item.stage !== 'COMPLETED';
                      const badgeStyle = {
                        flexDirection: 'row' as const,
                        alignItems: 'center' as const,
                        gap: 4,
                        backgroundColor: isDark ? 'rgba(0,0,0,0.32)' : '#ffffff',
                        paddingHorizontal: 8,
                        paddingVertical: 3,
                        minHeight: 26,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: st.color,
                      };
                      const badgeContent = (
                        <>
                          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: st.color }} />
                          <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: isDark ? '#ffffff' : '#0f172a' }} numberOfLines={1}>
                            {getStageLabel(item.stage)}
                          </Text>
                          {canUpdate && (
                            <Ionicons name="chevron-down" size={11} color={st.color} />
                          )}
                        </>
                      );
                      return canUpdate ? (
                        <TouchableOpacity
                          style={badgeStyle}
                          activeOpacity={0.78}
                          accessibilityRole="button"
                          accessibilityLabel={`Change stage from ${getStageLabel(item.stage)}`}
                          onPress={() => {
                            tap();
                            setStagePickerCrop(item);
                            setStagePickerVisible(true);
                          }}
                        >
                          {badgeContent}
                        </TouchableOpacity>
                      ) : (
                        <View style={badgeStyle}>{badgeContent}</View>
                      );
                    })()}

                    {/* Doctor / Self-Managed Status (directly right of Stage) */}
                    {isAdvisorHired ? (
                      <TouchableOpacity
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 4,
                          backgroundColor: isDark ? 'rgba(16, 185, 129, 0.18)' : '#ecfdf5',
                          paddingHorizontal: 8,
                          paddingVertical: 3.5,
                          minHeight: 26,
                          borderRadius: 8,
                          borderWidth: 1,
                          borderColor: isDark ? 'rgba(16, 185, 129, 0.4)' : '#a7f3d0',
                          flexShrink: 1,
                        }}
                        activeOpacity={0.8}
                        onPress={() => handleOpenDoctorDialog(item, advisorName)}
                      >
                        <Ionicons name="medical" size={11} color={isDark ? '#34d399' : '#15803d'} />
                        <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: isDark ? '#34d399' : '#15803d' }} numberOfLines={1}>
                          {advisorName ? `Dr. ${advisorName}` : 'Doctor Hired'}
                        </Text>
                      </TouchableOpacity>
                    ) : (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : '#f8fafc', paddingHorizontal: 8, paddingVertical: 3.5, minHeight: 26, borderRadius: 8, borderWidth: 1, borderColor: isDark ? 'rgba(255,255,255,0.1)' : '#e2e8f0' }}>
                        <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: isDark ? '#94a3b8' : '#64748b' }} numberOfLines={1}>
                          🩺 Self-Managed
                        </Text>
                      </View>
                    )}
                </View>

                {/* ── Block 3: Equal-Width Action Buttons (Crop Gallery + Satellite + Crop Log) ── */}
                <View style={{ flexDirection: 'row', alignItems: 'stretch', gap: 8, width: '100%', marginTop: 2 }}>
                  {(() => {
                    const cropGps = cropGpsDataMap[item.id] || item.gpsData;
                    const hasActiveMedia = isLocalGpsMediaActive(cropGps);
                    const mediaDaysLeft = hasActiveMedia
                      ? computeDaysRemaining(
                          cropGps?.mediaDisplayExpiresAt,
                          cropGps?.mediaCycleSavedAt || cropGps?.updatedAt,
                        )
                      : 0;
                    return (
                      <TouchableOpacity
                        style={{
                          flex: 1,
                          minWidth: 0,
                          minHeight: 38,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 5,
                          backgroundColor: isDark ? '#0f3822' : '#15803d',
                          borderWidth: 1,
                          borderColor: isDark ? 'rgba(16, 185, 129, 0.4)' : '#166534',
                          paddingVertical: 8,
                          paddingHorizontal: 8,
                          borderRadius: 9,
                        }}
                        activeOpacity={0.85}
                        onPress={() => {
                          tap();
                          setMediaModalInitialTab('CURRENT');
                          setSelectedCropForMedia(item);
                          setShowCropMediaModal(true);
                        }}
                      >
                        <Ionicons name="images" size={13} color="#ffffff" />
                        <Text
                          style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#ffffff' }}
                          numberOfLines={1}
                          adjustsFontSizeToFit
                          minimumFontScale={0.85}
                        >
                          {mediaDaysLeft > 0 ? `Gallery (${mediaDaysLeft}d)` : 'Crop Gallery'}
                        </Text>
                      </TouchableOpacity>
                    );
                  })()}

                  <TouchableOpacity
                    style={{
                      flex: 1,
                      minWidth: 0,
                      minHeight: 38,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 5,
                      backgroundColor: isDark ? 'rgba(148, 163, 184, 0.14)' : '#e2e8f0',
                      borderWidth: 1,
                      borderColor: isDark ? 'rgba(148, 163, 184, 0.25)' : '#cbd5e1',
                      paddingVertical: 8,
                      paddingHorizontal: 8,
                      borderRadius: 9,
                      opacity: 0.72,
                    }}
                    disabled={true}
                    activeOpacity={1}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: true }}
                    accessibilityLabel="Satellite (disabled)"
                    onPress={() => {
                      tap();
                      setSelectedCropForGps(item);
                      setShowLocationModal(true);
                    }}
                  >
                    <Text
                      style={{ fontSize: 11.5, fontFamily: FONT.bold, color: isDark ? '#94a3b8' : '#64748b' }}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.85}
                    >
                      Satellite
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={{
                      flex: 1,
                      minWidth: 0,
                      minHeight: 38,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 5,
                      backgroundColor: isDark ? '#0c4a6e' : '#0284c7',
                      borderWidth: 1,
                      borderColor: isDark ? 'rgba(56, 189, 248, 0.4)' : '#0369a1',
                      paddingVertical: 8,
                      paddingHorizontal: 8,
                      borderRadius: 9,
                    }}
                    activeOpacity={0.85}
                    onPress={() => {
                      tap();
                      setSelectedCropForActivities(item);
                      setShowActivitiesModal(true);
                    }}
                  >
                    <Ionicons name="calendar-outline" size={13} color="#ffffff" />
                    <Text
                      style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#ffffff' }}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.85}
                    >
                      Crop Log
                    </Text>
                  </TouchableOpacity>
                </View>
                  </>
                ) : null}
                </View>
                ) : null}
                    </>
                  );
                })()}
              </View>
            );
          }}

          /* COMPLETED CROPS HISTORY SECTION AT THE BOTTOM */
          ListFooterComponent={
            <View style={[styles.historySectionContainer, { borderTopColor: isDark ? 'rgba(255, 255, 255, 0.12)' : '#e2e8f0' }]}>
              <TouchableOpacity
                style={[styles.historySectionHeader, { backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : '#f8fafc', borderWidth: 1, borderColor: isDark ? 'rgba(255,255,255,0.09)' : '#e2e8f0', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10 }]}
                activeOpacity={0.75}
                onPress={() => {
                  tap();
                  setIsHistoryExpanded((v) => !v);
                }}
              >
                <Ionicons name="time" size={17} color={isDark ? '#4ade80' : '#15803d'} />
                <Text style={[styles.historySectionTitle, { color: isDark ? '#ffffff' : '#0f172a', flex: 1 }]}>
                  Completed Crops History
                </Text>
                <View style={{ backgroundColor: isDark ? 'rgba(74,222,128,0.18)' : 'rgba(22,163,74,0.12)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, borderWidth: 1, borderColor: isDark ? 'rgba(74,222,128,0.35)' : 'rgba(22,163,74,0.3)', marginRight: 6 }}>
                  <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: isDark ? '#4ade80' : '#16a34a' }}>{cropHistory.length}</Text>
                </View>
                <Ionicons name={isHistoryExpanded ? 'chevron-up' : 'chevron-down'} size={15} color={isDark ? '#94a3b8' : '#64748b'} />
              </TouchableOpacity>

              {!isHistoryExpanded ? null : cropHistory.length > 0 ? (
                cropHistory.map((hItem) => {
                  const summary = getCompletedCropSummary(hItem.id, hItem);
                  const isProfit = summary.netProfitOrLossNum >= 0;

                  return (
                    <TouchableOpacity
                      key={hItem.id}
                      style={[
                        styles.historyCard,
                        {
                          backgroundColor: isDark ? 'rgba(4,22,12,0.98)' : '#ffffff',
                          borderColor: isDark ? 'rgba(255,255,255,0.08)' : '#e2e8f0',
                          borderLeftColor: '#0f172a',
                          padding: 0,
                          overflow: 'hidden',
                        },
                        premiumShadow(isDark ? '#16a34a' : colors.shadowColor, 'sm'),
                      ]}
                      activeOpacity={0.8}
                      onPress={() => openHistoryDetail(hItem)}
                    >
                      {/* Full-Width Colored Title Bar Strip: Plot Name + (Crop ID) Only */}
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 6,
                          paddingHorizontal: 12,
                          paddingVertical: 8,
                          backgroundColor: '#0f172a',
                        }}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flex: 1, minWidth: 0, overflow: 'hidden' }}>
                          <Text style={{ fontSize: 13.5, fontFamily: FONT.extraBold, color: '#ffffff', flexShrink: 1 }} numberOfLines={1}>
                            📍 {hItem.fieldName}
                          </Text>
                          <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: 'rgba(255, 255, 255, 0.92)' }} numberOfLines={1}>
                            ({hItem.cropId || (hItem.id?.startsWith('C-') ? hItem.id : `C-${hItem.id?.slice(0, 5).toUpperCase()}`)})
                          </Text>
                        </View>
                      </View>

                      <View style={{ padding: 10 }}>
                        {/* Advisor Status Badge (moved below title bar) */}
                        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
                          {summary.isAdvisorHired ? (
                            <TouchableOpacity
                              style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: isDark ? 'rgba(21, 128, 61, 0.25)' : '#ecfdf5', paddingHorizontal: 7, paddingVertical: 2.5, borderRadius: 8, borderWidth: 1, borderColor: isDark ? 'rgba(34, 197, 94, 0.35)' : '#a7f3d0' }}
                              activeOpacity={0.8}
                              onPress={(e) => {
                                e.stopPropagation();
                                handleOpenDoctorDialog(hItem, summary.advisorName);
                              }}
                            >
                              <Ionicons name="medical" size={10} color={isDark ? '#4ade80' : '#15803d'} />
                              <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: isDark ? '#4ade80' : '#15803d' }} numberOfLines={1}>
                                Doctor Hired
                              </Text>
                            </TouchableOpacity>
                          ) : (
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : '#f8fafc', paddingHorizontal: 7, paddingVertical: 2.5, borderRadius: 8, borderWidth: 1, borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : '#e2e8f0' }}>
                              <Text style={{ fontSize: 10, fontFamily: FONT.medium, color: colors.textMuted }} numberOfLines={1}>
                                🩺 Self-Managed
                              </Text>
                            </View>
                          )}
                        </View>

                      {/* Row 2: Crop Period Timeline Strip (Under Farm/Plot Name) */}
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4, flexWrap: 'wrap' }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: isDark ? 'rgba(255, 255, 255, 0.04)' : '#f8fafc', paddingHorizontal: 6, paddingVertical: 2.5, borderRadius: 8, borderWidth: 1, borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#e2e8f0' }}>
                          {/* Sown Date Badge */}
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: isDark ? 'rgba(217, 119, 6, 0.2)' : '#fff7ed', paddingHorizontal: 5, paddingVertical: 1.5, borderRadius: 5, borderWidth: 1, borderColor: isDark ? 'rgba(245, 158, 11, 0.35)' : '#ffedd5' }}>
                            <Ionicons name="leaf" size={10} color={isDark ? '#fbbf24' : '#d97706'} />
                            <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: isDark ? '#fef3c7' : '#b45309' }}>
                              Sown: {hItem.sowingDate ? formatDateDDMMYYYY(hItem.sowingDate) : 'Sown'}
                            </Text>
                          </View>

                          <Ionicons name="arrow-forward-sharp" size={10} color={isDark ? '#64748b' : '#94a3b8'} />

                          {/* Completion Date Badge */}
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: isDark ? 'rgba(21, 128, 61, 0.2)' : '#ecfdf5', paddingHorizontal: 5, paddingVertical: 1.5, borderRadius: 5, borderWidth: 1, borderColor: isDark ? 'rgba(34, 197, 94, 0.35)' : '#a7f3d0' }}>
                            <Ionicons name="flag" size={9.5} color={isDark ? '#4ade80' : '#15803d'} />
                            <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: isDark ? '#86efac' : '#15803d' }}>
                              Completed: {summary.completionDateStr}
                            </Text>
                          </View>
                        </View>
                      </View>

                      {/* Row 3: Crop Name, Variety, Area & Plant Count */}
                      <View style={{ gap: 2, marginTop: 4 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                          <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: isDark ? '#4ade80' : '#15803d' }}>
                            🌾 {hItem.cropName} {hItem.variety ? `· ${hItem.variety}` : ''}
                          </Text>
                          {hItem.area ? (
                            <Text style={{ fontSize: 11, fontFamily: FONT.semiBold, color: isDark ? '#cbd5e1' : '#334155' }}>
                              · 📐 {hItem.area}
                            </Text>
                          ) : null}
                          {hItem.plantCount ? (
                            <Text style={{ fontSize: 11, fontFamily: FONT.semiBold, color: isDark ? '#cbd5e1' : '#334155' }}>
                              · 🪴 {hItem.plantCount} Plants
                            </Text>
                          ) : null}
                        </View>

                        {/* Under number of plants, show doctor name if doctor is hired */}
                        {summary.isAdvisorHired ? (
                          <TouchableOpacity
                            activeOpacity={0.8}
                            onPress={(e) => {
                              e.stopPropagation();
                              handleOpenDoctorDialog(hItem, summary.advisorName);
                            }}
                            style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 1 }}
                          >
                            <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: isDark ? '#38bdf8' : '#0369a1' }}>
                              🩺 Doctor: <Text style={{ fontFamily: FONT.extraBold, color: isDark ? '#7dd3fc' : '#0284c7' }}>{summary.advisorName || 'Dr. Preet Singh'}</Text>
                            </Text>
                            <Ionicons name="information-circle-outline" size={13} color={isDark ? '#38bdf8' : '#0284c7'} />
                          </TouchableOpacity>
                        ) : null}
                      </View>

                      {/* Compact Financial Summary Breakdown Grid (4 Badges) */}
                      <View style={{ flexDirection: 'row', gap: 4, marginTop: 7 }}>
                        {/* Sales */}
                        <View style={{ flex: 1, backgroundColor: isDark ? 'rgba(21, 128, 61, 0.15)' : '#f0fdf4', paddingHorizontal: 6, paddingVertical: 5, borderRadius: 8, borderWidth: 1, borderColor: isDark ? 'rgba(34, 197, 94, 0.3)' : '#bbf7d0' }}>
                          <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: isDark ? '#86efac' : '#166534' }} numberOfLines={1}>
                            💰 Sales ({summary.totalWeight})
                          </Text>
                          <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: isDark ? '#4ade80' : '#15803d', marginTop: 1 }}>
                            ₹{summary.totalSalesAmountNum.toLocaleString('en-IN')}
                          </Text>
                        </View>

                        {/* Expenses */}
                        <View style={{ flex: 1, backgroundColor: isDark ? 'rgba(194, 65, 12, 0.15)' : '#fff7ed', paddingHorizontal: 6, paddingVertical: 5, borderRadius: 8, borderWidth: 1, borderColor: isDark ? 'rgba(249, 115, 22, 0.3)' : '#ffedd5' }}>
                          <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: isDark ? '#fdba74' : '#9a3412' }} numberOfLines={1}>
                            💸 Inputs
                          </Text>
                          <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: isDark ? '#fb923c' : '#c2410c', marginTop: 1 }}>
                            ₹{summary.totalExpensesNum.toLocaleString('en-IN')}
                          </Text>
                        </View>

                        {/* Labour */}
                        <View style={{ flex: 1, backgroundColor: isDark ? 'rgba(194, 65, 12, 0.15)' : '#fff7ed', paddingHorizontal: 6, paddingVertical: 5, borderRadius: 8, borderWidth: 1, borderColor: isDark ? 'rgba(249, 115, 22, 0.3)' : '#ffedd5' }}>
                          <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: isDark ? '#fdba74' : '#9a3412' }} numberOfLines={1}>
                            👷 Labour
                          </Text>
                          <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: isDark ? '#fb923c' : '#c2410c', marginTop: 1 }}>
                            ₹{summary.totalLabourNum.toLocaleString('en-IN')}
                          </Text>
                        </View>

                        {/* Net Profit / Loss */}
                        <View
                          style={{
                            flex: 1.1,
                            backgroundColor: isProfit ? (isDark ? 'rgba(5, 150, 105, 0.2)' : '#ecfdf5') : (isDark ? 'rgba(220, 38, 38, 0.2)' : '#fef2f2'),
                            paddingHorizontal: 6,
                            paddingVertical: 5,
                            borderRadius: 8,
                            borderWidth: 1,
                            borderColor: isProfit ? (isDark ? 'rgba(16, 185, 129, 0.4)' : '#a7f3d0') : (isDark ? 'rgba(239, 68, 68, 0.4)' : '#fecaca'),
                          }}
                        >
                          <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: isProfit ? (isDark ? '#6ee7b7' : '#065f46') : (isDark ? '#fca5a5' : '#991b1b') }} numberOfLines={1}>
                            {isProfit ? '📈 Net Profit' : '📉 Net Loss'}
                          </Text>
                          <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: isProfit ? (isDark ? '#34d399' : '#047857') : (isDark ? '#f87171' : '#dc2626'), marginTop: 1 }}>
                            {isProfit ? '+' : '-'}₹{Math.abs(summary.netProfitOrLossNum).toLocaleString('en-IN')}
                          </Text>
                        </View>
                      </View>

                      {/* Footer Action Bar */}
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6, paddingTop: 5, borderTopWidth: 1, borderTopColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#f1f5f9' }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <Ionicons name="sparkles" size={12} color={isDark ? '#4ade80' : '#16a34a'} />
                          <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: isDark ? '#4ade80' : '#16a34a' }}>
                            Tap for full audit statement & receipts
                          </Text>
                        </View>
                        <Ionicons name="chevron-forward" size={14} color={isDark ? '#4ade80' : '#16a34a'} />
                      </View>
                      </View>
                    </TouchableOpacity>
                  );
                })
              ) : (
                <View style={[styles.historyEmptyBox, { backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : '#f8fafc', borderColor: isDark ? 'rgba(255,255,255,0.08)' : '#e2e8f0', alignItems: 'center', gap: 8 }]}>
                  <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: isDark ? 'rgba(22,163,74,0.12)' : 'rgba(22,163,74,0.08)', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: isDark ? 'rgba(74,222,128,0.3)' : 'rgba(22,163,74,0.2)' }}>
                    <Ionicons name="checkmark-done-circle-outline" size={28} color={isDark ? '#4ade80' : '#16a34a'} />
                  </View>
                  <Text style={[styles.historyEmptyText, { color: isDark ? '#94a3b8' : '#64748b' }]}>No Completed Crops Yet</Text>
                  <Text style={[styles.historyEmptySub, { color: isDark ? '#64748b' : '#94a3b8', textAlign: 'center' }]}>
                    Completed crop cycles will appear here with full yield, revenue & profit-loss breakdown.
                  </Text>
                </View>
              )}
            </View>
          }
        />
      ) : activeSubTab === 'MEDIA_RECORDS' ? (
        /* DEDICATED CROP GALLERY MODULE VIEW */
        <MediaRecordHubView
          headerComponent={renderHeroHeader()}
          crops={activeCropFields}
          refreshSignal={mediaRefreshKey}
          onOpenMediaRecord={(crop, tab = 'CURRENT') => {
            tap();
            setMediaModalInitialTab(tab);
            setSelectedCropForMedia(crop);
            setShowCropMediaModal(true);
          }}
          onOpenCropActivities={(crop) => {
            tap();
            setSelectedCropForActivities(crop);
            setShowActivitiesModal(true);
          }}
        />
      ) : (
        /* CROP DOCTOR / CROP CARE ADVISORY SECTION */
        <CropDoctorCareView
          headerComponent={renderHeroHeader()}
          controlledCareSubTab={activeSubTab === 'DOCTORS' ? 'DOCTOR' : 'CROPS'}
          onCareSubTabChange={(tab) => setActiveSubTab(tab === 'DOCTOR' ? 'DOCTORS' : 'CROP_CARE')}
        />
      )}

      {/* STAGE CHANGE WARNING CONFIRMATION MODAL */}
      <Modal visible={stageConfirmModalVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.warningModalCard}>
            <View style={styles.warningIconWrap}>
              <Ionicons name="warning" size={32} color="#d97706" />
            </View>

            <Text style={styles.warningTitle}>
              {pendingStageUpdate?.targetStage === 'COMPLETED'
                ? 'Complete Crop Cycle 🌾'
                : 'Stage Change Warning ⚠️'}
            </Text>
            <Text style={styles.warningDesc}>
              {pendingStageUpdate?.targetStage === 'COMPLETED'
                ? `Are you sure you want to mark ${pendingStageUpdate?.cropName} as Completed? All uploaded videos for this crop will be permanently deleted, and this crop will permanently move to Crop History.`
                : `Are you sure you want to change the stage of ${pendingStageUpdate?.cropName} to ${pendingStageUpdate ? STAGE_LABELS[pendingStageUpdate.targetStage] : ''}?`}
            </Text>

            {pendingStageUpdate?.targetStage === 'COMPLETED' ? (
              <View style={{ width: '100%', gap: 10 }}>
                {pendingStageUpdate?.requiresEarlyReason ? (
                  <View style={{ width: '100%', gap: 6, backgroundColor: '#fffbeb', borderWidth: 1, borderColor: '#fde68a', borderRadius: RADIUS.md, padding: 10 }}>
                    <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#92400e' }}>
                      No sale recorded yet. Select reason to complete *
                    </Text>
                    <TouchableOpacity
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        backgroundColor: '#ffffff',
                        borderWidth: 1,
                        borderColor: earlyReasonError ? '#dc2626' : '#cbd5e1',
                        borderRadius: RADIUS.sm,
                        paddingHorizontal: 10,
                        height: 38,
                      }}
                      onPress={() => {
                        tap();
                        setIsEarlyReasonDropdownOpen((prev) => !prev);
                      }}
                    >
                      <Text style={{ fontSize: 12.5, fontFamily: FONT.medium, color: earlyCloseReason ? '#0f172a' : '#64748b', flex: 1 }} numberOfLines={1}>
                        {earlyCloseReason || 'Choose completion reason...'}
                      </Text>
                      <Ionicons name={isEarlyReasonDropdownOpen ? 'chevron-up' : 'chevron-down'} size={15} color="#64748b" />
                    </TouchableOpacity>

                    {isEarlyReasonDropdownOpen ? (
                      <View style={{ backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: RADIUS.sm, overflow: 'hidden' }}>
                        {EARLY_COMPLETION_REASONS.map((reason) => {
                          const active = earlyCloseReason === reason;
                          return (
                            <TouchableOpacity
                              key={reason}
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                paddingHorizontal: 10,
                                paddingVertical: 8,
                                backgroundColor: active ? '#f0fdf4' : '#ffffff',
                                borderBottomWidth: 1,
                                borderBottomColor: '#f1f5f9',
                              }}
                              onPress={() => {
                                tap();
                                setEarlyCloseReason(reason);
                                setIsEarlyReasonDropdownOpen(false);
                                setEarlyReasonError(null);
                              }}
                            >
                              <Text style={{ fontSize: 12, fontFamily: active ? FONT.bold : FONT.medium, color: active ? '#15803d' : '#0f172a' }}>
                                {reason}
                              </Text>
                              {active ? <Ionicons name="checkmark-circle" size={15} color="#16a34a" /> : null}
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    ) : null}

                    {earlyCloseReason === 'Other' ? (
                      <TextInput
                        value={earlyCloseCustomReason}
                        onChangeText={(txt) => {
                          setEarlyCloseCustomReason(txt);
                          if (txt.trim()) setEarlyReasonError(null);
                        }}
                        placeholder="Write your reason..."
                        placeholderTextColor="#94a3b8"
                        style={{
                          backgroundColor: '#ffffff',
                          borderWidth: 1,
                          borderColor: earlyReasonError ? '#dc2626' : '#cbd5e1',
                          borderRadius: RADIUS.sm,
                          paddingHorizontal: 10,
                          paddingVertical: 8,
                          fontSize: 12.5,
                          color: '#0f172a',
                        }}
                      />
                    ) : null}

                    {earlyReasonError ? (
                      <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#dc2626' }}>
                        {earlyReasonError}
                      </Text>
                    ) : null}
                  </View>
                ) : null}

                <View style={[styles.warningHighlightBox, { backgroundColor: '#fef2f2', borderColor: '#fca5a5' }]}>
                  <Ionicons name="videocam-off" size={18} color="#dc2626" />
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text style={[styles.warningHighlightText, { color: '#b91c1c', fontFamily: FONT.bold }]}>
                      ⚠️ Field Videos Will Be Deleted Permanently
                    </Text>
                    <Text style={[styles.warningHighlightText, { color: '#991b1b', fontSize: 11 }]}>
                      To optimize storage, all 60-second live field videos will be removed upon completion. Your verified live photos, doctor advice, and harvest bahi-khata records will remain preserved forever in Past History.
                    </Text>
                  </View>
                </View>
              </View>
            ) : (
              <View style={styles.warningHighlightBox}>
                <Ionicons name="lock-closed" size={16} color="#b45309" />
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <Text style={styles.warningHighlightText}>
                    ⚠️ Note: Once advanced to the next stage, you CANNOT revert to previous stages!
                  </Text>
                  {pendingStageUpdate?.currentStage === 'PLANTATION' ? (
                    <Text style={[styles.warningHighlightText, { color: '#dc2626', fontFamily: FONT.bold }]}>
                      🔒 Notice: After leaving Plantation stage, crop specifications (Edit Crop Details) can no longer be modified!
                    </Text>
                  ) : null}
                </View>
              </View>
            )}

            <View style={styles.modalActionRow}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => {
                  tap();
                  setStageConfirmModalVisible(false);
                  setPendingStageUpdate(null);
                }}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.confirmWarningBtn}
                onPress={confirmCropStageChange}
              >
                <Ionicons name="arrow-forward-circle" size={18} color="#ffffff" />
                <Text style={styles.confirmSaleText}>
                  {pendingStageUpdate?.targetStage === 'COMPLETED' ? 'Yes, Complete Crop' : 'Yes, Change Stage'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* UPDATE STAGE PICKER MODAL (SUPER-PREMIUM) */}
      <Modal visible={stagePickerVisible} transparent animationType="fade">
        <View style={{
          flex: 1,
          backgroundColor: isDark ? 'rgba(0, 0, 0, 0.78)' : 'rgba(15, 23, 42, 0.65)',
          justifyContent: 'center',
          alignItems: 'center',
          padding: 16,
        }}>
          <View style={{
            width: '100%',
            maxWidth: 440,
            backgroundColor: isDark ? '#090e17' : '#ffffff',
            borderRadius: 18,
            borderWidth: 1.2,
            borderColor: isDark ? 'rgba(74, 222, 128, 0.28)' : '#e2e8f0',
            padding: 20,
            gap: 14,
            ...premiumShadow(isDark ? '#000000' : '#0f172a', 'lg'),
          }}>
            {/* Header */}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <View style={{
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  backgroundColor: isDark ? 'rgba(74, 222, 128, 0.14)' : '#ecfdf5',
                  borderWidth: 1,
                  borderColor: isDark ? 'rgba(74, 222, 128, 0.3)' : '#a7f3d0',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                  <Ionicons name="trending-up" size={19} color={isDark ? '#4ade80' : '#16a34a'} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{
                    fontSize: 16,
                    fontFamily: FONT.extraBold,
                    color: isDark ? '#ffffff' : '#0f172a',
                    letterSpacing: -0.2,
                  }}>
                    Update Crop Stage
                  </Text>
                  <Text style={{
                    fontSize: 11.5,
                    fontFamily: FONT.medium,
                    color: isDark ? '#94a3b8' : '#64748b',
                    marginTop: 1,
                  }} numberOfLines={1}>
                    {stagePickerCrop?.cropName} {stagePickerCrop?.variety ? `(${stagePickerCrop.variety})` : ''}
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                onPress={() => {
                  tap();
                  setStagePickerVisible(false);
                  setStagePickerCrop(null);
                }}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : '#f1f5f9',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="close" size={18} color={isDark ? '#94a3b8' : '#64748b'} />
              </TouchableOpacity>
            </View>

            {/* Current Stage Strip */}
            <View style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: isDark ? 'rgba(255, 255, 255, 0.03)' : '#f8fafc',
              borderWidth: 1,
              borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#e2e8f0',
              borderRadius: 10,
              paddingHorizontal: 12,
              paddingVertical: 8,
            }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: isDark ? '#94a3b8' : '#64748b' }}>
                  Current Active Stage:
                </Text>
                <Text style={{ fontSize: 11.5, fontFamily: FONT.extraBold, color: isDark ? '#4ade80' : '#15803d' }}>
                  {stagePickerCrop ? (translateCropStage(stagePickerCrop.stage, language) || STAGE_META[stagePickerCrop.stage]?.label || stagePickerCrop.stage) : ''}
                </Text>
              </View>
              <View style={{
                backgroundColor: isDark ? 'rgba(245, 158, 11, 0.15)' : '#fef3c7',
                paddingHorizontal: 7,
                paddingVertical: 2,
                borderRadius: 6,
              }}>
                <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: isDark ? '#fbbf24' : '#b45309' }}>
                  1-Way Next
                </Text>
              </View>
            </View>

            {/* Stage Options List (Previous/Active with dates, ONLY immediate next stage enabled) */}
            <View style={{ gap: 8 }}>
              {stagePickerCrop &&
                STAGE_PICKER_OPTIONS.map((st) => {
                  const currentOrder = STAGE_ORDER[stagePickerCrop.stage] || 1;
                  const itemOrder = STAGE_ORDER[st.key];
                  const isReached = itemOrder <= currentOrder;
                  const isCurrentActive = itemOrder === currentOrder;
                  const isNextStage = itemOrder === currentOrder + 1;
                  const isDisabled = !isNextStage;
                  const stageDateLabel = isReached ? getStageStartDateLabel(stagePickerCrop, st.key) : '';

                  const stageIcon =
                    st.key === 'PLANTATION'
                      ? 'sprout'
                      : st.key === 'VEGETATIVE'
                      ? 'leaf'
                      : st.key === 'FLOWERING'
                      ? 'flower'
                      : st.key === 'HARVESTING'
                      ? 'cut'
                      : 'checkmark-done-circle';

                  return (
                    <TouchableOpacity
                      key={st.key}
                      disabled={isDisabled}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        paddingHorizontal: 12,
                        paddingVertical: 10,
                        borderRadius: 12,
                        backgroundColor: isCurrentActive
                          ? isDark
                            ? 'rgba(22, 163, 74, 0.14)'
                            : '#f0fdf4'
                          : isDark
                          ? 'rgba(255, 255, 255, 0.03)'
                          : '#ffffff',
                        borderWidth: 1.2,
                        borderColor: isCurrentActive
                          ? '#16a34a'
                          : isNextStage
                          ? st.color
                          : isDark
                          ? 'rgba(255, 255, 255, 0.08)'
                          : '#e2e8f0',
                        gap: 10,
                        opacity: !isReached && !isNextStage ? 0.45 : 1,
                        ...premiumShadow(colors.shadowColor, 'xs'),
                      }}
                      activeOpacity={0.82}
                      onPress={() => {
                        if (isDisabled) return;
                        tap();
                        setStagePickerVisible(false);
                        if (stagePickerCrop) {
                          requestCropStageChange(stagePickerCrop, stagePickerCrop.stage, st.key);
                        }
                        setStagePickerCrop(null);
                      }}
                    >
                      <View style={{
                        width: 34,
                        height: 34,
                        borderRadius: 10,
                        backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : '#f8fafc',
                        borderWidth: 1,
                        borderColor: isReached ? '#16a34a' : st.color,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}>
                        <Ionicons
                          name={(stageIcon === 'sprout' ? 'leaf-outline' : stageIcon) as any}
                          size={17}
                          color={isReached ? '#16a34a' : st.color}
                        />
                      </View>

                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text
                          style={{
                            fontSize: 13.5,
                            fontFamily: FONT.extraBold,
                            color: isDark ? '#ffffff' : '#0f172a',
                          }}
                          numberOfLines={1}
                        >
                          {st.label}
                        </Text>
                      </View>

                      {isReached ? (
                        <View style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 4,
                          backgroundColor: isDark ? 'rgba(22, 163, 74, 0.18)' : '#dcfce7',
                          paddingHorizontal: 8,
                          paddingVertical: 4,
                          borderRadius: RADIUS.pill,
                        }}>
                          <Ionicons name="checkmark-circle" size={12} color="#16a34a" />
                          <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: isDark ? '#86efac' : '#15803d' }}>
                            {isCurrentActive ? `Active • ${stageDateLabel}` : stageDateLabel}
                          </Text>
                        </View>
                      ) : isNextStage ? (
                        <View style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 3,
                          backgroundColor: isDark ? 'rgba(255, 255, 255, 0.04)' : '#f1f5f9',
                          paddingHorizontal: 8,
                          paddingVertical: 5,
                          borderRadius: RADIUS.pill,
                          borderWidth: 1,
                          borderColor: st.color,
                        }}>
                          <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: st.color }}>
                            Select
                          </Text>
                          <Ionicons name="chevron-forward" size={13} color={st.color} />
                        </View>
                      ) : (
                        <Ionicons name="lock-closed" size={14} color="#94a3b8" />
                      )}
                    </TouchableOpacity>
                  );
                })}
            </View>

            {/* Cancel Button */}
            <TouchableOpacity
              style={{
                alignItems: 'center',
                justifyContent: 'center',
                paddingVertical: 10,
                borderRadius: 10,
                backgroundColor: isDark ? 'rgba(255, 255, 255, 0.04)' : '#f8fafc',
                borderWidth: 1,
                borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#cbd5e1',
                marginTop: 2,
              }}
              activeOpacity={0.8}
              onPress={() => {
                tap();
                setStagePickerVisible(false);
                setStagePickerCrop(null);
              }}
            >
              <Text style={{
                fontSize: 12.5,
                fontFamily: FONT.bold,
                color: isDark ? '#94a3b8' : '#475569',
              }}>
                Cancel
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Quick Crop Sale Logger Modal */}
      <Modal visible={saleModalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.saleModalCard}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalHeaderTitle}>
                {isCompletingWithSale ? `Final Sale & Complete ${selectedCropForSale?.cropName}` : `Sale ${selectedCropForSale?.cropName}`}
              </Text>
              <TouchableOpacity onPress={() => setSaleModalVisible(false)}>
                <Ionicons name="close" size={20} color="#475569" />
              </TouchableOpacity>
            </View>

            {selectedCropForSale ? (
              <>
                <View style={styles.saleCropBanner}>
                  <Ionicons name="checkmark-circle" size={20} color="#16a34a" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.bannerTitle}>{selectedCropForSale.cropName} · 🌾 Ready for Harvest</Text>
                    <Text style={styles.bannerSub}>
                      Field: {selectedCropForSale.fieldName} (ID: {selectedCropForSale.cropId || selectedCropForSale.id}) · Unit: {selectedCropForSale.unit}
                    </Text>
                  </View>
                </View>

                <Text style={styles.modalLabel}>Sale Quantity (in {selectedCropForSale.unit}) *</Text>
                <TextInput
                  style={styles.modalInput}
                  placeholder={`e.g. 50 ${selectedCropForSale.unit}`}
                  placeholderTextColor="#94a3b8"
                  keyboardType="numeric"
                  value={saleQty}
                  onChangeText={setSaleQty}
                />

                <Text style={styles.modalLabel}>Selling Price per {selectedCropForSale.unit} (₹) *</Text>
                <TextInput
                  style={styles.modalInput}
                  placeholder={`Rate per ${selectedCropForSale.unit}`}
                  placeholderTextColor="#94a3b8"
                  keyboardType="numeric"
                  value={saleRate}
                  onChangeText={setSaleRate}
                />

                {Number(saleQty) > 0 && Number(saleRate) > 0 ? (
                  <View style={styles.revenueCalcBox}>
                    <Text style={styles.revTitle}>Total Sale Revenue:</Text>
                    <Text style={styles.revValue}>
                      {saleQty} {selectedCropForSale.unit} × ₹{saleRate} = ₹
                      {(Number(saleQty) * Number(saleRate)).toLocaleString('en-IN')}
                    </Text>
                  </View>
                ) : null}

                <PartyPicker
                  parties={saleParties}
                  selectedParty={selectedSaleParty}
                  onSelect={(party) => {
                    setSelectedSaleParty(party);
                    setBuyerName(party?.name ?? '');
                  }}
                  onTextChange={setBuyerName}
                  onCreate={async (payload) => createParty.mutateAsync(payload)}
                  accentColor={theme.primary}
                  label="Buyer / Mandi Trader Name"
                  placeholder="e.g. Bathinda Mandi Merchant"
                />

                {selectedCropForSale.harvestType === 'CONTINUOUS' ? (
                  <View style={[styles.warningHighlightBox, { backgroundColor: '#e0f2fe', borderColor: '#bae6fd' }]}>
                    <Ionicons name="information-circle" size={16} color="#0284c7" />
                    <Text style={[styles.warningHighlightText, { color: '#0369a1' }]}>
                      ℹ️ Daily Sale Log: Logging this sale records daily revenue for {selectedCropForSale.cropName}. The crop stays active for future sales.
                    </Text>
                  </View>
                ) : (
                  <View style={[styles.warningHighlightBox, { backgroundColor: '#fef2f2', borderColor: '#fca5a5' }]}>
                    <Ionicons name="videocam-off" size={16} color="#dc2626" />
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text style={[styles.warningHighlightText, { color: '#b91c1c', fontFamily: FONT.bold }]}>
                        ⚠️ Seasonal One-Time Sale: Completes Crop & Moves to History
                      </Text>
                      <Text style={[styles.warningHighlightText, { color: '#991b1b', fontSize: 11 }]}>
                        Field videos will be permanently deleted to save storage upon completion. Verified live photos and harvest accounts will remain safely preserved in Past History.
                      </Text>
                    </View>
                  </View>
                )}

                {saleNotice ? <Text style={styles.errorNoticeText}>{saleNotice}</Text> : null}

                <View style={styles.modalActionRow}>
                  <TouchableOpacity
                    style={styles.cancelBtn}
                    onPress={() => setSaleModalVisible(false)}
                  >
                    <Text style={styles.cancelBtnText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.confirmSaleBtn}
                    onPress={submitQuickSale}
                  >
                    <Ionicons name="checkmark-done" size={18} color="#ffffff" />
                    <Text style={styles.confirmSaleText}>Confirm & Log Revenue</Text>
                  </TouchableOpacity>
                </View>
              </>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Completed Crop Full Details Modal */}
      <Modal visible={detailModalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.saleModalCard, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
            <View style={styles.modalHeaderRow}>
              <Text style={[styles.modalHeaderTitle, { color: colors.text }]}>
                {selectedHistoryCrop ? `${selectedHistoryCrop.cropName} · Full Details` : 'Crop Details'}
              </Text>
              <TouchableOpacity onPress={() => setDetailModalVisible(false)}>
                <Ionicons name="close" size={20} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            {selectedHistoryCrop ? (
              <ScrollView style={{ maxHeight: '85%' }} contentContainerStyle={{ paddingBottom: 20 }} nestedScrollEnabled>
                <View style={styles.detailListWrap}>
                  {(() => {
                    const summary = getCompletedCropSummary(selectedHistoryCrop.id, selectedHistoryCrop);
                    const isProfit = summary.netProfitOrLossNum >= 0;

                    return (
                      <View
                        style={[
                          styles.historyCard,
                          {
                            backgroundColor: isDark ? 'rgba(255, 255, 255, 0.03)' : '#ffffff',
                            borderRadius: 14,
                            padding: 0,
                            marginBottom: 10,
                            borderWidth: 1,
                            borderColor: colors.cardBorder,
                            overflow: 'hidden',
                          },
                          premiumShadow(colors.shadowColor, 'sm'),
                        ]}
                      >
                        {/* Full-Width Colored Title Bar Strip: Plot Name + (Crop ID) Only */}
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 6,
                            paddingHorizontal: 12,
                            paddingVertical: 8,
                            backgroundColor: '#0f172a',
                          }}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flex: 1, minWidth: 0, overflow: 'hidden' }}>
                            <Text style={{ fontSize: 13.5, fontFamily: FONT.extraBold, color: '#ffffff', flexShrink: 1 }} numberOfLines={1}>
                              📍 {selectedHistoryCrop.fieldName}
                            </Text>
                            <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: 'rgba(255, 255, 255, 0.92)' }} numberOfLines={1}>
                              ({selectedHistoryCrop.cropId || (selectedHistoryCrop.id?.startsWith('C-') ? selectedHistoryCrop.id : `C-${selectedHistoryCrop.id?.slice(0, 5).toUpperCase()}`)})
                            </Text>
                          </View>
                        </View>

                        <View style={{ padding: 10 }}>
                          {/* Advisor Status Badge (moved below title bar) */}
                          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
                            {summary.isAdvisorHired ? (
                              <TouchableOpacity
                                style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: isDark ? 'rgba(21, 128, 61, 0.25)' : '#ecfdf5', paddingHorizontal: 7, paddingVertical: 2.5, borderRadius: 8, borderWidth: 1, borderColor: isDark ? 'rgba(34, 197, 94, 0.35)' : '#a7f3d0' }}
                                activeOpacity={0.8}
                                onPress={() => handleOpenDoctorDialog(selectedHistoryCrop, summary.advisorName)}
                              >
                                <Ionicons name="medical" size={10} color={isDark ? '#4ade80' : '#15803d'} />
                                <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: isDark ? '#4ade80' : '#15803d' }} numberOfLines={1}>
                                  Doctor Hired
                                </Text>
                              </TouchableOpacity>
                            ) : (
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : '#f8fafc', paddingHorizontal: 7, paddingVertical: 2.5, borderRadius: 8, borderWidth: 1, borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : '#e2e8f0' }}>
                                <Text style={{ fontSize: 10, fontFamily: FONT.medium, color: colors.textMuted }} numberOfLines={1}>
                                  🩺 Self-Managed
                                </Text>
                              </View>
                            )}
                          </View>

                        {/* Row 2: Crop Period Timeline Strip */}
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4, flexWrap: 'wrap' }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: isDark ? 'rgba(255, 255, 255, 0.04)' : '#f8fafc', paddingHorizontal: 6, paddingVertical: 2.5, borderRadius: 8, borderWidth: 1, borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#e2e8f0' }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: isDark ? 'rgba(217, 119, 6, 0.2)' : '#fff7ed', paddingHorizontal: 5, paddingVertical: 1.5, borderRadius: 5, borderWidth: 1, borderColor: isDark ? 'rgba(245, 158, 11, 0.35)' : '#ffedd5' }}>
                              <Ionicons name="leaf" size={10} color={isDark ? '#fbbf24' : '#d97706'} />
                              <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: isDark ? '#fef3c7' : '#b45309' }}>
                                Sown: {selectedHistoryCrop.sowingDate ? formatDateDDMMYYYY(selectedHistoryCrop.sowingDate) : 'Sown'}
                              </Text>
                            </View>

                            <Ionicons name="arrow-forward-sharp" size={10} color={isDark ? '#64748b' : '#94a3b8'} />

                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: isDark ? 'rgba(21, 128, 61, 0.2)' : '#ecfdf5', paddingHorizontal: 5, paddingVertical: 1.5, borderRadius: 5, borderWidth: 1, borderColor: isDark ? 'rgba(34, 197, 94, 0.35)' : '#a7f3d0' }}>
                              <Ionicons name="flag" size={9.5} color={isDark ? '#4ade80' : '#15803d'} />
                              <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: isDark ? '#86efac' : '#15803d' }}>
                                Completed: {summary.completionDateStr}
                              </Text>
                            </View>
                          </View>
                        </View>

                        {/* Row 3: Crop Details + Doctor Name under Plant Count */}
                        <View style={{ gap: 2, marginTop: 4 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                            <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: isDark ? '#4ade80' : '#15803d' }}>
                              🌾 {selectedHistoryCrop.cropName} {selectedHistoryCrop.variety ? `· ${selectedHistoryCrop.variety}` : ''}
                            </Text>
                            {selectedHistoryCrop.area ? (
                              <Text style={{ fontSize: 11, fontFamily: FONT.semiBold, color: isDark ? '#cbd5e1' : '#334155' }}>
                                · 📐 {selectedHistoryCrop.area}
                              </Text>
                            ) : null}
                            {selectedHistoryCrop.plantCount ? (
                              <Text style={{ fontSize: 11, fontFamily: FONT.semiBold, color: isDark ? '#cbd5e1' : '#334155' }}>
                                · 🪴 {selectedHistoryCrop.plantCount} Plants
                              </Text>
                            ) : null}
                          </View>

                          {summary.isAdvisorHired ? (
                            <TouchableOpacity
                              activeOpacity={0.8}
                              onPress={() => handleOpenDoctorDialog(selectedHistoryCrop, summary.advisorName)}
                              style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 1 }}
                            >
                              <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: isDark ? '#38bdf8' : '#0369a1' }}>
                                🩺 Doctor: <Text style={{ fontFamily: FONT.extraBold, color: isDark ? '#7dd3fc' : '#0284c7' }}>{summary.advisorName || 'Dr. Preet Singh'}</Text>
                              </Text>
                              <Ionicons name="information-circle-outline" size={13} color={isDark ? '#38bdf8' : '#0284c7'} />
                            </TouchableOpacity>
                          ) : null}
                        </View>

                        {/* Row 4: 4 Financial Breakdown Boxes */}
                        <View style={{ flexDirection: 'row', gap: 4, marginTop: 7 }}>
                          <View style={{ flex: 1, backgroundColor: isDark ? 'rgba(21, 128, 61, 0.15)' : '#f0fdf4', paddingHorizontal: 6, paddingVertical: 5, borderRadius: 8, borderWidth: 1, borderColor: isDark ? 'rgba(34, 197, 94, 0.3)' : '#bbf7d0' }}>
                            <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: isDark ? '#86efac' : '#166534' }} numberOfLines={1}>
                              💰 Sales ({summary.totalWeight})
                            </Text>
                            <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: isDark ? '#4ade80' : '#15803d', marginTop: 1 }}>
                              ₹{summary.totalSalesAmountNum.toLocaleString('en-IN')}
                            </Text>
                          </View>

                          <View style={{ flex: 1, backgroundColor: isDark ? 'rgba(194, 65, 12, 0.15)' : '#fff7ed', paddingHorizontal: 6, paddingVertical: 5, borderRadius: 8, borderWidth: 1, borderColor: isDark ? 'rgba(249, 115, 22, 0.3)' : '#ffedd5' }}>
                            <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: isDark ? '#fdba74' : '#9a3412' }} numberOfLines={1}>
                              💸 Inputs
                            </Text>
                            <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: isDark ? '#fb923c' : '#c2410c', marginTop: 1 }}>
                              ₹{summary.totalExpensesNum.toLocaleString('en-IN')}
                            </Text>
                          </View>

                          <View style={{ flex: 1, backgroundColor: isDark ? 'rgba(194, 65, 12, 0.15)' : '#fff7ed', paddingHorizontal: 6, paddingVertical: 5, borderRadius: 8, borderWidth: 1, borderColor: isDark ? 'rgba(249, 115, 22, 0.3)' : '#ffedd5' }}>
                            <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: isDark ? '#fdba74' : '#9a3412' }} numberOfLines={1}>
                              👷 Labour
                            </Text>
                            <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: isDark ? '#fb923c' : '#c2410c', marginTop: 1 }}>
                              ₹{summary.totalLabourNum.toLocaleString('en-IN')}
                            </Text>
                          </View>

                          <View
                            style={{
                              flex: 1.1,
                              backgroundColor: isProfit ? (isDark ? 'rgba(5, 150, 105, 0.2)' : '#ecfdf5') : (isDark ? 'rgba(220, 38, 38, 0.2)' : '#fef2f2'),
                              paddingHorizontal: 6,
                              paddingVertical: 5,
                              borderRadius: 8,
                              borderWidth: 1,
                              borderColor: isProfit ? (isDark ? 'rgba(16, 185, 129, 0.4)' : '#a7f3d0') : (isDark ? 'rgba(239, 68, 68, 0.4)' : '#fecaca'),
                            }}
                          >
                            <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: isProfit ? (isDark ? '#6ee7b7' : '#065f46') : (isDark ? '#fca5a5' : '#991b1b') }} numberOfLines={1}>
                              {isProfit ? '📈 Net Profit' : '📉 Net Loss'}
                            </Text>
                            <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: isProfit ? (isDark ? '#34d399' : '#047857') : (isDark ? '#f87171' : '#dc2626'), marginTop: 1 }}>
                              {isProfit ? '+' : '-'}₹{Math.abs(summary.netProfitOrLossNum).toLocaleString('en-IN')}
                            </Text>
                          </View>
                        </View>
                        </View>
                      </View>
                    );
                  })()}

                  {(() => {
                    const summary = getCompletedCropSummary(selectedHistoryCrop.id, selectedHistoryCrop);
                    const isProfit = summary.netProfitOrLossNum >= 0;

                    // Build Total Paid Statement Entries
                    const statement: Array<{
                      id: string;
                      date: string;
                      category: string;
                      type: 'INCOME' | 'EXPENSE';
                      amount: number;
                      description: string;
                      comments: string;
                      entryData?: CropSaleRecord;
                    }> = [];

                    // 1. Paid Sales (Income)
                    summary.cropSales.forEach((s, idx) => {
                      statement.push({
                        id: `sale-${s.id || idx}`,
                        date: s.saleDate || summary.completionDateStr,
                        category: '🌾 Crop Sale',
                        type: 'INCOME',
                        amount: Number(s.totalAmount) || 0,
                        description: `Buyer: ${s.buyerName || 'Cash / Local Mandi Trader'}`,
                        comments: `Qty: ${s.quantity} ${s.unit} @ ₹${s.pricePerUnit}/${s.unit}${s.amountReceivedMode ? ` | Mode: ${s.amountReceivedMode}` : ''}`,
                        entryData: s,
                      });
                    });

                    // 2. Paid Expenses (Outflow)
                    summary.cropExpenses.forEach((e, idx) => {
                      statement.push({
                        id: `exp-${e.id || idx}`,
                        date: e.expenseDate
                          ? new Date(e.expenseDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
                          : 'Expense Date',
                        category: `💸 ${e.category?.labelEn || 'Farm Input Expense'}`,
                        type: 'EXPENSE',
                        amount: Number(e.amount) || 0,
                        description: e.vendorName ? `Vendor: ${e.vendorName}` : e.description || 'Farm Expense',
                        comments: e.notes || e.description || `Paid Expense | Mode: ${e.paymentMode || 'CASH'}`,
                      });
                    });

                    // 3. Paid Labour (Outflow)
                    if (summary.cropLabourWork.length > 0) {
                      summary.cropLabourWork.forEach((l, idx) => {
                        statement.push({
                          id: `lab-w-${l.id || idx}`,
                          date: l.workDate
                            ? new Date(l.workDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
                            : 'Work Date',
                          category: `👷 Labour Work (${l.workType || 'Field Work'})`,
                          type: 'EXPENSE',
                          amount: Number(l.totalAmount) || 0,
                          description: `Worker: ${l.worker?.name || 'Farm Labourer'}`,
                          comments: l.notes || `${l.quantity} ${l.unit} @ ₹${l.rate}/${l.unit}`,
                        });
                      });
                    } else {
                      summary.cropLabourPay.forEach((p, idx) => {
                        statement.push({
                          id: `lab-p-${p.id || idx}`,
                          date: p.paymentDate
                            ? new Date(p.paymentDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
                            : 'Payment Date',
                          category: `👷 Labour Wages Paid`,
                          type: 'EXPENSE',
                          amount: Number(p.amount) || 0,
                          description: `Worker: ${p.worker?.name || 'Farm Labourer'}`,
                          comments: p.notes || `Paid via ${p.paymentMode || 'CASH'}`,
                        });
                      });
                    }

                    return (
                      <View style={{ marginTop: 2 }}>

                        {/* Completion Audit & Rating */}
                        {selectedHistoryCrop.completionReview ? (
                          <View style={{ marginTop: 12, backgroundColor: isDark ? 'rgba(21, 128, 61, 0.15)' : '#f0fdf4', padding: 12, borderRadius: 10, borderWidth: 1, borderColor: isDark ? 'rgba(34, 197, 94, 0.3)' : '#bbf7d0' }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                              <Ionicons name="ribbon" size={16} color={isDark ? '#4ade80' : '#16a34a'} />
                              <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: isDark ? '#4ade80' : '#16a34a' }}>
                                Farmer Completion Audit & Rating
                              </Text>
                            </View>
                            <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: colors.text }}>
                              App Benefit Rating: {'⭐'.repeat(selectedHistoryCrop.completionReview.farmskingRating || 5)} ({selectedHistoryCrop.completionReview.farmskingRating || 5}/5 Stars)
                            </Text>
                            {selectedHistoryCrop.completionReview.farmskingBenefitAmount ? (
                              <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: isDark ? '#86efac' : '#15803d', marginTop: 2 }}>
                                Estimated Extra Profit / Benefit: <Text style={{ fontFamily: FONT.bold, color: isDark ? '#4ade80' : '#16a34a' }}>{selectedHistoryCrop.completionReview.farmskingBenefitAmount}</Text>
                              </Text>
                            ) : null}
                            {selectedHistoryCrop.completionReview.farmskingFeedback ? (
                              <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: colors.textMuted, marginTop: 4 }}>
                                💬 "{selectedHistoryCrop.completionReview.farmskingFeedback}"
                              </Text>
                            ) : null}

                            {selectedHistoryCrop.completionReview.doctorRating ? (
                              <View style={{ marginTop: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: isDark ? 'rgba(255, 255, 255, 0.1)' : '#dcfce7' }}>
                                <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: isDark ? '#38bdf8' : '#0369a1' }}>
                                  🩺 Doctor Rating: {'⭐'.repeat(selectedHistoryCrop.completionReview.doctorRating)} (Grade: {selectedHistoryCrop.completionReview.doctorGrade || 'EXCELLENT'})
                                </Text>
                                {selectedHistoryCrop.completionReview.doctorFeedback ? (
                                  <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: colors.textMuted, marginTop: 2 }}>
                                    Doctor Review: "{selectedHistoryCrop.completionReview.doctorFeedback}"
                                  </Text>
                                ) : null}
                              </View>
                            ) : null}
                          </View>
                        ) : null}

                        {/* TOTAL PAID FINANCIAL STATEMENT TABLE WITH DESCRIPTION & COMMENTS */}
                        <View style={[styles.statementSectionWrap, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.03)' : '#ffffff', borderColor: colors.cardBorder }]}>
                          <View style={styles.statementHeaderRow}>
                            <Ionicons name="document-text" size={16} color={isDark ? '#4ade80' : '#15803d'} />
                            <Text style={[styles.statementTitle, { color: colors.text }]}>🧾 Total Paid Financial Statement</Text>
                            <View style={[styles.paidBadge, { backgroundColor: isDark ? 'rgba(217, 119, 6, 0.2)' : '#fef3c7', borderColor: isDark ? 'rgba(245, 158, 11, 0.35)' : '#fde68a' }]}>
                              <Ionicons name="star" size={10} color={isDark ? '#fbbf24' : '#b45309'} />
                              <Text style={[styles.paidBadgeText, { color: isDark ? '#fef3c7' : '#92400e' }]}>PAID ONLY</Text>
                            </View>
                          </View>

                          {statement.length > 0 ? (
                            statement.map((item, idx) => (
                              <View key={item.id || idx} style={[styles.statementRowCard, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : '#f8fafc', borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#f1f5f9' }]}>
                                <View style={styles.statementRowTop}>
                                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', flex: 1 }}>
                                    <Text style={[styles.statementDate, { color: colors.textMuted }]}>📅 {item.date}</Text>
                                    <View style={[styles.statementCatBadge, { backgroundColor: item.type === 'INCOME' ? (isDark ? 'rgba(21, 128, 61, 0.25)' : '#dcfce7') : (isDark ? 'rgba(255, 255, 255, 0.08)' : '#f1f5f9') }]}>
                                      <Text style={[styles.statementCatText, { color: item.type === 'INCOME' ? (isDark ? '#4ade80' : '#15803d') : colors.textMuted }]}>
                                        {item.category}
                                      </Text>
                                    </View>
                                  </View>
                                  <Text style={[styles.statementAmount, { color: item.type === 'INCOME' ? (isDark ? '#4ade80' : '#16a34a') : (isDark ? '#f87171' : '#dc2626') }]}>
                                    {item.type === 'INCOME' ? '+' : '-'}₹{item.amount.toLocaleString('en-IN')}
                                  </Text>
                                </View>

                                <Text style={[styles.statementDesc, { color: colors.text }]}>📝 Description: {item.description}</Text>

                                {item.comments ? (
                                  <View style={[styles.statementCommentBox, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.04)' : '#f8fafc', borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#e2e8f0' }]}>
                                    <Ionicons name="chatbubble-ellipses-outline" size={12} color={colors.textMuted} />
                                    <Text style={[styles.statementCommentText, { color: colors.textMuted }]}>
                                      💬 Comments & Notes: <Text style={{ fontFamily: FONT.medium, color: colors.text }}>{item.comments}</Text>
                                    </Text>
                                  </View>
                                ) : null}

                                {item.entryData ? (
                                  <TouchableOpacity
                                    style={styles.shareBillBtn}
                                    activeOpacity={0.8}
                                    onPress={() => openBillPreviewForSale(item.entryData!)}
                                  >
                                    <Ionicons name="download-outline" size={13} color="#16a34a" />
                                    <Text style={styles.shareBillBtnText}>Download Sale Bill</Text>
                                  </TouchableOpacity>
                                ) : null}
                              </View>
                            ))
                          ) : (
                            <View style={{ padding: 14, backgroundColor: isDark ? 'rgba(255, 255, 255, 0.03)' : '#f8fafc', borderRadius: 8, marginTop: 6, alignItems: 'center' }}>
                              <Ionicons name="receipt-outline" size={26} color={isDark ? '#475569' : '#94a3b8'} />
                              <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: colors.textMuted, marginTop: 4 }}>
                                No paid financial transactions recorded for this crop cycle.
                              </Text>
                            </View>
                          )}
                        </View>
                      </View>
                    );
                  })()}
                </View>
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Bill Preview Modal — share an individual sale entry's bill as JPG */}
      <Modal
        visible={billPreviewVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setBillPreviewVisible(false);
          setBillPreviewInvoice(null);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.saleModalCard}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalHeaderTitle}>Bill Preview</Text>
              <TouchableOpacity
                onPress={() => {
                  setBillPreviewVisible(false);
                  setBillPreviewInvoice(null);
                }}
              >
                <Ionicons name="close" size={20} color="#475569" />
              </TouchableOpacity>
            </View>
            {isLoadingBillPreview ? (
              <View style={{ paddingVertical: 24, alignItems: 'center' }}>
                <Ionicons name="hourglass-outline" size={22} color="#94a3b8" />
              </View>
            ) : (
              billPreviewInvoice && (
                <View style={{ alignItems: 'center', paddingVertical: 6 }}>
                  <ViewShot ref={billShotRef} options={{ format: 'jpg', quality: 0.95 }}>
                    <BillPreview inv={billPreviewInvoice} />
                  </ViewShot>
                  <TouchableOpacity
                    style={[styles.confirmSaleBtn, { marginTop: 14, width: '100%' }]}
                    onPress={() => shareInvoiceAsJpg(`Bill-${billPreviewInvoice.billNo}`)}
                    disabled={isSharingBill}
                  >
                    <Ionicons name="download-outline" size={16} color="#ffffff" />
                    <Text style={styles.confirmSaleText}>{isSharingBill ? 'Preparing...' : 'Download Bill (JPG)'}</Text>
                  </TouchableOpacity>
                </View>
              )
            )}
          </View>
        </View>
      </Modal>


      {/* Crop Category & Name Selector with attached form */}
      <CropCategorySelectorModal
        visible={isCropModalOpen}
        editingCrop={editingCrop}
        onClose={() => {
          setIsCropModalOpen(false);
          setEditingCrop(null);
        }}
        onSaveCropForm={handleSaveCropForm}
        onDeleteCrop={(crop) => {
          setIsCropModalOpen(false);
          setEditingCrop(null);
          handleDeleteCrop(crop);
        }}
        onOpenUpgradeModal={() => setIsUpgradeModalOpen(true)}
      />

      <FarmerPlanUpgradeModal
        visible={isUpgradeModalOpen}
        onClose={() => setIsUpgradeModalOpen(false)}
      />

      {/* Farm GPS Location Picker Modal */}
      <FarmLocationPickerModal
        visible={showLocationModal}
        initialIsLocked={selectedCropForGps ? (unlockedCropIds[selectedCropForGps.id] === false) : false}
        cropId={selectedCropForGps?.id}
        cropName={selectedCropForGps?.cropName}
        farmerName={user?.name || selectedCropForGps?.farmerName}
        farmerPhone={user?.mobile || selectedCropForGps?.farmerPhone}
        plotName={selectedCropForGps?.fieldName}
        location={selectedCropForGps?.location}
        existingGpsData={selectedCropForGps ? cropGpsDataMap[selectedCropForGps.id] || selectedCropForGps?.gpsData : undefined}
        onClose={() => setShowLocationModal(false)}
        onSaveLocation={() => {
          if (selectedCropForGps) {
            lockCropGps(selectedCropForGps.id);
          }
          setShowLocationModal(false);
        }}
      />

      {/* Dedicated Crop Gallery Module Modal */}
      <CropMediaModal
        visible={showCropMediaModal}
        cropId={selectedCropForMedia?.id}
        cropName={selectedCropForMedia?.cropName}
        farmerName={user?.farmName || user?.name || selectedCropForMedia?.farmerName}
        fieldName={selectedCropForMedia?.fieldName}
        existingGpsData={selectedCropForMedia ? cropGpsDataMap[selectedCropForMedia.id] || selectedCropForMedia?.gpsData : undefined}
        initialTab={mediaModalInitialTab}
        onClose={() => setShowCropMediaModal(false)}
        onSaved={() => setMediaRefreshKey((k) => k + 1)}
        onOpenActivities={() => {
          if (selectedCropForMedia) {
            setShowCropMediaModal(false);
            setSelectedCropForActivities(selectedCropForMedia);
            setShowActivitiesModal(true);
          }
        }}
      />

      {/* Dedicated Crop Activities Modal (Expenses, Watering, Sprays, Fertilizers & Media Records) */}
      <CropActivitiesModal
        visible={showActivitiesModal}
        crop={selectedCropForActivities}
        onClose={() => setShowActivitiesModal(false)}
        onOpenMediaModal={() => {
          if (selectedCropForActivities) {
            setMediaModalInitialTab('CURRENT');
            setSelectedCropForMedia(selectedCropForActivities);
            setShowCropMediaModal(true);
          }
        }}
      />

      {/* 1. Locked Crop Action Modal (View Map vs Request Unlock) */}
      <Modal
        visible={showLockedActionModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowLockedActionModal(false)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.75)', justifyContent: 'center', alignItems: 'center', padding: 16 }}>
          <View style={{ width: '100%', maxWidth: 460, backgroundColor: isDark ? '#1e293b' : '#ffffff', borderRadius: 16, padding: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.25, shadowRadius: 16, elevation: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: isDark ? 'rgba(34, 197, 94, 0.2)' : '#dcfce7', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="shield-checkmark" size={22} color="#15803d" />
                </View>
                <View>
                  <Text style={{ fontSize: 16, fontFamily: FONT.bold, color: isDark ? '#f8fafc' : '#0f172a' }}>
                    Satellite Field (Locked)
                  </Text>
                  <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: isDark ? '#94a3b8' : '#64748b' }}>
                    Calibrated for live satellite telemetry & NDVI
                  </Text>
                </View>
              </View>
              <TouchableOpacity onPress={() => setShowLockedActionModal(false)}>
                <Ionicons name="close-circle" size={24} color={isDark ? '#64748b' : '#94a3b8'} />
              </TouchableOpacity>
            </View>

            {lockedCropActionTarget ? (
              <View style={{ backgroundColor: isDark ? '#0f172a' : '#f8fafc', padding: 12, borderRadius: 10, borderWidth: 1, borderColor: isDark ? '#334155' : '#e2e8f0', marginBottom: 16, gap: 4 }}>
                <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: isDark ? '#f1f5f9' : '#1e293b' }}>
                  🌾 {lockedCropActionTarget.cropName}
                </Text>
                <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: isDark ? '#94a3b8' : '#475569' }}>
                  📍 Field Plot: {lockedCropActionTarget.fieldName} · {lockedCropActionTarget.area || 'Active Plot'}
                </Text>
                <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: isDark ? '#60a5fa' : '#2563eb' }}>
                  🛰️ GPS: {cropGpsDataMap[lockedCropActionTarget.id]?.locationText || lockedCropActionTarget.location || 'Coordinates Calibrated & Locked'}
                </Text>
              </View>
            ) : null}

            <View style={{ gap: 10 }}>
              {/* Option 1: View Telemetry, Photos & Video */}
              <TouchableOpacity
                style={{
                  backgroundColor: '#15803d',
                  paddingVertical: 12,
                  paddingHorizontal: 14,
                  borderRadius: 10,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                }}
                activeOpacity={0.85}
                onPress={() => {
                  if (!lockedCropActionTarget) return;
                  setSelectedCropForGps(lockedCropActionTarget);
                  setShowLockedActionModal(false);
                  setShowLocationModal(true);
                }}
              >
                <Ionicons name="shield-checkmark" size={17} color="#ffffff" />
                <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#ffffff' }}>
                  Field Telemetry, Photos & Video
                </Text>
              </TouchableOpacity>

              {/* Option 2: View Full Satellite Map */}
              <TouchableOpacity
                style={{
                  backgroundColor: '#2563eb',
                  paddingVertical: 12,
                  paddingHorizontal: 14,
                  borderRadius: 10,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                }}
                activeOpacity={0.85}
                onPress={() => {
                  if (!lockedCropActionTarget) return;
                  const cropGps = cropGpsDataMap[lockedCropActionTarget.id] || lockedCropActionTarget.gpsData;
                  const latVal = cropGps?.centerLat || user?.gpsLat || 30.9010;
                  const lngVal = cropGps?.centerLng || user?.gpsLng || 75.8573;
                  const locVal = cropGps?.locationText || lockedCropActionTarget.location || `📍 ${Number(latVal).toFixed(4)}° N, ${Number(lngVal).toFixed(4)}° E`;
                  setShowLockedActionModal(false);
                  router.push({
                    pathname: '/satellite-map' as any,
                    params: {
                      cropId: lockedCropActionTarget.id,
                      cropName: lockedCropActionTarget.cropName,
                      farmerName: lockedCropActionTarget.farmerName || user?.name,
                      plotName: lockedCropActionTarget.fieldName,
                      area: lockedCropActionTarget.area,
                      location: locVal,
                      lat: String(latVal),
                      lng: String(lngVal),
                    },
                  });
                }}
              >
                <Ionicons name="planet" size={17} color="#ffffff" />
                <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#ffffff' }}>
                  Live Satellite World Map & Weather
                </Text>
              </TouchableOpacity>

              {/* Option 3: Request Unlock with Reason Box */}
              <TouchableOpacity
                style={{
                  backgroundColor: isDark ? 'rgba(217, 119, 6, 0.15)' : '#fffbeb',
                  borderWidth: 1.5,
                  borderColor: isDark ? 'rgba(245, 158, 11, 0.4)' : '#fde68a',
                  paddingVertical: 11,
                  paddingHorizontal: 14,
                  borderRadius: 10,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                }}
                activeOpacity={0.85}
                onPress={() => {
                  setUnlockRequestCrop(lockedCropActionTarget);
                  setUnlockReasonText('');
                  setShowLockedActionModal(false);
                  setShowUnlockReasonModal(true);
                }}
              >
                <Ionicons name="lock-open-outline" size={16} color="#b45309" />
                <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: '#b45309' }}>
                  Request Unlock from Operator
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 2. Farmer Unlock Reason Modal */}
      <Modal
        visible={showUnlockReasonModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowUnlockReasonModal(false)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.8)', justifyContent: 'center', alignItems: 'center', padding: 16 }}>
          <View style={{ width: '100%', maxWidth: 460, backgroundColor: isDark ? '#1e293b' : '#ffffff', borderRadius: 16, padding: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.25, shadowRadius: 16, elevation: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: '#fef3c7', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="lock-open" size={20} color="#b45309" />
                </View>
                <View>
                  <Text style={{ fontSize: 16, fontFamily: FONT.bold, color: isDark ? '#f8fafc' : '#0f172a' }}>
                    Request Satellite Unlock
                  </Text>
                  <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: isDark ? '#94a3b8' : '#64748b' }}>
                    Sent to Operator for review & approval
                  </Text>
                </View>
              </View>
              <TouchableOpacity onPress={() => setShowUnlockReasonModal(false)}>
                <Ionicons name="close-circle" size={24} color={isDark ? '#64748b' : '#94a3b8'} />
              </TouchableOpacity>
            </View>

            {unlockRequestCrop ? (
              <View style={{ backgroundColor: isDark ? '#0f172a' : '#f8fafc', padding: 10, borderRadius: 8, borderWidth: 1, borderColor: isDark ? '#334155' : '#e2e8f0', marginBottom: 12 }}>
                <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: isDark ? '#f1f5f9' : '#1e293b' }}>
                  🌾 Crop: {unlockRequestCrop.cropName} ({unlockRequestCrop.fieldName})
                </Text>
              </View>
            ) : null}

            <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: isDark ? '#e2e8f0' : '#1e293b', marginBottom: 6 }}>
              Reason for Unlocking Field <Text style={{ color: '#dc2626' }}>*</Text>
            </Text>
            <TextInput
              style={{
                backgroundColor: isDark ? '#0f172a' : '#ffffff',
                borderWidth: 1.5,
                borderColor: isDark ? '#334155' : '#cbd5e1',
                borderRadius: 10,
                padding: 12,
                fontSize: 12.5,
                color: isDark ? '#f8fafc' : '#0f172a',
                height: 95,
                textAlignVertical: 'top',
                marginBottom: 16,
              }}
              placeholder="Why do you need to unlock? (e.g., field boundary changed, land re-levelled, marked incorrect corner)..."
              placeholderTextColor="#94a3b8"
              multiline
              value={unlockReasonText}
              onChangeText={setUnlockReasonText}
            />

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity
                style={{
                  flex: 1,
                  paddingVertical: 12,
                  borderRadius: 10,
                  backgroundColor: isDark ? '#334155' : '#f1f5f9',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                onPress={() => setShowUnlockReasonModal(false)}
              >
                <Text style={{ fontSize: 13, fontFamily: FONT.semiBold, color: isDark ? '#cbd5e1' : '#475569' }}>
                  Cancel
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={{
                  flex: 1.6,
                  paddingVertical: 12,
                  borderRadius: 10,
                  backgroundColor: '#16a34a',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexDirection: 'row',
                  gap: 6,
                }}
                activeOpacity={0.85}
                onPress={() => {
                  if (!unlockReasonText.trim() || unlockReasonText.trim().length < 5) {
                    showAlert('Reason Required', 'Please provide a clear reason (minimum 5 characters) so the Operator can review your unlock request.');
                    return;
                  }
                  if (!unlockRequestCrop) return;
                  const cropGps = cropGpsDataMap[unlockRequestCrop.id] || unlockRequestCrop.gpsData;
                  const locVal = cropGps?.locationText || unlockRequestCrop.location || 'Field Coordinates';
                  requestCropGpsUnlock(
                    unlockRequestCrop.id,
                    unlockReasonText.trim(),
                    user?.name || unlockRequestCrop.farmerName,
                    user?.mobile || unlockRequestCrop.farmerPhone,
                    unlockRequestCrop.cropName,
                    unlockRequestCrop.fieldName,
                    locVal
                  );
                  setShowUnlockReasonModal(false);
                  setUnlockReasonText('');
                  showAlert(
                    'Unlock Request Sent 📩',
                    `Your unlock request has been submitted to the Operator.\n\nReason: "${unlockReasonText.trim()}"\n\nYou will be notified as soon as the Operator reviews it.`
                  );
                }}
              >
                <Ionicons name="send" size={15} color="#ffffff" />
                <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#ffffff' }}>
                  Submit to Operator
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 3. Pending Unlock Request Info Modal */}
      <Modal
        visible={showPendingModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowPendingModal(false)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.75)', justifyContent: 'center', alignItems: 'center', padding: 16 }}>
          <View style={{ width: '100%', maxWidth: 460, backgroundColor: isDark ? '#1e293b' : '#ffffff', borderRadius: 16, padding: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.25, shadowRadius: 16, elevation: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: isDark ? 'rgba(217, 119, 6, 0.2)' : '#fef3c7', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="time" size={22} color="#d97706" />
                </View>
                <View>
                  <Text style={{ fontSize: 16, fontFamily: FONT.bold, color: isDark ? '#f8fafc' : '#0f172a' }}>
                    Unlock Request Pending
                  </Text>
                  <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#b45309' }}>
                    Currently under Operator review
                  </Text>
                </View>
              </View>
              <TouchableOpacity onPress={() => setShowPendingModal(false)}>
                <Ionicons name="close-circle" size={24} color={isDark ? '#64748b' : '#94a3b8'} />
              </TouchableOpacity>
            </View>

            {pendingDetailModalCrop ? (() => {
              const req = (gpsUnlockRequests || [])?.find(
                (r) => (r.cropId === pendingDetailModalCrop.id || r.cropId === pendingDetailModalCrop.cropId) && r.status === 'PENDING'
              );
              return (
                <View style={{ gap: 12, marginBottom: 16 }}>
                  <View style={{ backgroundColor: isDark ? '#0f172a' : '#f8fafc', padding: 12, borderRadius: 10, borderWidth: 1, borderColor: isDark ? '#334155' : '#e2e8f0', gap: 4 }}>
                    <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: isDark ? '#f1f5f9' : '#1e293b' }}>
                      🌾 Crop: {pendingDetailModalCrop.cropName} ({pendingDetailModalCrop.fieldName})
                    </Text>
                    <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: isDark ? '#94a3b8' : '#64748b' }}>
                      📅 Submitted: {req?.requestedAt ? new Date(req.requestedAt).toLocaleString() : 'Recently'}
                    </Text>
                  </View>

                  <View style={{ backgroundColor: isDark ? 'rgba(217, 119, 6, 0.12)' : '#fffbeb', padding: 12, borderRadius: 10, borderWidth: 1, borderColor: isDark ? 'rgba(245, 158, 11, 0.3)' : '#fde68a' }}>
                    <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#b45309', marginBottom: 4 }}>
                      💬 Your Submitted Reason:
                    </Text>
                    <Text style={{ fontSize: 12.5, fontFamily: FONT.medium, color: isDark ? '#fed7aa' : '#78350f', lineHeight: 18 }}>
                      "{req?.comment || 'Boundary location adjustment required.'}"
                    </Text>
                  </View>

                  <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: isDark ? '#94a3b8' : '#64748b', lineHeight: 16 }}>
                    Our Operator will review your reason and field coordinates to maintain satellite imagery integrity. You can still view current satellite telemetry below.
                  </Text>
                </View>
              );
            })() : null}

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity
                style={{
                  flex: 1,
                  paddingVertical: 12,
                  borderRadius: 10,
                  backgroundColor: '#2563eb',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexDirection: 'row',
                  gap: 6,
                }}
                activeOpacity={0.85}
                onPress={() => {
                  if (!pendingDetailModalCrop) return;
                  const cropGps = cropGpsDataMap[pendingDetailModalCrop.id] || pendingDetailModalCrop.gpsData;
                  const latVal = cropGps?.centerLat || user?.gpsLat || 30.9010;
                  const lngVal = cropGps?.centerLng || user?.gpsLng || 75.8573;
                  const locVal = cropGps?.locationText || pendingDetailModalCrop.location || `📍 ${Number(latVal).toFixed(4)}° N, ${Number(lngVal).toFixed(4)}° E`;
                  setShowPendingModal(false);
                  router.push({
                    pathname: '/satellite-map' as any,
                    params: {
                      cropId: pendingDetailModalCrop.id,
                      cropName: pendingDetailModalCrop.cropName,
                      farmerName: pendingDetailModalCrop.farmerName || user?.name,
                      plotName: pendingDetailModalCrop.fieldName,
                      area: pendingDetailModalCrop.area,
                      location: locVal,
                      lat: String(latVal),
                      lng: String(lngVal),
                    },
                  });
                }}
              >
                <Ionicons name="planet" size={16} color="#ffffff" />
                <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#ffffff' }}>
                  View Satellite Map
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={{
                  paddingVertical: 12,
                  paddingHorizontal: 20,
                  borderRadius: 10,
                  backgroundColor: isDark ? '#334155' : '#f1f5f9',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                onPress={() => setShowPendingModal(false)}
              >
                <Text style={{ fontSize: 13, fontFamily: FONT.semiBold, color: isDark ? '#cbd5e1' : '#475569' }}>
                  Close
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 4. Unlocked Crop Action Modal (Edit GPS vs Lock Field) */}
      <Modal
        visible={showUnlockedActionModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowUnlockedActionModal(false)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.75)', justifyContent: 'center', alignItems: 'center', padding: 16 }}>
          <View style={{ width: '100%', maxWidth: 460, backgroundColor: isDark ? '#1e293b' : '#ffffff', borderRadius: 16, padding: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.25, shadowRadius: 16, elevation: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: isDark ? 'rgba(59, 130, 246, 0.2)' : '#eff6ff', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="lock-open" size={22} color="#2563eb" />
                </View>
                <View>
                  <Text style={{ fontSize: 16, fontFamily: FONT.bold, color: isDark ? '#f8fafc' : '#0f172a' }}>
                    Satellite Field Unlocked
                  </Text>
                  <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#2563eb' }}>
                    Ready for coordinate re-mapping or lock
                  </Text>
                </View>
              </View>
              <TouchableOpacity onPress={() => setShowUnlockedActionModal(false)}>
                <Ionicons name="close-circle" size={24} color={isDark ? '#64748b' : '#94a3b8'} />
              </TouchableOpacity>
            </View>

            {unlockedCropActionTarget ? (
              <View style={{ backgroundColor: isDark ? '#0f172a' : '#f8fafc', padding: 12, borderRadius: 10, borderWidth: 1, borderColor: isDark ? '#334155' : '#e2e8f0', marginBottom: 16, gap: 4 }}>
                <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: isDark ? '#f1f5f9' : '#1e293b' }}>
                  🌾 {unlockedCropActionTarget.cropName} ({unlockedCropActionTarget.fieldName})
                </Text>
                <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: isDark ? '#94a3b8' : '#64748b' }}>
                  Coordinates unlocked by Operator. You can walk the field or adjust map boundary, or lock when done.
                </Text>
              </View>
            ) : null}

            <View style={{ gap: 10 }}>
              <TouchableOpacity
                style={{
                  backgroundColor: '#2563eb',
                  paddingVertical: 12,
                  paddingHorizontal: 14,
                  borderRadius: 10,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                }}
                activeOpacity={0.85}
                onPress={() => {
                  if (!unlockedCropActionTarget) return;
                  setSelectedCropForGps(unlockedCropActionTarget);
                  setShowUnlockedActionModal(false);
                  setShowLocationModal(true);
                }}
              >
                <Ionicons name="location" size={17} color="#ffffff" />
                <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#ffffff' }}>
                  📍 Edit / Re-mark GPS Coordinates
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={{
                  backgroundColor: '#16a34a',
                  paddingVertical: 12,
                  paddingHorizontal: 14,
                  borderRadius: 10,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                }}
                activeOpacity={0.85}
                onPress={() => {
                  if (!unlockedCropActionTarget) return;
                  lockCropGps(unlockedCropActionTarget.id);
                  setShowUnlockedActionModal(false);
                  showAlert('Field Locked 🔒', 'Your satellite field coordinates have been locked.');
                }}
              >
                <Ionicons name="lock-closed" size={16} color="#ffffff" />
                <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#ffffff' }}>
                  🔒 Lock Field Coordinates Now
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={{
                  backgroundColor: isDark ? '#334155' : '#f1f5f9',
                  paddingVertical: 11,
                  borderRadius: 10,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                onPress={() => setShowUnlockedActionModal(false)}
              >
                <Text style={{ fontSize: 13, fontFamily: FONT.semiBold, color: isDark ? '#cbd5e1' : '#475569' }}>
                  Close
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Crop Location Process Guide Modal */}
      <CropLocationGuideModal
        visible={showGuideModal}
        onClose={() => setShowGuideModal(false)}
        onOpenGpsPicker={() => setShowLocationModal(true)}
      />

      {/* Payment Voucher Modal Component for Quick Payments In/Out */}
      <PaymentVoucherModal
        visible={showPaymentVoucherModal}
        initialType={voucherInitialType}
        parties={parties}
        labourWorkers={labourWorkers}
        onClose={() => setShowPaymentVoucherModal(false)}
      />

      {/* Crop Completion Review & Doctor Grading Modal */}
      <CropCompletionReviewModal
        visible={completionReviewModalVisible}
        crop={cropToComplete}
        onClose={() => {
          setCompletionReviewModalVisible(false);
          setCropToComplete(null);
        }}
        onSubmitReview={handleReviewSubmitted}
      />

      {/* Choose Doctor Modal */}
      <Modal visible={isChoosingAdvisor} transparent animationType="slide" onRequestClose={() => setIsChoosingAdvisor(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.advisorModalCard}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalHeaderTitle}>🩺 Available Crop Care Doctors</Text>
              <TouchableOpacity onPress={() => setIsChoosingAdvisor(false)}>
                <Ionicons name="close-circle" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 8 }}>
              {availableAdvisors.length === 0 ? (
                <Text style={styles.emptyText}>No crop care doctors available right now.</Text>
              ) : (
                availableAdvisors.map((adv) => (
                  <View key={adv.id} style={styles.advisorItemRow}>
                    <View style={styles.doctorAvatarCircleSmall}>
                      <Ionicons name="person" size={18} color="#0284c7" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.advisorName}>{adv.name}</Text>
                      <Text style={styles.advisorSub}>
                        {adv.specialization || 'Specialized Farm Doctor'} · ⭐ {adv.ratingLabel || (adv.rating ? `${adv.rating} ★ (${adv.ratingCount || 1})` : 'No rating till now')} · 📍 {adv.district || 'Punjab'}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.chooseBtn}
                      disabled={chooseAdvisor.isPending}
                      onPress={() => handleRequestAdvisor(adv.id)}
                    >
                      <Text style={styles.chooseBtnText}>Hire 🩺</Text>
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Read-Only Doctor Card Dialog / Modal */}
      <Modal
        visible={!!viewingDoctorInfo}
        transparent
        animationType="fade"
        onRequestClose={() => setViewingDoctorInfo(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.saleModalCard, { maxWidth: 420, padding: 16 }]}>
            <View style={styles.modalHeaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: '#ecfdf5', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="medical" size={16} color="#15803d" />
                </View>
                <Text style={styles.modalHeaderTitle}>Crop Care Doctor Profile</Text>
              </View>
              <TouchableOpacity onPress={() => setViewingDoctorInfo(null)}>
                <Ionicons name="close" size={20} color="#64748b" />
              </TouchableOpacity>
            </View>

            <View style={{ alignItems: 'center', marginVertical: 10, gap: 4 }}>
              <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: '#e0f2fe', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#bae6fd' }}>
                <Ionicons name="person" size={28} color="#0284c7" />
              </View>
              <Text style={{ fontSize: 16, fontFamily: FONT.extraBold, color: '#0f172a', textAlign: 'center' }}>
                {viewingDoctorInfo?.name}
              </Text>

              {/* Star Rating Under Doctor Name */}
              <Text style={{ fontSize: 12.5, fontFamily: FONT.extraBold, color: '#b45309' }}>
                ⭐ {viewingDoctorInfo?.overallRating || '4.9 ★'} {viewingDoctorInfo?.ratingCount ? `(${viewingDoctorInfo.ratingCount}+ Farmers)` : '(Top Rated Advisor)'}
              </Text>

              <View style={{ backgroundColor: '#ecfdf5', paddingHorizontal: 10, paddingVertical: 2, borderRadius: 12, borderWidth: 1, borderColor: '#a7f3d0' }}>
                <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#15803d' }}>🩺 Hired Crop Doctor</Text>
              </View>
            </View>

            <View style={{ gap: 8, marginTop: 4 }}>
              {/* Speciality */}
              <View style={{ backgroundColor: '#f8fafc', padding: 10, borderRadius: 10, borderWidth: 1, borderColor: '#e2e8f0', gap: 2 }}>
                <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#64748b' }}>👨‍⚕️ DOCTOR SPECIALITY</Text>
                <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: '#334155' }}>
                  {viewingDoctorInfo?.specialization || 'Crop Protection & Plant Disease Specialist'}
                </Text>
              </View>

              {/* Doctor Rating for THIS Crop */}
              <View style={{ backgroundColor: '#fff7ed', padding: 10, borderRadius: 10, borderWidth: 1, borderColor: '#ffedd5', gap: 2 }}>
                <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#9a3412' }}>
                  ⭐ DOCTOR RATING FOR THIS CROP {viewingDoctorInfo?.cropName ? `(${viewingDoctorInfo.cropName})` : ''}
                </Text>
                <Text style={{ fontSize: 12.5, fontFamily: FONT.extraBold, color: '#b45309' }}>
                  {viewingDoctorInfo?.cropDoctorRating || '⭐⭐⭐⭐⭐ 5.0 / 5.0 Stars (Grade: EXCELLENT)'}
                </Text>
              </View>

              {/* Feedback / Comment for THIS Crop */}
              <View style={{ backgroundColor: '#f0fdf4', padding: 10, borderRadius: 10, borderWidth: 1, borderColor: '#bbf7d0', gap: 2 }}>
                <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#166534' }}>💬 FARMER FEEDBACK FOR THIS CROP</Text>
                <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: '#15803d', fontStyle: 'italic', lineHeight: 16 }}>
                  "{viewingDoctorInfo?.feedback || 'Doctor provided full spray schedule & crop protection advice for this crop cycle.'}"
                </Text>
              </View>
            </View>

            <TouchableOpacity
              style={[styles.confirmSaleBtn, { marginTop: 14, width: '100%', backgroundColor: '#0f172a' }]}
              onPress={() => setViewingDoctorInfo(null)}
            >
              <Text style={styles.confirmSaleText}>Close Profile</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Farm Location & Personal Profile Dialogue Modal */}
      <FarmLocationProfileModal
        visible={showLocationProfileModal}
        onClose={() => setShowLocationProfileModal(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  quickAccountsCard: {
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.lg,
    padding: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    marginBottom: 10,
    gap: 8,
  },
  quickAccountsTitle: {
    fontSize: 12,
    fontFamily: FONT.extraBold,
    color: '#0f172a',
    letterSpacing: -0.2,
  },
  quickAccountsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  quickAccountsBtn: {
    width: '48.8%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 9,
    borderRadius: RADIUS.md,
  },
  quickAccountsBtnText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontFamily: FONT.bold,
  },
  cropGpsBox: {
    backgroundColor: '#f0fdf4',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#bbf7d0',
    padding: 10,
    marginVertical: 8,
    gap: 8,
  },
  gpsInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  gpsLocTitle: {
    fontSize: 12,
    color: '#166534',
    flex: 1,
  },
  gpsBtnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  setGpsBtn: {
    flex: 1.2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#16a34a',
    paddingVertical: 8,
    borderRadius: RADIUS.sm,
  },
  setGpsBtnText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontFamily: FONT.bold,
  },
  guideGpsBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    paddingVertical: 8,
    borderRadius: RADIUS.sm,
  },
  guideGpsBtnText: {
    color: '#166534',
    fontSize: 11.5,
    fontFamily: FONT.bold,
  },

  container: { flex: 1, backgroundColor: theme.bg },
  hero: { paddingTop: 18, paddingBottom: 16, paddingHorizontal: SPACING.lg, overflow: 'hidden' },
  glow: { position: 'absolute', width: 200, height: 200, borderRadius: 100, backgroundColor: theme.accent, opacity: 0.18 },
  glowTop: { top: -70, right: -50 },
  heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroGreeting: { color: '#fff', fontSize: 20, fontFamily: FONT.extraBold, letterSpacing: -0.2 },
  heroSubtitle: { color: 'rgba(255,255,255,0.85)', fontSize: 13, fontFamily: FONT.medium, marginTop: 2 },
  logoutButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  topAddCropBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#e11d48',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    elevation: 5,
  },
  topAddCropBtnText: {
    fontSize: 12.5,
    fontFamily: FONT.extraBold,
    color: '#15803d',
  },
  headerTitleRowWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.xs,
  },
  headerSectionAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#16a34a',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    elevation: 2,
  },
  headerSectionAddBtnText: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  list: { paddingBottom: 140, flexGrow: 1 },
  marketCardWrap: { marginBottom: SPACING.xs },
  sectionTitle: { fontSize: 14, fontFamily: FONT.extraBold, color: '#334155', marginBottom: 0 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30, gap: 6, marginHorizontal: SPACING.lg },
  emptyText: { color: theme.text, fontSize: 15, fontFamily: FONT.bold, textAlign: 'center' },
  emptySub: { color: theme.textMuted, fontSize: 12.5, fontFamily: FONT.medium, textAlign: 'center' },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderLeftWidth: 4,
    borderColor: '#e2e8f0',
    borderLeftColor: '#16a34a',
    marginHorizontal: SPACING.lg,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  cardTitle: { fontSize: 13.5, fontFamily: FONT.bold, color: '#0f172a' },
  cropIdSubText: { fontSize: 11, fontFamily: FONT.medium, color: '#64748b' },
  cardMetaText: { fontSize: 12, fontFamily: FONT.medium, color: '#475569', marginTop: 3 },
  stageInlineRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 6 },
  cropBadge: { backgroundColor: '#f0fdf4', borderColor: '#bbf7d0', borderWidth: 1, paddingHorizontal: 6, paddingVertical: 2, borderRadius: RADIUS.xs },
  cropBadgeText: { fontSize: 11, fontFamily: FONT.bold, color: '#15803d' },
  categoryBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: RADIUS.xs },
  categoryBadgeText: { fontSize: 10, fontFamily: FONT.bold },
  rateBadgeWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#f0fdf4',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.xs,
    alignSelf: 'flex-start',
    marginTop: 4,
    borderWidth: 1,
    borderColor: '#dcfce7',
  },
  rateBadgeText: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#15803d',
  },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 5 },
  metaText: { fontSize: 11.5, fontFamily: FONT.medium, color: '#64748b' },
  varietyText: { fontSize: 11, fontFamily: FONT.medium, color: '#16a34a', marginTop: 3 },
  stageChip: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: RADIUS.xs,
    borderWidth: 1,
  },
  stageChipText: {
    fontSize: 10,
  },
  updateStageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: RADIUS.xs,
    borderWidth: 1,
    borderColor: '#16a34a',
    backgroundColor: '#f0fdf4',
  },
  updateStageBtnText: {
    fontSize: 10,
    fontFamily: FONT.bold,
    color: '#16a34a',
  },
  stagePickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  stagePickerDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  stagePickerLabel: {
    flex: 1,
    fontSize: 13.5,
    fontFamily: FONT.semiBold,
    color: '#0f172a',
  },
  saleCropCardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    marginTop: 8,
  },
  saleCropCardBtnText: {
    fontSize: 12,
  },
  completeCropBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: RADIUS.md,
    backgroundColor: '#475569',
  },
  completeCropBtnText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontFamily: FONT.bold,
  },
  deleteBtn: { padding: 4 },
  historySectionContainer: {
    marginTop: 16,
    paddingTop: 0,
    paddingBottom: 24,
    borderTopWidth: 0,
    marginHorizontal: SPACING.lg,
    gap: 0,
  },
  historySectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  historySectionTitle: {
    fontSize: 13.5,
    fontFamily: FONT.extraBold,
    color: '#334155',
  },
  historyCard: {
    borderRadius: 16,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderLeftWidth: 3,
    borderLeftColor: '#16a34a',
    overflow: 'hidden',
  },
  historyCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  historyCropName: {
    fontSize: 13.5,
    fontFamily: FONT.bold,
    color: '#0f172a',
  },
  completedBadge: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.xs,
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  completedBadgeText: {
    fontSize: 9.5,
    fontFamily: FONT.bold,
    color: '#475569',
  },
  historyDate: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#64748b',
  },
  historyCropSub: {
    fontSize: 12,
    fontFamily: FONT.medium,
    color: '#475569',
    marginTop: 3,
  },
  historyRevenueBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#f0fdf4',
    padding: 8,
    borderRadius: RADIUS.md,
    marginTop: 6,
    borderWidth: 1,
    borderColor: '#dcfce7',
  },
  historyRevenueText: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
    color: '#15803d',
    flex: 1,
  },
  historyMetaText: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: '#64748b',
    marginTop: 4,
  },
  historyViewMoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 8,
  },
  historyViewMoreText: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#0284c7',
  },
  detailListWrap: { gap: 2, marginTop: 4 },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  detailLabel: {
    fontSize: 12,
    fontFamily: FONT.medium,
    color: '#64748b',
  },
  detailValue: {
    fontSize: 12.5,
    fontFamily: FONT.bold,
    color: '#0f172a',
    textAlign: 'right',
    flexShrink: 1,
    marginLeft: 12,
  },
  historyEmptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#f8fafc',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 4,
  },
  historyEmptyText: {
    fontSize: 13.5,
    fontFamily: FONT.bold,
    color: '#64748b',
  },
  historyEmptySub: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    textAlign: 'center',
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  warningModalCard: {
    width: '90%',
    maxWidth: 420,
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    alignItems: 'center',
    marginBottom: 'auto',
    marginTop: 'auto',
    ...premiumShadow('#000000', 'lg'),
  },
  warningIconWrap: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#fef3c7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  warningTitle: {
    fontSize: 17,
    fontFamily: FONT.extraBold,
    color: '#0f172a',
    marginBottom: 6,
  },
  warningDesc: {
    fontSize: 13,
    fontFamily: FONT.medium,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 12,
  },
  warningHighlightBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fffbeb',
    padding: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#fde68a',
    marginBottom: 16,
  },
  warningHighlightText: {
    flex: 1,
    fontSize: 11.5,
    fontFamily: FONT.bold,
    color: '#b45309',
    lineHeight: 15,
  },
  confirmWarningBtn: {
    flex: 1.5,
    backgroundColor: '#d97706',
    borderRadius: RADIUS.md,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  saleModalCard: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: '#ffffff',
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.lg,
    paddingBottom: 32,
    ...premiumShadow('#000000', 'lg'),
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalHeaderTitle: {
    fontSize: 16,
    fontFamily: FONT.extraBold,
    color: '#0f172a',
  },
  saleCropBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#f0fdf4',
    padding: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#bbf7d0',
    marginBottom: 10,
  },
  bannerTitle: {
    fontSize: 13,
    fontFamily: FONT.bold,
    color: '#15803d',
  },
  bannerSub: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: '#16a34a',
    marginTop: 2,
  },
  modalLabel: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#334155',
    marginTop: 8,
    marginBottom: 4,
  },
  modalInput: {
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13.5,
    color: '#0f172a',
    backgroundColor: '#f8fafc',
    fontFamily: FONT.medium,
  },
  revenueCalcBox: {
    backgroundColor: '#fffbeb',
    padding: 10,
    borderRadius: RADIUS.md,
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#fde68a',
  },
  revTitle: { fontSize: 11.5, fontFamily: FONT.bold, color: '#b45309' },
  revValue: { fontSize: 13.5, fontFamily: FONT.extraBold, color: '#92400e', marginTop: 2 },
  errorNoticeText: { fontSize: 12, fontFamily: FONT.bold, color: '#dc2626', marginTop: 8 },
  modalActionRow: { flexDirection: 'row', gap: 10, marginTop: 16 },
  cancelBtn: {
    flex: 1,
    backgroundColor: '#f1f5f9',
    borderRadius: RADIUS.md,
    paddingVertical: 12,
    alignItems: 'center',
  },
  cancelBtnText: { color: '#334155', fontFamily: FONT.semiBold, fontSize: 13.5 },
  confirmSaleBtn: {
    flex: 1.5,
    backgroundColor: '#16a34a',
    borderRadius: RADIUS.md,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  confirmSaleText: { color: '#ffffff', fontFamily: FONT.bold, fontSize: 13.5 },
  fabWrap: {
    position: 'absolute',
    bottom: 16,
    left: 16,
    right: 16,
    borderRadius: RADIUS.md,
    ...premiumShadow(theme.primary, 'md'),
  },
  fab: {
    flexDirection: 'row',
    gap: 8,
    borderRadius: RADIUS.md,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabText: { color: '#fff', fontSize: 15, fontFamily: FONT.bold },
  salesBreakdownWrap: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  salesBreakdownHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  salesBreakdownTitle: {
    fontSize: 13,
    fontFamily: FONT.bold,
    color: '#0f172a',
  },
  paidBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fef3c7',
    borderColor: '#fde68a',
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  paidBadgeText: {
    fontSize: 10,
    fontFamily: FONT.bold,
    color: '#b45309',
  },
  saleEntryCard: {
    backgroundColor: '#f8fafc',
    borderRadius: RADIUS.md,
    padding: 10,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  saleEntryTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  saleEntryDate: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
    color: '#475569',
  },
  saleEntryAmount: {
    fontSize: 13,
    fontFamily: FONT.bold,
    color: '#16a34a',
  },
  saleEntryMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  saleEntryDetail: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: '#0f172a',
  },
  saleEntryBuyer: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#64748b',
  },
  shareBillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    marginTop: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  shareBillBtnText: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#0284c7',
  },
  editCropBadgeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#e0f2fe',
    borderWidth: 1,
    borderColor: '#bae6fd',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.xs,
  },
  editCropBadgeText: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
    color: '#0284c7',
  },
  subTabBar: {
    flexDirection: 'row',
    backgroundColor: 'rgba(0, 0, 0, 0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    padding: 3,
    borderRadius: RADIUS.pill,
    marginTop: 12,
  },
  subTabItem: {
    flex: 1,
    minWidth: 0,
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
  },
  subTabItemActive: {
    backgroundColor: '#ffffff',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 2,
  },
  subTabText: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
    color: '#ffffff',
    includeFontPadding: false,
    textAlign: 'center',
  },
  subTabTextActive: {
    color: '#14532d',
    fontFamily: FONT.bold,
  },
  sectionHeaderTitle: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
    color: '#64748b',
    letterSpacing: 0.5,
    marginTop: 10,
    marginBottom: 4,
  },
  doctorCard: {
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 8,
  },
  doctorAvatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#e0f2fe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  doctorCardSub: {
    fontSize: 9.5,
    fontFamily: FONT.bold,
    color: '#0284c7',
    letterSpacing: 0.5,
  },
  doctorCardName: {
    fontSize: 15,
    fontFamily: FONT.extraBold,
    color: '#0f172a',
  },
  doctorCardSpec: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: '#64748b',
  },
  doctorActionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  doctorActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
  },
  doctorActionText: {
    fontSize: 12,
    fontFamily: FONT.bold,
  },
  assignDoctorBtn: {
    height: 42,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  assignDoctorBtnText: {
    color: '#ffffff',
    fontFamily: FONT.bold,
    fontSize: 13,
  },
  advisoryRecommendationBox: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#f0f9ff',
    borderWidth: 1,
    borderColor: '#bae6fd',
    padding: 10,
    borderRadius: RADIUS.md,
    marginTop: 8,
  },
  advisoryStageTitle: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
    color: '#0369a1',
  },
  advisoryStageText: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: '#0c4a6e',
    marginTop: 2,
    lineHeight: 16,
  },
  planCard: {
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.xl,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 10,
  },
  vipTag: {
    position: 'absolute',
    top: -10,
    right: 16,
    backgroundColor: '#10b981',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  vipTagText: {
    fontSize: 9.5,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
    letterSpacing: 0.5,
  },
  planHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  planTitle: {
    fontSize: 15,
    fontFamily: FONT.extraBold,
    color: '#0f172a',
  },
  planPrice: {
    fontSize: 18,
    fontFamily: FONT.extraBold,
    color: '#0f172a',
    marginTop: 2,
  },
  planPeriod: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: '#64748b',
  },
  featureList: {
    gap: 5,
    marginBottom: 12,
  },
  featureItem: {
    fontSize: 12,
    fontFamily: FONT.medium,
    color: '#334155',
  },
  advisorModalCard: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.xl,
    padding: 16,
    maxHeight: '80%',
  },
  advisorItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  doctorAvatarCircleSmall: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#e0f2fe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  advisorName: {
    fontSize: 13.5,
    fontFamily: FONT.bold,
    color: '#0f172a',
  },
  advisorSub: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#64748b',
  },
  chooseBtn: {
    backgroundColor: '#0284c7',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.md,
  },
  chooseBtnText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontFamily: FONT.bold,
  },
  metricsGridContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
    width: '100%',
  },
  metricBadgeBox: {
    flex: 1,
    paddingHorizontal: 5,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    overflow: 'hidden',
  },
  metricBadgeLabel: {
    fontSize: 9.5,
    fontFamily: FONT.bold,
  },
  metricBadgeValue: {
    fontSize: 11.5,
    fontFamily: FONT.extraBold,
    marginTop: 1,
  },
  modalSummaryHeaderCard: {
    backgroundColor: '#f8fafc',
    borderRadius: RADIUS.md,
    padding: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 4,
  },
  statementSectionWrap: {
    marginTop: 8,
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.md,
    padding: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  statementHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  statementTitle: {
    fontSize: 12.5,
    fontFamily: FONT.bold,
    color: '#0f172a',
    flex: 1,
  },
  statementRowCard: {
    backgroundColor: '#f8fafc',
    borderRadius: RADIUS.xs,
    padding: 8,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: '#f1f5f9',
  },
  statementRowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 3,
  },
  statementDate: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#64748b',
  },
  statementCatBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  statementCatText: {
    fontSize: 10,
    fontFamily: FONT.bold,
  },
  statementAmount: {
    fontSize: 12.5,
    fontFamily: FONT.extraBold,
  },
  statementDesc: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: '#1e293b',
    marginTop: 1,
  },
  statementCommentBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 4,
    backgroundColor: '#ffffff',
    padding: 5,
    borderRadius: RADIUS.xs,
    marginTop: 4,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  statementCommentText: {
    fontSize: 10.5,
    fontFamily: FONT.semiBold,
    color: '#475569',
    flex: 1,
  },
});
