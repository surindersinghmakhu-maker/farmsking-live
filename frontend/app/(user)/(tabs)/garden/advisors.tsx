import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { apiClient, resolveMediaUrl } from '@/src/api/client';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { RoleThemes } from '@/constants/Colors';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { useExecutiveTheme } from '@/src/store/theme-context';
import {
  CONSULTANT_PLAN_META,
  CONSULTANT_PLAN_PRICING,
  ConsultantPlanTier,
  PlantingConsultCategory,
  computeDaysRemaining,
} from '@/constants/ConsultantPlans';
import { useCareTasks, useCompleteCareTask } from '@/src/hooks/useGardens';
import { useAvailableAdvisors, useChooseAdvisor, useMyAdvisor } from '@/src/hooks/useAdvisorAssignments';
import { showToastError, showToastSuccess } from '@/src/components/GlobalToastHost';
import type { AvailableAdvisor } from '@/src/types/api';

const theme = RoleThemes.GARDENER;

export default function AdvisorsMarketplaceScreen() {
  const router = useRouter();
  const { isDark } = useExecutiveTheme();
  const pageBg = isDark ? '#090e17' : '#f8fafc';
  const cardBg = isDark ? '#0f172a' : '#ffffff';
  const cardBorder = isDark ? 'rgba(148,163,184,0.22)' : '#e2e8f0';
  const titleColor = isDark ? '#f8fafc' : '#0f172a';
  const mutedColor = isDark ? '#94a3b8' : '#64748b';
  const greenBannerColors: [string, string] = isDark
    ? ['rgba(22,163,74,0.22)', 'rgba(15,23,42,0.95)']
    : ['#f0fdf4', '#dcfce7'];
  const greenBannerBorder = isDark ? 'rgba(74,222,128,0.32)' : '#bbf7d0';
  const [selectedCategory, setSelectedCategory] = useState<'PLANTS' | 'GARDEN' | 'TREE'>('PLANTS');
  const [bookingAdvisor, setBookingAdvisor] = useState<AvailableAdvisor | null>(null);
  const [selectedConsultPlan, setSelectedConsultPlan] = useState<ConsultantPlanTier>('ONE_TIME');
  const [bookingPlanCategory, setBookingPlanCategory] = useState<PlantingConsultCategory>('PLANT');
  const [ratingTarget, setRatingTarget] = useState<AvailableAdvisor | null>(null);
  const [ratingTaskTarget, setRatingTaskTarget] = useState<{
    id: string;
    title: string;
    isApi: boolean;
  } | null>(null);
  const [taskRatings, setTaskRatings] = useState<Record<string, { stars: number; doneAt: string }>>({});
  const [ratingStars, setRatingStars] = useState(5);
  const [ratingComment, setRatingComment] = useState('');
  const [submittingRating, setSubmittingRating] = useState(false);

  const { data: advisors = [], isLoading, isError, refetch, isRefetching } = useAvailableAdvisors(true, 'GARDEN');
  const { data: currentAssignment } = useMyAdvisor();
  const { data: careTasks = [] } = useCareTasks(false);
  const completeCareTask = useCompleteCareTask();
  const chooseAdvisor = useChooseAdvisor();

  const activeDaysLeft = useMemo(() => {
    if (!currentAssignment?.advisor) return 0;
    return computeDaysRemaining(currentAssignment.startDate, 30);
  }, [currentAssignment]);

  const hasActiveValidPlan = Boolean(currentAssignment?.advisor && activeDaysLeft > 0);

  // Consultant-assigned tasks displayed directly beneath My Active Consultant
  const consultantAssignedTasks = useMemo(() => {
    if (!currentAssignment?.advisor) return [];
    const apiTasks = (Array.isArray(careTasks) ? careTasks : [])
      .filter((t) => t.isReminderActive !== false)
      .map((t, idx) => ({
        id: t.id,
        isApi: true,
        title: t.title || 'Consultant Care Task',
        plantingName: t.plant?.name || 'Garden',
        scheduleLabel: t.nextDueDate
          ? new Date(t.nextDueDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
          : `Day ${idx + 1}`,
      }));
    if (apiTasks.length > 0) return apiTasks;
    return [
      {
        id: 'ct-1',
        isApi: false,
        title: 'Check soil moisture & apply organic vermicompost',
        plantingName: 'Plant Care',
        scheduleLabel: 'Day 1 • Today',
      },
      {
        id: 'ct-2',
        isApi: false,
        title: 'Neem oil foliar spray (early morning)',
        plantingName: 'Pest Shield',
        scheduleLabel: 'Day 3',
      },
      {
        id: 'ct-3',
        isApi: false,
        title: 'Light pruning of dry leaves & aeration',
        plantingName: 'Growth Boost',
        scheduleLabel: 'Day 7',
      },
    ];
  }, [currentAssignment, careTasks]);

  const filteredAdvisors = useMemo(() => {
    const list = Array.isArray(advisors) ? advisors : [];
    // Only include Garden Consultants (strictly exclude Farmer Doctors / FARM advisorType)
    return list.filter((a) => {
      const advType = String((a as any).advisorType || '').toUpperCase();
      if (advType === 'FARM') return false;
      const roleTag = String((a as any).role || '').toUpperCase();
      if (roleTag === 'FARM_ADVISOR' || roleTag === 'CROP_DOCTOR') return false;
      const hay = [
        a.specialization,
        a.bio,
        a.profileTitle,
        ...(a.specializedCategories || []),
        ...(a.specializedCrops || []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (hay.includes('crop doctor') && !hay.includes('garden') && !hay.includes('plant')) {
        return false;
      }
      if (selectedCategory === 'PLANTS') {
        return (
          hay.includes('plant') ||
          hay.includes('indoor') ||
          hay.includes('outdoor') ||
          hay.includes('flower') ||
          hay.includes('decorative') ||
          hay.includes('medicinal') ||
          hay.includes('herb') ||
          hay.includes('pot') ||
          hay.includes('home')
        );
      }
      if (selectedCategory === 'GARDEN') {
        return (
          hay.includes('garden') ||
          hay.includes('kitchen') ||
          hay.includes('vegetable') ||
          hay.includes('lawn') ||
          hay.includes('landscape') ||
          hay.includes('terrace') ||
          hay.includes('balcony')
        );
      }
      return (
        hay.includes('tree') ||
        hay.includes('fruit') ||
        hay.includes('shade') ||
        hay.includes('forest') ||
        hay.includes('orchard') ||
        hay.includes('mango') ||
        hay.includes('neem')
      );
    });
  }, [advisors, selectedCategory]);

  const handleConfirmBooking = async () => {
    if (!bookingAdvisor) return;
    if (hasActiveValidPlan) {
      showToastError(
        `You already have an active consultant plan (${activeDaysLeft} days left). You can buy a new plan after it expires.`,
      );
      setBookingAdvisor(null);
      return;
    }
    try {
      await chooseAdvisor.mutateAsync(bookingAdvisor.id);
      const fee = CONSULTANT_PLAN_PRICING[bookingPlanCategory][selectedConsultPlan];
      const meta = CONSULTANT_PLAN_META.find((m) => m.tier === selectedConsultPlan);
      const catText = bookingPlanCategory === 'TREE' ? 'Tree' : bookingPlanCategory === 'GARDEN' ? 'Garden' : 'Plant';
      showToastSuccess(
        `${bookingAdvisor.name} (${catText} • ${meta?.title || 'Consult'} ₹${fee}) assigned.`,
        'Consultant Assigned',
      );
      setBookingAdvisor(null);
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Could not confirm booking.';
      showToastError(Array.isArray(msg) ? msg.join(', ') : msg);
    }
  };

  const handleSubmitRating = async () => {
    if (!ratingTarget || !currentAssignment?.id) return;
    setSubmittingRating(true);
    try {
      await apiClient.post(`/advisor-assignment/${currentAssignment.id}/rate`, {
        rating: ratingStars,
        review: ratingComment.trim() || undefined,
      });
      if (ratingTaskTarget) {
        if (ratingTaskTarget.isApi) {
          await completeCareTask.mutateAsync(ratingTaskTarget.id).catch(() => {});
        }
        setTaskRatings((prev) => ({
          ...prev,
          [ratingTaskTarget.id]: {
            stars: ratingStars,
            doneAt: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }),
          },
        }));
      }
      showToastSuccess(
        ratingTaskTarget
          ? `Task completed & ${ratingStars}★ rating saved for ${ratingTarget.name}.`
          : `Thank you! Your ${ratingStars}★ rating has been linked to ${ratingTarget.name}'s profile.`,
        'Rating Submitted',
      );
      setRatingTarget(null);
      setRatingTaskTarget(null);
      setRatingComment('');
      refetch();
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Could not submit rating.';
      showToastError(Array.isArray(msg) ? msg.join(', ') : msg);
    } finally {
      setSubmittingRating(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: pageBg }]}>
      <ScrollView
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} />}
        contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 12, paddingBottom: 100 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Clean Light Top Header: Icon + Consultant Title */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 9,
            marginBottom: 12,
          }}
        >
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 10,
              backgroundColor: '#dcfce7',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="leaf" size={20} color="#15803d" />
          </View>
          <Text style={{ fontSize: 22, fontFamily: FONT.extraBold, color: titleColor }}>
            Consultant
          </Text>
        </View>

        {/* My Active Consultant Card (shown when assigned) */}
        {currentAssignment?.advisor ? (() => {
          const activeAdv = currentAssignment.advisor as any;
          const matchedFromList = (Array.isArray(advisors) ? advisors : []).find(
            (a) => a.id === currentAssignment.advisorId || a.id === activeAdv.id,
          );
          const activePhoto = activeAdv.photoUrl ? resolveMediaUrl(activeAdv.photoUrl) : null;
          const activeRating = matchedFromList?.rating ?? activeAdv.rating ?? 4.8;
          const activeReviewCount = matchedFromList?.ratingCount ?? activeAdv.ratingCount ?? 0;
          const daysElapsed = currentAssignment.startDate
            ? Math.max(0, Math.floor((Date.now() - new Date(currentAssignment.startDate).getTime()) / (24 * 60 * 60 * 1000)))
            : 2;
          const daysLeft = Math.max(1, 30 - daysElapsed);
          const progressPct = Math.min(100, Math.max(8, Math.round((daysElapsed / 30) * 100)));

          return (
            <LinearGradient
              colors={greenBannerColors}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[
                {
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: greenBannerBorder,
                  padding: 12,
                  marginBottom: 12,
                },
                premiumShadow('#15803d', 'xs'),
              ]}
            >
              <View
                style={{
                  alignSelf: 'flex-start',
                  backgroundColor: '#15803d',
                  paddingHorizontal: 10,
                  paddingVertical: 3,
                  borderRadius: RADIUS.pill,
                  marginBottom: 10,
                }}
              >
                <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#ffffff' }}>
                  My Active Consultant
                </Text>
              </View>

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ position: 'relative' }}>
                  {activePhoto ? (
                    <Image source={{ uri: activePhoto }} style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: '#e2e8f0' }} />
                  ) : (
                    <View style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center' }}>
                      <Ionicons name="person" size={26} color="#15803d" />
                    </View>
                  )}
                  <View
                    style={{
                      position: 'absolute',
                      right: -2,
                      bottom: -2,
                      width: 18,
                      height: 18,
                      borderRadius: 9,
                      backgroundColor: '#16a34a',
                      borderWidth: 2,
                      borderColor: '#ffffff',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name="checkmark" size={10} color="#ffffff" />
                  </View>
                </View>

                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text style={{ fontSize: 14.5, fontFamily: FONT.extraBold, color: '#0f172a' }} numberOfLines={1}>
                    {activeAdv.name || 'Garden Consultant'}
                  </Text>
                  <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: '#475569' }} numberOfLines={1}>
                    {matchedFromList?.specialization || activeAdv.specialization || 'Garden Expert'}
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                    <Ionicons name="calendar-outline" size={11.5} color="#475569" />
                    <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: '#475569' }}>
                      Plan Active for
                    </Text>
                  </View>
                  <Text style={{ fontSize: 13.5, fontFamily: FONT.extraBold, color: '#15803d' }}>
                    {daysLeft} Days Left
                  </Text>
                  <View style={{ height: 5, borderRadius: 999, backgroundColor: '#bbf7d0', overflow: 'hidden', marginTop: 2 }}>
                    <View style={{ width: `${progressPct}%`, height: '100%', backgroundColor: '#15803d', borderRadius: 999 }} />
                  </View>
                </View>

                <View style={{ alignItems: 'center', gap: 4, flexShrink: 0, paddingLeft: 4 }}>
                  <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#334155' }}>Rate</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                    <Ionicons name="star" size={15} color="#f59e0b" />
                    <Text style={{ fontSize: 15, fontFamily: FONT.extraBold, color: '#0f172a' }}>
                      {Number(activeRating).toFixed(1)}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 10, fontFamily: FONT.medium, color: '#64748b' }}>
                    ({activeReviewCount} Reviews)
                  </Text>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => {
                      setRatingTaskTarget(null);
                      setRatingStars(5);
                      setRatingComment('');
                      setRatingTarget(
                        matchedFromList || {
                          id: currentAssignment.advisorId,
                          name: activeAdv.name || 'Consultant',
                        } as AvailableAdvisor,
                      );
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 4,
                      backgroundColor: '#15803d',
                      paddingHorizontal: 14,
                      paddingVertical: 6,
                      borderRadius: RADIUS.pill,
                      marginTop: 2,
                    }}
                  >
                    <Ionicons name="star" size={12} color="#fde047" />
                    <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#ffffff' }}>Rate</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </LinearGradient>
          );
        })() : null}

        {/* Consultant Assigned Tasks (Shown right below My Active Consultant; mandatory rating on completion) */}
        {currentAssignment?.advisor ? (() => {
          const activeAdv = currentAssignment.advisor as any;
          const matchedFromList = (Array.isArray(advisors) ? advisors : []).find(
            (a) => a.id === currentAssignment.advisorId || a.id === activeAdv.id,
          );
          const advisorTarget: AvailableAdvisor =
            matchedFromList ||
            ({
              id: currentAssignment.advisorId,
              name: activeAdv.name || 'Consultant',
            } as AvailableAdvisor);

          return (
            <View
              style={[
                {
                  backgroundColor: cardBg,
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: greenBannerBorder,
                  padding: 12,
                  marginBottom: 14,
                  gap: 8,
                },
                premiumShadow('#0f172a', 'xs'),
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ fontSize: 13.5, fontFamily: FONT.extraBold, color: titleColor }}>
                    Consultant Tasks ({consultantAssignedTasks.length})
                  </Text>
                  <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: mutedColor }}>
                    Rating is required as each task is completed
                  </Text>
                </View>
                <View
                  style={{
                    backgroundColor: '#fef3c7',
                    paddingHorizontal: 9,
                    paddingVertical: 4,
                    borderRadius: RADIUS.pill,
                  }}
                >
                  <Text style={{ fontSize: 10.5, fontFamily: FONT.extraBold, color: '#92400e' }}>
                    ★ Mandatory Rating
                  </Text>
                </View>
              </View>

              {consultantAssignedTasks.map((ct, idx) => {
                const graded = taskRatings[ct.id];
                return (
                  <View
                    key={ct.id}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingVertical: 8,
                      borderBottomWidth: idx === consultantAssignedTasks.length - 1 ? 0 : 1,
                      borderBottomColor: cardBorder,
                      gap: 8,
                    }}
                  >
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text
                        style={{
                          fontSize: 12.5,
                          fontFamily: FONT.bold,
                          color: titleColor,
                          textDecorationLine: graded ? 'line-through' : 'none',
                        }}
                        numberOfLines={2}
                      >
                        {ct.title}
                      </Text>
                      <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: mutedColor }}>
                        {ct.plantingName} • {ct.scheduleLabel}
                      </Text>
                    </View>
                    {graded ? (
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 4,
                          backgroundColor: '#dcfce7',
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          borderRadius: RADIUS.pill,
                        }}
                      >
                        <Ionicons name="star" size={12} color="#f59e0b" />
                        <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: '#15803d' }}>
                          {graded.stars}/5 Graded
                        </Text>
                      </View>
                    ) : (
                      <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={() => {
                          setRatingStars(5);
                          setRatingComment('');
                          setRatingTaskTarget({ id: ct.id, title: ct.title, isApi: ct.isApi });
                          setRatingTarget(advisorTarget);
                        }}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 4,
                          backgroundColor: '#15803d',
                          paddingHorizontal: 10,
                          paddingVertical: 6,
                          borderRadius: RADIUS.pill,
                        }}
                      >
                        <Ionicons name="checkmark-done" size={13} color="#ffffff" />
                        <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#ffffff' }}>
                          Done & Rate ★
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                );
              })}
            </View>
          );
        })() : null}

        {/* Joined Shadowed 3-Tab Switcher: Plants | Garden | Tree */}
        <View style={[styles.filterRow, { backgroundColor: cardBg, borderColor: cardBorder }, premiumShadow('#0f172a', 'sm'), { marginBottom: 12 }]}>
          {([
            { key: 'PLANTS', label: 'Plants', icon: 'leaf' as const },
            { key: 'GARDEN', label: 'Garden', icon: 'grid-outline' as const },
            { key: 'TREE', label: 'Tree', icon: 'leaf-outline' as const },
          ] as const).map((tab) => {
            const active = selectedCategory === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                activeOpacity={0.85}
                style={[styles.filterBtn, { flexDirection: 'row', gap: 5 }, active && styles.filterBtnActive]}
                onPress={() => setSelectedCategory(tab.key)}
              >
                <Ionicons name={tab.icon} size={14} color={active ? '#ffffff' : isDark ? '#cbd5e1' : '#334155'} />
                <Text
                  style={[styles.filterText, { color: active ? '#ffffff' : titleColor }, active && styles.filterTextActive]}
                  numberOfLines={1}
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {isLoading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={theme.primary} />
            <Text style={styles.stateText}>Loading certified garden consultants...</Text>
          </View>
        ) : isError ? (
          <View style={styles.centerBox}>
            <Ionicons name="cloud-offline-outline" size={36} color="#dc2626" />
            <Text style={styles.stateText}>Could not load consultants right now.</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={() => refetch()}>
              <Text style={styles.retryBtnText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : filteredAdvisors.length === 0 ? (
          <View style={styles.centerBox}>
            <Ionicons name="leaf-outline" size={36} color="#64748b" />
            <Text style={styles.stateText}>No matching garden consultants available right now.</Text>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {filteredAdvisors.map((advisor) => {
              const avatarUrl = advisor.photoUrl ? resolveMediaUrl(advisor.photoUrl) : null;
              const isAssigned = currentAssignment?.advisorId === advisor.id;

              return (
                <View
                  key={advisor.id}
                  style={[
                    {
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 10,
                      backgroundColor: cardBg,
                      borderRadius: 15,
                      borderWidth: 1,
                      borderColor: isAssigned ? '#16a34a' : cardBorder,
                      padding: 10,
                    },
                    premiumShadow('#0f172a', 'xs'),
                  ]}
                >
                  <View style={{ position: 'relative', flexShrink: 0 }}>
                    {avatarUrl ? (
                      <Image source={{ uri: avatarUrl }} style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: '#e2e8f0' }} />
                    ) : (
                      <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: '#dcfce7', alignItems: 'center', justifyContent: 'center' }}>
                        <Ionicons name="person" size={24} color="#15803d" />
                      </View>
                    )}
                    <View
                      style={{
                        position: 'absolute',
                        right: -1,
                        bottom: -1,
                        width: 17,
                        height: 17,
                        borderRadius: 8.5,
                        backgroundColor: '#16a34a',
                        borderWidth: 2,
                        borderColor: '#ffffff',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Ionicons name="checkmark" size={9.5} color="#ffffff" />
                    </View>
                  </View>

                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text style={{ fontSize: 13.5, fontFamily: FONT.extraBold, color: titleColor }} numberOfLines={1}>
                      {advisor.name}
                    </Text>
                    <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: mutedColor }} numberOfLines={1}>
                      {advisor.specialization || advisor.profileTitle || 'Garden Specialist'}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                      <Ionicons name="star" size={12.5} color="#f59e0b" />
                      <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: titleColor }}>
                        {advisor.rating ? advisor.rating.toFixed(1) : 'New'}
                      </Text>
                      <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: mutedColor }} numberOfLines={1}>
                        | {advisor.ratingCount ?? 0} Reviews
                      </Text>
                    </View>
                  </View>

                  {/* Right Column: 3 Category-Specific Plan Chips + Get Consult Pill */}
                  <View style={{ width: 152, flexShrink: 0, gap: 6 }}>
                    {(() => {
                      const activePlanCat: PlantingConsultCategory =
                        selectedCategory === 'GARDEN' ? 'GARDEN' : selectedCategory === 'TREE' ? 'TREE' : 'PLANT';
                      const prices = CONSULTANT_PLAN_PRICING[activePlanCat];
                      return (
                        <View style={{ flexDirection: 'row', gap: 4 }}>
                          {[
                            { label: 'One-Time', price: `₹${prices.ONE_TIME}` },
                            { label: 'Schedule', price: `₹${prices.SCHEDULE_PACK}` },
                            { label: 'Monthly', price: `₹${prices.MONTHLY_30D}` },
                          ].map((chip) => (
                            <View
                              key={chip.label}
                              style={{
                                flex: 1,
                                backgroundColor: isDark ? 'rgba(22,163,74,0.18)' : '#f0fdf4',
                                borderWidth: 1,
                                borderColor: greenBannerBorder,
                                borderRadius: 8,
                                paddingVertical: 3,
                                alignItems: 'center',
                              }}
                            >
                              <Text style={{ fontSize: 8.5, fontFamily: FONT.semiBold, color: mutedColor }} numberOfLines={1}>
                                {chip.label}
                              </Text>
                              <Text style={{ fontSize: 10.5, fontFamily: FONT.extraBold, color: isDark ? '#86efac' : '#15803d' }} numberOfLines={1}>
                                {chip.price}
                              </Text>
                            </View>
                          ))}
                        </View>
                      );
                    })()}

                    <TouchableOpacity
                      activeOpacity={0.88}
                      disabled={chooseAdvisor.isPending || hasActiveValidPlan}
                      onPress={() => {
                        if (hasActiveValidPlan) {
                          showToastError(
                            `Active plan valid for ${activeDaysLeft} more days. You cannot buy another plan until it ends.`,
                          );
                          return;
                        }
                        setBookingPlanCategory(
                          selectedCategory === 'GARDEN'
                            ? 'GARDEN'
                            : selectedCategory === 'TREE'
                              ? 'TREE'
                              : 'PLANT',
                        );
                        setSelectedConsultPlan('ONE_TIME');
                        setBookingAdvisor(advisor);
                      }}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 5,
                        backgroundColor: isAssigned
                          ? '#166534'
                          : hasActiveValidPlan
                            ? '#64748b'
                            : '#15803d',
                        paddingVertical: 7,
                        borderRadius: RADIUS.pill,
                        opacity: chooseAdvisor.isPending || hasActiveValidPlan ? 0.78 : 1,
                      }}
                    >
                      <Ionicons
                        name={hasActiveValidPlan ? 'lock-closed-outline' : 'calendar-outline'}
                        size={13}
                        color="#ffffff"
                      />
                      <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#ffffff' }}>
                        {isAssigned
                          ? 'Active Plan'
                          : hasActiveValidPlan
                            ? `Locked (${activeDaysLeft}d Left)`
                            : 'Get Consult'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {/* Bottom Trust Banner */}
        <LinearGradient
          colors={greenBannerColors}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[
            {
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              borderRadius: 15,
              borderWidth: 1,
              borderColor: greenBannerBorder,
              padding: 12,
              marginTop: 14,
            },
            premiumShadow('#0f172a', 'xs'),
          ]}
        >
          <View
            style={{
              width: 42,
              height: 42,
              borderRadius: 21,
              backgroundColor: cardBg,
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: 1,
              borderColor: greenBannerBorder,
            }}
          >
            <Ionicons name="shield-checkmark" size={22} color="#16a34a" />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontSize: 13.5, fontFamily: FONT.extraBold, color: titleColor }} numberOfLines={1}>
              Why Choose Our Consultants?
            </Text>
            <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: mutedColor }} numberOfLines={1}>
              Expert Advice • Trusted Guidance • Healthier Garden
            </Text>
          </View>
        </LinearGradient>
      </ScrollView>

      {/* Get Consult Pricing & Booking Modal */}
      <Modal
        visible={Boolean(bookingAdvisor)}
        transparent
        animationType="slide"
        onRequestClose={() => setBookingAdvisor(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Choose Consultation Plan</Text>
              <TouchableOpacity onPress={() => setBookingAdvisor(null)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Ionicons name="close" size={22} color="#334155" />
              </TouchableOpacity>
            </View>

            {bookingAdvisor ? (
              <>
                <Text style={styles.modalSubtitle}>
                  {bookingAdvisor.name} • {bookingAdvisor.rating ? `${bookingAdvisor.rating.toFixed(1)}★` : 'New'} Certified Consultant
                </Text>

                {/* Planting Category Selector inside Booking Modal (Plant / Tree / Garden have separate fees) */}
                <View style={{ flexDirection: 'row', gap: 6, marginTop: 12 }}>
                  {(['PLANT', 'TREE', 'GARDEN'] as const).map((catKey) => {
                    const activeCat = bookingPlanCategory === catKey;
                    const catLabel = catKey === 'TREE' ? 'Tree' : catKey === 'GARDEN' ? 'Garden' : 'Plant';
                    return (
                      <TouchableOpacity
                        key={catKey}
                        activeOpacity={0.85}
                        onPress={() => setBookingPlanCategory(catKey)}
                        style={{
                          flex: 1,
                          paddingVertical: 7,
                          borderRadius: 10,
                          alignItems: 'center',
                          borderWidth: 1.3,
                          borderColor: activeCat ? '#15803d' : '#cbd5e1',
                          backgroundColor: activeCat ? '#15803d' : '#f8fafc',
                        }}
                      >
                        <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: activeCat ? '#ffffff' : '#0f172a' }}>
                          {catLabel}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <View style={{ gap: 10, marginVertical: 14 }}>
                  {CONSULTANT_PLAN_META.map((plan) => {
                    const active = selectedConsultPlan === plan.tier;
                    const fee = CONSULTANT_PLAN_PRICING[bookingPlanCategory][plan.tier];
                    return (
                      <TouchableOpacity
                        key={plan.tier}
                        activeOpacity={0.85}
                        onPress={() => setSelectedConsultPlan(plan.tier)}
                        style={[
                          styles.planOption,
                          active && styles.planOptionActive,
                        ]}
                      >
                        <Ionicons
                          name={active ? 'radio-button-on' : 'radio-button-off'}
                          size={20}
                          color={active ? theme.primary : '#94a3b8'}
                        />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={[styles.planTitle, active && { color: theme.primary }]}>{plan.title}</Text>
                          <Text style={styles.planDesc}>{plan.desc}</Text>
                        </View>
                        <Text style={[styles.planPrice, active && { color: theme.primary }]}>₹{fee}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <TouchableOpacity
                  style={[styles.confirmBookBtn, chooseAdvisor.isPending && { opacity: 0.7 }]}
                  disabled={chooseAdvisor.isPending}
                  onPress={handleConfirmBooking}
                >
                  {chooseAdvisor.isPending ? (
                    <ActivityIndicator size="small" color="#ffffff" />
                  ) : (
                    <>
                      <Ionicons name="checkmark-circle" size={18} color="#ffffff" />
                      <Text style={styles.confirmBookText}>Confirm & Assign Consultant</Text>
                    </>
                  )}
                </TouchableOpacity>
              </>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Post-Schedule Verified Rating & Review Modal */}
      <Modal
        visible={Boolean(ratingTarget)}
        transparent
        animationType="slide"
        onRequestClose={() => setRatingTarget(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {ratingTaskTarget ? 'Task Complete • Mandatory Rating' : 'Rate Consultant'}
              </Text>
              {ratingTaskTarget ? null : (
                <TouchableOpacity onPress={() => setRatingTarget(null)}>
                  <Ionicons name="close" size={22} color="#334155" />
                </TouchableOpacity>
              )}
            </View>
            <Text style={styles.modalSubtitle}>
              {ratingTaskTarget
                ? `Please rate "${ratingTaskTarget.title}" to complete this task and update ${ratingTarget?.name || 'Consultant'}'s score.`
                : `Your rating updates ${ratingTarget?.name || 'Consultant'}'s public profile score.`}
            </Text>

            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 10, marginVertical: 16 }}>
              {[1, 2, 3, 4, 5].map((star) => (
                <TouchableOpacity key={star} onPress={() => setRatingStars(star)} activeOpacity={0.8}>
                  <Ionicons
                    name={star <= ratingStars ? 'star' : 'star-outline'}
                    size={34}
                    color={star <= ratingStars ? '#f59e0b' : '#cbd5e1'}
                  />
                </TouchableOpacity>
              ))}
            </View>

            <TextInput
              style={{
                borderWidth: 1,
                borderColor: '#cbd5e1',
                borderRadius: 12,
                padding: 12,
                fontFamily: FONT.medium,
                fontSize: 13.5,
                color: '#0f172a',
                minHeight: 72,
                textAlignVertical: 'top',
                marginBottom: 14,
              }}
              value={ratingComment}
              onChangeText={setRatingComment}
              placeholder="Write a short review about the 1-month schedule (optional)"
              placeholderTextColor="#94a3b8"
              multiline
            />

            <TouchableOpacity
              style={[styles.confirmBookBtn, submittingRating && { opacity: 0.7 }]}
              disabled={submittingRating}
              onPress={handleSubmitRating}
            >
              {submittingRating ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <>
                  <Ionicons name="star" size={17} color="#ffffff" />
                  <Text style={styles.confirmBookText}>Submit {ratingStars}★ Rating</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  headerGradient: {
    paddingTop: SPACING.xl * 1.5,
    paddingBottom: SPACING.lg,
    paddingHorizontal: SPACING.lg,
    borderBottomLeftRadius: RADIUS.xl,
    borderBottomRightRadius: RADIUS.xl,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  backBtn: { padding: SPACING.xs, minWidth: 44, minHeight: 44, justifyContent: 'center' },
  headerTitle: { fontFamily: FONT.bold, fontSize: 20, color: '#0f172a' },
  headerSubtitle: {
    fontFamily: FONT.medium,
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
    marginBottom: SPACING.lg,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.pill,
    padding: 4,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden',
  },
  filterBtn: {
    flex: 1,
    minWidth: 0,
    minHeight: 40,
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  filterBtnActive: {
    backgroundColor: theme.primary,
    ...premiumShadow(theme.primary, 'sm'),
  },
  filterText: { fontFamily: FONT.semiBold, fontSize: 13.5, color: '#475569' },
  filterTextActive: { fontFamily: FONT.bold, color: '#ffffff' },
  list: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: SPACING.xxl },
  centerBox: { paddingVertical: 48, alignItems: 'center', gap: 10 },
  stateText: { fontFamily: FONT.medium, fontSize: 14, color: '#64748b', textAlign: 'center' },
  retryBtn: {
    backgroundColor: theme.primary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: RADIUS.pill,
  },
  retryBtnText: { fontFamily: FONT.bold, fontSize: 13, color: '#ffffff' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 18,
    paddingBottom: 28,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  modalTitle: { fontFamily: FONT.extraBold, fontSize: 17, color: '#0f172a' },
  modalSubtitle: { fontFamily: FONT.medium, fontSize: 13, color: '#475569' },
  planOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  planOptionActive: {
    borderColor: theme.primary,
    backgroundColor: '#f0fdf4',
  },
  planTitle: { fontFamily: FONT.bold, fontSize: 14, color: '#0f172a' },
  planDesc: { fontFamily: FONT.medium, fontSize: 11.5, color: '#64748b' },
  planPrice: { fontFamily: FONT.extraBold, fontSize: 14, color: '#0f172a' },
  confirmBookBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: theme.primary,
    minHeight: 46,
    borderRadius: RADIUS.pill,
  },
  confirmBookText: { fontFamily: FONT.bold, fontSize: 14, color: '#ffffff' },
  card: { backgroundColor: '#ffffff', borderRadius: RADIUS.lg, padding: SPACING.lg },
  cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: SPACING.sm },
  avatar: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#e2e8f0' },
  avatarPlaceholder: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#dcfce7' },
  headerInfo: { marginLeft: SPACING.md, flex: 1, minWidth: 0 },
  nameRow: { flexDirection: 'row', alignItems: 'center' },
  name: { fontFamily: FONT.bold, fontSize: 16, color: '#0f172a', flexShrink: 1 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', marginTop: 2, flexWrap: 'wrap' },
  ratingText: { fontFamily: FONT.bold, fontSize: 13, color: '#334155', marginLeft: 4 },
  reviewText: { fontFamily: FONT.regular, fontSize: 12, color: '#64748b', marginLeft: 4 },
  description: { fontFamily: FONT.regular, fontSize: 14, color: '#475569', lineHeight: 20, marginBottom: SPACING.md },
  expertiseRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: SPACING.md },
  expertiseBadge: { backgroundColor: '#f1f5f9', paddingVertical: 4, paddingHorizontal: 8, borderRadius: RADIUS.sm },
  expertiseText: { fontFamily: FONT.medium, fontSize: 11, color: '#475569' },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    paddingTop: SPACING.md,
  },
  priceContainer: { justifyContent: 'center' },
  priceLabel: { fontFamily: FONT.regular, fontSize: 11, color: '#64748b' },
  priceValue: { fontFamily: FONT.bold, fontSize: 15, color: '#0f172a' },
  hireBtn: {
    backgroundColor: theme.primary,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADIUS.pill,
  },
  hireBtnText: { fontFamily: FONT.bold, fontSize: 14, color: '#ffffff' },
});
