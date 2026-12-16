import React from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FONT, RADIUS } from '@/constants/theme';
import { Garden, GardenType, Plant, PlantCareType } from '@/src/api/gardens.api';
import { PLANT_LIFESPAN_PRESETS } from '@/src/utils/plantLifespan';

export interface PastPlantingEntry {
  id: string;
  name: string;
  category: string;
  endedDate: string;
  note: string;
}

const GARDEN_TYPES: { value: GardenType; label: string }[] = [
  { value: 'BALCONY', label: 'Balcony' },
  { value: 'TERRACE', label: 'Terrace' },
  { value: 'INDOOR', label: 'Indoor' },
  { value: 'BACKYARD', label: 'Backyard' },
  { value: 'OUTDOOR', label: 'Outdoor' },
];

const POT_TYPES = ['Ceramic', 'Clay / Terracotta', 'Grow Bag', 'Plastic', 'Ground'];

const CARE_TYPES: { value: PlantCareType; label: string }[] = [
  { value: 'WATERING', label: 'Watering' },
  { value: 'FERTILIZER', label: 'Fertilizer' },
  { value: 'PRUNING', label: 'Pruning' },
  { value: 'REPOTTING', label: 'Repotting' },
  { value: 'PEST_INSPECTION', label: 'Pest Check' },
  { value: 'MISTING', label: 'Misting' },
];

const FINISH_REASONS = [
  'Harvested',
  'Sold / Gifted',
  'Dried Up',
  'Disease / Pests',
  'Weather Damage',
  'Replaced',
  'Other',
];

interface ModalThemeProps {
  isDark: boolean;
  titleColor: string;
  mutedColor: string;
}

/* 1. Unified Add Plant Modal */
export const AddPlantModal: React.FC<
  ModalThemeProps & {
    visible: boolean;
    onClose: () => void;
    gardens: Garden[];
    plantName: string;
    setPlantName: (v: string) => void;
    plantVariety: string;
    setPlantVariety: (v: string) => void;
    targetGardenId: string;
    setTargetGardenId: (v: string) => void;
    potSize: string;
    setPotSize: (v: string) => void;
    selectedPotType: string;
    setSelectedPotType: (v: string) => void;
    lifespanDays: string;
    setLifespanDays: (v: string) => void;
    isScanning: boolean;
    onAiScan: (source: 'camera' | 'gallery') => void;
    isSubmitting: boolean;
    onSubmit: () => void;
  }
> = (p) => {
  const sheetBg = p.isDark ? '#0f172a' : '#ffffff';
  const border = p.isDark ? 'rgba(255,255,255,0.12)' : '#e2e8f0';
  const inputBg = p.isDark ? '#1e293b' : '#f8fafc';

  return (
    <Modal visible={p.visible} animationType="slide" transparent onRequestClose={p.onClose}>
      <View style={styles.overlay}>
        <View style={[styles.sheet, { backgroundColor: sheetBg, borderColor: border }]}>
          <View style={styles.header}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.title, { color: p.titleColor }]}>Add Plant</Text>
              <Text style={[styles.sub, { color: p.mutedColor }]}>Add a new plant, tree, or pot</Text>
            </View>
            <TouchableOpacity onPress={p.onClose} style={styles.closeBtn}>
              <Ionicons name="close-circle" size={26} color={p.mutedColor} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            {/* AI Photo Scan Card */}
            <View
              style={[
                styles.aiBox,
                {
                  backgroundColor: p.isDark ? 'rgba(34,197,94,0.12)' : '#f0fdf4',
                  borderColor: p.isDark ? 'rgba(34,197,94,0.32)' : '#bbf7d0',
                },
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="sparkles" size={16} color="#16a34a" />
                <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: p.titleColor, flex: 1 }}>
                  AI Photo Scan
                </Text>
                {p.isScanning ? <ActivityIndicator size="small" color="#16a34a" /> : null}
              </View>
              <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: p.mutedColor }}>
                Scan a leaf or plant to fill name automatically.
              </Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TouchableOpacity
                  disabled={p.isScanning}
                  onPress={() => p.onAiScan('camera')}
                  style={styles.aiPrimaryBtn}
                >
                  <Ionicons name="camera" size={16} color="#ffffff" />
                  <Text style={styles.aiPrimaryText}>{p.isScanning ? 'Scanning...' : 'Camera'}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  disabled={p.isScanning}
                  onPress={() => p.onAiScan('gallery')}
                  style={[styles.aiSecondaryBtn, { backgroundColor: p.isDark ? '#1e293b' : '#ffffff' }]}
                >
                  <Ionicons name="images" size={16} color="#16a34a" />
                  <Text style={styles.aiSecondaryText}>Gallery</Text>
                </TouchableOpacity>
              </View>
            </View>

            <Text style={[styles.label, { color: p.titleColor }]}>Plant Name *</Text>
            <TextInput
              style={[styles.input, { color: p.titleColor, backgroundColor: inputBg, borderColor: border }]}
              placeholder="e.g. Red Rose, Tulsi, Mango"
              placeholderTextColor={p.mutedColor}
              value={p.plantName}
              onChangeText={p.setPlantName}
            />

            <Text style={[styles.label, { color: p.titleColor }]}>Variety / Species (Optional)</Text>
            <TextInput
              style={[styles.input, { color: p.titleColor, backgroundColor: inputBg, borderColor: border }]}
              placeholder="e.g. Hybrid, Dracaena"
              placeholderTextColor={p.mutedColor}
              value={p.plantVariety}
              onChangeText={p.setPlantVariety}
            />

            <Text style={[styles.label, { color: p.titleColor }]}>Location</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              <TouchableOpacity
                onPress={() => p.setTargetGardenId('')}
                style={[styles.pill, { borderColor: border, backgroundColor: inputBg }, p.targetGardenId === '' && styles.pillActive]}
              >
                <Text style={[styles.pillText, { color: p.titleColor }, p.targetGardenId === '' && styles.pillTextActive]}>
                  Standalone Pot
                </Text>
              </TouchableOpacity>
              {p.gardens.map((g) => {
                const active = p.targetGardenId === g.id;
                return (
                  <TouchableOpacity
                    key={g.id}
                    onPress={() => p.setTargetGardenId(g.id)}
                    style={[styles.pill, { borderColor: border, backgroundColor: inputBg }, active && styles.pillActive]}
                  >
                    <Text style={[styles.pillText, { color: p.titleColor }, active && styles.pillTextActive]}>
                      {g.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.label, { color: p.titleColor }]}>Pot Size (in)</Text>
                <TextInput
                  style={[styles.input, { color: p.titleColor, backgroundColor: inputBg, borderColor: border }]}
                  placeholder="10"
                  keyboardType="numeric"
                  placeholderTextColor={p.mutedColor}
                  value={p.potSize}
                  onChangeText={p.setPotSize}
                />
              </View>
              <View style={{ flex: 2 }}>
                <Text style={[styles.label, { color: p.titleColor }]}>Pot Type</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  {POT_TYPES.map((pt) => {
                    const active = p.selectedPotType === pt;
                    return (
                      <TouchableOpacity
                        key={pt}
                        onPress={() => p.setSelectedPotType(pt)}
                        style={[styles.pill, { borderColor: border, backgroundColor: inputBg }, active && styles.pillActive]}
                      >
                        <Text style={[styles.pillText, { color: p.titleColor }, active && styles.pillTextActive]}>
                          {pt}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            </View>

            <Text style={[styles.label, { color: p.titleColor }]}>Expected Life (Days, Optional)</Text>
            <View style={styles.wrapRow}>
              {PLANT_LIFESPAN_PRESETS.map((preset) => {
                const active = p.lifespanDays === preset.days;
                return (
                  <TouchableOpacity
                    key={preset.days}
                    onPress={() => p.setLifespanDays(active ? '' : preset.days)}
                    style={[styles.pill, { borderColor: border, backgroundColor: inputBg }, active && styles.pillActive]}
                  >
                    <Text style={[styles.pillText, { color: p.titleColor }, active && styles.pillTextActive]}>
                      {preset.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TextInput
              style={[styles.input, { color: p.titleColor, backgroundColor: inputBg, borderColor: border }]}
              placeholder="Or enter days (e.g. 120)"
              keyboardType="numeric"
              placeholderTextColor={p.mutedColor}
              value={p.lifespanDays}
              onChangeText={p.setLifespanDays}
            />

            <TouchableOpacity
              disabled={p.isSubmitting}
              onPress={p.onSubmit}
              style={[styles.submitBtn, p.isSubmitting && { opacity: 0.7 }]}
            >
              {p.isSubmitting ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text style={styles.submitBtnText}>Save Plant</Text>
              )}
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

/* 2. Add Garden Space Modal */
export const AddSpaceModal: React.FC<
  ModalThemeProps & {
    visible: boolean;
    onClose: () => void;
    name: string;
    setName: (v: string) => void;
    gardenType: GardenType;
    setGardenType: (v: GardenType) => void;
    location: string;
    setLocation: (v: string) => void;
    isSubmitting: boolean;
    onSubmit: () => void;
  }
> = (p) => {
  const sheetBg = p.isDark ? '#0f172a' : '#ffffff';
  const border = p.isDark ? 'rgba(255,255,255,0.12)' : '#e2e8f0';
  const inputBg = p.isDark ? '#1e293b' : '#f8fafc';

  return (
    <Modal visible={p.visible} animationType="slide" transparent onRequestClose={p.onClose}>
      <View style={styles.overlay}>
        <View style={[styles.sheet, { backgroundColor: sheetBg, borderColor: border }]}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: p.titleColor }]}>Add Space</Text>
              <Text style={[styles.sub, { color: p.mutedColor }]}>Balcony, Terrace, or Backyard</Text>
            </View>
            <TouchableOpacity onPress={p.onClose} style={styles.closeBtn}>
              <Ionicons name="close-circle" size={26} color={p.mutedColor} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            <Text style={[styles.label, { color: p.titleColor }]}>Space Name *</Text>
            <TextInput
              style={[styles.input, { color: p.titleColor, backgroundColor: inputBg, borderColor: border }]}
              placeholder="e.g. Balcony Garden"
              placeholderTextColor={p.mutedColor}
              value={p.name}
              onChangeText={p.setName}
            />

            <Text style={[styles.label, { color: p.titleColor }]}>Space Type</Text>
            <View style={styles.wrapRow}>
              {GARDEN_TYPES.map((gt) => {
                const active = p.gardenType === gt.value;
                return (
                  <TouchableOpacity
                    key={gt.value}
                    onPress={() => p.setGardenType(gt.value)}
                    style={[styles.pill, { borderColor: border, backgroundColor: inputBg }, active && styles.pillActive]}
                  >
                    <Text style={[styles.pillText, { color: p.titleColor }, active && styles.pillTextActive]}>
                      {gt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.label, { color: p.titleColor }]}>Location Note (Optional)</Text>
            <TextInput
              style={[styles.input, { color: p.titleColor, backgroundColor: inputBg, borderColor: border }]}
              placeholder="e.g. East Facing Window"
              placeholderTextColor={p.mutedColor}
              value={p.location}
              onChangeText={p.setLocation}
            />

            <TouchableOpacity
              disabled={p.isSubmitting}
              onPress={p.onSubmit}
              style={[styles.submitBtn, p.isSubmitting && { opacity: 0.7 }]}
            >
              {p.isSubmitting ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.submitBtnText}>Save Space</Text>}
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

/* 3. Add Care Task Modal */
export const AddCareTaskModal: React.FC<
  ModalThemeProps & {
    visible: boolean;
    onClose: () => void;
    plants: Plant[];
    plantId: string;
    setPlantId: (v: string) => void;
    careType: PlantCareType;
    setCareType: (v: PlantCareType) => void;
    title: string;
    setTitle: (v: string) => void;
    intervalDays: string;
    setIntervalDays: (v: string) => void;
    isSubmitting: boolean;
    onSubmit: () => void;
  }
> = (p) => {
  const sheetBg = p.isDark ? '#0f172a' : '#ffffff';
  const border = p.isDark ? 'rgba(255,255,255,0.12)' : '#e2e8f0';
  const inputBg = p.isDark ? '#1e293b' : '#f8fafc';

  return (
    <Modal visible={p.visible} animationType="slide" transparent onRequestClose={p.onClose}>
      <View style={styles.overlay}>
        <View style={[styles.sheet, { backgroundColor: sheetBg, borderColor: border }]}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: p.titleColor }]}>New Care Task</Text>
              <Text style={[styles.sub, { color: p.mutedColor }]}>Set a repeat reminder</Text>
            </View>
            <TouchableOpacity onPress={p.onClose} style={styles.closeBtn}>
              <Ionicons name="close-circle" size={26} color={p.mutedColor} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            <Text style={[styles.label, { color: p.titleColor }]}>Select Plant *</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {p.plants.map((pl) => {
                const active = p.plantId === pl.id;
                return (
                  <TouchableOpacity
                    key={pl.id}
                    onPress={() => p.setPlantId(pl.id)}
                    style={[styles.pill, { borderColor: border, backgroundColor: inputBg }, active && styles.pillActive]}
                  >
                    <Text style={[styles.pillText, { color: p.titleColor }, active && styles.pillTextActive]}>
                      {pl.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <Text style={[styles.label, { color: p.titleColor }]}>Care Type</Text>
            <View style={styles.wrapRow}>
              {CARE_TYPES.map((ct) => {
                const active = p.careType === ct.value;
                return (
                  <TouchableOpacity
                    key={ct.value}
                    onPress={() => p.setCareType(ct.value)}
                    style={[styles.pill, { borderColor: border, backgroundColor: inputBg }, active && styles.pillActive]}
                  >
                    <Text style={[styles.pillText, { color: p.titleColor }, active && styles.pillTextActive]}>
                      {ct.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.label, { color: p.titleColor }]}>Task Title</Text>
            <TextInput
              style={[styles.input, { color: p.titleColor, backgroundColor: inputBg, borderColor: border }]}
              placeholder="e.g. Water soil base"
              placeholderTextColor={p.mutedColor}
              value={p.title}
              onChangeText={p.setTitle}
            />

            <Text style={[styles.label, { color: p.titleColor }]}>Repeat Every (Days)</Text>
            <TextInput
              style={[styles.input, { color: p.titleColor, backgroundColor: inputBg, borderColor: border }]}
              placeholder="3"
              keyboardType="numeric"
              placeholderTextColor={p.mutedColor}
              value={p.intervalDays}
              onChangeText={p.setIntervalDays}
            />

            <TouchableOpacity
              disabled={p.isSubmitting}
              onPress={p.onSubmit}
              style={[styles.submitBtn, p.isSubmitting && { opacity: 0.7 }]}
            >
              {p.isSubmitting ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.submitBtnText}>Save Task</Text>}
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

/* 4. Plant Detail Modal */
export const PlantDetailModal: React.FC<
  ModalThemeProps & {
    plant: Plant | null;
    onClose: () => void;
    onAddTask: (plant: Plant) => void;
    onFinishPlant: (plant: Plant) => void;
    onSaveEdit: (
      plant: Plant,
      updates: { name: string; species?: string; potSizeInches?: number; potType?: string; healthNotes?: string },
    ) => Promise<void>;
    onDeletePlant: (plant: Plant) => void;
    onUploadPhoto: (plant: Plant, source: 'camera' | 'gallery') => void;
    isUploadingPhoto?: boolean;
  }
> = (p) => {
  const sheetBg = p.isDark ? '#0f172a' : '#ffffff';
  const border = p.isDark ? 'rgba(255,255,255,0.12)' : '#e2e8f0';
  const boxBg = p.isDark ? '#1e293b' : '#f8fafc';
  const [isEditing, setIsEditing] = React.useState(false);
  const [editName, setEditName] = React.useState('');
  const [editSpecies, setEditSpecies] = React.useState('');
  const [editPotSize, setEditPotSize] = React.useState('');
  const [editPotType, setEditPotType] = React.useState('');
  const [editNotes, setEditNotes] = React.useState('');
  const [savingEdit, setSavingEdit] = React.useState(false);

  React.useEffect(() => {
    if (p.plant) {
      setIsEditing(false);
      setEditName(p.plant.customName || p.plant.name || '');
      setEditSpecies(p.plant.species || '');
      setEditPotSize(p.plant.potSizeInches ? String(p.plant.potSizeInches) : '');
      setEditPotType(p.plant.potType || '');
      setEditNotes(p.plant.healthNotes || '');
    }
  }, [p.plant]);

  const ageDays = p.plant
    ? Math.max(0, Math.floor((Date.now() - Date.parse(p.plant.plantedDate || p.plant.createdAt)) / 86400000))
    : 0;
  const canDelete = ageDays <= 5;

  return (
    <Modal visible={Boolean(p.plant)} animationType="fade" transparent onRequestClose={p.onClose}>
      <View style={styles.overlay}>
        <View style={[styles.sheet, { backgroundColor: sheetBg, borderColor: border, maxHeight: '88%' }]}>
          {p.plant ? (
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              <View style={styles.header}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.title, { color: p.titleColor }]} numberOfLines={1}>
                    {p.plant.name}
                  </Text>
                  <Text style={[styles.sub, { color: p.mutedColor }]} numberOfLines={1}>
                    {p.plant.species || p.plant.variety || 'Home Plant'}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setIsEditing((prev) => !prev)}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 999,
                    backgroundColor: isEditing ? '#16a34a' : boxBg,
                    borderWidth: 1,
                    borderColor: isEditing ? '#16a34a' : border,
                  }}
                >
                  <Text style={{ fontSize: 11.5, fontFamily: FONT.extraBold, color: isEditing ? '#ffffff' : p.titleColor }}>
                    {isEditing ? 'Cancel' : 'Edit'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={p.onClose} style={styles.closeBtn}>
                  <Ionicons name="close-circle" size={26} color={p.mutedColor} />
                </TouchableOpacity>
              </View>

              {isEditing ? (
                <View style={{ gap: 8 }}>
                  <Text style={[styles.label, { color: p.titleColor }]}>Plant Name *</Text>
                  <TextInput
                    style={[styles.input, { color: p.titleColor, backgroundColor: boxBg, borderColor: border }]}
                    value={editName}
                    onChangeText={setEditName}
                    placeholder="Plant name"
                    placeholderTextColor={p.mutedColor}
                  />
                  <Text style={[styles.label, { color: p.titleColor }]}>Species / Variety</Text>
                  <TextInput
                    style={[styles.input, { color: p.titleColor, backgroundColor: boxBg, borderColor: border }]}
                    value={editSpecies}
                    onChangeText={setEditSpecies}
                    placeholder="e.g. Flowering, Fruit Tree"
                    placeholderTextColor={p.mutedColor}
                  />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.label, { color: p.titleColor }]}>Pot Size (in)</Text>
                      <TextInput
                        style={[styles.input, { color: p.titleColor, backgroundColor: boxBg, borderColor: border }]}
                        value={editPotSize}
                        onChangeText={setEditPotSize}
                        keyboardType="numeric"
                        placeholder="12"
                        placeholderTextColor={p.mutedColor}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.label, { color: p.titleColor }]}>Pot Type</Text>
                      <TextInput
                        style={[styles.input, { color: p.titleColor, backgroundColor: boxBg, borderColor: border }]}
                        value={editPotType}
                        onChangeText={setEditPotType}
                        placeholder="Clay Pot"
                        placeholderTextColor={p.mutedColor}
                      />
                    </View>
                  </View>
                  <Text style={[styles.label, { color: p.titleColor }]}>Notes</Text>
                  <TextInput
                    style={[styles.input, { color: p.titleColor, backgroundColor: boxBg, borderColor: border }]}
                    value={editNotes}
                    onChangeText={setEditNotes}
                    placeholder="Care notes"
                    placeholderTextColor={p.mutedColor}
                  />
                  <TouchableOpacity
                    disabled={savingEdit || !editName.trim()}
                    onPress={async () => {
                      if (!p.plant || !editName.trim()) return;
                      setSavingEdit(true);
                      try {
                        await p.onSaveEdit(p.plant, {
                          name: editName.trim(),
                          species: editSpecies.trim() || undefined,
                          potSizeInches: editPotSize ? parseFloat(editPotSize) : undefined,
                          potType: editPotType.trim() || undefined,
                          healthNotes: editNotes.trim() || undefined,
                        });
                        setIsEditing(false);
                      } finally {
                        setSavingEdit(false);
                      }
                    }}
                    style={[styles.submitBtn, (!editName.trim() || savingEdit) && { opacity: 0.55 }]}
                  >
                    <Text style={styles.submitBtnText}>{savingEdit ? 'Saving...' : 'Save Changes'}</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <>
                  <View style={[styles.detailBox, { backgroundColor: boxBg, borderColor: border }]}>
                    <Text style={{ fontSize: 12.5, fontFamily: FONT.medium, color: p.mutedColor }}>
                      Location: <Text style={{ fontFamily: FONT.bold, color: p.titleColor }}>{p.plant.garden?.name || p.plant.locationType || 'Standalone Pot'}</Text>
                    </Text>
                    <Text style={{ fontSize: 12.5, fontFamily: FONT.medium, color: p.mutedColor }}>
                      Pot: <Text style={{ fontFamily: FONT.bold, color: p.titleColor }}>{p.plant.potSizeInches ? `${p.plant.potSizeInches}" ` : ''}{p.plant.potType || 'Standard'}</Text>
                    </Text>
                    <Text style={{ fontSize: 12.5, fontFamily: FONT.medium, color: p.mutedColor }}>
                      Age: <Text style={{ fontFamily: FONT.bold, color: p.titleColor }}>{ageDays} days</Text>
                    </Text>
                    <Text style={{ fontSize: 12.5, fontFamily: FONT.medium, color: p.mutedColor }}>
                      Status: <Text style={{ fontFamily: FONT.bold, color: '#16a34a' }}>{p.plant.healthStatus || 'Healthy'}</Text>
                    </Text>
                  </View>

                  {/* Upload Gallery Photo (Live Camera + Gallery) */}
                  <View style={{ gap: 6 }}>
                    <Text style={[styles.label, { color: p.titleColor }]}>Upload Gallery Photo</Text>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <TouchableOpacity
                        disabled={p.isUploadingPhoto}
                        onPress={() => p.onUploadPhoto(p.plant!, 'camera')}
                        style={{
                          flex: 1,
                          minHeight: 42,
                          borderRadius: 12,
                          borderWidth: 1,
                          borderColor: '#86efac',
                          backgroundColor: '#dcfce7',
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 6,
                          opacity: p.isUploadingPhoto ? 0.6 : 1,
                        }}
                      >
                        <Ionicons name="camera" size={16} color="#15803d" />
                        <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: '#15803d' }}>
                          {p.isUploadingPhoto ? 'Uploading...' : 'Live Camera'}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        disabled={p.isUploadingPhoto}
                        onPress={() => p.onUploadPhoto(p.plant!, 'gallery')}
                        style={{
                          flex: 1,
                          minHeight: 42,
                          borderRadius: 12,
                          borderWidth: 1,
                          borderColor: '#86efac',
                          backgroundColor: '#dcfce7',
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 6,
                          opacity: p.isUploadingPhoto ? 0.6 : 1,
                        }}
                      >
                        <Ionicons name="images" size={16} color="#15803d" />
                        <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: '#15803d' }}>Gallery</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TouchableOpacity
                      onPress={() => {
                        const target = p.plant!;
                        p.onClose();
                        p.onAddTask(target);
                      }}
                      style={[styles.submitBtn, { flex: 1 }]}
                    >
                      <Text style={styles.submitBtnText}>+ Care Task</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => {
                        const target = p.plant!;
                        p.onClose();
                        p.onFinishPlant(target);
                      }}
                      style={[styles.secondaryActionBtn, { flex: 1, backgroundColor: boxBg, borderColor: border }]}
                    >
                      <Text style={{ fontSize: 13.5, fontFamily: FONT.bold, color: p.titleColor }}>Finish</Text>
                    </TouchableOpacity>
                  </View>

                  {canDelete ? (
                    <TouchableOpacity
                      onPress={() => p.onDeletePlant(p.plant!)}
                      style={{
                        minHeight: 44,
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: p.isDark ? 'rgba(248,113,113,0.4)' : '#fecaca',
                        backgroundColor: p.isDark ? 'rgba(239,68,68,0.14)' : '#fef2f2',
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                      }}
                    >
                      <Ionicons name="trash-outline" size={16} color={p.isDark ? '#fca5a5' : '#dc2626'} />
                      <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: p.isDark ? '#fca5a5' : '#dc2626' }}>
                        Delete Planting (Within 5 Days)
                      </Text>
                    </TouchableOpacity>
                  ) : (
                    <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: p.mutedColor, textAlign: 'center' }}>
                      Plantings older than 5 days can only be finished to preserve history.
                    </Text>
                  )}
                </>
              )}
            </ScrollView>
          ) : null}
        </View>
      </View>
    </Modal>
  );
};

/* 5. Finish Plant Reason Modal */
export const FinishPlantModal: React.FC<
  ModalThemeProps & {
    plant: Plant | null;
    onClose: () => void;
    reason: string;
    setReason: (v: string) => void;
    note: string;
    setNote: (v: string) => void;
    onConfirm: () => void;
  }
> = (p) => {
  const sheetBg = p.isDark ? '#0f172a' : '#ffffff';
  const border = p.isDark ? 'rgba(255,255,255,0.12)' : '#e2e8f0';
  const inputBg = p.isDark ? '#1e293b' : '#f8fafc';

  return (
    <Modal visible={Boolean(p.plant)} animationType="fade" transparent onRequestClose={p.onClose}>
      <View style={styles.overlay}>
        <View style={[styles.sheet, { backgroundColor: sheetBg, borderColor: border }]}>
          <View style={styles.header}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.title, { color: p.titleColor }]}>Finish Plant</Text>
              <Text style={[styles.sub, { color: p.mutedColor }]} numberOfLines={1}>
                Why are you finishing "{p.plant?.name}"?
              </Text>
            </View>
            <TouchableOpacity onPress={p.onClose} style={styles.closeBtn}>
              <Ionicons name="close-circle" size={26} color={p.mutedColor} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            <Text style={[styles.label, { color: p.titleColor }]}>Select Reason *</Text>
            <View style={styles.wrapRow}>
              {FINISH_REASONS.map((r) => {
                const active = p.reason === r;
                return (
                  <TouchableOpacity
                    key={r}
                    onPress={() => p.setReason(r)}
                    style={[styles.pill, { borderColor: border, backgroundColor: inputBg }, active && styles.pillActive]}
                  >
                    <Text style={[styles.pillText, { color: p.titleColor }, active && styles.pillTextActive]}>
                      {r}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.label, { color: p.titleColor }]}>Note (Optional)</Text>
            <TextInput
              style={[styles.input, { color: p.titleColor, backgroundColor: inputBg, borderColor: border }]}
              placeholder="Add a short note..."
              placeholderTextColor={p.mutedColor}
              value={p.note}
              onChangeText={p.setNote}
            />

            <TouchableOpacity onPress={p.onConfirm} style={styles.submitBtn}>
              <Text style={styles.submitBtnText}>Confirm Finish</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

/* 6. Past Plantings History Modal */
export const PastPlantingsModal: React.FC<
  ModalThemeProps & {
    visible: boolean;
    onClose: () => void;
    items: PastPlantingEntry[];
  }
> = (p) => {
  const sheetBg = p.isDark ? '#0f172a' : '#ffffff';
  const border = p.isDark ? 'rgba(255,255,255,0.12)' : '#e2e8f0';
  const boxBg = p.isDark ? '#1e293b' : '#f8fafc';

  return (
    <Modal visible={p.visible} animationType="slide" transparent onRequestClose={p.onClose}>
      <View style={styles.overlay}>
        <View style={[styles.sheet, { backgroundColor: sheetBg, borderColor: border }]}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: p.titleColor }]}>Plant History</Text>
              <Text style={[styles.sub, { color: p.mutedColor }]}>{p.items.length} Finished</Text>
            </View>
            <TouchableOpacity onPress={p.onClose} style={styles.closeBtn}>
              <Ionicons name="close-circle" size={26} color={p.mutedColor} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            {p.items.length === 0 ? (
              <Text style={{ fontSize: 13, fontFamily: FONT.medium, color: p.mutedColor, textAlign: 'center', paddingVertical: 24 }}>
                No finished plants yet.
              </Text>
            ) : (
              p.items.map((item) => (
                <View key={item.id} style={[styles.detailBox, { backgroundColor: boxBg, borderColor: border }]}>
                  <Text style={{ fontSize: 13.5, fontFamily: FONT.extraBold, color: p.titleColor }}>
                    {item.name} • {item.endedDate}
                  </Text>
                  <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: p.mutedColor }}>
                    {item.note}
                  </Text>
                </View>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '86%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 18,
    borderWidth: 1,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  title: {
    fontSize: 17,
    fontFamily: FONT.extraBold,
  },
  sub: {
    fontSize: 12,
    fontFamily: FONT.medium,
  },
  closeBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    gap: 10,
    paddingBottom: 16,
  },
  aiBox: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 8,
  },
  aiPrimaryBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    backgroundColor: '#16a34a',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  aiPrimaryText: {
    fontSize: 12.5,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  aiSecondaryBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#16a34a',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  aiSecondaryText: {
    fontSize: 12.5,
    fontFamily: FONT.bold,
    color: '#16a34a',
  },
  label: {
    fontSize: 12.5,
    fontFamily: FONT.bold,
  },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    minHeight: 44,
    fontSize: 13.5,
    fontFamily: FONT.medium,
  },
  wrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  pill: {
    minHeight: 36,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
  },
  pillActive: {
    backgroundColor: '#16a34a',
    borderColor: '#16a34a',
  },
  pillText: {
    fontSize: 12,
    fontFamily: FONT.bold,
  },
  pillTextActive: {
    color: '#ffffff',
  },
  submitBtn: {
    minHeight: 46,
    borderRadius: RADIUS.md,
    backgroundColor: '#16a34a',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  submitBtnText: {
    fontSize: 14,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
  secondaryActionBtn: {
    minHeight: 46,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  detailBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
});
