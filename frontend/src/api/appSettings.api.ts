import { apiClient } from './client';

export interface AppSettings {
  id: string;
  appName: string;
  logoUrl: string | null;
  faviconUrl?: string | null;
  tagline: string | null;
  upiId: string | null;
  upiPayeeName: string | null;
  groupVoiceCallEnabled?: boolean;
  whatsappGroupSyncEnabled?: boolean;
  whatsappAutoAddEnabled?: boolean;
  whatsappAutoRemoveEnabled?: boolean;
  whatsappGroupJid?: string | null;
  referralSignupBonusAmount?: number;
  newUserSignupBonusAmount?: number;
  referralPaidPlanBonusAmount?: number;
  partnerReferralCommissionAmount?: number;
  partnerRefereeSignupBonusAmount?: number;
  partnerReferralPaidPlanBonusAmount?: number;
  referralOfferSchemeEnabled?: boolean;
  referralOfferExpiryDate?: string | null;
  referralOfferSchemeName?: string | null;
  referralOfferReferrerBonus?: number;
  referralOfferNewUserBonus?: number;
  referralOfferPaidPlanBonus?: number;
  partnerOfferSchemeEnabled?: boolean;
  partnerOfferExpiryDate?: string | null;
  partnerOfferSchemeName?: string | null;
  partnerOfferReferrerBonus?: number;
  partnerOfferNewUserBonus?: number;
  partnerOfferPaidPlanBonus?: number;
  appDownloadUrl?: string | null;
  latestAppVersion?: string | null;
  minAppVersion?: string | null;
  forceAppUpdate?: boolean;
  storefrontMaintenanceMode?: boolean;
  agriMaintenanceMode?: boolean;
  gardenMaintenanceMode?: boolean;
  walletMaintenanceMode?: boolean;
  doctorMaintenanceMode?: boolean;
  gardenAdvisorMaintenanceMode?: boolean;
  accountsMaintenanceMode?: boolean;
  freeTrialEnabled?: boolean;
  freeTrialDays?: number;
  freeTrialPlan?: 'PRO' | 'SMART' | 'SUPER';
  advisorCertificationFee?: number;
  advisorCertificationDiscount?: number;
  gardenExpertPlatformFeePercent?: number;
  advisorPlatformFeePercent?: number;
  advisorAdminFeePercent?: number;
  cropCareInstallmentStage1Percent?: number;
  cropCareInstallmentStage2Percent?: number;
  cropCareInstallmentStage3Percent?: number;
  cropCareStage2DueDays?: number;
  cropCareStage3DueDays?: number;
  doctorResponseSlaHours?: number;
  doctorPayoutHoldDays?: number;
  maxInAppCallDurationMinutes?: number;
  techInfraVideoCallFee?: number;
  freePlanMaxCrops?: number;
  farmerPlanExpiryWarningDays?: number;
  farmerPlanGracePeriodDays?: number;
  cropDeletionWindowDays?: number;
  maskPhoneNumbersBetweenUsers?: boolean;
  defaultArhtiyaInterestRateAnnual?: number;
  mandiMarketFeePercent?: number;
  mandiRdfPercent?: number;
  gardenerProCardPrice?: number;
  gardenerVipCardPrice?: number;
  walletWithdrawalEnabled?: boolean;
  allowedWithdrawalRoles?: string[];
  activePaymentGateway?: string;
  ecommerceStoreGateway?: string;
  farmerPlanGateway?: string;
  advisorBookingGateway?: string;
  gardenStoreGateway?: string;
  paymentGateway?: {
    activeGateway: string;
    routing?: {
      farmerPlanGateway: string;
      advisorBookingGateway: string;
      gardenStoreGateway: string;
      ecommerceStoreGateway: string;
    };
    upiId?: string;
    upiPayeeName?: string;
  };
  updatedAt: string;
  updatedById: string | null;
}

export interface UpdateAppSettingsPayload {
  appName?: string;
  logoUrl?: string;
  faviconUrl?: string;
  tagline?: string;
  upiId?: string;
  upiPayeeName?: string;
  adminName?: string;
  adminMobile?: string;
  adminEmail?: string;
  groupVoiceCallEnabled?: boolean;
  whatsappGroupSyncEnabled?: boolean;
  whatsappAutoAddEnabled?: boolean;
  whatsappAutoRemoveEnabled?: boolean;
  whatsappGroupJid?: string;
  referralSignupBonusAmount?: number;
  newUserSignupBonusAmount?: number;
  referralPaidPlanBonusAmount?: number;
  partnerReferralCommissionAmount?: number;
  partnerRefereeSignupBonusAmount?: number;
  partnerReferralPaidPlanBonusAmount?: number;
  referralOfferSchemeEnabled?: boolean;
  referralOfferExpiryDate?: string;
  referralOfferSchemeName?: string;
  referralOfferReferrerBonus?: number;
  referralOfferNewUserBonus?: number;
  referralOfferPaidPlanBonus?: number;
  partnerOfferSchemeEnabled?: boolean;
  partnerOfferExpiryDate?: string;
  partnerOfferSchemeName?: string;
  partnerOfferReferrerBonus?: number;
  partnerOfferNewUserBonus?: number;
  partnerOfferPaidPlanBonus?: number;
  appDownloadUrl?: string;
  latestAppVersion?: string;
  storefrontMaintenanceMode?: boolean;
  agriMaintenanceMode?: boolean;
  gardenMaintenanceMode?: boolean;
  walletMaintenanceMode?: boolean;
  doctorMaintenanceMode?: boolean;
  gardenAdvisorMaintenanceMode?: boolean;
  accountsMaintenanceMode?: boolean;
  freeTrialEnabled?: boolean;
  freeTrialDays?: number;
  freeTrialPlan?: 'PRO' | 'SMART' | 'SUPER';
  advisorCertificationFee?: number;
  advisorCertificationDiscount?: number;
  gardenExpertPlatformFeePercent?: number;
  advisorPlatformFeePercent?: number;
  advisorAdminFeePercent?: number;
  cropCareInstallmentStage1Percent?: number;
  cropCareInstallmentStage2Percent?: number;
  cropCareInstallmentStage3Percent?: number;
  cropCareStage2DueDays?: number;
  cropCareStage3DueDays?: number;
  doctorResponseSlaHours?: number;
  doctorPayoutHoldDays?: number;
  maxInAppCallDurationMinutes?: number;
  techInfraVideoCallFee?: number;
  freePlanMaxCrops?: number;
  farmerPlanExpiryWarningDays?: number;
  farmerPlanGracePeriodDays?: number;
  cropDeletionWindowDays?: number;
  maskPhoneNumbersBetweenUsers?: boolean;
  defaultArhtiyaInterestRateAnnual?: number;
  mandiMarketFeePercent?: number;
  mandiRdfPercent?: number;
  gardenerProCardPrice?: number;
  gardenerVipCardPrice?: number;
  walletWithdrawalEnabled?: boolean;
  allowedWithdrawalRoles?: string[];
}

export async function getAppSettings(): Promise<AppSettings> {
  try {
    const { data } = await apiClient.get<AppSettings>('/app-settings');
    return data;
  } catch (err: any) {
    try {
      const { data } = await apiClient.get<any>('/public-contact/app-settings');
      return data;
    } catch {
      try {
        const { data } = await apiClient.get<any>('/public-contact/master-data');
        return {
          id: 'default',
          appName: data.brandDisplayName || 'FarmsKing',
          logoUrl: data.logoUrl || null,
          faviconUrl: data.faviconUrl || null,
          tagline: data.tagline || null,
          ...data,
        } as any;
      } catch {
        return {
          id: 'default',
          appName: 'FarmsKing',
          logoUrl: '/brand_logo.png',
          faviconUrl: '/favicon.png',
          tagline: 'Farmer Products & Smart Farming Platform',
        } as any;
      }
    }
  }
}

export async function updateAppSettings(payload: UpdateAppSettingsPayload): Promise<AppSettings> {
  const { data } = await apiClient.patch<AppSettings>('/app-settings', payload);
  return data;
}

export interface SupportContact {
  name: string;
  mobile: string;
  email: string | null;
  helplinePhone?: string;
  supportEmail?: string;
  appDownloadUrl?: string | null;
}

export async function getSupportContact(): Promise<SupportContact> {
  try {
    const { data } = await apiClient.get<SupportContact>('/public-contact');
    return {
      ...data,
      helplinePhone: data?.helplinePhone || data?.mobile || '95776-22000',
      supportEmail: data?.supportEmail || data?.email || 'farmskingindia@gmail.com',
      appDownloadUrl: data?.appDownloadUrl || 'https://www.farmsking.in',
    };
  } catch {
    try {
      const { data } = await apiClient.get<SupportContact>('/app-settings/support-contact');
      return {
        ...data,
        helplinePhone: data?.helplinePhone || data?.mobile || '95776-22000',
        supportEmail: data?.supportEmail || data?.email || 'farmskingindia@gmail.com',
        appDownloadUrl: (data as any)?.appDownloadUrl || 'https://www.farmsking.in',
      };
    } catch {
      return {
        name: 'FarmsKing Executive Support Desk',
        mobile: '95776-22000',
        email: 'farmskingindia@gmail.com',
        helplinePhone: '95776-22000',
        supportEmail: 'farmskingindia@gmail.com',
        appDownloadUrl: 'https://www.farmsking.in',
      };
    }
  }
}

export interface PublicInquiryPayload {
  name: string;
  mobile: string;
  topic?: string;
  message: string;
}

export async function submitPublicInquiry(
  payload: PublicInquiryPayload,
): Promise<{ success: boolean; ticketId?: string; message?: string }> {
  const { data } = await apiClient.post('/public-contact/inquiry', payload);
  return data;
}

export interface PublicPlatformMetrics {
  cultivatorsCount: number;
  agronomistsCount: number;
  activeAcres: number;
  cropsMonitored: number;
  mandiCount: number;
  tradedAmount: number;
  cropDeletionWindowDays: number;
  aiLatencySeconds: number;
  uptimePercent: number;
  timestamp: string;
}

export async function getPublicPlatformMetrics(): Promise<PublicPlatformMetrics> {
  try {
    const { data } = await apiClient.get<PublicPlatformMetrics>('/app-settings/public-platform-metrics');
    return data;
  } catch {
    return {
      cultivatorsCount: 20,
      agronomistsCount: 2,
      activeAcres: 39.5,
      cropsMonitored: 19,
      mandiCount: 31,
      tradedAmount: 0,
      cropDeletionWindowDays: 7,
      aiLatencySeconds: 0.8,
      uptimePercent: 99.9,
      timestamp: new Date().toISOString(),
    };
  }
}

