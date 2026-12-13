import React, { useState, useEffect } from 'react';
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
  ImageSourcePropType,
  useWindowDimensions,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from '@/src/utils/haptics';
import { useRouter } from 'expo-router';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { apiClient } from '@/src/api/client';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { useAuth } from '@/src/store/auth-context';
import { usePullToRefresh } from '@/src/hooks/usePullToRefresh';
import { useUnreadNotificationCount } from '@/src/hooks/useNotifications';
import { Avatar } from '@/src/components/Avatar';

const FLORAL_HEADER_BG = require('@/assets/images/gardener_floral_header.jpg');
const ROSE_THUMB = require('@/assets/images/gardener_rose_thumb.jpg');
const KITCHEN_THUMB = require('@/assets/images/gardener_kitchen_thumb.jpg');
const PALM_THUMB = require('@/assets/images/gardener_palm_thumb.jpg');
const BABY_PLANT_THUMB = require('@/assets/images/gardener_baby_plant.jpg');

// Admin-configurable weekly growth photo upload limit (connected to backend policy when wired).
const DEFAULT_WEEKLY_PHOTO_LIMIT = 2;

type SpaceFilter = 'ALL' | 'HOME' | 'OFFICE' | 'PARK' | 'KITCHEN';
type PlantCategory = 'FLOWER' | 'FRUIT' | 'DECORATIVE' | 'KITCHEN_HERB';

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
  variety: string;
  spaceKey: Exclude<SpaceFilter, 'ALL'>;
  spaceLabel: string;
  nurseryName: string;
  purchaseDate: string;
  shortDate: string;
  price: number;
  dayCount: number;
  plantingMethod: string;
  nurseryNotes: string;
  weeklyPhotosUploaded: number;
  nextCareLabel: string;
  nextCareTone: 'water' | 'fertilizer';
  accentColor: string;
  icon: string;
  localThumb?: ImageSourcePropType;
  photos: GrowthPhotoEntry[];
}

interface CareAlertItem {
  id: string;
  plantName: string;
  task: string;
  time: string;
  type: 'water' | 'fertilizer' | 'care';
  completed: boolean;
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
  { key: 'FLOWER', label: 'Flower', color: '#e11d48', icon: 'flower-tulip-outline', thumb: ROSE_THUMB },
  { key: 'FRUIT', label: 'Fruit', color: '#d97706', icon: 'fruit-citrus', thumb: KITCHEN_THUMB },
  { key: 'DECORATIVE', label: 'Decorative', color: '#0d9488', icon: 'palm-tree', thumb: PALM_THUMB },
  { key: 'KITCHEN_HERB', label: 'Kitchen Herb', color: '#16a34a', icon: 'sprout-outline', thumb: KITCHEN_THUMB },
];

const INITIAL_PLANTS: PlantRecord[] = [
  {
    id: 'plant-1',
    name: 'Red Rose',
    category: 'FLOWER',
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
        label: 'Day 1 (Nursery)',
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
    category: 'KITCHEN_HERB',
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
        label: 'Day 1 (Planted)',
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
    category: 'DECORATIVE',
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
        label: 'Day 1 (Setup)',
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
    task: 'Water Red Rose - 7:30 AM',
    time: 'Today',
    type: 'water',
    completed: true,
  },
  {
    id: 'al-2',
    plantName: 'Kitchen Garden',
    task: 'Add Neem Cake Fertilizer (Kitchen Garden) - Tomorrow',
    time: 'Tomorrow',
    type: 'fertilizer',
    completed: false,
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
  const { colors: tConfig, isDark } = useExecutiveTheme();
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768;
  const { data: unreadData } = useUnreadNotificationCount();
  const unreadCount = unreadData?.count ?? 0;

  const [dashboardData, setDashboardData] = useState<any>(null);
  const [weeklyPhotoLimit, setWeeklyPhotoLimit] = useState<number>(DEFAULT_WEEKLY_PHOTO_LIMIT);
  const [selectedSpace, setSelectedSpace] = useState<SpaceFilter>('ALL');
  const [plants, setPlants] = useState<PlantRecord[]>(INITIAL_PLANTS);
  const [alerts, setAlerts] = useState<CareAlertItem[]>(INITIAL_ALERTS);
  const [activePlantId, setActivePlantId] = useState<string>(INITIAL_PLANTS[0].id);

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [detailPlant, setDetailPlant] = useState<PlantRecord | null>(null);

  // Add Plant form fields
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState<PlantCategory>('FLOWER');
  const [formSpace, setFormSpace] = useState<Exclude<SpaceFilter, 'ALL'>>('HOME');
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

  const visiblePlants =
    selectedSpace === 'ALL' ? plants : plants.filter((p) => p.spaceKey === selectedSpace);

  const featuredPlant = plants.find((p) => p.id === activePlantId) ?? plants[0];

  const resetAddForm = () => {
    setFormName('');
    setFormCategory('FLOWER');
    setFormSpace('HOME');
    setFormVariety('');
    setFormNursery('');
    setFormPrice('');
    setFormMethod('');
    setFormNotes('');
    setFormFertilizer('Vermicompost');
    setFormDay1Uri(undefined);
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
      Alert.alert('Plant Name Required', 'Please enter the name of your plant.');
      return;
    }
    tap();
    const catMeta = CATEGORY_OPTIONS.find((c) => c.key === formCategory) ?? CATEGORY_OPTIONS[0];
    const spaceMeta = SPACE_OPTIONS.find((s) => s.key === formSpace) ?? SPACE_OPTIONS[0];
    const newId = `plant-${Date.now()}`;
    const parsedPrice = Number(formPrice.replace(/[^0-9.]/g, '')) || 0;
    const now = new Date();
    const shortDate = `${now.getMonth() + 1}/${now.getDate()}`;

    const newRecord: PlantRecord = {
      id: newId,
      name: formName.trim(),
      category: formCategory,
      variety: formVariety.trim() || 'Standard Variety',
      spaceKey: spaceMeta.key,
      spaceLabel: spaceMeta.label,
      nurseryName: formNursery.trim() || 'Local Nursery',
      purchaseDate: formDate.trim() || 'Today',
      shortDate,
      price: parsedPrice,
      dayCount: 1,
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
          label: 'Day 1 (Nursery)',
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

  const toggleAlert = (id: string) => {
    tap();
    setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, completed: !a.completed } : a)));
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
          colors={[
            'rgba(255,255,255,0.68)',
            'rgba(255,255,255,0.22)',
            'rgba(6,78,59,0.28)',
          ]}
          style={[styles.floralOverlay, isDesktop && styles.floralOverlayDesktop]}
        >
          {/* Top Brand + Bell Bar */}
          <View style={styles.brandRow}>
            <View style={styles.brandGroup}>
              <View style={styles.brandLeafCircle}>
                <Ionicons name="leaf" size={18} color="#ffffff" />
              </View>
              <View>
                <Text style={styles.brandTitle}>FarmsKing</Text>
                <Text style={styles.brandSub}>Gardener Dashboard</Text>
              </View>
            </View>

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => {
                tap();
                router.push('/notifications' as any);
              }}
              style={[
                styles.bellBtn,
                premiumShadow('#0f172a', 'sm'),
                {
                  backgroundColor: isDark
                    ? 'rgba(15,23,42,0.88)'
                    : 'rgba(255,255,255,0.95)',
                },
              ]}
            >
              <Ionicons
                name="notifications"
                size={19}
                color={isDark ? '#86efac' : '#15803d'}
              />
              {unreadCount > 0 ? (
                <View style={styles.bellBadge}>
                  <Text style={styles.bellBadgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
                </View>
              ) : null}
            </TouchableOpacity>
          </View>

          {/* Profile Capsule + Floating Weather Chip */}
          <View style={styles.headerMainRow}>
            <TouchableOpacity
              activeOpacity={0.88}
              onPress={() => {
                tap();
                router.push('/profile');
              }}
              style={[
                styles.profileCapsule,
                premiumShadow('#0f172a', 'md'),
                {
                  backgroundColor: isDark
                    ? 'rgba(15,23,42,0.92)'
                    : 'rgba(255,255,255,0.96)',
                },
              ]}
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
            </TouchableOpacity>

            <View
              style={[
                styles.headerWeatherPill,
                premiumShadow('#0f172a', 'sm'),
                {
                  backgroundColor: isDark
                    ? 'rgba(15,23,42,0.92)'
                    : 'rgba(255,255,255,0.96)',
                },
              ]}
            >
              <Ionicons name="sunny" size={24} color="#f59e0b" />
              <View>
                <Text style={[styles.headerWeatherTemp, { color: titleColor }]}>26°C</Text>
                <Text style={[styles.headerWeatherLabel, { color: mutedColor }]}>Sunny</Text>
              </View>
              <View style={styles.locationDot}>
                <Ionicons name="location" size={13} color="#16a34a" />
              </View>
            </View>
          </View>
        </LinearGradient>
      </ImageBackground>

      <View style={[styles.content, isDesktop && styles.contentDesktop]}>
        {/* Overlapping Sunny Weather Alert Card */}
        <View style={[styles.weatherAlertCard, cardSurface, premiumShadow('#0f172a', 'sm')]}>
          <View style={styles.weatherIconBox}>
            <Ionicons name="partly-sunny" size={28} color="#f59e0b" />
          </View>
          <View style={styles.flexMin}>
            <View style={styles.weatherTitleRow}>
              <Text style={[styles.weatherTitle, { color: titleColor }]}>
                26°C - Sunny & Breezy
              </Text>
              <View
                style={[
                  styles.weatherMintPill,
                  { backgroundColor: isDark ? 'rgba(34,197,94,0.2)' : '#dcfce7' },
                ]}
              >
                <Ionicons name="time-outline" size={12} color={isDark ? '#86efac' : '#15803d'} />
                <Text
                  style={[
                    styles.weatherMintPillText,
                    { color: isDark ? '#86efac' : '#166534' },
                  ]}
                >
                  Water roses at 6:30 PM
                </Text>
              </View>
            </View>
            <Text style={[styles.weatherSub, { color: mutedColor }]}>
              No rain today - ideal for indoor plants & balcony watering
            </Text>
          </View>
        </View>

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
            <LinearGradient
              colors={['#65a30d', '#16a34a', '#15803d']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[styles.addPlantCta, premiumShadow('#16a34a', 'md')]}
            >
              <View style={styles.addPlusCircle}>
                <Ionicons name="add" size={22} color="#15803d" />
              </View>
              <View style={styles.flexMin}>
                <Text style={styles.addPlantTitle}>Add New Plant</Text>
                <Text style={styles.addPlantSub}>Pic, Nursery, Variety & Care Notes</Text>
              </View>
              <View style={styles.addArrowCircle}>
                <Ionicons name="arrow-forward" size={16} color="#15803d" />
              </View>
            </LinearGradient>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => {
              tap();
              router.push('/crop-disease-scanner' as any);
            }}
          >
            <LinearGradient
              colors={['#fb7185', '#e11d48', '#be123c']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[styles.scanCta, premiumShadow('#e11d48', 'md')]}
            >
              <Ionicons name="camera" size={24} color="#ffffff" />
              <Text style={styles.scanCtaText}>AI Leaf Scan</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>

        {/* My Plants & Spaces */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionTitleWithIcon}>
              <Ionicons name="leaf" size={19} color="#16a34a" />
              <Text style={[styles.sectionTitle, { color: titleColor }]}>My Plants & Spaces</Text>
            </View>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => {
                tap();
                setSelectedSpace('ALL');
              }}
              style={styles.viewAllRow}
            >
              <Text style={styles.viewAllText}>
                {selectedSpace === 'ALL' ? `View All (${plants.length})` : 'Show All'}
              </Text>
              <Ionicons name="arrow-forward" size={14} color="#16a34a" />
            </TouchableOpacity>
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
                const latestPhoto = plant.photos[plant.photos.length - 1];
                const imageSource = latestPhoto?.uri
                  ? { uri: latestPhoto.uri }
                  : plant.localThumb || latestPhoto?.localSource;

                return (
                  <TouchableOpacity
                    key={plant.id}
                    activeOpacity={0.86}
                    onPress={() => {
                      tap();
                      setActivePlantId(plant.id);
                      setDetailPlant(plant);
                    }}
                    style={[
                      styles.plantCard,
                      cardSurface,
                      isSelected && { borderColor: '#22c55e', borderWidth: 1.5 },
                      premiumShadow('#0f172a', 'sm'),
                    ]}
                  >
                    <View style={styles.plantCardTop}>
                      {imageSource ? (
                        <Image source={imageSource} style={styles.plantThumbImg} />
                      ) : (
                        <View
                          style={[
                            styles.plantThumbFallback,
                            { backgroundColor: `${plant.accentColor}1A` },
                          ]}
                        >
                          <MaterialCommunityIcons
                            name={plant.icon as any}
                            size={28}
                            color={plant.accentColor}
                          />
                        </View>
                      )}
                      <View style={styles.flexMin}>
                        <Text style={[styles.plantCardTitle, { color: titleColor }]}>
                          {plant.name}
                        </Text>
                        <Text style={[styles.plantCardVariety, { color: mutedColor }]}>
                          {plant.variety}
                        </Text>
                        <View style={styles.dateMetaRow}>
                          <Ionicons name="calendar-outline" size={12} color={mutedColor} />
                          <Text style={[styles.plantCardMeta, { color: mutedColor }]}>
                            {plant.shortDate} - Day {plant.dayCount}
                          </Text>
                        </View>
                      </View>
                    </View>

                    <View style={styles.plantBadgeStack}>
                      <View
                        style={[
                          styles.photoQuotaBadge,
                          { backgroundColor: isDark ? 'rgba(34,197,94,0.18)' : '#dcfce7' },
                        ]}
                      >
                        <Ionicons
                          name="camera"
                          size={12}
                          color={isDark ? '#86efac' : '#15803d'}
                        />
                        <Text
                          style={[
                            styles.photoQuotaText,
                            { color: isDark ? '#bbf7d0' : '#166534' },
                          ]}
                        >
                          {plant.weeklyPhotosUploaded}/{weeklyPhotoLimit} Weekly Photos
                        </Text>
                      </View>

                      <View
                        style={[
                          styles.nextCarePill,
                          {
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
                          size={12}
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
                        >
                          {plant.nextCareLabel}
                        </Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* Quick Space Shortcut Pills */}
          <View style={styles.spaceShortcutRow}>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => {
                tap();
                setSelectedSpace(selectedSpace === 'OFFICE' ? 'ALL' : 'OFFICE');
              }}
              style={[
                styles.spaceShortcutPill,
                cardSurface,
                selectedSpace === 'OFFICE' && { borderColor: '#16a34a', borderWidth: 1.5 },
              ]}
            >
              <Ionicons name="leaf" size={16} color="#16a34a" />
              <Text style={[styles.spaceShortcutText, { color: titleColor }]}>
                Office Palms ({officeCount})
              </Text>
              <Ionicons name="chevron-forward" size={15} color={mutedColor} />
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => {
                tap();
                setSelectedSpace(selectedSpace === 'HOME' ? 'ALL' : 'HOME');
              }}
              style={[
                styles.spaceShortcutPill,
                cardSurface,
                selectedSpace === 'HOME' && { borderColor: '#16a34a', borderWidth: 1.5 },
              ]}
            >
              <Ionicons name="home" size={16} color="#15803d" />
              <Text style={[styles.spaceShortcutText, { color: titleColor }]}>
                Home Balcony ({balconyCount})
              </Text>
              <Ionicons name="chevron-forward" size={15} color={mutedColor} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Growth Timeline (Real Photos + Dotted Green Connectors) */}
        {featuredPlant ? (
          <View style={[styles.sectionCard, cardSurface, premiumShadow('#0f172a', 'sm')]}>
            <View style={styles.sectionHeaderRow}>
              <View style={styles.sectionTitleWithIcon}>
                <Ionicons name="trending-up" size={19} color="#16a34a" />
                <Text style={[styles.sectionTitle, { color: titleColor }]}>Growth Timeline</Text>
              </View>
              <View
                style={[
                  styles.weeklyLimitYellowPill,
                  { backgroundColor: isDark ? 'rgba(245,158,11,0.22)' : '#fef08a' },
                ]}
              >
                <Text
                  style={[
                    styles.weeklyLimitYellowText,
                    { color: isDark ? '#fde68a' : '#854d0e' },
                  ]}
                >
                  Weekly Limit: {weeklyPhotoLimit} Photos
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
                <Text style={[styles.timelineLabel, { color: titleColor }]}>Add Photo</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        ) : null}

        {/* Paid Garden Advisors Glossy Banner */}
        <TouchableOpacity
          activeOpacity={0.92}
          onPress={() => {
            tap();
            router.push('/garden/advisors');
          }}
        >
          <LinearGradient
            colors={['#84cc16', '#16a34a', '#0d9488']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.advisorCard, premiumShadow('#16a34a', 'md')]}
          >
            <View style={styles.advisorTopRow}>
              <View style={styles.advisorHeadsetBox}>
                <Ionicons name="headset" size={26} color="#ffffff" />
              </View>
              <View style={styles.flexMin}>
                <Text style={styles.advisorHeading}>Need Expert Plant Help?</Text>
                <Text style={styles.advisorSub}>
                  Certified Garden Advisors • Instant Guidance
                </Text>
              </View>
              <View style={styles.getHelpWhiteBtn}>
                <Text style={styles.getHelpWhiteText}>Get Help →</Text>
              </View>
            </View>

            <View style={styles.pricingPillsRow}>
              <View style={styles.pricingPill}>
                <Ionicons name="shield-checkmark" size={13} color="#fde047" />
                <Text style={styles.pricingPillText}>Per Consult ₹99</Text>
              </View>
              <View style={styles.pricingPill}>
                <Ionicons name="ribbon" size={13} color="#fde047" />
                <Text style={styles.pricingPillText}>Monthly ₹299</Text>
              </View>
              <View style={styles.pricingPill}>
                <Ionicons name="star" size={13} color="#fde047" />
                <Text style={styles.pricingPillText}>Per Plant ₹49</Text>
              </View>
            </View>
          </LinearGradient>
        </TouchableOpacity>

        {/* Today's Care Alerts */}
        <View style={[styles.sectionCard, cardSurface, premiumShadow('#0f172a', 'sm')]}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionTitleWithIcon}>
              <Ionicons name="notifications" size={18} color="#f59e0b" />
              <Text style={[styles.sectionTitle, { color: titleColor }]}>Today's Care Alerts</Text>
            </View>
            <Text style={styles.viewAllText}>
              {alerts.filter((a) => a.completed).length}/{alerts.length} Done
            </Text>
          </View>

          {alerts.map((alert, idx) => (
            <TouchableOpacity
              key={alert.id}
              activeOpacity={0.8}
              onPress={() => toggleAlert(alert.id)}
              style={[
                styles.alertRow,
                { borderBottomColor: cardSurface.borderColor },
                idx === alerts.length - 1 && { borderBottomWidth: 0 },
              ]}
            >
              <View
                style={[
                  styles.checkbox,
                  alert.completed
                    ? { backgroundColor: '#16a34a', borderColor: '#16a34a' }
                    : { borderColor: isDark ? '#475569' : '#cbd5e1' },
                ]}
              >
                {alert.completed ? <Ionicons name="checkmark" size={14} color="#ffffff" /> : null}
              </View>
              <Text
                style={[
                  styles.alertTask,
                  { color: titleColor },
                  alert.completed && styles.strikethrough,
                ]}
              >
                {alert.task}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Add New Plant Record Modal */}
      <Modal visible={showAddModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, cardSurface]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: titleColor }]}>Add New Plant Record</Text>
              <TouchableOpacity onPress={() => setShowAddModal(false)}>
                <Ionicons name="close-circle" size={26} color={mutedColor} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 12 }}>
              <Text style={[styles.inputLabel, { color: titleColor }]}>Plant Name *</Text>
              <TextInput
                style={[styles.input, { color: titleColor, backgroundColor: subtleBg, borderColor: cardSurface.borderColor }]}
                placeholder="e.g. Red Rose, Lemon Tree, Tulsi"
                placeholderTextColor={mutedColor}
                value={formName}
                onChangeText={setFormName}
              />

              <Text style={[styles.inputLabel, { color: titleColor }]}>Category</Text>
              <View style={styles.chipWrap}>
                {CATEGORY_OPTIONS.map((c) => {
                  const active = formCategory === c.key;
                  return (
                    <TouchableOpacity
                      key={c.key}
                      onPress={() => setFormCategory(c.key)}
                      style={[
                        styles.modalChip,
                        {
                          backgroundColor: active ? c.color : subtleBg,
                          borderColor: active ? c.color : cardSurface.borderColor,
                        },
                      ]}
                    >
                      <Text style={[styles.modalChipText, { color: active ? '#ffffff' : titleColor }]}>
                        {c.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={[styles.inputLabel, { color: titleColor }]}>Space / Location</Text>
              <View style={styles.chipWrap}>
                {SPACE_OPTIONS.map((s) => {
                  const active = formSpace === s.key;
                  return (
                    <TouchableOpacity
                      key={s.key}
                      onPress={() => setFormSpace(s.key)}
                      style={[
                        styles.modalChip,
                        {
                          backgroundColor: active ? '#16a34a' : subtleBg,
                          borderColor: active ? '#16a34a' : cardSurface.borderColor,
                        },
                      ]}
                    >
                      <Text style={[styles.modalChipText, { color: active ? '#ffffff' : titleColor }]}>
                        {s.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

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
                <Text style={styles.saveBtnText}>Save Plant & Create Care Schedule</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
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
                    <Text style={{ color: '#d97706', fontSize: 11, fontFamily: FONT.extraBold }}>
                      {detailPlant.weeklyPhotosUploaded}/{weeklyPhotoLimit} This Week
                    </Text>
                  </View>

                  {detailPlant.photos.map((p) => {
                    const src = p.uri ? { uri: p.uri } : p.localSource;
                    return (
                      <View
                        key={p.id}
                        style={[styles.logItem, { backgroundColor: subtleBg, borderColor: cardSurface.borderColor }]}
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
                      </View>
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
                </ScrollView>
              </>
            ) : null}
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
    paddingTop: Platform.OS === 'ios' ? 48 : 16,
    paddingBottom: 30,
    gap: 12,
  },
  floralOverlayDesktop: {
    paddingHorizontal: SPACING.xl,
    paddingTop: 20,
    paddingBottom: 34,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    maxWidth: 1120,
    width: '100%',
    alignSelf: 'center',
  },
  brandGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandLeafCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#16a34a',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  brandTitle: {
    fontSize: 19,
    fontFamily: FONT.extraBold,
    color: '#0f172a',
    lineHeight: 21,
  },
  brandSub: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
    color: '#14532d',
  },
  bellBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  bellBadge: {
    position: 'absolute',
    top: 3,
    right: 3,
    minWidth: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: '#e11d48',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  bellBadgeText: {
    color: '#ffffff',
    fontSize: 9,
    fontFamily: FONT.extraBold,
  },
  headerMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
    maxWidth: 1120,
    width: '100%',
    alignSelf: 'center',
  },
  profileCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 210,
    paddingVertical: 8,
    paddingLeft: 8,
    paddingRight: 14,
    borderRadius: 24,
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
  locationDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#dcfce7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    paddingHorizontal: SPACING.md,
    gap: 13,
    paddingBottom: SPACING.xxl + 24,
  },
  contentDesktop: {
    paddingHorizontal: SPACING.lg,
    gap: 16,
    maxWidth: 1120,
    width: '100%',
    alignSelf: 'center',
  },
  weatherAlertCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 20,
    borderWidth: 1,
    padding: 13,
    marginTop: -18,
  },
  weatherIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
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
  addPlantCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 22,
    paddingHorizontal: 12,
    paddingVertical: 11,
    minHeight: 62,
  },
  addPlusCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPlantTitle: {
    color: '#ffffff',
    fontSize: 15,
    fontFamily: FONT.extraBold,
  },
  addPlantSub: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 10.5,
    fontFamily: FONT.medium,
    marginTop: 1,
  },
  addArrowCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanCta: {
    width: 96,
    minHeight: 62,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 6,
    gap: 3,
  },
  scanCtaText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontFamily: FONT.extraBold,
    textAlign: 'center',
  },
  sectionBlock: {
    gap: 10,
  },
  sectionCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 15,
    gap: 10,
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
    gap: 10,
  },
  plantCard: {
    flexGrow: 1,
    flexBasis: '47%',
    minWidth: 162,
    borderRadius: 18,
    borderWidth: 1,
    padding: 11,
    gap: 9,
  },
  plantCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  plantThumbImg: {
    width: 58,
    height: 58,
    borderRadius: 14,
  },
  plantThumbFallback: {
    width: 58,
    height: 58,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plantCardTitle: {
    fontSize: 14,
    fontFamily: FONT.extraBold,
  },
  plantCardVariety: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    marginTop: 1,
  },
  dateMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 3,
  },
  plantCardMeta: {
    fontSize: 11,
    fontFamily: FONT.semiBold,
  },
  plantBadgeStack: {
    gap: 5,
  },
  photoQuotaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  photoQuotaText: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
  },
  nextCarePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  nextCareText: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
  },
  spaceShortcutRow: {
    flexDirection: 'row',
    gap: 10,
  },
  spaceShortcutPill: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 42,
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
    width: 78,
    alignItems: 'center',
  },
  timelinePhoto: {
    width: 62,
    height: 62,
    borderRadius: 16,
  },
  timelineIconBox: {
    width: 62,
    height: 62,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dottedConnector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 20,
    paddingHorizontal: 3,
  },
  greenDot: {
    width: 4.5,
    height: 4.5,
    borderRadius: 2.25,
    backgroundColor: '#16a34a',
  },
  timelineLabel: {
    fontSize: 11,
    fontFamily: FONT.bold,
    marginTop: 5,
    textAlign: 'center',
  },
  timelineAddWrap: {
    width: 78,
    alignItems: 'center',
  },
  timelineAddBox: {
    width: 62,
    height: 62,
    borderRadius: 16,
    borderWidth: 2,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  advisorCard: {
    borderRadius: 22,
    padding: 15,
    gap: 12,
  },
  advisorTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  advisorHeadsetBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  advisorHeading: {
    color: '#ffffff',
    fontSize: 16,
    fontFamily: FONT.extraBold,
  },
  advisorSub: {
    color: 'rgba(255,255,255,0.92)',
    fontSize: 11.5,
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
