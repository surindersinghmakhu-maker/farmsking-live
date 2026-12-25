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
  ImageBackground,
  Alert,
  useWindowDimensions,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from '@/src/utils/haptics';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { apiClient } from '@/src/api/client';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { useAuth } from '@/src/store/auth-context';
import { usePullToRefresh } from '@/src/hooks/usePullToRefresh';
import { useDoctorGardenDashboard } from '@/src/hooks/useGardens';
import { DoctorBotanicalInspectionModal } from '@/src/components/DoctorBotanicalInspectionModal';
import { Avatar } from '@/src/components/Avatar';
import {
  CONSULTANT_PLAN_PRICING,
  ConsultantPlanTier,
  computeDaysRemaining,
} from '@/constants/ConsultantPlans';

const FLORAL_HEADER_BG = require('@/assets/images/gardener_floral_header.jpg');

interface AssignedGardenerCard {
  id: string;
  name: string;
  planTier: ConsultantPlanTier;
  planType: string;
  startDateIso: string;
  oneTimeUsed?: boolean;
  scheduleSaved?: boolean;
  plantingsCount: number;
  highlightPlanting: string;
  category: 'Plant' | 'Tree' | 'Garden';
  doneTasks: number;
  skippedTasks: number;
  autoSkippedTasks: number;
}

interface PrescribedTaskItem {
  id: string;
  gardenerName: string;
  plantingName: string;
  task: string;
  dose: string;
  storeItem: string;
  couponCode: string;
  dueDate: string;
  status: 'PENDING' | 'DONE' | 'SKIPPED';
}

const tap = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};

const STORE_SUGGESTIONS = [
  'Organic Neem Cake',
  'Vermicompost (2 kg)',
  'Neem Oil Spray (250 ml)',
  'Coco-Peat Brick',
  'Liquid Seaweed Tonic',
];

export const GardenAdvisorDashboardView: React.FC = () => {
  const { colors: tConfig, isDark } = useExecutiveTheme();
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768;
  const { refreshing, onRefresh } = usePullToRefresh();

  const { data: liveGardenData } = useDoctorGardenDashboard();
  const [inspectedGardenerId, setInspectedGardenerId] = useState<string | null>(null);
  const [dashboardData, setDashboardData] = useState<any>(null);

  const [gardeners, setGardeners] = useState<AssignedGardenerCard[]>([]);
  const [prescribedTasks, setPrescribedTasks] = useState<PrescribedTaskItem[]>([]);
  const [activeTab, setActiveTab] = useState<'ALL' | 'Plant' | 'Tree' | 'Garden'>('ALL');

  // Prescribe Task + Dose + Store Item + Coupon Modal
  const [showPrescribeModal, setShowPrescribeModal] = useState(false);
  const [targetGardener, setTargetGardener] = useState('');
  const [targetPlanting, setTargetPlanting] = useState('');
  const [taskText, setTaskText] = useState('');
  const [doseText, setDoseText] = useState('');
  const [storeItem, setStoreItem] = useState(STORE_SUGGESTIONS[0]);
  const [couponCode, setCouponCode] = useState('ADV10');
  const [dueDate, setDueDate] = useState('Tomorrow');
  const [showStorePicker, setShowStorePicker] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const { data } = await apiClient.get('/dashboards/garden-advisor');
        if (mounted && data) {
          setDashboardData(data);
        }
      } catch (_err) {
        // Keep local advisor state usable offline
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const cardSurface = {
    backgroundColor: isDark ? '#111827' : '#ffffff',
    borderColor: isDark ? 'rgba(255,255,255,0.09)' : '#e2e8f0',
  };
  const titleColor = isDark ? '#f8fafc' : '#0f172a';
  const mutedColor = isDark ? '#94a3b8' : '#64748b';
  const subtleBg = isDark ? 'rgba(255,255,255,0.06)' : '#f8fafc';

  const profileName = user?.name || dashboardData?.profile?.name || 'Consultant';
  const profilePhoto = user?.photoUrl || dashboardData?.profile?.avatarUrl || undefined;

  const rawAssigned = (liveGardenData as any)?.assignedGardeners;
  const liveGardenerList: AssignedGardenerCard[] =
    Array.isArray(rawAssigned) && rawAssigned.length > 0
      ? rawAssigned.map((g: any, idx: number): AssignedGardenerCard => {
          const id = String(g.id ?? idx);
          const localOverride = gardeners.find((lg) => lg.id === id);
          return {
            id,
            name: g.name || 'Gardener',
            planTier: g.plan === 'VIP' ? 'MONTHLY_30D' : 'ONE_TIME',
            planType: g.plan === 'VIP' ? 'Monthly ₹299' : 'One-Time ₹99',
            startDateIso: g.startDate || new Date().toISOString(),
            oneTimeUsed: localOverride?.oneTimeUsed,
            scheduleSaved: localOverride?.scheduleSaved,
            plantingsCount: Number(g.gardensCount ?? g.plantsCount ?? 1),
            highlightPlanting: g.primarySpace || 'My Planting',
            category: 'Garden',
            doneTasks: Number(g.completedTasks ?? 0),
            skippedTasks: Number(g.skippedTasks ?? 0),
            autoSkippedTasks: Number(g.autoSkippedTasks ?? 0),
          };
        })
      : [];

  const visibleGardeners =
    activeTab === 'ALL'
      ? liveGardenerList
      : liveGardenerList.filter((g) => g.category === activeTab);

  const [targetGardenerId, setTargetGardenerId] = useState<string>('');
  const [batchScheduleRows, setBatchScheduleRows] = useState<
    Array<{ id: string; dayOffset: string; task: string; dose: string }>
  >([{ id: 'row-1', dayOffset: '0', task: '', dose: '' }]);

  const activeTargetCard = liveGardenerList.find((g) => g.id === targetGardenerId || g.name === targetGardener);
  const activeTier: ConsultantPlanTier = activeTargetCard?.planTier ?? 'MONTHLY_30D';
  const activeDaysLeft = activeTargetCard ? computeDaysRemaining(activeTargetCard.startDateIso, 30) : 30;
  const isMonthlyExpired = activeTier === 'MONTHLY_30D' && activeDaysLeft <= 0;
  const isOneTimeLocked = activeTier === 'ONE_TIME' && Boolean(activeTargetCard?.oneTimeUsed);
  const isScheduleLocked = activeTier === 'SCHEDULE_PACK' && Boolean(activeTargetCard?.scheduleSaved);

  const handleSavePrescription = () => {
    if (isMonthlyExpired) {
      Alert.alert('30-Day Plan Completed', '30 days have passed for this plan. New tasks cannot be added.');
      return;
    }
    if (isOneTimeLocked) {
      Alert.alert('One-Time Limit Reached', 'Only 1 schedule is allowed in a One-Time Consult.');
      return;
    }
    if (isScheduleLocked) {
      Alert.alert('Schedule Already Saved', 'The 30-day schedule batch for this plan has already been delivered.');
      return;
    }

    if (activeTier === 'SCHEDULE_PACK') {
      const validRows = batchScheduleRows.filter((r) => r.task.trim());
      if (validRows.length === 0) {
        Alert.alert('Tasks Required', 'Add at least one task (Day 0 to Day 30) before saving.');
        return;
      }
      for (const r of validRows) {
        const d = Number(r.dayOffset);
        if (!Number.isFinite(d) || d < 0 || d > 30) {
          Alert.alert('Invalid Day Range', 'Schedule tasks must be between Day 0 (Today) and Day 30.');
          return;
        }
      }
      tap();
      const newItems: PrescribedTaskItem[] = validRows.map((r, i) => {
        const dueDt = new Date(Date.now() + Number(r.dayOffset) * 24 * 60 * 60 * 1000);
        return {
          id: `pt-${Date.now()}-${i}`,
          gardenerName: targetGardener,
          plantingName: targetPlanting.trim() || 'Primary Planting',
          task: r.task.trim(),
          dose: r.dose.trim() || 'As advised',
          storeItem,
          couponCode: couponCode.trim().toUpperCase() || 'ADV10',
          dueDate: dueDt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }),
          status: 'PENDING',
        };
      });
      setPrescribedTasks((prev) => [...newItems, ...prev]);
      setGardeners((prev) =>
        prev.map((g) => (g.id === activeTargetCard?.id ? { ...g, scheduleSaved: true } : g)),
      );
      setBatchScheduleRows([{ id: `row-${Date.now()}`, dayOffset: '0', task: '', dose: '' }]);
      setShowPrescribeModal(false);
      Alert.alert('Schedule Saved', `${newItems.length} tasks (Day 0–30) sent to ${targetGardener}.`);
      return;
    }

    if (!taskText.trim()) {
      Alert.alert('Task Required', 'Please enter the care task for the Gardener.');
      return;
    }
    tap();
    const newItem: PrescribedTaskItem = {
      id: `pt-${Date.now()}`,
      gardenerName: targetGardener,
      plantingName: targetPlanting.trim() || 'Primary Planting',
      task: taskText.trim(),
      dose: doseText.trim() || 'As advised',
      storeItem,
      couponCode: couponCode.trim().toUpperCase() || 'ADV10',
      dueDate: dueDate.trim() || 'Today',
      status: 'PENDING',
    };
    setPrescribedTasks((prev) => [newItem, ...prev]);
    if (activeTier === 'ONE_TIME' && activeTargetCard?.id) {
      setGardeners((prev) =>
        prev.map((g) => (g.id === activeTargetCard.id ? { ...g, oneTimeUsed: true } : g)),
      );
    }
    setTargetPlanting('');
    setTaskText('');
    setDoseText('');
    setShowPrescribeModal(false);
    Alert.alert(
      'Task Assigned',
      `Care task sent to ${newItem.gardenerName} with coupon ${newItem.couponCode} attached.`
    );
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: isDark ? tConfig.bg : '#f4f9f4' }]}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor="#16a34a"
          colors={['#16a34a', '#0284c7']}
        />
      }
    >
      {/* Multi-Color Floral Advisor Header (King ID Photo + Shadow Fade) */}
      <ImageBackground
        source={FLORAL_HEADER_BG}
        resizeMode="cover"
        style={styles.floralHeader}
        imageStyle={styles.floralHeaderImage}
      >
        <LinearGradient
          colors={
            isDark
              ? ['rgba(15,23,42,0.88)', 'rgba(15,23,42,0.28)', 'rgba(15,23,42,0.0)']
              : ['rgba(255,255,255,0.88)', 'rgba(255,255,255,0.28)', 'rgba(255,255,255,0.0)']
          }
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={[styles.floralOverlay, isDesktop && styles.floralOverlayDesktop]}
        >
          <View style={styles.headerMainRow}>
            <LinearGradient
              colors={
                isDark
                  ? ['rgba(15,23,42,0.95)', 'rgba(15,23,42,0.75)', 'rgba(15,23,42,0.0)']
                  : ['rgba(255,255,255,0.98)', 'rgba(255,255,255,0.78)', 'rgba(255,255,255,0.0)']
              }
              locations={[0, 0.65, 1]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={styles.profileCapsule}
            >
              <View style={styles.avatarRing}>
                <Avatar uri={profilePhoto} size={isDesktop ? 48 : 44} />
              </View>
              <View style={styles.flexMin}>
                <Text style={[styles.greetingText, { color: isDark ? '#86efac' : '#15803d' }]}>
                  GARDEN MODULE
                </Text>
                <Text style={[styles.profileNameText, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                  {profileName}
                </Text>
                <LinearGradient
                  colors={['#7c3aed', '#0284c7']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={[styles.rolePill, { opacity: 0.5 }]}
                >
                  <Ionicons name="shield-checkmark" size={11} color="#ffffff" />
                  <Text style={styles.rolePillText}>Consultant</Text>
                </LinearGradient>
              </View>
            </LinearGradient>

            <View
              style={[
                styles.ratingPill,
                {
                  backgroundColor: isDark ? 'rgba(15,23,42,0.28)' : 'rgba(255,255,255,0.20)',
                  borderColor: 'rgba(255,255,255,0.55)',
                },
              ]}
            >
              <Ionicons name="star" size={16} color="#fde047" />
              <Text style={[styles.ratingText, styles.transparentTextShadow]}>4.9</Text>
            </View>
          </View>
        </LinearGradient>
      </ImageBackground>

      <View style={[styles.content, isDesktop && styles.contentDesktop]}>
        {/* Compact Summary Row */}
        <View style={[styles.metricsRow, cardSurface, premiumShadow('#0f172a', 'sm')]}>
          <View style={styles.metricItem}>
            <Text style={[styles.metricLabel, { color: mutedColor }]}>Gardeners</Text>
            <Text style={[styles.metricValue, { color: titleColor }]}>{liveGardenerList.length}</Text>
          </View>
          <View style={[styles.metricItem, styles.metricBorderLeft, { borderLeftColor: cardSurface.borderColor }]}>
            <Text style={[styles.metricLabel, { color: mutedColor }]}>Tasks Sent</Text>
            <Text style={[styles.metricValue, { color: '#16a34a' }]}>{prescribedTasks.length}</Text>
          </View>
          <View style={[styles.metricItem, styles.metricBorderLeft, { borderLeftColor: cardSurface.borderColor }]}>
            <Text style={[styles.metricLabel, { color: mutedColor }]}>Coupon</Text>
            <Text style={[styles.metricValue, { color: '#7c3aed', fontSize: 16 }]}>ADV10</Text>
          </View>
        </View>

        {/* Primary Action: Prescribe Task + Dose + Store Coupon Link */}
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => {
            tap();
            setTargetGardener(liveGardenerList[0]?.name ?? '');
            setShowPrescribeModal(true);
          }}
        >
          <LinearGradient
            colors={['#16a34a', '#0d9488']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.primaryCta, premiumShadow('#16a34a', 'md')]}
          >
            <View style={styles.ctaIconCircle}>
              <Ionicons name="add" size={20} color="#15803d" />
            </View>
            <View style={styles.flexMin}>
              <Text style={styles.ctaTitle}>Assign Care Task & Dose</Text>
              <Text style={styles.ctaSub}>Share Store item link with your coupon code</Text>
            </View>
            <Ionicons name="arrow-forward-circle" size={24} color="#ffffff" />
          </LinearGradient>
        </TouchableOpacity>

        {/* 3 Official Pricing Plans */}
        <View style={styles.pricingRow}>
          {['Consult ₹99', 'Monthly ₹299', 'Per Plant ₹49'].map((plan) => (
            <View key={plan} style={[styles.planChip, cardSurface]}>
              <Ionicons name="ribbon-outline" size={13} color="#7c3aed" />
              <Text style={[styles.planChipText, { color: titleColor }]} numberOfLines={1}>
                {plan}
              </Text>
            </View>
          ))}
        </View>

        {/* Assigned Gardeners Section with Single-Line Shadowed Tabs */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionTitle, { color: titleColor }]}>Assigned Gardeners</Text>
            <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#16a34a' }}>
              {visibleGardeners.length} Active
            </Text>
          </View>

          <View
            style={[
              styles.segmentedBar,
              cardSurface,
              premiumShadow('#0f172a', 'sm'),
            ]}
          >
            {(['Plant', 'Tree', 'Garden'] as const).map((tab) => {
              const active = activeTab === tab;
              const color = tab === 'Plant' ? '#e11d48' : tab === 'Tree' ? '#15803d' : '#0284c7';
              return (
                <TouchableOpacity
                  key={tab}
                  activeOpacity={0.85}
                  onPress={() => {
                    tap();
                    setActiveTab(active ? 'ALL' : tab);
                  }}
                  style={[
                    styles.segmentBtn,
                    active && { backgroundColor: color },
                  ]}
                >
                  <Text style={[styles.segmentText, { color: active ? '#ffffff' : titleColor }]} numberOfLines={1}>
                    {tab}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {visibleGardeners.length === 0 ? (
            <View style={[styles.gardenerCard, cardSurface, { alignItems: 'center', paddingVertical: 20 }]}>
              <Ionicons name="people-outline" size={28} color={mutedColor} />
              <Text style={[styles.gardenerName, { color: titleColor, marginTop: 6 }]}>
                No Assigned Gardeners Yet
              </Text>
              <Text style={[styles.gardenerMeta, { color: mutedColor, textAlign: 'center' }]}>
                Gardeners who book your consultation plan will appear here.
              </Text>
            </View>
          ) : (
            visibleGardeners.map((g) => (
            <TouchableOpacity
              key={g.id}
              activeOpacity={0.86}
              onPress={() => {
                tap();
                setInspectedGardenerId(g.id);
              }}
              style={[styles.gardenerCard, cardSurface, premiumShadow('#0f172a', 'sm')]}
            >
              <View style={styles.gardenerTopRow}>
                <View style={styles.gardenerAvatar}>
                  <MaterialCommunityIcons name="flower-outline" size={22} color="#16a34a" />
                </View>
                <View style={styles.flexMin}>
                  <Text style={[styles.gardenerName, { color: titleColor }]} numberOfLines={1}>
                    {g.name}
                  </Text>
                  <Text style={[styles.gardenerMeta, { color: mutedColor }]} numberOfLines={1}>
                    {g.highlightPlanting} • {g.plantingsCount} Plantings
                  </Text>
                </View>
                <View style={[styles.planBadge, { backgroundColor: isDark ? 'rgba(124,58,237,0.2)' : '#ede9fe' }]}>
                  <Text style={{ fontSize: 9.5, fontFamily: FONT.extraBold, color: isDark ? '#ddd6fe' : '#6d28d9' }}>
                    {g.planType}
                  </Text>
                </View>
              </View>

              <View style={styles.adherenceRow}>
                <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#15803d' }}>
                  Done {g.doneTasks}
                </Text>
                <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#64748b' }}>
                  • Skip {g.skippedTasks}
                </Text>
                <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#dc2626' }}>
                  • Auto-Skip {g.autoSkippedTasks}
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    tap();
                    setTargetGardenerId(g.id);
                    setTargetGardener(g.name);
                    setTargetPlanting(g.highlightPlanting);
                    setShowPrescribeModal(true);
                  }}
                  style={{ marginLeft: 'auto' }}
                >
                  <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: '#16a34a' }}>
                    {g.planTier === 'MONTHLY_30D'
                      ? `+ Task (${computeDaysRemaining(g.startDateIso, 30)}d left)`
                      : g.planTier === 'ONE_TIME' && g.oneTimeUsed
                        ? '1/1 Sent'
                        : g.planTier === 'SCHEDULE_PACK' && g.scheduleSaved
                          ? 'Schedule Sent'
                          : '+ Task'}
                  </Text>
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          )))}
        </View>

        {/* Prescribed Tasks & Store Coupon Links Table */}
        <View style={[styles.sectionCard, cardSurface, premiumShadow('#0f172a', 'sm')]}>
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionTitle, { color: titleColor }]}>Recent Tasks & Dose</Text>
            <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: mutedColor }}>
              {prescribedTasks.length} Sent
            </Text>
          </View>
          {prescribedTasks.length === 0 ? (
            <View style={{ alignItems: 'center', paddingVertical: 16 }}>
              <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: mutedColor }}>
                No prescribed tasks sent yet.
              </Text>
            </View>
          ) : (
            prescribedTasks.map((pt, idx) => (
            <View
              key={pt.id}
              style={[
                styles.taskRow,
                { borderBottomColor: cardSurface.borderColor },
                idx === prescribedTasks.length - 1 && { borderBottomWidth: 0 },
              ]}
            >
              <View style={styles.flexMin}>
                <Text style={[styles.taskTitle, { color: titleColor }]} numberOfLines={1}>
                  {pt.task}
                </Text>
                <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: mutedColor }} numberOfLines={1}>
                  {pt.gardenerName} • {pt.plantingName} • {pt.dose}
                </Text>
                <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#7c3aed', marginTop: 1 }}>
                  Store: {pt.storeItem} ({pt.couponCode})
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 3 }}>
                <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: mutedColor }}>{pt.dueDate}</Text>
                <View
                  style={{
                    paddingHorizontal: 7,
                    paddingVertical: 2,
                    borderRadius: 999,
                    backgroundColor: pt.status === 'DONE' ? '#dcfce7' : '#fef3c7',
                  }}
                >
                  <Text
                    style={{
                      fontSize: 9.5,
                      fontFamily: FONT.extraBold,
                      color: pt.status === 'DONE' ? '#166534' : '#92400e',
                    }}
                  >
                    {pt.status === 'DONE' ? 'Done ✓' : 'Pending'}
                  </Text>
                </View>
              </View>
            </View>
          )))}
        </View>
      </View>

      {/* Prescribe Task + Dose + Store Coupon Modal */}
      <Modal visible={showPrescribeModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, cardSurface]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: titleColor }]}>Assign Task & Dose</Text>
              <TouchableOpacity onPress={() => setShowPrescribeModal(false)}>
                <Ionicons name="close-circle" size={26} color={mutedColor} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 10 }}>
              <Text style={[styles.inputLabel, { color: titleColor }]}>Gardener</Text>
              <TextInput
                style={[styles.input, { color: titleColor, backgroundColor: subtleBg, borderColor: cardSurface.borderColor }]}
                value={targetGardener}
                onChangeText={setTargetGardener}
                placeholder="Gardener name"
                placeholderTextColor={mutedColor}
              />

              <Text style={[styles.inputLabel, { color: titleColor }]}>Planting Name</Text>
              <TextInput
                style={[styles.input, { color: titleColor, backgroundColor: subtleBg, borderColor: cardSurface.borderColor }]}
                value={targetPlanting}
                onChangeText={setTargetPlanting}
                placeholder="e.g. Red Rose, Mango Tree, Kitchen Garden"
                placeholderTextColor={mutedColor}
              />

              {/* Plan Rule Status Banner */}
              <View
                style={{
                  backgroundColor: isMonthlyExpired || isOneTimeLocked || isScheduleLocked ? '#fef2f2' : '#f0fdf4',
                  borderWidth: 1,
                  borderColor: isMonthlyExpired || isOneTimeLocked || isScheduleLocked ? '#fecaca' : '#bbf7d0',
                  borderRadius: 10,
                  padding: 8,
                }}
              >
                <Text
                  style={{
                    fontSize: 11,
                    fontFamily: FONT.bold,
                    color: isMonthlyExpired || isOneTimeLocked || isScheduleLocked ? '#dc2626' : '#15803d',
                  }}
                >
                  {activeTier === 'ONE_TIME'
                    ? isOneTimeLocked
                      ? 'One-Time Consult: 1/1 schedule already sent.'
                      : 'One-Time Consult: 1 single schedule allowed.'
                    : activeTier === 'SCHEDULE_PACK'
                      ? isScheduleLocked
                        ? 'Get a Schedule: 30-day batch already saved.'
                        : 'Get a Schedule: Add tasks (Day 0 to Day 30) & save all at once.'
                      : isMonthlyExpired
                        ? 'Monthly Service: 30 days completed — adding new tasks is closed.'
                        : `Monthly Service: ${activeDaysLeft} of 30 days left to add tasks.`}
                </Text>
              </View>

              {activeTier === 'SCHEDULE_PACK' ? (
                <View style={{ gap: 8 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={[styles.inputLabel, { color: titleColor }]}>Batch Tasks (Day 0–30) *</Text>
                    <TouchableOpacity
                      onPress={() =>
                        setBatchScheduleRows((prev) => [
                          ...prev,
                          { id: `row-${Date.now()}`, dayOffset: '1', task: '', dose: '' },
                        ])
                      }
                      style={{ backgroundColor: '#dcfce7', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 }}
                    >
                      <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#15803d' }}>+ Add Row</Text>
                    </TouchableOpacity>
                  </View>
                  {batchScheduleRows.map((row, rIdx) => (
                    <View key={row.id} style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                      <TextInput
                        style={[styles.input, { width: 58, color: titleColor, backgroundColor: subtleBg, borderColor: cardSurface.borderColor, textAlign: 'center' }]}
                        value={row.dayOffset}
                        onChangeText={(v) =>
                          setBatchScheduleRows((prev) =>
                            prev.map((item, i) => (i === rIdx ? { ...item, dayOffset: v.replace(/[^0-9]/g, '') } : item)),
                          )
                        }
                        keyboardType="numeric"
                        placeholder="Day"
                        placeholderTextColor={mutedColor}
                      />
                      <TextInput
                        style={[styles.input, { flex: 1, color: titleColor, backgroundColor: subtleBg, borderColor: cardSurface.borderColor }]}
                        value={row.task}
                        onChangeText={(v) =>
                          setBatchScheduleRows((prev) =>
                            prev.map((item, i) => (i === rIdx ? { ...item, task: v } : item)),
                          )
                        }
                        placeholder="Task (e.g. Water / Feed)"
                        placeholderTextColor={mutedColor}
                      />
                      <TextInput
                        style={[styles.input, { width: 82, color: titleColor, backgroundColor: subtleBg, borderColor: cardSurface.borderColor }]}
                        value={row.dose}
                        onChangeText={(v) =>
                          setBatchScheduleRows((prev) =>
                            prev.map((item, i) => (i === rIdx ? { ...item, dose: v } : item)),
                          )
                        }
                        placeholder="Dose"
                        placeholderTextColor={mutedColor}
                      />
                    </View>
                  ))}
                </View>
              ) : (
                <>
                  <Text style={[styles.inputLabel, { color: titleColor }]}>Care Task *</Text>
                  <TextInput
                    style={[styles.input, { color: titleColor, backgroundColor: subtleBg, borderColor: cardSurface.borderColor }]}
                    value={taskText}
                    onChangeText={setTaskText}
                    placeholder="e.g. Spray Neem Oil on leaves"
                    placeholderTextColor={mutedColor}
                  />

                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <View style={styles.flexMin}>
                      <Text style={[styles.inputLabel, { color: titleColor }]}>Dose</Text>
                      <TextInput
                        style={[styles.input, { color: titleColor, backgroundColor: subtleBg, borderColor: cardSurface.borderColor }]}
                        value={doseText}
                        onChangeText={setDoseText}
                        placeholder="e.g. 5ml / 1L"
                        placeholderTextColor={mutedColor}
                      />
                    </View>
                    <View style={styles.flexMin}>
                      <Text style={[styles.inputLabel, { color: titleColor }]}>Due Date</Text>
                      <TextInput
                        style={[styles.input, { color: titleColor, backgroundColor: subtleBg, borderColor: cardSurface.borderColor }]}
                        value={dueDate}
                        onChangeText={setDueDate}
                        placeholder="e.g. Today"
                        placeholderTextColor={mutedColor}
                      />
                    </View>
                  </View>
                </>
              )}

              <Text style={[styles.inputLabel, { color: titleColor }]}>Store Item Link</Text>
              <TouchableOpacity
                onPress={() => setShowStorePicker(true)}
                style={[
                  styles.input,
                  {
                    backgroundColor: subtleBg,
                    borderColor: cardSurface.borderColor,
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  },
                ]}
              >
                <Text style={{ fontSize: 13.5, fontFamily: FONT.semiBold, color: titleColor }} numberOfLines={1}>
                  {storeItem}
                </Text>
                <Ionicons name="chevron-down" size={18} color={mutedColor} />
              </TouchableOpacity>

              <Text style={[styles.inputLabel, { color: titleColor }]}>Consultant Coupon Code (Discount + Commission)</Text>
              <TextInput
                style={[styles.input, { color: titleColor, backgroundColor: subtleBg, borderColor: cardSurface.borderColor }]}
                value={couponCode}
                onChangeText={setCouponCode}
                placeholder="e.g. ADV10"
                placeholderTextColor={mutedColor}
                autoCapitalize="characters"
              />

              <TouchableOpacity
                activeOpacity={0.88}
                disabled={isMonthlyExpired || isOneTimeLocked || isScheduleLocked}
                onPress={handleSavePrescription}
                style={[
                  styles.saveBtn,
                  (isMonthlyExpired || isOneTimeLocked || isScheduleLocked) && { backgroundColor: '#94a3b8' },
                ]}
              >
                <Text style={styles.saveBtnText}>
                  {activeTier === 'SCHEDULE_PACK'
                    ? 'Save All Schedule Tasks (0–30d)'
                    : isMonthlyExpired
                      ? '30-Day Plan Ended'
                      : isOneTimeLocked
                        ? '1/1 Schedule Sent'
                        : 'Send Task & Store Link'}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Store Item Dropdown Modal */}
      <Modal visible={showStorePicker} animationType="fade" transparent>
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setShowStorePicker(false)}
          style={styles.modalOverlay}
        >
          <View style={[styles.modalSheet, cardSurface, { maxWidth: 360 }]}>
            <Text style={[styles.modalTitle, { color: titleColor, marginBottom: 8 }]}>Select Store Item</Text>
            {STORE_SUGGESTIONS.map((item) => (
              <TouchableOpacity
                key={item}
                onPress={() => {
                  setStoreItem(item);
                  setShowStorePicker(false);
                }}
                style={{
                  paddingVertical: 11,
                  paddingHorizontal: 10,
                  borderBottomWidth: 1,
                  borderBottomColor: cardSurface.borderColor,
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <Text style={{ fontSize: 13.5, fontFamily: FONT.semiBold, color: titleColor }}>{item}</Text>
                {storeItem === item ? <Ionicons name="checkmark-circle" size={18} color="#16a34a" /> : null}
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Existing Live Botanical Inspection Modal (Preserved for real assigned Gardeners) */}
      <DoctorBotanicalInspectionModal
        visible={Boolean(inspectedGardenerId)}
        gardenerId={inspectedGardenerId}
        onClose={() => setInspectedGardenerId(null)}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  flexMin: { flex: 1, minWidth: 0 },
  floralHeader: { width: '100%', overflow: 'hidden' },
  floralHeaderImage: { width: '100%', height: '100%' },
  floralOverlay: { paddingHorizontal: SPACING.md, paddingTop: 14, paddingBottom: 22 },
  floralOverlayDesktop: { paddingHorizontal: SPACING.xl, paddingTop: 16, paddingBottom: 24 },
  headerMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    maxWidth: 1120,
    width: '100%',
    alignSelf: 'center',
  },
  profileCapsule: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    paddingLeft: 6,
    paddingRight: 20,
    borderRadius: 20,
  },
  avatarRing: {
    borderRadius: 999,
    borderWidth: 2.5,
    borderColor: '#7c3aed',
    padding: 2,
    backgroundColor: '#ffffff',
  },
  greetingText: { fontSize: 10, fontFamily: FONT.extraBold, letterSpacing: 0.5 },
  profileNameText: { fontSize: 16, fontFamily: FONT.extraBold, lineHeight: 20 },
  rolePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
    marginTop: 3,
  },
  rolePillText: { color: '#ffffff', fontSize: 10, fontFamily: FONT.extraBold },
  ratingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
    flexShrink: 0,
  },
  ratingText: { fontSize: 13.5, fontFamily: FONT.extraBold, color: '#ffffff' },
  transparentTextShadow: {
    textShadowColor: 'rgba(0,0,0,0.45)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  content: { padding: 12, gap: 10, paddingBottom: SPACING.xl + 16 },
  contentDesktop: { padding: SPACING.lg, gap: 12, maxWidth: 1120, width: '100%', alignSelf: 'center' },
  metricsRow: { flexDirection: 'row', borderRadius: 16, borderWidth: 1, paddingVertical: 11 },
  metricItem: { flex: 1, alignItems: 'center', minWidth: 0 },
  metricBorderLeft: { borderLeftWidth: 1 },
  metricLabel: { fontSize: 10.5, fontFamily: FONT.bold },
  metricValue: { fontSize: 19, fontFamily: FONT.extraBold, marginTop: 2 },
  primaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  ctaIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaTitle: { color: '#ffffff', fontSize: 14.5, fontFamily: FONT.extraBold },
  ctaSub: { color: 'rgba(255,255,255,0.9)', fontSize: 10.5, fontFamily: FONT.medium },
  pricingRow: { flexDirection: 'row', gap: 6 },
  planChip: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderRadius: 12,
    borderWidth: 1,
  },
  planChipText: { fontSize: 10.5, fontFamily: FONT.extraBold },
  sectionBlock: { gap: 8 },
  sectionCard: { borderRadius: 16, borderWidth: 1, padding: 12, gap: 8, overflow: 'hidden' },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  sectionTitle: { fontSize: 15, fontFamily: FONT.extraBold },
  segmentedBar: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: 14,
    borderWidth: 1,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentText: { fontSize: 12, fontFamily: FONT.extraBold },
  gardenerCard: { borderRadius: 14, borderWidth: 1, padding: 11, gap: 7, overflow: 'hidden' },
  gardenerTopRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  gardenerAvatar: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(22,163,74,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gardenerName: { fontSize: 14, fontFamily: FONT.extraBold },
  gardenerMeta: { fontSize: 11, fontFamily: FONT.medium, marginTop: 1 },
  planBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  adherenceRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 2 },
  taskRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, borderBottomWidth: 1 },
  taskTitle: { fontSize: 12.5, fontFamily: FONT.bold },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.62)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalSheet: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '86%',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 16,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  modalTitle: { fontSize: 16.5, fontFamily: FONT.extraBold },
  inputLabel: { fontSize: 11.5, fontFamily: FONT.bold, marginTop: 4 },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13.5,
    fontFamily: FONT.medium,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {}),
  },
  saveBtn: {
    marginTop: 10,
    backgroundColor: '#16a34a',
    borderRadius: RADIUS.md,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: { color: '#ffffff', fontSize: 14, fontFamily: FONT.extraBold },
});
