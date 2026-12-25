import React, { useState, useMemo, useRef, useEffect } from 'react';
import ViewShot, { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import * as Print from 'expo-print';
import { DatePickerField } from '@/src/components/DatePickerField';
import {
  A4_ASPECT_RATIO,
  A4_JPG_MAX_ROWS,
  downloadFileToDevice,
  formatMoreEntriesIndicator,
  shareFileToApps,
} from '@/src/utils/shareOrDownload';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Linking,
  Modal,
  Platform,
  ScrollView,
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
import {
  useLabourWorkers,
  useCreateLabourWorker,
  useUpdateLabourWorker,
  useDeleteLabourWorker,
  useCreateWorkEntry,
  useUpdateWorkEntry,
  useDeleteWorkEntry,
  useLabourWorkEntries,
  useCreateLabourPayment,
  useUpdateLabourPayment,
  useDeleteLabourPayment,
  useLabourPayments,
  useLabourWorkerStatement,
  useSearchWorkersByMobile,
  useFarmerWorkerTasks,
  useCreateLabourTask,
  useUpdateLabourTaskStatus,
} from '@/src/hooks/useLabour';
import { LabourWorker, LabourWorkEntry, LabourPayment, PaymentMode } from '@/src/types/api';
import { formatInr } from '@/src/utils/formatInr';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { Avatar } from '@/src/components/Avatar';
import { useMyCrops } from '@/src/hooks/useCrops';
import { BrandLogo } from '@/src/components/BrandLogo';
import { DropdownPickerModal } from '@/src/components/DropdownPickerModal';
import { useAuth } from '@/src/store/auth-context';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { useLanguage } from '@/src/store/language-context';

const tap = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export function LabourManagementSection({
  onOpenPaymentVoucher,
  autoOpenBulkSheet,
  onBulkSheetOpened,
}: {
  onOpenPaymentVoucher?: (type: 'RECEIPT_IN' | 'PAYMENT_OUT', party?: any) => void;
  autoOpenBulkSheet?: boolean;
  onBulkSheetOpened?: () => void;
} = {}) {
  const { colors, isDark } = useExecutiveTheme();
  const { t } = useLanguage();
  const styles = useMemo(() => getStyles(colors, isDark), [colors, isDark]);
  const [subTab, setSubTab] = useState<'WORKERS' | 'WORK_ENTRIES' | 'PAYMENTS'>('WORKERS');
  const { user } = useAuth();
  const isSupervisor = user?.role === 'SUPERVISOR' || (Array.isArray(user?.roles) && user.roles.includes('SUPERVISOR' as any));
  const supervisorConfig = (user?.supervisorFeaturesConfig as any) || {};
  const canAddLabour = !isSupervisor || !user?.employerFarmerId || Boolean(supervisorConfig.labour?.entry);

  // Queries
  const { data: workers = [], isLoading: isLoadingWorkers } = useLabourWorkers();
  const { data: workEntries = [], isLoading: isLoadingWork } = useLabourWorkEntries();
  const { data: payments = [], isLoading: isLoadingPayments } = useLabourPayments();

  // Mutations
  const createWorker = useCreateLabourWorker();
  const updateWorker = useUpdateLabourWorker();
  const deleteWorker = useDeleteLabourWorker();
  const createWorkEntry = useCreateWorkEntry();
  const updateWorkEntry = useUpdateWorkEntry();
  const createPayment = useCreateLabourPayment();
  const updatePayment = useUpdateLabourPayment();

  // Modal States
  const [showAddWorkerModal, setShowAddWorkerModal] = useState(false);
  const [editingWorker, setEditingWorker] = useState<LabourWorker | null>(null);
  const [editingWorkEntry, setEditingWorkEntry] = useState<LabourWorkEntry | null>(null);
  const [editingPaymentEntry, setEditingPaymentEntry] = useState<LabourPayment | null>(null);

  const [showAddWorkModal, setShowAddWorkModal] = useState(false);
  const [showAddPaymentModal, setShowAddPaymentModal] = useState(false);
  const [selectedStatementWorkerId, setSelectedStatementWorkerId] = useState<string | null>(null);
  const [taskModalWorker, setTaskModalWorker] = useState<LabourWorker | null>(null);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskNotes, setTaskNotes] = useState('');
  const [taskDueDate, setTaskDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [taskCropCycleId, setTaskCropCycleId] = useState<string | null>(null);
  const { data: farmerWorkerTasks = [] } = useFarmerWorkerTasks(taskModalWorker?.id, !!taskModalWorker);
  const createFarmerTask = useCreateLabourTask();
  const updateFarmerTaskStatus = useUpdateLabourTaskStatus();

  // Form States - Worker
  const [workerName, setWorkerName] = useState('');
  const [workerMobile, setWorkerMobile] = useState('');
  const [workerRelation, setWorkerRelation] = useState('Head / Self');
  const [workerAddress, setWorkerAddress] = useState('');
  const [workerDefaultRate, setWorkerDefaultRate] = useState('');
  const [workerDefaultUnit, setWorkerDefaultUnit] = useState('Days');
  const [workerNotes, setWorkerNotes] = useState('');
  const [workerOpeningBalance, setWorkerOpeningBalance] = useState('');
  const [workerOpeningBalanceType, setWorkerOpeningBalanceType] = useState<'PAYABLE' | 'RECEIVABLE'>('PAYABLE');
  const [workerError, setWorkerError] = useState<string | null>(null);
  const [isAddUnitDropdownOpen, setIsAddUnitDropdownOpen] = useState(false);

  // Auto-search worker profiles by 10-digit mobile number
  const { data: searchMobileResult, isLoading: isSearchingMobile } = useSearchWorkersByMobile(workerMobile);

  const hasWorkerOnMobile = React.useMemo(() => {
    const clean10 = (workerMobile || '').replace(/\D/g, '').slice(-10);
    if (clean10.length !== 10) return false;
    const localMatch = (workers || []).some(
      (w) => (w.mobile || '').replace(/\D/g, '').slice(-10) === clean10,
    );
    const remoteMatch = (searchMobileResult?.profiles?.length ?? 0) > 0;
    return localMatch || remoteMatch;
  }, [workerMobile, workers, searchMobileResult]);

  React.useEffect(() => {
    if (editingWorker) return;
    if (hasWorkerOnMobile && workerRelation === 'Head / Self') {
      setWorkerRelation('Other');
    } else if (!hasWorkerOnMobile && workerRelation !== 'Head / Self') {
      setWorkerRelation('Head / Self');
    }
  }, [hasWorkerOnMobile, editingWorker, workerRelation]);

  // Form States - Work Entry
  const { data: myCrops = [] } = useMyCrops();
  const [selectedWorkerForWork, setSelectedWorkerForWork] = useState<LabourWorker | null>(null);
  const [workCropId, setWorkCropId] = useState<string | undefined>(undefined);
  const [workDate, setWorkDate] = useState(todayIso());
  const [workType, setWorkType] = useState('Planting');
  const [workUnit, setWorkUnit] = useState('Days');
  const [workQty, setWorkQty] = useState('1');
  const [workRate, setWorkRate] = useState('');
  const [workNotes, setWorkNotes] = useState('');
  const [workError, setWorkError] = useState<string | null>(null);

  const [isWorkerDropdownOpen, setIsWorkerDropdownOpen] = useState(false);
  const [workerSearchText, setWorkerSearchText] = useState('');
  const [isWorkTypeDropdownOpen, setIsWorkTypeDropdownOpen] = useState(false);
  const [isUnitDropdownOpen, setIsUnitDropdownOpen] = useState(false);
  const [workSelectedCropIds, setWorkSelectedCropIds] = useState<string[]>([]);

  // Daily Bulk Labour Sheet states
  const [showBulkSheetModal, setShowBulkSheetModal] = useState(false);
  const [bulkDate, setBulkDate] = useState(todayIso());
  const [bulkWorkType, setBulkWorkType] = useState('General Labour Work');
  const [bulkSelectedCropIds, setBulkSelectedCropIds] = useState<string[]>([]);
  const [bulkNotes, setBulkNotes] = useState('');
  const [bulkRows, setBulkRows] = useState<Record<string, { selected: boolean; unit: string; rate: string; qty: string }>>({});
  const [bulkSaving, setBulkSaving] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [isBulkWorkTypeOpen, setIsBulkWorkTypeOpen] = useState(false);
  const [bulkUnitPickerWorkerId, setBulkUnitPickerWorkerId] = useState<string | null>(null);
  const [bulkWorkerSearch, setBulkWorkerSearch] = useState('');

  const activeCrops = useMemo(() => {
    return (myCrops ?? []).filter((c) => c.status === 'ACTIVE' || c.status === 'HARVESTING' || c.status === 'PLANNED');
  }, [myCrops]);

  const filteredWorkersForSearch = useMemo(() => {
    if (!workerSearchText.trim()) return workers;
    const q = workerSearchText.toLowerCase();
    return workers.filter((w) => w.name.toLowerCase().includes(q) || (w.mobile && w.mobile.includes(q)));
  }, [workers, workerSearchText]);

  // Form States - Payment
  const [selectedWorkerForPayment, setSelectedWorkerForPayment] = useState<LabourWorker | null>(null);
  const [paymentDate, setPaymentDate] = useState(todayIso());
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('CASH');
  const [paymentNotes, setPaymentNotes] = useState('');
  const [paymentError, setPaymentError] = useState<string | null>(null);

  const [isPaymentWorkerDropdownOpen, setIsPaymentWorkerDropdownOpen] = useState(false);
  const [paymentWorkerSearchText, setPaymentWorkerSearchText] = useState('');

  const filteredWorkersForPaymentSearch = useMemo(() => {
    if (!paymentWorkerSearchText.trim()) return workers;
    const q = paymentWorkerSearchText.toLowerCase();
    return workers.filter((w) => w.name.toLowerCase().includes(q) || (w.mobile && w.mobile.includes(q)));
  }, [workers, paymentWorkerSearchText]);

  // Summary Metrics
  const totalWorkersCount = workers.length;
  const totalEarnedOverall = useMemo(
    () => workers.reduce((acc, w) => acc + (w.totalEarned || 0), 0),
    [workers]
  );
  const totalPaidOverall = useMemo(
    () => workers.reduce((acc, w) => acc + (w.totalPaid || 0), 0),
    [workers]
  );
  const totalPendingBalanceOverall = useMemo(
    () => workers.reduce((acc, w) => acc + (w.pendingBalance || 0), 0),
    [workers]
  );

  // Reset Worker Form
  const resetWorkerForm = () => {
    setWorkerName('');
    setWorkerMobile('');
    setWorkerRelation('Head / Self');
    setWorkerAddress('');
    setWorkerDefaultRate('');
    setWorkerDefaultUnit('Days');
    setWorkerNotes('');
    setWorkerError(null);
    setEditingWorker(null);
  };

  const handleOpenAddWorker = () => {
    tap();
    resetWorkerForm();
    setShowAddWorkerModal(true);
  };

  const handleOpenEditWorker = (w: LabourWorker) => {
    tap();
    setEditingWorker(w);
    setWorkerName(w.name);
    setWorkerMobile(w.mobile || '');
    setWorkerRelation(w.relation || 'Head / Self');
    setWorkerAddress(w.address || '');
    setWorkerDefaultRate(w.defaultRate ? String(w.defaultRate) : '');
    setWorkerDefaultUnit(w.defaultUnit || 'Days');
    setWorkerNotes(w.notes || '');
    setWorkerError(null);
    setShowAddWorkerModal(true);
  };

  const handleSaveWorker = async () => {
    setWorkerError(null);
    if (!workerName.trim()) {
      setWorkerError('Worker Name is required.');
      return;
    }

    try {
      if (editingWorker) {
        await updateWorker.mutateAsync({
          id: editingWorker.id,
          payload: {
            name: workerName.trim(),
            relation: workerRelation,
            mobile: workerMobile.trim() || undefined,
            address: workerAddress.trim() || undefined,
            defaultRate: workerDefaultRate ? Number(workerDefaultRate) : undefined,
            defaultUnit: workerDefaultUnit.trim() || 'Days',
            notes: workerNotes.trim() || undefined,
          },
        });
      } else {
        await createWorker.mutateAsync({
          name: workerName.trim(),
          relation: workerRelation,
          mobile: workerMobile.trim() || undefined,
          address: workerAddress.trim() || undefined,
          defaultRate: workerDefaultRate ? Number(workerDefaultRate) : undefined,
          defaultUnit: workerDefaultUnit.trim() || 'Days',
          notes: workerNotes.trim() || undefined,
          ...(Number(workerOpeningBalance) > 0
            ? { openingBalance: Number(workerOpeningBalance), openingBalanceType: workerOpeningBalanceType }
            : {}),
        });
      }
      setWorkerOpeningBalance('');
      setWorkerOpeningBalanceType('PAYABLE');
      setShowAddWorkerModal(false);
      resetWorkerForm();
    } catch (err: any) {
      setWorkerError(err?.response?.data?.message || 'Could not save worker details.');
    }
  };

  const handleDeleteWorker = (w: LabourWorker) => {
    tap();
    const confirmMessage = `Are you sure you want to delete worker "${w.name}"? All associated work entries and payments will also be removed.`;
    if (Platform.OS === 'web') {
      if (confirm(`🗑️ Delete Worker?\n\n${confirmMessage}`)) {
        deleteWorker.mutate(w.id);
      }
    } else {
      Alert.alert('Delete Worker 🗑️', confirmMessage, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => deleteWorker.mutate(w.id) },
      ]);
    }
  };

  // Open Work Entry Modal
  const handleOpenBulkSheet = () => {
    tap();
    const initialRows: Record<string, { selected: boolean; unit: string; rate: string; qty: string }> = {};
    workers.forEach((w) => {
      initialRows[w.id] = {
        selected: false,
        unit: w.defaultUnit || 'Days',
        rate: w.defaultRate ? String(w.defaultRate) : '',
        qty: '1',
      };
    });
    setBulkDate(todayIso());
    setBulkWorkType('General Labour Work');
    setBulkSelectedCropIds([]);
    setBulkNotes('');
    setBulkRows(initialRows);
    setBulkWorkerSearch('');
    setBulkError(null);
    setShowBulkSheetModal(true);
  };

  const filteredBulkWorkers = useMemo(() => {
    const q = bulkWorkerSearch.trim().toLowerCase();
    if (!q) return workers;
    return workers.filter((w) => w.name.toLowerCase().includes(q) || (w.mobile && w.mobile.includes(q)));
  }, [workers, bulkWorkerSearch]);

  const handleToggleAllBulkWorkers = (selectAll: boolean) => {
    tap();
    setBulkRows((prev) => {
      const next = { ...prev };
      filteredBulkWorkers.forEach((w) => {
        const current = next[w.id] || {
          selected: false,
          unit: w.defaultUnit || 'Days',
          rate: w.defaultRate ? String(w.defaultRate) : '',
          qty: '1',
        };
        next[w.id] = { ...current, selected: selectAll };
      });
      return next;
    });
  };

  useEffect(() => {
    if (autoOpenBulkSheet && !isLoadingWorkers) {
      handleOpenBulkSheet();
      onBulkSheetOpened?.();
    }
  }, [autoOpenBulkSheet, isLoadingWorkers]);

  const toggleBulkCropId = (id: string) => {
    tap();
    setBulkSelectedCropIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSingleWorkCropId = (id: string) => {
    tap();
    setWorkSelectedCropIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const updateBulkRow = (
    workerId: string,
    patch: Partial<{ selected: boolean; unit: string; rate: string; qty: string }>
  ) => {
    setBulkRows((prev) => {
      const w = workers.find((item) => item.id === workerId);
      const current = prev[workerId] || {
        selected: false,
        unit: w?.defaultUnit || 'Days',
        rate: w?.defaultRate ? String(w.defaultRate) : '',
        qty: '1',
      };
      return { ...prev, [workerId]: { ...current, ...patch } };
    });
  };

  const bulkSelectedSummary = useMemo(() => {
    let count = 0;
    let totalAmount = 0;
    workers.forEach((w) => {
      const row = bulkRows[w.id];
      if (row?.selected) {
        count += 1;
        const q = Number(row.qty) || 0;
        const r = Number(row.rate) || 0;
        totalAmount += q * r;
      }
    });
    return { count, totalAmount };
  }, [workers, bulkRows]);

  const handleSaveBulkSheet = async () => {
    setBulkError(null);
    const selectedWorkers = workers.filter((w) => bulkRows[w.id]?.selected);
    if (selectedWorkers.length === 0) {
      setBulkError('Select at least 1 worker to save.');
      return;
    }
    const isBulkLeave = String(bulkWorkType || '').toLowerCase().includes('leave');
    for (const w of selectedWorkers) {
      const row = bulkRows[w.id];
      const q = Number(row?.qty);
      const r = Number(row?.rate);
      if (!isBulkLeave && (!q || q <= 0 || Number.isNaN(r) || r < 0)) {
        setBulkError(`Enter valid quantity and rate for ${w.name}.`);
        return;
      }
    }

    setBulkSaving(true);
    try {
      const plotCount = isBulkLeave ? 0 : bulkSelectedCropIds.length;
      const baseNote = bulkNotes.trim();
      for (const w of selectedWorkers) {
        const row = bulkRows[w.id];
        const qtyNum = isBulkLeave ? (Number(row.qty) > 0 ? Number(row.qty) : 1) : Number(row.qty);
        const rateNum = isBulkLeave ? 0 : Number(row.rate);
        const unitVal = row.unit || 'Days';

        // Keep 1 single work entry with full day/quantity; backend splits expense plot-wise
        const plotNote = plotCount > 1
          ? (baseNote ? `${baseNote} (${plotCount} plots)` : `${plotCount} plots`)
          : baseNote;

        await createWorkEntry.mutateAsync({
          workerId: w.id,
          workDate: bulkDate,
          workType: bulkWorkType,
          unit: unitVal,
          quantity: qtyNum,
          rate: rateNum,
          cropCycleId: plotCount >= 1 ? bulkSelectedCropIds[0] : undefined,
          cropCycleIds: plotCount > 1 ? bulkSelectedCropIds : undefined,
          notes: plotNote || undefined,
        });
      }
      setShowBulkSheetModal(false);
    } catch (err: any) {
      setBulkError(err?.response?.data?.message || 'Could not save bulk entries.');
    } finally {
      setBulkSaving(false);
    }
  };

  const handleOpenAddWork = (worker?: LabourWorker) => {
    tap();
    const target = worker || (workers.length > 0 ? workers[0] : null);
    setEditingWorkEntry(null);
    setSelectedWorkerForWork(target);
    setWorkCropId(undefined);
    setWorkSelectedCropIds([]);
    setWorkDate(todayIso());
    setWorkType('Planting');
    setWorkUnit(target?.defaultUnit || 'Days');
    setWorkQty('1');
    setWorkRate(target?.defaultRate ? String(target.defaultRate) : '');
    setWorkNotes('');
    setWorkError(null);
    setShowAddWorkModal(true);
  };

  const handleOpenEditWork = (entry: LabourWorkEntry) => {
    tap();
    const matchedWorker = workers.find((w) => w.id === entry.workerId) || (entry.worker as any) || null;
    setEditingWorkEntry(entry);
    setSelectedWorkerForWork(matchedWorker);
    setWorkCropId(entry.cropCycleId || undefined);
    setWorkDate(entry.workDate ? new Date(entry.workDate).toISOString().slice(0, 10) : todayIso());
    setWorkType(entry.workType || 'Planting');
    setWorkUnit(entry.unit || 'Days');
    setWorkQty(String(entry.quantity ?? 1));
    setWorkRate(String(entry.rate ?? 0));
    setWorkNotes(entry.notes || '');
    setWorkError(null);
    setShowAddWorkModal(true);
  };

  const handleSaveWorkEntry = async () => {
    setWorkError(null);
    if (!selectedWorkerForWork && !editingWorkEntry) {
      setWorkError('Select a worker.');
      return;
    }
    const isLeaveSelected = String(workType || '').toLowerCase().includes('leave');
    const qtyNum = isLeaveSelected ? (Number(workQty) > 0 ? Number(workQty) : 1) : Number(workQty);
    const rateNum = isLeaveSelected ? 0 : Number(workRate);
    if (!isLeaveSelected && (!qtyNum || qtyNum <= 0 || Number.isNaN(rateNum) || rateNum < 0)) {
      setWorkError('Enter valid quantity and rate.');
      return;
    }

    try {
      if (editingWorkEntry) {
        await updateWorkEntry.mutateAsync({
          id: editingWorkEntry.id,
          payload: {
            workDate,
            workType,
            unit: workUnit,
            quantity: qtyNum,
            rate: rateNum,
            cropCycleId: isLeaveSelected ? undefined : (workCropId ?? undefined),
            notes: workNotes.trim() || undefined,
          },
        });
      } else if (selectedWorkerForWork) {
        const plotCount = isLeaveSelected ? 0 : workSelectedCropIds.length;
        const baseNote = workNotes.trim();
        const plotNote = plotCount > 1
          ? (baseNote ? `${baseNote} (${plotCount} plots)` : `${plotCount} plots`)
          : baseNote;

        // Keep 1 single work entry with full day/quantity; backend splits expense plot-wise
        await createWorkEntry.mutateAsync({
          workerId: selectedWorkerForWork.id,
          workDate,
          workType,
          unit: workUnit,
          quantity: qtyNum,
          rate: rateNum,
          cropCycleId: isLeaveSelected ? undefined : (plotCount >= 1 ? workSelectedCropIds[0] : workCropId),
          cropCycleIds: !isLeaveSelected && plotCount > 1 ? workSelectedCropIds : undefined,
          notes: plotNote || undefined,
        });
      }
      setEditingWorkEntry(null);
      setShowAddWorkModal(false);
    } catch (err: any) {
      setWorkError(err?.response?.data?.message || 'Could not save work entry.');
    }
  };

  // Open Payment Modal (unified PaymentVoucherModal when provided)
  const handleOpenAddPayment = (worker?: LabourWorker) => {
    tap();
    const target = worker || (workers.length > 0 ? workers[0] : null);
    if (onOpenPaymentVoucher) {
      const workerAsParty = target
        ? {
            id: target.id,
            ownerId: '',
            name: target.name.startsWith('👷') ? target.name : `👷 ${target.name}`,
            mobile: target.mobile ?? undefined,
            address: target.address ?? 'Labour Worker',
            balance: -Number(target.pendingBalance || 0),
            createdAt: new Date().toISOString(),
            __type: 'LABOUR',
            isWorker: true,
          }
        : null;
      onOpenPaymentVoucher('PAYMENT_OUT', workerAsParty);
      return;
    }
    const targetPending = target?.pendingBalance ?? 0;
    setEditingPaymentEntry(null);
    setSelectedWorkerForPayment(target);
    setPaymentDate(todayIso());
    setPaymentAmount(targetPending > 0 ? String(targetPending) : '');
    setPaymentMode('CASH');
    setPaymentNotes('');
    setPaymentError(null);
    setShowAddPaymentModal(true);
  };

  const handleOpenEditPayment = (p: LabourPayment) => {
    tap();
    const matchedWorker = workers.find((w) => w.id === p.workerId) || (p.worker as any) || null;
    setEditingPaymentEntry(p);
    setSelectedWorkerForPayment(matchedWorker);
    setPaymentDate(p.paymentDate ? new Date(p.paymentDate).toISOString().slice(0, 10) : todayIso());
    setPaymentAmount(String(p.amount ?? ''));
    setPaymentMode((p.paymentMode as PaymentMode) || 'CASH');
    setPaymentNotes(p.notes || '');
    setPaymentError(null);
    setShowAddPaymentModal(true);
  };

  const handleSavePayment = async () => {
    setPaymentError(null);
    if (!selectedWorkerForPayment && !editingPaymentEntry) {
      setPaymentError('Select a worker.');
      return;
    }
    const amtNum = Number(paymentAmount);
    if (!amtNum || amtNum <= 0) {
      setPaymentError('Enter a valid payment amount (> ₹0).');
      return;
    }

    try {
      if (editingPaymentEntry) {
        await updatePayment.mutateAsync({
          id: editingPaymentEntry.id,
          payload: {
            paymentDate,
            amount: amtNum,
            paymentMode,
            notes: paymentNotes.trim() || undefined,
          },
        });
      } else if (selectedWorkerForPayment) {
        await createPayment.mutateAsync({
          workerId: selectedWorkerForPayment.id,
          paymentDate,
          amount: amtNum,
          paymentMode,
          notes: paymentNotes.trim() || undefined,
        });
      }
      setEditingPaymentEntry(null);
      setShowAddPaymentModal(false);
    } catch (err: any) {
      setPaymentError(err?.response?.data?.message || 'Could not save payment.');
    }
  };

  return (
    <View style={styles.container}>
      {/* 1. Premium Executive Labour Header Banner */}
      <LinearGradient
        colors={isDark ? ['#030f08', '#061d10', '#092d19'] : ['#f0fdf4', '#dcfce7', '#bbf7d0']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[
          styles.summaryCard,
          {
            borderRadius: 16,
            paddingHorizontal: 14,
            paddingVertical: 13,
            borderWidth: 1,
            borderColor: isDark ? 'rgba(16, 185, 129, 0.3)' : '#86efac',
            overflow: 'hidden',
          },
          premiumShadow(isDark ? '#10b981' : '#15803d', 'sm'),
        ]}
      >
        <View style={styles.summaryTopRow}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
            <View
              style={[
                styles.summaryIconBg,
                {
                  width: 40,
                  height: 40,
                  borderRadius: 12,
                  backgroundColor: isDark ? 'rgba(16, 185, 129, 0.2)' : '#15803d',
                  borderWidth: 1,
                  borderColor: isDark ? 'rgba(52, 211, 153, 0.4)' : '#166534',
                },
              ]}
            >
              <Ionicons name="people" size={20} color={isDark ? '#34d399' : '#ffffff'} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.summaryTitle, { fontSize: 16.5, fontFamily: FONT.extraBold, color: isDark ? '#ffffff' : '#0f172a' }]} numberOfLines={1}>
                👷 Labour
              </Text>
              <Text style={[styles.summarySubtitle, { color: isDark ? 'rgba(255,255,255,0.7)' : '#166534', fontFamily: FONT.semiBold }]} numberOfLines={1}>
                {totalWorkersCount} Worker{totalWorkersCount === 1 ? '' : 's'} Registered · Attendance, Wages & Ledger
              </Text>
            </View>
          </View>
          {canAddLabour && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <TouchableOpacity
                style={[styles.addWorkerTopBtn, { backgroundColor: colors.primary, paddingHorizontal: 11, paddingVertical: 8, borderRadius: 20 }]}
                activeOpacity={0.85}
                onPress={handleOpenBulkSheet}
              >
                <Ionicons name="clipboard-outline" size={15} color="#ffffff" />
                <Text style={styles.addWorkerTopBtnText}>Bulk Sheet</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.addWorkerTopBtn, { backgroundColor: isDark ? '#10b981' : '#15803d', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20 }]}
                activeOpacity={0.85}
                onPress={handleOpenAddWorker}
              >
                <Ionicons name="person-add" size={14} color="#ffffff" />
                <Text style={styles.addWorkerTopBtnText}>+ Add Worker</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </LinearGradient>

      {/* 2. Sub Tabs Bar */}
      <View style={[styles.subTabRow, isDark && { backgroundColor: 'rgba(0, 0, 0, 0.45)', borderWidth: 1, borderColor: colors.cardBorder }]}>
        <TouchableOpacity
          style={[styles.subTabChip, subTab === 'WORKERS' && styles.subTabChipActive]}
          activeOpacity={0.8}
          onPress={() => {
            tap();
            setSubTab('WORKERS');
          }}
        >
          <Ionicons
            name="people-outline"
            size={14}
            color={subTab === 'WORKERS' ? '#ffffff' : (isDark ? colors.textMuted : '#475569')}
          />
          <Text style={[styles.subTabText, isDark && { color: colors.textMuted }, subTab === 'WORKERS' && styles.subTabTextActive]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.82}>
            Worker ({workers.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.subTabChip, subTab === 'WORK_ENTRIES' && styles.subTabChipActive]}
          activeOpacity={0.8}
          onPress={() => {
            tap();
            setSubTab('WORK_ENTRIES');
          }}
        >
          <Ionicons
            name="document-text-outline"
            size={14}
            color={subTab === 'WORK_ENTRIES' ? '#ffffff' : (isDark ? colors.textMuted : '#475569')}
          />
          <Text style={[styles.subTabText, isDark && { color: colors.textMuted }, subTab === 'WORK_ENTRIES' && styles.subTabTextActive]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.82}>
            Daily Work ({workEntries.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.subTabChip, subTab === 'PAYMENTS' && styles.subTabChipActive]}
          activeOpacity={0.8}
          onPress={() => {
            tap();
            setSubTab('PAYMENTS');
          }}
        >
          <Ionicons
            name="wallet-outline"
            size={14}
            color={subTab === 'PAYMENTS' ? '#ffffff' : (isDark ? colors.textMuted : '#475569')}
          />
          <Text style={[styles.subTabText, isDark && { color: colors.textMuted }, subTab === 'PAYMENTS' && styles.subTabTextActive]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.82}>
            Payments ({payments.length})
          </Text>
        </TouchableOpacity>
      </View>

      {/* 4. Tab Content */}
      {subTab === 'WORKERS' ? (
        isLoadingWorkers ? (
          <ActivityIndicator color="#16a34a" size="large" style={{ marginVertical: 30 }} />
        ) : workers.length === 0 ? (
          <View style={[styles.emptyCard, isDark && { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
            <Ionicons name="people-outline" size={42} color={isDark ? '#334155' : '#cbd5e1'} />
            <Text style={[styles.emptyTitle, isDark && { color: colors.text }]}>No Workers Added Yet</Text>
            <Text style={[styles.emptySub, isDark && { color: colors.textMuted }]}>
              Add daily wage workers, tractor drivers, or harvest laborers to manage work and payments.
            </Text>
            <TouchableOpacity style={styles.emptyBtn} activeOpacity={0.8} onPress={handleOpenAddWorker}>
              <Ionicons name="add" size={16} color="#ffffff" />
              <Text style={styles.emptyBtnText}>Add First Worker</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {workers.map((w) => {
              const pending = w.pendingBalance ?? 0;
              return (
                <View key={w.id} style={[styles.workerCard, isDark && { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }, premiumShadow('#0f172a', 'sm')]}>
                  {/* Top Row: Worker Avatar, Name & Inline Metrics (Earned, Paid, Balance) */}
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, flexWrap: 'wrap' }}>
                      <Avatar uri={w.photoUrl} size={36} />
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <Text style={[styles.workerName, isDark && { color: colors.text }]}>{w.name}</Text>
                          <TouchableOpacity
                            style={{ padding: 2 }}
                            activeOpacity={0.7}
                            onPress={() => handleOpenEditWorker(w)}
                            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                          >
                            <Ionicons name="create-outline" size={14} color="#16a34a" />
                          </TouchableOpacity>

                          {/* Inline Metrics Directly Next To Worker Name */}
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: isDark ? '#0b1329' : '#f8fafc', paddingHorizontal: 7, paddingVertical: 2, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: isDark ? colors.cardBorder : '#e2e8f0' }}>
                            <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#475569' }}>
                              Earned: <Text style={{ fontFamily: FONT.bold, color: '#c2410c' }}>{formatInr(w.totalEarned ?? 0)}</Text>
                            </Text>
                            <Text style={{ fontSize: 10.5, color: isDark ? colors.cardBorder : '#cbd5e1' }}>·</Text>
                            <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#475569' }}>
                              Paid: <Text style={{ fontFamily: FONT.bold, color: '#16a34a' }}>{formatInr(w.totalPaid ?? 0)}</Text>
                            </Text>
                            <Text style={{ fontSize: 10.5, color: isDark ? colors.cardBorder : '#cbd5e1' }}>·</Text>
                            <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#475569' }}>
                              Bal: <Text style={{ fontFamily: FONT.extraBold, color: pending > 0 ? '#dc2626' : '#16a34a' }}>{formatInr(pending)}</Text>
                            </Text>
                          </View>
                        </View>

                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 }}>
                          {w.mobile ? <Text style={[styles.workerMeta, isDark && { color: colors.textMuted }]}>📱 {w.mobile}</Text> : null}
                          {w.defaultRate ? (
                            <Text style={[styles.workerMeta, isDark && { color: colors.textMuted }]}>
                              🏷️ ₹{w.defaultRate}/{w.defaultUnit || 'Day'}
                            </Text>
                          ) : null}
                        </View>
                      </View>
                    </View>
                  </View>

                  {/* Card Actions: + Work | + Pay | Statement */}
                  <View style={[styles.workerActionRow, isDark && { borderTopColor: colors.cardBorder }]}>
                    {canAddLabour && (
                      <TouchableOpacity
                        style={[styles.workerActionBtn, isDark && { borderRightColor: colors.cardBorder }]}
                        activeOpacity={0.8}
                        onPress={() => handleOpenAddWork(w)}
                      >
                        <Ionicons name="hammer-outline" size={14} color="#ea580c" />
                        <Text style={[styles.workerActionText, { color: '#ea580c' }]}>+ Work</Text>
                      </TouchableOpacity>
                    )}

                    {canAddLabour && (
                      <TouchableOpacity
                        style={[styles.workerActionBtn, isDark && { borderRightColor: colors.cardBorder }]}
                        activeOpacity={0.8}
                        onPress={() => handleOpenAddPayment(w)}
                      >
                        <Ionicons name="cash-outline" size={14} color="#16a34a" />
                        <Text style={[styles.workerActionText, { color: '#16a34a' }]}>+ Pay</Text>
                      </TouchableOpacity>
                    )}

                    {canAddLabour && (
                      <TouchableOpacity
                        style={[styles.workerActionBtn, isDark && { borderRightColor: colors.cardBorder }]}
                        activeOpacity={0.8}
                        onPress={() => {
                          setTaskModalWorker(w);
                          setTaskTitle('');
                          setTaskNotes('');
                          setTaskDueDate(new Date().toISOString().slice(0, 10));
                        }}
                      >
                        <Ionicons name="checkbox-outline" size={14} color="#7c3aed" />
                        <Text style={[styles.workerActionText, { color: '#7c3aed' }]}>+ Task</Text>
                      </TouchableOpacity>
                    )}

                    <TouchableOpacity
                      style={[styles.workerActionBtn, { borderRightWidth: 0, flex: canAddLabour ? 1 : 2 }]}
                      activeOpacity={0.8}
                      onPress={() => setSelectedStatementWorkerId(w.id)}
                    >
                      <Ionicons name="document-text-outline" size={14} color="#0284c7" />
                      <Text style={[styles.workerActionText, { color: '#0284c7', fontFamily: FONT.bold }]}>Statement</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>
        )
      ) : subTab === 'WORK_ENTRIES' ? (
        isLoadingWork ? (
          <ActivityIndicator color="#16a34a" size="large" style={{ marginVertical: 30 }} />
        ) : workEntries.length === 0 ? (
          <View style={[styles.emptyCard, isDark && { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
            <Ionicons name="document-text-outline" size={42} color={isDark ? '#334155' : '#cbd5e1'} />
            <Text style={[styles.emptyTitle, isDark && { color: colors.text }]}>No Work Entries Logged</Text>
            <Text style={[styles.emptySub, isDark && { color: colors.textMuted }]}>Log daily work for your labor workers here.</Text>
            <TouchableOpacity style={styles.emptyBtn} activeOpacity={0.8} onPress={() => handleOpenAddWork()}>
              <Ionicons name="add" size={16} color="#ffffff" />
              <Text style={styles.emptyBtnText}>Log Work Entry</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {workEntries.map((entry) => (
              <View key={entry.id} style={[styles.itemCard, isDark && { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }, premiumShadow('#0f172a', 'sm')]}>
                <View style={styles.itemCardHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name="hammer-outline" size={15} color="#ea580c" />
                    <Text style={[styles.itemWorkerName, isDark && { color: colors.text }]}>{entry.worker?.name || 'Labour Worker'}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={[styles.itemDate, isDark && { color: colors.textMuted }]}>
                      {new Date(entry.workDate).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </Text>
                    {canAddLabour ? (
                      <TouchableOpacity
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: isDark ? 'rgba(2, 132, 199, 0.18)' : '#f0f9ff', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6, borderWidth: 1, borderColor: isDark ? 'rgba(2, 132, 199, 0.35)' : '#bae6fd' }}
                        activeOpacity={0.8}
                        onPress={() => handleOpenEditWork(entry)}
                      >
                        <Ionicons name="pencil" size={11} color="#0284c7" />
                        <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#0284c7' }}>Edit</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>

                <View style={styles.itemCardBody}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemType}>{entry.workType}</Text>
                    <Text style={[styles.itemQtyRate, isDark && { color: colors.textMuted }]}>
                      {entry.quantity} {entry.unit} @ ₹{entry.rate}/{entry.unit}
                    </Text>
                  </View>
                  <Text style={styles.itemAmount}>+{formatInr(Number(entry.totalAmount))}</Text>
                </View>
                {entry.notes ? <Text style={[styles.itemNotes, isDark && { color: colors.textMuted }]}>📝 {entry.notes}</Text> : null}
              </View>
            ))}
          </View>
        )
      ) : isLoadingPayments ? (
        <ActivityIndicator color="#16a34a" size="large" style={{ marginVertical: 30 }} />
      ) : payments.length === 0 ? (
        <View style={[styles.emptyCard, isDark && { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
          <Ionicons name="wallet-outline" size={42} color={isDark ? '#334155' : '#cbd5e1'} />
          <Text style={[styles.emptyTitle, isDark && { color: colors.text }]}>No Labour Payments Recorded</Text>
          <Text style={[styles.emptySub, isDark && { color: colors.textMuted }]}>Record payments given to workers here.</Text>
          <TouchableOpacity style={styles.emptyBtn} activeOpacity={0.8} onPress={() => handleOpenAddPayment()}>
            <Ionicons name="add" size={16} color="#ffffff" />
            <Text style={styles.emptyBtnText}>Record Payment</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {payments.map((p) => (
            <View key={p.id} style={[styles.itemCard, isDark && { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }, premiumShadow('#0f172a', 'sm')]}>
              <View style={styles.itemCardHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="checkmark-circle-outline" size={15} color="#16a34a" />
                  <Text style={[styles.itemWorkerName, isDark && { color: colors.text }]}>{p.worker?.name || 'Labour Worker'}</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={[styles.itemDate, isDark && { color: colors.textMuted }]}>
                    {new Date(p.paymentDate).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </Text>
                  {canAddLabour ? (
                    <TouchableOpacity
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: isDark ? 'rgba(2, 132, 199, 0.18)' : '#f0f9ff', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6, borderWidth: 1, borderColor: isDark ? 'rgba(2, 132, 199, 0.35)' : '#bae6fd' }}
                      activeOpacity={0.8}
                      onPress={() => handleOpenEditPayment(p)}
                    >
                      <Ionicons name="pencil" size={11} color="#0284c7" />
                      <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#0284c7' }}>Edit</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>

              <View style={styles.itemCardBody}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.itemType, { color: '#166534' }]}>
                    Payment Given ({p.paymentMode || 'CASH'})
                  </Text>
                </View>
                <Text style={[styles.itemAmount, { color: Number(p.amount) < 0 ? '#dc2626' : '#16a34a' }]}>
                  {Number(p.amount) < 0 ? `+${formatInr(Math.abs(Number(p.amount)))}` : `-${formatInr(Number(p.amount))}`}
                </Text>
              </View>
              {p.notes ? <Text style={styles.itemNotes}>📝 {p.notes}</Text> : null}
            </View>
          ))}
        </View>
      )}

      {/* 5. ADD / EDIT WORKER MODAL */}
      <Modal visible={showAddWorkerModal} transparent animationType="slide" onRequestClose={() => setShowAddWorkerModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingWorker ? 'Edit Worker Profile' : 'Add New Labour Worker'}
              </Text>
              <TouchableOpacity onPress={() => setShowAddWorkerModal(false)}>
                <Ionicons name="close" size={20} color="#64748b" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 460 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {/* FIELD 1: MOBILE NUMBER FIRST */}
              <Text style={styles.label}>Mobile Number (10 Digits) *</Text>
              <TextInput
                style={styles.input}
                placeholder="Enter 10-digit mobile number"
                placeholderTextColor="#94a3b8"
                keyboardType="phone-pad"
                maxLength={10}
                value={workerMobile}
                onChangeText={(text) => {
                  setWorkerMobile(text);
                }}
              />

              {/* AUTO SEARCH SPINNER / AUTO SUGGESTED REGISTERED PROFILES */}
              {isSearchingMobile ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginVertical: 6 }}>
                  <ActivityIndicator size="small" color="#16a34a" />
                  <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: '#16a34a' }}>
                    Searching registered workers & King ID...
                  </Text>
                </View>
              ) : searchMobileResult?.exists ? (
                <View style={{ backgroundColor: '#f0fdf4', padding: 8, borderRadius: RADIUS.md, borderWidth: 1, borderColor: '#bbf7d0', marginVertical: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 4 }}>
                    <Ionicons name="checkmark-circle" size={14} color="#16a34a" />
                    <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#15803d' }}>
                      King ID Found: {searchMobileResult.user?.kingId || 'Registered Account'}
                    </Text>
                  </View>
                  {searchMobileResult.profiles.length > 0 ? (
                    <>
                      <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#475569', marginBottom: 4 }}>
                        Registered Family Profiles under this number (Tap to select):
                      </Text>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                        {searchMobileResult.profiles.map((p) => (
                          <TouchableOpacity
                            key={p.id}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 6,
                              backgroundColor: '#ffffff',
                              paddingHorizontal: 8,
                              paddingVertical: 4,
                              borderRadius: RADIUS.pill,
                              borderWidth: 1,
                              borderColor: '#cbd5e1',
                            }}
                            onPress={() => {
                              tap();
                              setWorkerName(p.name);
                              if (p.relation) setWorkerRelation(p.relation);
                              if (p.address) setWorkerAddress(p.address);
                              if (p.defaultRate) setWorkerDefaultRate(String(p.defaultRate));
                              if (p.defaultUnit) setWorkerDefaultUnit(p.defaultUnit);
                            }}
                          >
                            <Avatar uri={p.photoUrl} size={18} />
                            <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#0f172a' }}>{p.name}</Text>
                            {p.relation && <Text style={{ fontSize: 10, color: '#64748b' }}>({p.relation})</Text>}
                          </TouchableOpacity>
                        ))}
                      </ScrollView>
                    </>
                  ) : null}
                </View>
              ) : null}

              {/* FIELD 2: WORKER NAME */}
              <Text style={styles.label}>Worker / Member Name *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Ramesh Kumar / Gurpreet Singh"
                placeholderTextColor="#94a3b8"
                value={workerName}
                onChangeText={setWorkerName}
              />

              {/* FIELD 3: RELATION / RISHTA */}
              <Text style={styles.label}>
                Family Relation / Rishta{' '}
                {!editingWorker ? (
                  <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: hasWorkerOnMobile ? '#d97706' : '#16a34a' }}>
                    {hasWorkerOnMobile ? '(Mobile already has Head · Pick Member)' : '(1st Worker on Mobile · Head / Self)'}
                  </Text>
                ) : null}
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 8 }}>
                {[
                  { key: 'Head / Self', label: '👨‍🌾 Head / Self' },
                  { key: 'Spouse / Wife', label: '👩‍🌾 Wife / Spouse' },
                  { key: 'Son', label: '👨‍🦱 Son' },
                  { key: 'Daughter', label: '👩‍🦱 Daughter' },
                  { key: 'Brother', label: '👨‍👦 Brother' },
                  { key: 'Other', label: '👷 Member' },
                ].map((r) => {
                  const isSelected = workerRelation === r.key;
                  const isOptionDisabled = !editingWorker && (
                    hasWorkerOnMobile
                      ? r.key === 'Head / Self'
                      : r.key !== 'Head / Self'
                  );
                  return (
                    <TouchableOpacity
                      key={r.key}
                      disabled={isOptionDisabled}
                      style={[
                        { paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.pill, borderWidth: 1, borderColor: isDark ? colors.cardBorder : '#cbd5e1', backgroundColor: isDark ? colors.cardBg : '#f8fafc' },
                        isSelected && { backgroundColor: '#16a34a', borderColor: '#16a34a' },
                        isOptionDisabled && { opacity: 0.4 },
                      ]}
                      onPress={() => {
                        if (!isOptionDisabled) setWorkerRelation(r.key);
                      }}
                    >
                      <Text style={[{ fontSize: 11.5, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#475569' }, isSelected && { color: '#ffffff', fontFamily: FONT.bold }]}>
                        {r.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* FIELD 4: DEFAULT RATE & WORKING UNIT DROPDOWN */}
              <View style={{ flexDirection: 'row', gap: 10, zIndex: 100 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Default Wage Rate (₹)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. 500"
                    placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                    keyboardType="numeric"
                    value={workerDefaultRate}
                    onChangeText={setWorkerDefaultRate}
                  />
                </View>

                {/* WORKING UNIT DROPDOWN LIST */}
                <View style={{ flex: 1.2, position: 'relative' }}>
                  <Text style={styles.label}>Working Unit *</Text>
                  <TouchableOpacity
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      borderWidth: 1,
                      borderColor: isAddUnitDropdownOpen ? '#16a34a' : (isDark ? colors.cardBorder : '#cbd5e1'),
                      borderRadius: RADIUS.md,
                      paddingHorizontal: 8,
                      height: 40,
                      backgroundColor: isDark ? colors.cardBg : '#f8fafc',
                    }}
                    activeOpacity={0.8}
                    onPress={() => setIsAddUnitDropdownOpen((prev) => !prev)}
                  >
                    <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: isDark ? colors.text : '#0f172a' }} numberOfLines={1}>
                      {workerDefaultUnit}
                    </Text>
                    <Ionicons name={isAddUnitDropdownOpen ? 'chevron-up' : 'chevron-down'} size={14} color={isDark ? colors.textMuted : '#64748b'} />
                  </TouchableOpacity>
                </View>
              </View>

              <Text style={styles.label}>Village / Address</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Village Rampur"
                placeholderTextColor="#94a3b8"
                value={workerAddress}
                onChangeText={setWorkerAddress}
              />

              <Text style={styles.label}>Notes / Skill Details</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Tractor driver, spray expert"
                placeholderTextColor="#94a3b8"
                value={workerNotes}
                onChangeText={setWorkerNotes}
              />

              {!editingWorker && (
                <>
                  <Text style={styles.label}>Opening Balance (Old Pending, Optional)</Text>
                  <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', marginBottom: 8 }}>
                    <TextInput
                      style={[styles.input, { flex: 1, marginBottom: 0 }]}
                      placeholder="₹ Amount (e.g. 500)"
                      placeholderTextColor="#94a3b8"
                      keyboardType="numeric"
                      value={workerOpeningBalance}
                      onChangeText={setWorkerOpeningBalance}
                    />
                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={() => setWorkerOpeningBalanceType('PAYABLE')}
                      style={{
                        paddingHorizontal: 10,
                        height: 40,
                        borderRadius: RADIUS.md,
                        justifyContent: 'center',
                        backgroundColor: workerOpeningBalanceType === 'PAYABLE' ? '#dc2626' : (isDark ? colors.cardBg : '#f1f5f9'),
                        borderWidth: 1,
                        borderColor: workerOpeningBalanceType === 'PAYABLE' ? '#dc2626' : (isDark ? colors.cardBorder : '#cbd5e1'),
                      }}
                    >
                      <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: workerOpeningBalanceType === 'PAYABLE' ? '#ffffff' : (isDark ? colors.text : '#475569') }}>
                        Payable
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={() => setWorkerOpeningBalanceType('RECEIVABLE')}
                      style={{
                        paddingHorizontal: 10,
                        height: 40,
                        borderRadius: RADIUS.md,
                        justifyContent: 'center',
                        backgroundColor: workerOpeningBalanceType === 'RECEIVABLE' ? '#16a34a' : (isDark ? colors.cardBg : '#f1f5f9'),
                        borderWidth: 1,
                        borderColor: workerOpeningBalanceType === 'RECEIVABLE' ? '#16a34a' : (isDark ? colors.cardBorder : '#cbd5e1'),
                      }}
                    >
                      <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: workerOpeningBalanceType === 'RECEIVABLE' ? '#ffffff' : (isDark ? colors.text : '#475569') }}>
                        Receivable
                      </Text>
                    </TouchableOpacity>
                  </View>
                </>
              )}
            </ScrollView>

            {workerError ? <Text style={styles.errorText}>{workerError}</Text> : null}

            <View style={styles.modalActionRow}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setShowAddWorkerModal(false)}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.saveBtn}
                onPress={handleSaveWorker}
                disabled={createWorker.isPending || updateWorker.isPending}
              >
                {createWorker.isPending || updateWorker.isPending ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <Text style={styles.saveBtnText}>{editingWorker ? 'Update Worker' : 'Save Worker'}</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 6. ADD WORK ENTRY MODAL */}
      <Modal visible={showAddWorkModal} transparent animationType="slide" onRequestClose={() => setShowAddWorkModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { zIndex: 100 }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingWorkEntry ? 'Edit Labour Work Entry' : 'Log Labour Work Entry'}
              </Text>
              <TouchableOpacity onPress={() => setShowAddWorkModal(false)}>
                <Ionicons name="close" size={20} color="#64748b" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 460 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {/* ROW 1: SELECT WORKER (SEARCHABLE DROPDOWN) & WORK DATE SIDE-BY-SIDE */}
              <View style={{ flexDirection: 'row', gap: 8, zIndex: 300, marginBottom: 12 }}>
                {/* SELECT WORKER SEARCHABLE DROPDOWN */}
                <View style={{ flex: 1.3, position: 'relative' }}>
                  <Text style={styles.label}>Select Worker *</Text>
                  <TouchableOpacity
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      borderWidth: 1,
                      borderColor: isWorkerDropdownOpen ? '#16a34a' : (isDark ? colors.cardBorder : '#cbd5e1'),
                      borderRadius: RADIUS.md,
                      paddingHorizontal: 8,
                      height: 40,
                      backgroundColor: isDark ? colors.cardBg : '#f8fafc',
                    }}
                    activeOpacity={0.8}
                    onPress={() => setIsWorkerDropdownOpen((prev) => !prev)}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                      <Ionicons name="person-circle-outline" size={16} color="#16a34a" />
                      <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: selectedWorkerForWork ? (isDark ? colors.text : '#0f172a') : (isDark ? '#64748b' : '#94a3b8') }} numberOfLines={1}>
                        {selectedWorkerForWork ? selectedWorkerForWork.name : 'Select Worker'}
                      </Text>
                    </View>
                    <Ionicons name={isWorkerDropdownOpen ? 'chevron-up' : 'chevron-down'} size={15} color={isDark ? colors.textMuted : '#64748b'} />
                  </TouchableOpacity>
                </View>

                {/* WORK DATE ON RIGHT SIDE OF SELECT WORKER */}
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Work Date *</Text>
                  <DatePickerField
                    value={workDate}
                    onChange={setWorkDate}
                    title="Select Work Date"
                    style={{ height: 40 }}
                  />
                </View>
              </View>

              {/* ROW 2: PLOT / CROP SELECTOR (Multi-Plot Split supported for new entry) */}
              <View style={{ backgroundColor: isDark ? 'rgba(255, 255, 255, 0.03)' : '#f8fafc', padding: 10, borderRadius: RADIUS.md, borderWidth: 1, borderColor: isDark ? colors.cardBorder : '#e2e8f0', marginBottom: 12 }}>
                <Text style={styles.label}>
                  {editingWorkEntry ? 'Field (Optional)' : 'Field (1 or more)'}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                  {activeCrops.map((c) => {
                    const isSelected = editingWorkEntry
                      ? workCropId === c.id
                      : workSelectedCropIds.includes(c.id);
                    const plotLabel = c.plot?.name ? `${c.plot.name} (${c.cropName})` : c.cropName;
                    return (
                      <TouchableOpacity
                        key={c.id}
                        style={[
                          styles.pickerChip,
                          isSelected && styles.pickerChipActive,
                          { paddingVertical: 5, paddingHorizontal: 10 },
                        ]}
                        activeOpacity={0.8}
                        onPress={() => {
                          if (editingWorkEntry) {
                            tap();
                            setWorkCropId(c.id);
                          } else {
                            toggleSingleWorkCropId(c.id);
                          }
                        }}
                      >
                        <Ionicons name="leaf" size={13} color={isSelected ? '#fff' : '#16a34a'} />
                        <Text style={[styles.pickerChipText, isSelected && styles.pickerChipTextActive]}>
                          {plotLabel}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}

                  <TouchableOpacity
                    style={[
                      styles.pickerChip,
                      (editingWorkEntry ? !workCropId : workSelectedCropIds.length === 0) && styles.pickerChipActive,
                      { paddingVertical: 5, paddingHorizontal: 10 },
                    ]}
                    activeOpacity={0.8}
                    onPress={() => {
                      tap();
                      setWorkCropId(undefined);
                      setWorkSelectedCropIds([]);
                    }}
                  >
                    <Ionicons
                      name="grid-outline"
                      size={13}
                      color={(editingWorkEntry ? !workCropId : workSelectedCropIds.length === 0) ? '#fff' : (isDark ? colors.textMuted : '#475569')}
                    />
                    <Text style={[styles.pickerChipText, (editingWorkEntry ? !workCropId : workSelectedCropIds.length === 0) && styles.pickerChipTextActive]}>
                      Other / General Farm
                    </Text>
                  </TouchableOpacity>
                </View>
                {!editingWorkEntry && workSelectedCropIds.length > 1 && Number(workQty) > 0 && Number(workRate) >= 0 && (
                  <Text style={{ fontSize: 11, fontFamily: FONT.semiBold, color: '#0284c7', marginTop: 6 }}>
                    Auto-split: {formatInr((Number(workQty) * Number(workRate)) / workSelectedCropIds.length)} per plot across {workSelectedCropIds.length} plots (Worker total: {formatInr(Number(workQty) * Number(workRate))})
                  </Text>
                )}
              </View>

              {/* ROW 3: WORK TYPE / EXPENSE CATEGORY DROPDOWN */}
              <View style={{ position: 'relative', zIndex: 200, marginBottom: 12 }}>
                <Text style={styles.label}>Work Type / Expense Category *</Text>
                <TouchableOpacity
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    borderWidth: 1,
                    borderColor: isWorkTypeDropdownOpen ? '#16a34a' : (isDark ? colors.cardBorder : '#cbd5e1'),
                    borderRadius: RADIUS.md,
                    paddingHorizontal: 8,
                    height: 40,
                    backgroundColor: isDark ? colors.cardBg : '#f8fafc',
                  }}
                  activeOpacity={0.8}
                  onPress={() => setIsWorkTypeDropdownOpen((prev) => !prev)}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                    <Ionicons name="construct-outline" size={15} color="#16a34a" />
                    <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: isDark ? colors.text : '#0f172a' }} numberOfLines={1}>
                      {workType}
                    </Text>
                  </View>
                  <Ionicons name={isWorkTypeDropdownOpen ? 'chevron-up' : 'chevron-down'} size={15} color={isDark ? colors.textMuted : '#64748b'} />
                </TouchableOpacity>
              </View>

              {/* ROW 4: QUANTITY, UNIT DROPDOWN & RATE */}
              <View style={{ flexDirection: 'row', gap: 8, zIndex: 100, marginBottom: 12 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Quantity *</Text>
                  <TextInput
                    style={[styles.input, { height: 40 }]}
                    placeholder="e.g. 1"
                    placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                    keyboardType="numeric"
                    value={workQty}
                    onChangeText={setWorkQty}
                  />
                </View>

                {/* UNIT DROPDOWN SELECTOR */}
                <View style={{ flex: 1.2, position: 'relative' }}>
                  <Text style={styles.label}>Unit *</Text>
                  <TouchableOpacity
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      borderWidth: 1,
                      borderColor: isUnitDropdownOpen ? '#16a34a' : (isDark ? colors.cardBorder : '#cbd5e1'),
                      borderRadius: RADIUS.md,
                      paddingHorizontal: 8,
                      height: 40,
                      backgroundColor: isDark ? colors.cardBg : '#f8fafc',
                    }}
                    activeOpacity={0.8}
                    onPress={() => setIsUnitDropdownOpen((prev) => !prev)}
                  >
                    <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: isDark ? colors.text : '#0f172a' }} numberOfLines={1}>
                      {workUnit}
                    </Text>
                    <Ionicons name={isUnitDropdownOpen ? 'chevron-up' : 'chevron-down'} size={14} color={isDark ? colors.textMuted : '#64748b'} />
                  </TouchableOpacity>
                </View>

                <View style={{ flex: 1.1 }}>
                  <Text style={styles.label}>Rate (₹) *</Text>
                  {String(workType || '').toLowerCase().includes('leave') ? (
                    <View style={[styles.input, { height: 40, justifyContent: 'center', backgroundColor: isDark ? colors.cardBg : '#f1f5f9' }]}>
                      <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#64748b' }}>₹0 (Leave)</Text>
                    </View>
                  ) : (
                    <TextInput
                      style={[styles.input, { height: 40 }]}
                      placeholder="e.g. 500"
                      placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                      keyboardType="numeric"
                      value={workRate}
                      onChangeText={setWorkRate}
                    />
                  )}
                </View>
              </View>

              {Number(workQty) > 0 && Number(workRate) > 0 ? (
                <View style={styles.calcBox}>
                  <Text style={styles.calcTitle}>Total Earned Amount:</Text>
                  <Text style={styles.calcValue}>
                    {workQty} {workUnit} × ₹{workRate} = {formatInr(Number(workQty) * Number(workRate))}
                  </Text>
                </View>
              ) : null}

              <Text style={styles.label}>Notes / Description</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Wheat sowing field 2"
                placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                value={workNotes}
                onChangeText={setWorkNotes}
              />
            </ScrollView>

            {workError ? <Text style={styles.errorText}>{workError}</Text> : null}

            <View style={styles.modalActionRow}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowAddWorkModal(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.saveBtn}
                onPress={handleSaveWorkEntry}
                disabled={createWorkEntry.isPending || updateWorkEntry.isPending}
              >
                {createWorkEntry.isPending || updateWorkEntry.isPending ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <Text style={styles.saveBtnText}>
                    {editingWorkEntry ? 'Update Work Entry' : 'Log Work Entry'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 7. ADD PAYMENT MODAL */}
      <Modal visible={showAddPaymentModal} transparent animationType="slide" onRequestClose={() => setShowAddPaymentModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { zIndex: 100 }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Record Labour Payment</Text>
              <TouchableOpacity onPress={() => setShowAddPaymentModal(false)}>
                <Ionicons name="close" size={20} color="#64748b" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {/* ROW 1: SELECT WORKER (SEARCHABLE DROPDOWN) & PAYMENT DATE SIDE-BY-SIDE */}
              <View style={{ flexDirection: 'row', gap: 8, zIndex: 300, marginBottom: 12 }}>
                {/* SELECT WORKER SEARCHABLE DROPDOWN */}
                <View style={{ flex: 1.3, position: 'relative' }}>
                  <Text style={styles.label}>Select Worker *</Text>
                  <TouchableOpacity
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      borderWidth: 1,
                      borderColor: isPaymentWorkerDropdownOpen ? '#16a34a' : (isDark ? colors.cardBorder : '#cbd5e1'),
                      borderRadius: RADIUS.md,
                      paddingHorizontal: 8,
                      height: 40,
                      backgroundColor: isDark ? colors.cardBg : '#f8fafc',
                    }}
                    activeOpacity={0.8}
                    onPress={() => setIsPaymentWorkerDropdownOpen((prev) => !prev)}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                      <Ionicons name="person-circle-outline" size={16} color="#16a34a" />
                      <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: selectedWorkerForPayment ? (isDark ? colors.text : '#0f172a') : (isDark ? '#64748b' : '#94a3b8') }} numberOfLines={1}>
                        {selectedWorkerForPayment ? selectedWorkerForPayment.name : 'Select Worker'}
                      </Text>
                    </View>
                    <Ionicons name={isPaymentWorkerDropdownOpen ? 'chevron-up' : 'chevron-down'} size={15} color={isDark ? colors.textMuted : '#64748b'} />
                  </TouchableOpacity>
                </View>

                {/* PAYMENT DATE ON RIGHT SIDE OF SELECT WORKER */}
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Payment Date *</Text>
                  <DatePickerField
                    value={paymentDate}
                    onChange={setPaymentDate}
                    title="Select Payment Date"
                    style={{ height: 40 }}
                  />
                </View>
              </View>

              {/* ROW 2: PAYMENT AMOUNT & CASH / UPI RADIO SIDE-BY-SIDE */}
              <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', marginBottom: 12 }}>
                <View style={{ flex: 1.1 }}>
                  <Text style={styles.label}>Cash/UPI Paid to Worker (₹) *</Text>
                  <TextInput
                    style={[styles.input, { height: 40 }]}
                    placeholder="e.g. 1000"
                    placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                    keyboardType="numeric"
                    value={paymentAmount}
                    onChangeText={setPaymentAmount}
                  />
                </View>

                {/* CASH / UPI RADIO SELECTION ON RIGHT SIDE OF AMOUNT */}
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Mode</Text>
                  <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>
                    <TouchableOpacity
                      style={[
                        styles.pickerChip,
                        paymentMode === 'CASH' && styles.pickerChipActive,
                        { paddingVertical: 6, paddingHorizontal: 12 },
                      ]}
                      onPress={() => {
                        tap();
                        setPaymentMode('CASH');
                      }}
                    >
                      <Text style={[styles.pickerChipText, paymentMode === 'CASH' && styles.pickerChipTextActive]}>
                        💵 Cash
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.pickerChip,
                        paymentMode === 'UPI' && styles.pickerChipActive,
                        { paddingVertical: 6, paddingHorizontal: 12 },
                      ]}
                      onPress={() => {
                        tap();
                        setPaymentMode('UPI');
                      }}
                    >
                      <Text style={[styles.pickerChipText, paymentMode === 'UPI' && styles.pickerChipTextActive]}>
                        📲 UPI
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>

              <Text style={styles.label}>Notes / Reference</Text>
              <TextInput
                style={[styles.input, { height: 38 }]}
                placeholder="e.g. Weekly advance settlement"
                placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                value={paymentNotes}
                onChangeText={setPaymentNotes}
              />
            </ScrollView>

            {paymentError ? <Text style={styles.errorText}>{paymentError}</Text> : null}

            <View style={styles.modalActionRow}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowAddPaymentModal(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity style={[styles.saveBtn, { backgroundColor: '#16a34a' }]} onPress={handleSavePayment} disabled={createPayment.isPending}>
                {createPayment.isPending ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <Text style={styles.saveBtnText}>Save Payment</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 8. WORKER STATEMENT / KHATA MODAL */}
      <DropdownPickerModal
        visible={isAddUnitDropdownOpen}
        title="Select Default Unit"
        selectedValue={workerDefaultUnit}
        options={[
          'Days',
          'Hours',
          'Per Kg',
          'Per Piece',
          'Monthly',
          'Fixed Contract / Lumpsum',
          'Acre / Kila',
          'Bags / Catt',
          'Quintal / Kg',
          'Trips',
        ].map((u) => ({ value: u, label: u, icon: 'time-outline' }))}
        onSelect={(opt) => setWorkerDefaultUnit(opt.value)}
        onClose={() => setIsAddUnitDropdownOpen(false)}
      />

      <DropdownPickerModal
        visible={isWorkerDropdownOpen}
        title="Select Worker"
        searchable
        searchPlaceholder="Type & search worker..."
        selectedValue={selectedWorkerForWork?.id}
        options={workers.map((w) => ({
          value: w.id,
          label: w.name,
          subtitle: w.mobile || undefined,
          icon: 'person',
        }))}
        emptyText="No matching worker found"
        onSelect={(opt) => {
          const w = workers.find((item) => item.id === opt.value);
          if (w) {
            setSelectedWorkerForWork(w);
            if (w.defaultRate) setWorkRate(String(w.defaultRate));
            if (w.defaultUnit) setWorkUnit(w.defaultUnit);
          }
        }}
        onClose={() => setIsWorkerDropdownOpen(false)}
      />

      <DropdownPickerModal
        visible={isWorkTypeDropdownOpen}
        title="Select Work Type"
        selectedValue={workType}
        options={[
          'Planting',
          'Harvesting & Cutting',
          'Spraying & Fertilizers',
          'Weeding & Cleaning',
          'Tractor Driving & Tillage',
          'Irrigation & Watering',
          'Loading, Unloading & Mandi',
          'General Labour Work',
          'Other Farm Work',
          'Leave / Absent',
        ].map((t) => ({ value: t, label: t, icon: t === 'Leave / Absent' ? 'calendar-outline' : 'construct-outline' }))}
        onSelect={(opt) => {
          setWorkType(opt.value);
          if (opt.value === 'Leave / Absent') setWorkRate('0');
        }}
        onClose={() => setIsWorkTypeDropdownOpen(false)}
      />

      <DropdownPickerModal
        visible={isUnitDropdownOpen}
        title="Select Work Unit"
        selectedValue={workUnit}
        options={[
          'Days',
          'Hours',
          'Per Kg',
          'Per Piece',
          'Acre / Kila',
          'Bags / Catt',
          'Quintal / Kg',
          'Trips',
          'Fixed Contract',
        ].map((u) => ({ value: u, label: u, icon: 'scale-outline' }))}
        onSelect={(opt) => setWorkUnit(opt.value)}
        onClose={() => setIsUnitDropdownOpen(false)}
      />

      {/* DAILY BULK LABOUR SHEET MODAL (Premium, Theme-Linked, Multi-Worker + Multi-Plot Split) */}
      <Modal
        visible={showBulkSheetModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowBulkSheetModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              {
                maxHeight: '93%',
                padding: 0,
                overflow: 'hidden',
                backgroundColor: isDark ? colors.cardBg : '#ffffff',
                borderWidth: 1,
                borderColor: colors.cardBorder,
              },
            ]}
          >
            {/* Theme-Linked Gradient Header */}
            <LinearGradient
              colors={colors.headerGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                paddingHorizontal: 16,
                paddingVertical: 14,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 12,
                    backgroundColor: 'rgba(255,255,255,0.18)',
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: 1,
                    borderColor: 'rgba(255,255,255,0.28)',
                  }}
                >
                  <Ionicons name="clipboard" size={20} color="#ffffff" />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ fontSize: 16, fontFamily: FONT.extraBold, color: '#ffffff' }} numberOfLines={1}>
                    Daily Bulk Labour Sheet
                  </Text>
                  <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: 'rgba(255,255,255,0.86)' }} numberOfLines={1}>
                    Mark attendance, units & rates in one sheet
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => setShowBulkSheetModal(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  backgroundColor: 'rgba(255,255,255,0.16)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="close" size={18} color="#ffffff" />
              </TouchableOpacity>
            </LinearGradient>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ padding: 14, paddingBottom: 16, gap: 12 }}
            >
              {/* STEP 1: DATE & WORK TYPE */}
              <View
                style={{
                  backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : '#f8fafc',
                  borderRadius: RADIUS.lg,
                  padding: 12,
                  borderWidth: 1,
                  borderColor: colors.cardBorder,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                  <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: '#ffffff' }}>1</Text>
                  </View>
                  <Text style={{ fontSize: 12.5, fontFamily: FONT.extraBold, color: colors.text }}>
                    Date & Work Type
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.label, { color: colors.textMuted }]}>Work Date *</Text>
                    <DatePickerField
                      value={bulkDate}
                      onChange={setBulkDate}
                      title="Select Work Date"
                      style={{ height: 42 }}
                    />
                  </View>
                  <View style={{ flex: 1.35 }}>
                    <Text style={[styles.label, { color: colors.textMuted }]}>Work Type *</Text>
                    <TouchableOpacity
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        borderWidth: 1,
                        borderColor: colors.cardBorder,
                        borderRadius: RADIUS.md,
                        paddingHorizontal: 10,
                        height: 42,
                        backgroundColor: isDark ? colors.cardBg : '#ffffff',
                      }}
                      onPress={() => {
                        tap();
                        setIsBulkWorkTypeOpen(true);
                      }}
                    >
                      <Text style={{ flex: 1, fontSize: 12.5, fontFamily: FONT.bold, color: colors.text }} numberOfLines={1}>
                        {bulkWorkType}
                      </Text>
                      <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>

              {/* STEP 2: MULTI-PLOT SELECTOR */}
              <View
                style={{
                  backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : '#f8fafc',
                  borderRadius: RADIUS.lg,
                  padding: 12,
                  borderWidth: 1,
                  borderColor: colors.cardBorder,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, gap: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                    <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: '#ffffff' }}>2</Text>
                    </View>
                    <Text style={{ fontSize: 12.5, fontFamily: FONT.extraBold, color: colors.text }} numberOfLines={1}>
                      Field (1 or more)
                    </Text>
                  </View>
                  {bulkSelectedCropIds.length > 1 && (
                    <View style={{ backgroundColor: colors.primaryLight, paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.pill }}>
                      <Text style={{ fontSize: 10.5, fontFamily: FONT.extraBold, color: colors.primary }}>
                        Auto-Split ÷ {bulkSelectedCropIds.length}
                      </Text>
                    </View>
                  )}
                </View>

                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {activeCrops.map((c) => {
                    const isSelected = bulkSelectedCropIds.includes(c.id);
                    const plotLabel = c.plot?.name ? `${c.plot.name} (${c.cropName})` : c.cropName;
                    return (
                      <TouchableOpacity
                        key={c.id}
                        style={[
                          styles.pickerChip,
                          {
                            paddingVertical: 7,
                            paddingHorizontal: 11,
                            borderColor: isSelected ? colors.primary : colors.cardBorder,
                            backgroundColor: isSelected ? colors.primary : (isDark ? colors.cardBg : '#ffffff'),
                          },
                        ]}
                        onPress={() => toggleBulkCropId(c.id)}
                      >
                        <Ionicons name={isSelected ? 'checkmark-circle' : 'leaf-outline'} size={14} color={isSelected ? '#ffffff' : colors.primary} />
                        <Text style={[styles.pickerChipText, { color: isSelected ? '#ffffff' : colors.text }]}>
                          {plotLabel}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                  <TouchableOpacity
                    style={[
                      styles.pickerChip,
                      {
                        paddingVertical: 7,
                        paddingHorizontal: 11,
                        borderColor: bulkSelectedCropIds.length === 0 ? colors.primary : colors.cardBorder,
                        backgroundColor: bulkSelectedCropIds.length === 0 ? colors.primary : (isDark ? colors.cardBg : '#ffffff'),
                      },
                    ]}
                    onPress={() => {
                      tap();
                      setBulkSelectedCropIds([]);
                    }}
                  >
                    <Ionicons name="grid-outline" size={14} color={bulkSelectedCropIds.length === 0 ? '#ffffff' : colors.textMuted} />
                    <Text style={[styles.pickerChipText, { color: bulkSelectedCropIds.length === 0 ? '#ffffff' : colors.text }]}>
                      General Farm
                    </Text>
                  </TouchableOpacity>
                </View>

                {bulkSelectedCropIds.length > 1 && (
                  <View
                    style={{
                      marginTop: 8,
                      paddingHorizontal: 10,
                      paddingVertical: 7,
                      borderRadius: RADIUS.md,
                      backgroundColor: colors.primaryLight,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <Ionicons name="information-circle" size={15} color={colors.primary} />
                    <Text style={{ flex: 1, fontSize: 11, fontFamily: FONT.semiBold, color: colors.primary }}>
                      Each worker's wage splits equally across {bulkSelectedCropIds.length} plots — worker balance stays 100% exact.
                    </Text>
                  </View>
                )}
              </View>

              {/* STEP 3: WORKERS LIST */}
              <View>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, gap: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                    <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: '#ffffff' }}>3</Text>
                    </View>
                    <Text style={{ fontSize: 12.5, fontFamily: FONT.extraBold, color: colors.text }}>
                      Mark Workers ({bulkSelectedSummary.count}/{workers.length})
                    </Text>
                  </View>

                  {workers.length > 0 && (
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <TouchableOpacity
                        onPress={() => handleToggleAllBulkWorkers(true)}
                        style={{ paddingHorizontal: 9, paddingVertical: 5, borderRadius: RADIUS.pill, backgroundColor: colors.primaryLight }}
                      >
                        <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: colors.primary }}>Select All</Text>
                      </TouchableOpacity>
                      {bulkSelectedSummary.count > 0 && (
                        <TouchableOpacity
                          onPress={() => handleToggleAllBulkWorkers(false)}
                          style={{ paddingHorizontal: 9, paddingVertical: 5, borderRadius: RADIUS.pill, backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#f1f5f9' }}
                        >
                          <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: colors.textMuted }}>Clear</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  )}
                </View>

                {workers.length > 4 && (
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                      borderWidth: 1,
                      borderColor: colors.cardBorder,
                      backgroundColor: isDark ? colors.cardBg : '#f8fafc',
                      borderRadius: RADIUS.md,
                      paddingHorizontal: 10,
                      height: 38,
                      marginBottom: 8,
                    }}
                  >
                    <Ionicons name="search" size={15} color={colors.textMuted} />
                    <TextInput
                      style={{ flex: 1, fontSize: 12.5, fontFamily: FONT.medium, color: colors.text }}
                      placeholder="Search worker by name or mobile..."
                      placeholderTextColor={colors.textMuted}
                      value={bulkWorkerSearch}
                      onChangeText={setBulkWorkerSearch}
                    />
                    {bulkWorkerSearch.length > 0 && (
                      <TouchableOpacity onPress={() => setBulkWorkerSearch('')}>
                        <Ionicons name="close-circle" size={15} color={colors.textMuted} />
                      </TouchableOpacity>
                    )}
                  </View>
                )}

                {filteredBulkWorkers.length === 0 ? (
                  <View style={{ padding: 20, alignItems: 'center', backgroundColor: isDark ? 'rgba(255,255,255,0.02)' : '#f8fafc', borderRadius: RADIUS.lg }}>
                    <Text style={{ fontSize: 12.5, fontFamily: FONT.medium, color: colors.textMuted }}>
                      {workers.length === 0 ? 'No workers registered yet. Add a worker first.' : 'No matching worker found.'}
                    </Text>
                  </View>
                ) : (
                  <View style={{ gap: 8 }}>
                    {filteredBulkWorkers.map((w) => {
                      const row = bulkRows[w.id] || {
                        selected: false,
                        unit: w.defaultUnit || 'Days',
                        rate: w.defaultRate ? String(w.defaultRate) : '',
                        qty: '1',
                      };
                      const rowTotal = (Number(row.qty) || 0) * (Number(row.rate) || 0);
                      const isHours = row.unit.toLowerCase().includes('hour');
                      const quickQtys = isHours ? ['2', '4', '6', '8'] : ['0.5', '1', '2'];

                      return (
                        <View
                          key={w.id}
                          style={{
                            padding: 11,
                            borderRadius: RADIUS.lg,
                            borderWidth: row.selected ? 1.5 : 1,
                            borderColor: row.selected ? colors.primary : colors.cardBorder,
                            backgroundColor: row.selected
                              ? (isDark ? 'rgba(255,255,255,0.04)' : colors.primaryLight)
                              : (isDark ? colors.cardBg : '#ffffff'),
                          }}
                        >
                          <TouchableOpacity
                            activeOpacity={0.8}
                            onPress={() => {
                              tap();
                              updateBulkRow(w.id, { selected: !row.selected });
                            }}
                            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 40 }}
                          >
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
                              <Ionicons
                                name={row.selected ? 'checkbox' : 'square-outline'}
                                size={22}
                                color={row.selected ? colors.primary : colors.textMuted}
                              />
                              <Avatar uri={w.photoUrl} size={36} />
                              <View style={{ flex: 1, minWidth: 0 }}>
                                <Text style={{ fontSize: 13.5, fontFamily: FONT.bold, color: colors.text }} numberOfLines={1}>
                                  {w.name}
                                </Text>
                                <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: colors.textMuted }} numberOfLines={1}>
                                  Default: {w.defaultRate ? `${formatInr(w.defaultRate)} / ${w.defaultUnit || 'Days'}` : 'Set rate below'}
                                </Text>
                              </View>
                            </View>
                            {row.selected ? (
                              <View style={{ alignItems: 'flex-end' }}>
                                <Text style={{ fontSize: 14, fontFamily: FONT.extraBold, color: colors.primary }}>
                                  {formatInr(rowTotal)}
                                </Text>
                                {bulkSelectedCropIds.length > 1 && rowTotal > 0 && (
                                  <Text style={{ fontSize: 10, fontFamily: FONT.semiBold, color: colors.textMuted }}>
                                    {formatInr(rowTotal / bulkSelectedCropIds.length)} / plot
                                  </Text>
                                )}
                              </View>
                            ) : (
                              <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: colors.textMuted }}>
                                Tap to add
                              </Text>
                            )}
                          </TouchableOpacity>

                          {row.selected && (
                            <View style={{ marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.cardBorder, gap: 8 }}>
                              {/* 1-Tap Quick Qty Chips */}
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: colors.textMuted, marginRight: 2 }}>
                                  Quick Qty:
                                </Text>
                                {quickQtys.map((qOpt) => {
                                  const activeQty = row.qty === qOpt;
                                  return (
                                    <TouchableOpacity
                                      key={qOpt}
                                      onPress={() => {
                                        tap();
                                        updateBulkRow(w.id, { qty: qOpt });
                                      }}
                                      style={{
                                        paddingHorizontal: 10,
                                        paddingVertical: 4,
                                        borderRadius: RADIUS.pill,
                                        borderWidth: 1,
                                        borderColor: activeQty ? colors.primary : colors.cardBorder,
                                        backgroundColor: activeQty ? colors.primary : (isDark ? colors.cardBg : '#ffffff'),
                                      }}
                                    >
                                      <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: activeQty ? '#ffffff' : colors.text }}>
                                        {qOpt === '0.5' ? 'Half (0.5)' : qOpt}
                                      </Text>
                                    </TouchableOpacity>
                                  );
                                })}
                              </View>

                              {/* Unit, Qty, Rate Row with clear mini-labels */}
                              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
                                <View style={{ flex: 1.25 }}>
                                  <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: colors.textMuted, marginBottom: 3 }}>
                                    Unit (Tap to switch)
                                  </Text>
                                  <TouchableOpacity
                                    onPress={() => {
                                      tap();
                                      setBulkUnitPickerWorkerId(w.id);
                                    }}
                                    style={{
                                      flexDirection: 'row',
                                      alignItems: 'center',
                                      justifyContent: 'space-between',
                                      gap: 4,
                                      paddingHorizontal: 9,
                                      height: 38,
                                      borderRadius: RADIUS.md,
                                      borderWidth: 1,
                                      borderColor: colors.cardBorder,
                                      backgroundColor: isDark ? colors.cardBg : '#ffffff',
                                    }}
                                  >
                                    <Text style={{ flex: 1, fontSize: 12, fontFamily: FONT.bold, color: colors.text }} numberOfLines={1}>
                                      {row.unit}
                                    </Text>
                                    <Ionicons name="chevron-down" size={14} color={colors.textMuted} />
                                  </TouchableOpacity>
                                </View>

                                <View style={{ flex: 0.85 }}>
                                  <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: colors.textMuted, marginBottom: 3 }}>
                                    Qty
                                  </Text>
                                  <TextInput
                                    style={[
                                      styles.input,
                                      {
                                        height: 38,
                                        paddingVertical: 4,
                                        fontSize: 13,
                                        fontFamily: FONT.bold,
                                        textAlign: 'center',
                                        backgroundColor: isDark ? colors.cardBg : '#ffffff',
                                      },
                                    ]}
                                    placeholder="1"
                                    placeholderTextColor={colors.textMuted}
                                    keyboardType="numeric"
                                    value={row.qty}
                                    onChangeText={(val) => updateBulkRow(w.id, { qty: val })}
                                  />
                                </View>

                                <View style={{ flex: 1 }}>
                                  <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: colors.textMuted, marginBottom: 3 }}>
                                    Rate (₹)
                                  </Text>
                                  <TextInput
                                    style={[
                                      styles.input,
                                      {
                                        height: 38,
                                        paddingVertical: 4,
                                        fontSize: 13,
                                        fontFamily: FONT.bold,
                                        textAlign: 'center',
                                        backgroundColor: isDark ? colors.cardBg : '#ffffff',
                                      },
                                    ]}
                                    placeholder="₹"
                                    placeholderTextColor={colors.textMuted}
                                    keyboardType="numeric"
                                    value={row.rate}
                                    onChangeText={(val) => updateBulkRow(w.id, { rate: val })}
                                  />
                                </View>
                              </View>
                            </View>
                          )}
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>

              {/* Optional Notes */}
              <View>
                <Text style={[styles.label, { color: colors.textMuted }]}>Notes (Optional)</Text>
                <TextInput
                  style={[styles.input, { height: 40, backgroundColor: isDark ? colors.cardBg : '#f8fafc' }]}
                  placeholder="e.g. Morning spray batch..."
                  placeholderTextColor={colors.textMuted}
                  value={bulkNotes}
                  onChangeText={setBulkNotes}
                />
              </View>

              {bulkError && <Text style={styles.errorText}>{bulkError}</Text>}
            </ScrollView>

            {/* Sticky Theme-Linked Footer */}
            <View
              style={{
                borderTopWidth: 1,
                borderTopColor: colors.cardBorder,
                backgroundColor: isDark ? colors.cardBg : '#f8fafc',
                paddingHorizontal: 14,
                paddingVertical: 12,
                gap: 8,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={{ fontSize: 12, fontFamily: FONT.semiBold, color: colors.textMuted }}>
                  Selected: <Text style={{ fontFamily: FONT.extraBold, color: colors.text }}>{bulkSelectedSummary.count} Worker{bulkSelectedSummary.count === 1 ? '' : 's'}</Text>
                </Text>
                <Text style={{ fontSize: 15, fontFamily: FONT.extraBold, color: colors.primary }}>
                  Total: {formatInr(bulkSelectedSummary.totalAmount)}
                </Text>
              </View>

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TouchableOpacity
                  style={[styles.cancelBtn, { minHeight: 44, justifyContent: 'center' }]}
                  onPress={() => setShowBulkSheetModal(false)}
                  disabled={bulkSaving}
                >
                  <Text style={styles.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={{ flex: 1.8, borderRadius: RADIUS.md, overflow: 'hidden', minHeight: 44 }}
                  onPress={handleSaveBulkSheet}
                  disabled={bulkSaving}
                  activeOpacity={0.85}
                >
                  <LinearGradient
                    colors={colors.headerGradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={{ flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 }}
                  >
                    {bulkSaving ? (
                      <ActivityIndicator color="#ffffff" />
                    ) : (
                      <Text style={{ fontSize: 13.5, fontFamily: FONT.extraBold, color: '#ffffff' }}>
                        {bulkSelectedSummary.count > 0
                          ? `Save ${bulkSelectedSummary.count} Entries (${formatInr(bulkSelectedSummary.totalAmount)})`
                          : 'Save Selected'}
                      </Text>
                    )}
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </Modal>

      <DropdownPickerModal
        visible={isBulkWorkTypeOpen}
        title="Select Work Type"
        selectedValue={bulkWorkType}
        options={[
          'Planting',
          'Harvesting & Cutting',
          'Spraying & Fertilizers',
          'Weeding & Cleaning',
          'Tractor Driving & Tillage',
          'Irrigation & Watering',
          'Loading, Unloading & Mandi',
          'General Labour Work',
          'Other Farm Work',
          'Leave / Absent',
        ].map((t) => ({ value: t, label: t, icon: t === 'Leave / Absent' ? 'calendar-outline' : 'construct-outline' }))}
        onSelect={(opt) => {
          setBulkWorkType(opt.value);
          if (opt.value === 'Leave / Absent') {
            setBulkRows((prev) => {
              const next = { ...prev };
              Object.keys(next).forEach((k) => {
                next[k] = { ...next[k], rate: '0', qty: next[k].qty || '1' };
              });
              return next;
            });
          }
        }}
        onClose={() => setIsBulkWorkTypeOpen(false)}
      />

      <DropdownPickerModal
        visible={!!bulkUnitPickerWorkerId}
        title="Select Unit for Today"
        selectedValue={bulkUnitPickerWorkerId ? bulkRows[bulkUnitPickerWorkerId]?.unit : 'Days'}
        options={[
          'Days',
          'Hours',
          'Per Kg',
          'Per Piece',
          'Acre / Kila',
          'Bags / Catt',
          'Quintal / Kg',
          'Trips',
          'Fixed Contract',
        ].map((u) => ({ value: u, label: u, icon: 'scale-outline' }))}
        onSelect={(opt) => {
          if (bulkUnitPickerWorkerId) {
            updateBulkRow(bulkUnitPickerWorkerId, { unit: opt.value });
          }
        }}
        onClose={() => setBulkUnitPickerWorkerId(null)}
      />

      <DropdownPickerModal
        visible={isPaymentWorkerDropdownOpen}
        title="Select Worker for Payment"
        searchable
        searchPlaceholder="Type & search worker..."
        selectedValue={selectedWorkerForPayment?.id}
        options={workers.map((w) => ({
          value: w.id,
          label: w.name,
          badge: (w.pendingBalance ?? 0) > 0 ? `₹${w.pendingBalance}` : undefined,
          icon: 'person',
        }))}
        emptyText="No matching worker found"
        onSelect={(opt) => {
          const w = workers.find((item) => item.id === opt.value);
          if (w) {
            setSelectedWorkerForPayment(w);
            if ((w.pendingBalance ?? 0) > 0) setPaymentAmount(String(w.pendingBalance));
          }
        }}
        onClose={() => setIsPaymentWorkerDropdownOpen(false)}
      />

      <WorkerStatementModal
        workerId={selectedStatementWorkerId}
        onClose={() => setSelectedStatementWorkerId(null)}
        onEditWorkRow={(row) => {
          const wId = selectedStatementWorkerId || '';
          setSelectedStatementWorkerId(null);
          handleOpenEditWork({
            id: row.id,
            workerId: wId,
            workDate: row.date,
            workType: row.workType || row.title || 'Planting',
            unit: row.unit || 'Days',
            quantity: row.quantity ?? 1,
            rate: row.rate ?? row.amount ?? 0,
            totalAmount: row.amount ?? 0,
            cropCycleId: row.cropCycleId || null,
            notes: row.notes || null,
          } as any);
        }}
      />

      {/* Assign & Manage Worker Tasks Modal (Farmer) */}
      <Modal
        visible={!!taskModalWorker}
        transparent
        animationType="slide"
        onRequestClose={() => setTaskModalWorker(null)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 16 }}>
          <View
            style={{
              backgroundColor: colors.cardBg,
              borderRadius: RADIUS.xl,
              borderWidth: 1,
              borderColor: colors.cardBorder,
              padding: 16,
              gap: 10,
              maxWidth: 480,
              width: '100%',
              alignSelf: 'center',
              maxHeight: '85%',
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: 15.5, fontFamily: FONT.extraBold, color: colors.text }}>
                Tasks for {taskModalWorker?.name}
              </Text>
              <TouchableOpacity onPress={() => setTaskModalWorker(null)}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            <TextInput
              style={{
                borderWidth: 1,
                borderColor: colors.cardBorder,
                borderRadius: RADIUS.md,
                paddingHorizontal: 12,
                paddingVertical: 9,
                color: colors.text,
                fontFamily: FONT.medium,
              }}
              placeholder="Task title (e.g. Spray Plot 2)"
              placeholderTextColor={colors.textMuted}
              value={taskTitle}
              onChangeText={setTaskTitle}
            />
            {activeCrops.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 2 }}>
                <TouchableOpacity
                  onPress={() => setTaskCropCycleId(null)}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: RADIUS.pill,
                    borderWidth: 1,
                    borderColor: !taskCropCycleId ? '#7c3aed' : colors.cardBorder,
                    backgroundColor: !taskCropCycleId ? 'rgba(124,58,237,0.14)' : 'transparent',
                  }}
                >
                  <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: !taskCropCycleId ? '#7c3aed' : colors.textMuted }}>
                    General (No Plot)
                  </Text>
                </TouchableOpacity>
                {activeCrops.map((c) => {
                  const sel = taskCropCycleId === c.id;
                  const lbl = c.plot?.name ? `${c.plot.name} (${c.cropName})` : c.cropName;
                  return (
                    <TouchableOpacity
                      key={c.id}
                      onPress={() => setTaskCropCycleId(c.id)}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: RADIUS.pill,
                        borderWidth: 1,
                        borderColor: sel ? '#7c3aed' : colors.cardBorder,
                        backgroundColor: sel ? 'rgba(124,58,237,0.14)' : 'transparent',
                      }}
                    >
                      <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: sel ? '#7c3aed' : colors.textMuted }}>
                        📍 {lbl}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            ) : null}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                style={{
                  flex: 1,
                  borderWidth: 1,
                  borderColor: colors.cardBorder,
                  borderRadius: RADIUS.md,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  color: colors.text,
                  fontFamily: FONT.medium,
                }}
                placeholder="Notes (optional)"
                placeholderTextColor={colors.textMuted}
                value={taskNotes}
                onChangeText={setTaskNotes}
              />
              <DatePickerField
                value={taskDueDate}
                onChange={setTaskDueDate}
                title="Select Task Date"
                style={{
                  width: 138,
                  borderWidth: 1,
                  borderColor: colors.cardBorder,
                  borderRadius: RADIUS.md,
                  paddingHorizontal: 10,
                  paddingVertical: 8,
                }}
              />
            </View>
            <TouchableOpacity
              style={{
                backgroundColor: '#7c3aed',
                borderRadius: RADIUS.md,
                paddingVertical: 10,
                alignItems: 'center',
                opacity: createFarmerTask.isPending ? 0.6 : 1,
              }}
              disabled={createFarmerTask.isPending}
              onPress={async () => {
                if (!taskModalWorker || !taskTitle.trim()) return;
                const linkedCrop = taskCropCycleId ? activeCrops.find((c) => c.id === taskCropCycleId) : undefined;
                await createFarmerTask.mutateAsync({
                  workerId: taskModalWorker.id,
                  title: taskTitle.trim(),
                  notes: taskNotes.trim() || undefined,
                  dueDate: taskDueDate ? `${taskDueDate}T09:00:00` : undefined,
                  asRole: 'FARMER',
                  cropCycleId: linkedCrop?.id,
                  plotId: linkedCrop?.plotId || linkedCrop?.plot?.id,
                  plotName: linkedCrop?.plot?.name,
                  cropName: linkedCrop?.cropName,
                });
                setTaskTitle('');
                setTaskNotes('');
              }}
            >
              <Text style={{ color: '#ffffff', fontFamily: FONT.extraBold, fontSize: 13 }}>
                {createFarmerTask.isPending ? 'Assigning...' : '+ Assign Task'}
              </Text>
            </TouchableOpacity>

            <ScrollView style={{ maxHeight: 260 }} contentContainerStyle={{ gap: 8 }}>
              {farmerWorkerTasks.map((tk) => (
                <View
                  key={tk.id}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    padding: 10,
                    borderRadius: RADIUS.md,
                    borderWidth: 1,
                    borderColor: colors.cardBorder,
                    backgroundColor: tk.status === 'DELAYED' ? 'rgba(239,68,68,0.08)' : undefined,
                  }}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: colors.text }}>{tk.title}</Text>
                    <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: colors.textMuted }}>
                      {new Date(tk.dueDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })} · {tk.status}
                    </Text>
                  </View>
                  {tk.status !== 'DONE' && tk.status !== 'CANCELLED' ? (
                    <TouchableOpacity
                      onPress={() => updateFarmerTaskStatus.mutate({ taskId: tk.id, status: 'CANCELLED' })}
                      style={{ padding: 6 }}
                    >
                      <Ionicons name="close-circle" size={24} color="#dc2626" />
                    </TouchableOpacity>
                  ) : null}
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

/** Professional Multi-Page Worker Statement Modal Component */
export function WorkerStatementModal({
  workerId,
  onClose,
  onEditWorkRow,
}: {
  workerId: string | null;
  onClose: () => void;
  onEditWorkRow?: (row: any) => void;
}) {
  const { colors, isDark } = useExecutiveTheme();
  const styles = getStyles(colors, isDark);
  const { height: windowHeight } = useWindowDimensions();
  const { user } = useAuth();
  const { data: statement, isLoading, isError, refetch } = useLabourWorkerStatement(workerId || undefined);
  const updateWorkMutation = useUpdateWorkEntry();
  const deleteWorkMutation = useDeleteWorkEntry();
  const updatePaymentMutation = useUpdateLabourPayment();
  const deletePaymentMutation = useDeleteLabourPayment();
  const [editingStmtRow, setEditingStmtRow] = useState<any | null>(null);
  const [editStmtDate, setEditStmtDate] = useState('');
  const [editStmtAmount, setEditStmtAmount] = useState('');
  const [editStmtNotes, setEditStmtNotes] = useState('');
  const statementShotRef = useRef<any>(null);
  const [isDownloadingJpg, setIsDownloadingJpg] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

  const worker = statement?.worker;
  const rawTimeline = statement?.timeline || [];
  const totalEarned = statement?.totalEarned ?? 0;
  const totalPaid = statement?.totalPaid ?? 0;
  const pendingBalance = statement?.pendingBalance ?? 0;
  const totalWorkingDays = statement?.totalWorkingDays ?? rawTimeline.filter((e) => e.type === 'WORK' && !String(e.workType || e.title || '').toLowerCase().includes('leave')).length;
  const totalLeaves = statement?.totalLeaves ?? rawTimeline.filter((e) => e.type === 'WORK' && String(e.workType || e.title || '').toLowerCase().includes('leave')).length;

  const farmerName = user?.farmName || user?.name || 'Farm Owner';
  const farmerMobile = user?.farmMobile || user?.mobile || '';
  const farmerVillage = user?.farmAddress || user?.village || '';

  // Backend already returns timeline newest-first with exact chronological runningBalance;
  // preserve backend order (a.idx - b.idx) on same-date ties so the top entry's balance matches pendingBalance.
  const timeline = useMemo(() => {
    return [...rawTimeline]
      .map((item, idx) => ({ item, idx }))
      .sort((a, b) => {
        const diff = new Date(b.item.date).getTime() - new Date(a.item.date).getTime();
        return diff !== 0 ? diff : a.idx - b.idx;
      })
      .map((x) => x.item);
  }, [rawTimeline]);

  // Mini Statement (single A4 JPG): latest entries that fit cleanly in one A4 sheet
  const miniTimeline = useMemo(() => timeline.slice(0, A4_JPG_MAX_ROWS), [timeline]);
  const moreWorkerEntriesText = formatMoreEntriesIndicator(timeline.length, A4_JPG_MAX_ROWS);

  if (!workerId) return null;

  const handleDownloadJpg = async () => {
    if (!statementShotRef.current) return;
    try {
      setIsDownloadingJpg(true);
      if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

      const uri = await captureRef(statementShotRef, {
        format: 'jpg',
        quality: 0.95,
        result: Platform.OS === 'web' ? 'data-uri' : 'tmpfile',
      });

      const fileName = `Worker-Statement-${(worker?.name || 'Worker').replace(/\s+/g, '-')}.jpg`;
      await downloadFileToDevice(uri, fileName, 'image/jpeg');
    } catch (err) {
      console.error('Failed to capture statement JPG:', err);
      Alert.alert('Error', 'Could not download statement JPG image.');
    } finally {
      setIsDownloadingJpg(false);
    }
  };

  const handleShareStatement = async () => {
    if (!statementShotRef.current) return;
    try {
      setIsDownloadingJpg(true);
      if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

      const uri = await captureRef(statementShotRef, {
        format: 'jpg',
        quality: 0.95,
        result: Platform.OS === 'web' ? 'data-uri' : 'tmpfile',
      });

      const fileName = `Worker-Statement-${(worker?.name || 'Worker').replace(/\s+/g, '-')}.jpg`;
      await shareFileToApps(uri, fileName, 'image/jpeg', `${worker?.name || 'Worker'} Statement`, 'Share Statement');
    } catch (err) {
      console.error('Failed to share statement:', err);
      Alert.alert('Error', 'Could not share statement right now.');
    } finally {
      setIsDownloadingJpg(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!worker) return;
    try {
      setIsDownloadingPdf(true);
      if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

      const pdfHtml = generateWorkerStatementPdfHtml({
        workerName: worker.name,
        workerMobile: worker.mobile || '',
        farmerName,
        farmerMobile,
        farmerVillage,
        totalEarned,
        totalPaid,
        pendingBalance,
        timeline,
      });

      if (Platform.OS === 'web') {
        const printWindow = window.open('', '_blank');
        if (printWindow) {
          printWindow.document.write(pdfHtml);
          printWindow.document.close();
          try {
            printWindow.history.replaceState(null, '', '/FarmsKing.in-Generated-Statement');
          } catch {}
          printWindow.document.title = 'FarmsKing.in Generated Statement';
          printWindow.focus();
          setTimeout(() => printWindow.print(), 500);
        }
      } else {
        const { uri } = await Print.printToFileAsync({ html: pdfHtml });
        const pdfName = `Worker-Statement-${(worker?.name || 'Worker').replace(/\s+/g, '-')}.pdf`;
        await downloadFileToDevice(uri, pdfName, 'application/pdf');
      }
    } catch (err) {
      console.error('Failed to generate PDF:', err);
      Alert.alert('Error', 'Could not generate statement PDF.');
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  return (
    <Modal visible={!!workerId} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={[styles.modalCard, { maxWidth: 580, maxHeight: Math.round(windowHeight * 0.92), padding: 12 }]}>
          <View style={styles.modalHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="document-text" size={20} color="#16a34a" />
              <Text style={styles.modalTitle}>Worker Statement</Text>
            </View>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={22} color="#64748b" />
            </TouchableOpacity>
          </View>

          {isLoading ? (
            <ActivityIndicator color="#16a34a" size="large" style={{ marginVertical: 30 }} />
          ) : isError || !worker ? (
            <View style={{ alignItems: 'center', paddingVertical: 28, gap: 10 }}>
              <Ionicons name="alert-circle-outline" size={34} color="#ef4444" />
              <Text style={{ fontSize: 13, fontFamily: FONT.semiBold, color: isDark ? colors.text : '#334155', textAlign: 'center' }}>
                Could not load worker statement. Please try again.
              </Text>
              <TouchableOpacity
                onPress={() => refetch()}
                style={{ backgroundColor: '#16a34a', paddingHorizontal: 18, paddingVertical: 8, borderRadius: RADIUS.md }}
              >
                <Text style={{ color: '#ffffff', fontFamily: FONT.bold, fontSize: 12.5 }}>Retry</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <ScrollView style={{ maxHeight: Math.round(windowHeight * 0.78) }} showsVerticalScrollIndicator={false}>
              {/* Printable Mini Statement Container Captured by ViewShot */}
              <ViewShot
                ref={statementShotRef}
                options={{ format: 'jpg', quality: 0.95 }}
                style={{ backgroundColor: '#ffffff', padding: 6, borderRadius: RADIUS.md }}
              >
                <View
                  style={{
                    backgroundColor: '#ffffff',
                    padding: 12,
                    borderRadius: RADIUS.md,
                    borderWidth: 1,
                    borderColor: '#cbd5e1',
                    aspectRatio: A4_ASPECT_RATIO,
                    justifyContent: 'space-between',
                  }}
                >
                  <View>
                  {/* 1. COMPACT BRAND HEADER: Small Logo + Highlighted WORKER STATEMENT + Date */}
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      borderBottomWidth: 2,
                      borderBottomColor: '#16a34a',
                      paddingBottom: 7,
                      marginBottom: 9,
                      gap: 6,
                    }}
                  >
                    <View style={{ alignItems: 'center' }}>
                      <BrandLogo height={26} useHdQuality useFastBundledOnly dark={false} />
                      <Text style={{ fontSize: 8, fontFamily: FONT.semiBold, color: '#64748b', marginTop: 2 }}>
                        Smart Farming
                      </Text>
                    </View>

                    <View
                      style={{
                        backgroundColor: '#f0fdf4',
                        borderWidth: 1,
                        borderColor: '#86efac',
                        paddingHorizontal: 10,
                        paddingVertical: 3,
                        borderRadius: 999,
                      }}
                    >
                      <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: '#15803d', letterSpacing: 0.5 }}>
                        WORKER STATEMENT
                      </Text>
                    </View>

                    <Text style={{ fontSize: 9, fontFamily: FONT.bold, color: '#475569' }}>
                      {new Date().toLocaleDateString('en-IN')}
                    </Text>
                  </View>

                  {/* 2. FARMER & WORKER DETAILS BOX (SIDE-BY-SIDE, NO FARMER ADDRESS) */}
                  <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
                    <View
                      style={{
                        flex: 1,
                        backgroundColor: '#f0fdf4',
                        paddingVertical: 6,
                        paddingHorizontal: 8,
                        borderRadius: RADIUS.sm,
                        borderWidth: 1,
                        borderColor: '#bbf7d0',
                      }}
                    >
                      <Text style={{ fontSize: 8.5, fontFamily: FONT.extraBold, color: '#15803d', marginBottom: 2 }}>
                        FARMER DETAILS
                      </Text>
                      <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#0f172a' }} numberOfLines={1}>
                        {farmerName}
                      </Text>
                      {farmerMobile ? (
                        <Text style={{ fontSize: 9, fontFamily: FONT.medium, color: '#475569', marginTop: 1 }}>
                          📱 {farmerMobile}
                        </Text>
                      ) : null}
                    </View>

                    <View
                      style={{
                        flex: 1,
                        backgroundColor: '#f8fafc',
                        paddingVertical: 6,
                        paddingHorizontal: 8,
                        borderRadius: RADIUS.sm,
                        borderWidth: 1,
                        borderColor: '#e2e8f0',
                      }}
                    >
                      <Text style={{ fontSize: 8.5, fontFamily: FONT.extraBold, color: '#475569', marginBottom: 2 }}>
                        WORKER DETAILS
                      </Text>
                      <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#0f172a' }} numberOfLines={1}>
                        {worker.name}
                      </Text>
                      {worker.mobile ? (
                        <Text style={{ fontSize: 9, fontFamily: FONT.medium, color: '#475569', marginTop: 1 }}>
                          📱 {worker.mobile}
                        </Text>
                      ) : null}
                    </View>
                  </View>

                  {/* 3. COMPACT PREMIUM SUMMARY METRICS (MAIN HIGHLIGHT ON BALANCE) */}
                  <View style={{ flexDirection: 'row', alignItems: 'stretch', gap: 6, marginBottom: 9 }}>
                    <View
                      style={{
                        flex: 0.9,
                        backgroundColor: '#fff7ed',
                        paddingVertical: 5,
                        paddingHorizontal: 6,
                        borderRadius: RADIUS.sm,
                        borderWidth: 1,
                        borderColor: '#fed7aa',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Text style={{ fontSize: 8.5, fontFamily: FONT.bold, color: '#c2410c' }}>Total Earned</Text>
                      <Text style={{ fontSize: 11.5, fontFamily: FONT.extraBold, color: '#c2410c', marginTop: 1 }}>
                        {formatInr(totalEarned)}
                      </Text>
                    </View>

                    <View
                      style={{
                        flex: 0.9,
                        backgroundColor: '#f0fdf4',
                        paddingVertical: 5,
                        paddingHorizontal: 6,
                        borderRadius: RADIUS.sm,
                        borderWidth: 1,
                        borderColor: '#bbf7d0',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Text style={{ fontSize: 8.5, fontFamily: FONT.bold, color: '#15803d' }}>Total Paid</Text>
                      <Text style={{ fontSize: 11.5, fontFamily: FONT.extraBold, color: '#15803d', marginTop: 1 }}>
                        {formatInr(totalPaid)}
                      </Text>
                    </View>

                    <View
                      style={{
                        flex: 1.25,
                        backgroundColor: pendingBalance > 0 ? '#fef2f2' : '#ecfdf5',
                        paddingVertical: 6,
                        paddingHorizontal: 8,
                        borderRadius: RADIUS.sm,
                        borderWidth: 1.8,
                        borderColor: pendingBalance > 0 ? '#ef4444' : '#16a34a',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 9,
                          fontFamily: FONT.extraBold,
                          color: pendingBalance > 0 ? '#b91c1c' : '#15803d',
                          letterSpacing: 0.3,
                        }}
                      >
                        BALANCE
                      </Text>
                      <Text
                        style={{
                          fontSize: 14.5,
                          fontFamily: FONT.extraBold,
                          color: pendingBalance > 0 ? '#dc2626' : '#16a34a',
                          marginTop: 1,
                        }}
                      >
                        {formatInr(pendingBalance)}
                      </Text>
                    </View>
                  </View>

                  {/* Attendance Summary Strip: Total Working Days & Leaves */}
                  <View style={{ flexDirection: 'row', gap: 6, marginBottom: 9 }}>
                    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: RADIUS.sm, paddingVertical: 4, paddingHorizontal: 8 }}>
                      <Text style={{ fontSize: 9, fontFamily: FONT.bold, color: '#475569' }}>Working Days:</Text>
                      <Text style={{ fontSize: 10.5, fontFamily: FONT.extraBold, color: '#0f172a' }}>{totalWorkingDays}</Text>
                    </View>
                    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, backgroundColor: '#fefce8', borderWidth: 1, borderColor: '#fde047', borderRadius: RADIUS.sm, paddingVertical: 4, paddingHorizontal: 8 }}>
                      <Text style={{ fontSize: 9, fontFamily: FONT.bold, color: '#854d0e' }}>Leaves:</Text>
                      <Text style={{ fontSize: 10.5, fontFamily: FONT.extraBold, color: '#a16207' }}>{totalLeaves}</Text>
                    </View>
                  </View>

                  {/* 4. PREMIUM CLEAR LEDGER TABLE (LATEST ENTRIES FIRST) */}
                  <View style={{ borderWidth: 1, borderColor: '#cbd5e1', borderRadius: RADIUS.sm, overflow: 'hidden' }}>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        backgroundColor: '#1e293b',
                        paddingVertical: 6,
                        paddingHorizontal: 8,
                      }}
                    >
                      <Text style={{ width: 46, fontSize: 9, fontFamily: FONT.bold, color: '#e2e8f0' }} numberOfLines={1}>
                        Date
                      </Text>
                      <Text style={{ flex: 1, fontSize: 9, fontFamily: FONT.bold, color: '#ffffff', paddingRight: 4 }} numberOfLines={1}>
                        Details
                      </Text>
                      <Text style={{ width: 54, fontSize: 9, fontFamily: FONT.bold, color: '#fed7aa', textAlign: 'right' }} numberOfLines={1}>
                        Earned
                      </Text>
                      <Text style={{ width: 50, fontSize: 9, fontFamily: FONT.bold, color: '#bbf7d0', textAlign: 'right' }} numberOfLines={1}>
                        Paid
                      </Text>
                      <Text style={{ width: 58, fontSize: 9, fontFamily: FONT.bold, color: '#ffffff', textAlign: 'right' }} numberOfLines={1}>
                        Balance
                      </Text>
                      <Text style={{ width: 44, fontSize: 9, fontFamily: FONT.bold, color: '#cbd5e1', textAlign: 'right' }} numberOfLines={1}>
                        Edit
                      </Text>
                    </View>

                    {miniTimeline.length === 0 ? (
                      <View style={{ paddingVertical: 14, alignItems: 'center', backgroundColor: '#ffffff' }}>
                        <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#94a3b8' }}>
                          No entries found.
                        </Text>
                      </View>
                    ) : (
                      miniTimeline.map((row, idx) => {
                        const isWork = row.type === 'WORK';
                        const isLeave = isWork && (String(row.workType || row.title || '').toLowerCase().includes('leave') || String(row.workType || row.title || '').toLowerCase() === 'absent');
                        const isEven = idx % 2 === 0;
                        const isUpi = /upi|online|gpay|phonepe|paytm|netbanking/i.test(
                          `${row.notes || ''} ${row.description || ''} ${row.title || ''}`
                        );
                        const paymentText = isUpi ? 'Payment (UPI)' : 'Payment (Cash)';

                        return (
                          <View
                            key={row.id}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              paddingHorizontal: 8,
                              paddingVertical: 5.5,
                              backgroundColor: isLeave ? '#fefce8' : (isEven ? '#ffffff' : '#f8fafc'),
                              borderBottomWidth: idx === miniTimeline.length - 1 ? 0 : 1,
                              borderBottomColor: '#e2e8f0',
                            }}
                          >
                            <Text style={{ width: 46, fontSize: 8.5, fontFamily: FONT.semiBold, color: '#475569' }} numberOfLines={1}>
                              {new Date(row.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                            </Text>

                            <View style={{ flex: 1, paddingRight: 4, minWidth: 0 }}>
                              {isLeave ? (
                                <>
                                  <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#a16207' }} numberOfLines={1}>
                                    Leave / Absent
                                  </Text>
                                  {row.notes && row.notes.trim() ? (
                                    <Text style={{ fontSize: 8.5, fontFamily: FONT.medium, color: '#64748b', marginTop: 1 }} numberOfLines={1}>
                                      ({row.notes.trim()})
                                    </Text>
                                  ) : null}
                                </>
                              ) : isWork ? (
                                <>
                                  <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#0f172a' }} numberOfLines={1}>
                                    {row.quantity != null && row.unit ? `${Number(row.quantity)} ${row.unit}` : row.description || row.title}
                                  </Text>
                                  <Text style={{ fontSize: 8.5, fontFamily: FONT.medium, color: '#64748b', marginTop: 1 }} numberOfLines={1}>
                                    ({(row.notes && row.notes.trim()) ? row.notes.trim() : (row.workType || row.title)})
                                  </Text>
                                </>
                              ) : (
                                <>
                                  <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#0f172a' }} numberOfLines={1}>
                                    {paymentText}
                                  </Text>
                                  {row.notes && row.notes.trim() ? (
                                    <Text style={{ fontSize: 8.5, fontFamily: FONT.medium, color: '#64748b', marginTop: 1 }} numberOfLines={1}>
                                      ({row.notes.trim()})
                                    </Text>
                                  ) : null}
                                </>
                              )}
                            </View>

                            <Text style={{ width: 54, fontSize: 9, fontFamily: FONT.bold, color: '#c2410c', textAlign: 'right' }} numberOfLines={1}>
                              {isWork && !isLeave ? `+${formatInr(row.amount)}` : '—'}
                            </Text>

                            <Text style={{ width: 50, fontSize: 9, fontFamily: FONT.bold, color: '#16a34a', textAlign: 'right' }} numberOfLines={1}>
                              {!isWork ? `-${formatInr(row.amount)}` : '—'}
                            </Text>

                            <Text
                              style={{
                                width: 58,
                                fontSize: 9,
                                fontFamily: FONT.extraBold,
                                color: row.runningBalance > 0 ? '#dc2626' : '#16a34a',
                                textAlign: 'right',
                              }}
                              numberOfLines={1}
                            >
                              ₹{row.runningBalance.toLocaleString('en-IN')}
                            </Text>

                            <View style={{ width: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4 }}>
                              <TouchableOpacity
                                hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                                onPress={() => {
                                  tap();
                                  if (row.type === 'WORK' && onEditWorkRow) {
                                    onEditWorkRow(row);
                                    return;
                                  }
                                  setEditingStmtRow(row);
                                  setEditStmtDate(row.date ? new Date(row.date).toISOString().slice(0, 10) : '');
                                  setEditStmtAmount(String(row.amount ?? ''));
                                  setEditStmtNotes(row.notes || '');
                                }}
                              >
                                <Ionicons name="create-outline" size={13} color="#2563eb" />
                              </TouchableOpacity>
                              <TouchableOpacity
                                hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                                onPress={() => {
                                  tap();
                                  const doDelete = async () => {
                                    try {
                                      if (isWork) await deleteWorkMutation.mutateAsync(row.id);
                                      else await deletePaymentMutation.mutateAsync(row.id);
                                      refetch();
                                    } catch {
                                      Alert.alert('Error', 'Could not delete this entry.');
                                    }
                                  };
                                  if (Platform.OS === 'web') {
                                    if (typeof window !== 'undefined' && window.confirm('Delete this statement entry?')) {
                                      void doDelete();
                                    }
                                  } else {
                                    Alert.alert('Delete Entry', 'Are you sure you want to delete this entry?', [
                                      { text: 'Cancel', style: 'cancel' },
                                      { text: 'Delete', style: 'destructive', onPress: () => void doDelete() },
                                    ]);
                                  }
                                }}
                              >
                                <Ionicons name="trash-outline" size={13} color="#dc2626" />
                              </TouchableOpacity>
                            </View>
                          </View>
                        );
                      })
                    )}
                  </View>
                  </View>

                  <View style={{ marginTop: 6 }}>
                    {moreWorkerEntriesText ? (
                      <View style={{ backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#bfdbfe', borderRadius: 6, paddingVertical: 4, paddingHorizontal: 8, marginBottom: 6, alignItems: 'center' }}>
                        <Text style={{ fontSize: 8.5, fontFamily: FONT.bold, color: '#1d4ed8', textAlign: 'center' }}>
                          {moreWorkerEntriesText}
                        </Text>
                      </View>
                    ) : null}
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 4, borderTopWidth: 1, borderTopColor: '#f1f5f9' }}>
                      <Text style={{ fontSize: 8, fontFamily: FONT.medium, color: '#94a3b8' }}>
                        A4 Statement · Generated via FarmsKing App
                      </Text>
                      <Text style={{ fontSize: 8, fontFamily: FONT.semiBold, color: '#64748b' }}>
                        Showing {miniTimeline.length} of {timeline.length}
                      </Text>
                    </View>
                  </View>
                </View>
              </ViewShot>

              {/* Edit Statement Entry Sub-Modal */}
              <Modal
                visible={Boolean(editingStmtRow)}
                transparent
                animationType="fade"
                onRequestClose={() => setEditingStmtRow(null)}
              >
                <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', alignItems: 'center', padding: 16 }}>
                  <View style={{ width: '100%', maxWidth: 360, backgroundColor: isDark ? '#0b1628' : '#ffffff', borderRadius: 14, padding: 16, gap: 10 }}>
                    <Text style={{ fontSize: 15, fontFamily: FONT.extraBold, color: isDark ? '#ffffff' : '#0f172a' }}>
                      Edit {editingStmtRow?.type === 'WORK' ? 'Work Entry' : 'Payment Entry'}
                    </Text>
                    <View style={{ gap: 4 }}>
                      <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: isDark ? '#94a3b8' : '#475569' }}>Date</Text>
                      <DatePickerField value={editStmtDate} onChange={setEditStmtDate} title="Select Entry Date" />
                    </View>
                    <View style={{ gap: 4 }}>
                      <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: isDark ? '#94a3b8' : '#475569' }}>
                        {editingStmtRow?.type === 'WORK' ? 'Total Wage Amount (₹)' : 'Payment Amount (₹)'}
                      </Text>
                      <TextInput
                        style={{
                          borderWidth: 1,
                          borderColor: isDark ? '#334155' : '#cbd5e1',
                          borderRadius: RADIUS.md,
                          paddingHorizontal: 10,
                          height: 38,
                          fontSize: 13.5,
                          fontFamily: FONT.bold,
                          color: isDark ? '#ffffff' : '#0f172a',
                          backgroundColor: isDark ? '#0f172a' : '#f8fafc',
                        }}
                        keyboardType="numeric"
                        value={editStmtAmount}
                        onChangeText={setEditStmtAmount}
                      />
                    </View>
                    <View style={{ gap: 4 }}>
                      <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: isDark ? '#94a3b8' : '#475569' }}>Notes</Text>
                      <TextInput
                        style={{
                          borderWidth: 1,
                          borderColor: isDark ? '#334155' : '#cbd5e1',
                          borderRadius: RADIUS.md,
                          paddingHorizontal: 10,
                          height: 38,
                          fontSize: 12.5,
                          color: isDark ? '#ffffff' : '#0f172a',
                          backgroundColor: isDark ? '#0f172a' : '#f8fafc',
                        }}
                        placeholder="Optional notes..."
                        placeholderTextColor="#94a3b8"
                        value={editStmtNotes}
                        onChangeText={setEditStmtNotes}
                      />
                    </View>
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                      <TouchableOpacity
                        style={{ flex: 1, paddingVertical: 10, borderRadius: RADIUS.md, backgroundColor: isDark ? '#1e293b' : '#f1f5f9', alignItems: 'center' }}
                        onPress={() => setEditingStmtRow(null)}
                      >
                        <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: isDark ? '#cbd5e1' : '#334155' }}>Cancel</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={{ flex: 1, paddingVertical: 10, borderRadius: RADIUS.md, backgroundColor: '#16a34a', alignItems: 'center' }}
                        disabled={updateWorkMutation.isPending || updatePaymentMutation.isPending}
                        onPress={async () => {
                          if (!editingStmtRow) return;
                          const amt = Number(editStmtAmount);
                          if (isNaN(amt) || amt <= 0) {
                            Alert.alert('Invalid Amount', 'Please enter a valid positive amount.');
                            return;
                          }
                          try {
                            if (editingStmtRow.type === 'WORK') {
                              await updateWorkMutation.mutateAsync({
                                id: editingStmtRow.id,
                                payload: {
                                  workDate: editStmtDate || undefined,
                                  quantity: 1,
                                  rate: amt,
                                  notes: editStmtNotes.trim() || undefined,
                                },
                              });
                            } else {
                              await updatePaymentMutation.mutateAsync({
                                id: editingStmtRow.id,
                                payload: {
                                  paymentDate: editStmtDate || undefined,
                                  amount: amt,
                                  notes: editStmtNotes.trim() || undefined,
                                },
                              });
                            }
                            setEditingStmtRow(null);
                            refetch();
                          } catch {
                            Alert.alert('Error', 'Could not update entry.');
                          }
                        }}
                      >
                        <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: '#ffffff' }}>Save</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              </Modal>

              {/* Action Buttons Row: Download JPG | Download PDF | Share */}
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                <TouchableOpacity
                  style={{
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 5,
                    backgroundColor: '#16a34a',
                    paddingVertical: 10,
                    borderRadius: RADIUS.md,
                  }}
                  activeOpacity={0.8}
                  onPress={handleDownloadJpg}
                  disabled={isDownloadingJpg || isDownloadingPdf}
                >
                  {isDownloadingJpg ? (
                    <ActivityIndicator color="#ffffff" size="small" />
                  ) : (
                    <>
                      <Ionicons name="download-outline" size={15} color="#ffffff" />
                      <Text style={{ color: '#ffffff', fontFamily: FONT.bold, fontSize: 11.5 }}>Download JPG</Text>
                    </>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={{
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 5,
                    backgroundColor: '#0284c7',
                    paddingVertical: 10,
                    borderRadius: RADIUS.md,
                  }}
                  activeOpacity={0.8}
                  onPress={handleDownloadPdf}
                  disabled={isDownloadingJpg || isDownloadingPdf}
                >
                  {isDownloadingPdf ? (
                    <ActivityIndicator color="#ffffff" size="small" />
                  ) : (
                    <>
                      <Ionicons name="document-text-outline" size={15} color="#ffffff" />
                      <Text style={{ color: '#ffffff', fontFamily: FONT.bold, fontSize: 11.5 }}>Download PDF</Text>
                    </>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={{
                    flex: 0.75,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 4,
                    backgroundColor: '#7c3aed',
                    paddingVertical: 10,
                    borderRadius: RADIUS.md,
                  }}
                  activeOpacity={0.8}
                  onPress={handleShareStatement}
                  disabled={isDownloadingJpg || isDownloadingPdf}
                >
                  <Ionicons name="share-social-outline" size={15} color="#ffffff" />
                  <Text style={{ color: '#ffffff', fontFamily: FONT.bold, fontSize: 11.5 }}>Share</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

// PDF HTML Generator Function
function generateWorkerStatementPdfHtml({
  workerName,
  workerMobile,
  farmerName,
  farmerMobile,
  farmerVillage,
  totalEarned,
  totalPaid,
  pendingBalance,
  timeline,
}: {
  workerName: string;
  workerMobile: string;
  farmerName: string;
  farmerMobile: string;
  farmerVillage: string;
  totalEarned: number;
  totalPaid: number;
  pendingBalance: number;
  timeline: any[];
}) {
  const itemsPerPage = 22;
  const pageCount = Math.max(1, Math.ceil(timeline.length / itemsPerPage));

  let pagesHtml = '';

  for (let p = 0; p < pageCount; p++) {
    const pageItems = timeline.slice(p * itemsPerPage, (p + 1) * itemsPerPage);
    const isLastPage = p === pageCount - 1;

    pagesHtml += `
      <div style="page-break-after: ${isLastPage ? 'auto' : 'always'}; padding: 12px 14px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a;">
        <!-- Compact Header -->
        <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #16a34a; padding-bottom: 6px; margin-bottom: 8px;">
          <div style="min-width: 65px;"></div>
          <div style="background: #f0fdf4; border: 1px solid #86efac; padding: 3px 12px; border-radius: 999px; font-size: 11px; font-weight: 800; color: #15803d; letter-spacing: 0.4px;">WORKER STATEMENT</div>
          <div style="text-align: right; font-size: 9.5px; font-weight: 700; color: #334155;">Date: ${new Date().toLocaleDateString('en-IN')}</div>
        </div>

        <!-- Farmer & Worker Info Box (No Farmer Address) -->
        <div style="display: flex; gap: 8px; margin-bottom: 8px;">
          <div style="flex: 1; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 6px; padding: 6px 8px;">
            <p style="margin: 0 0 2px 0; font-size: 8.5px; font-weight: 800; color: #15803d; text-transform: uppercase;">Farmer Details</p>
            <p style="margin: 0; font-size: 11px; font-weight: 700; color: #0f172a;">${farmerName}</p>
            ${farmerMobile ? `<p style="margin: 1px 0 0 0; font-size: 9px; color: #475569;">📱 ${farmerMobile}</p>` : ''}
          </div>

          <div style="flex: 1; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 6px 8px;">
            <p style="margin: 0 0 2px 0; font-size: 8.5px; font-weight: 800; color: #475569; text-transform: uppercase;">Worker Details</p>
            <p style="margin: 0; font-size: 11px; font-weight: 700; color: #0f172a;">${workerName}</p>
            ${workerMobile ? `<p style="margin: 1px 0 0 0; font-size: 9px; color: #475569;">📱 ${workerMobile}</p>` : ''}
          </div>
        </div>

        <!-- Financial Summary Banner (Highlight Balance) -->
        <div style="display: flex; gap: 6px; margin-bottom: 8px;">
          <div style="flex: 0.9; background: #fff7ed; border: 1px solid #fed7aa; border-radius: 6px; padding: 5px; text-align: center;">
            <p style="margin: 0; font-size: 8.5px; font-weight: 700; color: #c2410c;">Total Earned</p>
            <p style="margin: 2px 0 0 0; font-size: 11.5px; font-weight: 800; color: #c2410c;">₹${totalEarned.toLocaleString('en-IN')}</p>
          </div>
          <div style="flex: 0.9; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 6px; padding: 5px; text-align: center;">
            <p style="margin: 0; font-size: 8.5px; font-weight: 700; color: #15803d;">Total Paid</p>
            <p style="margin: 2px 0 0 0; font-size: 11.5px; font-weight: 800; color: #15803d;">₹${totalPaid.toLocaleString('en-IN')}</p>
          </div>
          <div style="flex: 1.25; background: ${pendingBalance > 0 ? '#fef2f2' : '#ecfdf5'}; border: 2px solid ${pendingBalance > 0 ? '#ef4444' : '#16a34a'}; border-radius: 6px; padding: 5px; text-align: center;">
            <p style="margin: 0; font-size: 9px; font-weight: 800; color: ${pendingBalance > 0 ? '#b91c1c' : '#15803d'};">BALANCE</p>
            <p style="margin: 2px 0 0 0; font-size: 14px; font-weight: 800; color: ${pendingBalance > 0 ? '#dc2626' : '#16a34a'};">
              ₹${pendingBalance.toLocaleString('en-IN')}
            </p>
          </div>
        </div>

        <!-- Ledger Table -->
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 8px; border: 1px solid #cbd5e1; border-radius: 6px; overflow: hidden;">
          <thead>
            <tr style="background: #1e293b; color: #ffffff; font-size: 9.5px; font-weight: 700; text-align: left;">
              <th style="padding: 5px 6px; width: 65px;">Date</th>
              <th style="padding: 5px 6px;">Particulars</th>
              <th style="padding: 5px 6px; text-align: right; color: #ffedd5; width: 75px;">Earned (+)</th>
              <th style="padding: 5px 6px; text-align: right; color: #bbf7d0; width: 75px;">Paid (-)</th>
              <th style="padding: 5px 6px; text-align: right; width: 80px;">Balance</th>
            </tr>
          </thead>
          <tbody>
            ${
              pageItems.length === 0
                ? `<tr><td colspan="5" style="text-align: center; padding: 12px; color: #94a3b8; font-size: 10px;">No entries recorded</td></tr>`
                : pageItems
                    .map((item, idx) => {
                      const isWork = item.type === 'WORK';
                      const bg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
                      const formattedDate = new Date(item.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
                      const isUpi = /upi|online|gpay|phonepe|paytm|netbanking/i.test(
                        `${item.notes || ''} ${item.description || ''} ${item.title || ''}`
                      );
                      const paymentText = isUpi ? 'Payment (UPI)' : 'Payment (Cash)';

                      return `
                        <tr style="background: ${bg}; border-bottom: 1px solid #e2e8f0; font-size: 9.5px;">
                          <td style="padding: 4px 6px; color: #475569; font-weight: 600;">${formattedDate}</td>
                          <td style="padding: 4px 6px;">
                            ${
                              isWork
                                ? `<div style="font-weight: 700; color: #0f172a;">${item.quantity != null && item.unit ? `${Number(item.quantity)} ${item.unit}` : item.description || item.title}</div><div style="font-size: 8.5px; color: #64748b; margin-top: 1px;">(${(item.notes && item.notes.trim()) ? item.notes.trim() : (item.workType || item.title)})</div>`
                                : `<div style="font-weight: 700; color: #0f172a;">${paymentText}</div>${item.notes && item.notes.trim() ? `<div style="font-size: 8.5px; color: #64748b; margin-top: 1px;">(${item.notes.trim()})</div>` : ''}`
                            }
                          </td>
                          <td style="padding: 4px 6px; text-align: right; font-weight: 700; color: #c2410c;">
                            ${isWork ? `+₹${item.amount.toLocaleString('en-IN')}` : '—'}
                          </td>
                          <td style="padding: 4px 6px; text-align: right; font-weight: 700; color: #16a34a;">
                            ${!isWork ? `-₹${item.amount.toLocaleString('en-IN')}` : '—'}
                          </td>
                          <td style="padding: 4px 6px; text-align: right; font-weight: 800; color: ${item.runningBalance > 0 ? '#dc2626' : '#16a34a'};">
                            ₹${item.runningBalance.toLocaleString('en-IN')}
                          </td>
                        </tr>
                      `;
                    })
                    .join('')
            }
          </tbody>
        </table>

        <!-- Page Footer -->
        <div style="display: flex; justify-content: space-between; align-items: center; border-top: 1px solid #e2e8f0; padding-top: 5px; font-size: 8px; color: #64748b;">
          <div><strong>FarmsKing.in</strong> Generated Statement</div>
          <div>Page ${p + 1} of ${pageCount}</div>
        </div>
      </div>
    `;
  }

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <title>FarmsKing.in Generated Statement</title>
        <style>
          @page {
            size: A4 portrait;
            margin: 12mm 15mm;
            @bottom-left {
              content: "FarmsKing.in Generated Statement";
              font-size: 8pt;
              color: #64748b;
            }
          }
          * { box-sizing: border-box; }
          body { margin: 0; padding: 0; background: #ffffff; }
        </style>
      </head>
      <body>
        ${pagesHtml}
      </body>
    </html>
  `;
}

const getStyles = (colors: any, isDark: boolean) => StyleSheet.create({
  container: { flex: 1, gap: 8 },
  summaryCard: {
    backgroundColor: isDark ? colors.cardBg : '#ffffff',
    borderRadius: RADIUS.lg,
    padding: 10,
    borderWidth: 1,
    borderColor: isDark ? colors.cardBorder : '#e2e8f0',
    gap: 8,
  },
  summaryTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  summaryIconBg: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: isDark ? 'rgba(22, 163, 74, 0.2)' : '#f0fdf4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryTitle: { fontSize: 13, fontFamily: FONT.extraBold, color: isDark ? colors.text : '#0f172a' },
  summarySubtitle: { fontSize: 10.5, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#64748b' },
  addWorkerTopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#16a34a',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  addWorkerTopBtnText: { fontSize: 11, fontFamily: FONT.bold, color: '#ffffff' },
  metricsRow: {
    flexDirection: 'row',
    backgroundColor: isDark ? '#0b1329' : '#f8fafc',
    borderRadius: RADIUS.md,
    padding: 6,
    borderWidth: 1,
    borderColor: isDark ? colors.cardBorder : '#f1f5f9',
    gap: 6,
  },
  metricItem: { flex: 1, alignItems: 'center' },
  metricLabel: { fontSize: 9.5, fontFamily: FONT.bold, color: isDark ? colors.textMuted : '#64748b' },
  metricValue: { fontSize: 12.5, fontFamily: FONT.extraBold, marginTop: 1 },
  quickActionRow: { flexDirection: 'row', gap: 6 },
  quickActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  quickActionBtnText: { fontSize: 11.5, fontFamily: FONT.bold },
  subTabRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: isDark ? 'rgba(0, 0, 0, 0.45)' : '#f1f5f9',
    borderRadius: RADIUS.lg,
    padding: 4,
    borderWidth: isDark ? 1 : 0,
    borderColor: isDark ? colors.cardBorder : 'transparent',
    gap: 4,
  },
  subTabChip: {
    flex: 1,
    minWidth: 96,
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: RADIUS.md,
  },
  subTabChipActive: { backgroundColor: '#16a34a' },
  subTabText: { flexShrink: 1, fontSize: 11, fontFamily: FONT.bold, color: isDark ? colors.textMuted : '#475569' },
  subTabTextActive: { color: '#ffffff' },
  emptyCard: {
    backgroundColor: isDark ? colors.cardBg : '#ffffff',
    borderRadius: RADIUS.lg,
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: isDark ? colors.cardBorder : '#e2e8f0',
  },
  emptyTitle: { fontSize: 13, fontFamily: FONT.bold, color: isDark ? colors.text : '#334155' },
  emptySub: { fontSize: 11, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#94a3b8', textAlign: 'center', maxWidth: 300 },
  emptyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#16a34a',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    marginTop: 4,
  },
  emptyBtnText: { fontSize: 11.5, fontFamily: FONT.bold, color: '#ffffff' },
  workerCard: {
    backgroundColor: isDark ? colors.cardBg : '#ffffff',
    borderRadius: RADIUS.md,
    padding: 9,
    borderWidth: 1,
    borderColor: isDark ? colors.cardBorder : '#e2e8f0',
    gap: 6,
  },
  workerCardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  workerName: { fontSize: 13.5, fontFamily: FONT.extraBold, color: isDark ? colors.text : '#0f172a' },
  workerMeta: { fontSize: 10.5, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#64748b' },
  balanceBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: RADIUS.pill, borderWidth: 1, borderColor: '#fecdd3' },
  balanceBadgeText: { fontSize: 10.5, fontFamily: FONT.extraBold },
  workerMetricsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: isDark ? '#0b1329' : '#f8fafc',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: RADIUS.sm,
  },
  workerMetricText: { fontSize: 10.5, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#475569' },
  workerActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: isDark ? colors.cardBorder : '#f1f5f9',
    paddingTop: 6,
  },
  workerActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    borderRightWidth: 1,
    borderRightColor: isDark ? colors.cardBorder : '#f1f5f9',
    paddingVertical: 3,
  },
  workerActionText: { fontSize: 10.5, fontFamily: FONT.bold },
  itemCard: {
    backgroundColor: isDark ? colors.cardBg : '#ffffff',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: isDark ? colors.cardBorder : '#e2e8f0',
    gap: 6,
  },
  itemCardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  itemWorkerName: { fontSize: 13, fontFamily: FONT.bold, color: isDark ? colors.text : '#0f172a' },
  itemDate: { fontSize: 11, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#94a3b8' },
  itemCardBody: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  itemType: { fontSize: 12.5, fontFamily: FONT.bold, color: '#ea580c' },
  itemQtyRate: { fontSize: 11.5, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#64748b', marginTop: 1 },
  itemAmount: { fontSize: 15, fontFamily: FONT.extraBold, color: '#c2410c' },
  itemNotes: { fontSize: 11, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#64748b', marginTop: 4 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.md,
  },
  modalCard: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: isDark ? colors.cardBg : '#ffffff',
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    gap: 8,
    borderWidth: isDark ? 1 : 0,
    borderColor: isDark ? colors.cardBorder : 'transparent',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: isDark ? colors.cardBorder : '#f1f5f9',
    paddingBottom: 8,
  },
  modalTitle: { fontSize: 15, fontFamily: FONT.extraBold, color: isDark ? colors.text : '#0f172a' },
  label: { fontSize: 11.5, fontFamily: FONT.bold, color: isDark ? colors.textMuted : '#334155', marginTop: 8, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: isDark ? colors.cardBorder : '#cbd5e1',
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    fontFamily: FONT.medium,
    backgroundColor: isDark ? '#0b1329' : '#f8fafc',
    color: isDark ? colors.text : '#0f172a',
  },
  pickerChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: isDark ? colors.cardBorder : '#e2e8f0',
    backgroundColor: isDark ? '#0b1329' : '#f8fafc',
  },
  pickerChipActive: { backgroundColor: '#16a34a', borderColor: '#16a34a' },
  pickerChipText: { fontSize: 11.5, fontFamily: FONT.bold, color: isDark ? colors.textMuted : '#475569' },
  pickerChipTextActive: { color: '#ffffff' },
  calcBox: {
    backgroundColor: isDark ? 'rgba(234, 88, 12, 0.12)' : '#fff7ed',
    borderRadius: RADIUS.md,
    padding: 8,
    borderWidth: 1,
    borderColor: isDark ? 'rgba(234, 88, 12, 0.3)' : '#ffedd5',
    marginTop: 8,
  },
  calcTitle: { fontSize: 10.5, fontFamily: FONT.bold, color: isDark ? '#fb923c' : '#9a3412' },
  calcValue: { fontSize: 12.5, fontFamily: FONT.extraBold, color: isDark ? '#fdba74' : '#c2410c', marginTop: 1 },
  errorText: { color: '#dc2626', fontSize: 11.5, fontFamily: FONT.bold, marginTop: 4 },
  modalActionRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  cancelBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: isDark ? colors.cardBorder : '#cbd5e1',
    borderRadius: RADIUS.md,
  },
  cancelBtnText: { color: isDark ? colors.textMuted : '#475569', fontFamily: FONT.bold, fontSize: 13 },
  saveBtn: {
    flex: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#16a34a',
    borderRadius: RADIUS.md,
  },
  saveBtnText: { color: '#ffffff', fontFamily: FONT.bold, fontSize: 13 },
  statementWorkerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: isDark ? '#0b1329' : '#f8fafc',
    padding: 10,
    borderRadius: RADIUS.md,
    marginBottom: 10,
  },
  statementWorkerName: { fontSize: 15, fontFamily: FONT.extraBold, color: isDark ? colors.text : '#0f172a' },
  statementWorkerMeta: { fontSize: 11, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#64748b', marginTop: 2 },
  callSmallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#16a34a',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  callSmallBtnText: { fontSize: 11, fontFamily: FONT.bold, color: '#ffffff' },
  statementMetricsBox: {
    flexDirection: 'row',
    backgroundColor: isDark ? '#0b1329' : '#ffffff',
    borderWidth: 1,
    borderColor: isDark ? colors.cardBorder : '#e2e8f0',
    borderRadius: RADIUS.md,
    padding: 8,
    marginBottom: 12,
  },
  statementMetricItem: { flex: 1, alignItems: 'center' },
  statementMetricLabel: { fontSize: 9.5, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#64748b' },
  statementMetricVal: { fontSize: 12.5, fontFamily: FONT.extraBold, marginTop: 2 },
  ledgerHeaderRow: {
    flexDirection: 'row',
    backgroundColor: isDark ? '#1e293b' : '#f1f5f9',
    padding: 6,
    borderRadius: RADIUS.xs,
    marginBottom: 4,
  },
  ledgerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: isDark ? colors.cardBorder : '#f1f5f9',
  },
  ledgerParticulars: { fontSize: 11.5, fontFamily: FONT.bold, color: isDark ? colors.text : '#0f172a' },
  ledgerNotes: { fontSize: 10, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#64748b' },
  ledgerVal: { fontSize: 11, fontFamily: FONT.bold, textAlign: 'right' },
  emptyLedgerBox: { padding: 20, alignItems: 'center' },
  emptyLedgerText: { fontSize: 12, color: isDark ? colors.textMuted : '#94a3b8', fontFamily: FONT.medium },
  shareWaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#25D366',
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    marginTop: 12,
  },
  shareWaBtnText: { color: '#ffffff', fontSize: 12.5, fontFamily: FONT.bold },
});
