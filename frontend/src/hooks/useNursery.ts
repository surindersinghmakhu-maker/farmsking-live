import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as nurseryApi from '../api/nursery.api';

export function useNurseryDashboard(enabled = true) {
  return useQuery({
    queryKey: ['nursery', 'dashboard'],
    queryFn: nurseryApi.getNurseryDashboard,
    enabled,
    staleTime: 20_000,
  });
}

function useNurseryInvalidate() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['nursery'] });
    qc.invalidateQueries({ queryKey: ['parties'] });
    qc.invalidateQueries({ queryKey: ['labour'] });
  };
}

export function useCreateNurseryPlot() {
  const inv = useNurseryInvalidate();
  return useMutation({ mutationFn: nurseryApi.createNurseryPlot, onSuccess: inv });
}
export function useStartNurseryBatch() {
  const inv = useNurseryInvalidate();
  return useMutation({ mutationFn: nurseryApi.startNurseryBatch, onSuccess: inv });
}
export function useUpdateBatchGermination() {
  const inv = useNurseryInvalidate();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: any }) => nurseryApi.updateBatchGermination(id, payload),
    onSuccess: inv,
  });
}
export function useLogBatchGrafting() {
  const inv = useNurseryInvalidate();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: any }) => nurseryApi.logBatchGrafting(id, payload),
    onSuccess: inv,
  });
}
export function useCompleteNurseryBatch() {
  const inv = useNurseryInvalidate();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: any }) => nurseryApi.completeNurseryBatch(id, payload),
    onSuccess: inv,
  });
}
export function useCreateNurseryDose() {
  const inv = useNurseryInvalidate();
  return useMutation({ mutationFn: nurseryApi.createNurseryDose, onSuccess: inv });
}
export function useUpdateNurseryDoseStatus() {
  const inv = useNurseryInvalidate();
  return useMutation({
    mutationFn: ({ id, status, cost }: { id: string; status: string; cost?: number }) =>
      nurseryApi.updateNurseryDoseStatus(id, status, cost),
    onSuccess: inv,
  });
}
export function useCreateNurseryLabourTask() {
  const inv = useNurseryInvalidate();
  return useMutation({ mutationFn: nurseryApi.createNurseryLabourTask, onSuccess: inv });
}
export function useCompleteNurseryLabourTask() {
  const inv = useNurseryInvalidate();
  return useMutation({ mutationFn: nurseryApi.completeNurseryLabourTask, onSuccess: inv });
}
export function useLogNurseryStockLoss() {
  const inv = useNurseryInvalidate();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: any }) => nurseryApi.logNurseryStockLoss(id, payload),
    onSuccess: inv,
  });
}
export function useAdjustNurseryStockQty() {
  const inv = useNurseryInvalidate();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: { newAvailableQty: number; reason?: string; notes?: string } }) =>
      nurseryApi.adjustNurseryStockQty(id, payload),
    onSuccess: inv,
  });
}
export function useCreateSeedProductionLot() {
  const inv = useNurseryInvalidate();
  return useMutation({ mutationFn: nurseryApi.createSeedProductionLot, onSuccess: inv });
}
export function useRecordNurseryTransaction() {
  const inv = useNurseryInvalidate();
  return useMutation({ mutationFn: nurseryApi.recordNurseryTransaction, onSuccess: inv });
}
export function useCreateNurseryBooking() {
  const inv = useNurseryInvalidate();
  return useMutation({ mutationFn: nurseryApi.createNurseryBooking, onSuccess: inv });
}
export function useCompleteNurseryBooking() {
  const inv = useNurseryInvalidate();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: any }) => nurseryApi.completeNurseryBooking(id, payload),
    onSuccess: inv,
  });
}
export function useExtendBookingValidDate() {
  const inv = useNurseryInvalidate();
  return useMutation({
    mutationFn: ({ id, orderValidDate }: { id: string; orderValidDate: string }) => nurseryApi.extendBookingValidDate(id, orderValidDate),
    onSuccess: inv,
  });
}
export function useCancelNurseryBooking() {
  const inv = useNurseryInvalidate();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: { cancelledBy: 'NURSERY_EXPIRED' | 'FARMER'; cancelReason?: string } }) =>
      nurseryApi.cancelNurseryBooking(id, payload),
    onSuccess: inv,
  });
}
export function useCreateNurseryInputCategory() {
  const inv = useNurseryInvalidate();
  return useMutation({ mutationFn: nurseryApi.createNurseryInputCategory, onSuccess: inv });
}
export function useRecordNurseryPurchase() {
  const inv = useNurseryInvalidate();
  return useMutation({ mutationFn: nurseryApi.recordNurseryPurchase, onSuccess: inv });
}
export function useRecordNurseryMultiItemSale() {
  const inv = useNurseryInvalidate();
  return useMutation({ mutationFn: nurseryApi.recordNurseryMultiItemSale, onSuccess: inv });
}
export function useUpdateBatchEstimatedQty() {
  const inv = useNurseryInvalidate();
  return useMutation({
    mutationFn: ({ id, estimatedReadyQty }: { id: string; estimatedReadyQty: number }) =>
      nurseryApi.updateBatchEstimatedQty(id, estimatedReadyQty),
    onSuccess: inv,
  });
}
export function useTransferNurseryToOwnFarm() {
  const inv = useNurseryInvalidate();
  return useMutation({
    mutationFn: nurseryApi.transferNurseryToOwnFarm,
    onSuccess: inv,
  });
}
export function useMyNurseryCommissions(enabled = true) {
  return useQuery({
    queryKey: ['nursery', 'my-commissions'],
    queryFn: nurseryApi.getMyNurseryCommissions,
    enabled,
  });
}
export function useNurseryMarketplace(q?: string, enabled = true) {
  return useQuery({
    queryKey: ['nursery', 'marketplace', q || ''],
    queryFn: () => nurseryApi.getNurseryMarketplace(q),
    enabled,
  });
}
