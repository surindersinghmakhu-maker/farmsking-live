export type Role =
  | 'FARMER'
  | 'ADVISOR'
  | 'GARDENER'
  | 'CUSTOMER'
  | 'AGENT'
  | 'ADMIN'
  | 'SUPER_ADMIN'
  | 'MANAGER'
  | 'SUPERVISOR'
  | 'SELLER'
  | 'OPERATOR'
  | 'LABOUR'
  | 'TECHNICAL_TRAINER'
  | 'TRADER';
export type AdvisorType = 'FARM' | 'GARDEN';
export type AreaUnit = 'ACRE' | 'HECTARE' | 'BIGHA' | 'GUNTA';
export type SoilType =
  | 'ALLUVIAL'
  | 'BLACK'
  | 'RED'
  | 'LATERITE'
  | 'SANDY'
  | 'CLAY'
  | 'LOAMY'
  | 'SALINE_ALKALINE';
export type WaterType = 'BOREWELL_TUBEWELL' | 'CANAL' | 'RIVER' | 'POND_LAKE' | 'RAINFED' | 'TAP_MUNICIPAL';
export type SprayTankSizeL = 15 | 20 | 25;
export type CropStatus = 'PLANNED' | 'ACTIVE' | 'HARVESTING' | 'COMPLETED' | 'FAILED';
export type CropCategory =
  | 'FLOWERS'
  | 'VEGETABLES'
  | 'FRUITS'
  | 'GRAINS'
  | 'PULSES'
  | 'SPICES'
  | 'CASH_CROP'
  | 'OTHER';
export type PaymentMode = 'CASH' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE' | 'CARD' | 'CREDIT' | 'OTHER';

export interface User {
  id: string;
  kingId?: string | null;
  mobile: string;
  role: Role;
  /** Every role this account has ever been granted — `role` is just the current/primary one. */
  roles?: Role[];
  deactivatedRoles?: Role[];
  name: string;
  email?: string | null;
  isEmailVerified?: boolean | null;
  isPhoneVerified?: boolean;
  pendingEmail?: string | null;
  googleId?: string | null;
  village?: string | null;
  district?: string | null;
  state?: string | null;
  pincode?: string | null;
  postOffice?: string | null;
  preferredLanguage: string;
  notificationsEnabled?: boolean;
  whatsappGroupEnabled?: boolean;
  whatsappGroupJid?: string | null;
  weatherAlertMinTempC?: number | null;
  weatherAlertMaxTempC?: number | null;
  weatherAlertRainEnabled?: boolean;
  morningWeatherAlertEnabled?: boolean;
  dailyLabourAlertEnabled?: boolean;
  cropWeatherAlertEnabled?: boolean;
  photoUrl?: string | null;
  referredById?: string | null;
  referralWelcomeCouponCode?: string | null;
  sprayTankSizeL?: SprayTankSizeL | null;
  soilType?: SoilType | null;
  waterType?: WaterType | null;
  upiId?: string | null;
  locationPreference?: string | null;
  gpsLat?: string | null;
  gpsLng?: string | null;
  billPrintingAddress?: string | null;
  isSeniorDoctor?: boolean | null;
  farmName?: string | null;
  farmAddress?: string | null;
  farmMobile?: string | null;
  nurseryPlanTier?: 'BASIC' | 'PRO' | string | null;
  nurseryPlanActivatedAt?: string | null;
  nurseryPlanExpiresAt?: string | null;
  specialization?: string | null;
  bio?: string | null;
  yearsExperience?: number | null;
  advisorType?: AdvisorType | null;
  feePerConsultation?: number | null;
  feePerCropSeason?: number | null;
  feeVipMonthly?: number | null;
  specializedCrops?: string[] | null;
  employerFarmerId?: string | null;
  employerFarmer?: {
    id: string;
    name: string;
    kingId?: string | null;
    mobile: string;
    village?: string | null;
    farmName?: string | null;
  } | null;
  supervisorPermissions?: string[];
  supervisorFeaturesConfig?: SupervisorFeaturesConfig | null;
  createdAt: string;
}

export interface FeaturePermission {
  view: boolean;
  entry: boolean;
}

export interface SupervisorFeaturesConfig {
  sales?: FeaturePermission;
  labour?: FeaturePermission;
  spray?: FeaturePermission;
  purchases?: FeaturePermission;
  crops?: FeaturePermission;
  advisory?: FeaturePermission;
}

export interface SupervisorRequest {
  id: string;
  farmerId: string;
  supervisorId: string;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED' | 'RESIGNED';
  featuresConfig: SupervisorFeaturesConfig;
  note?: string | null;
  farmerName?: string;
  farmerKingId?: string;
  farmerMobile?: string;
  farmerVillage?: string;
  farmerFarmName?: string;
  supervisorName?: string;
  supervisorKingId?: string;
  supervisorMobile?: string;
  createdAt: string;
  respondedAt?: string | null;
}

export interface FarmerProfileStatus {
  profileComplete: boolean;
  missingFields: ('photoUrl' | 'sprayTankSizeL' | 'soilType' | 'waterType')[];
  profile: {
    photoUrl: string | null;
    sprayTankSizeL: SprayTankSizeL | null;
    soilType: SoilType | null;
    waterType: WaterType | null;
  };
}

export interface SessionMeta {
  sessionId: string;
  totalActiveSessions: number;
  hasMultipleLogins: boolean;
  warningMessage?: string;
  evictedOldest: boolean;
}

export interface AuthResponse {
  accessToken: string;
  user: User;
  sessionMeta?: SessionMeta;
}

export type OperatorPermission = 'VIEW_ORDERS' | 'VIEW_COUPONS' | 'VIEW_USERS' | 'VIEW_WALLETS' | 'VIEW_FARMER_PLANS';

export interface AdminUser {
  id: string;
  kingId?: string | null;
  mobile: string;
  role: Role;
  roles?: Role[];
  deactivatedRoles?: Role[];
  name: string;
  email?: string | null;
  isEmailVerified?: boolean | null;
  isPhoneVerified?: boolean;
  pendingEmail?: string | null;
  village?: string | null;
  district?: string | null;
  state?: string | null;
  preferredLanguage: string;
  photoUrl?: string | null;
  advisorType?: AdvisorType | null;
  feePerConsultation?: number | null;
  feePerCropSeason?: number | null;
  feeVipMonthly?: number | null;
  specializedCrops?: string[] | null;
  operatorPermissions?: OperatorPermission[];
  createdAt: string;
  deletedAt?: string | null;
  // Advisor-only
  specialization?: string | null;
  bio?: string | null;
  yearsExperience?: number | null;
  qualification?: string | null;
  profileTitle?: string | null;
  isSeniorDoctor?: boolean;
  seniorDoctorId?: string | null;
  doctorConsultationFee?: number | null;
  // Farmer-only
  sprayTankSizeL?: SprayTankSizeL | null;
  soilType?: SoilType | null;
  waterType?: WaterType | null;
  // Agent / Advisor payout profile
  alternativeMobile?: string | null;
  panNumber?: string | null;
  upiId?: string | null;
  farmName?: string | null;
  farmAddress?: string | null;
  farmMobile?: string | null;
  nurseryPlanTier?: 'BASIC' | 'PRO' | string | null;
  nurseryPlanActivatedAt?: string | null;
  nurseryPlanExpiresAt?: string | null;
  bankAccountNumber?: string | null;
  bankIfsc?: string | null;
  bankAccountHolderName?: string | null;
}

export interface ListUsersResponse {
  items: AdminUser[];
  total: number;
  page: number;
  limit: number;
}

export interface Farm {
  id: string;
  ownerId: string;
  name: string;
  village?: string | null;
  district?: string | null;
  state?: string | null;
  totalArea: number;
  areaUnit: AreaUnit;
  soilType?: string | null;
  irrigationSource?: string | null;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Plot {
  id: string;
  farmId: string;
  name: string;
  area: number;
  areaUnit: AreaUnit;
  soilType?: string | null;
  irrigationType?: string | null;
  waterSource?: string | null;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseCategory {
  id: string;
  key: string;
  labelEn: string;
  labelHi: string;
  icon?: string | null;
  isSystem: boolean;
  isActive: boolean;
  sortOrder: number;
}

export interface Expense {
  id: string;
  farmId: string;
  plotId?: string | null;
  cropCycleId?: string | null;
  cropCycle?: { id: string; cropName: string } | null;
  categoryId: string;
  category: ExpenseCategory;
  machineryId?: string | null;
  partyId?: string | null;
  amount: string;
  expenseDate: string;
  paymentMode?: PaymentMode | null;
  vendorName?: string | null;
  description?: string | null;
  quantity?: number | null;
  unit?: string | null;
  receiptPhotoUrl?: string | null;
  recordedById: string;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type AdvisorAssignmentStatus = 'PENDING' | 'ACTIVE' | 'REVOKED';
export type SubscriptionPlanStatus = 'PENDING' | 'ACTIVE' | 'REJECTED' | 'CANCELLED' | 'EXPIRED';

export interface AdvisorPlan {
  id: string;
  name: string;
  description?: string | null;
  price: string;
  billingCycle: string;
  isActive: boolean;
}

export interface FarmerBasic {
  id: string;
  kingId?: string | null;
  name: string;
  mobile: string;
  village?: string | null;
  district?: string | null;
  state?: string | null;
  photoUrl?: string | null;
  specialization?: string | null;
  bio?: string | null;
  yearsExperience?: number | null;
  sprayTankSizeL?: SprayTankSizeL | null;
  soilType?: SoilType | null;
  waterType?: WaterType | null;
  farmerPlan?: { plan: 'FREE' | 'BASIC' | 'STANDARD' | 'PREMIUM'; endDate: string | null; expiredAt: string | null } | null;
  rating?: number | null;
  ratingCount?: number;
  ratingLabel?: string;
}

export interface AvailableAdvisor {
  id: string;
  name: string;
  kingId?: string | null;
  role?: Role;
  photoUrl?: string | null;
  specialization?: string | null;
  bio?: string | null;
  yearsExperience?: number | null;
  village?: string | null;
  district?: string | null;
  state?: string | null;
  activeFarmerCount: number;
  isSeniorDoctor?: boolean | null;
  seniorDoctorId?: string | null;
  doctorConsultationFee?: number | null;
  feePerConsultation?: number | null;
  feePerCropSeason?: number | null;
  feeVipMonthly?: number | null;
  monthlyIncludedCrops?: number;
  feeAdditionalCropMonthly?: number | null;
  specializedCategories?: string[];
  specializedCrops?: string[];
  allCropsSelected?: boolean;
  singleConsultationPlanEnabled?: boolean;
  cropSeasonPlanEnabled?: boolean;
  monthlyPlanEnabled?: boolean;
  availablePlans?: {
    monthly: boolean;
    perCrop: boolean;
    singleConsultation: boolean;
  };
  monthlySubPlans?: Array<{
    tier: 1 | 2 | 3;
    name: string;
    fee: number;
    cropsLimit: number;
    features?: string;
  }>;
  qualification?: string | null;
  profileTitle?: string | null;
  rating?: number | null;
  ratingCount?: number;
  ratingLabel?: string;
  quota?: {
    hasActiveMonthlySubscription: boolean;
    activeSubscriptionId?: string | null;
    subscriptionEndDate?: string | null;
    quotaStatus: 'INCLUDED_FREE' | 'ADDITIONAL_CROP_FEE' | 'NOT_SUBSCRIBED';
    monthlyIncludedCrops: number;
    activeCropsUnderAdvisor: number;
    freeSlotsRemaining: number;
    additionalCropFee: number;
  };
}

export interface AdvisorSubscription {
  id: string;
  farmerId: string;
  planId: string;
  plan: AdvisorPlan;
  status: SubscriptionPlanStatus;
  requestedAt: string;
  approvedAt?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  cancelledAt?: string | null;
  notes?: string | null;
}

export interface AdvisorAssignment {
  id: string;
  advisorId: string;
  farmerId: string;
  status: AdvisorAssignmentStatus;
  startDate: string;
  endDate?: string | null;
  advisor?: FarmerBasic;
  farmer?: FarmerBasic;
  subscription?: AdvisorSubscription;
}

export interface FarmerStats {
  total: number;
  active: number;
  inactive: number;
}

export interface FarmerDetail {
  farmer: FarmerBasic & {
    createdAt: string;
    farms: (Farm & { plots: (Plot & { cropCycles: CropCycle[] })[] })[];
  };
  assignment: AdvisorAssignment;
  isExpired: boolean;
}

export interface CropCycle {
  id: string;
  cropId?: string | null;
  plotId: string;
  plot?: {
    id: string;
    name: string;
    farmId?: string;
    area?: number | null;
    areaUnit?: AreaUnit | string | null;
    soilType?: string | null;
    irrigationType?: string | null;
    waterSource?: string | null;
    waterQuality?: string | null;
    notes?: string | null;
    farm?: any;
  } | null;
  category?: CropCategory | null;
  cropName: string;
  name?: string | null;
  variety?: string | null;
  area?: number | null;
  plantCount?: number | null;
  sowingDate?: string | null;
  transplantDate?: string | null;
  expectedHarvestDate?: string | null;
  actualHarvestDate?: string | null;
  status: CropStatus;
  stage: 'PLANTATION' | 'VEGETATIVE' | 'FLOWERING' | 'HARVESTING' | 'COMPLETED';
  unit?: string | null;
  harvestType?: 'ONE_TIME' | 'CONTINUOUS';
  notes?: string | null;
  assignedSchedule?: string | null;
  assignedAdvisorId?: string | null;
  hiringModel?: 'PAY_PER_CONSULTATION' | 'PER_CROP' | 'MONTHLY_SUBSCRIPTION' | null;
  subscriptionId?: string | null;
  assignedAdvisor?: {
    id: string;
    kingId?: string | null;
    name: string;
    photoUrl?: string | null;
    mobile?: string | null;
    specialization?: string | null;
    qualification?: string | null;
    profileTitle?: string | null;
    feePerConsultation?: number | null;
    feePerCropSeason?: number | null;
    feeVipMonthly?: number | null;
    monthlyIncludedCrops?: number;
    feeAdditionalCropMonthly?: number | null;
  } | null;
  advisorReviewStatus?: 'NONE' | 'PENDING' | 'ACCEPTED';
  submittedToAdvisorAt?: string | null;
  advisorAcceptedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Shape returned by GET /crops/advisor/pending and /crops/advisor/accepted — includes the owning farm & farmer. */
export interface AdvisorReviewCropCycle extends CropCycle {
  plot: {
    id: string;
    name: string;
    farmId: string;
    area?: number | null;
    areaUnit?: AreaUnit | string | null;
    soilType?: string | null;
    irrigationType?: string | null;
    waterSource?: string | null;
    waterQuality?: string | null;
    farm: {
      id: string;
      name: string;
      totalArea?: number;
      areaUnit?: AreaUnit | string | null;
      soilType?: string | null;
      irrigationSource?: string | null;
      ownerId: string;
      owner: {
        name: string;
        mobile: string;
        village?: string | null;
        district?: string | null;
        state?: string | null;
        sprayTankSizeL?: number | null;
        soilType?: SoilType | string | null;
        waterType?: WaterType | string | null;
      };
    };
  };
}

export type PartyLedgerEntryType = 'SALE_CREDIT' | 'SALE_PAYMENT' | 'EXPENSE_CREDIT' | 'EXPENSE_PAYMENT';

export interface Party {
  id: string;
  ownerId: string;
  name: string;
  address?: string | null;
  mobile?: string | null;
  balance: number;
  createdAt: string;
  lastTransactionAt?: string;
}

export interface PartyLedgerEntry {
  id: string;
  partyId: string;
  type: PartyLedgerEntryType;
  amount: string;
  reason: string;
  expenseId?: string | null;
  saleBillId?: string | null;
  paymentReceiptId?: string | null;
  createdAt: string;
}

export interface PartyStatement {
  party: Omit<Party, 'balance'>;
  balance: number;
  entries: PartyLedgerEntry[];
}

/** Shape returned by GET /crops/mine — includes just the owning plot (not the whole farm). */
export interface MyCropCycle extends CropCycle {
  plot: { id: string; name: string; farmId: string; area?: number | null; areaUnit?: AreaUnit; irrigationType?: string | null; notes?: string | null };
}

export type SprayType = 'PESTICIDE' | 'FUNGICIDE' | 'HERBICIDE' | 'INSECTICIDE' | 'GROWTH_REGULATOR' | 'OTHER';
export type SprayScheduleStatus = 'PENDING' | 'COMPLETED' | 'SKIPPED' | 'OVERDUE';

export interface SprayScheduleItem {
  id: string;
  cropCycleId: string;
  scheduledDate: string;
  sprayType?: SprayType | null;
  recommendedProduct?: string | null;
  dosageInstructions?: string | null;
  alternativeOption?: string | null;
  alternativeOption2?: string | null;
  createdByAdvisorId: string;
  status: SprayScheduleStatus;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SprayProductCatalogItem {
  id: string;
  name: string;
  sprayType?: SprayType | null;
}

export interface SprayItemTemplate {
  id: string;
  advisorId: string;
  advisor?: { id: string; name: string; kingId: string | null };
  item: string;
  sprayType?: SprayType | null;
  dose?: string | null;
  alternative1?: string | null;
  alternative2?: string | null;
  photoUrl?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ActivityType = 'IRRIGATION' | 'FERTILIZER' | 'SPRAY' | 'MONITORING' | 'HARVEST' | 'OTHER';
export type ActivityStatus = 'PENDING' | 'COMPLETED' | 'SKIPPED' | 'OVERDUE';

export interface CropActivitySchedule {
  id: string;
  cropCycleId: string;
  activityType: ActivityType;
  title: string;
  description?: string | null;
  scheduledDate: string;
  status: ActivityStatus;
  completedAt?: string | null;
  completedById?: string | null;
  createdByAdvisorId: string;
  createdByAdvisor?: { id: string; name: string; role: string } | null;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
  cropCycle?: {
    id: string;
    cropName: string;
    plot?: {
      id: string;
      name: string;
      farm?: { id: string; name: string; owner?: { id: string; name: string; mobile: string } };
    };
  };
}

export type CropProblemSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type CropProblemStatus = 'REPORTED' | 'UNDER_REVIEW' | 'ADVISOR_RESPONDED' | 'RESOLVED' | 'CLOSED';

export interface CropProblemPhoto {
  id: string;
  cropProblemId: string;
  photoUrl: string;
  caption?: string | null;
  uploadedAt: string;
}

export interface CropProblem {
  id: string;
  cropCycleId: string;
  reportedById: string;
  title: string;
  workType?: string;
  unit?: string;
  quantity?: number;
  rate?: number;
  description: string;
  severity?: CropProblemSeverity | null;
  status: CropProblemStatus;
  isOneTimeAppointment?: boolean;
  appointmentFee?: number | null;
  assignedAdvisorId?: string | null;
  advisorResponse?: string | null;
  diagnosis?: string | null;
  recommendedProduct?: string | null;
  farmerRating?: number | null;
  farmerFeedback?: string | null;
  followUpDate?: string | null;
  doseCompleted?: boolean;
  resolvedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  photos: CropProblemPhoto[];
  reportedBy?: { id: string; name: string; mobile: string; sprayTankSizeL?: number | null };
  assignedAdvisor?: { id: string; name: string; mobile: string };
  cropCycle?: {
    id: string;
    cropName: string;
    variety?: string | null;
    stage?: string | null;
    sowingDate?: string | null;
    notes?: string | null;
    plot?: { id: string; name: string; farmId: string };
    spraySchedules?: Array<{ id: string; title?: string; pesticideName?: string; scheduledDate?: string; status?: string }>;
    fertilizerUsages?: Array<{ id: string; fertilizerName?: string; quantityKg?: number; applicationDate?: string }>;
    irrigationRecords?: Array<{ id: string; method?: string; durationHours?: number; irrigationDate?: string }>;
  };
}

export type NotificationType =
  | 'SPRAY_REMINDER'
  | 'PAYMENT_DUE'
  | 'ADVISOR_MESSAGE'
  | 'CROP_PROBLEM_UPDATE'
  | 'MARKET_RATE_ALERT'
  | 'SYSTEM';

export interface AppNotification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  data?: Record<string, unknown> | null;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
}

export type DiscountValueType = 'PERCENTAGE' | 'FIXED';

export interface Coupon {
  id: string;
  code: string;
  businessPartnerId: string;
  businessPartner?: { id: string; name: string; mobile: string };
  commissionType: DiscountValueType;
  commissionValue: string;
  commissionMaxCap?: string | null;
  discountType: DiscountValueType;
  discountValue: string;
  discountMaxCap?: string | null;
  minOrderAmount?: string | null;
  kind?: 'GENERIC' | 'PERSONAL_INVITE' | 'PARTNER_REFERRAL' | 'REFERRAL_WELCOME';
  expiresAt: string;
  usageLimit: number;
  usedCount: number;
  isActive: boolean;
  createdAt: string;
}

export interface CouponRedemption {
  id: string;
  couponId: string;
  customerId?: string | null;
  customer?: { id: string; name: string; mobile: string } | null;
  orderId?: string | null;
  orderAmount: string;
  discountAmount: string;
  commissionAmount: string;
  creditedAt?: string | null;
  redeemedAt: string;
}

export type WalletTransactionType = 'CREDIT' | 'DEBIT';

export interface WalletTransaction {
  id: string;
  userId: string;
  type: WalletTransactionType;
  amount: string;
  reason: string;
  createdAt: string;
  /** The farmer whose action (e.g. a membership coupon redemption) triggered this transaction, when applicable. */
  relatedUser?: { id: string; name: string; kingId: string | null; mobile: string } | null;
}

export interface MyWallet {
  balance: number;
  welcomeEarnings?: number;
  referralEarnings?: number;
  commissionEarnings?: number;
  transactions: WalletTransaction[];
}

export type WithdrawalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface WithdrawalRequest {
  id: string;
  businessPartnerId: string;
  businessPartner?: { id: string; name: string; mobile: string; kingId?: string | null; upiId?: string | null; bankAccountNumber?: string | null; bankIfsc?: string | null };
  requestedAmount: string;
  approvedAmount?: string | null;
  status: WithdrawalStatus;
  requestedAt: string;
  processedAt?: string | null;
  notes?: string | null;
  partnerWallet?: {
    balance: number;
    totalCredit: number;
    totalDebit: number;
    welcomeEarnings: number;
    referralEarnings: number;
    commissionEarnings: number;
  };
}

export interface Product {
  id: string;
  name: string;
  description?: string | null;
  category?: string | null;
  categorySlug?: string | null;
  usageTypes?: string[];
  unit: string;
  price: string;
  imageUrl?: string | null;
  stockQty: number;
  isActive: boolean;
  isTopSeller?: boolean;
  rating?: number;
  createdAt: string;
  updatedAt: string;
}

export type OrderStatus = 'PLACED' | 'CONFIRMED' | 'PACKING' | 'PACKED' | 'DISPATCHED' | 'DELIVERED' | 'CANCELLED';

export interface CustomerOrderItem {
  id: string;
  orderId: string;
  productId?: string | null;
  product?: { id: string; name: string; imageUrl?: string | null } | null;
  productName: string;
  quantity: number;
  price: string;
}

export type OrderPaymentMode = 'COD' | 'ONLINE';
export type OrderPaymentStatus = 'UNPAID' | 'PENDING' | 'PAID' | 'FAILED';

export interface CustomerOrder {
  id: string;
  customerId: string;
  customer?: { id: string; name: string; mobile: string };
  orderNumber: string;
  totalAmount: string;
  status: OrderStatus;
  deliveryAddress?: string | null;
  orderDate: string;
  deliveryDate?: string | null;
  packedById?: string | null;
  packedBy?: { id: string; name: string } | null;
  packedAt?: string | null;
  dispatchedById?: string | null;
  dispatchedBy?: { id: string; name: string } | null;
  dispatchedAt?: string | null;
  courierName?: string | null;
  trackingId?: string | null;
  cancelledAt?: string | null;
  couponId?: string | null;
  discountAmount?: string | null;
  paymentMode: OrderPaymentMode;
  paymentStatus: OrderPaymentStatus;
  phonepeMerchantOrderId?: string | null;
  phonepePaymentState?: string | null;
  items: CustomerOrderItem[];
}

export type WeatherTipTrigger = 'HIGH_TEMPERATURE' | 'RAIN' | 'COLD';

export interface WeatherTipTemplate {
  id: string;
  title: string;
  message: string;
  triggerType: WeatherTipTrigger;
  thresholdC?: number | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  receiverId: string;
  content: string;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
}

export interface ChatConversation {
  partner: { id: string; kingId?: string | null; name: string; mobile: string; photoUrl?: string | null };
  lastMessage: ChatMessage | null;
  unreadCount: number;
  isOnline: boolean;
}

export interface PlanRenewalCoupon {
  id: string;
  code: string;
  daysGranted: number;
  assignedFarmerId?: string | null;
  assignedFarmer?: { id: string; name: string; mobile: string } | null;
  assignedAdvisorId?: string | null;
  assignedAdvisor?: { id: string; name: string; mobile: string } | null;
  isUsed: boolean;
  usedAt?: string | null;
  bonusDayApplied: boolean;
  createdAt: string;
}

export interface LabourWorker {
  id: string;
  farmerId: string;
  farmId?: string | null;
  userId?: string | null;
  name: string;
  mobile?: string | null;
  address?: string | null;
  photoUrl?: string | null;
  hasKingId?: boolean;
  relation?: string | null;
  defaultRate?: number | null;
  defaultUnit?: string | null; // HOURLY, DAILY, LUMPSUM
  notes?: string | null;
  totalEarned?: number;
  totalPaid?: number;
  pendingBalance?: number;
  createdAt: string;
  lastTransactionAt?: string;
}

export interface LabourWorkEntry {
  id: string;
  farmerId: string;
  workerId: string;
  worker?: { id: string; name: string; mobile?: string | null; photoUrl?: string | null };
  farmId?: string | null;
  plotId?: string | null;
  cropCycleId?: string | null;
  workDate: string;
  workType: string;
  unit: string;
  quantity: number;
  rate: number;
  totalAmount: number;
  notes?: string | null;
  createdAt: string;
}

export interface LabourPayment {
  id: string;
  farmerId: string;
  workerId: string;
  worker?: { id: string; name: string; photoUrl?: string | null };
  paymentDate: string;
  amount: number;
  paymentMode?: PaymentMode | null;
  notes?: string | null;
  createdAt: string;
}

export interface LabourStatementTimelineEntry {
  id: string;
  type: 'WORK' | 'PAYMENT';
  date: string;
  title: string;
  workType?: string;
  unit?: string;
  quantity?: number;
  rate?: number;
  description: string;
  amount: number;
  notes?: string | null;
  runningBalance: number;
}

export interface LabourStatement {
  worker: LabourWorker;
  totalEarned: number;
  totalPaid: number;
  pendingBalance: number;
  totalWorkingDays?: number;
  totalLeaves?: number;
  timeline: LabourStatementTimelineEntry[];
  workEntries: LabourWorkEntry[];
  payments: LabourPayment[];
}

export interface LabourDashboardData {
  worker: {
    id: string;
    name: string;
    mobile?: string | null;
    address?: string | null;
    photoUrl?: string | null;
    relation?: string | null;
    defaultRate?: number | null;
    defaultUnit?: string | null;
    farmer?: { id: string; name: string; mobile: string; village?: string | null; photoUrl?: string | null } | null;
  };
  summary: {
    totalEarned: number;
    totalPaid: number;
    pendingBalance: number;
    totalWorkingDays?: number;
    totalLeaves?: number;
  };
  workEntries: LabourWorkEntry[];
  payments: LabourPayment[];
  profiles?: {
    worker: LabourWorker;
    summary: { totalEarned: number; totalPaid: number; pendingBalance: number };
    workEntries: LabourWorkEntry[];
    payments: LabourPayment[];
  }[];
}

export interface AdminChatMessage {
  id: string;
  farmerId: string;
  adminId?: string | null;
  senderRole: 'FARMER' | 'ADMIN' | 'SUPER_ADMIN';
  message: string;
  imageUrl?: string | null;
  isReadByFarmer: boolean;
  isReadByAdmin: boolean;
  createdAt: string;
}
