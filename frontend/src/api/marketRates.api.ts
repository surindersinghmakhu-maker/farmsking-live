import { apiClient } from './client';

export interface StateCropRateSummary {
  state: string;
  minRate: number;
  maxRate: number;
  avgRate: number;
  sampleCount: number;
}

export interface CropRateSummary {
  cropName: string;
  unit: string;
  localMinRate: number | null;
  localMaxRate: number | null;
  localAvgRate: number | null;
  localSampleCount: number;
  nationalMinRate: number | null;
  nationalMaxRate: number | null;
  nationalAvgRate: number | null;
  nationalSampleCount: number;
  stateRates?: StateCropRateSummary[];
}

export interface MyCropRatesResponse {
  state: string | null;
  rates: CropRateSummary[];
}

export async function getMyCropRates(): Promise<MyCropRatesResponse> {
  try {
    const { data } = await apiClient.get<MyCropRatesResponse>('/market-rates/my-crops');
    return data || { state: 'All India', rates: [] };
  } catch (error) {
    console.warn('Failed to fetch market rates:', error);
    return { state: 'All India', rates: [] };
  }
}

export interface PriceHistoryPoint {
  date: string;
  minPrice: number;
  avgPrice: number;
  maxPrice: number;
}

export interface PriceEstimate7d {
  minEst: number;
  midEst: number;
  maxEst: number;
  trend: 'UP' | 'STABLE' | 'DOWN';
  changePct: number;
}

export interface CropPriceHistoryResponse {
  cropName: string;
  days: number;
  points: PriceHistoryPoint[];
  estimate7d: PriceEstimate7d | null;
}

export async function getCropPriceHistory(
  cropName: string,
  days: 7 | 30 | 90 = 30,
  state?: string | null,
): Promise<CropPriceHistoryResponse> {
  try {
    const { data } = await apiClient.get<CropPriceHistoryResponse>('/market-rates/history', {
      params: { cropName, days, ...(state ? { state } : {}) },
    });
    return data || { cropName, days, points: [], estimate7d: null };
  } catch {
    return { cropName, days, points: [], estimate7d: null };
  }
}

