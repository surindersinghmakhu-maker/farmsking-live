import { apiClient } from './client';

export interface PaymentReceipt {
  id: string;
  farmerId: string;
  receiptNo: string;
  partyId: string;
  partyName: string;
  isReceived: boolean;
  previousBalance: number;
  paymentAmount: number;
  netBalance: number;
  createdAt: string;
}

export async function getPaymentReceipt(id: string): Promise<PaymentReceipt> {
  const { data } = await apiClient.get<PaymentReceipt>(`/payment-receipts/${id}`);
  return data;
}

export interface PaymentHistoryEntry {
  id: string;
  direction: 'IN' | 'OUT';
  category: 'PARTY_RECEIPT' | 'PARTY_PAYMENT' | 'LABOUR' | 'EXPENSE' | 'SALE_RECEIPT';
  title: string;
  subtitle: string;
  refNo?: string;
  amount: number;
  date: string;
  partyId?: string;
  paymentReceiptId?: string;
  saleBillId?: string;
}

export interface PaymentHistoryResponse {
  totalIn: number;
  totalOut: number;
  netFlow: number;
  entries: PaymentHistoryEntry[];
}

export async function getPaymentHistory(params?: { fromDate?: string; toDate?: string }): Promise<PaymentHistoryResponse> {
  const { data } = await apiClient.get<PaymentHistoryResponse>('/payment-receipts/history', { params });
  return data;
}

export async function getMyPaymentReceiptCount(): Promise<{ count: number }> {
  const { data } = await apiClient.get<{ count: number }>('/payment-receipts/count/mine');
  return data;
}
