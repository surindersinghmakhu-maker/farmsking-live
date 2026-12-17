import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from '@/src/utils/haptics';
import * as ImagePicker from 'expo-image-picker';
import * as SecureStore from 'expo-secure-store';
import { FONT, RADIUS, premiumShadow } from '@/constants/theme';
import { useAuth } from '@/src/store/auth-context';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { usePullToRefresh } from '@/src/hooks/usePullToRefresh';
import {
  useAddCareSchedule,
  useAddPlant,
  useAddStandalonePlant,
  useAllPlants,
  useCareTasks,
  useCompleteCareTask,
  useCreateGarden,
  useDeletePlant,
  useLogPlantHealth,
  useMyGardens,
  useUpdatePlant,
} from '@/src/hooks/useGardens';
import { uploadPhoto } from '@/src/api/uploads.api';
import { showAlert } from '@/src/utils/crossPlatformAlert';
import { GardenType, Plant, PlantCareType } from '@/src/api/gardens.api';
import {
  scheduleCareTaskReminder,
  syncCareTaskReminders,
} from '@/src/utils/gardenReminders';
import { scanPlantPhotoWithAi, scanExistingPlantPhoto } from '@/src/utils/plantAiScan';
import { attachLifeTagToNotes, computePlantExpiryIso } from '@/src/utils/plantLifespan';
import { showAppToast } from '@/src/components/GlobalToastHost';
import { GardenHeader } from '@/components/garden/GardenHeader';
import { GardenMainTab, GardenSegmentedTabs } from '@/components/garden/GardenSegmentedTabs';
import { GardenTaskItem, GardenTodayTasksCard } from '@/components/garden/GardenTodayTasksCard';
import { GardenPlantCard } from '@/components/garden/GardenPlantCard';
import {
  AddCareTaskModal,
  AddPlantCategory,
  AddPlantModal,
  AddSpaceModal,
  FinishPlantModal,
  PastPlantingEntry,
  PastPlantingsModal,
  PlantDetailModal,
} from '@/components/garden/GardenModals';

const tap = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};

const getLocalTodayIso = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

const isTreePlant = (plant: Plant): boolean => {
  const text = `${plant?.name ?? ''} ${plant?.species ?? ''} ${plant?.healthNotes ?? ''}`.toLowerCase();
  return (
    text.includes('tree') ||
    text.includes('mango') ||
    text.includes('guava') ||
    text.includes('neem') ||
    text.includes('lemon') ||
    text.includes('amla') ||
    text.includes('papaya') ||
    text.includes('banana') ||
    text.includes('palm')
  );
};

export default function GardensScreen() {
  const { refreshing, onRefresh } = usePullToRefresh();
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const { colors, isDark } = useExecutiveTheme();

  const titleColor = isDark ? '#f8fafc' : '#0f172a';
  const mutedColor = isDark ? '#94a3b8' : '#64748b';
  const cardBg = isDark ? '#111827' : '#ffffff';
  const cardBorder = isDark ? 'rgba(255,255,255,0.09)' : '#e2e8f0';

  const { user } = useAuth();
  const { data: gardens = [], isLoading: isGardensLoading } = useMyGardens();
  const { data: allPlants = [], isLoading: isPlantsLoading } = useAllPlants();
  const { data: careTasks = [] } = useCareTasks(false);

  const createGarden = useCreateGarden();
  const addPlantToGarden = useAddPlant();
  const addStandalonePlant = useAddStandalonePlant();
  const updatePlant = useUpdatePlant();
  const deletePlant = useDeletePlant();
  const logPlantHealth = useLogPlantHealth();
  const addCareSchedule = useAddCareSchedule();
  const completeCareTask = useCompleteCareTask();
  const [isUploadingGalleryPhoto, setIsUploadingGalleryPhoto] = useState(false);

  const [activeTab, setActiveTab] = useState<GardenMainTab>('PLANTS');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal states
  const [showAddPlant, setShowAddPlant] = useState(false);
  const [showAddSpace, setShowAddSpace] = useState(false);
  const [showAddTask, setShowAddTask] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [detailPlant, setDetailPlant] = useState<Plant | null>(null);
  const [finishPlant, setFinishPlant] = useState<Plant | null>(null);

  // Add Plant form
  const [plantCategory, setPlantCategory] = useState<AddPlantCategory>('PLANT');
  const [newPlantPhotoUri, setNewPlantPhotoUri] = useState<string | null>(null);
  const [newPlantPhotoStamp, setNewPlantPhotoStamp] = useState<string | null>(null);
  const [plantedDateIso, setPlantedDateIso] = useState(() => new Date().toISOString().slice(0, 10));
  const [plantName, setPlantName] = useState('');
  const [plantVariety, setPlantVariety] = useState('');
  const [targetGardenId, setTargetGardenId] = useState('');
  const [potSize, setPotSize] = useState('10');
  const [selectedPotType, setSelectedPotType] = useState('Ceramic');
  const [lifespanDays, setLifespanDays] = useState('');
  const [treePlantingMode, setTreePlantingMode] = useState('Ground');
  const [sunlight, setSunlight] = useState('Full Sun');
  const [treeHeightNote, setTreeHeightNote] = useState('');
  const [gardenType, setGardenType] = useState<GardenType>('BALCONY');
  const [gardenArea, setGardenArea] = useState('');
  const [wateringSource, setWateringSource] = useState('Tap');
  const [gardenLocation, setGardenLocation] = useState('');
  const [isScanningPlant, setIsScanningPlant] = useState(false);
  const [isSubmittingPlant, setIsSubmittingPlant] = useState(false);

  // Add Space form
  const [spaceName, setSpaceName] = useState('');
  const [spaceType, setSpaceType] = useState<GardenType>('BALCONY');
  const [spaceLocation, setSpaceLocation] = useState('');
  const [isSubmittingSpace, setIsSubmittingSpace] = useState(false);

  // Add Task form
  const [taskPlantId, setTaskPlantId] = useState('');
  const [taskCareType, setTaskCareType] = useState<PlantCareType>('WATERING');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskIntervalDays, setTaskIntervalDays] = useState('3');
  const [isSubmittingTask, setIsSubmittingTask] = useState(false);

  // Finish Reason form + Past history
  const [finishReason, setFinishReason] = useState('');
  const [finishNote, setFinishNote] = useState('');
  const [finishedIds, setFinishedIds] = useState<Set<string>>(() => new Set());
  const [pastPlantings, setPastPlantings] = useState<PastPlantingEntry[]>([]);

  useEffect(() => {
    const t = String(params.tab || '').toUpperCase();
    if (t === 'TREE') setActiveTab('TREES');
    else if (t === 'GARDEN') setActiveTab('SPACES');
    else if (t === 'SINGLE_PLANT') setActiveTab('PLANTS');
  }, [params.tab]);

  useEffect(() => {
    if (!user?.id || isPlantsLoading || allPlants.length > 0) return;
    const seedKey = `fk_demo_rose_seeded_${user.id}`;
    let cancelled = false;
    (async () => {
      try {
        const alreadySeeded =
          Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage
            ? window.localStorage.getItem(seedKey)
            : await SecureStore.getItemAsync(seedKey);
        if (alreadySeeded === 'true' || cancelled) return;
        if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(seedKey, 'true');
        } else {
          await SecureStore.setItemAsync(seedKey, 'true');
        }
        await addStandalonePlant.mutateAsync({
          name: 'Red Rose',
          species: 'Flowering',
          potSizeInches: 12,
          potType: 'Clay Pot',
          healthNotes: 'Starter demo plant. Keep in morning sunlight.',
        });
      } catch {
        // Ignore auto-seed errors offline
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id, isPlantsLoading, allPlants.length]);

  const resizeWebImageIfNeeded = async (uri: string): Promise<string> => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return uri;
    return new Promise((resolve) => {
      const img = new window.Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const maxDim = 1080;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(uri);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.75));
      };
      img.onerror = () => resolve(uri);
      img.src = uri;
    });
  };

  const handleUploadPlantGalleryPhoto = async (plant: Plant, source: 'camera' | 'gallery') => {
    try {
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          notifyAlert('Please allow camera access to take a live plant photo.', 'Permission Needed');
          return;
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          notifyAlert('Please allow photo library access to select a plant photo.', 'Permission Needed');
          return;
        }
      }

      const result =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync({
              mediaTypes: ['images'],
              allowsEditing: true,
              quality: 0.72,
            })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ['images'],
              allowsEditing: true,
              quality: 0.72,
            });

      if (result.canceled || !result.assets?.[0]?.uri) return;
      setIsUploadingGalleryPhoto(true);
      const optimizedUri = await resizeWebImageIfNeeded(result.assets[0].uri);
      const uploaded = await uploadPhoto(optimizedUri);
      await logPlantHealth.mutateAsync({
        plantId: plant.id,
        photoUrl: uploaded.fileUrl,
        conditionStatus: 'HEALTHY',
        notes: 'Growth gallery photo',
      });
      showAppToast('Photo added to plant gallery!', 'success');
    } catch {
      notifyAlert('Could not upload photo right now. Please try again.', 'Upload Failed');
    } finally {
      setIsUploadingGalleryPhoto(false);
    }
  };

  const handleSavePlantEdit = async (
    plant: Plant,
    updates: { name: string; species?: string; potSizeInches?: number; potType?: string; healthNotes?: string },
  ) => {
    try {
      const updated = await updatePlant.mutateAsync({ id: plant.id, payload: updates });
      setDetailPlant(updated);
      showAppToast('Plant details updated!', 'success');
    } catch {
      notifyAlert('Could not update plant details.', 'Error');
    }
  };

  const handleDeletePlant = (plant: Plant) => {
    showAlert(
      'Delete Planting?',
      `Permanently delete "${plant.name}"? (Only allowed within 5 days of planting.)`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deletePlant.mutateAsync(plant.id);
              setDetailPlant(null);
              showAppToast(`"${plant.name}" deleted.`, 'info');
            } catch (err: any) {
              const msg = err?.response?.data?.message || 'Could not delete planting.';
              notifyAlert(msg, 'Delete Not Allowed');
            }
          },
        },
      ],
    );
  };

  const notifyAlert = (msg: string, title = 'Notice') => {
    if (Platform.OS === 'web') showAppToast(msg, 'info');
    else Alert.alert(title, msg);
  };

  const activeAllPlants = useMemo(
    () => allPlants.filter((p) => !finishedIds.has(p.id)),
    [allPlants, finishedIds],
  );
  const regularPlants = useMemo(() => activeAllPlants.filter((p) => !isTreePlant(p)), [activeAllPlants]);
  const treePlants = useMemo(() => activeAllPlants.filter((p) => isTreePlant(p)), [activeAllPlants]);

  const activeTasks: GardenTaskItem[] = useMemo(() => {
    return careTasks
      .filter((t) => t.isReminderActive !== false)
      .map((t) => ({
        id: t.id,
        isApi: true,
        plantingName: t.plant?.name || 'My Plant',
        title: t.title || 'Care Task',
        careType: t.careType,
        dueDateIso: String(t.nextDueDate || '').slice(0, 10) || getLocalTodayIso(),
        isConsultantPrescribed: Boolean((t as any).prescribedByAdvisorId || (t as any).advisorId),
      }))
      .sort((a, b) => a.dueDateIso.localeCompare(b.dueDateIso));
  }, [careTasks]);

  useEffect(() => {
    if (activeTasks.length === 0) return;
    syncCareTaskReminders(
      activeTasks.map((t) => ({
        taskId: t.id,
        title: t.title,
        plantingName: t.plantingName,
        dateIso: t.dueDateIso,
        timeHHmm: '07:30',
        isConsultantPrescribed: Boolean((t as any).isConsultantPrescribed),
      })),
    ).catch(() => {});
  }, [activeTasks]);

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = activeTab === 'TREES' ? treePlants : regularPlants;
    if (!q) return list;
    return list.filter((p) =>
      `${p.name} ${p.species || ''} ${p.variety || ''} ${p.garden?.name || p.locationType || ''}`
        .toLowerCase()
        .includes(q),
    );
  }, [activeTab, regularPlants, treePlants, searchQuery]);

  const filteredSpaces = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return gardens;
    return gardens.filter((g) => `${g.name} ${g.gardenType} ${g.location || ''}`.toLowerCase().includes(q));
  }, [gardens, searchQuery]);

  const handleAiScan = async (source: 'camera' | 'gallery') => {
    if (isScanningPlant) return;
    setIsScanningPlant(true);
    try {
      const identified = newPlantPhotoUri
        ? await scanExistingPlantPhoto(newPlantPhotoUri)
        : await scanPlantPhotoWithAi(source);
      if (!identified) return;
      if ('uri' in identified && typeof identified.uri === 'string' && !newPlantPhotoUri) {
        setNewPlantPhotoUri(identified.uri);
      }
      if (identified.commonName) setPlantName(identified.commonName);
      if (identified.species) setPlantVariety(identified.species);
      if (identified.commonName) {
        showAppToast(`Identified: ${identified.commonName}`, 'success');
      } else {
        notifyAlert('Could not identify automatically. Please enter name.', 'AI Scan');
      }
    } catch (err: any) {
      if (err?.message === 'CAMERA_PERMISSION_DENIED') {
        notifyAlert('Please allow camera access.', 'Permission Needed');
      } else if (err?.message === 'GALLERY_PERMISSION_DENIED') {
        notifyAlert('Please allow gallery access.', 'Permission Needed');
      } else {
        notifyAlert('Could not scan photo right now.', 'Scan Failed');
      }
    } finally {
      setIsScanningPlant(false);
    }
  };

  const handlePickAddPlantPhoto = async (source: 'camera' | 'gallery') => {
    try {
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          notifyAlert('Please allow camera access to take a live plant photo.', 'Permission Needed');
          return;
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          notifyAlert('Please allow photo library access to pick a plant photo.', 'Permission Needed');
          return;
        }
      }

      const result =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync({
              mediaTypes: ['images'],
              allowsEditing: true,
              quality: 0.72,
            })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ['images'],
              allowsEditing: true,
              quality: 0.72,
            });

      if (result.canceled || !result.assets?.[0]?.uri) return;
      const optimizedUri = await resizeWebImageIfNeeded(result.assets[0].uri);
      const now = new Date();
      const stamp = `${now.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })} • ${now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}`;
      setNewPlantPhotoUri(optimizedUri);
      setNewPlantPhotoStamp(stamp);
    } catch {
      notifyAlert('Could not capture photo right now.', 'Photo Error');
    }
  };

  const handleSavePlant = async () => {
    if (!newPlantPhotoUri) {
      notifyAlert('Please add a photo (Live or Upload).', 'Photo Required');
      return;
    }
    if (!plantName.trim()) {
      notifyAlert('Please enter a name.', 'Name Required');
      return;
    }
    setIsSubmittingPlant(true);
    try {
      const uploaded = await uploadPhoto(newPlantPhotoUri);
      const uploadedPhotoUrl = uploaded.fileUrl;

      if (plantCategory === 'GARDEN') {
        await createGarden.mutateAsync({
          name: plantName.trim(),
          gardenType,
          area: gardenArea.trim() ? parseFloat(gardenArea) : undefined,
          sunlightExposure: sunlight || undefined,
          wateringSource: wateringSource || undefined,
          location: gardenLocation.trim() || undefined,
        });
        setShowAddPlant(false);
        setPlantCategory('PLANT');
        setNewPlantPhotoUri(null);
        setNewPlantPhotoStamp(null);
        setPlantName('');
        setGardenArea('');
        setGardenLocation('');
        showAppToast('Garden added!', 'success');
        return;
      }

      const resolvedGardenId = targetGardenId || undefined;
      let resolvedSpecies = plantVariety.trim() || undefined;
      if (plantCategory === 'TREE' && !String(resolvedSpecies || '').toLowerCase().includes('tree')) {
        resolvedSpecies = resolvedSpecies ? `${resolvedSpecies} Tree` : 'Tree';
      }

      const extraNotes =
        plantCategory === 'TREE'
          ? [`Mode: ${treePlantingMode}`, `Sunlight: ${sunlight}`, treeHeightNote.trim() ? `Size: ${treeHeightNote.trim()}` : '']
              .filter(Boolean)
              .join(' | ')
          : undefined;
      const expiryIso = plantCategory === 'PLANT' ? computePlantExpiryIso(lifespanDays) : null;
      const payload = {
        name: plantName.trim(),
        species: resolvedSpecies,
        category: plantCategory,
        plantingType: plantCategory === 'TREE' ? treePlantingMode : selectedPotType,
        photoUrl: uploadedPhotoUrl,
        plantedDate: plantedDateIso ? `${plantedDateIso}T09:00:00.000Z` : undefined,
        potSizeInches: plantCategory === 'PLANT' && potSize ? parseFloat(potSize) : undefined,
        potType: plantCategory === 'PLANT' ? selectedPotType : undefined,
        gardenId: resolvedGardenId,
        healthNotes: attachLifeTagToNotes(extraNotes, expiryIso ?? undefined),
      };
      let createdPlant: Plant;
      if (resolvedGardenId) {
        createdPlant = await addPlantToGarden.mutateAsync({ gardenId: resolvedGardenId, payload });
      } else {
        createdPlant = await addStandalonePlant.mutateAsync(payload);
      }

      // Auto-create initial watering reminder for new planting
      try {
        const intervalDays = plantCategory === 'TREE' ? 5 : 2;
        const nextDue = new Date(Date.now() + intervalDays * 86400000).toISOString();
        await addCareSchedule.mutateAsync({
          plantId: createdPlant.id,
          careType: 'WATERING',
          title: `Water ${createdPlant.name}`,
          intervalDays,
          nextDueDate: nextDue,
        });
      } catch {}

      setShowAddPlant(false);
      setPlantCategory('PLANT');
      setNewPlantPhotoUri(null);
      setNewPlantPhotoStamp(null);
      setPlantedDateIso(new Date().toISOString().slice(0, 10));
      setPlantName('');
      setPlantVariety('');
      setTargetGardenId('');
      setLifespanDays('');
      setTreeHeightNote('');
      showAppToast(plantCategory === 'TREE' ? 'Tree added!' : 'Plant added!', 'success');
    } catch {
      notifyAlert('Could not save. Please try again.', 'Error');
    } finally {
      setIsSubmittingPlant(false);
    }
  };

  const handleSaveSpace = async () => {
    if (!spaceName.trim()) {
      notifyAlert('Please enter a space name.', 'Name Required');
      return;
    }
    setIsSubmittingSpace(true);
    try {
      await createGarden.mutateAsync({
        name: spaceName.trim(),
        gardenType: spaceType,
        location: spaceLocation.trim() || undefined,
      });
      setShowAddSpace(false);
      setSpaceName('');
      setSpaceLocation('');
      showAppToast('Space added!', 'success');
    } catch {
      notifyAlert('Could not save space. Please try again.', 'Error');
    } finally {
      setIsSubmittingSpace(false);
    }
  };

  const handleSaveTask = async () => {
    if (!taskPlantId) {
      notifyAlert('Please select a plant.', 'Plant Required');
      return;
    }
    setIsSubmittingTask(true);
    try {
      const days = Math.max(1, parseInt(taskIntervalDays, 10) || 3);
      const title = taskTitle.trim() || `${taskCareType.replace('_', ' ')} Routine`;
      const plantObj = activeAllPlants.find((p) => p.id === taskPlantId);
      await addCareSchedule.mutateAsync({
        plantId: taskPlantId,
        careType: taskCareType,
        title,
        intervalDays: days,
        nextDueDate: new Date().toISOString(),
      });
      scheduleCareTaskReminder({
        taskId: `plant-sched-${Date.now()}`,
        title,
        plantingName: plantObj?.name || 'My Plant',
        dateIso: getLocalTodayIso(),
        timeHHmm: '07:30',
        source: 'garden_user_demand',
      }).catch(() => {});
      setShowAddTask(false);
      setTaskTitle('');
      showAppToast('Care task saved!', 'success');
    } catch {
      notifyAlert('Could not save care task.', 'Error');
    } finally {
      setIsSubmittingTask(false);
    }
  };

  const handleDoneTask = async (task: GardenTaskItem) => {
    tap();
    try {
      if (task.isApi) {
        await completeCareTask.mutateAsync(task.id);
      }
      showAppToast('Task done!', 'success');
    } catch {
      notifyAlert('Could not update task.', 'Error');
    }
  };

  const handleConfirmFinish = () => {
    if (!finishPlant) return;
    if (!finishReason) {
      notifyAlert('Please select a reason.', 'Reason Required');
      return;
    }
    const reasonText = finishNote.trim() ? `${finishReason} — ${finishNote.trim()}` : finishReason;
    setFinishedIds((prev) => {
      const next = new Set(prev);
      next.add(finishPlant.id);
      return next;
    });
    setPastPlantings((prev) => [
      {
        id: `past-${finishPlant.id}-${Date.now()}`,
        name: finishPlant.name,
        category: isTreePlant(finishPlant) ? 'Tree' : 'Plant',
        endedDate: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
        note: reasonText,
      },
      ...prev,
    ]);
    showAppToast(`${finishPlant.name} moved to History`, 'success');
    setFinishPlant(null);
    setFinishReason('');
    setFinishNote('');
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]} edges={['top']}>
      <GardenHeader
        activeCount={activeAllPlants.length}
        dueTasksCount={activeTasks.length}
        onAddPress={() => {
          tap();
          setPlantCategory(activeTab === 'TREES' ? 'TREE' : activeTab === 'SPACES' ? 'GARDEN' : 'PLANT');
          setShowAddPlant(true);
        }}
        onAccountsPress={() => {
          tap();
          router.push('/garden/expenses' as any);
        }}
      />

      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={styles.scrollBody}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.inner}>
          <GardenSegmentedTabs
            activeTab={activeTab}
            onSelect={(t) => {
              tap();
              setActiveTab(t);
            }}
            counts={{
              plants: regularPlants.length,
              trees: treePlants.length,
              spaces: gardens.length,
            }}
            isDark={isDark}
          />

          <GardenTodayTasksCard
            tasks={activeTasks}
            onDone={handleDoneTask}
            onAddTask={() => {
              tap();
              if (!taskPlantId && activeAllPlants[0]?.id) setTaskPlantId(activeAllPlants[0].id);
              setShowAddTask(true);
            }}
            isDark={isDark}
            titleColor={titleColor}
            mutedColor={mutedColor}
          />

          {/* Search & List Header */}
          <View style={styles.listHeader}>
            <Text style={[styles.sectionTitle, { color: titleColor }]}>
              {activeTab === 'PLANTS' ? 'MY PLANTS' : activeTab === 'TREES' ? 'MY TREES' : 'MY SPACES'}
            </Text>
            <View style={[styles.searchBox, { backgroundColor: cardBg, borderColor: cardBorder }]}>
              <Ionicons name="search" size={15} color={mutedColor} />
              <TextInput
                style={[styles.searchInput, { color: titleColor }]}
                placeholder="Search..."
                placeholderTextColor={mutedColor}
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
            </View>
          </View>

          {isPlantsLoading || isGardensLoading ? (
            <ActivityIndicator color="#16a34a" style={{ marginVertical: 28 }} />
          ) : activeTab === 'SPACES' ? (
            filteredSpaces.length === 0 ? (
              <View style={[styles.emptyCard, { backgroundColor: cardBg, borderColor: cardBorder }]}>
                <Ionicons name="home-outline" size={30} color={mutedColor} />
                <Text style={[styles.emptyTitle, { color: titleColor }]}>No Spaces Yet</Text>
                <Text style={[styles.emptySub, { color: mutedColor }]}>
                  Add your balcony, terrace, or backyard space.
                </Text>
                <TouchableOpacity onPress={() => setShowAddSpace(true)} style={styles.emptyBtn}>
                  <Text style={styles.emptyBtnText}>+ Add Space</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.cardsList}>
                {filteredSpaces.map((g) => (
                  <TouchableOpacity
                    key={g.id}
                    activeOpacity={0.86}
                    onPress={() => router.push(`/garden/${g.id}` as any)}
                    style={[styles.spaceCard, { backgroundColor: cardBg, borderColor: cardBorder }, premiumShadow('#0f172a', 'xs')]}
                  >
                    <View style={styles.spaceIcon}>
                      <Ionicons name="leaf" size={20} color="#16a34a" />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[styles.spaceName, { color: titleColor }]} numberOfLines={1}>
                        {g.name}
                      </Text>
                      <Text style={[styles.spaceMeta, { color: mutedColor }]} numberOfLines={1}>
                        {g.gardenType.replace('_', ' ')} • {g.location || 'Home'}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={mutedColor} />
                  </TouchableOpacity>
                ))}
              </View>
            )
          ) : filteredList.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: cardBg, borderColor: cardBorder }]}>
              <Ionicons name="flower-outline" size={30} color={mutedColor} />
              <Text style={[styles.emptyTitle, { color: titleColor }]}>
                {activeTab === 'TREES' ? 'No Trees Yet' : 'No Plants Yet'}
              </Text>
              <Text style={[styles.emptySub, { color: mutedColor }]}>
                Tap + Add to register a plant or scan with AI.
              </Text>
              <TouchableOpacity onPress={() => setShowAddPlant(true)} style={styles.emptyBtn}>
                <Text style={styles.emptyBtnText}>+ Add Plant</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.cardsList}>
              {filteredList.map((plant) => (
                <GardenPlantCard
                  key={plant.id}
                  plant={plant}
                  isTree={activeTab === 'TREES'}
                  onPress={(pl) => {
                    tap();
                    setDetailPlant(pl);
                  }}
                  isDark={isDark}
                  titleColor={titleColor}
                  mutedColor={mutedColor}
                />
              ))}
            </View>
          )}

          {/* Compact Quick Action Strip */}
          <View style={styles.quickStrip}>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => router.push('/crop-disease-scanner' as any)}
              style={[styles.quickBtn, { backgroundColor: cardBg, borderColor: cardBorder }]}
            >
              <Ionicons name="camera" size={16} color="#e11d48" />
              <Text style={[styles.quickText, { color: titleColor }]}>AI Scan</Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => router.push('/garden/expenses' as any)}
              style={[styles.quickBtn, { backgroundColor: cardBg, borderColor: cardBorder }]}
            >
              <Ionicons name="wallet-outline" size={16} color="#16a34a" />
              <Text style={[styles.quickText, { color: titleColor }]}>Accounts</Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => setShowHistory(true)}
              style={[styles.quickBtn, { backgroundColor: cardBg, borderColor: cardBorder }]}
            >
              <Ionicons name="time-outline" size={16} color="#0284c7" />
              <Text style={[styles.quickText, { color: titleColor }]}>History ({pastPlantings.length})</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>

      {/* Modals */}
      <AddPlantModal
        visible={showAddPlant}
        onClose={() => setShowAddPlant(false)}
        gardens={gardens}
        plantCategory={plantCategory}
        setPlantCategory={setPlantCategory}
        photoUri={newPlantPhotoUri}
        photoTimestamp={newPlantPhotoStamp}
        onPickPhoto={handlePickAddPlantPhoto}
        onClearPhoto={() => {
          setNewPlantPhotoUri(null);
          setNewPlantPhotoStamp(null);
        }}
        plantedDateIso={plantedDateIso}
        setPlantedDateIso={setPlantedDateIso}
        plantName={plantName}
        setPlantName={setPlantName}
        plantVariety={plantVariety}
        setPlantVariety={setPlantVariety}
        targetGardenId={targetGardenId}
        setTargetGardenId={setTargetGardenId}
        potSize={potSize}
        setPotSize={setPotSize}
        selectedPotType={selectedPotType}
        setSelectedPotType={setSelectedPotType}
        lifespanDays={lifespanDays}
        setLifespanDays={setLifespanDays}
        treePlantingMode={treePlantingMode}
        setTreePlantingMode={setTreePlantingMode}
        sunlight={sunlight}
        setSunlight={setSunlight}
        treeHeightNote={treeHeightNote}
        setTreeHeightNote={setTreeHeightNote}
        gardenType={gardenType}
        setGardenType={setGardenType}
        gardenArea={gardenArea}
        setGardenArea={setGardenArea}
        wateringSource={wateringSource}
        setWateringSource={setWateringSource}
        gardenLocation={gardenLocation}
        setGardenLocation={setGardenLocation}
        isScanning={isScanningPlant}
        onAiScan={handleAiScan}
        isSubmitting={isSubmittingPlant}
        onSubmit={handleSavePlant}
        isDark={isDark}
        titleColor={titleColor}
        mutedColor={mutedColor}
      />

      <AddSpaceModal
        visible={showAddSpace}
        onClose={() => setShowAddSpace(false)}
        name={spaceName}
        setName={setSpaceName}
        gardenType={spaceType}
        setGardenType={setSpaceType}
        location={spaceLocation}
        setLocation={setSpaceLocation}
        isSubmitting={isSubmittingSpace}
        onSubmit={handleSaveSpace}
        isDark={isDark}
        titleColor={titleColor}
        mutedColor={mutedColor}
      />

      <AddCareTaskModal
        visible={showAddTask}
        onClose={() => setShowAddTask(false)}
        plants={activeAllPlants}
        plantId={taskPlantId}
        setPlantId={setTaskPlantId}
        careType={taskCareType}
        setCareType={setTaskCareType}
        title={taskTitle}
        setTitle={setTaskTitle}
        intervalDays={taskIntervalDays}
        setIntervalDays={setTaskIntervalDays}
        isSubmitting={isSubmittingTask}
        onSubmit={handleSaveTask}
        isDark={isDark}
        titleColor={titleColor}
        mutedColor={mutedColor}
      />

      <PlantDetailModal
        plant={detailPlant}
        onClose={() => setDetailPlant(null)}
        onAddTask={(pl) => {
          setTaskPlantId(pl.id);
          setShowAddTask(true);
        }}
        onFinishPlant={(pl) => {
          setFinishReason('');
          setFinishNote('');
          setFinishPlant(pl);
        }}
        onSaveEdit={handleSavePlantEdit}
        onDeletePlant={handleDeletePlant}
        onUploadPhoto={handleUploadPlantGalleryPhoto}
        isUploadingPhoto={isUploadingGalleryPhoto}
        isDark={isDark}
        titleColor={titleColor}
        mutedColor={mutedColor}
      />

      <FinishPlantModal
        plant={finishPlant}
        onClose={() => setFinishPlant(null)}
        reason={finishReason}
        setReason={setFinishReason}
        note={finishNote}
        setNote={setFinishNote}
        onConfirm={handleConfirmFinish}
        isDark={isDark}
        titleColor={titleColor}
        mutedColor={mutedColor}
      />

      <PastPlantingsModal
        visible={showHistory}
        onClose={() => setShowHistory(false)}
        items={pastPlantings}
        isDark={isDark}
        titleColor={titleColor}
        mutedColor={mutedColor}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollBody: {
    padding: 14,
    paddingBottom: 110,
  },
  inner: {
    maxWidth: 1040,
    width: '100%',
    alignSelf: 'center',
    gap: 14,
  },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  sectionTitle: {
    fontSize: 12.5,
    fontFamily: FONT.extraBold,
    letterSpacing: 0.4,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    minHeight: 38,
    width: 170,
    gap: 6,
  },
  searchInput: {
    flex: 1,
    fontSize: 12.5,
    fontFamily: FONT.medium,
    paddingVertical: 4,
  },
  cardsList: {
    gap: 10,
  },
  spaceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    minHeight: 68,
  },
  spaceIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(22,163,74,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  spaceName: {
    fontSize: 14.5,
    fontFamily: FONT.extraBold,
  },
  spaceMeta: {
    fontSize: 12,
    fontFamily: FONT.medium,
    marginTop: 2,
  },
  emptyCard: {
    padding: 24,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: {
    fontSize: 15,
    fontFamily: FONT.extraBold,
  },
  emptySub: {
    fontSize: 12.5,
    fontFamily: FONT.medium,
    textAlign: 'center',
  },
  emptyBtn: {
    marginTop: 6,
    minHeight: 42,
    paddingHorizontal: 18,
    borderRadius: 999,
    backgroundColor: '#16a34a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBtnText: {
    fontSize: 13,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
  quickStrip: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 2,
  },
  quickBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 8,
  },
  quickText: {
    fontSize: 12,
    fontFamily: FONT.bold,
  },
});
