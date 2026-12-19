import { apiClient } from './client';
import { MyWallet } from '../types/api';

export async function getMyWallet(): Promise<MyWallet> {
  const { data } = await apiClient.get<MyWallet>('/wallet/mine');
  return data;
}

export interface RefereeStatementItem {
  refereeId: string;
  refereeName: string;
  refereeKingId: string;
  registrationDate: string;
  issuedAmount: number;
  signupBonusIssued: number;
  planBonusIssued: number;
  pendingAmount: number;
  status: 'PENDING' | 'SUCCESS';
  shoppingBonusStatus?: 'CREDITED' | 'PENDING_7_DAYS' | null;
  referenceCodeUsed: string;
}

export interface MyReferralInfo {
  referredByName: string;
  referredByKingId: string;
  referenceCode: string;
  welcomeBonusIssued: number;
  planBonusPending: number;
  status: 'PENDING' | 'SUCCESS';
}

export interface ReferralStatementResponse {
  summary: {
    totalReferees: number;
    totalIssuedBonus: number;
    totalPendingBonus: number;
    signupBonusAmount: number;
    welcomeBonusAmount: number;
    planUpgradeBonusAmount: number;
  };
  myReferralInfo: MyReferralInfo | null;
  referees: RefereeStatementItem[];
}

export async function getReferralStatement(): Promise<ReferralStatementResponse> {
  const { data } = await apiClient.get<ReferralStatementResponse>('/wallet/referral-statement');
  return data;
}
