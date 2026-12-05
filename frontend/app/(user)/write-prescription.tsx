import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RoleThemes } from '@/constants/Colors';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { usePullToRefresh } from '@/src/hooks/usePullToRefresh';
import { useProducts } from '@/src/hooks/useProducts';
import { useRespondToCropProblem } from '@/src/hooks/useCropProblems';
import { usePrescribePlantCare, useRecordDoctorConsultationNote } from '@/src/hooks/useGardens';
import { resolveMediaUrl } from '@/src/api/client';
import { Product } from '@/src/types/api';
import { showToastError, showToastSuccess } from '@/src/components/GlobalToastHost';

const theme = RoleThemes.FARM_ADVISOR;

export default function WritePrescriptionScreen() {
  const { refreshing, onRefresh } = usePullToRefresh();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const {
    ticketId,
    gardenerId,
    plantId,
    gardenId,
    gardenName,
    plantName,
    issue,
    photoUrl,
  } = useLocalSearchParams<{
    ticketId?: string;
    gardenerId?: string;
    plantId?: string;
    gardenId?: string;
    gardenName?: string;
    plantName?: string;
    issue?: string;
    photoUrl?: string;
  }>();

  const { data: productsData, isLoading: isLoadingProducts } = useProducts(false);
  const respondProblem = useRespondToCropProblem();
  const prescribePlantCare = usePrescribePlantCare();
  const recordNote = useRecordDoctorConsultationNote();

  const storeProducts = useMemo(
    () => (Array.isArray(productsData) ? productsData.filter((p) => p.isActive !== false) : []),
    [productsData],
  );

  const [diagnosis, setDiagnosis] = useState('');
  const [medicine, setMedicine] = useState('');
  const [instructions, setInstructions] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showProductModal, setShowProductModal] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [attachedProduct, setAttachedProduct] = useState<Product | null>(null);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return storeProducts;
    return storeProducts.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q),
    );
  }, [storeProducts, productSearch]);

  const resolvedIssuePhoto = photoUrl ? resolveMediaUrl(photoUrl) : null;

  const handleSubmit = async () => {
    if (!diagnosis.trim() || !medicine.trim() || !instructions.trim()) {
      showToastError('Please fill in Diagnosis, Recommended Medicine, and Usage Instructions.', 'Missing Details');
      return;
    }

    if (!ticketId && !gardenerId) {
      showToastError('Missing ticket or patient reference. Please open a problem ticket first.', 'Cannot Submit');
      return;
    }

    setIsSubmitting(true);
    try {
      const fullAdvice = `Diagnosis: ${diagnosis.trim()}\nTreatment: ${medicine.trim()}\nInstructions: ${instructions.trim()}`;

      if (ticketId) {
        await respondProblem.mutateAsync({
          id: String(ticketId),
          payload: {
            advisorResponse: fullAdvice,
            recommendedProduct: medicine.trim(),
            status: 'ADVISOR_RESPONDED',
          },
        });
      }

      if (gardenerId) {
        await prescribePlantCare.mutateAsync({
          gardenerId: String(gardenerId),
          plantId: plantId ? String(plantId) : undefined,
          gardenId: gardenId ? String(gardenId) : undefined,
          careType: 'PEST_INSPECTION',
          title: `${medicine.trim()} — ${diagnosis.trim()}`.slice(0, 120),
          instructions: instructions.trim(),
          intervalDays: 7,
        });

        if (plantId) {
          await recordNote.mutateAsync({
            gardenerId: String(gardenerId),
            plantId: String(plantId),
            notes: fullAdvice,
            conditionStatus: 'TREATING',
          });
        }
      }

      showToastSuccess('Digital prescription saved and sent successfully!');
      router.back();
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Could not send prescription. Please try again.';
      showToastError(Array.isArray(msg) ? msg.join(', ') : String(msg), 'Submission Error');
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
          <Text style={styles.headerTitle} numberOfLines={1}>Write Prescription</Text>
          <View style={{ width: 40 }} />
        </View>
        {(gardenName || plantName) ? (
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            For: {[gardenName, plantName].filter(Boolean).join(' · ')}
          </Text>
        ) : (
          <Text style={styles.headerSubtitle}>Verified Agronomy &amp; Plant Treatment Plan</Text>
        )}
      </LinearGradient>

      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={[styles.scrollBody, { paddingBottom: Math.max(insets.bottom, 16) + 96 }]}
        showsVerticalScrollIndicator={false}
      >
        {(issue || resolvedIssuePhoto) ? (
          <View style={[styles.ticketCard, premiumShadow('#0f172a', 'sm')]}>
            <View style={styles.ticketHeader}>
              <Ionicons name="warning" size={20} color="#ef4444" />
              <Text style={styles.ticketTitle}>Problem Reported</Text>
            </View>
            {issue ? <Text style={styles.ticketIssue}>{issue}</Text> : null}
            {resolvedIssuePhoto ? (
              <View style={styles.photoPreviewContainer}>
                <Image source={{ uri: resolvedIssuePhoto }} style={styles.photoPreview} />
              </View>
            ) : null}
          </View>
        ) : null}

        <View style={styles.section}>
          <Text style={styles.sectionLabel}>1. Diagnosis *</Text>
          <TextInput
            style={styles.textInput}
            placeholder="e.g. Nutrient deficiency or fungal infection..."
            placeholderTextColor="#94a3b8"
            value={diagnosis}
            onChangeText={setDiagnosis}
          />
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionLabel}>2. Recommended Product / Medicine *</Text>
          <TextInput
            style={styles.textInput}
            placeholder="e.g. Neem Oil 5% / NPK Fertilizer"
            placeholderTextColor="#94a3b8"
            value={medicine}
            onChangeText={setMedicine}
          />

          {attachedProduct ? (
            <View style={styles.attachedProductCard}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                {attachedProduct.imageUrl ? (
                  <Image
                    source={{ uri: resolveMediaUrl(attachedProduct.imageUrl) || attachedProduct.imageUrl }}
                    style={{ width: 42, height: 42, borderRadius: 6 }}
                  />
                ) : (
                  <View style={{ width: 42, height: 42, borderRadius: 6, backgroundColor: '#dcfce7', alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name="leaf" size={20} color="#16a34a" />
                  </View>
                )}
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.attachedProductName} numberOfLines={1}>{attachedProduct.name}</Text>
                  <Text style={styles.attachedProductSeller}>
                    {attachedProduct.category || 'FarmsKing Store'} · ₹{Number(attachedProduct.price || 0).toLocaleString('en-IN')}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => setAttachedProduct(null)}>
                  <Ionicons name="close-circle" size={20} color="#64748b" />
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <TouchableOpacity style={styles.attachProductBtn} onPress={() => setShowProductModal(true)}>
              <Ionicons name="cart" size={16} color={theme.primary} />
              <Text style={styles.attachProductBtnText}>Attach Product from Live Store</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionLabel}>3. Usage Instructions *</Text>
          <TextInput
            style={[styles.textInput, { minHeight: 100 }]}
            placeholder="e.g. Mix 5ml in 1 litre water and spray evenly twice a week."
            placeholderTextColor="#94a3b8"
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            value={instructions}
            onChangeText={setInstructions}
          />
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) + 6 }, premiumShadow('#0f172a', 'md')]}>
        <TouchableOpacity
          style={[styles.submitBtn, isSubmitting && { opacity: 0.65 }]}
          onPress={handleSubmit}
          disabled={isSubmitting}
        >
          {isSubmitting ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <>
              <Ionicons name="medkit" size={18} color="#ffffff" />
              <Text style={styles.submitBtnText}>Send Digital Prescription</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      <Modal visible={showProductModal} transparent animationType="slide" onRequestClose={() => setShowProductModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Store Product</Text>
              <TouchableOpacity onPress={() => setShowProductModal(false)}>
                <Ionicons name="close" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>

            <TextInput
              style={[styles.textInput, { marginBottom: 12, paddingVertical: 10 }]}
              placeholder="Search products..."
              placeholderTextColor="#94a3b8"
              value={productSearch}
              onChangeText={setProductSearch}
            />

            {isLoadingProducts ? (
              <ActivityIndicator color={theme.primary} style={{ marginVertical: 24 }} />
            ) : (
              <FlatList
                data={filteredProducts}
                keyExtractor={(item) => item.id}
                contentContainerStyle={{ gap: 10 }}
                ListEmptyComponent={
                  <Text style={{ textAlign: 'center', color: '#64748b', paddingVertical: 24, fontFamily: FONT.medium }}>
                    No matching products available in store.
                  </Text>
                }
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={styles.productItemRow}
                    onPress={() => {
                      setAttachedProduct(item);
                      setMedicine(item.name);
                      setShowProductModal(false);
                    }}
                  >
                    {item.imageUrl ? (
                      <Image
                        source={{ uri: resolveMediaUrl(item.imageUrl) || item.imageUrl }}
                        style={styles.productItemImg}
                      />
                    ) : (
                      <View style={[styles.productItemImg, { alignItems: 'center', justifyContent: 'center' }]}>
                        <Ionicons name="cube-outline" size={22} color="#64748b" />
                      </View>
                    )}
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.productItemName} numberOfLines={1}>{item.name}</Text>
                      <Text style={styles.productItemSeller}>{item.category || 'FarmsKing Store'}</Text>
                      <Text style={styles.productItemPrice}>₹{Number(item.price || 0).toLocaleString('en-IN')}</Text>
                    </View>
                    <Ionicons name="add-circle" size={24} color={theme.primary} />
                  </TouchableOpacity>
                )}
              />
            )}
          </View>
        </View>
      </Modal>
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

  ticketCard: {
    backgroundColor: '#fef2f2',
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    marginBottom: SPACING.xl,
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  ticketHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  ticketTitle: { fontSize: 14, fontFamily: FONT.bold, color: '#b91c1c' },
  ticketIssue: { fontSize: 13, fontFamily: FONT.medium, color: '#7f1d1d', marginBottom: 12 },
  photoPreviewContainer: { width: '100%', height: 150, borderRadius: RADIUS.md, overflow: 'hidden' },
  photoPreview: { width: '100%', height: '100%', resizeMode: 'cover' },

  section: { marginBottom: SPACING.xl },
  sectionLabel: { fontSize: 13, fontFamily: FONT.bold, color: '#0f172a', marginBottom: 8 },
  textInput: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    fontSize: 14,
    fontFamily: FONT.medium,
    color: '#0f172a',
  },

  attachProductBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#f0fdf4',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    marginTop: 12,
    gap: 6,
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  attachProductBtnText: { fontSize: 12, fontFamily: FONT.bold, color: theme.primary },

  attachedProductCard: {
    marginTop: 12,
    padding: 12,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: RADIUS.md,
  },
  attachedProductName: { fontSize: 13, fontFamily: FONT.bold, color: '#0f172a' },
  attachedProductSeller: { fontSize: 11, fontFamily: FONT.medium, color: '#64748b' },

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
  submitBtnText: { fontSize: 15, fontFamily: FONT.bold, color: '#ffffff' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.6)', justifyContent: 'flex-end' },
  modalContent: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.lg,
    maxHeight: '80%',
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACING.md },
  modalTitle: { fontSize: 16, fontFamily: FONT.extraBold, color: '#0f172a' },
  productItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    backgroundColor: '#f8fafc',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  productItemImg: { width: 50, height: 50, borderRadius: RADIUS.sm, backgroundColor: '#e2e8f0' },
  productItemName: { fontSize: 13, fontFamily: FONT.bold, color: '#0f172a' },
  productItemSeller: { fontSize: 11, fontFamily: FONT.medium, color: '#64748b' },
  productItemPrice: { fontSize: 13, fontFamily: FONT.extraBold, color: '#059669', marginTop: 4 },
});
