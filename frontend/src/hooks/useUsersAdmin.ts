import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as api from '../api/users.api';

export function useLookupByKingId() {
  return useMutation({
    mutationFn: (kingId: string) => api.lookupByKingId(kingId),
  });
}

export function useSearchBusinessPartners(q: string) {
  return useQuery({
    queryKey: ['users', 'search-business-partners', q],
    queryFn: () => api.searchBusinessPartners(q),
    enabled: q.trim().length > 0,
  });
}

export function useCreateAssistantDoctor() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: api.createAssistantDoctor,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-assistant-doctors'] });
    },
  });
}

export function useMyAssistantDoctors() {
  return useQuery({
    queryKey: ['my-assistant-doctors'],
    queryFn: api.getMyAssistantDoctors,
  });
}
