import { apiClient } from './client';

export type FarmerPlanType = 'FREE' | 'PRO' | 'SMART' | 'SUPER' | 'VIP' | 'BASIC' | 'SILVER' | 'GOLD' | 'PLATINUM' | 'DIAMOND' | 'ROYAL';

export interface MyFarmerPlanResponse {
  farmerId: string;
  plan: FarmerPlanType;
  startDate: string | null;
  endDate: string | null;
  isExpired: boolean;
  inGrace: boolean;
  expiringSoon: boolean;
  daysUntilExpiry: number | null;
  hasUsedTrial?: boolean;
  limits: {
    maxTotalCrops: number | null;
    maxActiveCrops: number | null;
    maxAdvisorCrops: number | null;
    fullCompletedCropDetails: boolean;
    advisorIncluded: boolean;
  };
}

export interface FarmerPlanCouponPreview {
  code: string;
  plan: FarmerPlanType;
  /** The plan the farmer will actually be on after redemption â€” same as `plan` unless they already
   * have a higher tier active, in which case the current (higher) tier is kept and the coupon's days
   * are just added on top of it instead of downgrading them. */
  resultPlan: FarmerPlanType;
  daysGranted: number;
  currentPlan: FarmerPlanType;
  newEndDate: string;
  extendsExisting: boolean;
  includesAdvisor: boolean;
  price?: number;
  doctor?: { name: string; specialization: string; kingId?: string } | null;
  advisor?: { name: string; specialization: string; kingId?: string } | null;
  features?: string[];
}

export interface FarmerPlanCouponRedeemResult {
  plan: { plan: FarmerPlanType; endDate: string | null };
  daysGranted: number;
  newEndDate: string;
  extended: boolean;
  advisorHired: boolean;
  /** True if this coupon's tier was lower than the farmer's already-active plan â€” their current (higher) plan was kept and only extended by the coupon's days. */
  keptHigherPlan: boolean;
}

export interface FarmerPlanCoupon {
  id: string;
  code: string;
  category?: 'FARMER_PLAN' | 'ADVISOR_PLAN' | 'DOCTOR_CONSULTATION';
  plan: FarmerPlanType;
  daysGranted: number;
  assignedFarmerId: string | null;
  assignedFarmer?: { id: string; name: string; mobile: string; kingId?: string } | null;
  assignedAdvisorId: string | null;
  assignedAdvisor?: { id: string; name: string; mobile: string; kingId?: string; specialization?: string } | null;
  assignedBusinessPartnerId: string | null;
  assignedBusinessPartner?: { id: string; name: string; mobile: string } | null;
  doctorKingId?: string | null;
  advisorKingId?: string | null;
  isUsed: boolean;
  usedAt: string | null;
  usedByFarmerId?: string | null;
  usedByFarmer?: { id: string; name: string; mobile: string; kingId?: string } | null;
  expiresAt: string | null;
  generationCostAmount: string | null;
  payoutAmount?: string | null;
  payoutRecipientId?: string | null;
  createdAt: string;
  createdById: string;
  createdByRole?: string | null;
  createdBy?: { id: string; name: string; specialization?: string; kingId?: string } | null;
}

export interface CouponFinancialSummary {
  directAdminIncome: number;
  partnerDebitsCollected: number;
  advisorPlatformFeesCollected: number;
  totalCouponIncome: number;
  totalCouponsCount: number;
  usedCouponsCount: number;
  unusedCouponsCount: number;
}

export async function getCouponFinancialSummary(): Promise<CouponFinancialSummary> {
  const { data } = await apiClient.get<CouponFinancialSummary>('/farmer-plans/financial-summary');
  return data;
}


export interface CreateFarmerPlanCouponPayload {
  plan: FarmerPlanType;
  daysGranted: number;
  quantity?: number;
  assignedFarmerId?: string;
  assignedAdvisorId?: string;
  assignedBusinessPartnerId?: string;
  expiresAt?: string;
}

export interface FarmerPlanPricing {
  id: string;
  plan: FarmerPlanType;
  mrp?: string | null;
  price: string;
  billingPeriodDays: number;
  isOffer?: boolean;
  offerName?: string | null;
  offerPrice?: string | null;
  offerValidTill?: string | null;
  partnerShareType: 'PERCENTAGE' | 'FIXED';
  partnerShareValue: string;
  advisorShareValue: string | null;
  adminShareValue: string | null;
  partnerGenerationCostPercent: string | null;
  advisorGenerationCostPercent: string | null;
  maxTotalCrops?: number | null;
  maxActiveCrops?: number | null;
  advisorIncluded?: boolean;
  chatEnabled?: boolean;
  weatherEnabled?: boolean;
  gardenAdvisorIncluded?: boolean;
  isActive?: boolean;
  updatedAt: string;
}

export interface UpdateFarmerPlanPricingPayload {
  mrp?: number;
  price?: number;
  billingPeriodDays?: number;
  isOffer?: boolean;
  offerName?: string;
  offerPrice?: number;
  offerValidTill?: string;
  partnerShareType?: 'PERCENTAGE' | 'FIXED';
  partnerShareValue?: number;
  advisorShareValue?: number;
  adminShareValue?: number;
  partnerGenerationCostPercent?: number;
  advisorGenerationCostPercent?: number;
  maxTotalCrops?: number;
  maxActiveCrops?: number;
  advisorIncluded?: boolean;
  chatEnabled?: boolean;
  weatherEnabled?: boolean;
  gardenAdvisorIncluded?: boolean;
  isActive?: boolean;
}

export async function getMyFarmerPlan(): Promise<MyFarmerPlanResponse> {
  const { data } = await apiClient.get<MyFarmerPlanResponse>('/farmer-plans/my-plan');
  return data;
}

export async function previewFarmerPlanCoupon(code: string, farmerId?: string): Promise<FarmerPlanCouponPreview> {
  const { data } = await apiClient.get<FarmerPlanCouponPreview>(`/farmer-plans/coupon/${code}/preview`, {
    params: farmerId ? { farmerId } : {},
  });
  return data;
}

export async function redeemFarmerPlanCoupon(code: string, farmerId?: string, advisorId?: string): Promise<FarmerPlanCouponRedeemResult> {
  const { data } = await apiClient.post<FarmerPlanCouponRedeemResult>('/farmer-plans/redeem', { code, farmerId, advisorId });
  return data;
}

export async function createFarmerPlanCoupon(payload: CreateFarmerPlanCouponPayload): Promise<FarmerPlanCoupon[]> {
  const { data } = await apiClient.post<FarmerPlanCoupon[]>('/farmer-plans/coupons', payload);
  return data;
}

export async function listAllFarmerPlanCoupons(): Promise<FarmerPlanCoupon[]> {
  const { data } = await apiClient.get<FarmerPlanCoupon[]>('/farmer-plans/coupons');
  return data;
}

/** Super Admin: deactivate an unused coupon so it can no longer be redeemed â€” never deleted, stays in history. */
export async function deactivateFarmerPlanCoupon(id: string): Promise<FarmerPlanCoupon> {
  const { data } = await apiClient.patch<FarmerPlanCoupon>(`/farmer-plans/coupons/${id}/deactivate`);
  return data;
}

export async function listMineFarmerPlanCoupons(): Promise<FarmerPlanCoupon[]> {
  const { data } = await apiClient.get<FarmerPlanCoupon[]>('/farmer-plans/coupons/mine');
  return data;
}

export interface GenerateAdvisorCouponPayload {
  category?: 'FARMER_PLAN' | 'ADVISOR_PLAN' | 'DOCTOR_CONSULTATION';
  plan: FarmerPlanType;
  daysGranted: number;
  quantity?: number;
  targetType?: 'SELF' | 'ADVISOR';
  advisorKingId?: string;
  doctorFeeAmount?: number;
  includeMembership?: boolean;
  includedMembershipPlan?: FarmerPlanType;
  includedMembershipDays?: number;
  assignedFarmerId?: string;
  assignedBusinessPartnerId?: string;
}

/** Advisor self-service: generates their own plan coupon â€” the Super-Admin-configured generation cost is debited from their wallet. */
export async function generateOwnFarmerPlanCoupon(payload: GenerateAdvisorCouponPayload): Promise<FarmerPlanCoupon | FarmerPlanCoupon[]> {
  const { data } = await apiClient.post<FarmerPlanCoupon | FarmerPlanCoupon[]>('/farmer-plans/coupons/generate', payload);
  return data;
}

export interface GrantFarmerPlanDaysResult {
  plan: { plan: FarmerPlanType; endDate: string | null };
  daysAdded: number;
  newEndDate: string;
  advisorHired: boolean;
}

export interface GrantFarmerPlanDaysPayload {
  farmerId: string;
  daysGranted: number;
  plan?: FarmerPlanType;
  advisorId?: string;
}

export async function grantFarmerPlanDays(payload: GrantFarmerPlanDaysPayload): Promise<GrantFarmerPlanDaysResult> {
  const { data } = await apiClient.post<GrantFarmerPlanDaysResult>('/farmer-plans/grant-days', payload);
  return data;
}

export async function applyCouponToFarmerDirectly(code: string, farmerId: string): Promise<FarmerPlanCouponRedeemResult> {
  const { data } = await apiClient.post<FarmerPlanCouponRedeemResult>('/farmer-plans/apply-direct', { code, farmerId });
  return data;
}

export async function listMinePartnerFarmerPlanCoupons(): Promise<FarmerPlanCoupon[]> {
  const { data } = await apiClient.get<FarmerPlanCoupon[]>('/farmer-plans/coupons/mine-partner');
  return data;
}

export async function getFarmerPlanPricing(): Promise<FarmerPlanPricing[]> {
  const { data } = await apiClient.get<FarmerPlanPricing[]>('/farmer-plans/pricing');
  return data;
}

export async function updateFarmerPlanPricing(plan: string, payload: UpdateFarmerPlanPricingPayload): Promise<FarmerPlanPricing> {
  const { data } = await apiClient.patch<FarmerPlanPricing>(`/farmer-plans/pricing/${plan}`, payload);
  return data;
}

export async function deleteFarmerPlanPricing(id: string) {
  const { data } = await apiClient.delete<{ success: boolean }>(`/farmer-plans/pricing/item/${id}`);
  return data;
}

/** Farmer on STANDARD/PREMIUM: pick a specific Farm Advisor instead of the auto-assigned one. */
export async function chooseAdvisor(advisorId: string) {
  const { data } = await apiClient.post('/farmer-plans/choose-advisor', { advisorId });
  return data;
}

export interface AdminDocItem {
  key: string;
  title: string;
  fileName: string;
  description: string;
}

export async function getAdminDocsList(): Promise<AdminDocItem[]> {
  const { data } = await apiClient.get<AdminDocItem[]>('/farmer-plans/admin/docs/list');
  return data;
}

export async function downloadAdminDocContent(docKey: string, lang: string = 'pa'): Promise<{ title: string; fileName: string; content: string; htmlPdfContent?: string }> {
  const { data } = await apiClient.get<{ title: string; fileName: string; content: string; htmlPdfContent?: string }>(`/farmer-plans/admin/docs/${docKey}/download`, { params: { lang } });
  return data;
}

export interface FarmerPlanHistoryRecord {
  id: string;
  farmerId: string;
  plan: FarmerPlanType;
  status: 'ACTIVE' | 'SLEEP' | 'EXPIRED' | 'REVOKED';
  daysGranted: number;
  remainingDays: number | null;
  startDate: string;
  endDate: string | null;
  sleptAt: string | null;
  resumedAt: string | null;
  notes: string | null;
  coupon?: { code: string; category?: string } | null;
  createdAt: string;
}

export interface FarmerPlanHistoryResponse {
  currentPlan: { plan: FarmerPlanType; endDate: string | null } | null;
  activeRecord?: FarmerPlanHistoryRecord | null;
  sleepRecords: FarmerPlanHistoryRecord[];
  pastRecords: FarmerPlanHistoryRecord[];
  allHistory: FarmerPlanHistoryRecord[];
}

export async function getFarmerPlanHistory(farmerId?: string): Promise<FarmerPlanHistoryResponse> {
  const { data } = await apiClient.get<FarmerPlanHistoryResponse>('/farmer-plans/history', { params: { farmerId } });
  return data;
}

export async function activateTrial(): Promise<{ message: string; plan: string; endDate: string }> {
  const { data } = await apiClient.post<{ message: string; plan: string; endDate: string }>('/farmer-plans/activate-trial');
  return data;
}


export const PLAN_DISPLAY_MAP: Record<string, { title: string; badge: string; icon: string; color: string; desc: string }> = {
  FREE: {
    title: 'Free Pass',
    badge: 'ðŸŸ¢ Free Pass',
    icon: 'ticket-outline',
    color: '#10b981',
    desc: 'à¨®à©à¨«à¨¼à¨¤ à¨à¨‚à¨Ÿà¨°à©€ (à¨®à©°à¨¡à©€ à¨°à©‡à¨Ÿ, à¨¬à©à¨¨à¨¿à¨†à¨¦à©€ à¨®à©Œà¨¸à¨® à¨œà¨¾à¨£à¨•à¨¾à¨°à©€, 30 à¨«à©à¨°à©€ à¨¬à¨¿à¨² à¨¡à¨¾à¨Šà¨¨à¨²à©‹à¨¡/à¨¸à¨¼à©‡à¨…à¨°)',
  },
  PRO: {
    title: 'Farmer Basic',
    badge: 'ðŸ“ Farmer Basic',
    icon: 'card-outline',
    color: '#0284c7',
    desc: 'à¨«à¨¸à¨² à¨¡à¨¿à¨œà©€à¨Ÿà¨² à¨–à¨¾à¨¤à¨¾ (à¨¸à¨¾à¨°à©€à¨†à¨‚ à¨«à¨¸à¨²à¨¾à¨‚ à¨¦à©€ à¨²à¨¿à¨¸à¨Ÿ, à¨à¨•à¨Ÿà¨¿à¨µ à¨²à¨¿à¨®à¨Ÿ max 5 à¨«à¨¸à¨²à¨¾à¨‚)',
  },
  BASIC: {
    title: 'Farmer Basic',
    badge: 'ðŸ“ Farmer Basic',
    icon: 'card-outline',
    color: '#0284c7',
    desc: 'à¨«à¨¸à¨² à¨¡à¨¿à¨œà©€à¨Ÿà¨² à¨–à¨¾à¨¤à¨¾ (à¨¸à¨¾à¨°à©€à¨†à¨‚ à¨«à¨¸à¨²à¨¾à¨‚ à¨¦à©€ à¨²à¨¿à¨¸à¨Ÿ, à¨à¨•à¨Ÿà¨¿à¨µ à¨²à¨¿à¨®à¨Ÿ max 5 à¨«à¨¸à¨²à¨¾à¨‚)',
  },
  SMART: {
    title: 'Farmer Pro',
    badge: 'ðŸ‘· Farmer Pro',
    icon: 'briefcase-outline',
    color: '#d97706',
    desc: 'à¨«à¨¸à¨² + à¨²à©‡à¨¬à¨° à¨®à©ˆà¨¨à©‡à¨œà¨®à©ˆà¨‚à¨Ÿ (à¨¸à¨¾à¨°à©€à¨†à¨‚ à¨…à¨¨à¨²à¨¿à¨®à¨Ÿà¨¿à¨¡ à¨«à¨¸à¨²à¨¾à¨‚ + à¨²à©‡à¨¬à¨° à¨¹à¨¿à¨¸à¨¾à¨¬ à¨¤à©‡ à¨²à©Œà¨—à¨‡à¨¨)',
  },
  SILVER: {
    title: 'Farmer Pro',
    badge: 'ðŸ‘· Farmer Pro',
    icon: 'briefcase-outline',
    color: '#d97706',
    desc: 'à¨«à¨¸à¨² + à¨²à©‡à¨¬à¨° à¨®à©ˆà¨¨à©‡à¨œà¨®à©ˆà¨‚à¨Ÿ (à¨¸à¨¾à¨°à©€à¨†à¨‚ à¨…à¨¨à¨²à¨¿à¨®à¨Ÿà¨¿à¨¡ à¨«à¨¸à¨²à¨¾à¨‚ + à¨²à©‡à¨¬à¨° à¨¹à¨¿à¨¸à¨¾à¨¬ à¨¤à©‡ à¨²à©Œà¨—à¨‡à¨¨)',
  },
  SUPER: {
    title: 'Farmer VIP',
    badge: 'ðŸ‘‘ Farmer VIP',
    icon: 'ribbon-outline',
    color: '#6d28d9',
    desc: 'à¨¸à©à¨ªà¨° à¨«à¨¾à¨°à¨®à¨° à¨à¨¸à¨Ÿà©‡à¨Ÿ (à¨¸à¨¾à¨°à©€à¨†à¨‚ à¨«à¨¸à¨²à¨¾à¨‚ + à¨²à©‡à¨¬à¨° à¨¹à¨¿à¨¸à¨¾à¨¬ + à¨†à¨ªà¨£à©‡ à¨¨à¨¾à¨² 5 à¨Ÿà©€à¨® à¨®à©ˆà¨‚à¨¬à¨° à¨à¨•à¨¸à©ˆà¨¸)',
  },
  VIP: {
    title: 'Farmer VIP',
    badge: 'ðŸ‘‘ Farmer VIP',
    icon: 'ribbon-outline',
    color: '#6d28d9',
    desc: 'à¨¸à©à¨ªà¨° à¨«à¨¾à¨°à¨®à¨° à¨à¨¸à¨Ÿà©‡à¨Ÿ (à¨¸à¨¾à¨°à©€à¨†à¨‚ à¨«à¨¸à¨²à¨¾à¨‚ + à¨²à©‡à¨¬à¨° à¨¹à¨¿à¨¸à¨¾à¨¬ + à¨†à¨ªà¨£à©‡ à¨¨à¨¾à¨² 5 à¨Ÿà©€à¨® à¨®à©ˆà¨‚à¨¬à¨° à¨à¨•à¨¸à©ˆà¨¸)',
  },
  ROYAL: {
    title: 'Farmer VIP',
    badge: 'ðŸ‘‘ Farmer VIP',
    icon: 'ribbon-outline',
    color: '#6d28d9',
    desc: 'à¨¸à©à¨ªà¨° à¨«à¨¾à¨°à¨®à¨° à¨à¨¸à¨Ÿà©‡à¨Ÿ (à¨¸à¨¾à¨°à©€à¨†à¨‚ à¨«à¨¸à¨²à¨¾à¨‚ + à¨²à©‡à¨¬à¨° à¨¹à¨¿à¨¸à¨¾à¨¬ + à¨†à¨ªà¨£à©‡ à¨¨à¨¾à¨² 5 à¨Ÿà©€à¨® à¨®à©ˆà¨‚à¨¬à¨° à¨à¨•à¨¸à©ˆà¨¸)',
  },
};

export type CardFeatureKey =
  | 'OTHER_STATES_MANDI_RATES'
  | 'PDF_DOWNLOAD'
  | 'WHATSAPP_SHARE'
  | 'UNLIMITED_ACTIVE_CROPS'
  | 'PHOTO_UPLOAD'
  | 'LABOUR_MANAGEMENT'
  | 'TEAM_SUPERVISORS';

export function checkCardPermission(
  plan: string | undefined | null,
  feature: CardFeatureKey,
  options?: { billCount?: number }
): { allowed: boolean; requiredCard: 'Farmer Basic' | 'Farmer Pro' | 'Farmer VIP'; message: string } {
  const currentPlan = (plan || 'FREE').toUpperCase();
  const isPaid = currentPlan !== 'FREE';
  const isBossOrHigher = ['SMART', 'SILVER', 'SUPER', 'VIP', 'ROYAL', 'GOLD', 'PLATINUM', 'DIAMOND'].includes(currentPlan);
  const isKingOrHigher = ['SUPER', 'VIP', 'ROYAL', 'PLATINUM', 'DIAMOND'].includes(currentPlan);

  switch (feature) {
    case 'OTHER_STATES_MANDI_RATES':
      if (!isPaid) {
        return {
          allowed: false,
          requiredCard: 'Farmer Basic',
          message: 'à¨¦à©‚à¨œà©‡ à¨°à¨¾à¨œà¨¾à¨‚ (à¨¹à¨°à¨¿à¨†à¨£à¨¾, à¨°à¨¾à¨œà¨¸à¨¥à¨¾à¨¨, MP, à¨¦à¨¿à©±à¨²à©€) à¨¦à©‡ à¨®à©°à¨¡à©€ à¨°à©‡à¨Ÿ à¨µà©‡à¨–à¨£ à¨²à¨ˆ Farmer Basic à¨…à¨¨à¨²à©Œà¨• à¨•à¨°à©‹!',
        };
      }
      return { allowed: true, requiredCard: 'Farmer Basic', message: '' };

    case 'PDF_DOWNLOAD':
    case 'WHATSAPP_SHARE':
      if (!isPaid) {
        const count = options?.billCount ?? 0;
        if (count <= 30) {
          return { allowed: true, requiredCard: 'Farmer Basic', message: '' };
        }
        return {
          allowed: false,
          requiredCard: 'Farmer Basic',
          message: 'Free Pass à¨µà¨¿à©±à¨š 30 à¨¬à¨¿à¨²à¨¾à¨‚ à¨¤à©±à¨• à¨¹à©€ à¨«à©à¨°à©€ à¨¡à¨¾à¨Šà¨¨à¨²à©‹à¨¡/à¨¸à¨¼à©‡à¨…à¨° à¨®à¨¿à¨²à¨¦à¨¾ à¨¹à©ˆà¥¤ à¨…à¨¨à¨²à¨¿à¨®à¨Ÿà¨¿à¨¡ à¨¬à¨¿à¨²à¨¾à¨‚ à¨²à¨ˆ Farmer Basic à¨…à¨¨à¨²à©Œà¨• à¨•à¨°à©‹!',
        };
      }
      return { allowed: true, requiredCard: 'Farmer Basic', message: '' };

    case 'UNLIMITED_ACTIVE_CROPS':
      if (!isBossOrHigher) {
        return {
          allowed: false,
          requiredCard: 'Farmer Pro',
          message: 'à¨®à©ˆà¨•à¨¸à©€à¨®à¨® 5 à¨«à¨¸à¨²à¨¾à¨‚ (Farmer Basic) à¨¤à©‹à¨‚ à¨µà©±à¨§ à¨…à¨¨à¨²à¨¿à¨®à¨Ÿà¨¿à¨¡ à¨«à¨¸à¨²à¨¾à¨‚ à¨œà©‹à©œà¨¨ à¨²à¨ˆ Farmer Pro à¨…à¨ªà¨—à©à¨°à©‡à¨¡ à¨•à¨°à©‹!',
        };
      }
      return { allowed: true, requiredCard: 'Farmer Pro', message: '' };

    case 'PHOTO_UPLOAD':
      if (!isBossOrHigher) {
        return {
          allowed: false,
          requiredCard: 'Farmer Pro',
          message: 'à¨«à©‹à¨Ÿà©‹ à¨…à¨ªà¨²à©‹à¨¡ (à¨¬à©€à¨®à¨¾à¨° à¨«à¨¸à¨², à¨¬à¨¿à¨² à¨¸à¨•à©ˆà¨¨) à¨…à¨¤à©‡ AI à¨œà¨¾à¨‚à¨š à¨²à¨ˆ Farmer Pro à¨…à¨ªà¨—à©à¨°à©‡à¨¡ à¨•à¨°à©‹!',
        };
      }
      return { allowed: true, requiredCard: 'Farmer Pro', message: '' };

    case 'LABOUR_MANAGEMENT':
      if (!isBossOrHigher) {
        return {
          allowed: false,
          requiredCard: 'Farmer Pro',
          message: 'à¨®à¨œà¨¼à¨¦à©‚à¨°/à¨²à©‡à¨¬à¨° à¨¹à¨¿à¨¸à¨¾à¨¬, à¨¹à¨¾à¨œà¨¼à¨°à©€ à¨…à¨¤à©‡ Labour Login à¨šà¨¾à¨²à©‚ à¨•à¨°à¨¨ à¨²à¨ˆ Farmer Pro à¨…à¨ªà¨—à©à¨°à©‡à¨¡ à¨•à¨°à©‹!',
        };
      }
      return { allowed: true, requiredCard: 'Farmer Pro', message: '' };

    case 'TEAM_SUPERVISORS':
      if (!isKingOrHigher) {
        return {
          allowed: false,
          requiredCard: 'Farmer VIP',
          message: 'à¨†à¨ªà¨£à©‡ à¨¨à¨¾à¨² 5 à¨Ÿà©€à¨® à¨®à©ˆà¨‚à¨¬à¨°/à¨¸à©à¨ªà¨°à¨µà¨¾à¨ˆà¨œà¨¼à¨° à¨œà©‹à©œà¨¨ à¨²à¨ˆ Farmer VIP à¨…à¨ªà¨—à©à¨°à©‡à¨¡ à¨•à¨°à©‹!',
        };
      }
      return { allowed: true, requiredCard: 'Farmer VIP', message: '' };

    default:
      return { allowed: true, requiredCard: 'Farmer Basic', message: '' };
  }
}

export interface FarmerPlanTierConfig {
  key: 'PRO' | 'SMART' | 'SUPER';
  name: string;
  badge: string;
  subtitle: string;
  price: number;
  mrp: number;
  billingPeriodDays: number;
  threeYearDiscountPercent?: number;
  features: {
    bahiKhata: boolean;
    cropLogs: boolean;
    voiceAiMic: boolean;
    weatherEnabled: boolean;
    arhtiyaCalc: boolean;
    labourMgmt: boolean;
    workerLogin: boolean;
    mandiAi: boolean;
    satelliteNDVI: boolean;
    unlimitedCrops: boolean;
    advisorIncluded: boolean;
    storeDiscount: boolean;
  };
  offer: {
    enabled: boolean;
    name: string;
    offerPrice: number;
    validTill: string;
  };
}

export interface FarmerPlanConfigsResponse {
  configs: Record<string, FarmerPlanTierConfig>;
  storeCodEnabled: boolean;
}

export async function getFarmerPlanConfigs(): Promise<FarmerPlanConfigsResponse> {
  const { data } = await apiClient.get<FarmerPlanConfigsResponse>('/farmer-plans/configs');
  return data;
}

export async function updateFarmerPlanConfigs(payload: { configs?: Record<string, any>; storeCodEnabled?: boolean }) {
  const { data } = await apiClient.patch('/farmer-plans/configs', payload);
  return data;
}

export async function cancelFarmerPlanRequest(reason?: string, requestId?: string) {
  const { data } = await apiClient.post('/farmer-plans/cancel-request', { reason, requestId });
  return data;
}

export interface UpgradeQuoteResponse {
  isAllowed: boolean;
  isDowngrade?: boolean;
  isUpgrade?: boolean;
  isSameTierRenewal?: boolean;
  currentPlan: FarmerPlanType;
  targetPlan: FarmerPlanType;
  targetPlanPrice: number;
  unusedCreditAmount: number;
  netPayableAmount: number;
  daysRemaining: number;
  daysGranted: number;
  reason?: string;
  savingsText?: string | null;
  extensionNotice?: string | null;
}

export async function getUpgradeQuote(targetPlan: FarmerPlanType, billingPeriodDays?: number): Promise<UpgradeQuoteResponse> {
  const { data } = await apiClient.get<UpgradeQuoteResponse>('/farmer-plans/upgrade-quote', {
    params: { targetPlan, billingPeriodDays },
  });
  return data;
}





