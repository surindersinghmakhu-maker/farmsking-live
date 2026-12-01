import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal, TextInput, ScrollView, ActivityIndicator, Platform, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from '@/src/utils/haptics';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { SprayItemTemplate, SprayType } from '@/src/types/api';
import { useExecutiveTheme } from '@/src/store/theme-context';
import {
  useMySprayItemTemplates,
  useCreateSprayItemTemplate,
  useUpdateSprayItemTemplate,
  useDeleteSprayItemTemplate,
} from '@/src/hooks/useSprayItemTemplates';

const tap = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};

const SPRAY_TYPE_OPTIONS: { key: SprayType; label: string }[] = [
  { key: 'PESTICIDE', label: '🐛 Pesticide' },
  { key: 'FUNGICIDE', label: '🍄 Fungicide' },
  { key: 'HERBICIDE', label: '🌿 Herbicide' },
  { key: 'INSECTICIDE', label: '🦟 Insecticide' },
  { key: 'GROWTH_REGULATOR', label: '📈 Growth Regulator' },
  { key: 'OTHER', label: '⚗️ Other / Fertilizer' },
];

const DOSE_UNITS = ['ml', 'gms', 'kg', 'L', '%'] as const;
type DoseUnit = (typeof DOSE_UNITS)[number];

/** Splits a saved dose string like "2 ml" back into its value and unit, for prefilling the edit form. */
function splitDose(dose: string | undefined | null): { value: string; unit: DoseUnit } {
  if (!dose) return { value: '', unit: 'ml' };
  const normalized = dose.trim();
  const match = DOSE_UNITS?.find((u) => normalized.toLowerCase().endsWith(u.toLowerCase()));
  if (!match) {
    if (normalized.toLowerCase().endsWith('gram')) {
      return { value: normalized.slice(0, normalized.length - 4).trim(), unit: 'gms' };
    }
    return { value: normalized, unit: 'ml' };
  }
  return { value: normalized.slice(0, normalized.length - match.length).trim(), unit: match };
}

function splitAlt(alt: string | undefined | null): { name: string; dose: string; unit: DoseUnit } {
  if (!alt) return { name: '', dose: '', unit: 'ml' };
  const match = alt.match(/^(.*)\(([^)]+)\)\s*$/);
  if (!match) return { name: alt, dose: '', unit: 'ml' };
  const parsed = splitDose(match[2]);
  return { name: match[1].trim(), dose: parsed.value, unit: parsed.unit };
}

/** Advisor's reusable item/dose/alternatives library — quick reference table, add/edit/delete rows. */
export function ItemTemplatesSection({ themeColor }: { themeColor: string }) {
  const { isLight, cardBg, cardBorder, textColor, subTextColor, innerBg } = useExecutiveTheme();
  const { data: templates, isLoading } = useMySprayItemTemplates();
  const createTemplate = useCreateSprayItemTemplate();
  const updateTemplate = useUpdateSprayItemTemplate();
  const deleteTemplate = useDeleteSprayItemTemplate();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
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
    if (!isModalOpen) return;
    setIsCategoryOpen(false);
    setOpenUnitRow(null);
    if (!editingId) {
      setItem('');
      setSprayType(undefined);
      setDose('');
      setDoseUnit('ml');
      setAlt1('');
      setAlt1Dose('');
      setAlt1Unit('ml');
      setAlt2('');
      setAlt2Dose('');
      setAlt2Unit('ml');
    }
    setError(null);
  }, [isModalOpen, editingId]);

  const openNew = () => {
    tap();
    setEditingId(null);
    setIsModalOpen(true);
  };

  const openEdit = (tpl: SprayItemTemplate) => {
    tap();
    setEditingId(tpl.id);
    setItem(tpl.item);
    setSprayType(tpl.sprayType ?? undefined);
    const parsedDose = splitDose(tpl.dose);
    setDose(parsedDose.value);
    setDoseUnit(parsedDose.unit);
    const parsedAlt1 = splitAlt(tpl.alternative1);
    setAlt1(parsedAlt1.name);
    setAlt1Dose(parsedAlt1.dose);
    setAlt1Unit(parsedAlt1.unit);
    const parsedAlt2 = splitAlt(tpl.alternative2);
    setAlt2(parsedAlt2.name);
    setAlt2Dose(parsedAlt2.dose);
    setAlt2Unit(parsedAlt2.unit);
    setIsModalOpen(true);
  };

  const formatAlt = (name: string, val: string, unit: DoseUnit): string | undefined => {
    const cleanName = name.trim();
    if (!cleanName) return undefined;
    const cleanVal = val.trim();
    return cleanVal ? `${cleanName} (${cleanVal} ${unit})` : cleanName;
  };

  const handleSave = async () => {
    if (!item.trim()) {
      setError('Please enter item name.');
      return;
    }
    const payload = {
      item: item.trim(),
      sprayType,
      dose: dose.trim() ? `${dose.trim()} ${doseUnit}` : undefined,
      alternative1: formatAlt(alt1, alt1Dose, alt1Unit),
      alternative2: formatAlt(alt2, alt2Dose, alt2Unit),
    };
    try {
      if (editingId) {
        await updateTemplate.mutateAsync({ id: editingId, payload });
      } else {
        await createTemplate.mutateAsync(payload);
      }
      setIsModalOpen(false);
      setEditingId(null);
    } catch (err: any) {
      setError(err?.response?.data?.message ?? 'Could not save, please try again.');
    }
  };

  const handleDelete = (tpl: SprayItemTemplate) => {
    const doDelete = () => deleteTemplate.mutate(tpl.id);
    if (Platform.OS === 'web') {
      if (confirm(`Delete template "${tpl.item}"?`)) doDelete();
    } else {
      Alert.alert('Delete Template?', `Template "${tpl.item}" will be deleted.`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: doDelete },
      ]);
    }
  };

  const isSaving = createTemplate.isPending || updateTemplate.isPending;

  return (
    <View style={[itemTplStyles.card, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#e2e8f0' : cardBorder }]}>
      <View style={itemTplStyles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[itemTplStyles.headerTitle, { color: textColor }]}>Dose Items</Text>
          <Text style={[itemTplStyles.headerSub, { color: subTextColor }]}>Quick-fill library for items, doses, and alternatives.</Text>
        </View>
        <TouchableOpacity style={[itemTplStyles.addBtn, { backgroundColor: themeColor }]} activeOpacity={0.85} onPress={openNew}>
          <Ionicons name="add-circle" size={16} color="#ffffff" />
          <Text style={itemTplStyles.addBtnText}>+ Add Item</Text>
        </TouchableOpacity>
      </View>

      {isLoading ? (
        <ActivityIndicator color={themeColor} style={{ marginVertical: 16 }} />
      ) : (templates ?? []).length === 0 ? (
        <Text style={[itemTplStyles.emptyText, { color: subTextColor }]}>No dose items added yet. Click "+ Add Item" to create.</Text>
      ) : (
        <View style={[itemTplStyles.compactList, { borderColor: isLight ? '#e2e8f0' : cardBorder }]}>
          {(templates ?? []).map((tpl, idx) => (
            <View
              key={tpl.id}
              style={[itemTplStyles.compactRow, { borderBottomColor: isLight ? '#f1f5f9' : cardBorder }, idx === (templates ?? []).length - 1 && { borderBottomWidth: 0 }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[itemTplStyles.compactItemText, { color: textColor }]}>
                  {tpl.item}
                  {tpl.dose ? <Text style={[itemTplStyles.compactDoseText, { color: subTextColor }]}> · {tpl.dose}</Text> : null}
                </Text>
                {tpl.alternative1 || tpl.alternative2 ? (
                  <Text style={[itemTplStyles.compactAltText, { color: subTextColor }]}>
                    Alt: {[tpl.alternative1, tpl.alternative2].filter(Boolean).join(', ')}
                  </Text>
                ) : null}
              </View>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <TouchableOpacity onPress={() => openEdit(tpl)}>
                  <Ionicons name="create-outline" size={17} color={themeColor} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => handleDelete(tpl)}>
                  <Ionicons name="trash-outline" size={17} color="#dc2626" />
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>
      )}

      <Modal visible={isModalOpen} transparent animationType="slide" onRequestClose={() => setIsModalOpen(false)}>
        <View style={itemTplStyles.modalOverlay}>
          <View style={[itemTplStyles.modalCard, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#e2e8f0' : cardBorder }]}>
            <View style={itemTplStyles.modalHeaderRow}>
              <Text style={[itemTplStyles.modalTitle, { color: textColor }]}>{editingId ? '✏️ Edit Dose Item' : '🧪 Add Dose Item'}</Text>
              <TouchableOpacity style={[itemTplStyles.closeBtn, { backgroundColor: isLight ? '#f1f5f9' : innerBg }]} onPress={() => setIsModalOpen(false)}>
                <Ionicons name="close" size={20} color={subTextColor} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {/* 1. Category (Spray Type) Dropdown at the Top */}
              <Text style={[itemTplStyles.modalLabel, { color: textColor, marginTop: 2 }]}>Category (Spray Type)</Text>
              <TouchableOpacity
                style={[
                  itemTplStyles.modalInput,
                  {
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: isLight ? '#f8fafc' : innerBg,
                    borderColor: sprayType ? themeColor : (isLight ? '#e2e8f0' : cardBorder),
                  },
                ]}
                activeOpacity={0.8}
                onPress={() => setIsCategoryOpen((prev) => !prev)}
              >
                <Text style={{ fontSize: 13.5, fontFamily: FONT.medium, color: sprayType ? textColor : subTextColor }}>
                  {SPRAY_TYPE_OPTIONS.find((opt) => opt.key === sprayType)?.label ?? 'Select Category (Spray Type)'}
                </Text>
                <Ionicons name={isCategoryOpen ? 'chevron-up' : 'chevron-down'} size={18} color={subTextColor} />
              </TouchableOpacity>

              {isCategoryOpen ? (
                <View style={[itemTplStyles.dropdownMenu, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#e2e8f0' : cardBorder }]}>
                  {SPRAY_TYPE_OPTIONS.map((opt) => {
                    const isSelected = opt.key === sprayType;
                    return (
                      <TouchableOpacity
                        key={opt.key}
                        style={[itemTplStyles.dropdownItem, { borderBottomColor: isLight ? '#f1f5f9' : 'rgba(255,255,255,0.06)' }, isSelected && { backgroundColor: themeColor + '18' }]}
                        onPress={() => {
                          tap();
                          setSprayType(isSelected ? undefined : opt.key);
                          setIsCategoryOpen(false);
                        }}
                      >
                        <Text style={{ fontSize: 13, fontFamily: isSelected ? FONT.bold : FONT.medium, color: isSelected ? themeColor : textColor }}>
                          {opt.label}
                        </Text>
                        {isSelected ? <Ionicons name="checkmark-circle" size={18} color={themeColor} /> : null}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ) : null}

              {/* 2. Table Header: Product Name | Dose | Unit */}
              <View style={[itemTplStyles.tableHeaderRow, { borderBottomColor: isLight ? '#e2e8f0' : cardBorder }]}>
                <Text style={[itemTplStyles.tableColHeader, { flex: 1, color: subTextColor }]}>Product Name</Text>
                <Text style={[itemTplStyles.tableColHeader, { width: 64, textAlign: 'center', color: subTextColor }]}>Dose</Text>
                <Text style={[itemTplStyles.tableColHeader, { width: 72, textAlign: 'center', color: subTextColor }]}>Unit</Text>
              </View>

              {(
                [
                  { key: 'MAIN', label: 'Item *', name: item, setName: setItem, val: dose, setVal: setDose, unit: doseUnit, setUnit: setDoseUnit, placeholder: 'e.g. Propiconazole 25% EC' },
                  { key: 'ALT1', label: 'Alternative 1', name: alt1, setName: setAlt1, val: alt1Dose, setVal: setAlt1Dose, unit: alt1Unit, setUnit: setAlt1Unit, placeholder: 'Optional alternative product' },
                  { key: 'ALT2', label: 'Alternative 2', name: alt2, setName: setAlt2, val: alt2Dose, setVal: setAlt2Dose, unit: alt2Unit, setUnit: setAlt2Unit, placeholder: 'Optional second alternative' },
                ] as const
              ).map((row) => {
                const isUnitOpen = openUnitRow === row.key;
                return (
                  <View key={row.key} style={{ zIndex: isUnitOpen ? 40 : 1 }}>
                    <Text style={[itemTplStyles.modalLabel, { color: textColor }]}>{row.label}</Text>
                    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                      <TextInput
                        style={[itemTplStyles.modalInput, { flex: 1, backgroundColor: isLight ? '#f8fafc' : innerBg, borderColor: isLight ? '#e2e8f0' : cardBorder, color: textColor }]}
                        value={row.name}
                        onChangeText={row.setName}
                        placeholder={row.placeholder}
                        placeholderTextColor={subTextColor}
                      />
                      <TextInput
                        style={[itemTplStyles.modalInput, { width: 64, textAlign: 'center', backgroundColor: isLight ? '#f8fafc' : innerBg, borderColor: isLight ? '#e2e8f0' : cardBorder, color: textColor }]}
                        value={row.val}
                        onChangeText={row.setVal}
                        placeholder="2"
                        placeholderTextColor={subTextColor}
                        keyboardType="numeric"
                      />
                      <View style={{ width: 72, position: 'relative' }}>
                        <TouchableOpacity
                          style={[
                            itemTplStyles.modalInput,
                            {
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              paddingHorizontal: 8,
                              backgroundColor: isLight ? '#f8fafc' : innerBg,
                              borderColor: isLight ? '#e2e8f0' : cardBorder,
                            },
                          ]}
                          onPress={() => setOpenUnitRow(isUnitOpen ? null : row.key)}
                        >
                          <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: textColor }}>{row.unit}</Text>
                          <Ionicons name={isUnitOpen ? 'chevron-up' : 'chevron-down'} size={13} color={subTextColor} />
                        </TouchableOpacity>
                        {isUnitOpen && (
                          <View style={[itemTplStyles.unitMenu, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#e2e8f0' : cardBorder }]}>
                            {DOSE_UNITS.map((u) => (
                              <TouchableOpacity
                                key={u}
                                style={[itemTplStyles.unitMenuItem, u === row.unit && { backgroundColor: themeColor + '18' }]}
                                onPress={() => {
                                  tap();
                                  row.setUnit(u);
                                  setOpenUnitRow(null);
                                }}
                              >
                                <Text style={{ fontSize: 12.5, fontFamily: u === row.unit ? FONT.bold : FONT.medium, color: u === row.unit ? themeColor : textColor, textAlign: 'center' }}>
                                  {u}
                                </Text>
                              </TouchableOpacity>
                            ))}
                          </View>
                        )}
                      </View>
                    </View>
                  </View>
                );
              })}

              {error ? <Text style={itemTplStyles.errorText}>{error}</Text> : null}

              <TouchableOpacity
                style={[itemTplStyles.saveBtn, { backgroundColor: themeColor }]}
                activeOpacity={0.85}
                disabled={isSaving}
                onPress={handleSave}
              >
                {isSaving ? <ActivityIndicator color="#fff" /> : (
                  <>
                    <Ionicons name="checkmark-circle" size={18} color="#fff" />
                    <Text style={itemTplStyles.saveBtnText}>{editingId ? 'Update Item' : 'Save Item'}</Text>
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

const itemTplStyles = StyleSheet.create({
  card: {
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.md,
    padding: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    ...premiumShadow('#0f172a', 'sm'),
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerTitle: { fontSize: 13.5, fontFamily: FONT.extraBold, color: '#0f172a' },
  headerSub: { fontSize: 10.5, fontFamily: FONT.medium, color: '#64748b', marginTop: 1 },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: RADIUS.pill },
  addBtnText: { color: '#ffffff', fontSize: 11.5, fontFamily: FONT.bold },
  emptyText: { fontSize: 12.5, fontFamily: FONT.medium, color: '#94a3b8', textAlign: 'center', paddingVertical: 20 },
  groupHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6, paddingHorizontal: 2 },
  groupHeaderText: { fontSize: 12, fontFamily: FONT.bold },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 4 },
  chip: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: RADIUS.md, borderWidth: 1, borderColor: '#e2e8f0', backgroundColor: '#f8fafc' },
  chipText: { fontSize: 11.5, fontFamily: FONT.semiBold, color: '#475569' },
  dropdownMenu: { borderRadius: RADIUS.md, borderWidth: 1.5, marginTop: 4, marginBottom: 8, overflow: 'hidden' },
  dropdownItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1 },
  tableHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, marginTop: 6, borderBottomWidth: 1 },
  tableColHeader: { fontSize: 10.5, fontFamily: FONT.bold, textTransform: 'uppercase' },
  unitMenu: {
    position: Platform.OS === 'web' ? 'absolute' : 'relative',
    top: Platform.OS === 'web' ? 42 : 4,
    left: 0,
    right: 0,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    zIndex: 100,
    overflow: 'hidden',
  },
  unitMenuItem: { paddingVertical: 8, paddingHorizontal: 8 },
  compactList: { marginTop: 4, borderWidth: 1, borderColor: '#e2e8f0', borderRadius: RADIUS.md, overflow: 'hidden' },
  compactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  compactItemText: { fontSize: 12.5, fontFamily: FONT.semiBold, color: '#0f172a' },
  compactDoseText: { fontSize: 11.5, fontFamily: FONT.medium, color: '#64748b' },
  compactAltText: { fontSize: 10.5, fontFamily: FONT.medium, color: '#94a3b8', marginTop: 1 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.6)', justifyContent: 'flex-end', alignItems: 'center' },
  modalCard: { width: '100%', maxWidth: 480, maxHeight: '90%', backgroundColor: '#ffffff', borderTopLeftRadius: RADIUS.xl, borderTopRightRadius: RADIUS.xl, padding: SPACING.lg, paddingBottom: 32, ...premiumShadow('#000000', 'lg') },
  modalHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  modalTitle: { fontSize: 16, fontFamily: FONT.extraBold, color: '#0f172a' },
  closeBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#f1f5f9', alignItems: 'center', justifyContent: 'center' },
  modalLabel: { fontSize: 12, fontFamily: FONT.bold, color: '#334155', marginTop: 10, marginBottom: 4 },
  modalInput: { borderWidth: 1.5, borderColor: '#e2e8f0', borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13.5, color: '#0f172a', backgroundColor: '#f8fafc', fontFamily: FONT.medium },
  errorText: { fontSize: 12, fontFamily: FONT.bold, color: '#dc2626', marginTop: 8 },
  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 18, marginBottom: 4, borderRadius: RADIUS.md, paddingVertical: 13 },
  saveBtnText: { color: '#ffffff', fontFamily: FONT.bold, fontSize: 14.5 },
});
