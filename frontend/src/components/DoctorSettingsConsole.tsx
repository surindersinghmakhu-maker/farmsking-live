import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Switch,
  ActivityIndicator,
  Platform,
  Alert,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as Haptics from '@/src/utils/haptics';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { useDoctorSettings, useUpdateDoctorSettings } from '@/src/hooks/useDoctorSettings';
import { useExecutiveTheme } from '@/src/store/theme-context';
import type { DoctorSettingsResponse } from '@/src/api/doctorSettings.api';
import { INITIAL_CROPS_LIST, CROP_CATEGORIES } from '@/constants/cropCategoriesData';
import { showAppToast } from '@/src/components/GlobalToastHost';
import { showAlert } from '@/src/utils/crossPlatformAlert';
import { useLanguage } from '@/src/store/language-context';

// All Indian crops available across FarmsKing
const ALL_SYSTEM_CROPS_DEFAULT = INITIAL_CROPS_LIST.map((c) => c.name);

const tap = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};

// Helper to calculate discounted package fees from 1-month base fee & discount %
export const computeDiscountPrice = (monthlyFee: number, months: number, discountPercent: number) => {
  const base = Math.max(0, Number(monthlyFee) || 0) * months;
  const pct = Math.max(0, Math.min(90, Number(discountPercent) || 0));
  const discounted = Math.round(base * (1 - pct / 100));
  const savings = Math.max(0, base - discounted);
  return { base, discounted, savings, discountPercent: pct };
};

export const DoctorSettingsConsole: React.FC<{ advisorId?: string; initialTab?: 'PROFILE' | 'PLANS' | 'SETTINGS' }> = ({ advisorId, initialTab = 'PLANS' }) => {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isCompact = width < 640;
  const isDesktop = width >= 768;
  const { isLight, cardBg, cardBorder, textColor, subTextColor } = useExecutiveTheme();
  const { t } = useLanguage();
  const { data: settings, isLoading } = useDoctorSettings(advisorId);
  const updateMutation = useUpdateDoctorSettings(advisorId);

  const [activeCPanelTab, setActiveCPanelTab] = useState<'PROFILE' | 'PLANS' | 'SETTINGS'>(initialTab);
  const [activePlanTab, setActivePlanTab] = useState<'MONTHLY' | 'SEASON' | 'SINGLE'>('MONTHLY');
  const [form, setForm] = useState<Partial<DoctorSettingsResponse>>({});
  const [savedNotice, setSavedNotice] = useState(false);
  const [cropPickerExpanded, setCropPickerExpanded] = useState(false);
  const [expandedTier, setExpandedTier] = useState<1 | 2 | 3 | null>(1);
  const [customCropInput, setCustomCropInput] = useState('');
  const [selectedCropCategory, setSelectedCropCategory] = useState<string>('all');
  const [cropSearchQuery, setCropSearchQuery] = useState('');
  const [showSelectedOnly, setShowSelectedOnly] = useState(false);
  const [showMultiMonthDiscounts, setShowMultiMonthDiscounts] = useState(false);

  // Master system crops with category mapping & doctor custom additions
  const masterSystemCrops = React.useMemo(() => {
    const list: { id: string; name: string; categoryId: string; categoryName: string }[] = [];
    const seen = new Set<string>();

    INITIAL_CROPS_LIST.forEach((c) => {
      const clean = c.name.trim();
      const lower = clean.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        const cat = (CROP_CATEGORIES || []).find((cat) => cat.id === c.categoryId);
        list.push({ id: c.id, name: clean, categoryId: c.categoryId, categoryName: cat?.name || 'General' });
      }
    });

    (form.specializedCrops || []).forEach((c) => {
      const clean = c.trim();
      const lower = clean.toLowerCase();
      if (clean && !seen.has(lower)) {
        seen.add(lower);
        list.push({ id: `custom-${clean}`, name: clean, categoryId: 'other', categoryName: 'Custom / Other' });
      }
    });

    return list;
  }, [form.specializedCrops]);

  // Filtered system crops by search query, category, and selected-only toggle
  const filteredSystemCrops = React.useMemo(() => {
    return masterSystemCrops.filter((crop) => {
      if (selectedCropCategory !== 'all' && crop.categoryId !== selectedCropCategory) {
        return false;
      }
      if (showSelectedOnly) {
        const isSel = (form.specializedCrops || []).includes(crop.name);
        if (!isSel) return false;
      }
      if (cropSearchQuery.trim()) {
        const q = cropSearchQuery.trim().toLowerCase();
        return crop.name.toLowerCase().includes(q);
      }
      return true;
    });
  }, [masterSystemCrops, selectedCropCategory, showSelectedOnly, cropSearchQuery, form.specializedCrops]);

  const handleSelectAllFiltered = () => {
    const current = new Set(form.specializedCrops || []);
    filteredSystemCrops.forEach((c) => current.add(c.name));
    setForm((prev) => ({ ...prev, specializedCrops: Array.from(current) }));
  };

  const handleClearFiltered = () => {
    const namesToClear = new Set(filteredSystemCrops.map((c) => c.name));
    const remaining = (form.specializedCrops || []).filter((name) => !namesToClear.has(name));
    setForm((prev) => ({ ...prev, specializedCrops: remaining }));
  };

  useEffect(() => {
    if (settings) {
      setForm({ ...settings });
    }
  }, [settings]);

  const handleToggle = (key: keyof DoctorSettingsResponse) => {
    setForm((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleCropToggle = (crop: string) => {
    const list = form.specializedCrops ? [...form.specializedCrops] : [];
    const index = list.indexOf(crop);
    if (index >= 0) {
      list.splice(index, 1);
    } else {
      list.push(crop);
    }
    setForm((prev) => ({ ...prev, specializedCrops: list }));
  };

  const handleToggleCategoryCheckbox = (catId: string) => {
    const catKey = catId.toUpperCase();
    const currentCats = Array.isArray(form.specializedCategories) ? [...form.specializedCategories] : [];
    const isSelected = currentCats.some((c) => c.toUpperCase() === catKey);
    const catCropNames = masterSystemCrops
      .filter((c) => c.categoryId.toUpperCase() === catKey)
      .map((c) => c.name);
    const currentCrops = Array.isArray(form.specializedCrops) ? [...form.specializedCrops] : [];

    if (isSelected) {
      const nextCats = currentCats.filter((c) => c.toUpperCase() !== catKey);
      const catCropSet = new Set(catCropNames.map((n) => n.toLowerCase()));
      const nextCrops = currentCrops.filter((c) => !catCropSet.has(c.toLowerCase()));
      setForm((prev) => ({ ...prev, specializedCategories: nextCats, specializedCrops: nextCrops }));
    } else {
      const nextCats = [...currentCats, catKey];
      const existingLower = new Set(currentCrops.map((c) => c.toLowerCase()));
      const mergedCrops = [...currentCrops];
      catCropNames.forEach((name) => {
        if (!existingLower.has(name.toLowerCase())) {
          mergedCrops.push(name);
          existingLower.add(name.toLowerCase());
        }
      });
      setForm((prev) => ({ ...prev, specializedCategories: nextCats, specializedCrops: mergedCrops }));
    }
  };

  const handleAddCustomCrop = () => {
    if (!customCropInput.trim()) return;
    const crop = customCropInput.trim();
    const list = form.specializedCrops ? [...form.specializedCrops] : [];
    if (!list.includes(crop)) {
      list.push(crop);
      setForm((prev) => ({ ...prev, specializedCrops: list }));
    }
    setCustomCropInput('');
  };

  const handleSave = async () => {
    // Mandatory fee validation for every enabled care plan
    if (form?.singleConsultationPlanEnabled && !(Number(form.singleConsultationFee ?? 0) > 0)) {
      const msg = 'Please enter a valid fee (> ₹0) for Single Consultation Plan before saving.';
      if (Platform.OS === 'web') showAppToast(msg, 'info');
      else showAlert('Fee Required', msg);
      return;
    }
    if (form?.cropSeasonPlanEnabled && !(Number(form.cropSeasonFee ?? 0) > 0)) {
      const msg = 'Please enter a valid fee (> ₹0) for Crop-Wise Season Plan before saving.';
      if (Platform.OS === 'web') showAppToast(msg, 'info');
      else showAlert('Fee Required', msg);
      return;
    }
    if (form?.monthlyPlanEnabled) {
      if (!(Number(form.monthlyPlan1Fee ?? form.monthlyFee ?? 0) > 0)) {
        const msg = 'Please enter a valid fee (> ₹0) for Monthly Plan 1 before saving.';
        if (Platform.OS === 'web') showAppToast(msg, 'info');
        else showAlert('Fee Required', msg);
        return;
      }
      if (form.monthlyPlan2Enabled && !(Number(form.monthlyPlan2Fee ?? 0) > 0)) {
        const msg = 'Please enter a valid fee (> ₹0) for Monthly Plan 2 before saving.';
        if (Platform.OS === 'web') showAppToast(msg, 'info');
        else showAlert('Fee Required', msg);
        return;
      }
      if (form.monthlyPlan3Enabled && !(Number(form.monthlyPlan3Fee ?? 0) > 0)) {
        const msg = 'Please enter a valid fee (> ₹0) for Monthly Plan 3 before saving.';
        if (Platform.OS === 'web') showAppToast(msg, 'info');
        else showAlert('Fee Required', msg);
        return;
      }
    }

    try {
      const p1 = Number(form.monthlyPlan1Fee ?? form.monthlyFee ?? 0);
      const d3 = Number(form.discount3Months ?? 10);
      const d6 = Number(form.discount6Months ?? 15);
      const d12 = Number(form.discount12Months ?? 25);

      const {
        advisorId: _aid,
        advisorName: _aname,
        advisorMobile: _amob,
        advisorKingId: _akid,
        updatedAt: _uat,
        ...cleanForm
      } = form as any;

      const payload = {
        ...cleanForm,
        monthlyPlan1CropsLimit: Math.max(1, Number(cleanForm.monthlyPlan1CropsLimit ?? 1) || 1),
        monthlyPlan2CropsLimit: Math.max(1, Number(cleanForm.monthlyPlan2CropsLimit ?? 3) || 3),
        monthlyPlan3CropsLimit: Math.max(1, Number(cleanForm.monthlyPlan3CropsLimit ?? 5) || 5),
        cropSeasonDays: Math.max(1, Number(cleanForm.cropSeasonDays ?? 120) || 120),
        maxFarmerCapacity: Math.max(1, Number(cleanForm.maxFarmerCapacity ?? 100) || 100),
        monthlyFee: p1,
        fee3Months: Math.round(p1 * 3 * (1 - d3 / 100)),
        fee6Months: Math.round(p1 * 6 * (1 - d6 / 100)),
        fee12Months: Math.round(p1 * 12 * (1 - d12 / 100)),
      };

      await updateMutation.mutateAsync(payload);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
      if (Platform.OS === 'web') {
        showAppToast('Your doctor settings and plans have been updated successfully.', 'success');
      } else {
        showAlert('Settings Saved', 'Your doctor settings and plans have been updated successfully.');
      }
    } catch (err: any) {
      const rawMsg = err?.response?.data?.message;
      const msg = Array.isArray(rawMsg)
        ? rawMsg.join(', ')
        : rawMsg || 'Could not save doctor settings.';
      if (Platform.OS === 'web') showAppToast(msg, 'info');
      else showAlert('Error', msg);
    }
  };

  if (isLoading || !form) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#10b981" />
        <Text style={[styles.loadingText, { color: subTextColor }]}>
          Loading Doctor Governance Settings...
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.outerShell}>
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      {/* Top heading and top Save button removed per UI request; bottom Save remains */}

      {savedNotice && (
        <View style={styles.successBanner}>
          <Ionicons name="checkmark-circle" size={16} color="#15803d" />
          <Text style={styles.successBannerText}>
            Changes saved and synced.
          </Text>
        </View>
      )}

      {/* C-PANEL TABS: Profile | Plans | Settings */}
      <View
        style={[
          styles.cpanelTabContainer,
          {
            backgroundColor: isLight ? '#f1f5f9' : '#090e17',
            borderColor: isLight ? '#cbd5e1' : 'rgba(255,255,255,0.12)',
          },
        ]}
      >
        <TouchableOpacity
          style={[
            styles.cpanelTabBtn,
            activeCPanelTab === 'PROFILE' && [
              styles.cpanelTabBtnActive,
              { backgroundColor: isLight ? '#ffffff' : '#1e293b' },
            ],
          ]}
          onPress={() => {
            tap();
            setActiveCPanelTab('PROFILE');
          }}
          activeOpacity={0.8}
        >
          <Ionicons
            name="person-circle-outline"
            size={18}
            color={activeCPanelTab === 'PROFILE' ? '#10b981' : (isLight ? '#64748b' : '#94a3b8')}
          />
          <Text
            style={[
              styles.cpanelTabBtnText,
              { color: activeCPanelTab === 'PROFILE' ? (isLight ? '#0f172a' : '#ffffff') : (isLight ? '#64748b' : '#94a3b8') },
              activeCPanelTab === 'PROFILE' && { fontFamily: FONT.bold },
            ]}
            numberOfLines={1}
          >
            Profile
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.cpanelTabBtn,
            activeCPanelTab === 'PLANS' && [
              styles.cpanelTabBtnActive,
              { backgroundColor: isLight ? '#ffffff' : '#1e293b' },
            ],
          ]}
          onPress={() => {
            tap();
            setActiveCPanelTab('PLANS');
          }}
          activeOpacity={0.8}
        >
          <Ionicons
            name="pricetags-outline"
            size={17}
            color={activeCPanelTab === 'PLANS' ? '#10b981' : (isLight ? '#64748b' : '#94a3b8')}
          />
          <Text
            style={[
              styles.cpanelTabBtnText,
              { color: activeCPanelTab === 'PLANS' ? (isLight ? '#0f172a' : '#ffffff') : (isLight ? '#64748b' : '#94a3b8') },
              activeCPanelTab === 'PLANS' && { fontFamily: FONT.bold },
            ]}
            numberOfLines={1}
          >
            Plans
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.cpanelTabBtn,
            activeCPanelTab === 'SETTINGS' && [
              styles.cpanelTabBtnActive,
              { backgroundColor: isLight ? '#ffffff' : '#1e293b' },
            ],
          ]}
          onPress={() => {
            tap();
            setActiveCPanelTab('SETTINGS');
          }}
          activeOpacity={0.8}
        >
          <Ionicons
            name="settings-outline"
            size={17}
            color={activeCPanelTab === 'SETTINGS' ? '#10b981' : (isLight ? '#64748b' : '#94a3b8')}
          />
          <Text
            style={[
              styles.cpanelTabBtnText,
              { color: activeCPanelTab === 'SETTINGS' ? (isLight ? '#0f172a' : '#ffffff') : (isLight ? '#64748b' : '#94a3b8') },
              activeCPanelTab === 'SETTINGS' && { fontFamily: FONT.bold },
            ]}
            numberOfLines={1}
          >
            Settings
          </Text>
        </TouchableOpacity>
      </View>

      {activeCPanelTab === 'PROFILE' ? (
        <>
          {/* SECTION 4: Credentials & E-Parchi */}
      <View style={[styles.sectionCard, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#e2e8f0' : cardBorder }]}>
        <View style={styles.sectionHeaderRow}>
          <View style={styles.iconBadgePurple}>
            <Ionicons name="ribbon" size={18} color="#8b5cf6" />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.sectionTitle, { color: textColor }]}>
              Credentials & E-Parchi
            </Text>
            <Text style={[styles.sectionSub, { color: subTextColor }]}>
              Shown on verified farmer prescriptions
            </Text>
          </View>
        </View>

        <View style={[styles.timingRow, isCompact && { flexDirection: 'column', gap: 10 }]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
              <Text style={[styles.inputLabel, { color: subTextColor }]}>
                {t('registrationNoLabel') || 'Registration No.'}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(16, 185, 129, 0.14)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999 }}>
                <Ionicons name="shield-checkmark" size={11} color="#10b981" />
                <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#10b981' }}>
                  {t('membershipIdBadge') || 'Membership ID'}
                </Text>
              </View>
            </View>
            <TextInput
              style={[
                styles.smallInput,
                {
                  color: textColor,
                  borderColor: isLight ? '#cbd5e1' : '#334155',
                  backgroundColor: isLight ? '#f1f5f9' : 'rgba(15, 23, 42, 0.6)',
                  fontFamily: FONT.bold,
                },
              ]}
              value={form.icarRegistrationNumber || ''}
              placeholder="FK-Reg.101/2026"
              placeholderTextColor={subTextColor}
              editable={false}
            />
            <Text style={{ fontSize: 10.5, color: subTextColor, marginTop: 4 }}>
              {t('membershipIdHint') || 'Official FarmsKing Membership ID for awards, rewards & communication.'}
            </Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.inputLabel, { color: subTextColor }]}>Max Farmers</Text>
            <TextInput
              style={[styles.smallInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
              keyboardType="numeric"
              value={String(form.maxFarmerCapacity || 100)}
              onChangeText={(v) => setForm((prev) => ({ ...prev, maxFarmerCapacity: Number(v) || 50 }))}
            />
          </View>
        </View>

        <View style={{ marginTop: 8, gap: 4 }}>
          <Text style={[styles.inputLabel, { color: subTextColor }]}>Qualification</Text>
          <TextInput
            style={[styles.smallInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
            value={form.qualificationTitle || ''}
            placeholder="M.Sc Agronomy · Plant Pathologist"
            placeholderTextColor={subTextColor}
            onChangeText={(v) => setForm((prev) => ({ ...prev, qualificationTitle: v }))}
          />
        </View>

        {/* Certificate & Photo Studio */}
        <TouchableOpacity
          style={[
            styles.certNavCard,
            {
              backgroundColor: isLight ? '#f8fafc' : 'rgba(16, 185, 129, 0.06)',
              borderColor: isLight ? '#e2e8f0' : 'rgba(16, 185, 129, 0.25)',
            },
          ]}
          onPress={() => {
            tap();
            router.push('/advisor-profile');
          }}
          activeOpacity={0.85}
        >
          <View style={styles.certNavLeft}>
            <View style={styles.certRibbonBox}>
              <Ionicons name="ribbon" size={20} color="#10b981" />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.certNavTitle, { color: textColor }]} numberOfLines={1}>
                Certificate & Photo
              </Text>
              <Text style={[styles.certNavSub, { color: subTextColor }]} numberOfLines={1}>
                Download A4 certificate & update photo
              </Text>
            </View>
          </View>
          <View style={styles.certNavArrow}>
            <Text style={styles.certNavBtnText}>Open</Text>
            <Ionicons name="chevron-forward" size={14} color="#10b981" />
          </View>
        </TouchableOpacity>
      </View>

      {/* Crop Specialization (Collapsible Compact Picker in Profile Tab) */}
      <View style={[styles.sectionCard, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#e2e8f0' : cardBorder }]}>
        <TouchableOpacity
          style={[styles.sectionHeaderRow, { marginBottom: cropPickerExpanded ? 4 : 0 }]}
          onPress={() => {
            tap();
            setCropPickerExpanded((prev) => !prev);
          }}
          activeOpacity={0.8}
        >
          <View style={[styles.iconBadgeGreen, { backgroundColor: isLight ? '#ecfdf5' : 'rgba(16, 185, 129, 0.15)' }]}>
            <Ionicons name="leaf" size={18} color="#10b981" />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.sectionTitle, { color: textColor }]}>
              Crop Specialization
            </Text>
            <Text style={[styles.sectionSub, { color: subTextColor }]} numberOfLines={1}>
              {cropPickerExpanded ? 'Select all crops or pick specific categories' : (t('tapToConfigureCrops') || 'Tap to configure supported crops')}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ backgroundColor: 'rgba(16, 185, 129, 0.14)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 }}>
              <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#10b981' }}>
                {form.allCropsSelected
                  ? (t('allCropsLabel') || 'All Crops')
                  : `${(form.specializedCrops || []).length} ${t('cropsSelectedLabel') || 'Selected'}`}
              </Text>
            </View>
            <Ionicons name={cropPickerExpanded ? 'chevron-up' : 'chevron-down'} size={18} color={subTextColor} />
          </View>
        </TouchableOpacity>

        {cropPickerExpanded && (
          <>

        {/* Mode Selector Segmented Pill */}
        <View
          style={[
            styles.specializationModeContainer,
            isCompact && { flexDirection: 'column' },
            { backgroundColor: isLight ? '#f1f5f9' : '#070f1a', borderColor: isLight ? '#cbd5e1' : '#1e293b' },
          ]}
        >
          <TouchableOpacity
            style={[
              styles.specializationModeBtn,
              !form.allCropsSelected && [styles.specializationModeBtnActive, { backgroundColor: isLight ? '#ffffff' : '#10b981' }]
            ]}
            onPress={() => {
              tap();
              setForm((prev) => ({ ...prev, allCropsSelected: false }));
            }}
            activeOpacity={0.8}
          >
            <Ionicons name="ribbon" size={15} color={!form.allCropsSelected ? (isLight ? '#10b981' : '#04160c') : subTextColor} />
            <Text style={[
              styles.specializationModeBtnText,
              { color: !form.allCropsSelected ? (isLight ? '#0f172a' : '#04160c') : subTextColor }
            ]} numberOfLines={1}>
              Specific Crops ({form.specializedCrops?.length ?? 0})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.specializationModeBtn,
              form.allCropsSelected && [styles.specializationModeBtnActive, { backgroundColor: isLight ? '#ffffff' : '#3b82f6' }]
            ]}
            onPress={() => {
              tap();
              setForm((prev) => ({ ...prev, allCropsSelected: true }));
            }}
            activeOpacity={0.8}
          >
            <Ionicons name="globe" size={15} color={form.allCropsSelected ? (isLight ? '#3b82f6' : '#ffffff') : subTextColor} />
            <Text style={[
              styles.specializationModeBtnText,
              { color: form.allCropsSelected ? (isLight ? '#0f172a' : '#ffffff') : subTextColor }
            ]} numberOfLines={1}>
              All Crops
            </Text>
          </TouchableOpacity>
        </View>

        {form.allCropsSelected ? (
          <View style={{ backgroundColor: isLight ? '#eff6ff' : 'rgba(59, 130, 246, 0.1)', padding: 14, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: isLight ? '#bfdbfe' : 'rgba(59, 130, 246, 0.25)', gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="checkmark-circle" size={18} color="#3b82f6" />
              <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: isLight ? '#1e40af' : '#60a5fa' }}>
                Universal Advisory Active
              </Text>
            </View>
            <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: isLight ? '#3b82f6' : '#93c5fd', lineHeight: 18 }}>
              Your profile is visible to farmers growing any crop across India.
            </Text>
          </View>
        ) : (
          <>
            {/* Crop Category Checkboxes Grid */}
            <View style={[styles.selectedCropsBox, { backgroundColor: isLight ? '#f8fafc' : '#070f1a', borderColor: isLight ? '#e2e8f0' : '#1e293b' }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: textColor }}>
                  Select Crop Categories ({(form.specializedCategories || []).length} Ticked)
                </Text>
                <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: subTextColor }}>
                  Tick a category, then remove any unwanted crop below
                </Text>
              </View>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                {(CROP_CATEGORIES || []).map((cat) => {
                  const catKey = cat.id.toUpperCase();
                  const isChecked = (form.specializedCategories || []).some((c) => c.toUpperCase() === catKey);
                  const catCount = masterSystemCrops.filter((c) => c.categoryId === cat.id).length;
                  if (catCount === 0) return null;
                  return (
                    <TouchableOpacity
                      key={cat.id}
                      activeOpacity={0.8}
                      onPress={() => handleToggleCategoryCheckbox(cat.id)}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 7,
                        minWidth: isCompact ? '47%' : '31%',
                        flexGrow: 1,
                        paddingHorizontal: 10,
                        paddingVertical: 8,
                        borderRadius: 9,
                        borderWidth: 1.2,
                        borderColor: isChecked ? '#10b981' : isLight ? '#cbd5e1' : '#334155',
                        backgroundColor: isChecked
                          ? isLight ? '#ecfdf5' : 'rgba(16, 185, 129, 0.14)'
                          : isLight ? '#ffffff' : '#0f172a',
                      }}
                    >
                      <Ionicons
                        name={isChecked ? 'checkbox' : 'square-outline'}
                        size={16}
                        color={isChecked ? '#10b981' : subTextColor}
                      />
                      <Text
                        style={{
                          flex: 1,
                          fontSize: 11.5,
                          fontFamily: isChecked ? FONT.bold : FONT.medium,
                          color: isChecked ? (isLight ? '#065f46' : '#34d399') : textColor,
                        }}
                        numberOfLines={1}
                      >
                        {cat.name} ({catCount})
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Active Selected Crops Heading + Table */}
            <View style={[styles.selectedCropsBox, { backgroundColor: isLight ? '#f8fafc' : '#070f1a', borderColor: isLight ? '#e2e8f0' : '#1e293b' }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: textColor }}>
                  🌾 Currently Specialized Crops ({(form.specializedCrops || []).length} Crops):
                </Text>
                {((form.specializedCrops || []).length > 0 || (form.specializedCategories || []).length > 0) && (
                  <TouchableOpacity
                    style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, backgroundColor: isLight ? '#fee2e2' : 'rgba(239, 68, 68, 0.15)' }}
                    onPress={() => setForm((prev) => ({ ...prev, specializedCrops: [], specializedCategories: [] }))}
                  >
                    <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#ef4444' }}>Clear All</Text>
                  </TouchableOpacity>
                )}
              </View>

              {(() => {
                const selectedCrops = Array.isArray(form.specializedCrops) ? form.specializedCrops : [];
                const selectedCats = Array.isArray(form.specializedCategories) ? form.specializedCategories : [];

                const categoryNameByCrop = new Map<string, { catId: string; catName: string }>();
                masterSystemCrops.forEach((mc) => {
                  categoryNameByCrop.set(mc.name.toLowerCase(), {
                    catId: mc.categoryId.toUpperCase(),
                    catName: mc.categoryName,
                  });
                });

                const grouped = new Map<string, { catName: string; crops: string[] }>();
                selectedCats.forEach((catId) => {
                  const foundCat = (CROP_CATEGORIES || []).find((c) => c.id.toUpperCase() === catId.toUpperCase());
                  if (foundCat) {
                    grouped.set(foundCat.id.toUpperCase(), { catName: foundCat.name, crops: [] });
                  }
                });

                selectedCrops.forEach((cropName) => {
                  const match = categoryNameByCrop.get(cropName.toLowerCase());
                  const key = match ? match.catId : 'CUSTOM';
                  const label = match ? match.catName : 'Custom Crops';
                  if (!grouped.has(key)) {
                    grouped.set(key, { catName: label, crops: [] });
                  }
                  grouped.get(key)!.crops.push(cropName);
                });

                const tableRows = Array.from(grouped.entries()).map(([key, val]) => ({
                  key,
                  catName: val.catName,
                  crops: val.crops,
                }));

                return (
                  <View
                    style={{
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: isLight ? '#cbd5e1' : '#1e293b',
                      overflow: 'hidden',
                      backgroundColor: isLight ? '#ffffff' : '#070f1a',
                      marginTop: 4,
                    }}
                  >
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        backgroundColor: isLight ? '#1e293b' : '#0f172a',
                        paddingHorizontal: 10,
                        paddingVertical: 8,
                        gap: 8,
                      }}
                    >
                      <Text style={{ width: isCompact ? 96 : 160, fontSize: 10, fontFamily: FONT.extraBold, color: '#94a3b8' }}>
                        CATEGORY
                      </Text>
                      <Text style={{ flex: 1, minWidth: 0, fontSize: 10, fontFamily: FONT.extraBold, color: '#ffffff' }}>
                        SELECTED CROPS
                      </Text>
                      <Text style={{ width: 46, textAlign: 'right', fontSize: 10, fontFamily: FONT.extraBold, color: '#38bdf8' }}>
                        TOTAL
                      </Text>
                    </View>

                    {tableRows.length === 0 ? (
                      <View style={{ padding: 14, alignItems: 'center' }}>
                        <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: subTextColor, textAlign: 'center' }}>
                          No categories or crops selected yet. Tick a category above.
                        </Text>
                      </View>
                    ) : (
                      tableRows.map((row, idx) => (
                        <View
                          key={row.key}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'flex-start',
                            paddingHorizontal: 10,
                            paddingVertical: 9,
                            gap: 8,
                            borderTopWidth: idx === 0 ? 0 : 1,
                            borderTopColor: isLight ? '#e2e8f0' : 'rgba(148, 163, 184, 0.14)',
                            backgroundColor: isLight
                              ? idx % 2 === 0 ? '#ffffff' : '#f8fafc'
                              : idx % 2 === 0 ? '#0b1322' : '#070f1a',
                          }}
                        >
                          <Text
                            style={{
                              width: isCompact ? 96 : 160,
                              fontSize: 11.5,
                              fontFamily: FONT.bold,
                              color: isLight ? '#0f172a' : '#e2e8f0',
                            }}
                          >
                            {row.catName}
                          </Text>

                          <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
                            {row.crops.length === 0 ? (
                              <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: subTextColor, fontStyle: 'italic' }}>
                                No crops kept
                              </Text>
                            ) : (
                              row.crops.map((cName) => (
                                <View
                                  key={cName}
                                  style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    gap: 4,
                                    paddingHorizontal: 7,
                                    paddingVertical: 3,
                                    borderRadius: 6,
                                    borderWidth: 1,
                                    borderColor: isLight ? '#a7f3d0' : 'rgba(16, 185, 129, 0.35)',
                                    backgroundColor: isLight ? '#ecfdf5' : 'rgba(16, 185, 129, 0.14)',
                                  }}
                                >
                                  <Text style={{ fontSize: 10.5, fontFamily: FONT.semiBold, color: isLight ? '#065f46' : '#34d399' }}>
                                    {cName}
                                  </Text>
                                  <TouchableOpacity
                                    onPress={() => handleCropToggle(cName)}
                                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                  >
                                    <Ionicons name="close-circle" size={13} color="#ef4444" />
                                  </TouchableOpacity>
                                </View>
                              ))
                            )}
                          </View>

                          <Text
                            style={{
                              width: 46,
                              textAlign: 'right',
                              fontSize: 11.5,
                              fontFamily: FONT.extraBold,
                              color: '#10b981',
                            }}
                          >
                            {row.crops.length}
                          </Text>
                        </View>
                      ))
                    )}
                  </View>
                );
              })()}
            </View>
          </>
        )}
          </>
        )}
      </View>
        </>
      ) : activeCPanelTab === 'PLANS' ? (
        <>
          {/* SECTION 2: Consultation Plans */}
          <View style={[styles.sectionCard, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#e2e8f0' : cardBorder }]}>
            <View style={styles.sectionHeaderRow}>
              <View style={styles.iconBadgeBlue}>
                <Ionicons name="pricetags" size={18} color="#3b82f6" />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.sectionTitle, { color: textColor }]}>
                  Consultation Plans
                </Text>
                <Text style={[styles.sectionSub, { color: subTextColor }]}>
                  Set pricing, quotas & active status
                </Text>
              </View>
            </View>

            {/* 3-Plan Tabs (Single Row) */}
            <View style={{ flexDirection: 'row', gap: isCompact ? 6 : 8, marginTop: 4, marginBottom: 6 }}>
              {[
                { tabKey: 'MONTHLY' as const, enabledKey: 'monthlyPlanEnabled' as const, title: 'Monthly', sub: '30d Bulk', color: '#3b82f6' },
                { tabKey: 'SEASON' as const, enabledKey: 'cropSeasonPlanEnabled' as const, title: 'Season', sub: `${form.cropSeasonDays ?? 120} ${t('daysLabel') || 'Days'}`, color: '#ea580c' },
                { tabKey: 'SINGLE' as const, enabledKey: 'singleConsultationPlanEnabled' as const, title: 'Quick', sub: '1-Time SOS', color: '#7c3aed' },
              ].map((opt) => {
                const isSelectedTab = activePlanTab === opt.tabKey;
                const isOn = form[opt.enabledKey] !== false;
                return (
                  <TouchableOpacity
                    key={opt.tabKey}
                    activeOpacity={0.85}
                    onPress={() => {
                      tap();
                      setActivePlanTab(opt.tabKey);
                    }}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      minHeight: 48,
                      flexDirection: isCompact ? 'column' : 'row',
                      alignItems: isCompact ? 'flex-start' : 'center',
                      justifyContent: 'space-between',
                      paddingHorizontal: isCompact ? 8 : 12,
                      paddingVertical: isCompact ? 8 : 10,
                      gap: isCompact ? 4 : 6,
                      borderRadius: RADIUS.md,
                      borderWidth: 1.5,
                      borderColor: isSelectedTab ? opt.color : (isLight ? '#e2e8f0' : '#334155'),
                      backgroundColor: isSelectedTab ? `${opt.color}16` : (isLight ? '#f8fafc' : '#0f172a'),
                    }}
                  >
                    <View style={{ width: isCompact ? '100%' : undefined, flex: isCompact ? undefined : 1, minWidth: 0 }}>
                      <Text
                        style={{ fontSize: isCompact ? 11.5 : 12.5, fontFamily: FONT.bold, color: isSelectedTab ? opt.color : textColor }}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.8}
                      >
                        {opt.title}
                      </Text>
                      <Text
                        style={{ fontSize: isCompact ? 9.5 : 10.5, fontFamily: FONT.medium, color: subTextColor }}
                        numberOfLines={1}
                      >
                        {opt.sub}
                      </Text>
                    </View>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 3,
                        flexShrink: 0,
                        paddingHorizontal: isCompact ? 6 : 8,
                        paddingVertical: 2,
                        borderRadius: 999,
                        backgroundColor: isOn ? 'rgba(16, 185, 129, 0.14)' : 'rgba(100, 116, 139, 0.16)',
                      }}
                    >
                      <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: isOn ? '#10b981' : '#64748b' }} />
                      <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: isOn ? '#10b981' : subTextColor }}>
                        {isOn ? 'Active' : 'Off'}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* TAB 1: Monthly Care */}
            {activePlanTab === 'MONTHLY' && (
            <View style={{ gap: 10, marginTop: 2 }}>
              <View style={[styles.planMasterSwitchRow, { backgroundColor: form.monthlyPlanEnabled !== false ? (isLight ? '#eff6ff' : 'rgba(59, 130, 246, 0.14)') : (isLight ? '#f1f5f9' : '#0f172a') }]}>
                <View style={{ flex: 1, minWidth: 0, paddingRight: 8 }}>
                  <Text style={[styles.planMasterSwitchText, { color: form.monthlyPlanEnabled !== false ? '#2563eb' : subTextColor }]} numberOfLines={1}>
                    {form.monthlyPlanEnabled !== false ? 'Monthly Care Active (30-Day Cycle)' : 'Monthly Care Off'}
                  </Text>
                </View>
                <Switch
                  value={form.monthlyPlanEnabled !== false}
                  onValueChange={() => handleToggle('monthlyPlanEnabled')}
                  trackColor={{ false: '#64748b', true: '#3b82f6' }}
                  thumbColor="#ffffff"
                />
              </View>

              {form.monthlyPlanEnabled !== false && (
                <View style={{ gap: 12 }}>
                  {/* Tier 1 Card (Collapsible 1-Row Header) */}
                  <View style={[styles.planBox, { backgroundColor: isLight ? '#f8fafc' : '#070f1a', borderColor: form.monthlyPlan1Enabled !== false ? (isLight ? '#93c5fd' : '#1e3a8a') : (isLight ? '#e2e8f0' : '#1e293b') }]}>
                    <TouchableOpacity
                      style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}
                      onPress={() => { tap(); setExpandedTier((p) => (p === 1 ? null : 1)); }}
                      activeOpacity={0.8}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
                        <View style={[styles.planDurationBadge, { backgroundColor: 'rgba(59, 130, 246, 0.15)' }]}>
                          <Text style={[styles.planDurationText, { color: '#2563eb' }]}>TIER 1</Text>
                        </View>
                        <Text style={[styles.planBoxTitle, { color: form.monthlyPlan1Enabled !== false ? textColor : subTextColor, flex: 1 }]} numberOfLines={1}>
                          {form.monthlyPlan1Name || 'Basic Starter Care'}
                        </Text>
                        <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: '#2563eb' }}>
                          ₹{form.monthlyPlan1Fee ?? form.monthlyFee ?? 299}
                        </Text>
                        <Ionicons name={expandedTier === 1 ? 'chevron-up' : 'chevron-down'} size={16} color={subTextColor} />
                      </View>
                      <Switch
                        value={form.monthlyPlan1Enabled !== false}
                        onValueChange={() => handleToggle('monthlyPlan1Enabled')}
                        trackColor={{ false: '#64748b', true: '#3b82f6' }}
                        thumbColor="#ffffff"
                      />
                    </TouchableOpacity>

                    {form.monthlyPlan1Enabled !== false && expandedTier === 1 && (
                      <>

                    <View style={{ flexDirection: 'row', gap: 10, marginTop: 4, flexWrap: 'wrap' }}>
                      <View style={{ flex: 2, minWidth: 160 }}>
                        <Text style={[styles.inputLabel, { color: subTextColor }]}>Plan Name</Text>
                        <TextInput
                          style={[styles.smallInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
                          value={form.monthlyPlan1Name ?? 'Basic Starter Care'}
                          placeholder="e.g. Basic Starter Care"
                          placeholderTextColor={subTextColor}
                          onChangeText={(v) => setForm((prev) => ({ ...prev, monthlyPlan1Name: v }))}
                        />
                      </View>
                      <View style={{ flex: 1, minWidth: 120 }}>
                        <Text style={[styles.inputLabel, { color: subTextColor }]}>1-Month Fee (₹)</Text>
                        <TextInput
                          style={[styles.priceInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
                          keyboardType="numeric"
                          value={String(form.monthlyPlan1Fee ?? form.monthlyFee ?? 299)}
                          onChangeText={(v) => setForm((prev) => ({ ...prev, monthlyPlan1Fee: Number(v) || 0, monthlyFee: Number(v) || 0 }))}
                        />
                      </View>
                    </View>

                    <View style={styles.quotaRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.quotaLabel, { color: subTextColor }]}>Max Crops Supervised</Text>
                        <TextInput
                          style={[styles.smallInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
                          keyboardType="numeric"
                          value={String(form.monthlyPlan1CropsLimit ?? 1)}
                          onChangeText={(v) => setForm((prev) => ({ ...prev, monthlyPlan1CropsLimit: Number(v) || 1 }))}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.quotaLabel, { color: subTextColor }]}>Calls Quota / mo</Text>
                        <TextInput
                          style={[styles.smallInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
                          keyboardType="numeric"
                          value={String(form.monthlyPlan1CallLimit ?? 3)}
                          onChangeText={(v) => setForm((prev) => ({ ...prev, monthlyPlan1CallLimit: Number(v) || 0 }))}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.quotaLabel, { color: subTextColor }]}>Video Calls Allowed</Text>
                        <View style={{ height: 38, justifyContent: 'center' }}>
                          <Switch
                            value={Boolean(form.monthlyPlan1VideoAllowed)}
                            onValueChange={() => handleToggle('monthlyPlan1VideoAllowed')}
                            trackColor={{ false: '#64748b', true: '#10b981' }}
                            thumbColor="#ffffff"
                          />
                        </View>
                      </View>
                    </View>

                    <View style={{ marginTop: 4 }}>
                      <Text style={[styles.inputLabel, { color: subTextColor }]}>Features & Benefits (Comma separated or bullet points)</Text>
                      <TextInput
                        style={[styles.smallInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
                        value={form.monthlyPlan1Features ?? '1 Crop Supervised · 3 VoIP Calls · Weekly Advisory · In-App Chat'}
                        placeholder="e.g. 1 Crop Supervised · 3 VoIP Calls · Weekly Advisory · In-App Chat"
                        placeholderTextColor={subTextColor}
                        onChangeText={(v) => setForm((prev) => ({ ...prev, monthlyPlan1Features: v }))}
                      />
                    </View>
                      </>
                    )}
                  </View>

                  {/* Tier 2 Card (Collapsible 1-Row Header) */}
                  <View style={[styles.planBox, { backgroundColor: isLight ? '#f8fafc' : '#070f1a', borderColor: form.monthlyPlan2Enabled !== false ? (isLight ? '#a7f3d0' : '#065f46') : (isLight ? '#e2e8f0' : '#1e293b') }]}>
                    <TouchableOpacity
                      style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}
                      onPress={() => { tap(); setExpandedTier((p) => (p === 2 ? null : 2)); }}
                      activeOpacity={0.8}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
                        <View style={[styles.planDurationBadge, { backgroundColor: 'rgba(16, 185, 129, 0.15)' }]}>
                          <Text style={[styles.planDurationText, { color: '#059669' }]}>TIER 2</Text>
                        </View>
                        <Text style={[styles.planBoxTitle, { color: form.monthlyPlan2Enabled !== false ? textColor : subTextColor, flex: 1 }]} numberOfLines={1}>
                          {form.monthlyPlan2Name || 'Standard Pro Care'}
                        </Text>
                        <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: '#059669' }}>
                          ₹{form.monthlyPlan2Fee ?? 599}
                        </Text>
                        <Ionicons name={expandedTier === 2 ? 'chevron-up' : 'chevron-down'} size={16} color={subTextColor} />
                      </View>
                      <Switch
                        value={form.monthlyPlan2Enabled !== false}
                        onValueChange={() => handleToggle('monthlyPlan2Enabled')}
                        trackColor={{ false: '#64748b', true: '#10b981' }}
                        thumbColor="#ffffff"
                      />
                    </TouchableOpacity>

                    {form.monthlyPlan2Enabled !== false && expandedTier === 2 && (
                      <>

                    <View style={{ flexDirection: 'row', gap: 10, marginTop: 4, flexWrap: 'wrap' }}>
                      <View style={{ flex: 2, minWidth: 160 }}>
                        <Text style={[styles.inputLabel, { color: subTextColor }]}>Plan Name</Text>
                        <TextInput
                          style={[styles.smallInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
                          value={form.monthlyPlan2Name ?? 'Standard Pro Care'}
                          placeholder="e.g. Standard Pro Care"
                          placeholderTextColor={subTextColor}
                          onChangeText={(v) => setForm((prev) => ({ ...prev, monthlyPlan2Name: v }))}
                        />
                      </View>
                      <View style={{ flex: 1, minWidth: 120 }}>
                        <Text style={[styles.inputLabel, { color: subTextColor }]}>1-Month Fee (₹)</Text>
                        <TextInput
                          style={[styles.priceInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
                          keyboardType="numeric"
                          value={String(form.monthlyPlan2Fee ?? 599)}
                          onChangeText={(v) => setForm((prev) => ({ ...prev, monthlyPlan2Fee: Number(v) || 0 }))}
                        />
                      </View>
                    </View>

                    <View style={styles.quotaRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.quotaLabel, { color: subTextColor }]}>Max Crops Supervised</Text>
                        <TextInput
                          style={[styles.smallInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
                          keyboardType="numeric"
                          value={String(form.monthlyPlan2CropsLimit ?? 3)}
                          onChangeText={(v) => setForm((prev) => ({ ...prev, monthlyPlan2CropsLimit: Number(v) || 1 }))}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.quotaLabel, { color: subTextColor }]}>Calls Quota / mo</Text>
                        <TextInput
                          style={[styles.smallInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
                          keyboardType="numeric"
                          value={String(form.monthlyPlan2CallLimit ?? 8)}
                          onChangeText={(v) => setForm((prev) => ({ ...prev, monthlyPlan2CallLimit: Number(v) || 0 }))}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.quotaLabel, { color: subTextColor }]}>Video Calls Allowed</Text>
                        <View style={{ height: 38, justifyContent: 'center' }}>
                          <Switch
                            value={form.monthlyPlan2VideoAllowed !== false}
                            onValueChange={() => handleToggle('monthlyPlan2VideoAllowed')}
                            trackColor={{ false: '#64748b', true: '#10b981' }}
                            thumbColor="#ffffff"
                          />
                        </View>
                      </View>
                    </View>

                    <View style={{ marginTop: 4 }}>
                      <Text style={[styles.inputLabel, { color: subTextColor }]}>Features & Benefits (Comma separated or bullet points)</Text>
                      <TextInput
                        style={[styles.smallInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
                        value={form.monthlyPlan2Features ?? 'Up to 3 Crops · 8 VoIP Calls · 2 Video Inspections · Priority Problem Resolution'}
                        placeholder="e.g. Up to 3 Crops · 8 VoIP Calls · 2 Video Inspections · Priority Problem Resolution"
                        placeholderTextColor={subTextColor}
                        onChangeText={(v) => setForm((prev) => ({ ...prev, monthlyPlan2Features: v }))}
                      />
                    </View>
                      </>
                    )}
                  </View>

                  {/* Tier 3 Card (Collapsible 1-Row Header) */}
                  <View style={[styles.planBox, { backgroundColor: isLight ? '#f8fafc' : '#070f1a', borderColor: form.monthlyPlan3Enabled !== false ? (isLight ? '#fed7aa' : '#7c2d12') : (isLight ? '#e2e8f0' : '#1e293b') }]}>
                    <TouchableOpacity
                      style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}
                      onPress={() => { tap(); setExpandedTier((p) => (p === 3 ? null : 3)); }}
                      activeOpacity={0.8}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
                        <View style={[styles.planDurationBadge, { backgroundColor: 'rgba(249, 115, 22, 0.15)' }]}>
                          <Text style={[styles.planDurationText, { color: '#ea580c' }]}>TIER 3</Text>
                        </View>
                        <Text style={[styles.planBoxTitle, { color: form.monthlyPlan3Enabled !== false ? textColor : subTextColor, flex: 1 }]} numberOfLines={1}>
                          {form.monthlyPlan3Name || 'Complete Farm VIP'}
                        </Text>
                        <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: '#ea580c' }}>
                          ₹{form.monthlyPlan3Fee ?? 999}
                        </Text>
                        <Ionicons name={expandedTier === 3 ? 'chevron-up' : 'chevron-down'} size={16} color={subTextColor} />
                      </View>
                      <Switch
                        value={form.monthlyPlan3Enabled !== false}
                        onValueChange={() => handleToggle('monthlyPlan3Enabled')}
                        trackColor={{ false: '#64748b', true: '#f97316' }}
                        thumbColor="#ffffff"
                      />
                    </TouchableOpacity>

                    {form.monthlyPlan3Enabled !== false && expandedTier === 3 && (
                      <>

                    <View style={{ flexDirection: 'row', gap: 10, marginTop: 4, flexWrap: 'wrap' }}>
                      <View style={{ flex: 2, minWidth: 160 }}>
                        <Text style={[styles.inputLabel, { color: subTextColor }]}>Plan Name</Text>
                        <TextInput
                          style={[styles.smallInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
                          value={form.monthlyPlan3Name ?? 'Complete Farm VIP'}
                          placeholder="e.g. Complete Farm VIP"
                          placeholderTextColor={subTextColor}
                          onChangeText={(v) => setForm((prev) => ({ ...prev, monthlyPlan3Name: v }))}
                        />
                      </View>
                      <View style={{ flex: 1, minWidth: 120 }}>
                        <Text style={[styles.inputLabel, { color: subTextColor }]}>1-Month Fee (₹)</Text>
                        <TextInput
                          style={[styles.priceInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
                          keyboardType="numeric"
                          value={String(form.monthlyPlan3Fee ?? 999)}
                          onChangeText={(v) => setForm((prev) => ({ ...prev, monthlyPlan3Fee: Number(v) || 0 }))}
                        />
                      </View>
                    </View>

                    <View style={styles.quotaRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.quotaLabel, { color: subTextColor }]}>Max Crops Supervised</Text>
                        <TextInput
                          style={[styles.smallInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
                          keyboardType="numeric"
                          value={String(form.monthlyPlan3CropsLimit ?? 5)}
                          onChangeText={(v) => setForm((prev) => ({ ...prev, monthlyPlan3CropsLimit: Number(v) || 1 }))}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.quotaLabel, { color: subTextColor }]}>Calls Quota / mo</Text>
                        <TextInput
                          style={[styles.smallInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
                          keyboardType="numeric"
                          value={String(form.monthlyPlan3CallLimit ?? 15)}
                          onChangeText={(v) => setForm((prev) => ({ ...prev, monthlyPlan3CallLimit: Number(v) || 0 }))}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.quotaLabel, { color: subTextColor }]}>Video Calls Allowed</Text>
                        <View style={{ height: 38, justifyContent: 'center' }}>
                          <Switch
                            value={form.monthlyPlan3VideoAllowed !== false}
                            onValueChange={() => handleToggle('monthlyPlan3VideoAllowed')}
                            trackColor={{ false: '#64748b', true: '#f97316' }}
                            thumbColor="#ffffff"
                          />
                        </View>
                      </View>
                    </View>

                    <View style={{ marginTop: 4 }}>
                      <Text style={[styles.inputLabel, { color: subTextColor }]}>Features & Benefits (Comma separated or bullet points)</Text>
                      <TextInput
                        style={[styles.smallInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
                        value={form.monthlyPlan3Features ?? 'All Crops (Up to 5) · 15 VoIP Calls · Unlimited Video Diagnostics · 24/7 Priority Hotline'}
                        placeholder="e.g. All Crops (Up to 5) · 15 VoIP Calls · Unlimited Video Diagnostics · 24/7 Priority Hotline"
                        placeholderTextColor={subTextColor}
                        onChangeText={(v) => setForm((prev) => ({ ...prev, monthlyPlan3Features: v }))}
                      />
                    </View>
                      </>
                    )}
                  </View>

            {/* Long-Term Pack Discounts (3, 6 & 12 Months) — Inside Monthly Care */}
            {(() => {
              const p1 = Number(form.monthlyPlan1Fee ?? form.monthlyFee ?? 299);
              const p2 = Number(form.monthlyPlan2Fee ?? 599);
              const p3 = Number(form.monthlyPlan3Fee ?? 999);
              const name1 = form.monthlyPlan1Name || 'Basic';
              const name2 = form.monthlyPlan2Name || 'Standard';
              const name3 = form.monthlyPlan3Name || 'VIP';

              const d3 = Number(form.discount3Months ?? 10);
              const d6 = Number(form.discount6Months ?? 15);
              const d12 = Number(form.discount12Months ?? 25);

              const c3_1 = computeDiscountPrice(p1, 3, d3);
              const c3_2 = computeDiscountPrice(p2, 3, d3);
              const c3_3 = computeDiscountPrice(p3, 3, d3);

              const c6_1 = computeDiscountPrice(p1, 6, d6);
              const c6_2 = computeDiscountPrice(p2, 6, d6);
              const c6_3 = computeDiscountPrice(p3, 6, d6);

              const c12_1 = computeDiscountPrice(p1, 12, d12);
              const c12_2 = computeDiscountPrice(p2, 12, d12);
              const c12_3 = computeDiscountPrice(p3, 12, d12);

              return (
                <View style={{ gap: 10, marginTop: 4 }}>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => {
                      tap();
                      setShowMultiMonthDiscounts((prev) => !prev);
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      borderRadius: RADIUS.md,
                      borderWidth: 1,
                      borderColor: isLight ? '#e2e8f0' : '#334155',
                      backgroundColor: isLight ? '#f8fafc' : '#0f172a',
                    }}
                  >
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[styles.planBoxTitle, { color: textColor, fontSize: 13.5 }]} numberOfLines={1}>
                        Multi-Month Discounts
                      </Text>
                      <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: subTextColor }} numberOfLines={1}>
                        {`3m (${d3}%) · 6m (${d6}%) · 12m (${d12}%)`}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                      <View
                        style={{
                          paddingHorizontal: 8,
                          paddingVertical: 3,
                          borderRadius: 999,
                          backgroundColor: isLight ? '#e0f2fe' : 'rgba(56, 189, 248, 0.14)',
                        }}
                      >
                        <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: isLight ? '#0369a1' : '#38bdf8' }}>
                          {showMultiMonthDiscounts ? 'Hide' : 'Edit'}
                        </Text>
                      </View>
                      <Ionicons
                        name={showMultiMonthDiscounts ? 'chevron-up' : 'chevron-down'}
                        size={18}
                        color={subTextColor}
                      />
                    </View>
                  </TouchableOpacity>

                  {showMultiMonthDiscounts && (
                  <View style={styles.pricingGrid}>
                    {[
                      {
                        enabledKey: 'plan3MonthsEnabled' as const,
                        discountKey: 'discount3Months' as const,
                        callKey: 'callLimit3Months' as const,
                        videoKey: 'videoAllowed3Months' as const,
                        title: '3 Months',
                        badge: '90 Days',
                        defaultDisc: 10,
                        defaultCalls: 15,
                        color: '#10b981',
                        prices: [c3_1, c3_2, c3_3],
                      },
                      {
                        enabledKey: 'plan6MonthsEnabled' as const,
                        discountKey: 'discount6Months' as const,
                        callKey: 'callLimit6Months' as const,
                        videoKey: 'videoAllowed6Months' as const,
                        title: '6 Months',
                        badge: '180 Days',
                        defaultDisc: 15,
                        defaultCalls: 30,
                        color: '#ec4899',
                        prices: [c6_1, c6_2, c6_3],
                      },
                      {
                        enabledKey: 'plan12MonthsEnabled' as const,
                        discountKey: 'discount12Months' as const,
                        callKey: 'callLimit12Months' as const,
                        videoKey: 'videoAllowed12Months' as const,
                        title: '12 Months',
                        badge: '365 Days',
                        defaultDisc: 25,
                        defaultCalls: 60,
                        color: '#f97316',
                        prices: [c12_1, c12_2, c12_3],
                      },
                    ].map((pack) => {
                      const isOn = form[pack.enabledKey] !== false;
                      const disc = Number(form[pack.discountKey] ?? pack.defaultDisc);
                      const calls = Number(form[pack.callKey] ?? pack.defaultCalls);
                      const videoOn = form[pack.videoKey] !== false;
                      return (
                        <View
                          key={pack.enabledKey}
                          style={[
                            styles.planBox,
                            {
                              backgroundColor: isLight ? '#f8fafc' : '#070f1a',
                              borderColor: isOn ? pack.color : (isLight ? '#e2e8f0' : '#1e293b'),
                            },
                          ]}
                        >
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
                              <Text style={[styles.planBoxTitle, { color: textColor }]} numberOfLines={1}>
                                {pack.title}
                              </Text>
                              <View style={[styles.planDurationBadge, { backgroundColor: `${pack.color}18` }]}>
                                <Text style={[styles.planDurationText, { color: pack.color }]}>{pack.badge}</Text>
                              </View>
                            </View>
                            <Switch
                              value={isOn}
                              onValueChange={() => handleToggle(pack.enabledKey)}
                              trackColor={{ false: '#64748b', true: pack.color }}
                              thumbColor="#ffffff"
                            />
                          </View>

                          {isOn && (
                            <>
                              <View style={styles.quotaRow}>
                                <View style={{ flex: 1, minWidth: 0 }}>
                                  <Text style={[styles.quotaLabel, { color: subTextColor }]}>Discount %</Text>
                                  <TextInput
                                    style={[styles.smallInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
                                    keyboardType="numeric"
                                    value={String(disc)}
                                    onChangeText={(v) => setForm((prev) => ({ ...prev, [pack.discountKey]: Number(v) || 0 }))}
                                  />
                                </View>
                                <View style={{ flex: 1, minWidth: 0 }}>
                                  <Text style={[styles.quotaLabel, { color: subTextColor }]}>Calls</Text>
                                  <TextInput
                                    style={[styles.smallInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
                                    keyboardType="numeric"
                                    value={String(calls)}
                                    onChangeText={(v) => setForm((prev) => ({ ...prev, [pack.callKey]: Number(v) || 0 }))}
                                  />
                                </View>
                                <View style={{ alignItems: 'center' }}>
                                  <Text style={[styles.quotaLabel, { color: subTextColor }]}>Video</Text>
                                  <View style={{ height: 34, justifyContent: 'center' }}>
                                    <Switch
                                      value={videoOn}
                                      onValueChange={() => handleToggle(pack.videoKey)}
                                      trackColor={{ false: '#64748b', true: pack.color }}
                                      thumbColor="#ffffff"
                                    />
                                  </View>
                                </View>
                              </View>

                              <View style={{ backgroundColor: isLight ? '#f1f5f9' : '#0b1622', borderRadius: 8, padding: 8, gap: 4, borderWidth: 1, borderColor: isLight ? '#e2e8f0' : '#1e293b' }}>
                                {[
                                  { label: name1, calc: pack.prices[0] },
                                  { label: name2, calc: pack.prices[1] },
                                  { label: name3, calc: pack.prices[2] },
                                ].map((row) => (
                                  <View key={row.label} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                                    <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: subTextColor, flex: 1 }} numberOfLines={1}>
                                      {row.label}
                                    </Text>
                                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: textColor }}>
                                      ₹{row.calc.discounted}{' '}
                                      <Text style={{ fontSize: 10, color: pack.color }}>(-₹{row.calc.savings})</Text>
                                    </Text>
                                  </View>
                                ))}
                              </View>
                            </>
                          )}
                        </View>
                      );
                    })}
                  </View>
                  )}
                </View>
              );
            })()}
                </View>
              )}
            </View>
            )}

            {/* TAB 2: Crop Season Care */}
            {activePlanTab === 'SEASON' && (
              <View style={[styles.planBox, { backgroundColor: isLight ? '#f8fafc' : '#070f1a', borderColor: form.cropSeasonPlanEnabled !== false ? (isLight ? '#fed7aa' : '#7c2d12') : (isLight ? '#e2e8f0' : '#1e293b') }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <Text style={[styles.planBoxTitle, { color: textColor }]} numberOfLines={1}>Crop Season Care</Text>
                  <View style={[styles.planDurationBadge, { backgroundColor: 'rgba(249, 115, 22, 0.14)' }]}>
                    <Text style={[styles.planDurationText, { color: '#ea580c' }]}>
                      {form.cropSeasonDays ?? 120} {t('daysLabel') || 'Days'}
                    </Text>
                  </View>
                </View>

                <View style={[styles.planMasterSwitchRow, { backgroundColor: form.cropSeasonPlanEnabled !== false ? (isLight ? '#fff7ed' : 'rgba(249, 115, 22, 0.15)') : (isLight ? '#f1f5f9' : '#0f172a') }]}>
                  <Text style={[styles.planMasterSwitchText, { color: form.cropSeasonPlanEnabled !== false ? '#ea580c' : subTextColor }]}>
                    {form.cropSeasonPlanEnabled !== false ? 'Plan Active' : 'Plan Off'}
                  </Text>
                  <Switch
                    value={form.cropSeasonPlanEnabled !== false}
                    onValueChange={() => handleToggle('cropSeasonPlanEnabled')}
                    trackColor={{ false: '#64748b', true: '#f97316' }}
                    thumbColor="#ffffff"
                  />
                </View>

                {form.cropSeasonPlanEnabled !== false && (
                  <View style={styles.quotaRow}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[styles.quotaLabel, { color: subTextColor }]}>Season Fee (₹)</Text>
                      <TextInput
                        style={[styles.smallInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
                        keyboardType="numeric"
                        value={String(form.cropSeasonFee ?? 499)}
                        onChangeText={(v) => setForm((prev) => ({ ...prev, cropSeasonFee: Number(v) || 0 }))}
                      />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[styles.quotaLabel, { color: subTextColor }]}>
                        {t('seasonDaysLabel') || 'Season Days'}
                      </Text>
                      <TextInput
                        style={[styles.smallInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
                        keyboardType="numeric"
                        placeholder="120"
                        placeholderTextColor={subTextColor}
                        value={form.cropSeasonDays === 0 ? '' : String(form.cropSeasonDays ?? 120)}
                        onChangeText={(v) => {
                          const digits = v.replace(/\D/g, '');
                          setForm((prev) => ({ ...prev, cropSeasonDays: digits ? Number(digits) : 0 }));
                        }}
                      />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[styles.quotaLabel, { color: subTextColor }]}>Calls</Text>
                      <TextInput
                        style={[styles.smallInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
                        keyboardType="numeric"
                        value={String(form.cropSeasonCallLimit ?? 10)}
                        onChangeText={(v) => setForm((prev) => ({ ...prev, cropSeasonCallLimit: Number(v) || 0 }))}
                      />
                    </View>
                    <View style={{ alignItems: 'center' }}>
                      <Text style={[styles.quotaLabel, { color: subTextColor }]}>Video</Text>
                      <View style={{ height: 34, justifyContent: 'center' }}>
                        <Switch
                          value={Boolean(form.cropSeasonVideoAllowed)}
                          onValueChange={() => handleToggle('cropSeasonVideoAllowed')}
                          trackColor={{ false: '#64748b', true: '#10b981' }}
                          thumbColor="#ffffff"
                        />
                      </View>
                    </View>
                  </View>
                )}
              </View>
            )}

            {/* TAB 3: Quick Consultation */}
            {activePlanTab === 'SINGLE' && (
              <View style={[styles.planBox, { backgroundColor: isLight ? '#f8fafc' : '#070f1a', borderColor: form.singleConsultationPlanEnabled !== false ? (isLight ? '#ddd6fe' : '#4c1d95') : (isLight ? '#e2e8f0' : '#1e293b') }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <Text style={[styles.planBoxTitle, { color: textColor }]} numberOfLines={1}>Quick Consultation</Text>
                  <View style={[styles.planDurationBadge, { backgroundColor: 'rgba(139, 92, 246, 0.14)' }]}>
                    <Text style={[styles.planDurationText, { color: '#7c3aed' }]}>1 Visit</Text>
                  </View>
                </View>

                <View style={[styles.planMasterSwitchRow, { backgroundColor: form.singleConsultationPlanEnabled !== false ? (isLight ? '#f5f3ff' : 'rgba(139, 92, 246, 0.15)') : (isLight ? '#f1f5f9' : '#0f172a') }]}>
                  <Text style={[styles.planMasterSwitchText, { color: form.singleConsultationPlanEnabled !== false ? '#7c3aed' : subTextColor }]}>
                    {form.singleConsultationPlanEnabled !== false ? 'Plan Active' : 'Plan Off'}
                  </Text>
                  <Switch
                    value={form.singleConsultationPlanEnabled !== false}
                    onValueChange={() => handleToggle('singleConsultationPlanEnabled')}
                    trackColor={{ false: '#64748b', true: '#8b5cf6' }}
                    thumbColor="#ffffff"
                  />
                </View>

                {form.singleConsultationPlanEnabled !== false && (
                  <>
                    <View style={styles.inputGroup}>
                      <Text style={[styles.inputLabel, { color: subTextColor }]}>Visit Fee (₹)</Text>
                      <TextInput
                        style={[styles.priceInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
                        keyboardType="numeric"
                        value={String(form.singleConsultationFee ?? 150)}
                        onChangeText={(v) => setForm((prev) => ({ ...prev, singleConsultationFee: Number(v) || 0 }))}
                      />
                    </View>

                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
                      <View style={{ flex: 1, minWidth: 0, paddingRight: 8 }}>
                        <Text style={[styles.quotaLabel, { color: textColor }]}>First Visit Free</Text>
                        <Text style={{ fontSize: 10.5, color: subTextColor }}>Free 1st session for new farmers</Text>
                      </View>
                      <Switch
                        value={Boolean(form.freeConsultationEnabled)}
                        onValueChange={() => handleToggle('freeConsultationEnabled')}
                        trackColor={{ false: '#64748b', true: '#10b981' }}
                        thumbColor="#ffffff"
                      />
                    </View>
                  </>
                )}
              </View>
            )}
      </View>
        </>
      ) : (
        <>
          {/* SECTION 3: Availability & Hours */}
          <View style={[styles.sectionCard, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#e2e8f0' : cardBorder }]}>
            <View style={styles.sectionHeaderRow}>
              <View style={styles.iconBadgeAmber}>
                <Ionicons name="time" size={18} color="#f59e0b" />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.sectionTitle, { color: textColor }]}>
                  Availability & Hours
                </Text>
                <Text style={[styles.sectionSub, { color: subTextColor }]}>
                  Clinic status & consultation timings
                </Text>
              </View>
            </View>

            {/* Status Selector */}
            <View style={styles.statusRow}>
              {(['AVAILABLE', 'BUSY', 'OFFLINE'] as const).map((st) => {
                const isCur = form.availabilityStatus === st;
                const color = st === 'AVAILABLE' ? '#10b981' : st === 'BUSY' ? '#f59e0b' : '#ef4444';
                const label = st === 'AVAILABLE' ? 'Available' : st === 'BUSY' ? 'Busy' : 'Offline';
                return (
                  <TouchableOpacity
                    key={st}
                    style={[
                      styles.statusBtn,
                      {
                        flexDirection: 'row',
                        justifyContent: 'center',
                        gap: 6,
                        backgroundColor: isCur ? `${color}22` : isLight ? '#f8fafc' : 'rgba(255,255,255,0.03)',
                        borderColor: isCur ? color : isLight ? '#e2e8f0' : '#1e293b',
                      },
                    ]}
                    onPress={() => {
                      tap();
                      setForm((prev) => ({ ...prev, availabilityStatus: st }));
                    }}
                  >
                    <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: color }} />
                    <Text style={[styles.statusBtnText, { color: isCur ? color : subTextColor }]}>
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Timings */}
            <View style={styles.timingRow}>
              <View style={{ flex: 1, minWidth: 135, gap: 6 }}>
                <Text style={[styles.inputLabel, { color: subTextColor }]}>Start Time</Text>
                <View
                  style={[
                    styles.timeInputWrap,
                    {
                      backgroundColor: isLight ? '#f8fafc' : 'rgba(255,255,255,0.04)',
                      borderColor: isLight ? '#cbd5e1' : '#334155',
                    },
                  ]}
                >
                  <Ionicons name="time-outline" size={16} color={subTextColor} />
                  <TextInput
                    style={[styles.timeInputField, { color: textColor }]}
                    value={form.workingHoursStart ?? '09:00 AM'}
                    placeholder="09:00 AM"
                    placeholderTextColor={subTextColor}
                    onChangeText={(v) => setForm((prev) => ({ ...prev, workingHoursStart: v }))}
                  />
                </View>
              </View>
              <View style={{ flex: 1, minWidth: 135, gap: 6 }}>
                <Text style={[styles.inputLabel, { color: subTextColor }]}>End Time</Text>
                <View
                  style={[
                    styles.timeInputWrap,
                    {
                      backgroundColor: isLight ? '#f8fafc' : 'rgba(255,255,255,0.04)',
                      borderColor: isLight ? '#cbd5e1' : '#334155',
                    },
                  ]}
                >
                  <Ionicons name="time-outline" size={16} color={subTextColor} />
                  <TextInput
                    style={[styles.timeInputField, { color: textColor }]}
                    value={form.workingHoursEnd ?? '07:00 PM'}
                    placeholder="07:00 PM"
                    placeholderTextColor={subTextColor}
                    onChangeText={(v) => setForm((prev) => ({ ...prev, workingHoursEnd: v }))}
                  />
                </View>
              </View>
            </View>

            {/* Emergency Calls */}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
              <View style={{ flex: 1, minWidth: 0, paddingRight: 10 }}>
                <Text style={[styles.toggleTitle, { color: textColor }]}>Emergency Alerts</Text>
                <Text style={[styles.toggleDesc, { color: subTextColor }]}>
                  Urgent pest & storm alerts after hours
                </Text>
              </View>
              <Switch
                value={Boolean(form.emergencyConsultation)}
                onValueChange={() => handleToggle('emergencyConsultation')}
                trackColor={{ false: '#64748b', true: '#10b981' }}
                thumbColor="#ffffff"
              />
            </View>

            {/* Welcome Greeting Note */}
            <View style={{ marginTop: 8, gap: 4 }}>
              <Text style={[styles.inputLabel, { color: subTextColor }]}>Welcome Note</Text>
              <TextInput
                style={[styles.multilineInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
                multiline
                numberOfLines={2}
                value={form.welcomeGreeting || ''}
                onChangeText={(v) => setForm((prev) => ({ ...prev, welcomeGreeting: v }))}
                placeholder="Greeting sent to new farmers..."
                placeholderTextColor={subTextColor}
              />
            </View>
          </View>

          {/* SECTION 1: Privacy & Channels */}
          <View style={[styles.sectionCard, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#e2e8f0' : cardBorder }]}>
            <View style={styles.sectionHeaderRow}>
              <View style={styles.iconBadgeGreen}>
                <Ionicons name="shield-checkmark" size={18} color="#10b981" />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.sectionTitle, { color: textColor }]}>
                  Privacy & Channels
                </Text>
                <Text style={[styles.sectionSub, { color: subTextColor }]}>
                  Choose how farmers reach you
                </Text>
              </View>
            </View>

            <View style={[styles.toggleList, isDesktop && styles.toggleGrid]}>
              {/* 1. Hide/Show Mobile Number */}
              <View style={[styles.toggleGridItem, isDesktop && styles.toggleGridItemDesktop, { backgroundColor: isLight ? '#f8fafc' : '#070f1a', borderColor: isLight ? '#e2e8f0' : '#1e293b' }]}>
                <View style={{ flex: 1, minWidth: 0, paddingRight: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <Text style={[styles.toggleTitle, { color: textColor }]} numberOfLines={1}>Show Mobile Number</Text>
                    <View
                      style={[
                        styles.privacyTag,
                        {
                          backgroundColor: form.showMobileNumber
                            ? 'rgba(59, 130, 246, 0.15)'
                            : 'rgba(16, 185, 129, 0.15)',
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.privacyTagText,
                          { color: form.showMobileNumber ? '#3b82f6' : '#10b981' },
                        ]}
                      >
                        {form.showMobileNumber ? 'Visible' : 'Private'}
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.toggleDesc, { color: subTextColor }]} numberOfLines={1}>
                    Hide for encrypted in-app calls only
                  </Text>
                </View>
                <Switch
                  value={Boolean(form.showMobileNumber)}
                  onValueChange={() => handleToggle('showMobileNumber')}
                  trackColor={{ false: '#64748b', true: '#10b981' }}
                  thumbColor="#ffffff"
                />
              </View>

              {/* 2. WhatsApp Messaging */}
              <View style={[styles.toggleGridItem, isDesktop && styles.toggleGridItemDesktop, { backgroundColor: isLight ? '#f8fafc' : '#070f1a', borderColor: isLight ? '#e2e8f0' : '#1e293b' }]}>
                <View style={{ flex: 1, minWidth: 0, paddingRight: 8 }}>
                  <Text style={[styles.toggleTitle, { color: textColor }]} numberOfLines={1}>WhatsApp</Text>
                  <Text style={[styles.toggleDesc, { color: subTextColor }]} numberOfLines={1}>
                    Allow crop photos via WhatsApp
                  </Text>
                </View>
                <Switch
                  value={Boolean(form.enableWhatsApp)}
                  onValueChange={() => handleToggle('enableWhatsApp')}
                  trackColor={{ false: '#64748b', true: '#10b981' }}
                  thumbColor="#ffffff"
                />
              </View>

              {/* 3. Direct GSM Calling */}
              <View style={[styles.toggleGridItem, isDesktop && styles.toggleGridItemDesktop, { backgroundColor: isLight ? '#f8fafc' : '#070f1a', borderColor: isLight ? '#e2e8f0' : '#1e293b' }]}>
                <View style={{ flex: 1, minWidth: 0, paddingRight: 8 }}>
                  <Text style={[styles.toggleTitle, { color: textColor }]} numberOfLines={1}>Phone Calls (GSM)</Text>
                  <Text style={[styles.toggleDesc, { color: subTextColor }]} numberOfLines={1}>
                    Allow direct SIM calls
                  </Text>
                </View>
                <Switch
                  value={Boolean(form.enableGsmCalling)}
                  onValueChange={() => handleToggle('enableGsmCalling')}
                  trackColor={{ false: '#64748b', true: '#10b981' }}
                  thumbColor="#ffffff"
                />
              </View>

              {/* 4. In-App Audio Voice Calling */}
              <View style={[styles.toggleGridItem, isDesktop && styles.toggleGridItemDesktop, { backgroundColor: isLight ? '#f8fafc' : '#070f1a', borderColor: isLight ? '#e2e8f0' : '#1e293b' }]}>
                <View style={{ flex: 1, minWidth: 0, paddingRight: 8 }}>
                  <Text style={[styles.toggleTitle, { color: textColor }]} numberOfLines={1}>In-App Voice</Text>
                  <Text style={[styles.toggleDesc, { color: subTextColor }]} numberOfLines={1}>
                    Encrypted VoIP audio calls
                  </Text>
                </View>
                <Switch
                  value={Boolean(form.enableInAppAudioCall)}
                  onValueChange={() => handleToggle('enableInAppAudioCall')}
                  trackColor={{ false: '#64748b', true: '#10b981' }}
                  thumbColor="#ffffff"
                />
              </View>

              {/* 5. In-App Video Inspection Calling */}
              <View style={[styles.toggleGridItem, isDesktop && styles.toggleGridItemDesktop, { backgroundColor: isLight ? '#f8fafc' : '#070f1a', borderColor: isLight ? '#e2e8f0' : '#1e293b' }]}>
                <View style={{ flex: 1, minWidth: 0, paddingRight: 8 }}>
                  <Text style={[styles.toggleTitle, { color: textColor }]} numberOfLines={1}>In-App Video</Text>
                  <Text style={[styles.toggleDesc, { color: subTextColor }]} numberOfLines={1}>
                    Live HD video crop inspection
                  </Text>
                </View>
                <Switch
                  value={Boolean(form.enableVideoCall)}
                  onValueChange={() => handleToggle('enableVideoCall')}
                  trackColor={{ false: '#64748b', true: '#10b981' }}
                  thumbColor="#ffffff"
                />
              </View>
            </View>
          </View>
        </>
      )}
    </ScrollView>

    {/* Sticky Compact Save Bar */}
    <View
      style={[
        styles.stickySaveBar,
        {
          backgroundColor: isLight ? 'rgba(255,255,255,0.96)' : 'rgba(9,14,23,0.96)',
          borderTopColor: isLight ? '#e2e8f0' : '#1e293b',
        },
      ]}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: textColor }} numberOfLines={1}>
          {t('cpanelStickyHint') || 'C-Panel Settings & Plans'}
        </Text>
        <Text style={{ fontSize: 10.5, color: subTextColor }} numberOfLines={1}>
          {form.icarRegistrationNumber ? `ID: ${form.icarRegistrationNumber}` : 'Ready to sync'}
        </Text>
      </View>
      <TouchableOpacity
        style={[styles.bottomSaveBtn, updateMutation.isPending && { opacity: 0.7 }]}
        disabled={updateMutation.isPending}
        onPress={handleSave}
        activeOpacity={0.85}
      >
        {updateMutation.isPending ? (
          <ActivityIndicator color="#ffffff" size="small" />
        ) : (
          <>
            <Ionicons name="checkmark-circle" size={17} color="#ffffff" />
            <Text style={styles.bottomSaveBtnText}>{t('saveSettingsBtn') || 'Save Settings'}</Text>
          </>
        )}
      </TouchableOpacity>
    </View>
    </View>
  );
};

const styles = StyleSheet.create({
  cpanelTabContainer: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    gap: 6,
    marginBottom: 4,
  },
  cpanelTabBtn: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: RADIUS.md,
  },
  cpanelTabBtnActive: {
    ...premiumShadow('#000000', 'sm'),
  },
  cpanelTabBtnText: {
    fontSize: 13,
    fontFamily: FONT.semiBold,
  },
  certNavCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    marginTop: 10,
    gap: 12,
  },
  certNavLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  certRibbonBox: {
    width: 42,
    height: 42,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  certNavTitle: {
    fontSize: 13,
    fontFamily: FONT.bold,
  },
  certNavSub: {
    fontSize: 11,
    fontFamily: FONT.medium,
    marginTop: 2,
  },
  certNavArrow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
  certNavBtnText: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
    color: '#10b981',
  },

  outerShell: {
    flex: 1,
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
  },
  container: {
    flex: 1,
  },
  content: {
    padding: 12,
    paddingBottom: 88,
    gap: 10,
  },
  stickySaveBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  toggleGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  toggleGridItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    marginBottom: 6,
  },
  toggleGridItemDesktop: {
    width: '48.8%',
    marginBottom: 0,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 30,
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
    fontFamily: FONT.medium,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    flexWrap: 'wrap',
  },
  mainHeading: {
    fontSize: 18,
    fontFamily: FONT.extraBold,
  },
  mainSub: {
    fontSize: 12,
    fontFamily: FONT.medium,
    marginTop: 2,
  },
  saveBtn: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#10b981',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: RADIUS.pill,
    ...premiumShadow('#10b981', 'sm'),
  },
  saveBtnText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontFamily: FONT.bold,
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#f0fdf4',
    padding: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  successBannerText: {
    color: '#15803d',
    fontSize: 12,
    fontFamily: FONT.semiBold,
  },
  sectionCard: {
    borderRadius: RADIUS.lg,
    padding: 12,
    borderWidth: 1,
    gap: 10,
    ...premiumShadow('#000000', 'sm'),
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 4,
  },
  iconBadgeGreen: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconBadgeBlue: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(59, 130, 246, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconBadgeAmber: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconBadgePurple: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(139, 92, 246, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 15,
    fontFamily: FONT.bold,
  },
  sectionSub: {
    fontSize: 11,
    fontFamily: FONT.medium,
    marginTop: 2,
  },
  toggleList: {
    gap: 6,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  toggleTitle: {
    fontSize: 13,
    fontFamily: FONT.semiBold,
  },
  toggleDesc: {
    fontSize: 11,
    fontFamily: FONT.regular,
    marginTop: 2,
    lineHeight: 15,
  },
  privacyTag: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  privacyTagText: {
    fontSize: 9.5,
    fontFamily: FONT.bold,
  },
  pricingGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  planBox: {
    flex: 1,
    minWidth: 240,
    borderRadius: RADIUS.lg,
    padding: 14,
    borderWidth: 1,
    gap: 8,
  },
  planBoxTitle: {
    fontSize: 13.5,
    fontFamily: FONT.bold,
  },
  planDurationBadge: {
    backgroundColor: 'rgba(59, 130, 246, 0.12)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  planDurationText: {
    color: '#3b82f6',
    fontSize: 9.5,
    fontFamily: FONT.bold,
  },
  inputGroup: {
    gap: 3,
    marginTop: 4,
  },
  inputLabel: {
    fontSize: 10.5,
    fontFamily: FONT.semiBold,
  },
  priceInput: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 14,
    fontFamily: FONT.bold,
  },
  quotaRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  quotaLabel: {
    fontSize: 10,
    fontFamily: FONT.semiBold,
  },
  smallInput: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 12.5,
    fontFamily: FONT.bold,
  },
  cropActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.08)',
  },
  cropActionBtnText: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
  },
  cropSearchRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    marginTop: 4,
  },
  cropSearchInputWrapper: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
  },
  cropSearchInput: {
    flex: 1,
    fontSize: 12,
    fontFamily: FONT.medium,
    padding: 0,
  },
  selectedOnlyToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 6,
    borderWidth: 1,
  },
  selectedOnlyToggleBtnActive: {
    borderColor: '#10b981',
  },
  selectedOnlyText: {
    fontSize: 11,
    fontFamily: FONT.bold,
  },
  categoryFilterScroll: {
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 2,
  },
  categoryFilterChip: {
    paddingHorizontal: 10,
    paddingVertical: 4.5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.06)',
  },
  categoryFilterChipActive: {
    borderColor: '#10b981',
  },
  categoryFilterChipText: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#64748b',
  },
  cropChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  cropChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  cropChipText: {
    fontSize: 11,
    fontFamily: FONT.semiBold,
  },
  customCropRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  customCropInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 12,
  },
  addCropBtn: {
    backgroundColor: '#10b981',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 6,
    justifyContent: 'center',
  },
  addCropBtnText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontFamily: FONT.bold,
  },
  statusRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  statusBtn: {
    flex: 1,
    minWidth: 92,
    minHeight: 44,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBtnText: {
    fontSize: 12,
    fontFamily: FONT.bold,
  },
  timingRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 8,
  },
  timeInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1.2,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    minHeight: 44,
  },
  timeInputField: {
    flex: 1,
    minWidth: 0,
    fontSize: 13.5,
    fontFamily: FONT.bold,
    paddingVertical: 10,
  },
  multilineInput: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12,
    minHeight: 54,
  },
  bottomSaveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#10b981',
    paddingHorizontal: 28,
    paddingVertical: 13,
    borderRadius: RADIUS.pill,
    ...premiumShadow('#10b981', 'md'),
  },
  bottomSaveBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontFamily: FONT.bold,
  },
  planMasterSwitchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.md,
    marginTop: 6,
    marginBottom: 6,
  },
  planMasterSwitchText: {
    fontSize: 11,
    fontFamily: FONT.bold,
  },
  specializationModeContainer: {
    flexDirection: 'row',
    borderRadius: RADIUS.lg,
    padding: 4,
    borderWidth: 1,
    gap: 6,
  },
  specializationModeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
  },
  specializationModeBtnActive: {
    ...premiumShadow('#000000', 'sm'),
  },
  specializationModeBtnText: {
    fontSize: 12,
    fontFamily: FONT.bold,
  },
  selectedCropsBox: {
    borderRadius: RADIUS.lg,
    padding: 12,
    borderWidth: 1,
    gap: 6,
  },
  activeSelectedCropChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  activeSelectedCropText: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
  },
  removeCropTouch: {
    padding: 2,
    marginLeft: 2,
  },
});
