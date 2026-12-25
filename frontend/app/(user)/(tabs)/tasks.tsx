import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as AppStorage from '@/src/lib/storage';
import { DatePickerField } from '@/src/components/DatePickerField';
import { FONT, RADIUS } from '@/constants/theme';
import { RoleHeader } from '@/components/dashboards/RoleHeader';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { useLanguage } from '@/src/store/language-context';
import { useAuth } from '@/src/store/auth-context';
import {
  useCreateLabourTask,
  useLabourDashboard,
  useMyWorkerTasks,
  useUpdateLabourTaskStatus,
} from '@/src/hooks/useLabour';
import { LabourTask } from '@/src/api/labour.api';
import { resolveMediaUrl } from '@/src/api/client';
import { showAppToast } from '@/src/components/GlobalToastHost';

const LOCAL_TASK_PHOTOS_KEY = '@farmsking_worker_local_task_photos_v1';

function toLocalYmd(input: Date | string): string {
  const d = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function WorkerTasksScreen() {
  const { colors, isDark } = useExecutiveTheme();
  const { t } = useLanguage();
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768;

  const { data: dashData } = useLabourDashboard();
  const { data: tasks = [], isLoading, refetch, isRefetching } = useMyWorkerTasks();
  const createTask = useCreateLabourTask();
  const updateStatus = useUpdateLabourTaskStatus();

  const [showAddModal, setShowAddModal] = useState(false);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [dueDateStr, setDueDateStr] = useState(() => toLocalYmd(new Date()));
  const [draftPhotoUrl, setDraftPhotoUrl] = useState<string | null>(null);
  const [uploadingPhotoForId, setUploadingPhotoForId] = useState<string | null>(null);
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<string | null>(null);
  const [localPhotos, setLocalPhotos] = useState<Record<string, string>>({});

  useEffect(() => {
    AppStorage.getItemAsync(LOCAL_TASK_PHOTOS_KEY)
      .then((raw) => {
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') setLocalPhotos(parsed);
        }
      })
      .catch(() => {});
  }, []);

  const saveLocalTaskPhoto = async (taskId: string, localUri: string) => {
    setLocalPhotos((prev) => {
      const next = { ...prev, [taskId]: localUri };
      AppStorage.setItemAsync(LOCAL_TASK_PHOTOS_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  };

  const todayYmd = useMemo(() => toLocalYmd(new Date()), []);
  const tomorrowYmd = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return toLocalYmd(d);
  }, []);

  const profiles = dashData?.profiles || [];
  const primaryWorkerId = profiles[0]?.worker?.id || dashData?.worker?.id;

  // Separate Overdue (DELAYED after due date) into bottom light-red section; Active/Today/Upcoming/Done stay on top
  const { activeTasks, overdueTasks } = useMemo(() => {
    const active: LabourTask[] = [];
    const overdue: LabourTask[] = [];
    for (const task of tasks) {
      if (task.status === 'DELAYED') {
        overdue.push(task);
      } else {
        active.push(task);
      }
    }
    return { activeTasks: active, overdueTasks: overdue };
  }, [tasks]);

  const notify = (msg: string, type: 'success' | 'error' = 'success') => {
    if (Platform.OS === 'web') showAppToast(msg, type);
    else Alert.alert(type === 'error' ? 'Notice' : 'Updated', msg);
  };

  const pickLocalPhoto = async (source: 'CAMERA' | 'GALLERY'): Promise<string | null> => {
    try {
      if (Platform.OS !== 'web' && source === 'CAMERA') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          notify('Camera permission is required to capture task photos.', 'error');
          return null;
        }
        const res = await ImagePicker.launchCameraAsync({
          mediaTypes: ImagePicker.MediaTypeOptions.Images,
          quality: 0.65,
          base64: true,
        });
        if (res.canceled || !res.assets?.[0]) return null;
        const asset = res.assets[0];
        return asset.uri;
      } else {
        if (Platform.OS !== 'web') {
          const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
          if (!perm.granted) {
            notify('Photo library permission is required.', 'error');
            return null;
          }
        }
        const res = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ImagePicker.MediaTypeOptions.Images,
          quality: 0.65,
          base64: Platform.OS === 'web',
        });
        if (res.canceled || !res.assets?.[0]) return null;
        const asset = res.assets[0];
        if (Platform.OS === 'web' && asset.base64) {
          return `data:image/jpeg;base64,${asset.base64}`;
        }
        return asset.uri;
      }
    } catch (err: any) {
      notify(err?.message || 'Could not select photo.', 'error');
      return null;
    }
  };

  const handleTaskCamera = async (taskId: string) => {
    const runPick = async (source: 'CAMERA' | 'GALLERY') => {
      setUploadingPhotoForId(taskId);
      const localUri = await pickLocalPhoto(source);
      if (localUri) {
        await saveLocalTaskPhoto(taskId, localUri);
        notify('Photo saved locally on your device.');
      }
      setUploadingPhotoForId(null);
    };

    if (Platform.OS === 'web') {
      await runPick('GALLERY');
    } else {
      Alert.alert('Task Photo (Saved Locally)', 'Choose photo source:', [
        { text: 'Camera', onPress: () => runPick('CAMERA') },
        { text: 'Gallery', onPress: () => runPick('GALLERY') },
        { text: 'Cancel', style: 'cancel' },
      ]);
    }
  };

  const handleDraftCamera = async () => {
    setUploadingPhotoForId('NEW');
    const localUri = await pickLocalPhoto(Platform.OS === 'web' ? 'GALLERY' : 'CAMERA');
    if (localUri) setDraftPhotoUrl(localUri);
    setUploadingPhotoForId(null);
  };

  const handleCreateTask = async () => {
    if (!title.trim()) {
      notify('Please enter task title.', 'error');
      return;
    }
    try {
      const created = await createTask.mutateAsync({
        workerId: primaryWorkerId,
        title: title.trim(),
        notes: notes.trim() || undefined,
        dueDate: dueDateStr ? `${dueDateStr}T09:00:00` : undefined,
        asRole: 'LABOUR',
      });
      if (draftPhotoUrl && created?.id) {
        await saveLocalTaskPhoto(created.id, draftPhotoUrl);
      }
      setTitle('');
      setNotes('');
      setDraftPhotoUrl(null);
      setDueDateStr(todayYmd);
      setShowAddModal(false);
      notify('Task added.');
    } catch (err: any) {
      notify(err?.response?.data?.message || 'Could not add task.', 'error');
    }
  };

  const handleStatusChange = async (taskId: string, status: 'DONE' | 'DELAYED' | 'CANCELLED') => {
    try {
      await updateStatus.mutateAsync({ taskId, status });
      notify(
        status === 'DONE'
          ? t('workerTaskDone', 'Done')
          : status === 'DELAYED'
            ? t('workerTaskDelayed', 'Delayed')
            : t('workerTaskCancelled', 'Cancelled'),
      );
    } catch (err: any) {
      notify(err?.response?.data?.message || 'Could not update task.', 'error');
    }
  };

  const renderTaskCard = (task: LabourTask, isOverdueCard = false) => {
    const taskYmd = toLocalYmd(task.dueDate);
    const isToday = taskYmd === todayYmd;
    const isDone = task.status === 'DONE';
    const isCancelled = task.status === 'CANCELLED';
    const isDelayed = task.status === 'DELAYED';
    const isSelfTask = task.createdByRole === 'LABOUR';
    const dueLabel =
      taskYmd === todayYmd
        ? 'Today'
        : taskYmd === tomorrowYmd
          ? 'Tomorrow'
          : new Date(task.dueDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });

    const cardBackground = isOverdueCard
      ? isDark
        ? 'rgba(239, 68, 68, 0.14)'
        : '#fef2f2'
      : colors.cardBg;
    const cardBorderColor = isOverdueCard
      ? isDark
        ? 'rgba(239, 68, 68, 0.42)'
        : '#fecaca'
      : isDone
        ? isDark
          ? 'rgba(16, 185, 129, 0.38)'
          : '#bbf7d0'
        : colors.cardBorder;

    return (
      <View
        key={task.id}
        style={[
          styles.taskCard,
          { backgroundColor: cardBackground, borderColor: cardBorderColor },
        ]}
      >
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
              <View
                style={[
                  styles.badge,
                  {
                    backgroundColor: isSelfTask ? 'rgba(14, 165, 233, 0.14)' : 'rgba(22, 163, 74, 0.14)',
                  },
                ]}
              >
                <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: isSelfTask ? '#0284c7' : '#16a34a' }}>
                  {isSelfTask ? t('workerTaskSelf', 'My Note') : t('workerTaskByFarmer', 'From Farmer')}
                </Text>
              </View>
              <View style={[styles.badge, { backgroundColor: isToday ? 'rgba(245, 158, 11, 0.16)' : 'rgba(148, 163, 184, 0.16)' }]}>
                <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: isToday ? '#d97706' : colors.textMuted }}>
                  {dueLabel}
                </Text>
              </View>
              {isDone ? (
                <View style={[styles.badge, { backgroundColor: 'rgba(22, 163, 74, 0.16)' }]}>
                  <Ionicons name="checkmark-circle" size={12} color="#16a34a" />
                  <Text style={{ fontSize: 10, fontFamily: FONT.extraBold, color: '#16a34a' }}>
                    {t('workerTaskDone', 'Done')}
                  </Text>
                </View>
              ) : isDelayed ? (
                <View style={[styles.badge, { backgroundColor: 'rgba(220, 38, 38, 0.16)' }]}>
                  <Ionicons name="timer" size={12} color="#dc2626" />
                  <Text style={{ fontSize: 10, fontFamily: FONT.extraBold, color: '#dc2626' }}>
                    {t('workerTaskDelayed', 'Delayed')}
                  </Text>
                </View>
              ) : isCancelled ? (
                <View style={[styles.badge, { backgroundColor: 'rgba(220, 38, 38, 0.14)' }]}>
                  <Ionicons name="close-circle" size={12} color="#dc2626" />
                  <Text style={{ fontSize: 10, fontFamily: FONT.extraBold, color: '#dc2626' }}>
                    {t('workerTaskCancelled', 'Cancelled')}
                  </Text>
                </View>
              ) : null}
            </View>

            <Text
              style={[
                styles.taskTitle,
                { color: colors.text, textDecorationLine: isDone ? 'line-through' : 'none' },
              ]}
            >
              {task.title}
            </Text>
            {(() => {
              const rawNotes = String(task.notes || '');
              const plotMatch = rawNotes.match(/\[PLOT_CTX:[^|\]]*\|[^|\]]*\|([^|\]]*)\|([^\]]*)\]/);
              const plotLabel = plotMatch ? [plotMatch[1], plotMatch[2]].filter(Boolean).join(' · ') : '';
              const cleanNotes = rawNotes.replace(/\s*\[PLOT_CTX:[^\]]+\]/g, '').trim();
              return (
                <>
                  {plotLabel ? (
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#0284c7', marginTop: 2 }}>
                      📍 {plotLabel}
                    </Text>
                  ) : null}
                  {cleanNotes ? (
                    <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: colors.textMuted, marginTop: 2 }}>
                      {cleanNotes}
                    </Text>
                  ) : null}
                </>
              );
            })()}
          </View>

          {/* Camera button + photo thumbnail */}
          <View style={{ alignItems: 'center', gap: 6 }}>
            {!isDone && !isCancelled ? (
              <TouchableOpacity
                style={[styles.cameraBtn, { borderColor: colors.cardBorder, backgroundColor: isDark ? '#0f172a' : '#f8fafc' }]}
                onPress={() => handleTaskCamera(task.id)}
                disabled={uploadingPhotoForId === task.id}
              >
                {uploadingPhotoForId === task.id ? (
                  <ActivityIndicator size="small" color="#0284c7" />
                ) : (
                  <Ionicons name="camera" size={24} color="#0284c7" />
                )}
              </TouchableOpacity>
            ) : null}
            {(() => {
              const displayPhoto = localPhotos[task.id] || (task.photoUrl ? resolveMediaUrl(task.photoUrl) || task.photoUrl : null);
              return displayPhoto ? (
                <TouchableOpacity onPress={() => setPreviewPhotoUrl(displayPhoto)}>
                  <Image source={{ uri: displayPhoto }} style={styles.thumbImg} />
                </TouchableOpacity>
              ) : null;
            })()}
          </View>
        </View>

        {/* Action Icons Row: Done ✅, Delay ⌛, Cancel ❌ */}
        {!isDone && !isCancelled ? (
          <View style={[styles.actionsRow, { borderTopColor: isOverdueCard ? 'rgba(239,68,68,0.2)' : colors.cardBorder }]}>
            {taskYmd <= todayYmd ? (
              <>
                <TouchableOpacity
                  style={[styles.iconActionBtn, { backgroundColor: 'rgba(22, 163, 74, 0.12)' }]}
                  onPress={() => handleStatusChange(task.id, 'DONE')}
                  disabled={updateStatus.isPending}
                >
                  <Ionicons name="checkmark-circle" size={26} color="#16a34a" />
                  <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: '#16a34a' }}>
                    {t('workerTaskDone', 'Done')}
                  </Text>
                </TouchableOpacity>

                {task.status === 'PENDING' ? (
                  <TouchableOpacity
                    style={[styles.iconActionBtn, { backgroundColor: 'rgba(217, 119, 6, 0.12)' }]}
                    onPress={() => handleStatusChange(task.id, 'DELAYED')}
                    disabled={updateStatus.isPending}
                  >
                    <Ionicons name="hourglass-outline" size={24} color="#d97706" />
                    <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: '#d97706' }}>
                      {t('workerTaskDelayed', 'Delay')}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </>
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                <Ionicons name="calendar-outline" size={18} color={colors.textMuted} />
                <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: colors.textMuted }}>
                  Done / Delay unlocks on {dueLabel}
                </Text>
              </View>
            )}

            <TouchableOpacity
              style={[styles.iconActionBtn, { backgroundColor: 'rgba(220, 38, 38, 0.1)' }]}
              onPress={() => handleStatusChange(task.id, 'CANCELLED')}
              disabled={updateStatus.isPending}
            >
              <Ionicons name="close-circle" size={26} color="#dc2626" />
              <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: '#dc2626' }}>
                {t('workerTaskCancelled', 'Cancel')}
              </Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <RoleHeader
        currentRole="LABOUR"
        profileName={dashData?.worker?.name || user?.name || t('workerRoleLabel', 'Worker')}
        subtitle={t('workerTasksTitle', 'My Tasks')}
        avatarUrl={dashData?.worker?.photoUrl || undefined}
      />

      <ScrollView
        contentContainerStyle={[styles.content, isDesktop && { maxWidth: 960, width: '100%', alignSelf: 'center' }]}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} tintColor="#16a34a" />}
      >
        <View style={styles.topRow}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            {t('workerTaskActiveSection', 'Active & Upcoming Tasks')} ({activeTasks.length})
          </Text>
          <TouchableOpacity style={styles.addBtn} onPress={() => setShowAddModal(true)}>
            <Ionicons name="add-circle" size={18} color="#ffffff" />
            <Text style={styles.addBtnText}>{t('workerAddTask', 'Add Task')}</Text>
          </TouchableOpacity>
        </View>

        {isLoading ? (
          <ActivityIndicator size="large" color="#16a34a" style={{ marginVertical: 24 }} />
        ) : activeTasks.length === 0 ? (
          <View style={[styles.emptyBox, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
            <Ionicons name="checkbox-outline" size={28} color={colors.textMuted} />
            <Text style={{ color: colors.textMuted, fontFamily: FONT.medium, fontSize: 13 }}>
              No active tasks right now.
            </Text>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {activeTasks.map((task) => renderTaskCard(task, false))}
          </View>
        )}

        {overdueTasks.length > 0 ? (
          <View style={{ marginTop: 18, gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="timer" size={20} color="#dc2626" />
              <Text style={[styles.sectionTitle, { color: '#dc2626' }]}>
                {t('workerTaskOverdueSection', 'Overdue Tasks (Untouched)')} ({overdueTasks.length})
              </Text>
            </View>
            {overdueTasks.map((task) => renderTaskCard(task, true))}
          </View>
        ) : null}
      </ScrollView>

      {/* Add Task Modal */}
      <Modal visible={showAddModal} transparent animationType="slide" onRequestClose={() => setShowAddModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>{t('workerAddTask', 'Add Task')}</Text>
              <TouchableOpacity onPress={() => setShowAddModal(false)}>
                <Ionicons name="close" size={24} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            <TextInput
              style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]}
              placeholder="What work do you need to do?"
              placeholderTextColor={colors.textMuted}
              value={title}
              onChangeText={setTitle}
            />
            <TextInput
              style={[styles.input, { color: colors.text, borderColor: colors.cardBorder, minHeight: 60 }]}
              placeholder="Notes (optional)"
              placeholderTextColor={colors.textMuted}
              multiline
              value={notes}
              onChangeText={setNotes}
            />

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity
                style={[styles.dateChip, dueDateStr === todayYmd && styles.dateChipActive]}
                onPress={() => setDueDateStr(todayYmd)}
              >
                <Text style={[styles.dateChipText, dueDateStr === todayYmd && { color: '#ffffff' }]}>Today</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.dateChip, dueDateStr === tomorrowYmd && styles.dateChipActive]}
                onPress={() => setDueDateStr(tomorrowYmd)}
              >
                <Text style={[styles.dateChipText, dueDateStr === tomorrowYmd && { color: '#ffffff' }]}>Tomorrow</Text>
              </TouchableOpacity>
              <DatePickerField
                value={dueDateStr}
                onChange={setDueDateStr}
                title="Select Task Date"
                style={{ flex: 1 }}
              />
            </View>

            <TouchableOpacity
              style={[styles.photoPickBtn, { borderColor: colors.cardBorder }]}
              onPress={handleDraftCamera}
              disabled={uploadingPhotoForId === 'NEW'}
            >
              {uploadingPhotoForId === 'NEW' ? (
                <ActivityIndicator size="small" color="#0284c7" />
              ) : (
                <Ionicons name="camera" size={22} color="#0284c7" />
              )}
              <Text style={{ color: '#0284c7', fontFamily: FONT.bold, fontSize: 13 }}>
                {draftPhotoUrl ? 'Photo Attached (Tap to Retake)' : t('workerTaskCameraHint', 'Take photo to remember')}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.submitBtn, createTask.isPending && { opacity: 0.6 }]}
              onPress={handleCreateTask}
              disabled={createTask.isPending}
            >
              <Text style={{ color: '#ffffff', fontFamily: FONT.extraBold, fontSize: 14 }}>
                {createTask.isPending ? 'Saving...' : t('save', 'Save')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Fullscreen Photo Preview Modal */}
      <Modal visible={!!previewPhotoUrl} transparent animationType="fade" onRequestClose={() => setPreviewPhotoUrl(null)}>
        <TouchableOpacity style={styles.previewBackdrop} activeOpacity={1} onPress={() => setPreviewPhotoUrl(null)}>
          {previewPhotoUrl ? <Image source={{ uri: previewPhotoUrl }} style={styles.previewImage} resizeMode="contain" /> : null}
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 14, paddingBottom: 110, gap: 10 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sectionTitle: { fontSize: 14.5, fontFamily: FONT.extraBold },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#16a34a',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    minHeight: 40,
  },
  addBtnText: { color: '#ffffff', fontSize: 12.5, fontFamily: FONT.extraBold },
  emptyBox: { padding: 24, borderRadius: RADIUS.lg, borderWidth: 1, alignItems: 'center', gap: 8 },
  taskCard: { borderRadius: RADIUS.lg, borderWidth: 1, padding: 12, gap: 10 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 7, paddingVertical: 3, borderRadius: RADIUS.pill },
  taskTitle: { fontSize: 15, fontFamily: FONT.extraBold },
  cameraBtn: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbImg: { width: 44, height: 44, borderRadius: RADIUS.md },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    flexWrap: 'wrap',
  },
  iconActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    minHeight: 44,
  },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 16 },
  modalCard: { borderRadius: RADIUS.xl, borderWidth: 1, padding: 16, gap: 12, maxWidth: 460, width: '100%', alignSelf: 'center' },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modalTitle: { fontSize: 16, fontFamily: FONT.extraBold },
  input: { borderWidth: 1, borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13.5, fontFamily: FONT.medium },
  dateChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADIUS.md, borderWidth: 1, borderColor: '#cbd5e1', justifyContent: 'center' },
  dateChipActive: { backgroundColor: '#16a34a', borderColor: '#16a34a' },
  dateChipText: { fontSize: 12, fontFamily: FONT.bold, color: '#64748b' },
  photoPickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  submitBtn: { backgroundColor: '#16a34a', paddingVertical: 12, borderRadius: RADIUS.md, alignItems: 'center' },
  previewBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.9)', justifyContent: 'center', alignItems: 'center', padding: 16 },
  previewImage: { width: '100%', height: '80%' },
});
