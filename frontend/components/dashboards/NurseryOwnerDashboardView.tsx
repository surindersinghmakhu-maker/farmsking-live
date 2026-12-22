import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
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
  useNurseryDashboard,
  useRecordNurseryTransaction,
  useStartNurseryBatch,
  useTransferNurseryToOwnFarm,
  useUpdateBatchGermination,
  useUpdateNurseryDoseStatus,
} from '@/src/hooks/useNursery';
import * as Print from 'expo-print';
import { CommissionHisabSection } from '@/src/components/CommissionHisabSection';
import { lookupKingIdUser, type NurseryBatch, type NurseryBed, type NurseryBookingOrder, type NurseryInventoryItem, type NurseryPlot } from '@/src/api/nursery.api';
import type { Party } from '@/src/types/api';

type NurseryTab = 'BEDS' | 'STOCK' | 'SEEDS' | 'ORDERS' | 'TASKS' | 'TRADE' | 'ACCOUNTS';

const tap = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};

export function NurseryOwnerDashboardView({ initialTab = 'BEDS' }: { initialTab?: NurseryTab } = {}) {
  const { user } = useAuth();
  const { colors, isDark } = useExecutiveTheme();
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
  const createSeedLot = useCreateSeedProductionLot();
  const recordTx = useRecordNurseryTransaction();
  const createBooking = useCreateNurseryBooking();
  const completeBooking = useCompleteNurseryBooking();
  const transferToFarm = useTransferNurseryToOwnFarm();

  const [activeTab, setActiveTab] = useState<NurseryTab>(initialTab);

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

  const [showBookingModal, setShowBookingModal] = useState(false);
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

    for (const tx of data?.transactions ?? []) {
      if (!inRange(tx.txDate)) continue;
      const qty = Number(tx.qty || 0);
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

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <RoleHeader
        currentRole="NURSERY_OWNER"
        profileName={user?.farmName || user?.name || 'Nursery Owner'}
        subtitle={t('nurseryTitle', 'Nursery')}
        avatarUrl={user?.photoUrl || undefined}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} tintColor="#16a34a" />}
      >
        {/* Top Hero KPI Banner */}
        <LinearGradient
          colors={isDark ? ['#062417', '#0a3a25'] : ['#065f46', '#047857']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.heroCard, premiumShadow('#047857', 'md')]}
        >
          <View style={styles.heroHeaderRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroTitle}>{t('nurseryTitle', 'Nursery')}</Text>
              <Text style={styles.heroSub}>
                Fields: {summary?.totalPlots ?? 0} · Active: {summary?.activeBeds ?? 0} · Free: {summary?.freeBeds ?? 0}
              </Text>
            </View>
            <TouchableOpacity style={styles.heroAddBtn} onPress={() => { tap(); setShowPlotModal(true); }}>
              <Ionicons name="add-circle" size={15} color="#065f46" />
              <Text style={styles.heroAddBtnText}>Field</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.kpiRow}>
            <View style={styles.kpiBox}>
              <Text style={styles.kpiLabel}>Ready</Text>
              <Text style={styles.kpiVal}>{(summary?.totalReadyPlants ?? 0).toLocaleString('en-IN')}</Text>
              <Text style={styles.kpiTiny}>Dead: {summary?.totalDeadPlants ?? 0}</Text>
            </View>
            <View style={styles.kpiBox}>
              <Text style={styles.kpiLabel}>Orders</Text>
              <Text style={styles.kpiVal}>{summary?.pendingBookings ?? 0}</Text>
              <Text style={styles.kpiTiny}>Hissa: {formatInr(summary?.commissionEarned ?? 0)}</Text>
            </View>
            <View style={styles.kpiBox}>
              <Text style={styles.kpiLabel}>Profit</Text>
              <Text style={[styles.kpiVal, { color: (summary?.netProfit ?? 0) >= 0 ? '#86efac' : '#fca5a5' }]}>
                {formatInr(summary?.netProfit ?? 0)}
              </Text>
              <Text style={styles.kpiTiny}>Loss: -{formatInr(summary?.totalMortalityLoss ?? 0)}</Text>
            </View>
          </View>
        </LinearGradient>

        {/* Sub-Tabs */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
          {(
            [
              { key: 'BEDS', label: 'Beds' },
              { key: 'STOCK', label: 'Stock' },
              { key: 'SEEDS', label: 'Seeds' },
              { key: 'ORDERS', label: 'Orders' },
              { key: 'TASKS', label: 'Tasks' },
              { key: 'TRADE', label: 'Trade' },
              { key: 'ACCOUNTS', label: 'Accounts' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                onPress={() => { tap(); setActiveTab(tab.key); }}
                style={[
                  styles.tabChip,
                  {
                    backgroundColor: active ? '#16a34a' : (isDark ? colors.cardBg : '#ffffff'),
                    borderColor: active ? '#16a34a' : (isDark ? colors.cardBorder : '#e2e8f0'),
                  },
                ]}
              >
                <Text style={[styles.tabText, { color: active ? '#ffffff' : colors.text }]}>{tab.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {isLoading ? (
          <ActivityIndicator color="#16a34a" size="large" style={{ marginVertical: 24 }} />
        ) : activeTab === 'BEDS' ? (
          <View style={{ gap: 8 }}>
            {plots.length === 0 ? (
              <View style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, alignItems: 'center', padding: 18 }]}>
                <Ionicons name="leaf-outline" size={28} color="#16a34a" />
                <Text style={[styles.cardTitle, { color: colors.text, marginTop: 6 }]}>No Fields Yet</Text>
                <Text style={{ fontSize: 11.5, color: colors.textMuted, textAlign: 'center', marginTop: 3 }}>
                  Add a plot with beds to track batches & profit.
                </Text>
                <TouchableOpacity style={[styles.primaryBtn, { marginTop: 10 }]} onPress={() => setShowPlotModal(true)}>
                  <Text style={styles.primaryBtnText}>+ Add Field</Text>
                </TouchableOpacity>
              </View>
            ) : (
              plots.map((plot) => (
                <View key={plot.id} style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
                  <View style={styles.rowBetween}>
                    <View>
                      <Text style={[styles.cardTitle, { color: colors.text }]}>{plot.name}</Text>
                      <Text style={{ fontSize: 10.5, color: colors.textMuted }}>
                        {plot.plotType.replace('_', ' ')} {plot.totalArea ? `· ${plot.totalArea} ${plot.areaUnit}` : ''} · {plot.beds.length} Beds
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.smallPillBtn}
                      onPress={() => {
                        setSowTarget({ plot });
                        setSelectedSowPlotIds([plot.id]);
                        setSelectedSowBedIds([]);
                        setSowForm((f) => ({ ...f, cropName: '', variety: '', plantedQty: '', seedCost: '' }));
                      }}
                    >
                      <Text style={styles.smallPillBtnText}>+ Batch</Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.bedGrid}>
                    {plot.beds.map((bed) => {
                      const batch = batchByBedId.get(bed.id);
                      const isReady = bed.status === 'READY';
                      const isGrowing = bed.status === 'GROWING';
                      const bg = isReady
                        ? (isDark ? 'rgba(16,185,129,0.18)' : '#dcfce7')
                        : isGrowing
                        ? (isDark ? 'rgba(245,158,11,0.18)' : '#fef3c7')
                        : (isDark ? 'rgba(255,255,255,0.05)' : '#f8fafc');
                      const border = isReady ? '#16a34a' : isGrowing ? '#d97706' : (isDark ? colors.cardBorder : '#cbd5e1');

                      return (
                        <TouchableOpacity
                          key={bed.id}
                          activeOpacity={0.85}
                          onPress={() => {
                            tap();
                            if (batch) {
                              setActiveBatchModal(batch);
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
                          style={[styles.bedTile, { backgroundColor: bg, borderColor: border }]}
                        >
                          <View style={styles.rowBetween}>
                            <Text style={{ fontSize: 12.5, fontFamily: FONT.extraBold, color: colors.text }}>{bed.bedCode}</Text>
                            <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: isReady ? '#15803d' : isGrowing ? '#b45309' : colors.textMuted }}>
                              {bed.status}
                            </Text>
                          </View>
                          {batch ? (
                            <View style={{ marginTop: 4 }}>
                              <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: colors.text }} numberOfLines={1}>
                                {batch.cropName} {batch.isGrafted ? '(Grafted)' : ''}
                              </Text>
                              <Text style={{ fontSize: 10, color: colors.textMuted }} numberOfLines={1}>
                                Qty: {batch.germinatedQty || batch.plantedQty} · {batch.plantedQty > 0 && batch.germinatedQty > 0 ? `${Math.round((batch.germinatedQty / batch.plantedQty) * 100)}% Germ` : 'Sown'}
                              </Text>
                            </View>
                          ) : (
                            <Text style={{ fontSize: 10, color: colors.textMuted, marginTop: 4 }}>Sow / Kalam</Text>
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
          <View style={{ gap: 8 }}>
            <View style={styles.rowBetween}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Plant Stock ({data?.inventoryItems.length ?? 0})</Text>
              <TouchableOpacity style={styles.smallPillBtn} onPress={() => setTradeModalFlow('STOCK_PURCHASE')}>
                <Text style={styles.smallPillBtnText}>+ Buy</Text>
              </TouchableOpacity>
            </View>
            {(data?.inventoryItems ?? []).map((item) => {
              const itemProfit = Number(item.totalRevenue) - item.soldQty * Number(item.avgCostPerPlant) - Number(item.totalMortalityLoss);
              return (
                <View key={item.id} style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.cardTitle, { color: colors.text }]}>
                        {item.plantName} {item.variety ? `(${item.variety})` : ''} {item.isGrafted ? '· Grafted' : ''}
                      </Text>
                      {item.locationTag ? (
                        <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#0284c7', marginTop: 1 }}>
                          📍 {item.locationTag}
                        </Text>
                      ) : null}
                      <Text style={{ fontSize: 10.5, color: colors.textMuted }}>
                        Avail: {item.availableQty} · Res: {item.reservedQty} · Sold: {item.soldQty} · Dead: {item.deadQty}
                      </Text>
                      <Text style={{ fontSize: 10.5, color: colors.textMuted, marginTop: 1 }}>
                        Cost: {formatInr(Number(item.avgCostPerPlant))} · Sell: {formatInr(Number(item.sellingPricePerPlant))} · Net: <Text style={{ color: itemProfit >= 0 ? '#16a34a' : '#dc2626', fontFamily: FONT.bold }}>{formatInr(itemProfit)}</Text>
                      </Text>
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
                    <TouchableOpacity
                      style={[styles.secondaryBtn, { flex: 1, borderColor: '#dc2626' }]}
                      onPress={() => { setLossTarget(item); setLossForm({ qty: '', reason: 'Weather / Heat Stress' }); }}
                    >
                      <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#dc2626' }}>Dead / Loss</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.secondaryBtn, { flex: 1, borderColor: '#0284c7' }]}
                      onPress={() => {
                        const firstPlot = data?.farmPlots?.[0]?.id || '';
                        setFarmTransferTarget(item);
                        setFarmTransferForm({ farmPlotId: firstPlot, qty: '', cropName: item.plantName, notes: '' });
                      }}
                    >
                      <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#0284c7' }}>Plant in Farm</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.primaryBtn, { flex: 1 }]}
                      onPress={() => {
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
                      <Text style={styles.primaryBtnText}>Sell</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>
        ) : activeTab === 'SEEDS' ? (
          <View style={{ gap: 8 }}>
            <View style={styles.rowBetween}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Seed Lots ({data?.seedLots.length ?? 0})</Text>
              <TouchableOpacity style={styles.smallPillBtn} onPress={() => setShowSeedModal(true)}>
                <Text style={styles.smallPillBtnText}>+ Seed</Text>
              </TouchableOpacity>
            </View>
            {(data?.seedLots ?? []).map((lot) => (
              <View key={lot.id} style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cardTitle, { color: colors.text }]}>{lot.cropName} {lot.variety ? `(${lot.variety})` : ''} · {lot.lotNumber}</Text>
                    <Text style={{ fontSize: 10.5, color: colors.textMuted }}>
                      Avail: {lot.availableQty} {lot.unitLabel} · Sold: {lot.soldQty} · Used: {lot.usedInNurseryQty} · Germ: {lot.germinationPct ?? '-'}%
                    </Text>
                    <Text style={{ fontSize: 10.5, color: '#16a34a', fontFamily: FONT.bold, marginTop: 1 }}>
                      Cost: {formatInr(Number(lot.costPerUnit))} · Sell: {formatInr(Number(lot.sellingPricePerUnit))}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.smallPillBtn}
                    onPress={() => {
                      setTradeForm((f) => ({ ...f, seedLotId: lot.id, itemName: `${lot.cropName} Seed (${lot.lotNumber})`, sellRate: String(lot.sellingPricePerUnit) }));
                      setTradeModalFlow('SEED_SALE');
                    }}
                  >
                    <Text style={styles.smallPillBtnText}>Sell</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        ) : activeTab === 'ORDERS' ? (
          <View style={{ gap: 8 }}>
            <View style={styles.rowBetween}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Orders ({data?.bookings.length ?? 0})</Text>
              <TouchableOpacity style={styles.smallPillBtn} onPress={() => setShowBookingModal(true)}>
                <Text style={styles.smallPillBtnText}>+ Order</Text>
              </TouchableOpacity>
            </View>
            {(data?.bookings ?? []).map((ord) => (
              <View key={ord.id} style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cardTitle, { color: colors.text }]}>
                      #{ord.bookingCode} · {ord.plantName} ({ord.qty})
                    </Text>
                    <Text style={{ fontSize: 10.5, color: colors.textMuted }}>
                      {ord.buyerName} {ord.buyerKingId ? `(${ord.buyerKingId})` : ''} · By: {ord.bookedByName}
                    </Text>
                    <Text style={{ fontSize: 10.5, color: colors.textMuted, marginTop: 1 }}>
                      Total: {formatInr(Number(ord.totalAmount))} · Paid: {formatInr(Number(ord.advancePaid))} · Due: <Text style={{ color: '#dc2626', fontFamily: FONT.bold }}>{formatInr(Number(ord.balanceDue))}</Text>
                      {Number(ord.commissionAmount) > 0 ? ` · Hissa: ${formatInr(Number(ord.commissionAmount))}` : ''}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: ord.status === 'COMPLETED' ? '#16a34a' : '#d97706' }}>{ord.status}</Text>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
                  <TouchableOpacity style={[styles.secondaryBtn, { flex: 1, borderColor: colors.cardBorder }]} onPress={() => setReceiptOrder(ord)}>
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: colors.text }}>Receipt</Text>
                  </TouchableOpacity>
                  {ord.status !== 'COMPLETED' ? (
                    <TouchableOpacity
                      style={[styles.primaryBtn, { flex: 1 }]}
                      onPress={() => {
                        setCompletingOrder(ord);
                        setCompleteOrderForm({
                          deliveredQty: String(ord.qty),
                          ratePerPlant: String(ord.ratePerPlant),
                          discountAmount: String(ord.discountAmount || 0),
                          finalPaymentReceived: String(ord.balanceDue || 0),
                        });
                      }}
                    >
                      <Text style={styles.primaryBtnText}>Clear & Sale</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>
            ))}
          </View>
        ) : activeTab === 'TASKS' ? (
          <View style={{ gap: 8 }}>
            <View style={styles.rowBetween}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Doses ({data?.doses.length ?? 0})</Text>
              <TouchableOpacity style={styles.smallPillBtn} onPress={() => setShowDoseModal(true)}>
                <Text style={styles.smallPillBtnText}>+ Dose</Text>
              </TouchableOpacity>
            </View>
            {(data?.doses ?? []).map((dose) => (
              <View key={dose.id} style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cardTitle, { color: colors.text }]}>{dose.title} ({dose.category})</Text>
                  <Text style={{ fontSize: 10.5, color: colors.textMuted }}>
                    {dose.productName || 'Care'} {dose.dosePerLitre ? `· ${dose.dosePerLitre}` : ''} · {formatDateDDMMYYYY(dose.scheduledDate)}
                  </Text>
                </View>
                {dose.status !== 'DONE' ? (
                  <TouchableOpacity style={styles.smallPillBtn} onPress={() => updateDoseStatus.mutate({ id: dose.id, status: 'DONE' })}>
                    <Text style={styles.smallPillBtnText}>Done</Text>
                  </TouchableOpacity>
                ) : (
                  <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#16a34a' }}>DONE</Text>
                )}
              </View>
            ))}

            <View style={[styles.rowBetween, { marginTop: 4 }]}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Workers ({data?.labourTasks.length ?? 0})</Text>
              <TouchableOpacity style={styles.smallPillBtn} onPress={() => setShowTaskModal(true)}>
                <Text style={styles.smallPillBtnText}>+ Worker</Text>
              </TouchableOpacity>
            </View>
            {(data?.labourTasks ?? []).map((task) => (
              <View key={task.id} style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cardTitle, { color: colors.text }]}>{task.title}</Text>
                  <Text style={{ fontSize: 11, color: colors.textMuted }}>
                    Worker: {task.workerName} · Wage: {formatInr(Number(task.wageAmount))} ({task.wageMode}) · Due: {formatDateDDMMYYYY(task.dueDate)}
                  </Text>
                </View>
                {task.status !== 'COMPLETED' ? (
                  <TouchableOpacity style={styles.smallPillBtn} onPress={() => completeLabourTask.mutate(task.id)}>
                    <Text style={styles.smallPillBtnText}>Complete</Text>
                  </TouchableOpacity>
                ) : (
                  <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#16a34a' }}>LOGGED</Text>
                )}
              </View>
            ))}
          </View>
        ) : activeTab === 'ACCOUNTS' ? (
          <View style={{ gap: 8 }}>
            <View style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, gap: 8 }]}>
              <View style={styles.rowBetween}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Buy - Sell Profit / Loss</Text>
                <View style={{ flexDirection: 'row', gap: 4 }}>
                  {(
                    [
                      { key: 'MONTH', label: 'Month' },
                      { key: '30D', label: '30D' },
                      { key: 'ALL', label: 'All' },
                    ] as const
                  ).map((p) => (
                    <TouchableOpacity
                      key={p.key}
                      onPress={() => {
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
                      <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: accPreset === p.key ? '#fff' : colors.text }}>
                        {p.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {accPreset !== 'ALL' ? (
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: colors.textMuted, marginBottom: 2 }}>From</Text>
                    <TextInput
                      style={[styles.input, { color: colors.text, borderColor: colors.cardBorder, marginBottom: 0, paddingVertical: 6 }]}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={colors.textMuted}
                      value={accFromDate}
                      onChangeText={setAccFromDate}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: colors.textMuted, marginBottom: 2 }}>To</Text>
                    <TextInput
                      style={[styles.input, { color: colors.text, borderColor: colors.cardBorder, marginBottom: 0, paddingVertical: 6 }]}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={colors.textMuted}
                      value={accToDate}
                      onChangeText={setAccToDate}
                    />
                  </View>
                </View>
              ) : null}

              <View style={{ flexDirection: 'row', gap: 6 }}>
                <View style={{ flex: 1, backgroundColor: isDark ? 'rgba(239,68,68,0.12)' : '#fef2f2', borderRadius: RADIUS.sm, padding: 8, borderWidth: 1, borderColor: isDark ? 'rgba(239,68,68,0.35)' : '#fecaca' }}>
                  <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#dc2626' }}>Buy / Cost</Text>
                  <Text style={{ fontSize: 13.5, fontFamily: FONT.extraBold, color: '#dc2626', marginTop: 2 }}>{formatInr(accountsLedger.totalBuy)}</Text>
                </View>
                <View style={{ flex: 1, backgroundColor: isDark ? 'rgba(22,163,74,0.12)' : '#f0fdf4', borderRadius: RADIUS.sm, padding: 8, borderWidth: 1, borderColor: isDark ? 'rgba(22,163,74,0.35)' : '#bbf7d0' }}>
                  <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#16a34a' }}>Sell / Income</Text>
                  <Text style={{ fontSize: 13.5, fontFamily: FONT.extraBold, color: '#16a34a', marginTop: 2 }}>{formatInr(accountsLedger.totalSell)}</Text>
                </View>
                <View style={{ flex: 1, backgroundColor: accountsLedger.netProfit >= 0 ? (isDark ? 'rgba(22,163,74,0.2)' : '#dcfce7') : (isDark ? 'rgba(239,68,68,0.2)' : '#fee2e2'), borderRadius: RADIUS.sm, padding: 8, borderWidth: 1.5, borderColor: accountsLedger.netProfit >= 0 ? '#16a34a' : '#dc2626' }}>
                  <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: accountsLedger.netProfit >= 0 ? '#15803d' : '#b91c1c' }}>
                    {accountsLedger.netProfit >= 0 ? 'Net Profit' : 'Net Loss'}
                  </Text>
                  <Text style={{ fontSize: 13.5, fontFamily: FONT.extraBold, color: accountsLedger.netProfit >= 0 ? '#16a34a' : '#dc2626', marginTop: 2 }}>
                    {formatInr(accountsLedger.netProfit)}
                  </Text>
                </View>
              </View>
            </View>

            {accountsLedger.rows.length === 0 ? (
              <View style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, alignItems: 'center', padding: 16 }]}>
                <Text style={{ fontSize: 12, color: colors.textMuted }}>No entries in selected dates.</Text>
              </View>
            ) : (
              accountsLedger.rows.map((r) => (
                <View key={r.id} style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }]}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={1}>{r.title}</Text>
                    <Text style={{ fontSize: 10.5, color: colors.textMuted }} numberOfLines={1}>
                      {formatDateDDMMYYYY(r.date)} · {r.subtitle}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    {r.sell > 0 ? <Text style={{ fontSize: 11.5, fontFamily: FONT.extraBold, color: '#16a34a' }}>+{formatInr(r.sell)}</Text> : null}
                    {r.buy > 0 ? <Text style={{ fontSize: 11.5, fontFamily: FONT.extraBold, color: '#dc2626' }}>-{formatInr(r.buy)}</Text> : null}
                  </View>
                </View>
              ))
            )}
            <CommissionHisabSection />
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <TouchableOpacity style={[styles.primaryBtn, { flex: 1, minWidth: 140 }]} onPress={() => setTradeModalFlow('STOCK_PURCHASE')}>
                <Text style={styles.primaryBtnText}>+ Buy & Hold Stock</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.primaryBtn, { flex: 1, minWidth: 140, backgroundColor: '#0284c7' }]} onPress={() => setTradeModalFlow('DIRECT_TRADE')}>
                <Text style={styles.primaryBtnText}>+ Direct Buy & Sell</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.primaryBtn, { flex: 1, minWidth: 140, backgroundColor: '#7c3aed' }]} onPress={() => setTradeModalFlow('COMMISSION_HISSA')}>
                <Text style={styles.primaryBtnText}>+ Hissa / Commission</Text>
              </TouchableOpacity>
            </View>

            <Text style={[styles.sectionTitle, { color: colors.text, marginTop: 6 }]}>Recent Nursery Transactions</Text>
            {(data?.transactions ?? []).map((tx) => (
              <View key={tx.id} style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cardTitle, { color: colors.text }]}>{tx.itemName} ({tx.qty})</Text>
                    <Text style={{ fontSize: 11, color: colors.textMuted }}>
                      {tx.flowType.replace('_', ' ')} · {formatDateDDMMYYYY(tx.txDate)} {tx.buyerName ? `· ${tx.buyerName}` : ''}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: colors.text }}>{formatInr(Number(tx.totalAmount))}</Text>
                    <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: Number(tx.netProfit) >= 0 ? '#16a34a' : '#dc2626' }}>
                      Profit: {formatInr(Number(tx.netProfit))}
                    </Text>
                  </View>
                </View>
              </View>
            ))}
          </View>
        )}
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
              <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} placeholder="Planted Qty (Seeds / Cuttings)" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={sowForm.plantedQty} onChangeText={(v) => setSowForm((f) => ({ ...f, plantedQty: v }))} />
              <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} placeholder="Seed / Rootstock Cost (₹)" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={sowForm.seedCost} onChangeText={(v) => setSowForm((f) => ({ ...f, seedCost: v }))} />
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
                        seedCost: c,
                        seedSupplierPartyId: sowSupplier?.id,
                      });
                    }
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
              <Text style={[styles.modalTitle, { color: colors.text }]}>{activeBatchModal?.cropName} Batch</Text>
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

              <Text style={[styles.subHeading, { color: colors.text }]}>3. Complete Bed (Sell &/or Move to Stock)</Text>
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
                    await completeBatch.mutateAsync({
                      id: activeBatchModal.id,
                      payload: {
                        sellNowQty: Number(completeForm.sellNowQty || 0),
                        sellRate: Number(completeForm.sellRate || 0),
                        moveToStockQty: Number(completeForm.moveToStockQty || 0),
                        sellingPricePerPlant: Number(completeForm.sellingPricePerPlant || 0),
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

      {/* Modal 8: New Booking (Own Nursery OR Third-Party Broker Order) */}
      <Modal visible={showBookingModal} transparent animationType="slide" onRequestClose={() => setShowBookingModal(false)}>
        <View style={styles.modalOverlay}>
          <ScrollView contentContainerStyle={styles.modalOverlay}>
            <View style={[styles.modalCard, { backgroundColor: colors.cardBg }]}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Book Plants</Text>
              <View style={{ flexDirection: 'row', gap: 6, marginBottom: 8 }}>
                <TouchableOpacity
                  onPress={() => setBookingForm((f) => ({ ...f, isThirdPartyOrder: false }))}
                  style={[styles.smallPillBtn, { flex: 1, alignItems: 'center', backgroundColor: !bookingForm.isThirdPartyOrder ? '#16a34a' : (isDark ? '#1e293b' : '#e2e8f0') }]}
                >
                  <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: !bookingForm.isThirdPartyOrder ? '#fff' : colors.text }}>Own Nursery</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setBookingForm((f) => ({ ...f, isThirdPartyOrder: true }))}
                  style={[styles.smallPillBtn, { flex: 1, alignItems: 'center', backgroundColor: bookingForm.isThirdPartyOrder ? '#7c3aed' : (isDark ? '#1e293b' : '#e2e8f0') }]}
                >
                  <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: bookingForm.isThirdPartyOrder ? '#fff' : colors.text }}>Other Nursery (Self Comm.)</Text>
                </TouchableOpacity>
              </View>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
                <TextInput style={[styles.input, { flex: 1, marginBottom: 0, color: colors.text, borderColor: colors.cardBorder }]} placeholder="Buyer King ID or Mobile" placeholderTextColor={colors.textMuted} value={bookingForm.lookupQuery} onChangeText={(v) => setBookingForm((f) => ({ ...f, lookupQuery: v }))} />
                <TouchableOpacity style={styles.smallPillBtn} onPress={handleLookupKingId}>
                  <Text style={styles.smallPillBtnText}>Lookup</Text>
                </TouchableOpacity>
              </View>
              <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} placeholder="Actual Buyer Name" placeholderTextColor={colors.textMuted} value={bookingForm.buyerName} onChangeText={(v) => setBookingForm((f) => ({ ...f, buyerName: v }))} />
              <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} placeholder="Plant Name" placeholderTextColor={colors.textMuted} value={bookingForm.plantName} onChangeText={(v) => setBookingForm((f) => ({ ...f, plantName: v }))} />
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <TextInput style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.cardBorder }]} placeholder="Qty" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={bookingForm.qty} onChangeText={(v) => setBookingForm((f) => ({ ...f, qty: v }))} />
                <TextInput style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.cardBorder }]} placeholder="Sell Rate/Plant (₹)" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={bookingForm.ratePerPlant} onChangeText={(v) => setBookingForm((f) => ({ ...f, ratePerPlant: v }))} />
              </View>
              {bookingForm.isThirdPartyOrder ? (
                <>
                  <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} placeholder="Source Nursery Rate/Plant (₹)" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={bookingForm.supplierRate} onChangeText={(v) => setBookingForm((f) => ({ ...f, supplierRate: v }))} />
                  <PartyPicker parties={parties} selectedParty={bookingSupplierParty} onSelect={setBookingSupplierParty} onCreate={(p) => createParty.mutateAsync(p)} accentColor="#7c3aed" label="Source Nursery Party" />
                </>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <TextInput style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.cardBorder }]} placeholder="Advance Paid (₹)" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={bookingForm.advancePaid} onChangeText={(v) => setBookingForm((f) => ({ ...f, advancePaid: v }))} />
                {!bookingForm.isThirdPartyOrder ? (
                  <TextInput style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.cardBorder }]} placeholder="Agent Comm %" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={bookingForm.commissionRate} onChangeText={(v) => setBookingForm((f) => ({ ...f, commissionRate: v }))} />
                ) : null}
              </View>
              <PartyPicker parties={parties} selectedParty={bookingBuyerParty} onSelect={setBookingBuyerParty} onCreate={(p) => createParty.mutateAsync(p)} accentColor="#16a34a" label="Link Buyer Khata Party (Optional)" />
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                <TouchableOpacity style={[styles.secondaryBtn, { flex: 1, borderColor: colors.cardBorder }]} onPress={() => setShowBookingModal(false)}>
                  <Text style={{ color: colors.text, fontFamily: FONT.bold }}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.primaryBtn, { flex: 1 }]}
                  onPress={async () => {
                    const created = await createBooking.mutateAsync({
                      ...bookingForm,
                      qty: Number(bookingForm.qty || 0),
                      ratePerPlant: Number(bookingForm.ratePerPlant || 0),
                      advancePaid: Number(bookingForm.advancePaid || 0),
                      commissionRate: Number(bookingForm.commissionRate || 0),
                      supplierRate: Number(bookingForm.supplierRate || 0),
                      supplierPartyId: bookingSupplierParty?.id,
                      supplierName: bookingSupplierParty?.name,
                      buyerPartyId: bookingBuyerParty?.id,
                      isOnBehalf: Boolean(bookingForm.buyerName && bookingForm.buyerName !== user?.name),
                    });
                    setShowBookingModal(false);
                    setReceiptOrder(created);
                  }}
                >
                  <Text style={styles.primaryBtnText}>Confirm & Receipt</Text>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Modal 9: Booking Confirmation Receipt (A4 Print + Breakdown) */}
      <Modal visible={Boolean(receiptOrder)} transparent animationType="fade" onRequestClose={() => setReceiptOrder(null)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.cardBg }]}>
            <Text style={[styles.modalTitle, { color: '#16a34a' }]}>Booking Confirmation Receipt</Text>
            {receiptOrder ? (
              <View style={{ gap: 6, marginVertical: 8 }}>
                <Text style={{ color: colors.text, fontFamily: FONT.extraBold }}>{user?.farmName || user?.name || 'Nursery Farm'}</Text>
                <Text style={{ color: colors.text, fontFamily: FONT.bold }}>Booking ID: #{receiptOrder.bookingCode}</Text>
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>Buyer: {receiptOrder.buyerName} {receiptOrder.buyerKingId ? `(${receiptOrder.buyerKingId})` : ''}</Text>
                {receiptOrder.isThirdPartyOrder && receiptOrder.supplierName ? (
                  <Text style={{ color: '#7c3aed', fontSize: 12, fontFamily: FONT.bold }}>Source Nursery: {receiptOrder.supplierName}</Text>
                ) : null}
                <View style={{ height: 1, backgroundColor: colors.cardBorder, marginVertical: 4 }} />
                <Text style={{ color: colors.text, fontSize: 12.5 }}>Plant: {receiptOrder.plantName} × {receiptOrder.qty} @ {formatInr(Number(receiptOrder.ratePerPlant))}</Text>
                <Text style={{ color: colors.text, fontFamily: FONT.bold }}>Total Price: {formatInr(Number(receiptOrder.totalAmount))}</Text>
                <Text style={{ color: '#16a34a', fontFamily: FONT.bold }}>Advance Paid ({receiptOrder.paymentMode}): {formatInr(Number(receiptOrder.advancePaid))}</Text>
                <Text style={{ color: '#dc2626', fontFamily: FONT.bold }}>Balance Due: {formatInr(Number(receiptOrder.balanceDue))}</Text>
                {Number(receiptOrder.commissionAmount) > 0 ? (
                  <Text style={{ color: '#7c3aed', fontSize: 12, fontFamily: FONT.bold }}>
                    {receiptOrder.isThirdPartyOrder ? 'Self Commission' : 'Agent Commission'}: {formatInr(Number(receiptOrder.commissionAmount))}
                  </Text>
                ) : null}
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity
                style={[styles.secondaryBtn, { flex: 1, borderColor: '#16a34a' }]}
                onPress={async () => {
                  if (!receiptOrder) return;
                  const html = `<!DOCTYPE html><html><head><style>@page{size:A4;margin:12mm 15mm;}body{font-family:Arial,sans-serif;color:#0f172a;} .box{border:1px solid #cbd5e1;padding:16px;border-radius:8px;page-break-inside:avoid;}</style></head><body><div class="box"><h2 style="color:#16a34a;margin:0 0 4px;">${user?.farmName || user?.name || 'FarmsKing Nursery'}</h2><p style="margin:0 0 12px;color:#475569;">Booking Receipt #${receiptOrder.bookingCode}</p><hr/><p><strong>Buyer:</strong> ${receiptOrder.buyerName}</p><p><strong>Plant:</strong> ${receiptOrder.plantName} × ${receiptOrder.qty} @ ₹${receiptOrder.ratePerPlant}</p><p><strong>Total Amount:</strong> ₹${receiptOrder.totalAmount}</p><p style="color:#16a34a;"><strong>Advance Paid:</strong> ₹${receiptOrder.advancePaid}</p><p style="color:#dc2626;"><strong>Balance Due:</strong> ₹${receiptOrder.balanceDue}</p></div></body></html>`;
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

      {/* Modal 10: Trade / Stock Purchase / Commission Hissa / Sale */}
      <Modal visible={Boolean(tradeModalFlow)} transparent animationType="slide" onRequestClose={() => setTradeModalFlow(null)}>
        <View style={styles.modalOverlay}>
          <ScrollView contentContainerStyle={styles.modalOverlay}>
            <View style={[styles.modalCard, { backgroundColor: colors.cardBg }]}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>{tradeModalFlow?.replace('_', ' ')}</Text>
              <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} placeholder="Plant / Item Name" placeholderTextColor={colors.textMuted} value={tradeForm.itemName} onChangeText={(v) => setTradeForm((f) => ({ ...f, itemName: v }))} />
              <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} placeholder="Quantity" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={tradeForm.qty} onChangeText={(v) => setTradeForm((f) => ({ ...f, qty: v }))} />
              {tradeModalFlow === 'STOCK_PURCHASE' ? (
                <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} placeholder="Storage Location (e.g. Polyhouse-1 Row-3)" placeholderTextColor={colors.textMuted} value={tradeForm.locationTag} onChangeText={(v) => setTradeForm((f) => ({ ...f, locationTag: v }))} />
              ) : null}
              {(tradeModalFlow === 'STOCK_PURCHASE' || tradeModalFlow === 'DIRECT_TRADE') && (
                <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} placeholder="Buy Rate per unit (₹)" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={tradeForm.buyRate} onChangeText={(v) => setTradeForm((f) => ({ ...f, buyRate: v }))} />
              )}
              {tradeModalFlow !== 'STOCK_PURCHASE' && (
                <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} placeholder="Sell Rate per unit (₹)" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={tradeForm.sellRate} onChangeText={(v) => setTradeForm((f) => ({ ...f, sellRate: v }))} />
              )}
              {tradeModalFlow === 'COMMISSION_HISSA' && (
                <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} placeholder="Hissa / Commission %" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={tradeForm.commissionRate} onChangeText={(v) => setTradeForm((f) => ({ ...f, commissionRate: v }))} />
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
                <PartyPicker parties={parties} selectedParty={tradeSupplier} onSelect={setTradeSupplier} onCreate={(p) => createParty.mutateAsync(p)} accentColor="#16a34a" label="Supplier / Source Party" />
              )}
              {tradeModalFlow !== 'STOCK_PURCHASE' && (
                <PartyPicker parties={parties} selectedParty={tradeBuyer} onSelect={setTradeBuyer} onCreate={(p) => createParty.mutateAsync(p)} accentColor="#16a34a" label="Buyer Party" />
              )}
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                <TouchableOpacity style={[styles.secondaryBtn, { flex: 1, borderColor: colors.cardBorder }]} onPress={() => setTradeModalFlow(null)}>
                  <Text style={{ color: colors.text, fontFamily: FONT.bold }}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.primaryBtn, { flex: 1 }]}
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
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scrollContent: { padding: 12, paddingBottom: 100, gap: 9, maxWidth: 1100, width: '100%', alignSelf: 'center' },
  heroCard: { borderRadius: RADIUS.lg, padding: 11, gap: 8 },
  heroHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  heroTitle: { fontSize: 15, fontFamily: FONT.extraBold, color: '#ffffff' },
  heroSub: { fontSize: 11, fontFamily: FONT.medium, color: '#d1fae5', marginTop: 1 },
  heroAddBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#ffffff', paddingHorizontal: 9, paddingVertical: 5, borderRadius: RADIUS.pill },
  heroAddBtnText: { fontSize: 11, fontFamily: FONT.extraBold, color: '#065f46' },
  kpiRow: { flexDirection: 'row', gap: 6 },
  kpiBox: { flex: 1, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: RADIUS.sm, padding: 7 },
  kpiLabel: { fontSize: 9.5, fontFamily: FONT.bold, color: '#d1fae5' },
  kpiVal: { fontSize: 14, fontFamily: FONT.extraBold, color: '#ffffff', marginTop: 1 },
  kpiTiny: { fontSize: 9, fontFamily: FONT.medium, color: '#a7f3d0', marginTop: 1 },
  tabRow: { gap: 6, paddingVertical: 2 },
  tabChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 11, paddingVertical: 6, borderRadius: RADIUS.pill, borderWidth: 1 },
  tabText: { fontSize: 11.5, fontFamily: FONT.bold },
  card: { borderRadius: RADIUS.md, borderWidth: 1, padding: 10 },
  cardTitle: { fontSize: 13, fontFamily: FONT.extraBold },
  sectionTitle: { fontSize: 13.5, fontFamily: FONT.extraBold },
  subHeading: { fontSize: 11.5, fontFamily: FONT.extraBold, marginBottom: 4, marginTop: 4 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  bedGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  bedTile: { width: '48.5%', minWidth: 130, borderRadius: RADIUS.sm, borderWidth: 1.5, padding: 8 },
  smallPillBtn: { backgroundColor: '#16a34a', paddingHorizontal: 9, paddingVertical: 5, borderRadius: RADIUS.pill },
  smallPillBtnText: { fontSize: 10.5, fontFamily: FONT.bold, color: '#ffffff' },
  primaryBtn: { backgroundColor: '#16a34a', paddingVertical: 8, paddingHorizontal: 10, borderRadius: RADIUS.sm, alignItems: 'center', justifyContent: 'center' },
  primaryBtnText: { fontSize: 11.5, fontFamily: FONT.bold, color: '#ffffff' },
  secondaryBtn: { borderWidth: 1, paddingVertical: 7, paddingHorizontal: 8, borderRadius: RADIUS.sm, alignItems: 'center', justifyContent: 'center' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 16 },
  modalCard: { borderRadius: RADIUS.lg, padding: 16, width: '100%', maxWidth: 460, alignSelf: 'center' },
  modalTitle: { fontSize: 16, fontFamily: FONT.extraBold, marginBottom: 10 },
  input: { borderWidth: 1, borderRadius: RADIUS.md, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13, marginBottom: 8 },
});
