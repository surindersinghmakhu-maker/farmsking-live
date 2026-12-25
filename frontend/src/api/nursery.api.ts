import { apiClient } from './client';

export interface NurseryBed {
  id: string;
  plotId: string;
  bedCode: string;
  dimensions?: string | null;
  capacityQty?: number | null;
  status: 'FREE' | 'GROWING' | 'READY' | string;
}

export interface NurseryPlot {
  id: string;
  name: string;
  totalArea?: number | null;
  areaUnit: string;
  plotType: string;
  location?: string | null;
  beds: NurseryBed[];
}

export interface NurseryBatch {
  id: string;
  plotId: string;
  bedId?: string | null;
  sourceType: string;
  cropName: string;
  variety?: string | null;
  isGrafted: boolean;
  graftedVariety?: string | null;
  graftingDate?: string | null;
  graftedQty: number;
  graftingFailedQty: number;
  graftingCost: number | string;
  seedCost: number | string;
  bedOtherCost: number | string;
  labourCost: number | string;
  plantedDate: string;
  expectedGermDays: number;
  actualGermDate?: string | null;
  plantedQty: number;
  germinatedQty: number;
  damagedQty: number;
  soldQty: number;
  keptInStockQty: number;
  reservedQty: number;
  estimatedReadyQty?: number;
  bedMaterialsJson?: Array<{
    inputItemId: string;
    itemName: string;
    category: string;
    qty: number;
    unit: string;
    rate: number;
    totalCost: number;
  }> | null;
  revenueEarned: number | string;
  status: 'GROWING' | 'READY' | 'COMPLETED' | string;
  notes?: string | null;
}

export interface NurseryDoseSchedule {
  id: string;
  plotId?: string | null;
  bedId?: string | null;
  batchId?: string | null;
  title: string;
  category: string;
  productName?: string | null;
  dosePerLitre?: string | null;
  scheduledDate: string;
  status: 'PENDING' | 'DONE' | 'SKIPPED' | string;
  notes?: string | null;
}

export interface NurseryLabourTask {
  id: string;
  workerId: string;
  workerName: string;
  plotId?: string | null;
  bedId?: string | null;
  batchId?: string | null;
  title: string;
  taskType: string;
  dueDate: string;
  wageAmount: number | string;
  wageMode: string;
  status: 'PENDING' | 'COMPLETED' | string;
  notes?: string | null;
}

export interface NurseryInventoryItem {
  id: string;
  buyerPartyId?: string | null;
  commissionPartyId?: string | null;
  isThirdPartyOrder?: boolean;
  supplierPartyId?: string | null;
  supplierName?: string | null;
  supplierRate?: number | string;
  saleBillId?: string | null;
  plantName: string;
  variety?: string | null;
  plantType: string;
  isGrafted: boolean;
  totalAddedQty: number;
  soldQty: number;
  deadQty: number;
  reservedQty: number;
  availableQty: number;
  avgCostPerPlant: number | string;
  sellingPricePerPlant: number | string;
  totalMortalityLoss: number | string;
  totalRevenue: number | string;
  locationTag?: string | null;
}

export interface SeedProductionLot {
  id: string;
  cropName: string;
  variety?: string | null;
  lotNumber: string;
  harvestDate: string;
  rawWeightKg: number;
  cleanWeightKg: number;
  availableQty: number;
  unitLabel: string;
  productionCost: number | string;
  costPerUnit: number | string;
  sellingPricePerUnit: number | string;
  germinationPct?: number | null;
  soldQty: number;
  usedInNurseryQty: number;
}

export interface NurseryBookingOrder {
  id: string;
  bookingCode: string;
  bookedByKingId?: string | null;
  bookedByName: string;
  isOnBehalf: boolean;
  buyerName: string;
  buyerMobile?: string | null;
  buyerKingId?: string | null;
  buyerVillage?: string | null;
  buyerPartyId?: string | null;
  commissionPartyId?: string | null;
  isThirdPartyOrder?: boolean;
  supplierPartyId?: string | null;
  supplierName?: string | null;
  supplierRate?: number | string;
  saleBillId?: string | null;
  plantName: string;
  variety?: string | null;
  qty: number;
  ratePerPlant: number | string;
  discountAmount: number | string;
  totalAmount: number | string;
  advancePaid: number | string;
  balanceDue: number | string;
  paymentMode: string;
  commissionType: string;
  commissionRate: number | string;
  commissionAmount: number | string;
  commissionAddedToOutstanding: boolean;
  expectedDeliveryDate?: string | null;
  bookingDate?: string | null;
  orderValidDate?: string | null;
  perPlantDiscount?: number | string;
  deliveryMethod?: string | null;
  isReferred?: boolean;
  referrerPartyId?: string | null;
  referrerName?: string | null;
  cancelReason?: string | null;
  cancelledBy?: string | null;
  forfeitedToIncome?: boolean;
  refundablePayable?: number | string;
  status: string;
  createdAt: string;
}

export interface NurseryInputCategory {
  id: string;
  name: string;
}

export interface NurseryInputItem {
  id: string;
  name: string;
  category: string;
  unit: string;
  purchasedQty: number;
  soldQty: number;
  usedInBedQty: number;
  availableQty: number;
  avgBuyRate: number | string;
  defaultSellRate: number | string;
  supplierPartyId?: string | null;
  supplierName?: string | null;
  notes?: string | null;
}

export interface NurseryTransaction {
  id: string;
  flowType: string;
  supplierName?: string | null;
  buyerName?: string | null;
  itemName: string;
  qty: number;
  buyRate: number | string;
  sellRate: number | string;
  commissionAmount: number | string;
  totalAmount: number | string;
  netProfit: number | string;
  paymentMode: string;
  txDate: string;
  notes?: string | null;
}

export interface NurseryDashboardData {
  summary: {
    totalPlots: number;
    totalBeds: number;
    freeBeds: number;
    activeBeds: number;
    totalReadyPlants: number;
    totalDeadPlants: number;
    totalMortalityLoss: number;
    ownSaleProfit: number;
    tradingProfit: number;
    commissionEarned: number;
    seedProfit: number;
    totalBatchCosts: number;
    netProfit: number;
    pendingDoses: number;
    pendingLabourTasks: number;
    pendingBookings: number;
  };
  plots: NurseryPlot[];
  batches: NurseryBatch[];
  doses: NurseryDoseSchedule[];
  labourTasks: NurseryLabourTask[];
  inventoryItems: NurseryInventoryItem[];
  stockLossLogs: any[];
  seedLots: SeedProductionLot[];
  bookings: NurseryBookingOrder[];
  transactions: NurseryTransaction[];
  inputCategories?: NurseryInputCategory[];
  inputItems?: NurseryInputItem[];
  saleBills?: any[];
  farmPlots?: { id: string; name: string; area: number; cropCycles: { id: string; cropName: string; variety?: string | null; status: string }[] }[];
}

export const getNurseryDashboard = async (): Promise<NurseryDashboardData> => {
  const { data } = await apiClient.get<NurseryDashboardData>('/nursery/dashboard');
  return data;
};

export const lookupKingIdUser = async (q: string) => {
  const { data } = await apiClient.get('/nursery/lookup-king-id', { params: { q } });
  return data;
};

export const createNurseryPlot = async (payload: any) => (await apiClient.post('/nursery/plots', payload)).data;
export const createNurseryBed = async (payload: any) => (await apiClient.post('/nursery/beds', payload)).data;
export const startNurseryBatch = async (payload: any) => (await apiClient.post('/nursery/batches', payload)).data;
export const updateBatchGermination = async (id: string, payload: any) => (await apiClient.patch(`/nursery/batches/${id}/germination`, payload)).data;
export const logBatchGrafting = async (id: string, payload: any) => (await apiClient.patch(`/nursery/batches/${id}/grafting`, payload)).data;
export const completeNurseryBatch = async (id: string, payload: any) => (await apiClient.post(`/nursery/batches/${id}/complete`, payload)).data;
export const createNurseryDose = async (payload: any) => (await apiClient.post('/nursery/doses', payload)).data;
export const updateNurseryDoseStatus = async (id: string, status: string, cost?: number) => (await apiClient.patch(`/nursery/doses/${id}/status`, { status, cost })).data;
export const createNurseryLabourTask = async (payload: any) => (await apiClient.post('/nursery/labour-tasks', payload)).data;
export const completeNurseryLabourTask = async (id: string) => (await apiClient.post(`/nursery/labour-tasks/${id}/complete`)).data;
export const logNurseryStockLoss = async (id: string, payload: any) => (await apiClient.post(`/nursery/stock/${id}/loss`, payload)).data;
export const adjustNurseryStockQty = async (id: string, payload: { newAvailableQty: number; reason?: string; notes?: string }) =>
  (await apiClient.patch(`/nursery/stock/${id}/adjust`, payload)).data;
export const createSeedProductionLot = async (payload: any) => (await apiClient.post('/nursery/seed-lots', payload)).data;
export const recordNurseryTransaction = async (payload: any) => (await apiClient.post('/nursery/transactions', payload)).data;
export const createNurseryBooking = async (payload: any) => (await apiClient.post('/nursery/bookings', payload)).data;
export const completeNurseryBooking = async (id: string, payload: any) => (await apiClient.post(`/nursery/bookings/${id}/complete`, payload)).data;
export const extendBookingValidDate = async (id: string, orderValidDate: string) => (await apiClient.patch(`/nursery/bookings/${id}/extend`, { orderValidDate })).data;
export const cancelNurseryBooking = async (id: string, payload: { cancelledBy: 'NURSERY_EXPIRED' | 'FARMER'; cancelReason?: string }) => (await apiClient.post(`/nursery/bookings/${id}/cancel`, payload)).data;
export const createNurseryInputCategory = async (name: string) => (await apiClient.post('/nursery/input-categories', { name })).data;
export const recordNurseryPurchase = async (payload: any) => (await apiClient.post('/nursery/purchases', payload)).data;
export const recordNurseryMultiItemSale = async (payload: any) => (await apiClient.post('/nursery/sales', payload)).data;
export const updateBatchEstimatedQty = async (id: string, estimatedReadyQty: number) => (await apiClient.patch(`/nursery/batches/${id}/estimated-qty`, { estimatedReadyQty })).data;
export interface NurseryMarketplaceItem {
  id: string;
  nurseryOwnerId: string;
  nurseryName: string;
  nurseryKingId?: string | null;
  nurseryMobile?: string | null;
  location: string;
  plantName: string;
  variety?: string | null;
  plantType: string;
  isGrafted: boolean;
  availableQty: number;
  sellingPricePerPlant: number;
  locationTag?: string | null;
}

export const getNurseryMarketplace = async (q?: string): Promise<NurseryMarketplaceItem[]> => {
  const { data } = await apiClient.get<NurseryMarketplaceItem[]>('/nursery/marketplace', { params: q ? { q } : undefined });
  return data;
};

export const transferNurseryToOwnFarm = async (payload: any) => (await apiClient.post('/nursery/transfer-to-farm', payload)).data;
export const getMyNurseryCommissions = async (): Promise<{
  totalCommission: number;
  pendingCommission: number;
  entries: {
    id: string;
    reference: string;
    sourceType: 'BOOKING' | 'SALE';
    nurseryName: string;
    nurseryKingId?: string | null;
    buyerName: string;
    itemName: string;
    date: string;
    commissionRate: number;
    commissionAmount: number;
    status: string;
  }[];
}> => (await apiClient.get('/nursery/my-commissions')).data;
