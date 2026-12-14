import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { RoleThemes } from '@/constants/Colors';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { useRole } from '@/src/store/role-context';
import {
  useAcceptAssignment,
  useFarmersList,
  useRejectAssignment,
} from '@/src/hooks/useAdvisorAssignments';
import { useAssignedCropProblems } from '@/src/hooks/useCropProblems';
import { useDoctorGardenDashboard } from '@/src/hooks/useGardens';
import { showToastError, showToastSuccess } from '@/src/components/GlobalToastHost';

export default function AdvisorDashboardScreen() {
  const router = useRouter();
  const { role } = useRole();
  const [activeTab, setActiveTab] = useState<'REQUESTS' | 'MY_ADOPTED' | 'TICKETS'>('REQUESTS');

  const isGarden = role === 'GARDEN_ADVISOR';
  const theme = isGarden ? RoleThemes.GARDENER : RoleThemes.FARM_ADVISOR;

  const {
    data: pendingRequests = [],
    isLoading: loadingPending,
    isError: errorPending,
    refetch: refetchPending,
    isRefetching: refetchingPending,
  } = useFarmersList('PENDING');

  const {
    data: activeAssignments = [],
    isLoading: loadingActive,
    isError: errorActive,
    refetch: refetchActive,
    isRefetching: refetchingActive,
  } = useFarmersList('ACTIVE');

  const {
    data: cropProblems = [],
    isLoading: loadingProblems,
    refetch: refetchProblems,
  } = useAssignedCropProblems();

  const { data: gardenDashboard } = useDoctorGardenDashboard();
  const acceptMutation = useAcceptAssignment();
  const rejectMutation = useRejectAssignment();

  const tabSlideAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const idx = activeTab === 'REQUESTS' ? 0 : activeTab === 'MY_ADOPTED' ? 1 : 2;
    Animated.spring(tabSlideAnim, {
      toValue: idx,
      friction: 9,
      tension: 65,
      useNativeDriver: false,
    }).start();
  }, [activeTab]);

  const gardenDiagnoses = isGarden && Array.isArray((gardenDashboard as any)?.diagnoses)
    ? (gardenDashboard as any).diagnoses
    : [];
  const activeTickets = isGarden
    ? gardenDiagnoses
    : Array.isArray(cropProblems)
    ? cropProblems
    : [];

  const handleRefresh = async () => {
    await Promise.all([refetchPending(), refetchActive(), refetchProblems()]);
  };

  const handleAccept = async (assignmentId: string, clientName?: string) => {
    try {
      await acceptMutation.mutateAsync(assignmentId);
      showToastSuccess(
        `${clientName || (isGarden ? 'Garden' : 'Farm')} request accepted successfully.`,
        'Accepted',
      );
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Could not accept request.';
      showToastError(Array.isArray(msg) ? msg.join(', ') : msg);
    }
  };

  const handleDecline = async (assignmentId: string) => {
    try {
      await rejectMutation.mutateAsync({ id: assignmentId });
      showToastSuccess('Hire request declined.', 'Declined');
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Could not decline request.';
      showToastError(Array.isArray(msg) ? msg.join(', ') : msg);
    }
  };

  const renderTabs = () => (
    <View style={styles.tabContainer}>
      <Animated.View
        style={[
          styles.slidingTabPill,
          {
            backgroundColor: theme.primary,
            left: tabSlideAnim.interpolate({
              inputRange: [0, 1, 2],
              outputRange: ['0.8%', '34.1%', '67.4%'],
            }),
          },
        ]}
      />
      <TouchableOpacity style={styles.tabBtn} onPress={() => setActiveTab('REQUESTS')} activeOpacity={0.8}>
        <Text style={[styles.tabText, activeTab === 'REQUESTS' && styles.tabTextActive]}>
          Requests ({pendingRequests.length})
        </Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.tabBtn} onPress={() => setActiveTab('MY_ADOPTED')} activeOpacity={0.8}>
        <Text style={[styles.tabText, activeTab === 'MY_ADOPTED' && styles.tabTextActive]}>
          {isGarden ? 'Gardens' : 'Farms'} ({activeAssignments.length})
        </Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.tabBtn} onPress={() => setActiveTab('TICKETS')} activeOpacity={0.8}>
        <Text style={[styles.tabText, activeTab === 'TICKETS' && styles.tabTextActive]}>
          Tickets ({activeTickets.length})
        </Text>
      </TouchableOpacity>
    </View>
  );

  const renderRequests = () => {
    if (loadingPending) {
      return (
        <View style={styles.stateBox}>
          <ActivityIndicator size="large" color={theme.primary} />
          <Text style={styles.emptyText}>Loading requests...</Text>
        </View>
      );
    }
    if (errorPending) {
      return (
        <View style={styles.stateBox}>
          <Text style={styles.emptyText}>Could not load requests.</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => refetchPending()}>
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return (
      <View style={styles.listContainer}>
        {pendingRequests.map((req) => {
          const clientName = req.farmer?.name || 'Farmer';
          const location = [req.farmer?.village, req.farmer?.district, req.farmer?.state]
            .filter(Boolean)
            .join(', ') || 'Location not set';
          return (
            <View key={req.id} style={[styles.card, premiumShadow('#0f172a', 'sm')]}>
              <View style={styles.cardHeader}>
                <View style={[styles.iconBg, { backgroundColor: theme.primaryLight }]}>
                  <Ionicons name={isGarden ? 'flower' : 'leaf'} size={20} color={theme.primary} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.cardTitle} numberOfLines={1}>
                    {clientName}
                  </Text>
                  <Text style={styles.cardSub} numberOfLines={1}>
                    {req.farmer?.kingId ? `ID: ${req.farmer.kingId} · ` : ''}{location}
                  </Text>
                </View>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{req.status}</Text>
                </View>
              </View>
              <View style={styles.cardActions}>
                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: '#f1f5f9' }]}
                  disabled={rejectMutation.isPending}
                  onPress={() => handleDecline(req.id)}
                >
                  <Text style={[styles.actionBtnText, { color: '#475569' }]}>Decline</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: theme.primary }]}
                  disabled={acceptMutation.isPending}
                  onPress={() => handleAccept(req.id, clientName)}
                >
                  <Ionicons name="checkmark-circle" size={16} color="#fff" />
                  <Text style={[styles.actionBtnText, { color: '#ffffff' }]}>
                    {isGarden ? 'Accept Garden' : 'Accept Farmer'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        })}
        {pendingRequests.length === 0 && <Text style={styles.emptyText}>No pending hire requests.</Text>}
      </View>
    );
  };

  const renderAdopted = () => {
    if (loadingActive) {
      return (
        <View style={styles.stateBox}>
          <ActivityIndicator size="large" color={theme.primary} />
          <Text style={styles.emptyText}>Loading active assignments...</Text>
        </View>
      );
    }
    if (errorActive) {
      return (
        <View style={styles.stateBox}>
          <Text style={styles.emptyText}>Could not load active holdings.</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => refetchActive()}>
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return (
      <View style={styles.listContainer}>
        {activeAssignments.map((item) => {
          const clientName = item.farmer?.name || 'Farmer';
          const location = [item.farmer?.village, item.farmer?.district].filter(Boolean).join(', ') || 'India';
          return (
            <TouchableOpacity
              key={item.id}
              style={[styles.card, premiumShadow('#0f172a', 'sm')]}
              onPress={() => router.push('/(partner)/(tabs)/farmers' as any)}
            >
              <View style={styles.cardHeader}>
                <View style={[styles.iconBg, { backgroundColor: theme.primaryLight }]}>
                  <Ionicons name="shield-checkmark" size={20} color={theme.primary} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.cardTitle} numberOfLines={1}>
                    {clientName}
                  </Text>
                  <Text style={styles.cardSub} numberOfLines={1}>
                    {location}{item.farmer?.kingId ? ` · ID: ${item.farmer.kingId}` : ''}
                  </Text>
                </View>
                <View style={[styles.badge, { backgroundColor: '#dcfce7' }]}>
                  <Text style={[styles.badgeText, { color: '#16a34a' }]}>{item.status}</Text>
                </View>
              </View>
            </TouchableOpacity>
          );
        })}
        {activeAssignments.length === 0 && (
          <Text style={styles.emptyText}>No active {isGarden ? 'gardens' : 'farmers'} assigned yet.</Text>
        )}
      </View>
    );
  };

  const renderTickets = () => {
    if (loadingProblems) {
      return (
        <View style={styles.stateBox}>
          <ActivityIndicator size="large" color={theme.primary} />
          <Text style={styles.emptyText}>Loading plant and crop tickets...</Text>
        </View>
      );
    }
    return (
      <View style={styles.listContainer}>
        {activeTickets.map((t: any) => (
          <TouchableOpacity
            key={t.id}
            style={[styles.card, premiumShadow('#0f172a', 'sm')]}
            onPress={() => router.push('/(partner)/(tabs)/schedule' as any)}
          >
            <View style={styles.cardHeader}>
              <View style={[styles.iconBg, { backgroundColor: '#fee2e2' }]}>
                <Ionicons name="warning" size={20} color="#ef4444" />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.cardTitle} numberOfLines={1}>
                  {t.cropCycle?.cropName || t.plant?.name || 'Crop Issue'}
                </Text>
                <Text style={[styles.cardSub, { color: '#ef4444', fontFamily: FONT.bold }]} numberOfLines={2}>
                  {t.description || t.symptoms || t.diagnosisText || 'Review requested'}
                </Text>
              </View>
            </View>
            <View style={[styles.cardActions, { marginTop: 12 }]}>
              <TouchableOpacity
                style={[styles.actionBtn, { backgroundColor: theme.primary, width: '100%' }]}
                onPress={() => router.push('/(partner)/(tabs)/schedule' as any)}
              >
                <Ionicons name="medkit" size={16} color="#fff" />
                <Text style={[styles.actionBtnText, { color: '#ffffff' }]}>Open Care Schedule</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        ))}
        {activeTickets.length === 0 && <Text style={styles.emptyText}>No open crop or garden problem tickets.</Text>}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <LinearGradient colors={[theme.primary, '#0f172a']} style={styles.header}>
        <Text style={styles.headerTitle}>{isGarden ? 'Garden Consultant Portal' : 'Crop Doctor Portal'}</Text>
        <Text style={styles.headerSubtitle}>
          {isGarden
            ? 'Manage gardeners, residential plant care, and horticultural prescriptions.'
            : 'Manage farmers, field plots, and crop care prescriptions.'}
        </Text>
      </LinearGradient>

      {renderTabs()}

      <ScrollView
        refreshControl={
          <RefreshControl refreshing={refetchingPending || refetchingActive} onRefresh={handleRefresh} />
        }
        contentContainerStyle={styles.scrollBody}
        showsVerticalScrollIndicator={false}
      >
        {activeTab === 'REQUESTS' && renderRequests()}
        {activeTab === 'MY_ADOPTED' && renderAdopted()}
        {activeTab === 'TICKETS' && renderTickets()}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: {
    paddingTop: SPACING.xxl,
    paddingBottom: SPACING.xl,
    paddingHorizontal: SPACING.lg,
    borderBottomLeftRadius: RADIUS.xl,
    borderBottomRightRadius: RADIUS.xl,
    alignItems: 'center',
  },
  headerTitle: { fontSize: 20, fontFamily: FONT.extraBold, color: '#ffffff' },
  headerSubtitle: { fontSize: 13, fontFamily: FONT.medium, color: '#cbd5e1', marginTop: 4, textAlign: 'center' },
  tabContainer: {
    position: 'relative',
    overflow: 'hidden',
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    marginHorizontal: SPACING.lg,
    marginTop: -20,
    borderRadius: RADIUS.pill,
    padding: 4,
    ...premiumShadow('#0f172a', 'sm'),
  },
  slidingTabPill: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    width: '31.8%',
    borderRadius: RADIUS.pill,
    ...premiumShadow('#000000', 'xs'),
    zIndex: 0,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.pill,
    position: 'relative',
    zIndex: 1,
  },
  tabText: { fontSize: 12, fontFamily: FONT.bold, color: '#64748b' },
  tabTextActive: { color: '#ffffff', fontFamily: FONT.extraBold },
  scrollBody: { paddingBottom: 100 },
  listContainer: { padding: SPACING.lg, gap: SPACING.md },
  stateBox: { paddingVertical: 40, alignItems: 'center', gap: 10 },
  retryBtn: { backgroundColor: '#16a34a', paddingHorizontal: 16, paddingVertical: 8, borderRadius: RADIUS.pill },
  retryText: { fontSize: 12, fontFamily: FONT.bold, color: '#ffffff' },
  card: { backgroundColor: '#ffffff', borderRadius: RADIUS.lg, padding: SPACING.lg },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBg: { width: 44, height: 44, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 15, fontFamily: FONT.bold, color: '#0f172a' },
  cardSub: { fontSize: 12, fontFamily: FONT.medium, color: '#64748b', marginTop: 2 },
  badge: { backgroundColor: '#f1f5f9', paddingHorizontal: 8, paddingVertical: 4, borderRadius: RADIUS.md, flexShrink: 0 },
  badgeText: { fontSize: 11, fontFamily: FONT.bold, color: '#334155' },
  cardActions: { flexDirection: 'row', gap: 12, marginTop: 16 },
  actionBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 10, borderRadius: RADIUS.md, gap: 6 },
  actionBtnText: { fontSize: 13, fontFamily: FONT.bold },
  emptyText: { textAlign: 'center', fontSize: 13, fontFamily: FONT.medium, color: '#64748b', marginTop: 24 },
});
