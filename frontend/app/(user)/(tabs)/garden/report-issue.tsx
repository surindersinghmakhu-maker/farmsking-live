import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RoleThemes } from '@/constants/Colors';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { useAllPlants, useGardenPlants, useLogPlantHealth } from '@/src/hooks/useGardens';
import { uploadPhoto } from '@/src/api/uploads.api';
import { resolveMediaUrl } from '@/src/api/client';
import { usePullToRefresh } from '@/src/hooks/usePullToRefresh';
import { showToastError, showToastSuccess } from '@/src/components/GlobalToastHost';

const theme = RoleThemes.GARDENER;

export default function ReportIssueScreen() {
  const { refreshing, onRefresh } = usePullToRefresh();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { gardenId } = useLocalSearchParams<{ gardenId?: string }>();

  const { data: gardenPlants, isLoading: isGardenPlantsLoading } = useGardenPlants(gardenId || '');
  const { data: allPlants, isLoading: isAllPlantsLoading } = useAllPlants();
  const logPlantHealth = useLogPlantHealth();

  const plants = useMemo(() => {
    if (gardenId && Array.isArray(gardenPlants) && gardenPlants.length > 0) {
      return gardenPlants;
    }
    return Array.isArray(allPlants) ? allPlants : [];
  }, [gardenId, gardenPlants, allPlants]);

  const isPlantsLoading = gardenId ? isGardenPlantsLoading : isAllPlantsLoading;

  const [selectedPlantId, setSelectedPlantId] = useState<string | null>(null);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const notifyPermission = (msg: string) => {
    showToastError(msg, 'Permission Required');
    if (Platform.OS !== 'web') {
      Alert.alert('Permission Needed', msg);
    }
  };

  const handlePickImage = async (useCamera: boolean) => {
    try {
      let result;
      if (useCamera) {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== 'granted') return notifyPermission('Please allow camera permission to take a plant photo.');
        result = await ImagePicker.launchCameraAsync({
          mediaTypes: ImagePicker.MediaTypeOptions.Images,
          quality: 0.8,
        });
      } else {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== 'granted') return notifyPermission('Please allow gallery permission to select a photo.');
        result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ImagePicker.MediaTypeOptions.Images,
          quality: 0.8,
        });
      }

      if (!result.canceled && result.assets?.[0]?.uri) {
        setPhotoUri(result.assets[0].uri);
      }
    } catch {
      showToastError('Could not select photo. Please try again.', 'Image Error');
    }
  };

  const handleSubmit = async () => {
    if (!selectedPlantId) {
      showToastError('Please select a plant.', 'Missing Selection');
      return;
    }
    if (!photoUri) {
      showToastError('Please add a clear photo of the issue.', 'Photo Required');
      return;
    }

    setIsSubmitting(true);
    try {
      const uploaded = await uploadPhoto(photoUri);
      const uploadedUrl = resolveMediaUrl(uploaded.fileUrl) || uploaded.fileUrl;
      await logPlantHealth.mutateAsync({
        plantId: selectedPlantId,
        photoUrl: uploadedUrl,
        conditionStatus: 'NEEDS_ATTENTION',
        notes: description.trim() || 'Health issue reported by gardener.',
      });
      showToastSuccess('Plant issue logged and sent to your advisor.');
      router.back();
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Could not upload issue. Please try again.';
      showToastError(Array.isArray(msg) ? msg.join(', ') : String(msg), 'Submission Failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={[theme.primary, '#0f172a']}
        style={[styles.header, { paddingTop: Math.max(insets.top, 12) + 12 }]}
      >
        <View style={styles.headerTop}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color="#ffffff" />
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1}>Report a Plant Issue</Text>
          <View style={{ width: 40 }} />
        </View>
        <Text style={styles.headerSubtitle}>Send a photo and notes to your Garden Advisor</Text>
      </LinearGradient>

      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={[styles.scrollBody, { paddingBottom: Math.max(insets.bottom, 16) + 96 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>1. Which plant has an issue? *</Text>
          {isPlantsLoading ? (
            <ActivityIndicator color={theme.primary} />
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: SPACING.sm }}>
              {plants.length > 0 ? (
                plants.map((p) => (
                  <TouchableOpacity
                    key={p.id}
                    style={[styles.plantPill, selectedPlantId === p.id && styles.plantPillActive]}
                    onPress={() => setSelectedPlantId(p.id)}
                  >
                    <Ionicons name="leaf" size={16} color={selectedPlantId === p.id ? '#ffffff' : theme.primary} />
                    <Text style={[styles.plantPillText, selectedPlantId === p.id && styles.plantPillTextActive]} numberOfLines={1}>
                      {p.name}
                    </Text>
                  </TouchableOpacity>
                ))
              ) : (
                <Text style={styles.noPlantsText}>No plants found. Please add a plant in your garden first.</Text>
              )}
            </ScrollView>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionLabel}>2. Upload clear photo of the disease *</Text>
          {photoUri ? (
            <View style={styles.photoPreviewContainer}>
              <Image source={{ uri: photoUri }} style={styles.photoPreview} />
              <TouchableOpacity style={styles.removePhotoBtn} onPress={() => setPhotoUri(null)}>
                <Ionicons name="trash" size={20} color="#ffffff" />
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.photoButtonsRow}>
              <TouchableOpacity style={styles.photoBtn} onPress={() => handlePickImage(true)}>
                <Ionicons name="camera" size={24} color={theme.primary} />
                <Text style={styles.photoBtnText}>Open Camera</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.photoBtn} onPress={() => handlePickImage(false)}>
                <Ionicons name="images" size={24} color={theme.primary} />
                <Text style={styles.photoBtnText}>Gallery</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionLabel}>3. Describe the problem</Text>
          <TextInput
            style={styles.textInput}
            placeholder="e.g. Leaves are turning yellow or spotting..."
            placeholderTextColor="#94a3b8"
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            value={description}
            onChangeText={setDescription}
          />
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) + 6 }, premiumShadow('#0f172a', 'md')]}>
        <TouchableOpacity
          style={[styles.submitBtn, (!selectedPlantId || !photoUri || isSubmitting) && styles.submitBtnDisabled]}
          onPress={handleSubmit}
          disabled={!selectedPlantId || !photoUri || isSubmitting}
        >
          {isSubmitting ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <>
              <Ionicons name="send" size={18} color="#ffffff" />
              <Text style={styles.submitBtnText}>Send to Advisor</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: {
    paddingBottom: SPACING.xl,
    paddingHorizontal: SPACING.lg,
    borderBottomLeftRadius: RADIUS.xl,
    borderBottomRightRadius: RADIUS.xl,
  },
  headerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backButton: { padding: SPACING.xs },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 18, fontFamily: FONT.extraBold, color: '#ffffff' },
  headerSubtitle: { textAlign: 'center', fontSize: 13, fontFamily: FONT.medium, color: '#cbd5e1', marginTop: 8 },

  scrollBody: { padding: SPACING.lg },
  section: { marginBottom: SPACING.xl },
  sectionLabel: { fontSize: 14, fontFamily: FONT.bold, color: '#0f172a', marginBottom: SPACING.md },

  plantPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    gap: 6,
  },
  plantPillActive: { backgroundColor: theme.primary, borderColor: theme.primary },
  plantPillText: { fontSize: 13, fontFamily: FONT.bold, color: '#334155' },
  plantPillTextActive: { color: '#ffffff' },
  noPlantsText: { fontSize: 13, fontFamily: FONT.medium, color: '#64748b', fontStyle: 'italic' },

  photoButtonsRow: { flexDirection: 'row', gap: SPACING.md },
  photoBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    borderStyle: 'dashed',
    borderWidth: 2,
    borderColor: '#cbd5e1',
    borderRadius: RADIUS.lg,
    paddingVertical: SPACING.xl,
    gap: 8,
  },
  photoBtnText: { fontSize: 13, fontFamily: FONT.bold, color: '#475569' },
  photoPreviewContainer: { width: '100%', height: 200, borderRadius: RADIUS.lg, overflow: 'hidden', backgroundColor: '#e2e8f0' },
  photoPreview: { width: '100%', height: '100%', resizeMode: 'cover' },
  removePhotoBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(220, 38, 38, 0.9)',
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },

  textInput: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    fontSize: 14,
    fontFamily: FONT.medium,
    color: '#0f172a',
    minHeight: 100,
  },

  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#ffffff',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.primary,
    paddingVertical: 14,
    borderRadius: RADIUS.lg,
    gap: 8,
  },
  submitBtnDisabled: { opacity: 0.5 },
  submitBtnText: { fontSize: 15, fontFamily: FONT.bold, color: '#ffffff' },
});
