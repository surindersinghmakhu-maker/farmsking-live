import { useMutation, useQuery } from '@tanstack/react-query';
import * as paymentReceiptsApi from '../api/paymentReceipts.api';

export function useFetchPaymentReceipt() {
  return useMutation({
    mutationFn: paymentReceiptsApi.getPaymentReceipt,
  });
}

export function useMyPaymentReceiptCount() {
  return useQuery({
    queryKey: ['payment-receipts', 'count', 'mine'],
    queryFn: paymentReceiptsApi.getMyPaymentReceiptCount,
  });
}

export function usePaymentHistory(params?: { fromDate?: string; toDate?: string }, enabled = true) {
  return useQuery({
    queryKey: ['payment-receipts', 'history', params?.fromDate || '', params?.toDate || ''],
    queryFn: () => paymentReceiptsApi.getPaymentHistory(params),
    enabled,
  });
}
