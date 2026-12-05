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

