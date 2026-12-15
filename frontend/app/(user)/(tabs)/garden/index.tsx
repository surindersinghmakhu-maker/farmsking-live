import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  TextInput,
  Modal,
  Image,
  ImageBackground,
  Platform,
  Alert,
 RefreshControl } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from '@/src/utils/haptics';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as ImagePicker from 'expo-image-picker';
import {
  scheduleCareTaskReminder,
  syncCareTaskReminders,
  showImmediateTaskNotification,
} from '@/src/utils/gardenReminders';
import { RoleThemes } from '@/constants/Colors';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import {
  useMyGardens,
  useCreateGarden,
  useAllPlants,
  useAddPlant,
  useAddStandalonePlant,
  useCareTasks,
  useAddCareSchedule,
  useCompleteCareTask,
  useAiCreditStatus,
} from '@/src/hooks/useGardens';
import { useMyGardenerPlan } from '@/src/hooks/useGardenerPlan';
import { GardenAIChatbot } from '@/src/components/GardenAIChatbot';
import { SimpleCalendarModal } from '@/src/components/SimpleCalendarModal';
import { PlantingAutocompleteInput } from '@/src/components/PlantingAutocompleteInput';

const AI_LEAF_SCANNER_VISIBLE = true;
const AI_LEAF_SCANNER_ENABLED = false;

const PLANT_THUMBS = {
  SINGLE_PLANT: require('@/assets/images/gardener_rose_thumb.jpg'),
  TREE: require('@/assets/images/gardener_palm_thumb.jpg'),
  GARDEN: require('@/assets/images/gardener_kitchen_thumb.jpg'),
};
import { useAppSettings } from '@/src/hooks/useAppSettings';
import { scanPlantPhotoWithAi } from '@/src/utils/plantAiScan';
import {
  PLANT_LIFESPAN_PRESETS,
  attachLifeTagToNotes,
  computePlantExpiryIso,
  getPlantExpiryStatus,
} from '@/src/utils/plantLifespan';
import { useRole } from '@/src/store/role-context';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { GardenType, PlantCareType } from '@/src/api/gardens.api';
import { usePullToRefresh } from '@/src/hooks/usePullToRefresh';
import { showAppToast } from '@/src/components/GlobalToastHost';

const theme = RoleThemes.GARDENER;

const tap = () => {
  if (Platform.OS !== 'web') {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }
};

const getLocalTodayIso = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

const GARDEN_TYPES: { value: GardenType; label: string; icon: any }[] = [
  { value: 'BALCONY', label: 'Balcony Garden', icon: 'sunny-outline' },
  { value: 'TERRACE', label: 'Terrace / Rooftop', icon: 'cloud-outline' },
  { value: 'INDOOR', label: 'Indoor Garden', icon: 'home-outline' },
  { value: 'BACKYARD', label: 'Backyard Garden', icon: 'leaf-outline' },
  { value: 'OUTDOOR', label: 'Outdoor Lawn', icon: 'earth-outline' },
  { value: 'COMMERCIAL_NURSERY', label: 'Nursery / Greenhouse', icon: 'storefront-outline' },
];

const CARE_TYPE_CONFIG: Record<PlantCareType, { label: string; icon: any; color: string; bg: string }> = {
  WATERING: { label: 'Watering', icon: 'water', color: '#0284c7', bg: '#e0f2fe' },
  FERTILIZER: { label: 'Fertilizer & Nutrition', icon: 'flask', color: '#16a34a', bg: '#dcfce7' },
  PRUNING: { label: 'Pruning & Trimming', icon: 'cut', color: '#b45309', bg: '#fef3c7' },
  REPOTTING: { label: 'Repotting & Soil Mix', icon: 'cube', color: '#9333ea', bg: '#f3e8ff' },
  PEST_INSPECTION: { label: 'Pest Inspection', icon: 'bug', color: '#dc2626', bg: '#fee2e2' },
  MISTING: { label: 'Foliage Misting', icon: 'cloud-download', color: '#0d9488', bg: '#ccfbf1' },
  SUNLIGHT_ROTATION: { label: 'Sunlight Rotation', icon: 'sunny', color: '#ea580c', bg: '#ffedd5' },
};

const SUNLIGHT_OPTIONS = [
  { value: 'FULL_SUN', label: 'Full Sunlight (6+ hrs)' },
  { value: 'PARTIAL_SHADE', label: 'Partial Shade (3-6 hrs)' },
  { value: 'INDIRECT_LIGHT', label: 'Bright Indirect Light' },
  { value: 'LOW_LIGHT', label: 'Low Indoor Light' },
];

const WATERING_OPTIONS = [
  { value: 'DRIP_IRRIGATION', label: 'Drip System' },
  { value: 'MANUAL_HOSE', label: 'Garden Hose' },
  { value: 'CAN_WATERING', label: 'Watering Can' },
  { value: 'AUTOMATIC_MIST', label: 'Auto Mist' },
];

const POT_TYPES = ['Ceramic', 'Terracotta / Clay', 'Plastic Planter', 'Fabric Grow Bag', 'Cement Urn', 'Hanging Basket'];

const GARDEN_BG_IMAGES = [
  'https://images.unsplash.com/photo-1585320806297-9794b3e4eeae?auto=format&fit=crop&q=80&w=1000',
  'https://images.unsplash.com/photo-1592150621744-aca64f48394a?auto=format&fit=crop&q=80&w=1000',
  'https://images.unsplash.com/photo-1416879598555-22008fb944e8?auto=format&fit=crop&q=80&w=1000',
  'https://images.unsplash.com/photo-1518531933037-91b2f5f229cc?auto=format&fit=crop&q=80&w=1000',
];

export default function GardensScreen() {
  const { refreshing, onRefresh } = usePullToRefresh();
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string; itemId?: string }>();
  const { role } = useRole();
  const { data: appSettings } = useAppSettings();
  const weeklyPhotoLimit = Number((appSettings as any)?.gardenWeeklyPhotoLimit ?? 2) || 2;
  const { isDark } = useExecutiveTheme();
  const pageBg = isDark ? '#090e17' : '#f8fafc';
  const cardBg = isDark ? '#0f172a' : '#ffffff';
  const cardBorder = isDark ? 'rgba(148,163,184,0.22)' : '#e2e8f0';
  const titleColor = isDark ? '#f8fafc' : '#0f172a';
  const mutedColor = isDark ? '#94a3b8' : '#64748b';
  const financeBg = isDark ? 'rgba(22,163,74,0.16)' : '#ecfdf5';
  const financeBorder = isDark ? 'rgba(74,222,128,0.3)' : '#bbf7d0';
  const { data: settings } = useAppSettings();
  const { data: planData } = useMyGardenerPlan();
  const isVip = planData?.plan === 'VIP';

  // API Queries
  const { data: gardens = [], isLoading: isGardensLoading } = useMyGardens();
  const { data: allPlants = [], isLoading: isPlantsLoading } = useAllPlants();
  const { data: careTasks = [], isLoading: isTasksLoading } = useCareTasks(false);
  const { data: creditStatus } = useAiCreditStatus();

  // Mutations
  const createGardenMutation = useCreateGarden();
  const addPlantToGardenMutation = useAddPlant();
  const addStandalonePlantMutation = useAddStandalonePlant();
  const addCareScheduleMutation = useAddCareSchedule();
  const completeCareTaskMutation = useCompleteCareTask();

  // Record scope: 'ALL' shows combined records across all plantings; a planting name shows that planting's own record
  const [recordScope, setRecordScope] = useState<'ALL' | string>('ALL');

  // Local + newly scheduled planting tasks so every planting has visible tasks immediately
  const [localPlantingTasks, setLocalPlantingTasks] = useState<
    { id: string; plantingName: string; title: string; careType: PlantCareType; dueDateIso: string; completed: boolean }[]
  >(() => [
    { id: 'pt-1', plantingName: 'Red Rose', title: 'Water soil base & check aphids', careType: 'WATERING', dueDateIso: getLocalTodayIso(), completed: false },
    { id: 'pt-2', plantingName: 'Kitchen Garden', title: 'Top-dress with vermicompost', careType: 'FERTILIZER', dueDateIso: getLocalTodayIso(), completed: false },
    { id: 'pt-3', plantingName: 'Mango Tree', title: 'Prune dry lower shoots', careType: 'PRUNING', dueDateIso: getLocalTodayIso(), completed: false },
  ]);

  // Filter States
  const [activeMainTab, setActiveMainTab] = useState<'SINGLE_PLANT' | 'TREE' | 'GARDEN'>('SINGLE_PLANT');
  const [gardenFilter, setGardenFilter] = useState<string>('ALL');
  const [plantFilter, setPlantFilter] = useState<'ALL' | 'IN_GARDEN' | 'STANDALONE'>('ALL');

  // Auto-select matching category tab when navigating from Gardener Home cards
  useEffect(() => {
    const t = String(params.tab || '').toUpperCase();
    if (t === 'SINGLE_PLANT' || t === 'TREE' || t === 'GARDEN') {
      setActiveMainTab(t);
    }
  }, [params.tab]);

  // Modal Visibility States
  const [showAddGardenModal, setShowAddGardenModal] = useState(false);
  const [showAddPlantModal, setShowAddPlantModal] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showActivityModal, setShowActivityModal] = useState(false);
  const [detailPlantItem, setDetailPlantItem] = useState<any | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);

  // Planting Activity, Expense & Optional Income Log (No full Farmer Bahi-Khata)
  const [activityLogs, setActivityLogs] = useState<
    { id: string; plantingName: string; type: 'EXPENSE' | 'INCOME' | 'ACTIVITY'; title: string; amount: number; date: string }[]
  >([
    { id: 'log-1', plantingName: 'Red Rose', type: 'EXPENSE', title: 'Clay pot & coco-peat mix', amount: 180, date: '30 Nov 2026' },
    { id: 'log-2', plantingName: 'Kitchen Garden', type: 'EXPENSE', title: 'Organic vermicompost (2 kg)', amount: 120, date: '05 Dec 2026' },
    { id: 'log-3', plantingName: 'Kitchen Garden', type: 'INCOME', title: 'Fresh cherry tomato & mint sale', amount: 260, date: '12 Dec 2026' },
    { id: 'log-4', plantingName: 'Red Rose', type: 'ACTIVITY', title: 'Pruned dry buds & watered soil', amount: 0, date: '13 Dec 2026' },
  ]);
  const [pastPlantings, setPastPlantings] = useState<
    { id: string; name: string; category: string; endedDate: string; note: string; totalExpense: number; totalIncome: number }[]
  >([
    { id: 'past-1', name: 'Summer Marigold Bed', category: 'Garden', endedDate: '15 Oct 2026', note: 'Season completed cleanly; soil refreshed for winter blooms.', totalExpense: 240, totalIncome: 0 },
  ]);
  const [showPastHistory, setShowPastHistory] = useState(true);
  const [actType, setActType] = useState<'EXPENSE' | 'INCOME' | 'ACTIVITY'>('EXPENSE');
  const [actPlantName, setActPlantName] = useState('');
  const [actTitle, setActTitle] = useState('');
  const [actAmount, setActAmount] = useState('');
  const [actDate, setActDate] = useState(getLocalTodayIso);

  // Full Planting Form State (2 options = Option Buttons, >2 options = Dropdown Menu)
  const [showPlantingModal, setShowPlantingModal] = useState(false);
  const [pDropdown, setPDropdown] = useState<null | 'CATEGORY' | 'SUBCATEGORY' | 'TREE_TYPE'>(null);
  const [pCategory, setPCategory] = useState<'PLANT' | 'TREE' | 'GARDEN' | 'OTHER'>('PLANT');
  const [pCustomCategory, setPCustomCategory] = useState('');
  const [pSubcategory, setPSubcategory] = useState('Flowering');
  const [pCustomSubcategory, setPCustomSubcategory] = useState('');
  const [pIndoorOutdoor, setPIndoorOutdoor] = useState<'Indoor' | 'Outdoor'>('Outdoor');
  const [pTreeType, setPTreeType] = useState('Fruit');
  const [pNursery, setPNursery] = useState('');
  const [pPrice, setPPrice] = useState('');
  const [pDate, setPDate] = useState(
    new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
  );
  const [pDateIso, setPDateIso] = useState(getLocalTodayIso);
  const [showPlantingDateCalendar, setShowPlantingDateCalendar] = useState(false);
  const [pMethod, setPMethod] = useState('');
  const [pFertilizer, setPFertilizer] = useState('Vermicompost');
  const [pNotes, setPNotes] = useState('');
  const [pName, setPName] = useState('');
  const [pDay1PhotoUri, setPDay1PhotoUri] = useState<string | null>(null);
  const [taskHistory, setTaskHistory] = useState<
    { id: string; planting: string; task: string; date: string; status: 'DONE' | 'SKIPPED' | 'AUTO_SKIPPED' }[]
  >([
    { id: 'th-1', planting: 'Red Rose', task: 'Water soil base', date: '13 Dec', status: 'DONE' },
    { id: 'th-2', planting: 'Office Palms', task: 'Mist indoor leaves', date: '10 Dec', status: 'AUTO_SKIPPED' },
    { id: 'th-3', planting: 'Kitchen Garden', task: 'Prune dry leaves', date: '09 Dec', status: 'SKIPPED' },
  ]);

  const PLANTING_SUBCATS: Record<'PLANT' | 'TREE' | 'GARDEN' | 'OTHER', string[]> = {
    PLANT: ['Flowering', 'Decorative / Foliage', 'Indoor / Air Purifying', 'Medicinal / Herbal', 'Succulent & Cactus', 'Bonsai', 'Climber / Creeper', 'Vegetable / Kitchen Herb', 'Fruit (Potted)', 'Aquatic / Water Plant', 'Sacred / Vastu', 'Other'],
    TREE: ['Fruit Tree', 'Shade Tree', 'Forest Tree', 'Ornamental / Flowering', 'Avenue / Roadside', 'Timber / Wood', 'Sacred / Religious', 'Medicinal Tree', 'Palm Tree', 'Evergreen / Hedge', 'Other'],
    GARDEN: ['Home Garden', 'Kitchen Garden', 'Balcony / Terrace', 'Open Garden', 'School Garden', 'Office Garden', 'Public / Park Garden', 'Vertical / Wall Garden', 'Indoor Garden', 'Landscape Space', 'Other'],
    OTHER: ['Other'],
  };
  const TREE_TYPES = ['Fruit', 'Shade', 'Forest', 'Ornamental', 'Medicinal', 'Sacred', 'Timber', 'Other'];

  interface PlantingDetailItem {
    id: string;
    name: string;
    category: 'SINGLE_PLANT' | 'TREE' | 'GARDEN';
    subcategory: string;
    plantingType?: string;
    nursery: string;
    date: string;
    price: number;
    method: string;
    fertilizer: string;
    notes: string;
    iconUri?: string;
    weeklyPhotos?: { id: string; uri: string; uploadedAt: string; timestampMs: number }[];
  }

  const [plantingRecords, setPlantingRecords] = useState<PlantingDetailItem[]>([
    {
      id: 'pr-1',
      name: 'Red Rose',
      category: 'SINGLE_PLANT',
      subcategory: 'Flowering',
      plantingType: 'Outdoor',
      nursery: 'Green Leaf Nursery',
      date: '30 Nov 2026',
      price: 180,
      method: '12-inch clay pot with coco-peat & compost',
      fertilizer: 'Vermicompost',
      notes: 'Morning sunlight 5 hrs. Water soil base only.',
    },
    {
      id: 'pr-2',
      name: 'Mango Tree',
      category: 'TREE',
      subcategory: 'Fruit Tree',
      plantingType: 'Fruit',
      nursery: 'Punjab Agro Nursery',
      date: '15 Oct 2026',
      price: 350,
      method: 'Open backyard pit with farmyard compost',
      fertilizer: 'Organic Cow Dung',
      notes: 'Support young stem with bamboo stake. Deep water weekly.',
    },
    {
      id: 'pr-3',
      name: 'Kitchen Garden',
      category: 'GARDEN',
      subcategory: 'Kitchen Garden',
      nursery: 'City Garden Center',
      date: '20 Nov 2026',
      price: 120,
      method: 'Raised balcony planter box',
      fertilizer: 'Neem Cake & Vermicompost',
      notes: 'Harvest mint regularly for bushy growth.',
    },
  ]);
  const [selectedPlantingDetail, setSelectedPlantingDetail] = useState<PlantingDetailItem | null>(null);

  // Add Garden Form State
  const [gardenName, setGardenName] = useState('');
  const [selectedGardenType, setSelectedGardenType] = useState<GardenType>('BALCONY');
  const [gardenLocation, setGardenLocation] = useState('');
  const [gardenSunlight, setGardenSunlight] = useState('FULL_SUN');
  const [gardenWatering, setGardenWatering] = useState('CAN_WATERING');
  const [isSubmittingGarden, setIsSubmittingGarden] = useState(false);

  // Add Plant Form State
  const [plantName, setPlantName] = useState('');
  const [plantVariety, setPlantVariety] = useState('');
  const [targetGardenId, setTargetGardenId] = useState<string>(''); // empty string = standalone pot
  const [plantLocationType, setPlantLocationType] = useState('Balcony Railing');
  const [potSize, setPotSize] = useState('10');
  const [selectedPotType, setSelectedPotType] = useState('Ceramic');
  const [plantLifespanDays, setPlantLifespanDays] = useState('');
  const [isSubmittingPlant, setIsSubmittingPlant] = useState(false);
  const [isScanningPlant, setIsScanningPlant] = useState(false);
  const [finishTarget, setFinishTarget] = useState<{ id: string; name: string; category: string } | null>(null);
  const [finishReason, setFinishReason] = useState('');
  const [finishNote, setFinishNote] = useState('');

  const handleAiIdentifyPlant = async (source: 'camera' | 'gallery') => {
    if (isScanningPlant) return;
    setIsScanningPlant(true);
    try {
      const identified = await scanPlantPhotoWithAi(source);
      if (!identified) return;
      if (identified.commonName) {
        setPlantName(identified.commonName);
      }
      if (identified.species) {
        setPlantVariety(identified.species);
      }
      if (identified.commonName) {
        showAppToast(`Identified: ${identified.commonName}`, 'success');
      } else {
        notifyAlert('Could not identify this plant automatically. Please enter the name manually.', 'AI Scan');
      }
    } catch (err: any) {
      if (err?.message === 'CAMERA_PERMISSION_DENIED') {
        notifyAlert('Please allow camera permission to scan a plant.', 'Permission Needed');
      } else if (err?.message === 'GALLERY_PERMISSION_DENIED') {
        notifyAlert('Please allow gallery permission to pick a plant photo.', 'Permission Needed');
      } else {
        notifyAlert('Could not scan this photo right now. Please enter details manually.', 'Scan Failed');
      }
    } finally {
      setIsScanningPlant(false);
    }
  };

  // Schedule Form State
  const [schedulePlantId, setSchedulePlantId] = useState('');
  const [scheduleCareType, setScheduleCareType] = useState<PlantCareType>('WATERING');
  const [scheduleTitle, setScheduleTitle] = useState('');
  const [scheduleIntervalDays, setScheduleIntervalDays] = useState('3');
  const [scheduleStartDate, setScheduleStartDate] = useState(getLocalTodayIso);
  const [schedulePlantQuery, setSchedulePlantQuery] = useState('');
  const [isSubmittingSchedule, setIsSubmittingSchedule] = useState(false);

  // Filtered lists
  const filteredGardens = useMemo(() => {
    if (gardenFilter === 'ALL') return gardens;
    return gardens.filter((g) => g.gardenType === gardenFilter);
  }, [gardens, gardenFilter]);

  const isTreePlant = (plant: any): boolean => {
    const text = `${plant?.name ?? ''} ${plant?.species ?? ''} ${plant?.notes ?? ''}`.toLowerCase();
    return /\b(tree|mango|neem|banyan|peepal|guava|jamun|amla|ashoka|gulmohar|jackfruit|teak|shisham|palm|coconut|amaltas|bael|chikoo)\b/.test(text);
  };

  const singlePlantsCount = useMemo(
    () => allPlants.filter((p) => !isTreePlant(p)).length,
    [allPlants]
  );
  const treePlantsCount = useMemo(
    () => allPlants.filter((p) => isTreePlant(p)).length,
    [allPlants]
  );

  const filteredPlants = useMemo(() => {
    const byCategory =
      activeMainTab === 'TREE'
        ? allPlants.filter((p) => isTreePlant(p))
        : allPlants.filter((p) => !isTreePlant(p));
    if (plantFilter === 'ALL') return byCategory;
    if (plantFilter === 'IN_GARDEN') return byCategory.filter((p) => Boolean(p.gardenId));
    if (plantFilter === 'STANDALONE') return byCategory.filter((p) => !p.gardenId);
    return byCategory;
  }, [allPlants, plantFilter, activeMainTab]);

  // Tasks due today or overdue
  const todayDueTasks = useMemo(() => {
    const today = new Date();
    today.setHours(23, 59, 59, 999);
    return careTasks.filter((t) => new Date(t.nextDueDate) <= today);
  }, [careTasks]);

  const notifyAlert = (msg: string, dialogTitle = 'Notice') => {
    if (Platform.OS === 'web') showAppToast(msg, 'info');
    else Alert.alert(dialogTitle, msg);
  };

  const scopePlantingNames = useMemo(() => {
    const names = new Set<string>();
    plantingRecords.forEach((r) => names.add(r.name));
    allPlants.forEach((p) => names.add(p.name));
    return Array.from(names);
  }, [plantingRecords, allPlants]);

  const plantingDropdownOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: { id: string; name: string; subtitle?: string }[] = [];
    plantingRecords.forEach((r) => {
      if (!seen.has(r.name)) {
        seen.add(r.name);
        list.push({ id: r.id, name: r.name, subtitle: r.subcategory });
      }
    });
    allPlants.forEach((p) => {
      if (!seen.has(p.name)) {
        seen.add(p.name);
        list.push({ id: p.id, name: p.name, subtitle: p.species || 'Plant' });
      }
    });
    return list;
  }, [plantingRecords, allPlants]);

  // Unified active tasks list (API careTasks + local planting tasks)
  const combinedActiveTasks = useMemo(() => {
    const apiItems = careTasks
      .filter((t) => t.isReminderActive !== false)
      .map((t) => ({
        id: t.id,
        isApi: true,
        plantingName: t.plant?.name || 'My Planting',
        title: t.title || `${CARE_TYPE_CONFIG[t.careType]?.label || 'Care'} Routine`,
        careType: t.careType,
        dueDateIso: String(t.nextDueDate || '').slice(0, 10) || getLocalTodayIso(),
        isConsultantPrescribed: Boolean(
          (t as any).prescribedByAdvisorId || (t as any).advisorId || (t as any).isDoctorPrescribed
        ),
      }));
    const localItems = localPlantingTasks
      .filter((t) => !t.completed)
      .map((t) => ({
        id: t.id,
        isApi: false,
        plantingName: t.plantingName,
        title: t.title,
        careType: t.careType,
        dueDateIso: t.dueDateIso,
      }));
    return [...localItems, ...apiItems].sort((a, b) => a.dueDateIso.localeCompare(b.dueDateIso));
  }, [careTasks, localPlantingTasks]);

  const scopedActiveTasks = useMemo(
    () =>
      recordScope === 'ALL'
        ? combinedActiveTasks
        : combinedActiveTasks.filter((t) => t.plantingName === recordScope),
    [combinedActiveTasks, recordScope]
  );

  // Sync OS/Web reminder notifications for every pending planting task
  useEffect(() => {
    if (combinedActiveTasks.length === 0) return;
    syncCareTaskReminders(
      combinedActiveTasks.map((t) => ({
        taskId: t.id,
        title: t.title,
        plantingName: t.plantingName,
        dateIso: t.dueDateIso,
        timeHHmm: '07:30',
        isConsultantPrescribed: Boolean((t as any).isConsultantPrescribed),
      }))
    ).catch(() => {});
  }, [combinedActiveTasks]);

  const scopedActivityLogs = useMemo(
    () =>
      recordScope === 'ALL'
        ? activityLogs
        : activityLogs.filter((l) => l.plantingName === recordScope),
    [activityLogs, recordScope]
  );

  const scopedTaskHistory = useMemo(
    () =>
      recordScope === 'ALL'
        ? taskHistory
        : taskHistory.filter((t) => t.planting === recordScope),
    [taskHistory, recordScope]
  );

  const totalExpense = useMemo(
    () => scopedActivityLogs.filter((l) => l.type === 'EXPENSE').reduce((s, l) => s + l.amount, 0),
    [scopedActivityLogs]
  );
  const totalIncome = useMemo(
    () => scopedActivityLogs.filter((l) => l.type === 'INCOME').reduce((s, l) => s + l.amount, 0),
    [scopedActivityLogs]
  );
  const netBalance = totalIncome - totalExpense;

  const handleSaveActivityLog = () => {
    if (!actTitle.trim()) {
      notifyAlert('Please enter a short description.', 'Required');
      return;
    }
    const trimmedDate = actDate.trim() || getLocalTodayIso();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)) {
      notifyAlert('Please enter a valid date in YYYY-MM-DD format.', 'Invalid Date');
      return;
    }
    const todayIso = getLocalTodayIso();
    // Planting logs (including old completed tasks) are strictly restricted to Today or past dates
    if (trimmedDate > todayIso) {
      notifyAlert(
        'Planting logs can only be added for today or earlier dates.',
        'Future Dates Not Allowed'
      );
      return;
    }
    const parsedDate = new Date(`${trimmedDate}T12:00:00`);
    if (Number.isNaN(parsedDate.getTime())) {
      notifyAlert('Please enter a valid calendar date.', 'Invalid Date');
      return;
    }
    const formattedDate = parsedDate.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const shortDate = parsedDate.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
    });
    const plantLabel = actPlantName.trim() || allPlants[0]?.name || gardens[0]?.name || 'My Planting';
    const amt = actType === 'ACTIVITY' ? 0 : Number(actAmount.replace(/[^0-9.]/g, '')) || 0;
    const entry = {
      id: `log-${Date.now()}`,
      plantingName: plantLabel,
      type: actType,
      title: actTitle.trim(),
      amount: amt,
      date: formattedDate,
    };
    setActivityLogs((prev) => [entry, ...prev]);
    if (actType === 'ACTIVITY') {
      setTaskHistory((prev) => [
        {
          id: `th-${Date.now()}`,
          planting: plantLabel,
          task: actTitle.trim(),
          date: shortDate,
          status: 'DONE',
        },
        ...prev,
      ]);
    }
    setActTitle('');
    setActAmount('');
    setActDate(getLocalTodayIso());
    setShowActivityModal(false);
    showAppToast('Saved to Planting Log', 'success');
  };

  const openFinishPlantingModal = (id: string, name: string, category: string) => {
    tap();
    setFinishTarget({ id, name, category });
    setFinishReason('');
    setFinishNote('');
  };

  const handleArchivePlanting = (id: string, name: string, category: string, reasonText?: string) => {
    tap();
    const endedDate = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    const itemExpense = activityLogs
      .filter((l) => l.plantingName === name && l.type === 'EXPENSE')
      .reduce((s, l) => s + l.amount, 0);
    const itemIncome = activityLogs
      .filter((l) => l.plantingName === name && l.type === 'INCOME')
      .reduce((s, l) => s + l.amount, 0);
    setPastPlantings((prev) => [
      {
        id: `past-${id}-${Date.now()}`,
        name,
        category,
        endedDate,
        note: reasonText || 'Marked completed and moved to history.',
        totalExpense: itemExpense,
        totalIncome: itemIncome,
      },
      ...prev,
    ]);
    showAppToast(`${name} added to Past Plantings History`, 'success');
  };

  const handleConfirmFinishPlanting = () => {
    if (!finishTarget) return;
    if (!finishReason) {
      notifyAlert('Please select a reason for finishing this plant.', 'Reason Required');
      return;
    }
    const fullReason = finishNote.trim() ? `${finishReason} — ${finishNote.trim()}` : finishReason;
    handleArchivePlanting(finishTarget.id, finishTarget.name, finishTarget.category, fullReason);
    setFinishTarget(null);
    setFinishReason('');
    setFinishNote('');
  };

  // Mandatory A4 PDF Statement (210mm x 297mm) per Rule 4
  const handleDownloadA4Statement = async () => {
    try {
      setExportingPdf(true);
      tap();
      const generatedAt = new Date().toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
      const logRows = activityLogs
        .map(
          (l) => `
          <tr>
            <td>${l.date}</td>
            <td>${l.plantingName}</td>
            <td>${l.type}</td>
            <td>${l.title}</td>
            <td style="text-align:right;font-weight:700;color:${
              l.type === 'INCOME' ? '#15803d' : l.type === 'EXPENSE' ? '#dc2626' : '#475569'
            }">${l.amount > 0 ? `${l.type === 'INCOME' ? '+' : '-'}₹${l.amount}` : '—'}</td>
          </tr>`
        )
        .join('');
      const pastRows = pastPlantings
        .map(
          (p) => `
          <tr>
            <td>${p.name}</td>
            <td>${p.category}</td>
            <td>${p.endedDate}</td>
            <td>${p.note}</td>
            <td style="text-align:right;">₹${p.totalIncome - p.totalExpense}</td>
          </tr>`
        )
        .join('');

      const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>FarmsKing Planting Statement</title>
<style>
  @page { size: A4; margin: 12mm 15mm; }
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 0; padding: 0; font-size: 12px; }
  .card { border: 1px solid #cbd5e1; border-radius: 10px; padding: 14px; margin-bottom: 12px; page-break-inside: avoid; }
  .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #16a34a; padding-bottom: 10px; margin-bottom: 12px; }
  .summary { display: flex; gap: 10px; margin-bottom: 12px; }
  .metric { flex: 1; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px; text-align: center; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; }
  th, td { border: 1px solid #e2e8f0; padding: 7px 8px; text-align: left; }
  th { background: #f0fdf4; color: #166534; }
  .footer { margin-top: 16px; font-size: 10px; color: #64748b; text-align: center; border-top: 1px solid #e2e8f0; padding-top: 8px; }
</style>
</head>
<body>
  <div class="header">
    <div>
      <h2 style="margin:0;color:#15803d;">FarmsKing Planting Statement</h2>
      <div style="font-size:11px;color:#475569;">Active Plantings: ${allPlants.length + gardens.length} • Generated: ${generatedAt}</div>
    </div>
    <div style="text-align:right;font-size:11px;"><strong>A4 Official Report</strong></div>
  </div>
  <div class="summary">
    <div class="metric"><div>Total Expense</div><strong style="font-size:16px;color:#dc2626;">₹${totalExpense}</strong></div>
    <div class="metric"><div>Optional Income</div><strong style="font-size:16px;color:#15803d;">₹${totalIncome}</strong></div>
    <div class="metric"><div>Net Balance</div><strong style="font-size:16px;color:${netBalance >= 0 ? '#15803d' : '#dc2626'};">₹${netBalance}</strong></div>
  </div>
  <div class="card">
    <h3 style="margin:0 0 8px 0;">Activity, Expense & Income Log</h3>
    <table>
      <thead><tr><th>Date</th><th>Planting</th><th>Type</th><th>Details</th><th style="text-align:right;">Amount</th></tr></thead>
      <tbody>${logRows}</tbody>
    </table>
  </div>
  <div class="card">
    <h3 style="margin:0 0 8px 0;">Past / Completed Plantings History</h3>
    <table>
      <thead><tr><th>Planting</th><th>Category</th><th>Ended</th><th>Notes</th><th style="text-align:right;">Balance</th></tr></thead>
      <tbody>${pastRows}</tbody>
    </table>
  </div>
  <div class="footer">
    FARMSKING TECHNOLOGIES PRIVATE LIMITED • C/o BALDEV SINGH, VILLAGE BOOH, Kapurthala - 144601, Punjab • CIN: U62013PB2026PTC070389
  </div>
</body>
</html>`;

      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        const win = window.open('', '_blank');
        if (win) {
          win.document.write(html);
          win.document.close();
          win.focus();
          win.print();
        } else {
          notifyAlert('Please allow pop-ups to print/download your A4 PDF statement.');
        }
      } else {
        const { uri } = await Print.printToFileAsync({ html });
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(uri, { UTI: '.pdf', mimeType: 'application/pdf' });
        } else {
          notifyAlert(`PDF saved at: ${uri}`, 'Statement Ready');
        }
      }
    } catch (err: any) {
      notifyAlert(err?.message || 'Could not generate PDF statement.', 'PDF Error');
    } finally {
      setExportingPdf(false);
    }
  };

  // Handlers
  const handleCreateGarden = async () => {
    if (!gardenName.trim()) {
      notifyAlert('Please enter a garden name.', 'Name Required');
      return;
    }
    setIsSubmittingGarden(true);
    try {
      await createGardenMutation.mutateAsync({
        name: gardenName.trim(),
        gardenType: selectedGardenType,
        location: gardenLocation.trim() || undefined,
        sunlightExposure: gardenSunlight,
        wateringSource: gardenWatering,
      });
      setShowAddGardenModal(false);
      setGardenName('');
      setGardenLocation('');
    } catch {
      notifyAlert('Failed to create garden space. Please try again.', 'Error');
    } finally {
      setIsSubmittingGarden(false);
    }
  };

  const handleCreatePlant = async () => {
    if (!plantName.trim()) {
      notifyAlert('Please enter the plant name.', 'Name Required');
      return;
    }
    setIsSubmittingPlant(true);
    try {
      const expiryIso = computePlantExpiryIso(plantLifespanDays);
      const payload = {
        name: plantName.trim(),
        species: plantVariety.trim() || undefined,
        locationType: plantLocationType.trim() || undefined,
        potSizeInches: potSize ? parseFloat(potSize) : undefined,
        potType: selectedPotType,
        gardenId: targetGardenId || undefined,
        healthNotes: attachLifeTagToNotes(undefined, expiryIso),
      };

      if (targetGardenId) {
        await addPlantToGardenMutation.mutateAsync({
          gardenId: targetGardenId,
          payload,
        });
      } else {
        await addStandalonePlantMutation.mutateAsync(payload);
      }

      setShowAddPlantModal(false);
      setPlantName('');
      setPlantVariety('');
      setTargetGardenId('');
      setPlantLifespanDays('');
    } catch {
      notifyAlert('Failed to register plant. Please try again.', 'Error');
    } finally {
      setIsSubmittingPlant(false);
    }
  };

  const handleUploadWeeklyPhoto = async (rec: PlantingDetailItem) => {
    const existing = rec.weeklyPhotos ?? [];
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    const uploadedThisWeek = existing.filter((ph) => Date.now() - ph.timestampMs < sevenDaysMs);
    if (uploadedThisWeek.length >= weeklyPhotoLimit) {
      notifyAlert(
        `Weekly limit reached (${uploadedThisWeek.length}/${weeklyPhotoLimit}). You can upload the next photo for this Planting after 7 days.`,
        'Weekly Photo Limit',
      );
      return;
    }
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        notifyAlert('Please allow gallery permission to upload a weekly photo.', 'Permission Needed');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.78,
        aspect: [1, 1],
      });
      if (res.canceled || !res.assets?.[0]?.uri) return;
      const newPhoto = {
        id: `wp-${Date.now()}`,
        uri: res.assets[0].uri,
        uploadedAt: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
        timestampMs: Date.now(),
      };
      setPlantingRecords((prev) =>
        prev.map((item) =>
          item.id === rec.id
            ? { ...item, weeklyPhotos: [newPhoto, ...(item.weeklyPhotos ?? [])] }
            : item,
        ),
      );
      setSelectedPlantingDetail((prev) =>
        prev && prev.id === rec.id
          ? { ...prev, weeklyPhotos: [newPhoto, ...(prev.weeklyPhotos ?? [])] }
          : prev,
      );
      showAppToast(`Weekly photo uploaded (${uploadedThisWeek.length + 1}/${weeklyPhotoLimit})`, 'success');
    } catch {
      notifyAlert('Could not open photo gallery right now.', 'Gallery Error');
    }
  };

  const handleCreateSchedule = async () => {
    if (!schedulePlantId) {
      notifyAlert('Please select a planting for this care schedule.', 'Planting Required');
      return;
    }
    const trimmedStart = scheduleStartDate.trim() || getLocalTodayIso();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedStart)) {
      notifyAlert('Please enter a valid date in YYYY-MM-DD format.', 'Invalid Date');
      return;
    }
    const todayIso = getLocalTodayIso();
    // Prevent scheduling tasks on past dates once those dates have passed
    if (trimmedStart < todayIso) {
      notifyAlert(
        'Tasks can only be scheduled for today or future dates.',
        'Past Dates Not Allowed'
      );
      return;
    }
    const days = parseInt(scheduleIntervalDays, 10);
    if (isNaN(days) || days < 1) {
      notifyAlert('Please enter a valid interval in days (minimum 1).', 'Invalid Interval');
      return;
    }
    setIsSubmittingSchedule(true);
    try {
      const nextDue = new Date(`${trimmedStart}T07:30:00`);
      if (trimmedStart === todayIso && days > 1) {
        // Keep today's explicit start date when user leaves today, or schedule from chosen start date
      }
      const taskLabel = scheduleTitle.trim() || `${CARE_TYPE_CONFIG[scheduleCareType].label} Routine`;
      const matchedRecord = plantingRecords.find((r) => r.id === schedulePlantId);

      // Schedule local/web notification reminder
      scheduleCareTaskReminder({
        taskId: `plant-sched-${Date.now()}`,
        title: taskLabel,
        plantingName: matchedRecord?.name || 'My Planting',
        dateIso: trimmedStart,
        timeHHmm: '07:30',
      }).catch(() => {});

      if (!schedulePlantId.startsWith('pr-')) {
        await addCareScheduleMutation.mutateAsync({
          plantId: schedulePlantId,
          careType: scheduleCareType,
          title: taskLabel,
          intervalDays: days,
          nextDueDate: nextDue.toISOString(),
        });
      }
      setLocalPlantingTasks((prev) => [
        {
          id: `pt-${Date.now()}`,
          plantingName: matchedRecord?.name || allPlants.find((p) => p.id === schedulePlantId)?.name || 'My Planting',
          title: taskLabel,
          careType: scheduleCareType,
          dueDateIso: trimmedStart,
          completed: false,
        },
        ...prev,
      ]);
      setShowScheduleModal(false);
      setSchedulePlantId('');
      setScheduleTitle('');
      setScheduleStartDate(getLocalTodayIso());
      showAppToast(`Schedule added (every ${days} day${days > 1 ? 's' : ''})`, 'success');
    } catch {
      notifyAlert('Failed to create care reminder schedule.', 'Error');
    } finally {
      setIsSubmittingSchedule(false);
    }
  };

  const handleCompleteTask = async (
    taskId: string,
    plantNameTitle: string,
    taskTitleText = 'Care task completed',
    isApiTask = true
  ) => {
    tap();
    try {
      if (isApiTask) {
        await completeCareTaskMutation.mutateAsync(taskId);
      } else {
        setLocalPlantingTasks((prev) =>
          prev.map((t) => (t.id === taskId ? { ...t, completed: true } : t))
        );
      }
      const now = new Date();
      setTaskHistory((prev) => [
        {
          id: `th-${Date.now()}`,
          planting: plantNameTitle || 'My Planting',
          task: taskTitleText,
          date: now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }),
          status: 'DONE',
        },
        ...prev,
      ]);
      setActivityLogs((prev) => [
        {
          id: `log-${Date.now()}`,
          plantingName: plantNameTitle || 'My Planting',
          type: 'ACTIVITY',
          title: taskTitleText,
          amount: 0,
          date: now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
        },
        ...prev,
      ]);
      showAppToast('Task marked Done & added to Planting Log', 'success');
    } catch {
      notifyAlert('Could not update task. Please verify your connection.', 'Network Error');
    }
  };

  return (
    <View style={[styles.screenContainer, { backgroundColor: pageBg }]}>
      <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.desktopContainer}>
          {/* CLEAN LIGHT HEADER: Leaf Icon + Planting Title + "+ Add Planting" Pill */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              paddingVertical: 10,
              paddingHorizontal: 4,
              marginBottom: 8,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
              <View
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  backgroundColor: '#dcfce7',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="leaf" size={20} color="#15803d" />
              </View>
              <Text style={{ fontSize: 21, fontFamily: FONT.extraBold, color: titleColor }} numberOfLines={1}>
                Planting
              </Text>
            </View>

            <TouchableOpacity
              activeOpacity={0.88}
              onPress={() => {
                tap();
                setShowPlantingModal(true);
              }}
              style={[
                {
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  backgroundColor: '#15803d',
                  paddingHorizontal: 14,
                  paddingVertical: 9,
                  borderRadius: RADIUS.pill,
                  flexShrink: 0,
                },
                premiumShadow('#15803d', 'sm'),
              ]}
            >
              <Ionicons name="add" size={17} color="#ffffff" />
              <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#ffffff' }}>
                Add Planting
              </Text>
            </TouchableOpacity>
          </View>

          {/* 3-TAB CATEGORY SWITCHER: Plant | Tree | Garden (single shadowed row) */}
          <View
            style={[
              {
                flexDirection: 'row',
                gap: 4,
                backgroundColor: cardBg,
                padding: 4,
                borderRadius: 14,
                marginBottom: 12,
                borderWidth: 1,
                borderColor: cardBorder,
              },
              premiumShadow('#0f172a', 'sm'),
            ]}
          >
            {(
              [
                { key: 'SINGLE_PLANT', label: 'Plant', count: singlePlantsCount, icon: 'leaf-outline' },
                { key: 'TREE', label: 'Tree', count: treePlantsCount, icon: 'leaf' },
                { key: 'GARDEN', label: 'Garden', count: gardens.length, icon: 'grid-outline' },
              ] as const
            ).map((tab) => {
              const active = activeMainTab === tab.key;
              return (
                <TouchableOpacity
                  key={tab.key}
                  activeOpacity={0.85}
                  onPress={() => {
                    tap();
                    setActiveMainTab(tab.key);
                  }}
                  style={{
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 5,
                    paddingVertical: 9,
                    paddingHorizontal: 6,
                    borderRadius: 11,
                    backgroundColor: active ? '#15803d' : 'transparent',
                  }}
                >
                  <Ionicons
                    name={tab.icon}
                    size={15}
                    color={active ? '#ffffff' : isDark ? '#cbd5e1' : '#334155'}
                  />
                  <Text
                    style={{
                      fontSize: 12.5,
                      fontFamily: FONT.bold,
                      color: active ? '#ffffff' : titleColor,
                    }}
                    numberOfLines={1}
                  >
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* PLANTING CARDS LIST (Photo + Name + Subcategory Pill + Planted Date + Details →) */}
          <View style={{ gap: 9, marginBottom: 12 }}>
            {plantingRecords
              .filter((r) => r.category === activeMainTab)
              .map((rec) => {
                const thumbSource = rec.iconUri
                  ? { uri: rec.iconUri }
                  : PLANT_THUMBS[rec.category] || PLANT_THUMBS.SINGLE_PLANT;
                return (
                  <View
                    key={rec.id}
                    style={[
                      {
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 11,
                        backgroundColor: cardBg,
                        borderRadius: 14,
                        borderWidth: 1,
                        borderColor: cardBorder,
                        padding: 9,
                      },
                      premiumShadow('#0f172a', 'xs'),
                    ]}
                  >
                    <Image
                      source={thumbSource}
                      style={{ width: 54, height: 54, borderRadius: 11, backgroundColor: '#f1f5f9' }}
                    />
                    <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                      <Text style={{ fontSize: 14.5, fontFamily: FONT.extraBold, color: titleColor }} numberOfLines={1}>
                        {rec.name}
                      </Text>
                      <View style={{ alignSelf: 'flex-start', backgroundColor: isDark ? 'rgba(22,163,74,0.22)' : '#dcfce7', paddingHorizontal: 8, paddingVertical: 1.5, borderRadius: 999 }}>
                        <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: isDark ? '#86efac' : '#15803d' }} numberOfLines={1}>
                          {rec.subcategory}
                        </Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <Ionicons name="calendar-outline" size={11.5} color={mutedColor} />
                        <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: mutedColor }} numberOfLines={1}>
                          Planted: {rec.date}
                        </Text>
                      </View>
                    </View>
                    <TouchableOpacity
                      activeOpacity={0.85}
                      onPress={() => {
                        tap();
                        setSelectedPlantingDetail(rec);
                      }}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                        backgroundColor: '#dcfce7',
                        paddingHorizontal: 11,
                        paddingVertical: 7,
                        borderRadius: RADIUS.pill,
                        flexShrink: 0,
                      }}
                    >
                      <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#15803d' }}>
                        Details
                      </Text>
                      <Ionicons name="arrow-forward-circle-outline" size={14} color="#15803d" />
                    </TouchableOpacity>
                  </View>
                );
              })}
          </View>

          {/* RECORD SCOPE SWITCHER: Combined (All Plantings) vs Individual Planting Record */}
          <View style={{ marginBottom: 10, gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: titleColor }}>
                Record View
              </Text>
              <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#16a34a' }}>
                {recordScope === 'ALL' ? 'All Plantings (Combined)' : `${recordScope} Record`}
              </Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => {
                  tap();
                  setRecordScope('ALL');
                }}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  borderRadius: RADIUS.pill,
                  backgroundColor: recordScope === 'ALL' ? '#15803d' : cardBg,
                  borderWidth: 1,
                  borderColor: recordScope === 'ALL' ? '#15803d' : cardBorder,
                }}
              >
                <Text
                  style={{
                    fontSize: 11.5,
                    fontFamily: FONT.bold,
                    color: recordScope === 'ALL' ? '#ffffff' : titleColor,
                  }}
                >
                  All Combined
                </Text>
              </TouchableOpacity>
              {scopePlantingNames.map((pName) => {
                const active = recordScope === pName;
                return (
                  <TouchableOpacity
                    key={pName}
                    activeOpacity={0.85}
                    onPress={() => {
                      tap();
                      setRecordScope(pName);
                    }}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 6,
                      borderRadius: RADIUS.pill,
                      backgroundColor: active ? '#15803d' : cardBg,
                      borderWidth: 1,
                      borderColor: active ? '#15803d' : cardBorder,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontFamily: FONT.bold,
                        color: active ? '#ffffff' : titleColor,
                      }}
                    >
                      {pName}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          {/* GREEN-TINTED 3-COLUMN FINANCE SUMMARY: Expenses | Income | Balance */}
          <View
            style={[
              {
                backgroundColor: financeBg,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: financeBorder,
                paddingVertical: 11,
                paddingHorizontal: 8,
                marginBottom: 10,
              },
              premiumShadow('#0f172a', 'xs'),
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
                <Ionicons name="wallet-outline" size={18} color="#16a34a" />
                <Text style={{ fontSize: 15, fontFamily: FONT.extraBold, color: titleColor }}>
                  ₹{totalExpense}
                </Text>
                <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: mutedColor }}>
                  Expenses
                </Text>
              </View>
              <View style={{ width: 1, height: 38, backgroundColor: financeBorder }} />
              <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
                <Ionicons name="trending-up-outline" size={18} color="#16a34a" />
                <Text style={{ fontSize: 15, fontFamily: FONT.extraBold, color: titleColor }}>
                  ₹{totalIncome}
                </Text>
                <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: mutedColor }}>
                  Income
                </Text>
              </View>
              <View style={{ width: 1, height: 38, backgroundColor: financeBorder }} />
              <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
                <Ionicons name="scale-outline" size={18} color="#16a34a" />
                <Text
                  style={{
                    fontSize: 15,
                    fontFamily: FONT.extraBold,
                    color: netBalance >= 0 ? '#16a34a' : '#dc2626',
                  }}
                >
                  {netBalance >= 0 ? `₹${netBalance}` : `-₹${Math.abs(netBalance)}`}
                </Text>
                <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: mutedColor }}>
                  Balance
                </Text>
              </View>
            </View>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => {
                tap();
                setActPlantName(
                  recordScope !== 'ALL'
                    ? recordScope
                    : plantingRecords[0]?.name || allPlants[0]?.name || 'My Planting'
                );
                setShowActivityModal(true);
              }}
              style={{
                marginTop: 8,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 5,
                backgroundColor: '#15803d',
                paddingVertical: 7,
                borderRadius: 10,
              }}
            >
              <Ionicons name="add-circle-outline" size={15} color="#ffffff" />
              <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#ffffff' }}>
                + Add Expense / Income
              </Text>
            </TouchableOpacity>
          </View>

          {/* PLANTING TASKS SECTION (Individual or Combined View) */}
          <View
            style={[
              {
                backgroundColor: cardBg,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: cardBorder,
                padding: 14,
                marginBottom: 14,
                gap: 8,
              },
              premiumShadow('#0f172a', 'sm'),
            ]}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.sectionTitle, { color: titleColor }]}>
                  Planting Tasks ({scopedActiveTasks.length})
                </Text>
                <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: mutedColor }}>
                  {recordScope === 'ALL' ? 'Combined tasks across all plantings' : `Tasks for ${recordScope}`}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={async () => {
                    tap();
                    const firstTask = scopedActiveTasks[0];
                    if (!firstTask) {
                      showAppToast('No pending tasks to notify.', 'info');
                      return;
                    }
                    await showImmediateTaskNotification({
                      title: firstTask.title,
                      plantingName: firstTask.plantingName,
                    });
                    showAppToast(
                      `Task Reminder: ${firstTask.plantingName} — ${firstTask.title}`,
                      'info'
                    );
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    backgroundColor: '#e0f2fe',
                    paddingHorizontal: 9,
                    paddingVertical: 6,
                    borderRadius: RADIUS.pill,
                  }}
                >
                  <Ionicons name="notifications" size={13} color="#0284c7" />
                  <Text style={{ fontSize: 10.5, fontFamily: FONT.extraBold, color: '#0284c7' }}>Notify</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => {
                    tap();
                    const target =
                      recordScope !== 'ALL'
                        ? plantingRecords.find((r) => r.name === recordScope)?.id ||
                          allPlants.find((p) => p.name === recordScope)?.id
                        : plantingRecords[0]?.id || allPlants[0]?.id;
                    if (target) setSchedulePlantId(target);
                    setShowScheduleModal(true);
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    backgroundColor: '#15803d',
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: RADIUS.pill,
                  }}
                >
                  <Ionicons name="add-circle-outline" size={14} color="#ffffff" />
                  <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#ffffff' }}>Add Task</Text>
                </TouchableOpacity>
              </View>
            </View>

            {scopedActiveTasks.length === 0 ? (
              <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: mutedColor, paddingVertical: 4 }}>
                No pending tasks{recordScope === 'ALL' ? '' : ` for ${recordScope}`}. Tap Add Task to schedule one.
              </Text>
            ) : (
              scopedActiveTasks.map((t, idx) => {
                const cfg = CARE_TYPE_CONFIG[t.careType] || CARE_TYPE_CONFIG.WATERING;
                const todayIso = getLocalTodayIso();
                const dueLabel = t.dueDateIso === todayIso ? 'Today' : t.dueDateIso;
                return (
                  <View
                    key={t.id}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingVertical: 8,
                      borderBottomWidth: idx === scopedActiveTasks.length - 1 ? 0 : 1,
                      borderBottomColor: cardBorder,
                      gap: 8,
                    }}
                  >
                    <View
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 10,
                        backgroundColor: '#f0fdf4',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Ionicons name={cfg.icon} size={16} color={cfg.color} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: titleColor }} numberOfLines={1}>
                        {t.title}
                      </Text>
                      <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: mutedColor }} numberOfLines={1}>
                        {t.plantingName} • Due: {dueLabel}
                      </Text>
                    </View>
                    <TouchableOpacity
                      activeOpacity={0.85}
                      onPress={() => handleCompleteTask(t.id, t.plantingName, t.title, t.isApi)}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                        backgroundColor: '#dcfce7',
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: RADIUS.pill,
                      }}
                    >
                      <Ionicons name="checkmark-circle" size={14} color="#15803d" />
                      <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: '#15803d' }}>Done</Text>
                    </TouchableOpacity>
                  </View>
                );
              })
            )}
          </View>

          {/* DOWNLOAD A4 PDF STATEMENT ROW CARD */}
          <TouchableOpacity
            activeOpacity={0.86}
            disabled={exportingPdf}
            onPress={handleDownloadA4Statement}
            style={[
              {
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                backgroundColor: cardBg,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: cardBorder,
                paddingVertical: 11,
                paddingHorizontal: 14,
                marginBottom: 14,
              },
              premiumShadow('#0f172a', 'xs'),
            ]}
          >
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: 10,
                backgroundColor: '#fef2f2',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {exportingPdf ? (
                <ActivityIndicator size="small" color="#dc2626" />
              ) : (
                <Ionicons name="document-text" size={21} color="#dc2626" />
              )}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontSize: 13.5, fontFamily: FONT.extraBold, color: titleColor }} numberOfLines={1}>
                Download A4 PDF Statement
              </Text>
              <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: mutedColor }} numberOfLines={1}>
                Get your planting statement
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#64748b" />
          </TouchableOpacity>

          {/* TODAY'S CARE REMINDERS SECTION */}
          <View style={styles.sectionHeaderRow}>
            <View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={styles.sectionTitle}>Today's Plant Care Tasks</Text>
                <View style={styles.countBadge}>
                  <Text style={styles.countBadgeText}>{todayDueTasks.length}</Text>
                </View>
              </View>
              <Text style={styles.sectionSubtitle}>
                Timely watering, fertilizer application, and plant maintenance schedules
              </Text>
            </View>

            <TouchableOpacity
              style={styles.scheduleAddQuickBtn}
              onPress={() => {
                tap();
                setShowScheduleModal(true);
              }}
            >
              <Ionicons name="add-circle-outline" size={16} color="#065f46" />
              <Text style={styles.scheduleAddQuickText}>New Schedule</Text>
            </TouchableOpacity>
          </View>

          {todayDueTasks.length === 0 ? (
            <View style={[styles.emptyTaskCard, premiumShadow('#0f172a', 'xs')]}>
              <View style={styles.emptyTaskIcon}>
                <Ionicons name="checkmark-done-circle" size={36} color="#16a34a" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.emptyTaskTitle}>All Plants are Well Cared For Today!</Text>
                <Text style={styles.emptyTaskDesc}>
                  No pending care tasks scheduled for today. Automated reminders will notify you when watering or nutrition is due.
                </Text>
              </View>
              <TouchableOpacity
                style={styles.scheduleTaskMiniBtn}
                onPress={() => setShowScheduleModal(true)}
              >
                <Text style={styles.scheduleTaskMiniBtnText}>+ Add Routine</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.tasksGrid}>
              {todayDueTasks.map((task) => {
                const cfg = CARE_TYPE_CONFIG[task.careType] || CARE_TYPE_CONFIG.WATERING;
                return (
                  <View
                    key={task.id}
                    style={[styles.taskItemCard, premiumShadow('#0f172a', 'xs')]}
                  >
                    <View style={[styles.taskTypeBadge, { backgroundColor: cfg.bg }]}>
                      <Ionicons name={cfg.icon} size={15} color={cfg.color} />
                      <Text style={[styles.taskTypeBadgeText, { color: cfg.color }]}>
                        {cfg.label}
                      </Text>
                    </View>

                    <View style={styles.taskCardMain}>
                      <Text style={styles.taskPlantName}>
                        {task.plant?.name || 'Assigned Plant'}
                      </Text>
                      <Text style={styles.taskTitleText}>{task.title}</Text>
                      {task.instructions && (
                        <Text style={styles.taskInstructions} numberOfLines={2}>
                          {task.instructions}
                        </Text>
                      )}
                      <View style={styles.taskScheduleMeta}>
                        <Ionicons name="repeat" size={13} color="#64748b" />
                        <Text style={styles.taskIntervalText}>Every {task.intervalDays} days</Text>
                        {task.garden?.name && (
                          <>
                            <Text style={{ color: '#cbd5e1' }}>•</Text>
                            <Text style={styles.taskGardenText}>{task.garden.name}</Text>
                          </>
                        )}
                      </View>
                    </View>

                    <TouchableOpacity
                      style={styles.taskCompleteBtn}
                      onPress={() => handleCompleteTask(task.id, task.plant?.name || '')}
                      activeOpacity={0.85}
                    >
                      <Ionicons name="checkmark-circle" size={18} color="#ffffff" />
                      <Text style={styles.taskCompleteBtnText}>Mark Done</Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          )}

          {/* GARDENS & BALCONIES SECTION (shown under Garden tab) */}
          {activeMainTab === 'GARDEN' && (
          <>
          <View style={[styles.sectionHeaderRow, { marginTop: SPACING.xl }]}>
            <View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={styles.sectionTitle}>My Gardens & Balconies</Text>
                <View style={styles.countBadge}>
                  <Text style={styles.countBadgeText}>{gardens.length}</Text>
                </View>
              </View>
              <Text style={styles.sectionSubtitle}>
                Manage your terrace, balcony, and backyard green spaces
              </Text>
            </View>

            {/* Filter Pills */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterChipRow}
            >
              <TouchableOpacity
                style={[styles.filterChip, gardenFilter === 'ALL' && styles.filterChipActive]}
                onPress={() => setGardenFilter('ALL')}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    gardenFilter === 'ALL' && styles.filterChipTextActive,
                  ]}
                >
                  All Spaces
                </Text>
              </TouchableOpacity>
              {GARDEN_TYPES.map((t) => (
                <TouchableOpacity
                  key={t.value}
                  style={[styles.filterChip, gardenFilter === t.value && styles.filterChipActive]}
                  onPress={() => setGardenFilter(t.value)}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      gardenFilter === t.value && styles.filterChipTextActive,
                    ]}
                  >
                    {t.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          {isGardensLoading ? (
            <ActivityIndicator color={theme.primary} style={{ marginVertical: 30 }} />
          ) : filteredGardens.length === 0 ? (
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconCircle}>
                <Ionicons name="leaf-outline" size={32} color="#059669" />
              </View>
              <Text style={styles.emptyTitle}>No Garden Spaces Found</Text>
              <Text style={styles.emptySub}>
                You haven't set up any garden spaces yet. Create your balcony, terrace, or indoor garden now.
              </Text>
              <TouchableOpacity
                style={styles.emptyActionBtn}
                onPress={() => setShowAddGardenModal(true)}
              >
                <Ionicons name="add" size={16} color="#ffffff" />
                <Text style={styles.emptyActionBtnText}>Create Garden Space</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.gardensGrid}>
              {filteredGardens.map((garden, idx) => {
                const bg = GARDEN_BG_IMAGES[idx % GARDEN_BG_IMAGES.length];
                const plantCount = (garden.plants || []).length;
                return (
                  <TouchableOpacity
                    key={garden.id}
                    style={[styles.gardenCard, premiumShadow('#0f172a', 'md')]}
                    onPress={() => router.push(`/garden/${garden.id}` as any)}
                    activeOpacity={0.92}
                  >
                    <ImageBackground
                      source={{ uri: bg }}
                      style={styles.gardenBg}
                      imageStyle={{ borderRadius: RADIUS.lg }}
                    >
                      <LinearGradient
                        colors={['rgba(15, 23, 42, 0.25)', 'rgba(15, 23, 42, 0.92)']}
                        style={styles.gardenOverlay}
                      >
                        {/* Top Badges */}
                        <View style={styles.gardenTopRow}>
                          <View style={styles.gardenTypeTag}>
                            <Text style={styles.gardenTypeTagText}>
                              {garden.gardenType.replace('_', ' ')}
                            </Text>
                          </View>
                          <View style={styles.gardenHealthScore}>
                            <Ionicons name="shield-checkmark" size={12} color="#4ade80" />
                            <Text style={styles.gardenHealthScoreText}>
                              {garden.healthScore}% ISO Health
                            </Text>
                          </View>
                        </View>

                        {/* Bottom Information */}
                        <View style={styles.gardenBottomRow}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.gardenNameText} numberOfLines={1}>
                              {garden.name}
                            </Text>
                            <Text style={styles.gardenLocationText}>
                              <Ionicons name="location-sharp" size={13} color="#94a3b8" />{' '}
                              {garden.location || 'Home Residence'}
                            </Text>
                            <View style={styles.gardenTagRow}>
                              {garden.sunlightExposure && (
                                <View style={styles.gardenMiniTag}>
                                  <Ionicons name="sunny-outline" size={11} color="#fcd34d" />
                                  <Text style={styles.gardenMiniTagText}>
                                    {garden.sunlightExposure.replace('_', ' ')}
                                  </Text>
                                </View>
                              )}
                              {garden.wateringSource && (
                                <View style={styles.gardenMiniTag}>
                                  <Ionicons name="water-outline" size={11} color="#7dd3fc" />
                                  <Text style={styles.gardenMiniTagText}>
                                    {garden.wateringSource.replace('_', ' ')}
                                  </Text>
                                </View>
                              )}
                            </View>
                          </View>

                          <View style={styles.plantBadgeWrap}>
                            <Ionicons name="leaf" size={14} color="#059669" />
                            <Text style={styles.plantBadgeCount}>{plantCount} Plants</Text>
                          </View>
                        </View>
                      </LinearGradient>
                    </ImageBackground>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
          </>
          )}

          {/* POTTED PLANTS & BOTANICALS COLLECTION (shown under Single Plant / Tree tabs) */}
          {(activeMainTab === 'SINGLE_PLANT' || activeMainTab === 'TREE') && (
          <>
          <View style={[styles.sectionHeaderRow, { marginTop: SPACING.xxl }]}>
            <View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={styles.sectionTitle}>
                  {activeMainTab === 'TREE' ? 'My Trees' : 'My Plants'}
                </Text>
                <View style={styles.countBadge}>
                  <Text style={styles.countBadgeText}>{filteredPlants.length}</Text>
                </View>
              </View>
              <Text style={styles.sectionSubtitle}>
                Individual indoor pots, balcony planters, and garden botanicals
              </Text>
            </View>

            {/* Filter Chips */}
            <View style={styles.filterChipRow}>
              <TouchableOpacity
                style={[styles.filterChip, plantFilter === 'ALL' && styles.filterChipActive]}
                onPress={() => setPlantFilter('ALL')}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    plantFilter === 'ALL' && styles.filterChipTextActive,
                  ]}
                >
                  All Plants ({allPlants.length})
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.filterChip, plantFilter === 'IN_GARDEN' && styles.filterChipActive]}
                onPress={() => setPlantFilter('IN_GARDEN')}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    plantFilter === 'IN_GARDEN' && styles.filterChipTextActive,
                  ]}
                >
                  In Gardens
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.filterChip, plantFilter === 'STANDALONE' && styles.filterChipActive]}
                onPress={() => setPlantFilter('STANDALONE')}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    plantFilter === 'STANDALONE' && styles.filterChipTextActive,
                  ]}
                >
                  Standalone Pots
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {isPlantsLoading ? (
            <ActivityIndicator color={theme.primary} style={{ marginVertical: 30 }} />
          ) : filteredPlants.length === 0 ? (
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconCircle}>
                <Ionicons name="flower-outline" size={32} color="#059669" />
              </View>
              <Text style={styles.emptyTitle}>No Plants Found</Text>
              <Text style={styles.emptySub}>
                Add your indoor plants, balcony herbs, or potted saplings to track their watering schedules and health history.
              </Text>
              <TouchableOpacity
                style={styles.emptyActionBtn}
                onPress={() => setShowAddPlantModal(true)}
              >
                <Ionicons name="add" size={16} color="#ffffff" />
                <Text style={styles.emptyActionBtnText}>Add Your First Plant</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={{ flexDirection: 'column', gap: 8 }}>
              {filteredPlants.map((plant) => {
                const isStandalone = !plant.gardenId;
                const categoryLabel = activeMainTab === 'TREE' ? 'Tree' : 'Plant';
                const statusColor = plant.healthStatus === 'NEEDS_CARE' ? '#b45309' : '#166534';
                const statusBg = plant.healthStatus === 'NEEDS_CARE' ? '#fef3c7' : '#dcfce7';
                return (
                  <View
                    key={plant.id}
                    style={[
                      {
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 10,
                        backgroundColor: '#ffffff',
                        borderRadius: 14,
                        borderWidth: 1,
                        borderColor: '#e2e8f0',
                        paddingVertical: 10,
                        paddingHorizontal: 12,
                      },
                      premiumShadow('#0f172a', 'xs'),
                    ]}
                  >
                    <View
                      style={[
                        styles.plantIconWrap,
                        {
                          width: 42,
                          height: 42,
                          borderRadius: 11,
                          backgroundColor: activeMainTab === 'TREE' ? '#ecfdf5' : '#fff1f2',
                        },
                      ]}
                    >
                      <Ionicons
                        name={activeMainTab === 'TREE' ? 'leaf' : 'flower-outline'}
                        size={20}
                        color={activeMainTab === 'TREE' ? '#15803d' : '#e11d48'}
                      />
                    </View>

                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text style={styles.plantTitle} numberOfLines={1}>
                        {plant.name}{' '}
                        <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: '#64748b' }}>
                          ({plant.species || plant.variety || categoryLabel})
                        </Text>
                      </Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#64748b' }} numberOfLines={1}>
                          {isStandalone ? plant.locationType || 'Standalone' : plant.garden?.name || 'In Garden'}
                        </Text>
                        <View style={{ backgroundColor: statusBg, paddingHorizontal: 6, paddingVertical: 1.5, borderRadius: 999 }}>
                          <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: statusColor }}>
                            {plant.healthStatus || 'HEALTHY'}
                          </Text>
                        </View>
                        {(() => {
                          const exp = getPlantExpiryStatus(plant.healthNotes);
                          if (!exp.expiryIso) return null;
                          return (
                            <View
                              style={{
                                backgroundColor: exp.isExpired ? '#fee2e2' : '#dcfce7',
                                paddingHorizontal: 6,
                                paddingVertical: 1.5,
                                borderRadius: 999,
                              }}
                            >
                              <Text
                                style={{
                                  fontSize: 9.5,
                                  fontFamily: FONT.extraBold,
                                  color: exp.isExpired ? '#dc2626' : '#15803d',
                                }}
                              >
                                {exp.isExpired ? 'Expired' : `Life: ${exp.daysLeft}d left`}
                              </Text>
                            </View>
                          );
                        })()}
                      </View>
                    </View>

                    <TouchableOpacity
                      activeOpacity={0.85}
                      onPress={() => {
                        tap();
                        setDetailPlantItem(plant);
                      }}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                        backgroundColor: '#15803d',
                        paddingHorizontal: 11,
                        paddingVertical: 8,
                        borderRadius: RADIUS.pill,
                        flexShrink: 0,
                      }}
                    >
                      <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#ffffff' }}>
                        Details
                      </Text>
                      <Ionicons name="chevron-forward" size={13} color="#ffffff" />
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          )}
          </>
          )}

          {/* ACTIVITY, EXPENSE & INCOME LOG */}
          <View
            style={[
              {
                backgroundColor: '#ffffff',
                borderRadius: 16,
                borderWidth: 1,
                borderColor: '#e2e8f0',
                padding: 14,
                marginTop: SPACING.xl,
                gap: 8,
              },
              premiumShadow('#0f172a', 'sm'),
            ]}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={styles.sectionTitle}>Activity & Expense Log</Text>
              <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#16a34a' }}>
                {scopedActivityLogs.length} Entries
              </Text>
            </View>
            {scopedActivityLogs.length === 0 ? (
              <Text style={{ fontSize: 12, color: '#64748b' }}>No log entries for this selection yet.</Text>
            ) : (
              scopedActivityLogs.map((log, i) => (
                <View
                  key={log.id}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingVertical: 8,
                    borderBottomWidth: i === scopedActivityLogs.length - 1 ? 0 : 1,
                    borderBottomColor: '#f1f5f9',
                    gap: 8,
                  }}
                >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#0f172a' }} numberOfLines={1}>
                    {log.title}
                  </Text>
                  <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#64748b' }}>
                    {log.plantingName} • {log.date}
                  </Text>
                </View>
                <Text
                  style={{
                    fontSize: 12.5,
                    fontFamily: FONT.extraBold,
                    color:
                      log.type === 'INCOME'
                        ? '#15803d'
                        : log.type === 'EXPENSE'
                          ? '#dc2626'
                          : '#475569',
                  }}
                >
                  {log.amount > 0 ? `${log.type === 'INCOME' ? '+' : '-'}₹${log.amount}` : 'Activity'}
                </Text>
              </View>
            )))}
          </View>

          {/* TASK HISTORY LOG (Done / Skipped / Auto-Skipped) */}
          <View
            style={[
              {
                backgroundColor: '#ffffff',
                borderRadius: 16,
                borderWidth: 1,
                borderColor: '#e2e8f0',
                padding: 14,
                marginTop: SPACING.md,
                gap: 8,
              },
              premiumShadow('#0f172a', 'sm'),
            ]}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={styles.sectionTitle}>Task History Log</Text>
              <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#64748b' }}>
                {scopedTaskHistory.length} Records
              </Text>
            </View>
            {scopedTaskHistory.length === 0 ? (
              <Text style={{ fontSize: 12, color: '#64748b' }}>No task history for this selection yet.</Text>
            ) : (
              scopedTaskHistory.map((th, i) => (
                <View
                  key={th.id}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingVertical: 7,
                    borderBottomWidth: i === scopedTaskHistory.length - 1 ? 0 : 1,
                    borderBottomColor: '#f1f5f9',
                    gap: 8,
                  }}
                >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: '#0f172a' }} numberOfLines={1}>
                    {th.task}
                  </Text>
                  <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: '#64748b' }}>
                    {th.planting} • {th.date}
                  </Text>
                </View>
                <Text
                  style={{
                    fontSize: 10,
                    fontFamily: FONT.extraBold,
                    color:
                      th.status === 'DONE'
                        ? '#15803d'
                        : th.status === 'AUTO_SKIPPED'
                          ? '#dc2626'
                          : '#64748b',
                  }}
                >
                  {th.status === 'DONE' ? 'Done ✓' : th.status === 'AUTO_SKIPPED' ? 'Auto-Skip' : 'Skipped'}
                </Text>
              </View>
            )))}
          </View>

          {/* PAST / COMPLETED PLANTINGS HISTORY */}
          <View
            style={[
              {
                backgroundColor: '#f8fafc',
                borderRadius: 16,
                borderWidth: 1,
                borderColor: '#cbd5e1',
                padding: 14,
                marginTop: SPACING.md,
                gap: 8,
              },
            ]}
          >
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setShowPastHistory((v) => !v)}
              style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="archive-outline" size={18} color="#475569" />
                <Text style={[styles.sectionTitle, { color: '#334155' }]}>
                  Past Plantings ({pastPlantings.length})
                </Text>
              </View>
              <Ionicons
                name={showPastHistory ? 'chevron-up' : 'chevron-down'}
                size={18}
                color="#475569"
              />
            </TouchableOpacity>
            {showPastHistory &&
              pastPlantings.map((p) => (
                <View
                  key={p.id}
                  style={{
                    backgroundColor: '#ffffff',
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: '#e2e8f0',
                    padding: 10,
                    gap: 2,
                  }}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: '#0f172a' }}>
                      {p.name} ({p.category})
                    </Text>
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#64748b' }}>
                      {p.endedDate}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: '#64748b' }}>
                    {p.note}
                  </Text>
                  <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#475569', marginTop: 2 }}>
                    Expense: ₹{p.totalExpense} • Income: ₹{p.totalIncome} • Net: ₹{p.totalIncome - p.totalExpense}
                  </Text>
                </View>
              ))}
          </View>

          {/* VIP CHATBOT DOCK */}
          {isVip && (
            <GardenAIChatbot adminWhatsapp={(settings as any)?.adminMobile || ''} />
          )}
        </View>
      </ScrollView>

      {/* ================= MODAL: FULL PER-PLANTING DETAILS, LOGS & TASKS ================= */}
      <Modal visible={Boolean(selectedPlantingDetail)} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalContainer, { maxHeight: '88%' }]}>
            {selectedPlantingDetail ? (() => {
              const pLogs = activityLogs.filter((l) => l.plantingName === selectedPlantingDetail.name);
              const pTasks = taskHistory.filter((t) => t.planting === selectedPlantingDetail.name);
              const pActiveTasks = combinedActiveTasks.filter(
                (t) => t.plantingName === selectedPlantingDetail.name
              );
              const pExp = pLogs.filter((l) => l.type === 'EXPENSE').reduce((s, l) => s + l.amount, 0);
              const pInc = pLogs.filter((l) => l.type === 'INCOME').reduce((s, l) => s + l.amount, 0);
              const pNet = pInc - pExp;
              return (
                <>
                  <View style={styles.modalHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.modalTitle}>
                        {selectedPlantingDetail.name} ({selectedPlantingDetail.subcategory})
                      </Text>
                      <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: '#64748b' }}>
                        {selectedPlantingDetail.date} • {selectedPlantingDetail.nursery}
                      </Text>
                    </View>
                    <TouchableOpacity onPress={() => setSelectedPlantingDetail(null)}>
                      <Ionicons name="close-circle" size={26} color="#64748b" />
                    </TouchableOpacity>
                  </View>

                  <ScrollView contentContainerStyle={{ padding: 14, gap: 10 }} showsVerticalScrollIndicator={false}>
                    {/* Expense / Income / Net Balance */}
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <View style={{ flex: 1, backgroundColor: '#fef2f2', borderRadius: 10, padding: 8, alignItems: 'center' }}>
                        <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#991b1b' }}>Expense</Text>
                        <Text style={{ fontSize: 14, fontFamily: FONT.extraBold, color: '#dc2626' }}>₹{pExp}</Text>
                      </View>
                      <View style={{ flex: 1, backgroundColor: '#f0fdf4', borderRadius: 10, padding: 8, alignItems: 'center' }}>
                        <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#166534' }}>Income</Text>
                        <Text style={{ fontSize: 14, fontFamily: FONT.extraBold, color: '#15803d' }}>₹{pInc}</Text>
                      </View>
                      <View style={{ flex: 1, backgroundColor: '#f8fafc', borderRadius: 10, padding: 8, alignItems: 'center', borderWidth: 1, borderColor: '#e2e8f0' }}>
                        <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#475569' }}>Balance</Text>
                        <Text style={{ fontSize: 14, fontFamily: FONT.extraBold, color: pNet >= 0 ? '#15803d' : '#dc2626' }}>
                          {pNet >= 0 ? `₹${pNet}` : `-₹${Math.abs(pNet)}`}
                        </Text>
                      </View>
                    </View>

                    {/* Full Profile Box */}
                    <View style={{ backgroundColor: '#f8fafc', borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0', padding: 10, gap: 4 }}>
                      <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#0f172a' }}>
                        Type: {selectedPlantingDetail.plantingType || selectedPlantingDetail.category}
                      </Text>
                      <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: '#334155' }}>
                        Price: ₹{selectedPlantingDetail.price} • Fertilizer: {selectedPlantingDetail.fertilizer}
                      </Text>
                      <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: '#334155' }}>
                        Planting Method: {selectedPlantingDetail.method}
                      </Text>
                      <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: '#334155' }}>
                        Care Notes: {selectedPlantingDetail.notes}
                      </Text>
                    </View>

                    {/* That Planting's Activity / Expense / Income Log */}
                    <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: '#0f172a' }}>
                      Activity & Expense Log ({pLogs.length})
                    </Text>
                    {pLogs.length === 0 ? (
                      <Text style={{ fontSize: 12, color: '#64748b' }}>No entries yet.</Text>
                    ) : (
                      pLogs.map((l) => (
                        <View
                          key={l.id}
                          style={{
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            paddingVertical: 6,
                            borderBottomWidth: 1,
                            borderBottomColor: '#f1f5f9',
                          }}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#0f172a' }}>{l.title}</Text>
                            <Text style={{ fontSize: 10.5, color: '#64748b' }}>{l.date}</Text>
                          </View>
                          <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: l.type === 'INCOME' ? '#15803d' : l.type === 'EXPENSE' ? '#dc2626' : '#475569' }}>
                            {l.amount > 0 ? `${l.type === 'INCOME' ? '+' : '-'}₹${l.amount}` : 'Note'}
                          </Text>
                        </View>
                      ))
                    )}

                    {/* That Planting's Active Tasks */}
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                      <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: '#0f172a' }}>
                        Upcoming Tasks ({pActiveTasks.length})
                      </Text>
                      <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={() => {
                          setSchedulePlantId(selectedPlantingDetail.id);
                          setSelectedPlantingDetail(null);
                          setShowScheduleModal(true);
                        }}
                        style={{
                          backgroundColor: '#dcfce7',
                          paddingHorizontal: 10,
                          paddingVertical: 4,
                          borderRadius: RADIUS.pill,
                        }}
                      >
                        <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#15803d' }}>+ Add Task</Text>
                      </TouchableOpacity>
                    </View>
                    {pActiveTasks.length === 0 ? (
                      <Text style={{ fontSize: 12, color: '#64748b' }}>No pending tasks for this planting.</Text>
                    ) : (
                      pActiveTasks.map((t) => (
                        <View
                          key={t.id}
                          style={{
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            paddingVertical: 6,
                            borderBottomWidth: 1,
                            borderBottomColor: '#f1f5f9',
                            gap: 8,
                          }}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#0f172a' }}>{t.title}</Text>
                            <Text style={{ fontSize: 10.5, color: '#64748b' }}>Due: {t.dueDateIso}</Text>
                          </View>
                          <TouchableOpacity
                            onPress={() => handleCompleteTask(t.id, t.plantingName, t.title, t.isApi)}
                            style={{
                              backgroundColor: '#dcfce7',
                              paddingHorizontal: 9,
                              paddingVertical: 4,
                              borderRadius: RADIUS.pill,
                            }}
                          >
                            <Text style={{ fontSize: 10.5, fontFamily: FONT.extraBold, color: '#15803d' }}>Done ✓</Text>
                          </TouchableOpacity>
                        </View>
                      ))
                    )}

                    {/* That Planting's Task History */}
                    <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: '#0f172a', marginTop: 4 }}>
                      Task History ({pTasks.length})
                    </Text>
                    {pTasks.length === 0 ? (
                      <Text style={{ fontSize: 12, color: '#64748b' }}>No tasks logged yet.</Text>
                    ) : (
                      pTasks.map((t) => (
                        <View
                          key={t.id}
                          style={{
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            paddingVertical: 6,
                            borderBottomWidth: 1,
                            borderBottomColor: '#f1f5f9',
                          }}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#0f172a' }}>{t.task}</Text>
                            <Text style={{ fontSize: 10.5, color: '#64748b' }}>{t.date}</Text>
                          </View>
                          <Text style={{ fontSize: 10.5, fontFamily: FONT.extraBold, color: t.status === 'DONE' ? '#15803d' : t.status === 'AUTO_SKIPPED' ? '#dc2626' : '#64748b' }}>
                            {t.status === 'DONE' ? 'Done ✓' : t.status === 'AUTO_SKIPPED' ? 'Auto-Skip' : 'Skipped'}
                          </Text>
                        </View>
                      ))
                    )}

                    {/* Weekly Photo Upload (1 Photo / Week Limit) */}
                    {(() => {
                      const weeklyList = selectedPlantingDetail.weeklyPhotos ?? [];
                      const weekCount = weeklyList.filter(
                        (ph) => Date.now() - ph.timestampMs < 7 * 24 * 60 * 60 * 1000,
                      ).length;
                      return (
                        <View style={{ gap: 6 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                            <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: '#0f172a' }}>
                              Weekly Photo ({Math.min(weekCount, 1)}/1 this week)
                            </Text>
                            <TouchableOpacity
                              activeOpacity={0.85}
                              onPress={() => handleUploadWeeklyPhoto(selectedPlantingDetail)}
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 4,
                                backgroundColor: weekCount >= 1 ? '#e2e8f0' : '#dcfce7',
                                paddingHorizontal: 10,
                                paddingVertical: 5,
                                borderRadius: RADIUS.pill,
                              }}
                            >
                              <Ionicons name="camera-outline" size={14} color={weekCount >= 1 ? '#64748b' : '#15803d'} />
                              <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: weekCount >= 1 ? '#64748b' : '#15803d' }}>
                                {weekCount >= 1 ? 'Uploaded (1/1)' : '+ Upload Photo'}
                              </Text>
                            </TouchableOpacity>
                          </View>
                          {weeklyList.length > 0 ? (
                            <View style={{ gap: 4 }}>
                              <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: '#64748b' }}>
                                Tap any photo to set it as this planting&apos;s icon
                              </Text>
                              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                                {weeklyList.map((ph) => {
                                  const isIcon = selectedPlantingDetail.iconUri === ph.uri;
                                  return (
                                    <TouchableOpacity
                                      key={ph.id}
                                      activeOpacity={0.85}
                                      onPress={() => {
                                        tap();
                                        const targetId = selectedPlantingDetail.id;
                                        setPlantingRecords((prev) =>
                                          prev.map((r) => (r.id === targetId ? { ...r, iconUri: ph.uri } : r))
                                        );
                                        setSelectedPlantingDetail((prev) =>
                                          prev ? { ...prev, iconUri: ph.uri } : prev
                                        );
                                        showAppToast('Planting icon updated!', 'success');
                                      }}
                                      style={{ alignItems: 'center', gap: 3 }}
                                    >
                                      <View
                                        style={{
                                          borderRadius: 12,
                                          borderWidth: isIcon ? 2.5 : 1,
                                          borderColor: isIcon ? '#16a34a' : '#cbd5e1',
                                          padding: 1.5,
                                        }}
                                      >
                                        <Image source={{ uri: ph.uri }} style={{ width: 64, height: 64, borderRadius: 10 }} />
                                      </View>
                                      <Text style={{ fontSize: 9.5, fontFamily: FONT.medium, color: '#64748b' }}>
                                        {ph.uploadedAt}
                                      </Text>
                                      <View
                                        style={{
                                          backgroundColor: isIcon ? '#dcfce7' : '#f1f5f9',
                                          paddingHorizontal: 7,
                                          paddingVertical: 2,
                                          borderRadius: RADIUS.pill,
                                        }}
                                      >
                                        <Text
                                          style={{
                                            fontSize: 9.5,
                                            fontFamily: FONT.bold,
                                            color: isIcon ? '#15803d' : '#475569',
                                          }}
                                        >
                                          {isIcon ? 'Icon ✓' : 'Set Icon'}
                                        </Text>
                                      </View>
                                    </TouchableOpacity>
                                  );
                                })}
                              </ScrollView>
                            </View>
                          ) : null}
                        </View>
                      );
                    })()}

                    {/* Quick Actions: Schedule, Expense/Income, Finish Planting */}
                    <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
                      <TouchableOpacity
                        onPress={() => {
                          const targetId = selectedPlantingDetail.id;
                          setSelectedPlantingDetail(null);
                          setSchedulePlantId(targetId);
                          setShowScheduleModal(true);
                        }}
                        style={{ flex: 1, backgroundColor: '#0284c7', borderRadius: 10, paddingVertical: 10, alignItems: 'center' }}
                      >
                        <Text style={{ color: '#ffffff', fontSize: 11.5, fontFamily: FONT.extraBold }}>+ Schedule</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => {
                          setActPlantName(selectedPlantingDetail.name);
                          setSelectedPlantingDetail(null);
                          setShowActivityModal(true);
                        }}
                        style={{ flex: 1, backgroundColor: '#16a34a', borderRadius: 10, paddingVertical: 10, alignItems: 'center' }}
                      >
                        <Text style={{ color: '#ffffff', fontSize: 11.5, fontFamily: FONT.extraBold }}>+ Expense/Inc</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => {
                          const target = selectedPlantingDetail;
                          setSelectedPlantingDetail(null);
                          openFinishPlantingModal(
                            target.id,
                            target.name,
                            target.subcategory
                          );
                        }}
                        style={{ flex: 1, backgroundColor: '#334155', borderRadius: 10, paddingVertical: 10, alignItems: 'center' }}
                      >
                        <Text style={{ color: '#ffffff', fontSize: 11.5, fontFamily: FONT.extraBold }}>Finish</Text>
                      </TouchableOpacity>
                    </View>
                  </ScrollView>
                </>
              );
            })() : null}
          </View>
        </View>
      </Modal>

      {/* ================= MODAL: FULL ADD NEW PLANTING ================= */}
      <Modal visible={showPlantingModal} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalContainer, { maxHeight: '88%', backgroundColor: cardBg, borderColor: cardBorder, borderWidth: 1 }]}>
            <View style={[styles.modalHeader, { borderBottomColor: cardBorder }]}>
              <Text style={[styles.modalTitle, { color: titleColor }]}>Add New Planting</Text>
              <TouchableOpacity onPress={() => setShowPlantingModal(false)}>
                <Ionicons name="close-circle" size={26} color={mutedColor} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={{ padding: 16, gap: 10 }} showsVerticalScrollIndicator={false}>
              {/* Category Dropdown */}
              <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: titleColor }}>Category *</Text>
              <TouchableOpacity
                onPress={() => setPDropdown('CATEGORY')}
                style={[styles.textInput, { backgroundColor: isDark ? '#1e293b' : '#f8fafc', borderColor: cardBorder, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}
              >
                <Text style={{ fontSize: 13.5, fontFamily: FONT.semiBold, color: titleColor }}>
                  {pCategory === 'PLANT' ? 'Plant' : pCategory === 'TREE' ? 'Tree' : pCategory === 'GARDEN' ? 'Garden' : 'Other'}
                </Text>
                <Ionicons name="chevron-down" size={18} color={mutedColor} />
              </TouchableOpacity>
              {pCategory === 'OTHER' ? (
                <TextInput
                  style={[styles.textInput, { backgroundColor: isDark ? '#1e293b' : '#f8fafc', borderColor: cardBorder, color: titleColor }]}
                  placeholder="Type custom category"
                  placeholderTextColor={mutedColor}
                  value={pCustomCategory}
                  onChangeText={setPCustomCategory}
                />
              ) : null}

              {/* Subcategory Dropdown */}
              <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: titleColor }}>Subcategory *</Text>
              <TouchableOpacity
                onPress={() => setPDropdown('SUBCATEGORY')}
                style={[styles.textInput, { backgroundColor: isDark ? '#1e293b' : '#f8fafc', borderColor: cardBorder, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}
              >
                <Text style={{ fontSize: 13.5, fontFamily: FONT.semiBold, color: titleColor }}>{pSubcategory}</Text>
                <Ionicons name="chevron-down" size={18} color={mutedColor} />
              </TouchableOpacity>
              {pSubcategory === 'Other' ? (
                <TextInput
                  style={[styles.textInput, { backgroundColor: isDark ? '#1e293b' : '#f8fafc', borderColor: cardBorder, color: titleColor }]}
                  placeholder="Type custom subcategory"
                  placeholderTextColor={mutedColor}
                  value={pCustomSubcategory}
                  onChangeText={setPCustomSubcategory}
                />
              ) : null}

              {/* Type: 2 Option Buttons for Plant, Dropdown for Tree */}
              {pCategory === 'PLANT' ? (
                <View style={{ gap: 6 }}>
                  <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: titleColor }}>Plant Type *</Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {(['Indoor', 'Outdoor'] as const).map((opt) => {
                      const active = pIndoorOutdoor === opt;
                      return (
                        <TouchableOpacity
                          key={opt}
                          onPress={() => setPIndoorOutdoor(opt)}
                          style={{
                            flex: 1,
                            paddingVertical: 10,
                            borderRadius: 10,
                            alignItems: 'center',
                            borderWidth: 1.5,
                            backgroundColor: active ? '#16a34a' : isDark ? '#1e293b' : '#f8fafc',
                            borderColor: active ? '#16a34a' : cardBorder,
                          }}
                        >
                          <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: active ? '#ffffff' : titleColor }}>
                            {opt}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              ) : null}
              {pCategory === 'TREE' ? (
                <View style={{ gap: 6 }}>
                  <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: titleColor }}>Tree Type *</Text>
                  <TouchableOpacity
                    onPress={() => setPDropdown('TREE_TYPE')}
                    style={[styles.textInput, { backgroundColor: isDark ? '#1e293b' : '#f8fafc', borderColor: cardBorder, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}
                  >
                    <Text style={{ fontSize: 13.5, fontFamily: FONT.semiBold, color: titleColor }}>{pTreeType}</Text>
                    <Ionicons name="chevron-down" size={18} color={mutedColor} />
                  </TouchableOpacity>
                </View>
              ) : null}

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  style={[styles.textInput, { flex: 1, backgroundColor: isDark ? '#1e293b' : '#f8fafc', borderColor: cardBorder, color: titleColor }]}
                  placeholder="Planting Name * (e.g. Rose, Mango)"
                  placeholderTextColor={mutedColor}
                  value={pName}
                  onChangeText={setPName}
                />
                <TextInput
                  style={[styles.textInput, { width: 110, backgroundColor: isDark ? '#1e293b' : '#f8fafc', borderColor: cardBorder, color: titleColor }]}
                  placeholder="Price (₹)"
                  placeholderTextColor={mutedColor}
                  keyboardType="numeric"
                  value={pPrice}
                  onChangeText={setPPrice}
                />
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TouchableOpacity
                  activeOpacity={0.82}
                  onPress={() => {
                    tap();
                    setShowPlantingDateCalendar(true);
                  }}
                  style={[
                    styles.textInput,
                    {
                      flex: 1,
                      backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                      borderColor: cardBorder,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 6,
                    },
                  ]}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
                    <Ionicons name="calendar-outline" size={16} color="#16a34a" />
                    <Text
                      style={{ fontSize: 13, fontFamily: FONT.semiBold, color: titleColor }}
                      numberOfLines={1}
                    >
                      {pDate || 'Select Date'}
                    </Text>
                  </View>
                  <Ionicons name="chevron-down" size={15} color={mutedColor} />
                </TouchableOpacity>
                <TextInput
                  style={[styles.textInput, { flex: 1, backgroundColor: isDark ? '#1e293b' : '#f8fafc', borderColor: cardBorder, color: titleColor }]}
                  placeholder="Fertilizer"
                  placeholderTextColor={mutedColor}
                  value={pFertilizer}
                  onChangeText={setPFertilizer}
                />
              </View>
              <TextInput
                style={[styles.textInput, { backgroundColor: isDark ? '#1e293b' : '#f8fafc', borderColor: cardBorder, color: titleColor }]}
                placeholder="How Was It Planted? (pot / soil / lawn)"
                placeholderTextColor={mutedColor}
                value={pMethod}
                onChangeText={setPMethod}
              />
              <TextInput
                style={[styles.textInput, { minHeight: 62, textAlignVertical: 'top', backgroundColor: isDark ? '#1e293b' : '#f8fafc', borderColor: cardBorder, color: titleColor }]}
                placeholder="Nursery Care Notes"
                placeholderTextColor={mutedColor}
                multiline
                value={pNotes}
                onChangeText={setPNotes}
              />
              <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: titleColor }}>Nursery Name</Text>
              <TextInput
                style={[styles.textInput, { backgroundColor: isDark ? '#1e293b' : '#f8fafc', borderColor: cardBorder, color: titleColor }]}
                placeholder="Nursery Name (Optional)"
                placeholderTextColor={mutedColor}
                value={pNursery}
                onChangeText={setPNursery}
              />

              {/* Day 1 Photo Upload (Becomes Planting Icon) */}
              <View style={{ gap: 6 }}>
                <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: titleColor }}>
                  Day 1 Photo (Sets Planting Icon)
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  {pDay1PhotoUri ? (
                    <Image
                      source={{ uri: pDay1PhotoUri }}
                      style={{
                        width: 54,
                        height: 54,
                        borderRadius: 12,
                        borderWidth: 2,
                        borderColor: '#16a34a',
                      }}
                    />
                  ) : (
                    <View
                      style={{
                        width: 54,
                        height: 54,
                        borderRadius: 12,
                        backgroundColor: isDark ? '#1e293b' : '#f1f5f9',
                        borderWidth: 1,
                        borderColor: cardBorder,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Ionicons name="image-outline" size={22} color={mutedColor} />
                    </View>
                  )}
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={async () => {
                      tap();
                      const res = await ImagePicker.launchImageLibraryAsync({
                        mediaTypes: ['images'],
                        allowsEditing: true,
                        aspect: [1, 1],
                        quality: 0.75,
                      });
                      if (!res.canceled && res.assets?.[0]?.uri) {
                        setPDay1PhotoUri(res.assets[0].uri);
                      }
                    }}
                    style={{
                      flex: 1,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      backgroundColor: isDark ? 'rgba(22,163,74,0.2)' : '#dcfce7',
                      borderWidth: 1,
                      borderColor: '#16a34a',
                      borderRadius: 11,
                      paddingVertical: 11,
                    }}
                  >
                    <Ionicons name="camera-outline" size={16} color={isDark ? '#86efac' : '#15803d'} />
                    <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: isDark ? '#86efac' : '#15803d' }}>
                      {pDay1PhotoUri ? 'Change Day 1 Photo' : 'Upload Day 1 Photo'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => {
                  if (!pName.trim()) {
                    notifyAlert('Please enter Planting Name.', 'Required');
                    return;
                  }
                  const amt = Number(pPrice.replace(/[^0-9.]/g, '')) || 0;
                  const sub = pSubcategory === 'Other' ? pCustomSubcategory.trim() || 'Other' : pSubcategory;
                  const cat =
                    pCategory === 'OTHER'
                      ? pCustomCategory.trim() || 'Other'
                      : pCategory === 'PLANT'
                        ? `Plant (${pIndoorOutdoor})`
                        : pCategory === 'TREE'
                          ? `Tree (${pTreeType})`
                          : 'Garden';
                  setPlantingRecords((prev) => [
                    {
                      id: `pr-${Date.now()}`,
                      name: pName.trim(),
                      category: pCategory === 'TREE' ? 'TREE' : pCategory === 'GARDEN' ? 'GARDEN' : 'SINGLE_PLANT',
                      subcategory: sub,
                      plantingType:
                        pCategory === 'PLANT'
                          ? pIndoorOutdoor
                          : pCategory === 'TREE'
                            ? pTreeType
                            : undefined,
                      nursery: pNursery.trim() || 'Local Nursery',
                      date: pDate.trim() || 'Today',
                      price: amt,
                      method: pMethod.trim() || 'Standard potting / planting',
                      fertilizer: pFertilizer.trim() || 'Vermicompost',
                      notes: pNotes.trim() || 'Regular watering and care.',
                      iconUri: pDay1PhotoUri || undefined,
                      weeklyPhotos: pDay1PhotoUri
                        ? [
                            {
                              id: `day1-${Date.now()}`,
                              uri: pDay1PhotoUri,
                              uploadedAt: `Day 1 • ${pDate.trim() || 'Today'}`,
                              timestampMs: Date.now(),
                            },
                          ]
                        : [],
                    },
                    ...prev,
                  ]);
                  setActivityLogs((prev) => [
                    {
                      id: `log-p-${Date.now()}`,
                      plantingName: pName.trim(),
                      type: amt > 0 ? 'EXPENSE' : 'ACTIVITY',
                      title: `Added ${cat} • ${sub}${pNursery.trim() ? ` from ${pNursery.trim()}` : ''}`,
                      amount: amt,
                      date: pDate.trim() || 'Today',
                    },
                    ...prev,
                  ]);
                  setTaskHistory((prev) => [
                    {
                      id: `th-${Date.now()}`,
                      planting: pName.trim(),
                      task: `Apply ${pFertilizer.trim() || 'Vermicompost'}`,
                      date: 'Scheduled',
                      status: 'DONE',
                    },
                    ...prev,
                  ]);
                  setPName('');
                  setPPrice('');
                  setPNursery('');
                  setPMethod('');
                  setPNotes('');
                  setPDay1PhotoUri(null);
                  setShowPlantingModal(false);
                  showAppToast('Planting saved to log', 'success');
                }}
                style={{
                  backgroundColor: '#16a34a',
                  borderRadius: 12,
                  paddingVertical: 12,
                  alignItems: 'center',
                }}
              >
                <Text style={{ color: '#ffffff', fontSize: 14, fontFamily: FONT.extraBold }}>
                  Save Planting
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Reusable Dropdown Picker for Add New Planting */}
      <SimpleCalendarModal
        visible={showPlantingDateCalendar}
        selectedIso={pDateIso}
        maxIso={getLocalTodayIso()}
        title="Select Planting Date"
        onClose={() => setShowPlantingDateCalendar(false)}
        onSelect={(iso, formatted) => {
          setPDateIso(iso);
          setPDate(formatted);
        }}
      />
      <Modal visible={Boolean(pDropdown)} animationType="fade" transparent>
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setPDropdown(null)}
          style={styles.modalBackdrop}
        >
          <View style={[styles.modalContainer, { maxWidth: 360, maxHeight: '62%', backgroundColor: cardBg, borderColor: cardBorder, borderWidth: 1 }]}>
            <View style={[styles.modalHeader, { borderBottomColor: cardBorder }]}>
              <Text style={[styles.modalTitle, { color: titleColor }]}>
                {pDropdown === 'CATEGORY'
                  ? 'Select Category'
                  : pDropdown === 'SUBCATEGORY'
                    ? 'Select Subcategory'
                    : 'Select Tree Type'}
              </Text>
              <TouchableOpacity onPress={() => setPDropdown(null)}>
                <Ionicons name="close-circle" size={24} color={mutedColor} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={{ padding: 8 }}>
              {(pDropdown === 'CATEGORY'
                ? [
                    { value: 'PLANT', label: 'Plant' },
                    { value: 'TREE', label: 'Tree' },
                    { value: 'GARDEN', label: 'Garden' },
                    { value: 'OTHER', label: 'Other' },
                  ]
                : pDropdown === 'SUBCATEGORY'
                  ? PLANTING_SUBCATS[pCategory].map((s) => ({ value: s, label: s }))
                  : TREE_TYPES.map((t) => ({ value: t, label: t }))
              ).map((opt) => {
                const selected =
                  (pDropdown === 'CATEGORY' && pCategory === opt.value) ||
                  (pDropdown === 'SUBCATEGORY' && pSubcategory === opt.value) ||
                  (pDropdown === 'TREE_TYPE' && pTreeType === opt.value);
                return (
                  <TouchableOpacity
                    key={opt.value}
                    onPress={() => {
                      if (pDropdown === 'CATEGORY') {
                        const nc = opt.value as 'PLANT' | 'TREE' | 'GARDEN' | 'OTHER';
                        setPCategory(nc);
                        setPSubcategory(PLANTING_SUBCATS[nc][0] ?? 'Other');
                        setPCustomSubcategory('');
                      } else if (pDropdown === 'SUBCATEGORY') {
                        setPSubcategory(opt.value);
                      } else if (pDropdown === 'TREE_TYPE') {
                        setPTreeType(opt.value);
                      }
                      setPDropdown(null);
                    }}
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      paddingVertical: 11,
                      paddingHorizontal: 10,
                      borderBottomWidth: 1,
                      borderBottomColor: cardBorder,
                      backgroundColor: selected ? (isDark ? 'rgba(22,163,74,0.18)' : '#f0fdf4') : 'transparent',
                      borderRadius: 8,
                    }}
                  >
                    <Text style={{ fontSize: 14, fontFamily: selected ? FONT.extraBold : FONT.medium, color: selected ? '#16a34a' : titleColor }}>
                      {opt.label}
                    </Text>
                    {selected ? <Ionicons name="checkmark-circle" size={18} color="#16a34a" /> : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* ================= MODAL: LOG EXPENSE / INCOME / ACTIVITY ================= */}
      <Modal visible={showActivityModal} animationType="fade" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Log Planting Entry</Text>
              <TouchableOpacity onPress={() => setShowActivityModal(false)}>
                <Ionicons name="close-circle" size={26} color="#64748b" />
              </TouchableOpacity>
            </View>
            <View style={{ padding: 16, gap: 10 }}>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {(['EXPENSE', 'INCOME', 'ACTIVITY'] as const).map((t) => {
                  const active = actType === t;
                  return (
                    <TouchableOpacity
                      key={t}
                      onPress={() => setActType(t)}
                      style={{
                        flex: 1,
                        paddingVertical: 8,
                        borderRadius: 10,
                        alignItems: 'center',
                        backgroundColor: active
                          ? t === 'INCOME'
                            ? '#15803d'
                            : t === 'EXPENSE'
                              ? '#dc2626'
                              : '#0f172a'
                          : '#f1f5f9',
                      }}
                    >
                      <Text style={{ fontSize: 11.5, fontFamily: FONT.extraBold, color: active ? '#ffffff' : '#334155' }}>
                        {t}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <PlantingAutocompleteInput
                value={actPlantName}
                options={plantingDropdownOptions}
                placeholder="Select or type planting name..."
                onChangeText={setActPlantName}
                onSelectOption={(opt) => setActPlantName(opt.name)}
              />
              <TextInput
                style={styles.textInput}
                placeholder={
                  actType === 'ACTIVITY'
                    ? 'Old or completed task (e.g. Pruned Rose, Applied Neem Oil)'
                    : 'Description (e.g. Organic compost, Lemon sale)'
                }
                placeholderTextColor="#94a3b8"
                value={actTitle}
                onChangeText={setActTitle}
              />
              <View style={{ gap: 4 }}>
                <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#475569' }}>
                  Log Date * (Today or Past Date Only)
                </Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor="#94a3b8"
                  value={actDate}
                  onChangeText={setActDate}
                />
              </View>
              {actType !== 'ACTIVITY' ? (
                <TextInput
                  style={styles.textInput}
                  placeholder="Amount (₹)"
                  placeholderTextColor="#94a3b8"
                  keyboardType="numeric"
                  value={actAmount}
                  onChangeText={setActAmount}
                />
              ) : null}

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={handleSaveActivityLog}
                style={{
                  backgroundColor: '#16a34a',
                  borderRadius: 12,
                  paddingVertical: 12,
                  alignItems: 'center',
                  marginTop: 4,
                }}
              >
                <Text style={{ color: '#ffffff', fontSize: 14, fontFamily: FONT.extraBold }}>
                  Save Entry
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ================= MODAL 1: ADD GARDEN MODAL ================= */}
      <Modal visible={showAddGardenModal} animationType="fade" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Create Garden Space</Text>
                <Text style={styles.modalSubtitle}>
                  Register a balcony, terrace, or home gardening zone
                </Text>
              </View>
              <TouchableOpacity onPress={() => setShowAddGardenModal(false)}>
                <Ionicons name="close-circle" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.modalBody} showsVerticalScrollIndicator={false}>
              {/* Garden Name */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Garden Name *</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="e.g. Master Balcony Garden"
                  value={gardenName}
                  onChangeText={setGardenName}
                  placeholderTextColor="#94a3b8"
                />
              </View>

              {/* Garden Type Picker */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Space Type</Text>
                <View style={styles.choiceGrid}>
                  {GARDEN_TYPES.map((t) => (
                    <TouchableOpacity
                      key={t.value}
                      style={[
                        styles.choicePill,
                        selectedGardenType === t.value && styles.choicePillActive,
                      ]}
                      onPress={() => setSelectedGardenType(t.value)}
                    >
                      <Ionicons
                        name={t.icon}
                        size={14}
                        color={selectedGardenType === t.value ? '#ffffff' : '#475569'}
                      />
                      <Text
                        style={[
                          styles.choicePillText,
                          selectedGardenType === t.value && styles.choicePillTextActive,
                        ]}
                      >
                        {t.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Location */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Physical Location / Floor (Optional)</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="e.g. 2nd Floor South Balcony"
                  value={gardenLocation}
                  onChangeText={setGardenLocation}
                  placeholderTextColor="#94a3b8"
                />
              </View>

              {/* Sunlight Exposure */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Sunlight Exposure</Text>
                <View style={styles.choiceGrid}>
                  {SUNLIGHT_OPTIONS.map((opt) => (
                    <TouchableOpacity
                      key={opt.value}
                      style={[
                        styles.choicePill,
                        gardenSunlight === opt.value && styles.choicePillActive,
                      ]}
                      onPress={() => setGardenSunlight(opt.value)}
                    >
                      <Text
                        style={[
                          styles.choicePillText,
                          gardenSunlight === opt.value && styles.choicePillTextActive,
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Watering Source */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Primary Watering Source</Text>
                <View style={styles.choiceGrid}>
                  {WATERING_OPTIONS.map((opt) => (
                    <TouchableOpacity
                      key={opt.value}
                      style={[
                        styles.choicePill,
                        gardenWatering === opt.value && styles.choicePillActive,
                      ]}
                      onPress={() => setGardenWatering(opt.value)}
                    >
                      <Text
                        style={[
                          styles.choicePillText,
                          gardenWatering === opt.value && styles.choicePillTextActive,
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <TouchableOpacity
                style={[styles.modalSubmitBtn, isSubmittingGarden && { opacity: 0.7 }]}
                onPress={handleCreateGarden}
                disabled={isSubmittingGarden}
              >
                {isSubmittingGarden ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <>
                    <Ionicons name="checkmark-circle" size={18} color="#ffffff" />
                    <Text style={styles.modalSubmitBtnText}>Create Garden Space</Text>
                  </>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ================= PLANT DETAILS MODAL ================= */}
      <Modal
        visible={Boolean(detailPlantItem)}
        animationType="slide"
        transparent
        onRequestClose={() => setDetailPlantItem(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.modalTitle} numberOfLines={1}>
                  {detailPlantItem?.name || 'Planting Details'}
                </Text>
                <Text style={styles.modalSubtitle}>
                  {activeMainTab === 'TREE' ? 'Tree' : 'Plant'} •{' '}
                  {detailPlantItem?.species || detailPlantItem?.variety || 'General'}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setDetailPlantItem(null)}>
                <Ionicons name="close" size={22} color="#334155" />
              </TouchableOpacity>
            </View>

            {detailPlantItem ? (
              <View style={{ gap: 10, paddingVertical: 8 }}>
                <View style={styles.plantDetailsBox}>
                  <View style={styles.plantDetailRow}>
                    <Ionicons name="location-outline" size={15} color="#475569" />
                    <Text style={styles.plantDetailText}>
                      Space:{' '}
                      {detailPlantItem.gardenId
                        ? detailPlantItem.garden?.name || 'In Garden'
                        : `Standalone • ${detailPlantItem.locationType || 'Indoors'}`}
                    </Text>
                  </View>
                  <View style={styles.plantDetailRow}>
                    <Ionicons name="cube-outline" size={15} color="#475569" />
                    <Text style={styles.plantDetailText}>
                      Pot:{' '}
                      {detailPlantItem.potSizeInches ? `${detailPlantItem.potSizeInches}" ` : ''}
                      {detailPlantItem.potType || 'Standard Planter'}
                    </Text>
                  </View>
                  <View style={styles.plantDetailRow}>
                    <Ionicons name="heart-outline" size={15} color="#475569" />
                    <Text style={styles.plantDetailText}>
                      Status: {detailPlantItem.healthStatus || 'HEALTHY'}
                    </Text>
                  </View>
                  {detailPlantItem.plantedDate ? (
                    <View style={styles.plantDetailRow}>
                      <Ionicons name="calendar-outline" size={15} color="#475569" />
                      <Text style={styles.plantDetailText}>
                        Planted: {String(detailPlantItem.plantedDate).slice(0, 10)}
                      </Text>
                    </View>
                  ) : null}
                  {detailPlantItem.healthNotes ? (
                    <View style={styles.plantDetailRow}>
                      <Ionicons name="document-text-outline" size={15} color="#475569" />
                      <Text style={styles.plantDetailText}>
                        Notes: {detailPlantItem.healthNotes}
                      </Text>
                    </View>
                  ) : null}
                </View>

                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <TouchableOpacity
                    style={[styles.plantActionBtn, { flex: 1, minHeight: 42 }]}
                    onPress={() => {
                      const pid = detailPlantItem.id;
                      setDetailPlantItem(null);
                      setSchedulePlantId(pid);
                      setShowScheduleModal(true);
                    }}
                  >
                    <Ionicons name="alarm-outline" size={15} color="#065f46" />
                    <Text style={styles.plantActionBtnText}>Add Reminder</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.plantActionBtn,
                      {
                        flex: 1,
                        minHeight: 42,
                        backgroundColor: '#f1f5f9',
                        borderColor: '#cbd5e1',
                      },
                    ]}
                    onPress={() => {
                      const target = detailPlantItem;
                      setDetailPlantItem(null);
                      openFinishPlantingModal(
                        target.id,
                        target.name,
                        activeMainTab === 'TREE' ? 'Tree' : 'Plant'
                      );
                    }}
                  >
                    <Ionicons name="archive-outline" size={15} color="#475569" />
                    <Text style={[styles.plantActionBtnText, { color: '#475569' }]}>
                      Finish Planting
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* ================= MODAL: FINISH PLANTING REASON ================= */}
      <Modal visible={Boolean(finishTarget)} animationType="fade" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalContainer, { backgroundColor: cardBg, borderColor: cardBorder, borderWidth: 1 }]}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.modalTitle, { color: titleColor }]}>Finish Planting</Text>
                <Text style={[styles.modalSubtitle, { color: mutedColor }]} numberOfLines={1}>
                  Why are you finishing "{finishTarget?.name}"?
                </Text>
              </View>
              <TouchableOpacity onPress={() => setFinishTarget(null)}>
                <Ionicons name="close-circle" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.modalBody} showsVerticalScrollIndicator={false}>
              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: titleColor }]}>Select Reason *</Text>
                <View style={styles.choiceGrid}>
                  {[
                    'Harvest / Cycle Completed',
                    'Sold or Gifted',
                    'Dried Up / Dehydrated',
                    'Disease or Pest Damage',
                    'Extreme Weather',
                    'Replaced with New Plant',
                    'Other Reason',
                  ].map((reason) => {
                    const active = finishReason === reason;
                    return (
                      <TouchableOpacity
                        key={reason}
                        style={[
                          styles.choicePill,
                          active && styles.choicePillActive,
                        ]}
                        onPress={() => setFinishReason(reason)}
                      >
                        <Text style={[styles.choicePillText, active && styles.choicePillTextActive]}>
                          {reason}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: titleColor }]}>Additional Note (Optional)</Text>
                <TextInput
                  style={[styles.textInput, { color: titleColor, borderColor: cardBorder }]}
                  placeholder="e.g. Harvested 2 kg tomatoes or moved to bigger pot"
                  placeholderTextColor="#94a3b8"
                  value={finishNote}
                  onChangeText={setFinishNote}
                  multiline
                />
              </View>

              <TouchableOpacity
                style={[styles.modalSubmitBtn, { backgroundColor: '#16a34a', marginTop: 6 }]}
                onPress={handleConfirmFinishPlanting}
              >
                <Text style={styles.modalSubmitBtnText}>Confirm & Finish Planting</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ================= MODAL 2: ADD PLANT MODAL ================= */}
      <Modal visible={showAddPlantModal} animationType="fade" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Add Potted Plant</Text>
                <Text style={styles.modalSubtitle}>
                  Register a new plant in a garden or standalone planter
                </Text>
              </View>
              <TouchableOpacity onPress={() => setShowAddPlantModal(false)}>
                <Ionicons name="close-circle" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.modalBody} showsVerticalScrollIndicator={false}>
              {/* AI Photo Identification Card */}
              <View
                style={{
                  backgroundColor: '#f0fdf4',
                  borderWidth: 1,
                  borderColor: '#bbf7d0',
                  borderRadius: 12,
                  padding: 12,
                  gap: 8,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Ionicons name="sparkles" size={18} color="#16a34a" />
                  <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: '#0f172a', flex: 1 }}>
                    Identify Plant with AI Photo Scan
                  </Text>
                  {isScanningPlant ? <ActivityIndicator size="small" color="#16a34a" /> : null}
                </View>
                <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: '#475569' }}>
                  Scan or upload a photo to auto-fill Plant Name and Botanical Name.
                </Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    disabled={isScanningPlant}
                    onPress={() => handleAiIdentifyPlant('camera')}
                    style={{
                      flex: 1,
                      minHeight: 44,
                      borderRadius: 10,
                      backgroundColor: '#16a34a',
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                    }}
                  >
                    <Ionicons name="camera" size={16} color="#ffffff" />
                    <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: '#ffffff' }}>
                      {isScanningPlant ? 'Scanning...' : 'Scan Camera'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    disabled={isScanningPlant}
                    onPress={() => handleAiIdentifyPlant('gallery')}
                    style={{
                      flex: 1,
                      minHeight: 44,
                      borderRadius: 10,
                      backgroundColor: '#ffffff',
                      borderWidth: 1,
                      borderColor: '#16a34a',
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                    }}
                  >
                    <Ionicons name="images" size={16} color="#16a34a" />
                    <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: '#16a34a' }}>
                      Upload Photo
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Plant Name */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Plant Name *</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="e.g. Sansevieria Snake Plant / Cherry Tomato"
                  value={plantName}
                  onChangeText={setPlantName}
                  placeholderTextColor="#94a3b8"
                />
              </View>

              {/* Variety / Species */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Variety or Botanical Name (Optional)</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="e.g. Laurentii / Organic Hybrid"
                  value={plantVariety}
                  onChangeText={setPlantVariety}
                  placeholderTextColor="#94a3b8"
                />
              </View>

              {/* Assign to Garden or Standalone */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Space Assignment</Text>
                <View style={styles.choiceGrid}>
                  <TouchableOpacity
                    style={[
                      styles.choicePill,
                      targetGardenId === '' && styles.choicePillActive,
                    ]}
                    onPress={() => setTargetGardenId('')}
                  >
                    <Ionicons
                      name="cube-outline"
                      size={14}
                      color={targetGardenId === '' ? '#ffffff' : '#475569'}
                    />
                    <Text
                      style={[
                        styles.choicePillText,
                        targetGardenId === '' && styles.choicePillTextActive,
                      ]}
                    >
                      Standalone Pot (No Garden)
                    </Text>
                  </TouchableOpacity>
                  {gardens.map((g) => (
                    <TouchableOpacity
                      key={g.id}
                      style={[
                        styles.choicePill,
                        targetGardenId === g.id && styles.choicePillActive,
                      ]}
                      onPress={() => setTargetGardenId(g.id)}
                    >
                      <Ionicons
                        name="leaf-outline"
                        size={14}
                        color={targetGardenId === g.id ? '#ffffff' : '#475569'}
                      />
                      <Text
                        style={[
                          styles.choicePillText,
                          targetGardenId === g.id && styles.choicePillTextActive,
                        ]}
                      >
                        {g.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Location Tag */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Placement / Location Tag</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="e.g. Living Room Window Sill / Balcony Railing"
                  value={plantLocationType}
                  onChangeText={setPlantLocationType}
                  placeholderTextColor="#94a3b8"
                />
              </View>

              {/* Pot Size & Type */}
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={[styles.inputGroup, { flex: 1 }]}>
                  <Text style={styles.inputLabel}>Pot Size (Inches)</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="10"
                    value={potSize}
                    onChangeText={setPotSize}
                    keyboardType="numeric"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
                <View style={[styles.inputGroup, { flex: 2 }]}>
                  <Text style={styles.inputLabel}>Pot Material</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    {POT_TYPES.map((pt) => (
                      <TouchableOpacity
                        key={pt}
                        style={[
                          styles.choicePill,
                          selectedPotType === pt && styles.choicePillActive,
                          { marginRight: 6 },
                        ]}
                        onPress={() => setSelectedPotType(pt)}
                      >
                        <Text
                          style={[
                            styles.choicePillText,
                            selectedPotType === pt && styles.choicePillTextActive,
                          ]}
                        >
                          {pt}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Expected Plant Life (Days, Optional)</Text>
                <View style={styles.choiceGrid}>
                  {PLANT_LIFESPAN_PRESETS.map((preset) => {
                    const active = plantLifespanDays === preset.days;
                    return (
                      <TouchableOpacity
                        key={preset.days}
                        style={[styles.choicePill, active && styles.choicePillActive]}
                        onPress={() => setPlantLifespanDays(active ? '' : preset.days)}
                      >
                        <Text style={[styles.choicePillText, active && styles.choicePillTextActive]}>
                          {preset.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <TextInput
                  style={[styles.textInput, { marginTop: 6 }]}
                  placeholder="Or enter days (e.g. 120) — marks Expired after that date"
                  keyboardType="numeric"
                  value={plantLifespanDays}
                  onChangeText={setPlantLifespanDays}
                  placeholderTextColor="#94a3b8"
                />
              </View>

              <TouchableOpacity
                style={[styles.modalSubmitBtn, isSubmittingPlant && { opacity: 0.7 }]}
                onPress={handleCreatePlant}
                disabled={isSubmittingPlant}
              >
                {isSubmittingPlant ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <>
                    <Ionicons name="checkmark-circle" size={18} color="#ffffff" />
                    <Text style={styles.modalSubmitBtnText}>Register Plant</Text>
                  </>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ================= MODAL 3: SCHEDULE CARE REMINDER MODAL ================= */}
      <Modal visible={showScheduleModal} animationType="fade" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Set Care Reminder Schedule</Text>
                <Text style={styles.modalSubtitle}>
                  Create automated watering, fertilizing, or repotting cycles
                </Text>
              </View>
              <TouchableOpacity onPress={() => setShowScheduleModal(false)}>
                <Ionicons name="close-circle" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.modalBody} showsVerticalScrollIndicator={false}>
              {/* Select Plant (Searchable Dropdown + Live Typing) */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Target Planting *</Text>
                {plantingDropdownOptions.length === 0 ? (
                  <Text style={{ fontSize: 13, color: '#94a3b8', fontStyle: 'italic' }}>
                    Please add a planting first before setting a care schedule.
                  </Text>
                ) : (
                  <PlantingAutocompleteInput
                    value={
                      schedulePlantQuery ||
                      plantingDropdownOptions.find((o) => o.id === schedulePlantId)?.name ||
                      ''
                    }
                    options={plantingDropdownOptions}
                    placeholder="Select or type planting name..."
                    onChangeText={(txt) => {
                      setSchedulePlantQuery(txt);
                      const exact = plantingDropdownOptions.find(
                        (o) => o.name.toLowerCase() === txt.trim().toLowerCase()
                      );
                      if (exact) setSchedulePlantId(exact.id);
                    }}
                    onSelectOption={(opt) => {
                      setSchedulePlantQuery(opt.name);
                      setSchedulePlantId(opt.id);
                    }}
                  />
                )}
              </View>

              {/* Care Type Selection */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Care Action Type</Text>
                <View style={styles.choiceGrid}>
                  {(Object.keys(CARE_TYPE_CONFIG) as PlantCareType[]).map((ct) => {
                    const cfg = CARE_TYPE_CONFIG[ct];
                    return (
                      <TouchableOpacity
                        key={ct}
                        style={[
                          styles.choicePill,
                          scheduleCareType === ct && styles.choicePillActive,
                        ]}
                        onPress={() => setScheduleCareType(ct)}
                      >
                        <Ionicons
                          name={cfg.icon}
                          size={14}
                          color={scheduleCareType === ct ? '#ffffff' : cfg.color}
                        />
                        <Text
                          style={[
                            styles.choicePillText,
                            scheduleCareType === ct && styles.choicePillTextActive,
                          ]}
                        >
                          {cfg.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Custom Title / Instructions */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Task Note or Instructions</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="e.g. Deep soak with seaweed bio-liquid fertilizer"
                  value={scheduleTitle}
                  onChangeText={setScheduleTitle}
                  placeholderTextColor="#94a3b8"
                />
              </View>

              {/* Start / Due Date (Today or Future Only) */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Start Date * (Today or Future Only)</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="YYYY-MM-DD"
                  value={scheduleStartDate}
                  onChangeText={setScheduleStartDate}
                  placeholderTextColor="#94a3b8"
                />
              </View>

              {/* Repeat Interval Days */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Repeat Frequency (Days)</Text>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  {['1', '2', '3', '7', '14', '30'].map((d) => (
                    <TouchableOpacity
                      key={d}
                      style={[
                        styles.choicePill,
                        scheduleIntervalDays === d && styles.choicePillActive,
                      ]}
                      onPress={() => setScheduleIntervalDays(d)}
                    >
                      <Text
                        style={[
                          styles.choicePillText,
                          scheduleIntervalDays === d && styles.choicePillTextActive,
                        ]}
                      >
                        {d === '1' ? 'Daily' : `Every ${d}d`}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <TouchableOpacity
                style={[
                  styles.modalSubmitBtn,
                  (!schedulePlantId || isSubmittingSchedule) && { opacity: 0.7 },
                ]}
                onPress={handleCreateSchedule}
                disabled={!schedulePlantId || isSubmittingSchedule}
              >
                {isSubmittingSchedule ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <>
                    <Ionicons name="alarm" size={18} color="#ffffff" />
                    <Text style={styles.modalSubmitBtnText}>Save Schedule</Text>
                  </>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screenContainer: {
    flex: 1,
    backgroundColor: '#090e17', // Deep obsidian executive background
  },
  scrollContent: {
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.sm,
  },
  desktopContainer: {
    maxWidth: 1360,
    width: '100%',
    marginHorizontal: 'auto',
  },

  // Top Executive Header
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
    padding: 14,
    backgroundColor: '#0f172a',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: '#1e293b',
    marginBottom: 10,
  },
  headerInfo: {
    flex: 1,
    minWidth: 220,
  },
  isoBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    backgroundColor: '#064e3b',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    marginBottom: 5,
  },
  isoBadgeText: {
    fontSize: 9.5,
    fontFamily: FONT.extraBold,
    color: '#6ee7b7',
    letterSpacing: 0.4,
  },
  mainTitle: {
    fontSize: 26,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
    letterSpacing: -0.5,
  },
  mainSubtitle: {
    fontSize: 13.5,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    marginTop: 4,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  headerBtnPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#059669',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: RADIUS.pill,
  },
  headerBtnPrimaryText: {
    fontSize: 13,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  headerBtnSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#d1fae5',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: RADIUS.pill,
  },
  headerBtnSecondaryText: {
    fontSize: 13,
    fontFamily: FONT.bold,
    color: '#065f46',
  },
  headerBtnOutline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: RADIUS.pill,
  },
  headerBtnOutlineText: {
    fontSize: 13,
    fontFamily: FONT.bold,
    color: '#0f172a',
  },

  // Executive Metric Strip
  telemetryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  metricCard: {
    flex: 1,
    minWidth: '47%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: 12,
    padding: 10,
  },
  metricIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  metricValue: {
    fontSize: 17,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
  metricLabel: {
    fontSize: 13,
    fontFamily: FONT.bold,
    color: '#e2e8f0',
    marginTop: 2,
  },
  metricHint: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#64748b',
    marginTop: 2,
  },
  urgentBadge: {
    backgroundColor: '#ef4444',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  urgentBadgeText: {
    fontSize: 9.5,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  planPill: {
    backgroundColor: '#581c87',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  planPillText: {
    fontSize: 10,
    fontFamily: FONT.bold,
    color: '#d8b4fe',
  },

  // Services Strip
  servicesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  serviceCard: {
    flex: 1,
    minWidth: 240,
    maxWidth: '100%',
    borderRadius: 14,
    overflow: 'hidden',
  },
  serviceCardDoctor: {
    borderWidth: 1.2,
    borderColor: '#fecdd3',
  },
  serviceCardAccounts: {
    borderWidth: 1.2,
    borderColor: '#bbf7d0',
  },
  serviceCardAdvisor: {
    borderWidth: 1.2,
    borderColor: '#bae6fd',
  },
  serviceGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
  },
  serviceIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#fecdd3',
  },
  serviceTitle: {
    fontSize: 14.5,
    fontFamily: FONT.extraBold,
    color: '#9f1239',
  },
  serviceDescription: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: '#be123c',
    marginTop: 2,
    lineHeight: 16,
  },
  serviceActionBtn: {
    backgroundColor: '#e11d48',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
  },
  serviceActionBtnText: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },

  // Section Headers
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: SPACING.md,
  },
  sectionTitle: {
    fontSize: 18,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
  sectionSubtitle: {
    fontSize: 12.5,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    marginTop: 2,
  },
  countBadge: {
    backgroundColor: '#1e293b',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: '#334155',
  },
  countBadgeText: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
    color: '#38bdf8',
  },
  scheduleAddQuickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#d1fae5',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
  scheduleAddQuickText: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#065f46',
  },

  // Today Tasks
  emptyTaskCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: RADIUS.lg,
    padding: 18,
    marginBottom: SPACING.lg,
  },
  emptyTaskIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#052e16',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTaskTitle: {
    fontSize: 15,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  emptyTaskDesc: {
    fontSize: 12,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    marginTop: 2,
    lineHeight: 17,
  },
  scheduleTaskMiniBtn: {
    backgroundColor: '#059669',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
  },
  scheduleTaskMiniBtnText: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  tasksGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    marginBottom: SPACING.lg,
  },
  taskItemCard: {
    flex: 1,
    minWidth: 260,
    maxWidth: '100%',
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: RADIUS.lg,
    padding: 16,
  },
  taskTypeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    marginBottom: 10,
  },
  taskTypeBadgeText: {
    fontSize: 11,
    fontFamily: FONT.bold,
  },
  taskCardMain: {
    marginBottom: 12,
  },
  taskPlantName: {
    fontSize: 16,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
  taskTitleText: {
    fontSize: 13,
    fontFamily: FONT.bold,
    color: '#cbd5e1',
    marginTop: 2,
  },
  taskInstructions: {
    fontSize: 12,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    marginTop: 4,
    lineHeight: 16,
  },
  taskScheduleMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
  },
  taskIntervalText: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: '#94a3b8',
  },
  taskGardenText: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: '#38bdf8',
  },
  taskCompleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#059669',
    paddingVertical: 10,
    borderRadius: RADIUS.md,
  },
  taskCompleteBtnText: {
    fontSize: 13,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },

  // Filters
  filterChipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: '#334155',
  },
  filterChipActive: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  filterChipText: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#94a3b8',
  },
  filterChipTextActive: {
    color: '#ffffff',
  },

  // Gardens Grid
  gardensGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
  },
  gardenCard: {
    flex: 1,
    minWidth: 260,
    width: '100%',
    height: 220,
    borderRadius: RADIUS.xl,
    overflow: 'hidden',
  },
  gardenBg: {
    flex: 1,
  },
  gardenOverlay: {
    flex: 1,
    padding: 16,
    justifyContent: 'space-between',
  },
  gardenTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  gardenTypeTag: {
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  gardenTypeTagText: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  gardenHealthScore: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(5, 46, 22, 0.85)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: 'rgba(74, 222, 128, 0.3)',
  },
  gardenHealthScoreText: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#4ade80',
  },
  gardenBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    gap: 12,
  },
  gardenNameText: {
    fontSize: 19,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
  gardenLocationText: {
    fontSize: 12.5,
    fontFamily: FONT.medium,
    color: '#cbd5e1',
    marginTop: 2,
  },
  gardenTagRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 8,
  },
  gardenMiniTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  gardenMiniTagText: {
    fontSize: 10,
    fontFamily: FONT.medium,
    color: '#ffffff',
  },
  plantBadgeWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ffffff',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
  plantBadgeCount: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#0f172a',
  },

  // Plants Grid
  plantsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
  },
  plantCard: {
    flex: 1,
    minWidth: 280,
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: RADIUS.lg,
    padding: 16,
    justifyContent: 'space-between',
  },
  plantHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  plantIconWrap: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    backgroundColor: '#052e16',
    alignItems: 'center',
    justifyContent: 'center',
  },
  plantTitle: {
    fontSize: 15,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
  plantSub: {
    fontSize: 12,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    marginTop: 1,
  },
  plantStatusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  plantStatusPillText: {
    fontSize: 10,
    fontFamily: FONT.bold,
  },
  plantDetailsBox: {
    backgroundColor: '#1e293b',
    borderRadius: RADIUS.md,
    padding: 10,
    gap: 6,
    marginBottom: 12,
  },
  plantDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  plantDetailText: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: '#cbd5e1',
  },
  plantActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#d1fae5',
    paddingVertical: 8,
    borderRadius: RADIUS.md,
  },
  plantActionBtnText: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#065f46',
  },

  // Empty View
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: RADIUS.xl,
    gap: 10,
  },
  emptyIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#052e16',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 16,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
  emptySub: {
    fontSize: 13,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    textAlign: 'center',
    maxWidth: 420,
    lineHeight: 18,
  },
  emptyActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#059669',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: RADIUS.pill,
    marginTop: 8,
  },
  emptyActionBtnText: {
    fontSize: 13,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },

  // Modals
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalContainer: {
    maxWidth: 580,
    width: '100%',
    maxHeight: '90%',
    backgroundColor: '#0f172a',
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: '#334155',
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  modalTitle: {
    fontSize: 17,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
  modalSubtitle: {
    fontSize: 12,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    marginTop: 2,
  },
  modalBody: {
    padding: 18,
    gap: 16,
  },
  inputGroup: {
    gap: 6,
  },
  inputLabel: {
    fontSize: 12.5,
    fontFamily: FONT.bold,
    color: '#cbd5e1',
  },
  textInput: {
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    fontFamily: FONT.medium,
    color: '#ffffff',
  },
  choiceGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  choicePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
  },
  choicePillActive: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  choicePillText: {
    fontSize: 12,
    fontFamily: FONT.medium,
    color: '#94a3b8',
  },
  choicePillTextActive: {
    color: '#ffffff',
    fontFamily: FONT.bold,
  },
  modalSubmitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#059669',
    paddingVertical: 13,
    borderRadius: RADIUS.md,
    marginTop: 6,
  },
  modalSubmitBtnText: {
    fontSize: 14,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
});
