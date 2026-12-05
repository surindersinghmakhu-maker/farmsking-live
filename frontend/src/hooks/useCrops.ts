import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as cropsApi from '../api/crops.api';

export function useCropsForPlot(plotId: string | undefined) {
  return useQuery({
    queryKey: ['crops', 'plot', plotId],
    queryFn: () => cropsApi.listCropsForPlot(plotId as string),
    enabled: !!plotId,
  });
}

/** Farmer: every real crop cycle they own, across all farms/plots. */
export function useMyCrops() {
  return useQuery({
    queryKey: ['crops', 'mine'],
    queryFn: cropsApi.listMyCrops,
  });
}

export function useCrop(id: string | undefined) {
  return useQuery({
    queryKey: ['crops', id],
    queryFn: () => cropsApi.getCrop(id as string),
    enabled: !!id,
  });
}

/** Admin/Super Admin: resolve a Crop ID (e.g. "C-482910") to its full record — used to look up a crop before editing it. */
export function useLookupCropByCropId() {
  return useMutation({
    mutationFn: (cropId: string) => cropsApi.lookupCropByCropId(cropId),
  });
}

export function useCreateCrop() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: cropsApi.createCrop,
    onSuccess: (crop) => {
      queryClient.invalidateQueries({ queryKey: ['crops', 'plot', crop.plotId] });
      queryClient.invalidateQueries({ queryKey: ['crops', 'mine'] });
    },
  });
}

export function useUpdateCrop() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: cropsApi.UpdateCropPayload }) =>
      cropsApi.updateCrop(id, payload),
    onSuccess: (crop) => {
      queryClient.invalidateQueries({ queryKey: ['crops', 'plot', crop.plotId] });
      queryClient.invalidateQueries({ queryKey: ['crops', crop.id] });
      queryClient.invalidateQueries({ queryKey: ['crops', 'mine'] });
    },
  });
}

export function useDeleteCrop() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id }: { id: string; plotId: string }) => cropsApi.deleteCrop(id),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['crops', 'plot', variables.plotId] });
      queryClient.invalidateQueries({ queryKey: ['crops', 'mine'] });
    },
  });
}

/** Farmer: send a crop to their assigned advisor for review. */
export function useSubmitCropToAdvisor() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (param: string | { id: string; payload?: { advisorId?: string; hiringModel?: string; notes?: string; autoActivate?: boolean } }) => {
      const id = typeof param === 'string' ? param : param.id;
      const payload = typeof param === 'string' ? undefined : param.payload;
      return cropsApi.submitCropToAdvisor(id, payload);
    },
    onSuccess: (crop) => {
      queryClient.invalidateQueries({ queryKey: ['crops', 'plot', crop.plotId] });
      queryClient.invalidateQueries({ queryKey: ['crops', crop.id] });
      queryClient.invalidateQueries({ queryKey: ['crops', 'mine'] });
      queryClient.invalidateQueries({ queryKey: ['advisor-assignments'] });
    },
  });
}

/** Farmer: cancel their own still-pending crop submission before the advisor responds. */
export function useCancelCropSubmission() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => cropsApi.cancelCropSubmission(id),
    onSuccess: (crop) => {
      queryClient.invalidateQueries({ queryKey: ['crops', 'plot', crop.plotId] });
      queryClient.invalidateQueries({ queryKey: ['crops', crop.id] });
      queryClient.invalidateQueries({ queryKey: ['crops', 'mine'] });
    },
  });
}

/** Farmer: withdraw crop from Doctor Care (instant hide with 7-day undo window). */
export function useWithdrawCropFromAdvisor() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => cropsApi.withdrawCropFromAdvisor(id),
    onSuccess: (crop) => {
      queryClient.invalidateQueries({ queryKey: ['crops'] });
      queryClient.invalidateQueries({ queryKey: ['advisor-assignments'] });
    },
  });
}

/** Farmer: resume care for a withdrawn crop within 7-day safety window. */
export function useResumeCropCare() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => cropsApi.resumeCropCare(id),
    onSuccess: (crop) => {
      queryClient.invalidateQueries({ queryKey: ['crops'] });
      queryClient.invalidateQueries({ queryKey: ['advisor-assignments'] });
    },
  });
}

/** Advisor: crops submitted by their assigned farmers, awaiting review. */
export function usePendingCropsForAdvisor() {
  return useQuery({
    queryKey: ['crops', 'advisor', 'pending'],
    queryFn: cropsApi.listPendingCropsForAdvisor,
  });
}

/** Advisor: crops they've already accepted. */
export function useAcceptedCropsForAdvisor() {
  return useQuery({
    queryKey: ['crops', 'advisor', 'accepted'],
    queryFn: cropsApi.listAcceptedCropsForAdvisor,
  });
}

export function useAcceptCropByAdvisor() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (variables: string | { id: string; payload?: cropsApi.AcceptCropPayload }) => {
      const id = typeof variables === 'string' ? variables : variables.id;
      const payload = typeof variables === 'string' ? undefined : variables.payload;
      return cropsApi.acceptCropByAdvisor(id, payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['crops', 'advisor', 'pending'] });
      queryClient.invalidateQueries({ queryKey: ['crops', 'advisor', 'accepted'] });
    },
  });
}

export function useRejectCropByAdvisor() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) => cropsApi.rejectCropByAdvisor(id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['crops', 'advisor', 'pending'] });
    },
  });
}

/** Advisor: set/update the day-wise advisory schedule text for a crop they've accepted. */
export function useUpdateCropSchedule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, assignedSchedule }: { id: string; assignedSchedule: string }) =>
      cropsApi.updateCropSchedule(id, assignedSchedule),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['crops', 'advisor', 'accepted'] });
      queryClient.invalidateQueries({ queryKey: ['crops', 'mine'] });
      queryClient.invalidateQueries({ queryKey: ['spray-schedules'] });
      queryClient.invalidateQueries({ queryKey: ['crop-activity-schedules'] });
    },
  });
}

export function useCompleteCropRequirement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      notes,
      schedule,
      solutionTitle,
      solutionDosage,
      solutionDate,
    }: {
      id: string;
      notes?: string;
      schedule?: string;
      solutionTitle?: string;
      solutionDosage?: string;
      solutionDate?: string;
    }) =>
      cropsApi.completeCropRequirement(id, notes, schedule, solutionTitle, solutionDosage, solutionDate),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['crops', 'advisor', 'accepted'] });
      queryClient.invalidateQueries({ queryKey: ['crops', 'mine'] });
      queryClient.invalidateQueries({ queryKey: ['crop-activity-schedules'] });
    },
  });
}

export function useRateCropAdvisor() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, rating, feedback }: { id: string; rating: number; feedback?: string }) =>
      cropsApi.rateCropAdvisor(id, rating, feedback),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['crops', 'mine'] });
      queryClient.invalidateQueries({ queryKey: ['advisor', 'available'] });
      queryClient.invalidateQueries({ queryKey: ['my-advisor'] });
    },
  });
}

export function useCropFullActivities(cropCycleId: string | undefined, enabled: boolean = true) {
  return useQuery({
    queryKey: ['crop-full-activities', cropCycleId],
    queryFn: () => cropsApi.getCropFullActivities(cropCycleId as string),
    enabled: !!cropCycleId && enabled,
    staleTime: 15_000,
  });
}
