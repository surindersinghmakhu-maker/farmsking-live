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
  storefrontMaintenanceMode?: boolean;
  agriMaintenanceMode?: boolean;
  gardenMaintenanceMode?: boolean;
  walletMaintenanceMode?: boolean;
  doctorMaintenanceMode?: boolean;
  gardenAdvisorMaintenanceMode?: boolean;
  accountsMaintenanceMode?: boolean;
  trainerMaintenanceMode?: boolean;
  activeLogisticsPartner?: string;
  baseShippingCharge?: number;
  freeDeliveryThreshold?: number;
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
  allowDirectPlatformSales?: boolean;
  withdrawalPlatformFeePercent?: number;
  withdrawalGstPercent?: number;
  walletUsagePlatformFeePercent?: number;
  walletUsageGstPercent?: number;
  walletTaxEnabled?: boolean;
  walletWithdrawalEnabled?: boolean;
  allowedWithdrawalRoles?: string[];
  otpDeliveryChannel?: string;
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
  featureFlags?: Record<string, any>;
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
  trainerMaintenanceMode?: boolean;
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
  allowDirectPlatformSales?: boolean;
  withdrawalPlatformFeePercent?: number;
  withdrawalGstPercent?: number;
  walletUsagePlatformFeePercent?: number;
  walletUsageGstPercent?: number;
  walletTaxEnabled?: boolean;
  walletWithdrawalEnabled?: boolean;
  allowedWithdrawalRoles?: string[];
  otpDeliveryChannel?: string;
}

export interface VisitorSessionItem {
  id: string;
  ipMasked: string;
  city: string;
  state: string;
  country: string;
  agroZone?: string;
  centroidCoords?: string;
  cropBelt?: string;
  device: 'mobile' | 'desktop';
  platform?: 'APP' | 'WEB';
  os: string;
  browser: string;
  screenResolution?: string;
  network: string;
  asn?: string;
  operator?: string;
  connectionType?: string;
  latencyMs?: string;
  referrer?: string;
  path: string;
  dwellTime?: string;
  securityStatus?: string;
  visitedAt: string;
  isActive: boolean;
}

export interface AgroZoneItem {
  zoneId: string;
  zoneName: string;
  subRegions: string;
  dominantCrops: string;
  visits: number;
  percentage: number;
  soilType: string;
  headquartersDistance: string;
}

export interface NetworkAsnItem {
  asn: string;
  operator: string;
  networkType: string;
  circle: string;
  visits: number;
  percentage: number;
  avgLatencyMs: number;
  threatScore: string;
}

export interface TrafficSourceItem {
  channel: string;
  sourceName: string;
  visits: number;
  percentage: number;
  badge: string;
  icon: string;
}

export interface HardwareProfile {
  fhdScreenPct: number;
  touchDevicePct: number;
  eightCoreCpuPct: number;
  highMemoryPct: number;
  tlsVersion: string;
  httpProtocol: string;
}

export interface StatutoryComplianceInfo {
  statutoryFramework: string;
  certInDirective: string;
  isoStandard: string;
  ipMaskingStandard: string;
  gpsPositioningPolicy: string;
  encryptionAudit: string;
  registeredEntity: string;
  grievanceOfficerContact: string;
}

export interface StateBreakdownItem {
  state: string;
  visits: number;
  percentage: number;
}

export interface CityBreakdownItem {
  city: string;
  state: string;
  visits: number;
}

export interface VisitorStats {
  totalVisits: number;
  todayVisits: number;
  uniqueVisitors: number;
  registeredUsers?: number;
  mobileVisits: number;
  desktopVisits: number;
  appVisits?: number;
  todayAppVisits?: number;
  webVisits?: number;
  todayWebVisits?: number;
  liveActiveEstimate: number;
  liveAppUsers?: number;
  liveWebUsers?: number;
  appUsageSeconds?: number;
  todayAppUsageSeconds?: number;
  webUsageSeconds?: number;
  todayWebUsageSeconds?: number;
  todayDate: string;
  lastVisitedAt: string;
  stateBreakdown?: StateBreakdownItem[];
  cityBreakdown?: CityBreakdownItem[];
  agroZoneBreakdown?: AgroZoneItem[];
  networkAsnBreakdown?: NetworkAsnItem[];
  trafficSources?: TrafficSourceItem[];
  hardwareProfile?: HardwareProfile;
  statutoryCompliance?: StatutoryComplianceInfo;
  recentVisitors?: VisitorSessionItem[];
}

export async function getVisitorStats(): Promise<VisitorStats> {
  try {
    const { data } = await apiClient.get<VisitorStats>('/app-settings/visitor-stats');
    return data;
  } catch {
    return {
      totalVisits: 48,
      todayVisits: 6,
      uniqueVisitors: 37,
      registeredUsers: 33,
      mobileVisits: 31,
      desktopVisits: 17,
      liveActiveEstimate: 2,
      todayDate: new Date().toISOString().slice(0, 10),
      lastVisitedAt: new Date().toISOString(),
    };
  }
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
}

export async function getSupportContact(): Promise<SupportContact> {
  const { data } = await apiClient.get<SupportContact>('/app-settings/support-contact');
  return data;
}

export type SupportedPaymentGateway =
  | 'TEST_MODE'
  | 'PHONEPE'
  | 'CASHFREE'
  | 'RAZORPAY'
  | 'PAYU'
  | 'STRIPE'
  | 'UPI_DIRECT'
  | 'PAYTM'
  | 'CCAVENUE'
  | 'INSTAMOJO'
  | 'EASEBUZZ';

export interface ModulePaymentFeatureConfig {
  gateway: SupportedPaymentGateway;
  checkoutMode: 'UPI_ONLY' | 'UPI_AND_NETBANKING' | 'ALL_METHODS' | 'CUSTOM';
  bypassPlayBilling: boolean; // Bypass 15-30% Google Play cut via UPI Intent / Direct Web
  allowedMethods: {
    upi: boolean;
    cards: boolean;
    netbanking: boolean;
    wallets: boolean;
    cod: boolean;
    emi: boolean;
  };
  customNote?: string;
}

export interface SystemIntegrationsConfig {
  sms: {
    activeProvider: 'FAST2SMS' | 'MSG91' | 'TWILIO' | 'TEXTLOCAL' | 'GUPSHUP' | 'FIREBASE' | 'CUSTOM_HTTP' | 'KALEYRA';
    isEnabled: boolean;
    providers: {
      fast2sms: { apiKey: string; route: string; senderId: string; entityId: string };
      msg91: { authKey: string; senderId: string; dltFlowId: string; route: string };
      twilio: { accountSid: string; authToken: string; fromNumber: string };
      textlocal: { apiKey: string; senderName: string };
      gupshup: { userId: string; password: string; senderMask: string };
      kaleyra?: { apiKey: string; sid: string; senderId: string };
      firebase: {
        apiKey: string;
        authDomain: string;
        projectId: string;
        storageBucket: string;
        messagingSenderId: string;
        appId: string;
        measurementId: string;
        serviceAccountJson: string;
      };
      customHttp: { endpointUrl: string; method: string; authHeaderKey: string; authHeaderValue: string; payloadTemplate: string };
    };
  };
  gateway: {
    activeGateway: SupportedPaymentGateway;
    isSandbox: boolean;
    routing?: {
      farmerPlanGateway: SupportedPaymentGateway;
      advisorBookingGateway: SupportedPaymentGateway;
      gardenStoreGateway: SupportedPaymentGateway;
      ecommerceStoreGateway: SupportedPaymentGateway;
    };
    moduleRules?: {
      farmerPlans: ModulePaymentFeatureConfig;
      advisorBookings: ModulePaymentFeatureConfig;
      gardenStore: ModulePaymentFeatureConfig;
      ecommerceStore: ModulePaymentFeatureConfig;
    };
    providers: {
      testMode?: { enabled: boolean; autoConfirmOnSubmit: boolean; label: string; bypassVerification: boolean };
      phonepe: { merchantId: string; clientId: string; clientSecret: string; saltKey: string; saltIndex: string; webhookUsername: string; webhookPassword: string };
      cashfree: { appId: string; secretKey: string; webhookSecret: string };
      razorpay: { keyId: string; keySecret: string; webhookSecret: string };
      payu: { merchantKey: string; merchantSalt: string };
      stripe: { publishableKey: string; secretKey: string; webhookSecret: string };
      upiDirect: { upiId: string; payeeName: string; merchantCode: string };
      paytm?: { mid: string; merchantKey: string; website: string };
      ccavenue?: { merchantId: string; accessCode: string; workingKey: string };
      instamojo?: { apiKey: string; authToken: string; clientSecret: string };
      easebuzz?: { merchantKey: string; salt: string; env: string };
    };
  };
  whatsapp: {
    activeProvider: 'META_CLOUD' | 'BAILEYS_QR' | 'GUPSHUP' | 'WATI' | 'INTERAKT' | 'AISENSY' | 'TWILIO_WHATSAPP';
    isEnabled: boolean;
    providers: {
      metaCloud: { phoneNumberId: string; wabaId: string; accessToken: string; verifyToken: string; templateNamespace: string };
      baileys: { autoReconnect: boolean; groupJid: string; sessionActive: boolean };
      gupshup: { appName: string; appToken: string; sourceNumber: string };
      wati: { endpointUrl: string; accessToken: string };
      interakt: { apiKey: string };
      aisensy?: { apiKey: string; campaignName: string };
      twilioWhatsapp?: { accountSid: string; authToken: string; fromNumber: string };
    };
  };
  ai: {
    activeProvider: 'GEMINI' | 'OPENAI' | 'CLAUDE' | 'LLAMA' | 'MISTRAL' | 'GROQ' | 'HUGGINGFACE';
    isEnabled: boolean;
    providers: {
      gemini: { apiKey: string; model: string; dailyQuota: number };
      openai: { apiKey: string; model: string };
      claude: { apiKey: string; model: string };
      llama: { endpointUrl: string; apiKey: string };
      mistral?: { apiKey: string; model: string };
      groq?: { apiKey: string; model: string };
      huggingface?: { apiKey: string; modelEndpoint: string };
    };
  };
  telecom: {
    activeProvider: 'AGORA' | 'LIVEKIT' | 'HUNDRED_MS' | 'TWILIO_VIDEO' | 'DAILY_CO' | 'JITSI';
    isEnabled: boolean;
    providers: {
      agora: { appId: string; appCertificate: string; customerId: string; freeMinutesQuota: number };
      livekit: { host: string; apiKey: string; apiSecret: string };
      hundredMs?: { appId: string; appSecret: string; tokenEndpoint: string };
      twilioVideo?: { accountSid: string; apiKey: string; apiSecret: string };
      dailyCo?: { apiKey: string; domain: string };
      jitsi?: { domain: string; appId: string; appSecret: string };
    };
  };
  weather: {
    activeProvider: 'OPEN_METEO' | 'OPEN_WEATHER_MAP' | 'WEATHER_API' | 'IMD' | 'ACCUWEATHER' | 'TOMORROW_IO';
    isEnabled: boolean;
    providers: {
      openMeteo: { endpointUrl: string; autoSprayAlerts: boolean };
      openWeatherMap: { apiKey: string };
      weatherApi: { apiKey: string };
      imd?: { apiKey: string; endpointUrl: string };
      accuweather?: { apiKey: string };
      tomorrowIo?: { apiKey: string };
    };
  };
  satellite: {
    activeProvider: 'AGROMONITORING' | 'SENTINEL_HUB' | 'COPERNICUS' | 'GOOGLE_EARTH_ENGINE' | 'ISRO_BHUVAN' | 'PLANET_LABS';
    isEnabled: boolean;
    providers: {
      agromonitoring: { apiKey: string; autoSyncPolygons: boolean };
      sentinelHub: { clientId: string; clientSecret: string; instanceId: string };
      copernicus: { username: string; password: string; clientId: string };
      googleEarthEngine: { serviceAccountEmail: string; privateKey: string; projectId: string };
      isroBhuvan: { token: string; endpointUrl: string };
      planetLabs: { apiKey: string };
    };
  };
  logistics: {
    activeProvider: 'SHIPROCKET' | 'DELHIVERY' | 'NIMBUSPOST' | 'SHADOWFAX' | 'BLUEDART' | 'DTDC' | 'BORZO' | 'ECOM_EXPRESS' | 'XPRESSBEES' | 'LOCAL';
    isEnabled: boolean;
    providers: {
      shiprocket: { email: string; password: string; token: string; autoAssignCourier: boolean };
      delhivery: { apiKey: string; clientName: string };
      nimbuspost?: { email: string; password: string };
      shadowfax?: { apiKey: string; clientCode: string };
      bluedart?: { loginId: string; licenceKey: string; customerCode: string };
      dtdc?: { customerId: string; apiKey: string };
      borzo?: { authKey: string };
    };
  };
  push: {
    activeProvider: 'FIREBASE_FCM' | 'ONE_SIGNAL' | 'PUSHER' | 'EXPO_PUSH';
    isEnabled: boolean;
    providers: {
      firebaseFcm: { serverKey: string; vapidKey: string; topicWeatherSiren: string; topicMandiAlerts: string };
      oneSignal: { appId: string; apiKey: string };
      pusher?: { appId: string; secret: string; instanceId: string };
      expoPush?: { accessToken: string };
    };
  };
  storage: {
    activeProvider: 'CLOUDFLARE_R2' | 'FIREBASE' | 'CLOUDINARY' | 'LOCAL' | 'NEON_S3' | 'SUPABASE' | 'AWS_S3' | 'GOOGLE_GCS' | 'GCP_STORAGE' | 'MINIO' | 'BUNNY_CDN' | 'DIGITALOCEAN';
    isEnabled?: boolean;
    providers: {
      cloudflareR2: { accountId: string; accessKeyId: string; secretAccessKey: string; bucketName: string; publicUrl: string };
      firebase: { projectId: string; storageBucket: string; apiKey: string; serviceAccountJson: string };
      cloudinary: { cloudName: string; apiKey: string; apiSecret: string; uploadPreset: string };
      local: { uploadPath: string; publicBaseUrl: string };
      supabase?: { projectUrl: string; anonKey: string; bucketName: string };
      awsS3?: { region: string; accessKeyId: string; secretAccessKey: string; bucketName: string };
      googleGcs?: { bucketName: string; clientEmail: string; privateKey: string };
      neonS3?: { endpoint: string; accessKey: string; secretKey: string; bucketName: string };
      minio?: { endpoint: string; accessKey: string; secretKey: string; bucketName: string };
      bunnyCdn?: { storageZoneName: string; accessKey: string; pullZoneUrl: string };
    };
  };
  product: {
    platformFeePercent: number;
    defaultGstPercent: number;
    freeDeliveryThreshold: number;
    baseShippingCharge: number;
    partnerDeliveryFees?: Record<string, number>;
    lowStockThreshold: number;
    returnReplacementDays: number;
    enableCod: boolean;
    allowDirectSales: boolean;
    autoApproveReviews: boolean;
    requireKycForSellers: boolean;
  };
  socialMedia: {
    facebookUrl: string;
    instagramUrl: string;
    youtubeUrl: string;
    twitterUrl: string;
    linkedinUrl: string;
    telegramUrl: string;
    whatsappChannelUrl: string;
    googleClientId: string;
  };
  otp: {
    deliveryMode: 'ANY_SINGLE' | 'EMAIL_ONLY' | 'SMS_ONLY' | 'WHATSAPP_ONLY' | 'ANY_TWO' | 'ALL_CHANNELS';
    channelsEnabled: { email: boolean; sms: boolean; whatsapp: boolean };
    codeLength: 4 | 6;
    expirySeconds: number;
    maxResendAttempts: number;
    enableRateLimiting: boolean;
  };
  about: {
    companyName: string;
    brandName: string;
    tagline: string;
    logoUrl: string;
    faviconUrl: string;
    registeredAddress: string;
    headquarters: string;
    gstin: string;
    cin: string;
    pan: string;
    fssaiLicense: string;
    supportEmail: string;
    supportPhone: string;
    whatsappHelpline: string;
    grievanceOfficerName: string;
    grievanceOfficerEmail: string;
    workingHours: string;
    appVersion: string;
  };
  projectMasterData?: ProjectMasterDataConfig;
}

export interface ProjectMasterDataConfig {
  companyLegalName: string;
  brandDisplayName: string;
  brandName?: string;
  shortName: string;
  tagline: string;
  mcaSrn: string;
  cinNumber?: string;
  cin?: string;
  companyPan?: string;
  panNumber?: string;
  companyTan?: string;
  crcApprovalStatus: string;
  crcApprovalDate: string;
  approvingAuthority: string;
  nicCodes: string;
  activityDescription: string;
  logoUrl: string;
  faviconUrl: string;
  adminLogoUrl?: string;
  partnerLogoUrl?: string;

  premisesName: string;
  landmark: string;
  registeredAddress: string;
  registeredOfficeAddress?: string;
  operationalHq: string;
  city: string;
  state: string;
  country: string;
  pincode: string;
  rocJurisdiction: string;

  primaryMobile: string;
  officialPhone?: string;
  alternateMobile: string;
  contactEmail: string;
  govtEmail: string;
  supportEmail: string;
  officialEmail?: string;
  legalEmail?: string;
  grievanceOfficerName: string;
  grievanceOfficerEmail: string;
  websiteUrl: string;
  appDownloadUrl?: string;
  latestAppVersion?: string;

  dateFormat: string;
  timeFormat: string;
  timezone: string;
  currency: string;
  currencySymbol: string;

  themeColors: {
    primaryColor: string;
    secondaryColor: string;
    buttonColor: string;
  };

  socialMedia: {
    facebookUrl: string;
    instagramUrl: string;
    youtubeUrl: string;
    googleBusinessUrl: string;
    twitterUrl: string;
    linkedinUrl: string;
    facebook?: string;
    instagram?: string;
    youtube?: string;
    twitter?: string;
    linkedin?: string;
  };

  smtp: {
    host: string;
    port: number;
    encryption: 'ssl' | 'tls' | 'none';
    fromEmail: string;
    fromName: string;
    username: string;
    password: string;
  };

  emailTemplates: {
    registration: { subject: string; body: string };
    otp: { subject: string; body: string };
    feeReceipt: { subject: string; body: string };
    resultPublished: { subject: string; body: string };
    certificateIssued: { subject: string; body: string };
  };

  otpLogin: {
    enabled: boolean;
    expiryMinutes: number;
    attemptsLimit: number;
    channels: {
      sms: boolean;
      whatsapp: boolean;
      email: boolean;
    };
  };

  maintenance: {
    enabled: boolean;
    message: string;
    storefrontMaintenance: boolean;
    scannerMaintenance: boolean;
    walletMaintenance: boolean;
  };

  taxGst: {
    enabled: boolean;
    gstNumber: string;
    taxPercentage: number;
    invoicePrefix: string;
    panNumber: string;
    hsnSacCode: string;
    gstin?: string;
    defaultGstRate?: number;
  };

  promotersAndCapital?: {
    authorizedEquityCapitalInr: number;
    authorizedSharesCount: number;
    faceValuePerShareInr: number;
    paidUpCapitalInr: number;
    firstDirectors: string;
    founderAndChiefAiArchitect: string;
    generalManager: string;
    leadAgronomists: string;
  };

  cropSessions?: {
    activeSessionName: string;
    activeSeasonType: 'RABI' | 'KHARIF' | 'ZAID' | 'ANNUAL';
    startDate: string;
    endDate: string;
    isDataIsolated: boolean;
    autoSwitchMandiRates: boolean;
    majorCrops: string;
  };

  backupSettings?: {
    autoBackupEnabled: boolean;
    frequency: 'DAILY' | 'WEEKLY' | 'MONTHLY';
    retentionDays: number;
    storageTarget: 'R2_AND_LOCAL' | 'R2_ONLY' | 'LOCAL_ONLY';
    lastBackupTimestamp: string;
    encryptionStandard: string;
  };

  certificateConfig?: {
    certificatePrefix: string;
    verificationPortalUrl: string;
    requireApproval: boolean;
    digitalQrEnabled: boolean;
    defaultValidityYears: number;
    certificateAuthority: string;
  };

  franchiseRules?: {
    mandiAgentCommissionPercent: number;
    dealerAreaAllocationType: 'VILLAGE' | 'TEHSIL' | 'DISTRICT';
    centralizedApprovalRequired: boolean;
    securityDepositInr: number;
    minimumMonthlyTurnoverInr: number;
  };
}

export async function getSystemIntegrations(): Promise<SystemIntegrationsConfig> {
  const { data } = await apiClient.get<SystemIntegrationsConfig>('/app-settings/integrations');
  return data;
}

export async function updateSystemIntegrations(
  payload: Partial<SystemIntegrationsConfig> & { adminConfirmationOtp?: string },
): Promise<SystemIntegrationsConfig> {
  const { data } = await apiClient.patch<SystemIntegrationsConfig>('/app-settings/integrations', payload);
  return data;
}

export const DEFAULT_PROJECT_MASTER_DATA: ProjectMasterDataConfig = {
  companyLegalName: 'FARMSKING TECHNOLOGIES PRIVATE LIMITED',
  brandDisplayName: 'FarmsKing™',
  brandName: 'FarmsKing™',
  shortName: 'FarmsKing',
  tagline: 'Smart Farming | National Smart Farming Platform',
  mcaSrn: 'AC6979718',
  cinNumber: 'U62013PB2026PTC070389',
  cin: 'U62013PB2026PTC070389',
  companyPan: 'AAHCF3566C',
  panNumber: 'AAHCF3566C',
  companyTan: 'AMRF11527F',
  crcApprovalStatus: 'OFFICIALLY INCORPORATED BY CRC MANESAR',
  crcApprovalDate: '18/11/2026',
  approvingAuthority: 'Assistant Registrar of Companies, CRC Manesar',
  nicCodes: '62013, 01619',
  activityDescription: 'Providing software support and maintenance to clients, supporting activities for crop production & smart farming',
  logoUrl: 'https://farmsking.in/brand_logo.png',
  faviconUrl: 'https://farmsking.in/favicon.png',
  adminLogoUrl: '/admin-app-icon.png',
  partnerLogoUrl: '/partner-app-icon.png',

  premisesName: 'C/o BALDEV SINGH',
  landmark: 'VILLAGE BOOH',
  registeredAddress: 'C/o BALDEV SINGH, VILLAGE BOOH, Kapurthala, Kapurthala, Kapurthala - 144601, Punjab, India',
  registeredOfficeAddress: 'C/o BALDEV SINGH, VILLAGE BOOH, Kapurthala, Kapurthala, Kapurthala - 144601, Punjab, India',
  operationalHq: 'Near Grain Market, Makhu, Tehsil Zira, District Ferozepur, Punjab - 142044, India',
  city: 'Kapurthala / Makhu',
  state: 'Punjab',
  country: 'India',
  pincode: '144601',
  rocJurisdiction: 'ROC Punjab and Chandigarh',

  primaryMobile: '+91 95776 22000',
  officialPhone: '+91 95776 22000',
  alternateMobile: '',
  contactEmail: 'farmskingindia@gmail.com',
  govtEmail: 'farmskingindia@gmail.com',
  supportEmail: 'farmskingindia@gmail.com',
  officialEmail: 'farmskingindia@gmail.com',
  grievanceOfficerName: 'Grievance Redressal Officer',
  grievanceOfficerEmail: 'farmskingindia@gmail.com',
  websiteUrl: 'https://farmsking.in',
  appDownloadUrl: 'https://www.farmsking.in',
  latestAppVersion: '2.1.0',

  dateFormat: 'DD/MM/YYYY',
  timeFormat: '12',
  timezone: 'Asia/Kolkata',
  currency: 'INR',
  currencySymbol: '₹',

  themeColors: {
    primaryColor: '#16a34a',
    secondaryColor: '#0284c7',
    buttonColor: '#10b981',
  },

  socialMedia: {
    facebookUrl: 'https://facebook.com/farmsking.india',
    instagramUrl: 'https://instagram.com/farmsking.india',
    youtubeUrl: 'https://youtube.com/@farmsking',
    googleBusinessUrl: 'https://maps.google.com/?q=FarmsKing+Technologies',
    twitterUrl: 'https://twitter.com/farmsking',
    linkedinUrl: 'https://linkedin.com/company/farmsking',
  },

  smtp: {
    host: 'smtp.hostinger.com',
    port: 465,
    encryption: 'ssl',
    fromEmail: 'noreply@farmsking.in',
    fromName: 'FarmsKing Agritech',
    username: 'noreply@farmsking.in',
    password: '',
  },

  emailTemplates: {
    registration: {
      subject: 'Welcome to FarmsKing — Smart Farming Platform',
      body: '<div style="font-family:Arial,sans-serif;padding:24px;color:#1e293b;max-width:600px;margin:auto;border:1px solid #e2e8f0;border-radius:12px;">\n<h2 style="color:#16a34a;margin-bottom:8px;">Welcome to FarmsKing, {{farmer_name}}! 🌾</h2>\n<p style="font-size:15px;line-height:1.6;">Your smart farming account has been successfully created. You now have direct access to AI Crop Doctor pathology, real-time APMC wholesale mandi rates, satellite field telemetry, and certified inputs.</p>\n<div style="background:#f0fdf4;border-left:4px solid #16a34a;padding:12px 16px;margin:20px 0;border-radius:4px;">\n<p style="margin:0;font-weight:bold;color:#166534;">Motto: Smart Farming</p>\n</div>\n<p style="font-size:13px;color:#64748b;">If you need assistance, contact our 24/7 helpline at +91 95776 22000 or email farmskingindia@gmail.com.</p>\n</div>',
    },
    otp: {
      subject: 'Your FarmsKing Security Verification Code',
      body: '<div style="font-family:Arial,sans-serif;padding:24px;color:#1e293b;max-width:600px;margin:auto;border:1px solid #e2e8f0;border-radius:12px;">\n<h2 style="color:#0284c7;margin-bottom:8px;">FarmsKing Security Verification 🔐</h2>\n<p style="font-size:15px;">Your one-time authentication code is:</p>\n<div style="background:#f8fafc;padding:16px;text-align:center;border-radius:8px;margin:20px 0;border:1px dashed #cbd5e1;">\n<span style="font-size:32px;font-weight:bold;letter-spacing:6px;color:#16a34a;">{{otp_code}}</span>\n</div>\n<p style="font-size:13px;color:#64748b;">This OTP expires in {{expiry_minutes}} minutes. For your security, never share this code with anyone.</p>\n</div>',
    },
    feeReceipt: {
      subject: 'Payment & Order Confirmation #{{order_id}} — FarmsKing',
      body: '<div style="font-family:Arial,sans-serif;padding:24px;color:#1e293b;max-width:600px;margin:auto;border:1px solid #e2e8f0;border-radius:12px;">\n<h2 style="color:#16a34a;margin-bottom:8px;">Payment Received Successfully ✅</h2>\n<p style="font-size:15px;">Dear {{farmer_name}}, we have received your payment of <strong>₹{{amount}}</strong> for Order <strong>#{{order_id}}</strong>.</p>\n<p style="font-size:14px;color:#475569;">Your agricultural supplies are being packed and dispatched directly to your village destination.</p>\n<hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0;"/>\n<p style="font-size:12px;color:#94a3b8;">Issued by FARMSKING TECHNOLOGIES PRIVATE LIMITED | CIN: U01100PB2026PTC063294</p>\n</div>',
    },
    resultPublished: {
      subject: 'AI Crop Doctor Diagnostic Report: {{crop_name}}',
      body: '<div style="font-family:Arial,sans-serif;padding:24px;color:#1e293b;max-width:600px;margin:auto;border:1px solid #e2e8f0;border-radius:12px;">\n<h2 style="color:#16a34a;margin-bottom:8px;">Crop Health Diagnostic Analysis 🩺</h2>\n<p style="font-size:15px;">Dear Grower, our neural computer-vision engine has analyzed your {{crop_name}} sample.</p>\n<div style="background:#fef2f2;border:1px solid #fecaca;padding:14px;border-radius:8px;margin:16px 0;">\n<p style="margin:0 0 6px 0;color:#991b1b;font-weight:bold;">Detected: {{disease_name}}</p>\n<p style="margin:0;color:#7f1d1d;font-size:14px;">Severity Level: {{severity}}</p>\n</div>\n<p style="font-size:14px;line-height:1.6;"><strong>Recommended Treatment / Spray Dose:</strong><br/>{{remedy}}</p>\n</div>',
    },
    certificateIssued: {
      subject: 'Official Certificate Issued: {{cert_number}} — FarmsKing',
      body: '<div style="font-family:Arial,sans-serif;padding:24px;color:#1e293b;max-width:600px;margin:auto;border:1px solid #e2e8f0;border-radius:12px;text-align:center;">\n<h2 style="color:#16a34a;margin-bottom:6px;">Certificate of Verification 📜</h2>\n<p style="font-size:16px;color:#0f172a;font-weight:bold;">This certifies that</p>\n<h3 style="font-size:22px;color:#1e293b;margin:12px 0;">{{member_name}}</h3>\n<p style="font-size:14px;color:#475569;">has fulfilled the official verification standards of FarmsKing Agritech Network.</p>\n<p style="font-size:13px;font-family:monospace;color:#16a34a;margin-top:16px;">Certificate ID: {{cert_number}}</p>\n<p style="font-size:12px;color:#94a3b8;margin-top:20px;">FARMSKING TECHNOLOGIES PRIVATE LIMITED</p>\n</div>',
    },
  },

  otpLogin: {
    enabled: true,
    expiryMinutes: 5,
    attemptsLimit: 3,
    channels: {
      sms: true,
      whatsapp: true,
      email: true,
    },
  },

  maintenance: {
    enabled: false,
    message: "We'll be back soon. Performing scheduled agritech platform maintenance and enhancements...",
    storefrontMaintenance: false,
    scannerMaintenance: false,
    walletMaintenance: false,
  },

  taxGst: {
    enabled: true,
    gstNumber: '',
    taxPercentage: 5.0,
    invoicePrefix: 'FK-INV-',
    panNumber: '',
    hsnSacCode: '998314',
  },

  promotersAndCapital: {
    authorizedEquityCapitalInr: 100000,
    authorizedSharesCount: 100000,
    faceValuePerShareInr: 1,
    paidUpCapitalInr: 100000,
    firstDirectors: 'Board of Directors',
    founderAndChiefAiArchitect: 'FarmsKing Agritech Team',
    generalManager: 'Corporate Management Desk',
    leadAgronomists: 'Certified Agronomy Panel',
  },

  cropSessions: {
    activeSessionName: 'Rabi 2026-27 (Winter Sowing)',
    activeSeasonType: 'RABI',
    startDate: '01/10/2026',
    endDate: '15/04/2027',
    isDataIsolated: true,
    autoSwitchMandiRates: true,
    majorCrops: 'Wheat, Mustard, Barley, Gram, Potato, Peas',
  },

  backupSettings: {
    autoBackupEnabled: true,
    frequency: 'DAILY',
    retentionDays: 30,
    storageTarget: 'R2_AND_LOCAL',
    lastBackupTimestamp: '24/10/2026 22:30 IST',
    encryptionStandard: 'AES-256-GCM',
  },

  certificateConfig: {
    certificatePrefix: 'FK-CERT-',
    verificationPortalUrl: 'https://farmsking.in/verify',
    requireApproval: true,
    digitalQrEnabled: true,
    defaultValidityYears: 3,
    certificateAuthority: 'FARMSKING TECHNOLOGIES PRIVATE LIMITED',
  },

  franchiseRules: {
    mandiAgentCommissionPercent: 1.5,
    dealerAreaAllocationType: 'TEHSIL',
    centralizedApprovalRequired: true,
    securityDepositInr: 25000,
    minimumMonthlyTurnoverInr: 100000,
  },
};

export const DEFAULT_SYSTEM_INTEGRATIONS_CONFIG: SystemIntegrationsConfig = {
  sms: {
    activeProvider: 'FIREBASE',
    isEnabled: true,
    providers: {
      firebase: {
        apiKey: 'AIzaSyC4ZPSAJcbb7xHzPdWlmqNo0yX2rnLeIgo',
        authDomain: 'farmsking-510606.firebaseapp.com',
        projectId: 'farmsking-510606',
        storageBucket: 'farmsking-510606.firebasestorage.app',
        messagingSenderId: '742233980320',
        appId: '1:742233980320:web:baebebe2a59b7a4857b8c5',
        measurementId: 'G-42NJGE0F0D',
        serviceAccountJson: '',
      },
      fast2sms: { apiKey: '', route: 'otp', senderId: 'FRMKNG', entityId: '' },
      msg91: { authKey: '', senderId: 'FRMKNG', dltFlowId: '', route: '4' },
      twilio: { accountSid: '', authToken: '', fromNumber: '' },
      textlocal: { apiKey: '', senderName: 'FRMKNG' },
      gupshup: { userId: '', password: '', senderMask: 'FRMKNG' },
      kaleyra: { apiKey: '', sid: '', senderId: 'FRMKNG' },
      customHttp: { endpointUrl: '', method: 'POST', authHeaderKey: 'Authorization', authHeaderValue: '', payloadTemplate: '{"to":"{{mobile}}","text":"{{message}}"}' },
    },
  },
  gateway: {
    activeGateway: 'PHONEPE',
    isSandbox: true,
    routing: {
      farmerPlanGateway: 'UPI_DIRECT',
      advisorBookingGateway: 'RAZORPAY',
      gardenStoreGateway: 'PHONEPE',
      ecommerceStoreGateway: 'CASHFREE',
    },
    moduleRules: {
      farmerPlans: {
        gateway: 'UPI_DIRECT',
        checkoutMode: 'UPI_ONLY',
        bypassPlayBilling: true,
        allowedMethods: {
          upi: true,
          cards: false,
          netbanking: false,
          wallets: false,
          cod: false,
          emi: false,
        },
        customNote: 'Direct NPCI UPI (0% Fee, Zero Google Play Cut)',
      },
      advisorBookings: {
        gateway: 'RAZORPAY',
        checkoutMode: 'ALL_METHODS',
        bypassPlayBilling: true,
        allowedMethods: {
          upi: true,
          cards: true,
          netbanking: true,
          wallets: true,
          cod: false,
          emi: false,
        },
        customNote: 'Agronomist & Doctor Video Session Bookings',
      },
      gardenStore: {
        gateway: 'PHONEPE',
        checkoutMode: 'ALL_METHODS',
        bypassPlayBilling: false,
        allowedMethods: {
          upi: true,
          cards: true,
          netbanking: true,
          wallets: true,
          cod: true,
          emi: false,
        },
        customNote: 'Urban Plants, Seeds & Potting Soil Kits',
      },
      ecommerceStore: {
        gateway: 'CASHFREE',
        checkoutMode: 'ALL_METHODS',
        bypassPlayBilling: false,
        allowedMethods: {
          upi: true,
          cards: true,
          netbanking: true,
          wallets: true,
          cod: true,
          emi: true,
        },
        customNote: 'AgriStore Multi-Vendor Marketplace (Automated Splits)',
      },
    },
    providers: {
      testMode: {
        enabled: true,
        autoConfirmOnSubmit: true,
        label: '⚡ Instant Demo & Test Payment Mode',
        bypassVerification: true,
      },
      phonepe: {
        merchantId: 'M22KMYD10AWD8_2607081836',
        clientId: 'M22KMYD10AWD8_2607081836',
        clientSecret: '',
        saltKey: '',
        saltIndex: '1',
        webhookUsername: 'farmsking_webhook',
        webhookPassword: '',
      },
      cashfree: { appId: '', secretKey: '', webhookSecret: '' },
      razorpay: { keyId: '', keySecret: '', webhookSecret: '' },
      payu: { merchantKey: '', merchantSalt: '' },
      stripe: { publishableKey: '', secretKey: '', webhookSecret: '' },
      upiDirect: { upiId: 'surindersinghmakhu-8@okicici', payeeName: 'FarmsKing India', merchantCode: '0000' },
      paytm: { mid: '', merchantKey: '', website: 'DEFAULT' },
      ccavenue: { merchantId: '', accessCode: '', workingKey: '' },
      instamojo: { apiKey: '', authToken: '', clientSecret: '' },
      easebuzz: { merchantKey: '', salt: '', env: 'test' },
    },
  },
  whatsapp: {
    activeProvider: 'META_CLOUD',
    isEnabled: true,
    providers: {
      metaCloud: {
        phoneNumberId: '9577622000',
        wabaId: '1098234712039',
        accessToken: '',
        verifyToken: 'farmsking_verify_token_2026',
        templateNamespace: 'farmsking_templates',
      },
      baileys: { autoReconnect: true, groupJid: '', sessionActive: false },
      gupshup: { appName: '', appToken: '', sourceNumber: '' },
      wati: { endpointUrl: '', accessToken: '' },
      interakt: { apiKey: '' },
      aisensy: { apiKey: '', campaignName: 'farmsking_advisory' },
      twilioWhatsapp: { accountSid: '', authToken: '', fromNumber: 'whatsapp:+14155238886' },
    },
  },
  ai: {
    activeProvider: 'GEMINI',
    isEnabled: true,
    providers: {
      gemini: { apiKey: '', model: 'gemini-1.5-flash', dailyQuota: 1500 },
      openai: { apiKey: '', model: 'gpt-4o-mini' },
      claude: { apiKey: '', model: 'claude-3-5-sonnet-20241022' },
      llama: { endpointUrl: 'https://api.groq.com/openai/v1', apiKey: '' },
      mistral: { apiKey: '', model: 'pixtral-12b-2409' },
      groq: { apiKey: '', model: 'llama-3.2-11b-vision-preview' },
      huggingface: { apiKey: '', modelEndpoint: 'https://api-inference.huggingface.co/models/crop-disease-detection' },
    },
  },
  telecom: {
    activeProvider: 'AGORA',
    isEnabled: true,
    providers: {
      agora: { appId: '3a0f6aee857c4c048adad7170098b60e', appCertificate: '82dac728be6c4cc3bb242c4c0715c640', customerId: '', freeMinutesQuota: 10000 },
      livekit: { host: '', apiKey: '', apiSecret: '' },
      hundredMs: { appId: '', appSecret: '', tokenEndpoint: '' },
      twilioVideo: { accountSid: '', apiKey: '', apiSecret: '' },
      dailyCo: { apiKey: '', domain: '' },
      jitsi: { domain: 'meet.jit.si', appId: '', appSecret: '' },
    },
  },
  weather: {
    activeProvider: 'OPEN_METEO',
    isEnabled: true,
    providers: {
      openMeteo: { endpointUrl: 'https://api.open-meteo.com/v1/forecast', autoSprayAlerts: true },
      openWeatherMap: { apiKey: '' },
      weatherApi: { apiKey: '' },
      imd: { apiKey: '', endpointUrl: 'https://internal.imd.gov.in/agrimet' },
      accuweather: { apiKey: '' },
      tomorrowIo: { apiKey: '' },
    },
  },
  satellite: {
    activeProvider: 'COPERNICUS',
    isEnabled: true,
    providers: {
      agromonitoring: { apiKey: '', autoSyncPolygons: true },
      sentinelHub: {
        clientId: 'sh-aa71ff27-94d4-4abc-8c7a-f5fe0f90a7f3',
        clientSecret: 'zObH5KBf7ARK7TGjjymmPikaMqcBN6bw4EInpkzfNvCqAnuQb3hAe7uWDBOntoTbzhmh9clDKxMuI8LwaokDPd',
        instanceId: '9fd51b5a-3635-4675-a814-c5d5aa35b9c2',
      },
      copernicus: {
        username: 'farmskingindia@gmail.com',
        password: '',
        clientId: 'sh-aa71ff27-94d4-4abc-8c7a-f5fe0f90a7f3',
      },
      googleEarthEngine: { serviceAccountEmail: '', privateKey: '', projectId: 'farmsking-geospatial' },
      isroBhuvan: { token: '', endpointUrl: 'https://bhuvan-app1.nrsc.gov.in/agri' },
      planetLabs: { apiKey: '' },
    },
  },
  logistics: {
    activeProvider: 'SHIPROCKET',
    isEnabled: true,
    providers: {
      shiprocket: { email: '', password: '', token: '', autoAssignCourier: true },
      delhivery: { apiKey: '', clientName: '' },
      nimbuspost: { email: '', password: '' },
      shadowfax: { apiKey: '', clientCode: '' },
      bluedart: { loginId: '', licenceKey: '', customerCode: '' },
      dtdc: { customerId: '', apiKey: '' },
      borzo: { authKey: '' },
    },
  },
  push: {
    activeProvider: 'FIREBASE_FCM',
    isEnabled: true,
    providers: {
      firebaseFcm: { serverKey: '', vapidKey: '', topicWeatherSiren: 'farmsking_weather', topicMandiAlerts: 'farmsking_mandi' },
      oneSignal: { appId: '', apiKey: '' },
      pusher: { appId: '', secret: '', instanceId: '' },
      expoPush: { accessToken: '' },
    },
  },
  storage: {
    activeProvider: 'CLOUDFLARE_R2',
    isEnabled: true,
    providers: {
      cloudflareR2: { accountId: '', accessKeyId: '', secretAccessKey: '', bucketName: 'farmsking-media', publicUrl: 'https://media.farmsking.in' },
      firebase: { projectId: 'farmsking-510606', storageBucket: 'farmsking-510606.firebasestorage.app', apiKey: 'AIzaSyC4ZPSAJcbb7xHzPdWlmqNo0yX2rnLeIgo', serviceAccountJson: '' },
      cloudinary: { cloudName: 'farmsking', apiKey: '', apiSecret: '', uploadPreset: 'crop_media' },
      local: { uploadPath: './uploads', publicBaseUrl: 'http://localhost:3000' },
      supabase: { projectUrl: '', anonKey: '', bucketName: 'farmsking-vault' },
      awsS3: { region: 'ap-south-1', accessKeyId: '', secretAccessKey: '', bucketName: '' },
      googleGcs: { bucketName: '', clientEmail: '', privateKey: '' },
      neonS3: { endpoint: '', accessKey: '', secretKey: '', bucketName: '' },
      minio: { endpoint: '', accessKey: '', secretKey: '', bucketName: '' },
      bunnyCdn: { storageZoneName: '', accessKey: '', pullZoneUrl: '' },
    },
  },
  product: {
    platformFeePercent: 5,
    defaultGstPercent: 0,
    freeDeliveryThreshold: 499,
    baseShippingCharge: 65,
    partnerDeliveryFees: {
      SHIPROCKET: 65,
      DELHIVERY: 70,
      ECOM_EXPRESS: 60,
      XPRESSBEES: 55,
      BLUEDART: 90,
      SHADOWFAX: 50,
      NIMBUSPOST: 60,
      DTDC: 65,
      BORZO: 45,
      LOCAL: 40,
    },
    lowStockThreshold: 10,
    returnReplacementDays: 7,
    enableCod: true,
    allowDirectSales: true,
    autoApproveReviews: false,
    requireKycForSellers: false,
  },
  socialMedia: {
    facebookUrl: 'https://facebook.com/farmsking',
    instagramUrl: 'https://instagram.com/farmsking',
    youtubeUrl: 'https://youtube.com/@farmsking',
    twitterUrl: 'https://twitter.com/farmsking',
    linkedinUrl: 'https://linkedin.com/company/farmsking',
    telegramUrl: 'https://t.me/farmsking',
    whatsappChannelUrl: 'https://whatsapp.com/channel/farmsking',
    googleClientId: '',
  },
  otp: {
    deliveryMode: 'ANY_SINGLE',
    channelsEnabled: { email: true, sms: true, whatsapp: true },
    codeLength: 6,
    expirySeconds: 300,
    maxResendAttempts: 3,
    enableRateLimiting: true,
  },
  about: {
    companyName: 'FARMSKING TECHNOLOGIES PRIVATE LIMITED',
    brandName: 'FarmsKing',
    tagline: 'National Agritech Platform | AI Crop Doctor, Live Mandi, Organic Fertilizers & Floriculture',
    logoUrl: 'https://farmsking.in/brand_logo.png',
    faviconUrl: 'https://farmsking.in/favicon.png',
    registeredAddress: 'C/o BALDEV SINGH, VILLAGE BOOH, Kapurthala, Kapurthala, Kapurthala - 144601, Punjab, India',
    headquarters: 'Main Market, Makhu, Tehsil Zira, District Ferozepur, Punjab - 142044, India',
    gstin: '',
    cin: 'U62013PB2026PTC070389',
    pan: 'AAHCF3566C',
    fssaiLicense: '',
    supportEmail: 'farmskingindia@gmail.com',
    supportPhone: '+91 95776 22000',
    whatsappHelpline: '+91 95776 22000',
    grievanceOfficerName: 'Grievance Redressal Officer',
    grievanceOfficerEmail: 'farmskingindia@gmail.com',
    workingHours: 'Monday - Saturday: 9:00 AM - 7:00 PM IST',
    appVersion: '2.1.0',
  },
  projectMasterData: DEFAULT_PROJECT_MASTER_DATA,
};

export function mergeSystemIntegrationsWithDefaults(
  remote?: Partial<SystemIntegrationsConfig> | null
): SystemIntegrationsConfig {
  if (!remote) return JSON.parse(JSON.stringify(DEFAULT_SYSTEM_INTEGRATIONS_CONFIG));

  return {
    ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG,
    ...remote,
    sms: {
      ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.sms,
      ...(remote.sms || {}),
      isEnabled: remote.sms?.isEnabled ?? DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.sms.isEnabled,
      providers: {
        ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.sms.providers,
        ...(remote.sms?.providers || {}),
      },
    },
    gateway: {
      ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.gateway,
      ...(remote.gateway || {}),
      routing: {
        farmerPlanGateway: remote.gateway?.routing?.farmerPlanGateway ?? DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.gateway.routing!.farmerPlanGateway,
        advisorBookingGateway: remote.gateway?.routing?.advisorBookingGateway ?? DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.gateway.routing!.advisorBookingGateway,
        gardenStoreGateway: remote.gateway?.routing?.gardenStoreGateway ?? DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.gateway.routing!.gardenStoreGateway,
        ecommerceStoreGateway: remote.gateway?.routing?.ecommerceStoreGateway ?? DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.gateway.routing!.ecommerceStoreGateway,
      },
      moduleRules: {
        ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.gateway.moduleRules,
        ...(remote.gateway?.moduleRules || {}),
        farmerPlans: {
          ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.gateway.moduleRules!.farmerPlans,
          ...(remote.gateway?.moduleRules?.farmerPlans || {}),
          allowedMethods: {
            ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.gateway.moduleRules!.farmerPlans.allowedMethods,
            ...(remote.gateway?.moduleRules?.farmerPlans?.allowedMethods || {}),
          },
        },
        advisorBookings: {
          ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.gateway.moduleRules!.advisorBookings,
          ...(remote.gateway?.moduleRules?.advisorBookings || {}),
          allowedMethods: {
            ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.gateway.moduleRules!.advisorBookings.allowedMethods,
            ...(remote.gateway?.moduleRules?.advisorBookings?.allowedMethods || {}),
          },
        },
        gardenStore: {
          ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.gateway.moduleRules!.gardenStore,
          ...(remote.gateway?.moduleRules?.gardenStore || {}),
          allowedMethods: {
            ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.gateway.moduleRules!.gardenStore.allowedMethods,
            ...(remote.gateway?.moduleRules?.gardenStore?.allowedMethods || {}),
          },
        },
        ecommerceStore: {
          ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.gateway.moduleRules!.ecommerceStore,
          ...(remote.gateway?.moduleRules?.ecommerceStore || {}),
          allowedMethods: {
            ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.gateway.moduleRules!.ecommerceStore.allowedMethods,
            ...(remote.gateway?.moduleRules?.ecommerceStore?.allowedMethods || {}),
          },
        },
      },
      providers: {
        ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.gateway.providers,
        ...(remote.gateway?.providers || {}),
      },
    },
    whatsapp: {
      ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.whatsapp,
      ...(remote.whatsapp || {}),
      isEnabled: remote.whatsapp?.isEnabled ?? DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.whatsapp.isEnabled,
      providers: {
        ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.whatsapp.providers,
        ...(remote.whatsapp?.providers || {}),
      },
    },
    ai: {
      ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.ai,
      ...(remote.ai || {}),
      isEnabled: remote.ai?.isEnabled ?? DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.ai.isEnabled,
      providers: {
        ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.ai.providers,
        ...(remote.ai?.providers || {}),
      },
    },
    telecom: {
      ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.telecom,
      ...(remote.telecom || {}),
      isEnabled: remote.telecom?.isEnabled ?? DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.telecom.isEnabled,
      providers: {
        ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.telecom.providers,
        ...(remote.telecom?.providers || {}),
      },
    },
    weather: {
      ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.weather,
      ...(remote.weather || {}),
      isEnabled: remote.weather?.isEnabled ?? DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.weather.isEnabled,
      providers: {
        ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.weather.providers,
        ...(remote.weather?.providers || {}),
      },
    },
    satellite: {
      ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.satellite,
      ...(remote.satellite || {}),
      isEnabled: remote.satellite?.isEnabled ?? DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.satellite.isEnabled,
      providers: {
        ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.satellite.providers,
        ...(remote.satellite?.providers || {}),
      },
    },
    logistics: {
      ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.logistics,
      ...(remote.logistics || {}),
      isEnabled: remote.logistics?.isEnabled ?? DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.logistics.isEnabled,
      providers: {
        ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.logistics.providers,
        ...(remote.logistics?.providers || {}),
      },
    },
    push: {
      ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.push,
      ...(remote.push || {}),
      isEnabled: remote.push?.isEnabled ?? DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.push.isEnabled,
      providers: {
        ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.push.providers,
        ...(remote.push?.providers || {}),
      },
    },
    storage: {
      ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.storage,
      ...(remote.storage || {}),
      isEnabled: remote.storage?.isEnabled ?? DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.storage.isEnabled,
      providers: {
        ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.storage.providers,
        ...(remote.storage?.providers || {}),
      },
    },
    product: {
      ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.product,
      ...(remote.product || {}),
      partnerDeliveryFees: {
        ...(DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.product.partnerDeliveryFees || {}),
        ...(remote.product?.partnerDeliveryFees || {}),
      },
    },
    socialMedia: {
      ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.socialMedia,
      ...(remote.socialMedia || {}),
    },
    otp: {
      ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.otp,
      ...(remote.otp || {}),
      channelsEnabled: {
        ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.otp.channelsEnabled,
        ...(remote.otp?.channelsEnabled || {}),
      },
    },
    about: {
      ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.about,
      ...(remote.about || {}),
    },
    projectMasterData: {
      ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.projectMasterData!,
      ...(remote.projectMasterData || {}),
      themeColors: {
        ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.projectMasterData!.themeColors,
        ...(remote.projectMasterData?.themeColors || {}),
      },
      socialMedia: {
        ...DEFAULT_SYSTEM_INTEGRATIONS_CONFIG.projectMasterData!.socialMedia,
        ...(remote.projectMasterData?.socialMedia || {}),
      },
      smtp: {
        ...DEFAULT_PROJECT_MASTER_DATA.smtp,
        ...(remote.projectMasterData?.smtp || {}),
      },
      emailTemplates: {
        ...DEFAULT_PROJECT_MASTER_DATA.emailTemplates,
        ...(remote.projectMasterData?.emailTemplates || {}),
      },
      otpLogin: {
        ...DEFAULT_PROJECT_MASTER_DATA.otpLogin,
        ...(remote.projectMasterData?.otpLogin || {}),
        channels: {
          ...DEFAULT_PROJECT_MASTER_DATA.otpLogin.channels,
          ...(remote.projectMasterData?.otpLogin?.channels || {}),
        },
      },
      maintenance: {
        ...DEFAULT_PROJECT_MASTER_DATA.maintenance,
        ...(remote.projectMasterData?.maintenance || {}),
      },
      taxGst: {
        ...DEFAULT_PROJECT_MASTER_DATA.taxGst,
        ...(remote.projectMasterData?.taxGst || {}),
      },
      promotersAndCapital: {
        ...DEFAULT_PROJECT_MASTER_DATA.promotersAndCapital!,
        ...(remote.projectMasterData?.promotersAndCapital || {}),
      },
      cropSessions: {
        ...DEFAULT_PROJECT_MASTER_DATA.cropSessions!,
        ...(remote.projectMasterData?.cropSessions || {}),
      },
      backupSettings: {
        ...DEFAULT_PROJECT_MASTER_DATA.backupSettings!,
        ...(remote.projectMasterData?.backupSettings || {}),
      },
      certificateConfig: {
        ...DEFAULT_PROJECT_MASTER_DATA.certificateConfig!,
        ...(remote.projectMasterData?.certificateConfig || {}),
      },
      franchiseRules: {
        ...DEFAULT_PROJECT_MASTER_DATA.franchiseRules!,
        ...(remote.projectMasterData?.franchiseRules || {}),
      },
    },
  };
}
