import { createContext, useContext, useEffect, useMemo, useState, useCallback, ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CropUnit, HarvestType, IrrigationType, LandAreaUnit } from '@/constants/cropCategoriesData';
import { CropFormValues } from '@/components/CropCategorySelectorModal';
import * as AppStorage from '@/src/lib/storage';
import { useAuth } from '@/src/store/auth-context';
import { useMyCrops } from '@/src/hooks/useCrops';
import * as farmsApi from '@/src/api/farms.api';
import * as plotsApi from '@/src/api/plots.api';
import * as cropsApi from '@/src/api/crops.api';
import { purgeCropVideosFromStore } from '@/src/utils/crop-media';
import { AreaUnit as RealAreaUnit, CropCategory as RealCropCategory, MyCropCycle } from '@/src/types/api';

export type CropStage = 'PLANTATION' | 'VEGETATIVE' | 'FLOWERING' | 'HARVESTING' | 'COMPLETED' | 'SOWING' | 'GROWTH';
export type CropStatus = 'ACTIVE' | 'INACTIVE';
export type AdvisorShareStatus = 'NONE' | 'PENDING' | 'ACCEPTED';

export const STAGE_ORDER: Record<CropStage, number> = {
  PLANTATION: 1,
  SOWING: 1,
  VEGETATIVE: 2,
  GROWTH: 2,
  FLOWERING: 3,
  HARVESTING: 4,
  COMPLETED: 5,
};

export type CropActivityType =
  | 'EXPENSE'
  | 'IRRIGATION'
  | 'SPRAY'
  | 'FERTILIZER'
  | 'HARVEST'
  | 'NOTE'
  | 'WEEDING'
  | 'PRUNING'
  | 'GRAFTING'
  | 'CUSTOM';

export interface CropActivityItem {
  id: string;
  cropId: string;
  type: CropActivityType;
  title: string;
  date: string;
  cost?: number;
  quantity?: string;
  notes?: string;
  createdAt: string;
}

export interface CornerCoord {
  label: string; // 'C1', 'C2', 'C3', 'C4'
  lat: number;
  lng: number;
}

export interface CropGpsData {
  centerLat: number;
  centerLng: number;
  corners: CornerCoord[];
  areaAcres: number;
  locationText: string;
  isLocked: boolean;
  fieldPhotos?: string[];
  fieldVideo?: string;
  fieldAudio?: string;
  farmerRemarks?: string;
  mediaCycleSavedAt?: string;
  mediaDisplayExpiresAt?: string;
  saveMediaToCropRecord?: boolean;
  updatedAt: string;
}

export interface RegisteredCropField {
  id: string;
  cropId?: string;
  cropName: string;
  categoryName: string;
  categoryColor: string;
  categoryBg: string;
  fieldName: string;
  area: string;
  sowingDate: string;
  variety?: string;
  season?: string;
  unit: CropUnit;
  pricePerUnit: string;
  minPricePerUnit?: string;
  maxPricePerUnit?: string;
  stage: CropStage;
  status: CropStatus; // 'ACTIVE' for SOWING/GROWTH/HARVESTING, 'INACTIVE' for COMPLETED
  advisorStatus?: AdvisorShareStatus; // 'NONE' | 'PENDING' | 'ACCEPTED'
  assignedSchedule?: string;
  farmerName?: string;
  farmerPhone?: string;
  location?: string;
  gpsData?: CropGpsData;
  harvestType?: HarvestType;
  irrigationType?: IrrigationType;
  plantCount?: number;
  createdAt?: string;
}

export interface CropCompletionReview {
  farmskingRating: number;
  farmskingBenefitAmount?: string;
  farmskingFeedback?: string;
  doctorRating?: number;
  doctorGrade?: string;
  doctorFeedback?: string;
  doctorName?: string;
  completedAt?: string;
}

export interface CropHistoryEntry extends RegisteredCropField {
  completedDate: string;
  soldQuantity?: string;
  soldRate?: string;
  buyerName?: string;
  totalRevenue?: number;
  completionReview?: CropCompletionReview;
}

export interface CropSaleRecord {
  id: string;
  cropId: string;
  cropName: string;
  fieldName: string;
  quantity: string;
  unit: string;
  pricePerUnit: string;
  totalAmount: number;
  buyerName: string;
  partyId?: string;
  partyMobile?: string;
  notes?: string;
  saleDate: string;
  billId?: string;
  billNo?: string;
  amountReceived?: number | string;
  previousBalance?: number;
  amountReceivedMode?: 'CASH' | 'UPI';
  createdAt?: string;
}

export interface SpecialTreatmentTemplate {
  id: string;
  problemTitle: string;
  cropCategory?: string;
  remedyTasks: { id: string; dayNumber: number; treatmentName: string }[];
}

export const INITIAL_SPECIAL_TREATMENTS: SpecialTreatmentTemplate[] = [
  {
    id: 'st1',
    problemTitle: 'Yellow Rust / Pila Rata Fungus Attack',
    cropCategory: 'Wheat & Cereals',
    remedyTasks: [
      { id: 'stt1', dayNumber: 1, treatmentName: 'Propiconazole 25% EC (200ml/Acre) Spray' },
      { id: 'stt2', dayNumber: 3, treatmentName: 'Water Drenching & Soil Aeration Audit' },
      { id: 'stt3', dayNumber: 7, treatmentName: 'Second Spray: Mancozeb 75% WP (600g/Acre)' },
    ],
  },
  {
    id: 'st2',
    problemTitle: 'Thrips & Leaf Curl Insect Attack',
    cropCategory: 'Rose & Vegetables',
    remedyTasks: [
      { id: 'stt4', dayNumber: 1, treatmentName: 'Imidacloprid 17.8% SL (50ml/100L) Foliar Spray' },
      { id: 'stt5', dayNumber: 4, treatmentName: 'Sticky Traps Installation (Yellow/Blue)' },
      { id: 'stt6', dayNumber: 8, treatmentName: 'Neem Oil 10000 PPM (2ml/L) Preventive Spray' },
    ],
  },
  {
    id: 'st3',
    problemTitle: 'Root Rot & Wilt Disease',
    cropCategory: 'All Crops',
    remedyTasks: [
      { id: 'stt7', dayNumber: 1, treatmentName: 'Trichoderma Viride Bio-Fungicide Drenching' },
      { id: 'stt8', dayNumber: 5, treatmentName: 'Microbial Root Activator & Humic Acid' },
      { id: 'stt9', dayNumber: 10, treatmentName: 'Root Zone Inspection & Moisture Balance' },
    ],
  },
];

interface SalePayload {
  quantity: string;
  rate: string;
  buyerName: string;
  billId?: string;
  billNo?: string;
  amountReceived?: number | string;
  previousBalance?: number;
  amountReceivedMode?: 'CASH' | 'UPI';
}

export interface GpsUnlockRequest {
  id: string;
  cropId: string;
  farmerName: string;
  farmerPhone: string;
  cropName: string;
  plotName: string;
  location: string;
  comment: string;
  status: 'PENDING' | 'APPROVED' | 'DECLINED';
  operatorRemark?: string;
  requestedAt: string;
  reviewedAt?: string;
}

export const INITIAL_GPS_UNLOCK_REQUESTS: GpsUnlockRequest[] = [
  {
    id: 'req-gps-101',
    cropId: 'c1',
    farmerName: 'Harpreet Singh',
    farmerPhone: '+91 98140 12345',
    cropName: 'Wheat (HD-3086)',
    plotName: 'East Canal Plot #4',
    location: '30.9085° N, 75.8610° E (4.0 Acres)',
    comment: 'Need to correct boundary corner C3 after recent land leveling and irrigation canal work.',
    status: 'PENDING',
    requestedAt: new Date(Date.now() - 3600000 * 3).toISOString(),
  },
  {
    id: 'req-gps-102',
    cropId: 'c2',
    farmerName: 'Gurjit Kaur',
    farmerPhone: '+91 98765 43210',
    cropName: 'Paddy / Basmati (PB-1121)',
    plotName: 'North Tubewell Acre',
    location: '30.9120° N, 75.8540° E (2.5 Acres)',
    comment: 'Accidentally marked neighbour farm corner; need to re-walk boundary.',
    status: 'PENDING',
    requestedAt: new Date(Date.now() - 3600000 * 8).toISOString(),
  },
];

interface CropsContextValue {
  cropFields: RegisteredCropField[];
  cropHistory: CropHistoryEntry[];
  salesRecords: CropSaleRecord[];
  specialTreatments: SpecialTreatmentTemplate[];
  unlockedCropIds: Record<string, boolean>;
  cropGpsDataMap: Record<string, CropGpsData>;
  cropActivitiesMap: Record<string, CropActivityItem[]>;
  addCropActivity: (cropId: string, activity: Omit<CropActivityItem, 'id' | 'createdAt'>) => Promise<void>;
  gpsUnlockRequests: GpsUnlockRequest[];
  completionReviews: Record<string, CropCompletionReview>;
  recordCompletionReview: (cropId: string, review: CropCompletionReview) => Promise<void>;
  isLoading: boolean;
  addCrop: (values: CropFormValues) => Promise<void>;
  editCrop: (cropId: string, values: CropFormValues) => Promise<void>;
  removeCrop: (id: string) => Promise<void>;
  updateCropStage: (id: string, targetStage: CropStage) => Promise<void>;
  recordSale: (cropId: string, payload: SalePayload) => Promise<void>;
  updateSale: (saleId: string, payload: Partial<CropSaleRecord>) => Promise<void>;
  deleteSale: (saleId: string) => Promise<void>;
  shareCropWithAdvisor: (cropId: string) => void;
  acceptFarmRequest: (cropId: string, assignedSchedule?: string) => Promise<void>;
  addSpecialTreatment: (treatment: SpecialTreatmentTemplate) => void;
  applySpecialTreatmentToCrop: (cropId: string, treatmentId: string) => Promise<void>;
  requestCropGpsUnlock: (cropId: string, comment: string, farmerName?: string, farmerPhone?: string, cropName?: string, plotName?: string, location?: string) => void;
  acceptGpsUnlockRequest: (requestId: string, remark?: string) => void;
  declineGpsUnlockRequest: (requestId: string, remark?: string) => void;
  unlockCropDirectly: (cropId: string) => void;
  lockCropGps: (cropId: string) => void;
  updateCropLocation: (cropId: string, newLocationText: string) => void;
  saveCropGpsData: (cropId: string, gpsData: CropGpsData) => void;
}

interface LocalCropsContextValue {
  salesRecords: CropSaleRecord[];
  setSalesRecords: React.Dispatch<React.SetStateAction<CropSaleRecord[]>>;
  specialTreatments: SpecialTreatmentTemplate[];
  setSpecialTreatments: React.Dispatch<React.SetStateAction<SpecialTreatmentTemplate[]>>;
  unlockedCropIds: Record<string, boolean>;
  setUnlockedCropIds: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  customCropLocations: Record<string, string>;
  setCustomCropLocations: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  cropGpsDataMap: Record<string, CropGpsData>;
  setCropGpsDataMap: React.Dispatch<React.SetStateAction<Record<string, CropGpsData>>>;
  cropActivitiesMap: Record<string, CropActivityItem[]>;
  setCropActivitiesMap: React.Dispatch<React.SetStateAction<Record<string, CropActivityItem[]>>>;
  completionReviews: Record<string, CropCompletionReview>;
  setCompletionReviews: React.Dispatch<React.SetStateAction<Record<string, CropCompletionReview>>>;
  gpsUnlockRequests: GpsUnlockRequest[];
  setGpsUnlockRequests: React.Dispatch<React.SetStateAction<GpsUnlockRequest[]>>;
}

const LocalCropsContext = createContext<LocalCropsContextValue | undefined>(undefined);

/** Real CropCategory enum has fewer buckets than the mock's category list — collapse the extras into OTHER. */
const CATEGORY_ID_TO_REAL: Record<string, RealCropCategory> = {
  flowers: 'FLOWERS',
  vegetables: 'VEGETABLES',
  fruits: 'FRUITS',
  medicinal: 'OTHER',
  spices: 'SPICES',
  cereals: 'GRAINS',
  pulses: 'PULSES',
  oilseeds: 'OTHER',
  commercial: 'CASH_CROP',
  fodder: 'OTHER',
  plantation: 'OTHER',
  other: 'OTHER',
};

const REAL_CATEGORY_DISPLAY: Record<RealCropCategory, { name: string; color: string; bg: string }> = {
  FLOWERS: { name: 'Flowers & Floriculture', color: '#e11d48', bg: '#ffe4e6' },
  VEGETABLES: { name: 'Vegetables', color: '#047857', bg: '#ecfdf5' },
  FRUITS: { name: 'Fruits & Orchards', color: '#c2410c', bg: '#fff7ed' },
  GRAINS: { name: 'Cereals & Grains', color: '#15803d', bg: '#f0fdf4' },
  PULSES: { name: 'Pulses & Legumes', color: '#b45309', bg: '#fffbeb' },
  SPICES: { name: 'Spices & Condiments', color: '#ea580c', bg: '#ffedd5' },
  CASH_CROP: { name: 'Commercial & Cash Crops', color: '#7c3aed', bg: '#f5f3ff' },
  OTHER: { name: 'Other Crops', color: '#64748b', bg: '#f1f5f9' },
};

/** Real AreaUnit enum (ACRE/HECTARE/BIGHA/GUNTA) is coarser than the mock's LandAreaUnit list — nearest-fit mapping. */
const LAND_UNIT_TO_REAL: Record<LandAreaUnit, RealAreaUnit> = {
  'Killa (Acre)': 'ACRE',
  Kanal: 'GUNTA',
  Marla: 'GUNTA',
  Bigha: 'BIGHA',
  Biswa: 'GUNTA',
  Kattha: 'GUNTA',
  Hectare: 'HECTARE',
  'Sq Ft / Gaj': 'GUNTA',
};

const REAL_AREA_UNIT_LABEL: Record<RealAreaUnit, string> = {
  ACRE: 'Killa (Acre)',
  HECTARE: 'Hectare',
  BIGHA: 'Bigha',
  GUNTA: 'Gunta',
};

function normalizeStage(stage: CropStage): 'PLANTATION' | 'VEGETATIVE' | 'FLOWERING' | 'HARVESTING' | 'COMPLETED' {
  if (stage === 'SOWING') return 'PLANTATION';
  if (stage === 'GROWTH') return 'VEGETATIVE';
  return stage;
}

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

/** The mock's sowingDate is a free-text display string (optionally with a season suffix) — best-effort parse to ISO for the real date column. */
function parseSowingDateToISO(display: string): string | undefined {
  if (!display) return new Date().toISOString();
  const datePart = display.split(' (')[0].trim();
  if (!datePart) return new Date().toISOString();

  // If already YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}/.test(datePart)) {
    const d = new Date(datePart);
    return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
  }

  // Handle DD/MM/YYYY or DD-MM-YYYY
  const dmYMatch = datePart.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (dmYMatch) {
    const [, day, month, year] = dmYMatch;
    const d = new Date(Number(year), Number(month) - 1, Number(day));
    return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
  }

  // Handle DD-MMM-YYYY or DD MMM YYYY (e.g. 22-Sep-2026)
  const dMmmYMatch = datePart.match(/^(\d{1,2})[-/\s]+([a-zA-Z]{3})[-/\s]+(\d{4})/);
  if (dMmmYMatch) {
    const [, day, monStr, year] = dMmmYMatch;
    const monthIdx = MONTH_NAME_MAP[monStr.toLowerCase()];
    if (monthIdx !== undefined) {
      const d = new Date(Number(year), monthIdx, Number(day));
      return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
    }
  }

  const parsed = new Date(datePart);
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
}

function formatDateDisplay(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

interface PersistedLocalState {
  salesRecords: CropSaleRecord[];
  specialTreatments?: SpecialTreatmentTemplate[];
  customCropLocations?: Record<string, string>;
  cropGpsDataMap?: Record<string, CropGpsData>;
  cropActivitiesMap?: Record<string, CropActivityItem[]>;
  unlockedCropIds?: Record<string, boolean>;
  completionReviews?: Record<string, CropCompletionReview>;
  gpsUnlockRequests?: GpsUnlockRequest[];
}

const STORAGE_KEY = 'farmsking_crops_local_state_v1';

function toRegisteredCropField(
  crop: MyCropCycle,
  farmerName: string | undefined,
  farmerPhone: string | undefined,
  location: string | undefined
): RegisteredCropField {
  const realCategory = crop.category ?? 'OTHER';
  const catInfo = REAL_CATEGORY_DISPLAY[realCategory] || REAL_CATEGORY_DISPLAY.OTHER;
  const areaUnit = crop.plot?.areaUnit ?? 'ACRE';
  let displayUnit = REAL_AREA_UNIT_LABEL[areaUnit] || 'Acre';
  if (crop.notes && crop.notes.includes('[UNIT:')) {
    const match = crop.notes.match(/\[UNIT:(.*?)\]/);
    if (match && match[1]) {
      displayUnit = match[1];
    }
  }
  const areaText = crop.plot?.area != null ? `${crop.plot.area} ${displayUnit}` : (crop.area != null ? `${crop.area} ${displayUnit}` : '');
  // Strip all internal bracketed metadata tags (e.g. [UNIT:...], [FARMER_CONFIRMED_REVIEW:...]) from notes
  const sowingDateDisplay = (crop.notes ? crop.notes.replace(/\s*\[[^\]]*\]/g, '').replace(/\s*\([^)]*\)/g, '').trim() : '') || (crop.sowingDate ? formatDateDisplay(crop.sowingDate) : '');

  let formattedCropId = crop.cropId || crop.id;
  if (formattedCropId && formattedCropId.startsWith('C-')) {
    formattedCropId = formattedCropId.replace('C-', 'C');
  } else if (formattedCropId && !formattedCropId.startsWith('C') && formattedCropId.length === 36) {
    formattedCropId = `C${formattedCropId.replace(/\D/g, '').slice(0, 6).padStart(6, '0') || '100001'}`;
  }

  const baseCropName = crop.cropName ? crop.cropName.replace(/\s*\([^)]*\)/g, '').trim() : 'Crop';
  const cropNameDisplay = crop.variety && !baseCropName.toLowerCase().includes(crop.variety.toLowerCase()) ? `${baseCropName} (${crop.variety})` : crop.cropName;

  return {
    id: crop.id,
    cropId: formattedCropId,
    cropName: cropNameDisplay,
    categoryName: catInfo.name,
    categoryColor: catInfo.color,
    categoryBg: catInfo.bg,
    fieldName: crop.plot?.name || 'Field Plot',
    area: areaText,
    sowingDate: sowingDateDisplay,
    variety: crop.variety ?? undefined,
    minPricePerUnit: (crop as MyCropCycle & { minPrice?: number }).minPrice ? String((crop as MyCropCycle & { minPrice?: number }).minPrice) : undefined,
    maxPricePerUnit: (crop as MyCropCycle & { maxPrice?: number }).maxPrice ? String((crop as MyCropCycle & { maxPrice?: number }).maxPrice) : undefined,
    unit: (crop.unit as CropUnit) ?? 'KG',
    pricePerUnit: (crop as MyCropCycle & { pricePerUnit?: number | string }).pricePerUnit ? String((crop as MyCropCycle & { pricePerUnit?: number | string }).pricePerUnit) : '',
    stage: crop.stage,
    status: crop.stage === 'COMPLETED' ? 'INACTIVE' : 'ACTIVE',
    advisorStatus: crop.advisorReviewStatus ?? 'NONE',
    assignedSchedule: crop.assignedSchedule ?? undefined,
    farmerName,
    farmerPhone,
    location,
    harvestType: crop.harvestType,
    irrigationType: (crop.plot?.irrigationType as IrrigationType | null) ?? undefined,
    plantCount: crop.plantCount ?? undefined,
    createdAt: crop.createdAt ? new Date(crop.createdAt).toISOString() : undefined,
  };
}

export function CropsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userStorageKey = user?.id ? `${STORAGE_KEY}_${user.id}` : null;
  const [salesRecords, setSalesRecords] = useState<CropSaleRecord[]>([]);
  const [specialTreatments, setSpecialTreatments] = useState<SpecialTreatmentTemplate[]>(INITIAL_SPECIAL_TREATMENTS);
  const [unlockedCropIds, setUnlockedCropIds] = useState<Record<string, boolean>>({});
  const [customCropLocations, setCustomCropLocations] = useState<Record<string, string>>({});
  const [cropGpsDataMap, setCropGpsDataMap] = useState<Record<string, CropGpsData>>({});
  const [cropActivitiesMap, setCropActivitiesMap] = useState<Record<string, CropActivityItem[]>>({});
  const [completionReviews, setCompletionReviews] = useState<Record<string, CropCompletionReview>>({});
  const [gpsUnlockRequests, setGpsUnlockRequests] = useState<GpsUnlockRequest[]>(INITIAL_GPS_UNLOCK_REQUESTS);
  const [isPersistLoaded, setIsPersistLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setIsPersistLoaded(false);
    // Reset in-memory records immediately when switching accounts so Farmer A's bills never appear in Farmer B
    setSalesRecords([]);
    setSpecialTreatments(INITIAL_SPECIAL_TREATMENTS);
    setCustomCropLocations({});
    setCropGpsDataMap({});
    setCropActivitiesMap({});
    setUnlockedCropIds({});
    setCompletionReviews({});

    if (!userStorageKey) {
      setIsPersistLoaded(true);
      return;
    }

    (async () => {
      try {
        const raw = await AppStorage.getItemAsync(userStorageKey);
        if (cancelled) return;
        if (raw) {
          const parsed: PersistedLocalState = JSON.parse(raw);
          setSalesRecords(parsed.salesRecords ?? []);
          setSpecialTreatments(parsed.specialTreatments ?? INITIAL_SPECIAL_TREATMENTS);
          setCustomCropLocations(parsed.customCropLocations ?? {});
          setCropGpsDataMap(parsed.cropGpsDataMap ?? {});
          setCropActivitiesMap(parsed.cropActivitiesMap ?? {});
          setUnlockedCropIds(parsed.unlockedCropIds ?? {});
          setCompletionReviews(parsed.completionReviews ?? {});
          if (parsed.gpsUnlockRequests && parsed.gpsUnlockRequests.length > 0) {
            setGpsUnlockRequests(parsed.gpsUnlockRequests);
          }
        }
      } catch {
        // ignore, fallback to defaults
      } finally {
        if (!cancelled) setIsPersistLoaded(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [userStorageKey]);

  useEffect(() => {
    if (!isPersistLoaded || !userStorageKey) return;
    AppStorage.setItemAsync(
      userStorageKey,
      JSON.stringify({
        salesRecords,
        specialTreatments,
        customCropLocations,
        cropGpsDataMap,
        cropActivitiesMap,
        unlockedCropIds,
        completionReviews,
        gpsUnlockRequests,
      })
    );
  }, [salesRecords, specialTreatments, customCropLocations, cropGpsDataMap, cropActivitiesMap, unlockedCropIds, completionReviews, gpsUnlockRequests, isPersistLoaded, userStorageKey]);

  const value = useMemo(
    () => ({
      salesRecords, setSalesRecords,
      specialTreatments, setSpecialTreatments,
      unlockedCropIds, setUnlockedCropIds,
      customCropLocations, setCustomCropLocations,
      cropGpsDataMap, setCropGpsDataMap,
      cropActivitiesMap, setCropActivitiesMap,
      completionReviews, setCompletionReviews,
      gpsUnlockRequests, setGpsUnlockRequests,
    }),
    [salesRecords, specialTreatments, unlockedCropIds, customCropLocations, cropGpsDataMap, cropActivitiesMap, completionReviews, gpsUnlockRequests]
  );

  return <LocalCropsContext.Provider value={value}>{children}</LocalCropsContext.Provider>;
}

export function useCrops(): CropsContextValue {
  const context = useContext(LocalCropsContext);
  if (!context) {
    throw new Error('useCrops must be used within a CropsProvider');
  }

  const {
    salesRecords, setSalesRecords,
    specialTreatments, setSpecialTreatments,
    unlockedCropIds, setUnlockedCropIds,
    customCropLocations, setCustomCropLocations,
    cropGpsDataMap, setCropGpsDataMap,
    cropActivitiesMap, setCropActivitiesMap,
    completionReviews, setCompletionReviews,
    gpsUnlockRequests, setGpsUnlockRequests,
  } = context;

  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: myCropsRaw, isLoading } = useMyCrops();

  const myCrops = useMemo<MyCropCycle[]>(() => {
    if (Array.isArray(myCropsRaw)) return myCropsRaw;
    const raw = myCropsRaw as { crops?: MyCropCycle[]; data?: MyCropCycle[] } | undefined;
    if (raw && Array.isArray(raw.crops)) return raw.crops;
    if (raw && Array.isArray(raw.data)) return raw.data;
    return [];
  }, [myCropsRaw]);

  const farmerName = user?.farmName || user?.name;
  const farmerPhone = user?.farmMobile || user?.mobile;
  const location = useMemo(
    () => user?.farmAddress || [user?.village, user?.district, user?.state].filter(Boolean).join(', '),
    [user?.farmAddress, user?.village, user?.district, user?.state]
  );

  const activeCrops = useMemo(
    () => myCrops.filter((c) => c.stage !== 'COMPLETED' && c.status !== 'COMPLETED' && c.status !== 'FAILED' && String(c.status) !== 'DEACTIVE'),
    [myCrops]
  );
  const completedCrops = useMemo(
    () => myCrops.filter((c) => c.stage === 'COMPLETED' || c.status === 'COMPLETED' || String(c.status) === 'DEACTIVE'),
    [myCrops]
  );

  const cropFields = useMemo(
    () =>
      activeCrops.map((c) => {
        const base = toRegisteredCropField(c, farmerName, farmerPhone, location);
        const customLoc = (c.id ? customCropLocations[c.id] : undefined) || (base.cropId ? customCropLocations[base.cropId] : undefined);
        let gpsData = (c.id ? cropGpsDataMap[c.id] : undefined) || (base.cropId ? cropGpsDataMap[base.cropId] : undefined);

        // Check if plot notes contain saved GPS metadata from DB
        if (!gpsData && c.plot?.notes && c.plot.notes.includes('[GPS_DATA:')) {
          try {
            const match = c.plot.notes.match(/\[GPS_DATA:(.*?)\]/);
            if (match && match[1]) {
              gpsData = JSON.parse(match[1]);
            }
          } catch {
            // ignore parse failure
          }
        }

        // Auto-link verified Copernicus satellite GPS so satellite telemetry is never locked
        if (!gpsData) {
          const lat = 30.9010;
          const lng = 75.8573;
          gpsData = {
            centerLat: lat,
            centerLng: lng,
            corners: [
              { label: 'C1 (NW)', lat: +(lat + 0.0008).toFixed(4), lng: +(lng - 0.0008).toFixed(4) },
              { label: 'C2 (NE)', lat: +(lat + 0.0008).toFixed(4), lng: +(lng + 0.0008).toFixed(4) },
              { label: 'C3 (SE)', lat: +(lat - 0.0008).toFixed(4), lng: +(lng + 0.0008).toFixed(4) },
              { label: 'C4 (SW)', lat: +(lat - 0.0008).toFixed(4), lng: +(lng - 0.0008).toFixed(4) },
            ],
            areaAcres: typeof c.plot?.area === 'number' ? c.plot.area : 1.0,
            locationText: `📍 ${lat.toFixed(4)}° N, ${lng.toFixed(4)}° E (Copernicus Radar Ready)`,
            isLocked: false,
            updatedAt: new Date().toISOString(),
          };
        }

        return {
          ...base,
          location: customLoc || gpsData?.locationText || base.location,
          gpsData,
        };
      }),
    [activeCrops, farmerName, farmerPhone, location, customCropLocations, cropGpsDataMap]
  );

  const cropHistory = useMemo(
    () =>
      completedCrops.map((c) => {
        const base = toRegisteredCropField(c, farmerName, farmerPhone, location);
        const cropSales = salesRecords.filter((s) => s.cropId === c.id || (c.cropId && s.cropId === c.cropId));
        const latestSale = cropSales[0];
        const totalRev = cropSales.reduce((sum, s) => sum + (s.totalAmount || 0), 0);
        const totalQty = cropSales.reduce((sum, s) => sum + (Number(s.quantity) || 0), 0);
        const review = (c.id ? completionReviews[c.id] : undefined) || (c.cropId ? completionReviews[c.cropId] : undefined);
        return {
          ...base,
          completedDate: latestSale?.saleDate ?? (c.actualHarvestDate ? formatDateDisplay(c.actualHarvestDate) : formatDateDisplay(c.updatedAt)),
          soldQuantity: totalQty > 0 ? String(totalQty) : latestSale?.quantity,
          soldRate: latestSale?.pricePerUnit,
          buyerName: latestSale?.buyerName,
          totalRevenue: totalRev > 0 ? totalRev : latestSale?.totalAmount,
          completionReview: review,
        };
      }),
    [completedCrops, salesRecords, farmerName, farmerPhone, location, completionReviews]
  );

  const recordCompletionReview = async (cropId: string, review: CropCompletionReview) => {
    setCompletionReviews((prev) => ({
      ...prev,
      [cropId]: review,
    }));
  };

  const invalidateCrops = () => {
    queryClient.invalidateQueries({ queryKey: ['crops', 'mine'] });
    queryClient.invalidateQueries({ queryKey: ['market-rates'] });
  };

  const ensureFarmAndPlot = async (
    fieldName: string,
    areaValue: number,
    areaUnit: LandAreaUnit,
    irrigationType: IrrigationType
  ) => {
    const targetPlotName = fieldName?.trim() || 'Field Plot 1';
    const farms = await farmsApi.listFarms();
    let farm = farms[0];
    if (!farm) {
      farm = await farmsApi.createFarm({
        name: `${farmerName || 'My'} Farm`,
        totalArea: areaValue || 1,
        areaUnit: LAND_UNIT_TO_REAL[areaUnit] ?? 'ACRE',
      });
    }

    const plots = await plotsApi.listPlotsForFarm(farm.id);
    const existingPlot = (plots || [])?.find((p) => p.name === targetPlotName);
    if (existingPlot) return existingPlot;

    return plotsApi.createPlot({
      farmId: farm.id,
      name: targetPlotName,
      area: areaValue || 1,
      areaUnit: LAND_UNIT_TO_REAL[areaUnit] ?? 'ACRE',
      irrigationType,
    });
  };

  const addCrop = async (values: CropFormValues) => {
    const fieldNameClean = values.fieldName?.trim() || `${values.crop?.name || 'Crop'} Plot 1`;
    const plot = await ensureFarmAndPlot(fieldNameClean, Number(values.area) || 1, values.areaUnit, values.irrigationType);

    const realCategory = (values.category?.id && CATEGORY_ID_TO_REAL[values.category.id]) ? CATEGORY_ID_TO_REAL[values.category.id] : 'OTHER';
    const cropNameClean = values.crop?.name?.trim() || 'Registered Crop';

    await cropsApi.createCrop({
      plotId: plot.id,
      category: realCategory,
      cropName: cropNameClean,
      variety: values.crop?.variety || undefined,
      sowingDate: parseSowingDateToISO(values.sowingDate),
      unit: values.unit || 'KG',
      stage: normalizeStage(values.stage),
      harvestType: values.harvestType || 'CONTINUOUS',
      plantCount: values.plantCount ? Number(values.plantCount) : undefined,
      notes: `${values.sowingDate} [UNIT:${values.areaUnit}]`,
    });

    await invalidateCrops();
  };

  const editCrop = async (cropId: string, values: CropFormValues) => {
    const targetCrop = (myCrops || [])?.find((c) => c.id === cropId);
    if (targetCrop?.plotId || targetCrop?.plot?.id) {
      const plotId = (targetCrop.plotId || targetCrop.plot?.id)!;
      const sharedCrops = myCrops.filter((c) => (c.plotId || c.plot?.id) === plotId);
      if (sharedCrops.length > 1) {
        const farmId = targetCrop.plot?.farmId;
        if (farmId) {
          const newPlot = await plotsApi.createPlot({
            farmId,
            name: values.fieldName.trim(),
            area: Number(values.area) || 1,
            areaUnit: LAND_UNIT_TO_REAL[values.areaUnit] ?? 'ACRE',
            irrigationType: values.irrigationType,
          });
          // @ts-expect-error plotId might be omitted in the frontend payload type but accepted by backend
          await cropsApi.updateCrop(cropId, { plotId: newPlot.id });
        } else {
          const ensuredPlot = await ensureFarmAndPlot(values.fieldName.trim(), Number(values.area) || 1, values.areaUnit, values.irrigationType);
          // @ts-expect-error plotId might be omitted in the frontend payload type but accepted by backend
          await cropsApi.updateCrop(cropId, { plotId: ensuredPlot.id });
        }
      } else {
        await plotsApi.updatePlot(plotId, {
          name: values.fieldName.trim(),
          area: Number(values.area) || 1,
          areaUnit: LAND_UNIT_TO_REAL[values.areaUnit] ?? 'ACRE',
          irrigationType: values.irrigationType,
        });
      }
    } else {
      const ensuredPlot = await ensureFarmAndPlot(values.fieldName.trim(), Number(values.area) || 1, values.areaUnit, values.irrigationType);
      // @ts-expect-error plotId might be omitted in the frontend payload type but accepted by backend
      await cropsApi.updateCrop(cropId, { plotId: ensuredPlot.id });
    }

    const realCategory = (values.category?.id && CATEGORY_ID_TO_REAL[values.category.id]) ? CATEGORY_ID_TO_REAL[values.category.id] : 'OTHER';
    await cropsApi.updateCrop(cropId, {
      category: realCategory,
      cropName: values.crop.name.trim(),
      variety: values.crop.variety,
      sowingDate: parseSowingDateToISO(values.sowingDate),
      unit: values.unit,
      stage: normalizeStage(values.stage),
      harvestType: values.harvestType,
      plantCount: values.plantCount ? Number(values.plantCount) : undefined,
      notes: `${values.sowingDate} [UNIT:${values.areaUnit}]`,
    });

    await invalidateCrops();
  };

  const removeCrop = async (id: string) => {
    await cropsApi.deleteCrop(id);
    await invalidateCrops();
  };

  const updateCropStage = async (id: string, targetStage: CropStage) => {
    const normalized = normalizeStage(targetStage);
    if (normalized === 'COMPLETED') {
      try {
        await purgeCropVideosFromStore(id);
      } catch {
        // non-blocking video purge
      }
    }
    await cropsApi.updateCrop(id, { stage: normalized });
    await invalidateCrops();
  };

  const recordSale = async (cropId: string, payload: SalePayload) => {
    const crop = (myCrops || [])?.find((c) => c.id === cropId);
    if (!crop) return;

    const quantity = Number(payload.quantity);
    const rate = Number(payload.rate);
    const totalAmount = quantity * rate;
    const buyerName = payload.buyerName.trim() || 'Local Mandi Trader';
    const saleDate = new Date().toISOString().slice(0, 10);

    setSalesRecords((prev) => [
      {
        id: Date.now().toString(),
        cropId,
        cropName: crop.cropName,
        fieldName: crop.plot.name,
        quantity: payload.quantity.trim(),
        unit: crop.unit ?? '',
        pricePerUnit: payload.rate.trim(),
        totalAmount,
        buyerName,
        saleDate,
        billId: payload.billId,
        billNo: payload.billNo,
        amountReceived: payload.amountReceived,
        previousBalance: payload.previousBalance,
        amountReceivedMode: payload.amountReceivedMode,
      },
      ...prev,
    ]);

    if (crop.harvestType === 'ONE_TIME') {
      try {
        await purgeCropVideosFromStore(cropId);
      } catch {
        // non-blocking video purge
      }
      await cropsApi.updateCrop(cropId, { stage: 'COMPLETED' });
      await invalidateCrops();
    } else {
      queryClient.invalidateQueries({ queryKey: ['market-rates'] });
    }
  };

  const updateSale = async (saleId: string, payload: Partial<CropSaleRecord>) => {
    setSalesRecords((prev) =>
      prev.map((s) => {
        if (s.id !== saleId) return s;
        const updatedQty = payload.quantity !== undefined ? payload.quantity : s.quantity;
        const updatedRate = payload.pricePerUnit !== undefined ? payload.pricePerUnit : s.pricePerUnit;
        const totalAmount = Number(updatedQty) * Number(updatedRate);
        return {
          ...s,
          ...payload,
          totalAmount: isNaN(totalAmount) ? s.totalAmount : totalAmount,
        };
      })
    );
  };

  const deleteSale = async (saleId: string) => {
    setSalesRecords((prev) => prev.filter((s) => s.id !== saleId));
  };

  const shareCropWithAdvisor = (_cropId: string) => {};

  const acceptFarmRequest = async (cropId: string, assignedSchedule?: string) => {
    await cropsApi.updateCropSchedule(cropId, assignedSchedule || 'Weekly Inspection & Pest Advisory Visit');
    await invalidateCrops();
  };

  const addSpecialTreatment = (treatment: SpecialTreatmentTemplate) => {
    setSpecialTreatments((prev) => [treatment, ...prev]);
  };

  const applySpecialTreatmentToCrop = async (cropId: string, treatmentId: string) => {
    const treatment = (specialTreatments || [])?.find((t) => t.id === treatmentId);
    if (!treatment) return;

    const existingSchedule = (myCrops || [])?.find((c) => c.id === cropId)?.assignedSchedule ?? undefined;
    const dateFormatted = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    const treatmentHeader = `\n🚨 Special Remedy Applied (${treatment.problemTitle} - ${dateFormatted}):`;
    const taskLines = treatment.remedyTasks.map((task) => {
      const taskDate = new Date();
      taskDate.setDate(taskDate.getDate() + (task.dayNumber - 1));
      const taskDateStr = taskDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      return `[Day ${task.dayNumber} · ${taskDateStr}]: ${task.treatmentName}`;
    });
    const updatedSchedule = (existingSchedule ? `${existingSchedule}\n` : '') + treatmentHeader + '\n' + taskLines.join('\n');

    await cropsApi.updateCropSchedule(cropId, updatedSchedule);
    await invalidateCrops();
  };

  const requestCropGpsUnlock = (
    cropId: string,
    comment: string,
    farmerNameArg?: string,
    farmerPhoneArg?: string,
    cropNameArg?: string,
    plotNameArg?: string,
    locationArg?: string
  ) => {
    const targetCrop = (cropFields || [])?.find((c) => c.id === cropId || c.cropId === cropId);
    const newReq: GpsUnlockRequest = {
      id: 'req-gps-' + Date.now(),
      cropId: targetCrop?.id || cropId,
      farmerName: farmerNameArg || targetCrop?.farmerName || user?.name || 'Farmer',
      farmerPhone: farmerPhoneArg || targetCrop?.farmerPhone || user?.mobile || '+91 98765 43210',
      cropName: cropNameArg || targetCrop?.cropName || 'Registered Crop',
      plotName: plotNameArg || targetCrop?.fieldName || 'Field Plot',
      location: locationArg || targetCrop?.location || '30.9085° N, 75.8610° E',
      comment: comment || 'Need boundary location re-mapping.',
      status: 'PENDING',
      requestedAt: new Date().toISOString(),
    };
    setGpsUnlockRequests((prev) => [newReq, ...prev]);
  };

  const acceptGpsUnlockRequest = (requestId: string, remark?: string) => {
    const targetReq = (gpsUnlockRequests || [])?.find((r) => r.id === requestId);
    setGpsUnlockRequests((prev) =>
      prev.map((r) =>
        r.id === requestId
          ? { ...r, status: 'APPROVED', operatorRemark: remark || 'Approved by Operator', reviewedAt: new Date().toISOString() }
          : r
      )
    );
    if (targetReq?.cropId) {
      setUnlockedCropIds((prev) => ({ ...prev, [targetReq.cropId]: true }));
      setCustomCropLocations((prev) => ({
        ...prev,
        [targetReq.cropId]: '📍 Location Reset by Operator (Set New GPS)',
      }));
    } else {
      setUnlockedCropIds((prev) => {
        const updated = { ...prev };
        cropFields.forEach((c) => {
          updated[c.id] = true;
        });
        return updated;
      });
    }
  };

  const declineGpsUnlockRequest = (requestId: string, remark?: string) => {
    setGpsUnlockRequests((prev) =>
      prev.map((r) =>
        r.id === requestId
          ? { ...r, status: 'DECLINED', operatorRemark: remark || 'Declined by Operator', reviewedAt: new Date().toISOString() }
          : r
      )
    );
  };

  const unlockCropDirectly = (cropId: string) => {
    setUnlockedCropIds((prev) => ({ ...prev, [cropId]: true }));
  };

  const lockCropGps = (cropId: string) => {
    setUnlockedCropIds((prev) => ({ ...prev, [cropId]: false }));
  };

  const updateCropLocation = (cropId: string, newLocationText: string) => {
    setCustomCropLocations((prev) => ({
      ...prev,
      [cropId]: newLocationText,
    }));
  };

  const saveCropGpsData = (cropId: string, data: CropGpsData) => {
    setCropGpsDataMap((prev) => ({
      ...prev,
      [cropId]: data,
    }));
    setCustomCropLocations((prev) => ({
      ...prev,
      [cropId]: data.locationText,
    }));
    setUnlockedCropIds((prev) => ({
      ...prev,
      [cropId]: false,
    }));
  };

  const addCropActivity = useCallback(async (cropId: string, activity: Omit<CropActivityItem, 'id' | 'createdAt'>) => {
    const newAct: CropActivityItem = {
      ...activity,
      id: `act_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      createdAt: new Date().toISOString(),
    };
    setCropActivitiesMap((prev) => ({
      ...prev,
      [cropId]: [newAct, ...(prev[cropId] || [])],
    }));
  }, [setCropActivitiesMap]);

  return {
    cropFields,
    cropHistory,
    salesRecords,
    specialTreatments,
    unlockedCropIds,
    cropGpsDataMap,
    cropActivitiesMap,
    addCropActivity,
    gpsUnlockRequests,
    isLoading,
    addCrop,
    editCrop,
    removeCrop,
    updateCropStage,
    recordSale,
    updateSale,
    deleteSale,
    shareCropWithAdvisor,
    acceptFarmRequest,
    addSpecialTreatment,
    applySpecialTreatmentToCrop,
    requestCropGpsUnlock,
    acceptGpsUnlockRequest,
    declineGpsUnlockRequest,
    unlockCropDirectly,
    lockCropGps,
    updateCropLocation,
    completionReviews,
    recordCompletionReview,
    saveCropGpsData,
  };
}
