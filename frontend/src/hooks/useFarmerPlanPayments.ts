import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as api from '../api/farmerPlanPayments.api';
import type { FarmerPlanType } from '../api/farmerPlans.api';

export function useMineFarmerPlanPayments() {
  return useQuery({ queryKey: ['farmer-plan-payments', 'mine'], queryFn: api.listMineFarmerPlanPayments });
}

export function usePendingFarmerPlanPayments() {
  return useQuery({ queryKey: ['farmer-plan-payments', 'pending'], queryFn: api.listPendingFarmerPlanPayments });
}

export function useCropCareUpgradeQuote(
  doctorId?: string,
  monthlyPlanTier = 1,
  billingPeriodDays = 30,
  enabled = false,
) {
  return useQuery({
    queryKey: ['farmer-plan-payments', 'crop-care-upgrade-quote', doctorId, monthlyPlanTier, billingPeriodDays],
    queryFn: () => api.getCropCareUpgradeQuote(doctorId!, monthlyPlanTier, billingPeriodDays),
    enabled: Boolean(enabled && doctorId),
  });
}

export function useInitiateFarmerPlanPayment() {
  return useMutation({
    mutationFn: ({
      targetPlan,
      billingPeriodDays,
      farmerId,
      selectedDoctorId,
      selectedAdvisorId,
      doctorKingId,
      advisorKingId,
      isAutoDebit,
      preferredGateway,
      useWalletPoints,
      pointsToDeduct,
      customAmount,
      cropCycleId,
      hiringModel,
      monthlyPlanTier,
      isUpgrade,
    }: {
      targetPlan: FarmerPlanType;
      billingPeriodDays?: number;
      farmerId?: string;
      selectedDoctorId?: string;
      selectedAdvisorId?: string;
      doctorKingId?: string;
      advisorKingId?: string;
      isAutoDebit?: boolean;
      preferredGateway?: 'CASHFREE' | 'RAZORPAY' | 'PHONEPE' | 'UPI_DIRECT';
      useWalletPoints?: boolean;
      pointsToDeduct?: number;
      customAmount?: number;
      cropCycleId?: string;
      hiringModel?: string;
      monthlyPlanTier?: number;
      isUpgrade?: boolean;
    }) =>
      api.initiateFarmerPlanPayment(
        targetPlan,
        billingPeriodDays,
        farmerId,
        selectedDoctorId,
        selectedAdvisorId,
        doctorKingId,
        advisorKingId,
        isAutoDebit,
        preferredGateway,
        useWalletPoints,
        pointsToDeduct,
        customAmount,
        cropCycleId,
        hiringModel,
        monthlyPlanTier,
        isUpgrade,
      ),
  });
}

export function useSubmitFarmerPlanPayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, utr, screenshotUrl }: { id: string; utr?: string; screenshotUrl?: string }) =>
      api.submitFarmerPlanPayment(id, utr, screenshotUrl),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['farmer-plan-payments'] }),
  });
}

export function useConfirmFarmerPlanPayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.confirmFarmerPlanPayment(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['farmer-plan-payments'] });
      queryClient.invalidateQueries({ queryKey: ['farmerPlan'] });
      queryClient.invalidateQueries({ queryKey: ['subscriptions'] });
      queryClient.invalidateQueries({ queryKey: ['advisor-assignments'] });
      queryClient.invalidateQueries({ queryKey: ['wallet'] });
    },
  });
}

export function useRejectFarmerPlanPayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) => api.rejectFarmerPlanPayment(id, reason),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['farmer-plan-payments'] }),
  });
}
