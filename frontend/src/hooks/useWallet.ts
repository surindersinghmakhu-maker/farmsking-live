import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getMyWallet, getReferralStatement } from '../api/wallet.api';

export function useMyWallet(enabled = true) {
  return useQuery({ queryKey: ['wallet', 'mine'], queryFn: getMyWallet, enabled });
}

export function useReferralStatement() {
  return useQuery({
    queryKey: ['wallet', 'referral-statement'],
    queryFn: getReferralStatement,
  });
}
