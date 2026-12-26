import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal, TextInput, ScrollView, ActivityIndicator, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { isLocalPendingMediaUri, uploadSingleCropMedia } from '@/src/utils/crop-media';
import { resolveMediaUrl } from '@/src/api/client';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { SprayType } from '@/src/types/api';
import { useCreateSprayItemTemplate } from '@/src/hooks/useSprayItemTemplates';

const SPRAY_TYPE_OPTIONS: { id: string; key: SprayType; label: string }[] = [
  { id: 'PESTICIDE', key: 'PESTICIDE', label: 'Pesticide' },
  { id: 'FUNGICIDE', key: 'FUNGICIDE', label: 'Fungicide' },
  { id: 'HERBICIDE', key: 'HERBICIDE', label: 'Herbicide' },
  { id: 'INSECTICIDE', key: 'INSECTICIDE', label: 'Insecticide' },
  { id: 'GROWTH_REGULATOR', key: 'GROWTH_REGULATOR', label: 'Growth Regulator' },
  { id: 'FERTILIZER', key: 'OTHER', label: 'Fertilizer' },
  { id: 'DRENCHING', key: 'OTHER', label: 'Drenching' },
  { id: 'OTHER', key: 'OTHER', label: 'Other' },
];

const SPRAY_DOSE_UNITS = ['ml/L', 'gm/L'] as const;
const SOIL_DOSE_UNITS = ['kg/Acre', 'gm/Acre', 'L/Acre'] as const;
const DOSE_UNITS = ['ml/L', 'gm/L', 'kg/Acre', 'gm/Acre', 'L/Acre'] as const;
type DoseUnit = (typeof DOSE_UNITS)[number];
type ApplicationMode = 'SPRAY' | 'SOIL';

/** Standalone "add a new Dose Item to the library" modal with Category at top and a clean
 *  Product + Dose + Unit table for Primary Item, Alternative 1, and Alternative 2. */
export function QuickAddDoseItemModal({
  visible,
  onClose,
  themeColor,
  onCreated,
}: {
  visible: boolean;
  onClose: () => void;
  themeColor: string;
  onCreated?: (item: { item: string; dose?: string }) => void;
}) {
  const createTemplate = useCreateSprayItemTemplate();

  const [sprayType, setSprayType] = useState<SprayType | undefined>(undefined);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | undefined>(undefined);
  const [applicationMode, setApplicationMode] = useState<ApplicationMode>('SPRAY');
  const [isCategoryOpen, setIsCategoryOpen] = useState(false);

  const [item, setItem] = useState('');
  const [dose, setDose] = useState('');
  const [doseUnit, setDoseUnit] = useState<DoseUnit>('ml/L');

  const [alt1, setAlt1] = useState('');
  const [alt1Dose, setAlt1Dose] = useState('');
  const [alt1Unit, setAlt1Unit] = useState<DoseUnit>('ml/L');

  const [alt2, setAlt2] = useState('');
  const [alt2Dose, setAlt2Dose] = useState('');
  const [alt2Unit, setAlt2Unit] = useState<DoseUnit>('ml/L');

  const switchApplicationMode = (mode: ApplicationMode) => {
    setApplicationMode(mode);
    const defaultUnit: DoseUnit = mode === 'SOIL' ? 'kg/Acre' : 'ml/L';
    const allowed = mode === 'SOIL' ? SOIL_DOSE_UNITS : SPRAY_DOSE_UNITS;
    if (!(allowed as readonly string[]).includes(doseUnit)) setDoseUnit(defaultUnit);
    if (!(allowed as readonly string[]).includes(alt1Unit)) setAlt1Unit(defaultUnit);
    if (!(allowed as readonly string[]).includes(alt2Unit)) setAlt2Unit(defaultUnit);
  };

  const [openUnitRow, setOpenUnitRow] = useState<'MAIN' | 'ALT1' | 'ALT2' | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [alt1PhotoUrl, setAlt1PhotoUrl] = useState<string | null>(null);
  const [alt2PhotoUrl, setAlt2PhotoUrl] = useState<string | null>(null);
  const [uploadingRow, setUploadingRow] = useState<'MAIN' | 'ALT1' | 'ALT2' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setSprayType(undefined);
    setSelectedCategoryId(undefined);
    setApplicationMode('SPRAY');
    setIsCategoryOpen(false);
    setItem('');
    setDose('');
    setDoseUnit('ml/L');
    setAlt1('');
    setAlt1Dose('');
    setAlt1Unit('ml/L');
    setAlt2('');
    setAlt2Dose('');
    setAlt2Unit('ml/L');
    setPhotoUrl(null);
    setAlt1PhotoUrl(null);
    setAlt2PhotoUrl(null);
    setOpenUnitRow(null);
    setError(null);
  }, [visible]);

  const handlePickRowPhoto = async (rowKey: 'MAIN' | 'ALT1' | 'ALT2') => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (perm.status !== 'granted') {
        setError('Allow photo access.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.45,
        allowsEditing: true,
        aspect: [1, 1],
      });
      if (res.canceled || !res.assets?.[0]?.uri) return;
      const localUri = res.assets[0].uri;
      if (rowKey === 'MAIN') setPhotoUrl(localUri);
      else if (rowKey === 'ALT1') setAlt1PhotoUrl(localUri);
      else setAlt2PhotoUrl(localUri);
    } catch {
      setError('Could not select photo.');
    }
  };

  const ensureUploadedUrl = async (rawUri: string | null, label: string, fallbackTag: string): Promise<string | undefined> => {
    if (!rawUri) return undefined;
    if (!isLocalPendingMediaUri(rawUri)) return rawUri;
    const safeName = label.trim().replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 48) || fallbackTag;
    const uploaded = await uploadSingleCropMedia(rawUri, {
      mediaType: 'IMAGE',
      filenamePrefix: safeName,
      cropId: 'dose_items',
      sourceType: 'UPLOADED',
      skipOfflineQueue: true,
    });
    if (!uploaded || /^(file|content|ph|blob|idb):/i.test(uploaded)) {
      throw new Error('Dose photo upload failed. Please check internet and try again.');
    }
    return uploaded;
  };

  const formatAlt = (name: string, val: string, unit: DoseUnit, imgUrl?: string | null): string | undefined => {
    const cleanName = name.trim();
    if (!cleanName) return undefined;
    const cleanVal = val.trim();
    const base = cleanVal ? `${cleanName} (${cleanVal} ${unit})` : cleanName;
    return imgUrl ? `${base} [IMG:${imgUrl}]` : base;
  };

  const handleSave = async () => {
    if (!item.trim()) {
      setError('Enter product name.');
      return;
    }
    const doseStr = dose.trim() ? `${dose.trim()} ${doseUnit}` : undefined;
    try {
      setUploadingRow('MAIN');
      const [mainUrl, alt1Url, alt2Url] = await Promise.all([
        ensureUploadedUrl(photoUrl, item, 'dose_main'),
        ensureUploadedUrl(alt1PhotoUrl, alt1 || `${item}_alt1`, 'dose_alt1'),
        ensureUploadedUrl(alt2PhotoUrl, alt2 || `${item}_alt2`, 'dose_alt2'),
      ]);
      await createTemplate.mutateAsync({
        item: item.trim(),
        sprayType,
        dose: doseStr,
        alternative1: formatAlt(alt1, alt1Dose, alt1Unit, alt1Url),
        alternative2: formatAlt(alt2, alt2Dose, alt2Unit, alt2Url),
        photoUrl: mainUrl,
      });
      onCreated?.({ item: item.trim(), dose: doseStr });
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.message ?? err?.message ?? 'Could not save, please try again.');
    } finally {
      setUploadingRow(null);
    }
  };

  const renderUnitDropdown = (
    rowKey: 'MAIN' | 'ALT1' | 'ALT2',
    currentUnit: DoseUnit,
    onSelect: (u: DoseUnit) => void,
  ) => {
    const isOpen = openUnitRow === rowKey;
    return (
      <View style={{ width: 82, position: 'relative', zIndex: isOpen ? 50 : 1 }}>
        <TouchableOpacity
          style={styles.unitDropdownBtn}
          activeOpacity={0.8}
          onPress={() => setOpenUnitRow(isOpen ? null : rowKey)}
        >
          <Text style={[styles.unitDropdownText, { fontSize: 11.5 }]} numberOfLines={1}>{currentUnit}</Text>
          <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={13} color="#64748b" />
        </TouchableOpacity>
        {isOpen && (
          <View style={styles.unitDropdownMenu}>
            {(applicationMode === 'SOIL' ? SOIL_DOSE_UNITS : SPRAY_DOSE_UNITS).map((u) => (
              <TouchableOpacity
                key={u}
                style={[styles.unitDropdownItem, u === currentUnit && { backgroundColor: themeColor + '18' }]}
                onPress={() => {
                  onSelect(u);
                  setOpenUnitRow(null);
                }}
              >
                <Text style={[styles.unitDropdownItemText, u === currentUnit && { color: themeColor, fontFamily: FONT.bold }]}>
                  {u}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>
    );
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalCard}>
          <View style={styles.modalHeaderRow}>
            <Text style={styles.modalTitle}>Add Dose</Text>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Ionicons name="close" size={20} color="#475569" />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {/* 1. Category Dropdown at the Top */}
            <Text style={[styles.modalLabel, { marginTop: 2 }]}>Category</Text>
            <TouchableOpacity
              style={[styles.dropdownButton, selectedCategoryId && { borderColor: themeColor }]}
              activeOpacity={0.8}
              onPress={() => setIsCategoryOpen(!isCategoryOpen)}
            >
              <Text style={[styles.dropdownButtonText, !selectedCategoryId && { color: '#94a3b8' }]}>
                {SPRAY_TYPE_OPTIONS.find((opt) => opt.id === selectedCategoryId)?.label ??
                  SPRAY_TYPE_OPTIONS.find((opt) => opt.key === sprayType)?.label ??
                  'Select Category'}
              </Text>
              <Ionicons name={isCategoryOpen ? 'chevron-up' : 'chevron-down'} size={18} color="#64748b" />
            </TouchableOpacity>

            {isCategoryOpen ? (
              <View style={styles.dropdownMenu}>
                {SPRAY_TYPE_OPTIONS.map((opt) => {
                  const isSelected = opt.id === selectedCategoryId;
                  return (
                    <TouchableOpacity
                      key={opt.id}
                      style={[styles.dropdownItem, isSelected && { backgroundColor: themeColor + '15' }]}
                      onPress={() => {
                        setSelectedCategoryId(isSelected ? undefined : opt.id);
                        setSprayType(isSelected ? undefined : opt.key);
                        if (!isSelected) {
                          switchApplicationMode(opt.id === 'FERTILIZER' ? 'SOIL' : 'SPRAY');
                        }
                        setIsCategoryOpen(false);
                      }}
                    >
                      <Text style={[styles.dropdownItemText, isSelected && { color: themeColor, fontFamily: FONT.bold }]}>
                        {opt.label}
                      </Text>
                      {isSelected ? <Ionicons name="checkmark-circle" size={18} color={themeColor} /> : null}
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}

            {/* 2. Pure 3-Product + Photo Library */}
            <View style={styles.tableHeaderRow}>
              <Text style={[styles.tableColHeader, { width: 42 }]}>Pic</Text>
              <Text style={[styles.tableColHeader, { flex: 1 }]}>Product Name</Text>
            </View>

            {/* Main Product Row */}
            <Text style={styles.rowTag}>Main *</Text>
            <View style={styles.tableRow}>
              <TouchableOpacity
                activeOpacity={0.85}
                disabled={uploadingRow === 'MAIN'}
                onPress={() => handlePickRowPhoto('MAIN')}
                style={{ width: 38, height: 38, borderRadius: 8, borderWidth: 1, borderColor: photoUrl ? themeColor : '#cbd5e1', backgroundColor: '#f8fafc', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}
              >
                {uploadingRow === 'MAIN' ? <ActivityIndicator size="small" color={themeColor} /> : photoUrl ? <Image source={{ uri: resolveMediaUrl(photoUrl) || photoUrl }} style={{ width: 38, height: 38 }} resizeMode="cover" /> : <Ionicons name="camera-outline" size={16} color="#64748b" />}
              </TouchableOpacity>
              <TextInput
                style={[styles.tableNameInput, { flex: 1 }]}
                value={item}
                onChangeText={setItem}
                placeholder="e.g. NPK 19-19-19"
                placeholderTextColor="#94a3b8"
              />
            </View>

            {/* Alt 1 Row */}
            <Text style={styles.rowTag}>Alt 1</Text>
            <View style={styles.tableRow}>
              <TouchableOpacity
                activeOpacity={0.85}
                disabled={uploadingRow === 'ALT1'}
                onPress={() => handlePickRowPhoto('ALT1')}
                style={{ width: 38, height: 38, borderRadius: 8, borderWidth: 1, borderColor: alt1PhotoUrl ? themeColor : '#cbd5e1', backgroundColor: '#f8fafc', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}
              >
                {uploadingRow === 'ALT1' ? <ActivityIndicator size="small" color={themeColor} /> : alt1PhotoUrl ? <Image source={{ uri: resolveMediaUrl(alt1PhotoUrl) || alt1PhotoUrl }} style={{ width: 38, height: 38 }} resizeMode="cover" /> : <Ionicons name="camera-outline" size={16} color="#64748b" />}
              </TouchableOpacity>
              <TextInput
                style={[styles.tableNameInput, { flex: 1 }]}
                value={alt1}
                onChangeText={setAlt1}
                placeholder="e.g. NPK 20-20-20"
                placeholderTextColor="#94a3b8"
              />
            </View>

            {/* Alt 2 Row */}
            <Text style={styles.rowTag}>Alt 2</Text>
            <View style={styles.tableRow}>
              <TouchableOpacity
                activeOpacity={0.85}
                disabled={uploadingRow === 'ALT2'}
                onPress={() => handlePickRowPhoto('ALT2')}
                style={{ width: 38, height: 38, borderRadius: 8, borderWidth: 1, borderColor: alt2PhotoUrl ? themeColor : '#cbd5e1', backgroundColor: '#f8fafc', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}
              >
                {uploadingRow === 'ALT2' ? <ActivityIndicator size="small" color={themeColor} /> : alt2PhotoUrl ? <Image source={{ uri: resolveMediaUrl(alt2PhotoUrl) || alt2PhotoUrl }} style={{ width: 38, height: 38 }} resizeMode="cover" /> : <Ionicons name="camera-outline" size={16} color="#64748b" />}
              </TouchableOpacity>
              <TextInput
                style={[styles.tableNameInput, { flex: 1 }]}
                value={alt2}
                onChangeText={setAlt2}
                placeholder="e.g. NPK BIO"
                placeholderTextColor="#94a3b8"
              />
            </View>

            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            <TouchableOpacity
              style={[styles.saveBtn, { backgroundColor: themeColor }]}
              activeOpacity={0.85}
              disabled={createTemplate.isPending}
              onPress={handleSave}
            >
              {createTemplate.isPending ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Ionicons name="checkmark-circle" size={18} color="#fff" />
                  <Text style={styles.saveBtnText}>Save</Text>
                </>
              )}
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.6)', justifyContent: 'flex-end', alignItems: 'center' },
  modalCard: { width: '100%', maxWidth: 540, maxHeight: '92%', backgroundColor: '#ffffff', borderTopLeftRadius: RADIUS.xl, borderTopRightRadius: RADIUS.xl, padding: SPACING.lg, paddingBottom: 32, ...premiumShadow('#000000', 'lg') },
  modalHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  modalTitle: { fontSize: 16, fontFamily: FONT.extraBold, color: '#0f172a' },
  closeBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#f1f5f9', alignItems: 'center', justifyContent: 'center' },
  modalLabel: { fontSize: 12, fontFamily: FONT.bold, color: '#334155', marginTop: 10, marginBottom: 4 },
  dropdownButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#f8fafc',
    marginBottom: 8,
  },
  dropdownButtonText: { fontSize: 13.5, fontFamily: FONT.medium, color: '#0f172a' },
  dropdownMenu: {
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    marginTop: 2,
    marginBottom: 10,
    overflow: 'hidden',
    ...premiumShadow('#000000', 'sm'),
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  dropdownItemText: { fontSize: 13, fontFamily: FONT.medium, color: '#334155' },
  tableHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 4,
    marginTop: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  tableColHeader: { fontSize: 11, fontFamily: FONT.bold, color: '#64748b', textTransform: 'uppercase' },
  rowTag: { fontSize: 11, fontFamily: FONT.bold, color: '#334155', marginTop: 10, marginBottom: 4 },
  tableRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tableNameInput: {
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: RADIUS.md,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 13,
    color: '#0f172a',
    backgroundColor: '#f8fafc',
    fontFamily: FONT.medium,
  },
  tableDoseInput: {
    width: 68,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: RADIUS.md,
    paddingHorizontal: 8,
    paddingVertical: 9,
    fontSize: 13,
    color: '#0f172a',
    backgroundColor: '#f8fafc',
    fontFamily: FONT.bold,
    textAlign: 'center',
  },
  unitDropdownBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: RADIUS.md,
    paddingHorizontal: 9,
    paddingVertical: 9,
    backgroundColor: '#f8fafc',
  },
  unitDropdownText: { fontSize: 12.5, fontFamily: FONT.bold, color: '#0f172a' },
  unitDropdownMenu: {
    position: 'absolute',
    top: 42,
    left: 0,
    right: 0,
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    zIndex: 100,
    ...premiumShadow('#000000', 'md'),
  },
  unitDropdownItem: { paddingVertical: 8, paddingHorizontal: 10, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  unitDropdownItemText: { fontSize: 12.5, fontFamily: FONT.medium, color: '#334155', textAlign: 'center' },
  helperBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: '#f0f9ff',
    borderWidth: 1,
    borderColor: '#bae6fd',
    borderRadius: RADIUS.md,
    padding: 9,
    marginTop: 12,
  },
  helperBannerText: { flex: 1, fontSize: 11, fontFamily: FONT.medium, color: '#0369a1', lineHeight: 15 },
  errorText: { fontSize: 12, fontFamily: FONT.bold, color: '#dc2626', marginTop: 8 },
  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 16, marginBottom: 4, borderRadius: RADIUS.md, paddingVertical: 13 },
  saveBtnText: { color: '#ffffff', fontFamily: FONT.bold, fontSize: 14.5 },
});
