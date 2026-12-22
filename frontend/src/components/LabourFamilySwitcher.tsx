import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  TextInput,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from '@/src/utils/haptics';
import * as ImagePicker from 'expo-image-picker';
import { Avatar } from '@/src/components/Avatar';
import { LabourWorker } from '@/src/types/api';
import { formatInr } from '@/src/utils/formatInr';
import { uploadPhoto } from '@/src/api/uploads.api';
import { useAuth } from '@/src/store/auth-context';
import { useCreateLabourWorker, useUpdateLabourWorker, useSearchWorkersByMobile } from '@/src/hooks/useLabour';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { useExecutiveTheme } from '@/src/store/theme-context';

const tap = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};

export const RELATION_OPTIONS = [
  { key: 'Head / Self', label: '👨‍🌾 Head / Self' },
  { key: 'Spouse / Wife', label: '👩‍🌾 Wife / Spouse' },
  { key: 'Son', label: '👨‍🦱 Son' },
  { key: 'Daughter', label: '👩‍🦱 Daughter' },
  { key: 'Brother', label: '👨‍👦 Brother' },
  { key: 'Other', label: '👷 Family Member' },
];

interface FarmerGroup {
  id: string;
  name: string;
  mobile?: string;
  village?: string;
  photoUrl?: string;
}

interface LabourFamilySwitcherProps {
  workers: LabourWorker[];
  selectedWorkerId: string | null;
  onSelectWorker: (worker: LabourWorker) => void;
  onRefresh?: () => void;
  farmerList?: FarmerGroup[];
  selectedFarmerId?: string | null;
  onSelectFarmer?: (farmerId: string | null) => void;
  hideFarmerSwitcher?: boolean;
  showActiveCard?: boolean;
  showAddButton?: boolean;
  openEditSignal?: number;
}

export function LabourFamilySwitcher({
  workers,
  selectedWorkerId,
  onSelectWorker,
  onRefresh,
  farmerList = [],
  selectedFarmerId,
  onSelectFarmer,
  hideFarmerSwitcher = false,
  showActiveCard = true,
  showAddButton = true,
  openEditSignal,
}: LabourFamilySwitcherProps) {
  const { colors, isDark } = useExecutiveTheme();
  const styles = useMemo(() => getStyles(colors, isDark), [colors, isDark]);
  const { user } = useAuth();
  const createWorker = useCreateLabourWorker();
  const updateWorker = useUpdateLabourWorker();

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingWorker, setEditingWorker] = useState<LabourWorker | null>(null);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);

  // Form state for adding family member
  const [name, setName] = useState('');
  const [relation, setRelation] = useState('Head / Self');
  const [mobile, setMobile] = useState('');
  const { data: searchMobileResult, isLoading: isSearchingMobile } = useSearchWorkersByMobile(mobile);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [defaultRate, setDefaultRate] = useState('');
  const [defaultUnit, setDefaultUnit] = useState('Days');
  const [formError, setFormError] = useState<string | null>(null);
  const [isUnitDropdownOpen, setIsUnitDropdownOpen] = useState(false);

  // Form state for editing active profile
  const [editName, setEditName] = useState('');
  const [editRelation, setEditRelation] = useState('Head / Self');
  const [editMobile, setEditMobile] = useState('');
  const [editPhotoUrl, setEditPhotoUrl] = useState<string | null>(null);
  const [editDefaultRate, setEditDefaultRate] = useState('');
  const [editDefaultUnit, setEditDefaultUnit] = useState('Days');
  const [editFormError, setEditFormError] = useState<string | null>(null);
  const [isEditUnitDropdownOpen, setIsEditUnitDropdownOpen] = useState(false);

  const openEditModal = (targetWorker: LabourWorker) => {
    tap();
    setEditingWorker(targetWorker);
    setEditName(targetWorker.name || '');
    setEditRelation(targetWorker.relation || 'Head / Self');
    setEditMobile(targetWorker.mobile || (targetWorker.relation === 'Head / Self' ? user?.mobile || '' : ''));
    setEditPhotoUrl(targetWorker.photoUrl || null);
    setEditDefaultRate(targetWorker.defaultRate ? String(targetWorker.defaultRate) : '');
    setEditDefaultUnit(targetWorker.defaultUnit || 'Days');
    setEditFormError(null);
    setIsEditModalOpen(true);
  };

  const pickPhotoForEditForm = async () => {
    tap();
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission needed', 'Please allow photo access to select a picture.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.7,
      allowsEditing: true,
      aspect: [1, 1],
    });

    if (result.canceled || !result.assets[0]) return;

    setIsUploadingPhoto(true);
    try {
      const uploaded = await uploadPhoto(result.assets[0].uri);
      setEditPhotoUrl(uploaded.fileUrl);
    } catch {
      Alert.alert('Upload Failed', 'Could not upload photo. Please try again.');
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const handleSaveEditProfile = async () => {
    if (!editingWorker) return;
    setEditFormError(null);
    if (!editName.trim()) {
      setEditFormError('Member Name is required.');
      return;
    }

    const effectiveMobile = editMobile.trim() || (editRelation === 'Head / Self' || editingWorker.relation === 'Head / Self' ? user?.mobile : undefined);

    try {
      await updateWorker.mutateAsync({
        id: editingWorker.id,
        payload: {
          name: editName.trim(),
          relation: editRelation,
          mobile: effectiveMobile,
          photoUrl: editPhotoUrl || undefined,
          defaultRate: editDefaultRate ? Number(editDefaultRate) : undefined,
          defaultUnit: editDefaultUnit.trim() || 'Days',
        },
      });
      setIsEditModalOpen(false);
      setEditingWorker(null);
      if (onRefresh) onRefresh();
    } catch (err: any) {
      setEditFormError(err?.response?.data?.message || 'Could not update profile.');
    }
  };

  // Derived list of distinct farmers from workers if farmerList not provided
  const availableFarmers = useMemo(() => {
    if (farmerList.length > 0) return farmerList;
    const map = new Map<string, FarmerGroup>();
    workers.forEach((w) => {
      const f = (w as any).farmer;
      if (f && f.id && !map.has(f.id)) {
        map.set(f.id, {
          id: f.id,
          name: f.name || 'Farmer',
          mobile: f.mobile,
          village: f.village,
          photoUrl: f.photoUrl,
        });
      }
    });
    return Array.from(map.values());
  }, [farmerList, workers]);

  // Filter workers by selected farmer (defaults to first available farmer)
  const activeFarmerId = useMemo(() => {
    if (selectedFarmerId) return selectedFarmerId;
    if (availableFarmers.length > 0) return availableFarmers[0].id;
    return null;
  }, [selectedFarmerId, availableFarmers]);

  const filteredWorkersByFarmer = useMemo(() => {
    if (!activeFarmerId) return workers;
    return workers.filter((w) => (w as any).farmerId === activeFarmerId || (w as any).farmer?.id === activeFarmerId);
  }, [workers, activeFarmerId]);

  const displayWorkers = hideFarmerSwitcher ? workers : filteredWorkersByFarmer;

  // Active Worker Object
  const activeWorker = useMemo(() => {
    const list = displayWorkers || [];
    if (!selectedWorkerId && list.length > 0) return list[0];
    return list?.find((w) => w.id === selectedWorkerId) || list[0] || null;
  }, [displayWorkers, selectedWorkerId]);

  // Active Farmer Object (Landowner / Employer)
  const activeFarmer = useMemo(() => {
    if (activeWorker && (activeWorker as any).farmer) {
      return (activeWorker as any).farmer;
    }
    const farmersList = availableFarmers || [];
    if (activeFarmerId && farmersList.length > 0) {
      return farmersList?.find((f) => f.id === activeFarmerId) || farmersList[0];
    }
    return farmersList[0] || null;
  }, [activeWorker, activeFarmerId, availableFarmers]);

  // Trigger external edit modal signal
  React.useEffect(() => {
    if (openEditSignal && openEditSignal > 0 && activeWorker) {
      openEditModal(activeWorker);
    }
  }, [openEditSignal, activeWorker]);

  // Handle Pick Photo in Add Form
  const pickPhotoForForm = async () => {
    tap();
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission needed', 'Please allow photo access to select a picture.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.7,
      allowsEditing: true,
      aspect: [1, 1],
    });

    if (result.canceled || !result.assets[0]) return;

    setIsUploadingPhoto(true);
    try {
      const uploaded = await uploadPhoto(result.assets[0].uri);
      setPhotoUrl(uploaded.fileUrl);
    } catch {
      Alert.alert('Upload Failed', 'Could not upload photo. Please try again.');
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const handleAddFamilyMember = async () => {
    setFormError(null);
    if (!name.trim()) {
      setFormError('Member Name is required.');
      return;
    }

    const effectiveMobile = mobile.trim() || (relation === 'Head / Self' ? user?.mobile : undefined);

    try {
      const newWorker = await createWorker.mutateAsync({
        name: name.trim(),
        relation,
        mobile: effectiveMobile,
        photoUrl: photoUrl || undefined,
        defaultRate: defaultRate ? Number(defaultRate) : undefined,
        defaultUnit: defaultUnit.trim() || 'Days',
      });
      setIsAddModalOpen(false);
      resetForm();
      if (newWorker) onSelectWorker(newWorker);
      if (onRefresh) onRefresh();
    } catch (err: any) {
      setFormError(err?.response?.data?.message || 'Could not add family member.');
    }
  };

  const resetForm = () => {
    setName('');
    setRelation('Head / Self');
    setMobile('');
    setPhotoUrl(null);
    setDefaultRate('');
    setDefaultUnit('Days');
    setFormError(null);
  };

  return (
    <View style={styles.container}>
      {/* UNIFIED FARMER & FAMILY MEMBER PROFILES SWITCHER CARD (SINGLE ROW CONTAINER) */}
      <View style={[styles.workerCardContainer, premiumShadow('#0f172a', 'sm')]}>
        <View style={styles.cardHeaderRow}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="people" size={17} color="#15803d" />
            <Text style={styles.workerCardTitle}>Profiles Switcher</Text>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {!hideFarmerSwitcher && availableFarmers.length > 0 && (
              <View style={styles.farmerRoleBadge}>
                <Text style={styles.farmerRoleBadgeText}>🌾 Farmer</Text>
              </View>
            )}
            <View style={styles.countBadge}>
              <Text style={styles.countBadgeText}>👷 {displayWorkers.length} Members</Text>
            </View>
          </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.avatarScrollContainer}
        >
          {/* 1. FARMERS SECTION (DISTINCT EMERALD GREEN BACKGROUND) */}
          {!hideFarmerSwitcher && availableFarmers.length > 0 && (
            <View style={styles.farmerSectionWrapper}>
              <View style={styles.sectionHeaderLabel}>
                <Text style={styles.farmerSectionLabelText}>🌾 Farmers</Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {availableFarmers.map((f) => {
                  const isSelected = activeFarmerId === f.id;
                  return (
                    <TouchableOpacity
                      key={`farmer-${f.id}`}
                      style={[styles.farmerChipCard, isSelected && styles.farmerChipCardActive]}
                      activeOpacity={0.85}
                      onPress={() => {
                        tap();
                        if (onSelectFarmer) onSelectFarmer(f.id);
                      }}
                    >
                      <View style={[styles.avatarRing, isSelected && styles.farmerRingActive]}>
                        <Avatar uri={f.photoUrl} size={46} />
                        {isSelected && (
                          <View style={styles.farmerActiveBadge}>
                            <Ionicons name="checkmark" size={9} color="#ffffff" />
                          </View>
                        )}
                      </View>
                      <Text style={[styles.avatarName, isSelected && styles.farmerNameActive]} numberOfLines={1}>
                        {f.name}
                      </Text>
                      <Text style={styles.farmerSubText} numberOfLines={1}>
                        Farmer
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}

          {/* 2. FAMILY WORKERS SECTION (DISTINCT SLATE/BLUE BACKGROUND) */}
          {displayWorkers.length > 0 && (
            <View style={styles.workerSectionWrapper}>
              <View style={styles.sectionHeaderLabel}>
                <Text style={styles.workerSectionLabelText}>👷 Workers</Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {displayWorkers.map((w) => {
                  const isSelected = activeWorker?.id === w.id;

                  return (
                    <TouchableOpacity
                      key={`worker-${w.id}`}
                      style={[styles.workerChipCard, isSelected && styles.workerChipCardActive]}
                      activeOpacity={0.85}
                      onPress={() => {
                        tap();
                        onSelectWorker(w);
                      }}
                    >
                      <View style={[styles.avatarRing, isSelected && styles.avatarRingActive]}>
                        <Avatar uri={w.photoUrl} size={46} />
                        {isSelected && (
                          <View style={styles.activeBadge}>
                            <Ionicons name="checkmark" size={9} color="#ffffff" />
                          </View>
                        )}
                      </View>

                      <Text style={[styles.avatarName, isSelected && styles.avatarNameActive]} numberOfLines={1}>
                        {w.name}
                      </Text>
                      <Text style={styles.avatarRelation} numberOfLines={1}>
                        {w.relation || 'Member'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}
        </ScrollView>

        {/* MERGED ACTIVE PROFILE SUMMARY INSIDE UNIFIED SWITCHER CARD */}
        {showActiveCard && activeWorker && (
          <View style={{ marginTop: 10, paddingTop: 12, borderTopWidth: 1, borderTopColor: isDark ? 'rgba(255,255,255,0.08)' : '#e2e8f0', gap: 10 }}>
            <View style={styles.activeProfileHeader}>
            {/* Selected Worker Photo (Tap to Edit Profile) */}
            <TouchableOpacity
              style={styles.activePhotoWrap}
              activeOpacity={0.85}
              onPress={() => openEditModal(activeWorker)}
            >
              <Avatar uri={activeWorker.photoUrl} size={54} />
              <View style={styles.activeCameraOverlay}>
                <Ionicons name="camera" size={11} color="#ffffff" />
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={{ flex: 1 }}
              activeOpacity={0.85}
              onPress={() => openEditModal(activeWorker)}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <Text style={styles.activeName}>{activeWorker.name}</Text>
                {activeWorker.relation && (
                  <View style={styles.relationBadge}>
                    <Text style={styles.relationBadgeText}>{activeWorker.relation}</Text>
                  </View>
                )}
              </View>
              <Text style={styles.activeSubtitle}>
                {activeWorker.mobile ? `📱 ${activeWorker.mobile}` : 'Labour Member Profile'}
                {activeWorker.defaultRate ? ` · ₹${activeWorker.defaultRate}/${activeWorker.defaultUnit || 'Day'}` : ''}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Inline Financial Summary for Selected Member */}
          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>Total Earned</Text>
              <Text style={[styles.statVal, { color: '#c2410c' }]}>
                {formatInr(activeWorker.totalEarned ?? 0)}
              </Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>Total Paid</Text>
              <Text style={[styles.statVal, { color: '#16a34a' }]}>
                {formatInr(activeWorker.totalPaid ?? 0)}
              </Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>Pending Bal</Text>
              <Text
                style={[
                  styles.statVal,
                  { color: (activeWorker.pendingBalance ?? 0) > 0 ? '#dc2626' : '#16a34a' },
                ]}
              >
                {formatInr(activeWorker.pendingBalance ?? 0)}
              </Text>
            </View>
          </View>
        </View>
      )}
      </View>

      {/* 5. ADD FAMILY MEMBER BUTTON BELOW ACTIVE PROFILE CARD */}
      {showAddButton && (
        <TouchableOpacity
          style={styles.addFamilyMemberBarBtn}
          activeOpacity={0.85}
          onPress={() => {
            tap();
            resetForm();
            setIsAddModalOpen(true);
          }}
        >
          <Ionicons name="person-add-outline" size={16} color="#15803d" />
          <Text style={styles.addFamilyMemberBarBtnText}>+ Add Family Member Profile</Text>
        </TouchableOpacity>
      )}

      {/* 5. ADD FAMILY MEMBER MODAL */}
      <Modal visible={isAddModalOpen} transparent animationType="slide" onRequestClose={() => setIsAddModalOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Family Member Profile</Text>
              <TouchableOpacity onPress={() => setIsAddModalOpen(false)}>
                <Ionicons name="close" size={22} color="#64748b" />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={{ maxHeight: 420 }}
              contentContainerStyle={{ paddingBottom: isUnitDropdownOpen ? 180 : 16 }}
              nestedScrollEnabled
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {/* AUTO SEARCH SPINNER / AUTO SUGGESTED REGISTERED PROFILES FROM DB */}
              {isSearchingMobile ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginVertical: 4 }}>
                  <ActivityIndicator size="small" color="#16a34a" />
                  <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#16a34a' }}>
                    Searching database for registered names...
                  </Text>
                </View>
              ) : searchMobileResult?.exists && searchMobileResult.profiles.length > 0 ? (
                <View style={{ backgroundColor: '#f0fdf4', padding: 6, borderRadius: RADIUS.md, borderWidth: 1, borderColor: '#bbf7d0', marginBottom: 8 }}>
                  <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#15803d', marginBottom: 3 }}>
                    Registered Names in Database (Tap to select):
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                    {searchMobileResult.profiles.map((p: any) => (
                      <TouchableOpacity
                        key={p.id}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 4,
                          backgroundColor: '#ffffff',
                          paddingHorizontal: 8,
                          paddingVertical: 3,
                          borderRadius: RADIUS.pill,
                          borderWidth: 1,
                          borderColor: '#cbd5e1',
                        }}
                        onPress={() => {
                          tap();
                          setName(p.name);
                          if (p.relation) setRelation(p.relation);
                          if (p.photoUrl) setPhotoUrl(p.photoUrl);
                          if (p.defaultRate) setDefaultRate(String(p.defaultRate));
                          if (p.defaultUnit) setDefaultUnit(p.defaultUnit);
                        }}
                      >
                        <Avatar uri={p.photoUrl} size={16} />
                        <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#0f172a' }}>{p.name}</Text>
                        {p.relation && <Text style={{ fontSize: 9.5, color: '#64748b' }}>({p.relation})</Text>}
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              ) : null}

              {/* TOP ROW: MEMBER NAME LABEL + (AVATAR PICKER + TEXTINPUT ALIGNED SIDE-BY-SIDE) */}
              <View style={{ marginBottom: 6 }}>
                <Text style={styles.label}>Member Name *</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <TouchableOpacity
                    style={styles.compactFormAvatarWrap}
                    activeOpacity={0.85}
                    onPress={pickPhotoForForm}
                  >
                    <Avatar uri={photoUrl} size={44} />
                    <View style={styles.compactCameraOverlay}>
                      <Ionicons name="camera" size={10} color="#ffffff" />
                    </View>
                  </TouchableOpacity>

                  <TextInput
                    style={[styles.input, { flex: 1, marginTop: 0 }]}
                    placeholder="e.g. Suman Devi / Jeet Singh"
                    placeholderTextColor="#94a3b8"
                    value={name}
                    onChangeText={setName}
                  />
                </View>
              </View>

              <Text style={styles.label}>Family Relation</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 8 }}>
                {RELATION_OPTIONS.map((r) => {
                  const isSelected = relation === r.key;
                  return (
                    <TouchableOpacity
                      key={r.key}
                      style={[styles.relationChip, isSelected && styles.relationChipActive]}
                      onPress={() => setRelation(r.key)}
                    >
                      <Text style={[styles.relationChipText, isSelected && styles.relationChipTextActive]}>
                        {r.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <View style={{ flexDirection: 'row', gap: 8, zIndex: 9999, elevation: 20, marginTop: 4 }}>
                {/* 1. Mobile Number */}
                <View style={{ flex: 1.2 }}>
                  <Text style={styles.label} numberOfLines={1}>Mobile (Optional)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="10-digit mobile"
                    placeholderTextColor="#94a3b8"
                    keyboardType="phone-pad"
                    value={mobile}
                    onChangeText={setMobile}
                  />
                </View>

                {/* 2. Rate */}
                <View style={{ flex: 0.9 }}>
                  <Text style={styles.label} numberOfLines={1}>Daily Rate (₹)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. 500"
                    placeholderTextColor="#94a3b8"
                    keyboardType="numeric"
                    value={defaultRate}
                    onChangeText={setDefaultRate}
                  />
                </View>

                {/* 3. Working Unit */}
                <View style={{ flex: 1.1, position: 'relative', zIndex: 9999, elevation: 20 }}>
                  <Text style={styles.label} numberOfLines={1}>Working Unit *</Text>
                  <TouchableOpacity
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      borderWidth: 1,
                      borderColor: isUnitDropdownOpen ? '#16a34a' : '#cbd5e1',
                      borderRadius: RADIUS.md,
                      paddingHorizontal: 6,
                      height: 40,
                      backgroundColor: '#f8fafc',
                    }}
                    activeOpacity={0.8}
                    onPress={() => setIsUnitDropdownOpen((prev) => !prev)}
                  >
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#0f172a' }} numberOfLines={1}>
                      {defaultUnit}
                    </Text>
                    <Ionicons name={isUnitDropdownOpen ? 'chevron-up' : 'chevron-down'} size={12} color="#64748b" />
                  </TouchableOpacity>

                  {/* Dropdown Options */}
                  {isUnitDropdownOpen && (
                    <View
                      style={{
                        position: 'absolute',
                        top: 64,
                        left: 0,
                        right: 0,
                        zIndex: 10000,
                        backgroundColor: '#ffffff',
                        borderRadius: RADIUS.md,
                        borderWidth: 1.5,
                        borderColor: '#16a34a',
                        maxHeight: 180,
                        elevation: 25,
                        shadowColor: '#000',
                        shadowOpacity: 0.25,
                        shadowRadius: 10,
                        shadowOffset: { width: 0, height: 4 },
                      }}
                    >
                      <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled">
                        {[
                          'Days',
                          'Hours',
                          'Monthly',
                          'Fixed Contract / Lumpsum',
                          'Acre / Kila',
                          'Bags / Packets',
                          'Quintal / Kg',
                          'Trips',
                        ].map((u) => (
                          <TouchableOpacity
                            key={u}
                            style={{
                              paddingHorizontal: 10,
                              paddingVertical: 9,
                              borderBottomWidth: 1,
                              borderBottomColor: '#f1f5f9',
                              backgroundColor: defaultUnit === u ? '#f0fdf4' : '#ffffff',
                            }}
                            onPress={() => {
                              setDefaultUnit(u);
                              setIsUnitDropdownOpen(false);
                            }}
                          >
                            <Text style={{ fontSize: 11.5, fontFamily: defaultUnit === u ? FONT.bold : FONT.regular, color: defaultUnit === u ? '#16a34a' : '#334155' }}>
                              {u}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </ScrollView>
                    </View>
                  )}
                </View>
              </View>
            </ScrollView>

            {formError ? <Text style={styles.errorText}>{formError}</Text> : null}

            <View style={styles.modalActionRow}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setIsAddModalOpen(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.saveBtn}
                onPress={handleAddFamilyMember}
                disabled={createWorker.isPending || isUploadingPhoto}
              >
                {createWorker.isPending || isUploadingPhoto ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <Text style={styles.saveBtnText}>Save Family Member</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 6. EDIT FAMILY MEMBER / WORKER PROFILE MODAL */}
      <Modal visible={isEditModalOpen} transparent animationType="slide" onRequestClose={() => setIsEditModalOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Member Profile / Photo</Text>
              <TouchableOpacity onPress={() => setIsEditModalOpen(false)}>
                <Ionicons name="close" size={22} color="#64748b" />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={{ maxHeight: 420 }}
              contentContainerStyle={{ paddingBottom: isEditUnitDropdownOpen ? 180 : 16 }}
              nestedScrollEnabled
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {/* TOP ROW: MEMBER NAME LABEL + (AVATAR PICKER + TEXTINPUT ALIGNED SIDE-BY-SIDE) */}
              <View style={{ marginBottom: 6 }}>
                <Text style={styles.label}>Member Name *</Text>
                {(() => {
                  const isPhotoLocked = Boolean(editingWorker?.hasKingId) && editingWorker?.userId !== user?.id;
                  return (
                    <>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        <TouchableOpacity
                          style={styles.compactFormAvatarWrap}
                          activeOpacity={isPhotoLocked ? 1 : 0.85}
                          onPress={() => {
                            if (isPhotoLocked) {
                              Alert.alert('Profile Photo Locked', 'This user has an active King ID. Only they can update their profile photo.');
                              return;
                            }
                            void pickPhotoForEditForm();
                          }}
                        >
                          <Avatar uri={editPhotoUrl} size={44} />
                          <View style={[styles.compactCameraOverlay, isPhotoLocked && { backgroundColor: '#64748b' }]}>
                            <Ionicons name={isPhotoLocked ? 'lock-closed' : 'camera'} size={10} color="#ffffff" />
                          </View>
                        </TouchableOpacity>

                        <TextInput
                          style={[styles.input, { flex: 1, marginTop: 0 }]}
                          placeholder="e.g. Suman Devi / Jeet Singh"
                          placeholderTextColor="#94a3b8"
                          value={editName}
                          onChangeText={setEditName}
                        />
                      </View>
                      {isPhotoLocked ? (
                        <Text style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>
                          Profile photo is managed by the user (King ID active).
                        </Text>
                      ) : null}
                    </>
                  );
                })()}
              </View>

              <Text style={styles.label}>Family Relation</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 8 }}>
                {RELATION_OPTIONS.map((r) => {
                  const isSelected = editRelation === r.key;
                  return (
                    <TouchableOpacity
                      key={r.key}
                      style={[styles.relationChip, isSelected && styles.relationChipActive]}
                      onPress={() => setEditRelation(r.key)}
                    >
                      <Text style={[styles.relationChipText, isSelected && styles.relationChipTextActive]}>
                        {r.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <View style={{ flexDirection: 'row', gap: 8, zIndex: 9999, elevation: 20, marginTop: 4 }}>
                {/* 1. Mobile Number */}
                <View style={{ flex: 1.2 }}>
                  <Text style={styles.label} numberOfLines={1}>Mobile (Optional)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="10-digit mobile"
                    placeholderTextColor="#94a3b8"
                    keyboardType="phone-pad"
                    value={editMobile}
                    onChangeText={setEditMobile}
                  />
                </View>

                {/* 2. Rate */}
                <View style={{ flex: 0.9 }}>
                  <Text style={styles.label} numberOfLines={1}>Daily Rate (₹)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. 500"
                    placeholderTextColor="#94a3b8"
                    keyboardType="numeric"
                    value={editDefaultRate}
                    onChangeText={setEditDefaultRate}
                  />
                </View>

                {/* 3. Working Unit */}
                <View style={{ flex: 1.1, position: 'relative', zIndex: 9999, elevation: 20 }}>
                  <Text style={styles.label} numberOfLines={1}>Working Unit *</Text>
                  <TouchableOpacity
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      borderWidth: 1,
                      borderColor: isEditUnitDropdownOpen ? '#16a34a' : '#cbd5e1',
                      borderRadius: RADIUS.md,
                      paddingHorizontal: 6,
                      height: 40,
                      backgroundColor: '#f8fafc',
                    }}
                    activeOpacity={0.8}
                    onPress={() => setIsEditUnitDropdownOpen((prev) => !prev)}
                  >
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#0f172a' }} numberOfLines={1}>
                      {editDefaultUnit}
                    </Text>
                    <Ionicons name={isEditUnitDropdownOpen ? 'chevron-up' : 'chevron-down'} size={12} color="#64748b" />
                  </TouchableOpacity>

                  {/* Dropdown Options */}
                  {isEditUnitDropdownOpen && (
                    <View
                      style={{
                        position: 'absolute',
                        top: 64,
                        left: 0,
                        right: 0,
                        zIndex: 10000,
                        backgroundColor: '#ffffff',
                        borderRadius: RADIUS.md,
                        borderWidth: 1.5,
                        borderColor: '#16a34a',
                        maxHeight: 180,
                        elevation: 25,
                        shadowColor: '#000',
                        shadowOpacity: 0.25,
                        shadowRadius: 10,
                        shadowOffset: { width: 0, height: 4 },
                      }}
                    >
                      <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled">
                        {[
                          'Days',
                          'Hours',
                          'Monthly',
                          'Fixed Contract / Lumpsum',
                          'Acre / Kila',
                          'Bags / Packets',
                          'Quintal / Kg',
                          'Trips',
                        ].map((u) => (
                          <TouchableOpacity
                            key={u}
                            style={{
                              paddingHorizontal: 10,
                              paddingVertical: 9,
                              borderBottomWidth: 1,
                              borderBottomColor: '#f1f5f9',
                              backgroundColor: editDefaultUnit === u ? '#f0fdf4' : '#ffffff',
                            }}
                            onPress={() => {
                              setEditDefaultUnit(u);
                              setIsEditUnitDropdownOpen(false);
                            }}
                          >
                            <Text style={{ fontSize: 11.5, fontFamily: editDefaultUnit === u ? FONT.bold : FONT.regular, color: editDefaultUnit === u ? '#16a34a' : '#334155' }}>
                              {u}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </ScrollView>
                    </View>
                  )}
                </View>
              </View>
            </ScrollView>

            {editFormError ? <Text style={styles.errorText}>{editFormError}</Text> : null}

            <View style={styles.modalActionRow}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setIsEditModalOpen(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.saveBtn}
                onPress={handleSaveEditProfile}
                disabled={updateWorker.isPending || isUploadingPhoto}
              >
                {updateWorker.isPending || isUploadingPhoto ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <Text style={styles.saveBtnText}>Save Profile Changes</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const getStyles = (colors: any, isDark: boolean) => StyleSheet.create({
  addFamilyMemberBarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: isDark ? 'rgba(22, 163, 74, 0.15)' : '#f0fdf4',
    borderWidth: 1.5,
    borderColor: isDark ? 'rgba(22, 163, 74, 0.35)' : '#bbf7d0',
    borderRadius: RADIUS.md,
    paddingVertical: 9,
    paddingHorizontal: 12,
    marginTop: 10,
    marginBottom: 4,
  },
  addFamilyMemberBarBtnText: {
    fontSize: 12.5,
    fontFamily: FONT.bold,
    color: isDark ? '#4ade80' : '#15803d',
  },
  container: {
    marginVertical: SPACING.sm,
  },
  farmerSwitcherBox: {
    backgroundColor: isDark ? 'rgba(22, 163, 74, 0.1)' : '#f0fdf4',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: isDark ? 'rgba(22, 163, 74, 0.3)' : '#bbf7d0',
    padding: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  farmerCardContainer: {
    backgroundColor: isDark ? 'rgba(22, 163, 74, 0.1)' : '#f0fdf4',
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: isDark ? 'rgba(22, 163, 74, 0.3)' : '#bbf7d0',
    padding: SPACING.sm,
    marginBottom: 10,
    elevation: 2,
    shadowColor: '#16a34a',
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  workerCardContainer: {
    backgroundColor: isDark ? colors.cardBg : '#f8fafc',
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: isDark ? colors.cardBorder : '#cbd5e1',
    padding: SPACING.sm,
    marginBottom: SPACING.sm,
    elevation: 2,
    shadowColor: '#0f172a',
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  farmerSectionWrapper: {
    backgroundColor: isDark ? 'rgba(22, 163, 74, 0.1)' : '#f0fdf4',
    borderWidth: 1.5,
    borderColor: isDark ? 'rgba(22, 163, 74, 0.3)' : '#bbf7d0',
    borderRadius: RADIUS.md,
    padding: 6,
    paddingHorizontal: 8,
  },
  workerSectionWrapper: {
    backgroundColor: isDark ? '#0b1329' : '#f8fafc',
    borderWidth: 1.5,
    borderColor: isDark ? colors.cardBorder : '#cbd5e1',
    borderRadius: RADIUS.md,
    padding: 6,
    paddingHorizontal: 8,
  },
  sectionHeaderLabel: {
    marginBottom: 4,
    paddingHorizontal: 2,
  },
  farmerSectionLabelText: {
    fontSize: 9.5,
    fontFamily: FONT.extraBold,
    color: '#15803d',
    textTransform: 'uppercase',
  },
  workerSectionLabelText: {
    fontSize: 9.5,
    fontFamily: FONT.extraBold,
    color: isDark ? colors.textMuted : '#475569',
    textTransform: 'uppercase',
  },
  farmerChipCard: {
    alignItems: 'center',
    width: 68,
    backgroundColor: isDark ? colors.cardBg : '#ffffff',
    borderRadius: RADIUS.md,
    paddingVertical: 5,
    paddingHorizontal: 3,
    borderWidth: 1,
    borderColor: isDark ? colors.cardBorder : '#bbf7d0',
  },
  farmerChipCardActive: {
    borderColor: '#16a34a',
    backgroundColor: isDark ? 'rgba(22, 163, 74, 0.2)' : '#dcfce7',
  },
  workerChipCard: {
    alignItems: 'center',
    width: 68,
    backgroundColor: isDark ? colors.cardBg : '#ffffff',
    borderRadius: RADIUS.md,
    paddingVertical: 5,
    paddingHorizontal: 3,
    borderWidth: 1,
    borderColor: isDark ? colors.cardBorder : '#e2e8f0',
  },
  workerChipCardActive: {
    borderColor: '#16a34a',
    backgroundColor: isDark ? 'rgba(22, 163, 74, 0.2)' : '#f0fdf4',
  },
  avatarRowDivider: {
    width: 1.5,
    height: 48,
    backgroundColor: isDark ? colors.cardBorder : '#cbd5e1',
    alignSelf: 'center',
    marginHorizontal: 4,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  farmerCardTitle: {
    fontSize: 13,
    fontFamily: FONT.bold,
    color: '#166534',
  },
  farmerRoleBadge: {
    backgroundColor: isDark ? 'rgba(22, 163, 74, 0.2)' : '#dcfce7',
    borderWidth: 1,
    borderColor: isDark ? 'rgba(22, 163, 74, 0.4)' : '#86efac',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  farmerRoleBadgeText: {
    fontSize: 10,
    fontFamily: FONT.bold,
    color: '#15803d',
  },
  workerCardTitle: {
    fontSize: 13,
    fontFamily: FONT.bold,
    color: isDark ? colors.text : '#0f172a',
  },
  countBadge: {
    backgroundColor: isDark ? '#1e293b' : '#e2e8f0',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.xs,
  },
  countBadgeText: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
    color: isDark ? colors.textMuted : '#475569',
  },
  workerRoleTag: {
    fontSize: 10,
    fontFamily: FONT.bold,
    color: isDark ? colors.textMuted : '#64748b',
    backgroundColor: isDark ? colors.cardBg : '#ffffff',
    borderWidth: 1,
    borderColor: isDark ? colors.cardBorder : '#cbd5e1',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  farmerRingActive: {
    borderColor: '#16a34a',
    backgroundColor: isDark ? 'rgba(22, 163, 74, 0.2)' : '#f0fdf4',
  },
  farmerActiveBadge: {
    position: 'absolute',
    top: 0,
    right: 0,
    backgroundColor: '#16a34a',
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#ffffff',
  },
  farmerNameActive: {
    fontFamily: FONT.bold,
    color: '#16a34a',
  },
  farmerSubText: {
    fontSize: 9.5,
    fontFamily: FONT.medium,
    color: isDark ? colors.textMuted : '#64748b',
    textAlign: 'center',
  },
  addMemberBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
    backgroundColor: isDark ? 'rgba(22, 163, 74, 0.2)' : '#f0fdf4',
    borderWidth: 1,
    borderColor: isDark ? 'rgba(22, 163, 74, 0.4)' : '#bbf7d0',
  },
  addMemberBtnText: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
    color: isDark ? '#4ade80' : '#15803d',
  },
  avatarScrollContainer: {
    gap: 12,
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  avatarCard: {
    alignItems: 'center',
    width: 74,
  },
  avatarCardActive: {
    opacity: 1,
  },
  avatarRing: {
    position: 'relative',
    padding: 3,
    borderRadius: 35,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  avatarRingActive: {
    borderColor: '#16a34a',
    backgroundColor: isDark ? 'rgba(22, 163, 74, 0.2)' : '#f0fdf4',
  },
  activeBadge: {
    position: 'absolute',
    top: 0,
    right: 0,
    backgroundColor: '#16a34a',
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#ffffff',
  },
  cameraBadgeBtn: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    backgroundColor: '#0f172a',
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#ffffff',
  },
  avatarName: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: isDark ? colors.textMuted : '#475569',
    marginTop: 4,
    textAlign: 'center',
  },
  avatarNameActive: {
    fontFamily: FONT.bold,
    color: '#16a34a',
  },
  avatarRelation: {
    fontSize: 9.5,
    fontFamily: FONT.regular,
    color: isDark ? colors.textMuted : '#94a3b8',
    textAlign: 'center',
  },
  quickAddCard: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 70,
  },
  quickAddCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 1.5,
    borderColor: '#16a34a',
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: isDark ? 'rgba(22, 163, 74, 0.15)' : '#f0fdf4',
  },
  quickAddText: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
    color: '#16a34a',
    marginTop: 4,
  },
  activeProfileCard: {
    backgroundColor: isDark ? colors.cardBg : '#ffffff',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: isDark ? colors.cardBorder : '#e2e8f0',
    padding: SPACING.md,
    marginTop: SPACING.sm,
  },
  activeProfileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: SPACING.sm,
  },
  activePhotoWrap: {
    position: 'relative',
  },
  activeCameraOverlay: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    backgroundColor: '#16a34a',
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#ffffff',
  },
  farmerPhotoWrap: {
    position: 'relative',
    borderWidth: 1.5,
    borderColor: '#bbf7d0',
    borderRadius: 20,
    padding: 1,
    backgroundColor: isDark ? 'rgba(22, 163, 74, 0.2)' : '#f0fdf4',
  },
  farmerBadgeIcon: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    backgroundColor: '#ffffff',
    width: 14,
    height: 14,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#16a34a',
  },
  farmerAvatarTagText: {
    fontSize: 9.5,
    fontFamily: FONT.bold,
    color: '#15803d',
    marginTop: 2,
    maxWidth: 45,
    textAlign: 'center',
  },
  activeName: {
    fontSize: 15,
    fontFamily: FONT.bold,
    color: isDark ? colors.text : '#0f172a',
  },
  relationBadge: {
    backgroundColor: isDark ? 'rgba(22, 163, 74, 0.2)' : '#f0fdf4',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.xs,
    borderWidth: 1,
    borderColor: isDark ? 'rgba(22, 163, 74, 0.4)' : '#bbf7d0',
  },
  relationBadgeText: {
    fontSize: 10,
    fontFamily: FONT.bold,
    color: '#15803d',
  },
  activeSubtitle: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: isDark ? colors.textMuted : '#64748b',
    marginTop: 2,
  },
  updatePhotoCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
    backgroundColor: isDark ? 'rgba(22, 163, 74, 0.2)' : '#f0fdf4',
    borderWidth: 1,
    borderColor: isDark ? 'rgba(22, 163, 74, 0.4)' : '#bbf7d0',
  },
  updatePhotoCtaText: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#16a34a',
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: isDark ? '#0b1329' : '#f8fafc',
    borderRadius: RADIUS.sm,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: isDark ? colors.cardBorder : '#f1f5f9',
  },
  statBox: {
    flex: 1,
    alignItems: 'center',
  },
  statLabel: {
    fontSize: 10,
    fontFamily: FONT.medium,
    color: isDark ? colors.textMuted : '#64748b',
    textTransform: 'uppercase',
  },
  statVal: {
    fontSize: 13,
    fontFamily: FONT.bold,
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    height: 20,
    backgroundColor: isDark ? colors.cardBorder : '#cbd5e1',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.md,
  },
  modalCard: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: isDark ? colors.cardBg : '#ffffff',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: isDark ? 1 : 0,
    borderColor: isDark ? colors.cardBorder : 'transparent',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  modalTitle: {
    fontSize: 16,
    fontFamily: FONT.bold,
    color: isDark ? colors.text : '#0f172a',
  },
  formAvatarWrap: {
    position: 'relative',
  },
  formCameraOverlay: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: '#16a34a',
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#ffffff',
  },
  compactFormAvatarWrap: {
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  compactCameraOverlay: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    backgroundColor: '#16a34a',
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#ffffff',
  },
  uploadPhotoLink: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#16a34a',
  },
  label: {
    fontSize: 12,
    fontFamily: FONT.medium,
    color: isDark ? colors.textMuted : '#475569',
    marginBottom: 4,
    marginTop: 8,
  },
  input: {
    height: 40,
    borderWidth: 1,
    borderColor: isDark ? colors.cardBorder : '#cbd5e1',
    borderRadius: RADIUS.md,
    paddingHorizontal: 10,
    fontSize: 13,
    fontFamily: FONT.regular,
    backgroundColor: isDark ? '#0b1329' : '#f8fafc',
    color: isDark ? colors.text : '#0f172a',
  },
  relationChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: isDark ? colors.cardBorder : '#cbd5e1',
    backgroundColor: isDark ? '#0b1329' : '#f8fafc',
  },
  relationChipActive: {
    backgroundColor: '#16a34a',
    borderColor: '#16a34a',
  },
  relationChipText: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: isDark ? colors.textMuted : '#475569',
  },
  relationChipTextActive: {
    color: '#ffffff',
    fontFamily: FONT.bold,
  },
  errorText: {
    fontSize: 12,
    color: '#dc2626',
    marginTop: 8,
  },
  modalActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: SPACING.md,
  },
  cancelBtn: {
    flex: 1,
    height: 40,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: isDark ? colors.cardBorder : '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 13,
    fontFamily: FONT.medium,
    color: isDark ? colors.textMuted : '#64748b',
  },
  saveBtn: {
    flex: 1.5,
    height: 40,
    borderRadius: RADIUS.md,
    backgroundColor: '#16a34a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: {
    fontSize: 13,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
});
