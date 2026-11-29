import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal, TextInput, ScrollView, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { SprayType } from '@/src/types/api';
import { useCreateSprayItemTemplate } from '@/src/hooks/useSprayItemTemplates';

const SPRAY_TYPE_OPTIONS: { key: SprayType; label: string }[] = [
  { key: 'PESTICIDE', label: 'Pesticide' },
  { key: 'FUNGICIDE', label: 'Fungicide' },
  { key: 'HERBICIDE', label: 'Herbicide' },
  { key: 'INSECTICIDE', label: 'Insecticide' },
  { key: 'GROWTH_REGULATOR', label: 'Growth Regulator' },
  { key: 'OTHER', label: 'Other / Fertilizer' },
];

const DOSE_UNITS = ['ml', 'gms', 'kg', 'L', '%'] as const;
type DoseUnit = (typeof DOSE_UNITS)[number];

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
  const [isCategoryOpen, setIsCategoryOpen] = useState(false);

  const [item, setItem] = useState('');
  const [dose, setDose] = useState('');
  const [doseUnit, setDoseUnit] = useState<DoseUnit>('ml');

  const [alt1, setAlt1] = useState('');
  const [alt1Dose, setAlt1Dose] = useState('');
  const [alt1Unit, setAlt1Unit] = useState<DoseUnit>('ml');

  const [alt2, setAlt2] = useState('');
  const [alt2Dose, setAlt2Dose] = useState('');
  const [alt2Unit, setAlt2Unit] = useState<DoseUnit>('ml');

  const [openUnitRow, setOpenUnitRow] = useState<'MAIN' | 'ALT1' | 'ALT2' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setSprayType(undefined);
    setIsCategoryOpen(false);
    setItem('');
    setDose('');
    setDoseUnit('ml');
    setAlt1('');
    setAlt1Dose('');
    setAlt1Unit('ml');
    setAlt2('');
    setAlt2Dose('');
    setAlt2Unit('ml');
    setOpenUnitRow(null);
    setError(null);
  }, [visible]);

  const formatAlt = (name: string, val: string, unit: DoseUnit): string | undefined => {
    const cleanName = name.trim();
    if (!cleanName) return undefined;
    const cleanVal = val.trim();
    return cleanVal ? `${cleanName} (${cleanVal} ${unit})` : cleanName;
  };

  const handleSave = async () => {
    if (!item.trim()) {
      setError('Please enter primary item name.');
      return;
    }
    const doseStr = dose.trim() ? `${dose.trim()} ${doseUnit}` : undefined;
    try {
      await createTemplate.mutateAsync({
        item: item.trim(),
        sprayType,
        dose: doseStr,
        alternative1: formatAlt(alt1, alt1Dose, alt1Unit),
        alternative2: formatAlt(alt2, alt2Dose, alt2Unit),
      });
      onCreated?.({ item: item.trim(), dose: doseStr });
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.message ?? 'Could not save, please try again.');
    }
  };

  const renderUnitDropdown = (
    rowKey: 'MAIN' | 'ALT1' | 'ALT2',
    currentUnit: DoseUnit,
    onSelect: (u: DoseUnit) => void,
  ) => {
    const isOpen = openUnitRow === rowKey;
    return (
      <View style={{ width: 72, position: 'relative', zIndex: isOpen ? 50 : 1 }}>
        <TouchableOpacity
          style={styles.unitDropdownBtn}
          activeOpacity={0.8}
          onPress={() => setOpenUnitRow(isOpen ? null : rowKey)}
        >
          <Text style={styles.unitDropdownText}>{currentUnit}</Text>
          <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={13} color="#64748b" />
        </TouchableOpacity>
        {isOpen && (
          <View style={styles.unitDropdownMenu}>
            {DOSE_UNITS.map((u) => (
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
            <Text style={styles.modalTitle}>Add Dose Item</Text>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Ionicons name="close" size={20} color="#475569" />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {/* 1. Category (Spray Type) Dropdown at the Top */}
            <Text style={[styles.modalLabel, { marginTop: 2 }]}>Category (Spray Type)</Text>
            <TouchableOpacity
              style={[styles.dropdownButton, sprayType && { borderColor: themeColor }]}
              activeOpacity={0.8}
              onPress={() => setIsCategoryOpen(!isCategoryOpen)}
            >
              <Text style={[styles.dropdownButtonText, !sprayType && { color: '#94a3b8' }]}>
                {SPRAY_TYPE_OPTIONS.find((opt) => opt.key === sprayType)?.label ?? 'Select Category (Spray Type)'}
              </Text>
              <Ionicons name={isCategoryOpen ? 'chevron-up' : 'chevron-down'} size={18} color="#64748b" />
            </TouchableOpacity>

            {isCategoryOpen ? (
              <View style={styles.dropdownMenu}>
                {SPRAY_TYPE_OPTIONS.map((opt) => {
                  const isSelected = opt.key === sprayType;
                  return (
                    <TouchableOpacity
                      key={opt.key}
                      style={[styles.dropdownItem, isSelected && { backgroundColor: themeColor + '15' }]}
                      onPress={() => {
                        setSprayType(isSelected ? undefined : opt.key);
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

            {/* 2. Table Header: Product Name | Dose | Unit */}
            <View style={styles.tableHeaderRow}>
              <Text style={[styles.tableColHeader, { flex: 1 }]}>Product Name</Text>
              <Text style={[styles.tableColHeader, { width: 68, textAlign: 'center' }]}>Dose</Text>
              <Text style={[styles.tableColHeader, { width: 72, textAlign: 'center' }]}>Unit</Text>
            </View>

            {/* Primary Item Row */}
            <Text style={styles.rowTag}>Item *</Text>
            <View style={[styles.tableRow, { zIndex: openUnitRow === 'MAIN' ? 30 : 1 }]}>
              <TextInput
                style={[styles.tableNameInput, { flex: 1 }]}
                value={item}
                onChangeText={setItem}
                placeholder="e.g. Propiconazole 25% EC"
                placeholderTextColor="#94a3b8"
              />
              <TextInput
                style={styles.tableDoseInput}
                value={dose}
                onChangeText={setDose}
                placeholder="2"
                placeholderTextColor="#94a3b8"
                keyboardType="numeric"
              />
              {renderUnitDropdown('MAIN', doseUnit, setDoseUnit)}
            </View>

            {/* Alternative 1 Row */}
            <Text style={styles.rowTag}>Alternative 1 (Optional)</Text>
            <View style={[styles.tableRow, { zIndex: openUnitRow === 'ALT1' ? 30 : 1 }]}>
              <TextInput
                style={[styles.tableNameInput, { flex: 1 }]}
                value={alt1}
                onChangeText={setAlt1}
                placeholder="Alternative product 1"
                placeholderTextColor="#94a3b8"
              />
              <TextInput
                style={styles.tableDoseInput}
                value={alt1Dose}
                onChangeText={setAlt1Dose}
                placeholder="2"
                placeholderTextColor="#94a3b8"
                keyboardType="numeric"
              />
              {renderUnitDropdown('ALT1', alt1Unit, setAlt1Unit)}
            </View>

            {/* Alternative 2 Row */}
            <Text style={styles.rowTag}>Alternative 2 (Optional)</Text>
            <View style={[styles.tableRow, { zIndex: openUnitRow === 'ALT2' ? 30 : 1 }]}>
              <TextInput
                style={[styles.tableNameInput, { flex: 1 }]}
                value={alt2}
                onChangeText={setAlt2}
                placeholder="Alternative product 2"
                placeholderTextColor="#94a3b8"
              />
              <TextInput
                style={styles.tableDoseInput}
                value={alt2Dose}
                onChangeText={setAlt2Dose}
                placeholder="2"
                placeholderTextColor="#94a3b8"
                keyboardType="numeric"
              />
              {renderUnitDropdown('ALT2', alt2Unit, setAlt2Unit)}
            </View>

            <View style={styles.helperBanner}>
              <Ionicons name="swap-horizontal" size={14} color="#0284c7" />
              <Text style={styles.helperBannerText}>
                Selecting any of these 3 products automatically shows the other 2 as alternatives to the farmer if one is unavailable.
              </Text>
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
                  <Text style={styles.saveBtnText}>Save Item</Text>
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
