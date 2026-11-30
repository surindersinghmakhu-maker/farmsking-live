import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/src/store/auth-context';

/**
 * Reusable pull-to-refresh hook for React Native ScrollView / FlatList.
 * Invalidates active React Query caches, refreshes the auth user profile,
 * and invokes an optional custom refresh callback.
 */
export function usePullToRefresh(customRefresh?: () => Promise<void> | void) {
  const queryClient = useQueryClient();
  const { refreshUser } = useAuth();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await Promise.allSettled([
        queryClient.invalidateQueries({ refetchType: 'active' }),
        refreshUser?.(),
        customRefresh ? Promise.resolve(customRefresh()) : Promise.resolve(),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [refreshing, queryClient, refreshUser, customRefresh]);

  return { refreshing, onRefresh };
}
