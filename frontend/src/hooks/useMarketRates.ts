import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getMyCropRates, getWidgetSummary } from '../api/marketRates.api';
import { getChatSocket } from '../lib/socket';

export function useMyCropRates() {
  const queryClient = useQueryClient();

  useEffect(() => {
    let isMounted = true;
    let socketRef: any = null;

    getChatSocket()
      .then((sock) => {
        if (!isMounted) return;
        socketRef = sock;
        const handleRateUpdate = () => {
          queryClient.invalidateQueries({ queryKey: ['market-rates'] });
        };
        sock.on('market_rate_updated', handleRateUpdate);
      })
      .catch(() => {});

    return () => {
      isMounted = false;
      if (socketRef) {
        socketRef.off('market_rate_updated');
      }
    };
  }, [queryClient]);

  return useQuery({
    queryKey: ['market-rates', 'my-crops'],
    queryFn: getMyCropRates,
    staleTime: 60_000, // Cache for 1 minute (WebSocket handles live updates)
    refetchInterval: 120_000, // Fallback refresh every 2 minutes
    refetchOnWindowFocus: false,
    retry: 1,
  });
}

export function useWidgetSummary(crop = 'Marigold', state = 'Punjab', unit = 'KG') {
  return useQuery({
    queryKey: ['market-rates', 'widget-summary', crop, state, unit],
    queryFn: () => getWidgetSummary(crop, state, unit),
    staleTime: 60_000,
    refetchInterval: 120_000,
    refetchOnWindowFocus: false,
  });
}


