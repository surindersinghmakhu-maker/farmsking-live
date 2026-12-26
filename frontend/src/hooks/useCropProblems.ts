import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as api from '../api/cropProblems.api';

export function useMyCropProblems() {
  return useQuery({ queryKey: ['crop-problems', 'mine'], queryFn: api.getMyCropProblems });
}

export function useAssignedCropProblems() {
  return useQuery({ queryKey: ['crop-problems', 'assigned'], queryFn: api.getAssignedCropProblems });
}

export function useCreateCropProblem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: api.createCropProblem,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['crop-problems'] });
      queryClient.invalidateQueries({ queryKey: ['spray-schedules'] });
      queryClient.invalidateQueries({ queryKey: ['crops'] });
      queryClient.invalidateQueries({ queryKey: ['crop-activities'] });
      queryClient.invalidateQueries({ queryKey: ['crop-activity-schedules'] });
    },
  });
}

export function useRespondToCropProblem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: api.RespondCropProblemPayload }) =>
      api.respondToCropProblem(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['crop-problems'] });
      queryClient.invalidateQueries({ queryKey: ['spray-schedules'] });
      queryClient.invalidateQueries({ queryKey: ['crops'] });
      queryClient.invalidateQueries({ queryKey: ['crop-activities'] });
      queryClient.invalidateQueries({ queryKey: ['crop-activity-schedules'] });
    },
  });
}

export function useUpdateCropProblemStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: Parameters<typeof api.updateCropProblemStatus>[1] }) =>
      api.updateCropProblemStatus(id, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['crop-problems'] });
      queryClient.invalidateQueries({ queryKey: ['spray-schedules'] });
      queryClient.invalidateQueries({ queryKey: ['crops'] });
      queryClient.invalidateQueries({ queryKey: ['crop-activities'] });
      queryClient.invalidateQueries({ queryKey: ['crop-activity-schedules'] });
    },
  });
}

export function useRateCropProblem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, rating, feedback }: { id: string; rating: number; feedback?: string }) =>
      api.rateCropProblem(id, { rating, feedback }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['crop-problems'] });
      queryClient.invalidateQueries({ queryKey: ['spray-schedules'] });
      queryClient.invalidateQueries({ queryKey: ['crops'] });
      queryClient.invalidateQueries({ queryKey: ['crop-activities'] });
      queryClient.invalidateQueries({ queryKey: ['crop-activity-schedules'] });
    },
  });
}

export function useStartReviewCropProblem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: api.startReviewCropProblem,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['crop-problems'] });
      queryClient.invalidateQueries({ queryKey: ['spray-schedules'] });
      queryClient.invalidateQueries({ queryKey: ['crops'] });
      queryClient.invalidateQueries({ queryKey: ['crop-activities'] });
      queryClient.invalidateQueries({ queryKey: ['crop-activity-schedules'] });
    },
  });
}

export function useRemindCropProblem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: api.remindCropProblem,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['crop-problems'] });
      queryClient.invalidateQueries({ queryKey: ['spray-schedules'] });
      queryClient.invalidateQueries({ queryKey: ['crops'] });
      queryClient.invalidateQueries({ queryKey: ['crop-activities'] });
      queryClient.invalidateQueries({ queryKey: ['crop-activity-schedules'] });
    },
  });
}

export function useCancelRefundCropProblem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: api.cancelRefundCropProblem,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['crop-problems'] });
      queryClient.invalidateQueries({ queryKey: ['wallet'] });
    },
  });
}

export function useSubmitCropProblemMedia() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: { photoUrls?: string[]; videoUrl?: string } }) =>
      api.submitCropProblemMedia(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['crop-problems'] });
      queryClient.invalidateQueries({ queryKey: ['spray-schedules'] });
      queryClient.invalidateQueries({ queryKey: ['crops'] });
      queryClient.invalidateQueries({ queryKey: ['crop-activities'] });
      queryClient.invalidateQueries({ queryKey: ['crop-activity-schedules'] });
    },
  });
}
