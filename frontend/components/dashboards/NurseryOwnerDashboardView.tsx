import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  Linking,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from '@/src/utils/haptics';
import { RoleHeader } from './RoleHeader';
import { useAuth } from '@/src/store/auth-context';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { useLanguage } from '@/src/store/language-context';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { formatInr } from '@/src/utils/formatInr';
import { formatDateDDMMYYYY } from '@/src/utils/formatDate';
import { showAppToast } from '@/src/components/GlobalToastHost';
import { PartyPicker } from '@/src/components/PartyPicker';
import { useCreateParty, useParties } from '@/src/hooks/useParties';
import { useLabourWorkers } from '@/src/hooks/useLabour';
import {
  useCompleteNurseryBatch,
  useCompleteNurseryBooking,
  useCompleteNurseryLabourTask,
  useCreateNurseryBooking,
  useCreateNurseryDose,
  useCreateNurseryLabourTask,
  useCreateNurseryPlot,
  useCreateSeedProductionLot,
  useLogBatchGrafting,
  useLogNurseryStockLoss,
  useAdjustNurseryStockQty,
  useNurseryDashboard,
  useRecordNurseryTransaction,
  useStartNurseryBatch,
  useTransferNurseryToOwnFarm,
  useUpdateBatchEstimatedQty,
  useUpdateBatchGermination,
  useUpdateNurseryDoseStatus,
  useExtendBookingValidDate,
  useCancelNurseryBooking,
} from '@/src/hooks/useNursery';
import * as Print from 'expo-print';
import { CommissionHisabSection } from '@/src/components/CommissionHisabSection';
import {
  NurseryBookingSlipModal,
  NurseryOrderBookingModal,
  NurseryPurchaseModal,
  NurserySaleModal,
} from '@/src/components/NurseryAccountsModals';
import { lookupKingIdUser, type NurseryBatch, type NurseryBed, type NurseryBookingOrder, type NurseryInventoryItem, type NurseryPlot } from '@/src/api/nursery.api';
import type { Party } from '@/src/types/api';

type NurseryTab = 'BEDS' | 'STOCK' | 'SEEDS' | 'ORDERS' | 'TASKS' | 'ACCOUNTS';

const tap = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};

const NURSERY_TAB_META: Record<
  NurseryTab,
  { img: any; accent: string; grad: [string, string] }
> = {
  BEDS: { img: require('@/assets/images/nursery_tab_beds.jpg'), accent: '#16a34a', grad: ['#22c55e', '#15803d'] },
  STOCK: { img: require('@/assets/images/nursery_tab_stock.jpg'), accent: '#059669', grad: ['#10b981', '#047857'] },
  SEEDS: { img: require('@/assets/images/nursery_tab_seeds.jpg'), accent: '#d97706', grad: ['#f59e0b', '#b45309'] },
  ORDERS: { img: require('@/assets/images/nursery_tab_orders.jpg'), accent: '#7c3aed', grad: ['#8b5cf6', '#6d28d9'] },
  TASKS: { img: require('@/assets/images/nursery_tab_tasks.jpg'), accent: '#0284c7', grad: ['#38bdf8', '#0369a1'] },
  ACCOUNTS: { img: require('@/assets/images/nursery_tab_accounts.jpg'), accent: '#15803d', grad: ['#16a34a', '#166534'] },
};

function AnimatedNurseryTabPill({
  tabKey,
  label,
  count,
  active,
  isDark,
  cardBg,
  cardBorder,
  textColor,
  onPress,
}: {
  tabKey: NurseryTab;
  label: string;
  count: number;
  active: boolean;
  isDark: boolean;
  cardBg: string;
  cardBorder: string;
  textColor: string;
  onPress: () => void;
}) {
  const meta = NURSERY_TAB_META[tabKey];
  const scaleAnim = useRef(new Animated.Value(active ? 1.05 : 1)).current;
  const floatAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(scaleAnim, {
      toValue: active ? 1.06 : 1,
      friction: 5,
      tension: 120,
      useNativeDriver: true,
    }).start();

    if (active) {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(floatAnim, { toValue: -2.5, duration: 900, useNativeDriver: true }),
          Animated.timing(floatAnim, { toValue: 0, duration: 900, useNativeDriver: true }),
        ]),
      );
      loop.start();
      return () => loop.stop();
    } else {
      floatAnim.setValue(0);
    }
  }, [active]);

  const handlePress = () => {
    Animated.sequence([
      Animated.spring(scaleAnim, { toValue: 0.93, friction: 6, useNativeDriver: true }),
      Animated.spring(scaleAnim, { toValue: active ? 1.06 : 1, friction: 5, useNativeDriver: true }),
    ]).start();
    onPress();
  };

  return (
    <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={handlePress}
        style={[
          styles.tabChip,
          {
            paddingVertical: 7,
            paddingHorizontal: 11,
            backgroundColor: active ? meta.accent : (isDark ? cardBg : '#ffffff'),
            borderColor: active ? meta.accent : (isDark ? cardBorder : '#e2e8f0'),
            ...premiumShadow(active ? meta.accent : '#000000', active ? 'md' : 'xs'),
          },
        ]}
      >
        <Animated.View
          style={{
            width: 28,
            height: 28,
            borderRadius: 9,
            backgroundColor: '#ffffff',
            padding: 2,
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: 1.5,
            borderColor: active ? 'rgba(255,255,255,0.85)' : 'rgba(0,0,0,0.08)',
            transform: [{ translateY: floatAnim }],
            ...premiumShadow(meta.accent, 'xs'),
          }}
        >
          <Image
            source={meta.img}
            style={{ width: 23, height: 23, borderRadius: 7 }}
            resizeMode="cover"
          />
        </Animated.View>
        <Text style={[styles.tabText, { color: active ? '#ffffff' : textColor }]}>{label}</Text>
        {count > 0 ? (
          <View style={{ backgroundColor: active ? 'rgba(255,255,255,0.28)' : '#ef4444', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 999 }}>
            <Text style={{ fontSize: 9.5, fontFamily: FONT.extraBold, color: '#ffffff' }}>{count}</Text>
          </View>
        ) : null}
      </TouchableOpacity>
    </Animated.View>
  );
}

export function NurseryOwnerDashboardView({
  initialTab = 'BEDS',
  hideOverviewCard = false,
}: {
  initialTab?: NurseryTab;
  hideOverviewCard?: boolean;
} = {}) {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768;
  const { user } = useAuth();
  const { colors, isDark, isFreshNature } = useExecutiveTheme();
  const { t } = useLanguage();
  const { data, isLoading, refetch, isRefetching } = useNurseryDashboard(true);
  const { data: parties = [] } = useParties();
  const createParty = useCreateParty();
  const { data: workers = [] } = useLabourWorkers();

  const createPlot = useCreateNurseryPlot();
  const startBatch = useStartNurseryBatch();
  const updateGerm = useUpdateBatchGermination();
  const logGrafting = useLogBatchGrafting();
  const completeBatch = useCompleteNurseryBatch();
  const createDose = useCreateNurseryDose();
  const updateDoseStatus = useUpdateNurseryDoseStatus();
  const createLabourTask = useCreateNurseryLabourTask();
  const completeLabourTask = useCompleteNurseryLabourTask();
  const logStockLoss = useLogNurseryStockLoss();
  const adjustStockQty = useAdjustNurseryStockQty();
  const [adjustTarget, setAdjustTarget] = useState<any | null>(null);
  const [adjustForm, setAdjustForm] = useState({ newAvailableQty: '', reason: 'Germination Round Off' });
  const createSeedLot = useCreateSeedProductionLot();
  const recordTx = useRecordNurseryTransaction();
  const createBooking = useCreateNurseryBooking();
  const completeBooking = useCompleteNurseryBooking();
  const transferToFarm = useTransferNurseryToOwnFarm();
  const updateBatchEstQty = useUpdateBatchEstimatedQty();
  const extendBookingDate = useExtendBookingValidDate();
  const cancelBooking = useCancelNurseryBooking();

  const [activeTab, setActiveTab] = useState<NurseryTab>(initialTab);

  // New Nursery Accounts / Order Booking / Bed Materials state
  const [showPurchaseModal, setShowPurchaseModal] = useState(false);
  const [showNurserySaleModal, setShowNurserySaleModal] = useState(false);
  const [showOrderBookingModal, setShowOrderBookingModal] = useState(false);
  const [previewBookingSlip, setPreviewBookingSlip] = useState<NurseryBookingOrder | null>(null);
  const [extendTargetBooking, setExtendTargetBooking] = useState<NurseryBookingOrder | null>(null);
  const [extendDateInput, setExtendDateInput] = useState('');
  const [editEstQtyInput, setEditEstQtyInput] = useState('');
  const [sowSeedInputId, setSowSeedInputId] = useState('');
  const [sowSeedInputQty, setSowSeedInputQty] = useState('');
  const [sowMaterials, setSowMaterials] = useState<Array<{ inputItemId: string; qty: string }>>([]);
  const [sowEstReadyQty, setSowEstReadyQty] = useState('');
  const [bedGroupMode, setBedGroupMode] = useState<'PLOT' | 'CROP'>('PLOT');
  const [actualReadyOnComplete, setActualReadyOnComplete] = useState('');

  // Modals
  const [showPlotModal, setShowPlotModal] = useState(false);
  const [plotForm, setPlotForm] = useState({ name: '', totalArea: '', areaUnit: 'SQFT', plotType: 'SHADE_NET', bedCount: '6', bedCapacity: '5000' });

  const [sowTarget, setSowTarget] = useState<{ plot: NurseryPlot; bed?: NurseryBed } | null>(null);
  const [sowForm, setSowForm] = useState({
    sourceType: 'SEED_PANEERI',
    cropName: '',
    variety: '',
    plantedQty: '',
    seedCost: '',
    bedOtherCost: '',
    expectedGermDays: '10',
    seedLotId: '',
    useOwnSeedQty: '',
  });
  const [sowSupplier, setSowSupplier] = useState<Party | null>(null);
  const [selectedSowBedIds, setSelectedSowBedIds] = useState<string[]>([]);
  const [selectedSowPlotIds, setSelectedSowPlotIds] = useState<string[]>([]);

  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const monthStartStr = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  }, []);
  const [accFromDate, setAccFromDate] = useState<string>(monthStartStr);
  const [accToDate, setAccToDate] = useState<string>(todayStr);
  const [accPreset, setAccPreset] = useState<'MONTH' | '30D' | 'ALL'>('MONTH');

  const [activeBatchModal, setActiveBatchModal] = useState<NurseryBatch | null>(null);
  const [germForm, setGermForm] = useState({ germinatedQty: '', damagedQty: '', markReady: true });
  const [graftForm, setGraftForm] = useState({ graftedVariety: '', graftedQty: '', graftingFailedQty: '0', graftingCost: '', workerId: '' });
  const [completeForm, setCompleteForm] = useState({ sellNowQty: '', sellRate: '', moveToStockQty: '', sellingPricePerPlant: '' });
  const [completeBuyer, setCompleteBuyer] = useState<Party | null>(null);

  const [lossTarget, setLossTarget] = useState<NurseryInventoryItem | null>(null);
  const [lossForm, setLossForm] = useState({ qty: '', reason: 'Weather / Heat Stress' });

  const [showSeedModal, setShowSeedModal] = useState(false);
  const [seedForm, setSeedForm] = useState({ cropName: '', variety: '', lotNumber: '', rawWeightKg: '', cleanWeightKg: '', productionCost: '', sellingPricePerUnit: '', germinationPct: '90' });

  const [showDoseModal, setShowDoseModal] = useState(false);
  const [doseForm, setDoseForm] = useState({ title: '', category: 'DRENCHING', productName: '', dosePerLitre: '2 ml/L', batchId: '' });

  const [showTaskModal, setShowTaskModal] = useState(false);
  const [taskForm, setTaskForm] = useState({ workerId: '', title: '', taskType: 'BED_PREP', wageAmount: '500', wageMode: 'DAILY', batchId: '' });

  const [bookingForm, setBookingForm] = useState({
    isOnBehalf: false,
    lookupQuery: '',
    buyerName: '',
    buyerMobile: '',
    buyerKingId: '',
    buyerVillage: '',
    plantName: '',
    variety: '',
    inventoryItemId: '',
    qty: '',
    ratePerPlant: '',
    discountAmount: '0',
    advancePaid: '0',
    commissionType: 'PERCENT' as 'NONE' | 'PERCENT' | 'PER_PLANT',
    commissionRate: '5',
    isThirdPartyOrder: false,
    supplierRate: '',
  });
  const [bookingBuyerParty, setBookingBuyerParty] = useState<Party | null>(null);
  const [bookingSupplierParty, setBookingSupplierParty] = useState<Party | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<NurseryBookingOrder | null>(null);
  const [completingOrder, setCompletingOrder] = useState<NurseryBookingOrder | null>(null);
  const [completeOrderForm, setCompleteOrderForm] = useState({ deliveredQty: '', ratePerPlant: '', discountAmount: '0', finalPaymentReceived: '' });

  const [farmTransferTarget, setFarmTransferTarget] = useState<NurseryInventoryItem | null>(null);
  const [farmTransferForm, setFarmTransferForm] = useState({ farmPlotId: '', qty: '', cropName: '', notes: '' });

  const [tradeModalFlow, setTradeModalFlow] = useState<'STOCK_PURCHASE' | 'DIRECT_TRADE' | 'COMMISSION_HISSA' | 'OWN_SALE' | 'SEED_SALE' | null>(null);
  const [tradeForm, setTradeForm] = useState({ itemName: '', variety: '', qty: '', buyRate: '', sellRate: '', locationTag: '', transportCost: '0', commissionType: 'PERCENT' as 'PERCENT' | 'PER_PLANT', commissionRate: '0', inventoryItemId: '', seedLotId: '' });
  const [tradeSupplier, setTradeSupplier] = useState<Party | null>(null);
  const [tradeBuyer, setTradeBuyer] = useState<Party | null>(null);
  const [tradeAgent, setTradeAgent] = useState<Party | null>(null);

  const summary = data?.summary;
  const plots = data?.plots ?? [];
  const batches = data?.batches ?? [];
  const activeBatches = useMemo(() => batches.filter((b) => b.status !== 'COMPLETED'), [batches]);

  const batchByBedId = useMemo(() => {
    const map = new Map<string, NurseryBatch>();
    activeBatches.forEach((b) => {
      if (b.bedId) map.set(b.bedId, b);
    });
    return map;
  }, [activeBatches]);

  const handleSendBookingReminder = (ord: NurseryBookingOrder) => {
    const delDate = ord.expectedDeliveryDate ? formatDateDDMMYYYY(ord.expectedDeliveryDate) : 'soon';
    const validDate = ord.orderValidDate ? formatDateDDMMYYYY(ord.orderValidDate) : '';
    const msg = `Namaste ${ord.buyerName}, reminder for your FarmsKing Nursery Order #${ord.bookingCode}: ${ord.qty} ${ord.plantName}. Expected pickup/delivery: ${delDate}.${validDate ? ` Valid until: ${validDate}.` : ''} Balance Due: ${formatInr(Number(ord.balanceDue))}.`;
    const phoneDigits = String(ord.buyerMobile || '').replace(/\D/g, '').slice(-10);
    if (phoneDigits.length === 10) {
      Linking.openURL(`https://wa.me/91${phoneDigits}?text=${encodeURIComponent(msg)}`).catch(() => {
        Share.share({ message: msg }).catch(() => {});
      });
    } else {
      Share.share({ message: msg }).catch(() => {});
    }
  };

  const handlePrintBatchLabel = async (batch: NurseryBatch) => {
    const plot = plots.find((p) => p.id === batch.plotId);
    const bed = plot?.beds.find((b) => b.id === batch.bedId);
    const sownDate = new Date(batch.plantedDate);
    const estReadyDate = new Date(sownDate.getTime() + (batch.expectedGermDays || 10) * 86400000);
    const estQty = batch.estimatedReadyQty || batch.plantedQty;
    const trays = Math.max(1, Math.ceil(estQty / 98));
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8" /><style>
      @page { size: A4; margin: 12mm 15mm; }
      body { font-family: Arial, sans-serif; color: #0f172a; margin: 0; padding: 0; }
      .card { border: 2px solid #16a34a; border-radius: 10px; padding: 18px; page-break-inside: avoid; max-width: 520px; }
      .hdr { display: flex; justify-content: space-between; border-bottom: 1.5px solid #cbd5e1; padding-bottom: 8px; margin-bottom: 12px; }
      .title { font-size: 18px; font-weight: 800; color: #065f46; }
      .row { margin: 6px 0; font-size: 14px; }
      .lbl { color: #475569; font-weight: 700; }
    </style></head><body><div class="card">
      <div class="hdr"><span class="title">FARMSKING NURSERY · BATCH LABEL</span><span>#${batch.id.slice(0, 8).toUpperCase()}</span></div>
      <div class="row"><span class="lbl">Crop / Variety:</span> ${batch.cropName}${batch.variety ? ` (${batch.variety})` : ''}</div>
      <div class="row"><span class="lbl">Field / Bed:</span> ${plot?.name || 'Nursery'}${bed ? ` · ${bed.bedCode}` : ''}</div>
      <div class="row"><span class="lbl">Sowing Date:</span> ${formatDateDDMMYYYY(batch.plantedDate)}</div>
      <div class="row"><span class="lbl">Est. Ready Date:</span> ${formatDateDDMMYYYY(estReadyDate.toISOString())} (${batch.expectedGermDays} days)</div>
      <div class="row"><span class="lbl">Est. Ready Plants:</span> ${estQty} (~${trays} Pro-Trays)</div>
    </div></body></html>`;
    try {
      await Print.printAsync({ html });
    } catch {
      showAppToast('Could not open printer.', 'error');
    }
  };

  const accountsLedger = useMemo(() => {
    const fromMs = accPreset === 'ALL' ? 0 : new Date(`${accFromDate}T00:00:00`).getTime();
    const toMs = accPreset === 'ALL' ? Number.MAX_SAFE_INTEGER : new Date(`${accToDate}T23:59:59`).getTime();
    const inRange = (dateStr?: string | null) => {
      if (!dateStr) return accPreset === 'ALL';
      const ms = new Date(dateStr).getTime();
      if (Number.isNaN(ms)) return false;
      return ms >= fromMs && ms <= toMs;
    };

    const rows: { id: string; date: string; title: string; subtitle: string; buy: number; sell: number; net: number }[] = [];
    let totalRefundPayable = 0;

    for (const tx of data?.transactions ?? []) {
      if (!inRange(tx.txDate)) continue;
      const qty = Number(tx.qty || 0);
      if (tx.flowType === 'BOOKING_FORFEITED_INCOME') {
        const amt = Number(tx.totalAmount || 0);
        rows.push({
          id: `tx_${tx.id}`,
          date: tx.txDate,
          title: tx.itemName,
          subtitle: `Order Cancelled - Forfeited to Income${tx.buyerName ? ` · ${tx.buyerName}` : ''}`,
          buy: 0,
          sell: amt,
          net: amt,
        });
        continue;
      }
      if (tx.flowType === 'BOOKING_REFUND_PAYABLE') {
        const amt = Number(tx.totalAmount || 0);
        totalRefundPayable += amt;
        rows.push({
          id: `tx_${tx.id}`,
          date: tx.txDate,
          title: tx.itemName,
          subtitle: `Payable to Farmer${tx.buyerName ? ` · ${tx.buyerName}` : ''}`,
          buy: amt,
          sell: 0,
          net: -amt,
        });
        continue;
      }
      const buy = Number(tx.buyRate || 0) * qty;
      const sell = Number(tx.sellRate || 0) * qty + Number(tx.commissionAmount || 0);
      const net = tx.netProfit !== undefined && tx.netProfit !== null ? Number(tx.netProfit) : (sell - buy);
      rows.push({
        id: `tx_${tx.id}`,
        date: tx.txDate,
        title: tx.itemName,
        subtitle: `${tx.flowType.replace(/_/g, ' ')}${tx.buyerName ? ` · ${tx.buyerName}` : tx.supplierName ? ` · ${tx.supplierName}` : ''}`,
        buy,
        sell,
        net,
      });
    }

    for (const b of data?.batches ?? []) {
      const bDate = (b as any).sowDate || (b as any).createdAt;
      if (!inRange(bDate)) continue;
      const cost = Number(b.seedCost || 0) + Number(b.labourCost || 0) + Number(b.graftingCost || 0);
      if (cost <= 0) continue;
      rows.push({
        id: `batch_${b.id}`,
        date: bDate,
        title: `${b.cropName} (Batch Cost)`,
        subtitle: `Planted: ${b.plantedQty}`,
        buy: cost,
        sell: 0,
        net: -cost,
      });
    }

    for (const ord of data?.bookings ?? []) {
      if (!inRange(ord.createdAt)) continue;
      const income = Number(ord.advancePaid || 0);
      if (income <= 0) continue;
      rows.push({
        id: `ord_${ord.id}`,
        date: ord.createdAt,
        title: `Order #${ord.bookingCode} · ${ord.plantName}`,
        subtitle: `${ord.buyerName} (${ord.status})`,
        buy: 0,
        sell: income,
        net: income,
      });
    }

    for (const loss of data?.stockLossLogs ?? []) {
      const lDate = loss.lossDate || loss.createdAt;
      if (!inRange(lDate)) continue;
      const lossAmt = Number(loss.lossValue || 0);
      if (lossAmt <= 0) continue;
      rows.push({
        id: `loss_${loss.id}`,
        date: lDate,
        title: `Mortality / Dead Loss`,
        subtitle: `${loss.qty || 0} pcs · ${loss.reason || 'Loss'}`,
        buy: lossAmt,
        sell: 0,
        net: -lossAmt,
      });
    }

    rows.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    const totalBuy = rows.reduce((s, r) => s + r.buy, 0);
    const totalSell = rows.reduce((s, r) => s + r.sell, 0);
    const netProfit = totalSell - totalBuy;
    return { rows, totalBuy, totalSell, netProfit };
  }, [data, accFromDate, accToDate, accPreset]);

  const handleLookupKingId = async () => {
    if (!bookingForm.lookupQuery.trim()) return;
    try {
      const found = await lookupKingIdUser(bookingForm.lookupQuery.trim());
      if (found) {
        setBookingForm((f) => ({
          ...f,
          buyerName: found.name || f.buyerName,
          buyerMobile: found.mobile || f.buyerMobile,
          buyerKingId: found.kingId || f.buyerKingId,
          buyerVillage: [found.village, found.district].filter(Boolean).join(', ') || f.buyerVillage,
        }));
        showAppToast(`Found ${found.name} (${found.kingId || found.mobile})`, 'success');
      } else {
        showAppToast('No registered user found. Enter buyer details manually.', 'info');
      }
    } catch {
      showAppToast('Lookup failed. Enter buyer details manually.', 'error');
    }
  };

  const isProPlan = String(user?.nurseryPlanTier || 'BASIC').toUpperCase() === 'PRO';
  const planExpLabel = user?.nurseryPlanExpiresAt
    ? new Date(user.nurseryPlanExpiresAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
    : null;

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: isDesktop ? 28 : 104 },
        ]}
        showsVerticalScrollIndicator={Platform.OS === 'web'}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} tintColor="#16a34a" colors={['#16a34a', '#10b981']} />}
      >
        <RoleHeader
          currentRole="NURSERY_OWNER"
          profileName={user?.farmName || user?.name || 'Nursery Owner'}
          subtitle="My Nursery & Seedling Farm"
          avatarUrl={user?.photoUrl || undefined}
          planBadge={
            <View style={{ alignItems: 'flex-end', maxWidth: '100%', flexShrink: 1 }}>
              <LinearGradient
                colors={
                  isDark
                    ? ['#0f172a', '#1e293b', '#090e17']
                    : isProPlan
                    ? ['#fffbeb', '#fef3c7', '#fde68a']
                    : ['#ecfdf5', '#d1fae5', '#a7f3d0']
                }
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{
                  borderWidth: 1.5,
                  borderColor: isProPlan
                    ? (isDark ? 'rgba(245, 158, 11, 0.55)' : '#f59e0b')
                    : (isDark ? 'rgba(16, 185, 129, 0.45)' : '#10b981'),
                  borderRadius: 14,
                  paddingHorizontal: 11,
                  paddingVertical: 6,
                  gap: 2,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <Ionicons
                    name={isProPlan ? 'ribbon' : 'leaf'}
                    size={13}
                    color={isProPlan ? (isDark ? '#fbbf24' : '#b45309') : (isDark ? '#34d399' : '#047857')}
                  />
                  <Text
                    style={{
                      fontSize: 11.5,
                      fontFamily: FONT.extraBold,
                      color: isProPlan ? (isDark ? '#fef3c7' : '#78350f') : (isDark ? '#d1fae5' : '#065f46'),
                    }}
                    numberOfLines={1}
                  >
                    {isProPlan ? 'PRO NURSERY' : 'BASIC PLAN'}
                  </Text>
                </View>
                {planExpLabel ? (
                  <Text
                    style={{
                      fontSize: 9.5,
                      fontFamily: FONT.bold,
                      color: isProPlan ? (isDark ? '#fde68a' : '#92400e') : (isDark ? '#a7f3d0' : '#047857'),
                    }}
                    numberOfLines={1}
                  >
                    Exp: {planExpLabel}
                  </Text>
                ) : null}
              </LinearGradient>
            </View>
          }
        />

        {/* Hero Nursery Overview Card (hidden in Nursery, Stock & Accounts tabs) */}
        {!hideOverviewCard && activeTab !== 'STOCK' && activeTab !== 'ACCOUNTS' && (
        <LinearGradient
          colors={isDark ? ['#06281e', '#064e3b', '#047857'] : ['#065f46', '#047857', '#10b981']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.heroCard, premiumShadow('#047857', 'md')]}
        >
          <View style={styles.heroHeaderRow}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={styles.heroIconWrap}>
                  <Ionicons name="leaf" size={16} color="#ecfdf5" />
                </View>
                <Text style={styles.heroTitle} numberOfLines={1}>{t('nurseryOverview', 'Overview')}</Text>
              </View>
              <Text style={styles.heroSub} numberOfLines={1}>
                {summary?.totalPlots ?? 0} Fields · {summary?.activeBeds ?? 0} Active Beds · {summary?.freeBeds ?? 0} Free Beds
              </Text>
            </View>

            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.heroAddBtn}
              onPress={() => { tap(); setShowPlotModal(true); }}
            >
              <Ionicons name="add-circle" size={16} color="#065f46" />
              <Text style={styles.heroAddBtnText}>{t('addField', 'Add Field')}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.kpiRow}>
            <View style={styles.kpiBox}>
              <View style={styles.kpiTopRow}>
                <Text style={styles.kpiLabel}>{t('readyPlants', 'Ready Plants')}</Text>
                <Ionicons name="flower-outline" size={13} color="#a7f3d0" />
              </View>
              <Text style={styles.kpiVal}>{(summary?.totalReadyPlants ?? 0).toLocaleString('en-IN')}</Text>
              <Text style={styles.kpiTiny}>Dead / Loss: {summary?.totalDeadPlants ?? 0}</Text>
            </View>

            <View style={styles.kpiBox}>
              <View style={styles.kpiTopRow}>
                <Text style={styles.kpiLabel}>{t('pendingOrders', 'Pending Orders')}</Text>
                <Ionicons name="receipt-outline" size={13} color="#a7f3d0" />
              </View>
              <Text style={styles.kpiVal}>{summary?.pendingBookings ?? 0}</Text>
              <Text style={styles.kpiTiny}>Hissa: {formatInr(summary?.commissionEarned ?? 0)}</Text>
            </View>

            <View style={styles.kpiBox}>
              <View style={styles.kpiTopRow}>
                <Text style={styles.kpiLabel}>{t('netProfit', 'Net Profit')}</Text>
                <Ionicons name="trending-up-outline" size={13} color="#a7f3d0" />
              </View>
              <Text style={[styles.kpiVal, { color: (summary?.netProfit ?? 0) >= 0 ? '#86efac' : '#fca5a5' }]}>
                {formatInr(summary?.netProfit ?? 0)}
              </Text>
              <Text style={styles.kpiTiny}>Loss: -{formatInr(summary?.totalMortalityLoss ?? 0)}</Text>
            </View>
          </View>
        </LinearGradient>
        )}

        {/* Farmer-Style Quick Actions Section — Home Tab Only */}
        {!hideOverviewCard && activeTab !== 'STOCK' && activeTab !== 'ACCOUNTS' && (
        <View style={[styles.quickSectionCard, { backgroundColor: isDark ? colors.cardBg : '#ffffff', borderColor: isDark ? colors.cardBorder : '#e2e8f0' }]}>
          <View style={styles.rowBetween}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="flash" size={15} color="#16a34a" />
              <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('quickActions', 'Quick Actions')}</Text>
            </View>
            <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: colors.textMuted }}>1-Tap Nursery Entry</Text>
          </View>

          <View style={styles.quickGrid}>
            {(
              [
                {
                  label: '+ Sale Bill',
                  emoji: '🧾',
                  grad: ['#22c55e', '#16a34a', '#15803d'] as [string, string, string],
                  onPress: () => setShowNurserySaleModal(true),
                },
                {
                  label: '+ Purchase',
                  emoji: '🛒',
                  grad: ['#38bdf8', '#0284c7', '#0369a1'] as [string, string, string],
                  onPress: () => setShowPurchaseModal(true),
                },
                {
                  label: '+ Sow Batch',
                  emoji: '🌱',
                  grad: ['#10b981', '#059669', '#047857'] as [string, string, string],
                  onPress: () => {
                    if (plots[0]) {
                      setSowTarget({ plot: plots[0] });
                      setSelectedSowPlotIds([plots[0].id]);
                      setSelectedSowBedIds([]);
                    } else {
                      setShowPlotModal(true);
                    }
                  },
                },
                {
                  label: '+ Order Book',
                  emoji: '📋',
                  grad: ['#a78bfa', '#7c3aed', '#5b21b6'] as [string, string, string],
                  onPress: () => setShowOrderBookingModal(true),
                },
                {
                  label: '+ Spray / Care',
                  emoji: '🧪',
                  grad: ['#fbbf24', '#d97706', '#b45309'] as [string, string, string],
                  onPress: () => setShowDoseModal(true),
                },
                {
                  label: 'Expense / Hisab',
                  emoji: '📊',
                  grad: ['#f472b6', '#db2777', '#be185d'] as [string, string, string],
                  onPress: () => setActiveTab('ACCOUNTS'),
                },
              ]
            ).map((qa) => (
              <TouchableOpacity
                key={qa.label}
                activeOpacity={0.88}
                onPress={() => { tap(); qa.onPress(); }}
                style={{
                  flex: isDesktop ? 1 : undefined,
                  width: isDesktop ? undefined : '48.6%',
                  minWidth: 0,
                  borderRadius: RADIUS.md,
                  overflow: 'hidden',
                  ...premiumShadow(qa.grad[1], 'sm'),
                }}
              >
                <LinearGradient
                  colors={qa.grad}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 0, y: 1 }}
                  style={styles.quickGradientBtn}
                >
                  <Text style={{ fontSize: 16 }}>{qa.emoji}</Text>
                  <Text style={styles.quickGradientBtnText} numberOfLines={1}>{qa.label}</Text>
                  {!isDesktop && <Ionicons name="chevron-forward" size={14} color="rgba(255,255,255,0.88)" />}
                </LinearGradient>
              </TouchableOpacity>
            ))}
          </View>
        </View>
        )}

        {/* Home At-a-Glance: Ready Soon / Ready Today Beds Alert, Ready Stock & Booked Orders */}
        {activeTab !== 'STOCK' && activeTab !== 'ACCOUNTS' && (
          <View style={{ gap: 10 }}>
            {/* Ready Soon / Ready Today Beds Alert Card (based on expectedGermDays & Tray Count) */}
            {(() => {
              const nowMs = Date.now();
              const readySoon = (data?.batches ?? [])
                .filter((b) => b.status === 'GROWING')
                .map((b) => {
                  const plantedMs = new Date(b.plantedDate).getTime();
                  const daysPassed = Math.max(0, Math.floor((nowMs - plantedMs) / 86400000));
                  const daysLeft = (b.expectedGermDays || 10) - daysPassed;
                  const estQty = b.estimatedReadyQty || b.plantedQty;
                  const trays = Math.max(1, Math.ceil(estQty / 98));
                  return { batch: b, daysLeft, estQty, trays };
                })
                .filter((x) => x.daysLeft <= 3)
                .sort((a, b) => a.daysLeft - b.daysLeft);

              if (readySoon.length === 0) return null;
              return (
                <View style={[styles.card, { backgroundColor: isDark ? 'rgba(245,158,11,0.12)' : '#fffbeb', borderColor: '#f59e0b', gap: 6 }]}>
                  <View style={styles.rowBetween}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Ionicons name="alarm" size={16} color="#d97706" />
                      <Text style={[styles.sectionTitle, { color: '#b45309' }]}>
                        Ready Soon / Ready Today ({readySoon.length} Beds)
                      </Text>
                    </View>
                  </View>
                  {readySoon.slice(0, 4).map(({ batch, daysLeft, estQty, trays }) => (
                    <View key={`rs_${batch.id}`} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 }}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: colors.text }} numberOfLines={1}>
                          {batch.cropName} · {estQty} plants (~{trays} trays)
                        </Text>
                        <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: daysLeft <= 0 ? '#16a34a' : '#d97706' }}>
                          {daysLeft <= 0 ? '✅ Ready Today!' : `⏳ Ready in ${daysLeft} day(s)`}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={[styles.smallPillBtn, { backgroundColor: '#16a34a' }]}
                        onPress={() => {
                          tap();
                          setActiveBatchModal(batch);
                          setEditEstQtyInput(String(estQty));
                          setActualReadyOnComplete(String(estQty));
                        }}
                      >
                        <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#fff' }}>{t('manageBed', 'Manage Bed')}</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              );
            })()}
            {/* Ready Stock Summary Card */}
            <View style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, gap: 6 }]}>
              <View style={styles.rowBetween}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="flower" size={15} color="#16a34a" />
                  <Text style={[styles.sectionTitle, { color: colors.text }]}>
                    Ready Stock Overview ({summary?.totalReadyPlants ?? 0} Plants)
                  </Text>
                </View>
                <TouchableOpacity onPress={() => { tap(); setActiveTab('STOCK'); }}>
                  <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#16a34a' }}>View All →</Text>
                </TouchableOpacity>
              </View>
              {(data?.inventoryItems ?? []).filter((i) => i.availableQty > 0).length === 0 ? (
                <Text style={{ fontSize: 11.5, color: colors.textMuted }}>
                  No ready plants in stock yet. Purchase Ready Plants or complete a Bed to shift plants to stock.
                </Text>
              ) : (
                <View style={{ gap: 4 }}>
                  {(data?.inventoryItems ?? [])
                    .filter((i) => i.availableQty > 0)
                    .slice(0, 4)
                    .map((item) => (
                      <View key={`home_inv_${item.id}`} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 3 }}>
                        <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: colors.text, flex: 1 }} numberOfLines={1}>
                          • {item.plantName} {item.locationTag ? `(${item.locationTag})` : ''}
                        </Text>
                        <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: '#16a34a' }}>
                          {item.availableQty} avail · {formatInr(Number(item.sellingPricePerPlant))}/pl
                        </Text>
                      </View>
                    ))}
                </View>
              )}
            </View>

            {/* Booked Orders & Upcoming Deliveries Card */}
            {(() => {
              const activeOrders = (data?.bookings ?? [])
                .filter((b) => b.status !== 'COMPLETED' && b.status !== 'CANCELLED')
                .sort((a, b) => {
                  const da = a.expectedDeliveryDate ? new Date(a.expectedDeliveryDate).getTime() : Number.MAX_SAFE_INTEGER;
                  const db = b.expectedDeliveryDate ? new Date(b.expectedDeliveryDate).getTime() : Number.MAX_SAFE_INTEGER;
                  return da - db;
                });
              return (
                <View style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, gap: 6 }]}>
                  <View style={styles.rowBetween}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Ionicons name="calendar" size={15} color="#7c3aed" />
                      <Text style={[styles.sectionTitle, { color: colors.text }]}>
                        Booked Orders & Upcoming ({activeOrders.length})
                      </Text>
                    </View>
                    <TouchableOpacity onPress={() => { tap(); setActiveTab('ORDERS'); }}>
                      <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#7c3aed' }}>Manage →</Text>
                    </TouchableOpacity>
                  </View>
                  {activeOrders.length === 0 ? (
                    <Text style={{ fontSize: 11.5, color: colors.textMuted }}>
                      No pending booked orders. Tap "+ Order Book" above to book an order.
                    </Text>
                  ) : (
                    activeOrders.slice(0, 4).map((ord) => {
                      const isExpired = Boolean(ord.orderValidDate && new Date(ord.orderValidDate).getTime() < Date.now());
                      return (
                        <View
                          key={`home_ord_${ord.id}`}
                          style={{
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            paddingVertical: 5,
                            borderBottomWidth: 1,
                            borderBottomColor: isDark ? 'rgba(255,255,255,0.06)' : '#f1f5f9',
                            gap: 8,
                          }}
                        >
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: colors.text }} numberOfLines={1}>
                              #{ord.bookingCode} · {ord.plantName} ({ord.qty}) · {ord.buyerName}
                            </Text>
                            <Text style={{ fontSize: 10.5, color: isExpired ? '#dc2626' : colors.textMuted }}>
                              Del: {ord.expectedDeliveryDate ? formatDateDDMMYYYY(ord.expectedDeliveryDate) : 'TBD'}
                              {ord.orderValidDate ? ` · Valid: ${formatDateDDMMYYYY(ord.orderValidDate)}${isExpired ? ' (EXPIRED)' : ''}` : ''}
                            </Text>
                          </View>
                          <View style={{ alignItems: 'flex-end', gap: 2 }}>
                            <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: '#dc2626' }}>
                              Due: {formatInr(Number(ord.balanceDue))}
                            </Text>
                            <View style={{ flexDirection: 'row', gap: 8 }}>
                              <TouchableOpacity onPress={() => { tap(); handleSendBookingReminder(ord); }}>
                                <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#16a34a' }}>💬 Remind</Text>
                              </TouchableOpacity>
                              <TouchableOpacity onPress={() => { tap(); setPreviewBookingSlip(ord); }}>
                                <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#0284c7' }}>JPG Slip</Text>
                              </TouchableOpacity>
                            </View>
                          </View>
                        </View>
                      );
                    })
                  )}
                </View>
              );
            })()}
          </View>
        )}

        {/* Section Tabs */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
          {(
            [
              { key: 'BEDS', label: 'Fields & Beds', icon: 'grid-outline' as const, count: 0 },
              { key: 'STOCK', label: 'Ready Plants', icon: 'flower-outline' as const, count: 0 },
              { key: 'SEEDS', label: 'Seeds', icon: 'nutrition-outline' as const, count: 0 },
              { key: 'ORDERS', label: 'Orders', icon: 'receipt-outline' as const, count: summary?.pendingBookings ?? 0 },
              { key: 'TASKS', label: 'Sprays & Work', icon: 'construct-outline' as const, count: (summary?.pendingDoses ?? 0) + (summary?.pendingLabourTasks ?? 0) },
              { key: 'ACCOUNTS', label: 'Hisab', icon: 'stats-chart-outline' as const, count: 0 },
            ] as const
          ).map((tab) => (
            <AnimatedNurseryTabPill
              key={tab.key}
              tabKey={tab.key}
              label={tab.label}
              count={tab.count}
              active={activeTab === tab.key}
              isDark={isDark}
              cardBg={colors.cardBg}
              cardBorder={colors.cardBorder}
              textColor={colors.text}
              onPress={() => { tap(); setActiveTab(tab.key); }}
            />
          ))}
        </ScrollView>

        {isLoading ? (
          <View style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, alignItems: 'center', padding: 28 }]}>
            <ActivityIndicator color="#16a34a" size="large" />
            <Text style={{ fontSize: 12.5, fontFamily: FONT.medium, color: colors.textMuted, marginTop: 8 }}>Loading your nursery records...</Text>
          </View>
        ) : activeTab === 'BEDS' ? (
          <View style={{ gap: 10 }}>
            {/* Bed / Plot Grouping Switcher */}
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('bedsAndPlots', 'Beds & Plots')}</Text>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <TouchableOpacity
                  style={[styles.smallPillBtn, { backgroundColor: bedGroupMode === 'PLOT' ? '#16a34a' : (isDark ? '#1e293b' : '#e2e8f0') }]}
                  onPress={() => setBedGroupMode('PLOT')}
                >
                  <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: bedGroupMode === 'PLOT' ? '#fff' : colors.text }}>Group: By Plot</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.smallPillBtn, { backgroundColor: bedGroupMode === 'CROP' ? '#0284c7' : (isDark ? '#1e293b' : '#e2e8f0') }]}
                  onPress={() => setBedGroupMode('CROP')}
                >
                  <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: bedGroupMode === 'CROP' ? '#fff' : colors.text }}>Group: By Crop</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Bed / Plot Balance Sheet Summary (Grouped by Crop or Plot) */}
            {(data?.batches?.length ?? 0) > 0 && (
              <View style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, gap: 6 }]}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  📊 Bed / Plot Balance Sheet ({bedGroupMode === 'CROP' ? 'Grouped by Crop' : 'Latest Batches'})
                </Text>
                {(data?.batches ?? []).slice(0, 6).map((b) => {
                  const totalExp = Number(b.seedCost || 0) + Number(b.bedOtherCost || 0) + Number(b.labourCost || 0) + Number(b.graftingCost || 0);
                  const estQty = b.estimatedReadyQty || b.plantedQty;
                  const actualQty = b.status === 'COMPLETED' ? (b.germinatedQty || b.keptInStockQty + b.soldQty) : estQty;
                  const variance = actualQty - estQty;
                  return (
                    <View
                      key={`bs_${b.id}`}
                      style={{
                        paddingVertical: 6,
                        borderBottomWidth: 1,
                        borderBottomColor: isDark ? 'rgba(255,255,255,0.06)' : '#f1f5f9',
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: colors.text }} numberOfLines={1}>
                          {b.cropName} ({b.status})
                        </Text>
                        <Text style={{ fontSize: 10.5, color: colors.textMuted }}>
                          Est: {estQty} · Ready: {actualQty} ({variance >= 0 ? `+${variance}` : variance}) · Bal: {b.status === 'COMPLETED' ? 'NIL' : 'Active'}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: '#dc2626' }}>Exp: {formatInr(totalExp)}</Text>
                        <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#16a34a' }}>Rev: {formatInr(Number(b.revenueEarned || 0))}</Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}

            {plots.length === 0 ? (
              <View style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, alignItems: 'center', padding: 24 }]}>
                <View style={styles.emptyIconCircle}>
                  <Ionicons name="leaf-outline" size={28} color="#16a34a" />
                </View>
                <Text style={[styles.cardTitle, { color: colors.text, marginTop: 10 }]}>No Nursery Fields Yet</Text>
                <Text style={{ fontSize: 12, color: colors.textMuted, textAlign: 'center', marginTop: 4, maxWidth: 280 }}>
                  Add your first nursery field or shed with beds to start tracking sowing, germination, and plant sales.
                </Text>
                <TouchableOpacity style={[styles.primaryBtn, { marginTop: 14, paddingHorizontal: 18 }]} onPress={() => { tap(); setShowPlotModal(true); }}>
                  <Text style={styles.primaryBtnText}>+ Add Nursery Field</Text>
                </TouchableOpacity>
              </View>
            ) : (
              plots.map((plot) => (
                <View key={plot.id} style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <Text style={[styles.cardTitle, { color: colors.text }]}>{plot.name}</Text>
                        <View style={[styles.statusBadge, { backgroundColor: isDark ? 'rgba(22,163,74,0.18)' : '#dcfce7' }]}>
                          <Text style={{ fontSize: 9.5, fontFamily: FONT.extraBold, color: '#15803d' }}>
                            {plot.plotType.replace('_', ' ')}
                          </Text>
                        </View>
                      </View>
                      <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 2 }}>
                        {plot.totalArea ? `${plot.totalArea} ${plot.areaUnit} · ` : ''}{plot.beds.length} Beds
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.smallPillBtn}
                      onPress={() => {
                        tap();
                        setSowTarget({ plot });
                        setSelectedSowPlotIds([plot.id]);
                        setSelectedSowBedIds([]);
                        setSowForm((f) => ({ ...f, cropName: '', variety: '', plantedQty: '', seedCost: '' }));
                      }}
                    >
                      <Text style={styles.smallPillBtnText}>+ Sow Batch</Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.bedGrid}>
                    {plot.beds.map((bed) => {
                      const batch = batchByBedId.get(bed.id);
                      const isReady = bed.status === 'READY';
                      const isGrowing = bed.status === 'GROWING';
                      const bg = isReady
                        ? (isDark ? 'rgba(16,185,129,0.16)' : '#f0fdf4')
                        : isGrowing
                        ? (isDark ? 'rgba(245,158,11,0.16)' : '#fffbeb')
                        : (isDark ? 'rgba(255,255,255,0.04)' : '#f8fafc');
                      const border = isReady ? '#16a34a' : isGrowing ? '#d97706' : (isDark ? colors.cardBorder : '#cbd5e1');

                      return (
                        <TouchableOpacity
                          key={bed.id}
                          activeOpacity={0.85}
                          onPress={() => {
                            tap();
                            if (batch) {
                              setActiveBatchModal(batch);
                              setEditEstQtyInput(String(batch.estimatedReadyQty ?? batch.plantedQty));
                              setActualReadyOnComplete(String(batch.estimatedReadyQty || batch.germinatedQty || batch.plantedQty));
                              setGermForm({ germinatedQty: String(batch.germinatedQty || batch.plantedQty), damagedQty: String(batch.damagedQty || 0), markReady: true });
                              setCompleteForm({
                                sellNowQty: '',
                                sellRate: '',
                                moveToStockQty: String(Math.max(0, (batch.germinatedQty || batch.plantedQty) - batch.damagedQty)),
                                sellingPricePerPlant: '',
                              });
                            } else {
                              setSowTarget({ plot, bed });
                              setSelectedSowBedIds([bed.id]);
                              setSelectedSowPlotIds([]);
                            }
                          }}
                          style={[
                            styles.bedTile,
                            {
                              width: isDesktop ? '23.8%' : '48.4%',
                              backgroundColor: bg,
                              borderColor: border,
                            },
                          ]}
                        >
                          <View style={styles.rowBetween}>
                            <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: colors.text }}>{bed.bedCode}</Text>
                            <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999, backgroundColor: isReady ? '#16a34a' : isGrowing ? '#d97706' : (isDark ? '#334155' : '#e2e8f0') }}>
                              <Text style={{ fontSize: 8.5, fontFamily: FONT.extraBold, color: isReady || isGrowing ? '#ffffff' : colors.textMuted }}>
                                {isReady ? 'READY' : isGrowing ? 'GROWING' : 'FREE'}
                              </Text>
                            </View>
                          </View>
                          {batch ? (
                            <View style={{ marginTop: 6, gap: 3 }}>
                              <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: colors.text }} numberOfLines={1}>
                                {batch.cropName} {batch.isGrafted ? '(Grafted)' : ''}
                              </Text>
                              <Text style={{ fontSize: 10.5, color: colors.textMuted }} numberOfLines={1}>
                                Est. Ready: {batch.estimatedReadyQty || batch.plantedQty} · Sprouted: {batch.germinatedQty || 0}
                              </Text>
                              {batch.plantedQty > 0 ? (
                                <View style={{ height: 4, borderRadius: 2, backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)', overflow: 'hidden', marginTop: 2 }}>
                                  <View
                                    style={{
                                      height: 4,
                                      borderRadius: 2,
                                      width: `${Math.min(100, Math.round(((batch.germinatedQty || 0) / batch.plantedQty) * 100))}%`,
                                      backgroundColor: isReady ? '#16a34a' : '#d97706',
                                    }}
                                  />
                                </View>
                              ) : null}
                            </View>
                          ) : (
                            <Text style={{ fontSize: 11, fontFamily: FONT.semiBold, color: '#16a34a', marginTop: 6 }}>+ Tap to Sow</Text>
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              ))
            )}
          </View>
        ) : activeTab === 'STOCK' ? (
          <View style={{ gap: 10 }}>
            <View style={styles.rowBetween}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Ready Plants ({data?.inventoryItems.length ?? 0})</Text>
              <TouchableOpacity style={styles.smallPillBtn} onPress={() => { tap(); setTradeModalFlow('STOCK_PURCHASE'); }}>
                <Text style={styles.smallPillBtnText}>+ Buy Plants</Text>
              </TouchableOpacity>
            </View>
            {(data?.inventoryItems ?? []).length === 0 ? (
              <View style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, alignItems: 'center', padding: 22 }]}>
                <Ionicons name="flower-outline" size={28} color="#16a34a" />
                <Text style={[styles.cardTitle, { color: colors.text, marginTop: 8 }]}>No Ready Plants Yet</Text>
                <Text style={{ fontSize: 11.5, color: colors.textMuted, textAlign: 'center', marginTop: 3 }}>
                  Move sprouted plants from your beds or buy ready stock to sell to farmers.
                </Text>
              </View>
            ) : (
              (data?.inventoryItems ?? []).map((item) => {
                const itemProfit = Number(item.totalRevenue) - item.soldQty * Number(item.avgCostPerPlant) - Number(item.totalMortalityLoss);
                return (
                  <View key={item.id} style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, gap: 8 }]}>
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.cardTitle, { color: colors.text }]}>
                          {item.plantName} {item.variety ? `(${item.variety})` : ''} {item.isGrafted ? '· Grafted' : ''}
                        </Text>
                        {item.locationTag ? (
                          <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#0284c7', marginTop: 2 }}>
                            📍 {item.locationTag}
                          </Text>
                        ) : null}
                      </View>
                      <View style={[styles.statusBadge, { backgroundColor: itemProfit >= 0 ? (isDark ? 'rgba(22,163,74,0.18)' : '#dcfce7') : (isDark ? 'rgba(220,38,38,0.18)' : '#fee2e2') }]}>
                        <Text style={{ fontSize: 10.5, fontFamily: FONT.extraBold, color: itemProfit >= 0 ? '#16a34a' : '#dc2626' }}>
                          Net: {formatInr(itemProfit)}
                        </Text>
                      </View>
                    </View>

                    <View style={[styles.miniStatStrip, { backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : '#f8fafc', borderColor: isDark ? colors.cardBorder : '#e2e8f0' }]}>
                      <View style={styles.miniStatCol}>
                        <Text style={[styles.miniStatLabel, { color: colors.textMuted }]}>{t('availableLabel', 'Available')}</Text>
                        <Text style={[styles.miniStatVal, { color: '#16a34a' }]}>{item.availableQty}</Text>
                      </View>
                      <View style={styles.miniStatCol}>
                        <Text style={[styles.miniStatLabel, { color: colors.textMuted }]}>{t('bookedLabel', 'Booked')}</Text>
                        <Text style={[styles.miniStatVal, { color: '#d97706' }]}>{item.reservedQty}</Text>
                      </View>
                      <View style={styles.miniStatCol}>
                        <Text style={[styles.miniStatLabel, { color: colors.textMuted }]}>{t('soldLabel', 'Sold')}</Text>
                        <Text style={[styles.miniStatVal, { color: colors.text }]}>{item.soldQty}</Text>
                      </View>
                      <View style={styles.miniStatCol}>
                        <Text style={[styles.miniStatLabel, { color: colors.textMuted }]}>Rate</Text>
                        <Text style={[styles.miniStatVal, { color: '#0284c7' }]}>{formatInr(Number(item.sellingPricePerPlant))}</Text>
                      </View>
                    </View>

                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                      <TouchableOpacity
                        style={[styles.secondaryBtn, { flex: 1, minWidth: 95, borderColor: '#fde68a', backgroundColor: isDark ? 'rgba(217,119,6,0.12)' : '#fffbeb' }]}
                        onPress={() => {
                          tap();
                          setAdjustTarget(item);
                          setAdjustForm({ newAvailableQty: String(item.availableQty ?? 0), reason: 'Germination Round Off' });
                        }}
                      >
                        <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#d97706' }}>Round Off / Dispose</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.secondaryBtn, { flex: 1, minWidth: 85, borderColor: '#fecaca', backgroundColor: isDark ? 'rgba(220,38,38,0.08)' : '#fef2f2' }]}
                        onPress={() => { tap(); setLossTarget(item); setLossForm({ qty: '', reason: 'Weather / Heat Stress' }); }}
                      >
                        <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#dc2626' }}>{t('deadLoss', 'Dead / Loss')}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.secondaryBtn, { flex: 1, borderColor: '#bae6fd', backgroundColor: isDark ? 'rgba(2,132,199,0.08)' : '#f0f9ff' }]}
                        onPress={() => {
                          tap();
                          const firstPlot = data?.farmPlots?.[0]?.id || '';
                          setFarmTransferTarget(item);
                          setFarmTransferForm({ farmPlotId: firstPlot, qty: '', cropName: item.plantName, notes: '' });
                        }}
                      >
                        <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#0284c7' }}>Plant in Farm</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.primaryBtn, { flex: 1 }]}
                        onPress={() => {
                          tap();
                          setTradeForm((f) => ({
                            ...f,
                            inventoryItemId: item.id,
                            itemName: item.plantName,
                            variety: item.variety || '',
                            sellRate: String(item.sellingPricePerPlant),
                          }));
                          setTradeModalFlow('OWN_SALE');
                        }}
                      >
                        <Text style={styles.primaryBtnText}>{t('sellNow', 'Sell Now')}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })
            )}

            {/* Inputs & Materials Stock (In / Out / Balance) */}
            <View style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, gap: 6 }]}>
              <View style={styles.rowBetween}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  📦 Seeds, Cuttings & Inputs Stock ({data?.inputItems?.length ?? 0})
                </Text>
                <TouchableOpacity onPress={() => { tap(); setShowPurchaseModal(true); }}>
                  <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#0284c7' }}>+ Stock In</Text>
                </TouchableOpacity>
              </View>
              {(data?.inputItems ?? []).length === 0 ? (
                <Text style={{ fontSize: 11.5, color: colors.textMuted }}>
                  No purchased inputs yet. Add Seeds, Cuttings, Vermicompost or Fertilizers via Purchase Entry.
                </Text>
              ) : (
                (data?.inputItems ?? []).map((inp) => (
                  <View
                    key={`stk_inp_${inp.id}`}
                    style={{
                      paddingVertical: 6,
                      borderBottomWidth: 1,
                      borderBottomColor: isDark ? 'rgba(255,255,255,0.06)' : '#f1f5f9',
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: colors.text }} numberOfLines={1}>
                        {inp.name} · <Text style={{ color: '#0284c7' }}>{inp.category}</Text>
                      </Text>
                      <Text style={{ fontSize: 10.5, color: colors.textMuted }}>
                        In: {inp.purchasedQty} · Out (Bed+Sale): {inp.usedInBedQty + inp.soldQty} {inp.unit}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: '#16a34a' }}>
                        {inp.availableQty} {inp.unit}
                      </Text>
                      <Text style={{ fontSize: 10, color: colors.textMuted }}>
                        {formatInr(Number(inp.avgBuyRate))}/{inp.unit}
                      </Text>
                    </View>
                  </View>
                ))
              )}
            </View>

            {/* Stock Maintain In / Out Log */}
            {(data?.transactions?.length ?? 0) > 0 && (
              <View style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, gap: 6 }]}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>🔄 Stock In / Out History</Text>
                {(data?.transactions ?? [])
                  .filter((tx) => ['STOCK_PURCHASE', 'OWN_SALE', 'BED_EXPENSE'].includes(tx.flowType))
                  .slice(0, 10)
                  .map((tx) => {
                    const isIn = tx.flowType === 'STOCK_PURCHASE';
                    return (
                      <View key={`io_${tx.id}`} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: isDark ? 'rgba(255,255,255,0.06)' : '#f1f5f9' }}>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: isIn ? '#16a34a' : '#dc2626' }} numberOfLines={1}>
                            {isIn ? '⬇ IN' : '⬆ OUT'} · {tx.itemName}
                          </Text>
                          <Text style={{ fontSize: 10, color: colors.textMuted }}>
                            {formatDateDDMMYYYY(tx.txDate)} · {tx.flowType.replace(/_/g, ' ')}
                          </Text>
                        </View>
                        <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: colors.text }}>
                          Qty: {tx.qty}
                        </Text>
                      </View>
                    );
                  })}
              </View>
            )}
          </View>
        ) : activeTab === 'SEEDS' ? (
          <View style={{ gap: 10 }}>
            <View style={styles.rowBetween}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Seed Stock ({data?.seedLots.length ?? 0})</Text>
              <TouchableOpacity style={styles.smallPillBtn} onPress={() => { tap(); setShowSeedModal(true); }}>
                <Text style={styles.smallPillBtnText}>+ Add Seed</Text>
              </TouchableOpacity>
            </View>
            {(data?.seedLots ?? []).length === 0 ? (
              <View style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, alignItems: 'center', padding: 22 }]}>
                <Ionicons name="nutrition-outline" size={28} color="#16a34a" />
                <Text style={[styles.cardTitle, { color: colors.text, marginTop: 8 }]}>No Seed Lots Yet</Text>
                <Text style={{ fontSize: 11.5, color: colors.textMuted, textAlign: 'center', marginTop: 3 }}>
                  Add your harvested or purchased seeds to track sowing usage and seed sales.
                </Text>
              </View>
            ) : (
              (data?.seedLots ?? []).map((lot) => (
                <View key={lot.id} style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.cardTitle, { color: colors.text }]}>{lot.cropName} {lot.variety ? `(${lot.variety})` : ''} · {lot.lotNumber}</Text>
                      <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 2 }}>
                        Avail: {lot.availableQty} {lot.unitLabel} · Sold: {lot.soldQty} · Used: {lot.usedInNurseryQty} · Germ: {lot.germinationPct ?? '-'}%
                      </Text>
                      <Text style={{ fontSize: 11, color: '#16a34a', fontFamily: FONT.bold, marginTop: 3 }}>
                        Cost: {formatInr(Number(lot.costPerUnit))} · Sell: {formatInr(Number(lot.sellingPricePerUnit))}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.smallPillBtn}
                      onPress={() => {
                        tap();
                        setTradeForm((f) => ({ ...f, seedLotId: lot.id, itemName: `${lot.cropName} Seed (${lot.lotNumber})`, sellRate: String(lot.sellingPricePerUnit) }));
                        setTradeModalFlow('SEED_SALE');
                      }}
                    >
                      <Text style={styles.smallPillBtnText}>Sell Seed</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            )}
          </View>
        ) : activeTab === 'ORDERS' ? (
          <View style={{ gap: 10 }}>
            <View style={styles.rowBetween}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Plant Orders ({data?.bookings.length ?? 0})</Text>
              <TouchableOpacity style={styles.smallPillBtn} onPress={() => { tap(); setShowOrderBookingModal(true); }}>
                <Text style={styles.smallPillBtnText}>+ Order Booking</Text>
              </TouchableOpacity>
            </View>
            {(data?.bookings ?? []).length === 0 ? (
              <View style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, alignItems: 'center', padding: 22 }]}>
                <Ionicons name="receipt-outline" size={28} color="#7c3aed" />
                <Text style={[styles.cardTitle, { color: colors.text, marginTop: 8 }]}>No Plant Orders Yet</Text>
                <Text style={{ fontSize: 11.5, color: colors.textMuted, textAlign: 'center', marginTop: 3 }}>
                  Create an advance plant booking for any farmer and share an instant JPG slip.
                </Text>
              </View>
            ) : (
              (data?.bookings ?? []).map((ord) => {
                const isExpired = Boolean(
                  ord.orderValidDate &&
                  ord.status !== 'COMPLETED' &&
                  ord.status !== 'CANCELLED' &&
                  new Date(ord.orderValidDate).getTime() < Date.now(),
                );
                return (
                <View key={ord.id} style={[styles.card, { backgroundColor: colors.cardBg, borderColor: isExpired ? '#dc2626' : colors.cardBorder, gap: 8 }]}>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.cardTitle, { color: colors.text }]}>
                        #{ord.bookingCode} · {ord.plantName} ({ord.qty})
                      </Text>
                      <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 2 }}>
                        Buyer: {ord.buyerName} {ord.buyerKingId ? `(${ord.buyerKingId})` : ''} · {ord.deliveryMethod ? ord.deliveryMethod.replace(/_/g, ' ') : 'Self Pickup'}
                      </Text>
                      {ord.orderValidDate ? (
                        <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: isExpired ? '#dc2626' : '#d97706', marginTop: 2 }}>
                          Valid Until: {formatDateDDMMYYYY(ord.orderValidDate)} {isExpired ? '(EXPIRED)' : ''}
                          {ord.isReferred && ord.referrerName ? ` · Ref: ${ord.referrerName}` : ''}
                        </Text>
                      ) : null}
                    </View>
                    <View style={[styles.statusBadge, { backgroundColor: ord.status === 'COMPLETED' ? (isDark ? 'rgba(22,163,74,0.2)' : '#dcfce7') : ord.status === 'CANCELLED' ? (isDark ? 'rgba(220,38,38,0.2)' : '#fee2e2') : (isDark ? 'rgba(217,119,6,0.2)' : '#fef3c7') }]}>
                      <Text style={{ fontSize: 10, fontFamily: FONT.extraBold, color: ord.status === 'COMPLETED' ? '#15803d' : ord.status === 'CANCELLED' ? '#dc2626' : '#b45309' }}>
                        {ord.status}
                      </Text>
                    </View>
                  </View>

                  <View style={[styles.miniStatStrip, { backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : '#f8fafc', borderColor: isDark ? colors.cardBorder : '#e2e8f0' }]}>
                    <View style={styles.miniStatCol}>
                      <Text style={[styles.miniStatLabel, { color: colors.textMuted }]}>Total</Text>
                      <Text style={[styles.miniStatVal, { color: colors.text }]}>{formatInr(Number(ord.totalAmount))}</Text>
                    </View>
                    <View style={styles.miniStatCol}>
                      <Text style={[styles.miniStatLabel, { color: colors.textMuted }]}>Advance</Text>
                      <Text style={[styles.miniStatVal, { color: '#16a34a' }]}>{formatInr(Number(ord.advancePaid))}</Text>
                    </View>
                    <View style={styles.miniStatCol}>
                      <Text style={[styles.miniStatLabel, { color: colors.textMuted }]}>Balance</Text>
                      <Text style={[styles.miniStatVal, { color: '#dc2626' }]}>{formatInr(Number(ord.balanceDue))}</Text>
                    </View>
                  </View>

                  <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                    <TouchableOpacity style={[styles.secondaryBtn, { flex: 1, minWidth: 80, borderColor: colors.cardBorder }]} onPress={() => { tap(); setPreviewBookingSlip(ord); }}>
                      <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: colors.text }}>📤 JPG Slip</Text>
                    </TouchableOpacity>
                    {ord.status !== 'COMPLETED' && ord.status !== 'CANCELLED' ? (
                      <>
                        <TouchableOpacity
                          style={[styles.secondaryBtn, { flex: 1, minWidth: 80, borderColor: '#16a34a' }]}
                          onPress={() => { tap(); handleSendBookingReminder(ord); }}
                        >
                          <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#16a34a' }}>💬 Remind</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.secondaryBtn, { flex: 1, minWidth: 90, borderColor: '#0284c7' }]}
                          onPress={() => {
                            tap();
                            setExtendTargetBooking(ord);
                            setExtendDateInput(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
                          }}
                        >
                          <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#0284c7' }}>Extend Date</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.primaryBtn, { flex: 1, minWidth: 100 }]}
                          onPress={() => {
                            tap();
                            setCompletingOrder(ord);
                            setCompleteOrderForm({
                              deliveredQty: String(ord.qty),
                              ratePerPlant: String(ord.ratePerPlant),
                              discountAmount: String(ord.discountAmount || 0),
                              finalPaymentReceived: String(ord.balanceDue || 0),
                            });
                          }}
                        >
                          <Text style={styles.primaryBtnText}>Deliver & Clear</Text>
                        </TouchableOpacity>
                      </>
                    ) : null}
                  </View>
                  {ord.status !== 'COMPLETED' && ord.status !== 'CANCELLED' ? (
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <TouchableOpacity
                        style={[styles.secondaryBtn, { flex: 1, borderColor: '#f59e0b' }]}
                        onPress={() => cancelBooking.mutate({ id: ord.id, payload: { cancelledBy: 'NURSERY_EXPIRED', cancelReason: 'Order expired - advance forfeited to income' } })}
                      >
                        <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#b45309' }}>Cancel (Forfeit → Income)</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.secondaryBtn, { flex: 1, borderColor: '#dc2626' }]}
                        onPress={() => cancelBooking.mutate({ id: ord.id, payload: { cancelledBy: 'FARMER', cancelReason: 'Cancelled by farmer - advance payable' } })}
                      >
                        <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#dc2626' }}>Farmer Cancel (→ Payable)</Text>
                      </TouchableOpacity>
                    </View>
                  ) : null}
                </View>
                );
              })
            )}
          </View>
        ) : activeTab === 'TASKS' ? (
          <View style={{ gap: 10 }}>
            <View style={styles.rowBetween}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Sprays & Care ({data?.doses.length ?? 0})</Text>
              <TouchableOpacity style={styles.smallPillBtn} onPress={() => { tap(); setShowDoseModal(true); }}>
                <Text style={styles.smallPillBtnText}>+ Add Spray / Dose</Text>
              </TouchableOpacity>
            </View>
            {(data?.doses ?? []).length === 0 ? (
              <View style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, alignItems: 'center', padding: 16 }]}>
                <Text style={{ fontSize: 12, color: colors.textMuted }}>No sprays or fertilizer doses scheduled yet.</Text>
              </View>
            ) : (
              (data?.doses ?? []).map((dose) => (
                <View key={dose.id} style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cardTitle, { color: colors.text }]}>{dose.title} ({dose.category})</Text>
                    <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 2 }}>
                      {dose.productName || 'Care'} {dose.dosePerLitre ? `· ${dose.dosePerLitre}` : ''} · {formatDateDDMMYYYY(dose.scheduledDate)}
                    </Text>
                  </View>
                  {dose.status !== 'DONE' ? (
                    <TouchableOpacity style={styles.smallPillBtn} onPress={() => { tap(); updateDoseStatus.mutate({ id: dose.id, status: 'DONE' }); }}>
                      <Text style={styles.smallPillBtnText}>Mark Done</Text>
                    </TouchableOpacity>
                  ) : (
                    <View style={[styles.statusBadge, { backgroundColor: isDark ? 'rgba(22,163,74,0.2)' : '#dcfce7' }]}>
                      <Text style={{ fontSize: 10, fontFamily: FONT.extraBold, color: '#16a34a' }}>DONE</Text>
                    </View>
                  )}
                </View>
              ))
            )}

            <View style={[styles.rowBetween, { marginTop: 6 }]}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Worker Tasks ({data?.labourTasks.length ?? 0})</Text>
              <TouchableOpacity style={styles.smallPillBtn} onPress={() => { tap(); setShowTaskModal(true); }}>
                <Text style={styles.smallPillBtnText}>+ Assign Worker</Text>
              </TouchableOpacity>
            </View>
            {(data?.labourTasks ?? []).length === 0 ? (
              <View style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, alignItems: 'center', padding: 16 }]}>
                <Text style={{ fontSize: 12, color: colors.textMuted }}>No worker tasks assigned yet.</Text>
              </View>
            ) : (
              (data?.labourTasks ?? []).map((task) => (
                <View key={task.id} style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cardTitle, { color: colors.text }]}>{task.title}</Text>
                    <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 2 }}>
                      Worker: {task.workerName} · Wage: {formatInr(Number(task.wageAmount))} ({task.wageMode}) · Due: {formatDateDDMMYYYY(task.dueDate)}
                    </Text>
                  </View>
                  {task.status !== 'COMPLETED' ? (
                    <TouchableOpacity style={styles.smallPillBtn} onPress={() => { tap(); completeLabourTask.mutate(task.id); }}>
                      <Text style={styles.smallPillBtnText}>Complete</Text>
                    </TouchableOpacity>
                  ) : (
                    <View style={[styles.statusBadge, { backgroundColor: isDark ? 'rgba(22,163,74,0.2)' : '#dcfce7' }]}>
                      <Text style={{ fontSize: 10, fontFamily: FONT.extraBold, color: '#16a34a' }}>LOGGED</Text>
                    </View>
                  )}
                </View>
              ))
            )}
          </View>
        ) : activeTab === 'ACCOUNTS' ? (
          <View style={{ gap: 10 }}>
            {/* Quick Accounts Actions: Purchase Entry, Farmer-style Sale Bill, Order Booking */}
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <TouchableOpacity
                style={[styles.primaryBtn, { flex: 1, minWidth: 110, backgroundColor: '#0284c7' }]}
                onPress={() => { tap(); setShowPurchaseModal(true); }}
              >
                <Text style={styles.primaryBtnText}>+ Purchase Entry</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, { flex: 1, minWidth: 110, backgroundColor: '#16a34a' }]}
                onPress={() => { tap(); setShowNurserySaleModal(true); }}
              >
                <Text style={styles.primaryBtnText}>+ Sale Bill</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, { flex: 1, minWidth: 110, backgroundColor: '#7c3aed' }]}
                onPress={() => { tap(); setShowOrderBookingModal(true); }}
              >
                <Text style={styles.primaryBtnText}>+ Order Booking</Text>
              </TouchableOpacity>
            </View>

            {/* Accounts Receivable & Accounts Payable Cards */}
            {(() => {
              const bookingReceivable = (data?.bookings ?? [])
                .filter((b) => b.status !== 'COMPLETED' && b.status !== 'CANCELLED')
                .reduce((s, b) => s + Number(b.balanceDue || 0), 0);
              const saleBillReceivable = (data?.saleBills ?? []).reduce(
                (s, sb: any) => s + Math.max(0, Number(sb.totalAmount || 0) - Number(sb.amountReceived || 0)),
                0,
              );
              const totalReceivable = Math.round((bookingReceivable + saleBillReceivable) * 100) / 100;

              const bookingPayable = (data?.bookings ?? [])
                .filter((b) => b.status === 'CANCELLED' && Number(b.refundablePayable || 0) > 0)
                .reduce((s, b) => s + Number(b.refundablePayable || 0), 0);
              const purchasePayable = (data?.transactions ?? [])
                .filter((tx) => tx.flowType === 'STOCK_PURCHASE')
                .reduce((s, tx: any) => s + Math.max(0, Number(tx.totalAmount || 0) - Number(tx.paidAmount || 0)), 0);
              const totalPayable = Math.round((bookingPayable + purchasePayable) * 100) / 100;

              return (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1, backgroundColor: isDark ? 'rgba(22,163,74,0.12)' : '#f0fdf4', borderRadius: RADIUS.md, padding: 10, borderWidth: 1, borderColor: isDark ? 'rgba(22,163,74,0.35)' : '#bbf7d0' }}>
                    <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#16a34a' }}>Accounts Receivable</Text>
                    <Text style={{ fontSize: 15, fontFamily: FONT.extraBold, color: '#16a34a', marginTop: 2 }}>{formatInr(totalReceivable)}</Text>
                    <Text style={{ fontSize: 9.5, color: colors.textMuted, marginTop: 1 }}>Bookings + Credit Sales</Text>
                  </View>
                  <View style={{ flex: 1, backgroundColor: isDark ? 'rgba(239,68,68,0.12)' : '#fef2f2', borderRadius: RADIUS.md, padding: 10, borderWidth: 1, borderColor: isDark ? 'rgba(239,68,68,0.35)' : '#fecaca' }}>
                    <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#dc2626' }}>Accounts Payable</Text>
                    <Text style={{ fontSize: 15, fontFamily: FONT.extraBold, color: '#dc2626', marginTop: 2 }}>{formatInr(totalPayable)}</Text>
                    <Text style={{ fontSize: 9.5, color: colors.textMuted, marginTop: 1 }}>Purchases + Cancelled Adv.</Text>
                  </View>
                </View>
              );
            })()}

            {/* Purchase Bills & Sales Bills Summary */}
            {((data?.transactions?.filter((tx) => tx.flowType === 'STOCK_PURCHASE').length ?? 0) > 0 ||
              (data?.saleBills?.length ?? 0) > 0) ? (
              <View style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, gap: 6 }]}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  🧾 Purchase Bills & Sales Bills
                </Text>
                {(data?.transactions ?? [])
                  .filter((tx) => tx.flowType === 'STOCK_PURCHASE')
                  .slice(0, 5)
                  .map((pb) => (
                    <View key={`pb_${pb.id}`} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: isDark ? 'rgba(255,255,255,0.06)' : '#f1f5f9' }}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#0284c7' }} numberOfLines={1}>
                          PURCHASE · {pb.supplierName || 'Supplier'}
                        </Text>
                        <Text style={{ fontSize: 10.5, color: colors.textMuted }} numberOfLines={1}>
                          {formatDateDDMMYYYY(pb.txDate)} · {pb.itemName}
                        </Text>
                      </View>
                      <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: '#dc2626' }}>
                        -{formatInr(Number(pb.totalAmount || 0))}
                      </Text>
                    </View>
                  ))}
                {(data?.saleBills ?? []).slice(0, 5).map((sb: any) => (
                  <View key={`sb_${sb.id}`} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: isDark ? 'rgba(255,255,255,0.06)' : '#f1f5f9' }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#16a34a' }} numberOfLines={1}>
                        SALE #{sb.billNo} · {sb.partyName}
                      </Text>
                      <Text style={{ fontSize: 10.5, color: colors.textMuted }} numberOfLines={1}>
                        {formatDateDDMMYYYY(sb.createdAt)} · Paid: {formatInr(Number(sb.amountReceived || 0))}
                      </Text>
                    </View>
                    <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: '#16a34a' }}>
                      +{formatInr(Number(sb.totalAmount || 0))}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}

            {/* Purchased Stock Items (Seeds, Cuttings, Vermicompost, Fertilizers, Custom) */}
            {(data?.inputItems?.length ?? 0) > 0 ? (
              <View style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, gap: 6 }]}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  Purchased Stock & Inputs ({data?.inputItems?.length ?? 0})
                </Text>
                {(data?.inputItems ?? []).map((inp) => (
                  <View
                    key={inp.id}
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      paddingVertical: 5,
                      borderBottomWidth: 1,
                      borderBottomColor: isDark ? 'rgba(255,255,255,0.06)' : '#f1f5f9',
                    }}
                  >
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: colors.text }} numberOfLines={1}>
                        {inp.name} · <Text style={{ color: '#0284c7' }}>{inp.category}</Text>
                      </Text>
                      <Text style={{ fontSize: 10.5, color: colors.textMuted }}>
                        Avail: {inp.availableQty} {inp.unit} · Used in Beds: {inp.usedInBedQty} · Sold: {inp.soldQty}
                      </Text>
                    </View>
                    <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: '#16a34a' }}>
                      {formatInr(Number(inp.avgBuyRate))}/{inp.unit}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}

            <View style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, gap: 10 }]}>
              <View style={styles.rowBetween}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Profit & Hisab</Text>
                <View style={{ flexDirection: 'row', gap: 5 }}>
                  {(
                    [
                      { key: 'MONTH', label: 'This Month' },
                      { key: '30D', label: '30 Days' },
                      { key: 'ALL', label: 'All' },
                    ] as const
                  ).map((p) => (
                    <TouchableOpacity
                      key={p.key}
                      onPress={() => {
                        tap();
                        setAccPreset(p.key);
                        if (p.key === 'MONTH') {
                          setAccFromDate(monthStartStr);
                          setAccToDate(todayStr);
                        } else if (p.key === '30D') {
                          const d = new Date();
                          d.setDate(d.getDate() - 30);
                          setAccFromDate(d.toISOString().slice(0, 10));
                          setAccToDate(todayStr);
                        }
                      }}
                      style={[
                        styles.smallPillBtn,
                        { backgroundColor: accPreset === p.key ? '#16a34a' : (isDark ? '#1e293b' : '#f1f5f9') },
                      ]}
                    >
                      <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: accPreset === p.key ? '#fff' : colors.text }}>
                        {p.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {accPreset !== 'ALL' ? (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: colors.textMuted, marginBottom: 3 }}>From Date</Text>
                    <TextInput
                      style={[styles.input, { color: colors.text, borderColor: colors.cardBorder, marginBottom: 0, paddingVertical: 7 }]}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={colors.textMuted}
                      value={accFromDate}
                      onChangeText={setAccFromDate}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: colors.textMuted, marginBottom: 3 }}>To Date</Text>
                    <TextInput
                      style={[styles.input, { color: colors.text, borderColor: colors.cardBorder, marginBottom: 0, paddingVertical: 7 }]}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={colors.textMuted}
                      value={accToDate}
                      onChangeText={setAccToDate}
                    />
                  </View>
                </View>
              ) : null}

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1, backgroundColor: isDark ? 'rgba(239,68,68,0.12)' : '#fef2f2', borderRadius: RADIUS.md, padding: 10, borderWidth: 1, borderColor: isDark ? 'rgba(239,68,68,0.35)' : '#fecaca' }}>
                  <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#dc2626' }}>Cost / Buy</Text>
                  <Text style={{ fontSize: 14, fontFamily: FONT.extraBold, color: '#dc2626', marginTop: 2 }}>{formatInr(accountsLedger.totalBuy)}</Text>
                </View>
                <View style={{ flex: 1, backgroundColor: isDark ? 'rgba(22,163,74,0.12)' : '#f0fdf4', borderRadius: RADIUS.md, padding: 10, borderWidth: 1, borderColor: isDark ? 'rgba(22,163,74,0.35)' : '#bbf7d0' }}>
                  <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#16a34a' }}>Income / Sell</Text>
                  <Text style={{ fontSize: 14, fontFamily: FONT.extraBold, color: '#16a34a', marginTop: 2 }}>{formatInr(accountsLedger.totalSell)}</Text>
                </View>
                <View style={{ flex: 1, backgroundColor: accountsLedger.netProfit >= 0 ? (isDark ? 'rgba(22,163,74,0.2)' : '#dcfce7') : (isDark ? 'rgba(239,68,68,0.2)' : '#fee2e2'), borderRadius: RADIUS.md, padding: 10, borderWidth: 1.5, borderColor: accountsLedger.netProfit >= 0 ? '#16a34a' : '#dc2626' }}>
                  <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: accountsLedger.netProfit >= 0 ? '#15803d' : '#b91c1c' }}>
                    {accountsLedger.netProfit >= 0 ? 'Net Profit' : 'Net Loss'}
                  </Text>
                  <Text style={{ fontSize: 14, fontFamily: FONT.extraBold, color: accountsLedger.netProfit >= 0 ? '#16a34a' : '#dc2626', marginTop: 2 }}>
                    {formatInr(accountsLedger.netProfit)}
                  </Text>
                </View>
              </View>
            </View>

            {accountsLedger.rows.length === 0 ? (
              <View style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, alignItems: 'center', padding: 18 }]}>
                <Text style={{ fontSize: 12, color: colors.textMuted }}>No entries found for these dates.</Text>
              </View>
            ) : (
              accountsLedger.rows.map((r) => (
                <View key={r.id} style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }]}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={1}>{r.title}</Text>
                    <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 1 }} numberOfLines={1}>
                      {formatDateDDMMYYYY(r.date)} · {r.subtitle}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    {r.sell > 0 ? <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: '#16a34a' }}>+{formatInr(r.sell)}</Text> : null}
                    {r.buy > 0 ? <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: '#dc2626' }}>-{formatInr(r.buy)}</Text> : null}
                  </View>
                </View>
              ))
            )}
            <CommissionHisabSection />
          </View>
        ) : null}
      </ScrollView>

      {/* Modal 1: Create Field & Auto-generate Beds */}
      <Modal visible={showPlotModal} transparent animationType="slide" onRequestClose={() => setShowPlotModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.cardBg }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Add Nursery Field & Beds</Text>
            <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} placeholder="Field Name (e.g. Polyhouse 1)" placeholderTextColor={colors.textMuted} value={plotForm.name} onChangeText={(v) => setPlotForm((f) => ({ ...f, name: v }))} />
            <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} placeholder="Number of Beds (e.g. 6)" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={plotForm.bedCount} onChangeText={(v) => setPlotForm((f) => ({ ...f, bedCount: v }))} />
            <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} placeholder="Area (Sq.Ft)" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={plotForm.totalArea} onChangeText={(v) => setPlotForm((f) => ({ ...f, totalArea: v }))} />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              <TouchableOpacity style={[styles.secondaryBtn, { flex: 1, borderColor: colors.cardBorder }]} onPress={() => setShowPlotModal(false)}>
                <Text style={{ color: colors.text, fontFamily: FONT.bold }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, { flex: 1 }]}
                onPress={async () => {
                  await createPlot.mutateAsync({ ...plotForm, bedCount: Number(plotForm.bedCount || 0), totalArea: Number(plotForm.totalArea || 0) });
                  setShowPlotModal(false);
                }}
              >
                <Text style={styles.primaryBtnText}>Create Field</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal 2: Sow Seed / Kalam / Rootstock on Bed */}
      <Modal visible={Boolean(sowTarget)} transparent animationType="slide" onRequestClose={() => setSowTarget(null)}>
        <View style={styles.modalOverlay}>
          <ScrollView contentContainerStyle={styles.modalOverlay}>
            <View style={[styles.modalCard, { backgroundColor: colors.cardBg }]}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Start Batch</Text>

              <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: colors.textMuted, marginBottom: 4 }}>
                Select Plots / Free Beds (Multiple allowed)
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 8 }}>
                {plots.map((pl) => {
                  const selected = selectedSowPlotIds.includes(pl.id);
                  return (
                    <TouchableOpacity
                      key={`pl_${pl.id}`}
                      onPress={() =>
                        setSelectedSowPlotIds((prev) =>
                          prev.includes(pl.id) ? prev.filter((id) => id !== pl.id) : [...prev, pl.id],
                        )
                      }
                      style={[
                        styles.smallPillBtn,
                        { backgroundColor: selected ? '#0284c7' : (isDark ? '#1e293b' : '#e2e8f0') },
                      ]}
                    >
                      <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: selected ? '#fff' : colors.text }}>
                        Plot: {pl.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
                {plots.flatMap((pl) =>
                  pl.beds
                    .filter((b) => b.status === 'FREE')
                    .map((b) => {
                      const selected = selectedSowBedIds.includes(b.id);
                      return (
                        <TouchableOpacity
                          key={`bed_${b.id}`}
                          onPress={() =>
                            setSelectedSowBedIds((prev) =>
                              prev.includes(b.id) ? prev.filter((id) => id !== b.id) : [...prev, b.id],
                            )
                          }
                          style={[
                            styles.smallPillBtn,
                            { backgroundColor: selected ? '#16a34a' : (isDark ? '#1e293b' : '#e2e8f0') },
                          ]}
                        >
                          <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: selected ? '#fff' : colors.text }}>
                            {pl.name} · {b.bedCode}
                          </Text>
                        </TouchableOpacity>
                      );
                    }),
                )}
              </ScrollView>
              <View style={{ flexDirection: 'row', gap: 6, marginBottom: 8 }}>
                {(['SEED_PANEERI', 'CUTTING_KALAM', 'OUTSIDE_SAPLING'] as const).map((st) => (
                  <TouchableOpacity
                    key={st}
                    onPress={() => setSowForm((f) => ({ ...f, sourceType: st }))}
                    style={[styles.smallPillBtn, { backgroundColor: sowForm.sourceType === st ? '#16a34a' : '#e2e8f0' }]}
                  >
                    <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: sowForm.sourceType === st ? '#fff' : '#0f172a' }}>{st.replace('_', ' ')}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} placeholder="Crop / Plant Name" placeholderTextColor={colors.textMuted} value={sowForm.cropName} onChangeText={(v) => setSowForm((f) => ({ ...f, cropName: v }))} />
              <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} placeholder="Variety (optional)" placeholderTextColor={colors.textMuted} value={sowForm.variety} onChangeText={(v) => setSowForm((f) => ({ ...f, variety: v }))} />

              {/* Select Seed / Cutting from Purchase Stock */}
              {(data?.inputItems?.filter((i) => i.availableQty > 0).length ?? 0) > 0 && (
                <View style={{ gap: 4, marginBottom: 6 }}>
                  <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#16a34a' }}>
                    Select Seed / Cutting from Stock (Auto-Cost):
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 5 }}>
                    <TouchableOpacity
                      onPress={() => { setSowSeedInputId(''); setSowSeedInputQty(''); }}
                      style={[styles.smallPillBtn, { backgroundColor: !sowSeedInputId ? '#16a34a' : '#e2e8f0' }]}
                    >
                      <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: !sowSeedInputId ? '#fff' : '#0f172a' }}>Manual</Text>
                    </TouchableOpacity>
                    {(data?.inputItems ?? []).filter((i) => i.availableQty > 0).map((inp) => (
                      <TouchableOpacity
                        key={inp.id}
                        onPress={() => {
                          setSowSeedInputId(inp.id);
                          setSowForm((f) => ({ ...f, cropName: f.cropName || inp.name }));
                        }}
                        style={[styles.smallPillBtn, { backgroundColor: sowSeedInputId === inp.id ? '#16a34a' : '#e2e8f0' }]}
                      >
                        <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: sowSeedInputId === inp.id ? '#fff' : '#0f172a' }}>
                          {inp.name} ({inp.availableQty} {inp.unit})
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                  {sowSeedInputId ? (
                    <TextInput
                      style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]}
                      placeholder="Seed / Cutting Qty Used from Stock"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="numeric"
                      value={sowSeedInputQty}
                      onChangeText={setSowSeedInputQty}
                    />
                  ) : null}
                </View>
              )}

              <View style={{ flexDirection: 'row', gap: 6 }}>
                <TextInput style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.cardBorder }]} placeholder="Planted Qty" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={sowForm.plantedQty} onChangeText={(v) => setSowForm((f) => ({ ...f, plantedQty: v }))} />
                <TextInput style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.cardBorder }]} placeholder="Est. Ready Plants" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={sowEstReadyQty} onChangeText={setSowEstReadyQty} />
              </View>

              {/* Other Materials Used from Stock (Vermicompost, Fertilizers, etc.) */}
              {(data?.inputItems?.filter((i) => i.availableQty > 0).length ?? 0) > 0 && (
                <View style={{ gap: 4, marginBottom: 6 }}>
                  <View style={styles.rowBetween}>
                    <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#0284c7' }}>
                      Other Materials Used (Vermicompost, Fertilizer, etc.):
                    </Text>
                    <TouchableOpacity
                      onPress={() => {
                        const first = (data?.inputItems ?? []).find((i) => i.availableQty > 0);
                        if (first) setSowMaterials((prev) => [...prev, { inputItemId: first.id, qty: '1' }]);
                      }}
                    >
                      <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#0284c7' }}>+ Add Material</Text>
                    </TouchableOpacity>
                  </View>
                  {sowMaterials.map((mat, mIdx) => (
                    <View key={mIdx} style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ gap: 4 }}>
                        {(data?.inputItems ?? []).filter((i) => i.availableQty > 0).map((inp) => (
                          <TouchableOpacity
                            key={inp.id}
                            onPress={() => setSowMaterials((prev) => prev.map((r, i) => (i === mIdx ? { ...r, inputItemId: inp.id } : r)))}
                            style={[styles.smallPillBtn, { backgroundColor: mat.inputItemId === inp.id ? '#0284c7' : '#e2e8f0' }]}
                          >
                            <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: mat.inputItemId === inp.id ? '#fff' : '#0f172a' }}>
                              {inp.name} ({inp.availableQty})
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </ScrollView>
                      <TextInput
                        style={[styles.input, { width: 65, marginBottom: 0, color: colors.text, borderColor: colors.cardBorder }]}
                        placeholder="Qty"
                        keyboardType="numeric"
                        value={mat.qty}
                        onChangeText={(v) => setSowMaterials((prev) => prev.map((r, i) => (i === mIdx ? { ...r, qty: v } : r)))}
                      />
                      <TouchableOpacity onPress={() => setSowMaterials((prev) => prev.filter((_, i) => i !== mIdx))}>
                        <Ionicons name="trash-outline" size={14} color="#dc2626" />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}

              <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} placeholder="Manual Seed Cost (₹, if not from stock)" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={sowForm.seedCost} onChangeText={(v) => setSowForm((f) => ({ ...f, seedCost: v }))} />
              <PartyPicker parties={parties} selectedParty={sowSupplier} onSelect={setSowSupplier} onCreate={(p) => createParty.mutateAsync(p)} accentColor="#16a34a" label="Seed / Rootstock Supplier (Optional Khata)" />
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                <TouchableOpacity style={[styles.secondaryBtn, { flex: 1, borderColor: colors.cardBorder }]} onPress={() => setSowTarget(null)}>
                  <Text style={{ color: colors.text, fontFamily: FONT.bold }}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.primaryBtn, { flex: 1 }]}
                  onPress={async () => {
                    if (!sowTarget) return;
                    const bedTargets: { plotId: string; bedId?: string }[] = [];
                    for (const pl of plots) {
                      for (const b of pl.beds) {
                        if (selectedSowBedIds.includes(b.id)) {
                          bedTargets.push({ plotId: pl.id, bedId: b.id });
                        }
                      }
                    }
                    for (const plotId of selectedSowPlotIds) {
                      if (!bedTargets.some((t) => t.plotId === plotId)) {
                        bedTargets.push({ plotId });
                      }
                    }
                    if (bedTargets.length === 0) {
                      bedTargets.push({ plotId: sowTarget.plot.id, bedId: sowTarget.bed?.id });
                    }

                    const totalQty = Number(sowForm.plantedQty || 0);
                    const totalCost = Number(sowForm.seedCost || 0);
                    const n = bedTargets.length;
                    const qtyPer = Math.floor(totalQty / n);
                    const costPer = Math.round((totalCost / n) * 100) / 100;

                    for (let i = 0; i < n; i++) {
                      const target = bedTargets[i];
                      const q = i === n - 1 ? totalQty - qtyPer * (n - 1) : qtyPer;
                      const c = i === n - 1 ? Math.round((totalCost - costPer * (n - 1)) * 100) / 100 : costPer;
                      await startBatch.mutateAsync({
                        plotId: target.plotId,
                        bedId: target.bedId,
                        ...sowForm,
                        plantedQty: q,
                        estimatedReadyQty: sowEstReadyQty ? Math.round(Number(sowEstReadyQty) / n) : q,
                        seedCost: c,
                        seedInputItemId: i === 0 ? sowSeedInputId || undefined : undefined,
                        seedInputQty: i === 0 && sowSeedInputQty ? Number(sowSeedInputQty) : undefined,
                        materials: i === 0 && sowMaterials.length > 0 ? sowMaterials.map((m) => ({ inputItemId: m.inputItemId, qty: Number(m.qty || 0) })) : undefined,
                        seedSupplierPartyId: sowSupplier?.id,
                      });
                    }
                    setSowSeedInputId('');
                    setSowSeedInputQty('');
                    setSowMaterials([]);
                    setSowEstReadyQty('');
                    setSowTarget(null);
                  }}
                >
                  <Text style={styles.primaryBtnText}>Start Batch</Text>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Modal 3: Active Batch (Germination, Grafting, Complete Bed) */}
      <Modal visible={Boolean(activeBatchModal)} transparent animationType="slide" onRequestClose={() => setActiveBatchModal(null)}>
        <View style={styles.modalOverlay}>
          <ScrollView contentContainerStyle={styles.modalOverlay}>
            <View style={[styles.modalCard, { backgroundColor: colors.cardBg }]}>
              <View style={styles.rowBetween}>
                <Text style={[styles.modalTitle, { color: colors.text }]}>{activeBatchModal?.cropName} Batch</Text>
                <TouchableOpacity
                  style={[styles.smallPillBtn, { backgroundColor: '#0284c7' }]}
                  onPress={() => { if (activeBatchModal) handlePrintBatchLabel(activeBatchModal); }}
                >
                  <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#fff' }}>🏷️ Print A4 Label</Text>
                </TouchableOpacity>
              </View>

              {/* Editable Estimated Plants to be Ready */}
              <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', marginBottom: 8 }}>
                <TextInput
                  style={[styles.input, { flex: 1, marginBottom: 0, color: colors.text, borderColor: colors.cardBorder }]}
                  placeholder="Est. Ready Plants"
                  keyboardType="numeric"
                  value={editEstQtyInput}
                  onChangeText={setEditEstQtyInput}
                />
                <TouchableOpacity
                  style={[styles.smallPillBtn, { backgroundColor: '#7c3aed', paddingVertical: 10 }]}
                  onPress={async () => {
                    if (!activeBatchModal) return;
                    await updateBatchEstQty.mutateAsync({ id: activeBatchModal.id, estimatedReadyQty: Number(editEstQtyInput || 0) });
                    showAppToast('Estimated Ready Plants updated!', 'success');
                  }}
                >
                  <Text style={{ color: '#fff', fontSize: 11, fontFamily: FONT.bold }}>Update Est. Qty</Text>
                </TouchableOpacity>
              </View>
              <Text style={{ fontSize: 11.5, color: colors.textMuted, marginBottom: 8 }}>
                Planted: {activeBatchModal?.plantedQty} · Cost: {formatInr(Number(activeBatchModal?.seedCost || 0) + Number(activeBatchModal?.labourCost || 0) + Number(activeBatchModal?.graftingCost || 0))}
              </Text>

              <Text style={[styles.subHeading, { color: colors.text }]}>1. Germination & Survival</Text>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <TextInput style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.cardBorder }]} placeholder="Germinated Qty" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={germForm.germinatedQty} onChangeText={(v) => setGermForm((f) => ({ ...f, germinatedQty: v }))} />
                <TextInput style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.cardBorder }]} placeholder="Damaged Qty" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={germForm.damagedQty} onChangeText={(v) => setGermForm((f) => ({ ...f, damagedQty: v }))} />
              </View>
              <TouchableOpacity
                style={[styles.secondaryBtn, { borderColor: '#16a34a', marginBottom: 10 }]}
                onPress={async () => {
                  if (!activeBatchModal) return;
                  await updateGerm.mutateAsync({ id: activeBatchModal.id, payload: { germinatedQty: Number(germForm.germinatedQty || 0), damagedQty: Number(germForm.damagedQty || 0), markReady: true } });
                  setActiveBatchModal(null);
                }}
              >
                <Text style={{ color: '#16a34a', fontFamily: FONT.bold }}>Save Germination & Mark Ready</Text>
              </TouchableOpacity>

              <Text style={[styles.subHeading, { color: colors.text }]}>2. Grafting / Budding (Optional)</Text>
              <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} placeholder="Grafted Variety (e.g. Kinnow)" placeholderTextColor={colors.textMuted} value={graftForm.graftedVariety} onChangeText={(v) => setGraftForm((f) => ({ ...f, graftedVariety: v }))} />
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <TextInput style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.cardBorder }]} placeholder="Grafted Qty" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={graftForm.graftedQty} onChangeText={(v) => setGraftForm((f) => ({ ...f, graftedQty: v }))} />
                <TextInput style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.cardBorder }]} placeholder="Graft Cost (₹)" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={graftForm.graftingCost} onChangeText={(v) => setGraftForm((f) => ({ ...f, graftingCost: v }))} />
              </View>
              <TouchableOpacity
                style={[styles.secondaryBtn, { borderColor: '#0284c7', marginBottom: 10 }]}
                onPress={async () => {
                  if (!activeBatchModal || !graftForm.graftedVariety.trim()) return;
                  await logGrafting.mutateAsync({ id: activeBatchModal.id, payload: { ...graftForm, graftedQty: Number(graftForm.graftedQty || 0), graftingCost: Number(graftForm.graftingCost || 0) } });
                  setActiveBatchModal(null);
                }}
              >
                <Text style={{ color: '#0284c7', fontFamily: FONT.bold }}>Save Grafting Details</Text>
              </TouchableOpacity>

              <Text style={[styles.subHeading, { color: colors.text }]}>3. Complete Bed (Reconcile Ready Plants & Shift to Stock)</Text>
              <TextInput
                style={[styles.input, { color: colors.text, borderColor: '#16a34a' }]}
                placeholder="Actual Plants Ready (Shifts to Stock & zeroes bed balance)"
                placeholderTextColor={colors.textMuted}
                keyboardType="numeric"
                value={actualReadyOnComplete}
                onChangeText={(v) => {
                  setActualReadyOnComplete(v);
                  const act = Math.max(0, Number(v || 0));
                  const sell = Math.max(0, Number(completeForm.sellNowQty || 0));
                  setCompleteForm((f) => ({ ...f, moveToStockQty: String(Math.max(0, act - sell)) }));
                }}
              />
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <TextInput style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.cardBorder }]} placeholder="Sell Now Qty" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={completeForm.sellNowQty} onChangeText={(v) => setCompleteForm((f) => ({ ...f, sellNowQty: v }))} />
                <TextInput style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.cardBorder }]} placeholder="Sell Rate (₹)" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={completeForm.sellRate} onChangeText={(v) => setCompleteForm((f) => ({ ...f, sellRate: v }))} />
              </View>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <TextInput style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.cardBorder }]} placeholder="Move to Stock Qty" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={completeForm.moveToStockQty} onChangeText={(v) => setCompleteForm((f) => ({ ...f, moveToStockQty: v }))} />
                <TextInput style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.cardBorder }]} placeholder="Stock Sell Price (₹)" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={completeForm.sellingPricePerPlant} onChangeText={(v) => setCompleteForm((f) => ({ ...f, sellingPricePerPlant: v }))} />
              </View>
              <PartyPicker parties={parties} selectedParty={completeBuyer} onSelect={setCompleteBuyer} onCreate={(p) => createParty.mutateAsync(p)} accentColor="#16a34a" label="Buyer Party (if selling now)" />
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                <TouchableOpacity style={[styles.secondaryBtn, { flex: 1, borderColor: colors.cardBorder }]} onPress={() => setActiveBatchModal(null)}>
                  <Text style={{ color: colors.text, fontFamily: FONT.bold }}>Close</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.primaryBtn, { flex: 1 }]}
                  onPress={async () => {
                    if (!activeBatchModal) return;
                    const targetPlot = plots.find((p) => p.id === activeBatchModal.plotId);
                    const targetBed = targetPlot?.beds.find((b) => b.id === activeBatchModal.bedId);
                    const bedLocationTag = targetPlot
                      ? `${targetPlot.name}${targetBed ? ` · ${targetBed.bedCode}` : ''}`
                      : undefined;
                    await completeBatch.mutateAsync({
                      id: activeBatchModal.id,
                      payload: {
                        actualReadyQty: actualReadyOnComplete ? Number(actualReadyOnComplete) : undefined,
                        sellNowQty: Number(completeForm.sellNowQty || 0),
                        sellRate: Number(completeForm.sellRate || 0),
                        moveToStockQty: Number(completeForm.moveToStockQty || 0),
                        sellingPricePerPlant: Number(completeForm.sellingPricePerPlant || 0),
                        locationTag: bedLocationTag,
                        buyerPartyId: completeBuyer?.id,
                        buyerName: completeBuyer?.name,
                      },
                    });
                    setActiveBatchModal(null);
                  }}
                >
                  <Text style={styles.primaryBtnText}>Complete & Free Bed</Text>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Modal 4: Log Dead / Loss in Stock */}
      <Modal visible={Boolean(lossTarget)} transparent animationType="slide" onRequestClose={() => setLossTarget(null)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.cardBg }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Log Dead / Damaged Plants ({lossTarget?.plantName})</Text>
            <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} placeholder="Dead Qty" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={lossForm.qty} onChangeText={(v) => setLossForm((f) => ({ ...f, qty: v }))} />
            <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} placeholder="Reason (Weather, Disease, Dry)" placeholderTextColor={colors.textMuted} value={lossForm.reason} onChangeText={(v) => setLossForm((f) => ({ ...f, reason: v }))} />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              <TouchableOpacity style={[styles.secondaryBtn, { flex: 1, borderColor: colors.cardBorder }]} onPress={() => setLossTarget(null)}>
                <Text style={{ color: colors.text, fontFamily: FONT.bold }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, { flex: 1, backgroundColor: '#dc2626' }]}
                onPress={async () => {
                  if (!lossTarget) return;
                  await logStockLoss.mutateAsync({ id: lossTarget.id, payload: { qty: Number(lossForm.qty || 0), reason: lossForm.reason } });
                  setLossTarget(null);
                }}
              >
                <Text style={styles.primaryBtnText}>Save Loss</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal 4B: Round Off / Dispose Ready Stock */}
      <Modal visible={!!adjustTarget} transparent animationType="slide" onRequestClose={() => setAdjustTarget(null)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.cardBg }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Round Off / Dispose Ready Stock</Text>
            <Text style={{ fontSize: 12, color: colors.textMuted, marginBottom: 6 }}>
              {adjustTarget?.plantName} · Current Estimate: {adjustTarget?.availableQty ?? 0} plants
            </Text>
            <TextInput
              style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]}
              placeholder="Actual Ready Plants (0 to Dispose Off)"
              placeholderTextColor={colors.textMuted}
              keyboardType="numeric"
              value={adjustForm.newAvailableQty}
              onChangeText={(v) => setAdjustForm((f) => ({ ...f, newAvailableQty: v }))}
            />
            {adjustTarget && adjustForm.newAvailableQty !== '' ? (() => {
              const diff = Math.round(Number(adjustForm.newAvailableQty || 0)) - Number(adjustTarget.availableQty || 0);
              return (
                <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: diff >= 0 ? '#16a34a' : '#dc2626', marginBottom: 4 }}>
                  {diff >= 0 ? `+${diff} plants (Higher Germination)` : `${diff} plants (Lower / Dispose Off)`}
                </Text>
              );
            })() : null}
            <TextInput
              style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]}
              placeholder="Reason (e.g. Germination variance, Weather, Disposed)"
              placeholderTextColor={colors.textMuted}
              value={adjustForm.reason}
              onChangeText={(v) => setAdjustForm((f) => ({ ...f, reason: v }))}
            />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              <TouchableOpacity style={[styles.secondaryBtn, { flex: 1, borderColor: colors.cardBorder }]} onPress={() => setAdjustTarget(null)}>
                <Text style={{ color: colors.text, fontFamily: FONT.bold }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, { flex: 1, backgroundColor: '#d97706' }]}
                onPress={async () => {
                  if (!adjustTarget) return;
                  await adjustStockQty.mutateAsync({
                    id: adjustTarget.id,
                    payload: {
                      newAvailableQty: Math.max(0, Math.round(Number(adjustForm.newAvailableQty || 0))),
                      reason: adjustForm.reason,
                    },
                  });
                  setAdjustTarget(null);
                }}
              >
                <Text style={styles.primaryBtnText}>Update Stock</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal 5: Seed Production Lot */}
      <Modal visible={showSeedModal} transparent animationType="slide" onRequestClose={() => setShowSeedModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.cardBg }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>New Seed Production Lot</Text>
            <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} placeholder="Crop Name" placeholderTextColor={colors.textMuted} value={seedForm.cropName} onChangeText={(v) => setSeedForm((f) => ({ ...f, cropName: v }))} />
            <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} placeholder="Clean Seed Weight (kg)" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={seedForm.cleanWeightKg} onChangeText={(v) => setSeedForm((f) => ({ ...f, cleanWeightKg: v }))} />
            <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} placeholder="Production Cost (₹)" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={seedForm.productionCost} onChangeText={(v) => setSeedForm((f) => ({ ...f, productionCost: v }))} />
            <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} placeholder="Selling Price per kg (₹)" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={seedForm.sellingPricePerUnit} onChangeText={(v) => setSeedForm((f) => ({ ...f, sellingPricePerUnit: v }))} />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              <TouchableOpacity style={[styles.secondaryBtn, { flex: 1, borderColor: colors.cardBorder }]} onPress={() => setShowSeedModal(false)}>
                <Text style={{ color: colors.text, fontFamily: FONT.bold }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, { flex: 1 }]}
                onPress={async () => {
                  await createSeedLot.mutateAsync({ ...seedForm, rawWeightKg: Number(seedForm.cleanWeightKg || 0), cleanWeightKg: Number(seedForm.cleanWeightKg || 0), productionCost: Number(seedForm.productionCost || 0), sellingPricePerUnit: Number(seedForm.sellingPricePerUnit || 0), germinationPct: Number(seedForm.germinationPct || 90) });
                  setShowSeedModal(false);
                }}
              >
                <Text style={styles.primaryBtnText}>Save Seed Lot</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal 6: Nursery Dose Schedule */}
      <Modal visible={showDoseModal} transparent animationType="slide" onRequestClose={() => setShowDoseModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.cardBg }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Add Nursery Dose / Care Task</Text>
            <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} placeholder="Title (e.g. Copper Drenching)" placeholderTextColor={colors.textMuted} value={doseForm.title} onChangeText={(v) => setDoseForm((f) => ({ ...f, title: v }))} />
            <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} placeholder="Product & Dose (e.g. 2g/L)" placeholderTextColor={colors.textMuted} value={doseForm.dosePerLitre} onChangeText={(v) => setDoseForm((f) => ({ ...f, dosePerLitre: v }))} />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              <TouchableOpacity style={[styles.secondaryBtn, { flex: 1, borderColor: colors.cardBorder }]} onPress={() => setShowDoseModal(false)}>
                <Text style={{ color: colors.text, fontFamily: FONT.bold }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, { flex: 1 }]}
                onPress={async () => {
                  await createDose.mutateAsync({ ...doseForm, scheduledDate: new Date().toISOString() });
                  setShowDoseModal(false);
                }}
              >
                <Text style={styles.primaryBtnText}>Save Dose</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal 7: Assign Worker Task */}
      <Modal visible={showTaskModal} transparent animationType="slide" onRequestClose={() => setShowTaskModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.cardBg }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Assign Labour Task</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 8 }}>
              {workers.map((w) => (
                <TouchableOpacity
                  key={w.id}
                  onPress={() => setTaskForm((f) => ({ ...f, workerId: w.id }))}
                  style={[styles.smallPillBtn, { backgroundColor: taskForm.workerId === w.id ? '#16a34a' : '#e2e8f0' }]}
                >
                  <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: taskForm.workerId === w.id ? '#fff' : '#0f172a' }}>{w.name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} placeholder="Task Title (e.g. Bed 1 Sowing)" placeholderTextColor={colors.textMuted} value={taskForm.title} onChangeText={(v) => setTaskForm((f) => ({ ...f, title: v }))} />
            <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} placeholder="Wage Amount (₹)" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={taskForm.wageAmount} onChangeText={(v) => setTaskForm((f) => ({ ...f, wageAmount: v }))} />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              <TouchableOpacity style={[styles.secondaryBtn, { flex: 1, borderColor: colors.cardBorder }]} onPress={() => setShowTaskModal(false)}>
                <Text style={{ color: colors.text, fontFamily: FONT.bold }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, { flex: 1 }]}
                onPress={async () => {
                  if (!taskForm.workerId) return;
                  await createLabourTask.mutateAsync({ ...taskForm, wageAmount: Number(taskForm.wageAmount || 0), dueDate: new Date().toISOString() });
                  setShowTaskModal(false);
                }}
              >
                <Text style={styles.primaryBtnText}>Assign Task</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal 9: Executive Booking Confirmation Receipt & A4 Invoice */}
      <Modal visible={Boolean(receiptOrder)} transparent animationType="fade" onRequestClose={() => setReceiptOrder(null)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, borderWidth: 1 }, premiumShadow('#16a34a', 'md')]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: 'rgba(22, 163, 74, 0.14)', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="receipt" size={18} color="#16a34a" />
                </View>
                <View>
                  <Text style={{ color: '#16a34a', fontFamily: FONT.extraBold, fontSize: 15 }}>Booking Receipt</Text>
                  <Text style={{ color: colors.textMuted, fontSize: 10.5, fontFamily: FONT.medium }}>HSN 0602 · Tax-Exempt Nursery Voucher</Text>
                </View>
              </View>
              <TouchableOpacity onPress={() => setReceiptOrder(null)} style={{ padding: 4 }}>
                <Ionicons name="close" size={20} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            {receiptOrder ? (
              <View style={{ gap: 8, marginBottom: 12 }}>
                <View style={{ padding: 10, borderRadius: RADIUS.md, backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : '#f8fafc', borderWidth: 1, borderColor: colors.cardBorder, gap: 4 }}>
                  <View style={styles.rowBetween}>
                    <Text style={{ color: colors.text, fontFamily: FONT.extraBold, fontSize: 13 }}>{user?.farmName || user?.name || 'Nursery Farm'}</Text>
                    <Text style={{ color: '#16a34a', fontFamily: FONT.extraBold, fontSize: 12 }}>#{receiptOrder.bookingCode}</Text>
                  </View>
                  <Text style={{ color: colors.textMuted, fontSize: 11.5 }}>
                    Buyer: {receiptOrder.buyerName} {receiptOrder.buyerKingId ? `(${receiptOrder.buyerKingId})` : ''}
                  </Text>
                  {receiptOrder.isThirdPartyOrder && receiptOrder.supplierName ? (
                    <Text style={{ color: '#7c3aed', fontSize: 11.5, fontFamily: FONT.bold }}>Source Nursery: {receiptOrder.supplierName}</Text>
                  ) : null}
                </View>

                <View style={{ padding: 10, borderRadius: RADIUS.md, borderWidth: 1, borderColor: colors.cardBorder, gap: 6 }}>
                  <View style={styles.rowBetween}>
                    <Text style={{ color: colors.textMuted, fontSize: 11.5, fontFamily: FONT.bold }}>Item</Text>
                    <Text style={{ color: colors.text, fontSize: 12.5, fontFamily: FONT.extraBold }}>{receiptOrder.plantName}</Text>
                  </View>
                  <View style={styles.rowBetween}>
                    <Text style={{ color: colors.textMuted, fontSize: 11.5, fontFamily: FONT.bold }}>Qty × Rate</Text>
                    <Text style={{ color: colors.text, fontSize: 12, fontFamily: FONT.bold }}>{receiptOrder.qty} × {formatInr(Number(receiptOrder.ratePerPlant))}</Text>
                  </View>
                  <View style={{ height: 1, backgroundColor: colors.cardBorder }} />
                  <View style={styles.rowBetween}>
                    <Text style={{ color: colors.text, fontSize: 12.5, fontFamily: FONT.extraBold }}>Total Amount</Text>
                    <Text style={{ color: colors.text, fontSize: 13.5, fontFamily: FONT.extraBold }}>{formatInr(Number(receiptOrder.totalAmount))}</Text>
                  </View>
                  <View style={styles.rowBetween}>
                    <Text style={{ color: '#16a34a', fontSize: 12, fontFamily: FONT.bold }}>Advance Paid ({receiptOrder.paymentMode})</Text>
                    <Text style={{ color: '#16a34a', fontSize: 12.5, fontFamily: FONT.extraBold }}>{formatInr(Number(receiptOrder.advancePaid))}</Text>
                  </View>
                  <View style={styles.rowBetween}>
                    <Text style={{ color: '#dc2626', fontSize: 12, fontFamily: FONT.bold }}>Balance Due</Text>
                    <Text style={{ color: '#dc2626', fontSize: 13, fontFamily: FONT.extraBold }}>{formatInr(Number(receiptOrder.balanceDue))}</Text>
                  </View>
                  {Number(receiptOrder.commissionAmount) > 0 ? (
                    <View style={styles.rowBetween}>
                      <Text style={{ color: '#7c3aed', fontSize: 11.5, fontFamily: FONT.bold }}>{receiptOrder.isThirdPartyOrder ? 'Self Commission' : 'Agent Commission'}</Text>
                      <Text style={{ color: '#7c3aed', fontSize: 12, fontFamily: FONT.extraBold }}>{formatInr(Number(receiptOrder.commissionAmount))}</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity
                style={[styles.secondaryBtn, { flex: 1, borderColor: '#16a34a' }]}
                onPress={async () => {
                  if (!receiptOrder) return;
                  const html = `<!DOCTYPE html><html><head><style>@page{size:A4;margin:12mm 15mm;}body{font-family:Arial,sans-serif;color:#0f172a;font-size:13px;} .sheet{border:1.5px solid #cbd5e1;border-radius:10px;padding:20px;page-break-inside:avoid;} .hdr{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #16a34a;padding-bottom:12px;margin-bottom:14px;} .tag{background:#dcfce7;color:#166534;padding:4px 10px;border-radius:99px;font-size:11px;font-weight:bold;} table{width:100%;border-collapse:collapse;margin:12px 0;} th,td{border:1px solid #e2e8f0;padding:8px 10px;text-align:left;} th{background:#f8fafc;font-size:12px;} .tot{background:#f8fafc;padding:12px;border-radius:8px;margin-top:10px;}</style></head><body><div class="sheet"><div class="hdr"><div><h2 style="color:#16a34a;margin:0 0 4px;">${user?.farmName || user?.name || 'FarmsKing Nursery'}</h2><p style="margin:0;color:#475569;">Booking Confirmation Voucher #${receiptOrder.bookingCode}</p></div><span class="tag">HSN 0602 · GST Exempt</span></div><p><strong>Buyer:</strong> ${receiptOrder.buyerName} ${receiptOrder.buyerKingId ? `(${receiptOrder.buyerKingId})` : ''}</p>${receiptOrder.isThirdPartyOrder && receiptOrder.supplierName ? `<p><strong>Source Nursery:</strong> ${receiptOrder.supplierName}</p>` : ''}<table><thead><tr><th>Plant / Item</th><th>Qty</th><th>Rate</th><th>Total</th></tr></thead><tbody><tr><td>${receiptOrder.plantName}</td><td>${receiptOrder.qty}</td><td>₹${receiptOrder.ratePerPlant}</td><td><strong>₹${receiptOrder.totalAmount}</strong></td></tr></tbody></table><div class="tot"><p style="margin:4px 0;"><strong>Total Amount:</strong> ₹${receiptOrder.totalAmount}</p><p style="margin:4px 0;color:#16a34a;"><strong>Advance Paid (${receiptOrder.paymentMode}):</strong> ₹${receiptOrder.advancePaid}</p><p style="margin:4px 0;color:#dc2626;"><strong>Balance Due:</strong> ₹${receiptOrder.balanceDue}</p></div><p style="margin-top:24px;font-size:11px;color:#64748b;">Authorized Nursery Signatory · Powered by FarmsKing</p></div></body></html>`;
                  try { await Print.printAsync({ html }); } catch {}
                }}
              >
                <Text style={{ color: '#16a34a', fontFamily: FONT.bold, fontSize: 12 }}>Print A4</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.secondaryBtn, { flex: 1, borderColor: '#0284c7' }]}
                onPress={() => {
                  if (!receiptOrder) return;
                  const fRef = encodeURIComponent(user?.kingId || user?.mobile || '');
                  const bRef = encodeURIComponent(receiptOrder.buyerMobile || '');
                  const link = `https://farmsking.in/buyer-hisab?f=${fRef}&b=${bRef}`;
                  const msg = `🌱 ${user?.farmName || user?.name || 'FarmsKing Nursery'}\nOrder #${receiptOrder.bookingCode}: ${receiptOrder.plantName} (${receiptOrder.qty})\nTotal: ₹${receiptOrder.totalAmount} · Due: ₹${receiptOrder.balanceDue}\nView Hisab: ${link}`;
                  Share.share({ message: msg }).catch(() => {});
                }}
              >
                <Text style={{ color: '#0284c7', fontFamily: FONT.bold, fontSize: 12 }}>Share Link</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.primaryBtn, { flex: 1 }]} onPress={() => setReceiptOrder(null)}>
                <Text style={styles.primaryBtnText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal 10: Executive Accounting Voucher (Purchase / Sale / Trade / Hissa) */}
      <Modal visible={Boolean(tradeModalFlow)} transparent animationType="slide" onRequestClose={() => setTradeModalFlow(null)}>
        <View style={styles.modalOverlay}>
          <ScrollView contentContainerStyle={styles.modalOverlay}>
            <View style={[styles.modalCard, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, borderWidth: 1 }, premiumShadow(tradeModalFlow === 'STOCK_PURCHASE' ? '#0284c7' : '#16a34a', 'md')]}>
              {(() => {
                const isPurchase = tradeModalFlow === 'STOCK_PURCHASE';
                const flowTitle =
                  tradeModalFlow === 'STOCK_PURCHASE'
                    ? 'Stock Purchase Voucher'
                    : tradeModalFlow === 'OWN_SALE'
                      ? 'Nursery Sale Invoice'
                      : tradeModalFlow === 'SEED_SALE'
                        ? 'Seed Sale Invoice'
                        : tradeModalFlow === 'DIRECT_TRADE'
                          ? 'Direct Buy & Sell Voucher'
                          : 'Commission Hissa Voucher';
                const accent = isPurchase ? '#0284c7' : tradeModalFlow === 'COMMISSION_HISSA' ? '#7c3aed' : '#16a34a';
                const qtyNum = Number(tradeForm.qty || 0);
                const activeRate = isPurchase ? Number(tradeForm.buyRate || 0) : Number(tradeForm.sellRate || 0);
                const grossAmt = qtyNum * activeRate;
                const commAmt = (grossAmt * Number(tradeForm.commissionRate || 0)) / 100;
                const netAmt = isPurchase ? grossAmt : Math.max(0, grossAmt - commAmt);
                const inputThemeStyle = { color: colors.text, borderColor: colors.cardBorder, backgroundColor: isDark ? 'rgba(15,23,42,0.7)' : '#f8fafc' };

                return (
                  <>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: `${accent}20`, alignItems: 'center', justifyContent: 'center' }}>
                          <Ionicons name={isPurchase ? 'cart' : 'receipt'} size={18} color={accent} />
                        </View>
                        <View>
                          <Text style={{ color: colors.text, fontFamily: FONT.extraBold, fontSize: 15 }}>{flowTitle}</Text>
                          <Text style={{ color: colors.textMuted, fontSize: 10.5, fontFamily: FONT.medium }}>Auto-synced with Farm & Party Khata</Text>
                        </View>
                      </View>
                      <TouchableOpacity onPress={() => setTradeModalFlow(null)} style={{ padding: 4 }}>
                        <Ionicons name="close" size={20} color={colors.textMuted} />
                      </TouchableOpacity>
                    </View>

                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: colors.textMuted, marginBottom: 3 }}>Plant / Seed / Item Name *</Text>
                    <TextInput style={[styles.input, inputThemeStyle]} placeholder="e.g. Marigold Plugs / Kinnow Grafted" placeholderTextColor={colors.textMuted} value={tradeForm.itemName} onChangeText={(v) => setTradeForm((f) => ({ ...f, itemName: v }))} />

                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: colors.textMuted, marginBottom: 3 }}>Quantity *</Text>
                        <TextInput style={[styles.input, inputThemeStyle]} placeholder="0" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={tradeForm.qty} onChangeText={(v) => setTradeForm((f) => ({ ...f, qty: v }))} />
                      </View>
                      {(tradeModalFlow === 'STOCK_PURCHASE' || tradeModalFlow === 'DIRECT_TRADE') ? (
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: colors.textMuted, marginBottom: 3 }}>Buy Rate (₹)</Text>
                          <TextInput style={[styles.input, inputThemeStyle]} placeholder="0" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={tradeForm.buyRate} onChangeText={(v) => setTradeForm((f) => ({ ...f, buyRate: v }))} />
                        </View>
                      ) : null}
                      {tradeModalFlow !== 'STOCK_PURCHASE' ? (
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: colors.textMuted, marginBottom: 3 }}>Sell Rate (₹)</Text>
                          <TextInput style={[styles.input, inputThemeStyle]} placeholder="0" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={tradeForm.sellRate} onChangeText={(v) => setTradeForm((f) => ({ ...f, sellRate: v }))} />
                        </View>
                      ) : null}
                    </View>

                    {tradeModalFlow === 'STOCK_PURCHASE' ? (
                      <>
                        <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: colors.textMuted, marginBottom: 3 }}>Storage Location / Polyhouse Tag</Text>
                        <TextInput style={[styles.input, inputThemeStyle]} placeholder="e.g. Polyhouse-1 Row-3" placeholderTextColor={colors.textMuted} value={tradeForm.locationTag} onChangeText={(v) => setTradeForm((f) => ({ ...f, locationTag: v }))} />
                      </>
                    ) : null}

                    {tradeModalFlow === 'COMMISSION_HISSA' && (
                      <>
                        <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: colors.textMuted, marginBottom: 3 }}>Hissa / Commission %</Text>
                        <TextInput style={[styles.input, inputThemeStyle]} placeholder="e.g. 10" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={tradeForm.commissionRate} onChangeText={(v) => setTradeForm((f) => ({ ...f, commissionRate: v }))} />
                      </>
                    )}
                    {(tradeModalFlow === 'OWN_SALE' || tradeModalFlow === 'SEED_SALE' || tradeModalFlow === 'DIRECT_TRADE') && (
                      <>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                          <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: colors.textMuted }}>Agent Comm:</Text>
                          {['0', '10', '15', '20'].map((pct) => (
                            <TouchableOpacity
                              key={pct}
                              onPress={() => setTradeForm((f) => ({ ...f, commissionRate: pct }))}
                              style={[styles.smallPillBtn, { backgroundColor: tradeForm.commissionRate === pct ? '#7c3aed' : (isDark ? '#1e293b' : '#e2e8f0') }]}
                            >
                              <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: tradeForm.commissionRate === pct ? '#fff' : colors.text }}>{pct}%</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                        {Number(tradeForm.commissionRate || 0) > 0 ? (
                          <PartyPicker parties={parties} selectedParty={tradeAgent} onSelect={setTradeAgent} onCreate={(p) => createParty.mutateAsync(p)} accentColor="#7c3aed" label="Agent Party (for Commission)" />
                        ) : null}
                      </>
                    )}
                    {(tradeModalFlow === 'STOCK_PURCHASE' || tradeModalFlow === 'DIRECT_TRADE' || tradeModalFlow === 'COMMISSION_HISSA') && (
                      <PartyPicker parties={parties} selectedParty={tradeSupplier} onSelect={setTradeSupplier} onCreate={(p) => createParty.mutateAsync(p)} accentColor="#0284c7" label="Supplier / Source Party" />
                    )}
                    {tradeModalFlow !== 'STOCK_PURCHASE' && (
                      <PartyPicker parties={parties} selectedParty={tradeBuyer} onSelect={setTradeBuyer} onCreate={(p) => createParty.mutateAsync(p)} accentColor="#16a34a" label="Buyer Party" />
                    )}

                    {/* Live Accounting Summary Box */}
                    <View style={{ padding: 10, borderRadius: RADIUS.md, backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : '#f1f5f9', borderWidth: 1, borderColor: colors.cardBorder, marginTop: 6, gap: 4 }}>
                      <View style={styles.rowBetween}>
                        <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: colors.textMuted }}>Gross Value</Text>
                        <Text style={{ fontSize: 12.5, fontFamily: FONT.extraBold, color: colors.text }}>{formatInr(grossAmt)}</Text>
                      </View>
                      {commAmt > 0 ? (
                        <View style={styles.rowBetween}>
                          <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#7c3aed' }}>Commission ({tradeForm.commissionRate}%)</Text>
                          <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#7c3aed' }}>{formatInr(commAmt)}</Text>
                        </View>
                      ) : null}
                      <View style={styles.rowBetween}>
                        <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: accent }}>{isPurchase ? 'Total Purchase Cost' : 'Net Receivable'}</Text>
                        <Text style={{ fontSize: 14, fontFamily: FONT.extraBold, color: accent }}>{formatInr(netAmt)}</Text>
                      </View>
                    </View>

                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                      <TouchableOpacity style={[styles.secondaryBtn, { flex: 1, borderColor: colors.cardBorder }]} onPress={() => setTradeModalFlow(null)}>
                        <Text style={{ color: colors.text, fontFamily: FONT.bold }}>Cancel</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.primaryBtn, { flex: 1, backgroundColor: accent }]}
                        onPress={async () => {
                          if (!tradeModalFlow) return;
                          await recordTx.mutateAsync({
                            flowType: tradeModalFlow,
                            ...tradeForm,
                            qty: Number(tradeForm.qty || 0),
                            buyRate: Number(tradeForm.buyRate || 0),
                            sellRate: Number(tradeForm.sellRate || 0),
                            commissionRate: Number(tradeForm.commissionRate || 0),
                            supplierPartyId: tradeSupplier?.id,
                            supplierName: tradeSupplier?.name,
                            buyerPartyId: tradeBuyer?.id,
                            buyerName: tradeBuyer?.name,
                            agentPartyId: tradeAgent?.id,
                            agentName: tradeAgent?.name,
                          });
                          setTradeModalFlow(null);
                        }}
                      >
                        <Text style={styles.primaryBtnText}>Save Entry</Text>
                      </TouchableOpacity>
                    </View>
                  </>
                );
              })()}
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Modal 11: Plant in Own Farm */}
      <Modal visible={Boolean(farmTransferTarget)} transparent animationType="slide" onRequestClose={() => setFarmTransferTarget(null)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.cardBg }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Plant in Own Farm</Text>
            <Text style={{ fontSize: 11.5, color: colors.textMuted, marginBottom: 8 }}>
              {farmTransferTarget?.plantName} (Avail: {farmTransferTarget?.availableQty})
            </Text>
            <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: colors.textMuted, marginBottom: 4 }}>Select Farm Plot</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 8 }}>
              {(data?.farmPlots ?? []).map((fp) => (
                <TouchableOpacity
                  key={fp.id}
                  onPress={() => setFarmTransferForm((f) => ({ ...f, farmPlotId: fp.id }))}
                  style={[styles.smallPillBtn, { backgroundColor: farmTransferForm.farmPlotId === fp.id ? '#16a34a' : (isDark ? '#1e293b' : '#e2e8f0') }]}
                >
                  <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: farmTransferForm.farmPlotId === fp.id ? '#fff' : colors.text }}>{fp.name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} placeholder="Quantity to Plant" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={farmTransferForm.qty} onChangeText={(v) => setFarmTransferForm((f) => ({ ...f, qty: v }))} />
            <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} placeholder="Notes (optional)" placeholderTextColor={colors.textMuted} value={farmTransferForm.notes} onChangeText={(v) => setFarmTransferForm((f) => ({ ...f, notes: v }))} />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              <TouchableOpacity style={[styles.secondaryBtn, { flex: 1, borderColor: colors.cardBorder }]} onPress={() => setFarmTransferTarget(null)}>
                <Text style={{ color: colors.text, fontFamily: FONT.bold }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, { flex: 1 }]}
                onPress={async () => {
                  if (!farmTransferTarget || !farmTransferForm.farmPlotId) return;
                  await transferToFarm.mutateAsync({
                    inventoryItemId: farmTransferTarget.id,
                    farmPlotId: farmTransferForm.farmPlotId,
                    qty: Number(farmTransferForm.qty || 0),
                    cropName: farmTransferForm.cropName,
                    notes: farmTransferForm.notes,
                  });
                  setFarmTransferTarget(null);
                }}
              >
                <Text style={styles.primaryBtnText}>Transfer to Farm</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal 12: Clear Order -> Modify Qty/Rate -> Convert to Sale */}
      <Modal visible={Boolean(completingOrder)} transparent animationType="slide" onRequestClose={() => setCompletingOrder(null)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.cardBg }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Clear Order #{completingOrder?.bookingCode}</Text>
            <Text style={{ fontSize: 11, color: colors.textMuted, marginBottom: 8 }}>
              Modify actual delivered qty/rate at delivery & convert to Sale
            </Text>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: colors.textMuted, marginBottom: 2 }}>Delivered Qty</Text>
                <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} keyboardType="numeric" value={completeOrderForm.deliveredQty} onChangeText={(v) => setCompleteOrderForm((f) => ({ ...f, deliveredQty: v }))} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: colors.textMuted, marginBottom: 2 }}>Rate/Plant (₹)</Text>
                <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} keyboardType="numeric" value={completeOrderForm.ratePerPlant} onChangeText={(v) => setCompleteOrderForm((f) => ({ ...f, ratePerPlant: v }))} />
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: colors.textMuted, marginBottom: 2 }}>Discount (₹)</Text>
                <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} keyboardType="numeric" value={completeOrderForm.discountAmount} onChangeText={(v) => setCompleteOrderForm((f) => ({ ...f, discountAmount: v }))} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: colors.textMuted, marginBottom: 2 }}>Final Payment (₹)</Text>
                <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} keyboardType="numeric" value={completeOrderForm.finalPaymentReceived} onChangeText={(v) => setCompleteOrderForm((f) => ({ ...f, finalPaymentReceived: v }))} />
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              <TouchableOpacity style={[styles.secondaryBtn, { flex: 1, borderColor: colors.cardBorder }]} onPress={() => setCompletingOrder(null)}>
                <Text style={{ color: colors.text, fontFamily: FONT.bold }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, { flex: 1 }]}
                onPress={async () => {
                  if (!completingOrder) return;
                  await completeBooking.mutateAsync({
                    id: completingOrder.id,
                    payload: {
                      deliveredQty: Number(completeOrderForm.deliveredQty || completingOrder.qty),
                      ratePerPlant: Number(completeOrderForm.ratePerPlant || completingOrder.ratePerPlant),
                      discountAmount: Number(completeOrderForm.discountAmount || 0),
                      finalPaymentReceived: Number(completeOrderForm.finalPaymentReceived || 0),
                    },
                  });
                  setCompletingOrder(null);
                }}
              >
                <Text style={styles.primaryBtnText}>Convert to Sale</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      <NurseryPurchaseModal
        visible={showPurchaseModal}
        onClose={() => setShowPurchaseModal(false)}
        parties={parties}
        customCategories={data?.inputCategories ?? []}
      />
      <NurserySaleModal
        visible={showNurserySaleModal}
        onClose={() => setShowNurserySaleModal(false)}
        parties={parties}
        inventoryItems={data?.inventoryItems ?? []}
        inputItems={data?.inputItems ?? []}
      />
      <NurseryOrderBookingModal
        visible={showOrderBookingModal}
        onClose={() => setShowOrderBookingModal(false)}
        parties={parties}
        inventoryItems={data?.inventoryItems ?? []}
        growingBatches={(data?.batches ?? []).filter((b) => b.status === 'GROWING')}
        onBookingCreated={(b) => setPreviewBookingSlip(b)}
      />
      <NurseryBookingSlipModal
        visible={Boolean(previewBookingSlip)}
        booking={previewBookingSlip}
        onClose={() => setPreviewBookingSlip(null)}
      />

      {/* Extend Booking Valid Date Modal */}
      <Modal visible={Boolean(extendTargetBooking)} transparent animationType="fade" onRequestClose={() => setExtendTargetBooking(null)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.cardBg }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              Extend Valid Date (#{extendTargetBooking?.bookingCode})
            </Text>
            <TextInput
              style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]}
              placeholder="New Valid Date (YYYY-MM-DD)"
              placeholderTextColor={colors.textMuted}
              value={extendDateInput}
              onChangeText={setExtendDateInput}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity style={[styles.secondaryBtn, { flex: 1, borderColor: colors.cardBorder }]} onPress={() => setExtendTargetBooking(null)}>
                <Text style={{ color: colors.text, fontFamily: FONT.bold }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, { flex: 1 }]}
                onPress={async () => {
                  if (!extendTargetBooking || !extendDateInput.trim()) return;
                  await extendBookingDate.mutateAsync({ id: extendTargetBooking.id, orderValidDate: extendDateInput.trim() });
                  showAppToast('Order valid date extended!', 'success');
                  setExtendTargetBooking(null);
                }}
              >
                <Text style={styles.primaryBtnText}>Save Date</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scrollContent: { padding: 12, paddingBottom: 100, gap: 12, maxWidth: 1180, width: '100%', alignSelf: 'center' },
  heroCard: { borderRadius: RADIUS.xl, padding: 16, gap: 12 },
  heroHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  heroIconWrap: { width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  heroTitle: { fontSize: 17, fontFamily: FONT.extraBold, color: '#ffffff' },
  heroSub: { fontSize: 11.5, fontFamily: FONT.medium, color: '#d1fae5', marginTop: 3 },
  heroAddBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#ffffff', paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADIUS.pill, minHeight: 36 },
  heroAddBtnText: { fontSize: 11.5, fontFamily: FONT.extraBold, color: '#065f46' },
  kpiRow: { flexDirection: 'row', gap: 8 },
  kpiBox: { flex: 1, backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: RADIUS.md, padding: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  kpiTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  kpiLabel: { fontSize: 10, fontFamily: FONT.bold, color: '#d1fae5' },
  kpiVal: { fontSize: 15.5, fontFamily: FONT.extraBold, color: '#ffffff', marginTop: 2 },
  kpiTiny: { fontSize: 9.5, fontFamily: FONT.medium, color: '#a7f3d0', marginTop: 2 },
  quickSectionCard: { borderRadius: RADIUS.xl, borderWidth: 1, padding: 12, gap: 10 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quickGradientBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 11, minHeight: 44, gap: 6 },
  quickGradientBtnText: { flex: 1, fontSize: 12.5, fontFamily: FONT.extraBold, color: '#ffffff' },
  tabRow: { gap: 7, paddingVertical: 2 },
  tabChip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 13, paddingVertical: 8, borderRadius: RADIUS.pill, borderWidth: 1, minHeight: 38 },
  tabText: { fontSize: 12, fontFamily: FONT.bold },
  card: { borderRadius: RADIUS.xl, borderWidth: 1, padding: 13 },
  cardTitle: { fontSize: 14, fontFamily: FONT.extraBold },
  sectionTitle: { fontSize: 14.5, fontFamily: FONT.extraBold },
  subHeading: { fontSize: 12, fontFamily: FONT.extraBold, marginBottom: 4, marginTop: 4 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.pill },
  emptyIconCircle: { width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(22,163,74,0.12)', alignItems: 'center', justifyContent: 'center' },
  miniStatStrip: { flexDirection: 'row', borderRadius: RADIUS.md, borderWidth: 1, paddingVertical: 8, paddingHorizontal: 6 },
  miniStatCol: { flex: 1, alignItems: 'center', gap: 2 },
  miniStatLabel: { fontSize: 9.5, fontFamily: FONT.bold },
  miniStatVal: { fontSize: 12.5, fontFamily: FONT.extraBold },
  bedGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  bedTile: { width: '48.4%', minWidth: 135, borderRadius: RADIUS.md, borderWidth: 1.5, padding: 10 },
  smallPillBtn: { backgroundColor: '#16a34a', paddingHorizontal: 12, paddingVertical: 7, borderRadius: RADIUS.pill, minHeight: 32, justifyContent: 'center' },
  smallPillBtnText: { fontSize: 11, fontFamily: FONT.bold, color: '#ffffff' },
  primaryBtn: { backgroundColor: '#16a34a', paddingVertical: 10, paddingHorizontal: 12, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center', minHeight: 44 },
  primaryBtnText: { fontSize: 12.5, fontFamily: FONT.extraBold, color: '#ffffff' },
  secondaryBtn: { borderWidth: 1, paddingVertical: 9, paddingHorizontal: 10, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center', minHeight: 44 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(2, 6, 23, 0.65)', justifyContent: 'center', padding: 16 },
  modalCard: { borderRadius: RADIUS.xl, padding: 18, width: '100%', maxWidth: 480, alignSelf: 'center' },
  modalTitle: { fontSize: 16, fontFamily: FONT.extraBold, marginBottom: 10 },
  input: { borderWidth: 1, borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13, fontFamily: FONT.medium, marginBottom: 8 },
});
