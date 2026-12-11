import { apiClient } from './client';
import {
  AdminUser,
  AdvisorType,
  FarmerProfileStatus,
  ListUsersResponse,
  OperatorPermission,
  Role,
  SoilType,
  SprayTankSizeL,
  User,
  WaterType,
} from '../types/api';

/** Refetches the caller's own current record — used to pick up freshly-granted roles without re-login. */
export async function getMe(): Promise<User> {
  const { data } = await apiClient.get<User>('/users/me');
  return data;
}

export interface MyReferral {
  id: string;
  name: string;
  kingId: string | null;
  mobile: string;
  createdAt: string;
  commissionEarned: number;
}

export async function getMyReferrals(): Promise<MyReferral[]> {
  const { data } = await apiClient.get<MyReferral[]>('/users/me/referrals');
  return data;
}

export interface ListUsersParams {
  role?: Role;
  status?: 'active' | 'inactive' | 'all';
  search?: string;
  page?: number;
  limit?: number;
}

export interface CreateAdvisorPayload {
  mobile: string;
  name: string;
  email?: string;
  village?: string;
  district?: string;
  state?: string;
  advisorType: AdvisorType;
}

export interface CreateAdvisorResponse {
  user: AdminUser;
  tempPassword: string;
}

export interface CreateStaffPayload {
  mobile: string;
  name: string;
  email?: string;
  village?: string;
  district?: string;
  state?: string;
}

export interface UpdateFarmerProfilePayload {
  name?: string;
  photoUrl?: string;
  sprayTankSizeL?: SprayTankSizeL;
  soilType?: SoilType;
  waterType?: WaterType;
  pincode?: string;
  postOffice?: string;
  village?: string;
  district?: string;
  state?: string;
  upiId?: string;
  billPrintingAddress?: string;
  farmName?: string;
  farmAddress?: string;
  farmMobile?: string;
  whatsappGroupEnabled?: boolean;
}

export async function getMyProfileStatus(): Promise<FarmerProfileStatus> {
  const { data } = await apiClient.get<FarmerProfileStatus>('/users/me/profile-status');
  return data;
}

export async function updateMyFarmerProfile(payload: UpdateFarmerProfilePayload) {
  const { data } = await apiClient.patch('/users/me/profile', payload);
  return data;
}

export interface UpdateAdvisorProfilePayload {
  photoUrl?: string;
  pincode?: string;
  postOffice?: string;
  specialization?: string;
  bio?: string;
  yearsExperience?: number;
  email?: string;
  village?: string;
  district?: string;
  state?: string;
  advisorType?: AdvisorType;
  notificationsEnabled?: boolean;
  feePerConsultation?: number;
  feePerCropSeason?: number;
  feeVipMonthly?: number;
  monthlyIncludedCrops?: number;
  feeAdditionalCropMonthly?: number;
  specializedCategories?: string[];
  specializedCrops?: string[];
}

export async function updateMyAdvisorProfile(payload: UpdateAdvisorProfilePayload) {
  const { data } = await apiClient.patch<AdminUser>('/users/me/advisor-profile', payload);
  return data;
}

/** Shared self-service profile fields, same shape for every role — one profile per mobile number. */
export interface UpdateMyAddressPayload {
  name?: string;
  email?: string;
  photoUrl?: string;
  pincode?: string;
  postOffice?: string;
  village?: string;
  district?: string;
  state?: string;
  upiId?: string;
  billPrintingAddress?: string;
  farmName?: string;
  farmAddress?: string;
  farmMobile?: string;
  notificationsEnabled?: boolean;
  whatsappGroupEnabled?: boolean;
  morningWeatherAlertEnabled?: boolean;
  dailyLabourAlertEnabled?: boolean;
  cropWeatherAlertEnabled?: boolean;
  /** Null clears the threshold (alert off); a number sets and enables it. */
  weatherAlertMinTempC?: number | null;
  weatherAlertMaxTempC?: number | null;
  weatherAlertRainEnabled?: boolean;
  locationPreference?: 'GPS' | 'PROFILE';
  gpsLat?: number;
  gpsLng?: number;
  gpsLocationName?: string;
}

export async function updateMyAddress(payload: UpdateMyAddressPayload) {
  const { data } = await apiClient.patch('/users/me/address', payload);
  return data;
}

/** Self-service: a Customer-only account grants itself the FARMER role too — both dashboards become available. */
export async function becomeFarmer(payload?: UpdateFarmerProfilePayload) {
  const { data } = await apiClient.post('/users/me/become-farmer', payload ?? {});
  return data;
}

/** Self-service: a Customer-only account grants itself the GARDENER role too — both dashboards become available. */
export async function becomeGardener() {
  const { data } = await apiClient.post('/users/me/become-gardener', {});
  return data;
}

/** Admin/Super Admin: grant an Operator account read-only access to specific fixed areas. */
export async function updateOperatorPermissions(id: string, permissions: OperatorPermission[]): Promise<AdminUser> {
  const { data } = await apiClient.patch<AdminUser>(`/users/${id}/operator-permissions`, { permissions });
  return data;
}

export interface KingIdLookupResult {
  id: string;
  name: string;
  kingId: string | null;
  mobile: string;
  role: Role;
}

/** Advisor/Admin/Agent: resolve a farmer's FarmsKing ID to their account — e.g. to apply a coupon on their behalf. */
export async function lookupByKingId(kingId: string): Promise<KingIdLookupResult> {
  const { data } = await apiClient.get<KingIdLookupResult>(`/users/lookup/${kingId}`);
  return data;
}

export interface BusinessPartnerSearchResult {
  id: string;
  name: string;
  kingId: string | null;
  mobile: string;
}

/** Advisor: type-search active Agents by name or king id, e.g. to share a self-generated coupon with one. */
export async function searchBusinessPartners(q: string): Promise<BusinessPartnerSearchResult[]> {
  const { data } = await apiClient.get<BusinessPartnerSearchResult[]>('/users/search/business-partners', { params: { q } });
  return data;
}

/** Self-service Account Deletion (Google Play Store Policy Requirement) */
export async function requestDeleteMeOtp(mobile?: string): Promise<{
  success: boolean;
  deliveredVia?: string[];
  message: string;
  devOtp?: string;
}> {
  const { data } = await apiClient.post('/users/me/delete-otp', { mobile });
  return data;
}

export async function deleteMyAccount(payload?: {
  otp?: string;
  firebaseIdToken?: string;
  portal?: string;
}): Promise<{ success: boolean; message: string; mode?: string }> {
  const { data } = await apiClient.delete<{ success: boolean; message: string; mode?: string }>('/users/me', {
    data: payload,
    headers: {
      ...(payload?.otp ? { 'x-delete-otp': payload.otp } : {}),
      ...(payload?.portal ? { 'x-portal': payload.portal } : {}),
    },
  });
  return data;
}

/** Super Admin: Delete user record from database */
export async function deleteUserByAdmin(id: string): Promise<{ success: boolean; message: string }> {
  const { data } = await apiClient.delete<{ success: boolean; message: string }>(`/users/${id}`);
  return data;
}

export interface CreateAssistantDoctorPayload {
  name: string;
  mobile: string;
  password?: string;
  specialization?: string;
  doctorConsultationFee?: number;
  qualification?: string;
  profileTitle?: string;
  advisorType?: 'FARM' | 'GARDEN';
}

export async function createAssistantDoctor(payload: CreateAssistantDoctorPayload): Promise<{ user: AdminUser; tempPassword?: string }> {
  const { data } = await apiClient.post<{ user: AdminUser; tempPassword?: string }>('/users/my-assistant-doctors', payload);
  return data;
}

export async function getMyAssistantDoctors(): Promise<AdminUser[]> {
  const { data } = await apiClient.get<AdminUser[]>('/users/my-assistant-doctors');
  return data;
}

export async function appointSupervisorRequest(payload: {
  supervisorKingId: string;
  featuresConfig: import('../types/api').SupervisorFeaturesConfig;
  note?: string;
}): Promise<{ success: boolean; message: string; requestId: string; supervisor: any }> {
  const { data } = await apiClient.post('/users/my-supervisors/appoint-request', payload);
  return data;
}

export async function getSupervisorRequests(): Promise<{
  incoming: import('../types/api').SupervisorRequest[];
  outgoing: import('../types/api').SupervisorRequest[];
}> {
  const { data } = await apiClient.get('/users/my-supervisors/requests');
  return data;
}

export async function respondToSupervisorRequest(
  requestId: string,
  action: 'ACCEPT' | 'REJECT',
): Promise<{ success: boolean; status: string; message: string; employerFarmer?: any; featuresConfig?: any }> {
  const { data } = await apiClient.post(`/users/my-supervisors/requests/${requestId}/respond`, { action });
  return data;
}

export async function getActiveSupervisorAssignment(): Promise<{
  isAssigned: boolean;
  employerFarmer: any;
  supervisorPermissions?: string[];
  featuresConfig: import('../types/api').SupervisorFeaturesConfig | null;
}> {
  const { data } = await apiClient.get('/users/my-supervisors/active-assignment');
  return data;
}

export async function updateSupervisorFeatures(
  supervisorId: string,
  featuresConfig: import('../types/api').SupervisorFeaturesConfig,
): Promise<{ success: boolean; message: string }> {
  const { data } = await apiClient.patch(`/users/my-supervisors/${supervisorId}/features`, { featuresConfig });
  return data;
}

export async function resignSupervisor(supervisorId: string): Promise<{ success: boolean; message: string }> {
  const { data } = await apiClient.post(`/users/my-supervisors/${supervisorId}/resign`);
  return data;
}

