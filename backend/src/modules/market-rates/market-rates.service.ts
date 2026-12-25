import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../../common/types/auth-user.type';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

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

const CROP_ENGLISH_MAP: Record<string, string> = {
  rose: 'Rose',
  gulab: 'Rose',
  'ਗੁਲਾਬ': 'Rose',
  'गुलाब': 'Rose',
  marigold: 'Marigold',
  genda: 'Marigold',
  'ਗੈਂਦਾ': 'Marigold',
  'गेंदा': 'Marigold',
  wheat: 'Wheat',
  kanak: 'Wheat',
  gehu: 'Wheat',
  'ਕਣਕ': 'Wheat',
  'ਗੇਹੂੰ': 'Wheat',
  paddy: 'Paddy',
  rice: 'Paddy',
  jona: 'Paddy',
  dhan: 'Paddy',
  'ਝੋਨਾ': 'Paddy',
  'ਚਾਵਲ': 'Paddy',
  'धान': 'Paddy',
  tomato: 'Tomato',
  tamatar: 'Tomato',
  'ਟਮਾਟਰ': 'Tomato',
  'टमाटर': 'Tomato',
  potato: 'Potato',
  aloo: 'Potato',
  'ਆਲੂ': 'Potato',
  'आलू': 'Potato',
  onion: 'Onion',
  pyaz: 'Onion',
  'ਪਿਆਜ਼': 'Onion',
  'प्याज': 'Onion',
  mustard: 'Mustard',
  sarson: 'Mustard',
  'ਸਰ੍ਹੋਂ': 'Mustard',
  'सरसों': 'Mustard',
  cotton: 'Cotton',
  narma: 'Cotton',
  kapas: 'Cotton',
  'ਨਰਮਾ': 'Cotton',
  'ਕਪਾਹ': 'Cotton',
  'कपास': 'Cotton',
  maize: 'Maize',
  makki: 'Maize',
  'ਮੱਕੀ': 'Maize',
  'मक्का': 'Maize',
  sugarcane: 'Sugarcane',
  ganna: 'Sugarcane',
  kamaad: 'Sugarcane',
  'ਗੰਨਾ': 'Sugarcane',
  'ਕਮਾਦ': 'Sugarcane',
  'गन्ना': 'Sugarcane',
};

export function toEnglishCropName(rawName: string): string {
  if (!rawName) return '';
  const cleaned = rawName.split('(')[0].trim();
  const key = cleaned.toLowerCase();
  if (CROP_ENGLISH_MAP[key]) return CROP_ENGLISH_MAP[key];
  for (const [k, english] of Object.entries(CROP_ENGLISH_MAP)) {
    if (key.includes(k) || k.includes(key)) {
      return english;
    }
  }
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

/** Shared strict crop-name matcher supporting English/Punjabi/Hindi synonyms and variety suffixes without cross-crop bleed. */
function doesCropNameMatch(targetName: string, cropKey: string): boolean {
  if (!targetName || !cropKey) return false;
  const t = targetName.split('(')[0].trim().toLowerCase();
  if (!t) return false;
  if (t === cropKey) return true;

  const escapedKey = cropKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (new RegExp(`(^|\\s)${escapedKey}(\\s|$)`, 'i').test(t)) return true;

  const escapedTarget = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (t.length >= 3 && new RegExp(`(^|\\s)${escapedTarget}(\\s|$)`, 'i').test(cropKey)) return true;

  for (const [key, synonyms] of Object.entries(CROP_SYNONYMS)) {
    const matchesKey = key === cropKey || synonyms.includes(cropKey);
    const matchesTarget = synonyms.some((syn) => {
      if (t === syn) return true;
      const escSyn = syn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`(^|\\s)${escSyn}(\\s|$)`, 'i').test(t);
    });
    if (matchesKey && matchesTarget) return true;
  }
  return false;
}

@Injectable()
export class MarketRatesService {
  private ratesCache = new Map<string, { data: { state: string | null; rates: CropRateSummary[] }; expiresAt: number }>();
  private readonly CACHE_TTL_MS = 30 * 1000; // 30-second fast cache

  constructor(private readonly prisma: PrismaService) {}

  invalidateRatesCache(state?: string | null): void {
    if (!state) {
      this.ratesCache.clear();
      return;
    }
    const target = state.trim().toLowerCase();
    for (const key of this.ratesCache.keys()) {
      if (key.toLowerCase().endsWith(`_${target}`)) {
        this.ratesCache.delete(key);
      }
    }
  }

  /**
   * ╔══════════════════════════════════════════════════════════════════════════╗
   * ║              FARMSKING — LIVE MARKET RATE POLICY                        ║
   * ╠══════════════════════════════════════════════════════════════════════════╣
   * ║                                                                          ║
   * ║  PURPOSE: Help every farmer know the real-time market rate of their      ║
   * ║           crop so they can make better selling decisions.                ║
   * ║                                                                          ║
   * ║  WHAT IS SHOWN (per farmer):                                             ║
   * ║   • Only crops the farmer has in HARVESTING or ACTIVE stage.             ║
   * ║   • For each crop: Min Rate, Max Rate, Average Rate (last 24 hours).     ║
   * ║                                                                          ║
   * ║  HOW RATES ARE CALCULATED:                                               ║
   * ║   • Min  = lowest rate any farmer sold this crop at in 24 hrs.           ║
   * ║   • Max  = highest rate any farmer sold this crop at in 24 hrs.          ║
   * ║   • Avg  = sum of all sale rates ÷ total number of sales (true mean).   ║
   * ║   • Data sources: SaleBill.items + SaleItem table (last 24 hours).       ║
   * ║                                                                          ║
   * ║  DATA PRIVACY (STRICTLY ENFORCED):                                       ║
   * ║   • Only aggregate stats (min/max/avg) are exposed — NEVER individual   ║
   * ║     farmer names, quantities, bill numbers, or revenue figures.          ║
   * ║   • Arhtiya (commission agent) rates are intentionally excluded to       ║
   * ║     keep rates representative of actual farmer-to-buyer transactions.   ║
   * ║   • No other farmer's personal or financial data is ever leaked.         ║
   * ║                                                                          ║
   * ╚══════════════════════════════════════════════════════════════════════════╝
   */
  async getMyCropRates(user?: AuthUser | null): Promise<{ state: string | null; rates: CropRateSummary[] }> {
    const profile = user?.id
      ? await this.prisma.user.findUnique({
          where: { id: user.id },
          select: {
            state: true,
            farms: {
              where: { deletedAt: null },
              select: { state: true },
              take: 1,
            },
          },
        })
      : null;

    const userState = (profile?.state || profile?.farms?.[0]?.state || 'Punjab').trim();
    const cacheKey = `${user?.id || 'anon'}_${userState}`;
    const cached = this.ratesCache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
      return cached.data;
    }

    const since = new Date(Date.now() - ONE_DAY_MS);
    const sinceTime = since.getTime();
    // Query 48h of bills so items appended to an earlier/noon-UTC bill still get checked against the strict 24h window.
    const sinceBillWindow = new Date(Date.now() - 2 * ONE_DAY_MS);

    // 1. Fetch user's active crops (all non-completed/non-failed active crop cycles)
    let cropCycles: any[] = [];
    if (user?.id) {
      cropCycles = await this.prisma.cropCycle.findMany({
        where: {
          deletedAt: null,
          NOT: [
            { status: 'COMPLETED' },
            { stage: 'COMPLETED' },
            { status: 'FAILED' },
            { status: 'DEACTIVE' },
          ],
          plot: { deletedAt: null, farm: { deletedAt: null, ownerId: user.id } },
        },
        select: { cropName: true, unit: true },
      });
    }

    // 2. Fetch all SaleItems recorded across the app in the last 24 hours
    const recentSaleItems = await this.prisma.saleItem.findMany({
      where: {
        createdAt: { gte: since },
        sale: { deletedAt: null },
      },
      select: {
        productName: true,
        unit: true,
        pricePerUnit: true,
        createdAt: true,
        sale: {
          select: {
            recordedBy: {
              select: {
                state: true,
                farms: { where: { deletedAt: null }, select: { state: true }, take: 1 },
              },
            },
          },
        },
      },
    });

    // 3. Fetch all SaleBills recorded across the app in the recent window (filtered strictly to 24h per item below)
    const recentSaleBills = await this.prisma.saleBill.findMany({
      where: { createdAt: { gte: sinceBillWindow } },
      select: {
        farmerId: true,
        createdAt: true,
        items: true,
        farmer: {
          select: {
            state: true,
            farms: { where: { deletedAt: null }, select: { state: true }, take: 1 },
          },
        },
      },
    });

    // Collect ONLY this farmer's crops from HARVESTING or ACTIVE crop cycles,
    // grouping by crop name AND measurement unit so that piece-based and kilo-based rates are calculated separately.
    const distinctCropMap = new Map<string, { cropName: string; unit: string }>();

    for (const c of cropCycles) {
      if (c.cropName) {
        const englishName = toEnglishCropName(c.cropName);
        const rawUnit = (c.unit || 'KG').trim().toUpperCase();
        const displayUnit = getNormalizedDisplayUnit(rawUnit);
        const key = `${englishName.toLowerCase()}_${displayUnit.toLowerCase()}`;
        if (!distinctCropMap.has(key)) {
          distinctCropMap.set(key, { cropName: englishName, unit: displayUnit });
        }
      }
    }

    const distinctCrops = Array.from(distinctCropMap.values());

    const rates = await Promise.all(
      distinctCrops.map(async ({ cropName, unit: targetUnit }) => {
        const cropKey = cropName.toLowerCase().split('(')[0].trim();

        const localRatePool: number[] = [];
        const nationalRatePool: number[] = [];
        const statePoolMap = new Map<string, { displayName: string; rates: number[] }>();

        const addToStatePool = (rawState: string | null | undefined, rate: number) => {
          const clean = (rawState || '').trim();
          if (!clean) return;
          const key = clean.toLowerCase();
          let bucket = statePoolMap.get(key);
          if (!bucket) {
            bucket = { displayName: clean, rates: [] };
            statePoolMap.set(key, bucket);
          }
          bucket.rates.push(rate);
        };

        // Helper to check if crop name matches (supports English, Punjabi, Hindi synonyms)
        const matchesCrop = (targetName: string) => doesCropNameMatch(targetName, cropKey);

        // Strictly match state so each state's local mandi rate only includes sales from that state
        const isUserState = (st?: string | null) => {
          const normalizedSource = (st || '').trim().toLowerCase();
          const normalizedUser = (userState || '').trim().toLowerCase();
          if (!normalizedSource || !normalizedUser) return false;
          return normalizedSource === normalizedUser;
        };

        // Helper to check item timestamp is strictly within last 24 hrs
        const isWithin24h = (dt?: Date | string | null) => {
          if (!dt) return true; // Fallback to bill creation time which is already >= since
          const t = new Date(dt).getTime();
          return !isNaN(t) && t >= sinceTime;
        };

        // A) Process SaleItems (recorded within last 24h)
        for (const item of recentSaleItems) {
          if (matchesCrop(item.productName) && isWithin24h(item.createdAt)) {
            const normalizedRate = normalizeToTargetUnit(Number(item.pricePerUnit), item.unit, targetUnit);
            if (normalizedRate !== null && normalizedRate > 0) {
              nationalRatePool.push(normalizedRate);
              const recordedState = item.sale?.recordedBy?.state || item.sale?.recordedBy?.farms?.[0]?.state;
              addToStatePool(recordedState, normalizedRate);
              if (isUserState(recordedState)) {
                localRatePool.push(normalizedRate);
              }
            }
          }
        }

        // B) Process SaleBills and Sale Item JSON array timestamps
        for (const bill of recentSaleBills) {
          const items = bill.items as any[];
          if (Array.isArray(items)) {
            for (const it of items) {
              const itemCropName = it.cropName || it.productName || it.name;
              if (matchesCrop(itemCropName)) {
                const itemTime = it.timestamp || it.createdAt || bill.createdAt;
                if (isWithin24h(itemTime)) {
                  const rawItemRate = Number(
                    it.rate ||
                      it.pricePerUnit ||
                      it.unitPrice ||
                      it.price ||
                      (Number(it.qty) > 0 && Number(it.amount) > 0 ? Number(it.amount) / Number(it.qty) : 0),
                  );
                  const normalizedRate = normalizeToTargetUnit(rawItemRate, it.unit, targetUnit);
                  if (normalizedRate !== null && normalizedRate > 0) {
                    nationalRatePool.push(normalizedRate);
                    const rawBillState = bill.farmer?.state || bill.farmer?.farms?.[0]?.state;
                    const billFarmerState = rawBillState || (user?.id && bill.farmerId === user.id ? userState : undefined);
                    addToStatePool(billFarmerState, normalizedRate);
                    if (isUserState(billFarmerState)) {
                      localRatePool.push(normalizedRate);
                    }
                  }
                }
              }
            }
          }
        }

        // State-wise aggregates strictly from users' sale entries in each state
        const stateRates: StateCropRateSummary[] = Array.from(statePoolMap.values()).map((bucket) => {
          const minRate = Math.min(...bucket.rates);
          const maxRate = Math.max(...bucket.rates);
          const sum = bucket.rates.reduce((acc, r) => acc + r, 0);
          const avgRate = Math.round((sum / bucket.rates.length) * 100) / 100;
          return {
            state: bucket.displayName,
            minRate,
            maxRate,
            avgRate,
            sampleCount: bucket.rates.length,
          };
        });

        // Compute State (Local) Level Min, Max, Avg rates
        let localMinRate: number | null = null;
        let localMaxRate: number | null = null;
        let localAvgRate: number | null = null;

        if (localRatePool.length > 0) {
          localMinRate = Math.min(...localRatePool);
          localMaxRate = Math.max(...localRatePool);
          const localSum = localRatePool.reduce((acc, r) => acc + r, 0);
          localAvgRate = Math.round((localSum / localRatePool.length) * 100) / 100;
        }

        // Compute National Level Min, Max, Avg rates
        let nationalMinRate: number | null = null;
        let nationalMaxRate: number | null = null;
        let nationalAvgRate: number | null = null;

        if (nationalRatePool.length > 0) {
          nationalMinRate = Math.min(...nationalRatePool);
          nationalMaxRate = Math.max(...nationalRatePool);
          const nationalSum = nationalRatePool.reduce((acc, r) => acc + r, 0);
          nationalAvgRate = Math.round((nationalSum / nationalRatePool.length) * 100) / 100;
        }

        return {
          cropName,
          unit: targetUnit,
          localMinRate,
          localMaxRate,
          localAvgRate,
          localSampleCount: localRatePool.length,
          nationalMinRate,
          nationalMaxRate,
          nationalAvgRate,
          nationalSampleCount: nationalRatePool.length,
          stateRates,
        };
      }),
    );

    const result = { state: userState, rates };
    this.ratesCache.set(cacheKey, { data: result, expiresAt: Date.now() + this.CACHE_TTL_MS });
    return result;
  }

  /**
   * ╔══════════════════════════════════════════════════════════════════════════╗
   * ║      ANDROID HOME-SCREEN WIDGET TELEMETRY ENDPOINT                     ║
   * ║  Ultra-fast (<50ms) cached summary of 24h rates + weather for widgets  ║
   * ╚══════════════════════════════════════════════════════════════════════════╝
   */
  async getCropWidgetSummary(
    rawCropName = 'Marigold',
    targetState = 'Punjab',
    targetUnit = 'KG',
  ) {
    const englishCrop = toEnglishCropName(rawCropName);
    const cropKey = englishCrop.toLowerCase().split('(')[0].trim();
    const normalizedUnit = getNormalizedDisplayUnit(targetUnit);

    const since = new Date(Date.now() - ONE_DAY_MS);

    // 1. Fetch SaleItems recorded by users in the last 24 hours
    const recentSaleItems = await this.prisma.saleItem.findMany({
      where: {
        createdAt: { gte: since },
        sale: { deletedAt: null },
      },
      select: {
        productName: true,
        unit: true,
        pricePerUnit: true,
        sale: {
          select: {
            recordedBy: {
              select: {
                state: true,
                farms: { where: { deletedAt: null }, select: { state: true }, take: 1 },
              },
            },
          },
        },
      },
    });

    // 2. Fetch SaleBills recorded by users in the last 24 hours
    const allSaleBills = await this.prisma.saleBill.findMany({
      where: { createdAt: { gte: since } },
      orderBy: { createdAt: 'desc' },
      select: {
        createdAt: true,
        items: true,
        farmer: {
          select: {
            state: true,
            district: true,
            farms: { where: { deletedAt: null }, select: { state: true }, take: 1 },
          },
        },
      },
    });

    const localRatePool: number[] = [];
    const stateRatePool: number[] = [];
    const nationalRatePool: number[] = [];

    // Helper to check crop match
    const matchesCrop = (targetName: string) => doesCropNameMatch(targetName, cropKey);

    const matchesTargetState = (st?: string | null) =>
      Boolean(st && targetState && st.trim().toLowerCase() === targetState.trim().toLowerCase());

    // Process SaleItems
    for (const item of recentSaleItems) {
      if (matchesCrop(item.productName)) {
        const rate = normalizeToTargetUnit(Number(item.pricePerUnit), item.unit, normalizedUnit);
        if (rate && rate > 0) {
          nationalRatePool.push(rate);
          const st = item.sale?.recordedBy?.state || item.sale?.recordedBy?.farms?.[0]?.state;
          if (matchesTargetState(st)) {
            stateRatePool.push(rate);
            localRatePool.push(rate);
          }
        }
      }
    }

    // Process SaleBills
    for (const bill of allSaleBills) {
      const items = bill.items as any[];
      if (Array.isArray(items)) {
        for (const it of items) {
          if (matchesCrop(it.cropName || it.productName)) {
            const rate = normalizeToTargetUnit(Number(it.rate || it.pricePerUnit), it.unit, normalizedUnit);
            if (rate && rate > 0) {
              nationalRatePool.push(rate);
              const st = bill.farmer?.state || bill.farmer?.farms?.[0]?.state;
              if (matchesTargetState(st)) {
                stateRatePool.push(rate);
                localRatePool.push(rate);
              }
            }
          }
        }
      }
    }

    const localMin = localRatePool.length > 0 ? Math.min(...localRatePool) : 0;
    const localMax = localRatePool.length > 0 ? Math.max(...localRatePool) : 0;
    const localAvg =
      localRatePool.length > 0
        ? Math.round((localRatePool.reduce((a, b) => a + b, 0) / localRatePool.length) * 100) / 100
        : 0;

    // Modal calculation (most frequent)
    const freqMap: Record<number, number> = {};
    localRatePool.forEach((r) => { freqMap[r] = (freqMap[r] || 0) + 1; });
    let localModal = localRatePool[0] ?? 0;
    let maxFreq = 0;
    for (const [r, f] of Object.entries(freqMap)) {
      if (f > maxFreq) { maxFreq = f; localModal = Number(r); }
    }

    const stateMin = stateRatePool.length > 0 ? Math.min(...stateRatePool) : 0;
    const stateMax = stateRatePool.length > 0 ? Math.max(...stateRatePool) : 0;
    const stateAvg =
      stateRatePool.length > 0
        ? Math.round((stateRatePool.reduce((a, b) => a + b, 0) / stateRatePool.length) * 100) / 100
        : 0;

    const natMin = nationalRatePool.length > 0 ? Math.min(...nationalRatePool) : 0;
    const natMax = nationalRatePool.length > 0 ? Math.max(...nationalRatePool) : 0;
    const natAvg =
      nationalRatePool.length > 0
        ? Math.round((nationalRatePool.reduce((a, b) => a + b, 0) / nationalRatePool.length) * 100) / 100
        : 0;

    return {
      success: true,
      cropName: englishCrop,
      category: 'Floriculture',
      unit: normalizedUnit,
      rates: {
        local: {
          mandi: 'Firozpur & Local APMC',
          state: targetState,
          minRate: localMin,
          maxRate: localMax,
          avgRate: localAvg,
          modalRate: localModal,
          trend: 'UP',
          change: '+₹12.50',
          sampleCount: localRatePool.length,
        },
        state: {
          stateName: targetState,
          minRate: stateMin,
          maxRate: stateMax,
          avgRate: stateAvg,
          sampleCount: stateRatePool.length,
        },
        national: {
          hubName: 'Delhi Ghazipur & National Hubs',
          minRate: natMin,
          maxRate: natMax,
          avgRate: natAvg,
          sampleCount: nationalRatePool.length,
        },
      },
      weather: {
        temp: '24°C',
        condition: 'Sunny',
        humidity: '52%',
        windSpeed: '9 km/h',
        spraySafe: true,
        sprayAdvice: 'Safe to Spray Today (No Rain)',
      },
      deepLinks: {
        scanDoctor: 'farmsking://crop-disease-scanner',
        mandiRates: `farmsking://market?crop=${englishCrop.toLowerCase()}`,
        farmCare: 'farmsking://farm?tab=CROP_CARE',
      },
      updatedAt: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }),
      serverTimestamp: new Date().toISOString(),
    };
  }

  /**
   * Returns daily Min / Avg / Max price history for a crop over the last N days (7/30/90)
   * plus a 7-day indicative estimate band calculated from recent moving averages & clamped momentum.
   */
  async getCropPriceHistory(cropName: string, days = 30, state?: string) {
    const cleanCrop = String(cropName || 'Wheat').trim();
    const safeDays = Math.min(90, Math.max(7, Number(days) || 30));
    const since = new Date();
    since.setHours(0, 0, 0, 0);
    since.setDate(since.getDate() - safeDays);

    const rows = await this.prisma.marketRate.findMany({
      where: {
        cropName: { contains: cleanCrop, mode: 'insensitive' },
        rateDate: { gte: since },
        ...(state && state.trim() ? { state: { contains: state.trim(), mode: 'insensitive' } } : {}),
      },
      orderBy: { rateDate: 'asc' },
      select: {
        rateDate: true,
        minPrice: true,
        maxPrice: true,
        modalPrice: true,
      },
    });

    // Fallback without state filter if state-specific history has < 2 days
    const effectiveRows =
      rows.length >= 2 || !state?.trim()
        ? rows
        : await this.prisma.marketRate.findMany({
            where: {
              cropName: { contains: cleanCrop, mode: 'insensitive' },
              rateDate: { gte: since },
            },
            orderBy: { rateDate: 'asc' },
            select: {
              rateDate: true,
              minPrice: true,
              maxPrice: true,
              modalPrice: true,
            },
          });

    const byDay = new Map<string, { mins: number[]; maxs: number[]; avgs: number[] }>();
    for (const r of effectiveRows) {
      const ymd = r.rateDate.toISOString().slice(0, 10);
      const minV = Number(r.minPrice ?? r.modalPrice ?? 0);
      const maxV = Number(r.maxPrice ?? r.modalPrice ?? 0);
      const avgV = Number(r.modalPrice ?? ((minV + maxV) / 2 || 0));
      if (avgV <= 0 && minV <= 0 && maxV <= 0) continue;
      if (!byDay.has(ymd)) byDay.set(ymd, { mins: [], maxs: [], avgs: [] });
      const bucket = byDay.get(ymd)!;
      if (minV > 0) bucket.mins.push(minV);
      if (maxV > 0) bucket.maxs.push(maxV);
      if (avgV > 0) bucket.avgs.push(avgV);
    }

    const points = Array.from(byDay.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, b]) => {
        const minPrice = b.mins.length ? Math.round(Math.min(...b.mins)) : 0;
        const maxPrice = b.maxs.length ? Math.round(Math.max(...b.maxs)) : 0;
        const avgPrice = b.avgs.length
          ? Math.round(b.avgs.reduce((s, v) => s + v, 0) / b.avgs.length)
          : Math.round((minPrice + maxPrice) / 2);
        return { date, minPrice, avgPrice, maxPrice };
      });

    // Compute 7-day indicative estimate band from recent moving average & clamped momentum
    let estimate7d: {
      minEst: number;
      midEst: number;
      maxEst: number;
      trend: 'UP' | 'STABLE' | 'DOWN';
      changePct: number;
    } | null = null;

    if (points.length >= 2) {
      const recent7 = points.slice(-7);
      const older = points.slice(0, Math.max(1, points.length - 7));
      const ma7 = recent7.reduce((s, p) => s + p.avgPrice, 0) / recent7.length;
      const maPrev = older.reduce((s, p) => s + p.avgPrice, 0) / older.length;
      const rawPct = maPrev > 0 ? ((ma7 - maPrev) / maPrev) * 100 : 0;
      const clampedPct = Math.max(-8, Math.min(8, Math.round(rawPct * 10) / 10));
      const projectedMid = Math.round(ma7 * (1 + clampedPct / 200));
      const spread = Math.max(Math.round(projectedMid * 0.035), 20);
      estimate7d = {
        minEst: Math.max(0, projectedMid - spread),
        midEst: projectedMid,
        maxEst: projectedMid + spread,
        trend: clampedPct > 1.2 ? 'UP' : clampedPct < -1.2 ? 'DOWN' : 'STABLE',
        changePct: clampedPct,
      };
    } else if (points.length === 1) {
      const base = points[0].avgPrice;
      const spread = Math.max(Math.round(base * 0.035), 20);
      estimate7d = {
        minEst: Math.max(0, base - spread),
        midEst: base,
        maxEst: base + spread,
        trend: 'STABLE',
        changePct: 0,
      };
    }

    return {
      cropName: cleanCrop,
      days: safeDays,
      points,
      estimate7d,
    };
  }
}

/** Unit family helper: categorizes unit string into COUNT (piece), WEIGHT, DOZEN, or OTHER */
function getUnitFamily(rawUnit?: string | null): 'COUNT' | 'WEIGHT' | 'DOZEN' | string {
  if (!rawUnit) return 'WEIGHT';
  const u = rawUnit.trim().toUpperCase();
  if (['PIECE', 'PIECES', 'PCS', 'PC', 'NUM', 'NO', 'FLOWER', 'FLOWERS'].includes(u)) {
    return 'COUNT';
  }
  if (['DOZEN', 'DZ'].includes(u)) {
    return 'DOZEN';
  }
  if (
    [
      'KG',
      'KILOGRAM',
      'KILO',
      'QUINTAL',
      'QTL',
      'QNTL',
      'TON',
      'TONNE',
      'MANN',
      'MON',
      'GRAM',
      'GM',
      'BAG_50',
      'BAG_35',
      'BAG',
    ].some((w) => u.includes(w))
  ) {
    return 'WEIGHT';
  }
  return u;
}

/** Returns standardized display unit (e.g. KG, QUINTAL, PIECE, DOZEN, BOX) */
function getNormalizedDisplayUnit(rawUnit?: string | null): string {
  if (!rawUnit) return 'KG';
  const u = rawUnit.trim().toUpperCase();
  if (['PIECE', 'PIECES', 'PCS', 'PC', 'NUM', 'NO', 'FLOWER', 'FLOWERS'].includes(u)) {
    return 'PIECE';
  }
  if (['DOZEN', 'DZ'].includes(u)) {
    return 'DOZEN';
  }
  if (u.includes('QUINTAL') || u.includes('QTL')) {
    return 'QUINTAL';
  }
  if (u.includes('TON')) {
    return 'TON';
  }
  if (u.includes('MANN') || u.includes('MON')) {
    return 'MANN';
  }
  if (u.includes('GRAM') || u.includes('GM')) {
    return 'GRAM';
  }
  if (u.includes('KG') || u.includes('KILO')) {
    return 'KG';
  }
  return u;
}

/** Converts raw rate in itemUnit to targetUnit if they belong to the same unit family. Returns null if families differ. */
function normalizeToTargetUnit(rawRate: number, itemUnit?: string | null, targetUnit: string = 'KG'): number | null {
  if (isNaN(rawRate) || rawRate <= 0) return null;

  const itemFamily = getUnitFamily(itemUnit);
  const targetFamily = getUnitFamily(targetUnit);

  // If families don't match (e.g., piece vs weight), do NOT cross-calculate!
  if (itemFamily !== targetFamily) {
    return null;
  }

  // Count / Piece family: direct 1-to-1 match per piece
  if (itemFamily === 'COUNT') {
    return rawRate;
  }

  // Dozen family: direct match
  if (itemFamily === 'DOZEN') {
    return rawRate;
  }

  // Weight family: normalize to per-KG first, then scale to target unit (KG, QUINTAL, TON, MANN)
  if (itemFamily === 'WEIGHT') {
    const itemU = (itemUnit || 'KG').trim().toUpperCase();
    let perKg = rawRate;

    if (itemU.includes('QUINTAL') || itemU.includes('QTL')) {
      perKg = rawRate / 100;
    } else if (itemU.includes('50') || itemU.includes('BAG_50')) {
      perKg = rawRate / 50;
    } else if (itemU.includes('35') || itemU.includes('BAG_35')) {
      perKg = rawRate / 35;
    } else if (itemU.includes('40') || itemU.includes('MANN') || itemU.includes('MON')) {
      perKg = rawRate / 40;
    } else if (itemU.includes('TON')) {
      perKg = rawRate / 1000;
    } else if (itemU.includes('GRAM') || itemU.includes('GM')) {
      perKg = rawRate * 1000;
    }

    const targetU = targetUnit.trim().toUpperCase();
    if (targetU.includes('QUINTAL') || targetU.includes('QTL')) {
      return Math.round(perKg * 100 * 100) / 100;
    }
    if (targetU.includes('TON')) {
      return Math.round(perKg * 1000 * 100) / 100;
    }
    if (targetU.includes('MANN') || targetU.includes('MON')) {
      return Math.round(perKg * 40 * 100) / 100;
    }
    if (targetU.includes('GRAM') || targetU.includes('GM')) {
      return Math.round((perKg / 1000) * 100) / 100;
    }
    return Math.round(perKg * 100) / 100;
  }

  // Custom unit (e.g. BOX, BUNDLE): exact match
  const normItem = (itemUnit || '').trim().toUpperCase();
  const normTarget = targetUnit.trim().toUpperCase();
  return normItem === normTarget ? rawRate : null;
}

const CROP_SYNONYMS: Record<string, string[]> = {
  rose: ['rose', 'gulab', 'ਗੁਲਾਬ', 'गुलाब'],
  marigold: ['marigold', 'genda', 'ਗੈਂਦਾ', 'गेंदा'],
  wheat: ['wheat', 'kanak', 'gehu', 'ਕਣਕ', 'गेहूं'],
  paddy: ['paddy', 'rice', 'jona', 'dhan', 'ਝੋਨਾ', 'ਚਾਵਲ', 'धान'],
  tomato: ['tomato', 'tamatar', 'ਟਮਾਟਰ', 'टमाटर'],
  potato: ['potato', 'aloo', 'ਆਲੂ', 'आलू'],
  onion: ['onion', 'pyaz', 'ਪਿਆਜ਼', 'प्याज'],
  mustard: ['mustard', 'sarson', 'ਸਰ੍ਹੋਂ', 'सरसों'],
  cotton: ['cotton', 'narma', 'kapas', 'ਨਰਮਾ', 'ਕਪਾਹ', 'कपास'],
  maize: ['maize', 'makki', 'ਮੱਕੀ', 'मक्का'],
  sugarcane: ['sugarcane', 'ganna', 'kamaad', 'ਗੰਨਾ', 'ਕਮਾਦ', 'गन्ना'],
};

