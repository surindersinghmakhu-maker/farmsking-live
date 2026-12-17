import { apiClient } from './client';
import type { FarmerPlanType } from './farmerPlans.api';

export type FarmerPlanPaymentStatus = 'PENDING' | 'SUBMITTED' | 'CONFIRMED' | 'REJECTED';

export interface FarmerPlanPaymentRequest {
  id: string;
  farmerId: string;
  targetPlan: FarmerPlanType;
  amount: string;
  daysGranted: number;
  status: FarmerPlanPaymentStatus;
  utr: string | null;
  requestedAt: string;
  submittedAt: string | null;
  confirmedAt: string | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
  farmer: { id: string; name: string; mobile: string; kingId: string | null };
}

export interface InitiateFarmerPlanPaymentResponse extends FarmerPlanPaymentRequest {
  paymentLink?: string | null;
  phonepeRedirectUrl?: string | null;
  cashfreeSessionId?: string | null;
  cashfreePaymentLink?: string | null;
  cashfreeSubscriptionLink?: string | null;
  cashfreeSubscriptionId?: string | null;
  razorpayOrderId?: string | null;
  razorpaySubscriptionId?: string | null;
  razorpayShortUrl?: string | null;
  razorpayKeyId?: string | null;
  activeGateway?: string;
  isAutoDebit?: boolean;
  upiLink?: string;
  payeeVpa?: string;
  payeeName?: string;
  confirmed?: boolean;
  activated?: boolean;
  paidViaPoints?: number;
  message?: string;
}

export interface CropCareUpgradeQuote {
  isUpgrade: boolean;
  currentTier: number;
  currentCropsLimit: number;
  currentTierFee: number;
  daysRemaining: number;
  targetTier: number;
  targetCropsLimit: number;
  targetTierFee: number;
  unusedCredit: number;
  netAdvisorFee: number;
  platformFee: number;
  gstTax: number;
  totalPayable: number;
  billingPeriodDays: number;
}

export async function getCropCareUpgradeQuote(
  doctorId: string,
  monthlyPlanTier = 1,
  billingPeriodDays = 30,
): Promise<CropCareUpgradeQuote> {
  const { data } = await apiClient.get<CropCareUpgradeQuote>('/farmer-plan-payments/crop-care-upgrade-quote', {
    params: { doctorId, monthlyPlanTier, billingPeriodDays },
  });
  return data;
}

export async function initiateFarmerPlanPayment(
  targetPlan: FarmerPlanType,
  billingPeriodDays?: number,
  farmerId?: string,
  selectedDoctorId?: string,
  selectedAdvisorId?: string,
  doctorKingId?: string,
  advisorKingId?: string,
  isAutoDebit?: boolean,
  preferredGateway?: 'CASHFREE' | 'RAZORPAY' | 'PHONEPE' | 'UPI_DIRECT',
  useWalletPoints?: boolean,
  pointsToDeduct?: number,
  customAmount?: number,
  cropCycleId?: string,
  hiringModel?: string,
  monthlyPlanTier?: number,
  isUpgrade?: boolean,
): Promise<InitiateFarmerPlanPaymentResponse> {
  const { data } = await apiClient.post<InitiateFarmerPlanPaymentResponse>(
    '/farmer-plan-payments',
    {
      targetPlan,
      billingPeriodDays,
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
    },
    { params: farmerId ? { farmerId } : {} },
  );
  return data;
}

export async function listMineFarmerPlanPayments(): Promise<FarmerPlanPaymentRequest[]> {
  const { data } = await apiClient.get<FarmerPlanPaymentRequest[]>('/farmer-plan-payments/mine');
  return data;
}

export async function listPendingFarmerPlanPayments(): Promise<FarmerPlanPaymentRequest[]> {
  const { data } = await apiClient.get<FarmerPlanPaymentRequest[]>('/farmer-plan-payments/pending');
  return data;
}

export async function submitFarmerPlanPayment(id: string, utr?: string, screenshotUrl?: string): Promise<FarmerPlanPaymentRequest> {
  const { data } = await apiClient.post<FarmerPlanPaymentRequest>(`/farmer-plan-payments/${id}/submit`, { utr, screenshotUrl });
  return data;
}

export async function confirmFarmerPlanPayment(id: string): Promise<{ request: FarmerPlanPaymentRequest; newEndDate: string }> {
  const { data } = await apiClient.post(`/farmer-plan-payments/${id}/confirm`);
  return data;
}

export async function rejectFarmerPlanPayment(id: string, reason?: string): Promise<FarmerPlanPaymentRequest> {
  const { data } = await apiClient.post<FarmerPlanPaymentRequest>(`/farmer-plan-payments/${id}/reject`, { reason });
  return data;
}

export async function verifyFarmerPlanPayment(id: string): Promise<{
  verified: boolean;
  status: FarmerPlanPaymentStatus;
  request: FarmerPlanPaymentRequest;
}> {
  const { data } = await apiClient.post(`/farmer-plan-payments/${id}/verify`);
  return data;
}
