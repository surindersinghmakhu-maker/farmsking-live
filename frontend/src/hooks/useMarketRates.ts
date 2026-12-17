import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getMyCropRates } from '../api/marketRates.api';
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
    staleTime: 10_000, // Short staleTime so returning to Home after a sale shows fresh rates
    refetchOnMount: 'always',
    refetchInterval: 120_000, // Fallback refresh every 2 minutes
    refetchOnWindowFocus: false,
    retry: 1,
  });
}


