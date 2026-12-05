import { apiClient } from './client';

export type CallRequestStatus = 'PENDING' | 'RESOLVED';

export interface CallRequest {
  id: string;
  farmerId: string;
  advisorId: string;
  status: CallRequestStatus;
  topic?: string | null;
  reason?: string | null;
  notes?: string | null;
  resolvedComment: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt?: string;
  farmer?: {
    id: string;
    name: string;
    mobile: string;
    kingId: string | null;
    photoUrl: string | null;
    village?: string | null;
    district?: string | null;
  };
  advisor?: { id: string; name: string; mobile: string };
}

export interface CreateCallRequestPayload {
  advisorId?: string;
  cropId?: string;
  notes?: string;
}

export async function createCallRequest(payload?: CreateCallRequestPayload): Promise<CallRequest> {
  const { data } = await apiClient.post<CallRequest>('/call-requests', payload || {});
  return data;
}

export async function listMyCallRequests(): Promise<CallRequest[]> {
  const { data } = await apiClient.get<CallRequest[]>('/call-requests/mine');
  return data;
}

export async function getMyPendingCallRequest(): Promise<CallRequest | null> {
  const { data } = await apiClient.get<CallRequest | null>('/call-requests/mine/pending');
  return data;
}

export async function resolveCallRequest(id: string, comment: string): Promise<CallRequest> {
  const { data } = await apiClient.patch<CallRequest>(`/call-requests/${id}/resolve`, { comment });
  return data;
}
