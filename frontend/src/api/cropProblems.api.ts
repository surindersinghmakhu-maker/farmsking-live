import { apiClient } from './client';
import { CropProblem, CropProblemSeverity, CropProblemStatus } from '../types/api';

export interface CreateCropProblemPayload {
  cropCycleId: string;
  title: string;
  description: string;
  severity?: CropProblemSeverity;
  photoUrls?: string[];
  advisorId?: string;
  isOneTimeAppointment?: boolean;
  payWithWallet?: boolean;
  awaitingMedia?: boolean;
  audioUrl?: string;
}

export interface RespondCropProblemPayload {
  advisorResponse?: string;
  recommendedProduct?: string;
  advisorAudioUrl?: string;
  followUpDate?: string;
  status?: CropProblemStatus;
}

export async function createCropProblem(payload: CreateCropProblemPayload): Promise<CropProblem> {
  const { data } = await apiClient.post<CropProblem>('/crop-problems', payload);
  return data;
}

export async function getMyCropProblems(): Promise<CropProblem[]> {
  const { data } = await apiClient.get<CropProblem[]>('/crop-problems/mine');
  return data;
}

export async function getAssignedCropProblems(): Promise<CropProblem[]> {
  const { data } = await apiClient.get<CropProblem[]>('/crop-problems/assigned');
  return data;
}

export async function getCropProblem(id: string): Promise<CropProblem> {
  const { data } = await apiClient.get<CropProblem>(`/crop-problems/${id}`);
  return data;
}

export interface RespondCropProblemResult extends CropProblem {
  /** Set when `recommendedProduct` was provided — the date the solution was auto-inserted into the farmer's spray schedule. */
  insertedScheduleDate: string | null;
}

export async function respondToCropProblem(id: string, payload: RespondCropProblemPayload): Promise<RespondCropProblemResult> {
  const { data } = await apiClient.patch<RespondCropProblemResult>(`/crop-problems/${id}/respond`, payload);
  return data;
}

export async function updateCropProblemStatus(id: string, status: CropProblemStatus): Promise<CropProblem> {
  const { data } = await apiClient.patch<CropProblem>(`/crop-problems/${id}/status`, { status });
  return data;
}

export interface RateCropProblemPayload {
  rating: number;
  feedback?: string;
}

export async function rateCropProblem(id: string, payload: RateCropProblemPayload): Promise<CropProblem> {
  const { data } = await apiClient.patch<CropProblem>(`/crop-problems/${id}/rate`, payload);
  return data;
}

export async function forwardCropProblemToSeniorDoctor(id: string): Promise<CropProblem> {
  const { data } = await apiClient.post<CropProblem>(`/crop-problems/${id}/forward-to-senior`);
  return data;
}

export async function startReviewCropProblem(id: string): Promise<CropProblem> {
  const { data } = await apiClient.patch<CropProblem>(`/crop-problems/${id}/start-review`);
  return data;
}

export async function remindCropProblem(id: string): Promise<CropProblem> {
  const { data } = await apiClient.post<CropProblem>(`/crop-problems/${id}/remind`);
  return data;
}

export async function cancelRefundCropProblem(id: string): Promise<CropProblem> {
  const { data } = await apiClient.post<CropProblem>(`/crop-problems/${id}/cancel-refund`);
  return data;
}

export async function submitCropProblemMedia(
  id: string,
  payload: { photoUrls?: string[]; videoUrl?: string; audioUrl?: string },
): Promise<CropProblem> {
  const { data } = await apiClient.post<CropProblem>(`/crop-problems/${id}/submit-media`, payload);
  return data;
}

