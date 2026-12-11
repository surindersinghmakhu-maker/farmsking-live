import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from '@/src/utils/haptics';
import { useRouter } from 'expo-router';
import {
  INITIAL_CROP_CATEGORIES,
  INITIAL_CROPS_LIST,
  CROP_UNITS,
  LAND_AREA_UNITS,
  IRRIGATION_TYPES,
  CropCategory,
  CropItem,
  CropUnit,
  LandAreaUnit,
  HarvestType,
  IrrigationType,
} from '@/constants/cropCategoriesData';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { CalendarDatePickerModal } from './CalendarDatePickerModal';
import { RegisteredCropField } from '@/src/store/crops-context';
import { useLanguage } from '@/src/store/language-context';

export interface CropFormValues {
  crop: CropItem;
  category: CropCategory;
  fieldName: string;
  area: string;
  areaUnit: LandAreaUnit;
  sowingDate: string;
  unit: CropUnit;
  pricePerUnit: string;
  minPricePerUnit?: string;
  maxPricePerUnit?: string;
  stage: 'PLANTATION' | 'VEGETATIVE' | 'FLOWERING' | 'HARVESTING' | 'COMPLETED' | 'SOWING' | 'GROWTH';
  harvestType: HarvestType;
  irrigationType: IrrigationType;
  plantCount?: string;
}

interface CropCategorySelectorModalProps {
  visible: boolean;
  onClose: () => void;
  onSaveCropForm: (values: CropFormValues) => void;
  customCrops?: CropItem[];
  editingCrop?: RegisteredCropField | null;
  onDeleteCrop?: (crop: RegisteredCropField) => void;
  onOpenUpgradeModal?: () => void;
}

const tap = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};

// Multi-language dictionary for Crop Category Selector Modal
const MODAL_I18N: Record<string, Record<string, string>> = {
  en: {
    editTitle: 'Edit Crop Details',
    registerTitle: 'Register Crop',
    editSubtitle: 'Update specifications & field telemetry below',
    registerSubtitle: 'Enter plot dimensions & cultivation parameters',
    activeRecord: 'Active Record',
    cropId: 'Crop ID',
    cropSelection: '1. CROP SELECTION',
    plotDimensions: '2. PLOT & FIELD DIMENSIONS',
    cultivationHarvesting: '3. CULTIVATION & HARVESTING',
    cropName: 'Crop Name',
    selectCropCount: 'Select Crop',
    varietyOptional: 'Variety (Optional)',
    varietyPlaceholder: 'e.g. Desi / Hybrid',
    customCropPlaceholder: 'e.g. Custom Crop Name',
    fieldNameLabel: 'Plot / Field Name',
    fieldNamePlaceholder: 'e.g. Field Plot 1',
    sowingDateLabel: 'Sowing Date',
    areaSizeLabel: 'Area Size',
    areaUnitLabel: 'Area Unit',
    plantsOptional: 'Plants (Opt.)',
    plantsPlaceholder: 'e.g. 500',
    growthStageLabel: 'Growth Stage',
    stagePlantation: '🌱 Planting',
    stageVegetative: '🌿 Vegetative',
    stageFlowering: '🌸 Flowering',
    stageHarvesting: '🌾 Harvesting',
    irrigationSystemLabel: 'Irrigation System',
    measurementUnitLabel: 'Measurement Unit',
    harvestPatternLabel: 'Harvest Pattern',
    dailyHarvestContinuous: 'Daily Harvest (Continuous)',
    oneTimeHarvest: '🌾 1-Time Harvest (Single)',
    updateCropBtn: 'Update',
    saveCropBtn: 'Save Crop & Field Details',
    selectCategoryTitle: 'Select Crop Category',
    selectCategorySub: 'Tap any category to filter crop list',
    availableCropsTitle: 'Available Crops',
    categoryPrefix: 'Category',
    noCropsFound: 'No crops found in this category.',
    selectLandAreaTitle: 'Select Land Area Unit',
    selectLandAreaSub: 'Tap your preferred unit of land measurement',
    selectIrrigationTitle: 'Select Irrigation System',
    selectIrrigationSub: 'Choose how this field plot is irrigated',
    selectMeasurementTitle: 'Select Measurement Unit',
    selectMeasurementSub: 'Select harvest & trading unit for this crop',
    plotDefaultSuffix: 'Plot 1',
    upgradePlan: 'Upgrade Plan Now 👑',
    irrigationBorewell: 'Tube Well / Borewell',
    irrigationCanal: 'Canal Water',
    irrigationDrip: 'Drip Irrigation',
    irrigationSprinkler: 'Sprinkler System',
    irrigationRainfed: 'Rainfed (Barani)',
    unitKg: 'KG (Kilogram)',
    unitQuintal: 'Quintal (100 KG)',
    unitPieces: 'Pieces (Pcs)',
    unitBunch: 'Bunch',
    unitDozen: 'Dozen',
    unitBox: 'Box / Crate',
    unitSet: 'Set',
    areaKilla: 'Killa (Acre)',
    areaBigha: 'Bigha',
    areaMarla: 'Marla',
    areaKanal: 'Kanal',
    areaBiswa: 'Biswa',
    areaKattha: 'Kattha',
    areaGuntha: 'Guntha',
    areaSquareMeter: 'Square Meter (sq m)',
    catFlowers: 'Flowers & Floriculture',
    catVegetables: 'Vegetables',
    catFruits: 'Fruits & Orchards',
    catGrains: 'Grains & Cereals',
    catPulses: 'Pulses & Legumes',
    catOilseeds: 'Oilseeds',
    catFodder: 'Fodder Crops',
    catHerbs: 'Herbs & Medicinal',
    catOther: 'Other / Custom Crop',
  },
};

const getCategoryLabel = (id: string, name: string, dict: Record<string, string>) => {
  switch (id) {
    case 'flowers': return dict.catFlowers || name;
    case 'vegetables': return dict.catVegetables || name;
    case 'fruits': return dict.catFruits || name;
    case 'cereals':
    case 'grains': return dict.catGrains || name;
    case 'pulses': return dict.catPulses || name;
    case 'oilseeds': return dict.catOilseeds || name;
    case 'fodder': return dict.catFodder || name;
    case 'medicinal':
    case 'herbs': return dict.catHerbs || name;
    case 'spices': return 'Spices & Condiments';
    case 'commercial': return 'Commercial & Cash Crops';
    case 'plantation': return 'Plantation Crops';
    case 'other': return dict.catOther || name;
    default: return name;
  }
};

const getIrrigationLabel = (type: string, fallback: string, dict: Record<string, string>) => {
  if (type.includes('Tube Well') || type.includes('Borewell')) return dict.irrigationBorewell || fallback;
  if (type.includes('Canal')) return dict.irrigationCanal || fallback;
  if (type.includes('Drip')) return dict.irrigationDrip || fallback;
  if (type.includes('Sprinkler')) return dict.irrigationSprinkler || fallback;
  if (type.includes('Rainfed')) return dict.irrigationRainfed || fallback;
  return fallback;
};

const getUnitLabel = (unit: string, fallback: string, dict: Record<string, string>) => {
  switch (unit) {
    case 'KG': return dict.unitKg || fallback;
    case 'Quintal': return dict.unitQuintal || fallback;
    case 'Pieces': return dict.unitPieces || fallback;
    case 'Bunch': return dict.unitBunch || fallback;
    case 'Dozen': return dict.unitDozen || fallback;
    case 'Box / Crate': return dict.unitBox || fallback;
    case 'Set': return dict.unitSet || fallback;
    default: return fallback;
  }
};

const getAreaUnitLabel = (unit: string, fallback: string, dict: Record<string, string>) => {
  if (unit.includes('Killa') || unit.includes('Acre')) return dict.areaKilla || fallback;
  if (unit.includes('Bigha')) return dict.areaBigha || fallback;
  if (unit.includes('Marla')) return dict.areaMarla || fallback;
  if (unit.includes('Kanal')) return dict.areaKanal || fallback;
  if (unit.includes('Biswa')) return dict.areaBiswa || fallback;
  if (unit.includes('Kattha')) return dict.areaKattha || fallback;
  if (unit.includes('Guntha')) return dict.areaGuntha || fallback;
  if (unit.includes('Square Meter')) return dict.areaSquareMeter || fallback;
  return fallback;
};

export const CropCategorySelectorModal: React.FC<CropCategorySelectorModalProps> = ({
  visible,
  onClose,
  onSaveCropForm,
  customCrops,
  editingCrop,
  onDeleteCrop,
  onOpenUpgradeModal,
}) => {
  const router = useRouter();
  const { language } = useLanguage();
  const dict = MODAL_I18N.en;

  const [selectedCatId, setSelectedCatId] = useState<string>('flowers');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isCategoryPickerOpen, setIsCategoryPickerOpen] = useState<boolean>(false);

  // Single Unified Form Modal
  const [selectedCrop, setSelectedCrop] = useState<CropItem | null>(null);
  const [isCatDropdownOpen, setIsCatDropdownOpen] = useState<boolean>(false);
  const [isCropDropdownOpen, setIsCropDropdownOpen] = useState<boolean>(false);
  const [cropSearchQuery, setCropSearchQuery] = useState<string>('');
  const [showAllCategoriesInDropdown, setShowAllCategoriesInDropdown] = useState<boolean>(false);
  const [isCropPickerOpen, setIsCropPickerOpen] = useState<boolean>(false);
  const [isAreaUnitPickerOpen, setIsAreaUnitPickerOpen] = useState<boolean>(false);
  const [isIrrigationPickerOpen, setIsIrrigationPickerOpen] = useState<boolean>(false);
  const [isCropUnitPickerOpen, setIsCropUnitPickerOpen] = useState<boolean>(false);
  const [isStagePickerOpen, setIsStagePickerOpen] = useState<boolean>(false);
  const [isHarvestPickerOpen, setIsHarvestPickerOpen] = useState<boolean>(false);

  // Form Fields
  const [fieldName, setFieldName] = useState('');
  const [area, setArea] = useState('1');
  const [plantCount, setPlantCount] = useState('');
  const [selectedAreaUnit, setSelectedAreaUnit] = useState<LandAreaUnit>('Killa (Acre)');
  const [selectedIrrigation, setSelectedIrrigation] = useState<IrrigationType>('Tube Well / Borewell');
  const [cropStage, setCropStage] = useState<'PLANTATION' | 'VEGETATIVE' | 'FLOWERING' | 'HARVESTING' | 'COMPLETED' | 'SOWING' | 'GROWTH'>('PLANTATION');
  const [sowingDate, setSowingDate] = useState(() =>
    new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
  );
  const [selectedSeason, setSelectedSeason] = useState<string>('Rabi (Winter)');
  const [isCalendarOpen, setIsCalendarOpen] = useState<boolean>(false);
  const [selectedUnit, setSelectedUnit] = useState<CropUnit>('KG');
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  const [customCropName, setCustomCropName] = useState('');
  const [varietyName, setVarietyName] = useState('');
  const [customHarvestType, setCustomHarvestType] = useState<HarvestType>('CONTINUOUS');

  useEffect(() => {
    if (visible && editingCrop) {
      setFieldName(editingCrop.fieldName || '');

      // Parse area & land area unit accurately
      if (editingCrop.area) {
        const parts = editingCrop.area.trim().split(' ');
        const numericVal = parts[0];
        setArea(numericVal || '1');

        const restUnitText = parts.slice(1).join(' ').trim();
        const foundUnit = LAND_AREA_UNITS?.find(
          (u) => u.unit.toLowerCase() === restUnitText.toLowerCase() || u.label.toLowerCase() === restUnitText.toLowerCase()
        );
        if (foundUnit) {
          setSelectedAreaUnit(foundUnit.unit);
        }
      } else {
        setArea('1');
      }

      setVarietyName(editingCrop.variety || '');
      setPlantCount(editingCrop.plantCount ? String(editingCrop.plantCount) : '');
      if (editingCrop.sowingDate) setSowingDate(editingCrop.sowingDate);
      if (editingCrop.unit) setSelectedUnit(editingCrop.unit);
      if (editingCrop.stage) setCropStage(editingCrop.stage);
      if (editingCrop.irrigationType) setSelectedIrrigation(editingCrop.irrigationType);
      if (editingCrop.harvestType) setCustomHarvestType(editingCrop.harvestType);

      const matchedCat = INITIAL_CROP_CATEGORIES?.find((c) => c.name === editingCrop.categoryName) || INITIAL_CROP_CATEGORIES[0];
      setSelectedCatId(matchedCat.id);

      const baseName = editingCrop.cropName.replace(/\s*\([^)]*\)/g, '').trim();
      setSelectedCrop({
        id: editingCrop.id,
        categoryId: matchedCat.id,
        name: baseName,
        hindiName: baseName,
        variety: editingCrop.variety,
        defaultUnit: editingCrop.unit,
        harvestType: editingCrop.harvestType,
      });
    } else if (visible && !editingCrop) {
      // Reset form defaults when adding a new crop
      setFieldName('');
      setArea('1');
      setVarietyName('');
      setPlantCount('');
      setSelectedIrrigation('Tube Well / Borewell');
      setCustomHarvestType('CONTINUOUS');
      setSowingDate(new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }));
      setSelectedCrop(null);
      setIsCatDropdownOpen(false);
      setIsCropDropdownOpen(false);
      setCropSearchQuery('');
      setShowAllCategoriesInDropdown(false);
    }
  }, [visible, editingCrop]);

  const allCrops = customCrops || INITIAL_CROPS_LIST;

  const currentCategory = useMemo(() => {
    return (
      INITIAL_CROP_CATEGORIES?.find((c) => c.id === selectedCatId) ||
      INITIAL_CROP_CATEGORIES[0]
    );
  }, [selectedCatId]);

  // Filter crops belonging to selected category for modal
  const filteredCrops = useMemo(() => {
    const list = allCrops.filter((crop) => crop.categoryId === selectedCatId);
    if (!searchQuery.trim()) return list;
    return list.filter(
      (crop) =>
        crop.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (crop.variety && crop.variety.toLowerCase().includes(searchQuery.toLowerCase()))
    );
  }, [allCrops, selectedCatId, searchQuery]);

  // Filter crops for inline dropdown list with intelligent search
  const displayedCrops = useMemo(() => {
    const q = cropSearchQuery.trim().toLowerCase();
    if (showAllCategoriesInDropdown) {
      if (!q) return allCrops;
      return allCrops.filter(
        (crop) =>
          crop.name.toLowerCase().includes(q) ||
          (crop.variety && crop.variety.toLowerCase().includes(q))
      );
    }
    if (!q) {
      return allCrops.filter((crop) => crop.categoryId === selectedCatId);
    }
    const withinCategory = allCrops.filter(
      (crop) =>
        crop.categoryId === selectedCatId &&
        (crop.name.toLowerCase().includes(q) || (crop.variety && crop.variety.toLowerCase().includes(q)))
    );
    if (withinCategory.length > 0) return withinCategory;
    return allCrops.filter(
      (crop) =>
        crop.name.toLowerCase().includes(q) || (crop.variety && crop.variety.toLowerCase().includes(q))
    );
  }, [allCrops, selectedCatId, cropSearchQuery, showAllCategoriesInDropdown]);

  const handleSelectCategory = (catId: string) => {
    tap();
    setSelectedCatId(catId);
    setSearchQuery('');
    setCropSearchQuery('');
    setCustomCropName('');
    setCustomHarvestType('CONTINUOUS');
    setIsCategoryPickerOpen(false);
    setShowAllCategoriesInDropdown(false);
  };

  const handleAddCustomCrop = () => {
    if (!customCropName.trim()) return;
    tap();
    handleSelectCropItem({
      id: `custom-${Date.now()}`,
      categoryId: 'other',
      name: customCropName.trim(),
      hindiName: customCropName.trim(),
      harvestType: customHarvestType,
    });
  };

  const handleSelectCropItem = (crop: CropItem) => {
    tap();
    setSelectedCrop(crop);
    if (crop.categoryId && crop.categoryId !== selectedCatId) {
      setSelectedCatId(crop.categoryId);
    }
    if (!fieldName.trim()) {
      setFieldName(`${crop.name} ${dict.plotDefaultSuffix || 'Plot 1'}`);
    }
    setSelectedUnit(crop.defaultUnit || 'KG');
    setVarietyName(crop.variety || '');
    if (crop.harvestType) {
      setCustomHarvestType(crop.harvestType);
    }
    setIsCropDropdownOpen(false);
    setCropSearchQuery('');
    setShowAllCategoriesInDropdown(false);
  };

  const handleFormSubmit = () => {
    tap();
    const baseCrop = selectedCrop || filteredCrops[0] || {
      id: `custom-${Date.now()}`,
      categoryId: selectedCatId,
      name: customCropName || 'Crop',
      hindiName: customCropName || 'Crop',
      harvestType: 'CONTINUOUS',
    };
    const cropToSave: CropItem = {
      ...baseCrop,
      variety: varietyName.trim() || undefined,
    };
    const finalFieldName = fieldName.trim() ? fieldName.trim() : `${cropToSave.name || 'Crop'} ${dict.plotDefaultSuffix || 'Plot 1'}`;

    onSaveCropForm({
      crop: cropToSave,
      category: currentCategory,
      fieldName: finalFieldName,
      area: area.trim() || '1',
      areaUnit: selectedAreaUnit,
      sowingDate: sowingDate,
      unit: selectedUnit || 'KG',
      pricePerUnit: '',
      stage: cropStage,
      harvestType: cropToSave.harvestType || 'CONTINUOUS',
      irrigationType: selectedIrrigation,
      plantCount: plantCount.trim() || undefined,
    });
    // Reset state & close
    setSelectedCrop(null);
    setFieldName('');
    setArea('1');
    setVarietyName('');
    setPlantCount('');
    setSowingDate(new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }));
    setErrorNotice(null);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.modalCard}>
          {/* Header */}
          <View style={styles.headerRow}>
            <View style={styles.headerBadge}>
              <Ionicons name="leaf" size={18} color="#16a34a" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.modalTitle}>{editingCrop ? dict.editTitle : dict.registerTitle}</Text>
              <Text style={styles.modalSub}>{editingCrop ? dict.editSubtitle : dict.registerSubtitle}</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} activeOpacity={0.7} onPress={onClose}>
              <Ionicons name="close" size={18} color="#64748b" />
            </TouchableOpacity>
          </View>

          {editingCrop ? (
            <View style={styles.cropIdRibbon}>
              <Ionicons name="finger-print-outline" size={15} color="#0284c7" />
              <Text style={styles.cropIdText}>
                {dict.cropId}: <Text style={{ fontFamily: FONT.extraBold, color: '#0369a1' }}>{editingCrop.cropId || (editingCrop.id?.startsWith('C-') ? editingCrop.id : `C-${editingCrop.id?.slice(0, 6).toUpperCase()}`)}</Text>
              </Text>
              <View style={styles.cropIdVerifiedPill}>
                <Text style={styles.cropIdVerifiedText}>{dict.activeRecord}</Text>
              </View>
            </View>
          ) : null}

          <ScrollView style={{ maxHeight: 540 }} showsVerticalScrollIndicator={false}>
            {/* SECTION 1: CROP IDENTITY & SELECTION */}
            <View style={styles.formSectionCard}>
              <View style={styles.sectionHeaderRow}>
                <Ionicons name="grid-outline" size={13} color="#16a34a" />
                <Text style={styles.sectionHeaderTitle}>{dict.cropSelection}</Text>
              </View>

              {/* 2-Column Responsive Dropdown Row: Category Dropdown & Crop Item Dropdown */}
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
                {/* 1. Category Dropdown Selector */}
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabelCompact} numberOfLines={1}>
                    Crop Category *
                  </Text>
                  <TouchableOpacity
                    style={[
                      styles.cropDropdownTriggerBtn,
                      {
                        borderColor: isCatDropdownOpen ? '#16a34a' : '#cbd5e1',
                        backgroundColor: isCatDropdownOpen ? '#f0fdf4' : '#ffffff',
                      },
                    ]}
                    activeOpacity={0.8}
                    onPress={() => {
                      tap();
                      setIsCatDropdownOpen(!isCatDropdownOpen);
                      setIsCropDropdownOpen(false);
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
                      <Ionicons name={currentCategory.icon as any} size={14} color={currentCategory.color} />
                      <Text style={styles.cropDropdownTriggerText} numberOfLines={1}>
                        {getCategoryLabel(currentCategory.id, currentCategory.name, dict)}
                      </Text>
                    </View>
                    <Ionicons
                      name={isCatDropdownOpen ? "chevron-up" : "chevron-down"}
                      size={13}
                      color="#64748b"
                    />
                  </TouchableOpacity>
                </View>

                {/* 2. Crop Item Dropdown Selector */}
                <View style={{ flex: 1.2 }}>
                  <Text style={styles.inputLabelCompact} numberOfLines={1}>
                    {dict.cropName} *
                  </Text>
                  {selectedCatId !== 'other' ? (
                    <TouchableOpacity
                      style={[
                        styles.cropDropdownTriggerBtn,
                        {
                          borderColor: isCropDropdownOpen ? '#16a34a' : selectedCrop ? '#16a34a' : '#cbd5e1',
                          backgroundColor: isCropDropdownOpen || selectedCrop ? '#f0fdf4' : '#ffffff',
                        },
                      ]}
                      activeOpacity={0.8}
                      onPress={() => {
                        tap();
                        setIsCropDropdownOpen(!isCropDropdownOpen);
                        setIsCatDropdownOpen(false);
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
                        <Ionicons
                          name="leaf"
                          size={14}
                          color={selectedCrop ? '#16a34a' : currentCategory.color}
                        />
                        <Text
                          style={[
                            styles.cropDropdownTriggerText,
                            selectedCrop && { color: '#16a34a', fontFamily: FONT.bold },
                          ]}
                          numberOfLines={1}
                        >
                          {selectedCrop ? selectedCrop.name : `${dict.selectCropCount} (${filteredCrops.length})`}
                        </Text>
                      </View>
                      <Ionicons
                        name={isCropDropdownOpen ? "chevron-up" : "chevron-down"}
                        size={13}
                        color={selectedCrop ? '#16a34a' : "#64748b"}
                      />
                    </TouchableOpacity>
                  ) : (
                    <TextInput
                      style={styles.compactFormInput}
                      placeholder={dict.customCropPlaceholder}
                      placeholderTextColor="#94a3b8"
                      value={customCropName}
                      onChangeText={(text) => {
                        setCustomCropName(text);
                        setFieldName(text.trim() ? `${text.trim()} ${dict.plotDefaultSuffix || 'Plot 1'}` : '');
                      }}
                    />
                  )}
                </View>
              </View>

              {/* 1. FULL-WIDTH CATEGORY SELECTOR PANEL (when isCatDropdownOpen is true) */}
              {isCatDropdownOpen && (
                <View style={styles.inlineDropdownCard}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, paddingHorizontal: 2 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Ionicons name="grid-outline" size={14} color="#16a34a" />
                      <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#334155', letterSpacing: 0.3 }}>
                        SELECT CROP CATEGORY ({INITIAL_CROP_CATEGORIES.length})
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.panelCloseBtn}
                      onPress={() => setIsCatDropdownOpen(false)}
                    >
                      <Ionicons name="close" size={14} color="#64748b" />
                      <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#64748b' }}>Close</Text>
                    </TouchableOpacity>
                  </View>

                  <ScrollView style={{ maxHeight: 240 }} nestedScrollEnabled showsVerticalScrollIndicator={true}>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {INITIAL_CROP_CATEGORIES.map((cat) => {
                        const isSelected = cat.id === selectedCatId;
                        const catLabel = getCategoryLabel(cat.id, cat.name, dict);
                        const count = allCrops.filter((c) => c.categoryId === cat.id).length;
                        return (
                          <TouchableOpacity
                            key={cat.id}
                            style={[
                              styles.categoryGridCard,
                              isSelected && { backgroundColor: '#f0fdf4', borderColor: '#16a34a' },
                            ]}
                            activeOpacity={0.7}
                            onPress={() => {
                              handleSelectCategory(cat.id);
                              setIsCatDropdownOpen(false);
                              setIsCropDropdownOpen(true);
                            }}
                          >
                            <View style={[styles.cropListIconBadge, { backgroundColor: cat.bg }]}>
                              <Ionicons name={cat.icon as any} size={14} color={cat.color} />
                            </View>
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text
                                style={[styles.cropListItemTitle, { fontSize: 12 }, isSelected && { color: '#16a34a', fontFamily: FONT.bold }]}
                                numberOfLines={1}
                              >
                                {catLabel}
                              </Text>
                            </View>
                            <View style={[styles.compactTileBadge, { backgroundColor: isSelected ? '#dcfce7' : '#f1f5f9' }]}>
                              <Text style={[styles.compactTileBadgeText, { color: isSelected ? '#15803d' : '#64748b' }]}>
                                {count > 0 ? `${count}` : '+'}
                              </Text>
                            </View>
                            {isSelected && (
                              <Ionicons name="checkmark-circle" size={14} color="#16a34a" />
                            )}
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </ScrollView>
                </View>
              )}

              {/* 2. FULL-WIDTH CROP ITEMS SELECTOR PANEL (when isCropDropdownOpen is true) */}
              {isCropDropdownOpen && (
                <View style={styles.inlineDropdownCard}>
                  {/* Panel Top Header Bar */}
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, paddingHorizontal: 2 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
                      <View style={[styles.categoryPillTag, { backgroundColor: currentCategory.bg }]}>
                        <Ionicons name={currentCategory.icon as any} size={12} color={currentCategory.color} />
                        <Text style={[styles.categoryPillTagText, { color: currentCategory.color }]} numberOfLines={1}>
                          {getCategoryLabel(currentCategory.id, currentCategory.name, dict)}
                        </Text>
                      </View>
                      <Text style={{ fontSize: 11, fontFamily: FONT.semiBold, color: '#64748b' }}>
                        ({displayedCrops.length} {displayedCrops.length === 1 ? 'Crop' : 'Crops'})
                      </Text>
                    </View>

                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      {/* Toggle All Categories / Current Category */}
                      <TouchableOpacity
                        style={[
                          styles.filterPillBtn,
                          showAllCategoriesInDropdown && { backgroundColor: '#16a34a', borderColor: '#16a34a' },
                        ]}
                        activeOpacity={0.7}
                        onPress={() => {
                          tap();
                          setShowAllCategoriesInDropdown(!showAllCategoriesInDropdown);
                        }}
                      >
                        <Ionicons
                          name={showAllCategoriesInDropdown ? "layers" : "layers-outline"}
                          size={11}
                          color={showAllCategoriesInDropdown ? '#ffffff' : '#475569'}
                        />
                        <Text style={[styles.filterPillBtnText, showAllCategoriesInDropdown && { color: '#ffffff' }]}>
                          {showAllCategoriesInDropdown ? 'In Category' : 'All Crops'}
                        </Text>
                      </TouchableOpacity>

                      {/* Close Button */}
                      <TouchableOpacity
                        style={styles.panelCloseBtn}
                        onPress={() => setIsCropDropdownOpen(false)}
                      >
                        <Ionicons name="close" size={14} color="#64748b" />
                        <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#64748b' }}>Close</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* Search Bar */}
                  <View style={styles.dropdownSearchRow}>
                    <Ionicons name="search-outline" size={15} color="#64748b" />
                    <TextInput
                      style={styles.dropdownSearchInput}
                      placeholder="Search crop name or variety (e.g. Marigold, Rose, Wheat)..."
                      placeholderTextColor="#94a3b8"
                      value={cropSearchQuery}
                      onChangeText={setCropSearchQuery}
                      autoFocus={Platform.OS === 'web'}
                    />
                    {cropSearchQuery.length > 0 && (
                      <TouchableOpacity onPress={() => setCropSearchQuery('')}>
                        <Ionicons name="close-circle" size={16} color="#94a3b8" />
                      </TouchableOpacity>
                    )}
                  </View>

                  {/* Scrollable Crops List */}
                  <ScrollView style={{ maxHeight: 280, marginTop: 8 }} nestedScrollEnabled showsVerticalScrollIndicator={true}>
                    {displayedCrops.length > 0 ? (
                      displayedCrops.map((crop) => {
                        const isSelected = selectedCrop?.id === crop.id || selectedCrop?.name.toLowerCase() === crop.name.toLowerCase();
                        const isCont = (crop.harvestType || 'CONTINUOUS') === 'CONTINUOUS';
                        const cropCat = INITIAL_CROP_CATEGORIES?.find((c) => c.id === crop.categoryId) || currentCategory;

                        return (
                          <TouchableOpacity
                            key={crop.id}
                            style={[
                              styles.cropDropdownListItem,
                              isSelected && { backgroundColor: '#f0fdf4', borderColor: '#16a34a' },
                            ]}
                            activeOpacity={0.7}
                            onPress={() => handleSelectCropItem(crop)}
                          >
                            <View style={[styles.cropListIconBadge, { backgroundColor: cropCat.bg }]}>
                              <Ionicons name={(cropCat.icon as any) || 'leaf'} size={15} color={cropCat.color} />
                            </View>

                            <View style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                <Text style={[styles.cropListItemTitle, isSelected && { color: '#16a34a', fontFamily: FONT.bold }]}>
                                  {crop.name}
                                </Text>
                                {crop.variety ? (
                                  <View style={styles.cropVarietyBadge}>
                                    <Text style={styles.cropVarietyBadgeText}>{crop.variety}</Text>
                                  </View>
                                ) : null}
                                {showAllCategoriesInDropdown && crop.categoryId !== selectedCatId && (
                                  <View style={[styles.cropCategoryTag, { backgroundColor: cropCat.bg }]}>
                                    <Text style={[styles.cropCategoryTagText, { color: cropCat.color }]}>
                                      {cropCat.name}
                                    </Text>
                                  </View>
                                )}
                              </View>
                              {crop.season || crop.duration || crop.defaultUnit ? (
                                <Text style={styles.cropListItemMeta} numberOfLines={1}>
                                  {[crop.season, crop.duration, crop.defaultUnit ? `Default: ${crop.defaultUnit}` : ''].filter(Boolean).join(' • ')}
                                </Text>
                              ) : null}
                            </View>

                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                              <View style={[styles.miniHarvestBadge, isCont ? { backgroundColor: '#e0f2fe', borderColor: '#bae6fd' } : { backgroundColor: '#fef3c7', borderColor: '#fde68a' }]}>
                                <Text style={[styles.miniHarvestBadgeText, isCont ? { color: '#0369a1' } : { color: '#b45309' }]}>
                                  {isCont ? '🌿 Daily Harvest' : '🌾 1-Time Harvest'}
                                </Text>
                              </View>

                              {isSelected ? (
                                <Ionicons name="checkmark-circle" size={18} color="#16a34a" />
                              ) : (
                                <Ionicons name="chevron-forward" size={14} color="#cbd5e1" />
                              )}
                            </View>
                          </TouchableOpacity>
                        );
                      })
                    ) : (
                      <View style={styles.dropdownEmptyRow}>
                        <Ionicons name="leaf-outline" size={28} color="#cbd5e1" />
                        <Text style={styles.dropdownEmptyText}>
                          No crops found matching "{cropSearchQuery}"
                        </Text>
                        <TouchableOpacity
                          style={styles.addCustomFromSearchBtn}
                          onPress={() => {
                            tap();
                            setSelectedCatId('other');
                            setCustomCropName(cropSearchQuery);
                            setFieldName(cropSearchQuery ? `${cropSearchQuery} ${dict.plotDefaultSuffix || 'Plot 1'}` : '');
                            setIsCropDropdownOpen(false);
                            setCropSearchQuery('');
                          }}
                        >
                          <Ionicons name="add-circle-outline" size={15} color="#16a34a" />
                          <Text style={styles.addCustomFromSearchBtnText}>
                            Add "{cropSearchQuery}" as Custom Crop
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </ScrollView>
                </View>
              )}

              {/* Variety Input Row */}
              <View style={{ marginTop: 8 }}>
                <Text style={styles.inputLabelCompact} numberOfLines={1}>{dict.varietyOptional}</Text>
                <TextInput
                  style={styles.compactFormInput}
                  placeholder={dict.varietyPlaceholder}
                  placeholderTextColor="#94a3b8"
                  value={varietyName}
                  onChangeText={setVarietyName}
                />
              </View>
            </View>

            {/* SECTION 2: PLOT & FIELD DIMENSIONS */}
            <View style={styles.formSectionCard}>
              <View style={styles.sectionHeaderRow}>
                <Ionicons name="location-outline" size={13} color="#0284c7" />
                <Text style={[styles.sectionHeaderTitle, { color: '#0284c7' }]}>{dict.plotDimensions}</Text>
              </View>

              {/* Row: Field Name + Sowing Date */}
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1.2 }}>
                  <Text style={styles.inputLabelCompact}>{dict.fieldNameLabel} *</Text>
                  <TextInput
                    style={styles.compactFormInput}
                    placeholder={dict.fieldNamePlaceholder}
                    placeholderTextColor="#94a3b8"
                    value={fieldName}
                    onChangeText={setFieldName}
                  />
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabelCompact}>{dict.sowingDateLabel} *</Text>
                  <TouchableOpacity
                    style={styles.calendarSelector}
                    activeOpacity={0.8}
                    onPress={() => {
                      tap();
                      setIsCalendarOpen(true);
                    }}
                  >
                    <Ionicons name="calendar-outline" size={14} color="#16a34a" />
                    <Text style={styles.calendarSelectorDate} numberOfLines={1}>
                      {sowingDate}
                    </Text>
                    <Ionicons name="chevron-down" size={11} color="#64748b" />
                  </TouchableOpacity>
                </View>
              </View>

              {/* 3-Column: Area Size + Land Unit + Plants Count */}
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabelCompact} numberOfLines={1}>{dict.areaSizeLabel} *</Text>
                  <TextInput
                    style={styles.compactFormInput}
                    placeholder="e.g. 1"
                    placeholderTextColor="#94a3b8"
                    keyboardType="numeric"
                    value={area}
                    onChangeText={setArea}
                  />
                </View>

                <View style={{ flex: 1.2 }}>
                  <Text style={styles.inputLabelCompact} numberOfLines={1}>{dict.areaUnitLabel} *</Text>
                  <TouchableOpacity
                    style={styles.dropdownUnitSelectorBtn}
                    activeOpacity={0.8}
                    onPress={() => {
                      tap();
                      setIsAreaUnitPickerOpen(true);
                    }}
                  >
                    <Ionicons name="map-outline" size={13} color="#16a34a" />
                    <Text style={styles.dropdownUnitSelectorText} numberOfLines={1}>
                      {getAreaUnitLabel(selectedAreaUnit, selectedAreaUnit, dict)}
                    </Text>
                    <Ionicons name="chevron-down" size={11} color="#64748b" />
                  </TouchableOpacity>
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabelCompact} numberOfLines={1}>{dict.plantsOptional}</Text>
                  <TextInput
                    style={styles.compactFormInput}
                    placeholder={dict.plantsPlaceholder}
                    placeholderTextColor="#94a3b8"
                    keyboardType="numeric"
                    value={plantCount}
                    onChangeText={setPlantCount}
                  />
                </View>
              </View>
            </View>

            {/* SECTION 3: CULTIVATION & HARVESTING (Clean 2x2 Premium Dropdowns) */}
            <View style={styles.formSectionCard}>
              <View style={styles.sectionHeaderRow}>
                <Ionicons name="construct-outline" size={13} color="#d97706" />
                <Text style={[styles.sectionHeaderTitle, { color: '#d97706' }]}>{dict.cultivationHarvesting}</Text>
              </View>

              {/* Row 1: Growth Stage + Harvest Pattern Dropdowns */}
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.inputLabelCompact} numberOfLines={1}>{dict.growthStageLabel} *</Text>
                  {(() => {
                    const stageOptions = [
                      { key: 'PLANTATION', label: dict.stagePlantation, color: '#d97706', icon: 'leaf-outline' as const },
                      { key: 'VEGETATIVE', label: dict.stageVegetative, color: '#0284c7', icon: 'trending-up-outline' as const },
                      { key: 'FLOWERING', label: dict.stageFlowering, color: '#e11d48', icon: 'flower-outline' as const },
                      { key: 'HARVESTING', label: dict.stageHarvesting, color: '#16a34a', icon: 'basket-outline' as const },
                    ];
                    const activeStage = stageOptions.find((s) => s.key === cropStage) || stageOptions[0];
                    return (
                      <TouchableOpacity
                        style={styles.dropdownUnitSelectorBtn}
                        activeOpacity={0.8}
                        onPress={() => {
                          tap();
                          setIsStagePickerOpen(true);
                        }}
                      >
                        <Ionicons name={activeStage.icon} size={14} color={activeStage.color} />
                        <Text style={styles.dropdownUnitSelectorText} numberOfLines={1}>
                          {activeStage.label}
                        </Text>
                        <Ionicons name="chevron-down" size={11} color="#64748b" />
                      </TouchableOpacity>
                    );
                  })()}
                </View>

                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.inputLabelCompact} numberOfLines={1}>{dict.harvestPatternLabel} *</Text>
                  <TouchableOpacity
                    style={styles.dropdownUnitSelectorBtn}
                    activeOpacity={0.8}
                    onPress={() => {
                      tap();
                      setIsHarvestPickerOpen(true);
                    }}
                  >
                    <Ionicons
                      name={customHarvestType === 'CONTINUOUS' ? 'repeat-outline' : 'calendar-outline'}
                      size={14}
                      color={customHarvestType === 'CONTINUOUS' ? '#16a34a' : '#d97706'}
                    />
                    <Text style={styles.dropdownUnitSelectorText} numberOfLines={1}>
                      {customHarvestType === 'CONTINUOUS' ? dict.dailyHarvestContinuous : dict.oneTimeHarvest}
                    </Text>
                    <Ionicons name="chevron-down" size={11} color="#64748b" />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Row 2: Irrigation System + Crop Measurement Unit Dropdowns */}
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.inputLabelCompact} numberOfLines={1}>{dict.irrigationSystemLabel} *</Text>
                  <TouchableOpacity
                    style={styles.dropdownUnitSelectorBtn}
                    activeOpacity={0.8}
                    onPress={() => {
                      tap();
                      setIsIrrigationPickerOpen(true);
                    }}
                  >
                    <Ionicons
                      name={(IRRIGATION_TYPES?.find((irr) => irr.type === selectedIrrigation)?.icon as any) || 'water-outline'}
                      size={14}
                      color="#0284c7"
                    />
                    <Text style={styles.dropdownUnitSelectorText} numberOfLines={1}>
                      {getIrrigationLabel(selectedIrrigation, selectedIrrigation, dict)}
                    </Text>
                    <Ionicons name="chevron-down" size={11} color="#64748b" />
                  </TouchableOpacity>
                </View>

                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.inputLabelCompact} numberOfLines={1}>{dict.measurementUnitLabel} *</Text>
                  <TouchableOpacity
                    style={styles.dropdownUnitSelectorBtn}
                    activeOpacity={0.8}
                    onPress={() => {
                      tap();
                      setIsCropUnitPickerOpen(true);
                    }}
                  >
                    <Ionicons
                      name={(CROP_UNITS?.find((u) => u.unit === selectedUnit)?.icon as any) || 'scale-outline'}
                      size={14}
                      color="#16a34a"
                    />
                    <Text style={styles.dropdownUnitSelectorText} numberOfLines={1}>
                      {getUnitLabel(selectedUnit, selectedUnit, dict)}
                    </Text>
                    <Ionicons name="chevron-down" size={11} color="#64748b" />
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            {errorNotice ? (
              <View style={{ gap: 6, marginVertical: 6, alignItems: 'center' }}>
                <Text style={styles.errorText}>{errorNotice}</Text>
                {errorNotice.toLowerCase().includes('upgrade') ? (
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
                    onPress={() => {
                      onClose();
                      if (onOpenUpgradeModal) {
                        onOpenUpgradeModal();
                      } else {
                        router.push('/(user)/(tabs)/wallet' as never);
                      }
                    }}
                  >
                    <Ionicons name="sparkles" size={15} color="#ffffff" />
                    <Text style={{ color: '#ffffff', fontFamily: FONT.bold, fontSize: 13 }}>{dict.upgradePlan}</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : null}

            {editingCrop && onDeleteCrop ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 }}>
                <TouchableOpacity
                  style={[styles.submitFormBtn, { flex: 1, minWidth: 0, backgroundColor: '#16a34a', marginTop: 0 }]}
                  activeOpacity={0.85}
                  onPress={handleFormSubmit}
                >
                  <Ionicons name="checkmark-circle" size={18} color="#ffffff" />
                  <Text style={styles.submitFormText} numberOfLines={1}>{dict.updateCropBtn}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.submitFormBtn,
                    {
                      flexShrink: 0,
                      paddingHorizontal: 18,
                      backgroundColor: '#fef2f2',
                      borderWidth: 1,
                      borderColor: '#fecaca',
                      marginTop: 0,
                    },
                  ]}
                  activeOpacity={0.85}
                  onPress={() => onDeleteCrop(editingCrop)}
                >
                  <Ionicons name="trash-outline" size={17} color="#dc2626" />
                  <Text style={[styles.submitFormText, { color: '#dc2626' }]} numberOfLines={1}>Delete</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                style={[styles.submitFormBtn, { backgroundColor: '#16a34a', marginTop: 8 }]}
                activeOpacity={0.85}
                onPress={handleFormSubmit}
              >
                <Ionicons name="checkmark-circle" size={18} color="#ffffff" />
                <Text style={styles.submitFormText}>{editingCrop ? dict.updateCropBtn : dict.saveCropBtn}</Text>
              </TouchableOpacity>
            )}
          </ScrollView>
        </View>

        {/* COMPACT CATEGORY PICKER MODAL */}
        <Modal visible={isCategoryPickerOpen} transparent animationType="slide">
          <View style={styles.overlay}>
            <View style={styles.pickerModalCard}>
              <View style={styles.headerRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalTitle}>{dict.selectCategoryTitle}</Text>
                  <Text style={styles.modalSub}>{dict.selectCategorySub}</Text>
                </View>
                <TouchableOpacity style={styles.closeBtn} onPress={() => setIsCategoryPickerOpen(false)}>
                  <Ionicons name="close" size={20} color="#475569" />
                </TouchableOpacity>
              </View>

              <View style={styles.categoryGridContainer}>
                {INITIAL_CROP_CATEGORIES.map((cat) => {
                  const isSelected = cat.id === selectedCatId;
                  const count = allCrops.filter((c) => c.categoryId === cat.id).length;
                  const catLabel = getCategoryLabel(cat.id, cat.name, dict);
                  return (
                    <TouchableOpacity
                      key={cat.id}
                      style={[
                        styles.compactGridTile,
                        isSelected
                          ? { backgroundColor: cat.color, borderColor: cat.color }
                          : { backgroundColor: cat.bg, borderColor: 'transparent' },
                      ]}
                      activeOpacity={0.8}
                      onPress={() => handleSelectCategory(cat.id)}
                    >
                      <Ionicons name={cat.icon as any} size={15} color={isSelected ? '#ffffff' : cat.color} />
                      <Text style={[styles.compactTileTitle, { color: isSelected ? '#ffffff' : cat.color }]} numberOfLines={1}>
                        {catLabel}
                      </Text>
                      <View style={[styles.compactTileBadge, { backgroundColor: isSelected ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.7)' }]}>
                        <Text style={[styles.compactTileBadgeText, { color: isSelected ? '#ffffff' : cat.color }]}>
                          {count}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </View>
        </Modal>

        {/* COMPACT CROP ITEMS PICKER MODAL */}
        <Modal visible={isCropPickerOpen} transparent animationType="slide">
          <View style={styles.overlay}>
            <View style={styles.pickerModalCard}>
              <View style={styles.headerRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalTitle}>{dict.availableCropsTitle} ({filteredCrops.length})</Text>
                  <Text style={styles.modalSub}>{dict.categoryPrefix}: {getCategoryLabel(currentCategory.id, currentCategory.name, dict)}</Text>
                </View>
                <TouchableOpacity style={styles.closeBtn} onPress={() => setIsCropPickerOpen(false)}>
                  <Ionicons name="close" size={20} color="#475569" />
                </TouchableOpacity>
              </View>

              {/* Search bar inside modal */}
              <View style={[styles.dropdownSearchRow, { marginVertical: 8 }]}>
                <Ionicons name="search-outline" size={14} color="#64748b" />
                <TextInput
                  style={styles.dropdownSearchInput}
                  placeholder="Search crop or variety..."
                  placeholderTextColor="#94a3b8"
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                />
                {searchQuery.length > 0 && (
                  <TouchableOpacity onPress={() => setSearchQuery('')}>
                    <Ionicons name="close-circle" size={15} color="#94a3b8" />
                  </TouchableOpacity>
                )}
              </View>

              <ScrollView style={{ maxHeight: 380 }} showsVerticalScrollIndicator={true}>
                <View style={{ gap: 6, paddingVertical: 4 }}>
                  {filteredCrops.length > 0 ? (
                    filteredCrops.map((crop) => {
                      const isSelected = selectedCrop?.id === crop.id || selectedCrop?.name.toLowerCase() === crop.name.toLowerCase();
                      const isCont = (crop.harvestType || 'CONTINUOUS') === 'CONTINUOUS';
                      return (
                        <TouchableOpacity
                          key={crop.id}
                          style={[
                            styles.cropDropdownListItem,
                            isSelected && { backgroundColor: '#f0fdf4', borderColor: '#16a34a' },
                          ]}
                          activeOpacity={0.8}
                          onPress={() => {
                            tap();
                            setIsCropPickerOpen(false);
                            handleSelectCropItem(crop);
                          }}
                        >
                          <View style={[styles.cropListIconBadge, { backgroundColor: currentCategory.bg }]}>
                            <Ionicons name="leaf" size={14} color={currentCategory.color} />
                          </View>

                          <View style={{ flex: 1 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <Text style={[styles.cropListItemTitle, isSelected && { color: '#16a34a', fontFamily: FONT.bold }]}>
                                {crop.name}
                              </Text>
                              {crop.variety ? (
                                <Text style={styles.cropListItemVariety}>({crop.variety})</Text>
                              ) : null}
                            </View>
                            {crop.season || crop.duration ? (
                              <Text style={styles.cropListItemMeta}>
                                {[crop.season, crop.duration].filter(Boolean).join(' • ')}
                              </Text>
                            ) : null}
                          </View>

                          <View style={[styles.miniHarvestBadge, isCont ? { backgroundColor: '#e0f2fe' } : { backgroundColor: '#fef3c7' }]}>
                            <Text style={[styles.miniHarvestBadgeText, isCont ? { color: '#0369a1' } : { color: '#b45309' }]}>
                              {isCont ? 'Daily Harvest' : '1-Time Harvest'}
                            </Text>
                          </View>

                          {isSelected && (
                            <Ionicons name="checkmark-circle" size={16} color="#16a34a" style={{ marginLeft: 4 }} />
                          )}
                        </TouchableOpacity>
                      );
                    })
                  ) : (
                    <View style={styles.emptyWrap}>
                      <Ionicons name="leaf-outline" size={28} color="#cbd5e1" />
                      <Text style={styles.emptyText}>{dict.noCropsFound}</Text>
                    </View>
                  )}
                </View>
              </ScrollView>
            </View>
          </View>
        </Modal>

        {/* CALENDAR DATE PICKER MODAL */}
        <CalendarDatePickerModal
          visible={isCalendarOpen}
          onClose={() => setIsCalendarOpen(false)}
          onSelectDate={(formattedDate, season) => {
            setSowingDate(formattedDate);
            setSelectedSeason(season);
          }}
          initialDate={sowingDate}
        />

        {/* COMPACT LAND AREA UNIT PICKER MODAL */}
        <Modal visible={isAreaUnitPickerOpen} transparent animationType="slide">
          <View style={styles.overlay}>
            <View style={styles.pickerModalCard}>
              <View style={styles.headerRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalTitle}>{dict.selectLandAreaTitle}</Text>
                  <Text style={styles.modalSub}>{dict.selectLandAreaSub}</Text>
                </View>
                <TouchableOpacity style={styles.closeBtn} onPress={() => setIsAreaUnitPickerOpen(false)}>
                  <Ionicons name="close" size={20} color="#475569" />
                </TouchableOpacity>
              </View>

              <View style={{ gap: 8, paddingVertical: 8 }}>
                {LAND_AREA_UNITS.map((u) => {
                  const isSelected = u.unit === selectedAreaUnit;
                  const unitLabel = getAreaUnitLabel(u.unit, u.label, dict);
                  return (
                    <TouchableOpacity
                      key={u.unit}
                      style={[
                        styles.unitOptionRow,
                        isSelected && { backgroundColor: '#f0fdf4', borderColor: '#16a34a' },
                      ]}
                      onPress={() => {
                        tap();
                        setSelectedAreaUnit(u.unit);
                        setIsAreaUnitPickerOpen(false);
                      }}
                    >
                      <Ionicons name="map-outline" size={16} color={isSelected ? '#16a34a' : '#64748b'} />
                      <Text style={[styles.unitOptionText, isSelected && { color: '#16a34a', fontFamily: FONT.bold }]}>
                        {unitLabel}
                      </Text>
                      {isSelected ? <Ionicons name="checkmark-circle" size={18} color="#16a34a" /> : null}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </View>
        </Modal>

        {/* COMPACT GROWTH STAGE PICKER MODAL */}
        <Modal visible={isStagePickerOpen} transparent animationType="slide">
          <View style={styles.overlay}>
            <View style={styles.pickerModalCard}>
              <View style={styles.headerRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalTitle}>{dict.growthStageLabel}</Text>
                  <Text style={styles.modalSub}>Select current crop growth stage</Text>
                </View>
                <TouchableOpacity style={styles.closeBtn} onPress={() => setIsStagePickerOpen(false)}>
                  <Ionicons name="close" size={20} color="#475569" />
                </TouchableOpacity>
              </View>

              <View style={{ gap: 8, paddingVertical: 8 }}>
                {[
                  { key: 'PLANTATION', label: dict.stagePlantation, color: '#d97706', bg: '#fffbeb', icon: 'leaf-outline' as const },
                  { key: 'VEGETATIVE', label: dict.stageVegetative, color: '#0284c7', bg: '#f0f9ff', icon: 'trending-up-outline' as const },
                  { key: 'FLOWERING', label: dict.stageFlowering, color: '#e11d48', bg: '#fff1f2', icon: 'flower-outline' as const },
                  { key: 'HARVESTING', label: dict.stageHarvesting, color: '#16a34a', bg: '#f0fdf4', icon: 'basket-outline' as const },
                ].map((st) => {
                  const isSelected = st.key === cropStage;
                  return (
                    <TouchableOpacity
                      key={st.key}
                      style={[
                        styles.unitOptionRow,
                        isSelected && { backgroundColor: st.bg, borderColor: st.color },
                      ]}
                      onPress={() => {
                        tap();
                        setCropStage(st.key as any);
                        setIsStagePickerOpen(false);
                      }}
                    >
                      <Ionicons name={st.icon} size={18} color={isSelected ? st.color : '#64748b'} />
                      <Text style={[styles.unitOptionText, isSelected && { color: st.color, fontFamily: FONT.bold }]}>
                        {st.label}
                      </Text>
                      {isSelected ? <Ionicons name="checkmark-circle" size={18} color={st.color} /> : null}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </View>
        </Modal>

        {/* COMPACT HARVEST PATTERN PICKER MODAL */}
        <Modal visible={isHarvestPickerOpen} transparent animationType="slide">
          <View style={styles.overlay}>
            <View style={styles.pickerModalCard}>
              <View style={styles.headerRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalTitle}>{dict.harvestPatternLabel}</Text>
                  <Text style={styles.modalSub}>Choose how this crop is harvested</Text>
                </View>
                <TouchableOpacity style={styles.closeBtn} onPress={() => setIsHarvestPickerOpen(false)}>
                  <Ionicons name="close" size={20} color="#475569" />
                </TouchableOpacity>
              </View>

              <View style={{ gap: 8, paddingVertical: 8 }}>
                {[
                  { key: 'CONTINUOUS' as const, label: dict.dailyHarvestContinuous, color: '#16a34a', bg: '#f0fdf4', icon: 'repeat-outline' as const },
                  { key: 'ONE_TIME' as const, label: dict.oneTimeHarvest, color: '#d97706', bg: '#fffbeb', icon: 'calendar-outline' as const },
                ].map((hp) => {
                  const isSelected = hp.key === customHarvestType;
                  return (
                    <TouchableOpacity
                      key={hp.key}
                      style={[
                        styles.unitOptionRow,
                        isSelected && { backgroundColor: hp.bg, borderColor: hp.color },
                      ]}
                      onPress={() => {
                        tap();
                        setCustomHarvestType(hp.key);
                        setIsHarvestPickerOpen(false);
                      }}
                    >
                      <Ionicons name={hp.icon} size={18} color={isSelected ? hp.color : '#64748b'} />
                      <Text style={[styles.unitOptionText, isSelected && { color: hp.color, fontFamily: FONT.bold }]}>
                        {hp.label}
                      </Text>
                      {isSelected ? <Ionicons name="checkmark-circle" size={18} color={hp.color} /> : null}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </View>
        </Modal>

        {/* COMPACT IRRIGATION SYSTEM PICKER MODAL */}
        <Modal visible={isIrrigationPickerOpen} transparent animationType="slide">
          <View style={styles.overlay}>
            <View style={styles.pickerModalCard}>
              <View style={styles.headerRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalTitle}>{dict.selectIrrigationTitle}</Text>
                  <Text style={styles.modalSub}>{dict.selectIrrigationSub}</Text>
                </View>
                <TouchableOpacity style={styles.closeBtn} onPress={() => setIsIrrigationPickerOpen(false)}>
                  <Ionicons name="close" size={20} color="#475569" />
                </TouchableOpacity>
              </View>

              <View style={{ gap: 8, paddingVertical: 8 }}>
                {IRRIGATION_TYPES.map((irr) => {
                  const isSelected = irr.type === selectedIrrigation;
                  const irrLabel = getIrrigationLabel(irr.type, irr.label, dict);
                  return (
                    <TouchableOpacity
                      key={irr.type}
                      style={[
                        styles.unitOptionRow,
                        isSelected && { backgroundColor: '#f0f9ff', borderColor: '#0284c7' },
                      ]}
                      onPress={() => {
                        tap();
                        setSelectedIrrigation(irr.type);
                        setIsIrrigationPickerOpen(false);
                      }}
                    >
                      <Ionicons name={irr.icon as any} size={18} color={isSelected ? '#0284c7' : '#64748b'} />
                      <Text style={[styles.unitOptionText, isSelected && { color: '#0284c7', fontFamily: FONT.bold }]}>
                        {irrLabel}
                      </Text>
                      {isSelected ? <Ionicons name="checkmark-circle" size={18} color="#0284c7" /> : null}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </View>
        </Modal>

        {/* COMPACT CROP MEASUREMENT UNIT PICKER MODAL */}
        <Modal visible={isCropUnitPickerOpen} transparent animationType="slide">
          <View style={styles.overlay}>
            <View style={styles.pickerModalCard}>
              <View style={styles.headerRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalTitle}>{dict.selectMeasurementTitle}</Text>
                  <Text style={styles.modalSub}>{dict.selectMeasurementSub}</Text>
                </View>
                <TouchableOpacity style={styles.closeBtn} onPress={() => setIsCropUnitPickerOpen(false)}>
                  <Ionicons name="close" size={20} color="#475569" />
                </TouchableOpacity>
              </View>

              <View style={{ gap: 8, paddingVertical: 8 }}>
                {CROP_UNITS.map((u) => {
                  const isSelected = u.unit === selectedUnit;
                  const unitLabel = getUnitLabel(u.unit, u.label, dict);
                  return (
                    <TouchableOpacity
                      key={u.unit}
                      style={[
                        styles.unitOptionRow,
                        isSelected && { backgroundColor: '#f0fdf4', borderColor: '#16a34a' },
                      ]}
                      onPress={() => {
                        tap();
                        setSelectedUnit(u.unit);
                        setIsCropUnitPickerOpen(false);
                      }}
                    >
                      <Ionicons name={(u.icon as any) || 'scale-outline'} size={18} color={isSelected ? '#16a34a' : '#64748b'} />
                      <Text style={[styles.unitOptionText, isSelected && { color: '#16a34a', fontFamily: FONT.bold }]}>
                        {unitLabel}
                      </Text>
                      {isSelected ? <Ionicons name="checkmark-circle" size={18} color="#16a34a" /> : null}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </View>
        </Modal>
      </View>
    </Modal>
  );
};


const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: Platform.OS === 'web' ? 'center' : 'flex-end',
    alignItems: 'center',
    padding: Platform.OS === 'web' ? 16 : 0,
  },
  modalCard: {
    width: '100%',
    maxWidth: 620,
    maxHeight: '92%',
    backgroundColor: '#ffffff',
    borderRadius: Platform.OS === 'web' ? 20 : 0,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 18,
    paddingBottom: Platform.OS === 'web' ? 20 : 28,
    borderWidth: Platform.OS === 'web' ? 1.5 : 0,
    borderColor: '#e2e8f0',
    ...premiumShadow('#000000', 'lg'),
  },
  pickerModalCard: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '85%',
    backgroundColor: '#ffffff',
    borderRadius: Platform.OS === 'web' ? 20 : 0,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 18,
    paddingBottom: 28,
    borderWidth: Platform.OS === 'web' ? 1.5 : 0,
    borderColor: '#e2e8f0',
    ...premiumShadow('#000000', 'lg'),
  },
  headerBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#dcfce7',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cropIdRibbon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#f0f9ff',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#bae6fd',
    marginBottom: 10,
  },
  cropIdText: {
    flex: 1,
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#0369a1',
  },
  cropIdVerifiedPill: {
    backgroundColor: '#e0f2fe',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  cropIdVerifiedText: {
    fontSize: 10,
    fontFamily: FONT.bold,
    color: '#0284c7',
  },
  formSectionCard: {
    backgroundColor: '#f8fafc',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 10,
    marginBottom: 8,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 6,
  },
  sectionHeaderTitle: {
    fontSize: 10.5,
    fontFamily: FONT.extraBold,
    color: '#15803d',
    letterSpacing: 0.5,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  backBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    fontSize: 16,
    fontFamily: FONT.extraBold,
    color: '#0f172a',
  },
  modalSub: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: '#64748b',
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  categorySelectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderRadius: RADIUS.md,
    paddingHorizontal: 10,
    paddingVertical: 9,
    maxWidth: '48%',
  },
  categorySelectText: {
    fontSize: 12.5,
    fontFamily: FONT.bold,
    flexShrink: 1,
  },
  compactSearchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    borderRadius: RADIUS.md,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  compactSearchInput: {
    flex: 1,
    fontSize: 12.5,
    fontFamily: FONT.medium,
    color: '#0f172a',
    padding: 0,
  },
  inputLabelCompact: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#334155',
    marginBottom: 6,
    marginTop: 4,
  },
  compactStageGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  compactStageChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    flexGrow: 1,
  },
  compactStageText: {
    fontSize: 11.5,
    fontFamily: FONT.semiBold,
  },
  compactFormInput: {
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    borderRadius: RADIUS.md,
    paddingHorizontal: 10,
    height: 40,
    fontSize: 13,
    fontFamily: FONT.medium,
    color: '#0f172a',
  },
  selectPromptCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.5,
    borderRadius: RADIUS.lg,
    padding: 12,
    marginTop: 4,
    marginBottom: 8,
  },
  selectPromptTitle: {
    fontSize: 13,
    fontFamily: FONT.bold,
  },
  selectPromptSub: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#64748b',
    marginTop: 2,
  },
  cropDropdownSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderRadius: RADIUS.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 8,
  },
  cropDropdownTitle: {
    fontSize: 12.5,
    fontFamily: FONT.bold,
  },
  cropDropdownSub: {
    fontSize: 10.5,
    fontFamily: FONT.medium,
    color: '#64748b',
    marginTop: 1,
  },
  inlineDropdownCard: {
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
    borderColor: '#16a34a',
    marginTop: 10,
    padding: 10,
    ...premiumShadow('#000000', 'md'),
  },
  categoryGridCard: {
    width: '49%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  categoryPillTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    maxWidth: 180,
  },
  categoryPillTagText: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
  },
  filterPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#f1f5f9',
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  filterPillBtnText: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
    color: '#475569',
  },
  panelCloseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#f8fafc',
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  cropVarietyBadge: {
    backgroundColor: '#f1f5f9',
    borderRadius: RADIUS.xs,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  cropVarietyBadgeText: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#475569',
  },
  cropCategoryTag: {
    borderRadius: RADIUS.xs,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  cropCategoryTagText: {
    fontSize: 9.5,
    fontFamily: FONT.bold,
  },
  addCustomFromSearchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#86efac',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginTop: 6,
  },
  addCustomFromSearchBtnText: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#16a34a',
  },
  dropdownSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#f8fafc',
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 10,
    height: 36,
  },
  dropdownSearchInput: {
    flex: 1,
    fontSize: 12.5,
    fontFamily: FONT.medium,
    color: '#0f172a',
    paddingVertical: 0,
  },
  cropDropdownTriggerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 8,
    height: 40,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
  },
  cropDropdownTriggerText: {
    fontSize: 12.5,
    fontFamily: FONT.semiBold,
    color: '#0f172a',
  },
  categoryDropdownListItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#f1f5f9',
    paddingHorizontal: 10,
    paddingVertical: 9,
    marginBottom: 5,
  },
  cropDropdownListItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 6,
  },
  cropListIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 2,
  },
  cropListItemTitle: {
    fontSize: 13,
    fontFamily: FONT.semiBold,
    color: '#0f172a',
  },
  cropListItemVariety: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: '#64748b',
  },
  cropListItemMeta: {
    fontSize: 10.5,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    marginTop: 1,
  },
  dropdownEmptyRow: {
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  dropdownEmptyText: {
    fontSize: 12,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    textAlign: 'center',
  },
  categoryGridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingVertical: 6,
  },
  compactGridTile: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    paddingHorizontal: 9,
    paddingVertical: 8,
  },
  compactTileTitle: {
    flex: 1,
    fontSize: 12,
    fontFamily: FONT.bold,
  },
  compactTileBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  compactTileBadgeText: {
    fontSize: 9.5,
    fontFamily: FONT.extraBold,
  },
  categoryOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
    marginBottom: 10,
  },
  catOptionIconBg: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catOptionTitle: {
    fontSize: 13.5,
    fontFamily: FONT.bold,
    color: '#0f172a',
  },
  countBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.xs,
  },
  countBadgeText: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
  },
  examplesTagBox: {
    backgroundColor: '#f8fafc',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.xs,
    marginTop: 4,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  examplesTagText: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#475569',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#f8fafc',
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    fontFamily: FONT.medium,
    color: '#0f172a',
  },
  listHeader: {
    marginBottom: 8,
  },
  listHeaderTitle: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
    color: '#94a3b8',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  cropListScroll: {
    maxHeight: 380,
  },
  compactCropRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.md,
    paddingVertical: 7,
    paddingHorizontal: 10,
    marginBottom: 6,
    gap: 8,
    borderWidth: 1,
    borderColor: '#f1f5f9',
  },
  compactCropIcon: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactCropName: {
    fontSize: 12.5,
    fontFamily: FONT.bold,
    color: '#0f172a',
  },
  miniHarvestBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  miniHarvestBadgeText: {
    fontSize: 10,
    fontFamily: FONT.bold,
  },
  cropRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.lg,
    padding: 12,
    marginBottom: 8,
    gap: 12,
    borderWidth: 1,
    borderColor: '#f1f5f9',
  },
  cropIconBg: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customCropBox: {
    backgroundColor: '#f8fafc',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: SPACING.md,
  },
  customCropHint: {
    fontSize: 12,
    fontFamily: FONT.medium,
    color: '#64748b',
    lineHeight: 17,
    marginBottom: 4,
  },
  cropName: {
    fontSize: 14.5,
    fontFamily: FONT.bold,
    color: '#0f172a',
  },
  cropDesc: {
    fontSize: 12,
    fontFamily: FONT.medium,
    color: '#64748b',
    marginTop: 2,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 5,
  },
  miniBadge: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.xs,
  },
  miniBadgeText: {
    fontSize: 10,
    fontFamily: FONT.bold,
    color: '#15803d',
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 30,
    gap: 6,
  },
  emptyText: {
    fontSize: 14,
    fontFamily: FONT.bold,
    color: '#64748b',
  },
  emptySub: {
    fontSize: 12,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    textAlign: 'center',
  },
  selectedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: RADIUS.lg,
    marginBottom: 10,
  },
  selectedCropTitle: {
    fontSize: 15,
    fontFamily: FONT.bold,
  },
  selectedCropSub: {
    fontSize: 12,
    fontFamily: FONT.medium,
    color: '#475569',
    marginTop: 2,
  },
  readOnlyNoticeBox: {
    padding: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    marginBottom: 10,
    gap: 4,
  },
  readOnlyNoticeTitle: {
    flex: 1,
    fontSize: 12.5,
    fontFamily: FONT.bold,
  },
  readOnlyNoticeSub: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    lineHeight: 16,
  },
  inputLabel: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#334155',
    marginTop: 10,
    marginBottom: 4,
  },
  formInput: {
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: '#0f172a',
    backgroundColor: '#f8fafc',
    fontFamily: FONT.medium,
  },
  calendarSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.md,
    paddingHorizontal: 10,
    height: 40,
  },
  calendarSelectorDate: {
    fontSize: 14,
    fontFamily: FONT.bold,
    color: '#15803d',
  },
  calendarSelectorSeason: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
    color: '#16a34a',
    marginTop: 2,
  },
  unitGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginVertical: 4,
  },
  unitChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  unitChipText: {
    fontSize: 11.5,
    fontFamily: FONT.semiBold,
    color: '#475569',
  },
  priceWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    borderRadius: RADIUS.md,
    backgroundColor: '#ffffff',
    paddingHorizontal: 10,
    height: 38,
    gap: 6,
  },
  currencySymbol: {
    fontSize: 16,
    fontFamily: FONT.bold,
    color: '#16a34a',
  },
  priceInput: {
    flex: 1,
    paddingVertical: 10,
    fontSize: 14,
    fontFamily: FONT.bold,
    color: '#0f172a',
  },
  unitSuffix: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#64748b',
  },
  errorText: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#dc2626',
    marginTop: 8,
  },
  submitFormBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 18,
    borderRadius: RADIUS.md,
    paddingVertical: 13,
  },
  submitFormText: {
    color: '#ffffff',
    fontFamily: FONT.bold,
    fontSize: 14.5,
  },
  compactMiniChip: {
    paddingHorizontal: 7,
    paddingVertical: 5,
    borderRadius: RADIUS.xs,
    borderWidth: 1,
  },
  compactMiniText: {
    fontSize: 10.5,
    fontFamily: FONT.medium,
  },
  compactCategoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  compactCategoryText: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
  },
  cropSelectBtnLarge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    marginBottom: 6,
  },
  cropSelectTextLarge: {
    flex: 1,
    fontSize: 13,
    fontFamily: FONT.bold,
  },
  dropdownUnitSelectorBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    borderRadius: RADIUS.md,
    backgroundColor: '#ffffff',
    paddingHorizontal: 10,
    height: 40,
  },
  dropdownUnitSelectorText: {
    flex: 1,
    fontSize: 13,
    fontFamily: FONT.bold,
    color: '#0f172a',
  },
  unitOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
  },
  unitOptionText: {
    flex: 1,
    fontSize: 13.5,
    fontFamily: FONT.medium,
    color: '#0f172a',
  },
  saleInfoCard: {
    backgroundColor: '#f8fafc',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 10,
    marginTop: 8,
  },
  saleCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  saleCardTitle: {
    fontSize: 12.5,
    fontFamily: FONT.bold,
    color: '#0f172a',
  },
});
