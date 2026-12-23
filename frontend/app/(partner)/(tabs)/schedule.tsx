import React, { useState, useMemo, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  LayoutAnimation,
  UIManager,
  TouchableOpacity,
  Platform,
  Modal,
  TextInput,
  Alert,
  ActivityIndicator,
 RefreshControl } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from '@/src/utils/haptics';
import { useRouter } from 'expo-router';
import { RoleThemes } from '@/constants/Colors';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { RegisteredCropField } from '@/src/store/crops-context';
import { useAcceptedCropsForAdvisor, useUpdateCropSchedule } from '@/src/hooks/useCrops';
import { AdvisorReviewCropCycle } from '@/src/types/api';
import { ItemTemplatesSection } from '@/src/components/ItemTemplatesSection';
import { QuickAddDoseItemModal } from '@/src/components/QuickAddDoseItemModal';
import { useMySprayItemTemplates } from '@/src/hooks/useSprayItemTemplates';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { useAuth } from '@/src/store/auth-context';
import { useRole } from '@/src/store/role-context';
import { RoleHeader } from '@/components/dashboards/RoleHeader';
import { usePullToRefresh } from '@/src/hooks/usePullToRefresh';
import { showAppToast } from '@/src/components/GlobalToastHost';
import { showAlert } from '@/src/utils/crossPlatformAlert';

const CATEGORY_DISPLAY: Record<string, { name: string; color: string; bg: string }> = {
  FLOWERS: { name: 'Flowers & Floriculture', color: '#e11d48', bg: '#ffe4e6' },
  VEGETABLES: { name: 'Vegetables', color: '#047857', bg: '#ecfdf5' },
  FRUITS: { name: 'Fruits & Orchards', color: '#c2410c', bg: '#fff7ed' },
  GRAINS: { name: 'Cereals & Grains', color: '#15803d', bg: '#f0fdf4' },
  PULSES: { name: 'Pulses & Legumes', color: '#b45309', bg: '#fffbeb' },
  SPICES: { name: 'Spices & Condiments', color: '#ea580c', bg: '#ffedd5' },
  CASH_CROP: { name: 'Commercial & Cash Crops', color: '#7c3aed', bg: '#f5f3ff' },
  OTHER: { name: 'Other Crops', color: '#64748b', bg: '#f1f5f9' },
};

const AREA_UNIT_LABEL: Record<string, string> = { ACRE: 'Acre', HECTARE: 'Hectare', BIGHA: 'Bigha', GUNTA: 'Gunta' };

/** Advisor-side crops (real backend, accepted only) adapted into the same card shape the farmer-side screens use. */
function toScheduleFarmCard(crop: AdvisorReviewCropCycle): RegisteredCropField {
  const cat = CATEGORY_DISPLAY[crop.category ?? 'OTHER'] ?? CATEGORY_DISPLAY.OTHER;
  const areaUnit = crop.plot.areaUnit ?? 'ACRE';
  const unitMatch = crop.notes?.match(/\[UNIT:([^\]]+)\]/);
  const displayUnit = unitMatch?.[1]?.trim() || AREA_UNIT_LABEL[areaUnit] || 'Acre';
  const areaText = crop.plot.area != null ? `${crop.plot.area} ${displayUnit}` : '';
  // Strip internal bracketed metadata tags (e.g. [UNIT:...], [FARMER_CONFIRMED_REVIEW:...]) from notes
  const cleanedNotes = crop.notes
    ? crop.notes.replace(/\s*\[[^\]]*\]/g, '').replace(/\s*\([^)]*\)/g, '').trim()
    : '';
  const sowingDateDisplay =
    cleanedNotes ||
    (crop.sowingDate ? new Date(crop.sowingDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '');
  const owner = crop.plot.farm.owner;

  return {
    id: crop.id,
    cropId: crop.cropId ?? undefined,
    cropName: crop.cropName,
    categoryName: cat.name,
    categoryColor: cat.color,
    categoryBg: cat.bg,
    fieldName: crop.plot.name,
    area: areaText,
    sowingDate: sowingDateDisplay,
    variety: crop.variety ?? undefined,
    unit: (crop.unit as RegisteredCropField['unit']) ?? 'KG',
    pricePerUnit: (crop as any).pricePerUnit ?? '',
    stage: crop.stage,
    status: crop.stage === 'COMPLETED' ? 'INACTIVE' : 'ACTIVE',
    advisorStatus: crop.advisorReviewStatus ?? 'NONE',
    assignedSchedule: crop.assignedSchedule ?? undefined,
    farmerName: owner?.name,
    farmerPhone: owner?.mobile,
    location: [owner?.village, owner?.district, owner?.state].filter(Boolean).join(', '),
    harvestType: crop.harvestType,
    irrigationType: (crop.plot.irrigationType as RegisteredCropField['irrigationType']) ?? undefined,
  };
}

const theme = RoleThemes.FARM_ADVISOR;

const tap = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};

function getScheduleLineStyle(line: string): { color: string; bg: string; border: string; badgeLabel: string } {
  const lower = line.toLowerCase();

  if (lower.includes('completed') || lower.includes('done') || lower.includes('finished')) {
    return { color: '#15803d', bg: '#f0fdf4', border: '#bbf7d0', badgeLabel: 'Completed' };
  }
  if (lower.includes('skipped') || lower.includes('skip')) {
    return { color: '#dc2626', bg: '#fef2f2', border: '#fecaca', badgeLabel: 'Skipped' };
  }
  if (lower.includes('late') || lower.includes('delay') || lower.includes('delayed') || lower.includes('overdue')) {
    return { color: '#2563eb', bg: '#eff6ff', border: '#bfdbfe', badgeLabel: 'Late' };
  }
  // Default to Upcoming (BLACK color)
  return { color: '#0f172a', bg: '#f8fafc', border: '#e2e8f0', badgeLabel: 'Upcoming' };
}

function renderColorCodedScheduleLines(scheduleText: string | undefined | null) {
  if (!scheduleText || !scheduleText.trim()) return null;
  const lines = scheduleText.split('\n').map((l) => l.trim()).filter(Boolean);

  return lines.map((line, idx) => {
    const style = getScheduleLineStyle(line);
    return (
      <View
        key={idx}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: style.bg,
          borderColor: style.border,
          borderWidth: 1,
          borderRadius: 6,
          paddingHorizontal: 8,
          paddingVertical: 6,
          gap: 6,
        }}
      >
        <Text style={{ flex: 1, fontSize: 11.5, fontFamily: FONT.semiBold, color: style.color }}>
          {line}
        </Text>
        <View
          style={{
            backgroundColor: '#ffffff',
            paddingHorizontal: 6,
            paddingVertical: 2,
            borderRadius: 10,
            borderWidth: 1,
            borderColor: style.border,
          }}
        >
          <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: style.color }}>
            {style.badgeLabel}
          </Text>
        </View>
      </View>
    );
  });
}

// Enable LayoutAnimation on Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

/** Reusable collapse/expand wrapper */
function CollapsibleSection({
  title,
  count,
  isExpanded,
  onToggle,
  accentColor = '#15803d',
  children,
}: {
  title: string;
  count: number;
  isExpanded: boolean;
  onToggle: () => void;
  accentColor?: string;
  children: React.ReactNode;
}) {
  return (
    <View>
      <TouchableOpacity
        style={collapseStyles.toggleRow}
        activeOpacity={0.7}
        onPress={onToggle}
      >
        <Text style={[collapseStyles.toggleLabel, { color: accentColor }]}>
          {title} ({count})
        </Text>
        <Ionicons
          name={isExpanded ? 'chevron-up' : 'chevron-down'}
          size={16}
          color={accentColor}
        />
      </TouchableOpacity>
      {isExpanded && children}
    </View>
  );
}

const collapseStyles = StyleSheet.create({
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    paddingHorizontal: 2,
    marginTop: 4,
  },
  toggleLabel: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
  },
});



const sprayStyles = StyleSheet.create({
  modalLabel: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#334155',
    marginTop: 10,
    marginBottom: 4,
  },
  modalInput: {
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
  suggestionBox: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: RADIUS.md,
    backgroundColor: '#ffffff',
    marginTop: 4,
    maxHeight: 160,
    ...premiumShadow('#000000', 'md'),
  },
  suggestionRow: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  suggestionText: {
    fontSize: 13,
    fontFamily: FONT.medium,
    color: '#0f172a',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginVertical: 4,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  chipText: {
    fontSize: 11.5,
    fontFamily: FONT.semiBold,
    color: '#475569',
  },
  unitToggle: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  unitToggleText: {
    fontSize: 12.5,
    fontFamily: FONT.bold,
    color: '#475569',
  },
  tankBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#e0f2fe',
    borderRadius: RADIUS.md,
    padding: 9,
    marginTop: 8,
  },
  tankBoxText: {
    flex: 1,
    fontSize: 11.5,
    fontFamily: FONT.semiBold,
    color: '#0369a1',
  },
  totalDoseBox: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: RADIUS.md,
    padding: 10,
    marginTop: 8,
  },
  totalDoseText: {
    fontSize: 12.5,
    fontFamily: FONT.bold,
    color: '#15803d',
  },
  errorText: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#dc2626',
    marginTop: 8,
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 18,
    marginBottom: 4,
    borderRadius: RADIUS.md,
    paddingVertical: 13,
  },
  saveBtnText: {
    color: '#ffffff',
    fontFamily: FONT.bold,
    fontSize: 14.5,
  },
  emptyText: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    paddingVertical: 6,
  },
  table: {
    marginTop: 4,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    gap: 4,
  },
  tableHeaderRow: {
    borderBottomWidth: 1.5,
    borderBottomColor: '#e2e8f0',
  },
  tableCell: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#334155',
  },
  tableHeaderText: {
    fontFamily: FONT.bold,
    color: '#94a3b8',
    textTransform: 'uppercase',
    fontSize: 9.5,
    letterSpacing: 0.2,
  },
  tableDateText: {
    fontSize: 9.5,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    marginTop: 1,
  },
  calendarSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.5,
    borderColor: '#bbf7d0',
    backgroundColor: '#f0fdf4',
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginVertical: 4,
  },
  calendarSelectorDate: {
    fontSize: 14,
    fontFamily: FONT.bold,
    color: '#15803d',
  },
});

type ScheduleTab = 'SCHEDULE' | 'TEMPLATES' | 'DOSE_ITEMS';

export interface TemplateDayTask {
  id: string;
  dayNumber: number;
  taskType?: string;
  taskTitle: string;
}

export interface AdvisoryTemplate {
  id: string;
  templateName: string;
  targetCrop: string;
  description?: string;
  tasks: TemplateDayTask[];
}

export interface PlotScheduleItem {
  id: string;
  dayNumber: string;
  taskType?: string;
  taskTitle: string;
  items: string[];
}

const defaultSchedules = [
  {
    id: 'wheat-schedule',
    templateId: 'wheat-schedule',
    templateName: 'Wheat Master Schedule',
    targetCrop: 'Wheat',
    description: 'Complete 90-day wheat nutrition, irrigation, weed control, and flag-leaf protection schedule.',
    tasks: [
      { id: 'dt1', dayNumber: 1, taskTitle: 'Sowing & Root Initial Fertigation' },
      { id: 'dt2', dayNumber: 5, taskTitle: 'First Watering & DAP Application' },
      { id: 'dt3', dayNumber: 8, taskTitle: 'Weedicide Spray & Soil Moisture Check' },
      { id: 'dt4', dayNumber: 15, taskTitle: 'Micronutrient & Zinc Spray' },
      { id: 'dt5', dayNumber: 30, taskTitle: 'Second Watering & Urea Top-Dressing' },
      { id: 'dt6', dayNumber: 60, taskTitle: 'Flag Leaf Fungicide Protection' },
      { id: 'dt7', dayNumber: 90, taskTitle: 'Grain Filling Audit & Combine Slot' },
    ],
  },
  {
    id: 'rose-schedule',
    templateId: 'rose-schedule',
    templateName: 'Rose Floriculture Plan',
    targetCrop: 'Rose',
    description: '25-day floriculture care plan covering pruning, NPK fertigation, thrips/mites control, and bud enhancement.',
    tasks: [
      { id: 'rt1', dayNumber: 1, taskTitle: 'Pruning & Plantation Root Treatment' },
      { id: 'rt2', dayNumber: 5, taskTitle: 'Organic NPK Fertigation (19:19:19)' },
      { id: 'rt3', dayNumber: 8, taskTitle: 'Thrips & Mites Preventive Spray' },
      { id: 'rt4', dayNumber: 15, taskTitle: 'Bud Enhancer & Cal-Mag Application' },
      { id: 'rt5', dayNumber: 25, taskTitle: 'First Stalk Plucking & Grade Audit' },
    ],
  },
  {
    id: 't3',
    templateName: 'Vegetable Crop Protection Package',
    targetCrop: 'Vegetables',
    description: '20-day vegetable protection package for transplanting, bio-stimulants, sucking pests, and blossom rot control.',
    tasks: [
      { id: 'vt1', dayNumber: 1, taskTitle: 'Transplanting & Drenching Treatment' },
      { id: 'vt2', dayNumber: 5, taskTitle: 'Humic Acid & Bio-Stimulant Spray' },
      { id: 'vt3', dayNumber: 8, taskTitle: 'Sucking Pest Spray & Sticky Traps' },
      { id: 'vt4', dayNumber: 15, taskTitle: 'Blossom Rot Control & Boron Spray' },
      { id: 'vt5', dayNumber: 20, taskTitle: 'Harvesting Supervision & Weight Audit' },
    ],
  },
];

/** Parse date string like "15 Nov 2025" or "2025-11-15" into Date */
const parsePlantationDate = (dateStr?: string): Date => {
  if (!dateStr) return new Date();
  const parsed = new Date(dateStr);
  if (!isNaN(parsed.getTime())) return parsed;

  const parts = dateStr.split(' ');
  if (parts.length >= 3) {
    const day = parseInt(parts[0], 10);
    const monthStr = parts[1];
    const year = parseInt(parts[2], 10);
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthIndex = monthNames.findIndex((m) => m.toLowerCase() === monthStr.substring(0, 3).toLowerCase());
    if (!isNaN(day) && monthIndex !== -1 && !isNaN(year)) {
      return new Date(year, monthIndex, day);
    }
  }
  return new Date();
};

/** Calculate calendar date given plantation date and day number (Day 1 = Plantation Date) */
const calculateTaskDateObj = (plantationDate: Date, dayNumber: number): Date => {
  const d = new Date(plantationDate);
  d.setDate(d.getDate() + (dayNumber - 1));
  return d;
};

const formatDateStr = (dateObj: Date): string => {
  return dateObj.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

export function ScheduleScreen() {
  const { refreshing, onRefresh } = usePullToRefresh();
  const router = useRouter();
  const { user } = useAuth();
  const { role } = useRole();
  const { colors: tConfig, isLight, cardBg, cardBorder, textColor, subTextColor, innerBg } = useExecutiveTheme();
  const [activeTab, setActiveTab] = useState<ScheduleTab>('SCHEDULE');

  const { data: acceptedCropsRaw } = useAcceptedCropsForAdvisor();
  const updateCropSchedule = useUpdateCropSchedule();
  const cropFields = useMemo(() => (acceptedCropsRaw ?? []).map(toScheduleFarmCard), [acceptedCropsRaw]);
  const cropIdToTankSize = useMemo(() => {
    const map: Record<string, number | null | undefined> = {};
    (acceptedCropsRaw ?? []).forEach((c) => {
      map[c.id] = c.plot.farm.owner?.sprayTankSizeL;
    });
    return map;
  }, [acceptedCropsRaw]);
  const [templates, setTemplates] = useState<AdvisoryTemplate[]>(defaultSchedules as AdvisoryTemplate[]);

  // Track which sections are expanded (by unique key)
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});

  const toggleSection = useCallback((key: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedSections((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  // Active advisor farms
  const activeFarms = useMemo(
    () => cropFields.filter((c) => c.status === 'ACTIVE' && c.advisorStatus === 'ACCEPTED'),
    [cropFields]
  );

  // Modal State for Assigning / Editing Schedule
  const [selectedFarm, setSelectedFarm] = useState<RegisteredCropField | null>(null);
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [selectedTemplateForAssign, setSelectedTemplateForAssign] = useState<AdvisoryTemplate | null>(null);
  const [isTemplateDropdownOpen, setIsTemplateDropdownOpen] = useState(false);

  // Interactive Daywise Schedule Entries State (Edit, Add, Remove entries)
  const [editingScheduleItems, setEditingScheduleItems] = useState<PlotScheduleItem[]>([]);

  // Task Categories state (Spray, Irrigation, Drenching, Drip, etc. + dynamic custom tasks)
  const [taskCategories, setTaskCategories] = useState<string[]>([
    'Spray',
    'Irrigation',
    'Drenching',
    'Drip',
    'Fertilizer',
    'Monitoring',
    'Harvest',
    'Other',
  ]);
  const [activeTaskPickerRow, setActiveTaskPickerRow] = useState<{
    source: 'SCHEDULE' | 'TEMPLATE';
    idOrIdx: string | number;
  } | null>(null);
  const [isAddCustomTaskOpen, setIsAddCustomTaskOpen] = useState(false);
  const [customTaskName, setCustomTaskName] = useState('');

  // Modal State for Making / Editing Template
  const [isMakeTemplateModalOpen, setIsMakeTemplateModalOpen] = useState(false);
  const [isQuickAddDoseItemOpen, setIsQuickAddDoseItemOpen] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [newTemplateName, setNewTemplateName] = useState('');
  const [newTemplateCrop, setNewTemplateCrop] = useState('');
  const [newTemplateDescription, setNewTemplateDescription] = useState('');
  const [newTemplateTasks, setNewTemplateTasks] = useState<{ dayNumber: string; taskType?: string; taskTitle: string; items: string[] }[]>([
    { dayNumber: '1', taskType: 'Fertilizer', taskTitle: 'Plantation / Sowing Check & Root Treatment', items: [] },
    { dayNumber: '5', taskType: 'Irrigation', taskTitle: 'First Water & DAP Fertigation', items: [] },
    { dayNumber: '8', taskType: 'Spray', taskTitle: 'Micronutrient & Pest Inspection', items: [] },
  ]);
  const { data: itemTemplatesForSearch } = useMySprayItemTemplates();

  const handleSelectTaskType = (taskType: string) => {
    tap();
    if (!activeTaskPickerRow) return;
    if (activeTaskPickerRow.source === 'SCHEDULE') {
      setEditingScheduleItems((prev) =>
        prev.map((row) => (row.id === activeTaskPickerRow.idOrIdx ? { ...row, taskType } : row))
      );
    } else {
      setNewTemplateTasks((prev) =>
        prev.map((row, i) => (i === activeTaskPickerRow.idOrIdx ? { ...row, taskType } : row))
      );
    }
    setActiveTaskPickerRow(null);
  };

  const handleAddCustomTaskType = () => {
    if (!customTaskName.trim()) return;
    tap();
    const newTaskName = customTaskName.trim();
    if (!taskCategories.includes(newTaskName)) {
      setTaskCategories((prev) => [...prev, newTaskName]);
    }
    handleSelectTaskType(newTaskName);
    setCustomTaskName('');
    setIsAddCustomTaskOpen(false);
  };

  const openScheduleModal = (farm: RegisteredCropField) => {
    tap();
    setSelectedFarm(farm);
    setSelectedTemplateForAssign(null);

    if (farm.assignedSchedule) {
      const lines = farm.assignedSchedule.split('\n');
      const parsed: PlotScheduleItem[] = [];

      lines.forEach((line, idx) => {
        const match = line.match(/(?:\[?Day\s*(\d+).*?\]?:\s*)(?:\[(.*?)\]:\s*)?(.*)/i);
        if (match) {
          parsed.push({
            id: Date.now().toString() + idx,
            dayNumber: match[1],
            taskType: match[2] ? match[2].trim() : 'Spray',
            taskTitle: match[3] ? match[3].trim() : '',
            items: [],
          });
        } else if (line.trim().length > 0 && !line.includes('Schedule') && !line.includes('Plan')) {
          parsed.push({
            id: Date.now().toString() + idx,
            dayNumber: ((idx + 1) * 3).toString(),
            taskType: 'Spray',
            taskTitle: line.trim(),
            items: [],
          });
        }
      });

      if (parsed.length > 0) {
        setEditingScheduleItems(parsed);
      } else {
        setEditingScheduleItems([
          { id: '1', dayNumber: '1', taskType: 'Fertilizer', taskTitle: 'Sowing & Root Initial Fertigation', items: [] },
          { id: '2', dayNumber: '5', taskType: 'Irrigation', taskTitle: 'First Watering & DAP Application', items: [] },
          { id: '3', dayNumber: '8', taskType: 'Spray', taskTitle: 'Weedicide Spray & Soil Moisture Check', items: [] },
        ]);
      }
    } else {
      setEditingScheduleItems([
        { id: '1', dayNumber: '1', taskType: 'Fertilizer', taskTitle: 'Sowing & Root Initial Fertigation', items: [] },
        { id: '2', dayNumber: '5', taskType: 'Irrigation', taskTitle: 'First Watering & DAP Application', items: [] },
        { id: '3', dayNumber: '8', taskType: 'Spray', taskTitle: 'Weedicide Spray & Soil Moisture Check', items: [] },
      ]);
    }

    setIsScheduleModalOpen(true);
  };

  const handlePickTemplateToPopulate = (tpl: AdvisoryTemplate) => {
    tap();
    setSelectedTemplateForAssign(tpl);
    setEditingScheduleItems(
      tpl.tasks.map((t, idx) => ({
        id: Date.now().toString() + idx,
        dayNumber: t.dayNumber.toString(),
        taskType: t.taskType || 'Spray',
        taskTitle: t.taskTitle,
        items: [],
      }))
    );
  };

  const handleAddScheduleEntryRow = () => {
    tap();
    const nextDayNum = (editingScheduleItems.length * 5 || 1).toString();
    setEditingScheduleItems((prev) => [
      ...prev,
      { id: Date.now().toString(), dayNumber: nextDayNum, taskType: 'Spray', taskTitle: '', items: [] },
    ]);
  };

  const handleRemoveScheduleEntryRow = (id: string) => {
    tap();
    setEditingScheduleItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleAddScheduleEntryItem = (rowId: string, composed: string) => {
    tap();
    setEditingScheduleItems((prev) =>
      prev.map((row) => (row.id === rowId ? { ...row, items: [...row.items, composed], taskTitle: '' } : row)),
    );
  };

  const handleRemoveScheduleEntryItem = (rowId: string, itemIdx: number) => {
    tap();
    setEditingScheduleItems((prev) =>
      prev.map((row) => (row.id === rowId ? { ...row, items: row.items.filter((_, i) => i !== itemIdx) } : row)),
    );
  };

  const handleUpdateScheduleEntryRow = (id: string, field: 'dayNumber' | 'taskTitle' | 'taskType', value: string) => {
    setEditingScheduleItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  };

  const handleApplyTemplateToFarm = async () => {
    if (!selectedFarm) return;
    tap();

    const activeRows = editingScheduleItems
      .filter((item) => item.items.length > 0 || item.taskTitle.trim().length > 0)
      .sort((a, b) => (parseInt(a.dayNumber, 10) || 1) - (parseInt(b.dayNumber, 10) || 1));

    if (activeRows.length === 0) {
      showAlert('Entries Required', 'Please add at least 1 schedule entry.');
      return;
    }

    const todayBase = new Date();
    todayBase.setHours(0, 0, 0, 0);
    const todayDateStr = formatDateStr(todayBase);
    const computedTasks = activeRows.map((item) => {
      const dayNum = parseInt(item.dayNumber, 10) || 1;
      const calendarDate = formatDateStr(calculateTaskDateObj(todayBase, dayNum));
      const typePrefix = item.taskType ? `[${item.taskType}]: ` : '';
      const taskText = [...item.items, item.taskTitle.trim()].filter(Boolean).join(', ');
      return `[Day ${dayNum} · ${calendarDate}]: ${typePrefix}${taskText}`;
    });

    const prefix = selectedTemplateForAssign
      ? `${selectedTemplateForAssign.templateName}\n`
      : `Advisory Crop Schedule\n`;

    const finalScheduleString = prefix + computedTasks.join('\n');

    try {
      await updateCropSchedule.mutateAsync({ id: selectedFarm.id, assignedSchedule: finalScheduleString });
    } catch (err: any) {
      const message = err?.response?.data?.message ?? 'Could not save the schedule. Please try again.';
      Platform.OS === 'web' ? showAppToast(message, 'info') : showAlert('Error', message);
      return;
    }
    setIsScheduleModalOpen(false);

    if (Platform.OS === 'web') {
      showAppToast(`✅ Crop schedule updated for ${selectedFarm.fieldName} (${selectedFarm.cropName})!\nDay 1 counted as ${todayDateStr} (Today).`, 'success');
    } else {
      showAlert('Schedule Updated ✅', `Day 1 counted as ${todayDateStr} (Today). Schedule saved.`);
    }
  };

  const handleEditTemplate = (tpl: AdvisoryTemplate) => {
    tap();
    setEditingTemplateId(tpl.id);
    setNewTemplateName(tpl.templateName);
    setNewTemplateCrop(tpl.targetCrop);
    setNewTemplateDescription(tpl.description || '');
    setNewTemplateTasks(
      tpl.tasks.map((t) => ({ dayNumber: t.dayNumber.toString(), taskType: t.taskType || 'Spray', taskTitle: t.taskTitle, items: [] }))
    );
    setIsMakeTemplateModalOpen(true);
  };

  const handleDeleteTemplate = (tplId: string) => {
    tap();
    const tpl = (templates || [])?.find((t) => t.id === tplId);
    const doDelete = () => {
      setTemplates((prev) => prev.filter((t) => t.id !== tplId));
    };
    if (Platform.OS === 'web') {
      if (confirm(`Delete template "${tpl?.templateName}"? This action cannot be undone.`)) {
        doDelete();
      }
    } else {
      showAlert(
        'Delete Template?',
        `Delete template "${tpl?.templateName}"? This action cannot be undone.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Delete', style: 'destructive', onPress: doDelete },
        ]
      );
    }
  };

  const openNewTemplateModal = () => {
    tap();
    setEditingTemplateId(null);
    setNewTemplateName('');
    setNewTemplateCrop('');
    setNewTemplateDescription('');
    setNewTemplateTasks([
      { dayNumber: '1', taskType: 'Fertilizer', taskTitle: 'Plantation / Sowing Check & Root Treatment', items: [] },
      { dayNumber: '5', taskType: 'Irrigation', taskTitle: 'First Water & DAP Fertigation', items: [] },
      { dayNumber: '8', taskType: 'Spray', taskTitle: 'Micronutrient & Pest Inspection', items: [] },
    ]);
    setIsMakeTemplateModalOpen(true);
  };

  const handleSaveNewTemplate = () => {
    if (!newTemplateName.trim()) {
      showAlert('Name Required', 'Please enter a template name.');
      return;
    }

    const parsedTasks: TemplateDayTask[] = newTemplateTasks
      .filter((t) => t.items.length > 0 || t.taskTitle.trim().length > 0)
      .map((t, idx) => ({
        id: Date.now().toString() + idx,
        dayNumber: parseInt(t.dayNumber, 10) || 1,
        taskType: t.taskType || 'Spray',
        taskTitle: [...t.items, t.taskTitle.trim()].filter(Boolean).join(', '),
      }))
      .sort((a, b) => a.dayNumber - b.dayNumber);

    if (parsedTasks.length === 0) {
      showAlert('Tasks Required', 'Please add at least 1 daywise task.');
      return;
    }

    if (editingTemplateId) {
      // Update existing template
      setTemplates((prev) =>
        prev.map((t) =>
          t.id === editingTemplateId
            ? {
                ...t,
                templateName: newTemplateName.trim(),
                targetCrop: newTemplateCrop.trim() || 'General Crop',
                description: newTemplateDescription.trim() || undefined,
                tasks: parsedTasks,
              }
            : t
        )
      );
      setIsMakeTemplateModalOpen(false);
      setEditingTemplateId(null);
      setNewTemplateName('');
      setNewTemplateCrop('');
      setNewTemplateDescription('');

      if (Platform.OS === 'web') {
        showAppToast(`✅ Template "${newTemplateName.trim()}" updated successfully!`, 'success');
      } else {
        showAlert('Template Updated ✅', `Template "${newTemplateName.trim()}" has been updated.`);
      }
    } else {
      // Create new template
      const created: AdvisoryTemplate = {
        id: Date.now().toString(),
        templateName: newTemplateName.trim(),
        targetCrop: newTemplateCrop.trim() || 'General Crop',
        description: newTemplateDescription.trim() || undefined,
        tasks: parsedTasks,
      };

      setTemplates((prev) => [created, ...prev]);
      setIsMakeTemplateModalOpen(false);
      setNewTemplateName('');
      setNewTemplateCrop('');
      setNewTemplateDescription('');

      if (Platform.OS === 'web') {
        showAppToast(`🎉 New Schedule Template "${created.templateName}" Created Successfully!`, 'success');
      } else {
        showAlert('Template Created 🎉', `Template "${created.templateName}" is now ready to assign.`);
      }
    }
  };

  const handleAddTaskRow = () => {
    tap();
    const nextDay = (newTemplateTasks.length * 5 || 1).toString();
    setNewTemplateTasks((prev) => [...prev, { dayNumber: nextDay, taskType: 'Spray', taskTitle: '', items: [] }]);
  };


  return (
    <View style={[styles.container, { backgroundColor: isLight ? '#f1f5f9' : (tConfig.bg || '#020d06') }]}>
      {/* Unified Profile Header matching Home & Farmers tabs */}
      <RoleHeader
        currentRole={role === 'GARDEN_ADVISOR' ? 'GARDEN_ADVISOR' : 'FARM_ADVISOR'}
        profileName={user?.name || 'Advisor'}
        avatarUrl={user?.photoUrl || undefined}
      />

      {/* Theme-matched Section Title & Sub-Tabs Strip */}
      <LinearGradient
        colors={isLight ? ['#ffffff', '#f0fdf4', '#dcfce7'] : ['#061a10', '#0a2e1d', '#03140c']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[
          styles.hero,
          {
            paddingTop: 12,
            paddingBottom: 12,
            borderBottomWidth: 1,
            borderBottomColor: isLight ? '#bbf7d0' : cardBorder,
          },
        ]}
      >
        <Text style={[styles.heroTitle, { color: isLight ? '#0f172a' : '#f8fafc' }]}>
          Advisory Schedules &amp; Templates
        </Text>

        {/* 3 Sub-Tabs Row: Schedule | Templates | Dose Items */}
        <View style={styles.tabRow}>
          <TouchableOpacity
            style={[
              styles.tabChip,
              {
                backgroundColor: isLight ? 'rgba(21,128,61,0.08)' : 'rgba(255,255,255,0.08)',
                borderColor: isLight ? 'rgba(21,128,61,0.25)' : 'rgba(255,255,255,0.18)',
              },
              activeTab === 'SCHEDULE' && {
                backgroundColor: '#15803d',
                borderColor: '#15803d',
              },
            ]}
            activeOpacity={0.8}
            onPress={() => {
              tap();
              setActiveTab('SCHEDULE');
            }}
          >
            <Ionicons name="calendar-outline" size={13} color={activeTab === 'SCHEDULE' ? '#ffffff' : isLight ? '#15803d' : '#bbf7d0'} />
            <Text style={[styles.tabChipText, { color: activeTab === 'SCHEDULE' ? '#ffffff' : isLight ? '#15803d' : '#e2e8f0' }]}>
              Schedule ({activeFarms.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.tabChip,
              {
                backgroundColor: isLight ? 'rgba(21,128,61,0.08)' : 'rgba(255,255,255,0.08)',
                borderColor: isLight ? 'rgba(21,128,61,0.25)' : 'rgba(255,255,255,0.18)',
              },
              activeTab === 'TEMPLATES' && {
                backgroundColor: '#15803d',
                borderColor: '#15803d',
              },
            ]}
            activeOpacity={0.8}
            onPress={() => {
              tap();
              setActiveTab('TEMPLATES');
            }}
          >
            <Ionicons name="bookmarks-outline" size={13} color={activeTab === 'TEMPLATES' ? '#ffffff' : isLight ? '#15803d' : '#bbf7d0'} />
            <Text style={[styles.tabChipText, { color: activeTab === 'TEMPLATES' ? '#ffffff' : isLight ? '#15803d' : '#e2e8f0' }]}>
              Templates ({templates.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.tabChip,
              {
                backgroundColor: isLight ? 'rgba(21,128,61,0.08)' : 'rgba(255,255,255,0.08)',
                borderColor: isLight ? 'rgba(21,128,61,0.25)' : 'rgba(255,255,255,0.18)',
              },
              activeTab === 'DOSE_ITEMS' && {
                backgroundColor: '#15803d',
                borderColor: '#15803d',
              },
            ]}
            activeOpacity={0.8}
            onPress={() => {
              tap();
              setActiveTab('DOSE_ITEMS');
            }}
          >
            <Ionicons name="flask-outline" size={13} color={activeTab === 'DOSE_ITEMS' ? '#ffffff' : isLight ? '#15803d' : '#bbf7d0'} />
            <Text style={[styles.tabChipText, { color: activeTab === 'DOSE_ITEMS' ? '#ffffff' : isLight ? '#15803d' : '#e2e8f0' }]}>
              Dose Items
            </Text>
          </TouchableOpacity>
        </View>
      </LinearGradient>

      {/* Main List Area */}
      <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />} contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
        {activeTab === 'DOSE_ITEMS' ? (
          /* DOSE ITEMS TAB (reusable item + dose library used while building templates & schedules) */
          <ItemTemplatesSection themeColor={theme.primary} />
        ) : activeTab === 'TEMPLATES' ? (
          /* TEMPLATES TAB (Make & View Templates) */
          <View style={{ gap: 12 }}>
            <View style={[styles.templateHeaderCard, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#e2e8f0' : cardBorder }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.templateHeaderTitle, { color: textColor }]}>Advisory Daywise Templates Library</Text>
                <View style={styles.templateHeaderTag}>
                  <Ionicons name="calendar-outline" size={10} color="#64748b" />
                  <Text style={styles.templateHeaderTagText}>Day 1 = Sowing Date</Text>
                </View>
              </View>
              <TouchableOpacity
                style={styles.makeTemplateBtn}
                activeOpacity={0.85}
                onPress={openNewTemplateModal}
              >
                <Ionicons name="add-circle" size={16} color="#ffffff" />
                <Text style={styles.makeTemplateBtnText}>+ Make Template</Text>
              </TouchableOpacity>
            </View>

            {templates.map((tpl) => {
              const isCardExpanded = !!expandedSections[`tpl-card-${tpl.id}`];
              return (
                <View key={tpl.id} style={[styles.card, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#e2e8f0' : cardBorder }, premiumShadow('#0f172a', 'sm')]}>
                  <TouchableOpacity
                    style={styles.tplCompactRow}
                    activeOpacity={0.7}
                    onPress={() => toggleSection(`tpl-card-${tpl.id}`)}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.tplName, { color: textColor }]}>📋 {tpl.templateName}</Text>
                      <Text style={[styles.tplCrop, { color: subTextColor }]}>{tpl.targetCrop} · {tpl.tasks.length} tasks</Text>
                    </View>
                    <TouchableOpacity onPress={() => handleEditTemplate(tpl)} style={{ padding: 4 }}>
                      <Ionicons name="create-outline" size={18} color={theme.primary} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => handleDeleteTemplate(tpl.id)} style={{ padding: 4 }}>
                      <Ionicons name="trash-outline" size={18} color="#dc2626" />
                    </TouchableOpacity>
                    <Ionicons name={isCardExpanded ? 'chevron-up' : 'chevron-down'} size={18} color={subTextColor} />
                  </TouchableOpacity>

                  {isCardExpanded ? (
                    <View style={styles.dayTasksContainer}>
                      {tpl.tasks.map((task) => (
                        <View key={task.id} style={[styles.dayTaskItem, { backgroundColor: isLight ? '#f8fafc' : innerBg, borderColor: isLight ? '#e2e8f0' : cardBorder }]}>
                          <View style={styles.dayPill}>
                            <Text style={styles.dayPillText}>Day {task.dayNumber}</Text>
                          </View>
                          <Text style={[styles.dayTaskTitle, { color: textColor }]}>{task.taskTitle}</Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        ) : (
          /* SCHEDULE TAB — accepted farms, single flat list */
          activeFarms.length === 0 ? (
            <View style={styles.emptyCenter}>
              <Ionicons name="calendar-outline" size={42} color="#cbd5e1" />
              <Text style={[styles.emptyTitle, { color: textColor }]}>No Active Farms Yet</Text>
              <Text style={[styles.emptySub, { color: subTextColor }]}>Farms you've accepted for advisory review will show up here.</Text>
            </View>
          ) : (
            activeFarms.map((farm) => {
              const hasSchedule = !!farm.assignedSchedule && farm.assignedSchedule.trim().length > 0;

              return (
                <View key={farm.id} style={[styles.card, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#e2e8f0' : cardBorder }, premiumShadow('#0f172a', 'sm')]}>
                  <View style={styles.cardHeaderRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', flex: 1 }}>
                      <Text style={[styles.plotTitle, { color: textColor }]}>
                        📍 {farm.fieldName} <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: subTextColor }}>(ID: {farm.cropId || (farm.id?.startsWith('CR-') ? farm.id : `CR-${farm.id?.slice(0, 6).toUpperCase()}`)})</Text>
                      </Text>
                      <View style={[styles.cropBadge, { backgroundColor: farm.categoryBg || '#f0fdf4' }]}>
                        <Text style={[styles.cropBadgeText, { color: farm.categoryColor || '#16a34a' }]}>
                          🌾 {farm.cropName}{farm.variety ? ` · ${farm.variety}` : ''}
                        </Text>
                      </View>
                    </View>

                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      {hasSchedule ? (
                        <View style={styles.scheduledBadge}>
                          <Ionicons name="checkmark-circle" size={11} color="#16a34a" />
                          <Text style={styles.scheduledBadgeText}>SCHEDULED</Text>
                        </View>
                      ) : (
                        <View style={styles.noScheduleBadge}>
                          <Ionicons name="alert-circle" size={11} color="#d97706" />
                          <Text style={styles.noScheduleBadgeText}>NO SCHEDULE</Text>
                        </View>
                      )}

                      <TouchableOpacity
                        style={styles.headerEditBtn}
                        activeOpacity={0.8}
                        onPress={() => openScheduleModal(farm)}
                      >
                        <Ionicons name="create-outline" size={13} color="#1d4ed8" />
                        <Text style={styles.headerEditText}>Add / Edit</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  <View style={styles.farmerHighlightBanner}>
                    <Ionicons name="person-circle" size={16} color="#1d4ed8" />
                    <Text style={styles.farmerHighlightName}>
                      {farm.farmerName || 'Farmer'}
                    </Text>
                    <Text style={styles.farmerHighlightDot}>•</Text>
                    <Ionicons name="location-sharp" size={14} color="#0284c7" />
                    <Text style={styles.farmerHighlightLoc}>
                      {farm.location || 'Location Not Specified'}
                    </Text>
                  </View>

                  <View style={styles.metaRow}>
                    <Text style={styles.metaText}>📏 Area: {farm.area}</Text>
                    <Text style={styles.metaText}>📅 Sown: {farm.sowingDate}</Text>
                    {farm.plantCount ? <Text style={styles.metaText}>🪴 Plants: {farm.plantCount}</Text> : null}

                    {/* Satellite Information Button in Empty Space */}
                    <TouchableOpacity
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                        backgroundColor: '#eff6ff',
                        borderWidth: 1.5,
                        borderColor: '#bfdbfe',
                        paddingHorizontal: 8,
                        paddingVertical: 3,
                        borderRadius: RADIUS.pill,
                        marginLeft: 'auto',
                      }}
                      activeOpacity={0.85}
                      onPress={() => {
                        tap();
                        router.push('/(partner)/(tabs)/satellite-map' as any);
                      }}
                    >
                      <Ionicons name="planet" size={12} color="#2563eb" />
                      <Text style={{ fontSize: 10.5, fontFamily: FONT.extraBold, color: '#1d4ed8' }}>
                        🛰️ Satellite View
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* Assigned Schedule Display or Empty Alert */}
                  {hasSchedule ? (
                    <CollapsibleSection
                      title="Assigned Schedule"
                      count={(farm.assignedSchedule || '').split('\n').filter((l) => l.trim()).length}
                      isExpanded={!!expandedSections[`farm-${farm.id}`]}
                      onToggle={() => toggleSection(`farm-${farm.id}`)}
                      accentColor="#16a34a"
                    >
                      <View style={styles.scheduleBox}>
                        <Ionicons name="calendar" size={15} color="#16a34a" />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.scheduleBoxTitle}>Assigned Advisory Schedule & Dates:</Text>
                          <View style={{ gap: 6, marginTop: 4 }}>
                            {renderColorCodedScheduleLines(farm.assignedSchedule)}
                          </View>
                        </View>
                      </View>
                    </CollapsibleSection>
                  ) : (
                    <View style={styles.noScheduleAlertBox}>
                      <Ionicons name="warning-outline" size={15} color="#b45309" />
                      <Text style={styles.noScheduleAlertText}>
                        No advisory schedule assigned for this farm yet.
                      </Text>
                    </View>
                  )}




                </View>
              );
            })
          )
        )}
      </ScrollView>

      {/* CROP SCHEDULE EDITOR MODAL (ADD, EDIT, REMOVE ENTRIES & TEMPLATE SELECTION) */}
      <Modal visible={isScheduleModalOpen} transparent animationType="slide" onRequestClose={() => setIsScheduleModalOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#e2e8f0' : cardBorder, maxHeight: '92%' }]}>
            <View style={styles.modalHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.modalTitle, { color: textColor }]}>📅 Edit & Manage Crop Schedule</Text>
                <Text style={styles.modalSub}>
                  {selectedFarm?.fieldName} ({selectedFarm?.cropName})
                </Text>
              </View>
              <TouchableOpacity style={[styles.closeBtn, { backgroundColor: isLight ? '#f1f5f9' : innerBg }]} onPress={() => setIsScheduleModalOpen(false)}>
                <Ionicons name="close" size={20} color={subTextColor} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingVertical: 8 }}>
              <View style={styles.infoBanner}>
                <Ionicons name="information-circle" size={16} color="#15803d" />
                <Text style={styles.infoBannerText}>
                  Today&apos;s Date (<Text style={{ fontFamily: FONT.bold }}>{formatDateStr(new Date())}</Text>) is counted as <Text style={{ fontFamily: FONT.bold }}>Day 1</Text>. All following days are calculated automatically from today.
                </Text>
              </View>

              {/* Assign Template Dropdown */}
              <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: textColor }}>
                Assign Template:
              </Text>
              <View style={{ position: 'relative', zIndex: 20 }}>
                <TouchableOpacity
                  style={[
                    styles.singleLineInput,
                    {
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      backgroundColor: isLight ? '#f8fafc' : innerBg,
                      borderColor: selectedTemplateForAssign ? theme.primary : (isLight ? '#cbd5e1' : cardBorder),
                    },
                  ]}
                  activeOpacity={0.85}
                  onPress={() => setIsTemplateDropdownOpen((prev) => !prev)}
                >
                  <Text style={{ fontSize: 13, fontFamily: FONT.semiBold, color: selectedTemplateForAssign ? textColor : subTextColor, flex: 1 }} numberOfLines={1}>
                    {selectedTemplateForAssign
                      ? `${selectedTemplateForAssign.templateName}${selectedTemplateForAssign.targetCrop ? ` (${selectedTemplateForAssign.targetCrop})` : ''}`
                      : 'Select a schedule template...'}
                  </Text>
                  <Ionicons name={isTemplateDropdownOpen ? 'chevron-up' : 'chevron-down'} size={18} color={subTextColor} />
                </TouchableOpacity>

                {isTemplateDropdownOpen && (
                  <View
                    style={{
                      marginTop: 4,
                      borderRadius: RADIUS.md,
                      borderWidth: 1,
                      borderColor: isLight ? '#cbd5e1' : cardBorder,
                      backgroundColor: isLight ? '#ffffff' : cardBg,
                      maxHeight: 200,
                      overflow: 'hidden',
                    }}
                  >
                    <ScrollView nestedScrollEnabled showsVerticalScrollIndicator>
                      {templates.map((tpl) => {
                        const isSelected = selectedTemplateForAssign?.id === tpl.id;
                        return (
                          <TouchableOpacity
                            key={tpl.id}
                            style={{
                              paddingHorizontal: 12,
                              paddingVertical: 10,
                              borderBottomWidth: 1,
                              borderBottomColor: isLight ? '#f1f5f9' : 'rgba(255,255,255,0.06)',
                              backgroundColor: isSelected ? `${theme.primary}18` : 'transparent',
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                            }}
                            onPress={() => {
                              handlePickTemplateToPopulate(tpl);
                              setIsTemplateDropdownOpen(false);
                            }}
                          >
                            <View style={{ flex: 1 }}>
                              <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: isSelected ? theme.primary : textColor }}>
                                {tpl.templateName}
                              </Text>
                              {tpl.targetCrop ? (
                                <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: subTextColor }}>
                                  Crop: {tpl.targetCrop} • {tpl.tasks.length} steps
                                </Text>
                              ) : null}
                            </View>
                            {isSelected && <Ionicons name="checkmark-circle" size={16} color={theme.primary} />}
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                  </View>
                )}
              </View>

              {selectedTemplateForAssign && (
                <View
                  style={{
                    padding: 10,
                    borderRadius: RADIUS.md,
                    backgroundColor: isLight ? '#f0fdf4' : 'rgba(16, 185, 129, 0.1)',
                    borderWidth: 1,
                    borderColor: isLight ? '#bbf7d0' : 'rgba(16, 185, 129, 0.3)',
                  }}
                >
                  <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: isLight ? '#15803d' : '#34d399', marginBottom: 2 }}>
                    Template Description:
                  </Text>
                  <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: isLight ? '#334155' : '#e2e8f0', lineHeight: 17 }}>
                    {selectedTemplateForAssign.description || 'No description added for this template.'}
                  </Text>
                </View>
              )}

              {/* Daywise Schedule Entries List with Edit, Add & Remove Controls */}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
                <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: textColor }}>
                  Crop Schedule Daywise Entries ({editingScheduleItems.length}):
                </Text>
                <TouchableOpacity style={styles.addEntryBtn} onPress={handleAddScheduleEntryRow}>
                  <Ionicons name="add-circle" size={15} color="#16a34a" />
                  <Text style={styles.addEntryBtnText}>+ Add Entry</Text>
                </TouchableOpacity>
              </View>

              {editingScheduleItems.map((item, idx) => {
                const todayZero = new Date();
                todayZero.setHours(0, 0, 0, 0);

                const plantDateObj = new Date(todayZero);
                const dayNum = parseInt(item.dayNumber, 10) || 1;
                const taskDateObj = calculateTaskDateObj(plantDateObj, dayNum);
                taskDateObj.setHours(0, 0, 0, 0);
                const isPastDate = false;
                const calcDateStr = formatDateStr(taskDateObj);
                const query = item.taskTitle.trim().toLowerCase();
                const doseSuggestions = query
                  ? (itemTemplatesForSearch ?? [])
                      .filter(
                        (t) =>
                          t.item.toLowerCase().includes(query) ||
                          (t.alternative1 || '').toLowerCase().includes(query) ||
                          (t.alternative2 || '').toLowerCase().includes(query),
                      )
                      .slice(0, 6)
                  : [];

                return (
                  <View key={item.id || idx} style={[styles.entryRowCard, { backgroundColor: isLight ? '#ffffff' : innerBg, borderColor: isLight ? '#e2e8f0' : cardBorder }, isPastDate && { backgroundColor: isLight ? '#f8fafc' : 'rgba(255,255,255,0.04)', borderColor: isLight ? '#cbd5e1' : cardBorder, opacity: 0.85 }]}>
                    {isPastDate ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 6, backgroundColor: isLight ? '#f1f5f9' : 'rgba(255,255,255,0.06)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, alignSelf: 'flex-start' }}>
                        <Ionicons name="lock-closed" size={11} color={subTextColor} />
                        <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: subTextColor }}>🔒 Read Only (Past Date - Cannot Edit)</Text>
                      </View>
                    ) : null}

                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <View style={{ width: 52 }}>
                        <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: subTextColor, marginBottom: 2 }}>
                          Day #
                        </Text>
                        <TextInput
                          style={[styles.singleLineInput, { textAlign: 'center', fontWeight: 'bold', color: isPastDate ? subTextColor : theme.primary, backgroundColor: isLight ? '#f8fafc' : innerBg, borderColor: isLight ? '#cbd5e1' : cardBorder }]}
                          value={item.dayNumber}
                          onChangeText={(val) => !isPastDate && handleUpdateScheduleEntryRow(item.id, 'dayNumber', val)}
                          keyboardType="numeric"
                          editable={!isPastDate}
                        />
                      </View>

                      <View style={{ width: 110 }}>
                        <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: subTextColor, marginBottom: 2 }}>
                          Task
                        </Text>
                        <TouchableOpacity
                          style={[styles.taskPickerBtn, { backgroundColor: isLight ? '#f8fafc' : innerBg, borderColor: isLight ? '#cbd5e1' : cardBorder }, isPastDate && { opacity: 0.7 }]}
                          activeOpacity={isPastDate ? 1 : 0.8}
                          disabled={isPastDate}
                          onPress={() => !isPastDate && setActiveTaskPickerRow({ source: 'SCHEDULE', idOrIdx: item.id })}
                        >
                          <Text style={[styles.taskPickerBtnText, { color: textColor }, isPastDate && { color: subTextColor }]} numberOfLines={1}>
                            {item.taskType || 'Select Task'}
                          </Text>
                          <Ionicons name="chevron-down" size={12} color={subTextColor} />
                        </TouchableOpacity>
                      </View>

                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 }}>
                          <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: subTextColor }}>
                            Activity / Dose Item:
                          </Text>
                          <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: isPastDate ? '#dc2626' : '#15803d' }}>
                            📅 {calcDateStr} {isPastDate ? '(Past)' : ''}
                          </Text>
                        </View>

                        <TextInput
                          style={[styles.singleLineInput, { backgroundColor: isLight ? '#f8fafc' : innerBg, borderColor: isLight ? '#cbd5e1' : cardBorder, color: textColor }, isPastDate && { opacity: 0.7 }]}
                          value={item.taskTitle}
                          onChangeText={(val) => !isPastDate && handleUpdateScheduleEntryRow(item.id, 'taskTitle', val)}
                          placeholder={isPastDate ? 'Locked (Past Date)' : 'Type to search Dose Items...'}
                          placeholderTextColor={subTextColor}
                          editable={!isPastDate}
                        />
                      </View>

                      {isPastDate ? (
                        <View style={[styles.removeEntryBtn, { backgroundColor: isLight ? '#e2e8f0' : innerBg }]}>
                          <Ionicons name="lock-closed" size={14} color={subTextColor} />
                        </View>
                      ) : (
                        <TouchableOpacity
                          style={styles.removeEntryBtn}
                          onPress={() => handleRemoveScheduleEntryRow(item.id)}
                        >
                          <Ionicons name="trash-outline" size={16} color="#dc2626" />
                        </TouchableOpacity>
                      )}
                    </View>

                    {!isPastDate && doseSuggestions.length > 0 ? (
                      <View style={styles.itemSuggestBox}>
                        {doseSuggestions.map((s) => (
                          <TouchableOpacity
                            key={s.id}
                            style={styles.itemSuggestRow}
                            onPress={() => {
                              const composed = s.dose ? `${s.item} (${s.dose})` : s.item;
                              handleAddScheduleEntryItem(item.id, composed);
                            }}
                          >
                            <Ionicons name="add-circle-outline" size={14} color={theme.primary} />
                            <Text style={styles.itemSuggestText}>
                              {s.item}
                              {s.dose ? <Text style={styles.itemSuggestDose}> · {s.dose}</Text> : null}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    ) : null}

                    {item.items.length > 0 ? (
                      <View style={styles.itemChipRow}>
                        {item.items.map((it, itemIdx) => (
                          <View key={itemIdx} style={[styles.itemChip, isPastDate && { backgroundColor: '#e2e8f0', borderColor: '#cbd5e1' }]}>
                            <Text style={[styles.itemChipText, isPastDate && { color: '#64748b' }]}>{it}</Text>
                            {!isPastDate ? (
                              <TouchableOpacity onPress={() => handleRemoveScheduleEntryItem(item.id, itemIdx)}>
                                <Ionicons name="close-circle" size={14} color="#94a3b8" />
                              </TouchableOpacity>
                            ) : null}
                          </View>
                        ))}
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </ScrollView>

            <TouchableOpacity
              style={[styles.modalSubmitBtn, { backgroundColor: theme.primary, marginTop: 10 }]}
              activeOpacity={0.85}
              onPress={handleApplyTemplateToFarm}
            >
              <Ionicons name="checkmark-circle" size={18} color="#ffffff" />
              <Text style={styles.modalSubmitBtnText}>✔️ Save & Update Crop Schedule</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* MAKE NEW TEMPLATE MODAL */}
      <Modal visible={isMakeTemplateModalOpen} transparent animationType="slide" onRequestClose={() => setIsMakeTemplateModalOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#e2e8f0' : cardBorder, maxHeight: '90%' }]}>
            <View style={styles.modalHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.modalTitle, { color: textColor }]}>{editingTemplateId ? '✏️ Edit Schedule Template' : '🛠️ Make Schedule Template'}</Text>
                <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: subTextColor, marginTop: 2 }}>
                  {editingTemplateId ? 'Update daywise tasks for this template' : 'Create daywise tasks (e.g. Day 1, 5, 8, 15...) for any crop name'}
                </Text>
              </View>
              <TouchableOpacity style={[styles.closeBtn, { backgroundColor: isLight ? '#f1f5f9' : innerBg }]} onPress={() => { setIsMakeTemplateModalOpen(false); setEditingTemplateId(null); }}>
                <Ionicons name="close" size={20} color={subTextColor} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[styles.quickAddDoseItemBtn, { borderColor: theme.primary }]}
              activeOpacity={0.85}
              onPress={() => setIsQuickAddDoseItemOpen(true)}
            >
              <Ionicons name="add-circle" size={15} color={theme.primary} />
              <Text style={[styles.quickAddDoseItemBtnText, { color: theme.primary }]}>+ Add New Dose Item to Library</Text>
            </TouchableOpacity>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 8 }}>
              <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: textColor }}>
                Template Name *
              </Text>
              <TextInput
                style={[styles.singleLineInput, { backgroundColor: isLight ? '#f8fafc' : innerBg, borderColor: isLight ? '#cbd5e1' : cardBorder, color: textColor }]}
                value={newTemplateName}
                onChangeText={setNewTemplateName}
                placeholder="e.g. Dutch Rose Spray & Fertilizer Plan"
                placeholderTextColor={subTextColor}
              />

              <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: textColor }}>
                Template Description
              </Text>
              <TextInput
                style={[styles.singleLineInput, { minHeight: 68, textAlignVertical: 'top', backgroundColor: isLight ? '#f8fafc' : innerBg, borderColor: isLight ? '#cbd5e1' : cardBorder, color: textColor }]}
                value={newTemplateDescription}
                onChangeText={setNewTemplateDescription}
                multiline
                placeholder="Describe when and how to use this schedule template..."
                placeholderTextColor={subTextColor}
              />


              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
                <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: textColor }}>
                  Daywise Tasks (1, 5, 8...) *
                </Text>
                <TouchableOpacity style={styles.addTaskRowBtn} onPress={handleAddTaskRow}>
                  <Ionicons name="add" size={14} color="#16a34a" />
                  <Text style={styles.addTaskRowBtnText}>+ Add Day Task</Text>
                </TouchableOpacity>
              </View>

              {newTemplateTasks.map((taskRow, idx) => {
                const query = taskRow.taskTitle.trim().toLowerCase();
                const suggestions = query
                  ? (itemTemplatesForSearch ?? [])
                      .filter(
                        (t) =>
                          t.item.toLowerCase().includes(query) ||
                          (t.alternative1 || '').toLowerCase().includes(query) ||
                          (t.alternative2 || '').toLowerCase().includes(query),
                      )
                      .slice(0, 6)
                  : [];
                return (
                  <View key={idx} style={[styles.entryRowCard, { backgroundColor: isLight ? '#ffffff' : innerBg, borderColor: isLight ? '#e2e8f0' : cardBorder }]}>
                    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                      <View style={{ width: 52 }}>
                        <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: subTextColor, marginBottom: 2 }}>
                          Day #
                        </Text>
                        <TextInput
                          style={[styles.singleLineInput, { textAlign: 'center', fontWeight: 'bold', color: theme.primary, backgroundColor: isLight ? '#f8fafc' : innerBg, borderColor: isLight ? '#cbd5e1' : cardBorder }]}
                          value={taskRow.dayNumber}
                          onChangeText={(val) => {
                            const updated = [...newTemplateTasks];
                            updated[idx].dayNumber = val;
                            setNewTemplateTasks(updated);
                          }}
                          placeholder="Day"
                          placeholderTextColor={subTextColor}
                          keyboardType="numeric"
                        />
                      </View>
                      <View style={{ width: 110 }}>
                        <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: subTextColor, marginBottom: 2 }}>
                          Task
                        </Text>
                        <TouchableOpacity
                          style={[styles.taskPickerBtn, { backgroundColor: isLight ? '#f8fafc' : innerBg, borderColor: isLight ? '#cbd5e1' : cardBorder }]}
                          activeOpacity={0.8}
                          onPress={() => setActiveTaskPickerRow({ source: 'TEMPLATE', idOrIdx: idx })}
                        >
                          <Text style={[styles.taskPickerBtnText, { color: textColor }]} numberOfLines={1}>
                            {taskRow.taskType || 'Select Task'}
                          </Text>
                          <Ionicons name="chevron-down" size={12} color={subTextColor} />
                        </TouchableOpacity>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: subTextColor, marginBottom: 2 }}>
                          Activity / Dose Item
                        </Text>
                        <TextInput
                          style={[styles.singleLineInput, { backgroundColor: isLight ? '#f8fafc' : innerBg, borderColor: isLight ? '#cbd5e1' : cardBorder, color: textColor }]}
                          value={taskRow.taskTitle}
                          onChangeText={(val) => {
                            const updated = [...newTemplateTasks];
                            updated[idx].taskTitle = val;
                            setNewTemplateTasks(updated);
                          }}
                          placeholder={`Type to search Dose Items...`}
                          placeholderTextColor={subTextColor}
                        />
                      </View>
                      <TouchableOpacity
                        style={styles.removeEntryBtn}
                        onPress={() => {
                          tap();
                          setNewTemplateTasks((prev) => prev.filter((_, i) => i !== idx));
                        }}
                      >
                        <Ionicons name="trash-outline" size={16} color="#dc2626" />
                      </TouchableOpacity>
                    </View>

                    {suggestions.length > 0 ? (
                      <View style={[styles.itemSuggestBox, { backgroundColor: isLight ? '#f8fafc' : innerBg, borderColor: isLight ? '#e2e8f0' : cardBorder }]}>
                        {suggestions.map((s) => (
                          <TouchableOpacity
                            key={s.id}
                            style={[styles.itemSuggestRow, { borderBottomColor: isLight ? '#eef2f7' : cardBorder }]}
                            onPress={() => {
                              tap();
                              const composed = s.dose ? `${s.item} (${s.dose})` : s.item;
                              const updated = [...newTemplateTasks];
                              updated[idx] = { ...updated[idx], items: [...updated[idx].items, composed], taskTitle: '' };
                              setNewTemplateTasks(updated);
                            }}
                          >
                            <Ionicons name="add-circle-outline" size={14} color={theme.primary} />
                            <Text style={[styles.itemSuggestText, { color: textColor }]}>
                              {s.item}
                              {s.dose ? <Text style={[styles.itemSuggestDose, { color: subTextColor }]}> · {s.dose}</Text> : null}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    ) : null}

                    {taskRow.items.length > 0 ? (
                      <View style={styles.itemChipRow}>
                        {taskRow.items.map((it, itemIdx) => (
                          <View key={itemIdx} style={[styles.itemChip, { backgroundColor: isLight ? '#f0fdf4' : 'rgba(16, 185, 129, 0.15)', borderColor: isLight ? '#bbf7d0' : 'rgba(16, 185, 129, 0.35)' }]}>
                            <Text style={[styles.itemChipText, { color: isLight ? '#15803d' : '#34d399' }]}>{it}</Text>
                            <TouchableOpacity
                              onPress={() => {
                                tap();
                                const updated = [...newTemplateTasks];
                                updated[idx] = { ...updated[idx], items: updated[idx].items.filter((_, i) => i !== itemIdx) };
                                setNewTemplateTasks(updated);
                              }}
                            >
                              <Ionicons name="close-circle" size={14} color={subTextColor} />
                            </TouchableOpacity>
                          </View>
                        ))}
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </ScrollView>

            <TouchableOpacity
              style={[styles.modalSubmitBtn, { backgroundColor: theme.primary, marginTop: 10 }]}
              activeOpacity={0.85}
              onPress={handleSaveNewTemplate}
            >
              <Ionicons name="checkmark-circle" size={18} color="#ffffff" />
              <Text style={styles.modalSubmitBtnText}>{editingTemplateId ? '✔️ Update Template' : 'Save Template to Library'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <QuickAddDoseItemModal
        visible={isQuickAddDoseItemOpen}
        onClose={() => setIsQuickAddDoseItemOpen(false)}
        themeColor={theme.primary}
      />

      {/* TASK TYPE PICKER MODAL */}
      <Modal
        visible={activeTaskPickerRow !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setActiveTaskPickerRow(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.taskPickerModalCard, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#e2e8f0' : cardBorder }]}>
            <View style={styles.modalHeaderRow}>
              <Text style={[styles.modalTitle, { color: textColor }]}>📋 Select Task Type</Text>
              <TouchableOpacity style={[styles.closeBtn, { backgroundColor: isLight ? '#f1f5f9' : innerBg }]} onPress={() => setActiveTaskPickerRow(null)}>
                <Ionicons name="close" size={18} color={subTextColor} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={{ gap: 8, paddingVertical: 8 }} showsVerticalScrollIndicator={false}>
              {taskCategories.map((cat) => {
                const isSelected =
                  activeTaskPickerRow?.source === 'SCHEDULE'
                    ? (editingScheduleItems || [])?.find((r) => r.id === activeTaskPickerRow.idOrIdx)?.taskType === cat
                    : newTemplateTasks[activeTaskPickerRow?.idOrIdx as number]?.taskType === cat;

                return (
                  <TouchableOpacity
                    key={cat}
                    style={[styles.taskOptionRow, { backgroundColor: isLight ? '#f8fafc' : innerBg, borderColor: isLight ? '#e2e8f0' : cardBorder }, isSelected && styles.taskOptionRowSelected]}
                    onPress={() => handleSelectTaskType(cat)}
                  >
                    <Ionicons
                      name={
                        cat === 'Spray'
                          ? 'water-outline'
                          : cat === 'Irrigation'
                          ? 'rainy-outline'
                          : cat === 'Drenching'
                          ? 'flask-outline'
                          : cat === 'Drip'
                          ? 'git-commit-outline'
                          : cat === 'Fertilizer'
                          ? 'leaf-outline'
                          : cat === 'Monitoring'
                          ? 'eye-outline'
                          : cat === 'Harvest'
                          ? 'basket-outline'
                          : 'ellipse-outline'
                      }
                      size={16}
                      color={isSelected ? theme.primary : subTextColor}
                    />
                    <Text style={[styles.taskOptionText, { color: textColor }, isSelected && { color: theme.primary, fontFamily: FONT.bold }]}>
                      {cat}
                    </Text>
                    {isSelected ? <Ionicons name="checkmark-circle" size={16} color={theme.primary} style={{ marginLeft: 'auto' }} /> : null}
                  </TouchableOpacity>
                );
              })}

              <TouchableOpacity
                style={styles.addCustomTaskBtn}
                onPress={() => setIsAddCustomTaskOpen(true)}
              >
                <Ionicons name="add-circle" size={16} color={theme.primary} />
                <Text style={styles.addCustomTaskBtnText}>+ Add New Task Type...</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ADD CUSTOM TASK TYPE MODAL */}
      <Modal
        visible={isAddCustomTaskOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setIsAddCustomTaskOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.customTaskModalCard, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#e2e8f0' : cardBorder }]}>
            <Text style={[styles.modalTitle, { color: textColor }]}>➕ Add New Task Type</Text>
            <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: subTextColor, marginVertical: 6 }}>
              Enter custom activity name (e.g. Weedicide, Soil Treatment, Pruning)
            </Text>
            <TextInput
              style={[styles.singleLineInput, { backgroundColor: isLight ? '#f8fafc' : innerBg, borderColor: isLight ? '#cbd5e1' : cardBorder, color: textColor }]}
              placeholder="e.g. Weedicide Spray"
              placeholderTextColor={subTextColor}
              value={customTaskName}
              onChangeText={setCustomTaskName}
            />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14, justifyContent: 'flex-end' }}>
              <TouchableOpacity
                style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: RADIUS.md, backgroundColor: isLight ? '#f1f5f9' : innerBg }}
                onPress={() => setIsAddCustomTaskOpen(false)}
              >
                <Text style={{ fontSize: 13, fontFamily: FONT.semiBold, color: subTextColor }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={{ paddingHorizontal: 16, paddingVertical: 9, borderRadius: RADIUS.md, backgroundColor: theme.primary }}
                onPress={handleAddCustomTaskType}
              >
                <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#ffffff' }}>Add & Select</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  hero: { paddingTop: 14, paddingBottom: 12, paddingHorizontal: SPACING.lg },
  heroTitle: { color: '#fff', fontSize: 17, fontFamily: FONT.extraBold, letterSpacing: -0.2 },
  heroSubtitle: { color: 'rgba(255,255,255,0.85)', fontSize: 11, fontFamily: FONT.medium, marginTop: 1 },
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.22)',
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    paddingVertical: 6,
    paddingHorizontal: 12,
    marginTop: 10,
  },
  statCard: { flex: 1, alignItems: 'center', gap: 1 },
  statDivider: { width: 1, height: 20, backgroundColor: 'rgba(255,255,255,0.25)' },
  statValue: { color: '#fff', fontSize: 14, fontFamily: FONT.extraBold, letterSpacing: -0.2 },
  statLabel: { color: 'rgba(255,255,255,0.85)', fontSize: 9.5, fontFamily: FONT.bold, textTransform: 'uppercase', letterSpacing: 0.2 },
  tabRow: { flexDirection: 'row', gap: 6, marginTop: 10 },
  tabChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 7,
    paddingHorizontal: 4,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(0, 0, 0, 0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
  tabChipActive: {
    backgroundColor: '#ffffff',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 2,
  },
  tabChipText: { fontSize: 11.5, fontFamily: FONT.bold, color: '#ffffff' },
  tabChipTextActive: { color: '#14532d', fontFamily: FONT.bold },
  list: { padding: SPACING.md, gap: 8, paddingBottom: SPACING.xl },
  emptyCenter: { alignItems: 'center', justifyContent: 'center', padding: 30, gap: 6 },
  emptyTitle: { fontSize: 14, fontFamily: FONT.bold, color: '#334155', textAlign: 'center' },
  emptySub: { fontSize: 11.5, fontFamily: FONT.medium, color: '#94a3b8', textAlign: 'center' },
  card: { backgroundColor: '#ffffff', borderRadius: RADIUS.md, borderWidth: 1, borderColor: '#e2e8f0', padding: 10, gap: 6 },
  cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  plotTitle: { fontSize: 14, fontFamily: FONT.bold, color: '#0f172a' },
  cropBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: RADIUS.xs },
  cropBadgeText: { fontSize: 10.5, fontFamily: FONT.bold },
  scheduledBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#dcfce7',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: '#86efac',
  },
  scheduledBadgeText: { fontSize: 9.5, fontFamily: FONT.bold, color: '#15803d' },
  noScheduleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#fef3c7',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: '#fde68a',
  },
  noScheduleBadgeText: { fontSize: 9.5, fontFamily: FONT.bold, color: '#b45309' },
  headerEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: RADIUS.pill,
  },
  headerEditText: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
    color: '#1d4ed8',
  },
  farmerHighlightBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    borderRadius: RADIUS.md,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginTop: 2,
    marginBottom: 2,
  },
  farmerHighlightName: {
    fontSize: 12.5,
    fontFamily: FONT.extraBold,
    color: '#1e40af',
  },
  farmerHighlightDot: {
    fontSize: 12,
    color: '#93c5fd',
    fontFamily: FONT.bold,
  },
  farmerHighlightLoc: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#0369a1',
  },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metaText: { fontSize: 11.5, color: '#64748b', fontFamily: FONT.medium },
  scheduleBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#f0fdf4',
    padding: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#bbf7d0',
    marginTop: 4,
  },
  scheduleBoxTitle: { fontSize: 10.5, fontFamily: FONT.bold, color: '#16a34a' },
  scheduleBoxText: { fontSize: 11.5, fontFamily: FONT.medium, color: '#15803d', marginTop: 2, lineHeight: 17 },
  noScheduleAlertBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#fffbeb',
    padding: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#fde68a',
    marginTop: 4,
  },
  noScheduleAlertText: { flex: 1, fontSize: 11, fontFamily: FONT.medium, color: '#b45309' },
  actionBtnRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  assignBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: RADIUS.md,
  },
  assignBtnText: { fontSize: 12, fontFamily: FONT.bold },
  templateHeaderCard: {
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.md,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  templateHeaderTitle: { fontSize: 13, fontFamily: FONT.extraBold, color: '#0f172a' },
  templateHeaderTag: {
    flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start',
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0',
    borderRadius: RADIUS.pill, paddingHorizontal: 7, paddingVertical: 2, marginTop: 3,
  },
  templateHeaderTagText: { fontSize: 9.5, fontFamily: FONT.bold, color: '#64748b' },
  makeTemplateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.primary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
  makeTemplateBtnText: { color: '#ffffff', fontSize: 12, fontFamily: FONT.bold },
  tplName: { fontSize: 14, fontFamily: FONT.bold, color: '#0f172a' },
  tplCrop: { fontSize: 11.5, fontFamily: FONT.medium, color: '#64748b', marginTop: 2 },
  tplCompactRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  taskCountBadge: { backgroundColor: '#f0fdf4', paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.pill, borderWidth: 1, borderColor: '#bbf7d0' },
  taskCountBadgeText: { fontSize: 10.5, fontFamily: FONT.bold, color: '#16a34a' },
  dayTasksContainer: { gap: 6, marginTop: 8 },
  dayTaskItem: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#f8fafc', padding: 8, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: '#e2e8f0' },
  dayPill: { backgroundColor: '#15803d', paddingHorizontal: 7, paddingVertical: 2, borderRadius: RADIUS.pill },
  dayPillText: { fontSize: 10, fontFamily: FONT.bold, color: '#ffffff' },
  dayTaskTitle: { fontSize: 12, fontFamily: FONT.medium, color: '#334155', flex: 1 },
  tplActionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    paddingTop: 8,
  },
  tplEditBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  tplEditBtnText: { fontSize: 12, fontFamily: FONT.bold, color: theme.primary },
  tplDeleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: RADIUS.md,
    backgroundColor: '#fff1f2',
    borderWidth: 1,
    borderColor: '#fecdd3',
  },
  tplDeleteBtnText: { fontSize: 12, fontFamily: FONT.bold, color: '#dc2626' },
  infoBanner: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#f0fdf4', padding: 10, borderRadius: RADIUS.md, borderWidth: 1, borderColor: '#bbf7d0' },
  infoBannerText: { flex: 1, fontSize: 11.5, fontFamily: FONT.medium, color: '#15803d' },
  templateChipQuick: { backgroundColor: '#f1f5f9', paddingHorizontal: 8, paddingVertical: 6, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: '#e2e8f0' },
  templateChipQuickText: { fontSize: 11, fontFamily: FONT.bold, color: '#334155' },
  addEntryBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#f0fdf4', paddingHorizontal: 8, paddingVertical: 4, borderRadius: RADIUS.xs, borderWidth: 1, borderColor: '#bbf7d0' },
  addEntryBtnText: { fontSize: 11, fontFamily: FONT.bold, color: '#16a34a' },
  entryRowCard: { backgroundColor: '#ffffff', borderRadius: RADIUS.md, padding: 8, borderWidth: 1, borderColor: '#e2e8f0' },
  removeEntryBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#fff1f2', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#fecdd3' },
  itemSuggestBox: { marginTop: 6, borderWidth: 1, borderColor: '#e2e8f0', borderRadius: RADIUS.md, overflow: 'hidden', backgroundColor: '#f8fafc' },
  itemSuggestRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 10, borderBottomWidth: 1, borderBottomColor: '#eef2f7' },
  itemSuggestText: { fontSize: 12.5, fontFamily: FONT.semiBold, color: '#0f172a' },
  itemSuggestDose: { fontSize: 11, fontFamily: FONT.medium, color: '#64748b' },
  itemChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  itemChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  itemChipText: { fontSize: 11.5, fontFamily: FONT.semiBold, color: '#15803d' },
  addTaskRowBtn: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 8, paddingVertical: 4, borderRadius: RADIUS.xs, backgroundColor: '#f0fdf4', borderWidth: 1, borderColor: '#bbf7d0' },
  addTaskRowBtnText: { fontSize: 11, fontFamily: FONT.bold, color: '#16a34a' },
  quickAddDoseItemBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderRadius: RADIUS.md,
    paddingVertical: 9,
    marginBottom: 10,
  },
  quickAddDoseItemBtnText: { fontSize: 12.5, fontFamily: FONT.bold },
  singleLineInput: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 8, fontSize: 13, color: '#0f172a' },
  auditItemCard: { backgroundColor: '#ffffff', borderRadius: RADIUS.md, padding: 10, borderWidth: 1, borderColor: '#cbd5e1', gap: 4 },
  auditTaskTitle: { fontSize: 12.5, fontFamily: FONT.medium, color: '#0f172a', marginTop: 2 },
  doneChip: { backgroundColor: '#dcfce7', paddingHorizontal: 6, paddingVertical: 2, borderRadius: RADIUS.xs },
  doneChipText: { fontSize: 9.5, fontFamily: FONT.bold, color: '#15803d' },
  skipChip: { backgroundColor: '#fffbeb', paddingHorizontal: 6, paddingVertical: 2, borderRadius: RADIUS.xs },
  skipChipText: { fontSize: 9.5, fontFamily: FONT.bold, color: '#b45309' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  modalCard: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    ...premiumShadow('#000000', 'lg'),
  },
  modalHeaderRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  modalTitle: { fontSize: 16, fontFamily: FONT.extraBold, color: '#0f172a' },
  modalSub: { fontSize: 12, fontFamily: FONT.bold, color: '#16a34a', marginTop: 2 },
  closeBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#f1f5f9', alignItems: 'center', justifyContent: 'center' },
  modalSubmitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
  },
  modalSubmitBtnText: { color: '#ffffff', fontFamily: FONT.bold, fontSize: 13.5 },
  taskPickerBtn: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: RADIUS.md,
    paddingHorizontal: 8,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  taskPickerBtnText: {
    fontSize: 11.5,
    fontFamily: FONT.semiBold,
    color: '#0f172a',
    flex: 1,
  },
  taskPickerModalCard: {
    width: '100%',
    maxWidth: 360,
    maxHeight: '75%',
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    ...premiumShadow('#000000', 'lg'),
  },
  taskOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  taskOptionRowSelected: {
    backgroundColor: '#f0fdf4',
    borderColor: '#bbf7d0',
  },
  taskOptionText: {
    fontSize: 13,
    fontFamily: FONT.medium,
    color: '#334155',
  },
  addCustomTaskBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: '#bbf7d0',
    backgroundColor: '#f0fdf4',
    marginTop: 4,
  },
  addCustomTaskBtnText: {
    fontSize: 12.5,
    fontFamily: FONT.bold,
    color: '#16a34a',
  },
  customTaskModalCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    ...premiumShadow('#000000', 'lg'),
  },
});

export default ScheduleScreen;
