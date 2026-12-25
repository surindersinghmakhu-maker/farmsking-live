import { apiClient } from './client';
import {
  LabourWorker,
  LabourWorkEntry,
  LabourPayment,
  LabourStatement,
  LabourDashboardData,
  PaymentMode,
} from '../types/api';

export interface CreateLabourWorkerPayload {
  name: string;
  mobile?: string;
  address?: string;
  photoUrl?: string;
  relation?: string;
  defaultRate?: number;
  defaultUnit?: string;
  notes?: string;
  farmId?: string;
  openingBalance?: number;
  openingBalanceType?: 'PAYABLE' | 'RECEIVABLE';
}

export interface UpdateLabourWorkerPayload {
  name?: string;
  mobile?: string;
  address?: string;
  photoUrl?: string;
  relation?: string;
  defaultRate?: number;
  defaultUnit?: string;
  notes?: string;
}

export interface CreateWorkEntryPayload {
  workerId: string;
  workDate: string;
  workType: string;
  unit: string;
  quantity: number;
  rate: number;
  notes?: string;
  farmId?: string;
  plotId?: string;
  cropCycleId?: string;
  cropCycleIds?: string[];
}

export interface CreateLabourPaymentPayload {
  workerId: string;
  paymentDate: string;
  amount: number;
  paymentMode?: PaymentMode;
  notes?: string;
}

export async function getLabourWorkers(): Promise<LabourWorker[]> {
  const { data } = await apiClient.get<LabourWorker[]>('/labour/workers');
  return data;
}

export async function createLabourWorker(payload: CreateLabourWorkerPayload): Promise<LabourWorker> {
  const { data } = await apiClient.post<LabourWorker>('/labour/workers', payload);
  return data;
}

export async function updateLabourWorker(id: string, payload: UpdateLabourWorkerPayload): Promise<LabourWorker> {
  const { data } = await apiClient.put<LabourWorker>(`/labour/workers/${id}`, payload);
  return data;
}

export async function deleteLabourWorker(id: string): Promise<void> {
  await apiClient.delete(`/labour/workers/${id}`);
}

export async function createWorkEntry(payload: CreateWorkEntryPayload): Promise<LabourWorkEntry> {
  const { data } = await apiClient.post<LabourWorkEntry>('/labour/work-entries', payload);
  return data;
}

export async function updateWorkEntry(id: string, payload: Partial<CreateWorkEntryPayload>): Promise<LabourWorkEntry> {
  const { data } = await apiClient.patch<LabourWorkEntry>(`/labour/work-entries/${id}`, payload);
  return data;
}

export async function deleteWorkEntry(id: string): Promise<void> {
  await apiClient.delete(`/labour/work-entries/${id}`);
}

export async function getWorkEntries(workerId?: string): Promise<LabourWorkEntry[]> {
  const { data } = await apiClient.get<LabourWorkEntry[]>('/labour/work-entries', {
    params: { workerId },
  });
  return data;
}

export async function createLabourPayment(payload: CreateLabourPaymentPayload): Promise<LabourPayment> {
  const { data } = await apiClient.post<LabourPayment>('/labour/payments', payload);
  return data;
}

export async function updateLabourPayment(id: string, payload: Partial<CreateLabourPaymentPayload>): Promise<LabourPayment> {
  const { data } = await apiClient.patch<LabourPayment>(`/labour/payments/${id}`, payload);
  return data;
}

export async function deleteLabourPayment(id: string): Promise<void> {
  await apiClient.delete(`/labour/payments/${id}`);
}

export async function getLabourPayments(workerId?: string): Promise<LabourPayment[]> {
  const { data } = await apiClient.get<LabourPayment[]>('/labour/payments', {
    params: { workerId },
  });
  return data;
}

export async function getWorkerStatement(workerId: string): Promise<LabourStatement> {
  const { data } = await apiClient.get<LabourStatement>(`/labour/statement/${workerId}`);
  return data;
}

export async function getLabourDashboard(): Promise<LabourDashboardData> {
  const { data } = await apiClient.get<LabourDashboardData>('/labour/my-dashboard');
  return data;
}

export interface MobileSearchResult {
  exists: boolean;
  user: {
    id: string;
    kingId: string;
    mobile: string;
    name: string;
    photoUrl?: string | null;
    village?: string | null;
    district?: string | null;
    state?: string | null;
  } | null;
  profiles: {
    id: string;
    name: string;
    relation?: string | null;
    mobile?: string | null;
    address?: string | null;
    photoUrl?: string | null;
    defaultRate?: number | null;
    defaultUnit?: string | null;
  }[];
}

export async function searchWorkersByMobile(mobile: string): Promise<MobileSearchResult> {
  const { data } = await apiClient.get<MobileSearchResult>('/labour/search-mobile', {
    params: { mobile },
  });
  return data;
}

export interface LabourTask {
  id: string;
  farmerId: string;
  workerId: string;
  title: string;
  notes?: string | null;
  dueDate: string;
  status: 'PENDING' | 'DONE' | 'DELAYED' | 'CANCELLED' | string;
  photoUrl?: string | null;
  createdByRole: 'FARMER' | 'LABOUR' | 'SUPERVISOR' | string;
  createdByUserId: string;
  completedAt?: string | null;
  delayedAt?: string | null;
  cancelledAt?: string | null;
  createdAt: string;
  worker?: {
    id: string;
    name: string;
    mobile?: string | null;
    photoUrl?: string | null;
    farmerId: string;
  };
}

export async function getMyWorkerTasks(): Promise<LabourTask[]> {
  const { data } = await apiClient.get<LabourTask[]>('/labour/tasks/my');
  return data;
}

export async function getFarmerWorkerTasks(workerId?: string): Promise<LabourTask[]> {
  const { data } = await apiClient.get<LabourTask[]>('/labour/tasks', {
    params: workerId ? { workerId } : undefined,
  });
  return data;
}

export async function createLabourTask(payload: {
  workerId?: string;
  title: string;
  notes?: string;
  dueDate?: string;
  photoUrl?: string;
  asRole?: 'FARMER' | 'LABOUR';
  cropCycleId?: string;
  plotId?: string;
  plotName?: string;
  cropName?: string;
}): Promise<LabourTask> {
  const { data } = await apiClient.post<LabourTask>('/labour/tasks', payload);
  return data;
}

export async function updateLabourTaskStatus(
  taskId: string,
  status: 'DONE' | 'DELAYED' | 'CANCELLED',
): Promise<LabourTask> {
  const { data } = await apiClient.patch<LabourTask>(`/labour/tasks/${taskId}/status`, { status });
  return data;
}

export async function updateLabourTaskPhoto(taskId: string, photoUrl: string): Promise<LabourTask> {
  const { data } = await apiClient.patch<LabourTask>(`/labour/tasks/${taskId}/photo`, { photoUrl });
  return data;
}
