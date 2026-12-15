import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  Modal,
  TextInput,
  Platform,
  Image,
  ImageBackground,
  Alert,
  ActivityIndicator,
  PermissionsAndroid,
  ImageSourcePropType,
  useWindowDimensions,
  Animated,
  Easing,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from '@/src/utils/haptics';
import { useRouter } from 'expo-router';
import { scanPlantPhotoWithAi } from '@/src/utils/plantAiScan';
import {
  PLANT_LIFESPAN_PRESETS,
  attachLifeTagToNotes,
  computePlantExpiryIso,
  getPlantExpiryStatus,
} from '@/src/utils/plantLifespan';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/src/api/client';
import { getCurrentWeather } from '@/src/api/weather.api';
import { addStandalonePlant, completeCareTask, skipCareTask } from '@/src/api/gardens.api';
import { scheduleCareTaskReminder, cancelCareTaskReminder } from '@/src/utils/gardenReminders';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { useAuth } from '@/src/store/auth-context';
import { usePullToRefresh } from '@/src/hooks/usePullToRefresh';
import { Avatar } from '@/src/components/Avatar';

const FLORAL_HEADER_BG = require('@/assets/images/gardener_floral_header.jpg');
const ROSE_THUMB = require('@/assets/images/gardener_rose_thumb.jpg');
const KITCHEN_THUMB = require('@/assets/images/gardener_kitchen_thumb.jpg');
const PALM_THUMB = require('@/assets/images/gardener_palm_thumb.jpg');
const BABY_PLANT_THUMB = require('@/assets/images/gardener_baby_plant.jpg');
const SEED_GERMINATION_THUMB = require('@/assets/images/gardener_seed_germination.jpg');
const TIMELINE_ORIGINAL_BANNER = require('@/assets/images/gardener_timeline_banner.webp');
const AI_LEAF_SCANNER_VISIBLE = true;
const AI_LEAF_SCANNER_ENABLED = false;

// Admin-configurable weekly growth photo upload limit (connected to backend policy when wired).
const DEFAULT_WEEKLY_PHOTO_LIMIT = 2;

type SpaceFilter = 'ALL' | 'HOME' | 'OFFICE' | 'PARK' | 'KITCHEN';
type PlantCategory = 'SINGLE_PLANT' | 'TREE' | 'GARDEN' | 'OTHER';

interface GrowthPhotoEntry {
  id: string;
  label: string;
  dateLabel: string;
  note: string;
  uri?: string;
  localSource?: ImageSourcePropType;
  icon: string;
  tint: string;
}

interface PlantRecord {
  id: string;
  name: string;
  category: PlantCategory;
  categoryLabel: string;
  subcategory: string;
  plantingType?: string;
  variety: string;
  spaceKey: Exclude<SpaceFilter, 'ALL'>;
  spaceLabel: string;
  nurseryName: string;
  purchaseDate: string;
  shortDate: string;
  price: number;
  dayCount: number;
  expiryDateIso?: string;
  plantingMethod: string;
  nurseryNotes: string;
  weeklyPhotosUploaded: number;
  nextCareLabel: string;
  nextCareTone: 'water' | 'fertilizer';
  accentColor: string;
  icon: string;
  localThumb?: ImageSourcePropType;
  /** When unset, the card automatically uses the latest uploaded growth photo. */
  coverPhotoId?: string;
  photos: GrowthPhotoEntry[];
  /** Permanent audit log of completed, skipped, and auto-skipped care tasks for this Planting. */
  taskLog?: { id: string; task: string; date: string; status: 'DONE' | 'SKIPPED' | 'AUTO_SKIPPED' }[];
}

type TaskStatus = 'PENDING' | 'DONE' | 'SKIPPED' | 'AUTO_SKIPPED';

interface CareAlertItem {
  id: string;
  plantName: string;
  task: string;
  time: string;
  /** ISO date string (YYYY-MM-DD) used for overdue & 3-day auto-skip calculation. */
  dueDateIso?: string;
  type: 'water' | 'fertilizer' | 'care';
  completed: boolean;
  status?: TaskStatus;
  /** Optional fields populated when an Advisor prescribes a task with dose & Store coupon link. */
  assignedByAdvisor?: boolean;
  dose?: string;
  storeItemName?: string;
  couponCode?: string;
}

const tap = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};

const SPACE_OPTIONS: { key: Exclude<SpaceFilter, 'ALL'>; label: string; shortLabel: string; icon: string }[] = [
  { key: 'HOME', label: 'Home Balcony', shortLabel: 'Home Balcony', icon: 'home' },
  { key: 'KITCHEN', label: 'Kitchen Garden', shortLabel: 'Kitchen Garden', icon: 'nutrition' },
  { key: 'OFFICE', label: 'Office Palms', shortLabel: 'Office Palms', icon: 'business' },
  { key: 'PARK', label: 'Park & Lawn', shortLabel: 'Park & Lawn', icon: 'leaf' },
];

const CATEGORY_OPTIONS: { key: PlantCategory; label: string; color: string; icon: string; thumb: ImageSourcePropType }[] = [
  { key: 'SINGLE_PLANT', label: 'Single Plant', color: '#e11d48', icon: 'flower-tulip-outline', thumb: ROSE_THUMB },
  { key: 'TREE', label: 'Tree', color: '#15803d', icon: 'tree-outline', thumb: PALM_THUMB },
  { key: 'GARDEN', label: 'Garden', color: '#0284c7', icon: 'sprout-outline', thumb: KITCHEN_THUMB },
  { key: 'OTHER', label: 'Other', color: '#7c3aed', icon: 'shape-outline', thumb: BABY_PLANT_THUMB },
];

// Indian Single Plant, Tree, and Garden subcategories (each includes Other for custom user entry).
const SUBCATEGORY_MAP: Record<PlantCategory, string[]> = {
  SINGLE_PLANT: [
    'Flowering',
    'Decorative / Foliage',
    'Indoor / Air Purifying',
    'Medicinal / Herbal',
    'Succulent & Cactus',
    'Bonsai',
    'Climber / Creeper',
    'Vegetable / Kitchen Herb',
    'Fruit (Potted)',
    'Aquatic / Water Plant',
    'Sacred / Vastu',
    'Other',
  ],
  TREE: [
    'Fruit Tree',
    'Shade Tree',
    'Forest Tree',
    'Ornamental / Flowering',
    'Avenue / Roadside',
    'Timber / Wood',
    'Sacred / Religious',
    'Medicinal Tree',
    'Palm Tree',
    'Evergreen / Hedge',
    'Other',
  ],
  GARDEN: [
    'Home Garden',
    'Kitchen Garden',
    'Balcony / Terrace',
    'Open Garden',
    'School Garden',
    'Office Garden',
    'Public / Park Garden',
    'Vertical / Wall Garden',
    'Indoor Garden',
    'Landscape Space',
    'Other',
  ],
  OTHER: ['Other'],
};

const PLANT_TYPE_OPTIONS: ['Indoor', 'Outdoor'] = ['Indoor', 'Outdoor'];
const TREE_TYPE_OPTIONS: string[] = [
  'Fruit',
  'Shade',
  'Forest',
  'Ornamental',
  'Medicinal',
  'Sacred',
  'Timber',
  'Other',
];

const INITIAL_PLANTS: PlantRecord[] = [
  {
    id: 'plant-1',
    name: 'Red Rose',
    category: 'SINGLE_PLANT',
    categoryLabel: 'Single Plant',
    subcategory: 'Flowering',
    variety: 'Hybrid Tea',
    spaceKey: 'HOME',
    spaceLabel: 'Home Balcony',
    nurseryName: 'Green Leaf Nursery',
    purchaseDate: '30 Nov 2026',
    shortDate: '11/30',
    price: 180,
    dayCount: 14,
    plantingMethod: '12-inch clay pot with coco-peat & compost mix',
    nurseryNotes: 'Keep in morning sunlight for 5 hours. Water soil base, avoid wetting leaves.',
    weeklyPhotosUploaded: 2,
    nextCareLabel: 'Water 6:30 PM',
    nextCareTone: 'water',
    accentColor: '#e11d48',
    icon: 'flower-tulip',
    localThumb: ROSE_THUMB,
    photos: [
      {
        id: 'ph-1',
        label: 'Day 1',
        dateLabel: '30 Nov',
        note: 'Baby plant brought from nursery',
        localSource: BABY_PLANT_THUMB,
        icon: 'sprout',
        tint: '#16a34a',
      },
      {
        id: 'ph-2',
        label: 'Week 1',
        dateLabel: '06 Dec',
        note: 'First fresh shoots and bud appeared',
        localSource: ROSE_THUMB,
        icon: 'flower-outline',
        tint: '#e11d48',
      },
      {
        id: 'ph-3',
        label: 'Week 2',
        dateLabel: '13 Dec',
        note: 'Full vibrant bloom achieved',
        localSource: ROSE_THUMB,
        icon: 'flower-tulip',
        tint: '#be123c',
      },
    ],
  },
  {
    id: 'plant-2',
    name: 'Kitchen Garden',
    category: 'GARDEN',
    categoryLabel: 'Garden',
    subcategory: 'Kitchen Garden',
    variety: 'Mint & Cherry Tomato',
    spaceKey: 'KITCHEN',
    spaceLabel: 'Kitchen Garden',
    nurseryName: 'City Garden Center',
    purchaseDate: '20 Nov 2026',
    shortDate: '11/20',
    price: 120,
    dayCount: 32,
    plantingMethod: 'Raised balcony planter box with organic potting soil',
    nurseryNotes: 'Add vermicompost every 15 days. Pinch top mint leaves for bushier growth.',
    weeklyPhotosUploaded: 1,
    nextCareLabel: 'Vermicompost Fri',
    nextCareTone: 'fertilizer',
    accentColor: '#d97706',
    icon: 'sprout',
    localThumb: KITCHEN_THUMB,
    photos: [
      {
        id: 'ph-4',
        label: 'Day 1',
        dateLabel: '20 Nov',
        note: 'Sowed herb & tomato saplings',
        localSource: BABY_PLANT_THUMB,
        icon: 'seed-outline',
        tint: '#d97706',
      },
      {
        id: 'ph-5',
        label: 'Week 3',
        dateLabel: '10 Dec',
        note: 'Ripe tomatoes and fresh mint ready',
        localSource: KITCHEN_THUMB,
        icon: 'leaf',
        tint: '#16a34a',
      },
    ],
  },
  {
    id: 'plant-3',
    name: 'Office Palms',
    category: 'SINGLE_PLANT',
    categoryLabel: 'Single Plant',
    subcategory: 'Indoor / Air Purifying',
    variety: 'Indoor Areca Palm',
    spaceKey: 'OFFICE',
    spaceLabel: 'Office Palms',
    nurseryName: 'Nature Hub Nursery',
    purchaseDate: '22 Nov 2026',
    shortDate: '11/22',
    price: 450,
    dayCount: 23,
    plantingMethod: 'Ceramic indoor planter with drainage stones',
    nurseryNotes: 'Bright indirect light only. Mist leaves twice a week during dry weather.',
    weeklyPhotosUploaded: 0,
    nextCareLabel: 'Mist Leaves Tue',
    nextCareTone: 'water',
    accentColor: '#0284c7',
    icon: 'palm-tree',
    localThumb: PALM_THUMB,
    photos: [
      {
        id: 'ph-6',
        label: 'Day 1',
        dateLabel: '22 Nov',
        note: 'Placed near sunlit office window',
        localSource: PALM_THUMB,
        icon: 'palm-tree',
        tint: '#0284c7',
      },
    ],
  },
];

const INITIAL_ALERTS: CareAlertItem[] = [
  {
    id: 'al-1',
    plantName: 'Red Rose',
    task: 'Water Red Rose',
    time: '13 Dec',
    dueDateIso: new Date().toISOString().slice(0, 10),
    type: 'water',
    completed: true,
    status: 'DONE',
  },
  {
    id: 'al-2',
    plantName: 'Kitchen Garden',
    task: 'Neem Cake • Kitchen Garden',
    time: '14 Dec',
    dueDateIso: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    type: 'fertilizer',
    completed: false,
    status: 'PENDING',
    assignedByAdvisor: true,
    dose: '50g / planter',
    storeItemName: 'Organic Neem Cake',
    couponCode: 'ADV10',
  },
  {
    id: 'al-3',
    plantName: 'Office Palms',
    task: 'Mist leaves • Office Palms',
    time: '11 Dec',
    dueDateIso: new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10),
    type: 'water',
    completed: false,
    status: 'PENDING',
  },
];

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'GOOD MORNING';
  if (hour < 17) return 'GOOD AFTERNOON';
  if (hour < 21) return 'GOOD EVENING';
  return 'GOOD NIGHT';
}

export const GardenerDashboardView: React.FC = () => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { colors: tConfig, isDark } = useExecutiveTheme();
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const isCompact = width < 400;
  const isDesktop = width >= 768;
  const plantCardBasis = isDesktop ? '32%' : '100%';
  const bannerWidth = isDesktop ? Math.min(760, width - 32) : Math.max(260, width - 24);
  const bannerImgWidth = Math.round(bannerWidth * 1.115);
  const bannerImgHeight = Math.round(bannerImgWidth * (438 / 1024));
  const bannerHeight = Math.round(bannerImgHeight * 0.66);

  const [dashboardData, setDashboardData] = useState<any>(null);
  const [weeklyPhotoLimit, setWeeklyPhotoLimit] = useState<number>(DEFAULT_WEEKLY_PHOTO_LIMIT);
  const [selectedSpace, setSelectedSpace] = useState<SpaceFilter>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | PlantCategory>('ALL');
  const [plants, setPlants] = useState<PlantRecord[]>(INITIAL_PLANTS);
  const [alerts, setAlerts] = useState<CareAlertItem[]>(INITIAL_ALERTS);
  const [activePlantId, setActivePlantId] = useState<string>(INITIAL_PLANTS[0].id);
  const [localWeather, setLocalWeather] = useState<{
    tempC: number | null;
    condition: string;
    icon: 'sunny' | 'partly-sunny' | 'cloudy' | 'rainy';
    locationLabel?: string;
  }>({ tempC: null, condition: 'Locating...', icon: 'partly-sunny' });

  const mapWmoWeather = (code: number): { condition: string; icon: 'sunny' | 'partly-sunny' | 'cloudy' | 'rainy' } => {
    if (code >= 51) return { condition: 'Rainy', icon: 'rainy' };
    if (code >= 45) return { condition: 'Cloudy', icon: 'cloudy' };
    if (code >= 1 && code <= 3) return { condition: 'Partly Cloudy', icon: 'partly-sunny' };
    return { condition: 'Sunny', icon: 'sunny' };
  };

  const detectLocalWeather = async () => {
    let settled = false;
    const fallbackBackendWeather = () => {
      getCurrentWeather()
        .then((cw) => {
          if (!cw || typeof cw.temperatureC !== 'number') return;
          const lower = (cw.condition || '').toLowerCase();
          const icon: 'sunny' | 'partly-sunny' | 'cloudy' | 'rainy' =
            cw.isRaining || lower.includes('rain')
              ? 'rainy'
              : lower.includes('cloud')
                ? 'partly-sunny'
                : 'sunny';
          setLocalWeather({
            tempC: Math.round(cw.temperatureC),
            condition: cw.condition || 'Sunny',
            icon,
            locationLabel: cw.locationLabel,
          });
        })
        .catch(() => {});
    };

    if (Platform.OS === 'android') {
      try {
        const fine = PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION;
        const coarse = PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION;
        const hasFine = await PermissionsAndroid.check(fine);
        const hasCoarse = await PermissionsAndroid.check(coarse);
        if (!hasFine && !hasCoarse) {
          const granted = await PermissionsAndroid.requestMultiple([fine, coarse]);
          const ok =
            granted[fine] === PermissionsAndroid.RESULTS.GRANTED ||
            granted[coarse] === PermissionsAndroid.RESULTS.GRANTED;
          if (!ok) {
            fallbackBackendWeather();
            return;
          }
        }
      } catch {
        // Proceed to geolocation check
      }
    }

    const geo = (globalThis as any)?.navigator?.geolocation;
    if (geo && typeof geo.getCurrentPosition === 'function') {
      geo.getCurrentPosition(
        async (pos: any) => {
          if (settled) return;
          settled = true;
          try {
            const lat = pos?.coords?.latitude;
            const lon = pos?.coords?.longitude;
            if (typeof lat !== 'number' || typeof lon !== 'number') {
              fallbackBackendWeather();
              return;
            }
            const res = await fetch(
              `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code`,
            );
            const json = await res.json();
            const temp = json?.current?.temperature_2m;
            const code = Number(json?.current?.weather_code ?? 0);
            if (typeof temp === 'number') {
              const mapped = mapWmoWeather(code);
              setLocalWeather({
                tempC: Math.round(temp),
                condition: mapped.condition,
                icon: mapped.icon,
                locationLabel: 'Current GPS',
              });
              return;
            }
          } catch {
            // Fall back to saved location weather via backend
          }
          fallbackBackendWeather();
        },
        () => {
          if (settled) return;
          settled = true;
          fallbackBackendWeather();
        },
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
      );
    } else {
      fallbackBackendWeather();
    }
  };

  useEffect(() => {
    detectLocalWeather();
  }, []);

  // Smooth breathing + sunlight shimmer animation for the original 5-stage banner
  const bannerBreathAnim = useRef(new Animated.Value(0)).current;
  const bannerShimmerAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const breathLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(bannerBreathAnim, {
          toValue: 1,
          duration: 2200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(bannerBreathAnim, {
          toValue: 0,
          duration: 2200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    const shimmerLoop = Animated.loop(
      Animated.timing(bannerShimmerAnim, {
        toValue: 1,
        duration: 2800,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }),
    );
    breathLoop.start();
    shimmerLoop.start();
    return () => {
      breathLoop.stop();
      shimmerLoop.stop();
    };
  }, [bannerBreathAnim, bannerShimmerAnim]);

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [showAddTaskModal, setShowAddTaskModal] = useState(false);
  const [detailPlant, setDetailPlant] = useState<PlantRecord | null>(null);

  // Add Care Task form fields
  const [taskPlantName, setTaskPlantName] = useState(INITIAL_PLANTS[0].name);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDose, setTaskDose] = useState('');
  const [taskTime, setTaskTime] = useState('6:30 PM');

  // Add Plant form fields
  const [formCategory, setFormCategory] = useState<PlantCategory>('SINGLE_PLANT');
  const [formCustomCategory, setFormCustomCategory] = useState('');
  const [formSubcategory, setFormSubcategory] = useState<string>('Flowering');
  const [formCustomSubcategory, setFormCustomSubcategory] = useState('');
  const [formPlantType, setFormPlantType] = useState<'Indoor' | 'Outdoor'>('Outdoor');
  const [formTreeType, setFormTreeType] = useState<string>('Fruit');
  const [formName, setFormName] = useState('');
  const [formSpace, setFormSpace] = useState<Exclude<SpaceFilter, 'ALL'>>('HOME');
  const [openDropdown, setOpenDropdown] = useState<
    null | 'CATEGORY' | 'SUBCATEGORY' | 'TREE_TYPE' | 'SPACE'
  >(null);
  const [formVariety, setFormVariety] = useState('');
  const [formNursery, setFormNursery] = useState('');
  const [formDate, setFormDate] = useState(
    new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
  );
  const [formPrice, setFormPrice] = useState('');
  const [formMethod, setFormMethod] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formFertilizer, setFormFertilizer] = useState('Vermicompost');
  const [formDay1Uri, setFormDay1Uri] = useState<string | undefined>(undefined);
  const [formLifespanDays, setFormLifespanDays] = useState('');
  const [isScanningPlant, setIsScanningPlant] = useState(false);
  const [finishTarget, setFinishTarget] = useState<PlantRecord | null>(null);
  const [finishReason, setFinishReason] = useState('');
  const [finishNote, setFinishNote] = useState('');

  const handleAiIdentifyPlant = async (source: 'camera' | 'gallery') => {
    if (isScanningPlant) return;
    setIsScanningPlant(true);
    try {
      const identified = await scanPlantPhotoWithAi(source);
      if (!identified) return;
      setFormDay1Uri(identified.uri);
      if (identified.commonName) setFormName(identified.commonName);
      if (identified.species) setFormVariety(identified.species);
      if (identified.commonName) {
        Alert.alert(
          'Plant Identified',
          `Detected: ${identified.commonName}${identified.species ? ` (${identified.species})` : ''}. Details have been filled automatically.`
        );
      } else {
        Alert.alert(
          'Photo Attached',
          'Could not identify the exact species from this photo. Please enter the plant name manually.'
        );
      }
    } catch (err: any) {
      if (err?.message === 'CAMERA_PERMISSION_DENIED') {
        Alert.alert('Permission Needed', 'Please allow camera access to scan a plant.');
      } else if (err?.message === 'GALLERY_PERMISSION_DENIED') {
        Alert.alert('Permission Needed', 'Please allow photo library access to pick a plant photo.');
      } else {
        Alert.alert('Scan Failed', 'Could not scan this photo right now. Please enter details manually.');
      }
    } finally {
      setIsScanningPlant(false);
    }
  };

  const handleConfirmFinishPlant = () => {
    if (!finishTarget) return;
    if (!finishReason) {
      Alert.alert('Reason Required', 'Please select a reason for finishing this plant.');
      return;
    }
    const remaining = plants.filter((p) => p.id !== finishTarget.id);
    setPlants(remaining);
    if (activePlantId === finishTarget.id) {
      setActivePlantId(remaining[0]?.id || '');
    }
    const summary = finishNote.trim() ? `${finishReason} — ${finishNote.trim()}` : finishReason;
    Alert.alert('Plant Finished', `"${finishTarget.name}" marked finished (${summary}).`);
    setFinishTarget(null);
    setFinishReason('');
    setFinishNote('');
  };

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const { data } = await apiClient.get('/dashboards/gardener');
        if (mounted && data) {
          setDashboardData(data);
          if (typeof data.weeklyPhotoLimit === 'number' && data.weeklyPhotoLimit > 0) {
            setWeeklyPhotoLimit(data.weeklyPhotoLimit);
          }
        }
      } catch (_err) {
        // Local gardener diary state stays usable offline
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const { refreshing, onRefresh } = usePullToRefresh();

  const cardSurface = {
    backgroundColor: isDark ? '#111827' : '#ffffff',
    borderColor: isDark ? 'rgba(255,255,255,0.09)' : '#e5e7eb',
  };
  const titleColor = isDark ? '#f8fafc' : '#0f172a';
  const mutedColor = isDark ? '#94a3b8' : '#64748b';
  const subtleBg = isDark ? 'rgba(255,255,255,0.06)' : '#f8fafc';

  const visiblePlants = plants.filter((p) => {
    const matchesSpace = selectedSpace === 'ALL' || p.spaceKey === selectedSpace;
    const matchesCategory = selectedCategory === 'ALL' || p.category === selectedCategory;
    return matchesSpace && matchesCategory;
  });

  const featuredPlant = plants.find((p) => p.id === activePlantId) ?? plants[0];

  const resetAddForm = () => {
    setFormName('');
    setFormCategory('SINGLE_PLANT');
    setFormCustomCategory('');
    setFormSubcategory('Flowering');
    setFormCustomSubcategory('');
    setFormPlantType('Outdoor');
    setFormTreeType('Fruit');
    setFormSpace('HOME');
    setOpenDropdown(null);
    setFormVariety('');
    setFormNursery('');
    setFormPrice('');
    setFormMethod('');
    setFormNotes('');
    setFormFertilizer('Vermicompost');
    setFormDay1Uri(undefined);
    setFormLifespanDays('');
  };

  const pickImage = async (onPicked: (uri: string) => void) => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Permission Needed',
          'Please allow photo library access to upload your plant growth photo.'
        );
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.75,
        allowsEditing: true,
        aspect: [1, 1],
      });
      if (!result.canceled && result.assets?.[0]?.uri) {
        onPicked(result.assets[0].uri);
      }
    } catch (_err) {
      Alert.alert('Photo Upload', 'Could not open the photo gallery right now.');
    }
  };

  const handleSavePlant = () => {
    if (!formName.trim()) {
      Alert.alert('Product / Plant Name Required', 'Please enter the product or plant name (e.g. Rose, Mango).');
      return;
    }
    if (formCategory === 'OTHER' && !formCustomCategory.trim()) {
      Alert.alert('Custom Category Required', 'Please type your category name.');
      return;
    }
    if (formSubcategory === 'Other' && !formCustomSubcategory.trim()) {
      Alert.alert('Custom Subcategory Required', 'Please type your subcategory name.');
      return;
    }
    tap();
    const catMeta = CATEGORY_OPTIONS.find((c) => c.key === formCategory) ?? CATEGORY_OPTIONS[0];
    const spaceMeta = SPACE_OPTIONS.find((s) => s.key === formSpace) ?? SPACE_OPTIONS[0];
    const resolvedCategoryLabel =
      formCategory === 'OTHER' ? formCustomCategory.trim() : catMeta.label;
    const resolvedSubcategory =
      formSubcategory === 'Other' ? formCustomSubcategory.trim() : formSubcategory;
    const newId = `plant-${Date.now()}`;
    const parsedPrice = Number(formPrice.replace(/[^0-9.]/g, '')) || 0;
    const now = new Date();
    const shortDate = `${now.getMonth() + 1}/${now.getDate()}`;

    const newRecord: PlantRecord = {
      id: newId,
      name: formName.trim(),
      category: formCategory,
      categoryLabel: resolvedCategoryLabel,
      subcategory: resolvedSubcategory,
      plantingType:
        formCategory === 'SINGLE_PLANT'
          ? formPlantType
          : formCategory === 'TREE'
            ? formTreeType
            : undefined,
      variety: formVariety.trim() || resolvedSubcategory,
      spaceKey: spaceMeta.key,
      spaceLabel: spaceMeta.label,
      nurseryName: formNursery.trim() || 'Local Nursery',
      purchaseDate: formDate.trim() || 'Today',
      shortDate,
      price: parsedPrice,
      dayCount: 1,
      expiryDateIso: computePlantExpiryIso(formLifespanDays),
      plantingMethod: formMethod.trim() || 'Potted with balanced garden soil',
      nurseryNotes: formNotes.trim() || 'Water gently in the morning or evening.',
      weeklyPhotosUploaded: formDay1Uri ? 1 : 0,
      nextCareLabel: 'Water 6:30 PM',
      nextCareTone: 'water',
      accentColor: catMeta.color,
      icon: catMeta.icon,
      localThumb: formDay1Uri ? undefined : catMeta.thumb,
      photos: [
        {
          id: `ph-${Date.now()}`,
          label: 'Day 1',
          dateLabel: shortDate,
          note: `Added from ${formNursery.trim() || 'local nursery'}`,
          uri: formDay1Uri,
          localSource: formDay1Uri ? undefined : BABY_PLANT_THUMB,
          icon: 'sprout',
          tint: catMeta.color,
        },
      ],
    };

    setPlants((prev) => [newRecord, ...prev]);
    setActivePlantId(newId);
    // Switch active tab/filter so the newly added planting is immediately visible
    if (formCategory === 'SINGLE_PLANT' || formCategory === 'TREE' || formCategory === 'GARDEN') {
      setSelectedCategory(formCategory);
    } else {
      setSelectedCategory('ALL');
    }
    setSelectedSpace('ALL');

    // Persist new planting to backend DB so it also appears in the Planting tab
    addStandalonePlant({
      name: newRecord.name,
      customName: newRecord.name,
      species: newRecord.subcategory,
      variety: newRecord.variety,
      locationType: newRecord.plantingType || newRecord.spaceLabel,
      photoUrl: formDay1Uri || undefined,
      healthNotes: attachLifeTagToNotes(newRecord.nurseryNotes, newRecord.expiryDateIso),
    })
      .then((created) => {
        if (created?.id) {
          setPlants((prev) =>
            prev.map((item) => (item.id === newId ? { ...item, id: created.id } : item))
          );
          setActivePlantId(created.id);
        }
        queryClient.invalidateQueries({ queryKey: ['gardens'] });
        queryClient.invalidateQueries({ queryKey: ['plants'] });
      })
      .catch(() => {
        // Keep local optimistic record so user sees the plant even while offline
      });
    // Auto-create linked watering and fertilizer reminders for the new plant
    setAlerts((prev) => [
      {
        id: `al-w-${Date.now()}`,
        plantName: newRecord.name,
        task: `Water ${newRecord.name} - 6:30 PM`,
        time: 'Today',
        type: 'water',
        completed: false,
      },
      {
        id: `al-f-${Date.now() + 1}`,
        plantName: newRecord.name,
        task: `Apply ${formFertilizer.trim() || 'Vermicompost'} (${newRecord.name})`,
        time: 'In 7 Days',
        type: 'fertilizer',
        completed: false,
      },
      ...prev,
    ]);

    resetAddForm();
    setShowAddModal(false);
  };

  const handleSelectCoverPhoto = (plantId: string, photoId?: string) => {
    tap();
    setPlants((prev) =>
      prev.map((item) => (item.id === plantId ? { ...item, coverPhotoId: photoId } : item))
    );
    setDetailPlant((prev) => (prev && prev.id === plantId ? { ...prev, coverPhotoId: photoId } : prev));
  };

  const getPlantIconSource = (plant: PlantRecord): ImageSourcePropType | undefined => {
    const chosen = plant.coverPhotoId
      ? plant.photos.find((ph) => ph.id === plant.coverPhotoId)
      : undefined;
    const latest = plant.photos[plant.photos.length - 1];
    const active = chosen ?? latest;
    if (active?.uri) return { uri: active.uri };
    if (active?.localSource) return active.localSource;
    return plant.localThumb;
  };

  const handleUploadGrowthPhoto = (plant: PlantRecord) => {
    // Enforce admin-configured weekly photo upload quota per plant
    if (plant.weeklyPhotosUploaded >= weeklyPhotoLimit) {
      Alert.alert(
        'Weekly Limit Reached',
        `You have already uploaded ${plant.weeklyPhotosUploaded}/${weeklyPhotoLimit} photos for ${plant.name} this week. This weekly limit is managed by Admin.`
      );
      return;
    }

    pickImage((uri) => {
      const nextCount = plant.weeklyPhotosUploaded + 1;
      const newPhoto: GrowthPhotoEntry = {
        id: `ph-${Date.now()}`,
        label: `Week ${Math.max(1, plant.photos.length)}`,
        dateLabel: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }),
        note: 'New growth progress photo added',
        uri,
        icon: 'camera-outline',
        tint: plant.accentColor,
      };
      setPlants((prev) =>
        prev.map((item) =>
          item.id === plant.id
            ? {
                ...item,
                weeklyPhotosUploaded: nextCount,
                photos: [...item.photos, newPhoto],
              }
            : item
        )
      );
      setDetailPlant((prev) =>
        prev && prev.id === plant.id
          ? {
              ...prev,
              weeklyPhotosUploaded: nextCount,
              photos: [...prev.photos, newPhoto],
            }
          : prev
      );
    });
  };

  // Auto-skip pending tasks whose due date is 3+ days overdue and save into Planting taskLog
  useEffect(() => {
    const nowMs = Date.now();
    const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;
    const overdueIds: CareAlertItem[] = [];
    setAlerts((prev) =>
      prev.map((item) => {
        const st = item.status ?? (item.completed ? 'DONE' : 'PENDING');
        if (st === 'PENDING' && item.dueDateIso) {
          const dueMs = new Date(`${item.dueDateIso}T23:59:59`).getTime();
          if (!Number.isNaN(dueMs) && nowMs - dueMs >= THREE_DAYS_MS) {
            overdueIds.push(item);
            return { ...item, completed: false, status: 'AUTO_SKIPPED' };
          }
        }
        return item;
      })
    );
    if (overdueIds.length > 0) {
      setPlants((prev) =>
        prev.map((pl) => {
          const hits = overdueIds.filter((a) => a.plantName === pl.name);
          if (hits.length === 0) return pl;
          const entries = hits.map((h) => ({
            id: `log-auto-${h.id}`,
            task: h.task,
            date: h.time,
            status: 'AUTO_SKIPPED' as const,
          }));
          return { ...pl, taskLog: [...entries, ...(pl.taskLog ?? [])] };
        })
      );
    }
  }, []);

  const recordTaskAction = (id: string, nextStatus: 'DONE' | 'SKIPPED') => {
    tap();
    const target = alerts.find((a) => a.id === id);
    if (!target) return;
    // Cancel any scheduled Web/Mobile notification for this task
    cancelCareTaskReminder(id).catch(() => {});
    // Sync Done/Skip state to backend (non-blocking for local demo items)
    if (!id.startsWith('al-')) {
      (nextStatus === 'DONE' ? completeCareTask(id) : skipCareTask(id)).catch(() => {});
    }
    setAlerts((prev) =>
      prev.map((a) =>
        a.id === id ? { ...a, completed: nextStatus === 'DONE', status: nextStatus } : a
      )
    );
    const logEntry = {
      id: `log-${Date.now()}`,
      task: target.task,
      date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }),
      status: nextStatus,
    };
    setPlants((prev) =>
      prev.map((pl) =>
        pl.name === target.plantName
          ? { ...pl, taskLog: [logEntry, ...(pl.taskLog ?? [])] }
          : pl
      )
    );
  };

  const toggleAlert = (id: string) => {
    recordTaskAction(id, 'DONE');
  };

  const profileName = user?.name || dashboardData?.profile?.name || 'Gardener';
  const profilePhoto = user?.photoUrl || dashboardData?.profile?.avatarUrl || undefined;
  const officeCount = 9;
  const balconyCount = 18;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: isDark ? tConfig.bg : '#f4f9f4' }]}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor="#16a34a"
          colors={['#16a34a', '#e11d48']}
        />
      }
    >
      {/* Upgraded Sunny Multi-Color Floral Header */}
      <ImageBackground
        source={FLORAL_HEADER_BG}
        resizeMode="cover"
        style={styles.floralHeader}
        imageStyle={styles.floralHeaderImage}
      >
        <LinearGradient
          colors={
            isDark
              ? ['rgba(15,23,42,0.88)', 'rgba(15,23,42,0.28)', 'rgba(15,23,42,0.0)']
              : ['rgba(255,255,255,0.88)', 'rgba(255,255,255,0.28)', 'rgba(255,255,255,0.0)']
          }
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={[styles.floralOverlay, isDesktop && styles.floralOverlayDesktop]}
        >
          {/* Profile Capsule + Floating Weather Chip */}
          <View style={styles.headerMainRow}>
            <TouchableOpacity
              activeOpacity={0.88}
              onPress={() => {
                tap();
                router.push('/profile');
              }}
              style={styles.profileCapsuleTouch}
            >
              <LinearGradient
                colors={
                  isDark
                    ? ['rgba(15,23,42,0.95)', 'rgba(15,23,42,0.75)', 'rgba(15,23,42,0.0)']
                    : ['rgba(255,255,255,0.98)', 'rgba(255,255,255,0.78)', 'rgba(255,255,255,0.0)']
                }
                locations={[0, 0.65, 1]}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={styles.profileCapsule}
              >
                <View style={styles.avatarRing}>
                  <Avatar uri={profilePhoto} size={isDesktop ? 48 : 44} />
                </View>
                <View style={styles.flexMin}>
                  <Text style={[styles.greetingText, { color: isDark ? '#86efac' : '#15803d' }]}>
                    {getGreeting()}
                  </Text>
                  {/* Auto-expanding full name (no truncation) */}
                  <Text style={[styles.profileNameText, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                    {profileName}
                  </Text>
                  <LinearGradient
                    colors={['#22c55e', '#15803d']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.rolePill}
                  >
                    <Ionicons name="leaf" size={11} color="#ffffff" />
                    <Text style={styles.rolePillText}>Gardener</Text>
                  </LinearGradient>
                </View>
              </LinearGradient>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => {
                tap();
                detectLocalWeather();
              }}
              style={[
                styles.headerWeatherPill,
                {
                  backgroundColor: isDark
                    ? 'rgba(15,23,42,0.48)'
                    : 'rgba(255,255,255,0.45)',
                  borderWidth: 1,
                  borderColor: isDark
                    ? 'rgba(255,255,255,0.35)'
                    : 'rgba(255,255,255,0.78)',
                },
              ]}
            >
              <Ionicons
                name={localWeather.icon}
                size={23}
                color={
                  localWeather.icon === 'rainy'
                    ? '#0284c7'
                    : localWeather.icon === 'cloudy'
                      ? '#64748b'
                      : isDark
                        ? '#fde047'
                        : '#d97706'
                }
              />
              <View>
                <Text
                  style={[
                    styles.headerWeatherTemp,
                    isDark ? styles.transparentTextShadow : styles.lightTextShadow,
                    { color: isDark ? '#ffffff' : '#0f172a' },
                  ]}
                >
                  {localWeather.tempC !== null ? `${localWeather.tempC}°C` : '--°C'}
                </Text>
                <Text
                  style={[
                    styles.headerWeatherLabel,
                    isDark ? styles.transparentTextShadow : styles.lightTextShadow,
                    { color: isDark ? '#e2e8f0' : '#1e293b' },
                  ]}
                  numberOfLines={1}
                >
                  {localWeather.condition}
                </Text>
              </View>
              <View
                style={[
                  styles.locationDot,
                  { backgroundColor: isDark ? 'rgba(255,255,255,0.2)' : 'rgba(21,128,61,0.16)' },
                ]}
              >
                <Ionicons name="location" size={13} color={isDark ? '#ffffff' : '#15803d'} />
              </View>
            </TouchableOpacity>
          </View>
        </LinearGradient>
      </ImageBackground>

      <View style={[styles.content, { paddingTop: 10 }, isDesktop && styles.contentDesktop]}>
        {/* Original 5-Stage Plant Growth Banner — 100% Fit & Responsive on Mobile & Desktop Web */}
        <TouchableOpacity
          activeOpacity={0.94}
          onPress={() => {
            tap();
            router.push('/(user)/(tabs)/garden' as any);
          }}
          style={[
            {
              width: bannerWidth,
              height: bannerHeight,
              alignSelf: 'center',
              borderRadius: 16,
              overflow: 'hidden',
              marginBottom: 10,
              position: 'relative',
            },
            premiumShadow('#16a34a', 'sm'),
          ]}
        >
          <Animated.Image
            source={TIMELINE_ORIGINAL_BANNER}
            resizeMode="contain"
            style={{
              width: bannerImgWidth,
              height: bannerImgHeight,
              marginLeft: -Math.round((bannerImgWidth - bannerWidth) / 2),
              marginTop: -Math.round(bannerImgHeight * 0.19),
            }}
          />

          {/* Smooth Diagonal Sunlight Shimmer Sweep */}
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              width: 90,
              backgroundColor: 'rgba(255,255,255,0.28)',
              transform: [
                {
                  translateX: bannerShimmerAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-140, isDesktop ? 820 : width + 80],
                  }),
                },
                { skewX: '-22deg' },
              ],
            }}
          />
        </TouchableOpacity>

        {/* Glossy Gradient CTA Row */}
        <View style={styles.ctaRow}>
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => {
              tap();
              setShowAddModal(true);
            }}
            style={styles.addPlantWrap}
          >
            <ImageBackground
              source={BABY_PLANT_THUMB}
              resizeMode="cover"
              style={[styles.addPlantCtaBg, premiumShadow('#16a34a', 'md')]}
              imageStyle={{ borderRadius: 16 }}
            >
              <LinearGradient
                colors={['rgba(101,163,13,0.82)', 'rgba(22,163,74,0.88)', 'rgba(21,128,61,0.92)']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[styles.addPlantCta, { justifyContent: 'center' }]}
              >
                <View style={[styles.addPlusCircle, { width: 28, height: 28, borderRadius: 14 }]}>
                  <Ionicons name="add" size={20} color="#15803d" />
                </View>
                <Text style={[styles.addPlantTitle, { fontSize: 13.5 }]} numberOfLines={1}>
                  Add Plant
                </Text>
              </LinearGradient>
            </ImageBackground>
          </TouchableOpacity>

          {AI_LEAF_SCANNER_VISIBLE ? (
            <TouchableOpacity
              activeOpacity={0.9}
              disabled={!AI_LEAF_SCANNER_ENABLED}
              onPress={() => {
                if (!AI_LEAF_SCANNER_ENABLED) return;
                tap();
                router.push('/crop-disease-scanner' as any);
              }}
              style={[styles.addPlantWrap, !AI_LEAF_SCANNER_ENABLED && { opacity: 0.52 }]}
            >
              <LinearGradient
                colors={AI_LEAF_SCANNER_ENABLED ? ['#fb7185', '#e11d48', '#be123c'] : ['#94a3b8', '#64748b', '#475569']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[styles.scanCta, { justifyContent: 'center' }, AI_LEAF_SCANNER_ENABLED ? premiumShadow('#e11d48', 'md') : undefined]}
              >
                <View style={[styles.addPlusCircle, { width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.92)' }]}>
                  <Ionicons name="camera" size={16} color={AI_LEAF_SCANNER_ENABLED ? '#be123c' : '#475569'} />
                </View>
                <Text style={[styles.addPlantTitle, { fontSize: 13.5 }]} numberOfLines={1}>
                  AI Leaf Scan
                </Text>
              </LinearGradient>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Plant Encyclopedia & Benefits Guide Entry Card */}
        <TouchableOpacity
          activeOpacity={0.86}
          onPress={() => {
            tap();
            router.push('/(user)/plant-guide' as any);
          }}
          style={[
            {
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              padding: 12,
              borderRadius: 16,
              borderWidth: 1,
              marginBottom: 14,
            },
            cardSurface,
            premiumShadow('#16a34a', 'xs'),
          ]}
        >
          <View
            style={{
              width: 42,
              height: 42,
              borderRadius: 12,
              backgroundColor: isDark ? 'rgba(34,197,94,0.18)' : '#dcfce7',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="book" size={20} color="#16a34a" />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontSize: 13.5, fontFamily: FONT.extraBold, color: titleColor }} numberOfLines={1}>
              Plant Encyclopedia &amp; Benefits
            </Text>
            <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: mutedColor }} numberOfLines={1}>
              NASA Air Purifiers • Oxygen Boosters • Fruit Nutrition
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={mutedColor} />
        </TouchableOpacity>

        {/* My Plants & Spaces */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionTitleWithIcon}>
              <Ionicons name="leaf" size={19} color="#16a34a" />
              <Text style={[styles.sectionTitle, { color: titleColor }]}>My Plants</Text>
            </View>
          </View>

          {/* Single-Line Shadowed 3-Tab Segmented Bar: Plant | Tree | Garden */}
          <View
            style={[
              {
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                padding: 4,
                borderRadius: 14,
                borderWidth: 1,
                backgroundColor: isDark ? '#1e293b' : '#ffffff',
                borderColor: cardSurface.borderColor,
              },
              premiumShadow('#0f172a', 'sm'),
            ]}
          >
            {CATEGORY_OPTIONS.filter((cat) => cat.key !== 'OTHER').map((cat) => {
              const count = plants.filter((p) => p.category === cat.key).length;
              const active = selectedCategory === cat.key;
              const tabLabel = cat.key === 'SINGLE_PLANT' ? 'Plant' : cat.label;
              return (
                <TouchableOpacity
                  key={cat.key}
                  activeOpacity={0.82}
                  onPress={() => {
                    tap();
                    setSelectedCategory(active ? 'ALL' : cat.key);
                  }}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 4,
                    paddingHorizontal: 6,
                    paddingVertical: 8,
                    borderRadius: 10,
                    backgroundColor: active ? cat.color : 'transparent',
                  }}
                >
                  <MaterialCommunityIcons
                    name={cat.icon as any}
                    size={14}
                    color={active ? '#ffffff' : cat.color}
                  />
                  <Text
                    style={{
                      fontSize: 11.5,
                      fontFamily: FONT.extraBold,
                      color: active ? '#ffffff' : titleColor,
                    }}
                    numberOfLines={1}
                  >
                    {tabLabel} ({count})
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* 2-Column Rich Plant Cards */}
          {visiblePlants.length === 0 ? (
            <View style={[styles.emptyCard, cardSurface]}>
              <MaterialCommunityIcons name="flower-outline" size={30} color={mutedColor} />
              <Text style={[styles.emptyText, { color: mutedColor }]}>
                No plants in this space yet. Tap "Add New Plant" to create a record.
              </Text>
            </View>
          ) : (
            <View style={styles.plantsGrid}>
              {visiblePlants.map((plant) => {
                const isSelected = plant.id === featuredPlant?.id;
                const imageSource = getPlantIconSource(plant);

                return (
                  <TouchableOpacity
                    key={plant.id}
                    activeOpacity={0.86}
                    onPress={() => {
                      tap();
                      setActivePlantId(plant.id);
                    }}
                    style={[
                      styles.plantCard,
                      {
                        flexBasis: plantCardBasis,
                        minWidth: isDesktop ? 220 : '100%',
                        borderColor: isSelected ? '#16a34a' : isDark ? 'rgba(148,163,184,0.22)' : '#e2e8f0',
                        borderWidth: isSelected ? 1.5 : 1,
                        backgroundColor: isSelected
                          ? isDark
                            ? 'rgba(22,163,74,0.14)'
                            : '#f0fdf4'
                          : cardSurface.backgroundColor,
                      },
                      premiumShadow('#0f172a', 'sm'),
                    ]}
                  >
                    <View style={styles.plantCardTop}>
                      {imageSource ? (
                        <Image
                          source={imageSource}
                          style={[
                            styles.plantThumbImg,
                            isSelected && { borderWidth: 1.5, borderColor: '#16a34a' },
                          ]}
                        />
                      ) : (
                        <View
                          style={[
                            styles.plantThumbFallback,
                            { backgroundColor: `${plant.accentColor}1A` },
                            isSelected && { borderWidth: 1.5, borderColor: '#16a34a' },
                          ]}
                        >
                          <MaterialCommunityIcons
                            name={plant.icon as any}
                            size={22}
                            color={plant.accentColor}
                          />
                        </View>
                      )}

                      <View style={[styles.flexMin, { justifyContent: 'center', gap: 3 }]}>
                        <Text
                          style={[styles.plantCardTitle, { color: titleColor }]}
                          numberOfLines={1}
                        >
                          {plant.name}{' '}
                          <Text style={[styles.plantCardVariety, { color: mutedColor }]}>
                            ({plant.subcategory})
                          </Text>
                        </Text>

                        <View style={styles.plantMetaLine}>
                          <View style={[styles.dateMetaRow, { marginTop: 0, flexShrink: 0 }]}>
                            <Ionicons name="calendar-outline" size={11} color={mutedColor} />
                            <Text style={[styles.plantCardMeta, { color: mutedColor }]} numberOfLines={1}>
                              {plant.purchaseDate}
                            </Text>
                          </View>

                          {(() => {
                            const exp = getPlantExpiryStatus(plant.nurseryNotes, plant.expiryDateIso);
                            if (!exp.expiryIso) return null;
                            return (
                              <View
                                style={[
                                  styles.nextCarePill,
                                  {
                                    backgroundColor: exp.isExpired
                                      ? isDark
                                        ? 'rgba(220,38,38,0.25)'
                                        : '#fee2e2'
                                      : isDark
                                        ? 'rgba(22,163,74,0.22)'
                                        : '#dcfce7',
                                  },
                                ]}
                              >
                                <Text
                                  style={{
                                    fontSize: 9.5,
                                    fontFamily: FONT.extraBold,
                                    color: exp.isExpired
                                      ? isDark
                                        ? '#fca5a5'
                                        : '#dc2626'
                                      : isDark
                                        ? '#86efac'
                                        : '#15803d',
                                  }}
                                >
                                  {exp.isExpired ? 'Expired' : `${exp.daysLeft}d life`}
                                </Text>
                              </View>
                            );
                          })()}

                          <View
                            style={[
                              styles.nextCarePill,
                              {
                                flexShrink: 1,
                                minWidth: 0,
                                backgroundColor:
                                  plant.nextCareTone === 'water'
                                    ? isDark
                                      ? 'rgba(2,132,199,0.22)'
                                      : '#e0f2fe'
                                    : isDark
                                      ? 'rgba(217,119,6,0.22)'
                                      : '#fef3c7',
                              },
                            ]}
                          >
                            <Ionicons
                              name={plant.nextCareTone === 'water' ? 'water' : 'leaf'}
                              size={10}
                              color={
                                plant.nextCareTone === 'water'
                                  ? isDark
                                    ? '#7dd3fc'
                                    : '#0284c7'
                                  : isDark
                                    ? '#fde68a'
                                    : '#d97706'
                              }
                            />
                            <Text
                              style={[
                                styles.nextCareText,
                                {
                                  flexShrink: 1,
                                  color:
                                    plant.nextCareTone === 'water'
                                      ? isDark
                                        ? '#7dd3fc'
                                        : '#0369a1'
                                      : isDark
                                        ? '#fde68a'
                                        : '#92400e',
                                },
                              ]}
                              numberOfLines={1}
                            >
                              {plant.nextCareLabel}
                            </Text>
                          </View>
                        </View>
                      </View>

                      <View
                        style={[
                          styles.photoQuotaBadge,
                          {
                            flexShrink: 0,
                            backgroundColor: isDark ? 'rgba(34,197,94,0.18)' : '#dcfce7',
                          },
                        ]}
                      >
                        <Ionicons
                          name="camera"
                          size={10}
                          color={isDark ? '#86efac' : '#15803d'}
                        />
                        <Text
                          style={[
                            styles.photoQuotaText,
                            { color: isDark ? '#bbf7d0' : '#166534' },
                          ]}
                        >
                          {plant.weeklyPhotosUploaded}/{weeklyPhotoLimit}
                        </Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

        </View>

        {/* Growth Timeline (Real Photos + Dotted Green Connectors) */}
        {featuredPlant ? (
          <View style={[styles.sectionCard, cardSurface, premiumShadow('#0f172a', 'sm'), { overflow: 'hidden' }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flex: 1, minWidth: 0 }}>
                <Ionicons name="trending-up" size={17} color="#16a34a" />
                <Text style={[styles.sectionTitle, { color: titleColor, fontSize: 14.5, flexShrink: 1 }]} numberOfLines={1}>
                  {featuredPlant.name} • Timeline
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => {
                    tap();
                    setDetailPlant(featuredPlant);
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 3,
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                    borderRadius: 999,
                    backgroundColor: isDark ? 'rgba(22,163,74,0.2)' : '#dcfce7',
                  }}
                >
                  <Ionicons name="images-outline" size={12} color={isDark ? '#86efac' : '#15803d'} />
                  <Text style={{ fontSize: 10.5, fontFamily: FONT.extraBold, color: isDark ? '#86efac' : '#15803d' }}>
                    Gallery
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => {
                    tap();
                    const targetTab =
                      featuredPlant.category === 'TREE'
                        ? 'TREE'
                        : featuredPlant.category === 'GARDEN'
                          ? 'GARDEN'
                          : 'SINGLE_PLANT';
                    router.push({
                      pathname: '/(user)/(tabs)/garden',
                      params: { tab: targetTab, itemId: featuredPlant.id },
                    } as any);
                  }}
                >
                  <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: '#16a34a' }}>
                    Log →
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Quick selected Planting summary strip right inside Growth Timeline */}
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                gap: 5,
              }}
            >
              <View
                style={[
                  styles.weeklyLimitYellowPill,
                  { backgroundColor: isDark ? 'rgba(245,158,11,0.22)' : '#fef08a', paddingVertical: 2.5, paddingHorizontal: 8 },
                ]}
              >
                <Text
                  style={[
                    styles.weeklyLimitYellowText,
                    { color: isDark ? '#fde68a' : '#854d0e', fontSize: 9.5 },
                  ]}
                >
                  Limit: {weeklyPhotoLimit}/wk
                </Text>
              </View>
              <View style={{ paddingHorizontal: 8, paddingVertical: 2.5, borderRadius: 999, backgroundColor: subtleBg }}>
                <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: mutedColor }}>
                  {featuredPlant.subcategory}
                </Text>
              </View>
              <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: subtleBg }}>
                <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: mutedColor }}>
                  {featuredPlant.purchaseDate} • ₹{featuredPlant.price}
                </Text>
              </View>
              <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: subtleBg }}>
                <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: mutedColor }}>
                  {featuredPlant.nurseryName}
                </Text>
              </View>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.timelineRow}
            >
              {featuredPlant.photos.map((entry) => {
                const src = entry.uri ? { uri: entry.uri } : entry.localSource;
                return (
                  <View key={entry.id} style={styles.timelineNodeWrap}>
                    <TouchableOpacity
                      activeOpacity={0.85}
                      onPress={() => setDetailPlant(featuredPlant)}
                      style={styles.timelineNode}
                    >
                      {src ? (
                        <Image source={src} style={styles.timelinePhoto} />
                      ) : (
                        <View style={[styles.timelineIconBox, { backgroundColor: `${entry.tint}1F` }]}>
                          <MaterialCommunityIcons name={entry.icon as any} size={26} color={entry.tint} />
                        </View>
                      )}
                      <Text style={[styles.timelineLabel, { color: titleColor }]} numberOfLines={1}>
                        {entry.label}
                      </Text>
                    </TouchableOpacity>
                    <View style={styles.dottedConnector}>
                      <View style={styles.greenDot} />
                      <View style={styles.greenDot} />
                      <View style={styles.greenDot} />
                    </View>
                  </View>
                );
              })}

              <TouchableOpacity
                activeOpacity={0.82}
                onPress={() => handleUploadGrowthPhoto(featuredPlant)}
                style={styles.timelineAddWrap}
              >
                <View
                  style={[
                    styles.timelineAddBox,
                    {
                      borderColor:
                        featuredPlant.weeklyPhotosUploaded >= weeklyPhotoLimit
                          ? '#94a3b8'
                          : '#16a34a',
                      backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#f0fdf4',
                    },
                  ]}
                >
                  <Ionicons
                    name="add"
                    size={28}
                    color={
                      featuredPlant.weeklyPhotosUploaded >= weeklyPhotoLimit
                        ? '#94a3b8'
                        : '#16a34a'
                    }
                  />
                </View>
                <Text style={[styles.timelineLabel, { color: titleColor }]}>Add</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        ) : null}

        {/* Get Consult Banner (opens certified Advisors list with star ratings & fees) */}
        <TouchableOpacity
          activeOpacity={0.92}
          onPress={() => {
            tap();
            router.push('/garden/advisors');
          }}
        >
          <ImageBackground
            source={FLORAL_HEADER_BG}
            resizeMode="cover"
            style={[styles.advisorCardBg, premiumShadow('#16a34a', 'md')]}
            imageStyle={{ borderRadius: 18 }}
          >
            <LinearGradient
              colors={['rgba(101,163,13,0.88)', 'rgba(22,163,74,0.90)', 'rgba(13,148,136,0.92)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[styles.advisorCard, { paddingVertical: 14 }]}
            >
              <View style={styles.advisorTopRow}>
                <View style={styles.advisorHeadsetBox}>
                  <Ionicons name="headset" size={22} color="#ffffff" />
                </View>
                <Text style={[styles.advisorHeading, styles.flexMin]}>Get Consult</Text>
                <View style={styles.getHelpWhiteBtn}>
                  <Text style={styles.getHelpWhiteText}>→</Text>
                </View>
              </View>
            </LinearGradient>
          </ImageBackground>
        </TouchableOpacity>

        {/* Today's Care Alerts */}
        <View style={[styles.sectionCard, cardSurface, premiumShadow('#0f172a', 'sm'), { overflow: 'hidden' }]}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionTitleWithIcon}>
              <Image source={BABY_PLANT_THUMB} style={styles.alertCornerThumb} />
              <Text style={[styles.sectionTitle, { color: titleColor }]}>Today&apos;s Task</Text>
              <Text style={[styles.plantCardMeta, { color: '#16a34a', marginLeft: 4 }]}>
                {alerts.filter((a) => a.completed).length}/{alerts.length}
              </Text>
            </View>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => {
                tap();
                setTaskPlantName(plants[0]?.name ?? 'My Garden');
                setShowAddTaskModal(true);
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 3,
                paddingHorizontal: 9,
                paddingVertical: 4,
                borderRadius: 999,
                backgroundColor: isDark ? 'rgba(22,163,74,0.2)' : '#dcfce7',
              }}
            >
              <Ionicons name="add" size={14} color={isDark ? '#86efac' : '#15803d'} />
              <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: isDark ? '#86efac' : '#15803d' }}>
                Add Task
              </Text>
            </TouchableOpacity>
          </View>

          {/* Table Header */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              paddingVertical: 6,
              paddingHorizontal: 6,
              borderRadius: 8,
              backgroundColor: subtleBg,
              borderWidth: 1,
              borderColor: cardSurface.borderColor,
              gap: 6,
            }}
          >
            <Text style={{ width: 54, fontSize: 10, fontFamily: FONT.extraBold, color: mutedColor, textAlign: 'left' }}>
              DATE
            </Text>
            <Text style={{ flex: 1, minWidth: 0, fontSize: 10, fontFamily: FONT.extraBold, color: mutedColor }}>
              PLANTING
            </Text>
            <Text style={{ width: 84, fontSize: 10, fontFamily: FONT.extraBold, color: mutedColor, textAlign: 'right' }}>
              ACTION
            </Text>
          </View>

          {(() => {
            const todayIso = new Date().toISOString().slice(0, 10);
            // Hide skipped/auto-skipped and old completed tasks; show today's done (crossed out) + all pending/overdue.
            const visibleAlerts = alerts.filter((item) => {
              const st: TaskStatus = item.status ?? (item.completed ? 'DONE' : 'PENDING');
              if (st === 'SKIPPED' || st === 'AUTO_SKIPPED') return false;
              if (st === 'DONE') {
                return !item.dueDateIso || item.dueDateIso >= todayIso;
              }
              return true;
            });
            if (visibleAlerts.length === 0) {
              return (
                <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: mutedColor, textAlign: 'center', paddingVertical: 12 }}>
                  All done for today.
                </Text>
              );
            }
            return (
              <ScrollView
                style={{ maxHeight: 192 }}
                nestedScrollEnabled
                showsVerticalScrollIndicator={visibleAlerts.length > 4}
              >
                {visibleAlerts.map((alert, idx) => {
                  const st: TaskStatus = alert.status ?? (alert.completed ? 'DONE' : 'PENDING');
                  const isOverdue =
                    st === 'PENDING' &&
                    Boolean(alert.dueDateIso) &&
                    new Date(`${alert.dueDateIso}T23:59:59`).getTime() < Date.now();
                  return (
                    <View
                      key={alert.id}
                      style={[
                        styles.alertRow,
                        {
                          borderBottomColor: cardSurface.borderColor,
                          alignItems: 'center',
                          gap: 6,
                          paddingVertical: 6,
                          minHeight: 42,
                        },
                        idx === visibleAlerts.length - 1 && { borderBottomWidth: 0 },
                      ]}
                    >
                      {/* Column 1: Task Date */}
                      <View style={{ width: 54, alignItems: 'flex-start', flexShrink: 0 }}>
                        <Text
                          style={{
                            fontSize: 10,
                            fontFamily: FONT.bold,
                            color: isOverdue ? '#dc2626' : mutedColor,
                            textAlign: 'left',
                          }}
                          numberOfLines={1}
                        >
                          {alert.time}
                        </Text>
                        {isOverdue ? (
                          <Text style={{ fontSize: 8, fontFamily: FONT.extraBold, color: '#dc2626' }}>
                            Pending
                          </Text>
                        ) : null}
                      </View>

                      {/* Column 2: Compact Task + optional pills */}
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text
                          style={[
                            styles.alertTask,
                            { color: titleColor, fontSize: 12 },
                            st === 'DONE' && styles.strikethrough,
                          ]}
                          numberOfLines={1}
                        >
                          {alert.task}
                        </Text>
                        {alert.assignedByAdvisor || alert.dose || alert.couponCode ? (
                          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 2 }}>
                            {alert.assignedByAdvisor ? (
                              <Text style={{ fontSize: 8.5, fontFamily: FONT.extraBold, color: isDark ? '#ddd6fe' : '#6d28d9' }}>
                                Consultant
                              </Text>
                            ) : null}
                            {alert.dose ? (
                              <Text style={{ fontSize: 8.5, fontFamily: FONT.bold, color: isDark ? '#fde68a' : '#92400e' }}>
                                • {alert.dose}
                              </Text>
                            ) : null}
                            {alert.storeItemName ? (
                              <TouchableOpacity
                                activeOpacity={0.8}
                                onPress={() => {
                                  tap();
                                  router.push({
                                    pathname: '/(user)/(tabs)/shop',
                                    params: {
                                      q: alert.storeItemName,
                                      productType: 'GARDENING',
                                      ...(alert.couponCode ? { coupon: alert.couponCode } : {}),
                                    },
                                  } as any);
                                }}
                                style={{
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  gap: 2,
                                  paddingHorizontal: 5,
                                  paddingVertical: 1,
                                  borderRadius: 999,
                                  backgroundColor: '#16a34a',
                                }}
                              >
                                <Text style={{ fontSize: 8.5, fontFamily: FONT.extraBold, color: '#ffffff' }}>
                                  Buy{alert.couponCode ? ` ${alert.couponCode}` : ''}
                                </Text>
                              </TouchableOpacity>
                            ) : null}
                          </View>
                        ) : null}
                      </View>

                      {/* Column 3: Done / Skip buttons or Done badge */}
                      <View style={{ width: 84, flexDirection: 'row', justifyContent: 'flex-end', gap: 3, flexShrink: 0 }}>
                        {st === 'PENDING' ? (
                          <>
                            <TouchableOpacity
                              activeOpacity={0.82}
                              onPress={() => recordTaskAction(alert.id, 'DONE')}
                              style={{
                                paddingHorizontal: 8,
                                paddingVertical: 4,
                                borderRadius: 7,
                                backgroundColor: '#16a34a',
                              }}
                            >
                              <Text style={{ fontSize: 9.5, fontFamily: FONT.extraBold, color: '#ffffff' }}>
                                Done
                              </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              activeOpacity={0.82}
                              onPress={() => recordTaskAction(alert.id, 'SKIPPED')}
                              style={{
                                paddingHorizontal: 8,
                                paddingVertical: 4,
                                borderRadius: 7,
                                backgroundColor: isDark ? 'rgba(239,68,68,0.22)' : '#fee2e2',
                              }}
                            >
                              <Text style={{ fontSize: 9.5, fontFamily: FONT.extraBold, color: isDark ? '#fca5a5' : '#b91c1c' }}>
                                Skip
                              </Text>
                            </TouchableOpacity>
                          </>
                        ) : (
                          <View
                            style={{
                              paddingHorizontal: 8,
                              paddingVertical: 3,
                              borderRadius: 999,
                              backgroundColor: isDark ? 'rgba(22,163,74,0.22)' : '#dcfce7',
                            }}
                          >
                            <Text style={{ fontSize: 9.5, fontFamily: FONT.extraBold, color: isDark ? '#86efac' : '#166534' }}>
                              Done ✓
                            </Text>
                          </View>
                        )}
                      </View>
                    </View>
                  );
                })}
              </ScrollView>
            );
          })()}
        </View>
      </View>

      {/* Self-Add Care Task Modal */}
      <Modal visible={showAddTaskModal} animationType="fade" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, cardSurface]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: titleColor }]}>Add Care Task</Text>
              <TouchableOpacity onPress={() => setShowAddTaskModal(false)}>
                <Ionicons name="close-circle" size={26} color={mutedColor} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.inputLabel, { color: titleColor, marginTop: 0 }]}>Select Planting</Text>
            <View style={styles.chipWrap}>
              {plants.map((pl) => {
                const active = taskPlantName === pl.name;
                return (
                  <TouchableOpacity
                    key={pl.id}
                    onPress={() => setTaskPlantName(pl.name)}
                    style={[
                      styles.modalChip,
                      {
                        backgroundColor: active ? '#16a34a' : subtleBg,
                        borderColor: active ? '#16a34a' : cardSurface.borderColor,
                      },
                    ]}
                  >
                    <Text style={[styles.modalChipText, { color: active ? '#ffffff' : titleColor }]}>
                      {pl.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.inputLabel, { color: titleColor }]}>Task *</Text>
            <TextInput
              style={[styles.input, { color: titleColor, backgroundColor: subtleBg, borderColor: cardSurface.borderColor }]}
              placeholder="e.g. Water soil base, Prune dry leaves"
              placeholderTextColor={mutedColor}
              value={taskTitle}
              onChangeText={setTaskTitle}
            />

            <View style={styles.twoColRow}>
              <View style={styles.flexMin}>
                <Text style={[styles.inputLabel, { color: titleColor }]}>Dose (Optional)</Text>
                <TextInput
                  style={[styles.input, { color: titleColor, backgroundColor: subtleBg, borderColor: cardSurface.borderColor }]}
                  placeholder="e.g. 5ml / 1L"
                  placeholderTextColor={mutedColor}
                  value={taskDose}
                  onChangeText={setTaskDose}
                />
              </View>
              <View style={styles.flexMin}>
                <Text style={[styles.inputLabel, { color: titleColor }]}>Time</Text>
                <TextInput
                  style={[styles.input, { color: titleColor, backgroundColor: subtleBg, borderColor: cardSurface.borderColor }]}
                  placeholder="e.g. 6:30 PM"
                  placeholderTextColor={mutedColor}
                  value={taskTime}
                  onChangeText={setTaskTime}
                />
              </View>
            </View>

            <TouchableOpacity
              activeOpacity={0.88}
              onPress={() => {
                if (!taskTitle.trim()) {
                  Alert.alert('Task Required', 'Please enter a care task.');
                  return;
                }
                tap();
                const newTaskId = `al-u-${Date.now()}`;
                const timeMatch = taskTime.match(/(\d{1,2}):(\d{2})/);
                const reminderHHmm = timeMatch
                  ? `${timeMatch[1].padStart(2, '0')}:${timeMatch[2]}`
                  : '07:30';
                const todayIso = new Date().toISOString().slice(0, 10);
                setAlerts((prev) => [
                  {
                    id: newTaskId,
                    plantName: taskPlantName,
                    task: `${taskTitle.trim()} • ${taskPlantName}`,
                    time: taskTime.trim() || `Today ${reminderHHmm}`,
                    dueDateIso: todayIso,
                    type: taskDose.trim() ? 'fertilizer' : 'care',
                    dose: taskDose.trim() || undefined,
                    completed: false,
                    status: 'PENDING',
                  },
                  ...prev,
                ]);
                // Schedule real reminder notification on Web & Mobile
                scheduleCareTaskReminder({
                  taskId: newTaskId,
                  title: taskTitle.trim(),
                  plantingName: taskPlantName,
                  dateIso: todayIso,
                  timeHHmm: reminderHHmm,
                }).catch(() => {});
                setTaskTitle('');
                setTaskDose('');
                setShowAddTaskModal(false);
              }}
              style={styles.saveBtn}
            >
              <Text style={styles.saveBtnText}>Save Task</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Add New Planting Modal (2 options = Option Buttons, >2 options = Dropdown Menu) */}
      <Modal visible={showAddModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, cardSurface]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: titleColor }]}>Add New Planting</Text>
              <TouchableOpacity onPress={() => setShowAddModal(false)}>
                <Ionicons name="close-circle" size={26} color={mutedColor} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 12 }}>
              {/* AI Photo Identification Card */}
              <View
                style={{
                  backgroundColor: isDark ? 'rgba(34,197,94,0.12)' : '#f0fdf4',
                  borderWidth: 1,
                  borderColor: isDark ? 'rgba(34,197,94,0.3)' : '#bbf7d0',
                  borderRadius: 12,
                  padding: 12,
                  marginBottom: 12,
                  gap: 8,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Ionicons name="sparkles" size={18} color="#16a34a" />
                  <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: titleColor, flex: 1 }}>
                    Identify Plant with AI Photo Scan
                  </Text>
                  {isScanningPlant ? <ActivityIndicator size="small" color="#16a34a" /> : null}
                </View>
                <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: mutedColor }}>
                  Take or upload a photo to auto-fill the plant name, species, and Day 1 image.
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
                      backgroundColor: isDark ? '#1e293b' : '#ffffff',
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

              {/* Category Dropdown */}
              <Text style={[styles.inputLabel, { color: titleColor }]}>Category *</Text>
              <TouchableOpacity
                activeOpacity={0.82}
                onPress={() => {
                  tap();
                  setOpenDropdown('CATEGORY');
                }}
                style={[
                  styles.input,
                  {
                    backgroundColor: subtleBg,
                    borderColor: cardSurface.borderColor,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  },
                ]}
              >
                <Text style={{ fontSize: 13.5, fontFamily: FONT.semiBold, color: titleColor }}>
                  {CATEGORY_OPTIONS.find((c) => c.key === formCategory)?.label ?? 'Select Category'}
                </Text>
                <Ionicons name="chevron-down" size={18} color={mutedColor} />
              </TouchableOpacity>

              {formCategory === 'OTHER' ? (
                <TextInput
                  style={[
                    styles.input,
                    { color: titleColor, backgroundColor: subtleBg, borderColor: cardSurface.borderColor, marginTop: 8 },
                  ]}
                  placeholder="Type custom category"
                  placeholderTextColor={mutedColor}
                  value={formCustomCategory}
                  onChangeText={setFormCustomCategory}
                />
              ) : null}

              {/* Subcategory Dropdown */}
              <Text style={[styles.inputLabel, { color: titleColor }]}>Subcategory *</Text>
              <TouchableOpacity
                activeOpacity={0.82}
                onPress={() => {
                  tap();
                  setOpenDropdown('SUBCATEGORY');
                }}
                style={[
                  styles.input,
                  {
                    backgroundColor: subtleBg,
                    borderColor: cardSurface.borderColor,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  },
                ]}
              >
                <Text style={{ fontSize: 13.5, fontFamily: FONT.semiBold, color: titleColor }}>
                  {formSubcategory}
                </Text>
                <Ionicons name="chevron-down" size={18} color={mutedColor} />
              </TouchableOpacity>

              {formSubcategory === 'Other' ? (
                <TextInput
                  style={[
                    styles.input,
                    { color: titleColor, backgroundColor: subtleBg, borderColor: cardSurface.borderColor, marginTop: 8 },
                  ]}
                  placeholder="Type custom subcategory"
                  placeholderTextColor={mutedColor}
                  value={formCustomSubcategory}
                  onChangeText={setFormCustomSubcategory}
                />
              ) : null}

              {/* Single Plant Type: exactly 2 options -> Option Buttons */}
              {formCategory === 'SINGLE_PLANT' ? (
                <>
                  <Text style={[styles.inputLabel, { color: titleColor }]}>Plant Type *</Text>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    {PLANT_TYPE_OPTIONS.map((typeOpt) => {
                      const active = formPlantType === typeOpt;
                      return (
                        <TouchableOpacity
                          key={typeOpt}
                          activeOpacity={0.85}
                          onPress={() => {
                            tap();
                            setFormPlantType(typeOpt);
                          }}
                          style={{
                            flex: 1,
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 6,
                            paddingVertical: 11,
                            borderRadius: 12,
                            borderWidth: 1.5,
                            backgroundColor: active ? '#16a34a' : subtleBg,
                            borderColor: active ? '#16a34a' : cardSurface.borderColor,
                          }}
                        >
                          <Ionicons
                            name={typeOpt === 'Indoor' ? 'home-outline' : 'sunny-outline'}
                            size={16}
                            color={active ? '#ffffff' : titleColor}
                          />
                          <Text
                            style={{
                              fontSize: 13,
                              fontFamily: FONT.extraBold,
                              color: active ? '#ffffff' : titleColor,
                            }}
                          >
                            {typeOpt}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </>
              ) : null}

              {/* Tree Type: >2 options -> Dropdown Menu */}
              {formCategory === 'TREE' ? (
                <>
                  <Text style={[styles.inputLabel, { color: titleColor }]}>Tree Type *</Text>
                  <TouchableOpacity
                    activeOpacity={0.82}
                    onPress={() => {
                      tap();
                      setOpenDropdown('TREE_TYPE');
                    }}
                    style={[
                      styles.input,
                      {
                        backgroundColor: subtleBg,
                        borderColor: cardSurface.borderColor,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 13.5, fontFamily: FONT.semiBold, color: titleColor }}>
                      {formTreeType}
                    </Text>
                    <Ionicons name="chevron-down" size={18} color={mutedColor} />
                  </TouchableOpacity>
                </>
              ) : null}

              {/* Space / Location Dropdown */}
              <Text style={[styles.inputLabel, { color: titleColor }]}>Space / Location</Text>
              <TouchableOpacity
                activeOpacity={0.82}
                onPress={() => {
                  tap();
                  setOpenDropdown('SPACE');
                }}
                style={[
                  styles.input,
                  {
                    backgroundColor: subtleBg,
                    borderColor: cardSurface.borderColor,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  },
                ]}
              >
                <Text style={{ fontSize: 13.5, fontFamily: FONT.semiBold, color: titleColor }}>
                  {SPACE_OPTIONS.find((s) => s.key === formSpace)?.label ?? 'Select Space'}
                </Text>
                <Ionicons name="chevron-down" size={18} color={mutedColor} />
              </TouchableOpacity>

              <View style={styles.twoColRow}>
                <View style={styles.flexMin}>
                  <Text style={[styles.inputLabel, { color: titleColor }]}>Variety</Text>
                  <TextInput
                    style={[styles.input, { color: titleColor, backgroundColor: subtleBg, borderColor: cardSurface.borderColor }]}
                    placeholder="e.g. Hybrid Tea"
                    placeholderTextColor={mutedColor}
                    value={formVariety}
                    onChangeText={setFormVariety}
                  />
                </View>
                <View style={styles.flexMin}>
                  <Text style={[styles.inputLabel, { color: titleColor }]}>Price (₹)</Text>
                  <TextInput
                    style={[styles.input, { color: titleColor, backgroundColor: subtleBg, borderColor: cardSurface.borderColor }]}
                    placeholder="e.g. 180"
                    placeholderTextColor={mutedColor}
                    keyboardType="numeric"
                    value={formPrice}
                    onChangeText={setFormPrice}
                  />
                </View>
              </View>

              <View style={styles.twoColRow}>
                <View style={styles.flexMin}>
                  <Text style={[styles.inputLabel, { color: titleColor }]}>Bought From (Nursery)</Text>
                  <TextInput
                    style={[styles.input, { color: titleColor, backgroundColor: subtleBg, borderColor: cardSurface.borderColor }]}
                    placeholder="Nursery name"
                    placeholderTextColor={mutedColor}
                    value={formNursery}
                    onChangeText={setFormNursery}
                  />
                </View>
                <View style={styles.flexMin}>
                  <Text style={[styles.inputLabel, { color: titleColor }]}>Purchase Date</Text>
                  <TextInput
                    style={[styles.input, { color: titleColor, backgroundColor: subtleBg, borderColor: cardSurface.borderColor }]}
                    placeholder="DD MMM YYYY"
                    placeholderTextColor={mutedColor}
                    value={formDate}
                    onChangeText={setFormDate}
                  />
                </View>
              </View>

              <Text style={[styles.inputLabel, { color: titleColor }]}>How Was It Planted?</Text>
              <TextInput
                style={[styles.input, { color: titleColor, backgroundColor: subtleBg, borderColor: cardSurface.borderColor }]}
                placeholder="e.g. 12-inch clay pot, coco-peat & compost"
                placeholderTextColor={mutedColor}
                value={formMethod}
                onChangeText={setFormMethod}
              />

              <Text style={[styles.inputLabel, { color: titleColor }]}>Recommended Fertilizer</Text>
              <TextInput
                style={[styles.input, { color: titleColor, backgroundColor: subtleBg, borderColor: cardSurface.borderColor }]}
                placeholder="e.g. Vermicompost, Neem Cake"
                placeholderTextColor={mutedColor}
                value={formFertilizer}
                onChangeText={setFormFertilizer}
              />

              <Text style={[styles.inputLabel, { color: titleColor }]}>Nursery Seller Care Notes</Text>
              <TextInput
                style={[styles.input, styles.textArea, { color: titleColor, backgroundColor: subtleBg, borderColor: cardSurface.borderColor }]}
                placeholder="Sunlight, watering tips, and instructions given at purchase"
                placeholderTextColor={mutedColor}
                multiline
                value={formNotes}
                onChangeText={setFormNotes}
              />

              <Text style={[styles.inputLabel, { color: titleColor }]}>Product / Plant Name *</Text>
              <TextInput
                style={[styles.input, { color: titleColor, backgroundColor: subtleBg, borderColor: cardSurface.borderColor }]}
                placeholder="e.g. Rose, Mango, Tulsi, Balcony Garden"
                placeholderTextColor={mutedColor}
                value={formName}
                onChangeText={setFormName}
              />

              <Text style={[styles.inputLabel, { color: titleColor }]}>Expected Plant Life (Days, Optional)</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
                {PLANT_LIFESPAN_PRESETS.map((preset) => {
                  const active = formLifespanDays === preset.days;
                  return (
                    <TouchableOpacity
                      key={preset.days}
                      onPress={() => setFormLifespanDays(active ? '' : preset.days)}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 999,
                        borderWidth: 1,
                        borderColor: active ? '#16a34a' : cardSurface.borderColor,
                        backgroundColor: active ? '#16a34a' : subtleBg,
                      }}
                    >
                      <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: active ? '#ffffff' : titleColor }}>
                        {preset.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <TextInput
                style={[styles.input, { color: titleColor, backgroundColor: subtleBg, borderColor: cardSurface.borderColor }]}
                placeholder="Or enter days (e.g. 120) — marks Expired after that date"
                placeholderTextColor={mutedColor}
                keyboardType="numeric"
                value={formLifespanDays}
                onChangeText={setFormLifespanDays}
              />

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => pickImage((uri) => setFormDay1Uri(uri))}
                style={[styles.uploadDay1Btn, { borderColor: '#16a34a', backgroundColor: subtleBg }]}
              >
                <Ionicons name="camera-outline" size={20} color="#16a34a" />
                <Text style={styles.uploadDay1Text}>
                  {formDay1Uri ? 'Day 1 Photo Selected (Tap to Change)' : 'Add Day 1 / Nursery Photo'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.88}
                onPress={handleSavePlant}
                style={styles.saveBtn}
              >
                <Text style={styles.saveBtnText}>Save Planting & Schedule</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Reusable Dropdown Picker Modal (Category / Subcategory / Tree Type / Space) */}
      <Modal visible={Boolean(openDropdown)} animationType="fade" transparent>
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setOpenDropdown(null)}
          style={styles.modalOverlay}
        >
          <View style={[styles.modalSheet, cardSurface, { maxWidth: 380, maxHeight: '65%' }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: titleColor }]}>
                {openDropdown === 'CATEGORY'
                  ? 'Select Category'
                  : openDropdown === 'SUBCATEGORY'
                    ? 'Select Subcategory'
                    : openDropdown === 'TREE_TYPE'
                      ? 'Select Tree Type'
                      : 'Select Space / Location'}
              </Text>
              <TouchableOpacity onPress={() => setOpenDropdown(null)}>
                <Ionicons name="close-circle" size={24} color={mutedColor} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {(openDropdown === 'CATEGORY'
                ? CATEGORY_OPTIONS.map((c) => ({ value: c.key, label: c.label }))
                : openDropdown === 'SUBCATEGORY'
                  ? (SUBCATEGORY_MAP[formCategory] ?? ['Other']).map((s) => ({ value: s, label: s }))
                  : openDropdown === 'TREE_TYPE'
                    ? TREE_TYPE_OPTIONS.map((t) => ({ value: t, label: t }))
                    : SPACE_OPTIONS.map((s) => ({ value: s.key, label: s.label }))
              ).map((opt) => {
                const isSelected =
                  (openDropdown === 'CATEGORY' && formCategory === opt.value) ||
                  (openDropdown === 'SUBCATEGORY' && formSubcategory === opt.value) ||
                  (openDropdown === 'TREE_TYPE' && formTreeType === opt.value) ||
                  (openDropdown === 'SPACE' && formSpace === opt.value);
                return (
                  <TouchableOpacity
                    key={opt.value}
                    activeOpacity={0.8}
                    onPress={() => {
                      tap();
                      if (openDropdown === 'CATEGORY') {
                        const nextCat = opt.value as PlantCategory;
                        setFormCategory(nextCat);
                        const nextList = SUBCATEGORY_MAP[nextCat];
                        setFormSubcategory(nextList[0] ?? 'Other');
                        setFormCustomSubcategory('');
                        if (nextCat !== 'OTHER') setFormCustomCategory('');
                      } else if (openDropdown === 'SUBCATEGORY') {
                        setFormSubcategory(opt.value);
                        if (opt.value !== 'Other') setFormCustomSubcategory('');
                      } else if (openDropdown === 'TREE_TYPE') {
                        setFormTreeType(opt.value);
                      } else if (openDropdown === 'SPACE') {
                        setFormSpace(opt.value as Exclude<SpaceFilter, 'ALL'>);
                      }
                      setOpenDropdown(null);
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingVertical: 12,
                      paddingHorizontal: 10,
                      borderBottomWidth: 1,
                      borderBottomColor: cardSurface.borderColor,
                      backgroundColor: isSelected
                        ? isDark
                          ? 'rgba(22,163,74,0.18)'
                          : '#f0fdf4'
                        : 'transparent',
                      borderRadius: 8,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 14,
                        fontFamily: isSelected ? FONT.extraBold : FONT.medium,
                        color: isSelected ? '#16a34a' : titleColor,
                      }}
                    >
                      {opt.label}
                    </Text>
                    {isSelected ? (
                      <Ionicons name="checkmark-circle" size={19} color="#16a34a" />
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Plant Detail & Weekly Gallery Modal */}
      <Modal visible={Boolean(detailPlant)} animationType="fade" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, cardSurface]}>
            {detailPlant ? (
              <>
                <View style={styles.modalHeader}>
                  <View style={styles.flexMin}>
                    <Text style={[styles.modalTitle, { color: titleColor }]}>{detailPlant.name}</Text>
                    <Text style={[styles.plantCardVariety, { color: mutedColor }]}>
                      {detailPlant.variety} • {detailPlant.spaceLabel}
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => setDetailPlant(null)}>
                    <Ionicons name="close-circle" size={26} color={mutedColor} />
                  </TouchableOpacity>
                </View>

                <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                  <View style={[styles.detailInfoBox, { backgroundColor: subtleBg, borderColor: cardSurface.borderColor }]}>
                    <Text style={[styles.detailRowText, { color: titleColor }]}>
                      Bought From: {detailPlant.nurseryName}
                    </Text>
                    <Text style={[styles.detailRowText, { color: titleColor }]}>
                      Date: {detailPlant.purchaseDate} • Price: ₹{detailPlant.price}
                    </Text>
                    <Text style={[styles.detailRowText, { color: titleColor }]}>
                      Planting: {detailPlant.plantingMethod}
                    </Text>
                    <Text style={[styles.detailRowText, { color: titleColor }]}>
                      Care Notes: {detailPlant.nurseryNotes}
                    </Text>
                  </View>

                  <View style={styles.sectionHeaderRow}>
                    <Text style={[styles.inputLabel, { color: titleColor, marginTop: 0 }]}>
                      Growth Photo Log
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      {detailPlant.coverPhotoId ? (
                        <TouchableOpacity
                          activeOpacity={0.75}
                          onPress={() => handleSelectCoverPhoto(detailPlant.id, undefined)}
                        >
                          <Text style={{ color: '#059669', fontSize: 11, fontFamily: FONT.extraBold }}>
                            Auto Latest
                          </Text>
                        </TouchableOpacity>
                      ) : null}
                      <Text style={{ color: '#d97706', fontSize: 11, fontFamily: FONT.extraBold }}>
                        {detailPlant.weeklyPhotosUploaded}/{weeklyPhotoLimit} This Week
                      </Text>
                    </View>
                  </View>

                  {detailPlant.photos.map((p, idx) => {
                    const src = p.uri ? { uri: p.uri } : p.localSource;
                    const isLatest = idx === detailPlant.photos.length - 1;
                    const isActiveIcon = detailPlant.coverPhotoId
                      ? detailPlant.coverPhotoId === p.id
                      : isLatest;
                    return (
                      <TouchableOpacity
                        key={p.id}
                        activeOpacity={0.82}
                        onPress={() => handleSelectCoverPhoto(detailPlant.id, p.id)}
                        style={[
                          styles.logItem,
                          {
                            backgroundColor: subtleBg,
                            borderColor: isActiveIcon ? '#16a34a' : cardSurface.borderColor,
                            borderWidth: isActiveIcon ? 1.5 : 1,
                          },
                        ]}
                      >
                        {src ? (
                          <Image source={src} style={styles.logThumb} />
                        ) : (
                          <View style={[styles.logIcon, { backgroundColor: `${p.tint}1F` }]}>
                            <MaterialCommunityIcons name={p.icon as any} size={22} color={p.tint} />
                          </View>
                        )}
                        <View style={styles.flexMin}>
                          <Text style={[styles.alertTask, { color: titleColor }]}>
                            {p.label} • {p.dateLabel}
                          </Text>
                          <Text style={[styles.plantCardVariety, { color: mutedColor }]}>{p.note}</Text>
                        </View>
                        <View
                          style={{
                            paddingHorizontal: 8,
                            paddingVertical: 4,
                            borderRadius: 999,
                            backgroundColor: isActiveIcon
                              ? '#16a34a'
                              : isDark
                                ? 'rgba(255,255,255,0.1)'
                                : '#e2e8f0',
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 10,
                              fontFamily: FONT.extraBold,
                              color: isActiveIcon ? '#ffffff' : titleColor,
                            }}
                          >
                            {isActiveIcon ? 'Icon ✓' : 'Set Icon'}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}

                  <TouchableOpacity
                    activeOpacity={0.88}
                    onPress={() => handleUploadGrowthPhoto(detailPlant)}
                    style={[
                      styles.saveBtn,
                      detailPlant.weeklyPhotosUploaded >= weeklyPhotoLimit && { backgroundColor: '#64748b' },
                    ]}
                  >
                    <Text style={styles.saveBtnText}>
                      {detailPlant.weeklyPhotosUploaded >= weeklyPhotoLimit
                        ? `Weekly Limit Reached (${weeklyPhotoLimit}/${weeklyPhotoLimit})`
                        : '+ Upload Weekly Growth Photo'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => {
                      const target = detailPlant;
                      setDetailPlant(null);
                      setFinishTarget(target);
                      setFinishReason('');
                      setFinishNote('');
                    }}
                    style={{
                      marginTop: 8,
                      minHeight: 44,
                      borderRadius: 12,
                      backgroundColor: isDark ? '#1e293b' : '#f1f5f9',
                      borderWidth: 1,
                      borderColor: isDark ? '#334155' : '#cbd5e1',
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                    }}
                  >
                    <Ionicons name="archive-outline" size={16} color={mutedColor} />
                    <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: titleColor }}>
                      Finish Plant (Select Reason)
                    </Text>
                  </TouchableOpacity>

                  {/* Permanent Task History Log (Done, Skipped & Auto-Skipped) */}
                  {(detailPlant.taskLog?.length ?? 0) > 0 ? (
                    <View style={{ marginTop: 12, gap: 6 }}>
                      <Text style={[styles.inputLabel, { color: titleColor, marginTop: 0 }]}>
                        Task History Log
                      </Text>
                      {detailPlant.taskLog!.map((entry) => (
                        <View
                          key={entry.id}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            paddingVertical: 7,
                            paddingHorizontal: 10,
                            borderRadius: 10,
                            borderWidth: 1,
                            backgroundColor: subtleBg,
                            borderColor: cardSurface.borderColor,
                            gap: 8,
                          }}
                        >
                          <View style={styles.flexMin}>
                            <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: titleColor }}>
                              {entry.task}
                            </Text>
                            <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: mutedColor }}>
                              {entry.date}
                            </Text>
                          </View>
                          <Text
                            style={{
                              fontSize: 10,
                              fontFamily: FONT.extraBold,
                              color:
                                entry.status === 'DONE'
                                  ? '#15803d'
                                  : entry.status === 'AUTO_SKIPPED'
                                    ? '#dc2626'
                                    : '#64748b',
                            }}
                          >
                            {entry.status === 'DONE'
                              ? 'Done ✓'
                              : entry.status === 'AUTO_SKIPPED'
                                ? 'Auto-Skip'
                                : 'Skipped'}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </ScrollView>
              </>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Finish Plant Reason Modal */}
      <Modal visible={Boolean(finishTarget)} animationType="fade" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, cardSurface]}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.modalTitle, { color: titleColor }]}>Finish Plant</Text>
                <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: mutedColor }} numberOfLines={1}>
                  Why are you finishing "{finishTarget?.name}"?
                </Text>
              </View>
              <TouchableOpacity onPress={() => setFinishTarget(null)}>
                <Ionicons name="close-circle" size={26} color={mutedColor} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 12 }}>
              <Text style={[styles.inputLabel, { color: titleColor }]}>Select Reason *</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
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
                      onPress={() => setFinishReason(reason)}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                        borderRadius: 999,
                        borderWidth: 1,
                        borderColor: active ? '#16a34a' : cardSurface.borderColor,
                        backgroundColor: active ? '#16a34a' : subtleBg,
                      }}
                    >
                      <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: active ? '#ffffff' : titleColor }}>
                        {reason}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={[styles.inputLabel, { color: titleColor }]}>Additional Note (Optional)</Text>
              <TextInput
                style={[styles.input, styles.textArea, { color: titleColor, backgroundColor: subtleBg, borderColor: cardSurface.borderColor }]}
                placeholder="e.g. Completed seasonal cycle or moved to another space"
                placeholderTextColor={mutedColor}
                value={finishNote}
                onChangeText={setFinishNote}
                multiline
              />

              <TouchableOpacity
                activeOpacity={0.88}
                onPress={handleConfirmFinishPlant}
                style={styles.saveBtn}
              >
                <Text style={styles.saveBtnText}>Confirm & Finish Plant</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  flexMin: { flex: 1, minWidth: 0 },
  floralHeader: {
    width: '100%',
    overflow: 'hidden',
  },
  floralHeaderImage: {
    width: '100%',
    height: '100%',
  },
  floralOverlay: {
    paddingHorizontal: SPACING.md,
    paddingTop: 14,
    paddingBottom: 24,
  },
  floralOverlayDesktop: {
    paddingHorizontal: SPACING.xl,
    paddingTop: 16,
    paddingBottom: 26,
  },
  headerMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'nowrap',
    gap: 8,
    maxWidth: 1120,
    width: '100%',
    alignSelf: 'center',
  },
  profileCapsuleTouch: {
    flex: 1,
    minWidth: 0,
    flexShrink: 1,
    borderRadius: 24,
    overflow: 'hidden',
  },
  profileCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    paddingLeft: 6,
    paddingRight: 20,
    borderRadius: 20,
  },
  avatarRing: {
    borderRadius: 999,
    borderWidth: 2.5,
    borderColor: '#16a34a',
    padding: 2,
    backgroundColor: '#ffffff',
  },
  greetingText: {
    fontSize: 10,
    fontFamily: FONT.extraBold,
    letterSpacing: 0.5,
  },
  profileNameText: {
    fontSize: 16.5,
    fontFamily: FONT.extraBold,
    lineHeight: 21,
  },
  rolePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 2.5,
    borderRadius: RADIUS.pill,
    marginTop: 3,
  },
  rolePillText: {
    color: '#ffffff',
    fontSize: 10.5,
    fontFamily: FONT.extraBold,
  },
  headerWeatherPill: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: 7,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 22,
  },
  headerWeatherTemp: {
    fontSize: 13.5,
    fontFamily: FONT.extraBold,
    lineHeight: 16,
  },
  headerWeatherLabel: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
    lineHeight: 13,
  },
  transparentTextShadow: {
    textShadowColor: 'rgba(0,0,0,0.45)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  lightTextShadow: {
    textShadowColor: 'rgba(255,255,255,0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  locationDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#dcfce7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    paddingHorizontal: 12,
    gap: 10,
    paddingBottom: SPACING.xl + 16,
  },
  contentDesktop: {
    paddingHorizontal: SPACING.lg,
    gap: 12,
    maxWidth: 1120,
    width: '100%',
    alignSelf: 'center',
  },
  weatherAlertCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 16,
    borderWidth: 1,
    padding: 10,
    marginTop: -14,
  },
  weatherIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(245,158,11,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  weatherTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 7,
  },
  weatherTitle: {
    fontSize: 14.5,
    fontFamily: FONT.extraBold,
  },
  weatherMintPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  weatherMintPillText: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
  },
  weatherSub: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    marginTop: 2,
  },
  ctaRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 10,
  },
  addPlantWrap: {
    flex: 1,
    minWidth: 0,
  },
  addPlantCtaBg: {
    borderRadius: 16,
    overflow: 'hidden',
  },
  addPlantCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderRadius: 16,
    paddingHorizontal: 11,
    paddingVertical: 9,
    minHeight: 50,
  },
  addPlusCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPlantTitle: {
    color: '#ffffff',
    fontSize: 14.5,
    fontFamily: FONT.extraBold,
  },
  addPlantSub: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 10,
    fontFamily: FONT.medium,
    marginTop: 1,
  },
  addArrowCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderRadius: 16,
    paddingHorizontal: 11,
    paddingVertical: 9,
    minHeight: 50,
  },
  scanCtaText: {
    color: '#ffffff',
    fontSize: 10.5,
    fontFamily: FONT.extraBold,
    textAlign: 'center',
  },
  sectionBlock: {
    gap: 8,
  },
  sectionCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionTitleWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionTitle: {
    fontSize: 16,
    fontFamily: FONT.extraBold,
  },
  viewAllRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  viewAllText: {
    fontSize: 12.5,
    fontFamily: FONT.bold,
    color: '#16a34a',
  },
  plantsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  plantCard: {
    flexGrow: 1,
    minHeight: 58,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 7,
    paddingHorizontal: 9,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  plantCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  plantThumbImg: {
    width: 42,
    height: 42,
    borderRadius: 10,
  },
  plantThumbFallback: {
    width: 42,
    height: 42,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plantCardTitle: {
    fontSize: 12.5,
    fontFamily: FONT.extraBold,
  },
  plantCardVariety: {
    fontSize: 10.5,
    fontFamily: FONT.semiBold,
    marginTop: 0,
  },
  plantMetaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'nowrap',
    overflow: 'hidden',
  },
  dateMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 2,
  },
  plantCardMeta: {
    fontSize: 10,
    fontFamily: FONT.semiBold,
  },
  plantBadgeStack: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  photoQuotaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  photoQuotaText: {
    fontSize: 10,
    fontFamily: FONT.bold,
  },
  nextCarePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: RADIUS.pill,
  },
  nextCareText: {
    fontSize: 9.5,
    fontFamily: FONT.bold,
  },
  spaceShortcutRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  spaceShortcutPill: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
    minHeight: 36,
  },
  spaceShortcutText: {
    flex: 1,
    minWidth: 0,
    fontSize: 12.5,
    fontFamily: FONT.bold,
  },
  emptyCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
    gap: 8,
  },
  emptyText: {
    fontSize: 13,
    fontFamily: FONT.medium,
    textAlign: 'center',
  },
  weeklyLimitYellowPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  weeklyLimitYellowText: {
    fontSize: 10.5,
    fontFamily: FONT.extraBold,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 4,
  },
  timelineNodeWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  timelineNode: {
    width: 64,
    alignItems: 'center',
  },
  timelinePhoto: {
    width: 50,
    height: 50,
    borderRadius: 13,
  },
  timelineIconBox: {
    width: 50,
    height: 50,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dottedConnector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginBottom: 16,
    paddingHorizontal: 2,
  },
  greenDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#16a34a',
  },
  timelineLabel: {
    fontSize: 10,
    fontFamily: FONT.bold,
    marginTop: 4,
    textAlign: 'center',
  },
  timelineAddWrap: {
    width: 64,
    alignItems: 'center',
  },
  timelineAddBox: {
    width: 50,
    height: 50,
    borderRadius: 13,
    borderWidth: 2,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  advisorCardBg: {
    borderRadius: 18,
    overflow: 'hidden',
  },
  advisorCard: {
    borderRadius: 18,
    padding: 12,
    gap: 9,
  },
  alertCornerThumb: {
    width: 22,
    height: 22,
    borderRadius: 7,
  },
  advisorTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  advisorHeadsetBox: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  advisorHeading: {
    color: '#ffffff',
    fontSize: 15,
    fontFamily: FONT.extraBold,
  },
  advisorSub: {
    color: 'rgba(255,255,255,0.92)',
    fontSize: 11,
    fontFamily: FONT.medium,
    marginTop: 1,
  },
  getHelpWhiteBtn: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
  },
  getHelpWhiteText: {
    color: '#15803d',
    fontSize: 12,
    fontFamily: FONT.extraBold,
  },
  pricingPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  pricingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(0,0,0,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.32)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  pricingPillText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontFamily: FONT.extraBold,
  },
  alertRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertTask: {
    flex: 1,
    minWidth: 0,
    fontSize: 13.5,
    fontFamily: FONT.bold,
  },
  strikethrough: {
    textDecorationLine: 'line-through',
    opacity: 0.62,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.62)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalSheet: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '88%',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 18,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 8,
  },
  modalTitle: {
    fontSize: 17,
    fontFamily: FONT.extraBold,
  },
  inputLabel: {
    fontSize: 12,
    fontFamily: FONT.bold,
    marginTop: 10,
    marginBottom: 5,
  },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    fontFamily: FONT.medium,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {}),
  },
  textArea: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  modalChip: {
    paddingHorizontal: 11,
    paddingVertical: 6.5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  modalChipText: {
    fontSize: 12,
    fontFamily: FONT.bold,
  },
  uploadDay1Btn: {
    marginTop: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: RADIUS.md,
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 12,
  },
  uploadDay1Text: {
    color: '#16a34a',
    fontSize: 13,
    fontFamily: FONT.bold,
  },
  saveBtn: {
    marginTop: 14,
    backgroundColor: '#16a34a',
    borderRadius: RADIUS.md,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  saveBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontFamily: FONT.extraBold,
  },
  detailInfoBox: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 12,
    gap: 5,
  },
  detailRowText: {
    fontSize: 12.5,
    fontFamily: FONT.medium,
    lineHeight: 18,
  },
  logItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  logThumb: {
    width: 44,
    height: 44,
    borderRadius: 10,
  },
  logIcon: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
