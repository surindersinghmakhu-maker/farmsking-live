import { IsArray, IsBoolean, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';

export class PublicInquiryDto {
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;

  @IsString()
  @Matches(/^[6-9]\d{9}$/, { message: 'Please provide a valid 10-digit Indian mobile number.' })
  mobile!: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  topic?: string;

  @IsString()
  @MinLength(5)
  @MaxLength(1500)
  message!: string;
}

export class UpdateAppSettingsDto {
  @IsOptional()
  @IsString()
  appName?: string;

  @IsOptional()
  @IsString()
  logoUrl?: string;

  @IsOptional()
  @IsString()
  faviconUrl?: string;

  @IsOptional()
  @IsString()
  tagline?: string;

  @IsOptional()
  @IsString()
  upiId?: string;

  @IsOptional()
  @IsString()
  upiPayeeName?: string;

  @IsOptional()
  @IsString()
  adminName?: string;

  @IsOptional()
  @IsString()
  adminMobile?: string;

  @IsOptional()
  @IsString()
  adminEmail?: string;

  @IsOptional()
  @IsBoolean()
  groupVoiceCallEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  whatsappGroupSyncEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  whatsappAutoAddEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  whatsappAutoRemoveEnabled?: boolean;

  @IsOptional()
  @IsString()
  whatsappGroupJid?: string;

  @IsOptional()
  @IsString()
  otpDeliveryChannel?: string;

  @IsOptional()
  referralSignupBonusAmount?: number;

  @IsOptional()
  newUserSignupBonusAmount?: number;

  @IsOptional()
  referralPaidPlanBonusAmount?: number;

  @IsOptional()
  partnerReferralCommissionAmount?: number;

  @IsOptional()
  partnerRefereeSignupBonusAmount?: number;

  @IsOptional()
  partnerReferralPaidPlanBonusAmount?: number;

  @IsOptional()
  @IsBoolean()
  referralOfferSchemeEnabled?: boolean;

  @IsOptional()
  @IsString()
  referralOfferExpiryDate?: string;

  @IsOptional()
  @IsString()
  referralOfferSchemeName?: string;

  @IsOptional()
  referralOfferReferrerBonus?: number;

  @IsOptional()
  referralOfferNewUserBonus?: number;

  @IsOptional()
  referralOfferPaidPlanBonus?: number;

  @IsOptional()
  @IsBoolean()
  partnerOfferSchemeEnabled?: boolean;

  @IsOptional()
  @IsString()
  partnerOfferExpiryDate?: string;

  @IsOptional()
  @IsString()
  partnerOfferSchemeName?: string;

  @IsOptional()
  partnerOfferReferrerBonus?: number;

  @IsOptional()
  partnerOfferNewUserBonus?: number;

  @IsOptional()
  partnerOfferPaidPlanBonus?: number;

  @IsOptional()
  @IsString()
  appDownloadUrl?: string;

  @IsOptional()
  @IsString()
  latestAppVersion?: string;

  @IsOptional()
  @IsString()
  minAppVersion?: string;

  @IsOptional()
  @IsBoolean()
  forceAppUpdate?: boolean;

  @IsOptional()
  @IsBoolean()
  storefrontMaintenanceMode?: boolean;

  @IsOptional()
  @IsBoolean()
  agriMaintenanceMode?: boolean;

  @IsOptional()
  @IsBoolean()
  gardenMaintenanceMode?: boolean;

  @IsOptional()
  @IsBoolean()
  walletMaintenanceMode?: boolean;

  @IsOptional()
  @IsBoolean()
  trainerMaintenanceMode?: boolean;

  @IsOptional()
  @IsBoolean()
  freeTrialEnabled?: boolean;

  @IsOptional()
  freeTrialDays?: number;

  @IsOptional()
  @IsString()
  freeTrialPlan?: string;

  @IsOptional()
  gardenExpertPlatformFeePercent?: number;

  @IsOptional()
  advisorPlatformFeePercent?: number;

  @IsOptional()
  advisorAdminFeePercent?: number;

  @IsOptional()
  gardenerProCardPrice?: number;

  @IsOptional()
  gardenerVipCardPrice?: number;

  @IsOptional()
  @IsBoolean()
  allowDirectPlatformSales?: boolean;

  @IsOptional()
  withdrawalPlatformFeePercent?: number;

  @IsOptional()
  withdrawalGstPercent?: number;

  @IsOptional()
  walletUsagePlatformFeePercent?: number;

  @IsOptional()
  walletUsageGstPercent?: number;

  @IsOptional()
  @IsBoolean()
  walletTaxEnabled?: boolean;

  @IsOptional()
  advisorCertificationFee?: number;

  @IsOptional()
  advisorCertificationDiscount?: number;

  @IsOptional()
  @IsBoolean()
  doctorMaintenanceMode?: boolean;

  @IsOptional()
  @IsBoolean()
  gardenAdvisorMaintenanceMode?: boolean;

  @IsOptional()
  @IsBoolean()
  accountsMaintenanceMode?: boolean;

  @IsOptional()
  @IsBoolean()
  walletWithdrawalEnabled?: boolean;

  @IsOptional()
  @IsArray()
  allowedWithdrawalRoles?: string[];

  @IsOptional()
  cropCareInstallmentStage1Percent?: number;

  @IsOptional()
  cropCareInstallmentStage2Percent?: number;

  @IsOptional()
  cropCareInstallmentStage3Percent?: number;

  @IsOptional()
  cropCareStage2DueDays?: number;

  @IsOptional()
  cropCareStage3DueDays?: number;

  @IsOptional()
  doctorResponseSlaHours?: number;

  @IsOptional()
  doctorPayoutHoldDays?: number;

  @IsOptional()
  maxInAppCallDurationMinutes?: number;

  @IsOptional()
  techInfraVideoCallFee?: number;

  @IsOptional()
  freePlanMaxCrops?: number;

  @IsOptional()
  farmerPlanExpiryWarningDays?: number;

  @IsOptional()
  farmerPlanGracePeriodDays?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  cropDeletionWindowDays?: number;

  @IsOptional()
  @IsBoolean()
  maskPhoneNumbersBetweenUsers?: boolean;

  @IsOptional()
  defaultArhtiyaInterestRateAnnual?: number;

  @IsOptional()
  mandiMarketFeePercent?: number;

  @IsOptional()
  mandiRdfPercent?: number;
}

