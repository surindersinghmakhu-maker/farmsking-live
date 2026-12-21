import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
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
  useUpdateBatchGermination,
  useUpdateNurseryDoseStatus,
} from '@/src/hooks/useNursery';
import { lookupKingIdUser, type NurseryBatch, type NurseryBed, type NurseryBookingOrder, type NurseryInventoryItem, type NurseryPlot } from '@/src/api/nursery.api';
import type { Party } from '@/src/types/api';

type NurseryTab = 'BEDS' | 'STOCK' | 'SEEDS' | 'ORDERS' | 'TASKS' | 'TRADE';

const tap = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};

export function NurseryOwnerDashboardView() {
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

  const [activeTab, setActiveTab] = useState<NurseryTab>('BEDS');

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
  });
  const [bookingBuyerParty, setBookingBuyerParty] = useState<Party | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<NurseryBookingOrder | null>(null);

  const [tradeModalFlow, setTradeModalFlow] = useState<'STOCK_PURCHASE' | 'DIRECT_TRADE' | 'COMMISSION_HISSA' | 'OWN_SALE' | 'SEED_SALE' | null>(null);
  const [tradeForm, setTradeForm] = useState({ itemName: '', variety: '', qty: '', buyRate: '', sellRate: '', transportCost: '0', commissionType: 'PERCENT' as 'PERCENT' | 'PER_PLANT', commissionRate: '5', inventoryItemId: '', seedLotId: '' });
  const [tradeSupplier, setTradeSupplier] = useState<Party | null>(null);
  const [tradeBuyer, setTradeBuyer] = useState<Party | null>(null);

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
        profileName={user?.name || 'Nursery Owner'}
        subtitle={t('nurseryTitle', 'Nursery Command Center')}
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
              <Text style={styles.heroTitle}>{t('nurseryTitle', 'Nursery Command Center')}</Text>
              <Text style={styles.heroSub}>
                Fields: {summary?.totalPlots ?? 0} · Beds: {summary?.activeBeds ?? 0} Active / {summary?.freeBeds ?? 0} Free
              </Text>
            </View>
            <TouchableOpacity style={styles.heroAddBtn} onPress={() => { tap(); setShowPlotModal(true); }}>
              <Ionicons name="add-circle" size={16} color="#065f46" />
              <Text style={styles.heroAddBtnText}>{t('nurseryAddPlot', 'Add Field')}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.kpiRow}>
            <View style={styles.kpiBox}>
              <Text style={styles.kpiLabel}>{t('nurseryReadyStock', 'Ready Plants')}</Text>
              <Text style={styles.kpiVal}>{(summary?.totalReadyPlants ?? 0).toLocaleString('en-IN')}</Text>
              <Text style={styles.kpiTiny}>Dead: {summary?.totalDeadPlants ?? 0}</Text>
            </View>
            <View style={styles.kpiBox}>
              <Text style={styles.kpiLabel}>Pending Orders</Text>
              <Text style={styles.kpiVal}>{summary?.pendingBookings ?? 0}</Text>
              <Text style={styles.kpiTiny}>Hissa: {formatInr(summary?.commissionEarned ?? 0)}</Text>
            </View>
            <View style={styles.kpiBox}>
              <Text style={styles.kpiLabel}>{t('nurseryNetProfit', 'Net Profit')}</Text>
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
              { key: 'BEDS', label: t('nurseryBedsTab', 'Plots & Beds'), icon: 'grid-outline' },
              { key: 'STOCK', label: t('nurseryStockTab', 'Plant Stock'), icon: 'leaf-outline' },
              { key: 'SEEDS', label: t('nurserySeedsTab', 'Seed Stock'), icon: 'nutrition-outline' },
              { key: 'ORDERS', label: t('nurseryBookingsTab', 'Orders'), icon: 'receipt-outline' },
              { key: 'TASKS', label: t('nurseryTasksTab', 'Dose & Labour'), icon: 'construct-outline' },
              { key: 'TRADE', label: t('nurseryTradeTab', 'Trade & Hissa'), icon: 'swap-horizontal-outline' },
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
                <Ionicons name={tab.icon} size={14} color={active ? '#ffffff' : colors.text} />
                <Text style={[styles.tabText, { color: active ? '#ffffff' : colors.text }]}>{tab.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {isLoading ? (
          <ActivityIndicator color="#16a34a" size="large" style={{ marginVertical: 30 }} />
        ) : activeTab === 'BEDS' ? (
          <View style={{ gap: 12 }}>
            {plots.length === 0 ? (
              <View style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, alignItems: 'center', padding: 24 }]}>
                <Ionicons name="leaf-outline" size={32} color="#16a34a" />
                <Text style={[styles.cardTitle, { color: colors.text, marginTop: 8 }]}>No Nursery Fields Yet</Text>
                <Text style={{ fontSize: 12, color: colors.textMuted, textAlign: 'center', marginTop: 4 }}>
                  Create your first Nursery Plot (Polyhouse / Shade-Net / Open Field) with numbered Beds to track seeds, germination, grafting, and profit.
                </Text>
                <TouchableOpacity style={[styles.primaryBtn, { marginTop: 12 }]} onPress={() => setShowPlotModal(true)}>
                  <Text style={styles.primaryBtnText}>+ Create Nursery Field & Beds</Text>
                </TouchableOpacity>
              </View>
            ) : (
              plots.map((plot) => (
                <View key={plot.id} style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
                  <View style={styles.rowBetween}>
                    <View>
                      <Text style={[styles.cardTitle, { color: colors.text }]}>{plot.name}</Text>
                      <Text style={{ fontSize: 11, color: colors.textMuted }}>
                        {plot.plotType.replace('_', ' ')} {plot.totalArea ? `· ${plot.totalArea} ${plot.areaUnit}` : ''} · {plot.beds.length} Beds
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.smallPillBtn}
                      onPress={() => {
                        setSowTarget({ plot });
                        setSowForm((f) => ({ ...f, cropName: '', variety: '', plantedQty: '', seedCost: '' }));
                      }}
                    >
                      <Text style={styles.smallPillBtnText}>+ Start Batch</Text>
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
                            <Text style={{ fontSize: 10, color: colors.textMuted, marginTop: 6 }}>Tap to Sow / Kalam</Text>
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
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Ready Plant Stock ({data?.inventoryItems.length ?? 0})</Text>
              <TouchableOpacity style={styles.smallPillBtn} onPress={() => setTradeModalFlow('STOCK_PURCHASE')}>
                <Text style={styles.smallPillBtnText}>+ Buy Stock</Text>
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
                      <Text style={{ fontSize: 11, color: colors.textMuted }}>
                        Avail: {item.availableQty} · Reserved: {item.reservedQty} · Sold: {item.soldQty} · Dead: {item.deadQty}
                      </Text>
                      <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 2 }}>
                        Avg Cost: {formatInr(Number(item.avgCostPerPlant))} · Sell: {formatInr(Number(item.sellingPricePerPlant))} · Net: <Text style={{ color: itemProfit >= 0 ? '#16a34a' : '#dc2626', fontFamily: FONT.bold }}>{formatInr(itemProfit)}</Text>
                      </Text>
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                    <TouchableOpacity
                      style={[styles.secondaryBtn, { flex: 1, borderColor: '#dc2626' }]}
                      onPress={() => { setLossTarget(item); setLossForm({ qty: '', reason: 'Weather / Heat Stress' }); }}
                    >
                      <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#dc2626' }}>Log Dead / Loss</Text>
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
                      <Text style={styles.primaryBtnText}>Sell Stock</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>
        ) : activeTab === 'SEEDS' ? (
          <View style={{ gap: 10 }}>
            <View style={styles.rowBetween}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Seed Production Lots ({data?.seedLots.length ?? 0})</Text>
              <TouchableOpacity style={styles.smallPillBtn} onPress={() => setShowSeedModal(true)}>
                <Text style={styles.smallPillBtnText}>+ Add Seed Lot</Text>
              </TouchableOpacity>
            </View>
            {(data?.seedLots ?? []).map((lot) => (
              <View key={lot.id} style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cardTitle, { color: colors.text }]}>{lot.cropName} {lot.variety ? `(${lot.variety})` : ''} · {lot.lotNumber}</Text>
                    <Text style={{ fontSize: 11, color: colors.textMuted }}>
                      Avail: {lot.availableQty} {lot.unitLabel} · Sold: {lot.soldQty} · Used in Beds: {lot.usedInNurseryQty} · Germ: {lot.germinationPct ?? '-'}%
                    </Text>
                    <Text style={{ fontSize: 11, color: '#16a34a', fontFamily: FONT.bold, marginTop: 2 }}>
                      Cost/{lot.unitLabel}: {formatInr(Number(lot.costPerUnit))} · Sell/{lot.unitLabel}: {formatInr(Number(lot.sellingPricePerUnit))}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.smallPillBtn}
                    onPress={() => {
                      setTradeForm((f) => ({ ...f, seedLotId: lot.id, itemName: `${lot.cropName} Seed (${lot.lotNumber})`, sellRate: String(lot.sellingPricePerUnit) }));
                      setTradeModalFlow('SEED_SALE');
                    }}
                  >
                    <Text style={styles.smallPillBtnText}>Sell Seed</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        ) : activeTab === 'ORDERS' ? (
          <View style={{ gap: 10 }}>
            <View style={styles.rowBetween}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Plant Orders & Bookings ({data?.bookings.length ?? 0})</Text>
              <TouchableOpacity style={styles.smallPillBtn} onPress={() => setShowBookingModal(true)}>
                <Text style={styles.smallPillBtnText}>+ New Order / Book</Text>
              </TouchableOpacity>
            </View>
            {(data?.bookings ?? []).map((ord) => (
              <View key={ord.id} style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cardTitle, { color: colors.text }]}>
                      #{ord.bookingCode} · {ord.plantName} ({ord.qty} pcs)
                    </Text>
                    <Text style={{ fontSize: 11, color: colors.textMuted }}>
                      Buyer: {ord.buyerName} {ord.buyerKingId ? `(${ord.buyerKingId})` : ''} · Booked By: {ord.bookedByName} {ord.bookedByKingId ? `(${ord.bookedByKingId})` : ''}
                    </Text>
                    <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 2 }}>
                      Total: {formatInr(Number(ord.totalAmount))} · Paid: {formatInr(Number(ord.advancePaid))} · Due: <Text style={{ color: '#dc2626', fontFamily: FONT.bold }}>{formatInr(Number(ord.balanceDue))}</Text>
                      {Number(ord.commissionAmount) > 0 ? ` · Hissa: ${formatInr(Number(ord.commissionAmount))}` : ''}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: ord.status === 'COMPLETED' ? '#16a34a' : '#d97706' }}>{ord.status}</Text>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                  <TouchableOpacity style={[styles.secondaryBtn, { flex: 1, borderColor: colors.cardBorder }]} onPress={() => setReceiptOrder(ord)}>
                    <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: colors.text }}>View Receipt</Text>
                  </TouchableOpacity>
                  {ord.status !== 'COMPLETED' ? (
                    <TouchableOpacity
                      style={[styles.primaryBtn, { flex: 1 }]}
                      onPress={() => completeBooking.mutate({ id: ord.id, payload: { finalPaymentReceived: Number(ord.balanceDue) } })}
                    >
                      <Text style={styles.primaryBtnText}>Complete & Add Commission</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>
            ))}
          </View>
        ) : activeTab === 'TASKS' ? (
          <View style={{ gap: 12 }}>
            <View style={styles.rowBetween}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Nursery Dose Schedules ({data?.doses.length ?? 0})</Text>
              <TouchableOpacity style={styles.smallPillBtn} onPress={() => setShowDoseModal(true)}>
                <Text style={styles.smallPillBtnText}>+ Add Dose</Text>
              </TouchableOpacity>
            </View>
            {(data?.doses ?? []).map((dose) => (
              <View key={dose.id} style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cardTitle, { color: colors.text }]}>{dose.title} ({dose.category})</Text>
                  <Text style={{ fontSize: 11, color: colors.textMuted }}>
                    {dose.productName || 'Care'} {dose.dosePerLitre ? `· ${dose.dosePerLitre}` : ''} · {formatDateDDMMYYYY(dose.scheduledDate)}
                  </Text>
                </View>
                {dose.status !== 'DONE' ? (
                  <TouchableOpacity style={styles.smallPillBtn} onPress={() => updateDoseStatus.mutate({ id: dose.id, status: 'DONE' })}>
                    <Text style={styles.smallPillBtnText}>Mark Done</Text>
                  </TouchableOpacity>
                ) : (
                  <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#16a34a' }}>DONE</Text>
                )}
              </View>
            ))}

            <View style={[styles.rowBetween, { marginTop: 6 }]}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Labour Tasks ({data?.labourTasks.length ?? 0})</Text>
              <TouchableOpacity style={styles.smallPillBtn} onPress={() => setShowTaskModal(true)}>
                <Text style={styles.smallPillBtnText}>+ Assign Worker</Text>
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
              <Text style={[styles.modalTitle, { color: colors.text }]}>Start Batch {sowTarget?.bed ? `(${sowTarget.bed.bedCode})` : ''}</Text>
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
                    await startBatch.mutateAsync({
                      plotId: sowTarget.plot.id,
                      bedId: sowTarget.bed?.id,
                      ...sowForm,
                      plantedQty: Number(sowForm.plantedQty || 0),
                      seedCost: Number(sowForm.seedCost || 0),
                      seedSupplierPartyId: sowSupplier?.id,
                    });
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

      {/* Modal 8: New Booking (Self or On-Behalf King ID) */}
      <Modal visible={showBookingModal} transparent animationType="slide" onRequestClose={() => setShowBookingModal(false)}>
        <View style={styles.modalOverlay}>
          <ScrollView contentContainerStyle={styles.modalOverlay}>
            <View style={[styles.modalCard, { backgroundColor: colors.cardBg }]}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Book Plants (King ID / On-Behalf)</Text>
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
                <TextInput style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.cardBorder }]} placeholder="Rate/Plant (₹)" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={bookingForm.ratePerPlant} onChangeText={(v) => setBookingForm((f) => ({ ...f, ratePerPlant: v }))} />
              </View>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <TextInput style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.cardBorder }]} placeholder="Advance Paid (₹)" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={bookingForm.advancePaid} onChangeText={(v) => setBookingForm((f) => ({ ...f, advancePaid: v }))} />
                <TextInput style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.cardBorder }]} placeholder="Commission %" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={bookingForm.commissionRate} onChangeText={(v) => setBookingForm((f) => ({ ...f, commissionRate: v }))} />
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
                      buyerPartyId: bookingBuyerParty?.id,
                      isOnBehalf: Boolean(bookingForm.buyerName && bookingForm.buyerName !== user?.name),
                    });
                    setShowBookingModal(false);
                    setReceiptOrder(created);
                  }}
                >
                  <Text style={styles.primaryBtnText}>Confirm Booking</Text>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Modal 9: Booking Confirmation Receipt (Price, Payment, Commission Breakdown) */}
      <Modal visible={Boolean(receiptOrder)} transparent animationType="fade" onRequestClose={() => setReceiptOrder(null)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.cardBg }]}>
            <Text style={[styles.modalTitle, { color: '#16a34a' }]}>Booking Confirmation Receipt</Text>
            {receiptOrder ? (
              <View style={{ gap: 6, marginVertical: 8 }}>
                <Text style={{ color: colors.text, fontFamily: FONT.bold }}>Booking ID: #{receiptOrder.bookingCode}</Text>
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>Buyer: {receiptOrder.buyerName} {receiptOrder.buyerKingId ? `(${receiptOrder.buyerKingId})` : ''}</Text>
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>Booked By: {receiptOrder.bookedByName} {receiptOrder.bookedByKingId ? `(${receiptOrder.bookedByKingId})` : ''}</Text>
                <View style={{ height: 1, backgroundColor: colors.cardBorder, marginVertical: 4 }} />
                <Text style={{ color: colors.text, fontSize: 12.5 }}>Plant: {receiptOrder.plantName} × {receiptOrder.qty} @ {formatInr(Number(receiptOrder.ratePerPlant))}</Text>
                <Text style={{ color: colors.text, fontFamily: FONT.bold }}>Total Price: {formatInr(Number(receiptOrder.totalAmount))}</Text>
                <Text style={{ color: '#16a34a', fontFamily: FONT.bold }}>Advance Paid ({receiptOrder.paymentMode}): {formatInr(Number(receiptOrder.advancePaid))}</Text>
                <Text style={{ color: '#dc2626', fontFamily: FONT.bold }}>Balance Due: {formatInr(Number(receiptOrder.balanceDue))}</Text>
                {Number(receiptOrder.commissionAmount) > 0 ? (
                  <Text style={{ color: '#7c3aed', fontSize: 12, fontFamily: FONT.bold }}>
                    Booking Commission: {formatInr(Number(receiptOrder.commissionAmount))} ({receiptOrder.commissionAddedToOutstanding ? 'Added to Outstanding' : 'Pending Completion'})
                  </Text>
                ) : null}
              </View>
            ) : null}
            <TouchableOpacity style={styles.primaryBtn} onPress={() => setReceiptOrder(null)}>
              <Text style={styles.primaryBtnText}>Close Receipt</Text>
            </TouchableOpacity>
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
              {(tradeModalFlow === 'STOCK_PURCHASE' || tradeModalFlow === 'DIRECT_TRADE') && (
                <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} placeholder="Buy Rate per unit (₹)" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={tradeForm.buyRate} onChangeText={(v) => setTradeForm((f) => ({ ...f, buyRate: v }))} />
              )}
              {tradeModalFlow !== 'STOCK_PURCHASE' && (
                <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} placeholder="Sell Rate per unit (₹)" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={tradeForm.sellRate} onChangeText={(v) => setTradeForm((f) => ({ ...f, sellRate: v }))} />
              )}
              {tradeModalFlow === 'COMMISSION_HISSA' && (
                <TextInput style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]} placeholder="Hissa / Commission %" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={tradeForm.commissionRate} onChangeText={(v) => setTradeForm((f) => ({ ...f, commissionRate: v }))} />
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
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scrollContent: { padding: SPACING.md, paddingBottom: 110, gap: 12, maxWidth: 1100, width: '100%', alignSelf: 'center' },
  heroCard: { borderRadius: RADIUS.lg, padding: 14, gap: 10 },
  heroHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  heroTitle: { fontSize: 16, fontFamily: FONT.extraBold, color: '#ffffff' },
  heroSub: { fontSize: 11.5, fontFamily: FONT.medium, color: '#d1fae5', marginTop: 2 },
  heroAddBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#ffffff', paddingHorizontal: 10, paddingVertical: 7, borderRadius: RADIUS.pill },
  heroAddBtnText: { fontSize: 11.5, fontFamily: FONT.extraBold, color: '#065f46' },
  kpiRow: { flexDirection: 'row', gap: 8 },
  kpiBox: { flex: 1, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: RADIUS.md, padding: 8 },
  kpiLabel: { fontSize: 10, fontFamily: FONT.bold, color: '#d1fae5' },
  kpiVal: { fontSize: 15, fontFamily: FONT.extraBold, color: '#ffffff', marginTop: 2 },
  kpiTiny: { fontSize: 9.5, fontFamily: FONT.medium, color: '#a7f3d0', marginTop: 1 },
  tabRow: { gap: 8, paddingVertical: 2 },
  tabChip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADIUS.pill, borderWidth: 1 },
  tabText: { fontSize: 12, fontFamily: FONT.bold },
  card: { borderRadius: RADIUS.md, borderWidth: 1, padding: 12 },
  cardTitle: { fontSize: 14, fontFamily: FONT.extraBold },
  sectionTitle: { fontSize: 14.5, fontFamily: FONT.extraBold },
  subHeading: { fontSize: 12, fontFamily: FONT.extraBold, marginBottom: 4, marginTop: 4 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  bedGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  bedTile: { width: '48%', minWidth: 135, borderRadius: RADIUS.md, borderWidth: 1.5, padding: 10 },
  smallPillBtn: { backgroundColor: '#16a34a', paddingHorizontal: 10, paddingVertical: 6, borderRadius: RADIUS.pill },
  smallPillBtnText: { fontSize: 11, fontFamily: FONT.bold, color: '#ffffff' },
  primaryBtn: { backgroundColor: '#16a34a', paddingVertical: 10, paddingHorizontal: 12, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center' },
  primaryBtnText: { fontSize: 12, fontFamily: FONT.bold, color: '#ffffff' },
  secondaryBtn: { borderWidth: 1, paddingVertical: 9, paddingHorizontal: 10, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 16 },
  modalCard: { borderRadius: RADIUS.lg, padding: 16, width: '100%', maxWidth: 460, alignSelf: 'center' },
  modalTitle: { fontSize: 16, fontFamily: FONT.extraBold, marginBottom: 10 },
  input: { borderWidth: 1, borderRadius: RADIUS.md, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13, marginBottom: 8 },
});
