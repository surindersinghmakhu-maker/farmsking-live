import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
 RefreshControl } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFarm } from '@/src/hooks/useFarms';
import { useCreatePlot, usePlotsForFarm } from '@/src/hooks/usePlots';
import { useCreateCrop, useMyCrops } from '@/src/hooks/useCrops';
import { useFarmerPlan } from '@/src/hooks/useFarmerPlan';
import { FarmerPlanUpgradeModal } from '@/src/components/FarmerPlanUpgradeModal';
import { RoleThemes } from '@/constants/Colors';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { CROP_CATEGORIES } from '@/src/constants/cropCategories';
import { CropCategory } from '@/src/types/api';
import { usePullToRefresh } from '@/src/hooks/usePullToRefresh';

const theme = RoleThemes.FARMER;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export default function FarmDetailScreen() {
  const { refreshing, onRefresh } = usePullToRefresh();
  const { farmId } = useLocalSearchParams<{ farmId: string }>();
  const router = useRouter();
  const { data: farm } = useFarm(farmId);
  const { data: plots, isLoading, refetch, isRefetching } = usePlotsForFarm(farmId);
  const { data: myCrops } = useMyCrops();
  const createPlot = useCreatePlot();
  const createCrop = useCreateCrop();
  const { plan, limits, refetch: refetchPlan } = useFarmerPlan();
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);

  const [showForm, setShowForm] = useState(false);
  const [plotName, setPlotName] = useState('');
  const [plotSize, setPlotSize] = useState('');
  const [category, setCategory] = useState<CropCategory>('VEGETABLES');
  const [cropName, setCropName] = useState('');
  const [variety, setVariety] = useState('');
  const [plantCount, setPlantCount] = useState('');
  const [plantationDate, setPlantationDate] = useState(todayIso());
  const [remarks, setRemarks] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleOpenAddCropForm = async () => {
    const freshPlanRes = await refetchPlan();
    const effectivePlan = freshPlanRes.data?.plan ?? plan;
    const effectiveLimits = freshPlanRes.data?.limits ?? limits;

    const maxTotalCrops = effectiveLimits?.maxTotalCrops;
    const maxActiveCrops = effectiveLimits?.maxActiveCrops;
    const totalCropsCount = myCrops?.length ?? 0;

    const planDisplayName =
      effectivePlan === 'PRO' ? 'Basic VIP Pass' : effectivePlan === 'SMART' ? 'Pro VIP Pass' : (effectivePlan === 'SUPER' || effectivePlan === 'VIP') ? 'Farmer VIP Card' : 'Free VIP Pass';

    if (maxTotalCrops != null && maxTotalCrops > 0 && totalCropsCount >= maxTotalCrops) {
      const message = `Your current plan (${planDisplayName}) allows adding a maximum of ${maxTotalCrops} crop(s). Please upgrade your plan to add more crops.`;
      if (Platform.OS === 'web') {
        if (confirm(`🔒 Upgrade Your Plan\n\n${message}\n\nWould you like to view plan comparison table & upgrade now?`)) {
          setIsUpgradeModalOpen(true);
        }
      } else {
        Alert.alert('🔒 Upgrade Your Plan', message, [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Upgrade Plan 👑', onPress: () => setIsUpgradeModalOpen(true) },
        ]);
      }
      return;
    }

    if (maxActiveCrops != null && maxActiveCrops > 0) {
      const activeCropsCount = (myCrops ?? []).filter((c: any) => c.status === 'ACTIVE' || c.status === 'PLANNED' || c.status === 'HARVESTING').length;
      if (activeCropsCount >= maxActiveCrops) {
        const message = `Your current plan (${planDisplayName}) allows a maximum of ${maxActiveCrops} active crop(s) at a time. Please upgrade your plan to add more active crops.`;
        if (Platform.OS === 'web') {
          if (confirm(`🔒 Upgrade Your Plan\n\n${message}\n\nWould you like to view plan comparison table & upgrade now?`)) {
            setIsUpgradeModalOpen(true);
          }
        } else {
          Alert.alert('🔒 Upgrade Your Plan', message, [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Upgrade Plan 👑', onPress: () => setIsUpgradeModalOpen(true) },
          ]);
        }
        return;
      }
    }

    setShowForm(true);
  };

  const selectedCategory = CROP_CATEGORIES?.find((c) => c.value === category)!;
  const isSaving = createPlot.isPending || createCrop.isPending;

  const resetForm = () => {
    setPlotName('');
    setPlotSize('');
    setCategory('VEGETABLES');
    setCropName('');
    setVariety('');
    setPlantCount('');
    setPlantationDate(todayIso());
    setRemarks('');
  };

  const onAddCrop = async () => {
    setError(null);
    const area = Number(plotSize);
    const plants = plantCount ? Number(plantCount) : undefined;

    if (!plotName.trim() || !area || area <= 0) {
      setError('Enter a plot name and a valid plot size.');
      return;
    }
    if (!cropName.trim()) {
      setError('Enter the crop name.');
      return;
    }
    if (plantCount && (!plants || plants <= 0)) {
      setError('Number of plants must be a positive number.');
      return;
    }
    if (!DATE_REGEX.test(plantationDate)) {
      setError('Enter the date of plantation as YYYY-MM-DD.');
      return;
    }

    try {
      const plot = await createPlot.mutateAsync({ farmId: farmId as string, name: plotName.trim(), area, areaUnit: 'ACRE' });
      await createCrop.mutateAsync({
        plotId: plot.id,
        category,
        cropName: cropName.trim(),
        variety: variety.trim() || undefined,
        plantCount: plants,
        sowingDate: plantationDate,
        notes: remarks.trim() || undefined,
      });
      resetForm();
      setShowForm(false);
    } catch (err: any) {
      setError(err?.response?.data?.message ?? 'Could not save this crop. Please try again.');
    }
  };

  return (
    <View style={styles.container}>
      <LinearGradient colors={theme.gradient} style={styles.hero}>
        <View pointerEvents="none" style={[styles.glow, styles.glowTop]} />
        <View style={styles.heroTopRow}>
          <TouchableOpacity style={styles.backButton} onPress={() => router.back()} activeOpacity={0.75}>
            <Ionicons name="arrow-back" size={18} color="#fff" />
          </TouchableOpacity>
          <View style={styles.heroIconWrap}>
            <Ionicons name="leaf" size={20} color="#fff" />
          </View>
        </View>
        <Text style={styles.heroTitle}>{farm?.name ?? 'Farm'}</Text>
        {farm ? (
          <Text style={styles.heroSubtitle}>
            {farm.totalArea} {farm.areaUnit.toLowerCase()} total
            {farm.village ? ` · ${farm.village}` : ''}
          </Text>
        ) : null}
      </LinearGradient>

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={theme.primary} size="large" />
        </View>
      ) : (
        <FlatList refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          data={plots}
          keyExtractor={(item) => item.id}
          refreshing={isRefetching}
          onRefresh={refetch}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={styles.center}>
              <Ionicons name="flower-outline" size={36} color="#cbd5e1" />
              <Text style={styles.emptyText}>No crops yet. Add your first crop below.</Text>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.card}
              activeOpacity={0.8}
              onPress={() =>
                router.push({
                  pathname: '/(user)/(tabs)/farm/[farmId]/plots/[plotId]' as any,
                  params: { farmId: farmId as string, plotId: item.id },
                })
              }>
              <View style={styles.cardIconWrap}>
                <Ionicons name="grid" size={18} color={theme.primary} />
              </View>
              <View style={styles.cardBody}>
                <Text style={styles.cardTitle}>{item.name}</Text>
                <Text style={styles.cardSubtitle}>
                  {item.area} {item.areaUnit.toLowerCase()}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#94a3b8" />
            </TouchableOpacity>
          )}
        />
      )}

      {showForm ? (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView style={styles.form} keyboardShouldPersistTaps="handled">
            <View>
              <Text style={styles.formTitle}>Add Crop</Text>

              <Text style={styles.label}>Plot Name</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Plot 1"
                placeholderTextColor="#94a3b8"
                value={plotName}
                onChangeText={setPlotName}
              />

              <Text style={styles.label}>Plot Size (acres)</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. 1"
                placeholderTextColor="#94a3b8"
                keyboardType="numeric"
                value={plotSize}
                onChangeText={setPlotSize}
              />

              <Text style={styles.label}>Crop Category</Text>
              <View style={styles.categoryRow}>
                {CROP_CATEGORIES.map((c) => (
                  <TouchableOpacity
                    key={c.value}
                    style={[styles.categoryChip, category === c.value && styles.categoryChipActive]}
                    activeOpacity={0.75}
                    onPress={() => setCategory(c.value)}>
                    <Ionicons name={c.icon} size={14} color={category === c.value ? '#fff' : theme.primary} />
                    <Text style={[styles.categoryChipText, category === c.value && styles.categoryChipTextActive]}>
                      {c.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>Crop Name</Text>
              <TextInput
                style={styles.input}
                placeholder={selectedCategory.example}
                placeholderTextColor="#94a3b8"
                value={cropName}
                onChangeText={setCropName}
              />

              <Text style={styles.label}>Variety Name (optional)</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Pusa Narangi"
                placeholderTextColor="#94a3b8"
                value={variety}
                onChangeText={setVariety}
              />

              <Text style={styles.label}>Number of Plants (optional)</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. 500"
                placeholderTextColor="#94a3b8"
                keyboardType="numeric"
                value={plantCount}
                onChangeText={setPlantCount}
              />

              <Text style={styles.label}>Date of Plantation</Text>
              <TextInput
                style={styles.input}
                placeholder="YYYY-MM-DD"
                placeholderTextColor="#94a3b8"
                value={plantationDate}
                onChangeText={setPlantationDate}
              />

              <Text style={styles.label}>Remarks (optional)</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                placeholder="Any notes about this crop"
                placeholderTextColor="#94a3b8"
                value={remarks}
                onChangeText={setRemarks}
                multiline
              />

              {error ? (
                <View style={{ gap: 6, marginBottom: 8, alignItems: 'center' }}>
                  <Text style={styles.errorText}>{error}</Text>
                  {error.toLowerCase().includes('upgrade') ? (
                    <TouchableOpacity
                      style={{
                        backgroundColor: '#16a34a',
                        paddingHorizontal: 14,
                        paddingVertical: 8,
                        borderRadius: RADIUS.md,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                      }}
                      onPress={() => setIsUpgradeModalOpen(true)}
                    >
                      <Ionicons name="sparkles" size={15} color="#ffffff" />
                      <Text style={{ color: '#ffffff', fontFamily: FONT.bold, fontSize: 13 }}>Upgrade Plan Now 👑</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ) : null}

              <View style={styles.formActions}>
                <TouchableOpacity
                  style={styles.secondaryButton}
                  onPress={() => {
                    setShowForm(false);
                    setError(null);
                  }}>
                  <Text style={styles.secondaryButtonText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.primaryButtonWrap} onPress={onAddCrop} disabled={isSaving} activeOpacity={0.85}>
                  <LinearGradient colors={theme.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.primaryButton}>
                    {isSaving ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>Save Crop</Text>}
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      ) : (
        <TouchableOpacity style={styles.fabWrap} onPress={handleOpenAddCropForm} activeOpacity={0.85}>
          <LinearGradient colors={theme.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.fab}>
            <Ionicons name="add" size={20} color="#fff" />
            <Text style={styles.fabText}>Add Crop</Text>
          </LinearGradient>
        </TouchableOpacity>
      )}

      <FarmerPlanUpgradeModal visible={isUpgradeModalOpen} onClose={() => setIsUpgradeModalOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.bg },
  hero: { paddingTop: 20, paddingBottom: 24, paddingHorizontal: SPACING.xxl, overflow: 'hidden' },
  glow: { position: 'absolute', width: 200, height: 200, borderRadius: 100, backgroundColor: theme.accent, opacity: 0.18 },
  glowTop: { top: -70, right: -50 },
  heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  backButton: {
    width: 34, height: 34, borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center',
  },
  heroIconWrap: {
    width: 40, height: 40, borderRadius: RADIUS.sm,
    backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center',
  },
  heroTitle: { color: '#fff', fontSize: 22, fontFamily: FONT.extraBold, letterSpacing: -0.2 },
  heroSubtitle: { color: 'rgba(255,255,255,0.8)', fontSize: 13.5, fontFamily: FONT.medium, marginTop: 4 },
  list: { padding: SPACING.xxl, flexGrow: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 8 },
  emptyText: { color: theme.textMuted, fontSize: 14.5, fontFamily: FONT.medium, textAlign: 'center' },
  errorText: { color: '#dc2626', fontFamily: FONT.semiBold, textAlign: 'center', marginBottom: 8 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: theme.cardBg,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    marginBottom: 12,
    ...premiumShadow('#000000', 'sm'),
  },
  cardIconWrap: {
    width: 40, height: 40, borderRadius: RADIUS.sm,
    backgroundColor: theme.primaryLight, alignItems: 'center', justifyContent: 'center',
  },
  cardBody: { flex: 1 },
  cardTitle: { fontSize: 16, fontFamily: FONT.bold, color: theme.text },
  cardSubtitle: { fontSize: 13, color: theme.textMuted, fontFamily: FONT.medium, marginTop: 2 },
  fabWrap: { margin: SPACING.xxl, borderRadius: RADIUS.md, ...premiumShadow(theme.primary, 'md') },
  fab: {
    flexDirection: 'row', gap: 8, borderRadius: RADIUS.md,
    paddingVertical: 15, alignItems: 'center', justifyContent: 'center',
  },
  fabText: { color: '#fff', fontSize: 15.5, fontFamily: FONT.bold },
  form: {
    maxHeight: '78%',
    backgroundColor: theme.cardBg,
    paddingHorizontal: SPACING.xxl,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.xxl,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    ...premiumShadow('#000000', 'lg'),
  },
  formTitle: { fontSize: 18, fontFamily: FONT.extraBold, color: theme.text, marginBottom: 4 },
  label: { fontSize: 13, color: '#334155', fontFamily: FONT.bold, marginBottom: 7, marginTop: 14 },
  input: {
    borderWidth: 1.5,
    borderColor: '#eef2f6',
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 15.5,
    fontFamily: FONT.medium,
    backgroundColor: '#f8fafc',
    color: theme.text,
  },
  textArea: { minHeight: 70, textAlignVertical: 'top' },
  categoryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderColor: '#eef2f6',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#f8fafc',
  },
  categoryChipActive: { backgroundColor: theme.primary, borderColor: theme.primary },
  categoryChipText: { color: '#334155', fontSize: 12.5, fontFamily: FONT.semiBold },
  categoryChipTextActive: { color: '#fff', fontFamily: FONT.bold },
  formActions: { flexDirection: 'row', gap: 10, marginTop: 22 },
  primaryButtonWrap: { flex: 1, borderRadius: RADIUS.md },
  primaryButton: { borderRadius: RADIUS.md, paddingVertical: 14, alignItems: 'center' },
  primaryButtonText: { color: '#fff', fontFamily: FONT.bold, fontSize: 15 },
  secondaryButton: {
    flex: 1,
    backgroundColor: '#f1f5f9',
    borderRadius: RADIUS.md,
    paddingVertical: 14,
    alignItems: 'center',
  },
  secondaryButtonText: { color: '#334155', fontFamily: FONT.semiBold },
});
