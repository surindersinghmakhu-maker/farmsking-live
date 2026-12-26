import { apiClient } from './client';

export interface DoctorSettingsResponse {
  advisorId: string;
  advisorName: string;
  advisorMobile: string;
  advisorKingId?: string | null;

  // 1. Contact Privacy & Communication Channels
  showMobileNumber: boolean;
  enableWhatsApp: boolean;
  enableGsmCalling: boolean;
  enableInAppAudioCall: boolean;
  enableVideoCall: boolean;

  // 2. Consultation Plans & Pricing
  monthlyPlanEnabled: boolean;
  monthlyFee: number;
  monthlyCallLimit: number;
  monthlyInAppCallLimit: number;
  monthlyVideoCallLimit: number;
  monthlyVideoAllowed: boolean;
  monthlyChatEnabled: boolean;

  // 3 Distinct Monthly Tier Plans
  monthlyPlan1Enabled?: boolean;
  monthlyPlan1Name?: string;
  monthlyPlan1Fee?: number;
  monthlyPlan1Features?: string;
  monthlyPlan1CropsLimit?: number;
  monthlyPlan1CallLimit?: number;
  monthlyPlan1VideoAllowed?: boolean;

  monthlyPlan2Enabled?: boolean;
  monthlyPlan2Name?: string;
  monthlyPlan2Fee?: number;
  monthlyPlan2Features?: string;
  monthlyPlan2CropsLimit?: number;
  monthlyPlan2CallLimit?: number;
  monthlyPlan2VideoAllowed?: boolean;

  monthlyPlan3Enabled?: boolean;
  monthlyPlan3Name?: string;
  monthlyPlan3Fee?: number;
  monthlyPlan3Features?: string;
  monthlyPlan3CropsLimit?: number;
  monthlyPlan3CallLimit?: number;
  monthlyPlan3VideoAllowed?: boolean;

  // Duration Discounts (%)
  discount3Months?: number;
  discount6Months?: number;
  discount12Months?: number;
  plan1Discount3Months?: number;
  plan1Discount6Months?: number;
  plan1Discount12Months?: number;
  plan2Discount3Months?: number;
  plan2Discount6Months?: number;
  plan2Discount12Months?: number;
  plan3Discount3Months?: number;
  plan3Discount6Months?: number;
  plan3Discount12Months?: number;

  // 3-Month Pack
  plan3MonthsEnabled: boolean;
  fee3Months: number;
  callLimit3Months: number;
  videoAllowed3Months: boolean;

  // 6-Month Pack
  plan6MonthsEnabled: boolean;
  fee6Months: number;
  callLimit6Months: number;
  videoAllowed6Months: boolean;

  // 12-Month Annual Pack
  plan12MonthsEnabled: boolean;
  fee12Months: number;
  callLimit12Months: number;
  videoAllowed12Months: boolean;

  cropSeasonPlanEnabled: boolean;
  cropSeasonFee: number;
  cropSeasonDays?: number;
  cropSeasonCallLimit: number;
  cropSeasonVideoAllowed: boolean;

  singleConsultationPlanEnabled: boolean;
  singleConsultationFee: number;
  allCropsSelected: boolean;
  specializedCategories?: string[];
  specializedCrops: string[];
  freeConsultationEnabled: boolean;

  // 3. Availability & Practice Timings
  availabilityStatus: 'AVAILABLE' | 'BUSY' | 'OFFLINE';
  workingHoursStart: string;
  workingHoursEnd: string;
  emergencyConsultation: boolean;
  welcomeGreeting: string;

  // 4. Agronomy Credential & Prescriptions Signature
  icarRegistrationNumber: string;
  qualificationTitle: string;
  maxFarmerCapacity: number;
}

export async function getDoctorSettings(advisorId?: string): Promise<DoctorSettingsResponse> {
  const { data } = await apiClient.get<DoctorSettingsResponse>('/advisor-assignments/doctor-settings', {
    params: advisorId ? { advisorId } : {},
  });
  return data;
}

export async function updateDoctorSettings(
  dto: Partial<DoctorSettingsResponse>,
  advisorId?: string,
): Promise<DoctorSettingsResponse> {
  const {
    advisorId: _advisorId,
    advisorName: _advisorName,
    advisorMobile: _advisorMobile,
    advisorKingId: _advisorKingId,
    ...cleanDto
  } = dto;
  const { data } = await apiClient.patch<DoctorSettingsResponse>('/advisor-assignments/doctor-settings', cleanDto, {
    params: advisorId ? { advisorId } : {},
  });
  return data;
}
