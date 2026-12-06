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
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { useDoctorSettings, useUpdateDoctorSettings } from '@/src/hooks/useDoctorSettings';
import { useExecutiveTheme } from '@/src/store/theme-context';
import type { DoctorSettingsResponse } from '@/src/api/doctorSettings.api';
import { INITIAL_CROPS_LIST, CROP_CATEGORIES } from '@/constants/cropCategoriesData';
import { showAppToast } from '@/src/components/GlobalToastHost';

// All Indian crops available across FarmsKing
const ALL_SYSTEM_CROPS_DEFAULT = INITIAL_CROPS_LIST.map((c) => c.name);

// Helper to calculate discounted package fees from 1-month base fee & discount %
export const computeDiscountPrice = (monthlyFee: number, months: number, discountPercent: number) => {
  const base = Math.max(0, Number(monthlyFee) || 0) * months;
  const pct = Math.max(0, Math.min(90, Number(discountPercent) || 0));
  const discounted = Math.round(base * (1 - pct / 100));
  const savings = Math.max(0, base - discounted);
  return { base, discounted, savings, discountPercent: pct };
};

export const DoctorSettingsConsole: React.FC<{ advisorId?: string; initialTab?: 'PROFILE' | 'PLANS' }> = ({ advisorId, initialTab = 'PLANS' }) => {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isCompact = width < 640;
  const { isLight, cardBg, cardBorder, textColor, subTextColor } = useExecutiveTheme();
  const { data: settings, isLoading } = useDoctorSettings(advisorId);
  const updateMutation = useUpdateDoctorSettings(advisorId);

  const [activeCPanelTab, setActiveCPanelTab] = useState<'PROFILE' | 'PLANS'>(initialTab);
  const [form, setForm] = useState<Partial<DoctorSettingsResponse>>({});
  const [savedNotice, setSavedNotice] = useState(false);
  const [customCropInput, setCustomCropInput] = useState('');
  const [selectedCropCategory, setSelectedCropCategory] = useState<string>('all');
  const [cropSearchQuery, setCropSearchQuery] = useState('');
  const [showSelectedOnly, setShowSelectedOnly] = useState(false);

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
      else Alert.alert('Fee Required', msg);
      return;
    }
    if (form?.cropSeasonPlanEnabled && !(Number(form.cropSeasonFee ?? 0) > 0)) {
      const msg = 'Please enter a valid fee (> ₹0) for Crop-Wise Season Plan before saving.';
      if (Platform.OS === 'web') showAppToast(msg, 'info');
      else Alert.alert('Fee Required', msg);
      return;
    }
    if (form?.monthlyPlanEnabled) {
      if (!(Number(form.monthlyPlan1Fee ?? form.monthlyFee ?? 0) > 0)) {
        const msg = 'Please enter a valid fee (> ₹0) for Monthly Plan 1 before saving.';
        if (Platform.OS === 'web') showAppToast(msg, 'info');
        else Alert.alert('Fee Required', msg);
        return;
      }
      if (form.monthlyPlan2Enabled && !(Number(form.monthlyPlan2Fee ?? 0) > 0)) {
        const msg = 'Please enter a valid fee (> ₹0) for Monthly Plan 2 before saving.';
        if (Platform.OS === 'web') showAppToast(msg, 'info');
        else Alert.alert('Fee Required', msg);
        return;
      }
      if (form.monthlyPlan3Enabled && !(Number(form.monthlyPlan3Fee ?? 0) > 0)) {
        const msg = 'Please enter a valid fee (> ₹0) for Monthly Plan 3 before saving.';
        if (Platform.OS === 'web') showAppToast(msg, 'info');
        else Alert.alert('Fee Required', msg);
        return;
      }
    }

    try {
      const p1 = Number(form.monthlyPlan1Fee ?? form.monthlyFee ?? 0);
      const d3 = Number(form.discount3Months ?? 10);
      const d6 = Number(form.discount6Months ?? 15);
      const d12 = Number(form.discount12Months ?? 25);

      const payload = {
        ...form,
        monthlyFee: p1,
        fee3Months: Math.round(p1 * 3 * (1 - d3 / 100)),
        fee6Months: Math.round(p1 * 6 * (1 - d6 / 100)),
        fee12Months: Math.round(p1 * 12 * (1 - d12 / 100)),
      };

      await updateMutation.mutateAsync(payload);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
      if (Platform.OS === 'web') {
        // saved
      } else {
        Alert.alert('Settings Saved', 'Your doctor settings and plans have been updated successfully.');
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Could not save doctor settings.';
      if (Platform.OS === 'web') showAppToast(msg, 'info');
      else Alert.alert('Error', msg);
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
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      {/* Top Action Bar */}
      <View style={styles.topBar}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.mainHeading, { color: textColor }]}>
            C-Panel (Doctor Governance Console)
          </Text>
          <Text style={[styles.mainSub, { color: subTextColor }]}>
            Manage your doctor profile, statutory credentials, consultation plans, and crop fees.
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.saveBtn, updateMutation.isPending && { opacity: 0.7 }]}
          disabled={updateMutation.isPending}
          onPress={handleSave}
          activeOpacity={0.85}
        >
          {updateMutation.isPending ? (
            <ActivityIndicator color="#ffffff" size="small" />
          ) : (
            <>
              <Ionicons name={savedNotice ? 'checkmark-circle' : 'save'} size={16} color="#ffffff" />
              <Text style={styles.saveBtnText}>{savedNotice ? 'Saved!' : 'Save Settings'}</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {savedNotice && (
        <View style={styles.successBanner}>
          <Ionicons name="checkmark-circle" size={18} color="#15803d" />
          <Text style={styles.successBannerText}>
            Doctor settings and consultation parameters synchronized across all platforms.
          </Text>
        </View>
      )}

            {/* C-PANEL DUAL TABS: Doctor Profile & Plans */}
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
          onPress={() => setActiveCPanelTab('PROFILE')}
          activeOpacity={0.8}
        >
          <Ionicons
            name="person-circle"
            size={19}
            color={activeCPanelTab === 'PROFILE' ? '#10b981' : (isLight ? '#64748b' : '#94a3b8')}
          />
          <Text
            style={[
              styles.cpanelTabBtnText,
              { color: activeCPanelTab === 'PROFILE' ? (isLight ? '#0f172a' : '#ffffff') : (isLight ? '#64748b' : '#94a3b8') },
              activeCPanelTab === 'PROFILE' && { fontFamily: FONT.bold },
            ]}
          >
            Doctor Profile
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
          onPress={() => setActiveCPanelTab('PLANS')}
          activeOpacity={0.8}
        >
          <Ionicons
            name="pricetags"
            size={18}
            color={activeCPanelTab === 'PLANS' ? '#10b981' : (isLight ? '#64748b' : '#94a3b8')}
          />
          <Text
            style={[
              styles.cpanelTabBtnText,
              { color: activeCPanelTab === 'PLANS' ? (isLight ? '#0f172a' : '#ffffff') : (isLight ? '#64748b' : '#94a3b8') },
              activeCPanelTab === 'PLANS' && { fontFamily: FONT.bold },
            ]}
          >
            Plans
          </Text>
        </TouchableOpacity>
      </View>

      {activeCPanelTab === 'PROFILE' ? (
        <>
          {/* SECTION 4: Agronomy Credential & Prescriptions Signature */}
      <View style={[styles.sectionCard, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#e2e8f0' : cardBorder }]}>
        <View style={styles.sectionHeaderRow}>
          <View style={styles.iconBadgePurple}>
            <Ionicons name="ribbon" size={18} color="#8b5cf6" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.sectionTitle, { color: textColor }]}>
              Agronomy Credentials & Prescription Stamp
            </Text>
            <Text style={[styles.sectionSub, { color: subTextColor }]}>
              Appears on digital prescriptions (E-Parchi) with FarmsKing statutory verified QR seal.
            </Text>
          </View>
        </View>

        <View style={styles.timingRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.inputLabel, { color: subTextColor }]}>ICAR / Agri Registration Number</Text>
            <TextInput
              style={[styles.smallInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
              value={form.icarRegistrationNumber || ''}
              placeholder="e.g. ICAR-DOC-2026-8812"
              placeholderTextColor={subTextColor}
              onChangeText={(v) => setForm((prev) => ({ ...prev, icarRegistrationNumber: v }))}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.inputLabel, { color: subTextColor }]}>Max Active Farmer Capacity</Text>
            <TextInput
              style={[styles.smallInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
              keyboardType="numeric"
              value={String(form.maxFarmerCapacity || 100)}
              onChangeText={(v) => setForm((prev) => ({ ...prev, maxFarmerCapacity: Number(v) || 50 }))}
            />
          </View>
        </View>

        <View style={{ marginTop: 8, gap: 4 }}>
          <Text style={[styles.inputLabel, { color: subTextColor }]}>Doctor Title & Academic Degree</Text>
          <TextInput
            style={[styles.smallInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
            value={form.qualificationTitle || ''}
            placeholder="e.g. M.Sc Agronomy · ICAR Certified Plant Pathologist"
            placeholderTextColor={subTextColor}
            onChangeText={(v) => setForm((prev) => ({ ...prev, qualificationTitle: v }))}
          />
        </View>
      
        {/* Certificate & Photo Studio Navigation Card */}
        <TouchableOpacity
          style={[
            styles.certNavCard,
            {
              backgroundColor: isLight ? '#f8fafc' : 'rgba(16, 185, 129, 0.06)',
              borderColor: isLight ? '#e2e8f0' : 'rgba(16, 185, 129, 0.25)',
            },
          ]}
          onPress={() => router.push('/advisor-profile')}
          activeOpacity={0.85}
        >
          <View style={styles.certNavLeft}>
            <View style={styles.certRibbonBox}>
              <Ionicons name="ribbon" size={22} color="#10b981" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.certNavTitle, { color: textColor }]}>
                Official Crop Doctor Certificate & Photograph
              </Text>
              <Text style={[styles.certNavSub, { color: subTextColor }]}>
                Download official A4 Certificate of Excellence and update your public doctor photograph.
              </Text>
            </View>
          </View>
          <View style={styles.certNavArrow}>
            <Text style={styles.certNavBtnText}>Open Studio</Text>
            <Ionicons name="chevron-forward" size={15} color="#10b981" />
          </View>
        </TouchableOpacity>
</View>

          {/* SECTION 3: Availability & Practice Timings */}
      <View style={[styles.sectionCard, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#e2e8f0' : cardBorder }]}>
        <View style={styles.sectionHeaderRow}>
          <View style={styles.iconBadgeAmber}>
            <Ionicons name="time" size={18} color="#f59e0b" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.sectionTitle, { color: textColor }]}>
              Availability Status & Working Hours
            </Text>
            <Text style={[styles.sectionSub, { color: subTextColor }]}>
              Let farmers know when you are active for instant consultations.
            </Text>
          </View>
        </View>

        {/* Status Selector */}
        <View style={styles.statusRow}>
          {(['AVAILABLE', 'BUSY', 'OFFLINE'] as const).map((st) => {
            const isCur = form.availabilityStatus === st;
            const color = st === 'AVAILABLE' ? '#10b981' : st === 'BUSY' ? '#f59e0b' : '#ef4444';
            const label = st === 'AVAILABLE' ? '🟢 Available' : st === 'BUSY' ? '🟡 In Field / Busy' : '🔴 Offline';
            return (
              <TouchableOpacity
                key={st}
                style={[
                  styles.statusBtn,
                  {
                    backgroundColor: isCur ? `${color}25` : isLight ? '#f8fafc' : 'rgba(255,255,255,0.03)',
                    borderColor: isCur ? color : isLight ? '#e2e8f0' : '#1e293b',
                  },
                ]}
                onPress={() => setForm((prev) => ({ ...prev, availabilityStatus: st }))}
              >
                <Text style={[styles.statusBtnText, { color: isCur ? color : subTextColor }]}>
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Timings */}
        <View style={styles.timingRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.inputLabel, { color: subTextColor }]}>Consultation Start Time</Text>
            <TextInput
              style={[styles.smallInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
              value={form.workingHoursStart || '09:00 AM'}
              onChangeText={(v) => setForm((prev) => ({ ...prev, workingHoursStart: v }))}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.inputLabel, { color: subTextColor }]}>Consultation End Time</Text>
            <TextInput
              style={[styles.smallInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
              value={form.workingHoursEnd || '07:00 PM'}
              onChangeText={(v) => setForm((prev) => ({ ...prev, workingHoursEnd: v }))}
            />
          </View>
        </View>

        {/* Emergency Calls */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={[styles.toggleTitle, { color: textColor }]}>Accept Emergency Night / Holiday Alerts</Text>
            <Text style={[styles.toggleDesc, { color: subTextColor }]}>
              Allow urgent alerts for sudden locust attacks, storm damage, or rapid pest outbreaks outside regular hours.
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
        <View style={{ marginTop: 10, gap: 4 }}>
          <Text style={[styles.inputLabel, { color: subTextColor }]}>Automated Greeting Note for New Farmers</Text>
          <TextInput
            style={[styles.multilineInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
            multiline
            numberOfLines={2}
            value={form.welcomeGreeting || ''}
            onChangeText={(v) => setForm((prev) => ({ ...prev, welcomeGreeting: v }))}
            placeholder="Write a welcome greeting for farmers attached to your clinic..."
            placeholderTextColor={subTextColor}
          />
        </View>
      </View>

          {/* SECTION 1: Contact Privacy & Communication Channels */}
      <View style={[styles.sectionCard, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#e2e8f0' : cardBorder }]}>
        <View style={styles.sectionHeaderRow}>
          <View style={styles.iconBadgeGreen}>
            <Ionicons name="shield-checkmark" size={18} color="#10b981" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.sectionTitle, { color: textColor }]}>
              Contact Privacy & Communication Channels
            </Text>
            <Text style={[styles.sectionSub, { color: subTextColor }]}>
              Control how assigned farmers reach you for agronomy advice.
            </Text>
          </View>
        </View>

        <View style={styles.toggleList}>
          {/* 1. Hide/Show Mobile Number */}
          <View style={[styles.toggleRow, { borderBottomColor: isLight ? '#f1f5f9' : '#1e293b' }]}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={[styles.toggleTitle, { color: textColor }]}>Show Mobile Number to Farmers</Text>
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
                    {form.showMobileNumber ? '📞 Number Visible' : '🔒 100% Private (VOIP Only)'}
                  </Text>
                </View>
              </View>
              <Text style={[styles.toggleDesc, { color: subTextColor }]}>
                When disabled, your phone number is protected. Farmers can only contact you via encrypted In-App calling and messenger.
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
          <View style={[styles.toggleRow, { borderBottomColor: isLight ? '#f1f5f9' : '#1e293b' }]}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={[styles.toggleTitle, { color: textColor }]}>Direct WhatsApp Consultations</Text>
              <Text style={[styles.toggleDesc, { color: subTextColor }]}>
                Display a WhatsApp button on your consultation cards so farmers can send crop photos.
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
          <View style={[styles.toggleRow, { borderBottomColor: isLight ? '#f1f5f9' : '#1e293b' }]}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={[styles.toggleTitle, { color: textColor }]}>Direct Cellular GSM Phone Calling</Text>
              <Text style={[styles.toggleDesc, { color: subTextColor }]}>
                Permit farmers to place standard telephone SIM calls to your registered number.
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
          <View style={[styles.toggleRow, { borderBottomColor: isLight ? '#f1f5f9' : '#1e293b' }]}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={[styles.toggleTitle, { color: textColor }]}>In-App VoIP Encrypted Voice Calls</Text>
              <Text style={[styles.toggleDesc, { color: subTextColor }]}>
                High-definition secure voice calls directly through the FarmsKing mobile app and web platform.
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
          <View style={[styles.toggleRow, { borderBottomWidth: 0 }]}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={[styles.toggleTitle, { color: textColor }]}>In-App HD Video Crop Inspection</Text>
              <Text style={[styles.toggleDesc, { color: subTextColor }]}>
                Live video consultation to inspect leaf discoloration, fungal spots, and crop canopy live with farmers.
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
      ) : (
        <>
          {/* SECTION 2: Consultation Plans & Pricing Model */}
          <View style={[styles.sectionCard, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#e2e8f0' : cardBorder }]}>
            <View style={styles.sectionHeaderRow}>
              <View style={styles.iconBadgeBlue}>
                <Ionicons name="pricetags" size={18} color="#3b82f6" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sectionTitle, { color: textColor }]}>
                  Doctor Advisory Packs, Pricing & Master Switches
                </Text>
                <Text style={[styles.sectionSub, { color: subTextColor }]}>
                  Turn plans ON or OFF, customize consultation fees, and set voice/video quotas for farmers.
                </Text>
              </View>
            </View>

            {/* Compact 3-Plan Master ON/OFF Selector */}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4, marginBottom: 6 }}>
              {[
                { key: 'monthlyPlanEnabled' as const, title: '1. Monthly Care', sub: '30-Day + Bulk Packs', color: '#3b82f6' },
                { key: 'cropSeasonPlanEnabled' as const, title: '2. Crop Season Care', sub: 'Full Season Supervision', color: '#ea580c' },
                { key: 'singleConsultationPlanEnabled' as const, title: '3. Quick Consultation', sub: 'Single Visit & Remedy', color: '#7c3aed' },
              ].map((opt) => {
                const isOn = form[opt.key] !== false;
                return (
                  <View
                    key={opt.key}
                    style={{
                      flex: 1,
                      minWidth: 160,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: 10,
                      borderRadius: RADIUS.md,
                      borderWidth: 1.5,
                      borderColor: isOn ? opt.color : (isLight ? '#e2e8f0' : '#334155'),
                      backgroundColor: isOn ? `${opt.color}12` : (isLight ? '#f8fafc' : '#0f172a'),
                    }}
                  >
                    <View style={{ flex: 1, paddingRight: 6 }}>
                      <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: isOn ? opt.color : subTextColor }} numberOfLines={1}>
                        {opt.title}
                      </Text>
                      <Text style={{ fontSize: 10, fontFamily: FONT.medium, color: subTextColor }} numberOfLines={1}>
                        {opt.sub}
                      </Text>
                    </View>
                    <Switch
                      value={isOn}
                      onValueChange={() => handleToggle(opt.key)}
                      trackColor={{ false: '#64748b', true: opt.color }}
                      thumbColor="#ffffff"
                    />
                  </View>
                );
              })}
            </View>

            {/* 1. Monthly Retainer Consultation (3 Distinct Tier Plans) */}
            <View style={{ gap: 10, marginTop: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                <View>
                  <Text style={[styles.planBoxTitle, { color: textColor, fontSize: 14 }]}>
                    1. Monthly Retainer Plans (3 Customizable Tiers)
                  </Text>
                  <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: subTextColor }}>
                    Configure 3 distinct tiers. Set the 1-month fee, crop supervision quota, and features for each.
                  </Text>
                </View>
                <View style={[styles.planDurationBadge, { backgroundColor: 'rgba(59, 130, 246, 0.12)' }]}>
                  <Text style={[styles.planDurationText, { color: '#3b82f6' }]}>30-Day Base Cycle</Text>
                </View>
              </View>

              {/* Master Monthly Switch */}
              <View style={[styles.planMasterSwitchRow, { backgroundColor: form.monthlyPlanEnabled !== false ? (isLight ? '#eff6ff' : 'rgba(59, 130, 246, 0.15)') : (isLight ? '#f1f5f9' : '#0f172a') }]}>
                <Text style={[styles.planMasterSwitchText, { color: form.monthlyPlanEnabled !== false ? '#2563eb' : subTextColor }]}>
                  {form.monthlyPlanEnabled !== false ? '🟢 Monthly Retainer Service Active (Farmers Can Subscribe)' : '⚪ Monthly Retainer Service Disabled'}
                </Text>
                <Switch
                  value={form.monthlyPlanEnabled !== false}
                  onValueChange={() => handleToggle('monthlyPlanEnabled')}
                  trackColor={{ false: '#64748b', true: '#3b82f6' }}
                  thumbColor="#ffffff"
                />
              </View>

              {form.monthlyPlanEnabled !== false && (
                <View style={{ gap: 12 }}>
                  {/* Tier 1 Card */}
                  <View style={[styles.planBox, { backgroundColor: isLight ? '#f8fafc' : '#070f1a', borderColor: form.monthlyPlan1Enabled !== false ? (isLight ? '#93c5fd' : '#1e3a8a') : (isLight ? '#e2e8f0' : '#1e293b') }]}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <View style={[styles.planDurationBadge, { backgroundColor: 'rgba(59, 130, 246, 0.15)' }]}>
                          <Text style={[styles.planDurationText, { color: '#2563eb' }]}>TIER 1 · BASIC</Text>
                        </View>
                        <Text style={[styles.planBoxTitle, { color: textColor }]}>Starter / Basic Care</Text>
                      </View>
                      <Switch
                        value={form.monthlyPlan1Enabled !== false}
                        onValueChange={() => handleToggle('monthlyPlan1Enabled')}
                        trackColor={{ false: '#64748b', true: '#3b82f6' }}
                        thumbColor="#ffffff"
                      />
                    </View>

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
                  </View>

                  {/* Tier 2 Card */}
                  <View style={[styles.planBox, { backgroundColor: isLight ? '#f8fafc' : '#070f1a', borderColor: form.monthlyPlan2Enabled !== false ? (isLight ? '#a7f3d0' : '#065f46') : (isLight ? '#e2e8f0' : '#1e293b') }]}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <View style={[styles.planDurationBadge, { backgroundColor: 'rgba(16, 185, 129, 0.15)' }]}>
                          <Text style={[styles.planDurationText, { color: '#059669' }]}>TIER 2 · PRO</Text>
                        </View>
                        <Text style={[styles.planBoxTitle, { color: textColor }]}>Standard Pro Care</Text>
                      </View>
                      <Switch
                        value={form.monthlyPlan2Enabled !== false}
                        onValueChange={() => handleToggle('monthlyPlan2Enabled')}
                        trackColor={{ false: '#64748b', true: '#10b981' }}
                        thumbColor="#ffffff"
                      />
                    </View>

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
                  </View>

                  {/* Tier 3 Card */}
                  <View style={[styles.planBox, { backgroundColor: isLight ? '#f8fafc' : '#070f1a', borderColor: form.monthlyPlan3Enabled !== false ? (isLight ? '#fed7aa' : '#7c2d12') : (isLight ? '#e2e8f0' : '#1e293b') }]}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <View style={[styles.planDurationBadge, { backgroundColor: 'rgba(249, 115, 22, 0.15)' }]}>
                          <Text style={[styles.planDurationText, { color: '#ea580c' }]}>TIER 3 · VIP</Text>
                        </View>
                        <Text style={[styles.planBoxTitle, { color: textColor }]}>Complete Farm VIP Care</Text>
                      </View>
                      <Switch
                        value={form.monthlyPlan3Enabled !== false}
                        onValueChange={() => handleToggle('monthlyPlan3Enabled')}
                        trackColor={{ false: '#64748b', true: '#f97316' }}
                        thumbColor="#ffffff"
                      />
                    </View>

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
                  </View>
                </View>
              )}
            </View>

            {/* 2. Long-Term Pack Discounts (3, 6 & 12 Months Settings) */}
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
                <View style={{ gap: 10, marginTop: 14 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                    <View>
                      <Text style={[styles.planBoxTitle, { color: textColor, fontSize: 14 }]}>
                        2. Long-Term Package Discounts (3, 6 & 12 Months)
                      </Text>
                      <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: subTextColor }}>
                        Set only the discount percentage (%) for each package duration. Farmer fees are auto-calculated from your 1-month prices.
                      </Text>
                    </View>
                    <View style={[styles.planDurationBadge, { backgroundColor: 'rgba(16, 185, 129, 0.12)' }]}>
                      <Text style={[styles.planDurationText, { color: '#10b981' }]}>Automated Price Formula</Text>
                    </View>
                  </View>

                  {/* Compact One-Screen Bulk Packs Bar (3-Mo, 6-Mo, 12-Mo) */}
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 4 }}>
                    {[
                      {
                        enabledKey: 'plan3MonthsEnabled' as const,
                        discountKey: 'discount3Months' as const,
                        months: 3,
                        title: '3-Month Bulk',
                        defaultDisc: 10,
                        color: '#10b981',
                      },
                      {
                        enabledKey: 'plan6MonthsEnabled' as const,
                        discountKey: 'discount6Months' as const,
                        months: 6,
                        title: '6-Month Bulk',
                        defaultDisc: 15,
                        color: '#ec4899',
                      },
                      {
                        enabledKey: 'plan12MonthsEnabled' as const,
                        discountKey: 'discount12Months' as const,
                        months: 12,
                        title: '12-Month Bulk',
                        defaultDisc: 25,
                        color: '#f97316',
                      },
                    ].map((bulk) => {
                      const isOn = form[bulk.enabledKey] !== false;
                      const disc = Number(form[bulk.discountKey] ?? bulk.defaultDisc);
                      const base = Number(form.monthlyPlan1Fee ?? form.monthlyFee ?? 299);
                      const finalPrice = Math.round(base * bulk.months * (1 - disc / 100));
                      return (
                        <View
                          key={bulk.enabledKey}
                          style={{
                            flex: 1,
                            minWidth: 165,
                            padding: 10,
                            borderRadius: RADIUS.md,
                            borderWidth: 1,
                            borderColor: isOn ? bulk.color : (isLight ? '#e2e8f0' : '#334155'),
                            backgroundColor: isLight ? '#f8fafc' : '#070f1a',
                            gap: 6,
                          }}
                        >
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                            <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: isOn ? bulk.color : subTextColor }}>
                              {bulk.title}
                            </Text>
                            <Switch
                              value={isOn}
                              onValueChange={() => handleToggle(bulk.enabledKey)}
                              trackColor={{ false: '#64748b', true: bulk.color }}
                              thumbColor="#ffffff"
                            />
                          </View>
                          {isOn && (
                            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: subTextColor }}>Disc %:</Text>
                                <TextInput
                                  style={[styles.priceInput, { width: 48, paddingVertical: 4, textAlign: 'center', color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
                                  keyboardType="numeric"
                                  value={String(disc)}
                                  onChangeText={(v) => setForm((prev) => ({ ...prev, [bulk.discountKey]: Number(v) || 0 }))}
                                />
                              </View>
                              <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: textColor }}>
                                ₹{finalPrice}
                              </Text>
                            </View>
                          )}
                        </View>
                      );
                    })}
                  </View>

                  <View style={styles.pricingGrid}>
                    {/* 3-Month Pack */}
                    <View style={[styles.planBox, { backgroundColor: isLight ? '#f8fafc' : '#070f1a', borderColor: form.plan3MonthsEnabled !== false ? (isLight ? '#a7f3d0' : '#065f46') : (isLight ? '#e2e8f0' : '#1e293b') }]}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={[styles.planBoxTitle, { color: textColor }]}>A. 3-Month Care Pack</Text>
                        <View style={[styles.planDurationBadge, { backgroundColor: 'rgba(16, 185, 129, 0.12)' }]}>
                          <Text style={[styles.planDurationText, { color: '#10b981' }]}>90 Days</Text>
                        </View>
                      </View>

                      <View style={[styles.planMasterSwitchRow, { backgroundColor: form.plan3MonthsEnabled !== false ? (isLight ? '#ecfdf5' : 'rgba(16, 185, 129, 0.15)') : (isLight ? '#f1f5f9' : '#0f172a') }]}>
                        <Text style={[styles.planMasterSwitchText, { color: form.plan3MonthsEnabled !== false ? '#059669' : subTextColor }]}>
                          {form.plan3MonthsEnabled !== false ? '🟢 3-Month Pack Active' : '⚪ Pack Disabled'}
                        </Text>
                        <Switch
                          value={form.plan3MonthsEnabled !== false}
                          onValueChange={() => handleToggle('plan3MonthsEnabled')}
                          trackColor={{ false: '#64748b', true: '#10b981' }}
                          thumbColor="#ffffff"
                        />
                      </View>

                      {form.plan3MonthsEnabled !== false && (
                        <>
                          <View style={styles.inputGroup}>
                            <Text style={[styles.inputLabel, { color: subTextColor }]}>
                              Duration Discount Percentage (%)
                            </Text>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <TextInput
                                style={[styles.priceInput, { flex: 1, color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
                                keyboardType="numeric"
                                value={String(form.discount3Months ?? 10)}
                                onChangeText={(v) => {
                                  const num = Number(v) || 0;
                                  setForm((prev) => ({ ...prev, discount3Months: num }));
                                }}
                              />
                              <View style={{ backgroundColor: isLight ? '#e2e8f0' : '#1e293b', paddingHorizontal: 10, paddingVertical: 8, borderRadius: 6 }}>
                                <Text style={{ fontFamily: FONT.extraBold, fontSize: 13, color: '#10b981' }}>% OFF</Text>
                              </View>
                            </View>
                          </View>

                          {/* Live Calculated Prices for all 3 Tiers */}
                          <View style={{ backgroundColor: isLight ? '#f1f5f9' : '#0b1622', borderRadius: 8, padding: 8, gap: 5, borderWidth: 1, borderColor: isLight ? '#e2e8f0' : '#1e293b' }}>
                            <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: isLight ? '#334155' : '#cbd5e1' }}>
                              Auto-Calculated Farmer Prices (3 Months):
                            </Text>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                              <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: subTextColor }}>{name1}:</Text>
                              <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: textColor }}>
                                ₹{c3_1.discounted} <Text style={{ fontSize: 10, color: '#10b981' }}>(Save ₹{c3_1.savings})</Text>
                              </Text>
                            </View>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                              <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: subTextColor }}>{name2}:</Text>
                              <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: textColor }}>
                                ₹{c3_2.discounted} <Text style={{ fontSize: 10, color: '#10b981' }}>(Save ₹{c3_2.savings})</Text>
                              </Text>
                            </View>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                              <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: subTextColor }}>{name3}:</Text>
                              <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: textColor }}>
                                ₹{c3_3.discounted} <Text style={{ fontSize: 10, color: '#10b981' }}>(Save ₹{c3_3.savings})</Text>
                              </Text>
                            </View>
                          </View>

                          <View style={styles.quotaRow}>
                            <View style={{ flex: 1 }}>
                              <Text style={[styles.quotaLabel, { color: subTextColor }]}>Calls (90 Days)</Text>
                              <TextInput
                                style={[styles.smallInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
                                keyboardType="numeric"
                                value={String(form.callLimit3Months ?? 15)}
                                onChangeText={(v) => setForm((prev) => ({ ...prev, callLimit3Months: Number(v) || 0 }))}
                              />
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={[styles.quotaLabel, { color: subTextColor }]}>Video Inspections</Text>
                              <View style={{ height: 38, justifyContent: 'center' }}>
                                <Switch
                                  value={form.videoAllowed3Months !== false}
                                  onValueChange={() => handleToggle('videoAllowed3Months')}
                                  trackColor={{ false: '#64748b', true: '#10b981' }}
                                  thumbColor="#ffffff"
                                />
                              </View>
                            </View>
                          </View>
                        </>
                      )}
                    </View>

                    {/* 6-Month Pack */}
                    <View style={[styles.planBox, { backgroundColor: isLight ? '#f8fafc' : '#070f1a', borderColor: form.plan6MonthsEnabled !== false ? (isLight ? '#fbcfe8' : '#831843') : (isLight ? '#e2e8f0' : '#1e293b') }]}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={[styles.planBoxTitle, { color: textColor }]}>B. 6-Month Care Pack</Text>
                        <View style={[styles.planDurationBadge, { backgroundColor: 'rgba(236, 72, 153, 0.12)' }]}>
                          <Text style={[styles.planDurationText, { color: '#ec4899' }]}>180 Days</Text>
                        </View>
                      </View>

                      <View style={[styles.planMasterSwitchRow, { backgroundColor: form.plan6MonthsEnabled !== false ? (isLight ? '#fdf2f8' : 'rgba(236, 72, 153, 0.15)') : (isLight ? '#f1f5f9' : '#0f172a') }]}>
                        <Text style={[styles.planMasterSwitchText, { color: form.plan6MonthsEnabled !== false ? '#db2777' : subTextColor }]}>
                          {form.plan6MonthsEnabled !== false ? '🟢 6-Month Pack Active' : '⚪ Pack Disabled'}
                        </Text>
                        <Switch
                          value={form.plan6MonthsEnabled !== false}
                          onValueChange={() => handleToggle('plan6MonthsEnabled')}
                          trackColor={{ false: '#64748b', true: '#ec4899' }}
                          thumbColor="#ffffff"
                        />
                      </View>

                      {form.plan6MonthsEnabled !== false && (
                        <>
                          <View style={styles.inputGroup}>
                            <Text style={[styles.inputLabel, { color: subTextColor }]}>
                              Duration Discount Percentage (%)
                            </Text>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <TextInput
                                style={[styles.priceInput, { flex: 1, color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
                                keyboardType="numeric"
                                value={String(form.discount6Months ?? 15)}
                                onChangeText={(v) => {
                                  const num = Number(v) || 0;
                                  setForm((prev) => ({ ...prev, discount6Months: num }));
                                }}
                              />
                              <View style={{ backgroundColor: isLight ? '#e2e8f0' : '#1e293b', paddingHorizontal: 10, paddingVertical: 8, borderRadius: 6 }}>
                                <Text style={{ fontFamily: FONT.extraBold, fontSize: 13, color: '#ec4899' }}>% OFF</Text>
                              </View>
                            </View>
                          </View>

                          {/* Live Calculated Prices for all 3 Tiers */}
                          <View style={{ backgroundColor: isLight ? '#f1f5f9' : '#0b1622', borderRadius: 8, padding: 8, gap: 5, borderWidth: 1, borderColor: isLight ? '#e2e8f0' : '#1e293b' }}>
                            <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: isLight ? '#334155' : '#cbd5e1' }}>
                              Auto-Calculated Farmer Prices (6 Months):
                            </Text>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                              <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: subTextColor }}>{name1}:</Text>
                              <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: textColor }}>
                                ₹{c6_1.discounted} <Text style={{ fontSize: 10, color: '#ec4899' }}>(Save ₹{c6_1.savings})</Text>
                              </Text>
                            </View>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                              <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: subTextColor }}>{name2}:</Text>
                              <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: textColor }}>
                                ₹{c6_2.discounted} <Text style={{ fontSize: 10, color: '#ec4899' }}>(Save ₹{c6_2.savings})</Text>
                              </Text>
                            </View>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                              <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: subTextColor }}>{name3}:</Text>
                              <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: textColor }}>
                                ₹{c6_3.discounted} <Text style={{ fontSize: 10, color: '#ec4899' }}>(Save ₹{c6_3.savings})</Text>
                              </Text>
                            </View>
                          </View>

                          <View style={styles.quotaRow}>
                            <View style={{ flex: 1 }}>
                              <Text style={[styles.quotaLabel, { color: subTextColor }]}>Calls (180 Days)</Text>
                              <TextInput
                                style={[styles.smallInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
                                keyboardType="numeric"
                                value={String(form.callLimit6Months ?? 30)}
                                onChangeText={(v) => setForm((prev) => ({ ...prev, callLimit6Months: Number(v) || 0 }))}
                              />
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={[styles.quotaLabel, { color: subTextColor }]}>Video Inspections</Text>
                              <View style={{ height: 38, justifyContent: 'center' }}>
                                <Switch
                                  value={form.videoAllowed6Months !== false}
                                  onValueChange={() => handleToggle('videoAllowed6Months')}
                                  trackColor={{ false: '#64748b', true: '#ec4899' }}
                                  thumbColor="#ffffff"
                                />
                              </View>
                            </View>
                          </View>
                        </>
                      )}
                    </View>

                    {/* 12-Month Annual Pack */}
                    <View style={[styles.planBox, { backgroundColor: isLight ? '#f8fafc' : '#070f1a', borderColor: form.plan12MonthsEnabled !== false ? (isLight ? '#fed7aa' : '#7c2d12') : (isLight ? '#e2e8f0' : '#1e293b') }]}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={[styles.planBoxTitle, { color: textColor }]}>C. 12-Month Annual Pack</Text>
                        <View style={[styles.planDurationBadge, { backgroundColor: 'rgba(249, 115, 22, 0.12)' }]}>
                          <Text style={[styles.planDurationText, { color: '#f97316' }]}>365 Days</Text>
                        </View>
                      </View>

                      <View style={[styles.planMasterSwitchRow, { backgroundColor: form.plan12MonthsEnabled !== false ? (isLight ? '#fff7ed' : 'rgba(249, 115, 22, 0.15)') : (isLight ? '#f1f5f9' : '#0f172a') }]}>
                        <Text style={[styles.planMasterSwitchText, { color: form.plan12MonthsEnabled !== false ? '#ea580c' : subTextColor }]}>
                          {form.plan12MonthsEnabled !== false ? '🟢 12-Month Annual Active' : '⚪ Pack Disabled'}
                        </Text>
                        <Switch
                          value={form.plan12MonthsEnabled !== false}
                          onValueChange={() => handleToggle('plan12MonthsEnabled')}
                          trackColor={{ false: '#64748b', true: '#f97316' }}
                          thumbColor="#ffffff"
                        />
                      </View>

                      {form.plan12MonthsEnabled !== false && (
                        <>
                          <View style={styles.inputGroup}>
                            <Text style={[styles.inputLabel, { color: subTextColor }]}>
                              Duration Discount Percentage (%)
                            </Text>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <TextInput
                                style={[styles.priceInput, { flex: 1, color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
                                keyboardType="numeric"
                                value={String(form.discount12Months ?? 25)}
                                onChangeText={(v) => {
                                  const num = Number(v) || 0;
                                  setForm((prev) => ({ ...prev, discount12Months: num }));
                                }}
                              />
                              <View style={{ backgroundColor: isLight ? '#e2e8f0' : '#1e293b', paddingHorizontal: 10, paddingVertical: 8, borderRadius: 6 }}>
                                <Text style={{ fontFamily: FONT.extraBold, fontSize: 13, color: '#f97316' }}>% OFF</Text>
                              </View>
                            </View>
                          </View>

                          {/* Live Calculated Prices for all 3 Tiers */}
                          <View style={{ backgroundColor: isLight ? '#f1f5f9' : '#0b1622', borderRadius: 8, padding: 8, gap: 5, borderWidth: 1, borderColor: isLight ? '#e2e8f0' : '#1e293b' }}>
                            <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: isLight ? '#334155' : '#cbd5e1' }}>
                              Auto-Calculated Farmer Prices (1 Year):
                            </Text>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                              <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: subTextColor }}>{name1}:</Text>
                              <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: textColor }}>
                                ₹{c12_1.discounted} <Text style={{ fontSize: 10, color: '#f97316' }}>(Save ₹{c12_1.savings})</Text>
                              </Text>
                            </View>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                              <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: subTextColor }}>{name2}:</Text>
                              <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: textColor }}>
                                ₹{c12_2.discounted} <Text style={{ fontSize: 10, color: '#f97316' }}>(Save ₹{c12_2.savings})</Text>
                              </Text>
                            </View>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                              <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: subTextColor }}>{name3}:</Text>
                              <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: textColor }}>
                                ₹{c12_3.discounted} <Text style={{ fontSize: 10, color: '#f97316' }}>(Save ₹{c12_3.savings})</Text>
                              </Text>
                            </View>
                          </View>

                          <View style={styles.quotaRow}>
                            <View style={{ flex: 1 }}>
                              <Text style={[styles.quotaLabel, { color: subTextColor }]}>Calls (1 Year)</Text>
                              <TextInput
                                style={[styles.smallInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
                                keyboardType="numeric"
                                value={String(form.callLimit12Months ?? 60)}
                                onChangeText={(v) => setForm((prev) => ({ ...prev, callLimit12Months: Number(v) || 0 }))}
                              />
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={[styles.quotaLabel, { color: subTextColor }]}>Video Inspections</Text>
                              <View style={{ height: 38, justifyContent: 'center' }}>
                                <Switch
                                  value={form.videoAllowed12Months !== false}
                                  onValueChange={() => handleToggle('videoAllowed12Months')}
                                  trackColor={{ false: '#64748b', true: '#f97316' }}
                                  thumbColor="#ffffff"
                                />
                              </View>
                            </View>
                          </View>
                        </>
                      )}
                    </View>
                  </View>
                </View>
              );
            })()}

            {/* 3. Crop Season & Single Consultation Header */}
            <View style={{ marginTop: 14 }}>
              <Text style={[styles.planBoxTitle, { color: textColor, fontSize: 14 }]}>
                3. Crop Season & Single SOS Consultations
              </Text>
              <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: subTextColor }}>
                Full-cycle single crop care and one-time emergency prescriptions.
              </Text>
            </View>

            <View style={styles.pricingGrid}>

              {/* 5. Full Season Crop Care */}
              <View style={[styles.planBox, { backgroundColor: isLight ? '#f8fafc' : '#070f1a', borderColor: form.cropSeasonPlanEnabled !== false ? (isLight ? '#fed7aa' : '#7c2d12') : (isLight ? '#e2e8f0' : '#1e293b') }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={[styles.planBoxTitle, { color: textColor }]}>5. Full Season Crop Care</Text>
                  <View style={styles.planDurationBadge}>
                    <Text style={styles.planDurationText}>120 Days / Sowing to Harvest</Text>
                  </View>
                </View>

                {/* Plan Master ON/OFF Switch */}
                <View style={[styles.planMasterSwitchRow, { backgroundColor: form.cropSeasonPlanEnabled !== false ? (isLight ? '#fff7ed' : 'rgba(249, 115, 22, 0.15)') : (isLight ? '#f1f5f9' : '#0f172a') }]}>
                  <Text style={[styles.planMasterSwitchText, { color: form.cropSeasonPlanEnabled !== false ? '#ea580c' : subTextColor }]}>
                    {form.cropSeasonPlanEnabled !== false ? '🟢 Plan Active (Farmers Can Buy)' : '⚪ Plan Inactive (Disabled)'}
                  </Text>
                  <Switch
                    value={form.cropSeasonPlanEnabled !== false}
                    onValueChange={() => handleToggle('cropSeasonPlanEnabled')}
                    trackColor={{ false: '#64748b', true: '#f97316' }}
                    thumbColor="#ffffff"
                  />
                </View>

                {form.cropSeasonPlanEnabled !== false && (
                  <>
                    <View style={styles.inputGroup}>
                      <Text style={[styles.inputLabel, { color: subTextColor }]}>Full Season Fee (₹)</Text>
                      <TextInput
                        style={[styles.priceInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
                        keyboardType="numeric"
                        value={String(form.cropSeasonFee ?? 499)}
                        onChangeText={(v) => setForm((prev) => ({ ...prev, cropSeasonFee: Number(v) || 0 }))}
                      />
                    </View>

                    <View style={styles.quotaRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.quotaLabel, { color: subTextColor }]}>Season Call Quota</Text>
                        <TextInput
                          style={[styles.smallInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
                          keyboardType="numeric"
                          value={String(form.cropSeasonCallLimit ?? 10)}
                          onChangeText={(v) => setForm((prev) => ({ ...prev, cropSeasonCallLimit: Number(v) || 0 }))}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.quotaLabel, { color: subTextColor }]}>Video Inspections</Text>
                        <View style={{ height: 38, justifyContent: 'center' }}>
                          <Switch
                            value={Boolean(form.cropSeasonVideoAllowed)}
                            onValueChange={() => handleToggle('cropSeasonVideoAllowed')}
                            trackColor={{ false: '#64748b', true: '#10b981' }}
                            thumbColor="#ffffff"
                          />
                        </View>
                      </View>
                    </View>
                  </>
                )}
              </View>

              {/* 6. Single Prescription Consultation */}
              <View style={[styles.planBox, { backgroundColor: isLight ? '#f8fafc' : '#070f1a', borderColor: form.singleConsultationPlanEnabled !== false ? (isLight ? '#ddd6fe' : '#4c1d95') : (isLight ? '#e2e8f0' : '#1e293b') }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={[styles.planBoxTitle, { color: textColor }]}>6. Single / SOS Consultation</Text>
                  <View style={styles.planDurationBadge}>
                    <Text style={styles.planDurationText}>1 Visit / SOS</Text>
                  </View>
                </View>

                {/* Plan Master ON/OFF Switch */}
                <View style={[styles.planMasterSwitchRow, { backgroundColor: form.singleConsultationPlanEnabled !== false ? (isLight ? '#f5f3ff' : 'rgba(139, 92, 246, 0.15)') : (isLight ? '#f1f5f9' : '#0f172a') }]}>
                  <Text style={[styles.planMasterSwitchText, { color: form.singleConsultationPlanEnabled !== false ? '#7c3aed' : subTextColor }]}>
                    {form.singleConsultationPlanEnabled !== false ? '🟢 Plan Active (Farmers Can Buy)' : '⚪ Plan Inactive (Disabled)'}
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
                      <Text style={[styles.inputLabel, { color: subTextColor }]}>Per Consultation Fee (₹)</Text>
                      <TextInput
                        style={[styles.priceInput, { color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
                        keyboardType="numeric"
                        value={String(form.singleConsultationFee ?? 150)}
                        onChangeText={(v) => setForm((prev) => ({ ...prev, singleConsultationFee: Number(v) || 0 }))}
                      />
                    </View>

                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
                      <View style={{ flex: 1, paddingRight: 8 }}>
                        <Text style={[styles.quotaLabel, { color: textColor }]}>First Consultation Free</Text>
                        <Text style={{ fontSize: 9.5, color: subTextColor }}>Offer 1st session free for new farmers</Text>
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
            </View>

        {/* Crops Selection & Specialization Feature */}
        <View style={{ marginTop: 20, paddingTop: 16, borderTopWidth: 1, borderTopColor: isLight ? '#e2e8f0' : '#1e293b', gap: 12 }}>
          <View style={styles.sectionHeaderRow}>
            <View style={[styles.iconBadgeGreen, { backgroundColor: isLight ? '#ecfdf5' : 'rgba(16, 185, 129, 0.15)' }]}>
              <Ionicons name="leaf" size={18} color="#10b981" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.sectionTitle, { color: textColor }]}>
                Doctor Crop Specialization & Advisory Scope
              </Text>
              <Text style={[styles.sectionSub, { color: subTextColor }]}>
                Choose whether you advise on all crops across India or specialize in specific grains, cash crops, and horticulture.
              </Text>
            </View>
          </View>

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
              onPress={() => setForm((prev) => ({ ...prev, allCropsSelected: false }))}
              activeOpacity={0.8}
            >
              <Ionicons name="ribbon" size={15} color={!form.allCropsSelected ? (isLight ? '#10b981' : '#04160c') : subTextColor} />
              <Text style={[
                styles.specializationModeBtnText,
                { color: !form.allCropsSelected ? (isLight ? '#0f172a' : '#04160c') : subTextColor }
              ]}>
                Specific Crop Specialist ({form.specializedCrops?.length ?? 0} Selected)
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.specializationModeBtn,
                form.allCropsSelected && [styles.specializationModeBtnActive, { backgroundColor: isLight ? '#ffffff' : '#3b82f6' }]
              ]}
              onPress={() => setForm((prev) => ({ ...prev, allCropsSelected: true }))}
              activeOpacity={0.8}
            >
              <Ionicons name="globe" size={15} color={form.allCropsSelected ? (isLight ? '#3b82f6' : '#ffffff') : subTextColor} />
              <Text style={[
                styles.specializationModeBtnText,
                { color: form.allCropsSelected ? (isLight ? '#0f172a' : '#ffffff') : subTextColor }
              ]}>
                Universal Doctor (All Indian Crops)
              </Text>
            </TouchableOpacity>
          </View>

          {/* If Universal Doctor is Selected */}
          {form.allCropsSelected ? (
            <View style={{ backgroundColor: isLight ? '#eff6ff' : 'rgba(59, 130, 246, 0.1)', padding: 14, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: isLight ? '#bfdbfe' : 'rgba(59, 130, 246, 0.25)', gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="checkmark-circle" size={18} color="#3b82f6" />
                <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: isLight ? '#1e40af' : '#60a5fa' }}>
                  Universal Advisory Active
                </Text>
              </View>
              <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: isLight ? '#3b82f6' : '#93c5fd', lineHeight: 18 }}>
                Your profile is visible to farmers growing any crop across India. Farmers can consult you for any cereal, vegetable, fruit, cash, or fodder crop.
              </Text>
            </View>
          ) : (
            <>
              {/* Crop Category Checkboxes Grid (Tick Category -> Auto-Add Crops, Remove Unwanted Crops Below) */}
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

              {/* Active Selected Crops Tag Box with ✕ Remove Buttons */}
              <View style={[styles.selectedCropsBox, { backgroundColor: isLight ? '#f8fafc' : '#070f1a', borderColor: isLight ? '#e2e8f0' : '#1e293b' }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                  <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: textColor }}>
                    🌾 Currently Specialized Crops ({(form.specializedCrops || []).length} Crops):
                  </Text>
                  {(form.specializedCrops || []).length > 0 && (
                    <TouchableOpacity
                      style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, backgroundColor: isLight ? '#fee2e2' : 'rgba(239, 68, 68, 0.15)' }}
                      onPress={() => setForm((prev) => ({ ...prev, specializedCrops: [] }))}
                    >
                      <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#ef4444' }}>Clear All</Text>
                    </TouchableOpacity>
                  )}
                </View>

                {(form.specializedCrops || []).length === 0 ? (
                  <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: subTextColor, fontStyle: 'italic', paddingVertical: 4 }}>
                    No specialized crops selected yet. Use the catalog below or add custom crops to highlight your agronomic expertise.
                  </Text>
                ) : (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingTop: 4 }}>
                    {(form.specializedCrops || []).map((cropName) => (
                      <View
                        key={cropName}
                        style={[
                          styles.activeSelectedCropChip,
                          {
                            backgroundColor: isLight ? '#ecfdf5' : 'rgba(16, 185, 129, 0.15)',
                            borderColor: isLight ? '#a7f3d0' : '#059669',
                          }
                        ]}
                      >
                        <Ionicons name="leaf" size={11} color="#10b981" />
                        <Text style={[styles.activeSelectedCropText, { color: isLight ? '#065f46' : '#34d399' }]}>
                          {cropName}
                        </Text>
                        <TouchableOpacity
                          style={styles.removeCropTouch}
                          onPress={() => handleCropToggle(cropName)}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                          <Ionicons name="close-circle" size={14} color="#ef4444" />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                )}
              </View>

              {/* Add Custom Crop Input Field */}
              <View style={[styles.customCropRow, { flexWrap: 'wrap' }]}>
                <TextInput
                  style={[styles.customCropInput, { minWidth: 180, color: textColor, borderColor: isLight ? '#cbd5e1' : '#334155' }]}
                  placeholder="Type any crop name (e.g. Kinnow, Guava)..."
                  placeholderTextColor={subTextColor}
                  value={customCropInput}
                  onChangeText={setCustomCropInput}
                  onSubmitEditing={handleAddCustomCrop}
                />
                <TouchableOpacity style={[styles.addCropBtn, { flexDirection: 'row', alignItems: 'center', gap: 5 }]} onPress={handleAddCustomCrop}>
                  <Ionicons name="add-circle" size={16} color="#ffffff" />
                  <Text style={styles.addCropBtnText}>Add Crop</Text>
                </TouchableOpacity>
              </View>

              {/* Selected Categories & Crops Summary Table */}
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
                    {/* Table Header */}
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
                      <Text style={{ flex: 1, fontSize: 10, fontFamily: FONT.extraBold, color: '#ffffff' }}>
                        SELECTED CROPS
                      </Text>
                      <Text style={{ width: 46, textAlign: 'right', fontSize: 10, fontFamily: FONT.extraBold, color: '#38bdf8' }}>
                        TOTAL
                      </Text>
                    </View>

                    {tableRows.length === 0 ? (
                      <View style={{ padding: 14, alignItems: 'center' }}>
                        <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: subTextColor, textAlign: 'center' }}>
                          No categories or crops selected yet. Tick a category above or add a crop.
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
            </>
          )}
        </View>
      </View>
        </>
      )}


      {/* Bottom Save Action */}
      <View style={{ alignItems: 'center', marginTop: 10, marginBottom: 30 }}>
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
              <Ionicons name="checkmark-circle" size={18} color="#ffffff" />
              <Text style={styles.bottomSaveBtnText}>Save All Doctor Settings</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </ScrollView>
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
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

  container: {
    flex: 1,
  },
  content: {
    padding: SPACING.md,
    gap: 16,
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
    borderRadius: RADIUS.xl,
    padding: 16,
    borderWidth: 1.2,
    gap: 12,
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
    minWidth: 100,
    paddingVertical: 9,
    borderRadius: RADIUS.md,
    borderWidth: 1.2,
    alignItems: 'center',
  },
  statusBtnText: {
    fontSize: 12,
    fontFamily: FONT.bold,
  },
  timingRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 6,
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
