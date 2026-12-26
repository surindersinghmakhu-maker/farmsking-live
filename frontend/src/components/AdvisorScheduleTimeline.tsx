import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from '@/src/utils/haptics';
import { Platform } from 'react-native';
import { RoleThemes } from '@/constants/Colors';
import { DatePickerField } from '@/src/components/DatePickerField';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { useAuth } from '@/src/store/auth-context';
import { useBulkCreateSchedules, useDeleteSchedule, useSchedulesForCropCycle, useUpdateSchedule } from '@/src/hooks/useCropActivitySchedules';
import { useMySprayItemTemplates } from '@/src/hooks/useSprayItemTemplates';
import { QuickAddDoseItemModal } from '@/src/components/QuickAddDoseItemModal';
import { formatPrescribedDoseSummary } from '@/src/utils/doseCalculator';
import { DEFAULT_TASK_METHODS, findTaskMethod, loadTaskMethods, saveTaskMethods, TaskMethodItem } from '@/src/utils/taskMethods';
import { AdvisoryTemplate, DEFAULT_ADVISORY_TEMPLATES, loadAdvisoryTemplates } from '@/src/utils/advisoryTemplates';
import { ActivityType, CropActivitySchedule } from '@/src/types/api';

const theme = RoleThemes.FARM_ADVISOR;

const tap = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};

const METHOD_CATEGORY_OPTIONS: { value: ActivityType; label: string }[] = [
  { value: 'SPRAY', label: 'Spray / Drenching' },
  { value: 'FERTILIZER', label: 'Fertilizer / Soil' },
  { value: 'IRRIGATION', label: 'Water / Fertigation' },
  { value: 'MONITORING', label: 'Monitoring' },
  { value: 'HARVEST', label: 'Harvest' },
  { value: 'OTHER', label: 'Other' },
];

type RowStatus = 'DONE_ON_TIME' | 'DONE_LATE' | 'SKIPPED' | 'DELAYED' | 'TODAY' | 'UPCOMING';

const STATUS_META: Record<RowStatus, { label: string; color: string; bg: string; border: string; icon: keyof typeof Ionicons.glyphMap }> = {
  DONE_ON_TIME: { label: 'Completed', color: '#15803d', bg: '#f0fdf4', border: '#bbf7d0', icon: 'checkmark-circle' },
  DONE_LATE: { label: 'Late', color: '#2563eb', bg: '#eff6ff', border: '#bfdbfe', icon: 'time' },
  SKIPPED: { label: 'Skipped', color: '#dc2626', bg: '#fef2f2', border: '#fecaca', icon: 'close-circle' },
  DELAYED: { label: 'Late', color: '#2563eb', bg: '#eff6ff', border: '#bfdbfe', icon: 'alert-circle' },
  TODAY: { label: 'Today', color: '#0f172a', bg: '#f8fafc', border: '#cbd5e1', icon: 'today' },
  UPCOMING: { label: 'Upcoming', color: '#0f172a', bg: '#f8fafc', border: '#cbd5e1', icon: 'ellipse-outline' },
};

function toLocalDateStr(input: Date | string): string {
  if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}/.test(input) && input.includes('T00:00:00')) {
    return input.slice(0, 10);
  }
  const d = typeof input === 'string' ? new Date(input) : input;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function classify(task: CropActivitySchedule): RowStatus {
  const scheduled = new Date(task.scheduledDate);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  scheduled.setHours(0, 0, 0, 0);

  if (task.status === 'SKIPPED') return 'SKIPPED';
  if (task.status === 'COMPLETED') {
    const completed = task.completedAt ? new Date(task.completedAt) : null;
    if (completed) completed.setHours(0, 0, 0, 0);
    return completed && completed > scheduled ? 'DONE_LATE' : 'DONE_ON_TIME';
  }
  // PENDING / OVERDUE
  if (scheduled < today) return 'DELAYED';
  if (scheduled.getTime() === today.getTime()) return 'TODAY';
  return 'UPCOMING';
}

interface AdvisorScheduleTimelineProps {
  cropCycleId: string;
  cropName?: string;
  farmerName?: string;
  sowingDate?: string | null;
  sprayTankSizeL?: number | null;
  cropArea?: number | string | null;
  cropAreaUnit?: string | null;
}

/** "Full Plot Timeline & Activity Audit" — real CropActivitySchedule rows, color-coded, plus quick add & edit task options. */
export function AdvisorScheduleTimeline({
  cropCycleId,
  cropName,
  farmerName,
  sprayTankSizeL,
  cropArea,
  cropAreaUnit,
}: AdvisorScheduleTimelineProps) {
  const { user } = useAuth();
  const doctorKey = user?.kingId || user?.id || null;
  const { data: tasks, isLoading } = useSchedulesForCropCycle(cropCycleId);
  const bulkCreate = useBulkCreateSchedules();
  const updateSchedule = useUpdateSchedule();
  const deleteSchedule = useDeleteSchedule();
  const { data: itemTemplatesForSearch } = useMySprayItemTemplates();

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<CropActivitySchedule | null>(null);

  const [isQuickAddDoseOpen, setIsQuickAddDoseOpen] = useState(false);
  const [activityType, setActivityType] = useState<ActivityType>('SPRAY');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [scheduledDate, setScheduledDate] = useState(toLocalDateStr(new Date()));
  const [scheduleInputMode, setScheduleInputMode] = useState<'DATE' | 'DAY'>('DATE');
  const [scheduleDayNumber, setScheduleDayNumber] = useState('0');
  const [error, setError] = useState<string | null>(null);
  const TASK_UNITS = ['ml', 'L', 'gm', 'kg', 'ml/L', 'gm/L', 'kg/Acre'] as const;
  type TaskUnit = (typeof TASK_UNITS)[number];
  const [selectedTaskItems, setSelectedTaskItems] = useState<Array<{ id: string; item: string; qty: string; unit: TaskUnit }>>([]);
  const [itemSearchQuery, setItemSearchQuery] = useState('');
  const [showItemPicker, setShowItemPicker] = useState(false);

  const [taskMethods, setTaskMethods] = useState<TaskMethodItem[]>(DEFAULT_TASK_METHODS);
  const [isMethodModalOpen, setIsMethodModalOpen] = useState(false);
  const [editingMethod, setEditingMethod] = useState<TaskMethodItem | null>(null);
  const [methodName, setMethodName] = useState('');
  const [methodActivityType, setMethodActivityType] = useState<ActivityType>('SPRAY');
  const [methodVideoUrl, setMethodVideoUrl] = useState('');
  const [methodTips, setMethodTips] = useState('');
  const [methodError, setMethodError] = useState<string | null>(null);
  const [isHowToOpen, setIsHowToOpen] = useState(false);
  const [howToSelectedId, setHowToSelectedId] = useState<string | null>(null);
  const [isApplyTplOpen, setIsApplyTplOpen] = useState(false);
  const [advisoryTemplates, setAdvisoryTemplates] = useState<AdvisoryTemplate[]>(DEFAULT_ADVISORY_TEMPLATES);
  const [selectedTpl, setSelectedTpl] = useState<AdvisoryTemplate | null>(null);
  const [tplApplyError, setTplApplyError] = useState<string | null>(null);

  useEffect(() => {
    loadTaskMethods().then(setTaskMethods);
    loadAdvisoryTemplates(doctorKey).then(setAdvisoryTemplates);
  }, [doctorKey]);

  const addDaysStr = (dayNum: number): string => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + Math.max(0, dayNum));
    return toLocalDateStr(d);
  };

  const handleApplySelectedTemplate = async () => {
    if (!selectedTpl || selectedTpl.tasks.length === 0) {
      setTplApplyError('Select a template with at least 1 task.');
      return;
    }
    setTplApplyError(null);
    const items = selectedTpl.tasks.map((t) => ({
      activityType: (t.activityType || 'SPRAY') as ActivityType,
      title: t.taskTitle || t.taskType || 'Task',
      description: t.description || undefined,
      scheduledDate: addDaysStr(t.dayNumber),
    }));
    try {
      await bulkCreate.mutateAsync({ cropCycleId, items });
      setIsApplyTplOpen(false);
      setSelectedTpl(null);
    } catch (err: any) {
      setTplApplyError(err?.response?.data?.message ?? 'Could not apply template.');
    }
  };

  const openAddMethod = () => {
    setEditingMethod(null);
    setMethodName('');
    setMethodActivityType('SPRAY');
    setMethodVideoUrl('');
    setMethodTips('');
    setMethodError(null);
    setIsMethodModalOpen(true);
  };

  const openEditMethod = (m: TaskMethodItem) => {
    setEditingMethod(m);
    setMethodName(m.name);
    setMethodActivityType(m.activityType);
    setMethodVideoUrl(m.videoUrl || '');
    setMethodTips(m.tips || '');
    setMethodError(null);
    setIsMethodModalOpen(true);
  };

  const handleSaveMethod = async () => {
    const cleanName = methodName.trim();
    if (!cleanName) {
      setMethodError('Enter a method name.');
      return;
    }
    const nextItem: TaskMethodItem = {
      id: editingMethod ? editingMethod.id : `m_${Date.now()}`,
      name: cleanName,
      activityType: methodActivityType,
      videoUrl: methodVideoUrl.trim() || undefined,
      tips: methodTips.trim() || undefined,
      isDefault: editingMethod?.isDefault,
    };
    const nextList = editingMethod
      ? taskMethods.map((m) => (m.id === editingMethod.id ? nextItem : m))
      : [...taskMethods, nextItem];
    setTaskMethods(nextList);
    await saveTaskMethods(nextList);
    setTitle(cleanName);
    setActivityType(methodActivityType);
    setIsMethodModalOpen(false);
  };

  const handleDeleteMethod = async (id: string) => {
    const nextList = taskMethods.filter((m) => m.id !== id);
    if (nextList.length === 0) return;
    setTaskMethods(nextList);
    await saveTaskMethods(nextList);
    if (editingMethod?.id === id) setIsMethodModalOpen(false);
  };

  const query = title.trim().toLowerCase();
  const doseSuggestions = query
    ? (itemTemplatesForSearch ?? []).filter((t) => t.item.toLowerCase().includes(query) || (t.dose && t.dose.toLowerCase().includes(query))).slice(0, 5)
    : [];

  const toggleSelectTaskItem = (tpl: { id: string; item: string; dose?: string | null }) => {
    tap();
    setSelectedTaskItems((prev) => {
      const exists = prev.some((p) => p.id === tpl.id);
      if (exists) return prev.filter((p) => p.id !== tpl.id);
      const defaultUnit: TaskUnit = activityType === 'FERTILIZER' ? 'kg' : 'ml/L';
      return [...prev, { id: tpl.id, item: tpl.item, qty: '1', unit: defaultUnit }];
    });
  };

  const cycleTaskItemUnit = (id: string) => {
    tap();
    setSelectedTaskItems((prev) =>
      prev.map((row) => {
        if (row.id !== id) return row;
        const idx = TASK_UNITS.indexOf(row.unit);
        return { ...row, unit: TASK_UNITS[(idx + 1) % TASK_UNITS.length] };
      }),
    );
  };

  const resetForm = () => {
    setActivityType('SPRAY');
    setTitle('');
    setDescription('');
    setScheduledDate(toLocalDateStr(new Date()));
    setSelectedTaskItems([]);
    setItemSearchQuery('');
    setShowItemPicker(false);
    setError(null);
  };

  const handleAddTask = async () => {
    const itemsFormatted = selectedTaskItems
      .filter((x) => x.item.trim())
      .map((x) => `${x.item.trim()} (${(x.qty || '1').trim()} ${x.unit})`);
    const finalTitle =
      title.trim() ||
      (itemsFormatted.length > 2
        ? `${itemsFormatted.slice(0, 2).join(', ')} +${itemsFormatted.length - 2} more`
        : itemsFormatted.join(', '));

    if (!finalTitle) {
      setError('Enter a Task title or select Dose items.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(scheduledDate)) {
      setError('Enter the date as YYYY-MM-DD.');
      return;
    }
    const finalDescParts: string[] = [];
    if (itemsFormatted.length > 0) {
      finalDescParts.push(`Items: ${itemsFormatted.join(', ')}`);
    }
    if (description.trim()) {
      finalDescParts.push(description.trim());
    }
    const finalDescription = finalDescParts.join('\n') || undefined;

    try {
      await bulkCreate.mutateAsync({
        cropCycleId,
        items: [{ activityType, title: finalTitle, description: finalDescription, scheduledDate }],
      });
      resetForm();
      setIsAddOpen(false);
    } catch (err: any) {
      setError(err?.response?.data?.message ?? 'Could not add the task.');
    }
  };

  const openEditTask = (task: CropActivitySchedule) => {
    setEditingTask(task);
    setActivityType(task.activityType || 'SPRAY');
    setTitle(task.title || '');
    setDescription(task.description || '');
    setScheduledDate(toLocalDateStr(task.scheduledDate));
    setError(null);
    setIsEditOpen(true);
  };

  const handleSaveEditedTask = async () => {
    if (!editingTask) return;
    if (!title.trim()) {
      setError('Enter a Task / Activity title.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(scheduledDate)) {
      setError('Enter the date as YYYY-MM-DD.');
      return;
    }
    try {
      await updateSchedule.mutateAsync({
        id: editingTask.id,
        payload: { activityType, title: title.trim(), description: description.trim() || undefined, scheduledDate },
      });
      setIsEditOpen(false);
      setEditingTask(null);
      resetForm();
    } catch (err: any) {
      setError(err?.response?.data?.message ?? 'Could not update the task.');
    }
  };

  const handleDeleteTask = async () => {
    if (!editingTask) return;
    const doDelete = async () => {
      try {
        await deleteSchedule.mutateAsync(editingTask.id);
        setIsEditOpen(false);
        setEditingTask(null);
        resetForm();
      } catch (err: any) {
        setError(err?.response?.data?.message ?? 'Could not delete the task.');
      }
    };

    if (Platform.OS === 'web') {
      if (confirm(`Delete task "${editingTask.title}"?`)) {
        await doDelete();
      }
    } else {
      Alert.alert('Delete Task', `Are you sure you want to delete "${editingTask.title}"?`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: doDelete },
      ]);
    }
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.headerRow}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Ionicons name="search" size={14} color={theme.primary} />
          <Text style={styles.headerTitle}>Full Plot Timeline & Activity Audit</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          <TouchableOpacity
            style={[styles.addBtn, { backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#bfdbfe' }]}
            activeOpacity={0.85}
            onPress={() => {
              tap();
              const activeTask = (tasks || []).find((t) => t.status === 'PENDING' || t.status === 'OVERDUE') || tasks?.[0];
              const matched = findTaskMethod(taskMethods, title || activeTask?.title, activityType || activeTask?.activityType);
              setHowToSelectedId(matched?.id || taskMethods[0]?.id || null);
              setIsHowToOpen(true);
            }}
          >
            <Ionicons name="play-circle-outline" size={15} color="#1d4ed8" />
            <Text style={[styles.addBtnText, { color: '#1d4ed8' }]}>How to Use</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.addBtn, { backgroundColor: '#f0fdf4', borderWidth: 1, borderColor: '#86efac' }]}
            activeOpacity={0.85}
            onPress={() => {
              tap();
              loadAdvisoryTemplates(doctorKey).then((list) => {
                setAdvisoryTemplates(list);
                setSelectedTpl(list[0] || null);
              });
              setTplApplyError(null);
              setIsApplyTplOpen(true);
            }}
          >
            <Ionicons name="copy-outline" size={14} color="#15803d" />
            <Text style={[styles.addBtnText, { color: '#15803d' }]}>Apply Template</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.addBtn}
            activeOpacity={0.85}
            onPress={() => {
              tap();
              resetForm();
              setIsAddOpen(true);
            }}
          >
            <Ionicons name="add-circle" size={15} color="#ffffff" />
            <Text style={styles.addBtnText}>Add Task</Text>
          </TouchableOpacity>
        </View>
      </View>

      {isLoading ? (
        <ActivityIndicator color={theme.primary} style={{ marginVertical: 16 }} />
      ) : !tasks || tasks.length === 0 ? (
        <Text style={styles.emptyText}>No schedule tasks yet for this plot. Tap "Add Task" to create the first one.</Text>
      ) : (
        <View style={styles.table}>
          <View style={styles.tableHeaderRow}>
            <Text style={[styles.tableHeaderCell, styles.dateCol]}>Date</Text>
            <Text style={[styles.tableHeaderCell, styles.taskCol]}>Dose Items</Text>
            <Text style={[styles.tableHeaderCell, styles.statusCol]}>Status</Text>
            <Text style={[styles.tableHeaderCell, styles.actionsCol]}>Actions</Text>
          </View>
          {[...tasks]
            .sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime())
            .map((task) => {
              const status = classify(task);
              const meta = STATUS_META[status];
              const todayZero = new Date();
              todayZero.setHours(0, 0, 0, 0);
              const taskDate = new Date(task.scheduledDate);
              taskDate.setHours(0, 0, 0, 0);
              const isPastTask = taskDate.getTime() < todayZero.getTime() || task.status === 'COMPLETED' || task.status === 'SKIPPED';

              return (
                <View key={task.id} style={[styles.tableRow, { backgroundColor: meta.bg }]}>
                  <View style={styles.dateCol}>
                    <Text style={styles.dateText}>
                      {new Date(task.scheduledDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                    </Text>
                  </View>
                  <View style={styles.taskCol}>
                    <Text style={styles.taskTitle}>{task.title}</Text>
                    {task.status === 'COMPLETED' && task.completedAt ? (
                      <Text style={styles.metaText}>
                        Completed {new Date(task.completedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                      </Text>
                    ) : task.description ? (
                      <Text style={styles.metaText} numberOfLines={1}>{task.description}</Text>
                    ) : null}
                  </View>
                  <View style={styles.statusCol}>
                    <View style={[styles.remarksBadge, { borderColor: meta.border }]}>
                      <Ionicons name={meta.icon} size={11} color={meta.color} />
                      <Text style={[styles.remarksText, { color: meta.color }]}>{meta.label}</Text>
                    </View>
                  </View>
                  <View style={styles.actionsCol}>
                    {!isPastTask ? (
                      <TouchableOpacity
                        style={styles.editChipBtn}
                        activeOpacity={0.8}
                        onPress={() => {
                          tap();
                          openEditTask(task);
                        }}
                      >
                        <Ionicons name="pencil" size={11} color="#0284c7" />
                        <Text style={styles.editChipBtnText}>Edit</Text>
                      </TouchableOpacity>
                    ) : (
                      <View style={styles.lockedBadge}>
                        <Ionicons name="lock-closed" size={10} color="#64748b" />
                        <Text style={styles.lockedBadgeText}>Locked</Text>
                      </View>
                    )}
                  </View>
                </View>
              );
            })}
        </View>
      )}

      {/* Add Task Modal */}
      <Modal visible={isAddOpen} transparent animationType="slide" onRequestClose={() => setIsAddOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>Add Task</Text>
                <Text style={styles.modalSub}>
                  {cropName ? `🌾 ${cropName}` : ''} {farmerName ? `· 👨‍🌾 ${farmerName}` : ''}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setIsAddOpen(false)}>
                <Ionicons name="close-circle" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 6 }}>
              <View style={styles.labelHeaderRow}>
                <Text style={styles.label}>Task Method</Text>
                <TouchableOpacity
                  style={styles.quickAddDoseBtn}
                  activeOpacity={0.8}
                  onPress={openAddMethod}
                >
                  <Ionicons name="create-outline" size={13} color="#1d4ed8" />
                  <Text style={[styles.quickAddDoseBtnText, { color: '#1d4ed8' }]}>+ Add Method</Text>
                </TouchableOpacity>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8, paddingVertical: 4, paddingRight: 12 }}
              >
                {taskMethods.map((opt) => {
                  const selected = title.trim().toLowerCase() === opt.name.toLowerCase();
                  return (
                    <TouchableOpacity
                      key={opt.id}
                      activeOpacity={0.85}
                      onPress={() => {
                        setTitle(opt.name);
                        setActivityType(opt.activityType);
                      }}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        paddingHorizontal: 13,
                        paddingVertical: 8,
                        borderRadius: RADIUS.pill,
                        borderWidth: 1.5,
                        borderColor: selected ? theme.primary : '#cbd5e1',
                        backgroundColor: selected ? theme.primary : '#ffffff',
                        ...(selected ? premiumShadow(theme.primary, 'sm') : {}),
                      }}
                    >
                      <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: selected ? '#ffffff' : '#0f172a' }}>
                        {opt.name}
                      </Text>
                      {selected ? (
                        <TouchableOpacity
                          onPress={() => openEditMethod(opt)}
                          hitSlop={6}
                          style={{ marginLeft: 2 }}
                        >
                          <Ionicons name="pencil" size={11} color="#ffffff" />
                        </TouchableOpacity>
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Multi-Select Dose Items Picker (1-20 Items with Qty & Liquid/Weight Unit) */}
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => setShowItemPicker((v) => !v)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingHorizontal: 10,
                  paddingVertical: 9,
                  borderRadius: RADIUS.md,
                  backgroundColor: '#f0fdf4',
                  borderWidth: 1,
                  borderColor: '#86efac',
                }}
              >
                <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#15803d' }}>
                  🧪 Select Dose Items ({selectedTaskItems.length} selected)
                </Text>
                <Ionicons name={showItemPicker ? 'chevron-up' : 'chevron-down'} size={16} color="#15803d" />
              </TouchableOpacity>

              {showItemPicker ? (
                <View style={{ borderWidth: 1, borderColor: '#cbd5e1', borderRadius: RADIUS.md, padding: 8, gap: 6, backgroundColor: '#f8fafc', maxHeight: 210 }}>
                  <TextInput
                    style={[styles.input, { height: 36, marginBottom: 0, backgroundColor: '#ffffff' }]}
                    placeholder="Search items (e.g. NPK, Sulphur)..."
                    placeholderTextColor="#94a3b8"
                    value={itemSearchQuery}
                    onChangeText={setItemSearchQuery}
                  />
                  <ScrollView nestedScrollEnabled style={{ maxHeight: 150 }} contentContainerStyle={{ gap: 4 }}>
                    {(itemTemplatesForSearch ?? [])
                      .filter((t) => !itemSearchQuery.trim() || t.item.toLowerCase().includes(itemSearchQuery.trim().toLowerCase()))
                      .map((tpl) => {
                        const checked = selectedTaskItems.some((s) => s.id === tpl.id);
                        return (
                          <TouchableOpacity
                            key={tpl.id}
                            activeOpacity={0.8}
                            onPress={() => toggleSelectTaskItem(tpl)}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 8,
                              paddingVertical: 6,
                              paddingHorizontal: 8,
                              borderRadius: 6,
                              backgroundColor: checked ? '#dcfce7' : '#ffffff',
                              borderWidth: 1,
                              borderColor: checked ? '#16a34a' : '#e2e8f0',
                            }}
                          >
                            <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={17} color={checked ? '#16a34a' : '#64748b'} />
                            <Text style={{ flex: 1, fontSize: 12, fontFamily: checked ? FONT.bold : FONT.medium, color: '#0f172a' }} numberOfLines={1}>
                              {tpl.item}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                  </ScrollView>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => setIsQuickAddDoseOpen(true)}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 5,
                      paddingVertical: 8,
                      borderRadius: RADIUS.sm,
                      backgroundColor: '#eff6ff',
                      borderWidth: 1,
                      borderColor: '#bfdbfe',
                      marginTop: 2,
                    }}
                  >
                    <Ionicons name="add-circle" size={15} color="#1d4ed8" />
                    <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: '#1d4ed8' }}>
                      + Add Dose Item
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : null}

              {selectedTaskItems.length > 0 ? (
                <View style={{ gap: 5, borderWidth: 1, borderColor: '#e2e8f0', borderRadius: RADIUS.md, padding: 8, backgroundColor: '#ffffff' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text style={{ fontSize: 10.5, fontFamily: FONT.extraBold, color: '#475569' }}>Item</Text>
                    <Text style={{ fontSize: 10.5, fontFamily: FONT.extraBold, color: '#475569' }}>Qty · Tap Unit</Text>
                  </View>
                  {selectedTaskItems.map((row) => (
                    <View key={row.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={{ flex: 1, fontSize: 12, fontFamily: FONT.bold, color: '#0f172a' }} numberOfLines={1}>
                        {row.item}
                      </Text>
                      <TextInput
                        style={{ width: 54, height: 32, borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 6, textAlign: 'center', fontSize: 12, fontFamily: FONT.bold, color: '#0f172a', backgroundColor: '#f8fafc' }}
                        keyboardType="numeric"
                        value={row.qty}
                        onChangeText={(v) => setSelectedTaskItems((prev) => prev.map((p) => (p.id === row.id ? { ...p, qty: v } : p)))}
                        placeholder="1"
                      />
                      <TouchableOpacity
                        onPress={() => cycleTaskItemUnit(row.id)}
                        style={{ minWidth: 62, height: 32, borderRadius: 6, backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#93c5fd', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}
                      >
                        <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: '#1d4ed8' }}>{row.unit}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => toggleSelectTaskItem({ id: row.id, item: row.item })}>
                        <Ionicons name="close-circle" size={18} color="#ef4444" />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              ) : null}

              {doseSuggestions.length > 0 ? (
                <View style={styles.itemSuggestBox}>
                  {doseSuggestions.map((s) => (
                    <TouchableOpacity
                      key={s.id}
                      style={styles.itemSuggestRow}
                      onPress={() => {
                        tap();
                        const composed = s.dose ? `${s.item} (${s.dose})` : s.item;
                        setTitle(composed);
                        if (s.dose) {
                          const calc = formatPrescribedDoseSummary(s.dose, {
                            tankSizeL: sprayTankSizeL,
                            areaValue: cropArea,
                            areaUnit: cropAreaUnit,
                          });
                          if (calc && !description.trim()) {
                            setDescription(`Recommended: ${calc}`);
                          }
                        }
                      }}
                    >
                      <Ionicons name="flask-outline" size={14} color={theme.primary} />
                      <Text style={styles.itemSuggestText}>
                        {s.item}
                        {s.dose ? <Text style={styles.itemSuggestDose}> · {s.dose}</Text> : null}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              ) : null}

              <Text style={styles.label}>Description (optional)</Text>
              <TextInput
                style={[styles.input, { minHeight: 60, textAlignVertical: 'top' }]}
                placeholder="Dosage, method, notes..."
                placeholderTextColor="#94a3b8"
                value={description}
                onChangeText={setDescription}
                multiline
              />

              <View style={styles.labelHeaderRow}>
                <Text style={styles.label}>Scheduled Date</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => setScheduleInputMode('DATE')}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 4,
                      borderRadius: RADIUS.pill,
                      backgroundColor: scheduleInputMode === 'DATE' ? theme.primary : '#f1f5f9',
                      borderWidth: 1,
                      borderColor: scheduleInputMode === 'DATE' ? theme.primary : '#cbd5e1',
                    }}
                  >
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: scheduleInputMode === 'DATE' ? '#ffffff' : '#334155' }}>
                      📅 Date
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => {
                      setScheduleInputMode('DAY');
                      const dNum = Math.max(0, parseInt(scheduleDayNumber, 10) || 0);
                      setScheduledDate(addDaysStr(dNum));
                    }}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 4,
                      borderRadius: RADIUS.pill,
                      backgroundColor: scheduleInputMode === 'DAY' ? theme.primary : '#f1f5f9',
                      borderWidth: 1,
                      borderColor: scheduleInputMode === 'DAY' ? theme.primary : '#cbd5e1',
                    }}
                  >
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: scheduleInputMode === 'DAY' ? '#ffffff' : '#334155' }}>
                      # Day
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {scheduleInputMode === 'DAY' ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <TextInput
                    style={[styles.input, { flex: 1, marginBottom: 0 }]}
                    keyboardType="number-pad"
                    placeholder="Day # (0 = Today, 1 = Tomorrow...)"
                    placeholderTextColor="#94a3b8"
                    value={scheduleDayNumber}
                    onChangeText={(txt) => {
                      const clean = txt.replace(/[^0-9]/g, '');
                      setScheduleDayNumber(clean);
                      const dNum = Math.max(0, parseInt(clean, 10) || 0);
                      setScheduledDate(addDaysStr(dNum));
                    }}
                  />
                  <View style={{ paddingHorizontal: 10, paddingVertical: 8, borderRadius: RADIUS.sm, backgroundColor: '#f0fdf4', borderWidth: 1, borderColor: '#86efac' }}>
                    <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#15803d' }}>
                      → {new Date(`${scheduledDate}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </Text>
                  </View>
                </View>
              ) : (
                <DatePickerField
                  value={scheduledDate}
                  onChange={setScheduledDate}
                  title="Select Scheduled Date"
                  style={styles.input}
                />
              )}

              {error ? <Text style={styles.errorText}>{error}</Text> : null}

              <TouchableOpacity
                style={[styles.submitBtn, premiumShadow(theme.primary, 'md')]}
                activeOpacity={0.85}
                disabled={bulkCreate.isPending}
                onPress={handleAddTask}
              >
                {bulkCreate.isPending ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <Text style={styles.submitBtnText}>Save Task</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Edit Task Modal */}
      <Modal visible={isEditOpen} transparent animationType="slide" onRequestClose={() => setIsEditOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>✏️ Edit Upcoming Task</Text>
                <Text style={styles.modalSub}>
                  {editingTask?.title}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setIsEditOpen(false)}>
                <Ionicons name="close-circle" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 6 }}>
              <View style={styles.labelHeaderRow}>
                <Text style={styles.label}>Task Method</Text>
                <TouchableOpacity
                  style={styles.quickAddDoseBtn}
                  activeOpacity={0.8}
                  onPress={openAddMethod}
                >
                  <Ionicons name="create-outline" size={13} color="#1d4ed8" />
                  <Text style={[styles.quickAddDoseBtnText, { color: '#1d4ed8' }]}>+ Add Method</Text>
                </TouchableOpacity>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8, paddingVertical: 4, paddingRight: 12 }}
              >
                {taskMethods.map((opt) => {
                  const selected = title.trim().toLowerCase() === opt.name.toLowerCase();
                  return (
                    <TouchableOpacity
                      key={opt.id}
                      activeOpacity={0.85}
                      onPress={() => {
                        setTitle(opt.name);
                        setActivityType(opt.activityType);
                      }}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        paddingHorizontal: 13,
                        paddingVertical: 8,
                        borderRadius: RADIUS.pill,
                        borderWidth: 1.5,
                        borderColor: selected ? theme.primary : '#cbd5e1',
                        backgroundColor: selected ? theme.primary : '#ffffff',
                        ...(selected ? premiumShadow(theme.primary, 'sm') : {}),
                      }}
                    >
                      <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: selected ? '#ffffff' : '#0f172a' }}>
                        {opt.name}
                      </Text>
                      {selected ? (
                        <TouchableOpacity
                          onPress={() => openEditMethod(opt)}
                          hitSlop={6}
                          style={{ marginLeft: 2 }}
                        >
                          <Ionicons name="pencil" size={11} color="#ffffff" />
                        </TouchableOpacity>
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Multi-Select Dose Items Picker (1-20 Items with Qty & Liquid/Weight Unit) */}
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => setShowItemPicker((v) => !v)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingHorizontal: 10,
                  paddingVertical: 9,
                  borderRadius: RADIUS.md,
                  backgroundColor: '#f0fdf4',
                  borderWidth: 1,
                  borderColor: '#86efac',
                }}
              >
                <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#15803d' }}>
                  🧪 Select Dose Items ({selectedTaskItems.length} selected)
                </Text>
                <Ionicons name={showItemPicker ? 'chevron-up' : 'chevron-down'} size={16} color="#15803d" />
              </TouchableOpacity>

              {showItemPicker ? (
                <View style={{ borderWidth: 1, borderColor: '#cbd5e1', borderRadius: RADIUS.md, padding: 8, gap: 6, backgroundColor: '#f8fafc', maxHeight: 210 }}>
                  <TextInput
                    style={[styles.input, { height: 36, marginBottom: 0, backgroundColor: '#ffffff' }]}
                    placeholder="Search items (e.g. NPK, Sulphur)..."
                    placeholderTextColor="#94a3b8"
                    value={itemSearchQuery}
                    onChangeText={setItemSearchQuery}
                  />
                  <ScrollView nestedScrollEnabled style={{ maxHeight: 150 }} contentContainerStyle={{ gap: 4 }}>
                    {(itemTemplatesForSearch ?? [])
                      .filter((t) => !itemSearchQuery.trim() || t.item.toLowerCase().includes(itemSearchQuery.trim().toLowerCase()))
                      .map((tpl) => {
                        const checked = selectedTaskItems.some((s) => s.id === tpl.id);
                        return (
                          <TouchableOpacity
                            key={tpl.id}
                            activeOpacity={0.8}
                            onPress={() => toggleSelectTaskItem(tpl)}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 8,
                              paddingVertical: 6,
                              paddingHorizontal: 8,
                              borderRadius: 6,
                              backgroundColor: checked ? '#dcfce7' : '#ffffff',
                              borderWidth: 1,
                              borderColor: checked ? '#16a34a' : '#e2e8f0',
                            }}
                          >
                            <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={17} color={checked ? '#16a34a' : '#64748b'} />
                            <Text style={{ flex: 1, fontSize: 12, fontFamily: checked ? FONT.bold : FONT.medium, color: '#0f172a' }} numberOfLines={1}>
                              {tpl.item}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                  </ScrollView>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => setIsQuickAddDoseOpen(true)}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 5,
                      paddingVertical: 8,
                      borderRadius: RADIUS.sm,
                      backgroundColor: '#eff6ff',
                      borderWidth: 1,
                      borderColor: '#bfdbfe',
                      marginTop: 2,
                    }}
                  >
                    <Ionicons name="add-circle" size={15} color="#1d4ed8" />
                    <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: '#1d4ed8' }}>
                      + Add Dose Item
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : null}

              {selectedTaskItems.length > 0 ? (
                <View style={{ gap: 5, borderWidth: 1, borderColor: '#e2e8f0', borderRadius: RADIUS.md, padding: 8, backgroundColor: '#ffffff' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text style={{ fontSize: 10.5, fontFamily: FONT.extraBold, color: '#475569' }}>Item</Text>
                    <Text style={{ fontSize: 10.5, fontFamily: FONT.extraBold, color: '#475569' }}>Qty · Tap Unit</Text>
                  </View>
                  {selectedTaskItems.map((row) => (
                    <View key={row.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={{ flex: 1, fontSize: 12, fontFamily: FONT.bold, color: '#0f172a' }} numberOfLines={1}>
                        {row.item}
                      </Text>
                      <TextInput
                        style={{ width: 54, height: 32, borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 6, textAlign: 'center', fontSize: 12, fontFamily: FONT.bold, color: '#0f172a', backgroundColor: '#f8fafc' }}
                        keyboardType="numeric"
                        value={row.qty}
                        onChangeText={(v) => setSelectedTaskItems((prev) => prev.map((p) => (p.id === row.id ? { ...p, qty: v } : p)))}
                        placeholder="1"
                      />
                      <TouchableOpacity
                        onPress={() => cycleTaskItemUnit(row.id)}
                        style={{ minWidth: 62, height: 32, borderRadius: 6, backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#93c5fd', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}
                      >
                        <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: '#1d4ed8' }}>{row.unit}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => toggleSelectTaskItem({ id: row.id, item: row.item })}>
                        <Ionicons name="close-circle" size={18} color="#ef4444" />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              ) : null}

              {doseSuggestions.length > 0 ? (
                <View style={styles.itemSuggestBox}>
                  {doseSuggestions.map((s) => (
                    <TouchableOpacity
                      key={s.id}
                      style={styles.itemSuggestRow}
                      onPress={() => {
                        tap();
                        const composed = s.dose ? `${s.item} (${s.dose})` : s.item;
                        setTitle(composed);
                        if (s.dose) {
                          const calc = formatPrescribedDoseSummary(s.dose, {
                            tankSizeL: sprayTankSizeL,
                            areaValue: cropArea,
                            areaUnit: cropAreaUnit,
                          });
                          if (calc && !description.trim()) {
                            setDescription(`Recommended: ${calc}`);
                          }
                        }
                      }}
                    >
                      <Ionicons name="flask-outline" size={14} color={theme.primary} />
                      <Text style={styles.itemSuggestText}>
                        {s.item}
                        {s.dose ? <Text style={styles.itemSuggestDose}> · {s.dose}</Text> : null}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              ) : null}

              <Text style={styles.label}>Description (optional)</Text>
              <TextInput
                style={[styles.input, { minHeight: 60, textAlignVertical: 'top' }]}
                placeholder="Dosage, method, notes..."
                placeholderTextColor="#94a3b8"
                value={description}
                onChangeText={setDescription}
                multiline
              />

              <View style={styles.labelHeaderRow}>
                <Text style={styles.label}>Scheduled Date</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => setScheduleInputMode('DATE')}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 4,
                      borderRadius: RADIUS.pill,
                      backgroundColor: scheduleInputMode === 'DATE' ? theme.primary : '#f1f5f9',
                      borderWidth: 1,
                      borderColor: scheduleInputMode === 'DATE' ? theme.primary : '#cbd5e1',
                    }}
                  >
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: scheduleInputMode === 'DATE' ? '#ffffff' : '#334155' }}>
                      📅 Date
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => {
                      setScheduleInputMode('DAY');
                      const dNum = Math.max(0, parseInt(scheduleDayNumber, 10) || 0);
                      setScheduledDate(addDaysStr(dNum));
                    }}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 4,
                      borderRadius: RADIUS.pill,
                      backgroundColor: scheduleInputMode === 'DAY' ? theme.primary : '#f1f5f9',
                      borderWidth: 1,
                      borderColor: scheduleInputMode === 'DAY' ? theme.primary : '#cbd5e1',
                    }}
                  >
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: scheduleInputMode === 'DAY' ? '#ffffff' : '#334155' }}>
                      # Day
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {scheduleInputMode === 'DAY' ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <TextInput
                    style={[styles.input, { flex: 1, marginBottom: 0 }]}
                    keyboardType="number-pad"
                    placeholder="Day # (0 = Today, 1 = Tomorrow...)"
                    placeholderTextColor="#94a3b8"
                    value={scheduleDayNumber}
                    onChangeText={(txt) => {
                      const clean = txt.replace(/[^0-9]/g, '');
                      setScheduleDayNumber(clean);
                      const dNum = Math.max(0, parseInt(clean, 10) || 0);
                      setScheduledDate(addDaysStr(dNum));
                    }}
                  />
                  <View style={{ paddingHorizontal: 10, paddingVertical: 8, borderRadius: RADIUS.sm, backgroundColor: '#f0fdf4', borderWidth: 1, borderColor: '#86efac' }}>
                    <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#15803d' }}>
                      → {new Date(`${scheduledDate}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </Text>
                  </View>
                </View>
              ) : (
                <DatePickerField
                  value={scheduledDate}
                  onChange={setScheduledDate}
                  title="Select Scheduled Date"
                  style={styles.input}
                />
              )}

              {error ? <Text style={styles.errorText}>{error}</Text> : null}

              <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
                <TouchableOpacity
                  style={[styles.deleteBtn, { flex: 1 }]}
                  activeOpacity={0.85}
                  disabled={deleteSchedule.isPending || updateSchedule.isPending}
                  onPress={handleDeleteTask}
                >
                  {deleteSchedule.isPending ? (
                    <ActivityIndicator color="#dc2626" size="small" />
                  ) : (
                    <>
                      <Ionicons name="trash-outline" size={15} color="#dc2626" />
                      <Text style={styles.deleteBtnText}>Delete</Text>
                    </>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.submitBtn, { flex: 2, marginTop: 0 }, premiumShadow(theme.primary, 'md')]}
                  activeOpacity={0.85}
                  disabled={updateSchedule.isPending || deleteSchedule.isPending}
                  onPress={handleSaveEditedTask}
                >
                  {updateSchedule.isPending ? (
                    <ActivityIndicator color="#ffffff" />
                  ) : (
                    <Text style={styles.submitBtnText}>Save Changes</Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Quick Add Dose Item Modal */}
      <QuickAddDoseItemModal
        visible={isQuickAddDoseOpen}
        onClose={() => setIsQuickAddDoseOpen(false)}
        themeColor={theme.primary}
        onCreated={(newItem) => {
          const composed = newItem.dose ? `${newItem.item} (${newItem.dose})` : newItem.item;
          setTitle(composed);
        }}
      />

      {/* Add / Edit Task Method Modal */}
      <Modal visible={isMethodModalOpen} transparent animationType="fade" onRequestClose={() => setIsMethodModalOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <Text style={[styles.modalTitle, { flex: 1 }]}>{editingMethod ? 'Edit Method' : 'Add Feeding / Task Method'}</Text>
              <TouchableOpacity onPress={() => setIsMethodModalOpen(false)}>
                <Ionicons name="close-circle" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 4 }}>
              <Text style={styles.label}>Method Name</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Drenching, Drip Fertigation..."
                placeholderTextColor="#94a3b8"
                value={methodName}
                onChangeText={setMethodName}
              />

              <Text style={styles.label}>Category</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {METHOD_CATEGORY_OPTIONS.map((cat) => {
                  const active = methodActivityType === cat.value;
                  return (
                    <TouchableOpacity
                      key={cat.value}
                      onPress={() => setMethodActivityType(cat.value)}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: RADIUS.pill,
                        borderWidth: 1,
                        borderColor: active ? theme.primary : '#cbd5e1',
                        backgroundColor: active ? theme.primary : '#f8fafc',
                      }}
                    >
                      <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: active ? '#ffffff' : '#0f172a' }}>
                        {cat.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.label}>Sample Video URL (Optional)</Text>
              <TextInput
                style={styles.input}
                placeholder="https://youtube.com/... or MP4 link"
                placeholderTextColor="#94a3b8"
                value={methodVideoUrl}
                onChangeText={setMethodVideoUrl}
                autoCapitalize="none"
              />

              <Text style={styles.label}>Tips / How to Apply</Text>
              <TextInput
                style={[styles.input, { minHeight: 72, textAlignVertical: 'top' }]}
                placeholder="Step-by-step instructions or safety tips..."
                placeholderTextColor="#94a3b8"
                value={methodTips}
                onChangeText={setMethodTips}
                multiline
              />

              {methodError ? <Text style={styles.errorText}>{methodError}</Text> : null}

              <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
                {editingMethod && taskMethods.length > 1 ? (
                  <TouchableOpacity
                    style={[styles.deleteBtn, { flex: 1 }]}
                    onPress={() => handleDeleteMethod(editingMethod.id)}
                  >
                    <Ionicons name="trash-outline" size={15} color="#dc2626" />
                    <Text style={styles.deleteBtnText}>Delete</Text>
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity
                  style={[styles.submitBtn, { flex: 2, marginTop: 0 }]}
                  onPress={handleSaveMethod}
                >
                  <Text style={styles.submitBtnText}>{editingMethod ? 'Save Method' : 'Add Method'}</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* How to Use Modal */}
      <Modal visible={isHowToOpen} transparent animationType="fade" onRequestClose={() => setIsHowToOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <Text style={[styles.modalTitle, { flex: 1 }]}>📖 How to Use & Sample Video</Text>
              <TouchableOpacity onPress={() => setIsHowToOpen(false)}>
                <Ionicons name="close-circle" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 4 }}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {taskMethods.map((m) => {
                  const active = m.id === howToSelectedId;
                  return (
                    <TouchableOpacity
                      key={m.id}
                      onPress={() => setHowToSelectedId(m.id)}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: RADIUS.pill,
                        borderWidth: 1,
                        borderColor: active ? '#1d4ed8' : '#cbd5e1',
                        backgroundColor: active ? '#1d4ed8' : '#f8fafc',
                      }}
                    >
                      <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: active ? '#ffffff' : '#0f172a' }}>
                        {m.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {(() => {
                const selectedMethod = taskMethods.find((m) => m.id === howToSelectedId) || taskMethods[0];
                if (!selectedMethod) return null;
                return (
                  <View style={{ backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: RADIUS.md, padding: 12, gap: 10 }}>
                    <Text style={{ fontSize: 14, fontFamily: FONT.extraBold, color: '#0f172a' }}>{selectedMethod.name}</Text>
                    <Text style={{ fontSize: 12.5, fontFamily: FONT.medium, color: '#334155', lineHeight: 19 }}>
                      {selectedMethod.tips || 'No tips added for this method yet.'}
                    </Text>
                    {selectedMethod.videoUrl ? (
                      <TouchableOpacity
                        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#1d4ed8', paddingVertical: 10, borderRadius: RADIUS.md }}
                        onPress={() => Linking.openURL(selectedMethod.videoUrl!)}
                      >
                        <Ionicons name="play-circle" size={17} color="#ffffff" />
                        <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: '#ffffff' }}>Watch Sample Video</Text>
                      </TouchableOpacity>
                    ) : (
                      <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: '#64748b' }}>
                        No sample video link added yet. Tap the pencil icon on a selected method to add a video link.
                      </Text>
                    )}
                  </View>
                );
              })()}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Apply Template Modal (Day 0 = Today) */}
      <Modal visible={isApplyTplOpen} transparent animationType="slide" onRequestClose={() => setIsApplyTplOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>📋 Apply Schedule Template</Text>
                <Text style={styles.modalSub}>Day 0 = Today ({toLocalDateStr(new Date())}) · Dates auto-calculated</Text>
              </View>
              <TouchableOpacity onPress={() => setIsApplyTplOpen(false)}>
                <Ionicons name="close-circle" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 6 }}>
              <Text style={styles.label}>Select Template</Text>
              <View style={{ gap: 6 }}>
                {advisoryTemplates.map((tpl) => {
                  const isSel = selectedTpl?.id === tpl.id;
                  return (
                    <TouchableOpacity
                      key={tpl.id}
                      activeOpacity={0.8}
                      onPress={() => setSelectedTpl(tpl)}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: 10,
                        borderRadius: RADIUS.md,
                        borderWidth: 1.5,
                        borderColor: isSel ? theme.primary : '#e2e8f0',
                        backgroundColor: isSel ? '#f0fdf4' : '#f8fafc',
                      }}
                    >
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: isSel ? theme.primary : '#0f172a' }} numberOfLines={1}>
                          {tpl.templateName}
                        </Text>
                        <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#64748b' }}>
                          {tpl.targetCrop || 'All Crops'} · {tpl.tasks.length} tasks
                        </Text>
                      </View>
                      <Ionicons name={isSel ? 'checkmark-circle' : 'ellipse-outline'} size={18} color={isSel ? theme.primary : '#94a3b8'} />
                    </TouchableOpacity>
                  );
                })}
              </View>

              {selectedTpl ? (
                <View style={{ gap: 6, marginTop: 4 }}>
                  <Text style={styles.label}>Tasks Preview (Day 0 = Today)</Text>
                  {selectedTpl.tasks.map((t, i) => (
                    <View
                      key={t.id || i}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: RADIUS.sm, padding: 8 }}
                    >
                      <View style={{ backgroundColor: '#dcfce7', paddingHorizontal: 7, paddingVertical: 3, borderRadius: RADIUS.sm }}>
                        <Text style={{ fontSize: 10.5, fontFamily: FONT.extraBold, color: '#15803d' }}>
                          Day {t.dayNumber}
                        </Text>
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#0f172a' }} numberOfLines={1}>
                          {t.taskTitle}
                        </Text>
                        <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: '#64748b' }}>
                          📅 {addDaysStr(t.dayNumber)}
                          {t.description ? ` · ${t.description.replace(/\n/g, ' ')}` : ''}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              ) : null}

              {tplApplyError ? <Text style={styles.errorText}>{tplApplyError}</Text> : null}

              <TouchableOpacity
                style={[styles.submitBtn, premiumShadow(theme.primary, 'md')]}
                activeOpacity={0.85}
                disabled={bulkCreate.isPending || !selectedTpl}
                onPress={handleApplySelectedTemplate}
              >
                {bulkCreate.isPending ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <Text style={styles.submitBtnText}>
                    Apply All {selectedTpl?.tasks.length || 0} Tasks to Crop
                  </Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerTitle: { fontSize: 12.5, fontFamily: FONT.extraBold, color: '#0f172a' },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.primary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
  addBtnText: { fontSize: 11, fontFamily: FONT.bold, color: '#ffffff' },
  emptyText: { fontSize: 12, fontFamily: FONT.medium, color: '#94a3b8', paddingVertical: 10 },
  table: { borderRadius: RADIUS.md, overflow: 'hidden', borderWidth: 1, borderColor: '#e2e8f0' },
  tableHeaderRow: {
    flexDirection: 'row',
    backgroundColor: '#f8fafc',
    paddingVertical: 7,
    paddingHorizontal: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  tableHeaderCell: { fontSize: 9.5, fontFamily: FONT.bold, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.3 },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: '#ffffff',
    gap: 4,
  },
  dateCol: { width: 56 },
  taskCol: { flex: 1, paddingRight: 6 },
  statusCol: { width: 95 },
  actionsCol: { width: 56, alignItems: 'flex-end' },
  lockedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  lockedBadgeText: { fontSize: 9.5, fontFamily: FONT.bold, color: '#64748b' },
  remarksCol: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  editChipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#e0f2fe',
    borderColor: '#bae6fd',
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  editChipBtnText: {
    fontSize: 10,
    fontFamily: FONT.bold,
    color: '#0284c7',
  },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fca5a5',
    borderRadius: RADIUS.md,
    paddingVertical: 12,
  },
  deleteBtnText: {
    fontSize: 13,
    fontFamily: FONT.bold,
    color: '#dc2626',
  },
  dateText: { fontSize: 11, fontFamily: FONT.bold, color: '#0f172a' },
  taskTitle: { fontSize: 11.5, fontFamily: FONT.semiBold, color: '#0f172a' },
  metaText: { fontSize: 9, fontFamily: FONT.medium, color: '#64748b', marginTop: 1 },
  remarksBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    backgroundColor: '#ffffff',
  },
  remarksText: { fontSize: 9.5, fontFamily: FONT.bold },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  modalCard: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '85%',
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    ...premiumShadow('#000000', 'lg'),
  },
  modalHeaderRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 8 },
  modalTitle: { fontSize: 15.5, fontFamily: FONT.extraBold, color: '#0f172a' },
  modalSub: { fontSize: 11.5, fontFamily: FONT.medium, color: '#64748b', marginTop: 2 },
  labelHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  label: { fontSize: 11.5, fontFamily: FONT.bold, color: '#334155' },
  quickAddDoseBtn: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  quickAddDoseBtnText: { fontSize: 11, fontFamily: FONT.bold, color: theme.primary },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#f8fafc',
  },
  chipText: { fontSize: 11, fontFamily: FONT.semiBold, color: '#334155' },
  input: {
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    fontFamily: FONT.medium,
    backgroundColor: '#f8fafc',
    color: '#0f172a',
  },
  itemSuggestBox: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: RADIUS.md,
    backgroundColor: '#ffffff',
    marginTop: -4,
    maxHeight: 150,
    overflow: 'hidden',
    ...premiumShadow('#000000', 'sm'),
  },
  itemSuggestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  itemSuggestText: {
    fontSize: 12.5,
    fontFamily: FONT.bold,
    color: '#0f172a',
  },
  itemSuggestDose: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: '#15803d',
  },
  errorText: { color: '#dc2626', fontFamily: FONT.semiBold, fontSize: 12 },
  submitBtn: { backgroundColor: theme.primary, borderRadius: RADIUS.md, paddingVertical: 13, alignItems: 'center', marginTop: 4 },
  submitBtnText: { color: '#ffffff', fontFamily: FONT.bold, fontSize: 14 },
});

