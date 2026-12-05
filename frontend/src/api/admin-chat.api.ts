import { apiClient } from './client';
import { AdminChatMessage } from '../types/api';

export interface SendChatMessagePayload {
  farmerId?: string;
  message: string;
  imageUrl?: string;
}

export async function sendAdminChatMessage(payload: SendChatMessagePayload): Promise<{ message: string; data: AdminChatMessage }> {
  const res = await apiClient.post<{ message: string; data: AdminChatMessage }>('/admin-chat/send', payload);
  return res.data;
}

export async function submitTesterAccessRequest(payload: {
  email: string;
  name?: string;
  mobile?: string;
}): Promise<{ success: boolean; message: string }> {
  const res = await apiClient.post<{ success: boolean; message: string }>('/admin-chat/tester-request', payload);
  return res.data;
}

export async function fetchMyAdminChatMessages(): Promise<{ messages: AdminChatMessage[]; unreadCount: number }> {
  const res = await apiClient.get<{ messages: AdminChatMessage[]; unreadCount: number }>('/admin-chat/my-messages');
  return res.data;
}

