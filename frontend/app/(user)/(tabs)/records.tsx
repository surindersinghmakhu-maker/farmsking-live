import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import * as AppStorage from '@/src/lib/storage';
// Updated Records Screen with Sales tab label & syntax fix
const stripCropBrackets = (name?: string | null): string =>
  String(name || '').replace(/\s*\([^)]*\)/g, '').trim();
import {
  ActivityIndicator,
  Alert,
  Animated,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
 RefreshControl } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CommissionHisabSection } from '@/src/components/CommissionHisabSection';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from '@/src/utils/haptics';
import ViewShot from 'react-native-view-shot';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '@/src/store/auth-context';
import { showAlert } from '@/src/utils/crossPlatformAlert';
import { UniversalVoucherSlipModal, UniversalVoucherData } from '@/src/components/UniversalVoucherSlip';
import { UniversalStatementModal, RawStatementEntry } from '@/src/components/UniversalStatementModal';
import { DropdownPickerModal } from '@/src/components/DropdownPickerModal';
import { useFarms } from '@/src/hooks/useFarms';
import { usePlotsForFarm } from '@/src/hooks/usePlots';
import { useCreateExpense, useUpdateExpense, useExpenseCategories, useExpensesForFarm } from '@/src/hooks/useExpenses';
import { useCrops, CropSaleRecord } from '@/src/store/crops-context';
import { useMyCrops } from '@/src/hooks/useCrops';
import { useParties, useCreateParty, usePartyStatement, useRecordSaleLedger, useRecordPaymentReceived, useRecordPaymentMade, useUpdatePartyLedgerEntry, useLinkedOppositeAccounts, useLinkedOppositeStatement } from '@/src/hooks/useParties';
import type { LinkedOppositeAccount } from '@/src/api/parties.api';
import { useCreateSaleBill, useDeleteSaleBill, useFetchSaleBill, useMySaleBillCount, useUpdateSaleBill, useSaleBills } from '@/src/hooks/useSaleBills';
import * as saleBillsApi from '@/src/api/saleBills.api';
import { useFetchPaymentReceipt, useMyPaymentReceiptCount, usePaymentHistory } from '@/src/hooks/usePaymentReceipts';
import { useFarmerPlan } from '@/src/hooks/useFarmerPlan';
import { useAccountsAccess } from '@/src/hooks/useAccountsAccess';
import { PartyPicker } from '@/src/components/PartyPicker';
import { DatePickerField } from '@/src/components/DatePickerField';
import { PaymentVoucherModal, type VoucherType } from '@/src/components/PaymentVoucherModal';
import { LabourManagementSection } from '@/src/components/LabourManagementSection';
import { AllPartiesSection } from '@/src/components/AllPartiesSection';
import { Avatar } from '@/src/components/Avatar';
import { buildPartyLedgerRows, PopulatedLedgerEntry } from '@/src/utils/partyLedger';
import { ProfessionalOverviewView } from '@/src/components/ProfessionalOverviewView';
import { PaymentMode } from '@/src/types/api';
import { useLabourWorkers } from '@/src/hooks/useLabour';
import {
  BillPreview,
  PaymentReceiptPreview,
  useShareBillAsJpg,
  type SaleCartItem,
  type SavedSaleInvoice,
  type PaymentReceiptData,
} from '@/src/components/SaleBillPreview';
import { Party } from '@/src/types/api';
import { getExpenseCategoryIcon } from '@/src/constants/expenseCategoryIcons';
import { formatInr } from '@/src/utils/formatInr';
import { formatDateDDMMYYYY } from '@/src/utils/formatDate';
import { RoleThemes } from '@/constants/Colors';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { useLanguage } from '@/src/store/language-context';
import { usePullToRefresh } from '@/src/hooks/usePullToRefresh';
import { showAppToast } from '@/src/components/GlobalToastHost';

const theme = RoleThemes.FARMER;

const tap = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};

function todayIso() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getCleanIsoDate(dateStr?: string): string {
  if (!dateStr) return todayIso();
  const str = String(dateStr).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    return str.slice(0, 10);
  }
  if (/^\d{1,2}\/\d{1,2}\/\d{4}/.test(str)) {
    const parts = str.split('/');
    const day = parts[0].padStart(2, '0');
    const month = parts[1].padStart(2, '0');
    const year = parts[2];
    return `${year}-${month}-${day}`;
  }
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    const year = parsed.getFullYear();
    const month = String(parsed.getMonth() + 1).padStart(2, '0');
    const day = String(parsed.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  return str;
}

// Individual Agricultural Work & Farming Expense Categories
export const COMBINED_EXPENSE_CATEGORIES = [
  {
    id: 'cat_cultivation',
    key: 'cultivation',
    labelEn: 'Cultivation & Tillage',
    labelPa: 'ਵਹਾਈ ਤੇ ਜ਼ਮੀਨ ਤਿਆਰੀ',
    labelHi: 'जुताई और खेत की तैयारी',
    icon: 'build-outline',
  },
  {
    id: 'cat_sowing_seeds',
    key: 'sowing_seeds',
    labelEn: 'Seeds & Sowing',
    labelPa: 'ਬੀਜ ਤੇ ਬਿਜਾਈ',
    labelHi: 'बीज और बुवाई',
    icon: 'leaf-outline',
  },
  {
    id: 'cat_fertilizer',
    key: 'fertilizer',
    labelEn: 'Fertilizers & FYM Manure',
    labelPa: 'ਖਾਦ ਤੇ ਰੂੜੀ',
    labelHi: 'खाद और उर्वरक',
    icon: 'flask-outline',
  },
  {
    id: 'cat_crop_care',
    key: 'crop_care',
    labelEn: 'Crop Care & Protection',
    labelPa: 'ਫਸਲ ਸੰਭਾਲ ਤੇ ਸੁਰੱਖਿਆ',
    labelHi: 'फसल देखभाल और सुरक्षा',
    icon: 'medkit-outline',
  },
  {
    id: 'cat_irrig_power',
    key: 'irrigation_power',
    labelEn: 'Irrigation, Diesel & Electricity',
    labelPa: 'ਸਿੰਚਾਈ, ਡੀਜ਼ਲ ਤੇ ਬਿਜਲੀ',
    labelHi: 'सिंचाई, डीजल और बिजली',
    icon: 'water-outline',
  },
  {
    id: 'cat_spray_pest',
    key: 'spray_pesticide',
    labelEn: 'Spray & Pesticides',
    labelPa: 'ਸਪਰੇਅ ਤੇ ਦਵਾਈਆਂ',
    labelHi: 'स्प्रे और कीटनाशक',
    icon: 'shield-checkmark-outline',
  },
  {
    id: 'cat_labour',
    key: 'labour',
    labelEn: 'Labour & Daily Wages',
    labelPa: 'ਲੇਬਰ ਤੇ ਦਿਹਾੜੀ',
    labelHi: 'मजदूरी और दिहाड़ी',
    icon: 'people-outline',
  },
  {
    id: 'cat_machinery',
    key: 'machinery_equipment',
    labelEn: 'Machinery & Tractor Rent',
    labelPa: 'ਮਸ਼ੀਨਰੀ ਤੇ ਟਰੈਕਟਰ ਕਿਰਾਇਆ',
    labelHi: 'मशीनरी और ट्रैक्टर किराया',
    icon: 'construct-outline',
  },
  {
    id: 'cat_harvesting',
    key: 'harvesting',
    labelEn: 'Harvesting & Threshing',
    labelPa: 'ਵਾਢੀ ਤੇ ਥ੍ਰੈਸ਼ਿੰਗ',
    labelHi: 'कटाई और थ्रेशिंग',
    icon: 'cut-outline',
  },
  {
    id: 'cat_transport',
    key: 'transport',
    labelEn: 'Transport & Freight',
    labelPa: 'ਢੁਆਈ ਤੇ ਕਿਰਾਇਆ',
    labelHi: 'परिवहन और भाड़ा',
    icon: 'bus-outline',
  },
  {
    id: 'cat_mandi_pack',
    key: 'mandi_packing',
    labelEn: 'Packing & Mandi Charges',
    labelPa: 'ਪੈਕਿੰਗ ਤੇ ਮੰਡੀ ਖਰਚੇ',
    labelHi: 'पैकिंग और मंडी खर्च',
    icon: 'cube-outline',
  },
  {
    id: 'cat_other',
    key: 'other',
    labelEn: 'Other Farm Expenses',
    labelPa: 'ਹੋਰ ਖੇਤੀ ਖਰਚੇ',
    labelHi: 'अन्य खेती खर्च',
    icon: 'ellipsis-horizontal-outline',
  },
];

const LABOUR_WORK_TYPES = [
  { id: 'harvesting', label: '🌾 Harvesting' },
  { id: 'sowing', label: '🌱 Sowing & Planting' },
  { id: 'weeding', label: '🌿 Weeding' },
  { id: 'spraying', label: '🧴 Spraying' },
  { id: 'loading', label: '📦 Packing & Loading' },
  { id: 'irrigation', label: '💧 Irrigation' },
  { id: 'general', label: '🚜 General Labour' },
];

export default function RecordsScreen() {
  const { refreshing, onRefresh } = usePullToRefresh();
  const { colors, isDark } = useExecutiveTheme();
  const { t, language } = useLanguage();
  const { width } = useWindowDimensions();
  const isMobile = width < 600;
  const { user } = useAuth();
  const { isAccountsLocked, promptAddCropForAccounts } = useAccountsAccess();
  const deactivatedRoles = Array.isArray((user as any)?.deactivatedRoles) ? (user as any).deactivatedRoles : [];
  const activeUserRoles = [user?.role, ...(Array.isArray(user?.roles) ? user.roles : [])].filter(
    (r) => r && !deactivatedRoles.includes(r),
  );
  const isSupervisor = activeUserRoles.includes('SUPERVISOR' as any) && !activeUserRoles.includes('FARMER' as any);
  const supervisorConfig = (user?.supervisorFeaturesConfig as any) || {};

  const canViewSales = !isSupervisor || !user?.employerFarmerId || Boolean(supervisorConfig.sales?.view || supervisorConfig.sales?.entry);
  const canAddSales = !isSupervisor || !user?.employerFarmerId || Boolean(supervisorConfig.sales?.entry);

  const canViewExpenses = !isSupervisor || !user?.employerFarmerId || Boolean(supervisorConfig.purchases?.view || supervisorConfig.purchases?.entry);
  const canAddExpenses = !isSupervisor || !user?.employerFarmerId || Boolean(supervisorConfig.purchases?.entry);

  const canViewLabour = !isSupervisor || !user?.employerFarmerId || Boolean(supervisorConfig.labour?.view || supervisorConfig.labour?.entry);
  const canAddLabour = !isSupervisor || !user?.employerFarmerId || Boolean(supervisorConfig.labour?.entry);

  const canViewParties = !isSupervisor || !user?.employerFarmerId || Boolean(supervisorConfig.sales?.view || supervisorConfig.purchases?.view);

  const initialRecordType = isSupervisor && user?.employerFarmerId
    ? canViewSales ? 'SALES' : canViewExpenses ? 'EXPENSES' : (canViewLabour || canViewParties) ? 'KHATA' : 'OVERVIEW'
    : 'OVERVIEW';

  const [recordType, setRecordType] = useState<'OVERVIEW' | 'SALES' | 'EXPENSES' | 'KHATA'>(initialRecordType);
  const [khataSubView, setKhataSubView] = useState<'PAYMENTS' | 'ALL_PARTIES' | 'WORKERS' | 'HISTORY'>(
    isSupervisor && user?.employerFarmerId && !canViewSales && !canViewExpenses && canViewLabour ? 'WORKERS' : 'PAYMENTS'
  );
  const [selectedLinkedAccount, setSelectedLinkedAccount] = useState<LinkedOppositeAccount | null>(null);
  const { data: linkedAccountsData } = useLinkedOppositeAccounts(Boolean(user));
  const { data: linkedStatementData, isLoading: isLoadingLinkedStatement } = useLinkedOppositeStatement(
    selectedLinkedAccount?.sourceType,
    selectedLinkedAccount?.id,
  );

  // Payment & Receipt History filter state (Current Month MMM-YYYY + Custom Date Range)
  const historyMonthOptions = useMemo(() => {
    const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const opts: Array<{ key: string; label: string; fromDate: string; toDate: string }> = [];
    const now = new Date();
    for (let i = 0; i < 18; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const yr = d.getFullYear();
      const mo = d.getMonth();
      const lastDay = new Date(yr, mo + 1, 0).getDate();
      const pad = (n: number) => String(n).padStart(2, '0');
      const label = `${MONTHS[mo]}-${yr}`;
      opts.push({
        key: label,
        label,
        fromDate: `${yr}-${pad(mo + 1)}-01`,
        toDate: `${yr}-${pad(mo + 1)}-${pad(lastDay)}`,
      });
    }
    return opts;
  }, []);
  const [historyFilterKey, setHistoryFilterKey] = useState<string>(() => {
    const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const now = new Date();
    return `${MONTHS[now.getMonth()]}-${now.getFullYear()}`;
  });
  const [showHistoryFilterPicker, setShowHistoryFilterPicker] = useState(false);
  const [historyStatementFilter, setHistoryStatementFilter] = useState<'ALL' | 'IN' | 'OUT'>('ALL');
  const [historyCustomFrom, setHistoryCustomFrom] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10));
  const [historyCustomTo, setHistoryCustomTo] = useState(() => new Date().toISOString().slice(0, 10));

  const activeHistoryRange = useMemo(() => {
    if (historyFilterKey === 'CUSTOM') {
      return { fromDate: historyCustomFrom, toDate: historyCustomTo };
    }
    const found = historyMonthOptions.find((m) => m.key === historyFilterKey) || historyMonthOptions[0];
    return { fromDate: found.fromDate, toDate: found.toDate };
  }, [historyFilterKey, historyCustomFrom, historyCustomTo, historyMonthOptions]);

  const {
    data: paymentHistoryData,
    isLoading: isLoadingHistory,
    isRefetching: isRefetchingHistory,
    refetch: refetchHistory,
  } = usePaymentHistory(activeHistoryRange, Boolean(user) && recordType === 'KHATA' && khataSubView === 'HISTORY');
  const [showSaleMoreDetails, setShowSaleMoreDetails] = useState(false);
  const [showExpenseMoreDetails, setShowExpenseMoreDetails] = useState(false);
  const [autoOpenBulkSheet, setAutoOpenBulkSheet] = useState(false);

  // Liquid sliding indicator pill for Accounts subtabs
  const tabSlideAnim = useRef(new Animated.Value(0)).current;
  const tabWidthAnim = useRef(new Animated.Value(0)).current;
  const tabLayouts = useRef<{ [key: string]: { x: number; width: number } }>({});

  const handleTabLayout = (key: string, layout: { x: number; width: number }) => {
    tabLayouts.current[key] = layout;
    if (recordType === key) {
      tabSlideAnim.setValue(layout.x);
      tabWidthAnim.setValue(layout.width);
    }
  };

  useEffect(() => {
    const layout = tabLayouts.current[recordType];
    if (layout) {
      Animated.parallel([
        Animated.spring(tabSlideAnim, {
          toValue: layout.x,
          friction: 9,
          tension: 65,
          useNativeDriver: false,
        }),
        Animated.spring(tabWidthAnim, {
          toValue: layout.width,
          friction: 9,
          tension: 65,
          useNativeDriver: false,
        }),
      ]).start();
    }
  }, [recordType]);

  const { data: farms, isLoading: farmsLoading } = useFarms();
  const [selectedFarmId, setSelectedFarmId] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!selectedFarmId && farms && farms.length > 0) {
      setSelectedFarmId(farms[0].id);
    }
  }, [farms, selectedFarmId]);

  const { data: apiCategories } = useExpenseCategories();
  const { data: plots } = usePlotsForFarm(selectedFarmId);
  const { data: expenses, isLoading: expensesLoading, refetch, isRefetching } = useExpensesForFarm(selectedFarmId);
  const createExpense = useCreateExpense();
  const updateExpense = useUpdateExpense();
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);

  // Combine categories: use api categories if available, else fall back to COMBINED_EXPENSE_CATEGORIES
  const displayCategories = useMemo(() => {
    const raw = (apiCategories && apiCategories.length > 0) ? apiCategories : COMBINED_EXPENSE_CATEGORIES;
    return raw.map((c) => ({
      ...c,
      labelEn: (c.labelEn || '').replace(/\s*\([\u0A00-\u0A7F\s\/]+\)/g, '').replace(/[\u0A00-\u0A7F]+/g, '').trim(),
    }));
  }, [apiCategories]);

  // Expense Form state
  const [showExpenseForm, setShowExpenseForm] = useState(false);
  const [categoryId, setCategoryId] = useState<string | undefined>(displayCategories[0].id);
  const [expenseCropType, setExpenseCropType] = useState<'CROP' | 'OTHER'>('CROP');
  const [expenseCropId, setExpenseCropId] = useState<string | undefined>(undefined);
  const router = useRouter();
  const { data: myRealCrops, isLoading: isLoadingMyRealCrops } = useMyCrops();

  const activeCrops = useMemo(() => {
    return (myRealCrops ?? []).filter((c) => c.status === 'ACTIVE' || c.status === 'HARVESTING' || c.status === 'PLANNED');
  }, [myRealCrops]);
  const { data: expenseLabourWorkers = [], refetch: refetchLabourWorkers } = useLabourWorkers();
  const [expenseRecipientType, setExpenseRecipientType] = useState<'SUPPLIER' | 'LABOUR' | 'CASH'>('CASH');
  const [selectedLabourWorkerId, setSelectedLabourWorkerId] = useState<string | undefined>(undefined);
  const [labourWorkType, setLabourWorkType] = useState<string>('general');
  const [amount, setAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState(todayIso());
  const [plotId, setPlotId] = useState<string | undefined>(undefined);
  const [expensePaymentMode, setExpensePaymentMode] = useState<PaymentMode>('CASH');
  const [expenseParty, setExpenseParty] = useState<Party | null>(null);
  const [expensePaidNow, setExpensePaidNow] = useState('');
  const [isExpenseCategoryDropdownOpen, setIsExpenseCategoryDropdownOpen] = useState(false);
  const [vendorName, setVendorName] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState('');
  const [notes, setNotes] = useState('');
  const [expenseError, setExpenseError] = useState<string | null>(null);

  // Universal Voucher & Statement Slip Modal state
  const [showVoucherSlipModal, setShowVoucherSlipModal] = useState(false);
  const [activeVoucherData, setActiveVoucherData] = useState<UniversalVoucherData | null>(null);
  const [showFullStatementModal, setShowFullStatementModal] = useState(false);

  // Active crops & their sales — shared with the Crops tab. Once a crop reaches
  // the Completed stage it drops out of cropFields, so it naturally stops
  // contributing here too; its sale record only lives on in Crop History.
  const { cropFields: farmerCrops, salesRecords: allSalesRecords, recordSale, updateSale, deleteSale } = useCrops();

  const { data: rawSaleBillsList } = useSaleBills();
  const saleBillsMap = useMemo(() => {
    const map = new Map<string, any>();
    (rawSaleBillsList || []).forEach((b) => {
      if (b.id) map.set(b.id, b);
      if (b.billNo) map.set(b.billNo, b);
    });
    return map;
  }, [rawSaleBillsList]);

  // Unified list of ALL sales — DB Sale Bills are the single source of truth.
  // Local/session records are merged seamlessly to avoid flickering or separate un-grouped rows.
  const unifiedSalesRecords = useMemo(() => {
    const result: CropSaleRecord[] = [];
    const dbBillIds = new Set<string>();
    const dbBillNos = new Set<string>();

    if (rawSaleBillsList && Array.isArray(rawSaleBillsList)) {
      rawSaleBillsList.forEach((b) => {
        if (b.id) dbBillIds.add(b.id);
        if (b.billNo) dbBillNos.add(b.billNo);

        const cropSummary = (b.items && b.items.length > 0)
          ? b.items.map((i: any) => `${i.cropName} (${i.qty} ${i.unit || 'unit'})`).join(', ')
          : 'Crop Sale';

        result.push({
          id: b.id,
          cropId: b.items?.[0]?.cropId || '',
          cropName: cropSummary,
          fieldName: b.partyName || 'Sale',
          quantity: String(b.items?.[0]?.qty || 1),
          unit: b.items?.[0]?.unit || 'kg',
          pricePerUnit: String(b.items?.[0]?.rate || b.totalAmount),
          totalAmount: Number(b.totalAmount),
          amountReceived: b.amountReceived !== undefined && b.amountReceived !== null ? Number(b.amountReceived) : undefined,
          previousBalance: b.previousBalance !== undefined && b.previousBalance !== null ? Number(b.previousBalance) : undefined,
          amountReceivedMode: (b as any).amountReceivedMode as 'CASH' | 'UPI' | undefined,
          buyerName: b.partyName || (b.isCash ? 'Cash Sale' : 'Direct Cash'),
          saleDate: b.createdAt ? getCleanIsoDate(String(b.createdAt)) : todayIso(),
          createdAt: b.createdAt ? String(b.createdAt) : undefined,
          billId: b.id,
          billNo: b.billNo,
          partyId: b.partyId,
        });
      });
    }

    return result.sort((a, b) => {
      const timeA = (a as any).createdAt ? new Date((a as any).createdAt).getTime() : (a.saleDate ? new Date(a.saleDate).getTime() : 0);
      const timeB = (b as any).createdAt ? new Date((b as any).createdAt).getTime() : (b.saleDate ? new Date(b.saleDate).getTime() : 0);
      return timeB - timeA;
    });
  }, [rawSaleBillsList]);


  const renderSaleRowItem = (item: CropSaleRecord, idx: number) => {
    const matchedBill = item.billId ? saleBillsMap.get(item.billId) : (item.billNo ? saleBillsMap.get(item.billNo) : null);
    const formattedBillNo = matchedBill?.billNo || item.billNo || (item.billId ? `${item.billId.slice(-4).toUpperCase()}` : 'SALE-01');
    
    const billTotal = matchedBill ? Number(matchedBill.totalAmount) : item.totalAmount;
    const isCashSale = !item.partyId || item.buyerName === 'Cash Sale' || item.buyerName === 'Direct / Cash';
    const billRecd = matchedBill ? Number(matchedBill.amountReceived) : (isCashSale ? billTotal : 0);
    const remainingBal = matchedBill && matchedBill.thisSaleBalance !== undefined
      ? Number(matchedBill.thisSaleBalance)
      : Math.max(0, billTotal - billRecd);

    const buyerDisplayName = matchedBill?.partyName || (matchedBill?.isCash ? 'Cash Sale' : item.buyerName || 'Cash Sale');

    let cropDetailText = '';
    if (matchedBill && Array.isArray(matchedBill.items) && matchedBill.items.length > 0) {
      cropDetailText = matchedBill.items
        .map((i: any) => `${i.cropName} (${i.qty} ${i.unit || 'unit'})`)
        .join(', ');
    } else {
      let str = item.cropName || 'Crop Sale';
      str = str.replace(/^Sale[-:\s]*/i, '');
      str = str.replace(/\(FK-[^)]+\).*/gi, '');
      str = str.replace(/\((CASH|UPI)\)/gi, '');
      str = str.replace(/\(\d+\s*items?\)/gi, '');
      str = str.replace(/\s*@\s*₹?\d+(\.\d+)?/gi, '');
      str = str.replace(/\s+/g, ' ').trim();

      const qty = item.quantity ? Number(item.quantity) : 1;
      const unit = item.unit || 'item';
      
      cropDetailText = `${str || 'Crop Sale'} (${qty} ${unit})`;
    }

    const rcvdMode = (matchedBill as any)?.amountReceivedMode || item.amountReceivedMode || 'CASH';
    const rcvdAmtVal = matchedBill
      ? Number(matchedBill.amountReceived || 0)
      : (isCashSale ? billTotal : Number(item.amountReceived || 0));

    const displayDateStr = matchedBill?.createdAt
      ? formatDateDDMMYYYY(matchedBill.createdAt)
      : (item.saleDate ? formatDateDDMMYYYY(item.saleDate) : 'Today');

    return (
      <View
        key={item.id}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 8,
          paddingVertical: 8,
          backgroundColor: isDark
            ? (idx % 2 === 0 ? 'rgba(255,255,255,0.02)' : 'rgba(255,255,255,0.05)')
            : (idx % 2 === 0 ? '#ffffff' : '#f8fafc'),
          borderBottomWidth: 1,
          borderBottomColor: isDark ? colors.cardBorder : '#f1f5f9',
          minWidth: 720,
        }}
      >
        {/* 1. Bill No */}
        <View style={{ width: 75 }}>
          <View style={{
            backgroundColor: isDark ? 'rgba(56, 189, 248, 0.15)' : '#eff6ff',
            borderWidth: 1,
            borderColor: isDark ? 'rgba(56, 189, 248, 0.4)' : '#bfdbfe',
            borderRadius: 4,
            paddingHorizontal: 4,
            paddingVertical: 1,
            alignSelf: 'flex-start',
            maxWidth: 72,
          }}>
            <Text style={{ fontSize: 9.5, fontFamily: FONT.extraBold, color: isDark ? '#38bdf8' : '#1d4ed8' }} numberOfLines={1}>
              {formattedBillNo}
            </Text>
          </View>
        </View>

        {/* 2. Date */}
        <Text style={{ width: 70, fontSize: 10, fontFamily: FONT.bold, color: isDark ? colors.textMuted : '#475569' }}>
          {displayDateStr}
        </Text>

        {/* 3. Party */}
        <View style={{ width: 105, paddingRight: 4 }}>
          <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: isDark ? colors.text : '#0f172a' }} numberOfLines={1}>
            🤝 {buyerDisplayName}
          </Text>
        </View>

        {/* 4. Bill Items */}
        <View style={{ flex: 1.5, minWidth: 140, paddingRight: 4 }}>
          <Text style={{ fontSize: 10.5, fontFamily: FONT.semiBold, color: isDark ? '#4ade80' : '#16a34a' }} numberOfLines={2}>
            🌾 {cropDetailText}
          </Text>
        </View>

        {/* 5. Net Sale Amount */}
        <Text style={{ width: 100, fontSize: 11, fontFamily: FONT.bold, color: isDark ? colors.text : '#0f172a', textAlign: 'right', paddingRight: 6 }}>
          ₹{billTotal.toLocaleString('en-IN')}
        </Text>

        {/* 6. Received Amount Column */}
        <View style={{ width: 110, alignItems: 'flex-end', paddingRight: 6 }}>
          {rcvdAmtVal > 0 ? (
            <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: isDark ? '#f87171' : '#dc2626' }}>
              {rcvdMode}: -₹{rcvdAmtVal.toLocaleString('en-IN')}
            </Text>
          ) : (
            <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: '#94a3b8' }}>—</Text>
          )}
        </View>

        {/* 7. Action Buttons (Edit & Download) */}
        <View style={{ width: 60, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingLeft: 2 }}>
          <TouchableOpacity
            style={{
              width: 26,
              height: 26,
              borderRadius: 13,
              backgroundColor: isDark ? 'rgba(22, 163, 74, 0.2)' : '#f0fdf4',
              borderWidth: 1,
              borderColor: isDark ? 'rgba(22, 163, 74, 0.4)' : '#bbf7d0',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            activeOpacity={0.7}
            onPress={() => handleOpenEditSale(item)}
            hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
          >
            <Ionicons name="create-outline" size={13} color="#16a34a" />
          </TouchableOpacity>

          <TouchableOpacity
            style={{
              width: 26,
              height: 26,
              borderRadius: 13,
              backgroundColor: isDark ? 'rgba(2, 132, 199, 0.2)' : '#eff6ff',
              borderWidth: 1,
              borderColor: isDark ? 'rgba(2, 132, 199, 0.4)' : '#bfdbfe',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            activeOpacity={0.7}
            onPress={() => openBillPreviewForSale(item)}
            hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
          >
            <Ionicons name="download-outline" size={13} color={isDark ? '#38bdf8' : '#2563eb'} />
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  // Sales list view mode — Month / Today / Custom Period Range / Buyer-wise / All Time
  const [salesViewMode, setSalesViewMode] = useState<'MONTH' | 'TODAY' | 'PERIOD' | 'BUYER' | 'ALL'>('ALL');
  const [expandedSalesGroup, setExpandedSalesGroup] = useState<string | null>(null);

  // Custom Period Date Range state (Default to start of current month till today)
  const [salesFromDate, setSalesFromDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [salesToDate, setSalesToDate] = useState<string>(todayIso());
  const [showFromDatePicker, setShowFromDatePicker] = useState(false);
  const [showToDatePicker, setShowToDatePicker] = useState(false);



  // 1. Filter sales for Current Calendar Month
  const currentMonthPrefix = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }, []);
  const salesThisMonth = useMemo(() => {
    return unifiedSalesRecords.filter((s) => {
      if (!s.saleDate) return true;
      const iso = getCleanIsoDate(s.saleDate);
      return iso.slice(0, 7) === currentMonthPrefix;
    });
  }, [unifiedSalesRecords, currentMonthPrefix]);

  // 2. Filter sales for Today
  const todayDateStr = useMemo(() => todayIso(), []);
  const salesToday = useMemo(() => {
    return unifiedSalesRecords.filter((s) => {
      if (!s.saleDate) return false;
      const iso = getCleanIsoDate(s.saleDate);
      return iso === todayDateStr;
    });
  }, [unifiedSalesRecords, todayDateStr]);

  // 3. Filter sales for Custom Period Date Range (From Date -> To Date)
  const salesInPeriod = useMemo(() => {
    return unifiedSalesRecords.filter((s) => {
      if (!s.saleDate) return true;
      const iso = getCleanIsoDate(s.saleDate);
      return iso >= salesFromDate && iso <= salesToDate;
    });
  }, [unifiedSalesRecords, salesFromDate, salesToDate]);

  // Active filtered list depending on selected view mode
  // 'ALL' always shows everything from DB — DB is single source of truth
  const activeSalesList = useMemo(() => {
    if (salesViewMode === 'ALL') return unifiedSalesRecords;
    if (salesViewMode === 'MONTH') return salesThisMonth.length > 0 ? salesThisMonth : unifiedSalesRecords;
    if (salesViewMode === 'TODAY') return salesToday.length > 0 ? salesToday : unifiedSalesRecords;
    if (salesViewMode === 'PERIOD') return salesInPeriod.length > 0 ? salesInPeriod : unifiedSalesRecords;
    return unifiedSalesRecords;
  }, [salesViewMode, salesThisMonth, salesToday, salesInPeriod, unifiedSalesRecords]);

  // Dynamic Total Sales Revenue for selected filter
  const totalSalesRevenue = useMemo(() => {
    return activeSalesList.reduce((acc, item) => {
      const matchedBill = item.billId ? saleBillsMap.get(item.billId) : (item.billNo ? saleBillsMap.get(item.billNo) : null);
      return acc + (matchedBill ? Number(matchedBill.totalAmount) : (Number(item.totalAmount) || 0));
    }, 0);
  }, [activeSalesList, saleBillsMap]);

  // Automatically calculate next Ref. No. per farmer/King ID: YY-1, YY-2, YY-3...
  const nextSuggestedBillNo = useMemo(() => {
    const now = new Date();
    const yy = String(now.getFullYear()).slice(-2);
    const prefix = `${yy}-`;

    let maxSeq = 0;
    const checkBillNo = (bNo?: string | null) => {
      if (!bNo) return;
      const cleanStr = String(bNo).trim().toUpperCase();
      if (!cleanStr.startsWith(prefix)) return;
      const match = cleanStr.slice(prefix.length).match(/^\d+$/);
      if (match) {
        const num = parseInt(match[0], 10);
        if (!isNaN(num) && num > maxSeq && num < 999999) {
          maxSeq = num;
        }
      }
    };

    (rawSaleBillsList || []).forEach((b) => checkBillNo(b.billNo));
    (allSalesRecords || []).forEach((s) => {
      checkBillNo(s.billNo);
      checkBillNo(s.billId);
    });

    const nextSeq = maxSeq + 1;
    return `${prefix}${nextSeq}`;
  }, [rawSaleBillsList, allSalesRecords]);

  // 3. Group sales Buyer-wise
  const salesByBuyer = useMemo(() => {
    const map = new Map<string, CropSaleRecord[]>();
    unifiedSalesRecords.forEach((item) => {
      const name = item.buyerName || 'Cash Sale';
      const existing = map.get(name) || [];
      map.set(name, [...existing, item]);
    });
    return Array.from(map.entries()).map(([buyer, entries]) => {
      const total = entries.reduce((acc, e) => {
        const matchedBill = e.billId ? saleBillsMap.get(e.billId) : (e.billNo ? saleBillsMap.get(e.billNo) : null);
        return acc + (matchedBill ? Number(matchedBill.totalAmount) : e.totalAmount);
      }, 0);
      return {
        name: buyer,
        entries,
        total,
      };
    });
  }, [unifiedSalesRecords, saleBillsMap]);

  const [expenseViewMode, setExpenseViewMode] = useState<'ALL' | 'CROP' | 'VENDOR'>('ALL');
  const [expandedExpenseGroup, setExpandedExpenseGroup] = useState<string | null>(null);

  // Voucher modal state
  const [showPaymentVoucherModal, setShowPaymentVoucherModal] = useState(false);
  const [voucherInitialType, setVoucherInitialType] = useState<VoucherType>('RECEIPT_IN');
  const [voucherInitialParty, setVoucherInitialParty] = useState<Party | null>(null);
  const [lockVoucherParty, setLockVoucherParty] = useState(false);
  const [inlinePaymentMode, setInlinePaymentMode] = useState<'CASH' | 'UPI'>('CASH');

  // Sales Form state
  const [showSaleForm, setShowSaleForm] = useState(false);
  const [saleStep, setSaleStep] = useState<'FORM' | 'SAVED'>('FORM');
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'PARTY'>('CASH');
  const [selectedParty, setSelectedParty] = useState<Party | null>(null);
  const [cashBuyerName, setCashBuyerName] = useState('');
  const [cashBuyerMobile, setCashBuyerMobile] = useState('');
  const [selectedCropId, setSelectedCropId] = useState<string>('');
  const [saleQuantity, setSaleQuantity] = useState('');
  const [saleRate, setSaleRate] = useState('');
  const [lastBuyerCropRates, setLastBuyerCropRates] = useState<Record<string, string>>({});
  const [autoFilledBuyerRate, setAutoFilledBuyerRate] = useState<string | null>(null);
  const [saleDate, setSaleDate] = useState(todayIso());
  const [saleItems, setSaleItems] = useState<SaleCartItem[]>([]);
  const [amountReceived, setAmountReceived] = useState('');
  const [amountReceivedMode, setAmountReceivedMode] = useState<'CASH' | 'UPI'>('CASH');
  const [saleError, setSaleError] = useState<string | null>(null);
  const [isSavingSale, setIsSavingSale] = useState(false);
  const [savedInvoice, setSavedInvoice] = useState<SavedSaleInvoice | null>(null);
  const [isCropDropdownOpen, setIsCropDropdownOpen] = useState(false);
  const [showSaleDatePicker, setShowSaleDatePicker] = useState(false);
  const [saleDiscount, setSaleDiscount] = useState('');
  const [saleDelivery, setSaleDelivery] = useState('');
  const [saleDescription, setSaleDescription] = useState('');

  // Main Form Edit Bill State
  const [editingBillId, setEditingBillId] = useState<string | null>(null);
  const [editingBillNo, setEditingBillNo] = useState<string | null>(null);
  const [editingPreviousBalance, setEditingPreviousBalance] = useState<number | null>(null);
  // ✅ ਇਹ track ਕਰਦਾ ਹੈ ਕਿ save ਤੋਂ ਪਹਿਲਾਂ edit mode ਸੀ ਜਾਂ ਨਹੀਂ
  const [wasEditingBill, setWasEditingBill] = useState(false);

  // Handle incoming route params (e.g. action: 'NEW_SALE' or action: 'NEW_EXPENSE' from Quick Accounts Card)
  const { action, t: paramTimestamp } = useLocalSearchParams<{ action?: string; t?: string }>();

  useEffect(() => {
    if (action === 'NEW_SALE') {
      if (canViewSales) setRecordType('SALES');
      if (canAddSales) {
        setSaleStep('FORM');
        setShowSaleForm(true);
      }
    } else if (action === 'SALES') {
      if (canViewSales) setRecordType('SALES');
    } else if (action === 'NEW_EXPENSE') {
      if (canViewExpenses) setRecordType('EXPENSES');
      if (canAddExpenses) {
        resetExpenseForm();
        setShowExpenseForm(true);
      }
    } else if (action === 'EXPENSES') {
      if (canViewExpenses) setRecordType('EXPENSES');
    } else if (action === 'LABOUR') {
      if (canViewLabour) {
        setRecordType('KHATA');
        setKhataSubView('WORKERS');
      }
    } else if (action === 'BULK_LABOUR') {
      if (canViewLabour) {
        setRecordType('KHATA');
        setKhataSubView('WORKERS');
        setAutoOpenBulkSheet(true);
      }
    } else if (action === 'PARTIES') {
      if (canViewParties) {
        setRecordType('KHATA');
        setKhataSubView('ALL_PARTIES');
      }
    } else if (action === 'ANALYSIS' || action === 'KHATA') {
      if (canViewSales || canViewExpenses || canViewParties || canViewLabour) {
        setRecordType('KHATA');
        setKhataSubView('PAYMENTS');
      }
    }
  }, [action, paramTimestamp, canViewSales, canAddSales, canViewExpenses, canAddExpenses, canViewLabour, canViewParties]);

  const handleOpenEditSale = async (item: CropSaleRecord) => {
    tap();
    const isParty = Boolean(item.partyId || (item.buyerName && item.buyerName !== 'Cash Sale' && item.buyerName !== 'Direct / Cash'));

    const foundParty = (parties || [])?.find(p => p.id === item.partyId || (p.name && p.name.trim().toLowerCase() === item.buyerName?.trim().toLowerCase()));
    const partyObj = foundParty || (isParty ? ({ id: item.partyId || `party-${Date.now()}`, name: item.buyerName || 'Party', mobile: item.partyMobile || '' } as Party) : null);

    let loadedItems: Array<{ id: string; cropId: string; cropName: string; unit: string; qty: number; rate: number; amount: number }> = [];
    let billNoToUse = item.billNo || (item.billId ? `${item.billId.slice(-4).toUpperCase()}` : (item.id ? `${item.id.slice(-4).toUpperCase()}` : 'SALE-01'));
    let realBillIdToUse = item.billId || item.id;
    let loadedAmountReceived: string | null = null;
    let loadedPreviousBalance: number | null = null;
    let loadedReceivedMode: 'CASH' | 'UPI' = 'CASH';
    // ✅ Track discount/delivery/notes/date from bill
    let loadedDiscount: string = '';
    let loadedDelivery: string = '';
    let loadedNotes: string = '';
    let loadedBillDate: string | null = null;

    const matchedBill = item.billId ? saleBillsMap.get(item.billId) : (item.billNo ? saleBillsMap.get(item.billNo) : (item.id ? saleBillsMap.get(item.id) : null));

    // Step 1: Load from cache first (fast path)
    if (matchedBill) {
      realBillIdToUse = matchedBill.id;
      billNoToUse = matchedBill.billNo || billNoToUse;
      if (matchedBill.amountReceived !== undefined && matchedBill.amountReceived !== null) {
        loadedAmountReceived = String(matchedBill.amountReceived);
      }
      if (matchedBill.previousBalance !== undefined && matchedBill.previousBalance !== null) {
        loadedPreviousBalance = Number(matchedBill.previousBalance);
      }
      if (matchedBill.amountReceivedMode) {
        loadedReceivedMode = matchedBill.amountReceivedMode as 'CASH' | 'UPI';
      }
      if (matchedBill.discountAmount !== undefined && matchedBill.discountAmount !== null) {
        loadedDiscount = Number(matchedBill.discountAmount) !== 0 ? String(Number(matchedBill.discountAmount)) : '';
      }
      if (matchedBill.deliveryCharge !== undefined && matchedBill.deliveryCharge !== null) {
        loadedDelivery = Number(matchedBill.deliveryCharge) !== 0 ? String(Number(matchedBill.deliveryCharge)) : '';
      }
      if (matchedBill.notes) loadedNotes = matchedBill.notes;
      if (matchedBill.createdAt) loadedBillDate = getCleanIsoDate(String(matchedBill.createdAt));
      if (Array.isArray(matchedBill.items) && matchedBill.items.length > 0) {
        loadedItems = (matchedBill.items as any[]).map((bi: any, idx: number) => ({
          id: bi.id || `bill-item-${idx}-${Date.now()}`,
          cropId: bi.cropId || item.cropId,
          cropName: bi.cropName || item.cropName,
          unit: bi.unit || item.unit || 'Quintal',
          qty: Number(bi.qty) || 1,
          rate: Number(bi.rate) || 0,
          amount: Number(bi.amount) || ((Number(bi.qty) || 1) * (Number(bi.rate) || 0)),
        }));
      }
    }

    // Step 2: ALWAYS fetch from DB API for fresh/accurate data (discount, delivery, notes may be missing from cache)
    const fetchBillId = (matchedBill?.id) || item.billId || item.billNo || item.id;
    if (fetchBillId) {
      try {
        const bill = await saleBillsApi.getSaleBill(fetchBillId);
        if (bill) {
          // Override with fresh data from DB
          realBillIdToUse = bill.id;
          billNoToUse = bill.billNo || billNoToUse;
          if (bill.amountReceived !== undefined && bill.amountReceived !== null) {
            loadedAmountReceived = String(bill.amountReceived);
          }
          if (bill.previousBalance !== undefined && bill.previousBalance !== null) {
            loadedPreviousBalance = Number(bill.previousBalance);
          }
          if ((bill as any).amountReceivedMode) {
            loadedReceivedMode = (bill as any).amountReceivedMode as 'CASH' | 'UPI';
          }
          // ✅ Always override discount/delivery/notes from fresh API data
          loadedDiscount = (bill.discountAmount !== undefined && bill.discountAmount !== null && Number(bill.discountAmount) !== 0)
            ? String(Number(bill.discountAmount))
            : '';
          loadedDelivery = (bill.deliveryCharge !== undefined && bill.deliveryCharge !== null && Number(bill.deliveryCharge) !== 0)
            ? String(Number(bill.deliveryCharge))
            : '';
          if (bill.notes !== undefined) loadedNotes = bill.notes || '';
          if (bill.createdAt) loadedBillDate = getCleanIsoDate(String(bill.createdAt));
          if (Array.isArray(bill.items) && bill.items.length > 0) {
            loadedItems = (bill.items as any[]).map((bi: any, idx: number) => ({
              id: bi.id || `bill-item-${idx}-${Date.now()}`,
              cropId: bi.cropId || item.cropId,
              cropName: bi.cropName || item.cropName,
              unit: bi.unit || item.unit || 'Quintal',
              qty: Number(bi.qty) || 1,
              rate: Number(bi.rate) || 0,
              amount: Number(bi.amount) || ((Number(bi.qty) || 1) * (Number(bi.rate) || 0)),
            }));
          }
        }
      } catch {
        // API failed — keep using cache values loaded above
      }
    }

    if (loadedAmountReceived === null && item.amountReceived !== undefined && item.amountReceived !== null) {
      loadedAmountReceived = String(item.amountReceived);
    }
    if (loadedPreviousBalance === null && item.previousBalance !== undefined && item.previousBalance !== null) {
      loadedPreviousBalance = Number(item.previousBalance);
    }
    if (item.amountReceivedMode) {
      loadedReceivedMode = item.amountReceivedMode;
    }

    if (loadedItems.length === 0) {
      loadedItems = [
        {
          id: item.id,
          cropId: item.cropId,
          cropName: item.cropName,
          unit: item.unit || 'Quintal',
          qty: Number(item.quantity) || 1,
          rate: Number(item.pricePerUnit) || 0,
          amount: Number(item.totalAmount) || (Number(item.quantity) * Number(item.pricePerUnit)) || 0,
        }
      ];
    }

    setPaymentMode(isParty ? 'PARTY' : 'CASH');
    setSelectedParty(partyObj);
    setCashBuyerName(item.buyerName || '');
    setCashBuyerMobile(item.partyMobile || '');
    setSaleItems(loadedItems);
    // ✅ Use loaded values from bill (not just matchedBill)
    setSaleDiscount(loadedDiscount);
    setSaleDelivery(loadedDelivery);
    setEditingPreviousBalance(loadedPreviousBalance);
    const defaultRecd = !isParty ? String(item.totalAmount) : '';
    setAmountReceived(loadedAmountReceived !== null ? loadedAmountReceived : defaultRecd);
    setAmountReceivedMode(loadedReceivedMode);
    setSaleDescription(loadedNotes || item.notes || '');
    // ✅ FIX: sale date — use getCleanIsoDate so any format (ISO, DD/MM/YYYY, timestamp) is parsed cleanly to YYYY-MM-DD
    const rawSaleDate = loadedBillDate || item.saleDate || item.createdAt;
    setSaleDate(getCleanIsoDate(rawSaleDate));
    setEditingBillId(realBillIdToUse);
    setEditingBillNo(billNoToUse);
    setSaleStep('FORM');
    setShowSaleForm(true);
    setRecordType('SALES');
  };

  const onDeleteEditingBill = () => {
    if (!editingBillId) return;

    const performDelete = async () => {
      try {
        tap();
        await deleteSaleBill.mutateAsync(editingBillId);
        await deleteSale(editingBillId);
        setShowSaleForm(false);
        resetSaleForm();
        if (Platform.OS === 'web') {
          showAppToast(t('toastBillDeleted', 'Bill and statement entry deleted successfully.'), 'success');
        } else {
          showAlert('Deleted', 'Bill and statement entry deleted successfully.');
        }
      } catch (err) {
        console.error('Failed to delete bill:', err);
        await deleteSale(editingBillId);
        setShowSaleForm(false);
        resetSaleForm();
      }
    };

    const confirmMsg = `Are you sure you want to delete Sale Bill #${editingBillNo || editingBillId}?`;

    if (Platform.OS === 'web') {
      if (window.confirm(confirmMsg)) {
        performDelete();
      }
    } else {
      showAlert(
        'Delete Sale Bill?',
        confirmMsg,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete',
            style: 'destructive',
            onPress: performDelete,
          },
        ]
      );
    }
  };

  // Get calendar data for a given month
  const getCalendarMonth = (isoDate: string) => {
    const cleanStr = getCleanIsoDate(isoDate);
    const d = new Date(cleanStr);
    const validDate = isNaN(d.getTime()) ? new Date() : d;
    const year = validDate.getFullYear();
    const month = validDate.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    return { year, month, firstDay, daysInMonth };
  };

  const calData = getCalendarMonth(saleDate);
  const calMonthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const calDayNames = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

  const shiftCalMonth = (dir: -1 | 1) => {
    const cleanStr = getCleanIsoDate(saleDate);
    const d = new Date(cleanStr);
    const validDate = isNaN(d.getTime()) ? new Date() : d;
    validDate.setMonth(validDate.getMonth() + dir);
    setSaleDate(validDate.toISOString().slice(0, 10));
  };

  const selectCalDay = (day: number) => {
    const mm = String(calData.month + 1).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    setSaleDate(`${calData.year}-${mm}-${dd}`);
    setShowSaleDatePicker(false);
  };

  // Render interactive grid calendar modal for Custom Period Date Range
  const renderPeriodCalendarModal = (
    title: string,
    currentDateIso: string,
    onSelectDate: (iso: string) => void,
    visible: boolean,
    onClose: () => void
  ) => {
    if (!visible) return null;
    const d = new Date(currentDateIso || todayIso());
    const validDate = isNaN(d.getTime()) ? new Date() : d;
    const year = validDate.getFullYear();
    const month = validDate.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const calMonthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const calDayNames = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

    const shiftMonth = (dir: -1 | 1) => {
      const next = new Date(validDate);
      next.setMonth(next.getMonth() + dir);
      onSelectDate(next.toISOString().slice(0, 10));
    };

    const pickDay = (dayNum: number) => {
      const mm = String(month + 1).padStart(2, '0');
      const dd = String(dayNum).padStart(2, '0');
      onSelectDate(`${year}-${mm}-${dd}`);
      onClose();
    };

    return (
      <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
        <TouchableOpacity style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.45)', justifyContent: 'center', alignItems: 'center' }} activeOpacity={1} onPress={onClose}>
          <TouchableOpacity activeOpacity={1} style={{ backgroundColor: '#ffffff', borderRadius: RADIUS.lg, padding: 14, width: 290, borderWidth: 1, borderColor: '#cbd5e1', elevation: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 10 }}>
            {/* Header */}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, borderBottomWidth: 1, borderBottomColor: '#f1f5f9', paddingBottom: 6 }}>
              <Text style={{ fontSize: 13.5, fontFamily: FONT.bold, color: '#0f172a' }}>{title}</Text>
              <TouchableOpacity onPress={onClose} style={{ padding: 2 }}>
                <Ionicons name="close" size={18} color="#64748b" />
              </TouchableOpacity>
            </View>

            {/* Month & Year Navigation */}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <TouchableOpacity onPress={() => shiftMonth(-1)} style={{ padding: 5, borderRadius: RADIUS.sm, backgroundColor: '#f1f5f9' }}>
                <Ionicons name="chevron-back" size={16} color="#334155" />
              </TouchableOpacity>
              <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#0f172a' }}>
                {calMonthNames[month]} {year}
              </Text>
              <TouchableOpacity onPress={() => shiftMonth(1)} style={{ padding: 5, borderRadius: RADIUS.sm, backgroundColor: '#f1f5f9' }}>
                <Ionicons name="chevron-forward" size={16} color="#334155" />
              </TouchableOpacity>
            </View>

            {/* Days of Week Header */}
            <View style={{ flexDirection: 'row', marginBottom: 4 }}>
              {calDayNames.map((dn) => (
                <Text key={dn} style={{ flex: 1, textAlign: 'center', fontSize: 10, fontFamily: FONT.bold, color: '#94a3b8' }}>{dn}</Text>
              ))}
            </View>

            {/* Day Grid */}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {Array.from({ length: firstDay }).map((_, i) => (
                <View key={`empty-${i}`} style={{ width: '14.28%', height: 32 }} />
              ))}
              {Array.from({ length: daysInMonth }).map((_, i) => {
                const day = i + 1;
                const selDay = validDate.getDate();
                const isSelected = day === selDay;
                return (
                  <TouchableOpacity
                    key={day}
                    onPress={() => pickDay(day)}
                    style={{
                      width: '14.28%',
                      height: 32,
                      justifyContent: 'center',
                      alignItems: 'center',
                      borderRadius: 16,
                      backgroundColor: isSelected ? '#16a34a' : 'transparent',
                    }}
                  >
                    <Text style={{ fontSize: 12, fontFamily: isSelected ? FONT.bold : FONT.medium, color: isSelected ? '#ffffff' : '#1e293b' }}>
                      {day}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Footer Action Buttons */}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#f1f5f9' }}>
              <TouchableOpacity
                onPress={() => {
                  onSelectDate(todayIso());
                  onClose();
                }}
                style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.pill, backgroundColor: '#f0fdf4', borderWidth: 1, borderColor: '#bbf7d0' }}
              >
                <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#16a34a' }}>Today</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={onClose}
                style={{ paddingHorizontal: 12, paddingVertical: 5, borderRadius: RADIUS.md, backgroundColor: '#16a34a' }}
              >
                <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#ffffff' }}>Done</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    );
  };

  const queryClient = useQueryClient();
  const { data: parties = [], refetch: refetchParties } = useParties();
  const createParty = useCreateParty();
  const recordSaleLedger = useRecordSaleLedger();
  const createSaleBill = useCreateSaleBill();
  const updateSaleBill = useUpdateSaleBill();
  const deleteSaleBill = useDeleteSaleBill();
  const fetchSaleBill = useFetchSaleBill();
  const fetchPaymentReceipt = useFetchPaymentReceipt();

  // Bill preview (re-share from Sales list) + JPG capture/share
  const { billShotRef, isSharingBill, shareInvoiceAsJpg: shareInvoiceAsJpgRaw, shareInvoiceAsPdf: shareInvoiceAsPdfRaw, shareInvoiceDirect: shareInvoiceDirectRaw } = useShareBillAsJpg();
  const [billPreviewInvoice, setBillPreviewInvoice] = useState<SavedSaleInvoice | null>(null);
  const [billPreviewVisible, setBillPreviewVisible] = useState(false);
  const [isLoadingBillPreview, setIsLoadingBillPreview] = useState(false);

  // FREE plan share limits — 30 bills + 30 receipts, then prompt to upgrade.
  const FREE_SHARE_LIMIT = 30;
  const { plan } = useFarmerPlan();
  const isFreePlan = plan === 'FREE';
  const { data: billCountData } = useMySaleBillCount();
  const { data: receiptCountData } = useMyPaymentReceiptCount();

  const showUpgradePrompt = (kind: 'bill' | 'receipt') => {
    const message =
      kind === 'bill'
        ? `On the Free Pass you can download/share up to ${FREE_SHARE_LIMIT} sale bills. Upgrade to Farmer Basic for unlimited bills!`
        : `On the Free Pass you can download/share up to ${FREE_SHARE_LIMIT} payment receipts. Upgrade to Farmer Basic for unlimited receipts!`;
    if (Platform.OS === 'web') {
      showAppToast(`🔒 Upgrade to Farmer Basic\n\n${message}`, 'error');
    } else {
      showAlert('🔒 Upgrade to Farmer Basic', message);
    }
  };

  const shareInvoiceAsJpg = async (fileName: string | undefined, kind: 'bill' | 'receipt') => {
    if (isFreePlan) {
      const count = kind === 'bill' ? billCountData?.count ?? 0 : receiptCountData?.count ?? 0;
      if (count >= FREE_SHARE_LIMIT) {
        showUpgradePrompt(kind);
        return;
      }
    }
    await shareInvoiceAsJpgRaw(fileName);
  };

  const shareInvoiceAsPdf = async (inv: SavedSaleInvoice | null | undefined, fileName?: string) => {
    if (!inv) return;
    if (isFreePlan) {
      const count = billCountData?.count ?? 0;
      if (count >= FREE_SHARE_LIMIT) {
        showUpgradePrompt('bill');
        return;
      }
    }
    await shareInvoiceAsPdfRaw(inv, fileName);
  };

  const shareInvoiceDirect = async (inv: SavedSaleInvoice | null | undefined, fileName?: string) => {
    if (!inv) return;
    if (isFreePlan) {
      const count = billCountData?.count ?? 0;
      if (count >= FREE_SHARE_LIMIT) {
        showUpgradePrompt('bill');
        return;
      }
    }
    await shareInvoiceDirectRaw(inv, fileName);
  };

  const loadBillPreviewById = async (billId: string): Promise<boolean> => {
    setIsLoadingBillPreview(true);
    try {
      const bill = await fetchSaleBill.mutateAsync(billId);
      const rcvdAmt = bill.amountReceived !== undefined && bill.amountReceived !== null ? Number(bill.amountReceived) : 0;
      const totalAmt = Number(bill.totalAmount || 0);
      const prevBal = Number(bill.previousBalance || 0);
      const thisBal = bill.thisSaleBalance !== undefined ? Number(bill.thisSaleBalance) : Math.max(0, totalAmt - rcvdAmt);
      const netRecv = bill.netReceivable !== undefined ? Number(bill.netReceivable) : prevBal + thisBal;

      const matchedParty =
        (bill.partyId ? (parties || []).find((p) => p.id === bill.partyId) : undefined) ||
        (bill.partyName ? (parties || []).find((p) => p.name?.toLowerCase() === String(bill.partyName).toLowerCase()) : undefined);
      const resolvedPartyAddr = bill.partyAddress || matchedParty?.address || undefined;

      setBillPreviewInvoice({
        billNo: bill.billNo,
        farmerName: user?.name || bill.farmerName || 'Farmer',
        partyId: bill.partyId,
        partyName: bill.partyName,
        partyMobile: bill.partyMobile,
        partyAddress: resolvedPartyAddr,
        isCash: bill.isCash,
        amountReceivedMode: (bill as any).amountReceivedMode || 'CASH',
        items: (bill.items || []).map((i: any, idx: number) => ({ id: String(idx), ...i })),
        totalItems: bill.totalItems,
        totalAmount: totalAmt,
        amountReceived: rcvdAmt,
        thisSaleBalance: thisBal,
        previousBalance: prevBal,
        netReceivable: netRecv,
        discountAmount: bill.discountAmount !== undefined ? Number(bill.discountAmount) : 0,
        deliveryCharge: bill.deliveryCharge !== undefined ? Number(bill.deliveryCharge) : 0,
        notes: bill.notes || undefined,
        date: formatDateDDMMYYYY(bill.createdAt),
        time: new Date(bill.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      });
      setBillPreviewVisible(true);
      return true;
    } catch {
      // Return false silently — caller (openBillPreviewForSale) will use saleBillsMap fallback
      return false;
    } finally {
      setIsLoadingBillPreview(false);
    }
  };

  const openBillPreviewForSale = async (sale: { billId?: string; billNo?: string; id?: string; cropName: string; quantity: string; unit: string; pricePerUnit: string; totalAmount: number; buyerName: string; saleDate: string; amountReceived?: number | string; previousBalance?: number; amountReceivedMode?: 'CASH' | 'UPI' }) => {
    tap();

    const targetBillId = sale.billId || sale.id;

    // ─── Helper: build invoice object from a SaleBill record ─────────────────────
    const buildInvoiceFromBillRecord = (b: any): SavedSaleInvoice => {
      const rcvdAmt = b.amountReceived !== undefined ? Number(b.amountReceived) : 0;
      const totalAmt = Number(b.totalAmount || 0);
      const prevBal = Number(b.previousBalance || 0);
      const thisBal = b.thisSaleBalance !== undefined ? Number(b.thisSaleBalance) : Math.max(0, totalAmt - rcvdAmt);
      const netRecv = b.netReceivable !== undefined ? Number(b.netReceivable) : prevBal + thisBal;
      const matchedParty =
        (b.partyId ? (parties || []).find((p) => p.id === b.partyId) : undefined) ||
        (b.partyName ? (parties || []).find((p) => p.name?.toLowerCase() === String(b.partyName).toLowerCase()) : undefined);
      const resolvedPartyAddr = b.partyAddress || matchedParty?.address || undefined;
      return {
        billNo: b.billNo,
        farmerName: user?.name || b.farmerName || 'Farmer',
        partyId: b.partyId,
        partyName: b.partyName,
        partyMobile: b.partyMobile,
        partyAddress: resolvedPartyAddr,
        isCash: b.isCash,
        amountReceivedMode: (b as any).amountReceivedMode || 'CASH',
        items: (b.items || []).map((i: any, idx: number) => ({ id: String(i.id || idx), ...i })),
        totalItems: b.totalItems,
        totalAmount: totalAmt,
        amountReceived: rcvdAmt,
        thisSaleBalance: thisBal,
        previousBalance: prevBal,
        netReceivable: netRecv,
        discountAmount: b.discountAmount !== undefined ? Number(b.discountAmount) : 0,
        deliveryCharge: b.deliveryCharge !== undefined ? Number(b.deliveryCharge) : 0,
        notes: b.notes || undefined,
        date: formatDateDDMMYYYY(b.createdAt || sale.saleDate),
        time: b.createdAt ? new Date(b.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '',
      };
    };

    if (targetBillId) {
      // Step 1: Show cached data immediately for instant feedback
      const cachedBill = saleBillsMap.get(targetBillId) || (sale.billNo ? saleBillsMap.get(sale.billNo) : null);
      if (cachedBill) {
        setBillPreviewInvoice(buildInvoiceFromBillRecord(cachedBill));
        setBillPreviewVisible(true);
      } else {
        setIsLoadingBillPreview(true);
      }

      // Step 2: Fetch fresh data from DB (has all fields: discount, delivery, notes, previousBalance)
      try {
        const freshBill = await saleBillsApi.getSaleBill(targetBillId);
        if (freshBill) {
          setBillPreviewInvoice(buildInvoiceFromBillRecord(freshBill));
          setBillPreviewVisible(true);
        }
      } catch {
        // If fresh fetch failed but we already showed cached data, that's fine
        if (!cachedBill) {
          showAlert('Bill Not Found', 'Could not load the saved bill. Please check your connection.');
        }
      } finally {
        setIsLoadingBillPreview(false);
      }
      return;
    }

    // ─── Legacy sale with no linked bill — reconstruct minimal preview ────────────
    const isCash = sale.buyerName === 'Cash Sale' || !sale.buyerName;
    const rcvdAmt = sale.amountReceived !== undefined && sale.amountReceived !== null ? Number(sale.amountReceived) : (isCash ? sale.totalAmount : 0);
    const prevBal = sale.previousBalance !== undefined ? Number(sale.previousBalance) : 0;
    const thisBal = Math.max(0, sale.totalAmount - rcvdAmt);

    setBillPreviewInvoice({
      billNo: sale.billNo || `FK-${sale.saleDate ? sale.saleDate.replace(/-/g, '') : '260901'}`,
      farmerName: user?.name || 'Farmer',
      partyName: isCash ? 'Cash' : sale.buyerName,
      isCash,
      amountReceivedMode: sale.amountReceivedMode || 'CASH',
      items: [{ id: '0', cropId: '', cropName: sale.cropName, unit: sale.unit, qty: Number(sale.quantity), rate: Number(sale.pricePerUnit), amount: sale.totalAmount }],
      totalItems: 1,
      totalAmount: sale.totalAmount,
      amountReceived: rcvdAmt,
      thisSaleBalance: thisBal,
      previousBalance: prevBal,
      netReceivable: prevBal + thisBal,
      date: formatDateDDMMYYYY(sale.saleDate),
      time: '',
    });
    setBillPreviewVisible(true);
  };

  // Analysis tab — Receivable / Payable / All sub-tabs + party statement
  const [analysisSubTab, setAnalysisSubTab] = useState<'RECEIVABLE' | 'PAYABLE' | 'ALL'>('RECEIVABLE');
  const [accountSearchQuery, setAccountSearchQuery] = useState('');
  const [statementPartyId, setStatementPartyId] = useState<string | null>(null);
  const [statementSortAsc, setStatementSortAsc] = useState(false);
  const { data: statement, isLoading: isLoadingStatement } = usePartyStatement(statementPartyId ?? undefined);
  const statementLedgerRows = useMemo(() => {
    const rows = buildPartyLedgerRows((statement?.entries as any as PopulatedLedgerEntry[]) || []);
    if (statementSortAsc) {
      return [...rows].sort((a, b) => a.srNo - b.srNo);
    }
    return rows;
  }, [statement?.entries, statementSortAsc]);
  const [isPaymentFormOpen, setIsPaymentFormOpen] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentNote, setPaymentNote] = useState('');
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const recordPaymentReceived = useRecordPaymentReceived();
  const recordPaymentMade = useRecordPaymentMade();
  const updatePartyLedgerEntry = useUpdatePartyLedgerEntry();
  const [editingStatementEntry, setEditingStatementEntry] = useState<{
    partyId: string;
    entryId: string;
    amount: string;
    reason: string;
    label: string;
  } | null>(null);
  const [editEntryError, setEditEntryError] = useState<string | null>(null);

  const handleSaveStatementEntryEdit = async () => {
    if (!editingStatementEntry) return;
    const amt = Number(editingStatementEntry.amount);
    if (!amt || Number.isNaN(amt) || amt <= 0) {
      setEditEntryError('Enter a valid amount (> ₹0).');
      return;
    }
    if (!editingStatementEntry.reason.trim()) {
      setEditEntryError('Enter particulars / reason.');
      return;
    }
    setEditEntryError(null);
    try {
      await updatePartyLedgerEntry.mutateAsync({
        partyId: editingStatementEntry.partyId,
        entryId: editingStatementEntry.entryId,
        payload: {
          amount: amt,
          reason: editingStatementEntry.reason.trim(),
        },
      });
      setEditingStatementEntry(null);
    } catch (err: any) {
      setEditEntryError(err?.response?.data?.message || 'Could not update entry.');
    }
  };
  const [paymentReceiptData, setPaymentReceiptData] = useState<PaymentReceiptData | null>(null);
  const [paymentReceiptVisible, setPaymentReceiptVisible] = useState(false);

  const closeStatementModal = () => {
    setStatementPartyId(null);
    setIsPaymentFormOpen(false);
    setPaymentAmount('');
    setPaymentNote('');
    setPaymentError(null);
  };

  const handleRecordPayment = async () => {
    setPaymentError(null);
    const value = Number(paymentAmount);
    if (!value || value <= 0) {
      setPaymentError('Enter a valid amount.');
      return;
    }
    if (!statementPartyId || !statement) return;
    try {
      const isReceived = statement.balance >= 0;
      const mutation = isReceived ? recordPaymentReceived : recordPaymentMade;
      const result = await mutation.mutateAsync({ id: statementPartyId, payload: { amount: value, reason: paymentNote.trim() || undefined } });
      const now = new Date();
      setPaymentReceiptData({
        receiptNo: result.receiptNo,
        receiverName: user?.name || 'Farmer',
        farmerMobile: user?.farmMobile || user?.mobile,
        partyName: statement.party.name,
        partyMobile: statement.party.mobile,
        partyAddress: statement.party.address,
        isReceived,
        previousBalance: statement.balance,
        paymentAmount: value,
        netBalance: result.balance,
        date: formatDateDDMMYYYY(now),
        time: now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      });
      setPaymentReceiptVisible(true);
      setIsPaymentFormOpen(false);
      setPaymentAmount('');
      setPaymentNote('');
    } catch (err: any) {
      setPaymentError(err?.response?.data?.message ?? 'Could not record payment.');
    }
  };

  const LEDGER_SIGN: Record<string, 1 | -1> = { SALE_CREDIT: 1, SALE_PAYMENT: -1, EXPENSE_CREDIT: -1, EXPENSE_PAYMENT: 1 };
  const entryRunningBalance = useMemo(() => {
    const map = new Map<string, { before: number; after: number }>();
    if (!statement) return map;
    const chronological = [...statement.entries].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    let running = 0;
    chronological.forEach((e) => {
      const before = running;
      const after = before + LEDGER_SIGN[e.type] * Number(e.amount);
      map.set(e.id, { before, after });
      running = after;
    });
    return map;
  }, [statement]);

  const shareStatementSaleEntry = async (entry: { id: string; reason: string; amount: string; createdAt: string; saleBillId?: string | null }) => {
    if (!statement) return;
    tap();
    const refMatch = entry.reason?.match(/FK-[A-Za-z0-9]+/i)?.[0];
    const targetBillId = entry.saleBillId || refMatch;
    if (targetBillId) {
      const loaded = await loadBillPreviewById(targetBillId);
      if (loaded) return;
    }

    // Older entry recorded before bill-linking was added — reconstruct a best-effort single-line preview.
    const now = new Date(entry.createdAt);
    setBillPreviewInvoice({
      billNo: `FK-${entry.id.slice(0, 8).toUpperCase()}`,
      farmerName: user?.name || 'Farmer',
      partyId: statement.party.id,
      partyName: statement.party.name,
      isCash: false,
      items: [{ id: entry.id, cropId: '', cropName: entry.reason || 'Sale', unit: '', qty: 1, rate: Number(entry.amount), amount: Number(entry.amount) }],
      totalItems: 1,
      totalAmount: Number(entry.amount),
      amountReceived: 0,
      thisSaleBalance: Number(entry.amount),
      previousBalance: entryRunningBalance.get(entry.id)?.before ?? 0,
      netReceivable: entryRunningBalance.get(entry.id)?.after ?? 0,
      date: now.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
      time: now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    });
    setBillPreviewVisible(true);
  };

  const shareStatementPaymentEntry = async (entry: { id: string; type: string; amount: string; createdAt: string; paymentReceiptId?: string | null }) => {
    if (!statement) return;
    tap();
    if (entry.paymentReceiptId) {
      setIsLoadingBillPreview(true);
      try {
        const receipt = await fetchPaymentReceipt.mutateAsync(entry.paymentReceiptId);
        const created = new Date(receipt.createdAt);
        setPaymentReceiptData({
          receiptNo: receipt.receiptNo,
          receiverName: user?.name || 'Farmer',
          farmerMobile: user?.farmMobile || user?.mobile,
          partyName: receipt.partyName,
          partyMobile: statement.party.mobile,
          partyAddress: statement.party.address,
          isReceived: receipt.isReceived,
          previousBalance: Number(receipt.previousBalance),
          paymentAmount: Number(receipt.paymentAmount),
          netBalance: Number(receipt.netBalance),
          date: formatDateDDMMYYYY(created),
          time: created.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        });
        setPaymentReceiptVisible(true);
      } catch {
        showAlert('Receipt Not Found', 'Could not load the saved receipt for this payment.');
      } finally {
        setIsLoadingBillPreview(false);
      }
      return;
    }

    // Older entry recorded before receipt-linking was added — reconstruct from the running ledger balance.
    const now = new Date(entry.createdAt);
    const running = entryRunningBalance.get(entry.id);
    setPaymentReceiptData({
      receiptNo: `RCT-${entry.id.slice(0, 6).toUpperCase()}`,
      receiverName: user?.name || 'Farmer',
      farmerMobile: user?.farmMobile || user?.mobile,
      partyName: statement.party.name,
      partyMobile: statement.party.mobile,
      partyAddress: statement.party.address,
      isReceived: entry.type === 'SALE_PAYMENT',
      previousBalance: running?.before ?? 0,
      paymentAmount: Number(entry.amount),
      netBalance: running?.after ?? 0,
      date: formatDateDDMMYYYY(now),
      time: now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    });
    setPaymentReceiptVisible(true);
  };

  const unifiedAccountParties = useMemo<Party[]>(() => {
    const list: Party[] = [...parties];
    (expenseLabourWorkers || []).forEach((w: any) => {
      const pending = Number(w.pendingBalance || 0);
      list.push({
        id: w.id,
        ownerId: w.farmerId || '',
        name: w.name.startsWith('👷') ? w.name : `👷 ${w.name}`,
        mobile: w.mobile ?? undefined,
        address: w.address ?? 'Labour Worker',
        balance: -pending, // pending > 0 is Payable (-balance in Party convention)
        photoUrl: w.photoUrl || null,
        createdAt: w.createdAt || new Date().toISOString(),
        lastTransactionAt: w.lastTransactionAt || w.createdAt || new Date().toISOString(),
        __type: 'LABOUR',
        isWorker: true,
      } as any);
    });
    return list.sort((a, b) => {
      const msA = new Date(a.lastTransactionAt || a.createdAt || 0).getTime();
      const msB = new Date(b.lastTransactionAt || b.createdAt || 0).getTime();
      return msB - msA;
    });
  }, [parties, expenseLabourWorkers]);

  const receivableParties = useMemo(
    () => unifiedAccountParties.filter((p) => p.balance > 0),
    [unifiedAccountParties],
  );
  const payableParties = useMemo(
    () => unifiedAccountParties.filter((p) => p.balance < 0),
    [unifiedAccountParties],
  );
  const totalReceivable = useMemo(() => receivableParties.reduce((sum, p) => sum + p.balance, 0), [receivableParties]);
  const totalPayable = useMemo(() => payableParties.reduce((sum, p) => sum + Math.abs(p.balance), 0), [payableParties]);

  const filteredAccountsList = useMemo(() => {
    let baseList =
      analysisSubTab === 'RECEIVABLE'
        ? receivableParties
        : analysisSubTab === 'PAYABLE'
        ? payableParties
        : unifiedAccountParties;

    const q = accountSearchQuery.trim().toLowerCase();
    if (!q) return baseList;
    return baseList.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.mobile && p.mobile.includes(q)) ||
        (p.address && p.address.toLowerCase().includes(q))
    );
  }, [analysisSubTab, receivableParties, payableParties, unifiedAccountParties, accountSearchQuery]);
  const { data: partyStatement } = usePartyStatement(paymentMode === 'PARTY' ? selectedParty?.id : undefined);
  const livePartyBalance = partyStatement?.balance ?? selectedParty?.balance ?? 0;
  const previousPartyBalance = editingBillId && editingPreviousBalance !== null
    ? editingPreviousBalance
    : livePartyBalance;

  // Only show crops in HARVESTING or FLOWERING stage in Sale Add Item
  const harvestingCrops = useMemo(() => {
    return (farmerCrops || []).filter((c) => {
      const stage = String(c.stage || '').toUpperCase();
      return stage === 'HARVESTING' || stage === 'FLOWERING';
    });
  }, [farmerCrops]);

  // Auto-select ONLY when there is a single eligible crop; if multiple, require explicit user choice
  useEffect(() => {
    if (harvestingCrops.length === 0) {
      if (selectedCropId) setSelectedCropId('');
      return;
    }
    if (harvestingCrops.length === 1) {
      if (selectedCropId !== harvestingCrops[0].id) {
        setSelectedCropId(harvestingCrops[0].id);
        setSaleRate(harvestingCrops[0].pricePerUnit);
      }
      return;
    }
    if (selectedCropId && !harvestingCrops.some((c) => c.id === selectedCropId)) {
      setSelectedCropId('');
      setSaleRate('');
    }
  }, [harvestingCrops, selectedCropId]);

  const totalCartItems = saleItems.length;
  const totalCartAmount = useMemo(() => saleItems.reduce((sum, i) => sum + i.amount, 0), [saleItems]);
  const totalCartQty = useMemo(() => saleItems.reduce((sum, i) => sum + Number(i.qty), 0), [saleItems]);
  
  const netCartAmount = useMemo(() => {
    const discountVal = Number(saleDiscount) || 0;
    const deliveryVal = Number(saleDelivery) || 0;
    return Math.max(0, totalCartAmount - discountVal + deliveryVal);
  }, [totalCartAmount, saleDiscount, saleDelivery]);

  const effectiveAmountReceived = paymentMode === 'CASH' ? netCartAmount : Number(amountReceived) || 0;
  const thisSaleBalance = netCartAmount - effectiveAmountReceived;
  const netReceivable = previousPartyBalance + thisSaleBalance;

  const totalSpent = useMemo(
    () => (expenses ?? []).reduce((acc, curr) => acc + Number(curr.amount), 0),
    [expenses]
  );

  /** Expenses grouped by crop or by vendor, each group sorted by highest total first. */
  const groupExpenses = (key: 'crop' | 'vendor') => {
    const expenseList = expenses ?? [];
    const groups = new Map<string, typeof expenseList>();
    expenseList.forEach((e) => {
      const groupKey = key === 'crop' ? stripCropBrackets(e.cropCycle?.cropName) || 'No Crop' : e.vendorName?.trim() || 'Unknown Vendor';
      if (!groups.has(groupKey)) groups.set(groupKey, []);
      groups.get(groupKey)!.push(e);
    });
    return Array.from(groups.entries())
      .map(([name, entries]) => ({ name, entries, total: entries.reduce((sum, e) => sum + Number(e.amount), 0) }))
      .sort((a, b) => b.total - a.total);
  };
  const expensesByCrop = useMemo(() => groupExpenses('crop'), [expenses]);
  const expensesByVendor = useMemo(() => groupExpenses('vendor'), [expenses]);

  /** Sales grouped by crop or by buyer, each group sorted by most recent sale first. */
  const groupSales = (key: 'cropName' | 'buyerName') => {
    const groups = new Map<string, typeof unifiedSalesRecords>();
    unifiedSalesRecords.forEach((s) => {
      const groupKey = s[key] || 'Unknown';
      if (!groups.has(groupKey)) groups.set(groupKey, []);
      groups.get(groupKey)!.push(s);
    });
    return Array.from(groups.entries())
      .map(([name, entries]) => ({ name, entries, total: entries.reduce((sum, e) => sum + e.totalAmount, 0) }))
      .sort((a, b) => b.total - a.total);
  };
  const salesByCrop = useMemo(() => groupSales('cropName'), [unifiedSalesRecords]);

  // Crop-wise breakdown for the Analysis tab.
  // Proportional allocation:
  // - Delivery charges added to Income based on item sale value ratio.
  // - Discounts added to Expense based on item sale value ratio.
  // - Expenses (tagged + general farm expenses) allocated per crop field.
  const cropAnalysis = useMemo(() => {
    // Collect all registered active and historical/completed crops so post-harvest reports persist
    const existingCropIds = new Set<string>();
    const allCropsList: Array<{ id: string; cropId?: string; cropName: string; fieldName?: string; status?: string; isCompleted?: boolean }> = [];

    (farmerCrops || []).forEach((c) => {
      if ((c as any).deletedAt) return;
      existingCropIds.add(c.id);
      if (c.cropId) existingCropIds.add(c.cropId);
      const stg = String((c as any).stage || '').toUpperCase();
      const sts = String((c as any).status || '').toUpperCase();
      const isCompleted = stg === 'COMPLETED' || sts === 'COMPLETED' || sts === 'DEACTIVE' || sts === 'FAILED';
      allCropsList.push({
        id: c.id,
        cropId: c.cropId || c.id,
        cropName: c.cropName,
        fieldName: c.fieldName || 'Field 1',
        status: stg || 'ACTIVE',
        isCompleted,
      });
    });

    (myRealCrops || []).forEach((rc) => {
      if ((rc as any).deletedAt) return;
      if (!existingCropIds.has(rc.id)) {
        existingCropIds.add(rc.id);
        const stg = String((rc as any).stage || '').toUpperCase();
        const sts = String(rc.status || '').toUpperCase();
        const isCompleted = stg === 'COMPLETED' || sts === 'COMPLETED' || sts === 'DEACTIVE' || sts === 'FAILED';
        const statusLabel = isCompleted ? 'Completed' : rc.status === 'HARVESTING' ? 'Harvesting' : rc.status;
        allCropsList.push({
          id: rc.id,
          cropId: rc.id,
          cropName: rc.cropName,
          fieldName: rc.plot?.name ? `${rc.plot.name} (${statusLabel})` : `Plot (${statusLabel})`,
          status: rc.status,
          isCompleted,
        });
      }
    });

    const totalFields = allCropsList.length;

    const getCleanName = (name: string): string => {
      if (!name) return '';
      return name
        .toLowerCase()
        .replace(/\([^)]*\)/g, '')
        .replace(/[^a-z0-9]/g, '')
        .trim();
    };

    // Data structures for field-level income and expense tracking
    const fieldIncomes: Record<string, number> = {};
    const fieldExpenses: Record<string, number> = {};
    let otherSalesIncome = 0;
    let otherSalesDiscount = 0;

    allCropsList.forEach((c) => {
      fieldIncomes[c.id] = 0;
      fieldExpenses[c.id] = 0;
    });

    // 1. Process Sale Bills (rawSaleBillsList) & Sale Records
    // Flatten into itemized entries with proportional delivery charge (added to income)
    // and proportional discount (added to expense)
    const allFlatSaleItems: Array<{
      cropId?: string;
      cropName: string;
      incomeAmount: number;
      discountAmount: number;
    }> = [];

    (rawSaleBillsList || []).forEach((bill: any) => {
      const deliveryVal = Number(bill.deliveryCharge) || 0;
      const discountVal = Number(bill.discountAmount) || 0;

      if (Array.isArray(bill.items) && bill.items.length > 0) {
        const rawSubtotal = bill.items.reduce((sum: number, i: any) => {
          return sum + (Number(i.amount) || ((Number(i.qty) || 1) * (Number(i.rate) || 0)));
        }, 0);

        bill.items.forEach((item: any) => {
          const itemBaseAmt = Number(item.amount) || ((Number(item.qty) || 1) * (Number(item.rate) || 0));
          const ratio = rawSubtotal > 0 ? itemBaseAmt / rawSubtotal : 1 / bill.items.length;

          const propDelivery = deliveryVal * ratio;
          const propDiscount = discountVal * ratio;
          const finalItemIncome = itemBaseAmt + propDelivery;

          allFlatSaleItems.push({
            cropId: item.cropId || bill.cropId,
            cropName: item.cropName || '',
            incomeAmount: finalItemIncome,
            discountAmount: propDiscount,
          });
        });
      } else {
        const billTotal = Number(bill.totalAmount) || 0;
        allFlatSaleItems.push({
          cropId: bill.cropId,
          cropName: bill.cropName || 'Crop Sale',
          incomeAmount: billTotal + deliveryVal,
          discountAmount: discountVal,
        });
      }
    });

    // Also process local/unsynced sales records not in rawSaleBillsList
    const dbBillIds = new Set<string>();
    const dbBillNos = new Set<string>();
    (rawSaleBillsList || []).forEach((b: any) => {
      if (b.id) dbBillIds.add(b.id);
      if (b.billNo) dbBillNos.add(b.billNo);
    });

    // Single source of truth: backend SaleBill records only (no stale local allSalesRecords merge)
    // 2. Allocate Sale Income and Sale Discounts to crop fields
    allFlatSaleItems.forEach((sItem) => {
      if (sItem.incomeAmount <= 0 && sItem.discountAmount <= 0) return;
      const sKey = getCleanName(sItem.cropName);

      // Direct crop ID matches
      const directMatches = allCropsList.filter(
        (c) => sItem.cropId && (sItem.cropId === c.id || (c.cropId && sItem.cropId === c.cropId))
      );

      if (directMatches.length > 0) {
        const incShare = sItem.incomeAmount / directMatches.length;
        const discShare = sItem.discountAmount / directMatches.length;
        directMatches.forEach((c) => {
          fieldIncomes[c.id] = (fieldIncomes[c.id] || 0) + incShare;
          fieldExpenses[c.id] = (fieldExpenses[c.id] || 0) + discShare;
        });
        return;
      }

      // Exact normalized crop name match first (prevents mixing crops like Rose vs Marigold)
      const exactNameMatches = allCropsList.filter((c) => {
        const cKey = getCleanName(c.cropName);
        return Boolean(sKey && cKey && sKey === cKey);
      });

      const nameMatches =
        exactNameMatches.length > 0
          ? exactNameMatches
          : allCropsList.filter((c) => {
              const cKey = getCleanName(c.cropName);
              if (!sKey || !cKey) return false;
              return sKey.includes(cKey) || cKey.includes(sKey);
            });

      if (nameMatches.length > 0) {
        const incShare = sItem.incomeAmount / nameMatches.length;
        const discShare = sItem.discountAmount / nameMatches.length;
        nameMatches.forEach((c) => {
          fieldIncomes[c.id] = (fieldIncomes[c.id] || 0) + incShare;
          fieldExpenses[c.id] = (fieldExpenses[c.id] || 0) + discShare;
        });
        return;
      }

      // Keep unmatched sales in separate Other/Unassigned bucket instead of mixing into other crops
      otherSalesIncome += sItem.incomeAmount;
      otherSalesDiscount += sItem.discountAmount;
    });

    // 3. Process Farm Expenses (expenses array) & allocate per crop field (keep general/untagged in separate 'Other / General Farm' row)
    let otherExpensesTotal = 0;
    (expenses || []).forEach((exp: any) => {
      const expAmt = Number(exp.amount) || 0;
      if (expAmt <= 0) return;

      const expCropId = exp.cropId || exp.cropCycleId || exp.cropCycle?.id;
      const expCropName = exp.cropName || exp.cropCycle?.cropName;
      const eKey = getCleanName(expCropName);

      // Explicitly tagged crop ID match
      const directMatches = allCropsList.filter(
        (c) => expCropId && (expCropId === c.id || (c.cropId && expCropId === c.cropId))
      );

      if (directMatches.length > 0) {
        const share = expAmt / directMatches.length;
        directMatches.forEach((c) => {
          fieldExpenses[c.id] = (fieldExpenses[c.id] || 0) + share;
        });
        return;
      }

      // Explicitly tagged crop name match
      const nameMatches = allCropsList.filter((c) => {
        const cKey = getCleanName(c.cropName);
        if (!eKey || !cKey) return false;
        return eKey.includes(cKey) || cKey.includes(eKey);
      });

      if (nameMatches.length > 0) {
        const share = expAmt / nameMatches.length;
        nameMatches.forEach((c) => {
          fieldExpenses[c.id] = (fieldExpenses[c.id] || 0) + share;
        });
        return;
      }

      // General / untagged farm expenses stay in their own separate bucket
      otherExpensesTotal += expAmt;
    });

    const rows = allCropsList.map((crop) => {
      const cropIdStr = crop.id;
      const cropName = crop.cropName || 'Crop';
      const fieldName = crop.fieldName || 'Field 1';
      const income = fieldIncomes[cropIdStr] || 0;
      const expense = fieldExpenses[cropIdStr] || 0;
      const net = income - expense;

      return {
        cropId: cropIdStr,
        cropName,
        fieldName,
        income,
        expense,
        net,
        isCompleted: Boolean(crop.isCompleted),
      };
    });

    const totalOtherExpense = otherExpensesTotal + otherSalesDiscount;
    if (totalOtherExpense > 0 || otherSalesIncome > 0) {
      rows.push({
        cropId: '__OTHER_FARM__',
        cropName: 'Other / General Farm',
        fieldName: 'Entire Farm',
        income: otherSalesIncome,
        expense: totalOtherExpense,
        net: otherSalesIncome - totalOtherExpense,
        isCompleted: false,
      });
    }

    return rows;
  }, [farmerCrops, myRealCrops, rawSaleBillsList, allSalesRecords, expenses]);

  const maxCropValue = Math.max(1, ...cropAnalysis.map((c) => Math.max(c.income, c.expense)));
  // Accounts Overview & active totals strictly reflect active crops; completed crops' accounting lives in Crop Performance
  const activeOnlySalesRevenue = useMemo(
    () => cropAnalysis.filter((c) => !c.isCompleted).reduce((sum, c) => sum + c.income, 0),
    [cropAnalysis],
  );
  const activeOnlySpent = useMemo(
    () => cropAnalysis.filter((c) => !c.isCompleted).reduce((sum, c) => sum + c.expense, 0),
    [cropAnalysis],
  );
  const activeOnlyNet = activeOnlySalesRevenue - activeOnlySpent;
  const completedCropIdSet = useMemo(() => {
    const set = new Set<string>();
    (myRealCrops ?? []).forEach((c) => {
      if (c.status === 'COMPLETED' || c.status === 'FAILED') {
        set.add(c.id);
      }
    });
    return set;
  }, [myRealCrops]);
  const activeOnlySalesCount = useMemo(
    () => unifiedSalesRecords.filter((s) => !s.cropId || !completedCropIdSet.has(s.cropId)).length,
    [unifiedSalesRecords, completedCropIdSet],
  );
  const activeOnlyExpenseCount = useMemo(
    () => (expenses ?? []).filter((e: any) => !e.cropCycleId || !completedCropIdSet.has(e.cropCycleId)).length,
    [expenses, completedCropIdSet],
  );
  const overallNet = activeOnlyNet;
  const maxOverallValue = Math.max(1, activeOnlySalesRevenue, activeOnlySpent);

  const selectedFarmerCrop = (harvestingCrops || [])?.find((c) => c.id === selectedCropId);

  // Load persisted last buyer+crop sale rates for autofill
  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    AppStorage.getItemAsync(`farmsking_last_buyer_crop_rates_${user.id}`)
      .then((raw) => {
        if (!active || !raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          setLastBuyerCropRates(parsed);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.id]);

  const currentBuyerRateKey = useMemo(() => {
    if (paymentMode === 'PARTY' && selectedParty?.id) return `party:${selectedParty.id}`;
    const cleanCash = cashBuyerName.trim().toLowerCase();
    return cleanCash ? `cash:${cleanCash}` : '';
  }, [paymentMode, selectedParty?.id, cashBuyerName]);

  const resolveLastBuyerCropRate = (cropId: string, cropName?: string, fallbackRate?: string): { rate: string; fromBuyerHistory: boolean } => {
    const baseCrop = stripCropBrackets(cropName).toLowerCase();
    if (currentBuyerRateKey) {
      const byId = lastBuyerCropRates[`${currentBuyerRateKey}::${cropId}`];
      if (byId && Number(byId) > 0) return { rate: byId, fromBuyerHistory: true };
      const byName = baseCrop ? lastBuyerCropRates[`${currentBuyerRateKey}::${baseCrop}`] : undefined;
      if (byName && Number(byName) > 0) return { rate: byName, fromBuyerHistory: true };

      // Fallback to historical DB SaleBills (already ordered newest first)
      if (Array.isArray(rawSaleBillsList)) {
        for (const bill of rawSaleBillsList) {
          const matchesBuyer =
            paymentMode === 'PARTY' && selectedParty?.id
              ? bill.partyId === selectedParty.id
              : bill.isCash && String(bill.partyName || '').trim().toLowerCase() === cashBuyerName.trim().toLowerCase();
          if (!matchesBuyer || !Array.isArray(bill.items)) continue;
          const matchedItem = bill.items.find(
            (it: any) =>
              (cropId && it.cropId === cropId) ||
              (baseCrop && stripCropBrackets(it.cropName).toLowerCase() === baseCrop),
          );
          if (matchedItem && Number(matchedItem.rate) > 0) {
            return { rate: String(matchedItem.rate), fromBuyerHistory: true };
          }
        }
      }
    }
    return { rate: fallbackRate || '', fromBuyerHistory: false };
  };

  // Autofill last sold rate for selected buyer + crop (only when not editing an existing bill)
  useEffect(() => {
    if (editingBillId || !selectedCropId) {
      setAutoFilledBuyerRate(null);
      return;
    }
    const found = (harvestingCrops || [])?.find((c) => c.id === selectedCropId);
    if (!found) return;
    const { rate, fromBuyerHistory } = resolveLastBuyerCropRate(found.id, found.cropName, found.pricePerUnit);
    setSaleRate(rate);
    setAutoFilledBuyerRate(fromBuyerHistory ? rate : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCropId, currentBuyerRateKey, editingBillId, rawSaleBillsList, lastBuyerCropRates]);

  const handleSelectFarmerCrop = (cropId: string) => {
    tap();
    setSelectedCropId(cropId);
    const found = (harvestingCrops || [])?.find((c) => c.id === cropId);
    if (found) {
      const { rate, fromBuyerHistory } = resolveLastBuyerCropRate(found.id, found.cropName, found.pricePerUnit);
      setSaleRate(rate);
      setAutoFilledBuyerRate(fromBuyerHistory ? rate : null);
    }
  };

  const resetSaleForm = () => {
    setSaleStep('FORM');
    setPaymentMode('CASH');
    setSelectedParty(null);
    setCashBuyerName('');
    setCashBuyerMobile('');
    setSaleQuantity('');
    setAmountReceived('');
    setAmountReceivedMode('CASH');
    setSaleItems([]);
    setSaleError(null);
    setSavedInvoice(null);
    setIsCropDropdownOpen(false);
    setSelectedCropId(harvestingCrops.length === 1 ? harvestingCrops[0].id : '');
    setSaleRate(harvestingCrops.length === 1 ? harvestingCrops[0].pricePerUnit : '');
    setSaleDiscount('');
    setSaleDelivery('');
    setSaleDescription('');
    setEditingBillId(null);
    setEditingBillNo(null);
    setWasEditingBill(false);
    setEditingPreviousBalance(null);
    setSaleDate(todayIso()); // ✅ Reset date to today for new sale
  };

  const getCropMaxRateDetails = (cropName: string, userSetPrice?: string | number) => {
    const baseName = cropName.split('(')[0].trim().toLowerCase();

    // 1. All prices from farmer crops across the system
    const cropRates = (farmerCrops || [])
      .filter((c) => c.cropName.split('(')[0].trim().toLowerCase() === baseName)
      .map((c) => Number(c.maxPricePerUnit || c.pricePerUnit || 0))
      .filter((r) => r > 0);

    // 2. All sales rates from all sales records across the system
    const salesRates = (allSalesRecords || [])
      .filter((s) => s.cropName.split('(')[0].trim().toLowerCase() === baseName)
      .map((s) => Number(s.pricePerUnit || 0))
      .filter((r) => r > 0);

    const ownRate = Number(userSetPrice || 0);
    const validRates = [...cropRates, ...salesRates, ownRate].filter((r) => r > 0);

    // Highest rate across all farmers
    const highestFarmerRate = validRates.length > 0 ? Math.max(...validRates) : 0;

    // Allow farmers to record any valid selling rate (up to 1,00,00,000)
    const maxAllowedRate = 10000000;

    return {
      highestFarmerRate,
      maxAllowedRate,
    };
  };

  const getCropEstimatedMaxRate = (cropName: string, userSetPrice?: string | number): number => {
    return getCropMaxRateDetails(cropName, userSetPrice).maxAllowedRate;
  };

  const onAddProductToCart = () => {
    setSaleError(null);
    const qty = Number(saleQuantity);
    const rate = Number(saleRate);
    if (!selectedFarmerCrop) {
      setSaleError('⚠️ Please select a crop first!');
      return;
    }
    if (!qty || qty <= 0 || !rate || rate <= 0) {
      setSaleError('⚠️ Please enter a valid sale quantity and rate.');
      return;
    }

    // Maximum rate rule: highest rate across all farmers + 10% max cap
    const { highestFarmerRate, maxAllowedRate } = getCropMaxRateDetails(
      selectedFarmerCrop.cropName,
      selectedFarmerCrop.maxPricePerUnit || selectedFarmerCrop.pricePerUnit
    );

    if (rate > maxAllowedRate) {
      setSaleError(
        `⚠️ Rate ₹${rate}/${selectedFarmerCrop.unit || 'unit'} exceeds maximum allowed limit! (Max allowed: ₹${maxAllowedRate.toLocaleString('en-IN')}/${selectedFarmerCrop.unit || 'unit'} [10% cap above highest farmer rate ₹${highestFarmerRate.toLocaleString('en-IN')}]).`
      );
      return;
    }

    tap();
    setSaleItems((prev) => [
      ...prev,
      {
        id: Date.now().toString(),
        cropId: selectedFarmerCrop.id,
        cropName: selectedFarmerCrop.cropName,
        unit: selectedFarmerCrop.unit,
        qty,
        rate,
        amount: qty * rate,
      },
    ]);
    setSaleQuantity('');
  };

  const onRemoveCartItem = (id: string) => {
    tap();
    setSaleItems((prev) => prev.filter((i) => i.id !== id));
  };

  const onSaveSale = async () => {
    setSaleError(null);
    let itemsToSave = [...saleItems];
    if (itemsToSave.length === 0) {
      const qty = Number(saleQuantity);
      const rate = Number(saleRate);
      if (selectedFarmerCrop && qty > 0 && rate > 0) {
        itemsToSave = [
          {
            id: Date.now().toString(),
            cropId: selectedFarmerCrop.id,
            cropName: selectedFarmerCrop.cropName,
            unit: selectedFarmerCrop.unit,
            qty,
            rate,
            amount: qty * rate,
          },
        ];
      } else {
        setSaleError('⚠️ Please add at least one product to the sale list.');
        return;
      }
    }
    if (paymentMode === 'PARTY' && !selectedParty) {
      setSaleError('⚠️ Please select a party or choose Cash.');
      return;
    }

    // Validate estimated max rate (+10% cap over all farmers) for all items in the cart
    for (const item of itemsToSave) {
      const crop = (harvestingCrops || [])?.find((c) => c.id === item.cropId) || (farmerCrops || [])?.find((c) => c.id === item.cropId);
      const { highestFarmerRate, maxAllowedRate } = getCropMaxRateDetails(
        item.cropName,
        crop?.maxPricePerUnit || crop?.pricePerUnit
      );
      if (item.rate > maxAllowedRate) {
        setSaleError(
          `⚠️ Rate for ${item.cropName} (₹${item.rate}/${item.unit || 'unit'}) exceeds maximum allowed limit! (Max allowed: ₹${maxAllowedRate.toLocaleString('en-IN')}/${item.unit || 'unit'} [10% cap above highest farmer rate ₹${highestFarmerRate.toLocaleString('en-IN')}]).`
        );
        return;
      }
    }

    tap();
    setIsSavingSale(true);
    const cashName = cashBuyerName.trim();
    const buyerName = paymentMode === 'PARTY' && selectedParty ? selectedParty.name : cashName || 'Cash Sale';

    try {
      const currentReceivedMode = paymentMode === 'PARTY' ? amountReceivedMode : 'CASH';
      const targetBillNo = editingBillNo || nextSuggestedBillNo;
      const calcTotalAmount = itemsToSave.reduce((sum, i) => sum + (Number(i.amount) || 0), 0);
      const discountVal = Number(saleDiscount) || 0;
      const deliveryVal = Number(saleDelivery) || 0;
      const calcNetCartAmount = Math.max(0, calcTotalAmount - discountVal + deliveryVal);
      const calcEffectiveAmountReceived = paymentMode === 'CASH' ? calcNetCartAmount : Number(amountReceived) || 0;
      const calcThisSaleBalance = calcNetCartAmount - calcEffectiveAmountReceived;

      const selectedPartyAddress =
        paymentMode === 'PARTY' && selectedParty ? selectedParty.address || undefined : undefined;

      const billPayload = {
        billNo: targetBillNo,
        farmerName: user?.name || 'Farmer',
        partyId: paymentMode === 'PARTY' ? selectedParty?.id : undefined,
        partyName: paymentMode === 'PARTY' && selectedParty ? selectedParty.name : cashName || 'Cash',
        partyMobile: paymentMode === 'PARTY' ? selectedParty?.mobile ?? undefined : cashBuyerMobile.trim() || undefined,
        partyAddress: selectedPartyAddress,
        isCash: paymentMode === 'CASH',
        amountReceivedMode: currentReceivedMode,
        items: itemsToSave.map((i) => ({ cropId: i.cropId || '', cropName: i.cropName, unit: i.unit || 'unit', qty: Number(i.qty) || 1, rate: Number(i.rate) || 0, amount: Number(i.amount) || 0 })),
        totalItems: itemsToSave.length,
        totalAmount: calcNetCartAmount,
        amountReceived: calcEffectiveAmountReceived,
        thisSaleBalance: calcThisSaleBalance,
        previousBalance: previousPartyBalance,
        netReceivable: paymentMode === 'PARTY' ? previousPartyBalance + calcThisSaleBalance : 0,
        discountAmount: discountVal,
        deliveryCharge: deliveryVal,
        notes: saleDescription.trim() || undefined,
        createdAt: saleDate && saleDate !== todayIso() ? new Date(`${saleDate}T12:00:00.000Z`).toISOString() : new Date().toISOString(),
      };

      // Save/update the bill snapshot FIRST so its real DB id can be linked onto the ledger entry.
      let billNo = targetBillNo;
      let realDbBillId: string | undefined = undefined;
      
      if (editingBillId) {
        try {
          const updatedBill = await updateSaleBill.mutateAsync({
            id: editingBillId,
            payload: billPayload,
          });
          billNo = updatedBill.billNo || editingBillNo || billNo;
          realDbBillId = updatedBill.id;
        } catch (err: any) {
          console.warn('Update sale bill online sync warning:', err);
          billNo = editingBillNo || billNo;
        }
      } else {
        try {
          const savedBill = await createSaleBill.mutateAsync(billPayload);
          billNo = savedBill.billNo || targetBillNo;
          realDbBillId = savedBill.id;
        } catch (err: any) {
          console.warn('Create sale bill error:', err);
          const msg = err?.response?.data?.message || err?.message || 'Could not save sale bill to server.';
          Alert.alert(t('common.error') || 'Error', Array.isArray(msg) ? msg.join(', ') : String(msg));
          setIsSavingSale(false);
          return;
        }
      }

      if (paymentMode === 'PARTY' && selectedParty) {
        const itemSummaryWithQty = itemsToSave.map((i) => `${i.cropName} (${i.qty} ${i.unit || 'unit'})`).join(', ');
        const reason = `Sale: ${itemSummaryWithQty}`;
        try {
          const validBillIdToPass = realDbBillId || editingBillId || undefined;
          await recordSaleLedger.mutateAsync({
            id: selectedParty.id,
            payload: {
              totalAmount: calcNetCartAmount,
              amountReceived: calcEffectiveAmountReceived,
              reason,
              saleBillId: validBillIdToPass,
            },
          });
        } catch (ledgerErr) {
          console.warn('Could not record party ledger entry:', ledgerErr);
        }
      }

      if (editingBillId) {
        const targetBillId = realDbBillId || editingBillId;
        const existingSales = allSalesRecords.filter(
          (s) =>
            (s.billId && (s.billId === editingBillId || s.billId === editingBillNo || (realDbBillId && s.billId === realDbBillId))) ||
            (s.billNo && (s.billNo === editingBillNo || s.billNo === editingBillId)) ||
            s.id === editingBillId
        );

        if (existingSales.length > 0) {
          itemsToSave.forEach((item, index) => {
            if (index < existingSales.length) {
              const existing = existingSales[index];
              updateSale(existing.id, {
                cropName: item.cropName,
                quantity: String(item.qty),
                pricePerUnit: String(item.rate),
                buyerName,
                totalAmount: item.amount,
                amountReceived: calcEffectiveAmountReceived,
                previousBalance: previousPartyBalance,
                amountReceivedMode: currentReceivedMode,
                notes: saleDescription.trim(),
                billId: targetBillId,
                billNo,
                partyId: paymentMode === 'PARTY' ? selectedParty?.id : undefined,
              }).catch(() => {});
            } else if (item.cropId) {
              recordSale(item.cropId, {
                quantity: String(item.qty),
                rate: String(item.rate),
                buyerName,
                billId: targetBillId,
                billNo,
                amountReceived: calcEffectiveAmountReceived,
                previousBalance: previousPartyBalance,
                amountReceivedMode: currentReceivedMode,
              }).catch(() => {});
            }
          });

          if (existingSales.length > itemsToSave.length) {
            for (let i = itemsToSave.length; i < existingSales.length; i++) {
              deleteSale(existingSales[i].id).catch(() => {});
            }
          }
        } else {
          itemsToSave.forEach((item) => {
            if (item.cropId) {
              recordSale(item.cropId, {
                quantity: String(item.qty),
                rate: String(item.rate),
                buyerName,
                billId: targetBillId,
                billNo,
                amountReceived: calcEffectiveAmountReceived,
                previousBalance: previousPartyBalance,
                amountReceivedMode: currentReceivedMode,
              }).catch(() => {});
            }
          });
        }
      } else {
        itemsToSave.forEach((item) => {
          if (item.cropId) {
            recordSale(item.cropId, {
              quantity: String(item.qty),
              rate: String(item.rate),
              buyerName,
              billId: realDbBillId,
              billNo,
              amountReceived: calcEffectiveAmountReceived,
              previousBalance: previousPartyBalance,
              amountReceivedMode: currentReceivedMode,
            }).catch(() => {});
          }
        });
      }

      // Persist last sold rate per buyer + crop so next sale to this buyer autofills automatically
      if (currentBuyerRateKey && itemsToSave.length > 0) {
        setLastBuyerCropRates((prev) => {
          const next = { ...prev };
          itemsToSave.forEach((it) => {
            const rateNum = Number(it.rate);
            if (rateNum > 0) {
              const rateStr = String(rateNum);
              if (it.cropId) next[`${currentBuyerRateKey}::${it.cropId}`] = rateStr;
              const baseCrop = stripCropBrackets(it.cropName).toLowerCase();
              if (baseCrop) next[`${currentBuyerRateKey}::${baseCrop}`] = rateStr;
            }
          });
          if (user?.id) {
            AppStorage.setItemAsync(`farmsking_last_buyer_crop_rates_${user.id}`, JSON.stringify(next)).catch(() => {});
          }
          return next;
        });
      }

      await queryClient.refetchQueries({ queryKey: ['sale-bills', 'mine'] });
      queryClient.invalidateQueries({ queryKey: ['sale-bills'] });
      queryClient.invalidateQueries({ queryKey: ['market-rates'] });
      queryClient.invalidateQueries({ queryKey: ['farmer-crops'] });
      queryClient.invalidateQueries({ queryKey: ['parties'] });
      queryClient.invalidateQueries({ queryKey: ['parties', 'statement'] });
      queryClient.invalidateQueries({ queryKey: ['unified-parties'] });
      queryClient.invalidateQueries({ queryKey: ['labour-workers'] });
      queryClient.invalidateQueries({ queryKey: ['labour-dashboard'] });

      const now = new Date();
      const saleDateForBill = saleDate ? formatDateDDMMYYYY(saleDate) : now.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

      // Fetch the freshly created/updated bill directly from the DB API to construct invoice preview
      let invoice: SavedSaleInvoice | null = null;
      if (realDbBillId) {
        try {
          const dbBill = await saleBillsApi.getSaleBill(realDbBillId);
          if (dbBill) {
            const created = new Date(dbBill.createdAt || now);
            invoice = {
              billNo: dbBill.billNo,
              farmerName: user?.name || dbBill.farmerName || billPayload.farmerName,
              partyId: dbBill.partyId || billPayload.partyId,
              partyName: dbBill.partyName || billPayload.partyName,
              partyMobile: dbBill.partyMobile || billPayload.partyMobile,
              partyAddress: (dbBill as any).partyAddress || billPayload.partyAddress,
              isCash: dbBill.isCash,
              amountReceivedMode: (dbBill as any).amountReceivedMode || currentReceivedMode,
              items: (dbBill.items as any[] || []).map((bi: any, idx: number) => ({
                id: bi.id || String(idx),
                cropId: bi.cropId || '',
                cropName: bi.cropName || '',
                unit: bi.unit || 'unit',
                qty: Number(bi.qty) || 1,
                rate: Number(bi.rate) || 0,
                amount: Number(bi.amount) || ((Number(bi.qty) || 1) * (Number(bi.rate) || 0)),
              })),
              totalItems: dbBill.totalItems || billPayload.totalItems,
              totalAmount: Number(dbBill.totalAmount),
              amountReceived: Number(dbBill.amountReceived),
              thisSaleBalance: Number(dbBill.thisSaleBalance),
              previousBalance: Number(dbBill.previousBalance),
              netReceivable: Number(dbBill.netReceivable),
              discountAmount: dbBill.discountAmount !== undefined ? Number(dbBill.discountAmount) : billPayload.discountAmount,
              deliveryCharge: dbBill.deliveryCharge !== undefined ? Number(dbBill.deliveryCharge) : billPayload.deliveryCharge,
              notes: dbBill.notes || billPayload.notes,
              date: formatDateDDMMYYYY(created),
              time: created.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
            };
          }
        } catch (fetchErr) {
          console.warn('Could not fetch created bill from DB for preview:', fetchErr);
        }
      }

      if (!invoice) {
        invoice = {
          billNo,
          farmerName: billPayload.farmerName,
          partyId: billPayload.partyId,
          partyName: billPayload.partyName,
          partyMobile: billPayload.partyMobile,
          partyAddress: billPayload.partyAddress,
          isCash: billPayload.isCash,
          amountReceivedMode: currentReceivedMode,
          items: itemsToSave,
          totalItems: billPayload.totalItems,
          totalAmount: billPayload.totalAmount,
          amountReceived: billPayload.amountReceived,
          thisSaleBalance: billPayload.thisSaleBalance,
          previousBalance: billPayload.previousBalance,
          netReceivable: billPayload.netReceivable,
          discountAmount: billPayload.discountAmount,
          deliveryCharge: billPayload.deliveryCharge,
          notes: billPayload.notes,
          date: saleDateForBill,
          time: now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        };
      }

      setWasEditingBill(Boolean(editingBillId));
      setEditingBillId(null);
      setEditingBillNo(null);
      setSavedInvoice(invoice);
      setSaleStep('SAVED');
    } catch (err: any) {
      console.error('Save sale failed:', err);
      const serverMsg = err?.response?.data?.message || err?.message;
      const displayMsg = Array.isArray(serverMsg) ? serverMsg.join(', ') : serverMsg;
      setSaleError(displayMsg ? `⚠️ ${displayMsg}` : 'Failed to save sale. Please try again.');
    } finally {
      setIsSavingSale(false);
    }
  };

  const resetExpenseForm = () => {
    setEditingExpenseId(null);
    setAmount('');
    setVendorName('');
    setExpensePaidNow('');
    setExpenseParty(null);
    setExpensePaymentMode('CASH');
    setExpenseRecipientType('CASH');
    setQuantity('');
    setUnit('');
    setNotes('');
    setExpenseError(null);
    setExpenseCropType('CROP');
    setExpenseCropId(undefined);
  };

  const handleOpenEditExpense = (item: any) => {
    tap();
    setEditingExpenseId(item.id);
    setAmount(String(item.amount));
    setExpenseDate(item.expenseDate ? item.expenseDate.slice(0, 10) : todayIso());
    if (item.categoryId) setCategoryId(item.categoryId);
    setVendorName(item.vendorName || '');
    setNotes(item.notes || '');
    setQuantity(item.quantity ? String(item.quantity) : '');
    setUnit(item.unit || '');
    if (item.cropCycleId) {
      setExpenseCropType('CROP');
      setExpenseCropId(item.cropCycleId);
    } else {
      setExpenseCropType('OTHER');
      setExpenseCropId(undefined);
    }
    setExpenseError(null);
    setShowExpenseForm(true);
  };

  const onAddExpense = async () => {
    setExpenseError(null);
    const amountNum = Number(amount);
    if (!selectedFarmId) {
      setExpenseError('⚠️ Please select a farm first.');
      return;
    }
    const activeCatId = categoryId || displayCategories[0]?.id;

    if (isNaN(amountNum) || amountNum < 0 || (amount.trim() === '' && amountNum !== 0)) {
      setExpenseError('⚠️ Enter a valid amount (enter 0 for free farm activity).');
      return;
    }
    if (amountNum > 0 && expensePaymentMode === 'CREDIT' && !expenseParty) {
      setExpenseError('⚠️ Please select or add a Supplier / Party for credit expense.');
      return;
    }
    const paidNowNum = expensePaymentMode === 'CREDIT' ? Math.max(0, Number(expensePaidNow) || 0) : 0;
    if (expensePaymentMode === 'CREDIT' && paidNowNum > amountNum) {
      setExpenseError('⚠️ Paid Now amount cannot be greater than total expense amount.');
      return;
    }

    // Determine target farmId and plotId from crop if tagged to a crop
    let targetFarmId = selectedFarmId;
    let targetPlotId = plotId;

    if (expenseCropId) {
      const targetCrop = (myRealCrops ?? [])?.find((c) => c.id === expenseCropId);
      if (targetCrop && targetCrop.plot) {
        if (targetCrop.plot.farmId) targetFarmId = targetCrop.plot.farmId;
        if (targetCrop.plot.id) targetPlotId = targetCrop.plot.id;
      }
    }

    // Compose notes with labour work type & quantity if applicable
    const noteParts: string[] = [];
    if (expenseRecipientType === 'LABOUR') {
      const selectedWorkTypeObj = LABOUR_WORK_TYPES?.find((w) => w.id === labourWorkType);
      if (selectedWorkTypeObj) {
        noteParts.push(`Work: ${selectedWorkTypeObj.label}`);
      }
    }
    if (quantity) {
      noteParts.push(`Qty: ${quantity} ${unit || ''}`.trim());
    }
    if (notes.trim()) {
      noteParts.push(notes.trim());
    }
    const combinedNotes = noteParts.length > 0 ? noteParts.join(' | ') : undefined;

    try {
      if (editingExpenseId) {
        await updateExpense.mutateAsync({
          id: editingExpenseId,
          payload: {
            categoryId: activeCatId,
            cropCycleId: expenseCropId,
            amount: amountNum,
            expenseDate: expenseDate || todayIso(),
            plotId: targetPlotId,
            paymentMode: amountNum === 0 ? 'CASH' : expensePaymentMode,
            partyId: (amountNum > 0 && expensePaymentMode === 'CREDIT') ? expenseParty?.id : undefined,
            vendorName: (amountNum === 0) ? (vendorName.trim() || 'Self / Own Activity') : (expensePaymentMode !== 'CREDIT' ? vendorName.trim() || undefined : expenseParty?.name),
            quantity: quantity ? Number(quantity) : undefined,
            unit: unit.trim() || undefined,
            notes: combinedNotes,
          },
        });
      } else {
        await createExpense.mutateAsync({
          farmId: targetFarmId,
          categoryId: activeCatId,
          cropCycleId: expenseCropId,
          amount: amountNum,
          expenseDate: expenseDate || todayIso(),
          plotId: targetPlotId,
          paymentMode: amountNum === 0 ? 'CASH' : expensePaymentMode,
          partyId: (amountNum > 0 && expensePaymentMode === 'CREDIT') ? expenseParty?.id : undefined,
          vendorName: (amountNum === 0) ? (vendorName.trim() || 'Self / Own Activity') : (expensePaymentMode !== 'CREDIT' ? vendorName.trim() || undefined : expenseParty?.name),
          quantity: quantity ? Number(quantity) : undefined,
          unit: unit.trim() || undefined,
          notes: combinedNotes,
        });

        // If credit expense has an immediate partial/full payment, record it in the supplier's ledger
        if (expensePaymentMode === 'CREDIT' && expenseParty?.id && paidNowNum > 0) {
          const catLabel = (displayCategories || [])?.find((c) => c.id === activeCatId)?.labelEn || 'Farm Expense';
          await recordPaymentMade.mutateAsync({
            id: expenseParty.id,
            payload: {
              amount: paidNowNum,
              reason: `Paid now on ${catLabel}${notes.trim() ? `: ${notes.trim()}` : ''}`,
            },
          });
        }
      }

      const isCreditExpense = amountNum > 0 && expensePaymentMode === 'CREDIT';
      const creditRemainder = isCreditExpense ? Math.max(0, amountNum - paidNowNum) : 0;
      const createdVoucherData: UniversalVoucherData = {
        voucherType: 'EXPENSE',
        title: amountNum === 0 ? '🌿 FARM ACTIVITY STATEMENT SLIP' : (editingExpenseId ? '🔴 UPDATED FARM EXPENSE SLIP' : '🔴 FARM EXPENSE STATEMENT SLIP'),
        voucherNo: editingExpenseId ? `${editingExpenseId.replace(/^EXP-?/i, '').slice(0, 6).toUpperCase()}` : `${Date.now().toString().slice(-6)}`,
        date: expenseDate || todayIso(),
        farmerName: user?.name || 'Farmer',
        farmerPhone: user?.mobile || '',
        farmerVillage: user?.village || '',
        partyName: amountNum === 0 ? (vendorName.trim() || 'Self / Free Activity') : (expenseParty?.name || vendorName.trim() || (expenseRecipientType === 'LABOUR' ? 'Labour Worker' : 'Direct / Cash Vendor')),
        partyPhone: expenseParty?.mobile || undefined,
        partyRole: amountNum === 0 ? 'Farm Owner / Self' : (expenseRecipientType === 'LABOUR' ? 'Labour Worker' : isCreditExpense ? 'Supplier / Trader' : 'Cash Vendor'),
        amount: amountNum,
        paidNowAmount: isCreditExpense ? paidNowNum : undefined,
        creditAmount: isCreditExpense ? creditRemainder : undefined,
        paymentMode: amountNum === 0
          ? 'FREE / 0 Expense'
          : isCreditExpense
          ? (paidNowNum > 0 ? `CREDIT (₹${paidNowNum} Paid · ₹${creditRemainder} Bal)` : 'CREDIT / Account')
          : (expensePaymentMode === 'UPI' ? 'UPI / Direct' : 'CASH / Direct'),
        categoryOrWorkType: (displayCategories || [])?.find((c) => c.id === activeCatId)?.labelEn || (expenseRecipientType === 'LABOUR' ? labourWorkType : 'Farm Expense'),
        description: combinedNotes,
      };

      resetExpenseForm();
      setShowExpenseForm(false);
      setActiveVoucherData(createdVoucherData);
      setShowVoucherSlipModal(true);
    } catch (err: any) {
      console.error('Create expense error:', err);
      const serverMsg = err?.response?.data?.message || err?.message;
      const displayMsg = Array.isArray(serverMsg) ? serverMsg.join(', ') : serverMsg;
      setExpenseError(displayMsg ? `⚠️ ${displayMsg}` : 'Failed to save expense. Please try again.');
    }
  };

  const openExpenseSlipPreview = (item: any) => {
    tap();
    const cleanId = String(item.id || '').replace(/^EXP-?/i, '');
    setActiveVoucherData({
      voucherType: 'EXPENSE',
      title: '🔴 FARM EXPENSE STATEMENT SLIP',
      voucherNo: `${cleanId.slice(0, 6).toUpperCase()}`,
      date: item.expenseDate ? item.expenseDate.slice(0, 10) : todayIso(),
      farmerName: user?.name || 'Farmer',
      farmerPhone: user?.mobile || '',
      farmerVillage: user?.village || '',
      partyName: item.vendorName || (item.party ? item.party.name : 'Direct Cash Vendor'),
      partyPhone: item.party ? item.party.mobile : undefined,
      partyRole: item.vendorName ? 'Vendor / Merchant' : 'Farm Expense',
      amount: Number(item.amount),
      paymentMode: item.paymentMode || 'CASH',
      categoryOrWorkType: item.category ? item.category.labelEn : 'Farm Input Expense',
      description: item.notes || undefined,
    });
    setShowVoucherSlipModal(true);
  };

  if (!isLoadingMyRealCrops && (myRealCrops?.length ?? 0) === 0 && farmerCrops.length === 0) {
    return (
      <View style={[styles.container, { backgroundColor: colors.bg }]}>
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 24 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          <View
            style={{
              width: '100%',
              maxWidth: 440,
              backgroundColor: colors.cardBg,
              borderColor: colors.cardBorder,
              borderWidth: 1,
              borderRadius: 20,
              padding: 24,
              alignItems: 'center',
              gap: 14,
              ...premiumShadow(colors.shadowColor || '#0f172a', 'md'),
            }}
          >
            <View
              style={{
                width: 68,
                height: 68,
                borderRadius: 34,
                backgroundColor: isDark ? 'rgba(16, 185, 129, 0.16)' : '#dcfce7',
                borderWidth: 1.5,
                borderColor: isDark ? 'rgba(52, 211, 153, 0.4)' : '#86efac',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="leaf" size={32} color={isDark ? '#34d399' : '#15803d'} />
            </View>

            <Text style={{ fontSize: 18, fontFamily: FONT.extraBold, color: colors.text, textAlign: 'center' }}>
              Add Crops to Use Accounts
            </Text>

            <Text style={{ fontSize: 13, fontFamily: FONT.medium, color: colors.textMuted, textAlign: 'center', lineHeight: 20 }}>
              Please add at least one crop in My Crops first. Once a crop is added, Farm Expenses, Crop Sales, Payments, and Labour features will unlock automatically.
            </Text>

            <TouchableOpacity
              style={{
                backgroundColor: '#e11d48',
                paddingHorizontal: 22,
                paddingVertical: 12,
                borderRadius: 24,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                marginTop: 4,
              }}
              activeOpacity={0.85}
              onPress={() => {
                tap();
                router.push('/(user)/(tabs)/farm' as any);
              }}
            >
              <Ionicons name="add-circle" size={18} color="#ffffff" />
              <Text style={{ fontSize: 13.5, fontFamily: FONT.extraBold, color: '#ffffff' }}>
                + Add First Crop
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      {isAccountsLocked ? (
        <Pressable
          onPress={promptAddCropForAccounts}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 999,
            backgroundColor: isDark ? 'rgba(2, 13, 6, 0.92)' : 'rgba(248, 250, 252, 0.94)',
            justifyContent: 'center',
            alignItems: 'center',
            padding: 24,
          }}
        >
          <View
            style={{
              width: '100%',
              maxWidth: 360,
              backgroundColor: colors.cardBg,
              borderRadius: 18,
              borderWidth: 1,
              borderColor: colors.cardBorder,
              padding: 22,
              alignItems: 'center',
              gap: 10,
            }}
          >
            <View
              style={{
                width: 52,
                height: 52,
                borderRadius: 26,
                backgroundColor: 'rgba(245, 158, 11, 0.14)',
                justifyContent: 'center',
                alignItems: 'center',
              }}
            >
              <Ionicons name="lock-closed" size={24} color="#f59e0b" />
            </View>
            <Text style={{ fontSize: 17, fontFamily: FONT.extraBold, color: colors.text, textAlign: 'center' }}>
              Accounts Locked
            </Text>
            <Text style={{ fontSize: 13, fontFamily: FONT.medium, color: colors.textMuted, textAlign: 'center', lineHeight: 19 }}>
              Please add at least one crop first to work in Accounts.
            </Text>
            <TouchableOpacity
              onPress={promptAddCropForAccounts}
              activeOpacity={0.85}
              style={{
                marginTop: 6,
                backgroundColor: '#16a34a',
                paddingHorizontal: 20,
                paddingVertical: 11,
                borderRadius: 12,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Ionicons name="add-circle" size={17} color="#ffffff" />
              <Text style={{ fontSize: 13.5, fontFamily: FONT.extraBold, color: '#ffffff' }}>
                Add Crop
              </Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      ) : null}
      {/* Header */}
      <LinearGradient colors={colors.headerGradient} style={styles.hero}>
        {/* Unified Premium Pill Tab Switcher — Full-width 4-tab fit with zero horizontal scroll */}
        <View
          style={[
            styles.subTabBar,
            {
              width: '100%',
              backgroundColor: isDark ? 'rgba(15, 23, 42, 0.58)' : 'rgba(226, 232, 240, 0.85)',
              borderColor: isDark ? 'rgba(52, 211, 153, 0.25)' : 'rgba(203, 213, 225, 0.9)',
              borderWidth: 1,
              borderRadius: 14,
              padding: 4,
            },
          ]}
        >
          <Animated.View
            style={{
              position: 'absolute',
              top: 4,
              bottom: 4,
              left: tabSlideAnim,
              width: tabWidthAnim,
              backgroundColor: isDark ? '#10b981' : '#15803d',
              borderRadius: 10,
              ...premiumShadow(isDark ? '#10b981' : '#15803d', 'sm'),
            }}
          />
          {(!isSupervisor || !user?.employerFarmerId) && (
            <TouchableOpacity
              onLayout={(e) => handleTabLayout('OVERVIEW', e.nativeEvent.layout)}
              style={[styles.subTabItem, { flex: 1, minWidth: 0, minHeight: 38, borderRadius: 10, paddingHorizontal: 4, gap: 4 }]}
              activeOpacity={0.8}
              onPress={() => { tap(); setRecordType('OVERVIEW'); }}
            >
              <Ionicons name="bar-chart" size={13} color={recordType === 'OVERVIEW' ? (isDark ? '#04160c' : '#ffffff') : (isDark ? '#cbd5e1' : '#334155')} />
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                style={[styles.subTabText, { fontSize: isMobile ? 11.5 : 12.5, flexShrink: 1, color: recordType === 'OVERVIEW' ? (isDark ? '#04160c' : '#ffffff') : (isDark ? '#cbd5e1' : '#334155'), fontFamily: recordType === 'OVERVIEW' ? FONT.extraBold : FONT.semiBold }]}
              >
                Overview
              </Text>
            </TouchableOpacity>
          )}

          {canViewSales && (
            <TouchableOpacity
              onLayout={(e) => handleTabLayout('SALES', e.nativeEvent.layout)}
              style={[styles.subTabItem, { flex: 1, minWidth: 0, minHeight: 38, borderRadius: 10, paddingHorizontal: 4, gap: 4 }]}
              activeOpacity={0.8}
              onPress={() => { tap(); setRecordType('SALES'); }}
            >
              <Ionicons name="trending-up" size={13} color={recordType === 'SALES' ? (isDark ? '#04160c' : '#ffffff') : (isDark ? '#cbd5e1' : '#334155')} />
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                style={[styles.subTabText, { fontSize: isMobile ? 11.5 : 12.5, flexShrink: 1, color: recordType === 'SALES' ? (isDark ? '#04160c' : '#ffffff') : (isDark ? '#cbd5e1' : '#334155'), fontFamily: recordType === 'SALES' ? FONT.extraBold : FONT.semiBold }]}
              >
                Sales
              </Text>
            </TouchableOpacity>
          )}

          {canViewExpenses && (
            <TouchableOpacity
              onLayout={(e) => handleTabLayout('EXPENSES', e.nativeEvent.layout)}
              style={[styles.subTabItem, { flex: 1, minWidth: 0, minHeight: 38, borderRadius: 10, paddingHorizontal: 4, gap: 4 }]}
              activeOpacity={0.8}
              onPress={() => { tap(); setRecordType('EXPENSES'); }}
            >
              <Ionicons name="receipt" size={13} color={recordType === 'EXPENSES' ? (isDark ? '#04160c' : '#ffffff') : (isDark ? '#cbd5e1' : '#334155')} />
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                style={[styles.subTabText, { fontSize: isMobile ? 11.5 : 12.5, flexShrink: 1, color: recordType === 'EXPENSES' ? (isDark ? '#04160c' : '#ffffff') : (isDark ? '#cbd5e1' : '#334155'), fontFamily: recordType === 'EXPENSES' ? FONT.extraBold : FONT.semiBold }]}
              >
                Expenses
              </Text>
            </TouchableOpacity>
          )}

          {(canViewSales || canViewExpenses || canViewLabour || canViewParties) && (
            <TouchableOpacity
              onLayout={(e) => handleTabLayout('KHATA', e.nativeEvent.layout)}
              style={[styles.subTabItem, { flex: 1, minWidth: 0, minHeight: 38, borderRadius: 10, paddingHorizontal: 4, gap: 4 }]}
              activeOpacity={0.8}
              onPress={() => { tap(); setRecordType('KHATA'); }}
            >
              <Ionicons name="book" size={13} color={recordType === 'KHATA' ? (isDark ? '#04160c' : '#ffffff') : (isDark ? '#cbd5e1' : '#334155')} />
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                style={[styles.subTabText, { fontSize: isMobile ? 11.5 : 12.5, flexShrink: 1, color: recordType === 'KHATA' ? (isDark ? '#04160c' : '#ffffff') : (isDark ? '#cbd5e1' : '#334155'), fontFamily: recordType === 'KHATA' ? FONT.extraBold : FONT.semiBold }]}
              >
                Khata
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </LinearGradient>

      {/* Main Content */}
      {farmsLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={theme.primary} size="large" />
        </View>
      ) : (
        <>
          {recordType === 'SALES' ? (
            /* CROP SALES TAB */
            <View style={{ flex: 1 }}>
              {/* Sales Summary Bar */}
              <View style={[styles.summaryBar, isDark && { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, borderBottomColor: colors.cardBorder }]}>
                <View style={{ flex: 1, minWidth: 0, paddingRight: 10 }}>
                  <Text style={[styles.totalLabel, isDark && { color: colors.textMuted }]} numberOfLines={1}>Total Sales Revenue</Text>
                  <Text style={styles.salesValue} numberOfLines={1} adjustsFontSizeToFit>{formatInr(totalSalesRevenue)}</Text>
                </View>
                {canAddSales && (
                  <TouchableOpacity
                    style={styles.addSalesCTA}
                    activeOpacity={0.8}
                    onPress={() => {
                      tap();
                      resetSaleForm();
                      setShowSaleForm(true);
                    }}
                  >
                    <Ionicons name="add" size={16} color="#ffffff" />
                    <Text style={styles.addSalesCTAText}>Sale</Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* Sales List view mode — Premium Horizontal Scrollable Tabs */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.salesViewModeRow}
                style={{ flexGrow: 0, marginBottom: 4 }}
              >
                {(
                  [
                    { id: 'ALL', label: 'All Time', icon: 'globe-outline' },
                    { id: 'MONTH', label: 'This Month', icon: 'calendar-outline' },
                    { id: 'TODAY', label: 'Today', icon: 'today-outline' },
                    { id: 'PERIOD', label: 'Custom Period', icon: 'options-outline' },
                    { id: 'BUYER', label: 'Buyer-wise', icon: 'people-outline' },
                  ] as const
                ).map((mode) => {
                  const isActive = salesViewMode === mode.id;
                  return (
                    <TouchableOpacity
                      key={mode.id}
                      style={[
                        styles.salesViewModeChip,
                        isDark && { backgroundColor: colors.cardBg, borderColor: colors.cardBorder },
                        isActive && styles.salesViewModeChipActive,
                      ]}
                      activeOpacity={0.8}
                      onPress={() => {
                        tap();
                        setSalesViewMode(mode.id);
                        setExpandedSalesGroup(null);
                      }}
                    >
                      <Ionicons
                        name={mode.icon}
                        size={13}
                        color={isActive ? '#ffffff' : isDark ? colors.textMuted : '#64748b'}
                      />
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.salesViewModeChipText,
                          isDark && { color: colors.text },
                          isActive && styles.salesViewModeChipTextActive,
                        ]}
                      >
                        {mode.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Custom Period Date Range Bar */}
              {salesViewMode === 'PERIOD' && (
                <View style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  backgroundColor: isDark ? colors.cardBg : '#f8fafc',
                  borderWidth: 1,
                  borderColor: isDark ? colors.cardBorder : '#cbd5e1',
                  borderRadius: RADIUS.md,
                  paddingHorizontal: 10,
                  paddingVertical: 8,
                  marginBottom: 8,
                  gap: 8,
                }}>
                  {/* From Date */}
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: isDark ? colors.textMuted : '#64748b', marginBottom: 2 }}>FROM DATE</Text>
                    <TouchableOpacity
                      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: isDark ? '#0b1329' : '#fff', borderWidth: 1, borderColor: isDark ? colors.cardBorder : '#cbd5e1', borderRadius: RADIUS.sm, paddingHorizontal: 8, paddingVertical: 5 }}
                      onPress={() => { tap(); setShowFromDatePicker(true); }}
                      activeOpacity={0.8}
                    >
                      <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: isDark ? colors.text : '#0f172a' }}>{formatDateDDMMYYYY(salesFromDate)}</Text>
                      <Ionicons name="calendar" size={14} color="#16a34a" />
                    </TouchableOpacity>
                  </View>

                  <Ionicons name="arrow-forward" size={14} color={isDark ? colors.textMuted : '#64748b'} style={{ marginTop: 12 }} />

                  {/* To Date */}
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: isDark ? colors.textMuted : '#64748b', marginBottom: 2 }}>TO DATE</Text>
                    <TouchableOpacity
                      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: isDark ? '#0b1329' : '#fff', borderWidth: 1, borderColor: isDark ? colors.cardBorder : '#cbd5e1', borderRadius: RADIUS.sm, paddingHorizontal: 8, paddingVertical: 5 }}
                      onPress={() => { tap(); setShowToDatePicker(true); }}
                      activeOpacity={0.8}
                    >
                      <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: isDark ? colors.text : '#0f172a' }}>{formatDateDDMMYYYY(salesToDate)}</Text>
                      <Ionicons name="calendar" size={14} color="#16a34a" />
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {/* Interactive Calendar Modals for Custom Period Selection */}
              {renderPeriodCalendarModal(
                '📅 Select From Date',
                salesFromDate,
                setSalesFromDate,
                showFromDatePicker,
                () => setShowFromDatePicker(false)
              )}
              {renderPeriodCalendarModal(
                '📅 Select To Date',
                salesToDate,
                setSalesToDate,
                showToDatePicker,
                () => setShowToDatePicker(false)
              )}

              {activeSalesList.length === 0 ? (
                <View style={styles.center}>
                  <Ionicons name="cart-outline" size={36} color={isDark ? '#334155' : '#cbd5e1'} />
                  <Text style={[styles.emptyText, isDark && { color: colors.text }]}>No sales recorded for this period.</Text>
                  <Text style={[styles.emptySub, isDark && { color: colors.textMuted }]}>Tap "+ Sale" to log revenue from your harvested crops.</Text>
                </View>
              ) : (salesViewMode !== 'BUYER') ? (
                <View style={{ borderWidth: 1, borderColor: isDark ? colors.cardBorder : '#cbd5e1', borderRadius: 8, overflow: 'hidden', backgroundColor: isDark ? colors.cardBg : '#ffffff', marginBottom: 16 }}>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ minWidth: 720, flexGrow: 1 }}>
                    <View style={{ flex: 1, minWidth: 720 }}>
                      {/* Table Header Row */}
                      <View style={{ flexDirection: 'row', backgroundColor: isDark ? '#0f172a' : '#334155', paddingVertical: 8, paddingHorizontal: 8, alignItems: 'center', minWidth: 720 }}>
                        <Text style={{ width: 75, fontSize: 9.5, fontFamily: FONT.bold, color: '#ffffff' }}>BILL NO.</Text>
                        <Text style={{ width: 70, fontSize: 9.5, fontFamily: FONT.bold, color: '#e2e8f0' }}>DATE</Text>
                        <Text style={{ width: 105, fontSize: 9.5, fontFamily: FONT.bold, color: '#ffffff' }}>PARTY</Text>
                        <Text style={{ flex: 1.5, minWidth: 140, fontSize: 9.5, fontFamily: FONT.bold, color: '#ffffff' }}>BILL ITEMS</Text>
                        <Text style={{ width: 100, fontSize: 9.5, fontFamily: FONT.bold, color: '#ffffff', textAlign: 'right', paddingRight: 6 }}>NET SALE AMT</Text>
                        <Text style={{ width: 110, fontSize: 9.5, fontFamily: FONT.bold, color: '#ffffff', textAlign: 'right', paddingRight: 6 }}>RECEIVED</Text>
                        <Text style={{ width: 60, fontSize: 9.5, fontFamily: FONT.bold, color: '#ffffff', textAlign: 'center' }}>ACTION</Text>
                      </View>

                      {/* Table Body Rows */}
                      <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />} showsVerticalScrollIndicator={false} nestedScrollEnabled style={{ maxHeight: 600 }}>
                        {activeSalesList.map((item, index) => renderSaleRowItem(item, index))}
                      </ScrollView>
                    </View>
                  </ScrollView>
                </View>
              ) : (
                <ScrollView
                  contentContainerStyle={styles.list}
                  showsVerticalScrollIndicator={false}
                  refreshControl={
                    <RefreshControl
                      refreshing={refreshing}
                      onRefresh={onRefresh}
                      tintColor="#16a34a"
                      colors={['#16a34a', '#10b981']}
                    />
                  }
                >
                  {salesByBuyer.map((group) => {
                    const isExpanded = expandedSalesGroup === group.name;
                    return (
                      <View key={group.name} style={styles.salesGroupBlock}>
                        <TouchableOpacity
                          style={[styles.salesGroupHeader, isDark && { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, borderWidth: 1 }]}
                          activeOpacity={0.7}
                          onPress={() => {
                            tap();
                            setExpandedSalesGroup((cur) => (cur === group.name ? null : group.name));
                          }}
                        >
                          <Ionicons name={isExpanded ? 'chevron-down' : 'chevron-forward'} size={14} color={isDark ? colors.textMuted : '#64748b'} />
                          <Text style={[styles.salesGroupName, isDark && { color: colors.text }]} numberOfLines={1}>
                            🤝 Buyer: {group.name} <Text style={styles.salesGroupCount}>({group.entries.length})</Text>
                          </Text>
                          <Text style={styles.salesGroupTotal}>{formatInr(group.total)}</Text>
                        </TouchableOpacity>
                        {isExpanded ? (
                          <View style={{ borderWidth: 1, borderColor: isDark ? colors.cardBorder : '#cbd5e1', borderRadius: 8, overflow: 'hidden', backgroundColor: isDark ? colors.cardBg : '#ffffff', marginTop: 6 }}>
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ minWidth: 720, flexGrow: 1 }}>
                              <View style={{ flex: 1, minWidth: 720 }}>
                                <View style={{ flexDirection: 'row', backgroundColor: isDark ? '#0f172a' : '#334155', paddingVertical: 7, paddingHorizontal: 8, alignItems: 'center', minWidth: 720 }}>
                                  <Text style={{ width: 75, fontSize: 9.5, fontFamily: FONT.bold, color: '#ffffff' }}>BILL NO.</Text>
                                  <Text style={{ width: 70, fontSize: 9.5, fontFamily: FONT.bold, color: '#e2e8f0' }}>DATE</Text>
                                  <Text style={{ width: 105, fontSize: 9.5, fontFamily: FONT.bold, color: '#ffffff' }}>PARTY</Text>
                                  <Text style={{ flex: 1.5, minWidth: 140, fontSize: 9.5, fontFamily: FONT.bold, color: '#ffffff' }}>BILL ITEMS</Text>
                                  <Text style={{ width: 100, fontSize: 9.5, fontFamily: FONT.bold, color: '#ffffff', textAlign: 'right', paddingRight: 6 }}>NET SALE AMT</Text>
                                  <Text style={{ width: 110, fontSize: 9.5, fontFamily: FONT.bold, color: '#ffffff', textAlign: 'right', paddingRight: 6 }}>RECEIVED</Text>
                                  <Text style={{ width: 60, fontSize: 9.5, fontFamily: FONT.bold, color: '#ffffff', textAlign: 'center' }}>ACTION</Text>
                                </View>
                                {group.entries.map((item, idx) => renderSaleRowItem(item, idx))}
                              </View>
                            </ScrollView>
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </ScrollView>
              )}

              {/* Sale Form Modal */}
              <Modal visible={showSaleForm} transparent animationType="slide" onRequestClose={() => setShowSaleForm(false)}>
                <KeyboardAvoidingView
                  style={{ flex: 1 }}
                  behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                  keyboardVerticalOffset={Platform.OS === 'ios' ? 24 : 0}
                >
                  <View style={styles.modalOverlay}>
                    <View style={[styles.modalCard, isDark && { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, borderWidth: 1 }, { width: '96%', maxWidth: 600, maxHeight: '94%', padding: isMobile ? 10 : 16, paddingBottom: 20 }]}>
                      {saleStep === 'FORM' ? (
                        <ScrollView
                          showsVerticalScrollIndicator={false}
                          keyboardShouldPersistTaps="handled"
                          contentContainerStyle={{ paddingBottom: 140 }}
                        >
                          {/* Header Bar with Date at Top */}
                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: isDark ? colors.cardBorder : '#f1f5f9' }}>
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text style={{ fontSize: 16, fontFamily: FONT.extraBold, color: colors.text }}>
                                {editingBillId ? `✏️ Edit Sale · Ref. No. ${editingBillNo}` : `New Sale · Ref. No. ${nextSuggestedBillNo}`}
                              </Text>
                              {!editingBillId && (
                                <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#64748b' }}>
                                  Auto Ref. No. {nextSuggestedBillNo}
                                </Text>
                              )}
                            </View>

                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            {/* Date Field at Top — Calendar Picker */}
                            <TouchableOpacity
                              style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: isDark ? '#0b1329' : '#f8fafc', borderWidth: 1, borderColor: isDark ? colors.cardBorder : '#e2e8f0', borderRadius: RADIUS.md, paddingHorizontal: 10, paddingVertical: 6 }}
                              onPress={() => { tap(); setShowSaleDatePicker(true); }}
                              activeOpacity={0.8}
                            >
                              <Ionicons name="calendar-outline" size={14} color="#16a34a" />
                              <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: isDark ? colors.text : '#0f172a' }}>{formatDateDDMMYYYY(saleDate)}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              onPress={() => setShowSaleForm(false)}
                              style={{ padding: 4, borderRadius: RADIUS.pill, backgroundColor: isDark ? '#1e293b' : '#f1f5f9' }}
                            >
                              <Ionicons name="close" size={18} color="#475569" />
                            </TouchableOpacity>
                          </View>
                        </View>

                        {/* Mini Calendar Date Picker Overlay */}
                        {showSaleDatePicker && (
                          <View style={{ position: 'relative', zIndex: 999 }}>
                            <TouchableOpacity style={{ position: (Platform.OS === 'web' ? 'fixed' : 'absolute') as any, top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'transparent' }} onPress={() => setShowSaleDatePicker(false)} activeOpacity={1} />
                            <View style={{ position: 'absolute', top: 0, right: 0, zIndex: 1000, backgroundColor: isDark ? colors.cardBg : '#ffffff', borderRadius: RADIUS.lg, borderWidth: 1, borderColor: isDark ? colors.cardBorder : '#e2e8f0', padding: 12, width: 260, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 12, elevation: 8 }}>
                              {/* Month/Year Navigation */}
                              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                                <TouchableOpacity onPress={() => shiftCalMonth(-1)} style={{ padding: 4 }}>
                                  <Ionicons name="chevron-back" size={18} color={isDark ? colors.text : '#475569'} />
                                </TouchableOpacity>
                                <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: isDark ? colors.text : '#0f172a' }}>{calMonthNames[calData.month]} {calData.year}</Text>
                                <TouchableOpacity onPress={() => shiftCalMonth(1)} style={{ padding: 4 }}>
                                  <Ionicons name="chevron-forward" size={18} color={isDark ? colors.text : '#475569'} />
                                </TouchableOpacity>
                              </View>
                              {/* Day Names Header */}
                              <View style={{ flexDirection: 'row', marginBottom: 4 }}>
                                {calDayNames.map((dn) => (
                                  <Text key={dn} style={{ flex: 1, textAlign: 'center', fontSize: 10, fontFamily: FONT.bold, color: isDark ? colors.textMuted : '#94a3b8' }}>{dn}</Text>
                                ))}
                              </View>
                              {/* Day Grid */}
                              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                                {Array.from({ length: calData.firstDay }).map((_, i) => (
                                  <View key={`empty-${i}`} style={{ width: '14.28%', height: 32 }} />
                                ))}
                                {Array.from({ length: calData.daysInMonth }).map((_, i) => {
                                  const day = i + 1;
                                  const cleanDateStr = getCleanIsoDate(saleDate);
                                  const selDay = parseInt(cleanDateStr.split('-')[2], 10);
                                  const isSelected = day === selDay;
                                  return (
                                    <TouchableOpacity
                                      key={day}
                                      onPress={() => selectCalDay(day)}
                                      style={{ width: '14.28%', height: 32, justifyContent: 'center', alignItems: 'center', borderRadius: 16, backgroundColor: isSelected ? '#16a34a' : 'transparent' }}
                                    >
                                      <Text style={{ fontSize: 12, fontFamily: isSelected ? FONT.bold : FONT.medium, color: isSelected ? '#ffffff' : (isDark ? colors.text : '#334155') }}>{day}</Text>
                                    </TouchableOpacity>
                                  );
                                })}
                              </View>
                              {/* Today Button */}
                              <TouchableOpacity
                                onPress={() => { setSaleDate(todayIso()); setShowSaleDatePicker(false); }}
                                style={{ marginTop: 8, alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 5, borderRadius: RADIUS.pill, backgroundColor: isDark ? 'rgba(22, 163, 74, 0.2)' : '#f0fdf4', borderWidth: 1, borderColor: isDark ? 'rgba(22, 163, 74, 0.4)' : '#bbf7d0' }}
                              >
                                <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#16a34a' }}>Today</Text>
                              </TouchableOpacity>
                            </View>
                          </View>
                        )}

                        {/* Payment Mode & Party Picker Bar (Responsive!) */}
                        <View style={{ backgroundColor: isDark ? 'rgba(255, 255, 255, 0.03)' : '#f8fafc', padding: 8, borderRadius: RADIUS.md, borderWidth: 1, borderColor: isDark ? colors.cardBorder : '#e2e8f0', marginBottom: 10 }}>
                          <View style={{ flexDirection: isMobile ? 'column' : 'row', alignItems: isMobile ? 'stretch' : 'center', gap: 8 }}>
                            {/* Payment Mode Toggles */}
                            <View style={{ flexDirection: 'row', gap: 4 }}>
                              <TouchableOpacity
                                style={[styles.paymentModeChip, { flex: isMobile ? 1 : 0, paddingVertical: 6, paddingHorizontal: 10, backgroundColor: paymentMode === 'CASH' ? '#16a34a' : (isDark ? '#0b1329' : '#f1f5f9'), borderColor: paymentMode === 'CASH' ? '#16a34a' : (isDark ? colors.cardBorder : '#cbd5e1') }]}
                                onPress={() => {
                                  tap();
                                  setPaymentMode('CASH');
                                  setSelectedParty(null);
                                }}
                              >
                                <Ionicons name="cash-outline" size={13} color={paymentMode === 'CASH' ? '#fff' : (isDark ? colors.text : '#475569')} />
                                <Text style={[styles.paymentModeChipText, { fontSize: 11.5, color: paymentMode === 'CASH' ? '#fff' : (isDark ? colors.text : '#475569') }]}>Cash</Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                style={[styles.paymentModeChip, { flex: isMobile ? 1 : 0, paddingVertical: 6, paddingHorizontal: 10, backgroundColor: paymentMode === 'PARTY' ? '#16a34a' : (isDark ? '#0b1329' : '#f1f5f9'), borderColor: paymentMode === 'PARTY' ? '#16a34a' : (isDark ? colors.cardBorder : '#cbd5e1') }]}
                                onPress={() => {
                                  tap();
                                  setPaymentMode('PARTY');
                                }}
                              >
                                <Ionicons name="people-outline" size={13} color={paymentMode === 'PARTY' ? '#fff' : (isDark ? colors.text : '#475569')} />
                                <Text style={[styles.paymentModeChipText, { fontSize: 11.5, color: paymentMode === 'PARTY' ? '#fff' : (isDark ? colors.text : '#475569') }]}>Party</Text>
                              </TouchableOpacity>
                            </View>

                            {/* Party Search + Add Party Button */}
                            {paymentMode === 'PARTY' ? (
                              <View style={{ flex: 1 }}>
                                <PartyPicker
                                  parties={parties}
                                  labourWorkers={expenseLabourWorkers}
                                  selectedParty={selectedParty}
                                  onSelect={setSelectedParty}
                                  onCreate={async (payload) => createParty.mutateAsync(payload)}
                                  accentColor="#16a34a"
                                  hideLabel
                                  inlineAddButton
                                  placeholder="Select or search party..."
                                />
                              </View>
                            ) : (
                              <View style={{ flex: 1, flexDirection: isMobile ? 'column' : 'row', gap: 6 }}>
                                <TextInput
                                  style={[styles.input, { flex: 1, paddingVertical: 5, fontSize: 12, height: 38, backgroundColor: isDark ? '#0b1329' : '#ffffff', borderColor: isDark ? colors.cardBorder : '#cbd5e1', color: isDark ? '#ffffff' : '#0f172a' }]}
                                  placeholder="Buyer Name (Optional)"
                                  placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                                  value={cashBuyerName}
                                  onChangeText={setCashBuyerName}
                                />
                                <TextInput
                                  style={[styles.input, { flex: 1, paddingVertical: 5, fontSize: 12, height: 38, backgroundColor: isDark ? '#0b1329' : '#ffffff', borderColor: isDark ? colors.cardBorder : '#cbd5e1', color: isDark ? '#ffffff' : '#0f172a' }]}
                                  placeholder="Buyer Mobile (Optional)"
                                  placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                                  keyboardType="phone-pad"
                                  maxLength={10}
                                  value={cashBuyerMobile}
                                  onChangeText={setCashBuyerMobile}
                                />
                              </View>
                            )}
                          </View>
                        </View>

                        {/* Product Entry Box — Responsive Mobile & Desktop Layout */}
                        <View style={{ backgroundColor: isDark ? 'rgba(255, 255, 255, 0.04)' : '#ffffff', padding: 8, borderRadius: RADIUS.md, borderWidth: 1, borderColor: isDark ? colors.cardBorder : '#cbd5e1', marginBottom: 10, zIndex: 50 }}>
                          <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: isDark ? colors.text : '#334155', marginBottom: 6 }}>📦 Add Item</Text>

                          {isMobile ? (
                            <View style={{ gap: 8 }}>
                              {/* 1. Product Dropdown (Full Width on Mobile - Inline Touch Responsive) */}
                              <View style={{ width: '100%' }}>
                                <TouchableOpacity
                                  style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    borderWidth: 1.5,
                                    borderColor: isCropDropdownOpen ? '#16a34a' : (isDark ? colors.cardBorder : '#cbd5e1'),
                                    borderRadius: RADIUS.md,
                                    paddingHorizontal: 10,
                                    height: 40,
                                    backgroundColor: isDark ? '#0b1329' : '#f8fafc',
                                  }}
                                  onPress={() => { tap(); setIsCropDropdownOpen((prev) => !prev); }}
                                  activeOpacity={0.8}
                                >
                                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                                    <Ionicons name="cube-outline" size={16} color="#16a34a" />
                                    <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: selectedFarmerCrop ? (isDark ? colors.text : '#0f172a') : (isDark ? '#64748b' : '#94a3b8') }} numberOfLines={1}>
                                      {selectedFarmerCrop ? `${stripCropBrackets(selectedFarmerCrop.cropName)} (${selectedFarmerCrop.unit})` : 'Select Product / Crop'}
                                    </Text>
                                  </View>
                                  <Ionicons name={isCropDropdownOpen ? 'chevron-up' : 'chevron-down'} size={16} color={isDark ? colors.textMuted : '#64748b'} />
                                </TouchableOpacity>
                              </View>

                              {/* 2. QTY, Rate, Amount Row */}
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                <View style={{ flex: 1 }}>
                                  <TextInput
                                    style={[styles.input, { height: 38, paddingVertical: 4, paddingHorizontal: 5, fontSize: 12, backgroundColor: isDark ? '#0b1329' : '#ffffff', borderColor: isDark ? colors.cardBorder : '#cbd5e1', color: isDark ? '#ffffff' : '#0f172a' }]}
                                    placeholder={`QTY (${selectedFarmerCrop?.unit || 'Kg'})`}
                                    placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                                    keyboardType="numeric"
                                    value={saleQuantity}
                                    onChangeText={setSaleQuantity}
                                  />
                                </View>
                                <View style={{ flex: 1 }}>
                                  <TextInput
                                    style={[styles.input, { height: 38, paddingVertical: 4, paddingHorizontal: 5, fontSize: 12, backgroundColor: isDark ? '#0b1329' : '#ffffff', borderColor: isDark ? colors.cardBorder : '#cbd5e1', color: isDark ? '#ffffff' : '#0f172a' }]}
                                    placeholder="RATE (₹)"
                                    placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                                    keyboardType="numeric"
                                    value={saleRate}
                                    onChangeText={setSaleRate}
                                  />
                                </View>
                                <View style={{
                                  flex: 1.2,
                                  height: 38,
                                  backgroundColor: isDark ? 'rgba(22, 163, 74, 0.15)' : '#f0fdf4',
                                  borderWidth: 1,
                                  borderColor: isDark ? 'rgba(22, 163, 74, 0.35)' : '#bbf7d0',
                                  borderRadius: RADIUS.md,
                                  justifyContent: 'center',
                                  alignItems: 'center',
                                  paddingHorizontal: 2,
                                }}>
                                  <Text style={{ fontSize: 9, fontFamily: FONT.medium, color: isDark ? '#86efac' : '#15803d' }}>AMOUNT</Text>
                                  <Text style={{ fontSize: 11.5, fontFamily: FONT.extraBold, color: '#16a34a' }} numberOfLines={1}>
                                    ₹{((Number(saleQuantity) || 0) * (Number(saleRate) || 0)).toLocaleString('en-IN')}
                                  </Text>
                                </View>
                              </View>

                              {/* 3. Full width Add button on mobile */}
                              <TouchableOpacity
                                style={{
                                  height: 38,
                                  backgroundColor: '#16a34a',
                                  borderRadius: RADIUS.md,
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: 4,
                                }}
                                activeOpacity={0.85}
                                onPress={onAddProductToCart}
                              >
                                <Ionicons name="add-circle" size={16} color="#ffffff" />
                                <Text style={{ color: '#ffffff', fontFamily: FONT.bold, fontSize: 12.5 }}>Add Item to List</Text>
                              </TouchableOpacity>
                            </View>
                          ) : (
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                              {/* 1. Product Dropdown */}
                              <View style={{ flex: 2, position: 'relative' }}>
                                <TouchableOpacity
                                  style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    borderWidth: 1.5,
                                    borderColor: isCropDropdownOpen ? '#16a34a' : (isDark ? colors.cardBorder : '#cbd5e1'),
                                    borderRadius: RADIUS.md,
                                    paddingHorizontal: 8,
                                    height: 38,
                                    backgroundColor: isDark ? '#0b1329' : '#f8fafc',
                                  }}
                                  onPress={() => { tap(); setIsCropDropdownOpen((prev) => !prev); }}
                                >
                                  <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: selectedFarmerCrop ? (isDark ? colors.text : '#0f172a') : (isDark ? '#64748b' : '#94a3b8') }} numberOfLines={1}>
                                    {selectedFarmerCrop ? stripCropBrackets(selectedFarmerCrop.cropName) : 'Select Product'}
                                  </Text>
                                  <Ionicons name={isCropDropdownOpen ? 'chevron-up' : 'chevron-down'} size={15} color={isDark ? colors.textMuted : '#64748b'} />
                                </TouchableOpacity>
                              </View>

                              {/* 2. Quantity Input */}
                              <View style={{ flex: 1 }}>
                                <TextInput
                                  style={[styles.input, { height: 38, paddingVertical: 4, paddingHorizontal: 5, fontSize: 12, backgroundColor: isDark ? colors.cardBg : '#f8fafc', color: isDark ? colors.text : '#0f172a', borderColor: isDark ? colors.cardBorder : '#e2e8f0' }]}
                                  placeholder={`QTY (${selectedFarmerCrop?.unit || 'Kg'})`}
                                  placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                                  keyboardType="numeric"
                                  value={saleQuantity}
                                  onChangeText={setSaleQuantity}
                                />
                              </View>

                              {/* 3. Rate Input */}
                              <View style={{ flex: 1 }}>
                                <TextInput
                                  style={[styles.input, { height: 38, paddingVertical: 4, paddingHorizontal: 5, fontSize: 12, backgroundColor: isDark ? colors.cardBg : '#f8fafc', color: isDark ? colors.text : '#0f172a', borderColor: isDark ? colors.cardBorder : '#e2e8f0' }]}
                                  placeholder="RATE (₹)"
                                  placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                                  keyboardType="numeric"
                                  value={saleRate}
                                  onChangeText={setSaleRate}
                                />
                                {autoFilledBuyerRate ? (
                                  <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: '#16a34a', marginTop: 2 }} numberOfLines={1}>
                                    {t('lastBuyerRateHint', 'Last rate for this buyer')}: ₹{autoFilledBuyerRate}
                                  </Text>
                                ) : null}
                              </View>

                              {/* 4. Amount Subtotal */}
                              <View style={{
                                flex: 1.2,
                                height: 38,
                                backgroundColor: isDark ? 'rgba(22, 163, 74, 0.15)' : '#f0fdf4',
                                borderWidth: 1,
                                borderColor: isDark ? '#15803d' : '#bbf7d0',
                                borderRadius: RADIUS.md,
                                justifyContent: 'center',
                                alignItems: 'center',
                                paddingHorizontal: 2,
                              }}>
                                <Text style={{ fontSize: 9, fontFamily: FONT.medium, color: isDark ? '#4ade80' : '#15803d' }}>AMOUNT</Text>
                                <Text style={{ fontSize: 11.5, fontFamily: FONT.extraBold, color: isDark ? '#86efac' : '#16a34a' }} numberOfLines={1}>
                                  ₹{((Number(saleQuantity) || 0) * (Number(saleRate) || 0)).toLocaleString('en-IN')}
                                </Text>
                              </View>

                              {/* 5. Add Item Button */}
                              <TouchableOpacity
                                style={{
                                  flex: 1.1,
                                  height: 38,
                                  backgroundColor: '#16a34a',
                                  borderRadius: RADIUS.md,
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: 2,
                                  paddingHorizontal: 4,
                                }}
                                activeOpacity={0.85}
                                onPress={onAddProductToCart}
                              >
                                <Text style={{ color: '#ffffff', fontFamily: FONT.bold, fontSize: 12 }}>Add</Text>
                              </TouchableOpacity>
                            </View>
                          )}
                        </View>

                        {/* Cart Table with Column-aligned Totals! */}
                        {saleItems.length > 0 && (
                          <View style={[styles.cartTable, { marginTop: 4, marginBottom: 10, borderColor: isDark ? colors.cardBorder : '#e2e8f0', backgroundColor: isDark ? colors.cardBg : '#ffffff' }]}>
                            <View style={[styles.cartHeaderRow, { paddingVertical: 5, backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : '#f1f5f9' }]}>
                              <Text style={[styles.cartHeaderCell, { flex: 1.8, fontSize: 10, color: isDark ? colors.textMuted : '#64748b' }]}>PRODUCT</Text>
                              <Text style={[styles.cartHeaderCell, { flex: 1, fontSize: 10, textAlign: 'right', color: isDark ? colors.textMuted : '#64748b' }]}>QTY</Text>
                              <Text style={[styles.cartHeaderCell, { flex: 1, fontSize: 10, textAlign: 'right', color: isDark ? colors.textMuted : '#64748b' }]}>RATE</Text>
                              <Text style={[styles.cartHeaderCell, { flex: 1.2, fontSize: 10, textAlign: 'right', color: isDark ? colors.textMuted : '#64748b' }]}>AMOUNT</Text>
                              <View style={{ width: 20 }} />
                            </View>
                            {saleItems.map((item) => (
                              <View key={item.id} style={[styles.cartRow, { paddingVertical: 5, borderTopColor: isDark ? colors.cardBorder : '#f1f5f9' }]}>
                                <Text style={[styles.cartCell, { flex: 1.8, fontFamily: FONT.bold, fontSize: 11.5, color: isDark ? colors.text : '#0f172a' }]}>{stripCropBrackets(item.cropName)}</Text>
                                <Text style={[styles.cartCell, { flex: 1, fontSize: 11.5, textAlign: 'right', color: isDark ? colors.text : '#0f172a' }]}>{item.qty} {item.unit}</Text>
                                <Text style={[styles.cartCell, { flex: 1, fontSize: 11.5, textAlign: 'right', color: isDark ? colors.text : '#0f172a' }]}>₹{item.rate}</Text>
                                <Text style={[styles.cartCell, { flex: 1.2, fontSize: 11.5, fontFamily: FONT.bold, color: '#16a34a', textAlign: 'right' }]}>₹{item.amount.toLocaleString('en-IN')}</Text>
                                <TouchableOpacity onPress={() => onRemoveCartItem(item.id)} style={{ width: 20, alignItems: 'center' }}>
                                  <Ionicons name="close-circle" size={15} color="#dc2626" />
                                </TouchableOpacity>
                              </View>
                            ))}
                            {/* Summary Footer Row - Totals strictly under their respective columns! */}
                            <View style={[styles.cartTotalsRow, { paddingVertical: 6, flexDirection: 'row', alignItems: 'center', backgroundColor: isDark ? 'rgba(255, 255, 255, 0.03)' : '#f8fafc', borderTopColor: isDark ? colors.cardBorder : '#e2e8f0' }]}>
                              <Text style={[styles.cartTotalsLabel, { flex: 1.8, fontSize: 11, color: isDark ? colors.textMuted : '#334155' }]}>Items Total: {totalCartItems}</Text>
                              <Text style={[styles.cartTotalsLabel, { flex: 1, fontSize: 11, color: isDark ? colors.text : '#0f172a', textAlign: 'right' }]}>Qty: {totalCartQty}</Text>
                              <View style={{ flex: 1 }} />
                              <Text style={[styles.cartTotalsValue, { flex: 1.2, fontSize: 12.5, textAlign: 'right' }]}>Total: {formatInr(totalCartAmount)}</Text>
                              <View style={{ width: 20 }} />
                            </View>
                          </View>
                        )}

                        {/* Billing Calculation Section */}
                        {saleItems.length > 0 && (
                          <View style={{ backgroundColor: isDark ? 'rgba(255, 255, 255, 0.03)' : '#f8fafc', borderWidth: 1, borderColor: isDark ? colors.cardBorder : '#e2e8f0', borderRadius: RADIUS.md, padding: 10, marginBottom: 10 }}>
                            {/* Top Row: Sale Amount + Collapsible Discount/Delivery */}
                            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
                              <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#64748b' }}>
                                Sale Amount: <Text style={{ fontFamily: FONT.bold, color: isDark ? colors.text : '#0f172a' }}>{formatInr(totalCartAmount)}</Text>
                              </Text>

                              <TouchableOpacity
                                onPress={() => { tap(); setShowSaleMoreDetails((prev) => !prev); }}
                                activeOpacity={0.75}
                                style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: RADIUS.sm, backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#f1f5f9', borderWidth: 1, borderColor: isDark ? colors.cardBorder : '#e2e8f0' }}
                              >
                                <Ionicons name={showSaleMoreDetails ? 'chevron-up' : 'add-circle-outline'} size={13} color={isDark ? '#94a3b8' : '#475569'} />
                                <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: isDark ? '#cbd5e1' : '#334155' }}>
                                  {showSaleMoreDetails ? 'Hide Details' : 'More Details (Discount / Delivery)'}
                                </Text>
                              </TouchableOpacity>
                            </View>

                            {(showSaleMoreDetails || Number(saleDiscount) > 0 || Number(saleDelivery) > 0) && (
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8, flexWrap: 'wrap' }}>
                                <View style={{ flex: 1, minWidth: 110, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 3, backgroundColor: isDark ? 'rgba(220, 38, 38, 0.15)' : '#fef2f2', borderRadius: RADIUS.sm, paddingHorizontal: 8, paddingVertical: 4, borderWidth: 1, borderColor: isDark ? '#7f1d1d' : '#fecaca' }}>
                                  <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: isDark ? '#f87171' : '#dc2626' }}>Discount (-)</Text>
                                  <TextInput
                                    style={{ fontSize: 11.5, fontFamily: FONT.bold, color: isDark ? '#f87171' : '#dc2626', padding: 0, width: 52, textAlign: 'right' }}
                                    placeholder="0"
                                    placeholderTextColor={isDark ? '#ef4444' : '#fca5a5'}
                                    keyboardType="numeric"
                                    value={saleDiscount}
                                    onChangeText={setSaleDiscount}
                                  />
                                </View>
                                <View style={{ flex: 1, minWidth: 110, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 3, backgroundColor: isDark ? 'rgba(37, 99, 235, 0.15)' : '#eff6ff', borderRadius: RADIUS.sm, paddingHorizontal: 8, paddingVertical: 4, borderWidth: 1, borderColor: isDark ? '#1e3a8a' : '#bfdbfe' }}>
                                  <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: isDark ? '#60a5fa' : '#2563eb' }}>Delivery (+)</Text>
                                  <TextInput
                                    style={{ fontSize: 11.5, fontFamily: FONT.bold, color: isDark ? '#60a5fa' : '#2563eb', padding: 0, width: 52, textAlign: 'right' }}
                                    placeholder="0"
                                    placeholderTextColor={isDark ? '#3b82f6' : '#93c5fd'}
                                    keyboardType="numeric"
                                    value={saleDelivery}
                                    onChangeText={setSaleDelivery}
                                  />
                                </View>
                              </View>
                            )}

                            <View style={{ borderTopWidth: 1, borderTopColor: isDark ? colors.cardBorder : '#cbd5e1', borderStyle: 'dashed', marginBottom: 8 }} />

                            {/* Net Sale Amount & Previous Balance Breakdown */}
                            <View style={{ backgroundColor: isDark ? colors.cardBg : '#fff', borderRadius: RADIUS.md, padding: 8, borderWidth: 1, borderColor: isDark ? colors.cardBorder : '#e2e8f0', marginBottom: 8 }}>
                              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 3 }}>
                                <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: isDark ? colors.textMuted : '#334155' }}>Net Sale Amount:</Text>
                                <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: isDark ? colors.text : '#0f172a' }}>
                                  {formatInr(totalCartAmount - (Number(saleDiscount) || 0) + (Number(saleDelivery) || 0))}
                                </Text>
                              </View>

                              {paymentMode === 'PARTY' && (
                                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 3 }}>
                                  <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: previousPartyBalance < 0 ? '#dc2626' : '#d97706' }}>
                                    {previousPartyBalance < 0 ? 'Previous Payable (-):' : 'Previous Balance (+):'}
                                  </Text>
                                  <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: previousPartyBalance < 0 ? '#dc2626' : '#d97706' }}>
                                    {formatInr(Math.abs(previousPartyBalance))}
                                  </Text>
                                </View>
                              )}

                              {(() => {
                                const netCardAmount =
                                  (totalCartAmount - (Number(saleDiscount) || 0) + (Number(saleDelivery) || 0)) +
                                  (paymentMode === 'PARTY' ? previousPartyBalance : 0);
                                const isNetPayable = paymentMode === 'PARTY' && netCardAmount < 0;
                                return (
                                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: isDark ? colors.cardBorder : '#f1f5f9', paddingTop: 4, marginTop: 2 }}>
                                    <Text style={{ fontSize: 11.5, fontFamily: FONT.extraBold, color: isNetPayable ? '#dc2626' : '#16a34a' }}>
                                      {paymentMode === 'CASH'
                                        ? 'Cash Received:'
                                        : isNetPayable
                                          ? 'Net Payable Balance:'
                                          : 'Net Receivable Amount:'}
                                    </Text>
                                    <Text style={{ fontSize: 12.5, fontFamily: FONT.extraBold, color: isNetPayable ? '#dc2626' : '#16a34a' }}>
                                      {formatInr(Math.abs(netCardAmount))}
                                    </Text>
                                  </View>
                                );
                              })()}
                            </View>

                            {/* Received Amount Input */}
                            {paymentMode === 'PARTY' ? (
                              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 8 }}>
                                <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: isDark ? colors.textMuted : '#334155' }}>
                                  Amount Received Now (₹)
                                </Text>

                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                  <TouchableOpacity
                                    style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}
                                    activeOpacity={0.8}
                                    onPress={() => {
                                      tap();
                                      setAmountReceivedMode('CASH');
                                    }}
                                  >
                                    <Ionicons
                                      name={amountReceivedMode === 'CASH' ? 'radio-button-on' : 'radio-button-off'}
                                      size={14}
                                      color={amountReceivedMode === 'CASH' ? '#16a34a' : (isDark ? '#64748b' : '#94a3b8')}
                                    />
                                    <Text
                                      style={{
                                        fontSize: 11,
                                        fontFamily: amountReceivedMode === 'CASH' ? FONT.bold : FONT.medium,
                                        color: amountReceivedMode === 'CASH' ? '#16a34a' : (isDark ? colors.textMuted : '#64748b'),
                                      }}
                                    >
                                      Cash
                                    </Text>
                                  </TouchableOpacity>

                                  <TouchableOpacity
                                    style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}
                                    activeOpacity={0.8}
                                    onPress={() => {
                                      tap();
                                      setAmountReceivedMode('UPI');
                                    }}
                                  >
                                    <Ionicons
                                      name={amountReceivedMode === 'UPI' ? 'radio-button-on' : 'radio-button-off'}
                                      size={14}
                                      color={amountReceivedMode === 'UPI' ? '#0284c7' : (isDark ? '#64748b' : '#94a3b8')}
                                    />
                                    <Text
                                      style={{
                                        fontSize: 11,
                                        fontFamily: amountReceivedMode === 'UPI' ? FONT.bold : FONT.medium,
                                        color: amountReceivedMode === 'UPI' ? '#0284c7' : (isDark ? colors.textMuted : '#64748b'),
                                      }}
                                    >
                                      UPI
                                    </Text>
                                  </TouchableOpacity>
                                </View>

                                <TextInput
                                  style={{
                                    flex: 1,
                                    maxWidth: 110,
                                    borderWidth: 1,
                                    borderColor: isDark ? colors.cardBorder : '#cbd5e1',
                                    borderRadius: RADIUS.md,
                                    paddingHorizontal: 8,
                                    paddingVertical: 4,
                                    fontSize: 12.5,
                                    fontFamily: FONT.bold,
                                    color: isDark ? colors.text : '#0f172a',
                                    backgroundColor: isDark ? colors.cardBg : '#fff',
                                    height: 34,
                                    textAlign: 'right',
                                  }}
                                  placeholder="0"
                                  placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                                  keyboardType="numeric"
                                  value={amountReceived}
                                  onChangeText={setAmountReceived}
                                />
                              </View>
                            ) : null}

                            {/* Remaining Balance Row */}
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 6, borderTopWidth: 1.5, borderTopColor: '#16a34a', marginBottom: 6 }}>
                              <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: '#16a34a' }}>Remaining Balance</Text>
                              <Text style={{ fontSize: 13.5, fontFamily: FONT.extraBold, color: paymentMode === 'CASH' ? '#16a34a' : (isDark ? colors.text : '#0f172a') }}>
                                {paymentMode === 'CASH'
                                  ? '₹0'
                                  : formatInr(
                                    ((totalCartAmount - (Number(saleDiscount) || 0) + (Number(saleDelivery) || 0)) +
                                      previousPartyBalance) -
                                    (Number(amountReceived) || 0)
                                  )}
                              </Text>
                            </View>

                            {/* Description Field */}
                            <View style={{ marginTop: 2 }}>
                              <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: isDark ? colors.textMuted : '#64748b', marginBottom: 3 }}>Description</Text>
                              <TextInput
                                style={{ borderWidth: 1, borderColor: isDark ? colors.cardBorder : '#e2e8f0', borderRadius: RADIUS.md, paddingHorizontal: 8, paddingVertical: 5, fontSize: 12, fontFamily: FONT.medium, color: isDark ? colors.text : '#0f172a', backgroundColor: isDark ? colors.cardBg : '#fff', minHeight: 34 }}
                                placeholder="Add note / description..."
                                placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                                value={saleDescription}
                                onChangeText={setSaleDescription}
                                multiline
                              />
                            </View>
                          </View>
                        )}



                        {saleError ? <Text style={[styles.errorText, { marginBottom: 6, marginTop: 0 }]}>{saleError}</Text> : null}

                        {/* Modal Action Buttons */}
                        <View style={[styles.formActions, { marginTop: 8, marginBottom: 4, gap: 6 }]}>
                          {editingBillId && (
                            <TouchableOpacity
                              style={{
                                height: 38,
                                paddingHorizontal: 10,
                                backgroundColor: isDark ? 'rgba(220, 38, 38, 0.15)' : '#fef2f2',
                                borderWidth: 1,
                                borderColor: isDark ? '#7f1d1d' : '#fecaca',
                                borderRadius: RADIUS.md,
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexDirection: 'row',
                                gap: 4,
                              }}
                              onPress={onDeleteEditingBill}
                              activeOpacity={0.8}
                            >
                              <Ionicons name="trash-outline" size={15} color="#dc2626" />
                              <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#dc2626' }}>Delete Bill</Text>
                            </TouchableOpacity>
                          )}

                          <TouchableOpacity style={[styles.secondaryButton, { paddingVertical: 9, flex: editingBillId ? undefined : 1, backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#f1f5f9' }]} onPress={() => setShowSaleForm(false)}>
                            <Text style={[styles.secondaryButtonText, { fontSize: 12.5, color: isDark ? colors.text : '#475569' }]}>Cancel</Text>
                          </TouchableOpacity>
                          <TouchableOpacity style={[styles.primaryButtonWrap, { flex: editingBillId ? 1.5 : 1 }]} onPress={onSaveSale} disabled={isSavingSale} activeOpacity={0.85}>
                            <LinearGradient colors={theme.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.primaryButton, { paddingVertical: 9 }]}>
                              {isSavingSale ? (
                                <ActivityIndicator color="#fff" size="small" />
                              ) : (
                                <Text style={[styles.primaryButtonText, { fontSize: 12.5 }]}>
                                  {editingBillId ? `Update Bill #${editingBillNo}` : 'Save Sale'}
                                </Text>
                              )}
                            </LinearGradient>
                          </TouchableOpacity>
                        </View>
                      </ScrollView>
                    ) : (
                      /* SAVED confirmation + bill preview */
                      <ScrollView showsVerticalScrollIndicator={false}>
                        <View style={{ alignItems: 'center', paddingVertical: 10 }}>
                          <Ionicons name="checkmark-circle" size={40} color="#16a34a" />
                          <Text style={[styles.savedTitle, isDark && { color: colors.text }]}>{wasEditingBill ? 'Bill Updated ✅' : 'Sale Saved ✅'}</Text>
                          <Text style={[styles.savedSub, isDark && { color: colors.textMuted }]}>{wasEditingBill ? 'Bill successfully updated. Same Bill # preserved.' : 'Preview the bill below, then share it as an image.'}</Text>

                          {savedInvoice && (
                            <View style={{ marginTop: 12 }}>
                              <ViewShot ref={billShotRef} options={{ format: 'jpg', quality: 0.95 }}>
                                <BillPreview inv={savedInvoice} />
                              </ViewShot>
                            </View>
                          )}

                          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12, width: '100%' }}>
                            <TouchableOpacity
                              style={{ flex: 1 }}
                              onPress={() => shareInvoiceAsJpg(`Bill-${savedInvoice?.billNo}`, 'bill')}
                              disabled={isSharingBill}
                              activeOpacity={0.8}
                            >
                              <LinearGradient colors={theme.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.primaryButton, { paddingVertical: 11 }]}>
                                {isSharingBill ? (
                                  <ActivityIndicator color="#ffffff" size="small" />
                                ) : (
                                  <Text style={styles.primaryButtonText}>🖼️ Download JPG</Text>
                                )}
                              </LinearGradient>
                            </TouchableOpacity>

                            <TouchableOpacity
                              style={{ flex: 1 }}
                              onPress={() => shareInvoiceAsPdf(savedInvoice, `Bill-${savedInvoice?.billNo}`)}
                              disabled={isSharingBill}
                              activeOpacity={0.8}
                            >
                              <View style={[styles.primaryButton, { backgroundColor: '#0284c7', paddingVertical: 11 }]}>
                                {isSharingBill ? (
                                  <ActivityIndicator color="#ffffff" size="small" />
                                ) : (
                                  <Text style={styles.primaryButtonText}>📄 Download PDF</Text>
                                )}
                              </View>
                            </TouchableOpacity>
                          </View>

                          <TouchableOpacity
                            style={{ width: '100%', marginTop: 8 }}
                            onPress={() => shareInvoiceDirect(savedInvoice, `Bill-${savedInvoice?.billNo}`)}
                            disabled={isSharingBill}
                            activeOpacity={0.8}
                          >
                            <View style={[styles.primaryButton, { backgroundColor: '#7c3aed', paddingVertical: 11, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 }]}>
                              <Ionicons name="share-social" size={16} color="#ffffff" />
                              <Text style={styles.primaryButtonText}>Share Bill</Text>
                            </View>
                          </TouchableOpacity>

                          {/* Action row: New Sale + Close */}
                          <View style={{ flexDirection: 'row', gap: 10, marginTop: 10, width: '100%' }}>
                            <TouchableOpacity
                              style={{ flex: 1, paddingVertical: 9, borderRadius: RADIUS.md, borderWidth: 1, borderColor: '#16a34a', alignItems: 'center' }}
                              onPress={() => {
                                tap();
                                resetSaleForm();
                                setSaleStep('FORM');
                              }}
                              activeOpacity={0.8}
                            >
                              <Text style={{ color: '#16a34a', fontFamily: FONT.bold, fontSize: 13 }}>➕ New Sale</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={{ flex: 1, paddingVertical: 9, borderRadius: RADIUS.md, backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#f1f5f9', alignItems: 'center' }}
                              onPress={() => {
                                setShowSaleForm(false);
                                resetSaleForm();
                              }}
                              activeOpacity={0.8}
                            >
                              <Text style={{ color: isDark ? colors.textMuted : '#64748b', fontFamily: FONT.bold, fontSize: 13 }}>✕ Close</Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      </ScrollView>
                    )}
                  </View>
                </View>
                </KeyboardAvoidingView>
              </Modal>

              {/* Bill Preview Modal — re-share a saved sale's bill from the list */}
              <Modal
                visible={billPreviewVisible}
                transparent
                animationType="fade"
                onRequestClose={() => {
                  setBillPreviewVisible(false);
                  setBillPreviewInvoice(null);
                }}
              >
                <View style={styles.modalOverlay}>
                  <View style={[styles.modalCard, isDark && { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, borderWidth: 1 }, { maxHeight: '92%' }]}>
                    <View style={[styles.modalHeaderRow, { justifyContent: 'space-between' }]}>
                      <Text style={[styles.formTitle, isDark && { color: colors.text }]}>Bill Preview</Text>
                      <TouchableOpacity
                        onPress={() => {
                          setBillPreviewVisible(false);
                          setBillPreviewInvoice(null);
                        }}
                      >
                        <Ionicons name="close" size={20} color="#475569" />
                      </TouchableOpacity>
                    </View>
                    <ScrollView showsVerticalScrollIndicator={false}>
                      {billPreviewInvoice && (
                        <View style={{ alignItems: 'center', paddingVertical: 6 }}>
                          <ViewShot ref={billShotRef} options={{ format: 'jpg', quality: 0.95 }}>
                            <BillPreview inv={billPreviewInvoice} />
                          </ViewShot>
                          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12, width: '100%' }}>
                            <TouchableOpacity
                              style={{ flex: 1 }}
                              onPress={() => shareInvoiceAsJpg(`Bill-${billPreviewInvoice?.billNo}`, 'bill')}
                              disabled={isSharingBill}
                              activeOpacity={0.8}
                            >
                              <LinearGradient colors={theme.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.primaryButton, { paddingVertical: 11 }]}>
                                {isSharingBill ? (
                                  <ActivityIndicator color="#ffffff" size="small" />
                                ) : (
                                  <Text style={styles.primaryButtonText}>🖼️ Download JPG</Text>
                                )}
                              </LinearGradient>
                            </TouchableOpacity>

                            <TouchableOpacity
                              style={{ flex: 1 }}
                              onPress={() => shareInvoiceAsPdf(billPreviewInvoice, `Bill-${billPreviewInvoice?.billNo}`)}
                              disabled={isSharingBill}
                              activeOpacity={0.8}
                            >
                              <View style={[styles.primaryButton, { backgroundColor: '#0284c7', paddingVertical: 11 }]}>
                                {isSharingBill ? (
                                  <ActivityIndicator color="#ffffff" size="small" />
                                ) : (
                                  <Text style={styles.primaryButtonText}>📄 Download PDF</Text>
                                )}
                              </View>
                            </TouchableOpacity>
                          </View>

                          <TouchableOpacity
                            style={{ width: '100%', marginTop: 8 }}
                            onPress={() => shareInvoiceDirect(billPreviewInvoice, `Bill-${billPreviewInvoice?.billNo}`)}
                            disabled={isSharingBill}
                            activeOpacity={0.8}
                          >
                            <View style={[styles.primaryButton, { backgroundColor: '#7c3aed', paddingVertical: 11, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 }]}>
                              <Ionicons name="share-social" size={16} color="#ffffff" />
                              <Text style={styles.primaryButtonText}>Share Bill</Text>
                            </View>
                          </TouchableOpacity>
                        </View>
                      )}
                    </ScrollView>
                  </View>
                </View>
              </Modal>

            </View>
          ) : recordType === 'EXPENSES' ? (
            /* FARM EXPENSES TAB */
            <>
              <View style={[styles.summaryBar, isDark && { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, borderBottomColor: colors.cardBorder }]}>
                <View>
                  <Text style={[styles.totalLabel, isDark && { color: colors.textMuted }]}>Total Expenses</Text>
                  <Text style={styles.totalValue}>{formatInr(totalSpent)}</Text>
                </View>
                {canAddExpenses && (
                  <TouchableOpacity
                    style={[styles.addSalesCTA, { backgroundColor: '#dc2626' }]}
                    activeOpacity={0.8}
                    onPress={() => {
                      tap();
                      setShowExpenseForm(true);
                    }}
                  >
                    <Ionicons name="add" size={16} color="#ffffff" />
                    <Text style={styles.addSalesCTAText}>Expense</Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* Expense List view mode */}
              <View style={[styles.salesViewModeRow, { marginBottom: 4 }]}>
                {(['ALL', 'CROP', 'VENDOR'] as const).map((mode) => (
                  <TouchableOpacity
                    key={mode}
                    style={[
                      styles.salesViewModeChip,
                      { flex: 1 },
                      isDark && { backgroundColor: colors.cardBg, borderColor: colors.cardBorder },
                      expenseViewMode === mode && { backgroundColor: '#dc2626', borderColor: '#dc2626' },
                    ]}
                    activeOpacity={0.8}
                    onPress={() => {
                      tap();
                      setExpenseViewMode(mode);
                      setExpandedExpenseGroup(null);
                    }}
                  >
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.salesViewModeChipText,
                        isDark && { color: colors.text },
                        expenseViewMode === mode && styles.salesViewModeChipTextActive,
                      ]}
                    >
                      {mode === 'ALL' ? 'All' : mode === 'CROP' ? 'Crop-wise' : 'Vendor-wise'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {expensesLoading ? (
                <View style={styles.center}>
                  <ActivityIndicator color={theme.primary} size="large" />
                </View>
              ) : !expenses || expenses.length === 0 ? (
                <View style={styles.center}>
                  <Ionicons name="wallet-outline" size={36} color={isDark ? '#334155' : '#cbd5e1'} />
                  <Text style={[styles.emptyText, isDark && { color: colors.text }]}>No expenses recorded yet.</Text>
                </View>
              ) : expenseViewMode === 'ALL' ? (
                <FlatList
                  data={expenses}
                  keyExtractor={(item) => item.id}
                  refreshing={isRefetching}
                  onRefresh={refetch}
                  contentContainerStyle={styles.list}
                  renderItem={({ item }) => (
                    <View style={[styles.compactSaleRow, isDark && { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, borderWidth: 1 }]}>
                      <Ionicons name={item.cropCycle ? 'leaf-outline' : getExpenseCategoryIcon(item.category.key)} size={14} color="#dc2626" />
                      <View style={styles.compactSaleBody}>
                        <Text style={[styles.compactSaleTitle, isDark && { color: colors.text }]} numberOfLines={1}>
                          {item.cropCycle ? stripCropBrackets(item.cropCycle.cropName) : item.category.labelEn}
                          {item.vendorName ? ` · ${item.vendorName}` : ''}
                        </Text>
                        <Text style={[styles.compactSaleMeta, isDark && { color: colors.textMuted }]} numberOfLines={1}>
                          {new Date(item.expenseDate).toLocaleDateString('en-IN')}
                          {item.notes ? ` · ${item.notes}` : ''}
                        </Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        {Number(item.amount) === 0 ? (
                          <View style={{ backgroundColor: isDark ? 'rgba(22, 163, 74, 0.2)' : '#dcfce7', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, borderWidth: 1, borderColor: isDark ? 'rgba(74, 222, 128, 0.3)' : '#86efac' }}>
                            <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: isDark ? '#4ade80' : '#15803d' }}>
                              ₹0 Free
                            </Text>
                          </View>
                        ) : (
                          <Text style={[styles.compactSaleAmount, { color: '#dc2626' }]}>-{formatInr(Number(item.amount))}</Text>
                        )}
                        <TouchableOpacity
                          style={{
                            width: 27,
                            height: 27,
                            borderRadius: 14,
                            backgroundColor: isDark ? 'rgba(22, 163, 74, 0.2)' : '#f0fdf4',
                            borderWidth: 1,
                            borderColor: isDark ? 'rgba(22, 163, 74, 0.4)' : '#bbf7d0',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                          activeOpacity={0.7}
                          onPress={() => handleOpenEditExpense(item)}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        >
                          <Ionicons name="create-outline" size={14} color="#16a34a" />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={{
                            width: 27,
                            height: 27,
                            borderRadius: 14,
                            backgroundColor: isDark ? 'rgba(225, 29, 72, 0.2)' : '#fff1f2',
                            borderWidth: 1,
                            borderColor: isDark ? 'rgba(225, 29, 72, 0.4)' : '#fecdd3',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                          activeOpacity={0.7}
                          onPress={() => openExpenseSlipPreview(item)}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        >
                          <Ionicons name="download-outline" size={14} color={isDark ? '#fb7185' : '#e11d48'} />
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}
                />
              ) : (
                <ScrollView
                  contentContainerStyle={styles.list}
                  showsVerticalScrollIndicator={false}
                  refreshControl={
                    <RefreshControl
                      refreshing={refreshing}
                      onRefresh={onRefresh}
                      tintColor="#16a34a"
                      colors={['#16a34a', '#10b981']}
                    />
                  }
                >
                  {(expenseViewMode === 'CROP' ? expensesByCrop : expensesByVendor).map((group) => {
                    const isExpanded = expandedExpenseGroup === group.name;
                    return (
                      <View key={group.name} style={styles.salesGroupBlock}>
                        <TouchableOpacity
                          style={[styles.salesGroupHeader, isDark && { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, borderWidth: 1 }]}
                          activeOpacity={0.7}
                          onPress={() => {
                            tap();
                            setExpandedExpenseGroup((cur) => (cur === group.name ? null : group.name));
                          }}
                        >
                          <Ionicons name={isExpanded ? 'chevron-down' : 'chevron-forward'} size={14} color={isDark ? colors.textMuted : '#64748b'} />
                          <Text style={[styles.salesGroupName, isDark && { color: colors.text }]} numberOfLines={1}>
                            {group.name} <Text style={styles.salesGroupCount}>({group.entries.length})</Text>
                          </Text>
                          <Text style={[styles.salesGroupTotal, { color: '#dc2626' }]}>{formatInr(group.total)}</Text>
                        </TouchableOpacity>
                        {isExpanded
                          ? group.entries.map((item) => (
                            <View key={item.id} style={[styles.compactSaleRow, isDark && { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, borderWidth: 1 }]}>
                              <Ionicons name={item.cropCycle ? 'leaf-outline' : getExpenseCategoryIcon(item.category.key)} size={14} color="#dc2626" />
                              <View style={styles.compactSaleBody}>
                                <Text style={[styles.compactSaleTitle, isDark && { color: colors.text }]} numberOfLines={1}>
                                  {expenseViewMode === 'CROP'
                                    ? item.vendorName || item.category.labelEn
                                    : item.cropCycle
                                      ? stripCropBrackets(item.cropCycle.cropName)
                                      : item.category.labelEn}
                                </Text>
                                <Text style={[styles.compactSaleMeta, isDark && { color: colors.textMuted }]} numberOfLines={1}>
                                  {new Date(item.expenseDate).toLocaleDateString('en-IN')}
                                  {item.notes ? ` · ${item.notes}` : ''}
                                </Text>
                              </View>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                {Number(item.amount) === 0 ? (
                                  <View style={{ backgroundColor: isDark ? 'rgba(22, 163, 74, 0.2)' : '#dcfce7', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, borderWidth: 1, borderColor: isDark ? 'rgba(74, 222, 128, 0.3)' : '#86efac' }}>
                                    <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: isDark ? '#4ade80' : '#15803d' }}>
                                      ₹0 Free
                                    </Text>
                                  </View>
                                ) : (
                                  <Text style={[styles.compactSaleAmount, { color: '#dc2626' }]}>-{formatInr(Number(item.amount))}</Text>
                                )}
                                <TouchableOpacity
                                  style={{
                                    width: 27,
                                    height: 27,
                                    borderRadius: 14,
                                    backgroundColor: isDark ? 'rgba(22, 163, 74, 0.2)' : '#f0fdf4',
                                    borderWidth: 1,
                                    borderColor: isDark ? 'rgba(22, 163, 74, 0.4)' : '#bbf7d0',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                  }}
                                  activeOpacity={0.7}
                                  onPress={() => handleOpenEditExpense(item)}
                                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                >
                                  <Ionicons name="create-outline" size={14} color="#16a34a" />
                                </TouchableOpacity>
                                <TouchableOpacity
                                  style={{
                                    width: 27,
                                    height: 27,
                                    borderRadius: 14,
                                    backgroundColor: isDark ? 'rgba(225, 29, 72, 0.2)' : '#fff1f2',
                                    borderWidth: 1,
                                    borderColor: isDark ? 'rgba(225, 29, 72, 0.4)' : '#fecdd3',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                  }}
                                  activeOpacity={0.7}
                                  onPress={() => openExpenseSlipPreview(item)}
                                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                >
                                  <Ionicons name="download-outline" size={14} color={isDark ? '#fb7185' : '#e11d48'} />
                                </TouchableOpacity>
                              </View>
                            </View>
                          ))
                          : null}
                      </View>
                    );
                  })}
                </ScrollView>
              )}

              {/* Combined Expenses Modal Window Popup */}
              <Modal
                visible={showExpenseForm}
                transparent
                animationType="slide"
                onRequestClose={() => {
                  setShowExpenseForm(false);
                  setExpenseError(null);
                }}
              >
                <View style={styles.modalOverlay}>
                  <View style={[styles.modalCard, isDark && { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, borderWidth: 1 }, { maxHeight: '90%', width: '100%', maxWidth: 460, padding: 14 }]}>
                    {/* Header */}
                    <View style={[styles.modalHeaderRow, { borderBottomWidth: 1, borderBottomColor: isDark ? colors.cardBorder : '#f1f5f9', paddingBottom: 8, marginBottom: 10 }]}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.formTitle, isDark && { color: colors.text }, { fontSize: 15.5 }]}>Add Farm Expense</Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => {
                          setShowExpenseForm(false);
                          setExpenseError(null);
                          setIsExpenseCategoryDropdownOpen(false);
                        }}
                        style={{ padding: 4 }}
                      >
                        <Ionicons name="close-circle" size={22} color="#64748b" />
                      </TouchableOpacity>
                    </View>

                    <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 9 }}>
                      {/* ROW 1: EXPENSE DATE & EXPENSE CATEGORY SIDE-BY-SIDE */}
                      <View style={{ flexDirection: 'row', gap: 8, zIndex: 1000, overflow: 'visible' }}>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.label, isDark && { color: colors.text }, { marginBottom: 3, fontSize: 11.5 }]}>Date *</Text>
                          <DatePickerField
                            value={expenseDate}
                            onChange={setExpenseDate}
                            title="Select Expense Date"
                            accentColor="#dc2626"
                            style={{ height: 38 }}
                          />
                        </View>

                        <View style={{ flex: 1.25, position: 'relative', zIndex: 1000, overflow: 'visible' }}>
                          <Text style={[styles.label, isDark && { color: colors.text }, { marginBottom: 3, fontSize: 11.5 }]}>Category *</Text>
                          <TouchableOpacity
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              borderWidth: 1,
                              borderColor: isExpenseCategoryDropdownOpen ? '#dc2626' : (isDark ? colors.cardBorder : '#cbd5e1'),
                              borderRadius: RADIUS.md,
                              paddingHorizontal: 8,
                              height: 38,
                              backgroundColor: isDark ? colors.cardBg : '#f8fafc',
                            }}
                            onPress={() => { tap(); setIsExpenseCategoryDropdownOpen((prev) => !prev); }}
                            activeOpacity={0.8}
                          >
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
                              <Ionicons
                                name={((displayCategories || [])?.find((c) => c.id === categoryId)?.icon as any) || 'pricetag-outline'}
                                size={14}
                                color="#dc2626"
                              />
                              <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: isDark ? colors.text : '#0f172a' }} numberOfLines={1}>
                                {(() => {
                                  const selected = (displayCategories || [])?.find((c) => c.id === categoryId);
                                  return selected ? selected.labelEn : 'Select Category';
                                })()}
                              </Text>
                            </View>
                            <Ionicons name={isExpenseCategoryDropdownOpen ? 'chevron-up' : 'chevron-down'} size={15} color={isDark ? colors.textMuted : '#64748b'} />
                          </TouchableOpacity>
                        </View>
                      </View>

                      {/* ROW 2: DETAILS */}
                      <View>
                        <Text style={[styles.label, isDark && { color: colors.text }, { marginBottom: 3, fontSize: 11.5 }]}>Details *</Text>
                        <TextInput
                          style={[styles.input, { height: 38, backgroundColor: isDark ? colors.cardBg : '#f8fafc', color: isDark ? colors.text : '#0f172a', borderColor: isDark ? colors.cardBorder : '#e2e8f0' }]}
                          placeholder="Spray, water, labour notes..."
                          placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                          value={notes}
                          onChangeText={setNotes}
                        />
                      </View>

                      {/* ROW 3: EXPENSE AMOUNT & PAID / CREDIT TOGGLE */}
                      <View style={{ gap: 6 }}>
                        <Text style={[styles.label, isDark && { color: colors.text }, { marginBottom: 0, fontSize: 11.5 }]}>Amount (₹) &amp; Payment *</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          {/* Amount Input Box */}
                          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderColor: isDark ? colors.cardBorder : '#cbd5e1', borderRadius: RADIUS.md, backgroundColor: isDark ? colors.cardBg : '#ffffff', paddingHorizontal: 10, height: 38 }}>
                            <Text style={{ fontSize: 15, fontFamily: FONT.extraBold, color: '#dc2626', marginRight: 6 }}>₹</Text>
                            <TextInput
                              style={{ flex: 1, fontSize: 14.5, fontFamily: FONT.bold, color: isDark ? colors.text : '#0f172a', padding: 0 }}
                              placeholder="0.00"
                              placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                              keyboardType="numeric"
                              value={amount}
                              onChangeText={setAmount}
                            />
                          </View>

                          {/* Paid / Credit Pills */}
                          <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
                            <TouchableOpacity
                              style={[
                                styles.modePill,
                                expensePaymentMode !== 'CREDIT'
                                  ? { backgroundColor: '#16a34a', borderColor: '#15803d' }
                                  : { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : '#f8fafc', borderColor: isDark ? colors.cardBorder : '#cbd5e1' },
                                { height: 38, paddingHorizontal: 11, justifyContent: 'center', alignItems: 'center' },
                              ]}
                              activeOpacity={0.8}
                              onPress={() => {
                                tap();
                                setExpensePaymentMode('CASH');
                                setExpenseRecipientType('CASH');
                                setExpenseParty(null);
                                setExpensePaidNow('');
                              }}
                            >
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                <Ionicons name="checkmark-circle-outline" size={13} color={expensePaymentMode !== 'CREDIT' ? '#fff' : '#16a34a'} />
                                <Text style={[styles.modePillText, { fontSize: 11.5, color: expensePaymentMode !== 'CREDIT' ? '#fff' : (isDark ? colors.textMuted : '#475569') }, expensePaymentMode !== 'CREDIT' && { fontFamily: FONT.bold }]}>
                                  Paid
                                </Text>
                              </View>
                            </TouchableOpacity>

                            <TouchableOpacity
                              style={[
                                styles.modePill,
                                expensePaymentMode === 'CREDIT'
                                  ? { backgroundColor: '#dc2626', borderColor: '#b91c1c' }
                                  : { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : '#f8fafc', borderColor: isDark ? colors.cardBorder : '#cbd5e1' },
                                { height: 38, paddingHorizontal: 11, justifyContent: 'center', alignItems: 'center' },
                              ]}
                              activeOpacity={0.8}
                              onPress={() => {
                                tap();
                                setExpensePaymentMode('CREDIT');
                                setExpenseRecipientType('SUPPLIER');
                              }}
                            >
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                <Ionicons name="time-outline" size={13} color={expensePaymentMode === 'CREDIT' ? '#fff' : '#dc2626'} />
                                <Text style={[styles.modePillText, { fontSize: 11.5, color: expensePaymentMode === 'CREDIT' ? '#fff' : (isDark ? colors.textMuted : '#475569') }, expensePaymentMode === 'CREDIT' && { fontFamily: FONT.bold }]}>
                                  Credit
                                </Text>
                              </View>
                            </TouchableOpacity>
                          </View>
                        </View>
                      </View>

                      {/* ROW 4: SUPPLIER PARTY + PAID NOW (ONLY FOR CREDIT) OR OPTIONAL VENDOR (FOR PAID) */}
                      {expensePaymentMode === 'CREDIT' ? (
                        <View style={{ gap: 8 }}>
                          <PartyPicker
                            parties={parties}
                            labourWorkers={expenseLabourWorkers}
                            selectedParty={expenseParty}
                            onSelect={setExpenseParty}
                            onCreate={async (name) => createParty.mutateAsync(name)}
                            accentColor="#dc2626"
                            label="Party (Supplier / Buyer / Worker) *"
                            inlineAddButton
                            defaultPartyType="SUPPLIER"
                          />
                          {expenseParty ? (
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: isDark ? 'rgba(220, 38, 38, 0.08)' : '#fef2f2', padding: 8, borderRadius: RADIUS.md, borderWidth: 1, borderColor: isDark ? 'rgba(220, 38, 38, 0.28)' : '#fecaca' }}>
                              <View style={{ flex: 1, minWidth: 0 }}>
                                <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: isDark ? '#fca5a5' : '#991b1b' }}>
                                  Paid Now? (₹)
                                </Text>
                                <Text style={{ fontSize: 10, fontFamily: FONT.medium, color: isDark ? '#94a3b8' : '#64748b' }}>
                                  Added to {expenseParty.name} ledger
                                </Text>
                              </View>
                              <View style={{ width: 110, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: isDark ? colors.cardBorder : '#cbd5e1', borderRadius: RADIUS.sm, backgroundColor: isDark ? colors.cardBg : '#ffffff', paddingHorizontal: 8, height: 34 }}>
                                <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#16a34a', marginRight: 4 }}>₹</Text>
                                <TextInput
                                  style={{ flex: 1, fontSize: 13, fontFamily: FONT.bold, color: isDark ? colors.text : '#0f172a', padding: 0 }}
                                  placeholder="0"
                                  placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                                  keyboardType="numeric"
                                  value={expensePaidNow}
                                  onChangeText={setExpensePaidNow}
                                />
                              </View>
                            </View>
                          ) : null}
                        </View>
                      ) : (
                        <View style={{ gap: 6 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <TouchableOpacity
                              style={[
                                styles.modePill,
                                expensePaymentMode === 'CASH'
                                  ? { backgroundColor: '#16a34a', borderColor: '#15803d' }
                                  : { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : '#f8fafc', borderColor: isDark ? colors.cardBorder : '#cbd5e1' },
                                { height: 36, paddingHorizontal: 12, justifyContent: 'center', alignItems: 'center' },
                              ]}
                              onPress={() => { tap(); setExpensePaymentMode('CASH'); }}
                            >
                              <Text style={[styles.modePillText, { fontSize: 11.5, color: expensePaymentMode === 'CASH' ? '#fff' : (isDark ? colors.textMuted : '#475569') }]}>Cash</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={[
                                styles.modePill,
                                expensePaymentMode === 'UPI'
                                  ? { backgroundColor: '#0284c7', borderColor: '#0369a1' }
                                  : { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : '#f8fafc', borderColor: isDark ? colors.cardBorder : '#cbd5e1' },
                                { height: 36, paddingHorizontal: 12, justifyContent: 'center', alignItems: 'center' },
                              ]}
                              onPress={() => { tap(); setExpensePaymentMode('UPI'); }}
                            >
                              <Text style={[styles.modePillText, { fontSize: 11.5, color: expensePaymentMode === 'UPI' ? '#fff' : (isDark ? colors.textMuted : '#475569') }]}>UPI</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              onPress={() => { tap(); setShowExpenseMoreDetails((prev) => !prev); }}
                              style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: 'auto', paddingHorizontal: 8, paddingVertical: 6, borderRadius: RADIUS.sm, backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#f1f5f9', borderWidth: 1, borderColor: isDark ? colors.cardBorder : '#e2e8f0' }}
                            >
                              <Ionicons name={showExpenseMoreDetails ? 'chevron-up' : 'add-circle-outline'} size={13} color={isDark ? '#94a3b8' : '#475569'} />
                              <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: isDark ? '#cbd5e1' : '#334155' }}>
                                {showExpenseMoreDetails ? 'Hide Shop' : '+ More Details'}
                              </Text>
                            </TouchableOpacity>
                          </View>
                          {(showExpenseMoreDetails || vendorName.trim().length > 0) && (
                            <TextInput
                              style={[styles.input, { height: 36, backgroundColor: isDark ? colors.cardBg : '#f8fafc', color: isDark ? colors.text : '#0f172a', borderColor: isDark ? colors.cardBorder : '#e2e8f0' }]}
                              placeholder="Shop / Vendor (Optional)"
                              placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                              value={vendorName}
                              onChangeText={setVendorName}
                            />
                          )}
                        </View>
                      )}

                      {/* ROW 4: PLOT / LAND SELECTOR */}
                      <View style={{ backgroundColor: isDark ? 'rgba(255, 255, 255, 0.03)' : '#f8fafc', padding: 10, borderRadius: RADIUS.md, borderWidth: 1, borderColor: isDark ? colors.cardBorder : '#e2e8f0' }}>
                        <Text style={[styles.label, isDark && { color: colors.text }, { marginBottom: 6 }]}>Expense Location / Plot Selection *</Text>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                          {activeCrops.map((c, index) => {
                            const isSelected = expenseCropType === 'CROP' && expenseCropId === c.id;
                            const plotName = c.plot?.name || (c as any).fieldName || (plots && plots[index]?.name) || `Plot ${index + 1}`;
                            const chipTitle = c.cropName ? `${plotName} (${stripCropBrackets(c.cropName)})` : plotName;
                            return (
                              <TouchableOpacity
                                key={c.id}
                                style={[
                                  styles.categoryChip,
                                  isSelected
                                    ? { backgroundColor: '#16a34a', borderColor: '#15803d' }
                                    : { backgroundColor: isDark ? colors.cardBg : '#f8fafc', borderColor: isDark ? colors.cardBorder : '#e2e8f0' },
                                  { paddingVertical: 6, paddingHorizontal: 10 },
                                ]}
                                activeOpacity={0.8}
                                onPress={() => {
                                  tap();
                                  setExpenseCropType('CROP');
                                  setExpenseCropId(c.id);
                                }}
                              >
                                <Ionicons name="location" size={13} color={isSelected ? '#fff' : '#16a34a'} />
                                <Text style={[styles.categoryChipText, { color: isSelected ? '#fff' : (isDark ? colors.text : '#475569') }, isSelected && { fontFamily: FONT.bold }]}>
                                  {chipTitle}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}

                          <TouchableOpacity
                            style={[
                              styles.categoryChip,
                              expenseCropType === 'OTHER'
                                ? { backgroundColor: '#475569', borderColor: '#334155' }
                                : { backgroundColor: isDark ? colors.cardBg : '#f8fafc', borderColor: isDark ? colors.cardBorder : '#e2e8f0' },
                              { paddingVertical: 6, paddingHorizontal: 10 },
                            ]}
                            activeOpacity={0.8}
                            onPress={() => {
                              tap();
                              setExpenseCropType('OTHER');
                              setExpenseCropId(undefined);
                            }}
                          >
                            <Ionicons name="grid-outline" size={13} color={expenseCropType === 'OTHER' ? '#fff' : (isDark ? colors.textMuted : '#475569')} />
                            <Text style={[styles.categoryChipText, { color: expenseCropType === 'OTHER' ? '#fff' : (isDark ? colors.text : '#475569') }, expenseCropType === 'OTHER' && { fontFamily: FONT.bold }]}>
                              General / Entire Farm
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </View>



                      {expenseError ? <Text style={styles.errorText}>{expenseError}</Text> : null}

                      {/* Action Buttons */}
                      <View style={[styles.formActions, { marginTop: 6 }]}>
                        <TouchableOpacity
                          style={[styles.secondaryButton, isDark && { backgroundColor: 'rgba(255, 255, 255, 0.08)' }]}
                          onPress={() => {
                            setShowExpenseForm(false);
                            setExpenseError(null);
                          }}
                        >
                          <Text style={[styles.secondaryButtonText, isDark && { color: colors.text }]}>Cancel</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.primaryButtonWrap}
                          onPress={onAddExpense}
                          disabled={createExpense.isPending}
                          activeOpacity={0.85}
                        >
                          <LinearGradient colors={theme.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.primaryButton}>
                            {createExpense.isPending ? (
                              <ActivityIndicator color="#fff" />
                            ) : (
                              <Text style={styles.primaryButtonText}>Save Expense</Text>
                            )}
                          </LinearGradient>
                        </TouchableOpacity>
                      </View>
                    </ScrollView>
                  </View>
                </View>
              </Modal>
            </>
          ) : recordType === 'OVERVIEW' ? (
            isSupervisor && user?.employerFarmerId ? (
              <View style={{ padding: 28, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontSize: 15, fontFamily: FONT.bold, color: colors.text, marginBottom: 6 }}>
                  Accounts Overview Restricted
                </Text>
                <Text style={{ fontSize: 13, color: '#94a3b8', textAlign: 'center', lineHeight: 19 }}>
                  {canViewSales || canViewExpenses || canViewLabour || canViewParties
                    ? 'Select an enabled module tab above (Sales, Expenses, or Khata).'
                    : 'Your employer farmer has not enabled Accounts permissions for this Supervisor account yet.'}
                </Text>
              </View>
            ) : (
            /* OVERVIEW TAB */
            <ProfessionalOverviewView
              totalSalesRevenue={activeOnlySalesRevenue}
              totalSpent={activeOnlySpent}
              overallNet={activeOnlyNet}
              totalReceivable={totalReceivable}
              totalPayable={totalPayable}
              salesCount={activeOnlySalesCount}
              expenseCount={activeOnlyExpenseCount}
              cropAnalysis={cropAnalysis}
              salesRecords={unifiedSalesRecords}
              expenses={expenses}
              onEditSale={(sale) => {
                setRecordType('SALES');
                void handleOpenEditSale(sale);
              }}
              onEditExpense={(exp) => {
                setRecordType('EXPENSES');
                handleOpenEditExpense(exp);
              }}
              onNavigateTab={(tab, subTab) => {
                if (subTab) setAnalysisSubTab(subTab);
                if (tab === 'ANALYSIS') {
                  setRecordType('KHATA');
                  setKhataSubView('PAYMENTS');
                } else if (tab === 'LABOUR') {
                  setRecordType('KHATA');
                  setKhataSubView('WORKERS');
                } else {
                  setRecordType(tab);
                }
              }}
              onOpenSaleForm={() => {
                resetSaleForm();
                setShowSaleForm(true);
              }}
              onOpenExpenseForm={() => {
                setShowExpenseForm(true);
              }}
              refreshing={refreshing}
              onRefresh={onRefresh}
            />
            )
          ) : (
            /* KHATA TAB — Unified Ledger, Parties & Workers */
            <View style={{ flex: 1 }}>
              {/* Khata Sub-View Switcher: Payments | All Parties | Workers (Responsive) */}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 4, width: '100%', maxWidth: 1200, alignSelf: 'center' }}>
                {(canViewSales || canViewExpenses) && (
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => { tap(); setKhataSubView('PAYMENTS'); }}
                    style={{
                      flex: 1,
                      minWidth: 96,
                      minHeight: 40,
                      paddingVertical: 8,
                      paddingHorizontal: 10,
                      borderRadius: RADIUS.md,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: khataSubView === 'PAYMENTS' ? theme.primary : (isDark ? colors.cardBg : '#f1f5f9'),
                      borderWidth: 1,
                      borderColor: khataSubView === 'PAYMENTS' ? theme.primary : (isDark ? colors.cardBorder : '#e2e8f0'),
                    }}
                  >
                    <Text
                      style={{ fontSize: 12, fontFamily: FONT.bold, color: khataSubView === 'PAYMENTS' ? '#ffffff' : (isDark ? colors.textMuted : '#475569') }}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.82}
                    >
                      Payments
                    </Text>
                  </TouchableOpacity>
                )}
                {canViewParties && (
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => { tap(); setKhataSubView('ALL_PARTIES'); }}
                    style={{
                      flex: 1,
                      minWidth: 96,
                      minHeight: 40,
                      paddingVertical: 8,
                      paddingHorizontal: 10,
                      borderRadius: RADIUS.md,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: khataSubView === 'ALL_PARTIES' ? theme.primary : (isDark ? colors.cardBg : '#f1f5f9'),
                      borderWidth: 1,
                      borderColor: khataSubView === 'ALL_PARTIES' ? theme.primary : (isDark ? colors.cardBorder : '#e2e8f0'),
                    }}
                  >
                    <Text
                      style={{ fontSize: 12, fontFamily: FONT.bold, color: khataSubView === 'ALL_PARTIES' ? '#ffffff' : (isDark ? colors.textMuted : '#475569') }}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.82}
                    >
                      {t('allParties', 'All Parties')}
                    </Text>
                  </TouchableOpacity>
                )}
                {canViewLabour && (
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => { tap(); setKhataSubView('WORKERS'); }}
                    style={{
                      flex: 1,
                      minWidth: 84,
                      minHeight: 40,
                      paddingVertical: 8,
                      paddingHorizontal: 10,
                      borderRadius: RADIUS.md,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: khataSubView === 'WORKERS' ? theme.primary : (isDark ? colors.cardBg : '#f1f5f9'),
                      borderWidth: 1,
                      borderColor: khataSubView === 'WORKERS' ? theme.primary : (isDark ? colors.cardBorder : '#e2e8f0'),
                    }}
                  >
                    <Text
                      style={{ fontSize: 12, fontFamily: FONT.bold, color: khataSubView === 'WORKERS' ? '#ffffff' : (isDark ? colors.textMuted : '#475569') }}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.82}
                    >
                      {t('workers', 'Workers')}
                    </Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => { tap(); setKhataSubView('HISTORY'); refetchHistory(); }}
                  style={{
                    flex: 1,
                    minWidth: 84,
                    minHeight: 40,
                    paddingVertical: 8,
                    paddingHorizontal: 10,
                    borderRadius: RADIUS.md,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: khataSubView === 'HISTORY' ? theme.primary : (isDark ? colors.cardBg : '#f1f5f9'),
                    borderWidth: 1,
                    borderColor: khataSubView === 'HISTORY' ? theme.primary : (isDark ? colors.cardBorder : '#e2e8f0'),
                  }}
                >
                  <Text
                    style={{ fontSize: 12, fontFamily: FONT.bold, color: khataSubView === 'HISTORY' ? '#ffffff' : (isDark ? colors.textMuted : '#475569') }}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.82}
                  >
                    {t('history', 'Transactions')}
                  </Text>
                </TouchableOpacity>
              </View>

              {khataSubView === 'HISTORY' ? (
                <ScrollView
                  contentContainerStyle={{ padding: SPACING.md, paddingBottom: 160, width: '100%', maxWidth: 1200, alignSelf: 'center', gap: 10 }}
                  showsVerticalScrollIndicator={false}
                  refreshControl={
                    <RefreshControl
                      refreshing={isRefetchingHistory}
                      onRefresh={() => { refetchHistory(); }}
                      tintColor="#16a34a"
                      colors={['#16a34a', '#10b981']}
                    />
                  }
                >
                  {/* Summary & Month (MMM-YYYY) / Custom Filter Card */}
                  <View style={{ backgroundColor: isDark ? colors.cardBg : '#ffffff', borderRadius: RADIUS.lg, borderWidth: 1, borderColor: isDark ? colors.cardBorder : '#e2e8f0', padding: 14, gap: 10 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 15, fontFamily: FONT.extraBold, color: colors.text }}>
                          {t('dayBookStatement', 'Day Book Statement')}
                        </Text>
                        <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#64748b' }}>
                          {t('allMoneyReceivedPaid', 'All money received & paid (Latest on top)')}
                        </Text>
                      </View>
                      <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={() => { tap(); setShowHistoryFilterPicker((v) => !v); }}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 6,
                          paddingHorizontal: 12,
                          paddingVertical: 8,
                          borderRadius: RADIUS.md,
                          backgroundColor: isDark ? 'rgba(22,163,74,0.16)' : '#f0fdf4',
                          borderWidth: 1,
                          borderColor: '#16a34a',
                        }}
                      >
                        <Ionicons name="calendar-outline" size={14} color="#16a34a" />
                        <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: '#16a34a' }}>
                          {historyFilterKey === 'CUSTOM' ? t('custom', 'Custom') : historyFilterKey}
                        </Text>
                        <Ionicons name={showHistoryFilterPicker ? 'chevron-up' : 'chevron-down'} size={14} color="#16a34a" />
                      </TouchableOpacity>
                    </View>

                    {showHistoryFilterPicker ? (
                      <View style={{ borderTopWidth: 1, borderTopColor: isDark ? colors.cardBorder : '#e2e8f0', paddingTop: 8, gap: 6 }}>
                        <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: isDark ? colors.textMuted : '#64748b' }}>
                          {t('selectMonthOrCustom', 'Select Month (MMM-YYYY) or Custom Range:')}
                        </Text>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                          <TouchableOpacity
                            onPress={() => { tap(); setHistoryFilterKey('CUSTOM'); setShowHistoryFilterPicker(false); }}
                            style={{
                              paddingHorizontal: 10,
                              paddingVertical: 6,
                              borderRadius: RADIUS.pill,
                              backgroundColor: historyFilterKey === 'CUSTOM' ? '#0284c7' : (isDark ? '#1e293b' : '#f1f5f9'),
                              borderWidth: 1,
                              borderColor: historyFilterKey === 'CUSTOM' ? '#0284c7' : (isDark ? colors.cardBorder : '#cbd5e1'),
                            }}
                          >
                            <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: historyFilterKey === 'CUSTOM' ? '#fff' : colors.text }}>
                              {t('customDates', 'Custom Dates')}
                            </Text>
                          </TouchableOpacity>
                          {historyMonthOptions.map((m) => {
                            const active = historyFilterKey === m.key;
                            return (
                              <TouchableOpacity
                                key={m.key}
                                onPress={() => { tap(); setHistoryFilterKey(m.key); setShowHistoryFilterPicker(false); }}
                                style={{
                                  paddingHorizontal: 10,
                                  paddingVertical: 6,
                                  borderRadius: RADIUS.pill,
                                  backgroundColor: active ? '#16a34a' : (isDark ? '#1e293b' : '#f1f5f9'),
                                  borderWidth: 1,
                                  borderColor: active ? '#16a34a' : (isDark ? colors.cardBorder : '#cbd5e1'),
                                }}
                              >
                                <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: active ? '#fff' : colors.text }}>
                                  {m.label}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </ScrollView>
                      </View>
                    ) : null}

                    {historyFilterKey === 'CUSTOM' ? (
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: isDark ? colors.textMuted : '#64748b', marginBottom: 3 }}>{t('fromDate', 'From Date')}</Text>
                          <TextInput
                            style={[styles.input, { height: 38, color: colors.text, borderColor: colors.cardBorder, backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : '#f8fafc', marginBottom: 0 }]}
                            value={historyCustomFrom}
                            onChangeText={setHistoryCustomFrom}
                            placeholder="YYYY-MM-DD"
                            placeholderTextColor={colors.textMuted}
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: isDark ? colors.textMuted : '#64748b', marginBottom: 3 }}>{t('toDate', 'To Date')}</Text>
                          <TextInput
                            style={[styles.input, { height: 38, color: colors.text, borderColor: colors.cardBorder, backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : '#f8fafc', marginBottom: 0 }]}
                            value={historyCustomTo}
                            onChangeText={setHistoryCustomTo}
                            placeholder="YYYY-MM-DD"
                            placeholderTextColor={colors.textMuted}
                          />
                        </View>
                      </View>
                    ) : null}

                    {/* Statement Selection Filter: All / Received / Paid */}
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      {([
                        { key: 'ALL', label: t('allEntries', 'All'), activeBg: theme.primary },
                        { key: 'IN', label: t('receivedOnly', 'Received'), activeBg: '#16a34a' },
                        { key: 'OUT', label: t('paidOnly', 'Paid'), activeBg: '#dc2626' },
                      ] as const).map((opt) => {
                        const isActive = historyStatementFilter === opt.key;
                        return (
                          <TouchableOpacity
                            key={opt.key}
                            activeOpacity={0.8}
                            onPress={() => { tap(); setHistoryStatementFilter(opt.key); }}
                            style={{
                              flex: 1,
                              paddingVertical: 7,
                              borderRadius: RADIUS.md,
                              alignItems: 'center',
                              justifyContent: 'center',
                              backgroundColor: isActive ? opt.activeBg : (isDark ? '#1e293b' : '#f1f5f9'),
                              borderWidth: 1,
                              borderColor: isActive ? opt.activeBg : (isDark ? colors.cardBorder : '#e2e8f0'),
                            }}
                          >
                            <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: isActive ? '#ffffff' : colors.text }} numberOfLines={1}>
                              {opt.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <View style={{ flex: 1, backgroundColor: isDark ? 'rgba(22, 163, 74, 0.14)' : '#f0fdf4', borderRadius: RADIUS.md, padding: 9, borderWidth: 1, borderColor: isDark ? 'rgba(22, 163, 74, 0.35)' : '#bbf7d0' }}>
                        <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#16a34a' }} numberOfLines={1}>{t('receivedIn', 'Received (In)')}</Text>
                        <Text style={{ fontSize: 13.5, fontFamily: FONT.extraBold, color: '#16a34a', marginTop: 2 }} numberOfLines={1} adjustsFontSizeToFit>
                          +{formatInr(paymentHistoryData?.totalIn ?? 0)}
                        </Text>
                      </View>
                      <View style={{ flex: 1, backgroundColor: isDark ? 'rgba(220, 38, 38, 0.14)' : '#fef2f2', borderRadius: RADIUS.md, padding: 9, borderWidth: 1, borderColor: isDark ? 'rgba(220, 38, 38, 0.35)' : '#fecaca' }}>
                        <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#dc2626' }} numberOfLines={1}>{t('paidOut', 'Paid (Out)')}</Text>
                        <Text style={{ fontSize: 13.5, fontFamily: FONT.extraBold, color: '#dc2626', marginTop: 2 }} numberOfLines={1} adjustsFontSizeToFit>
                          -{formatInr(paymentHistoryData?.totalOut ?? 0)}
                        </Text>
                      </View>
                      <View style={{ flex: 1, backgroundColor: isDark ? 'rgba(59, 130, 246, 0.14)' : '#eff6ff', borderRadius: RADIUS.md, padding: 9, borderWidth: 1, borderColor: isDark ? 'rgba(59, 130, 246, 0.35)' : '#bfdbfe' }}>
                        <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#2563eb' }} numberOfLines={1}>{t('netBalance', 'Net Balance')}</Text>
                        <Text style={{ fontSize: 13.5, fontFamily: FONT.extraBold, color: (paymentHistoryData?.netFlow ?? 0) >= 0 ? '#16a34a' : '#dc2626', marginTop: 2 }} numberOfLines={1} adjustsFontSizeToFit>
                          {formatInr(paymentHistoryData?.netFlow ?? 0)}
                        </Text>
                      </View>
                    </View>
                  </View>

                  {isLoadingHistory ? (
                    <ActivityIndicator color={theme.primary} size="large" style={{ marginVertical: 30 }} />
                  ) : (() => {
                    const filteredEntries = (paymentHistoryData?.entries || []).filter((item) =>
                      historyStatementFilter === 'ALL' ? true : item.direction === historyStatementFilter
                    );
                    if (!filteredEntries.length) {
                      return (
                        <View style={{ backgroundColor: isDark ? colors.cardBg : '#ffffff', borderRadius: RADIUS.lg, borderWidth: 1, borderColor: isDark ? colors.cardBorder : '#e2e8f0', padding: 28, alignItems: 'center' }}>
                          <Ionicons name="receipt-outline" size={34} color={isDark ? colors.textMuted : '#94a3b8'} />
                          <Text style={{ fontSize: 14, fontFamily: FONT.bold, color: colors.text, marginTop: 8 }}>{t('noPaymentsReceiptsFound', 'No Payments or Receipts Found')}</Text>
                          <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#64748b', textAlign: 'center', marginTop: 4 }}>
                            {t('tryAnotherMonthOrRange', 'Try choosing another month or custom date range.')}
                          </Text>
                        </View>
                      );
                    }
                    const visibleIn = filteredEntries.reduce((s, e) => s + (e.direction === 'IN' ? e.amount : 0), 0);
                    const visibleOut = filteredEntries.reduce((s, e) => s + (e.direction === 'OUT' ? e.amount : 0), 0);
                    return (
                      <View style={{ backgroundColor: isDark ? colors.cardBg : '#ffffff', borderRadius: RADIUS.lg, borderWidth: 1, borderColor: isDark ? colors.cardBorder : '#cbd5e1', overflow: 'hidden' }}>
                        {/* Day Book Table Header */}
                        <View style={{ flexDirection: 'row', backgroundColor: isDark ? '#1e293b' : '#f1f5f9', borderBottomWidth: 1, borderBottomColor: isDark ? colors.cardBorder : '#cbd5e1', paddingVertical: 9, paddingHorizontal: 10, gap: 6 }}>
                          <Text style={{ width: 68, fontSize: 10.5, fontFamily: FONT.extraBold, color: isDark ? '#cbd5e1' : '#334155' }}>{t('dateCol', 'Date')}</Text>
                          <Text style={{ flex: 1, minWidth: 0, fontSize: 10.5, fontFamily: FONT.extraBold, color: isDark ? '#cbd5e1' : '#334155' }}>{t('particularsCol', 'Particulars')}</Text>
                          <Text style={{ width: 76, textAlign: 'right', fontSize: 10.5, fontFamily: FONT.extraBold, color: '#16a34a' }}>{t('receivedCol', 'Received')}</Text>
                          <Text style={{ width: 76, textAlign: 'right', fontSize: 10.5, fontFamily: FONT.extraBold, color: '#dc2626' }}>{t('paidCol', 'Paid')}</Text>
                        </View>

                        {/* Day Book Statement Rows */}
                        {filteredEntries.map((item, idx) => {
                          const isIn = item.direction === 'IN';
                          const dt = new Date(item.date);
                          const rowBg = idx % 2 === 1
                            ? (isDark ? 'rgba(255,255,255,0.02)' : '#f8fafc')
                            : 'transparent';
                          return (
                            <View
                              key={item.id}
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                paddingVertical: 9,
                                paddingHorizontal: 10,
                                gap: 6,
                                backgroundColor: rowBg,
                                borderBottomWidth: 1,
                                borderBottomColor: isDark ? 'rgba(255,255,255,0.06)' : '#f1f5f9',
                              }}
                            >
                              <View style={{ width: 68 }}>
                                <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: colors.text }}>
                                  {formatDateDDMMYYYY(dt)}
                                </Text>
                                <Text style={{ fontSize: 9, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#94a3b8' }}>
                                  {dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                                </Text>
                              </View>
                              <View style={{ flex: 1, minWidth: 0 }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                                  <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: colors.text }} numberOfLines={1}>
                                    {item.title}
                                  </Text>
                                  {item.refNo ? (
                                    <View style={{ backgroundColor: isDark ? '#1e293b' : '#e0f2fe', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4 }}>
                                      <Text style={{ fontSize: 9, fontFamily: FONT.bold, color: isDark ? '#93c5fd' : '#0369a1' }}>
                                        {item.refNo}
                                      </Text>
                                    </View>
                                  ) : null}
                                </View>
                                <Text style={{ fontSize: 10, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#64748b', marginTop: 1 }} numberOfLines={1}>
                                  {item.subtitle}
                                </Text>
                              </View>
                              <Text style={{ width: 76, textAlign: 'right', fontSize: 11.5, fontFamily: FONT.extraBold, color: isIn ? '#16a34a' : (isDark ? '#475569' : '#cbd5e1') }}>
                                {isIn ? `+${formatInr(item.amount)}` : '—'}
                              </Text>
                              <Text style={{ width: 76, textAlign: 'right', fontSize: 11.5, fontFamily: FONT.extraBold, color: !isIn ? '#dc2626' : (isDark ? '#475569' : '#cbd5e1') }}>
                                {!isIn ? `-${formatInr(item.amount)}` : '—'}
                              </Text>
                            </View>
                          );
                        })}

                        {/* Day Book Totals Footer */}
                        <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: isDark ? '#1e293b' : '#f1f5f9', paddingVertical: 10, paddingHorizontal: 10, gap: 6 }}>
                          <Text style={{ width: 68, fontSize: 11, fontFamily: FONT.extraBold, color: colors.text }}>{t('totalRow', 'Total')}</Text>
                          <Text style={{ flex: 1, minWidth: 0, fontSize: 10.5, fontFamily: FONT.bold, color: isDark ? colors.textMuted : '#475569' }}>
                            {filteredEntries.length} {t('history', 'Transactions')}
                          </Text>
                          <Text style={{ width: 76, textAlign: 'right', fontSize: 11.5, fontFamily: FONT.extraBold, color: '#16a34a' }}>
                            +{formatInr(visibleIn)}
                          </Text>
                          <Text style={{ width: 76, textAlign: 'right', fontSize: 11.5, fontFamily: FONT.extraBold, color: '#dc2626' }}>
                            -{formatInr(visibleOut)}
                          </Text>
                        </View>
                      </View>
                    );
                  })()}

                  <View style={{ marginTop: 12 }}>
                    <CommissionHisabSection />
                  </View>
                </ScrollView>
              ) : khataSubView === 'ALL_PARTIES' && canViewParties ? (
                <ScrollView
                  contentContainerStyle={{ padding: SPACING.md, paddingBottom: 160 }}
                  showsVerticalScrollIndicator={false}
                  refreshControl={
                    <RefreshControl
                      refreshing={refreshing}
                      onRefresh={onRefresh}
                      tintColor="#16a34a"
                      colors={['#16a34a', '#10b981']}
                    />
                  }
                >
                  <AllPartiesSection
                    onOpenPaymentVoucher={(type, party) => {
                      setVoucherInitialType(type);
                      setVoucherInitialParty(party ?? null);
                      setLockVoucherParty(Boolean(party));
                      setShowPaymentVoucherModal(true);
                    }}
                  />
                </ScrollView>
              ) : khataSubView === 'WORKERS' && canViewLabour ? (
                <ScrollView
                  contentContainerStyle={{ padding: SPACING.md, paddingBottom: 160 }}
                  showsVerticalScrollIndicator={false}
                  refreshControl={
                    <RefreshControl
                      refreshing={refreshing}
                      onRefresh={onRefresh}
                      tintColor="#16a34a"
                      colors={['#16a34a', '#10b981']}
                    />
                  }
                >
                  <LabourManagementSection
                    autoOpenBulkSheet={autoOpenBulkSheet}
                    onBulkSheetOpened={() => setAutoOpenBulkSheet(false)}
                    onOpenPaymentVoucher={(type, party) => {
                      setVoucherInitialType(type);
                      setVoucherInitialParty(party ?? null);
                      setLockVoucherParty(Boolean(party));
                      setShowPaymentVoucherModal(true);
                    }}
                  />
                </ScrollView>
              ) : (
                <View style={{ flex: 1, backgroundColor: colors.bg }}>
              {/* Receivable/Payable/All subtabs */}

              <View style={[styles.analysisSubTabRow, { backgroundColor: colors.cardBg, borderBottomColor: colors.cardBorder }]}>
                {(['RECEIVABLE', 'PAYABLE', 'ALL'] as const).map((tab) => {
                  const isActive = analysisSubTab === tab;
                  const activeBg =
                    tab === 'RECEIVABLE' ? '#16a34a' : tab === 'PAYABLE' ? '#dc2626' : colors.primary;
                  return (
                    <TouchableOpacity
                      key={tab}
                      style={[
                        styles.analysisSubTabBtn,
                        {
                          backgroundColor: isActive ? activeBg : isDark ? 'rgba(255,255,255,0.05)' : '#f1f5f9',
                          borderWidth: 1,
                          borderColor: isActive ? activeBg : colors.cardBorder,
                          minHeight: 38,
                          justifyContent: 'center',
                        },
                      ]}
                      activeOpacity={0.8}
                      onPress={() => {
                        tap();
                        setAnalysisSubTab(tab);
                      }}
                    >
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.8}
                        style={[
                          styles.analysisSubTabText,
                          { color: isActive ? '#ffffff' : (isDark ? colors.text : '#334155') },
                        ]}
                      >
                        {tab === 'RECEIVABLE'
                          ? `Receivable ${formatInr(totalReceivable)}`
                          : tab === 'PAYABLE'
                          ? `Payable ${formatInr(totalPayable)}`
                          : `All (${unifiedAccountParties.length})`}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Search Bar for Accounts */}
              <View style={{ paddingHorizontal: 12, paddingTop: 10, paddingBottom: 6, backgroundColor: colors.bg }}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    backgroundColor: colors.cardBg,
                    borderWidth: 1,
                    borderColor: colors.cardBorder,
                    borderRadius: RADIUS.md,
                    paddingHorizontal: 10,
                    height: 42,
                  }}
                >
                  <Ionicons name="search" size={16} color={colors.textMuted} style={{ marginRight: 6 }} />
                  <TextInput
                    style={{ flex: 1, fontSize: 13, fontFamily: FONT.medium, color: colors.text }}
                    placeholder="Search worker, supplier, buyer or party..."
                    placeholderTextColor={colors.textMuted}
                    value={accountSearchQuery}
                    onChangeText={setAccountSearchQuery}
                  />
                  {accountSearchQuery.length > 0 && (
                    <TouchableOpacity onPress={() => setAccountSearchQuery('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                      <Ionicons name="close-circle" size={17} color={colors.textMuted} />
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              <FlatList
                data={filteredAccountsList}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.list}
                refreshControl={
                  <RefreshControl
                    refreshing={refreshing}
                    onRefresh={onRefresh}
                    tintColor="#16a34a"
                    colors={['#16a34a', '#10b981']}
                  />
                }
                ListEmptyComponent={
                  <View style={styles.center}>
                    <Ionicons name="people-outline" size={36} color={isDark ? '#334155' : '#cbd5e1'} />
                    <Text style={[styles.emptyText, isDark && { color: colors.text }]}>
                      {accountSearchQuery
                        ? 'No matching party or worker found.'
                        : analysisSubTab === 'RECEIVABLE'
                        ? 'No party or worker has outstanding amount to pay you.'
                        : analysisSubTab === 'PAYABLE'
                        ? 'You do not owe any amount to parties or workers.'
                        : 'No party or worker registered yet.'}
                    </Text>
                  </View>
                }
                renderItem={({ item }) => {
                  // Determine per-party direction based on its own balance (works correctly for ALL tab too)
                  const isItemReceivable = item.balance > 0;
                  const itemColor = isItemReceivable ? '#16a34a' : '#dc2626';
                  const itemBg = isDark
                    ? (isItemReceivable ? 'rgba(22, 163, 74, 0.15)' : 'rgba(220, 38, 38, 0.15)')
                    : (isItemReceivable ? '#dcfce7' : '#fee2e2');
                  const itemVoucherType = isItemReceivable ? 'RECEIPT_IN' : 'PAYMENT_OUT';
                  const itemBtnLabel = isItemReceivable ? 'Receive Amount' : 'Pay Amount';

                  return (
                  <TouchableOpacity
                    style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, borderWidth: 1 }, premiumShadow('#000000', 'sm')]}
                    activeOpacity={0.85}
                    onPress={() => {
                      tap();
                      setIsPaymentFormOpen(false);
                      setPaymentAmount('');
                      setPaymentNote('');
                      setPaymentError(null);
                      setStatementPartyId(item.id);
                    }}
                  >
                    {(item as any).photoUrl ? (
                      <Avatar uri={(item as any).photoUrl} size={40} />
                    ) : (
                      <View style={[styles.cardIconWrap, { backgroundColor: itemBg }]}>
                        <Ionicons name="person" size={18} color={itemColor} />
                      </View>
                    )}
                    <View style={styles.cardBody}>
                      <Text style={[styles.cardTitle, { color: colors.text }]}>{item.name}</Text>
                      <Text style={[styles.cardSubtitle, { color: itemColor, fontFamily: FONT.semiBold }]}>
                        {isItemReceivable ? '↑ Receivable (CR)' : '↓ Payable (DR)'}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 6 }}>
                      <Text style={{ color: itemColor, fontSize: 15, fontFamily: FONT.extraBold }}>
                        {formatInr(Math.abs(item.balance))}
                      </Text>
                      <TouchableOpacity
                        style={[styles.rowPaymentBtn, { backgroundColor: itemColor }]}
                        activeOpacity={0.85}
                        onPress={() => {
                          tap();
                          setVoucherInitialType(itemVoucherType);
                          setVoucherInitialParty(item);
                          setLockVoucherParty(true);
                          setShowPaymentVoucherModal(true);
                        }}
                      >
                        <Text style={styles.rowPaymentBtnText}>
                          {itemBtnLabel}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </TouchableOpacity>
                  );
                }}
              />

              {/* Party Statement Modal */}
              <Modal visible={!!statementPartyId} transparent animationType="slide" onRequestClose={closeStatementModal}>
                <View style={styles.modalOverlay}>
                  <View
                    style={[
                      styles.modalCard,
                      {
                        backgroundColor: colors.cardBg,
                        borderColor: colors.cardBorder,
                        borderWidth: 1,
                        maxWidth: 620,
                        width: '100%',
                        maxHeight: '88%',
                        padding: 16,
                      },
                    ]}
                  >
                    {isLoadingStatement || !statement ? (
                      <View style={styles.center}>
                        <ActivityIndicator color={colors.primary} size="large" />
                      </View>
                    ) : (
                      <>
                        <View style={[styles.modalHeaderRow, { alignItems: 'center', gap: 10, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: colors.cardBorder }]}>
                          <View
                            style={{
                              width: 42,
                              height: 42,
                              borderRadius: 21,
                              backgroundColor: statement.balance >= 0
                                ? (isDark ? 'rgba(22, 163, 74, 0.2)' : '#dcfce7')
                                : (isDark ? 'rgba(220, 38, 38, 0.2)' : '#fee2e2'),
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Ionicons name="person" size={20} color={statement.balance >= 0 ? '#16a34a' : '#dc2626'} />
                          </View>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={[styles.formTitle, { color: colors.text }]} numberOfLines={1}>
                              {statement.party.name}
                            </Text>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2, flexWrap: 'wrap' }}>
                              <View
                                style={{
                                  paddingHorizontal: 8,
                                  paddingVertical: 2,
                                  borderRadius: RADIUS.pill,
                                  backgroundColor: statement.balance >= 0
                                    ? (isDark ? 'rgba(22, 163, 74, 0.2)' : '#dcfce7')
                                    : (isDark ? 'rgba(220, 38, 38, 0.2)' : '#fee2e2'),
                                }}
                              >
                                <Text style={{ fontSize: 11.5, fontFamily: FONT.extraBold, color: statement.balance >= 0 ? '#16a34a' : '#dc2626' }}>
                                  {statement.balance >= 0 ? 'To Receive' : 'To Pay'}: {formatInr(Math.abs(statement.balance))}
                                </Text>
                              </View>
                            </View>
                          </View>
                          <TouchableOpacity
                            onPress={() => {
                              const fRef = encodeURIComponent(user?.kingId || user?.mobile || '');
                              const bRef = encodeURIComponent((statement.party as any)?.mobile || '');
                              const link = `https://farmsking.in/buyer-hisab?f=${fRef}&b=${bRef}`;
                              const msg = `🌾 ${user?.farmName || user?.name || 'FarmsKing'} - Khata Hisab\nParty: ${statement.party.name}\nView your statement & bills: ${link}`;
                              Share.share({ message: msg }).catch(() => {});
                            }}
                            style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: isDark ? 'rgba(22,163,74,0.18)' : '#dcfce7', marginRight: 6 }}
                            accessibilityLabel="Share Hisab Link"
                          >
                            <Ionicons name="share-social-outline" size={18} color="#16a34a" />
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={closeStatementModal}
                            style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#f1f5f9' }}
                            accessibilityLabel="Close party statement"
                          >
                            <Ionicons name="close" size={20} color={colors.textMuted} />
                          </TouchableOpacity>
                        </View>

                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginVertical: 10 }}>
                          {statement.balance !== 0 && (
                            <TouchableOpacity
                              style={{
                                flex: 1,
                                minWidth: 115,
                                minHeight: 40,
                                flexDirection: 'row',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 5,
                                backgroundColor: statement.balance >= 0 ? '#16a34a' : '#dc2626',
                                paddingHorizontal: 10,
                                borderRadius: RADIUS.md,
                              }}
                              onPress={() => {
                                tap();
                                setIsPaymentFormOpen((v) => !v);
                              }}
                            >
                              <Ionicons name="cash-outline" size={15} color="#ffffff" />
                              <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: '#ffffff' }}>
                                {statement.balance >= 0 ? 'Receive' : 'Pay'}
                              </Text>
                            </TouchableOpacity>
                          )}

                          <TouchableOpacity
                            style={{
                              flex: 1,
                              minWidth: 115,
                              minHeight: 40,
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 6,
                              backgroundColor: isDark ? 'rgba(22, 163, 74, 0.18)' : '#f0fdf4',
                              borderWidth: 1,
                              borderColor: isDark ? 'rgba(74, 222, 128, 0.35)' : '#bbf7d0',
                              paddingHorizontal: 10,
                              borderRadius: RADIUS.md,
                            }}
                            onPress={() => {
                              tap();
                              setShowFullStatementModal(true);
                            }}
                          >
                            <Ionicons name="document-text-outline" size={15} color={isDark ? '#4ade80' : '#16a34a'} />
                            <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: isDark ? '#4ade80' : '#16a34a' }}>
                              View / PDF
                            </Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={{
                              minHeight: 40,
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 4,
                              backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : '#f8fafc',
                              borderWidth: 1,
                              borderColor: colors.cardBorder,
                              paddingHorizontal: 10,
                              borderRadius: RADIUS.md,
                            }}
                            onPress={() => {
                              tap();
                              setStatementSortAsc(!statementSortAsc);
                            }}
                          >
                            <Ionicons name="swap-vertical" size={14} color={isDark ? '#38bdf8' : '#0284c7'} />
                            <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: isDark ? '#38bdf8' : '#0369a1' }}>
                              {statementSortAsc ? '#1 -> #N' : 'Newest'}
                            </Text>
                          </TouchableOpacity>
                        </View>

                        {statement.balance !== 0 && isPaymentFormOpen ? (
                          <View style={{ gap: 8, marginBottom: 8, backgroundColor: isDark ? 'rgba(255, 255, 255, 0.03)' : '#f8fafc', padding: 10, borderRadius: RADIUS.md, borderWidth: 1, borderColor: isDark ? colors.cardBorder : '#cbd5e1' }}>
                            {/* Party / Account Name (Read Only) */}
                            <View style={{ gap: 4 }}>
                              <Text style={[styles.label, isDark && { color: colors.text }]}>Party / Account Name *</Text>
                              <View style={[styles.input, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : '#f1f5f9', borderColor: isDark ? colors.cardBorder : '#e2e8f0', height: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 10 }]}>
                                <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: isDark ? colors.text : '#0f172a' }}>{statement.party.name}</Text>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: isDark ? 'rgba(255, 255, 255, 0.1)' : '#e2e8f0', paddingHorizontal: 6, paddingVertical: 2, borderRadius: RADIUS.sm }}>
                                  <Ionicons name="lock-closed" size={11} color={isDark ? colors.textMuted : '#64748b'} />
                                  <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: isDark ? colors.textMuted : '#64748b' }}>Read Only</Text>
                                </View>
                              </View>
                            </View>

                            {/* Amount (₹) & Inline Cash/UPI Radio */}
                            <View style={{ gap: 4 }}>
                              <Text style={[styles.label, isDark && { color: colors.text }]}>
                                {statement.balance >= 0 ? 'Received Amount (₹) *' : 'Paid Amount (₹) *'}
                              </Text>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                <TextInput
                                  style={[styles.input, { flex: 1, height: 40, backgroundColor: isDark ? colors.cardBg : '#f8fafc', color: isDark ? colors.text : '#0f172a', borderColor: isDark ? colors.cardBorder : '#e2e8f0' }]}
                                  keyboardType="numeric"
                                  value={paymentAmount}
                                  onChangeText={setPaymentAmount}
                                  placeholder="e.g. 5000"
                                  placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                                />

                                <View style={{ flexDirection: 'row', gap: 6 }}>
                                  <TouchableOpacity
                                    style={[
                                      styles.modePill,
                                      inlinePaymentMode === 'CASH'
                                        ? styles.modePillCashActive
                                        : { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : '#f8fafc', borderColor: isDark ? colors.cardBorder : '#cbd5e1' },
                                      { height: 40 }
                                    ]}
                                    activeOpacity={0.8}
                                    onPress={() => {
                                      tap();
                                      setInlinePaymentMode('CASH');
                                    }}
                                  >
                                    <Ionicons
                                      name={inlinePaymentMode === 'CASH' ? 'radio-button-on' : 'radio-button-off'}
                                      size={14}
                                      color={inlinePaymentMode === 'CASH' ? '#ffffff' : '#16a34a'}
                                    />
                                    <Text style={[styles.modePillText, inlinePaymentMode === 'CASH' ? styles.modePillTextActive : { color: isDark ? colors.textMuted : '#475569' }]}>Cash</Text>
                                  </TouchableOpacity>

                                  <TouchableOpacity
                                    style={[
                                      styles.modePill,
                                      inlinePaymentMode === 'UPI'
                                        ? styles.modePillUpiActive
                                        : { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : '#f8fafc', borderColor: isDark ? colors.cardBorder : '#cbd5e1' },
                                      { height: 40 }
                                    ]}
                                    activeOpacity={0.8}
                                    onPress={() => {
                                      tap();
                                      setInlinePaymentMode('UPI');
                                    }}
                                  >
                                    <Ionicons
                                      name={inlinePaymentMode === 'UPI' ? 'radio-button-on' : 'radio-button-off'}
                                      size={14}
                                      color={inlinePaymentMode === 'UPI' ? '#ffffff' : '#2563eb'}
                                    />
                                    <Text style={[styles.modePillText, inlinePaymentMode === 'UPI' ? styles.modePillTextActive : { color: isDark ? colors.textMuted : '#475569' }]}>UPI/Online</Text>
                                  </TouchableOpacity>
                                </View>
                              </View>
                            </View>

                            {/* Description / Note */}
                            <View style={{ gap: 4 }}>
                              <Text style={[styles.label, isDark && { color: colors.text }]}>Description</Text>
                              <TextInput
                                style={[styles.input, { height: 40, backgroundColor: isDark ? colors.cardBg : '#f8fafc', color: isDark ? colors.text : '#0f172a', borderColor: isDark ? colors.cardBorder : '#e2e8f0' }]}
                                value={paymentNote}
                                onChangeText={setPaymentNote}
                                placeholder="e.g. Land Rent, Advance, Bill payment..."
                                placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                              />
                            </View>

                            {paymentError ? <Text style={styles.errorText}>{paymentError}</Text> : null}

                            <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                              <TouchableOpacity style={[styles.secondaryButton, isDark && { backgroundColor: 'rgba(255, 255, 255, 0.08)' }]} onPress={() => setIsPaymentFormOpen(false)}>
                                <Text style={[styles.secondaryButtonText, isDark && { color: colors.text }]}>Cancel</Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                style={[styles.primaryButtonWrap, { borderRadius: RADIUS.md }]}
                                disabled={recordPaymentReceived.isPending || recordPaymentMade.isPending}
                                onPress={handleRecordPayment}
                              >
                                <View
                                  style={[
                                    styles.primaryButton,
                                    { backgroundColor: statement.balance >= 0 ? '#16a34a' : '#dc2626' },
                                  ]}
                                >
                                  {recordPaymentReceived.isPending || recordPaymentMade.isPending ? (
                                    <ActivityIndicator color="#fff" />
                                  ) : (
                                    <Text style={styles.primaryButtonText}>
                                      {statement.balance >= 0 ? 'Save Payment Received' : 'Save Payment Made'}
                                    </Text>
                                  )}
                                </View>
                              </TouchableOpacity>
                            </View>
                          </View>
                        ) : null}

                        {editingStatementEntry ? (
                          <View style={{ gap: 8, marginBottom: 8, backgroundColor: isDark ? 'rgba(2, 132, 199, 0.12)' : '#f0f9ff', padding: 10, borderRadius: RADIUS.md, borderWidth: 1, borderColor: isDark ? '#0284c7' : '#bae6fd' }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                              <Text style={{ fontSize: 12.5, fontFamily: FONT.extraBold, color: isDark ? '#38bdf8' : '#0369a1' }}>
                                ✏️ Edit Statement Entry ({editingStatementEntry.label})
                              </Text>
                              <TouchableOpacity onPress={() => { setEditingStatementEntry(null); setEditEntryError(null); }}>
                                <Ionicons name="close" size={18} color={isDark ? colors.textMuted : '#64748b'} />
                              </TouchableOpacity>
                            </View>
                            <View style={{ gap: 4 }}>
                              <Text style={[styles.label, isDark && { color: colors.text }]}>Amount (₹) *</Text>
                              <TextInput
                                style={[styles.input, { height: 40, backgroundColor: isDark ? colors.cardBg : '#ffffff', color: isDark ? colors.text : '#0f172a', borderColor: isDark ? colors.cardBorder : '#cbd5e1' }]}
                                keyboardType="numeric"
                                value={editingStatementEntry.amount}
                                onChangeText={(v) => setEditingStatementEntry((prev) => prev ? { ...prev, amount: v } : null)}
                                placeholder="Amount"
                              />
                            </View>
                            <View style={{ gap: 4 }}>
                              <Text style={[styles.label, isDark && { color: colors.text }]}>Particulars / Reason *</Text>
                              <TextInput
                                style={[styles.input, { height: 40, backgroundColor: isDark ? colors.cardBg : '#ffffff', color: isDark ? colors.text : '#0f172a', borderColor: isDark ? colors.cardBorder : '#cbd5e1' }]}
                                value={editingStatementEntry.reason}
                                onChangeText={(v) => setEditingStatementEntry((prev) => prev ? { ...prev, reason: v } : null)}
                                placeholder="Particulars / Notes"
                              />
                            </View>
                            {editEntryError ? <Text style={styles.errorText}>{editEntryError}</Text> : null}
                            <View style={{ flexDirection: 'row', gap: 8 }}>
                              <TouchableOpacity
                                style={[styles.secondaryButton, { flex: 1, backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#ffffff' }]}
                                onPress={() => { setEditingStatementEntry(null); setEditEntryError(null); }}
                              >
                                <Text style={[styles.secondaryButtonText, isDark && { color: colors.text }]}>Cancel</Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                style={[styles.primaryButtonWrap, { flex: 1.4, borderRadius: RADIUS.md }]}
                                disabled={updatePartyLedgerEntry.isPending}
                                onPress={handleSaveStatementEntryEdit}
                              >
                                <View style={[styles.primaryButton, { backgroundColor: '#0284c7' }]}>
                                  {updatePartyLedgerEntry.isPending ? (
                                    <ActivityIndicator color="#ffffff" size="small" />
                                  ) : (
                                    <Text style={styles.primaryButtonText}>Save Changes</Text>
                                  )}
                                </View>
                              </TouchableOpacity>
                            </View>
                          </View>
                        ) : null}

                        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
                          {statementLedgerRows.length === 0 ? (
                            <View style={{ padding: 24, alignItems: 'center', backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : '#f8fafc', borderRadius: RADIUS.md, borderWidth: 1, borderColor: colors.cardBorder }}>
                              <Ionicons name="document-text-outline" size={28} color={colors.textMuted} />
                              <Text style={[styles.emptyText, { color: colors.textMuted, marginTop: 6 }]}>No ledger entries yet.</Text>
                            </View>
                          ) : (
                            statementLedgerRows.map((row, idx) => (
                              <View
                                key={row.id || idx}
                                style={{
                                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.03)' : '#f8fafc',
                                  borderRadius: RADIUS.md,
                                  borderWidth: 1,
                                  borderColor: colors.cardBorder,
                                  padding: 10,
                                  gap: 6,
                                }}
                              >
                                {/* Top Meta Row: Entry #, Date, Bill Pill, Edit */}
                                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0, flexWrap: 'wrap' }}>
                                    <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: isDark ? '#38bdf8' : '#0369a1' }}>
                                      {row.entryNo || `#${row.srNo}`}
                                    </Text>
                                    <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: colors.textMuted }}>
                                      • {new Date(row.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' })}
                                    </Text>
                                    {row.billNo && row.billNo !== '—' ? (
                                      <TouchableOpacity
                                        activeOpacity={0.7}
                                        onPress={() => {
                                          const raw = row.rawEntries?.[0];
                                          const isGenuineSaleBill =
                                            Boolean(row.saleBillId || (raw as any)?.saleBillId) &&
                                            !row.paymentReceiptId &&
                                            !(raw as any)?.paymentReceiptId;
                                          if (isGenuineSaleBill) {
                                            shareStatementSaleEntry({
                                              id: raw?.id || row.id,
                                              reason: raw?.reason || row.reason,
                                              amount: String(raw?.amount || row.drAmount || row.crAmount),
                                              createdAt: (raw?.createdAt as any) || row.date,
                                              saleBillId: row.saleBillId || (raw as any)?.saleBillId,
                                            });
                                          } else {
                                            shareStatementPaymentEntry({
                                              id: raw?.id || row.id,
                                              type: raw?.type || (row.crAmount > 0 ? 'SALE_PAYMENT' : 'EXPENSE_PAYMENT'),
                                              amount: String(raw?.amount || row.crAmount || row.drAmount),
                                              createdAt: (raw?.createdAt as any) || row.date,
                                              paymentReceiptId: row.paymentReceiptId || (raw as any)?.paymentReceiptId,
                                            });
                                          }
                                        }}
                                        style={{ backgroundColor: isDark ? 'rgba(37, 99, 235, 0.2)' : '#eff6ff', borderWidth: 1, borderColor: isDark ? '#1e40af' : '#bfdbfe', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3, flexDirection: 'row', alignItems: 'center', gap: 3 }}
                                      >
                                        <Ionicons name="document-text-outline" size={11} color={isDark ? '#60a5fa' : '#1d4ed8'} />
                                        <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: isDark ? '#60a5fa' : '#1d4ed8' }}>{row.billNo}</Text>
                                      </TouchableOpacity>
                                    ) : null}
                                  </View>

                                  <TouchableOpacity
                                    activeOpacity={0.75}
                                    onPress={() => {
                                      tap();
                                      const raw = row.rawEntries?.[0];
                                      const targetEntryId = raw?.id || row.id;
                                      const currentAmt = raw?.amount ?? (row.drAmount > 0 ? row.drAmount : row.crAmount);
                                      setEditEntryError(null);
                                      setEditingStatementEntry({
                                        partyId: statement.party.id,
                                        entryId: targetEntryId,
                                        amount: String(currentAmt || ''),
                                        reason: raw?.reason || row.reason || '',
                                        label: row.entryNo || `#${row.srNo}`,
                                      });
                                    }}
                                    style={{ width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: isDark ? 'rgba(2, 132, 199, 0.2)' : '#e0f2fe' }}
                                    accessibilityLabel={`Edit entry ${row.entryNo || row.srNo}`}
                                  >
                                    <Ionicons name="pencil" size={13} color={isDark ? '#38bdf8' : '#0284c7'} />
                                  </TouchableOpacity>
                                </View>

                                {/* Particulars */}
                                <Text style={{ fontSize: 12.5, fontFamily: FONT.semiBold, color: colors.text, lineHeight: 18 }}>
                                  {row.reason}
                                </Text>

                                {/* Bottom Row: Dr/Cr + Running Balance */}
                                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4, borderTopWidth: 1, borderTopColor: isDark ? 'rgba(255,255,255,0.06)' : '#e2e8f0', gap: 8 }}>
                                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                    {row.drAmount > 0 ? (
                                      <View style={{ backgroundColor: isDark ? 'rgba(220, 38, 38, 0.16)' : '#fee2e2', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 }}>
                                        <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: isDark ? '#fca5a5' : '#b91c1c' }}>
                                          Dr: ₹{row.drAmount.toLocaleString('en-IN')}
                                        </Text>
                                      </View>
                                    ) : null}
                                    {row.crAmount > 0 ? (
                                      <View style={{ backgroundColor: isDark ? 'rgba(22, 163, 74, 0.16)' : '#dcfce7', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 }}>
                                        <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: isDark ? '#86efac' : '#15803d' }}>
                                          Cr: ₹{row.crAmount.toLocaleString('en-IN')}
                                        </Text>
                                      </View>
                                    ) : null}
                                  </View>

                                  <Text style={{ fontSize: 11.5, fontFamily: FONT.extraBold, color: row.runningBalance >= 0 ? '#16a34a' : '#dc2626', textAlign: 'right' }}>
                                    Bal: ₹{Math.abs(row.runningBalance).toLocaleString('en-IN')} ({row.runningBalance >= 0 ? 'To Receive' : 'To Pay'})
                                  </Text>
                                </View>
                              </View>
                            ))
                          )}
                        </ScrollView>
                      </>
                    )}
                  </View>
                </View>
              </Modal>

              {/* Payment Receipt Modal — shown right after recording a payment, with Share as JPG */}
              <Modal
                visible={paymentReceiptVisible}
                transparent
                animationType="fade"
                onRequestClose={() => {
                  setPaymentReceiptVisible(false);
                  setPaymentReceiptData(null);
                }}
              >
                <View style={styles.modalOverlay}>
                  <View style={[styles.modalCard, isDark && { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, borderWidth: 1 }, { maxHeight: '92%' }]}>
                    <View style={[styles.modalHeaderRow, { justifyContent: 'space-between' }]}>
                      <Text style={[styles.formTitle, isDark && { color: colors.text }]}>Payment Receipt</Text>
                      <TouchableOpacity
                        onPress={() => {
                          setPaymentReceiptVisible(false);
                          setPaymentReceiptData(null);
                        }}
                      >
                        <Ionicons name="close" size={20} color="#475569" />
                      </TouchableOpacity>
                    </View>
                    <ScrollView showsVerticalScrollIndicator={false}>
                      {paymentReceiptData && (
                        <View style={{ alignItems: 'center', paddingVertical: 6 }}>
                          <ViewShot ref={billShotRef} options={{ format: 'jpg', quality: 0.95 }}>
                            <PaymentReceiptPreview inv={paymentReceiptData} />
                          </ViewShot>
                          <View style={[styles.formActions, { width: '100%' }]}>
                            <TouchableOpacity
                              style={styles.primaryButtonWrap}
                              onPress={() => shareInvoiceDirect(undefined, `Receipt-${paymentReceiptData.receiptNo}`)}
                              disabled={isSharingBill}
                            >
                              <LinearGradient colors={theme.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.primaryButton}>
                                {isSharingBill ? (
                                  <ActivityIndicator color="#ffffff" />
                                ) : (
                                  <Text style={styles.primaryButtonText}>Share Receipt (JPG)</Text>
                                )}
                              </LinearGradient>
                            </TouchableOpacity>
                          </View>
                        </View>
                      )}
                    </ScrollView>
                  </View>
                </View>
              </Modal>
                </View>
              )}

            </View>
          )}
        </>
      )}

      <DropdownPickerModal
        visible={isCropDropdownOpen}
        title="Select Crop / Product"
        selectedValue={selectedCropId}
        options={harvestingCrops.map((crop) => ({
          value: crop.id,
          label: stripCropBrackets(crop.cropName),
          subtitle: `${crop.area} • ${crop.unit}/unit`,
          badge: crop.fieldName,
          icon: 'leaf-outline',
          color: '#16a34a',
        }))}
        emptyText="No crops in Flowering or Harvesting stage."
        onSelect={(opt) => handleSelectFarmerCrop(opt.value)}
        onClose={() => setIsCropDropdownOpen(false)}
      />

      <DropdownPickerModal
        visible={isExpenseCategoryDropdownOpen}
        title="Select Expense Category"
        selectedValue={categoryId}
        options={displayCategories.map((cat) => ({
          value: cat.id,
          label: cat.labelEn,
          icon: cat.icon as any,
          color: '#dc2626',
        }))}
        onSelect={(opt) => setCategoryId(opt.value)}
        onClose={() => setIsExpenseCategoryDropdownOpen(false)}
      />

      {/* Universal Voucher Slip & Statement Modals (Accessible across ALL Tabs) */}
      <PaymentVoucherModal
        visible={showPaymentVoucherModal}
        initialType={voucherInitialType}
        initialParty={voucherInitialParty}
        lockParty={lockVoucherParty}
        parties={parties}
        labourWorkers={expenseLabourWorkers}
        onClose={() => setShowPaymentVoucherModal(false)}
        onSuccess={() => {
          refetch();
          refetchParties();
          refetchLabourWorkers();
          queryClient.invalidateQueries({ queryKey: ['parties'] });
          queryClient.invalidateQueries({ queryKey: ['labour-workers'] });
          queryClient.invalidateQueries({ queryKey: ['unified-parties'] });
        }}
      />

      <UniversalVoucherSlipModal
        visible={showVoucherSlipModal}
        data={activeVoucherData}
        onClose={() => setShowVoucherSlipModal(false)}
      />

      <UniversalStatementModal
        visible={showFullStatementModal && !!statement}
        onClose={() => setShowFullStatementModal(false)}
        partyName={statement?.party.name || 'Party Account'}
        partyPhone={statement?.party.mobile || undefined}
        entries={(statement?.entries || []).map((e: any) => ({
          id: e.id,
          date: e.createdAt || todayIso(),
          type: e.type,
          reason: e.reason || 'Ledger entry',
          amount: Number(e.amount),
          billNo: e.billNo || e.saleBill?.billNo || (e.paymentReceipt?.receiptNo ? e.paymentReceipt.receiptNo : undefined),
          saleBillId: e.saleBillId || e.saleBill?.id,
          paymentReceiptId: e.paymentReceiptId || e.paymentReceipt?.id,
        }))}
      />

      {/* Linked Counterparty Statement Modal (Read-only Inverted Ledger) */}
      <Modal
        visible={!!selectedLinkedAccount}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedLinkedAccount(null)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'flex-end' }}>
          <View style={{
            backgroundColor: isDark ? colors.cardBg : '#ffffff',
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            maxHeight: '85%',
            padding: 18,
            paddingBottom: 28,
            width: '100%',
            maxWidth: 720,
            alignSelf: 'center',
          }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: 16, fontFamily: FONT.extraBold, color: colors.text }} numberOfLines={1}>
                  {selectedLinkedAccount?.counterpartyName || 'Linked Account'}
                </Text>
                <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#64748b' }}>
                  Counterparty Mirror Statement · {selectedLinkedAccount?.sourceType}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setSelectedLinkedAccount(null)}
                style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: isDark ? '#1e293b' : '#f1f5f9', alignItems: 'center', justifyContent: 'center' }}
              >
                <Ionicons name="close" size={20} color={colors.text} />
              </TouchableOpacity>
            </View>

            {(() => {
              const bal = linkedStatementData?.balance ?? selectedLinkedAccount?.balance ?? 0;
              const isRec = bal > 0;
              const isPay = bal < 0;
              const color = isRec ? '#16a34a' : isPay ? '#dc2626' : (isDark ? colors.textMuted : '#64748b');
              const bg = isRec ? (isDark ? 'rgba(22, 163, 74, 0.14)' : '#f0fdf4') : isPay ? (isDark ? 'rgba(220, 38, 38, 0.14)' : '#fef2f2') : (isDark ? '#1e293b' : '#f8fafc');
              return (
                <View style={{ backgroundColor: bg, borderRadius: RADIUS.md, padding: 12, marginBottom: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color }}>
                    {isRec ? 'Your Receivable (Lendari)' : isPay ? 'Your Payable (Dendari)' : 'Settled Balance'}
                  </Text>
                  <Text style={{ fontSize: 16, fontFamily: FONT.extraBold, color }}>
                    {formatInr(Math.abs(bal))}
                  </Text>
                </View>
              );
            })()}

            {isLoadingLinkedStatement ? (
              <ActivityIndicator color={theme.primary} size="large" style={{ marginVertical: 28 }} />
            ) : !linkedStatementData?.entries?.length ? (
              <Text style={{ textAlign: 'center', color: isDark ? colors.textMuted : '#64748b', fontSize: 13, marginVertical: 24 }}>
                No transactions found in this linked ledger.
              </Text>
            ) : (
              <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 420 }}>
                <View style={{ gap: 8 }}>
                  {linkedStatementData.entries.map((entry) => {
                    const isPlus = entry.delta >= 0;
                    const runColor = entry.runningBalance > 0 ? '#16a34a' : entry.runningBalance < 0 ? '#dc2626' : (isDark ? colors.textMuted : '#64748b');
                    return (
                      <View
                        key={entry.id}
                        style={{
                          borderWidth: 1,
                          borderColor: isDark ? colors.cardBorder : '#e2e8f0',
                          borderRadius: RADIUS.md,
                          padding: 10,
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 8,
                        }}
                      >
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: colors.text }} numberOfLines={1}>
                            {entry.label}
                          </Text>
                          <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#64748b' }} numberOfLines={2}>
                            {formatDateDDMMYYYY(entry.date)} · {entry.reason}
                          </Text>
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: isPlus ? '#16a34a' : '#dc2626' }}>
                            {isPlus ? `+${formatInr(entry.delta)}` : `-${formatInr(Math.abs(entry.delta))}`}
                          </Text>
                          <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: runColor }}>
                            Bal: {entry.runningBalance > 0 ? `${formatInr(entry.runningBalance)} Cr` : entry.runningBalance < 0 ? `${formatInr(Math.abs(entry.runningBalance))} Dr` : '₹0'}
                          </Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.bg },
  hero: { paddingTop: 18, paddingBottom: 14, paddingHorizontal: SPACING.lg },
  heroTitle: { color: '#fff', fontSize: 20, fontFamily: FONT.extraBold, letterSpacing: -0.2 },
  heroSubtitle: { color: 'rgba(255,255,255,0.85)', fontSize: 12.5, fontFamily: FONT.medium, marginTop: 2 },
  tabRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  subTabBar: {
    flexDirection: 'row',
    position: 'relative',
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 8,
    padding: 4,
  },
  subTabItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 6,
    gap: 6,
    zIndex: 1,
  },
  subTabItemActive: { backgroundColor: '#ffffff' },
  subTabText: { fontSize: 12.5, fontFamily: FONT.semiBold, color: '#ffffff' },
  subTabTextActive: { color: theme.primary },
  summaryBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  totalLabel: { color: '#64748b', fontSize: 12, fontFamily: FONT.medium },
  salesValue: { color: '#16a34a', fontSize: 22, fontFamily: FONT.extraBold, letterSpacing: -0.5 },
  totalValue: { color: '#dc2626', fontSize: 22, fontFamily: FONT.extraBold, letterSpacing: -0.5 },
  addSalesCTA: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#16a34a',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
  },
  addSalesCTAText: { color: '#ffffff', fontFamily: FONT.bold, fontSize: 13 },
  list: { padding: SPACING.lg, gap: SPACING.sm, paddingBottom: 140 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    gap: 12,
  },
  cardIconWrap: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    backgroundColor: theme.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: { flex: 1 },
  cardTitle: { color: '#0f172a', fontSize: 14, fontFamily: FONT.bold },
  cardSubtitle: { color: theme.textMuted, fontSize: 12, fontFamily: FONT.medium, marginTop: 2 },
  compactSaleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 4,
  },
  compactSaleBody: { flex: 1 },
  compactSaleTitle: { fontSize: 12.5, fontFamily: FONT.semiBold, color: '#0f172a' },
  compactSaleMeta: { fontSize: 10.5, fontFamily: FONT.medium, color: theme.textMuted, marginTop: 1 },
  compactSaleAmount: { fontSize: 12.5, fontFamily: FONT.extraBold, color: '#16a34a' },
  shareBillIconBtn: {
    marginLeft: 8,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f0fdf4',
  },
  salesViewModeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: 4,
  },
  salesViewModeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    paddingHorizontal: 13,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
    flexShrink: 0,
  },
  salesViewModeChipActive: {
    backgroundColor: theme.primary,
    borderColor: theme.primary,
  },
  salesViewModeChipText: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#475569',
  },
  salesViewModeChipTextActive: { color: '#ffffff' },
  salesGroupBlock: { marginBottom: 10 },
  salesGroupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 4,
  },
  salesGroupName: { flex: 1, fontSize: 12.5, fontFamily: FONT.extraBold, color: '#0f172a' },
  salesGroupCount: { fontSize: 11, fontFamily: FONT.medium, color: '#94a3b8' },
  salesGroupTotal: { fontSize: 12, fontFamily: FONT.bold, color: '#16a34a' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30, gap: 6 },
  emptyText: { color: '#0f172a', fontSize: 15, fontFamily: FONT.bold },
  emptySub: { color: theme.textMuted, fontSize: 12.5, fontFamily: FONT.medium, textAlign: 'center' },
  analysisHint: { fontSize: 11.5, fontFamily: FONT.medium, color: '#94a3b8', marginTop: 4, marginBottom: 14 },
  analysisCard: {
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: 10,
  },
  analysisCardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  analysisCropName: { fontSize: 14, fontFamily: FONT.bold, color: '#0f172a' },
  analysisNet: { fontSize: 12.5, fontFamily: FONT.extraBold },
  form: {
    maxHeight: 460,
    backgroundColor: '#ffffff',
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.lg,
    ...premiumShadow('#000000', 'lg'),
  },
  modalOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'flex-end',
    alignItems: 'center',
    zIndex: 100,
  },
  modalCard: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '90%',
    backgroundColor: '#ffffff',
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.lg,
    paddingBottom: 32,
    ...premiumShadow('#000000', 'lg'),
  },
  formTitle: { fontSize: 17, fontFamily: FONT.extraBold, color: '#0f172a' },
  formSubTitle: { fontSize: 12, fontFamily: FONT.medium, color: '#64748b', marginBottom: 10 },
  label: { fontSize: 12, fontFamily: FONT.bold, color: '#0f172a', marginTop: 10, marginBottom: 4 },
  rowPaymentBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.pill },
  rowPaymentBtnText: { color: '#ffffff', fontSize: 10.5, fontFamily: FONT.bold },
  input: {
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13.5,
    color: '#0f172a',
    backgroundColor: '#f8fafc',
    fontFamily: FONT.medium,
  },
  cropSelectorRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 4 },
  cropSelectorChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  cropSelectorChipActive: { backgroundColor: '#16a34a', borderColor: '#16a34a' },
  cropSelectorChipText: { fontSize: 12, fontFamily: FONT.medium, color: '#475569' },
  cropSelectorChipTextActive: { color: '#ffffff', fontFamily: FONT.bold },
  revCalcBox: {
    backgroundColor: '#fffbeb',
    padding: 10,
    borderRadius: RADIUS.md,
    marginTop: 8,
  },
  revCalcTitle: { fontSize: 11.5, fontFamily: FONT.bold, color: '#b45309' },
  revCalcValue: { fontSize: 13.5, fontFamily: FONT.extraBold, color: '#92400e', marginTop: 2 },
  categoryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 4 },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  categoryChipActive: { backgroundColor: theme.primary, borderColor: theme.primary },
  categoryChipText: { fontSize: 11.5, fontFamily: FONT.medium, color: '#0f172a' },
  categoryChipTextActive: { color: '#fff', fontFamily: FONT.bold },
  helperTextExpense: { fontSize: 11.5, fontFamily: FONT.medium, color: '#94a3b8', marginTop: 2 },
  errorText: { color: '#dc2626', fontSize: 12, fontFamily: FONT.bold, marginTop: 8 },
  formActions: { flexDirection: 'row', gap: 10, marginTop: 16, marginBottom: 20 },
  secondaryButton: {
    flex: 1,
    backgroundColor: '#f1f5f9',
    borderRadius: RADIUS.md,
    paddingVertical: 12,
    alignItems: 'center',
  },
  secondaryButtonText: { color: '#0f172a', fontFamily: FONT.semiBold, fontSize: 13.5 },
  primaryButtonWrap: { flex: 1.5, borderRadius: RADIUS.md, ...premiumShadow(theme.primary, 'sm') },
  primaryButton: { borderRadius: RADIUS.md, paddingVertical: 12, alignItems: 'center' },
  primaryButtonText: { color: '#fff', fontFamily: FONT.bold, fontSize: 13.5 },
  paymentModeRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  paymentModeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  paymentModeChipActive: { backgroundColor: '#16a34a', borderColor: '#16a34a' },
  paymentModeChipText: { fontSize: 12.5, fontFamily: FONT.bold, color: '#475569' },
  paymentModeChipTextActive: { color: '#ffffff' },
  addProductBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#16a34a',
    borderRadius: RADIUS.md,
    paddingVertical: 10,
    marginTop: 10,
  },
  addProductBtnText: { color: '#ffffff', fontFamily: FONT.bold, fontSize: 13 },
  cartTable: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: RADIUS.md,
    overflow: 'hidden',
  },
  cartHeaderRow: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  cartHeaderCell: { flex: 1, fontSize: 10.5, fontFamily: FONT.bold, color: '#64748b', textTransform: 'uppercase' },
  cartRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  cartCell: { flex: 1, fontSize: 12, fontFamily: FONT.medium, color: '#0f172a' },
  cartTotalsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#f8fafc',
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  cartTotalsLabel: { fontSize: 12, fontFamily: FONT.bold, color: '#334155' },
  cartTotalsValue: { fontSize: 13, fontFamily: FONT.extraBold, color: '#16a34a' },
  ledgerSummaryBox: {
    backgroundColor: '#fffbeb',
    borderRadius: RADIUS.md,
    padding: 12,
    marginTop: 10,
    gap: 4,
  },
  ledgerRow: { flexDirection: 'row', justifyContent: 'space-between' },
  ledgerLabel: { fontSize: 12, fontFamily: FONT.medium, color: '#92400e' },
  ledgerValue: { fontSize: 12.5, fontFamily: FONT.bold, color: '#92400e' },
  ledgerLabelBold: { fontSize: 13, fontFamily: FONT.extraBold, color: '#78350f' },
  ledgerValueBold: { fontSize: 14.5, fontFamily: FONT.extraBold, color: '#78350f' },
  savedTitle: { fontSize: 17, fontFamily: FONT.extraBold, color: '#0f172a', marginTop: 10 },
  savedSub: { fontSize: 12.5, fontFamily: FONT.medium, color: '#64748b', marginTop: 4, textAlign: 'center' },
  modalHeaderRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 8 },
  analysisSubTabRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  analysisSubTabBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    backgroundColor: '#f1f5f9',
  },
  analysisSubTabBtnActive: { backgroundColor: theme.primary },
  analysisSubTabText: { fontSize: 11.5, fontFamily: FONT.bold, color: '#475569' },
  analysisSubTabTextActive: { color: '#ffffff' },
  overallStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.md,
    paddingVertical: 10,
    marginBottom: 8,
  },
  overallStripItem: { flex: 1, alignItems: 'center' },
  overallStripLabel: { fontSize: 10.5, fontFamily: FONT.medium, color: '#94a3b8' },
  overallStripValue: { fontSize: 13, fontFamily: FONT.extraBold, marginTop: 1 },
  overallStripDivider: { width: 1, height: 26, backgroundColor: '#f1f5f9' },
  compactCropRow: {
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginBottom: 4,
  },
  compactCropTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  compactCropName: { flex: 1, fontSize: 12.5, fontFamily: FONT.semiBold, color: '#0f172a' },
  compactCropNet: { fontSize: 12, fontFamily: FONT.extraBold },
  compactCropSub: { fontSize: 10.5, fontFamily: FONT.medium, color: '#94a3b8', marginTop: 1 },
  statementRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: RADIUS.md,
    padding: 10,
    gap: 8,
  },
  statementLabel: { fontSize: 12.5, fontFamily: FONT.bold, color: '#0f172a' },
  statementReason: { fontSize: 11, fontFamily: FONT.medium, color: '#64748b', marginTop: 2 },
  statementDate: { fontSize: 10.5, fontFamily: FONT.medium, color: '#94a3b8', marginTop: 2 },
  statementAmount: { fontSize: 13.5, fontFamily: FONT.extraBold },
  modePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
  },
  modePillCashActive: {
    backgroundColor: '#16a34a',
    borderColor: '#15803d',
  },
  modePillUpiActive: {
    backgroundColor: '#2563eb',
    borderColor: '#1d4ed8',
  },
  modePillText: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#475569',
  },
  modePillTextActive: {
    color: '#ffffff',
  },
});
