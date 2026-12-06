import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  ScrollView,
  Image,
  ActivityIndicator,
  Platform,
  Alert,
  TextInput,
  Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from '@/src/utils/haptics';
import { FONT, RADIUS, SPACING } from '@/constants/theme';
import { resolveMediaUrl } from '@/src/api/client';
import { useAvailableAdvisors, useAvailableAdvisorsForCrop, useMyAdvisor } from '@/src/hooks/useAdvisorAssignments';
import { useMyCrops, useSubmitCropToAdvisor } from '@/src/hooks/useCrops';
import { useAppSettings } from '@/src/hooks/useAppSettings';
import { useQueryClient } from '@tanstack/react-query';
import { useInitiateFarmerPlanPayment, useSubmitFarmerPlanPayment } from '@/src/hooks/useFarmerPlanPayments';
import { verifyFarmerPlanPayment } from '@/src/api/farmerPlanPayments.api';
import { resolveGatewayCheckoutUrl } from '@/src/services/cashfree-payment';
import { openPaymentGateway } from '@/src/utils/openPaymentGateway';
import { validateCropGalleryCompleteness } from '@/src/utils/crop-media';
import { CropCycle } from '@/src/types/api';
import { showAppToast } from '@/src/components/GlobalToastHost';

const FALLBACK_ADVISOR = {
  name: 'Your Advisor',
  specialization: 'Farm Advisor',
  avatarUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150',
};

interface CropDoctorAdoptionModalProps {
  visible: boolean;
  crop: CropCycle | null;
  onClose: () => void;
  isSecondOpinion?: boolean;
  onUpgradePlan?: (doctorId?: string) => void;
  lockedCareType?: 'MONTHLY_SUBSCRIPTION' | 'PER_CROP' | 'PAY_PER_CONSULTATION' | null;
  availableCrops?: CropCycle[];
}

function isExplicitlyFree(val: any): boolean {
  if (val === undefined || val === null || val === '') return false;
  const num = Number(val);
  return !isNaN(num) && num === 0;
}

function parsePlanFee(val: any, defaultFee: number): number {
  if (isExplicitlyFree(val)) return 0;
  if (val === undefined || val === null || val === '') return defaultFee;
  const num = Number(val);
  return isNaN(num) ? defaultFee : Math.max(0, num);
}

type SelectedPlanType = 'INCLUDED_FREE' | 'PER_CROP' | 'MONTHLY_SUBSCRIPTION' | 'PAY_PER_CONSULTATION' | 'ADDITIONAL_CROP';

function getPlanLabel(plan: SelectedPlanType): string {
  switch (plan) {
    case 'INCLUDED_FREE':
      return 'Monthly Retainer Included Slot (FREE)';
    case 'ADDITIONAL_CROP':
      return 'Additional Crop Monthly Care';
    case 'PER_CROP':
      return 'Crop Season Care (1 Advance Payment · Full Cycle Scheduling)';
    case 'MONTHLY_SUBSCRIPTION':
      return 'Monthly Care Retainer';
    case 'PAY_PER_CONSULTATION':
      return 'Quick Consultation';
    default:
      return 'Consultation Plan';
  }
}

export function CropDoctorAdoptionModal({
  visible,
  crop: initialCrop,
  onClose,
  isSecondOpinion = false,
  onUpgradePlan,
  lockedCareType = null,
  availableCrops,
}: CropDoctorAdoptionModalProps) {
  const [selectedCropId, setSelectedCropId] = useState<string | null>(initialCrop?.id ?? null);
  const [selectedMonthlyCropIds, setSelectedMonthlyCropIds] = useState<string[]>([]);
  const [selectedMonthlyTierNum, setSelectedMonthlyTierNum] = useState<1 | 2 | 3>(1);
  useEffect(() => {
    if (visible) {
      const initId = initialCrop?.id ?? availableCrops?.[0]?.id ?? null;
      setSelectedCropId(initId);
      setSelectedMonthlyCropIds(initId ? [initId] : []);
      setSelectedMonthlyTierNum(1);
    }
  }, [visible, initialCrop?.id, availableCrops]);

  const crop = useMemo(() => {
    if (availableCrops && availableCrops.length > 0) {
      return availableCrops.find((c) => c.id === selectedCropId) || initialCrop || availableCrops[0];
    }
    return initialCrop;
  }, [availableCrops, selectedCropId, initialCrop]);

  const isMonthlyFlow = lockedCareType === 'MONTHLY_SUBSCRIPTION';
  const isSingleCropFlow = lockedCareType === 'PER_CROP' || lockedCareType === 'PAY_PER_CONSULTATION';

  const { data: cropAdvisors, isLoading: isCropAdvisorsLoading } = useAvailableAdvisorsForCrop(
    crop?.id,
    visible && !isMonthlyFlow,
    lockedCareType ?? undefined,
  );
  const { data: allAdvisors, isLoading: isAllAdvisorsLoading } = useAvailableAdvisors(
    visible && isMonthlyFlow,
  );
  const advisors = isMonthlyFlow ? allAdvisors : cropAdvisors;
  const isLoading = isMonthlyFlow ? isAllAdvisorsLoading : isCropAdvisorsLoading;
  const { data: myAdvisor } = useMyAdvisor();
  const { data: myCrops = [] } = useMyCrops();
  const { data: appSettings } = useAppSettings();
  const submitCrop = useSubmitCropToAdvisor();
  const initiatePayment = useInitiateFarmerPlanPayment();
  const submitPayment = useSubmitFarmerPlanPayment();

  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);
  const [selectedDoctorId, setSelectedDoctorId] = useState<string | null>(null);
  const [selectedPlanModel, setSelectedPlanModel] = useState<SelectedPlanType>('PER_CROP');
  const [farmerComment, setFarmerComment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [chooseOtherDoctor, setChooseOtherDoctor] = useState(false);

  // Gallery completeness check state
  const [galleryCheckResult, setGalleryCheckResult] = useState<{
    isComplete: boolean;
    photoCount: number;
    hasVideo: boolean;
    hasVoiceOrNotes: boolean;
    missingItems: string[];
  } | null>(null);
  const [isCheckingGallery, setIsCheckingGallery] = useState(false);

  // UPI payment state
  const [upiCheckoutData, setUpiCheckoutData] = useState<{
    id: string;
    amount: number;
    upiLink: string;
    payeeVpa: string;
    payeeName: string;
    doctorName: string;
    planName: string;
  } | null>(null);
  const [utrInput, setUtrInput] = useState('');
  const [isSubmittingUtr, setIsSubmittingUtr] = useState(false);
  const [copiedVpa, setCopiedVpa] = useState(false);

  // Validate gallery completeness on modal open
  useEffect(() => {
    let cancelled = false;
    if (visible && crop?.id) {
      setCurrentStep(1);
      setFarmerComment('');
      setUpiCheckoutData(null);
      setUtrInput('');
      setChooseOtherDoctor(false);
      setIsCheckingGallery(true);

      validateCropGalleryCompleteness(crop.id, (crop as any).gpsData)
        .then((res) => {
          if (!cancelled) {
            setGalleryCheckResult(res);
            setIsCheckingGallery(false);
          }
        })
        .catch(() => {
          if (!cancelled) setIsCheckingGallery(false);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [visible, crop?.id]);

  const tap = () => {
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  // Filter for hired doctors (active monthly subscription, assigned advisor, or assigned on any crop)
  const hiredDoctors = useMemo(() => {
    const list = Array.isArray(advisors) ? advisors : [];
    return list.filter((a) => {
      const hasMonthly = Boolean(a.quota?.hasActiveMonthlySubscription);
      const isMyAdvisor = Boolean(myAdvisor?.advisor?.id === a.id);
      const isHiredOnCrops = Array.isArray(myCrops) && myCrops.some(
        (c) => c.assignedAdvisorId === a.id || (c as any).assignedAdvisor?.id === a.id
      );
      return hasMonthly || isMyAdvisor || isHiredOnCrops;
    });
  }, [advisors, myAdvisor, myCrops]);

  // Registered doctors relevant / specialized for this specific crop & care type
  const cropRelevantDoctors = useMemo(() => {
    const list = Array.isArray(advisors) ? advisors : [];
    const byPlan = lockedCareType
      ? list.filter((a) => {
          if (lockedCareType === 'MONTHLY_SUBSCRIPTION') {
            return Number(a.feeVipMonthly ?? 0) > 0 || a.quota?.quotaStatus === 'INCLUDED_FREE';
          }
          if (lockedCareType === 'PER_CROP') {
            return Number(a.feePerCropSeason ?? 0) > 0;
          }
          if (lockedCareType === 'PAY_PER_CONSULTATION') {
            const hasActiveCareWithDoc =
              Boolean(a.quota?.hasActiveMonthlySubscription) ||
              (Boolean((a as any).isAlreadyAssignedToThisCrop) &&
                ((a as any).activeHiringModelForCrop === 'PER_CROP' ||
                  (a as any).activeHiringModelForCrop === 'MONTHLY_SUBSCRIPTION'));
            if (hasActiveCareWithDoc) return false;
            return Number(a.feePerConsultation ?? a.doctorConsultationFee ?? 0) > 0;
          }
          return true;
        })
      : list;

    if (!crop) return byPlan;
    const cropNameLower = (crop.cropName || crop.name || '').toLowerCase();
    const categoryLower = (crop.category || '').toLowerCase();

    const matched = byPlan.filter((a) => {
      if (isMonthlyFlow) return true; // Monthly lists all Monthly Care doctors first; crops filter below by selected doctor's category
      if (a.allCropsSelected) return true;
      const specialized = Array.isArray(a.specializedCrops) ? a.specializedCrops : [];
      const specializedCats = Array.isArray(a.specializedCategories) ? a.specializedCategories : [];
      if (specialized.length === 0 && specializedCats.length === 0) return true;
      const matchesCrop = specialized.some((sc: string) => {
        const scLower = sc.toLowerCase();
        return cropNameLower.includes(scLower) || scLower.includes(cropNameLower);
      });
      const matchesCategory = specializedCats.some((cat: string) => {
        return categoryLower.includes(cat.toLowerCase()) || cat.toLowerCase().includes(categoryLower);
      });
      return matchesCrop || matchesCategory;
    });

    return lockedCareType ? matched : matched.length > 0 ? matched : byPlan;
  }, [advisors, crop, lockedCareType, isMonthlyFlow]);

  const displayedDoctors = useMemo(() => {
    if (!lockedCareType && hiredDoctors.length > 0 && !chooseOtherDoctor) {
      return hiredDoctors;
    }
    return cropRelevantDoctors;
  }, [lockedCareType, hiredDoctors, chooseOtherDoctor, cropRelevantDoctors]);

  const selectedDoctor = useMemo(() => {
    const list = displayedDoctors || [];
    if (!Array.isArray(list) || list.length === 0) return null;
    if (selectedDoctorId) {
      const found = (advisors || [])?.find((a: any) => a.id === selectedDoctorId);
      if (found) return found;
    }
    // Default to first available in displayedDoctors
    const firstAvailable = list?.find(
      (a) =>
        !((a as any).isAlreadyAssignedToThisCrop ||
          (a as any).isWithdrawnLocked ||
          crop?.notes?.includes(`[WITHDRAWN_FROM_DOCTOR:${a.id}]`) ||
          (crop?.assignedAdvisorId === a.id && crop?.advisorReviewStatus !== 'NONE')),
    );
    return firstAvailable || list[0];
  }, [displayedDoctors, selectedDoctorId, crop, advisors]);

  // Determine running plan level with this doctor or for this crop
  // Hierarchy:
  // Rank 1: PAY_PER_CONSULTATION
  // Rank 2: PER_CROP
  // Rank 3: MONTHLY_SUBSCRIPTION
  const runningPlanRank = useMemo(() => {
    if (!selectedDoctor) return 0;
    if (selectedDoctor.quota?.hasActiveMonthlySubscription) {
      return 3; // Monthly active
    }
    const cropHiringModel = (crop as any)?.hiringModel;
    if (crop?.assignedAdvisorId === selectedDoctor.id) {
      if (cropHiringModel === 'MONTHLY_SUBSCRIPTION') return 3;
      if (cropHiringModel === 'PER_CROP') return 2;
      if (cropHiringModel === 'PAY_PER_CONSULTATION') return 1;
    }
    return 0;
  }, [selectedDoctor, crop]);

  // Set default plan model when doctor changes, taking active plan or lockedCareType into account
  useEffect(() => {
    if (selectedDoctor) {
      if (lockedCareType) {
        if (lockedCareType === 'MONTHLY_SUBSCRIPTION' && selectedDoctor.quota?.quotaStatus === 'INCLUDED_FREE') {
          setSelectedPlanModel('INCLUDED_FREE');
        } else {
          setSelectedPlanModel(lockedCareType);
        }
      } else if (isSecondOpinion) {
        setSelectedPlanModel('PAY_PER_CONSULTATION');
      } else if (runningPlanRank === 3) {
        if (selectedDoctor.quota?.quotaStatus === 'INCLUDED_FREE') {
          setSelectedPlanModel('INCLUDED_FREE');
        } else {
          setSelectedPlanModel('ADDITIONAL_CROP');
        }
      } else if (runningPlanRank === 2) {
        // PER_CROP active -> can only upgrade to MONTHLY_SUBSCRIPTION
        setSelectedPlanModel('MONTHLY_SUBSCRIPTION');
      } else if (runningPlanRank === 1) {
        // PAY_PER_CONSULTATION active -> upgrade to PER_CROP
        setSelectedPlanModel('PER_CROP');
      } else {
        setSelectedPlanModel('PER_CROP');
      }
    }
  }, [selectedDoctor, isSecondOpinion, runningPlanRank, lockedCareType]);

  const monthlySubPlans = useMemo(() => {
    const raw = (selectedDoctor as any)?.monthlySubPlans;
    if (Array.isArray(raw) && raw.length > 0) return raw;
    const fallbackFee = parsePlanFee(selectedDoctor?.feeVipMonthly, 0);
    if (fallbackFee > 0) {
      return [
        {
          tier: 1 as const,
          name: 'Monthly Care Plan',
          fee: fallbackFee,
          cropsLimit: selectedDoctor?.monthlyIncludedCrops || 3,
        },
      ];
    }
    return [];
  }, [selectedDoctor]);

  const checkedCropsCount = Math.max(1, selectedMonthlyCropIds.length || 1);

  useEffect(() => {
    if (monthlySubPlans.length > 0) {
      const currentOk = monthlySubPlans.find(
        (sp: any) => sp.tier === selectedMonthlyTierNum && sp.cropsLimit >= checkedCropsCount,
      );
      if (!currentOk) {
        const smallestEligible =
          monthlySubPlans.find((sp: any) => sp.cropsLimit >= checkedCropsCount) ||
          monthlySubPlans[monthlySubPlans.length - 1];
        if (smallestEligible) setSelectedMonthlyTierNum(smallestEligible.tier);
      }
    }
  }, [monthlySubPlans, checkedCropsCount, selectedMonthlyTierNum]);

  const activeMonthlySubPlan = useMemo(() => {
    return (
      monthlySubPlans.find((sp: any) => sp.tier === selectedMonthlyTierNum) ||
      monthlySubPlans[0] ||
      null
    );
  }, [monthlySubPlans, selectedMonthlyTierNum]);

  const platformFeePercentVal = Number(appSettings?.advisorPlatformFeePercent ?? 10);

  const pricingBreakdown = useMemo(() => {
    if (!selectedDoctor) {
      return {
        advisorFee: 0,
        platformFee: 0,
        gstTax: 0,
        totalPayable: 0,
      };
    }

    let baseAdvisorFee = 0;
    if (selectedPlanModel === 'INCLUDED_FREE') {
      baseAdvisorFee = 0;
    } else if (selectedPlanModel === 'ADDITIONAL_CROP') {
      baseAdvisorFee = parsePlanFee(selectedDoctor.quota?.additionalCropFee, 300);
    } else if (selectedPlanModel === 'PER_CROP') {
      baseAdvisorFee = parsePlanFee(selectedDoctor.feePerCropSeason, 0);
    } else if (selectedPlanModel === 'MONTHLY_SUBSCRIPTION') {
      baseAdvisorFee = activeMonthlySubPlan
        ? Number(activeMonthlySubPlan.fee || 0)
        : parsePlanFee(selectedDoctor.feeVipMonthly, 0);
    } else if (selectedPlanModel === 'PAY_PER_CONSULTATION') {
      baseAdvisorFee = parsePlanFee(selectedDoctor.feePerConsultation ?? selectedDoctor.doctorConsultationFee, 0);
    }

    if (baseAdvisorFee === 0) {
      return {
        advisorFee: 0,
        platformFee: 0,
        gstTax: 0,
        totalPayable: 0,
      };
    }

    const advisorFee = baseAdvisorFee;
    const platformFee = Math.max(1, Math.round((advisorFee * platformFeePercentVal) / 100));

    const GST_RATE_PERCENT = 18.0;
    const taxableBase = advisorFee + platformFee;
    const gstTax = Math.max(1, Math.round((taxableBase * GST_RATE_PERCENT) / 100));
    const totalPayable = taxableBase + gstTax;

    return {
      advisorFee,
      platformFee,
      gstTax,
      totalPayable,
    };
  }, [selectedDoctor, selectedPlanModel, platformFeePercentVal, activeMonthlySubPlan]);

  // Single SOS has no pre-booking gallery condition; photos/videos are uploaded after payment.
  const ensureGalleryComplete = (): boolean => true;

  // Keep selectedMonthlyCropIds synced to crops matching the selected doctor in Monthly mode
  const matchingCropsForSelectedDoctor = useMemo(() => {
    if (!availableCrops || availableCrops.length === 0) return [];
    if (!isMonthlyFlow || !selectedDoctor) return availableCrops;
    if (selectedDoctor.allCropsSelected) return availableCrops;
    const specCrops = Array.isArray(selectedDoctor.specializedCrops) ? selectedDoctor.specializedCrops : [];
    const specCats = Array.isArray(selectedDoctor.specializedCategories) ? selectedDoctor.specializedCategories : [];
    if (specCrops.length === 0 && specCats.length === 0) return availableCrops;
    return availableCrops.filter((c) => {
      const cName = (c.cropName || c.name || '').toLowerCase();
      const cCat = (c.category || '').toLowerCase();
      return (
        specCrops.some((sc) => cName.includes(sc.toLowerCase()) || sc.toLowerCase().includes(cName)) ||
        specCats.some((cat) => cCat.includes(cat.toLowerCase()) || cat.toLowerCase().includes(cCat))
      );
    });
  }, [availableCrops, isMonthlyFlow, selectedDoctor]);

  useEffect(() => {
    if (isMonthlyFlow && selectedDoctor) {
      const validIds = new Set(matchingCropsForSelectedDoctor.map((c) => c.id));
      setSelectedMonthlyCropIds((prev) => {
        const kept = prev.filter((id) => validIds.has(id));
        if (kept.length > 0) return kept;
        return matchingCropsForSelectedDoctor[0]?.id ? [matchingCropsForSelectedDoctor[0].id] : [];
      });
      if (matchingCropsForSelectedDoctor[0]?.id && (!selectedCropId || !validIds.has(selectedCropId))) {
        setSelectedCropId(matchingCropsForSelectedDoctor[0].id);
      }
    }
  }, [isMonthlyFlow, selectedDoctor?.id, matchingCropsForSelectedDoctor]);

  const handleStep1Next = () => {
    tap();
    if (!ensureGalleryComplete()) return;
    if (isSingleCropFlow) {
      if (!crop) {
        const msg = 'Please select a crop first.';
        Platform.OS === 'web' ? showAppToast(msg, 'info') : Alert.alert('Notice', msg);
        return;
      }
      setSelectedDoctorId(null);
      setCurrentStep(2);
      return;
    }
    if (!selectedDoctor) {
      const msg = 'Please select an available Crop Doctor.';
      Platform.OS === 'web' ? showAppToast(msg, 'info') : Alert.alert('Notice', msg);
      return;
    }
    if (isMonthlyFlow && selectedMonthlyCropIds.length === 0) {
      const msg = 'Please tick at least one crop for this doctor.';
      Platform.OS === 'web' ? showAppToast(msg, 'info') : Alert.alert('Notice', msg);
      return;
    }
    setCurrentStep(2);
  };

  const handleStep2Next = () => {
    tap();
    if (!ensureGalleryComplete()) return;
    setCurrentStep(3);
  };

  const handleSubmit = async () => {
    if (!crop || !selectedDoctor) return;
    if (!ensureGalleryComplete()) return;

    if (!farmerComment.trim()) {
      const msg = '⚠️ Please write a brief message or describe symptoms for the doctor before submitting request.';
      Platform.OS === 'web' ? showAppToast(msg, 'info') : Alert.alert('Farmer Note Required', msg);
      return;
    }

    tap();
    setIsSubmitting(true);

    try {
      const hiringModel =
        selectedPlanModel === 'PAY_PER_CONSULTATION'
          ? 'PAY_PER_CONSULTATION'
          : selectedPlanModel === 'MONTHLY_SUBSCRIPTION' || selectedPlanModel === 'INCLUDED_FREE' || selectedPlanModel === 'ADDITIONAL_CROP'
          ? 'MONTHLY_SUBSCRIPTION'
          : 'PER_CROP';

      // ── IF PAYMENT REQUIRED: PROCESS VIA PAYMENT GATEWAY ──
      if (pricingBreakdown.totalPayable > 0) {
        const billingPeriodDays =
          selectedPlanModel === 'PAY_PER_CONSULTATION' ? 1 : selectedPlanModel === 'PER_CROP' ? 120 : 30;

        const res = await initiatePayment.mutateAsync({
          targetPlan: 'GOLD' as any,
          billingPeriodDays,
          selectedDoctorId: selectedDoctor.isSeniorDoctor ? selectedDoctor.id : undefined,
          selectedAdvisorId: !selectedDoctor.isSeniorDoctor ? selectedDoctor.id : undefined,
          doctorKingId: selectedDoctor.isSeniorDoctor ? (selectedDoctor.kingId ?? undefined) : undefined,
          advisorKingId: !selectedDoctor.isSeniorDoctor ? (selectedDoctor.kingId ?? undefined) : undefined,
          cropCycleId: crop.id,
          hiringModel: selectedPlanModel,
          monthlyPlanTier: selectedPlanModel === 'MONTHLY_SUBSCRIPTION' ? activeMonthlySubPlan?.tier : undefined,
        });

        const targetGatewayUrl = resolveGatewayCheckoutUrl(res);

        // 1. Direct Web/Online Payment Gateway
        const isHttpGateway =
          typeof targetGatewayUrl === 'string' &&
          (targetGatewayUrl.startsWith('https://') || targetGatewayUrl.startsWith('http://'));

        if (isHttpGateway) {
          await openPaymentGateway(targetGatewayUrl, async (gatewayReturn) => {
            let isConfirmed = Boolean(gatewayReturn?.verified);
            if (!isConfirmed && res?.id) {
              try {
                const verifyRes = await verifyFarmerPlanPayment(res.id);
                isConfirmed = Boolean(verifyRes?.verified || verifyRes?.status === 'CONFIRMED');
              } catch {}
            }
            if (isConfirmed) {
              if (lockedCareType === 'MONTHLY_SUBSCRIPTION' && selectedMonthlyCropIds.length > 1) {
                const extraCropIds = selectedMonthlyCropIds.filter((cid) => cid !== crop.id);
                for (const extraId of extraCropIds) {
                  await submitCrop
                    .mutateAsync({
                      id: extraId,
                      payload: {
                        advisorId: selectedDoctor.id,
                        hiringModel: 'MONTHLY_SUBSCRIPTION',
                        notes: farmerComment.trim() || 'Monthly Plan multi-crop selection',
                      },
                    })
                    .catch(() => {});
                }
              }
              const linkedCount =
                lockedCareType === 'MONTHLY_SUBSCRIPTION' ? Math.max(1, selectedMonthlyCropIds.length) : 1;
              const message = `Payment confirmed! Link request sent to Dr. ${selectedDoctor.name} for ${linkedCount} crop(s). Once Dr. ${selectedDoctor.name} approves, your crops will be linked!`;
              if (Platform.OS === 'web') showAppToast(message, 'success');
              else Alert.alert('Link Request Sent', message);
              onClose();
            }
          });
          return;
        }

        if ((res as any)?.upiLink && Platform.OS !== 'web') {
          await Linking.openURL((res as any).upiLink);
          setIsSubmitting(false);
          return;
        }

        if ((res as any)?.payeeVpa) {
          const msg = `Please pay ₹${(res as any).amount ?? pricingBreakdown.totalPayable} to UPI ID: ${(res as any).payeeVpa} (${(res as any).payeeName || 'FarmsKing Technologies'}) and share the UTR reference with support.`;
          Platform.OS === 'web' ? showAppToast(msg, 'info') : Alert.alert('UPI Payment Details', msg);
          setIsSubmitting(false);
          return;
        }

        const msg = 'Online payment gateway is currently unavailable. Please try again.';
        Platform.OS === 'web' ? showAppToast(msg, 'info') : Alert.alert('Gateway Unavailable', msg);
        setIsSubmitting(false);
        return;
      }

      // ── ZERO COST (FREE QUOTA) OR DIRECT ADOPTION ──
      await submitCrop.mutateAsync({
        id: crop.id,
        payload: {
          advisorId: selectedDoctor.id,
          hiringModel,
          notes: farmerComment.trim(),
        },
      });

      const message = `Dr. ${selectedDoctor.name} is hired and active! "${crop.cropName}" has been sent to the doctor's pending list for review and 1st dose.`;
      if (Platform.OS === 'web') showAppToast(message, 'info');
      else Alert.alert('Crop Sent to Doctor', message);
      onClose();
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Could not send Doctor Care request. Please try again.';
      if (Platform.OS === 'web') showAppToast(msg, 'info');
      else Alert.alert('Error', msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  // UTR submission handler for UPI Gateway
  const handleSubmitUtr = async () => {
    if (!upiCheckoutData || !crop || !selectedDoctor) return;
    if (!utrInput.trim()) {
      const msg = 'Please enter the 12-digit UPI UTR / Transaction Reference Number.';
      Platform.OS === 'web' ? showAppToast(msg, 'info') : Alert.alert('Notice', msg);
      return;
    }

    tap();
    setIsSubmittingUtr(true);
    try {
      await submitPayment.mutateAsync({
        id: upiCheckoutData.id,
        utr: utrInput.trim(),
      });

      const hiringModel =
        selectedPlanModel === 'PAY_PER_CONSULTATION'
          ? 'PAY_PER_CONSULTATION'
          : selectedPlanModel === 'MONTHLY_SUBSCRIPTION' || selectedPlanModel === 'ADDITIONAL_CROP'
          ? 'MONTHLY_SUBSCRIPTION'
          : 'PER_CROP';

      await submitCrop.mutateAsync({
        id: crop.id,
        payload: {
          advisorId: selectedDoctor.id,
          hiringModel,
          notes: farmerComment.trim() || 'Paid Doctor Care request',
        },
      });

      const msg = `Payment verified with UTR ${utrInput.trim()}! Dr. ${selectedDoctor.name} is hired and "${crop.cropName}" has been sent to the doctor's pending queue for review and 1st dose.`;
      if (Platform.OS === 'web') showAppToast(msg, 'info');
      else Alert.alert('Doctor Hired & Crop Sent', msg);
      onClose();
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Could not verify payment UTR. Please check the reference number.';
      if (Platform.OS === 'web') showAppToast(msg, 'info');
      else Alert.alert('UTR Verification Error', msg);
    } finally {
      setIsSubmittingUtr(false);
    }
  };

  const handleCopyVpa = () => {
    tap();
    if (!upiCheckoutData) return;
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(upiCheckoutData.payeeVpa);
    }
    setCopiedVpa(true);
    setTimeout(() => setCopiedVpa(false), 2500);
  };

  if (!visible || !crop) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.modalCard}>
          {/* Header */}
          <LinearGradient colors={['#090e17', '#0f172a', '#062817']} style={styles.header}>
            <View style={styles.modalCorporateStrip}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flex: 1 }}>
                <Ionicons name="shield-checkmark" size={11} color="#4ade80" />
                <Text style={styles.modalCorporateText} numberOfLines={1}>
                  FARMSKING TECHNOLOGIES PRIVATE LIMITED · CIN: U62013PB2026PTC070389
                </Text>
              </View>
              <View style={styles.modalIcarBadge}>
                <Text style={styles.modalIcarText}>ISO 9001 & 27001 AUDITED</Text>
              </View>
            </View>

            <View style={styles.headerTitleRow}>
              <View style={styles.headerIconBox}>
                <Ionicons name={isSecondOpinion ? 'medkit' : 'shield-checkmark'} size={20} color="#00ff87" />
              </View>
              <View style={styles.headerTextCol}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <Text style={styles.headerTitle}>
                    {isSecondOpinion ? 'Quick Consultation' : 'Add Crop to Care'}
                  </Text>
                  {isSecondOpinion ? (
                    <View style={styles.secondOpinionPill}>
                      <Text style={styles.secondOpinionPillText}>INDEPENDENT AUDIT</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.headerSubtitle}>
                  {isSecondOpinion
                    ? `Second opinion review for ${crop.cropName}`
                    : `Direct doctor supervision for ${crop.cropName}`}
                </Text>
              </View>
              <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
                <Ionicons name="close" size={22} color="#94a3b8" />
              </TouchableOpacity>
            </View>

            {/* Crop Info Pill */}
            <View style={styles.cropMetaStrip}>
              <View style={styles.cropMetaItem}>
                <Text style={styles.cropMetaLabel}>Crop</Text>
                <Text style={styles.cropMetaVal}>{crop.cropName}</Text>
              </View>
              <View style={styles.cropMetaDivider} />
              <View style={styles.cropMetaItem}>
                <Text style={styles.cropMetaLabel}>Category</Text>
                <Text style={styles.cropMetaVal}>{crop.category || 'General'}</Text>
              </View>
              <View style={styles.cropMetaDivider} />
              <View style={styles.cropMetaItem}>
                <Text style={styles.cropMetaLabel}>Variety</Text>
                <Text style={styles.cropMetaVal}>{crop.variety || 'Standard'}</Text>
              </View>
              <View style={styles.cropMetaDivider} />
              <View style={styles.cropMetaItem}>
                <Text style={styles.cropMetaLabel}>Stage</Text>
                <Text style={styles.cropMetaVal}>{crop.stage}</Text>
              </View>
            </View>
          </LinearGradient>

          {/* 3-STEP PROGRESSIVE STEP BAR */}
          {!upiCheckoutData && (
            <View style={styles.stepProgressBar}>
              <TouchableOpacity
                style={[styles.stepTab, currentStep === 1 && styles.stepTabActive]}
                onPress={() => {
                  tap();
                  setCurrentStep(1);
                }}
                activeOpacity={0.8}
              >
                <View style={[styles.stepNumCircle, currentStep === 1 ? styles.stepNumCircleActive : currentStep > 1 ? styles.stepNumCircleDone : null]}>
                  {currentStep > 1 ? (
                    <Ionicons name="checkmark" size={12} color="#090e17" />
                  ) : (
                    <Text style={[styles.stepNumText, currentStep === 1 && styles.stepNumTextActive]}>1</Text>
                  )}
                </View>
                <Text style={[styles.stepTabText, currentStep === 1 && styles.stepTabTextActive]}>
                  {isSingleCropFlow ? '1. Crop' : isMonthlyFlow ? '1. Doctor & Crops' : '1. Doctor'}
                </Text>
              </TouchableOpacity>

              <View style={[styles.stepLine, currentStep >= 2 && styles.stepLineActive]} />

              <TouchableOpacity
                style={[styles.stepTab, currentStep === 2 && styles.stepTabActive]}
                disabled={isSingleCropFlow ? !crop : !selectedDoctor}
                onPress={() => {
                  if ((isSingleCropFlow ? crop : selectedDoctor) && ensureGalleryComplete()) {
                    tap();
                    setCurrentStep(2);
                  }
                }}
                activeOpacity={0.8}
              >
                <View style={[styles.stepNumCircle, currentStep === 2 ? styles.stepNumCircleActive : currentStep > 2 ? styles.stepNumCircleDone : null]}>
                  {currentStep > 2 ? (
                    <Ionicons name="checkmark" size={12} color="#090e17" />
                  ) : (
                    <Text style={[styles.stepNumText, currentStep === 2 && styles.stepNumTextActive]}>2</Text>
                  )}
                </View>
                <Text style={[styles.stepTabText, currentStep === 2 && styles.stepTabTextActive]}>
                  {isSingleCropFlow ? '2. Doctor & Plan' : isMonthlyFlow ? '2. Plan' : '2. Package'}
                </Text>
              </TouchableOpacity>

              <View style={[styles.stepLine, currentStep >= 3 && styles.stepLineActive]} />

              <TouchableOpacity
                style={[styles.stepTab, currentStep === 3 && styles.stepTabActive]}
                disabled={!selectedDoctor || !selectedPlanModel}
                onPress={() => {
                  if (selectedDoctor && selectedPlanModel && ensureGalleryComplete()) {
                    tap();
                    setCurrentStep(3);
                  }
                }}
                activeOpacity={0.8}
              >
                <View style={[styles.stepNumCircle, currentStep === 3 ? styles.stepNumCircleActive : null]}>
                  <Text style={[styles.stepNumText, currentStep === 3 && styles.stepNumTextActive]}>3</Text>
                </View>
                <Text style={[styles.stepTabText, currentStep === 3 && styles.stepTabTextActive]}>
                  {lockedCareType ? '3. Payment' : '3. Notes & Bill'}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {/* GALLERY VERIFICATION WARNING BANNER (ONLY FOR ONE-TIME / PAY_PER_CONSULTATION) */}
          {(selectedPlanModel === 'PAY_PER_CONSULTATION' || isSecondOpinion) &&
            galleryCheckResult &&
            !galleryCheckResult.isComplete &&
            !upiCheckoutData && (
              <View style={styles.galleryWarningBoxCompact}>
                <Ionicons name="warning" size={14} color="#f59e0b" style={{ marginTop: 1 }} />
                <Text style={styles.galleryWarningTextCompact}>
                  <Text style={{ fontFamily: FONT.bold, color: '#fbbf24' }}>Crop Media Required: </Text>
                  {galleryCheckResult.missingItems.join(', ')}. Complete in Crop Gallery for one-time review.
                </Text>
              </View>
            )}

          {/* Body */}
          <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} showsVerticalScrollIndicator={false}>
            {/* UPI GATEWAY CHECKOUT SCREEN */}
            {upiCheckoutData ? (
              <View style={{ gap: 14 }}>
                <TouchableOpacity
                  style={styles.backBtnRow}
                  onPress={() => {
                    tap();
                    setUpiCheckoutData(null);
                  }}
                >
                  <Ionicons name="arrow-back" size={16} color="#00ff87" />
                  <Text style={styles.backBtnText}>Change Package or Notes</Text>
                </TouchableOpacity>
                <View style={styles.checkoutSummaryCard}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                    <Text style={styles.checkoutSummaryLabel}>Total Amount Payable:</Text>
                    <Text style={styles.checkoutSummaryAmount}>₹{upiCheckoutData.amount.toLocaleString('en-IN')}</Text>
                  </View>
                  <Text style={styles.checkoutSummarySub}>
                    Doctor: Dr. {upiCheckoutData.doctorName} · {upiCheckoutData.planName}
                  </Text>
                </View>
                <Text style={{ fontSize: 12.5, color: '#f87171', fontFamily: FONT.bold }}>
                  Please complete payment via the Online Payment Gateway.
                </Text>
              </View>
            ) : isSingleCropFlow && currentStep === 1 ? (
              /* SINGLE CROP FLOW — PAGE 2: SELECT CROP FIRST */
              <View style={{ gap: 10 }}>
                <Text style={styles.sectionHeader}>
                  Select Your Crop ({availableCrops?.length || 0})
                </Text>
                <Text style={{ fontSize: 12, color: '#94a3b8', marginTop: -4 }}>
                  Choose the crop for {lockedCareType === 'PAY_PER_CONSULTATION' ? 'Single Consultation' : 'Crop-Wise Care'}. Matching doctors will appear on the next page.
                </Text>
                {(availableCrops || []).map((c) => {
                  const isCropSelected = c.id === crop?.id;
                  return (
                    <TouchableOpacity
                      key={c.id}
                      activeOpacity={0.85}
                      onPress={() => {
                        tap();
                        setSelectedCropId(c.id);
                        setSelectedDoctorId(null);
                      }}
                      style={[
                        styles.planCard,
                        { padding: 12, gap: 10 },
                        isCropSelected && styles.planCardActive,
                      ]}
                    >
                      <View style={styles.cropTargetIconBox}>
                        <Ionicons name="leaf" size={18} color={isCropSelected ? '#10b981' : '#64748b'} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={{ fontSize: 13.5, fontFamily: FONT.bold, color: '#ffffff' }} numberOfLines={1}>
                          {c.cropName}{c.plot?.name ? ` · ${c.plot.name}` : ''}
                        </Text>
                        <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#94a3b8' }} numberOfLines={1}>
                          {[c.category, c.area, c.variety].filter(Boolean).join(' · ') || 'Active Farm Crop'}
                        </Text>
                      </View>
                      <Ionicons
                        name={isCropSelected ? 'radio-button-on' : 'radio-button-off'}
                        size={19}
                        color={isCropSelected ? '#10b981' : '#475569'}
                      />
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : isLoading ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator size="large" color="#00ff87" />
                <Text style={styles.loadingText}>Finding FarmsKing Certified specialists for {crop.category || crop.cropName}...</Text>
              </View>
            ) : !advisors || advisors.length === 0 || (lockedCareType && cropRelevantDoctors.length === 0) ? (
              <View style={styles.emptyBox}>
                <Ionicons name="alert-circle-outline" size={44} color="#f59e0b" />
                <Text style={styles.emptyTitle}>No Matching Specialists Found</Text>
                <Text style={styles.emptyDesc}>
                  {lockedCareType === 'PAY_PER_CONSULTATION'
                    ? `No other doctors offer Single Consultation for ${crop.cropName} right now (your active Monthly/Seasonal doctor already includes free SOS).`
                    : `Currently no FarmsKing Certified doctors match ${crop.category || crop.cropName} with this care plan.`}
                </Text>
              </View>
            ) : (
              <>
                {/* STEP 1: SELECT DOCTOR (OR IN SINGLE CROP FLOW: STEP 2 DOCTOR + PLAN) */}
                {(currentStep === 1 || (isSingleCropFlow && currentStep === 2)) && (
                  <>
                    {/* ═══ TARGET CROP SUMMARY HEADER (CROP IS LOCKED) ═══ */}
                    <View style={styles.cropTargetHeaderBox}>
                      <View style={styles.cropTargetIconBox}>
                        <Ionicons name="leaf" size={20} color="#00ff87" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={styles.cropTargetTitle}>
                            Doctor Care for {crop.cropName}
                          </Text>
                          {crop.variety ? (
                            <View style={styles.cropVarietyBadge}>
                              <Text style={styles.cropVarietyText}>{crop.variety}</Text>
                            </View>
                          ) : null}
                        </View>
                        <Text style={styles.cropTargetSub}>
                          {crop.plot?.name ? `Plot: ${crop.plot.name} · ` : ''}Select a FarmsKing Certified Crop Doctor to guide spray charts and diagnosis
                        </Text>
                      </View>
                    </View>

                    {/* ═══ OPTION A: FARMER ALREADY HAS HIRED DOCTOR & HAS NOT CHOSEN OTHER ═══ */}
                    {!lockedCareType && hiredDoctors.length > 0 && !chooseOtherDoctor ? (
                      <View style={styles.hiredDoctorCard}>
                        <View style={styles.hiredDoctorBadgeRow}>
                          <View style={styles.hiredDoctorTag}>
                            <Ionicons name="shield-checkmark" size={13} color="#00ff87" />
                            <Text style={styles.hiredDoctorTagText}>YOUR ACTIVE HIRED DOCTOR</Text>
                          </View>
                          {hiredDoctors[0].quota?.quotaStatus === 'INCLUDED_FREE' && (
                            <View style={styles.freeSlotBadge}>
                              <Ionicons name="gift" size={12} color="#10b981" />
                              <Text style={styles.freeSlotBadgeText}>
                                {hiredDoctors[0].quota.freeSlotsRemaining} Free Slot Remaining
                              </Text>
                            </View>
                          )}
                        </View>

                        <View style={styles.doctorHeaderRow}>
                          <Image
                            source={{
                              uri:
                                resolveMediaUrl(hiredDoctors[0].photoUrl) ||
                                FALLBACK_ADVISOR.avatarUrl,
                            }}
                            style={styles.doctorAvatar}
                          />
                          <View style={styles.doctorInfoCol}>
                            <View style={styles.doctorNameRow}>
                              <Text style={styles.doctorName}>Dr. {hiredDoctors[0].name}</Text>
                              <View style={styles.verifiedBadge}>
                                <Ionicons name="checkmark-circle" size={13} color="#00ff87" />
                                <Text style={styles.verifiedText}>Verified</Text>
                              </View>
                            </View>
                            <Text style={styles.doctorSpecialty} numberOfLines={1}>
                              {hiredDoctors[0].profileTitle ||
                                hiredDoctors[0].specialization ||
                                'Agronomy Specialist'}
                            </Text>
                            <View style={styles.doctorRatingRow}>
                              <Ionicons name="star" size={13} color="#f59e0b" />
                              <Text style={styles.doctorRatingVal}>
                                {hiredDoctors[0].rating ? hiredDoctors[0].rating.toFixed(1) : '5.0'}
                              </Text>
                              <Text style={styles.doctorRatingCount}>
                                ({hiredDoctors[0].ratingCount || 12} reviews)
                              </Text>
                              <Text style={styles.doctorKingId}>• {hiredDoctors[0].kingId || 'FK-DOC'}</Text>
                            </View>
                          </View>
                        </View>

                        <TouchableOpacity
                          style={styles.continueHiredBtn}
                          activeOpacity={0.85}
                          onPress={() => {
                            tap();
                            setSelectedDoctorId(hiredDoctors[0].id);
                            setCurrentStep(2);
                          }}
                        >
                          <LinearGradient
                            colors={['#00ff87', '#059669']}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={styles.continueHiredBtnGrad}
                          >
                            <Ionicons name="checkmark-done-circle" size={18} color="#090e17" />
                            <Text style={styles.continueHiredBtnText}>
                              Assign {crop.cropName} to Dr. {hiredDoctors[0].name.split(' ')[0]}
                            </Text>
                            <Ionicons name="arrow-forward" size={16} color="#090e17" />
                          </LinearGradient>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={styles.switchDoctorOptionBtn}
                          activeOpacity={0.75}
                          onPress={() => {
                            tap();
                            setChooseOtherDoctor(true);
                            setSelectedDoctorId(null);
                          }}
                        >
                          <Ionicons name="swap-horizontal" size={15} color="#38bdf8" />
                          <Text style={styles.switchDoctorOptionText}>
                            Want to consult another specialist for {crop.cropName}? Choose another doctor
                          </Text>
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <>
                        {/* ═══ BACK TO HIRED DOCTOR BANNER ═══ */}
                        {hiredDoctors.length > 0 && chooseOtherDoctor && (
                          <TouchableOpacity
                            style={styles.backToHiredBannerBtn}
                            activeOpacity={0.8}
                            onPress={() => {
                              tap();
                              setChooseOtherDoctor(false);
                              setSelectedDoctorId(hiredDoctors[0].id);
                            }}
                          >
                            <Ionicons name="arrow-back-circle" size={17} color="#00ff87" />
                            <Text style={styles.backToHiredBannerText}>
                              ← Assign to your hired doctor (Dr. {hiredDoctors[0].name}) instead
                            </Text>
                          </TouchableOpacity>
                        )}

                        <View style={styles.stepHeaderRow}>
                          <Text style={styles.sectionHeader}>
                            Registered Doctors for {crop.cropName} ({cropRelevantDoctors.length})
                          </Text>
                        </View>

                        <View style={styles.doctorsList}>
                          {cropRelevantDoctors.map((advisor) => {
                            const isAlreadyAssigned = Boolean(
                              (advisor as any).isAlreadyAssignedToThisCrop ||
                              (crop?.assignedAdvisorId === advisor.id && crop?.advisorReviewStatus !== 'NONE'),
                            );
                            const isWithdrawnLocked = Boolean(
                              (advisor as any).isWithdrawnLocked ||
                              crop?.notes?.includes(`[WITHDRAWN_FROM_DOCTOR:${advisor.id}]`)
                            );
                            const isCardDisabled = isAlreadyAssigned || isWithdrawnLocked;
                            const isSelected = selectedDoctor?.id === advisor.id;
                            const avatar = resolveMediaUrl(advisor.photoUrl) || FALLBACK_ADVISOR.avatarUrl;
                            const quota = advisor.quota;

                            return (
                              <TouchableOpacity
                                key={advisor.id}
                                style={[
                                  styles.doctorCard,
                                  isSelected && styles.doctorCardSelected,
                                  isCardDisabled && styles.doctorCardDisabled,
                                ]}
                                disabled={isCardDisabled}
                                onPress={() => {
                                  tap();
                                  setSelectedDoctorId(advisor.id);
                                }}
                              >
                                <View style={styles.doctorHeaderRow}>
                                  <Image source={{ uri: avatar }} style={styles.doctorAvatar} />
                                  <View style={styles.doctorInfoCol}>
                                    <View style={styles.doctorNameRow}>
                                      <Text style={styles.doctorName}>Dr. {advisor.name}</Text>
                                      <View style={styles.verifiedBadge}>
                                        <Ionicons name="checkmark-circle" size={13} color="#00ff87" />
                                        <Text style={styles.verifiedText}>Verified</Text>
                                      </View>
                                    </View>

                                    <Text style={styles.doctorSpecialty} numberOfLines={1}>
                                      {advisor.profileTitle || advisor.specialization || 'Agronomy Specialist'}
                                    </Text>

                                    <View style={styles.doctorRatingRow}>
                                      <Ionicons name="star" size={13} color="#f59e0b" />
                                      <Text style={styles.doctorRatingVal}>{advisor.rating ? advisor.rating.toFixed(1) : '5.0'}</Text>
                                      <Text style={styles.doctorRatingCount}>({advisor.ratingCount || 12} reviews)</Text>
                                      <Text style={styles.doctorKingId}>• {advisor.kingId || 'FK-DOC'}</Text>
                                    </View>
                                  </View>

                                  {isWithdrawnLocked ? (
                                    <View style={[styles.alreadyAssignedBadge, { backgroundColor: 'rgba(239, 68, 68, 0.2)', borderColor: 'rgba(239, 68, 68, 0.4)' }]}>
                                      <Ionicons name="ban" size={12} color="#f87171" />
                                      <Text style={[styles.alreadyAssignedText, { color: '#f87171' }]}>Previously Withdrawn</Text>
                                    </View>
                                  ) : isAlreadyAssigned ? (
                                    <View style={styles.alreadyAssignedBadge}>
                                      <Ionicons name="shield-checkmark" size={12} color="#f59e0b" />
                                      <Text style={styles.alreadyAssignedText}>Assigned</Text>
                                    </View>
                                  ) : (
                                    <View style={[styles.radioCircle, isSelected && styles.radioCircleSelected]}>
                                      {isSelected && <View style={styles.radioInner} />}
                                    </View>
                                  )}
                                </View>

                                {/* Specialized Crops Chips Strip */}
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap', marginTop: 8, paddingTop: 6, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.06)' }}>
                                  <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#64748b' }}>Crops:</Text>
                                  {advisor.allCropsSelected ? (
                                    <View style={{ backgroundColor: 'rgba(56, 189, 248, 0.12)', paddingHorizontal: 6, paddingVertical: 1.5, borderRadius: 4 }}>
                                      <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: '#38bdf8' }}>Universal (All Indian Crops)</Text>
                                    </View>
                                  ) : Array.isArray(advisor.specializedCrops) && advisor.specializedCrops.length > 0 ? (
                                    advisor.specializedCrops.slice(0, 4).map((cropName: string) => (
                                      <View key={cropName} style={{ backgroundColor: 'rgba(16, 185, 129, 0.12)', paddingHorizontal: 6, paddingVertical: 1.5, borderRadius: 4 }}>
                                        <Text style={{ fontSize: 9.5, fontFamily: FONT.semiBold, color: '#34d399' }}>{cropName}</Text>
                                      </View>
                                    ))
                                  ) : (
                                    <View style={{ backgroundColor: 'rgba(255, 255, 255, 0.05)', paddingHorizontal: 6, paddingVertical: 1.5, borderRadius: 4 }}>
                                      <Text style={{ fontSize: 9.5, fontFamily: FONT.medium, color: '#94a3b8' }}>General Field Crops</Text>
                                    </View>
                                  )}
                                  {Array.isArray(advisor.specializedCrops) && advisor.specializedCrops.length > 4 && (
                                    <Text style={{ fontSize: 9.5, fontFamily: FONT.medium, color: '#64748b' }}>
                                      +{advisor.specializedCrops.length - 4} more
                                    </Text>
                                  )}
                                </View>

                                {/* Compact 3-Plan Fee Tags Strip */}
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                                  {advisor.singleConsultationPlanEnabled !== false && (
                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(245, 158, 11, 0.1)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, borderWidth: 1, borderColor: 'rgba(245, 158, 11, 0.25)' }}>
                                      <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: '#fbbf24' }}>
                                        ⚡ Quick: ₹{parsePlanFee(advisor.feePerConsultation, 150)}
                                      </Text>
                                    </View>
                                  )}
                                  {advisor.cropSeasonPlanEnabled !== false && (
                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(56, 189, 248, 0.1)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, borderWidth: 1, borderColor: 'rgba(56, 189, 248, 0.25)' }}>
                                      <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: '#38bdf8' }}>
                                        🌾 Season: ₹{parsePlanFee(advisor.feePerCropSeason, 499)}
                                      </Text>
                                    </View>
                                  )}
                                  {advisor.monthlyPlanEnabled !== false && (
                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(168, 85, 247, 0.1)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, borderWidth: 1, borderColor: 'rgba(168, 85, 247, 0.25)' }}>
                                      <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: '#c084fc' }}>
                                        👑 Month: ₹{parsePlanFee(advisor.feeVipMonthly, 299)}
                                      </Text>
                                    </View>
                                  )}
                                </View>

                                {/* Quota / Status Badges */}
                                {isAlreadyAssigned ? (
                                  <View style={styles.alreadyAssignedPill}>
                                    <Ionicons name="checkmark-done" size={13} color="#f59e0b" />
                                    <Text style={styles.alreadyAssignedPillText}>
                                      Already assigned to this crop.
                                    </Text>
                                  </View>
                                ) : quota?.quotaStatus === 'INCLUDED_FREE' ? (
                                  <View style={styles.freeQuotaPill}>
                                    <Ionicons name="gift" size={13} color="#10b981" />
                                    <Text style={styles.freeQuotaText}>
                                      Monthly Retainer ({quota.freeSlotsRemaining} free slot left)
                                    </Text>
                                  </View>
                                ) : quota?.quotaStatus === 'ADDITIONAL_CROP_FEE' ? (
                                  <View style={styles.extraQuotaPill}>
                                    <Ionicons name="layers" size={13} color="#6366f1" />
                                    <Text style={styles.extraQuotaText}>
                                      Monthly Active • Add-on: ₹{quota.additionalCropFee}/mo
                                    </Text>
                                  </View>
                                ) : null}
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      </>
                    )}

                    {/* Farmer's Matching Crops Checkboxes (Shown Below Doctor Selection in Monthly Flow) */}
                    {isMonthlyFlow && selectedDoctor ? (() => {
                      const displayCrops = matchingCropsForSelectedDoctor;

                      return (
                        <View style={{ marginTop: 14, marginBottom: 8, gap: 6 }}>
                          <Text style={{ fontSize: 11.5, fontFamily: FONT.extraBold, color: '#94a3b8' }}>
                            CROPS MATCHING DR. {selectedDoctor.name.toUpperCase()} ({selectedMonthlyCropIds.length} SELECTED)
                          </Text>
                          {displayCrops.length === 0 ? (
                            <View style={{ padding: 12, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(245, 158, 11, 0.35)', backgroundColor: 'rgba(245, 158, 11, 0.08)' }}>
                              <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: '#fbbf24' }}>
                                None of your active crops match Dr. {selectedDoctor.name}'s category. Select another doctor or add a matching crop.
                              </Text>
                            </View>
                          ) : (
                            <View style={{ gap: 6 }}>
                              {displayCrops.map((c) => {
                                const isChecked = selectedMonthlyCropIds.includes(c.id);
                                return (
                                  <TouchableOpacity
                                    key={c.id}
                                    activeOpacity={0.85}
                                    onPress={() => {
                                      tap();
                                      setSelectedMonthlyCropIds((prev) => {
                                        if (prev.includes(c.id)) {
                                          if (prev.length === 1) return prev;
                                          const next = prev.filter((id) => id !== c.id);
                                          if (selectedCropId === c.id) setSelectedCropId(next[0]);
                                          return next;
                                        }
                                        if (!selectedCropId) setSelectedCropId(c.id);
                                        return [...prev, c.id];
                                      });
                                    }}
                                    style={{
                                      flexDirection: 'row',
                                      alignItems: 'center',
                                      gap: 10,
                                      paddingHorizontal: 12,
                                      paddingVertical: 9,
                                      borderRadius: 10,
                                      borderWidth: 1.5,
                                      borderColor: isChecked ? '#10b981' : 'rgba(255,255,255,0.12)',
                                      backgroundColor: isChecked ? 'rgba(16, 185, 129, 0.14)' : '#0f172a',
                                    }}
                                  >
                                    <Ionicons
                                      name={isChecked ? 'checkbox' : 'square-outline'}
                                      size={18}
                                      color={isChecked ? '#10b981' : '#64748b'}
                                    />
                                    <View style={{ flex: 1, minWidth: 0 }}>
                                      <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: '#ffffff' }} numberOfLines={1}>
                                        {c.cropName}{c.plot?.name ? ` · ${c.plot.name}` : ''}
                                      </Text>
                                      {c.category ? (
                                        <Text style={{ fontSize: 10, fontFamily: FONT.medium, color: '#94a3b8' }}>
                                          Category: {c.category}
                                        </Text>
                                      ) : null}
                                    </View>
                                  </TouchableOpacity>
                                );
                              })}
                            </View>
                          )}
                        </View>
                      );
                    })() : null}

                    {/* Single-Crop Flow: Show Selected Doctor's Plan Right Below Doctor Selection */}
                    {isSingleCropFlow && selectedDoctor ? (
                      <View style={{ marginTop: 14, gap: 6 }}>
                        <Text style={{ fontSize: 11.5, fontFamily: FONT.extraBold, color: '#94a3b8' }}>
                          DOCTOR'S PLAN FOR {crop.cropName.toUpperCase()}
                        </Text>
                        <View style={[styles.planCard, styles.planCardActive, { padding: 12, gap: 10 }]}>
                          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                            <View style={lockedCareType === 'PAY_PER_CONSULTATION' ? styles.planBadgeAmber : styles.planBadgeBlue}>
                              <Text style={lockedCareType === 'PAY_PER_CONSULTATION' ? styles.planBadgeTextAmber : styles.planBadgeTextBlue}>
                                {lockedCareType === 'PAY_PER_CONSULTATION' ? 'SINGLE CONSULTATION' : 'CROP SEASON CARE'}
                              </Text>
                            </View>
                            <Text style={styles.planName}>
                              {lockedCareType === 'PAY_PER_CONSULTATION' ? 'Quick Consultation' : 'Full-Cycle Crop Care'}
                            </Text>
                            <Text style={styles.planDesc} numberOfLines={2}>
                              {lockedCareType === 'PAY_PER_CONSULTATION'
                                ? 'One-time expert check, diagnosis & spray prescription.'
                                : 'Complete season guidance & spray schedules until harvest.'}
                            </Text>
                          </View>
                          <View style={styles.planPriceBox}>
                            <Text style={styles.planPriceVal}>₹{pricingBreakdown.advisorFee}</Text>
                            <Text style={styles.planPriceSub}>
                              {lockedCareType === 'PAY_PER_CONSULTATION' ? 'one-time' : 'full season'}
                            </Text>
                          </View>
                        </View>
                      </View>
                    ) : null}
                  </>
                )}

                {/* STEP 2: CHOOSE PACKAGE (SKIPPED IN SINGLE-CROP FLOW SINCE PLAN SHOWS BELOW DOCTOR) */}
                {currentStep === 2 && !isSingleCropFlow && selectedDoctor && (
                  <View style={styles.plansSection}>
                    {/* Active Selected Doctor Banner */}
                    <View style={styles.activeSelectionBanner}>
                      <Image source={{ uri: resolveMediaUrl(selectedDoctor.photoUrl) || 'https://images.unsplash.com/photo-1537368910025-700350fe46c7?w=120' }} style={styles.activeSelectionAvatar} />
                      <View style={{ flex: 1, gap: 2 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={styles.activeSelectionName}>Dr. {selectedDoctor.name}</Text>
                          <View style={styles.verifiedBadge}>
                            <Ionicons name="checkmark-circle" size={11} color="#00ff87" />
                            <Text style={styles.verifiedText}>Verified</Text>
                          </View>
                        </View>
                        <Text style={styles.activeSelectionSpec} numberOfLines={1}>
                          {selectedDoctor.profileTitle || selectedDoctor.specialization || 'Agronomy Specialist'}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={styles.changeSelectionBtn}
                        onPress={() => {
                          tap();
                          setCurrentStep(1);
                        }}
                      >
                        <Ionicons name="swap-horizontal" size={13} color="#00ff87" />
                        <Text style={styles.changeSelectionText}>Change</Text>
                      </TouchableOpacity>
                    </View>

                    <Text style={[styles.sectionHeader, { marginTop: 4 }]}>Step 2: Choose Consultation Package</Text>

                    {/* CASE 1: FARMER HAS RUNNING MONTHLY CARE (RANK 3 - HIGHEST) */}
                    {runningPlanRank === 3 && !isSecondOpinion ? (
                      <>
                        <View style={styles.planNoticeCard}>
                          <Ionicons name="information-circle" size={15} color="#38bdf8" />
                          <Text style={styles.planNoticeText}>
                            Active Monthly Retainer with Dr. {selectedDoctor.name}. Lower tiers closed.
                          </Text>
                        </View>

                        {selectedDoctor.quota?.quotaStatus === 'INCLUDED_FREE' ? (
                          <TouchableOpacity
                            style={[styles.planCard, selectedPlanModel === 'INCLUDED_FREE' && styles.planCardActive]}
                            onPress={() => {
                              tap();
                              setSelectedPlanModel('INCLUDED_FREE');
                            }}
                          >
                            <View style={styles.planCardLeft}>
                              <View style={styles.planBadgeGreen}>
                                <Text style={styles.planBadgeTextGreen}>ACTIVE MONTHLY BENEFIT</Text>
                              </View>
                              <Text style={styles.planName}>Monthly Retainer Included Slot</Text>
                              <Text style={styles.planDesc}>
                                This crop will be added under your active Monthly Care Plan with Dr. {selectedDoctor.name} at zero additional cost.
                              </Text>
                            </View>
                            <View style={styles.planPriceBox}>
                              <Text style={styles.planPriceFree}>FREE</Text>
                              <Text style={styles.planPriceSub}>Included</Text>
                            </View>
                          </TouchableOpacity>
                        ) : (
                          <>
                            <View style={styles.quotaFullUpgradeCard}>
                              <View style={{ flex: 1, gap: 3 }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                                  <Ionicons name="alert-circle" size={15} color="#7c3aed" />
                                  <Text style={styles.quotaFullUpgradeTitle}>
                                    All Included Crop Slots Active ({selectedDoctor.quota?.activeCropsUnderAdvisor}/{selectedDoctor.quota?.monthlyIncludedCrops})
                                  </Text>
                                </View>
                                <Text style={styles.quotaFullUpgradeDesc}>
                                  All included crop slots under Dr. {selectedDoctor.name} are active. Add this crop as a monthly add-on below.
                                </Text>
                              </View>
                            </View>

                            <TouchableOpacity
                              style={[styles.planCard, selectedPlanModel === 'ADDITIONAL_CROP' && styles.planCardActive]}
                              onPress={() => {
                                tap();
                                setSelectedPlanModel('ADDITIONAL_CROP');
                              }}
                            >
                              <View style={styles.planCardLeft}>
                                <View style={styles.planBadgeIndigo}>
                                  <Text style={styles.planBadgeTextIndigo}>MONTHLY ADD-ON</Text>
                                </View>
                                <Text style={styles.planName}>Additional Crop Monthly Care</Text>
                                <Text style={styles.planDesc}>
                                  Extends your monthly care coverage to this extra crop with full weekly spray charts.
                                </Text>
                              </View>
                              <View style={styles.planPriceBox}>
                                <Text style={styles.planPriceVal}>
                                  {isExplicitlyFree(selectedDoctor.quota?.additionalCropFee) ? '₹0 (FREE)' : `₹${parsePlanFee(selectedDoctor.quota?.additionalCropFee, 300)}`}
                                </Text>
                                <Text style={styles.planPriceSub}>/ month</Text>
                              </View>
                            </TouchableOpacity>
                          </>
                        )}
                      </>
                    ) : (
                      <>
                        {/* CASE 2 & 3: STANDARD HIERARCHY (NO ACTIVE MONTHLY) */}
                        {/* Notice if Per Crop or SOS is already running */}
                        {runningPlanRank === 2 ? (
                          <View style={styles.planNoticeCard}>
                            <Ionicons name="information-circle" size={15} color="#38bdf8" />
                            <Text style={styles.planNoticeText}>
                              Season Care active on this crop. Upgrade to Monthly Care anytime.
                            </Text>
                          </View>
                        ) : runningPlanRank === 1 ? (
                          <View style={styles.planNoticeCard}>
                            <Ionicons name="information-circle" size={15} color="#38bdf8" />
                            <Text style={styles.planNoticeText}>
                              Single consultation completed. Upgrade to Season or Monthly Care.
                            </Text>
                          </View>
                        ) : null}

                        {lockedCareType === 'MONTHLY_SUBSCRIPTION' && monthlySubPlans.length > 0 ? (
                          <View style={{ gap: 10 }}>
                            <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#94a3b8' }}>
                              Selected Crops: {checkedCropsCount} • Plans supporting fewer than {checkedCropsCount} crop(s) are disabled
                            </Text>
                            {monthlySubPlans.map((sp: any) => {
                              const isTooSmall = Number(sp.cropsLimit || 0) < checkedCropsCount;
                              const isSelectedTier = activeMonthlySubPlan?.tier === sp.tier && !isTooSmall;
                              return (
                                <TouchableOpacity
                                  key={sp.tier}
                                  disabled={isTooSmall}
                                  activeOpacity={0.85}
                                  onPress={() => {
                                    tap();
                                    setSelectedPlanModel('MONTHLY_SUBSCRIPTION');
                                    setSelectedMonthlyTierNum(sp.tier);
                                  }}
                                  style={[
                                    styles.planCard,
                                    { padding: 12, gap: 10 },
                                    isSelectedTier && styles.planCardActive,
                                    isTooSmall && { opacity: 0.45 },
                                  ]}
                                >
                                  <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                      <View style={styles.planBadgePurple}>
                                        <Text style={styles.planBadgeTextPurple}>
                                          UP TO {sp.cropsLimit} {sp.cropsLimit === 1 ? 'CROP' : 'CROPS'}
                                        </Text>
                                      </View>
                                      {isTooSmall ? (
                                        <View style={{ backgroundColor: 'rgba(239, 68, 68, 0.16)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5 }}>
                                          <Text style={{ fontSize: 9, fontFamily: FONT.bold, color: '#f87171' }}>
                                            Disabled ({checkedCropsCount} selected)
                                          </Text>
                                        </View>
                                      ) : null}
                                    </View>
                                    <Text style={styles.planName}>{sp.name}</Text>
                                    {sp.features ? (
                                      <Text style={styles.planDesc} numberOfLines={2}>
                                        {sp.features}
                                      </Text>
                                    ) : null}
                                  </View>
                                  <View style={styles.planPriceBox}>
                                    <Text style={styles.planPriceVal}>₹{sp.fee}</Text>
                                    <Text style={styles.planPriceSub}>/ month</Text>
                                  </View>
                                </TouchableOpacity>
                              );
                            })}
                          </View>
                        ) : !isSecondOpinion ? (
                          <View style={styles.planGrid}>
                            {/* 1. Monthly Retainer (Rank 3) */}
                            <TouchableOpacity
                              style={[
                                styles.planGridCard,
                                selectedPlanModel === 'MONTHLY_SUBSCRIPTION' && styles.planCardActive,
                                (selectedDoctor.monthlyPlanEnabled === false) && styles.planCardDisabled,
                              ]}
                              disabled={selectedDoctor.monthlyPlanEnabled === false}
                              onPress={() => {
                                tap();
                                setSelectedPlanModel('MONTHLY_SUBSCRIPTION');
                              }}
                            >
                              <View style={styles.planBadgePurple}>
                                <Text style={styles.planBadgeTextPurple}>MONTHLY VIP</Text>
                              </View>
                              <Text style={styles.planGridTitle}>Monthly Care</Text>
                              <Text style={styles.planGridDesc} numberOfLines={2}>
                                30-day care for up to {selectedDoctor.monthlyIncludedCrops || 3} crops with regular calls.
                              </Text>
                              <View style={{ marginTop: 'auto', paddingTop: 4 }}>
                                <Text style={styles.planGridPrice}>
                                  {isExplicitlyFree(selectedDoctor.feeVipMonthly) ? '₹0 (FREE)' : `₹${parsePlanFee(selectedDoctor.feeVipMonthly, 299)}`}
                                </Text>
                                <Text style={styles.planGridSub}>per month · 30 days</Text>
                              </View>
                            </TouchableOpacity>

                            {/* 2. Per-Crop Season (Rank 2) */}
                            <TouchableOpacity
                              style={[
                                styles.planGridCard,
                                selectedPlanModel === 'PER_CROP' && styles.planCardActive,
                                (runningPlanRank >= 2 || selectedDoctor.cropSeasonPlanEnabled === false) && styles.planCardDisabled,
                              ]}
                              disabled={runningPlanRank >= 2 || selectedDoctor.cropSeasonPlanEnabled === false}
                              onPress={() => {
                                tap();
                                setSelectedPlanModel('PER_CROP');
                              }}
                            >
                              <View style={styles.planBadgeBlue}>
                                <Text style={styles.planBadgeTextBlue}>
                                  {runningPlanRank >= 2 ? 'ACTIVE' : '1 ADVANCE PAYMENT'}
                                </Text>
                              </View>
                              <Text style={styles.planGridTitle}>Crop Season Care</Text>
                              <Text style={styles.planGridDesc} numberOfLines={2}>
                                Advance 1-time payment for single crop. Continuous doctor spray & activity schedules until harvest.
                              </Text>
                              <View style={{ marginTop: 'auto', paddingTop: 4 }}>
                                <Text style={styles.planGridPrice}>
                                  {isExplicitlyFree(selectedDoctor.feePerCropSeason) ? '₹0 (FREE)' : `₹${parsePlanFee(selectedDoctor.feePerCropSeason, 499)}`}
                                </Text>
                                <Text style={styles.planGridSub}>1 advance payment · full season schedule</Text>
                              </View>
                            </TouchableOpacity>

                            {/* 3. One-Time Consultation (Rank 1 - Compact) */}
                            <TouchableOpacity
                              style={[
                                styles.planGridCard,
                                { padding: 8, minHeight: 125 },
                                selectedPlanModel === 'PAY_PER_CONSULTATION' && styles.planCardActive,
                                (runningPlanRank >= 1 || selectedDoctor.singleConsultationPlanEnabled === false) && styles.planCardDisabled,
                              ]}
                              disabled={runningPlanRank >= 1 || selectedDoctor.singleConsultationPlanEnabled === false}
                              onPress={() => {
                                tap();
                                setSelectedPlanModel('PAY_PER_CONSULTATION');
                              }}
                            >
                              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 }}>
                                <View style={[styles.planBadgeAmber, { paddingVertical: 1, paddingHorizontal: 5 }]}>
                                  <Text style={[styles.planBadgeTextAmber, { fontSize: 8.5 }]}>
                                    {runningPlanRank >= 1 ? 'CLOSED' : 'SINGLE VISIT'}
                                  </Text>
                                </View>
                                <Ionicons name="flash" size={11} color="#f59e0b" />
                              </View>
                              <Text style={[styles.planGridTitle, { fontSize: 12.5, lineHeight: 16 }]}>Quick Consultation</Text>
                              <Text style={[styles.planGridDesc, { fontSize: 10, lineHeight: 13 }]} numberOfLines={2}>
                                Instant leaf diagnosis & 1 prescription.
                              </Text>
                              <View style={{ marginTop: 'auto', paddingTop: 2 }}>
                                <Text style={[styles.planGridPrice, { fontSize: 13.5 }]}>
                                  {isExplicitlyFree(selectedDoctor.feePerConsultation) ? '₹0 (FREE)' : `₹${parsePlanFee(selectedDoctor.feePerConsultation, 150)}`}
                                </Text>
                                <Text style={[styles.planGridSub, { fontSize: 9.5 }]}>1 consultation</Text>
                              </View>
                            </TouchableOpacity>
                          </View>
                        ) : (
                          /* Second Opinion Mode: Compact Single Consultation */
                          <TouchableOpacity
                            style={[
                              styles.planCard,
                              { padding: 10, gap: 8 },
                              selectedPlanModel === 'PAY_PER_CONSULTATION' && styles.planCardActive,
                            ]}
                            onPress={() => {
                              tap();
                              setSelectedPlanModel('PAY_PER_CONSULTATION');
                            }}
                          >
                            <View style={styles.planCardLeft}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                <View style={[styles.planBadgeAmber, { paddingVertical: 1, paddingHorizontal: 5 }]}>
                                  <Text style={[styles.planBadgeTextAmber, { fontSize: 8.5 }]}>SINGLE VISIT</Text>
                                </View>
                                <Text style={[styles.planName, { fontSize: 13 }]}>Quick Consultation</Text>
                              </View>
                              <Text style={[styles.planDesc, { fontSize: 11, lineHeight: 15, marginTop: 2 }]} numberOfLines={2}>
                                Instant diagnosis, prescription & VOIP call consultation.
                              </Text>
                            </View>
                            <View style={[styles.planPriceBox, { paddingLeft: 8 }]}>
                              <Text style={[styles.planPriceVal, { fontSize: 15 }]}>
                                {isExplicitlyFree(selectedDoctor.feePerConsultation) ? '₹0 (FREE)' : `₹${parsePlanFee(selectedDoctor.feePerConsultation, 150)}`}
                              </Text>
                              <Text style={[styles.planPriceSub, { fontSize: 9.5 }]}>one-time</Text>
                            </View>
                          </TouchableOpacity>
                        )}
                      </>
                    )}
                  </View>
                )}

                {/* STEP 3: NOTES & STATUTORY BILL */}
                {currentStep === 3 && selectedDoctor && (
                  <View style={styles.plansSection}>
                    {/* Review Summary Card */}
                    <View style={styles.reviewSummaryCard}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                          <Image source={{ uri: resolveMediaUrl(selectedDoctor.photoUrl) || 'https://images.unsplash.com/photo-1537368910025-700350fe46c7?w=120' }} style={styles.reviewAvatar} />
                          <View style={{ flex: 1 }}>
                            <Text style={styles.reviewDoctorName}>Dr. {selectedDoctor.name}</Text>
                            <Text style={styles.reviewPlanName}>{getPlanLabel(selectedPlanModel)}</Text>
                          </View>
                        </View>
                        <TouchableOpacity
                          style={styles.changeSelectionBtn}
                          onPress={() => {
                            tap();
                            setCurrentStep(2);
                          }}
                        >
                          <Ionicons name="create-outline" size={13} color="#00ff87" />
                          <Text style={styles.changeSelectionText}>Edit</Text>
                        </TouchableOpacity>
                      </View>
                    </View>

                    {/* MANDATORY FARMER COMMENT BOX */}
                    <View style={styles.commentBox}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                        <Ionicons name="chatbubble-ellipses" size={15} color="#00ff87" />
                        <Text style={styles.commentBoxTitle}>
                          Farmer Message / Symptoms for Dr. {selectedDoctor.name} *
                        </Text>
                      </View>
                      <Text style={styles.commentBoxSub}>
                        Describe current crop health, leaf symptoms, recent sprays, or questions for the doctor:
                      </Text>
                      <TextInput
                        style={styles.commentTextInput}
                        placeholder="e.g. Yellow leaf spots appeared 3 days ago. Sprayed neem bio-spray yesterday. Need guidance on next spray..."
                        placeholderTextColor="#64748b"
                        multiline
                        numberOfLines={3}
                        value={farmerComment}
                        onChangeText={setFarmerComment}
                      />
                    </View>

                    {/* ITEMIZED STATUTORY BILLING & LEGAL INVOICE BREAKDOWN */}
                    <View style={styles.statutoryCard}>
                      <View style={styles.statutoryHeaderRow}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Ionicons name="receipt" size={14} color="#4ade80" />
                          <Text style={styles.statutoryTitle}>Itemized Statutory Fee Breakdown</Text>
                        </View>
                        <View style={styles.statutoryIcarPill}>
                          <Ionicons name="shield-checkmark" size={10} color="#38bdf8" />
                          <Text style={styles.statutoryIcarText}>ISO 9001 & 27001 COMPLIANT</Text>
                        </View>
                      </View>

                      {/* LINE 1: DOCTOR ADVISORY FEE */}
                      <View style={styles.statutoryRow}>
                        <View style={{ flex: 1, paddingRight: 10 }}>
                          <Text style={styles.statutoryLabel}>
                            {isSecondOpinion ? 'Quick Consultation Fee' : 'FarmsKing Certified Doctor Agronomy Fee'}
                          </Text>
                          <Text style={styles.statutorySub}>
                            Professional advisory fee decided by Dr. {selectedDoctor.name}
                          </Text>
                        </View>
                        <Text style={styles.statutoryVal}>₹{pricingBreakdown.advisorFee}</Text>
                      </View>

                      {/* LINE 2: SECURE CLOUD STORAGE & PLATFORM INFRASTRUCTURE FEE (10%) */}
                      <View style={styles.statutoryRow}>
                        <View style={{ flex: 1, paddingRight: 10 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                            <Text style={styles.statutoryLabel}>
                              Platform &amp; Cloud Fee ({platformFeePercentVal}%)
                            </Text>
                            <View style={styles.mandatoryPill}>
                              <Text style={styles.mandatoryPillText}>Mandatory</Text>
                            </View>
                          </View>
                          <Text style={styles.statutorySub}>
                            Encrypted leaf photo/video storage, high-speed telemetry & 24/7 server infrastructure
                          </Text>
                        </View>
                        <Text style={styles.statutoryVal}>₹{pricingBreakdown.platformFee}</Text>
                      </View>

                      {/* LINE 3: STATUTORY GST (18%) */}
                      <View style={styles.statutoryRow}>
                        <View style={{ flex: 1, paddingRight: 10 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                            <Text style={styles.statutoryLabel}>
                              Statutory GST (18% Govt. Tax)
                            </Text>
                            <View style={styles.govtTaxPill}>
                              <Text style={styles.govtTaxPillText}>CGST 9% + SGST 9%</Text>
                            </View>
                          </View>
                          <Text style={styles.statutorySub}>
                            Government recognized digital tax invoice generated under statutory corporate law
                          </Text>
                        </View>
                        <Text style={styles.statutoryVal}>₹{pricingBreakdown.gstTax}</Text>
                      </View>

                      <View style={styles.statutoryDivider} />

                      {/* TOTAL AMOUNT PAYABLE */}
                      <View style={styles.statutoryTotalRow}>
                        <View>
                          <Text style={styles.statutoryTotalLabel}>Total Amount Payable</Text>
                          <Text style={styles.statutoryTotalSub}>All statutory taxes & secure cloud hosting included</Text>
                        </View>
                        <Text style={styles.statutoryTotalVal}>₹{pricingBreakdown.totalPayable}</Text>
                      </View>

                      {/* INSTITUTIONAL CORPORATE TRUST FOOTNOTE */}
                      <View style={styles.statutoryFooterStrip}>
                        <Ionicons name="business" size={11} color="#86efac" />
                        <Text style={styles.statutoryFooterText}>
                          FARMSKING TECHNOLOGIES PRIVATE LIMITED · CIN: U62013PB2026PTC070389 · B2C LEGAL INVOICE
                        </Text>
                      </View>
                    </View>
                  </View>
                )}
              </>
            )}
          </ScrollView>

          {/* Footer Actions */}
          {!upiCheckoutData && (
            <View style={styles.footer}>
              {currentStep === 1 ? (
                <>
                  <TouchableOpacity style={styles.cancelBtn} onPress={onClose} disabled={isSubmitting}>
                    <Text style={styles.cancelBtnText}>Cancel</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.submitBtn,
                      (isSingleCropFlow
                        ? !crop
                        : !selectedDoctor || (isMonthlyFlow && selectedMonthlyCropIds.length === 0)) &&
                        styles.submitBtnDisabled,
                    ]}
                    onPress={handleStep1Next}
                    disabled={
                      isSingleCropFlow
                        ? !crop
                        : !selectedDoctor || (isMonthlyFlow && selectedMonthlyCropIds.length === 0)
                    }
                  >
                    <Text style={styles.submitBtnText}>
                      {isSingleCropFlow
                        ? 'Next: Select Doctor'
                        : isMonthlyFlow
                        ? 'Next: Select Plan'
                        : 'Next: Choose Package'}
                    </Text>
                    <Ionicons name="arrow-forward" size={16} color="#090e17" />
                  </TouchableOpacity>
                </>
              ) : currentStep === 2 ? (
                <>
                  <TouchableOpacity
                    style={styles.cancelBtn}
                    onPress={() => {
                      tap();
                      setCurrentStep(1);
                    }}
                  >
                    <Text style={styles.cancelBtnText}>
                      {isSingleCropFlow ? '← Change Crop' : '← Back'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.submitBtn, !selectedDoctor && styles.submitBtnDisabled]}
                    onPress={handleStep2Next}
                    disabled={!selectedDoctor}
                  >
                    <Text style={styles.submitBtnText}>
                      {lockedCareType ? 'Next: Payment' : 'Next: Notes & Bill'}
                    </Text>
                    <Ionicons name="arrow-forward" size={16} color="#090e17" />
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <TouchableOpacity
                    style={styles.cancelBtn}
                    onPress={() => {
                      tap();
                      setCurrentStep(2);
                    }}
                    disabled={isSubmitting}
                  >
                    <Text style={styles.cancelBtnText}>← Back to Packages</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.submitBtn,
                      (!selectedDoctor || isSubmitting) && styles.submitBtnDisabled,
                    ]}
                    onPress={handleSubmit}
                    disabled={!selectedDoctor || isSubmitting}
                  >
                    {isSubmitting ? (
                      <ActivityIndicator size="small" color="#090e17" />
                    ) : (
                      <>
                        <Ionicons name="shield-checkmark" size={16} color="#090e17" />
                        <Text style={styles.submitBtnText}>
                          {pricingBreakdown.totalPayable === 0
                            ? 'Activate Free Doctor Care (₹0)'
                            : `Pay & Add Crop to Care • ₹${pricingBreakdown.totalPayable}`}
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>
                </>
              )}
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 620,
    maxHeight: '92%',
    backgroundColor: '#090e17',
    borderRadius: RADIUS.xl,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(0, 255, 135, 0.3)',
  },
  header: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  modalCorporateStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.07)',
    marginBottom: 10,
  },
  modalCorporateText: {
    fontSize: 9.5,
    fontFamily: FONT.bold,
    color: '#86efac',
    letterSpacing: 0.3,
  },
  modalIcarBadge: {
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.3)',
  },
  modalIcarText: {
    fontSize: 8.5,
    fontFamily: FONT.extraBold,
    color: '#38bdf8',
    letterSpacing: 0.4,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerIconBox: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(0, 255, 135, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.3)',
  },
  headerTextCol: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 16,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
    letterSpacing: -0.2,
  },
  secondOpinionPill: {
    backgroundColor: 'rgba(56, 189, 248, 0.18)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.4)',
  },
  secondOpinionPillText: {
    fontSize: 9,
    fontFamily: FONT.extraBold,
    color: '#38bdf8',
    letterSpacing: 0.5,
  },
  headerSubtitle: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
    borderRadius: RADIUS.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  cropMetaStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: RADIUS.md,
    paddingVertical: 6,
    paddingHorizontal: 12,
    marginTop: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
  },
  cropMetaItem: {
    flex: 1,
  },
  cropMetaLabel: {
    fontSize: 9,
    fontFamily: FONT.semiBold,
    color: '#64748b',
    textTransform: 'uppercase',
  },
  cropMetaVal: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#00ff87',
    marginTop: 1,
  },
  cropMetaDivider: {
    width: 1,
    height: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    marginHorizontal: 8,
  },

  // 3-Step Progress Bar
  stepProgressBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 10,
    backgroundColor: '#0c1424',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  stepTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: RADIUS.pill,
  },
  stepTabActive: {
    backgroundColor: 'rgba(0, 255, 135, 0.08)',
  },
  stepNumCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumCircleActive: {
    backgroundColor: '#00ff87',
  },
  stepNumCircleDone: {
    backgroundColor: '#00ff87',
  },
  stepNumText: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#94a3b8',
  },
  stepNumTextActive: {
    color: '#090e17',
    fontFamily: FONT.extraBold,
  },
  stepTabText: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#64748b',
  },
  stepTabTextActive: {
    color: '#00ff87',
    fontFamily: FONT.extraBold,
  },
  stepLine: {
    flex: 1,
    height: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    marginHorizontal: 4,
  },
  stepLineActive: {
    backgroundColor: '#00ff87',
  },

  // Gallery verification box (compact)
  galleryWarningBoxCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderBottomWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.25)',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  galleryWarningTextCompact: {
    flex: 1,
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: '#cbd5e1',
    lineHeight: 16,
  },
  stepHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  toggleAllBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(0, 255, 135, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.25)',
  },
  toggleAllBtnText: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#00ff87',
  },
  noHiredCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
    paddingHorizontal: 20,
    borderRadius: RADIUS.lg,
    backgroundColor: 'rgba(15, 23, 42, 0.7)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    gap: 8,
    marginVertical: 10,
  },
  noHiredIconBox: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(0, 255, 135, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  noHiredTitle: {
    fontSize: 14,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  noHiredSub: {
    fontSize: 11.5,
    fontFamily: FONT.regular,
    color: '#94a3b8',
    textAlign: 'center',
    maxWidth: 320,
    lineHeight: 16,
  },
  hireDoctorCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#00ff87',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    marginTop: 6,
  },
  hireDoctorCtaText: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#090e17',
  },
  browseAllLinkBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    marginTop: 2,
  },
  browseAllLinkText: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#64748b',
    textDecorationLine: 'underline',
  },
  galleryWarningBox: {
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderBottomWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  galleryWarningTitle: {
    fontSize: 12.5,
    fontFamily: FONT.bold,
    color: '#fbbf24',
  },
  galleryWarningDesc: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#cbd5e1',
    marginTop: 2,
  },
  galleryWarningItem: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#fde68a',
  },
  galleryWarningFootnote: {
    fontSize: 10,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    marginTop: 4,
    fontStyle: 'italic',
  },

  // Body
  body: {
    maxHeight: 460,
  },
  bodyContent: {
    padding: 18,
    gap: 14,
  },
  loadingBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    gap: 12,
  },
  loadingText: {
    fontSize: 13,
    fontFamily: FONT.medium,
    color: '#94a3b8',
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 36,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  emptyDesc: {
    fontSize: 12,
    fontFamily: FONT.medium,
    color: '#64748b',
    textAlign: 'center',
    maxWidth: 380,
  },
  sectionHeader: {
    fontSize: 13,
    fontFamily: FONT.extraBold,
    color: '#cbd5e1',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  doctorsList: {
    gap: 10,
  },
  doctorCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: RADIUS.lg,
    padding: 12,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    gap: 8,
  },
  doctorCardSelected: {
    borderColor: '#00ff87',
    backgroundColor: 'rgba(0, 255, 135, 0.05)',
  },
  doctorCardDisabled: {
    opacity: 0.55,
    borderColor: 'rgba(245, 158, 11, 0.25)',
  },
  doctorHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  doctorAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#1e293b',
  },
  doctorInfoCol: {
    flex: 1,
    gap: 2,
  },
  doctorNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  doctorName: {
    fontSize: 14,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(0, 255, 135, 0.12)',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  verifiedText: {
    fontSize: 9.5,
    fontFamily: FONT.extraBold,
    color: '#00ff87',
  },
  doctorSpecialty: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: '#94a3b8',
  },
  doctorRatingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  doctorRatingVal: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#f59e0b',
  },
  doctorRatingCount: {
    fontSize: 10,
    fontFamily: FONT.medium,
    color: '#64748b',
  },
  doctorKingId: {
    fontSize: 10,
    fontFamily: FONT.bold,
    color: '#38bdf8',
  },
  radioCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioCircleSelected: {
    borderColor: '#00ff87',
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#00ff87',
  },
  alreadyAssignedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
  },
  alreadyAssignedText: {
    fontSize: 10,
    fontFamily: FONT.bold,
    color: '#fbbf24',
  },
  alreadyAssignedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
  },
  alreadyAssignedPillText: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#fde68a',
    flex: 1,
  },
  freeQuotaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
  },
  freeQuotaText: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#34d399',
  },
  extraQuotaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(99, 102, 241, 0.12)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
  },
  extraQuotaText: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#818cf8',
  },

  // Step 2
  plansSection: {
    gap: 12,
  },
  activeSelectionBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 255, 135, 0.06)',
    borderColor: 'rgba(0, 255, 135, 0.25)',
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: 10,
    gap: 10,
  },
  activeSelectionAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#1e293b',
  },
  activeSelectionName: {
    fontSize: 13.5,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  activeSelectionSpec: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#94a3b8',
  },
  changeSelectionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0, 255, 135, 0.12)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.3)',
  },
  changeSelectionText: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#00ff87',
  },
  planNoticeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.3)',
    borderRadius: RADIUS.md,
    padding: 10,
  },
  planNoticeText: {
    flex: 1,
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: '#bae6fd',
    lineHeight: 16,
  },
  quotaFullUpgradeCard: {
    backgroundColor: 'rgba(124, 58, 237, 0.12)',
    borderRadius: RADIUS.md,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(124, 58, 237, 0.3)',
  },
  quotaFullUpgradeTitle: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#c084fc',
  },
  quotaFullUpgradeDesc: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#cbd5e1',
    marginTop: 2,
  },
  planGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  planGridCard: {
    flex: 1,
    minWidth: 140,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: RADIUS.lg,
    padding: 10,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    gap: 4,
    justifyContent: 'space-between',
  },
  planCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: RADIUS.lg,
    padding: 12,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  planCardActive: {
    borderColor: '#00ff87',
    backgroundColor: 'rgba(0, 255, 135, 0.05)',
  },
  planCardDisabled: {
    opacity: 0.45,
    backgroundColor: 'rgba(255, 255, 255, 0.01)',
    borderColor: 'rgba(255, 255, 255, 0.05)',
  },
  planCardLeft: {
    flex: 1,
    gap: 3,
  },
  planBadgeGreen: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  planBadgeTextGreen: {
    fontSize: 9,
    fontFamily: FONT.extraBold,
    color: '#10b981',
  },
  planBadgeIndigo: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(99, 102, 241, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  planBadgeTextIndigo: {
    fontSize: 9,
    fontFamily: FONT.extraBold,
    color: '#818cf8',
  },
  planBadgeBlue: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  planBadgeTextBlue: {
    fontSize: 9,
    fontFamily: FONT.extraBold,
    color: '#38bdf8',
  },
  planBadgePurple: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(168, 85, 247, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  planBadgeTextPurple: {
    fontSize: 9,
    fontFamily: FONT.extraBold,
    color: '#c084fc',
  },
  planBadgeAmber: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  planBadgeTextAmber: {
    fontSize: 9,
    fontFamily: FONT.extraBold,
    color: '#fbbf24',
  },
  planName: {
    fontSize: 13,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  planDesc: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    lineHeight: 15,
  },
  planGridTitle: {
    fontSize: 12.5,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  planGridDesc: {
    fontSize: 10,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    lineHeight: 14,
    minHeight: 28,
  },
  planGridPrice: {
    fontSize: 14,
    fontFamily: FONT.extraBold,
    color: '#00ff87',
  },
  planGridSub: {
    fontSize: 9.5,
    fontFamily: FONT.medium,
    color: '#64748b',
  },
  planPriceBox: {
    alignItems: 'flex-end',
  },
  planPriceVal: {
    fontSize: 15,
    fontFamily: FONT.extraBold,
    color: '#00ff87',
  },
  planPriceFree: {
    fontSize: 14,
    fontFamily: FONT.extraBold,
    color: '#10b981',
  },
  planPriceSub: {
    fontSize: 10,
    fontFamily: FONT.medium,
    color: '#64748b',
  },

  // Step 3 Review & Notes
  reviewSummaryCard: {
    backgroundColor: 'rgba(15, 23, 42, 0.9)',
    borderRadius: RADIUS.lg,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    gap: 8,
  },
  reviewAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#1e293b',
  },
  reviewDoctorName: {
    fontSize: 14,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  reviewPlanName: {
    fontSize: 11.5,
    fontFamily: FONT.semiBold,
    color: '#4ade80',
    marginTop: 2,
  },
  commentBox: {
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: RADIUS.lg,
    padding: 12,
    borderWidth: 1.5,
    borderColor: 'rgba(0, 255, 135, 0.25)',
  },
  commentBoxTitle: {
    fontSize: 13,
    fontFamily: FONT.bold,
    color: '#00ff87',
  },
  commentBoxSub: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    marginBottom: 8,
  },
  commentTextInput: {
    backgroundColor: '#050a12',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: RADIUS.md,
    padding: 10,
    color: '#ffffff',
    fontSize: 12.5,
    fontFamily: FONT.medium,
    minHeight: 65,
    textAlignVertical: 'top',
  },
  statutoryCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: RADIUS.lg,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    gap: 10,
  },
  statutoryHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.06)',
  },
  statutoryTitle: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  statutoryIcarPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(56, 189, 248, 0.1)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  statutoryIcarText: {
    fontSize: 8.5,
    fontFamily: FONT.extraBold,
    color: '#38bdf8',
  },
  statutoryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  statutoryLabel: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: '#cbd5e1',
  },
  mandatoryPill: {
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 3,
  },
  mandatoryPillText: {
    fontSize: 8.5,
    fontFamily: FONT.bold,
    color: '#fbbf24',
  },
  govtTaxPill: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 3,
  },
  govtTaxPillText: {
    fontSize: 8.5,
    fontFamily: FONT.bold,
    color: '#34d399',
  },
  statutorySub: {
    fontSize: 10,
    fontFamily: FONT.medium,
    color: '#64748b',
    marginTop: 2,
  },
  statutoryVal: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  statutoryDivider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  statutoryTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statutoryTotalLabel: {
    fontSize: 13,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
  statutoryTotalSub: {
    fontSize: 10,
    fontFamily: FONT.medium,
    color: '#64748b',
  },
  statutoryTotalVal: {
    fontSize: 17,
    fontFamily: FONT.extraBold,
    color: '#00ff87',
  },
  statutoryFooterStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.05)',
  },
  statutoryFooterText: {
    fontSize: 8.5,
    fontFamily: FONT.semiBold,
    color: '#64748b',
    letterSpacing: 0.3,
  },

  // UPI Gateway Checkout
  backBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
  },
  backBtnText: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#00ff87',
  },
  trustStripBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    borderRadius: RADIUS.md,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.25)',
  },
  trustStripTitle: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#34d399',
  },
  trustStripSub: {
    fontSize: 10,
    fontFamily: FONT.medium,
    color: '#64748b',
  },
  checkoutSummaryCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: RADIUS.md,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  checkoutSummaryLabel: {
    fontSize: 12,
    fontFamily: FONT.medium,
    color: '#94a3b8',
  },
  checkoutSummaryAmount: {
    fontSize: 18,
    fontFamily: FONT.extraBold,
    color: '#00ff87',
  },
  checkoutSummarySub: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#64748b',
    marginTop: 4,
  },
  qrCodeContainer: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: RADIUS.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    gap: 8,
  },
  qrHeaderTitle: {
    fontSize: 13,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  qrHeaderSub: {
    fontSize: 10.5,
    fontFamily: FONT.medium,
    color: '#64748b',
    textAlign: 'center',
  },
  qrImageWrapper: {
    backgroundColor: '#ffffff',
    padding: 8,
    borderRadius: RADIUS.md,
    marginVertical: 4,
  },
  qrImage: {
    width: 170,
    height: 170,
  },
  vpaPillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#050a12',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    gap: 6,
  },
  vpaLabel: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#64748b',
  },
  vpaValue: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
    color: '#38bdf8',
  },
  copyVpaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#16a34a',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  copyVpaBtnText: {
    fontSize: 10,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  openUpiAppBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0284c7',
    paddingVertical: 10,
    borderRadius: RADIUS.md,
  },
  openUpiAppBtnText: {
    fontSize: 13,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  utrStepBox: {
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: RADIUS.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    gap: 8,
  },
  stepNumberBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#00ff87',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumberText: {
    fontSize: 11,
    fontFamily: FONT.extraBold,
    color: '#090e17',
  },
  utrStepTitle: {
    fontSize: 12.5,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  utrStepDesc: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    lineHeight: 15,
  },
  utrInput: {
    backgroundColor: '#050a12',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: RADIUS.md,
    padding: 10,
    color: '#ffffff',
    fontSize: 14,
    fontFamily: FONT.bold,
    letterSpacing: 1.5,
    textAlign: 'center',
  },
  submitUtrBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#00ff87',
    paddingVertical: 11,
    borderRadius: RADIUS.md,
    marginTop: 4,
  },

  // Footer Actions
  cropTargetHeaderBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(0, 255, 135, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.2)',
    borderRadius: RADIUS.lg,
    padding: 12,
    marginBottom: 4,
  },
  cropTargetIconBox: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(0, 255, 135, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cropTargetTitle: {
    fontSize: 14.5,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
  cropVarietyBadge: {
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  cropVarietyText: {
    fontSize: 10,
    fontFamily: FONT.bold,
    color: '#38bdf8',
  },
  cropTargetSub: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    marginTop: 2,
  },
  hiredDoctorCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: RADIUS.xl,
    padding: 14,
    borderWidth: 1.5,
    borderColor: 'rgba(0, 255, 135, 0.35)',
    gap: 12,
  },
  hiredDoctorBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  hiredDoctorTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(0, 255, 135, 0.12)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  hiredDoctorTagText: {
    fontSize: 9.5,
    fontFamily: FONT.extraBold,
    color: '#00ff87',
    letterSpacing: 0.4,
  },
  freeSlotBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  freeSlotBadgeText: {
    fontSize: 10,
    fontFamily: FONT.bold,
    color: '#34d399',
  },
  continueHiredBtn: {
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    marginTop: 2,
  },
  continueHiredBtnGrad: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    paddingHorizontal: 16,
    gap: 8,
  },
  continueHiredBtnText: {
    fontSize: 13,
    fontFamily: FONT.extraBold,
    color: '#090e17',
  },
  switchDoctorOptionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 6,
  },
  switchDoctorOptionText: {
    fontSize: 11.5,
    fontFamily: FONT.semiBold,
    color: '#38bdf8',
    textDecorationLine: 'underline',
  },
  backToHiredBannerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(0, 255, 135, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.25)',
    borderRadius: RADIUS.md,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 4,
  },
  backToHiredBannerText: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
    color: '#00ff87',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
    backgroundColor: '#070b13',
  },
  cancelBtn: {
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  cancelBtnText: {
    fontSize: 12.5,
    fontFamily: FONT.bold,
    color: '#94a3b8',
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#00ff87',
    paddingVertical: 9,
    paddingHorizontal: 18,
    borderRadius: RADIUS.md,
  },
  submitBtnDisabled: {
    opacity: 0.5,
  },
  submitBtnText: {
    fontSize: 12.5,
    fontFamily: FONT.bold,
    color: '#090e17',
  },
});
