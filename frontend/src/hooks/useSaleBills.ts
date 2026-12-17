import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as saleBillsApi from '../api/saleBills.api';
import { useAuth } from '../store/auth-context';

export function useCreateSaleBill() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: saleBillsApi.createSaleBill,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sale-bills'] });
      queryClient.invalidateQueries({ queryKey: ['market-rates'] });
    },
  });
}

export function useFetchSaleBill() {
  return useMutation({
    mutationFn: (id: string) => saleBillsApi.getSaleBill(id),
  });
}

export function useUpdateSaleBill() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: saleBillsApi.CreateSaleBillPayload }) =>
      saleBillsApi.updateSaleBill(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sale-bills'] });
      queryClient.invalidateQueries({ queryKey: ['market-rates'] });
    },
  });
}

export function useMySaleBillCount() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['sale-bills', 'count', 'mine', user?.id ?? 'anon'],
    queryFn: saleBillsApi.getMySaleBillCount,
    enabled: Boolean(user?.id),
  });
}

export function useSaleBills() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['sale-bills', 'mine', user?.id ?? 'anon'],
    queryFn: saleBillsApi.listSaleBills,
    enabled: Boolean(user?.id),
  });
}

export function useDeleteSaleBill() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => saleBillsApi.deleteSaleBill(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sale-bills'] });
      queryClient.invalidateQueries({ queryKey: ['parties'] });
      queryClient.invalidateQueries({ queryKey: ['parties', 'statement'] });
      queryClient.invalidateQueries({ queryKey: ['unified-parties'] });
    },
  });
}
