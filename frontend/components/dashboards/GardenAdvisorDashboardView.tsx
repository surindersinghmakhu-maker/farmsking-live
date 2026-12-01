import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  Modal,
  TextInput,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePullToRefresh } from '@/src/hooks/usePullToRefresh';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from '@/src/utils/haptics';
import { useRouter } from 'expo-router';
import { RoleHeader } from './RoleHeader';
import { RoleThemes } from '@/constants/Colors';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { apiClient } from '@/src/api/client';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { useDoctorGardenDashboard } from '@/src/hooks/useGardens';
import { DoctorBotanicalInspectionModal } from '@/src/components/DoctorBotanicalInspectionModal';

interface AdvisorTask {
  id: string;
  title: string;
  client: string;
  time: string;
  icon: string;
  color: string;
  completed: boolean;
}

const tap = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};

export const GardenAdvisorDashboardView: React.FC = () => {
  const theme = RoleThemes.GARDEN_ADVISOR;
  const router = useRouter();
  const { colors: tConfig, isDark, isLight, cardBg, cardBorder, textColor, subTextColor, innerBg } = useExecutiveTheme();

  const { data: liveDoctorData } = useDoctorGardenDashboard();
  const [inspectedGardenerId, setInspectedGardenerId] = useState<string | null>(null);

  const [dashboardData, setDashboardData] = useState<any>(null);
  const [tasks, setTasks] = useState<AdvisorTask[]>([
    { id: '1', title: 'Garden Visit & Assessment', client: 'Sukh Villas - Rose Garden', time: '09:30 AM', icon: 'navigate-outline', color: theme.primary, completed: true },
    { id: '2', title: 'Plant Health Review', client: 'Ranjeet Kumar', time: '11:00 AM', icon: 'search-outline', color: '#3b82f6', completed: false },
    { id: '3', title: 'Schedule Pruning & Care', client: 'Green Valley Lawn', time: '01:30 PM', icon: 'calendar-outline', color: '#166534', completed: false },
    { id: '4', title: 'Landscape Follow-up', client: 'Palm Resort Landscape', time: '04:00 PM', icon: 'call-outline', color: '#a855f7', completed: false },
  ]);

  const [modalType, setModalType] = useState<'TASK' | 'RECOMMEND' | null>(null);
  const [clientName, setClientName] = useState('');
  const [noteText, setNoteText] = useState('');

  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const { data } = await apiClient.get('/dashboards/garden-advisor');
        if (isMounted && data) {
          setDashboardData(data);
          if (data.todayTasks) {
            setTasks(
              data.todayTasks.map((t: any, idx: number) => ({
                id: t.id ?? String(idx + 1),
                title: t.title ?? 'Task',
                client: t.client ?? 'Client Garden',
                time: t.time ?? '10:00 AM',
                icon: idx % 2 === 0 ? 'navigate-outline' : 'search-outline',
                color: t.color ?? theme.primary,
                completed: false,
              }))
            );
          }
        }
      } catch (_err) {
        // Fallback gracefully
      }
    })();
    return () => {
      isMounted = false;
    };
  }, []);

  const toggleTask = (id: string) => {
    tap();
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t))
    );
  };

  const handleSaveModal = () => {
    if (!noteText.trim()) return;
    tap();
    if (modalType === 'TASK') {
      const newTask: AdvisorTask = {
        id: Date.now().toString(),
        title: noteText,
        client: clientName.trim() || 'Custom Client',
        time: 'Just now',
        icon: 'calendar-outline',
        color: theme.primary,
        completed: false,
      };
      setTasks([newTask, ...tasks]);
    }
    setClientName('');
    setNoteText('');
    setModalType(null);
  };

  const completedCount = tasks.filter((t) => t.completed).length;
  const { refreshing, onRefresh } = usePullToRefresh();

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: tConfig.bg }]}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor="#16a34a"
          colors={['#16a34a', '#10b981']}
        />
      }
    >
      {/* Header */}
      <RoleHeader
        currentRole="GARDEN_ADVISOR"
        profileName={dashboardData?.profile?.name ?? 'Meena Sharma'}
        subtitle={dashboardData?.profile?.roleTitle ?? 'My Gardeners Specialist'}
        avatarUrl={dashboardData?.profile?.avatarUrl ?? 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150'}
      />

      <View style={styles.content}>
        {/* Garden Doctor Studio Banner */}
        <TouchableOpacity
          style={[styles.studioBanner, premiumShadow('#a855f7', 'sm')]}
          onPress={() => {
            tap();
            router.push('/(partner)/garden-doctor' as any);
          }}
          activeOpacity={0.85}
        >
          <LinearGradient
            colors={['#1e0938', '#0d041a']}
            style={styles.studioBannerGradient}
          >
            <View style={styles.studioBannerContent}>
              <View style={styles.studioBadge}>
                <Ionicons name="sparkles" size={13} color="#c084fc" />
                <Text style={styles.studioBadgeText}>Professional Clinical Studio</Text>
              </View>
              <Text style={styles.studioBannerTitle}>Open Garden Doctor Studio</Text>
              <Text style={styles.studioBannerSub}>
                Patient triage queue, inspect plant pathology scans, and issue digital prescriptions.
              </Text>
            </View>
            <View style={styles.studioArrowBtn}>
              <Ionicons name="arrow-forward" size={18} color="#ffffff" />
            </View>
          </LinearGradient>
        </TouchableOpacity>

        {/* Assigned Gardeners Card */}
        <LinearGradient colors={theme.heroGradient} style={[styles.assignedCard, premiumShadow(theme.primary, 'md')]}>
          <Ionicons name="flower" size={104} color={theme.primary} style={styles.watermark} />
          <View style={styles.cardHeaderRow}>
            <Text style={styles.cardLabelText}>Assigned Gardeners</Text>
            <View style={[styles.badgePill, { backgroundColor: theme.primaryLight }]}>
              <Text style={[styles.badgePillText, { color: theme.primary }]}>Active This Month</Text>
            </View>
          </View>
          <Text style={styles.assignedCount}>
            {liveDoctorData?.activeGardenersCount ?? dashboardData?.assignedGardeners?.count ?? 0}
          </Text>

          <View style={styles.sparklineContainer}>
            <View style={styles.sparklineBarRow}>
              {[25, 35, 30, 45, 50, 65].map((h, index) => (
                <LinearGradient key={index} colors={[theme.accent, theme.primary]} style={[styles.sparklineBar, { height: h }]} />
              ))}
            </View>
          </View>
        </LinearGradient>

        {/* 3 Metrics Row */}
        <View style={[styles.metricsRow, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#cbd5e1' : cardBorder }]}>
          <View style={styles.metricItem}>
            <Text style={[styles.metricLabel, { color: subTextColor }]}>Active Spaces</Text>
            <Text style={[styles.metricValue, { color: textColor }]}>
              {liveDoctorData?.monitoredGardensCount ?? dashboardData?.metrics?.activeGardens ?? 0}
            </Text>
          </View>
          <View style={[styles.metricItem, styles.metricBorderLeft, { borderLeftColor: isLight ? '#e2e8f0' : 'rgba(0, 255, 135, 0.15)' }]}>
            <Text style={[styles.metricLabel, { color: subTextColor }]}>Monitored Pots</Text>
            <Text style={[styles.metricValue, { color: textColor }]}>
              {liveDoctorData?.monitoredPlantsCount ?? dashboardData?.metrics?.consultations ?? 0}
            </Text>
          </View>
          <View style={[styles.metricItem, styles.metricBorderLeft, { borderLeftColor: isLight ? '#e2e8f0' : 'rgba(0, 255, 135, 0.15)' }]}>
            <Text style={[styles.metricLabel, { color: subTextColor }]}>Critical Attention</Text>
            <Text style={[styles.metricValue, { color: '#f87171' }]}>
              {liveDoctorData?.criticalPlantsCount ?? dashboardData?.metrics?.followUps ?? 0}
            </Text>
          </View>
        </View>

        {/* Quick Actions Row */}
        <View style={styles.quickActionRow}>
          {[
            { label: '🌿 Open Studio', icon: 'medical-outline', action: () => router.push('/(partner)/garden-doctor' as any), bg: 'rgba(168, 85, 247, 0.15)', color: '#c084fc' },
            { label: '+ Add Task', icon: 'add-circle-outline', action: () => setModalType('TASK'), bg: theme.primaryLight, color: theme.primary },
            { label: '+ Recommendation', icon: 'chatbox-ellipses-outline', action: () => setModalType('RECOMMEND'), bg: '#eff6ff', color: '#2563eb' },
          ].map((act, idx) => (
            <TouchableOpacity
              key={idx}
              style={[styles.actionBtn, { backgroundColor: act.bg }]}
              activeOpacity={0.75}
              onPress={() => {
                tap();
                act.action();
              }}
            >
              <Ionicons name={act.icon as any} size={18} color={act.color} />
              <Text style={[styles.actionBtnText, { color: act.color }]}>{act.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Today's Tasks */}
        <View style={[styles.sectionCard, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#cbd5e1' : cardBorder }]}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: textColor }]}>Today's Advisory Tasks ({completedCount}/{tasks.length})</Text>
            <TouchableOpacity activeOpacity={0.7} onPress={() => setModalType('TASK')}>
              <Text style={[styles.viewAllText, { color: theme.primary }]}>+ New Task</Text>
            </TouchableOpacity>
          </View>

          {tasks.map((task) => (
            <TouchableOpacity
              key={task.id}
              activeOpacity={0.8}
              onPress={() => toggleTask(task.id)}
              style={[styles.taskItem, { borderBottomColor: isLight ? '#f1f5f9' : 'rgba(255, 255, 255, 0.06)' }, task.completed && { opacity: 0.7 }]}
            >
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => toggleTask(task.id)}
                style={[
                  styles.checkbox,
                  task.completed ? { backgroundColor: theme.primary, borderColor: theme.primary } : { borderColor: isLight ? '#cbd5e1' : 'rgba(0, 255, 135, 0.4)' },
                ]}
              >
                {task.completed && <Ionicons name="checkmark" size={13} color="#ffffff" />}
              </TouchableOpacity>

              <View style={[styles.taskIconBg, { backgroundColor: task.completed ? (isLight ? '#f1f5f9' : 'rgba(255, 255, 255, 0.05)') : theme.primaryLight }]}>
                <Ionicons name={task.icon as any} size={17} color={task.completed ? '#94a3b8' : task.color} />
              </View>

              <View style={styles.taskInfo}>
                <Text style={[styles.taskTitle, { color: textColor }, task.completed && styles.strikethrough]}>{task.title}</Text>
                <Text style={[styles.taskSubtitle, { color: subTextColor }]}>{task.client}</Text>
              </View>

              <Text style={[styles.taskTime, { color: subTextColor }]}>{task.time}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Garden Health Overview */}
        <View style={[styles.sectionCard, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#cbd5e1' : cardBorder }]}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: textColor }]}>Garden Health Status</Text>
            <View style={[styles.badgePill, { backgroundColor: isLight ? '#dcfce7' : '#f0fdf4' }]}>
              <Text style={{ color: '#166534', fontFamily: FONT.bold, fontSize: 11.5 }}>29 Total</Text>
            </View>
          </View>

          <View style={styles.healthStatsRow}>
            <View style={[styles.healthBox, { backgroundColor: isLight ? '#f0fdf4' : 'rgba(0, 255, 135, 0.08)', borderWidth: 1, borderColor: isLight ? '#bbf7d0' : 'rgba(0, 255, 135, 0.25)' }]}>
              <Text style={[styles.healthVal, { color: isLight ? '#15803d' : '#00ff87' }]}>{dashboardData?.gardenHealth?.excellent ?? 21}</Text>
              <Text style={[styles.healthSub, { color: subTextColor }]}>Excellent</Text>
            </View>
            <View style={[styles.healthBox, { backgroundColor: isLight ? '#fffbeb' : 'rgba(245, 158, 11, 0.08)', borderWidth: 1, borderColor: isLight ? '#fde68a' : 'rgba(245, 158, 11, 0.25)' }]}>
              <Text style={[styles.healthVal, { color: isLight ? '#b45309' : '#fbbf24' }]}>{dashboardData?.gardenHealth?.attention ?? 6}</Text>
              <Text style={[styles.healthSub, { color: subTextColor }]}>Attention</Text>
            </View>
            <View style={[styles.healthBox, { backgroundColor: isLight ? '#fef2f2' : 'rgba(239, 68, 68, 0.08)', borderWidth: 1, borderColor: isLight ? '#fecaca' : 'rgba(239, 68, 68, 0.25)' }]}>
              <Text style={[styles.healthVal, { color: isLight ? '#dc2626' : '#f87171' }]}>{dashboardData?.gardenHealth?.critical ?? 2}</Text>
              <Text style={[styles.healthSub, { color: subTextColor }]}>Critical</Text>
            </View>
          </View>
        </View>

        {/* Recent Activities */}
        <View style={[styles.sectionCard, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#cbd5e1' : cardBorder }]}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: textColor }]}>Recent Advisory Activity</Text>
            <TouchableOpacity activeOpacity={0.7}>
              <Text style={[styles.viewAllText, { color: theme.primary }]}>View All</Text>
            </TouchableOpacity>
          </View>

          {(dashboardData?.recentActivities ?? [
            { title: 'New Care Request', desc: 'Ranjeet Kumar - Rose Garden', time: '5m ago' },
            { title: 'Pruning Schedule Added', desc: 'Green Valley Lawn', time: '20m ago' },
            { title: 'Recommendation Sent', desc: 'Palm Resort Landscape', time: '1h ago' },
          ]).map((act: any, idx: number) => (
            <View key={idx} style={[styles.activityItem, { borderBottomColor: isLight ? '#f1f5f9' : 'rgba(255, 255, 255, 0.04)' }]}>
              <View style={[styles.activityDot, { backgroundColor: theme.accent }]} />
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={[styles.actTitle, { color: textColor }]}>{act.title}</Text>
                <Text style={[styles.actDesc, { color: subTextColor }]}>{act.desc}</Text>
              </View>
              <Text style={[styles.actTime, { color: subTextColor }]}>{act.time}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* Interactive Modal */}
      <Modal visible={modalType !== null} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: isLight ? '#ffffff' : cardBg, borderColor: isLight ? '#cbd5e1' : cardBorder }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: textColor }]}>
                {modalType === 'TASK' ? 'Add Advisory Task' : 'Send Garden Recommendation'}
              </Text>
              <TouchableOpacity onPress={() => setModalType(null)}>
                <Ionicons name="close-circle" size={24} color={subTextColor} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.inputLabel, { color: subTextColor }]}>Client / Garden Name</Text>
            <TextInput
              style={[styles.modalInput, { backgroundColor: isLight ? '#f8fafc' : '#0a1a12', borderColor: isLight ? '#cbd5e1' : 'rgba(0, 255, 135, 0.25)', color: textColor }]}
              placeholder="e.g. Sukhdham Estate"
              placeholderTextColor={subTextColor}
              value={clientName}
              onChangeText={setClientName}
            />

            <Text style={[styles.inputLabel, { color: subTextColor }]}>
              {modalType === 'TASK' ? 'Task Title' : 'Recommendation Details'}
            </Text>
            <TextInput
              style={[styles.modalInput, { height: 75, textAlignVertical: 'top', backgroundColor: isLight ? '#f8fafc' : '#0a1a12', borderColor: isLight ? '#cbd5e1' : 'rgba(0, 255, 135, 0.25)', color: textColor }]}
              multiline
              placeholder={modalType === 'TASK' ? 'e.g. Inspect Marigold Pest Attack' : 'e.g. Apply 5kg Organic Vermicompost this week'}
              placeholderTextColor={subTextColor}
              value={noteText}
              onChangeText={setNoteText}
            />

            <TouchableOpacity style={[styles.modalSubmitBtn, { backgroundColor: theme.primary }]} onPress={handleSaveModal}>
              <Text style={styles.modalSubmitText}>Save & Send</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Patient Botanical Health Inspection Modal */}
      <DoctorBotanicalInspectionModal
        visible={!!inspectedGardenerId}
        gardenerId={inspectedGardenerId}
        onClose={() => setInspectedGardenerId(null)}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: SPACING.lg, gap: SPACING.lg, paddingBottom: SPACING.xxl },
  studioBanner: {
    borderRadius: RADIUS.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(168, 85, 247, 0.35)',
  },
  studioBannerGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 20,
    gap: 16,
  },
  studioBannerContent: {
    flex: 1,
    gap: 4,
  },
  studioBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(168, 85, 247, 0.2)',
    alignSelf: 'flex-start',
    marginBottom: 2,
  },
  studioBadgeText: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#c084fc',
    textTransform: 'uppercase',
  },
  studioBannerTitle: {
    fontSize: 18,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
  studioBannerSub: {
    fontSize: 12.5,
    fontFamily: FONT.regular,
    color: '#cbd5e1',
    lineHeight: 18,
  },
  studioArrowBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#a855f7',
    justifyContent: 'center',
    alignItems: 'center',
  },
  assignedCard: { borderRadius: RADIUS.xl, padding: SPACING.xl, overflow: 'hidden' },
  watermark: { position: 'absolute', top: -12, right: -16, opacity: 0.08 },
  cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardLabelText: { fontSize: 13.5, color: '#94a3b8', fontFamily: FONT.semiBold },
  badgePill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.pill },
  badgePillText: { fontSize: 11, fontFamily: FONT.bold },
  assignedCount: { fontSize: 34, fontFamily: FONT.extraBold, color: '#ffffff', marginTop: 6, letterSpacing: -0.6 },
  sparklineContainer: { marginTop: 18, height: 50, justifyContent: 'flex-end' },
  sparklineBarRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingHorizontal: 10 },
  sparklineBar: { width: 22, borderRadius: 7 },
  metricsRow: {
    flexDirection: 'row',
    backgroundColor: '#04160c',
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    borderWidth: 1.2,
    borderColor: 'rgba(0, 255, 135, 0.22)',
    ...premiumShadow('#00ff87', 'sm'),
  },
  metricItem: { flex: 1, alignItems: 'center' },
  metricBorderLeft: { borderLeftWidth: 1, borderLeftColor: 'rgba(0, 255, 135, 0.15)' },
  metricLabel: { fontSize: 11.5, color: '#94a3b8', fontFamily: FONT.medium },
  metricValue: { fontSize: 17, fontFamily: FONT.extraBold, color: '#ffffff', marginTop: 5 },
  quickActionRow: { flexDirection: 'row', gap: 10 },
  actionBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, borderRadius: RADIUS.md },
  actionBtnText: { fontSize: 12.5, fontFamily: FONT.bold },
  sectionCard: {
    backgroundColor: '#04160c',
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    borderWidth: 1.2,
    borderColor: 'rgba(0, 255, 135, 0.20)',
    ...premiumShadow('#00ff87', 'sm'),
  },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  sectionTitle: { fontSize: 15.5, fontFamily: FONT.bold, color: '#ffffff', letterSpacing: -0.1 },
  viewAllText: { fontSize: 12.5, fontFamily: FONT.bold },
  taskItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: 'rgba(255, 255, 255, 0.06)' },
  checkbox: { width: 20, height: 20, borderRadius: 5, alignItems: 'center', justifyContent: 'center', marginRight: 10, borderWidth: 1.2, borderColor: 'rgba(0, 255, 135, 0.4)' },
  taskIconBg: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  taskInfo: { flex: 1, marginLeft: 10 },
  taskTitle: { fontSize: 13.5, fontFamily: FONT.bold, color: '#ffffff' },
  strikethrough: { textDecorationLine: 'line-through', color: '#64748b' },
  taskSubtitle: { fontSize: 12, color: '#94a3b8', fontFamily: FONT.medium, marginTop: 2 },
  taskTime: { fontSize: 12, fontFamily: FONT.bold, color: '#94a3b8' },
  healthStatsRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  healthBox: { flex: 1, padding: 14, borderRadius: RADIUS.md, alignItems: 'center' },
  healthVal: { fontSize: 22, fontFamily: FONT.extraBold },
  healthSub: { fontSize: 11.5, color: '#94a3b8', fontFamily: FONT.medium, marginTop: 2 },
  activityItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  activityDot: { width: 8, height: 8, borderRadius: 4 },
  actTitle: { fontSize: 13, fontFamily: FONT.bold, color: '#ffffff' },
  actDesc: { fontSize: 11.5, color: '#94a3b8', fontFamily: FONT.medium },
  actTime: { fontSize: 11, color: '#94a3b8', fontFamily: FONT.medium },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(2, 13, 6, 0.85)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalContent: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: '#04160c',
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    borderWidth: 1.2,
    borderColor: 'rgba(0, 255, 135, 0.25)',
    ...premiumShadow('#00ff87', 'lg'),
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  modalTitle: { fontSize: 17, fontFamily: FONT.bold, color: '#ffffff' },
  inputLabel: { fontSize: 13, fontFamily: FONT.bold, color: '#94a3b8', marginTop: 10, marginBottom: 6 },
  modalInput: {
    borderWidth: 1.2,
    borderColor: 'rgba(0, 255, 135, 0.25)',
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: '#ffffff',
    backgroundColor: '#072414',
  },
  modalSubmitBtn: { marginTop: 20, borderRadius: RADIUS.md, paddingVertical: 14, alignItems: 'center' },
  modalSubmitText: { color: '#ffffff', fontFamily: FONT.bold, fontSize: 15 },
});

