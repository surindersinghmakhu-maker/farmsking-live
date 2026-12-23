import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as labourApi from '../api/labour.api';

export function useLabourWorkers() {
  return useQuery({
    queryKey: ['labour-workers'],
    queryFn: labourApi.getLabourWorkers,
  });
}

export function useCreateLabourWorker() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: labourApi.createLabourWorker,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['labour-workers'] });
      queryClient.invalidateQueries({ queryKey: ['labour-dashboard'] });
    },
  });
}

export function useUpdateLabourWorker() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: labourApi.UpdateLabourWorkerPayload }) =>
      labourApi.updateLabourWorker(id, payload),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['labour-workers'] });
      queryClient.invalidateQueries({ queryKey: ['labour-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['labour-worker-statement', variables.id] });
    },
  });
}

export function useDeleteLabourWorker() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: labourApi.deleteLabourWorker,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['labour-workers'] });
      queryClient.invalidateQueries({ queryKey: ['labour-dashboard'] });
    },
  });
}

export function useCreateWorkEntry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: labourApi.createWorkEntry,
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['labour-workers'] });
      queryClient.invalidateQueries({ queryKey: ['labour-work-entries'] });
      queryClient.invalidateQueries({ queryKey: ['labour-worker-statement', variables.workerId] });
    },
  });
}

export function useUpdateWorkEntry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<labourApi.CreateWorkEntryPayload> }) =>
      labourApi.updateWorkEntry(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['labour-workers'] });
      queryClient.invalidateQueries({ queryKey: ['labour-work-entries'] });
      queryClient.invalidateQueries({ queryKey: ['labour-worker-statement'] });
    },
  });
}

export function useDeleteWorkEntry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => labourApi.deleteWorkEntry(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['labour-workers'] });
      queryClient.invalidateQueries({ queryKey: ['labour-work-entries'] });
      queryClient.invalidateQueries({ queryKey: ['labour-worker-statement'] });
    },
  });
}

export function useLabourWorkEntries(workerId?: string) {
  return useQuery({
    queryKey: ['labour-work-entries', workerId],
    queryFn: () => labourApi.getWorkEntries(workerId),
  });
}

export function useCreateLabourPayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: labourApi.createLabourPayment,
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['labour-workers'] });
      queryClient.invalidateQueries({ queryKey: ['labour-payments'] });
      queryClient.invalidateQueries({ queryKey: ['labour-worker-statement', variables.workerId] });
    },
  });
}

export function useUpdateLabourPayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<labourApi.CreateLabourPaymentPayload> }) =>
      labourApi.updateLabourPayment(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['labour-workers'] });
      queryClient.invalidateQueries({ queryKey: ['labour-payments'] });
      queryClient.invalidateQueries({ queryKey: ['labour-worker-statement'] });
    },
  });
}

export function useDeleteLabourPayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => labourApi.deleteLabourPayment(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['labour-workers'] });
      queryClient.invalidateQueries({ queryKey: ['labour-payments'] });
      queryClient.invalidateQueries({ queryKey: ['labour-worker-statement'] });
    },
  });
}

export function useLabourPayments(workerId?: string) {
  return useQuery({
    queryKey: ['labour-payments', workerId],
    queryFn: () => labourApi.getLabourPayments(workerId),
  });
}

export function useLabourWorkerStatement(workerId: string | undefined) {
  return useQuery({
    queryKey: ['labour-worker-statement', workerId],
    queryFn: () => labourApi.getWorkerStatement(workerId as string),
    enabled: !!workerId,
  });
}

export function useLabourDashboard() {
  return useQuery({
    queryKey: ['labour-dashboard'],
    queryFn: labourApi.getLabourDashboard,
  });
}

export function useSearchWorkersByMobile(mobile: string) {
  const cleanMobile = mobile ? mobile.replace(/\D/g, '') : '';
  return useQuery({
    queryKey: ['labour-search-mobile', cleanMobile],
    queryFn: () => labourApi.searchWorkersByMobile(cleanMobile),
    enabled: cleanMobile.length === 10,
    staleTime: 0,
    retry: 1,
  });
}

export function useMyWorkerTasks() {
  return useQuery({
    queryKey: ['labour-tasks-my'],
    queryFn: labourApi.getMyWorkerTasks,
  });
}

export function useFarmerWorkerTasks(workerId?: string, enabled = true) {
  return useQuery({
    queryKey: ['labour-tasks-farmer', workerId || 'all'],
    queryFn: () => labourApi.getFarmerWorkerTasks(workerId),
    enabled,
  });
}

export function useCreateLabourTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: labourApi.createLabourTask,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['labour-tasks-my'] });
      qc.invalidateQueries({ queryKey: ['labour-tasks-farmer'] });
    },
  });
}

export function useUpdateLabourTaskStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ taskId, status }: { taskId: string; status: 'DONE' | 'DELAYED' | 'CANCELLED' }) =>
      labourApi.updateLabourTaskStatus(taskId, status),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['labour-tasks-my'] });
      qc.invalidateQueries({ queryKey: ['labour-tasks-farmer'] });
    },
  });
}

export function useUpdateLabourTaskPhoto() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ taskId, photoUrl }: { taskId: string; photoUrl: string }) =>
      labourApi.updateLabourTaskPhoto(taskId, photoUrl),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['labour-tasks-my'] });
      qc.invalidateQueries({ queryKey: ['labour-tasks-farmer'] });
    },
  });
}

