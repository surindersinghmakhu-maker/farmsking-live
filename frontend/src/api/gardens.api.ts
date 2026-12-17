import { apiClient } from './client';

export type GardenType = 'BALCONY' | 'TERRACE' | 'INDOOR' | 'OUTDOOR' | 'BACKYARD' | 'COMMERCIAL_NURSERY';
export type PlantCareType = 'WATERING' | 'FERTILIZER' | 'PRUNING' | 'REPOTTING' | 'PEST_INSPECTION' | 'MISTING' | 'SUNLIGHT_ROTATION';

export interface PlantCareSchedule {
  id: string;
  plantId: string;
  gardenId?: string | null;
  gardenerId: string;
  careType: PlantCareType;
  title: string;
  instructions?: string | null;
  intervalDays: number;
  nextDueDate: string;
  lastCompletedDate?: string | null;
  isReminderActive: boolean;
  plant?: { id: string; name: string; photoUrl?: string | null };
  garden?: { id: string; name: string };
}

export interface PlantHealthLog {
  id: string;
  plantId: string;
  photoUrl: string;
  conditionStatus: string;
  notes?: string | null;
  loggedAt: string;
}

export interface Plant {
  id: string;
  gardenId?: string | null;
  gardenerId?: string | null;
  name: string;
  customName?: string | null;
  species?: string | null;
  variety?: string | null;
  photoUrl?: string | null;
  locationType?: string | null;
  potSizeInches?: number | null;
  potType?: string | null;
  healthStatus?: string;
  plantedDate?: string | null;
  healthNotes?: string | null;
  createdAt: string;
  updatedAt: string;
  garden?: { id: string; name: string; gardenType: GardenType } | null;
  schedules?: PlantCareSchedule[];
  healthLogs?: PlantHealthLog[];
}

export interface Garden {
  id: string;
  gardenerId: string;
  name: string;
  gardenType: GardenType;
  location?: string | null;
  area?: number | null;
  sunlightExposure?: string | null;
  wateringSource?: string | null;
  healthScore: number;
  status: string;
  createdAt: string;
  updatedAt: string;
  plants?: Plant[];
  schedules?: PlantCareSchedule[];
}

export interface CreateGardenPayload {
  name: string;
  gardenType?: GardenType;
  location?: string;
  area?: number;
  sunlightExposure?: string;
  wateringSource?: string;
}

export interface CreatePlantPayload {
  name: string;
  customName?: string;
  species?: string;
  variety?: string;
  gardenId?: string;
  photoUrl?: string;
  locationType?: string;
  potSizeInches?: number;
  potType?: string;
  healthStatus?: string;
  plantedDate?: string;
  healthNotes?: string;
  category?: string;
  plantingType?: string;
}

export interface CreatePlantCareSchedulePayload {
  plantId: string;
  careType: PlantCareType;
  title: string;
  instructions?: string;
  intervalDays: number;
  nextDueDate: string;
}

export interface LogPlantHealthPayload {
  plantId: string;
  photoUrl: string;
  conditionStatus: string;
  notes?: string;
}

export interface AiCreditStatus {
  monthlyQuota: number;
  usedThisMonth: number;
  bonusCredits: number;
  remainingCredits: number;
  resetDate: string;
  isUnlimited: boolean;
}

// ── API Functions ──

export async function listMyGardens(): Promise<Garden[]> {
  const { data } = await apiClient.get<Garden[]>('/gardens/mine');
  return data;
}

export async function createGarden(payload: CreateGardenPayload): Promise<Garden> {
  const { data } = await apiClient.post<Garden>('/gardens', payload);
  return data;
}

export async function getGarden(id: string): Promise<Garden> {
  const { data } = await apiClient.get<Garden>(`/gardens/${id}`);
  return data;
}

export async function listAllPlants(): Promise<Plant[]> {
  const { data } = await apiClient.get<Plant[]>('/gardens/plants');
  return data;
}

export async function addPlant(gardenId: string, payload: CreatePlantPayload): Promise<Plant> {
  const { data } = await apiClient.post<Plant>(`/gardens/${gardenId}/plants`, payload);
  return data;
}

export async function addStandalonePlant(payload: CreatePlantPayload): Promise<Plant> {
  const { data } = await apiClient.post<Plant>('/gardens/plants', payload);
  return data;
}

export async function getPlantDetails(id: string): Promise<Plant> {
  const { data } = await apiClient.get<Plant>(`/gardens/plants/${id}`);
  return data;
}

export async function updatePlant(id: string, payload: Partial<CreatePlantPayload>): Promise<Plant> {
  const { data } = await apiClient.patch<Plant>(`/gardens/plants/${id}`, payload);
  return data;
}

export async function deletePlant(id: string): Promise<{ deleted: boolean; id: string }> {
  const { data } = await apiClient.delete<{ deleted: boolean; id: string }>(`/gardens/plants/${id}`);
  return data;
}

export async function listCareTasks(dueToday?: boolean): Promise<PlantCareSchedule[]> {
  const { data } = await apiClient.get<PlantCareSchedule[]>('/gardens/care-tasks', {
    params: { dueToday: dueToday ? 'true' : undefined },
  });
  return data;
}

export async function addCareSchedule(payload: CreatePlantCareSchedulePayload): Promise<PlantCareSchedule> {
  const { data } = await apiClient.post<PlantCareSchedule>('/gardens/care-tasks', payload);
  return data;
}

export async function completeCareTask(scheduleId: string): Promise<PlantCareSchedule> {
  const { data } = await apiClient.patch<PlantCareSchedule>(`/gardens/care-tasks/${scheduleId}/complete`);
  return data;
}

export async function skipCareTask(scheduleId: string): Promise<PlantCareSchedule> {
  const { data } = await apiClient.patch<PlantCareSchedule>(`/gardens/care-tasks/${scheduleId}/skip`);
  return data;
}

export async function logPlantHealth(payload: LogPlantHealthPayload): Promise<PlantHealthLog> {
  const { data } = await apiClient.post<PlantHealthLog>('/gardens/plants/health-log', payload);
  return data;
}

export async function getAiCreditStatus(): Promise<AiCreditStatus> {
  const { data } = await apiClient.get<AiCreditStatus>('/gardens/ai-credits');
  return data;
}

export async function listGardenPlants(id: string): Promise<Plant[]> {
  const { data } = await apiClient.get<Plant[]>(`/gardens/${id}/plants`);
  return data;
}

export interface PlantDiagnosisRecord {
  id: string;
  gardenerId: string;
  plantId?: string | null;
  leafPhotoUrl: string;
  detectedIssue: string;
  category: string;
  confidence: string;
  organicRemedy: string;
  chemicalRemedy?: string | null;
  preventiveCare?: string | null;
  expertConsultationId?: string | null;
  createdAt: string;
  plant?: { id: string; name: string; locationType?: string | null };
}

export interface DiagnosePlantLeafResponse {
  aiResult: any;
  diagnosis: PlantDiagnosisRecord;
  creditStatus: AiCreditStatus;
}

export async function diagnosePlantLeaf(payload: {
  leafPhotoUrl: string;
  plantId?: string;
  leafDescription?: string;
}): Promise<DiagnosePlantLeafResponse> {
  const { data } = await apiClient.post<DiagnosePlantLeafResponse>('/gardens/diagnose', payload);
  return data;
}

export async function listPlantDiagnoses(plantId?: string): Promise<PlantDiagnosisRecord[]> {
  const { data } = await apiClient.get<PlantDiagnosisRecord[]>('/gardens/diagnoses', {
    params: { plantId: plantId || undefined },
  });
  return data;
}

// ── Doctor / Advisor Workspace Endpoints ──

export interface PrescribePlantCarePayload {
  gardenerId: string;
  plantId?: string;
  gardenId?: string;
  careType: PlantCareType;
  title: string;
  instructions?: string;
  intervalDays: number;
  nextDueDate?: string;
}

export interface DoctorConsultationNotePayload {
  gardenerId: string;
  plantId: string;
  notes: string;
  conditionStatus?: string;
  photoUrl?: string;
}

export interface DoctorGardenDashboardResponse {
  activeGardenersCount: number;
  pendingRequestsCount: number;
  monitoredGardensCount: number;
  monitoredPlantsCount: number;
  criticalPlantsCount: number;
  activeAssignments: any[];
  pendingAssignments: any[];
  recentDiagnoses: PlantDiagnosisRecord[];
  wallet: { balance: number; totalEarnings: number };
}

export interface GardenerBotanicalProfileResponse {
  gardener: {
    id: string;
    name: string;
    mobile: string;
    kingId?: string | null;
    photoUrl?: string | null;
    village?: string | null;
    district?: string | null;
    state?: string | null;
    gardenerPlan?: { plan: string; startDate: string; endDate?: string | null } | null;
  };
  gardens: Garden[];
  standalonePlants: Plant[];
  diagnoses: PlantDiagnosisRecord[];
}

export async function fetchDoctorGardenDashboard(): Promise<DoctorGardenDashboardResponse> {
  const { data } = await apiClient.get<DoctorGardenDashboardResponse>('/gardens/doctor/dashboard');
  return data;
}

export async function fetchGardenerBotanicalProfile(gardenerId: string): Promise<GardenerBotanicalProfileResponse> {
  const { data } = await apiClient.get<GardenerBotanicalProfileResponse>(`/gardens/doctor/patient/${gardenerId}`);
  return data;
}

export async function prescribePlantCare(payload: PrescribePlantCarePayload): Promise<PlantCareSchedule> {
  const { data } = await apiClient.post<PlantCareSchedule>('/gardens/doctor/prescriptions', payload);
  return data;
}

export async function recordDoctorConsultationNote(payload: DoctorConsultationNotePayload): Promise<PlantHealthLog> {
  const { data } = await apiClient.post<PlantHealthLog>('/gardens/doctor/consultation-note', payload);
  return data;
}

export interface PublicPlantShareResponse {
  id: string;
  name: string;
  ownerName: string;
  referralCode: string | null;
  photos: { id: string; url: string; dateLabel: string }[];
  viewCount: number;
  earnedPoints: number;
}

export interface MyShareStatsResponse {
  totalViews: number;
  totalPoints: number;
  perPlantViews: Record<string, number>;
}

export async function getPublicPlantShare(plantId: string, ref?: string): Promise<PublicPlantShareResponse> {
  const { data } = await apiClient.get(`/gardens/public/plant-share/${encodeURIComponent(plantId)}`, {
    params: ref ? { ref } : undefined,
  });
  return data;
}

export async function recordPublicPlantShareView(
  plantId: string,
  payload: { ref?: string; viewerKey?: string },
): Promise<{ viewCount: number; credited: boolean; earnedPoints: number }> {
  const { data } = await apiClient.post(`/gardens/public/plant-share/${encodeURIComponent(plantId)}/view`, payload);
  return data;
}

export async function getMyShareStats(): Promise<MyShareStatsResponse> {
  const { data } = await apiClient.get('/gardens/share-stats');
  return data;
}
