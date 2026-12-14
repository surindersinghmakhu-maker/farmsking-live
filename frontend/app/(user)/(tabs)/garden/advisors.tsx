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
import { useAvailableAdvisors, useChooseAdvisor, useMyAdvisor } from '@/src/hooks/useAdvisorAssignments';
import { showToastError, showToastSuccess } from '@/src/components/GlobalToastHost';
import type { AvailableAdvisor } from '@/src/types/api';

const theme = RoleThemes.GARDENER;

export default function AdvisorsMarketplaceScreen() {
  const router = useRouter();
  const [selectedCategory, setSelectedCategory] = useState<'PLANTS' | 'GARDEN' | 'TREE'>('PLANTS');
  const [bookingAdvisor, setBookingAdvisor] = useState<AvailableAdvisor | null>(null);
  const [selectedConsultPlan, setSelectedConsultPlan] = useState<'PLANT_PLAN' | 'TREE_PLAN' | 'GARDEN_PLAN'>('PLANT_PLAN');
  const [ratingTarget, setRatingTarget] = useState<AvailableAdvisor | null>(null);
  const [ratingStars, setRatingStars] = useState(5);
  const [ratingComment, setRatingComment] = useState('');
  const [submittingRating, setSubmittingRating] = useState(false);

  const { data: advisors = [], isLoading, isError, refetch, isRefetching } = useAvailableAdvisors(true);
  const { data: currentAssignment } = useMyAdvisor();
  const chooseAdvisor = useChooseAdvisor();

  const filteredAdvisors = useMemo(() => {
    const list = Array.isArray(advisors) ? advisors : [];
    return list.filter((a) => {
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
    try {
      await chooseAdvisor.mutateAsync(bookingAdvisor.id);
      const planLabel =
        selectedConsultPlan === 'GARDEN_PLAN'
          ? 'Garden Plan (₹299 • 30-Day Schedule)'
          : selectedConsultPlan === 'TREE_PLAN'
            ? 'Tree Plan (₹149 • 30-Day Schedule)'
            : 'Plant Plan (₹99 • 30-Day Schedule)';
      showToastSuccess(
        `${bookingAdvisor.name} (${planLabel}) assigned. You will receive a 1-month Today's Task schedule.`,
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
      showToastSuccess(
        `Thank you! Your ${ratingStars}★ rating has been linked to ${ratingTarget.name}'s profile.`,
        'Rating Submitted',
      );
      setRatingTarget(null);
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
    <View style={styles.container}>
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
          <Text style={{ fontSize: 22, fontFamily: FONT.extraBold, color: '#0f172a' }}>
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
              colors={['#f0fdf4', '#dcfce7']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[
                {
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: '#bbf7d0',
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

        {/* Joined Shadowed 3-Tab Switcher: Plants | Garden | Tree */}
        <View style={[styles.filterRow, premiumShadow('#0f172a', 'sm'), { marginBottom: 12 }]}>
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
                <Ionicons name={tab.icon} size={14} color={active ? '#ffffff' : '#334155'} />
                <Text
                  style={[styles.filterText, active && styles.filterTextActive]}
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
                      backgroundColor: '#ffffff',
                      borderRadius: 15,
                      borderWidth: 1,
                      borderColor: isAssigned ? '#16a34a' : '#e2e8f0',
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
                    <Text style={{ fontSize: 13.5, fontFamily: FONT.extraBold, color: '#0f172a' }} numberOfLines={1}>
                      {advisor.name}
                    </Text>
                    <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#64748b' }} numberOfLines={1}>
                      {advisor.specialization || advisor.profileTitle || 'Garden Specialist'}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                      <Ionicons name="star" size={12.5} color="#f59e0b" />
                      <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#0f172a' }}>
                        {advisor.rating ? advisor.rating.toFixed(1) : 'New'}
                      </Text>
                      <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: '#64748b' }} numberOfLines={1}>
                        | {advisor.ratingCount ?? 0} Reviews
                      </Text>
                    </View>
                  </View>

                  {/* Right Column: 3 Mini Plan Chips (Plant ₹99 | Tree ₹149 | Garden ₹299) + Get Consult Pill */}
                  <View style={{ width: 146, flexShrink: 0, gap: 6 }}>
                    <View style={{ flexDirection: 'row', gap: 4 }}>
                      {[
                        { label: 'Plant', price: '₹99' },
                        { label: 'Tree', price: '₹149' },
                        { label: 'Garden', price: '₹299' },
                      ].map((chip) => (
                        <View
                          key={chip.label}
                          style={{
                            flex: 1,
                            backgroundColor: '#f0fdf4',
                            borderWidth: 1,
                            borderColor: '#dcfce7',
                            borderRadius: 8,
                            paddingVertical: 3,
                            alignItems: 'center',
                          }}
                        >
                          <Text style={{ fontSize: 9.5, fontFamily: FONT.semiBold, color: '#475569' }} numberOfLines={1}>
                            {chip.label}
                          </Text>
                          <Text style={{ fontSize: 10.5, fontFamily: FONT.extraBold, color: '#15803d' }} numberOfLines={1}>
                            {chip.price}
                          </Text>
                        </View>
                      ))}
                    </View>

                    <TouchableOpacity
                      activeOpacity={0.88}
                      disabled={chooseAdvisor.isPending || isAssigned}
                      onPress={() => {
                        setSelectedConsultPlan(
                          selectedCategory === 'GARDEN'
                            ? 'GARDEN_PLAN'
                            : selectedCategory === 'TREE'
                              ? 'TREE_PLAN'
                              : 'PLANT_PLAN',
                        );
                        setBookingAdvisor(advisor);
                      }}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 5,
                        backgroundColor: isAssigned ? '#166534' : '#15803d',
                        paddingVertical: 7,
                        borderRadius: RADIUS.pill,
                        opacity: chooseAdvisor.isPending || isAssigned ? 0.78 : 1,
                      }}
                    >
                      <Ionicons name="calendar-outline" size={13} color="#ffffff" />
                      <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#ffffff' }}>
                        {isAssigned ? 'Assigned' : 'Get Consult'}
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
          colors={['#f0fdf4', '#dcfce7']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[
            {
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              borderRadius: 15,
              borderWidth: 1,
              borderColor: '#bbf7d0',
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
              backgroundColor: '#ffffff',
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: 1,
              borderColor: '#bbf7d0',
            }}
          >
            <Ionicons name="shield-checkmark" size={22} color="#16a34a" />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontSize: 13.5, fontFamily: FONT.extraBold, color: '#0f172a' }} numberOfLines={1}>
              Why Choose Our Consultants?
            </Text>
            <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#475569' }} numberOfLines={1}>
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

                <View style={{ gap: 10, marginVertical: 14 }}>
                  {([
                    {
                      key: 'PLANT_PLAN',
                      title: 'Plant Plan (1-Time)',
                      price: '₹99',
                      desc: '1 Single Plant • 1-Month (30-Day) Care Schedule',
                    },
                    {
                      key: 'TREE_PLAN',
                      title: 'Tree Plan (1-Time)',
                      price: '₹149',
                      desc: '1 Fruit / Shade / Forest Tree • 1-Month Schedule',
                    },
                    {
                      key: 'GARDEN_PLAN',
                      title: 'Garden Plan (1-Time)',
                      price: '₹299',
                      desc: 'Full Garden Space • 1-Month Schedule + Dose Guide',
                    },
                  ] as const).map((plan) => {
                    const active = selectedConsultPlan === plan.key;
                    return (
                      <TouchableOpacity
                        key={plan.key}
                        activeOpacity={0.85}
                        onPress={() => setSelectedConsultPlan(plan.key)}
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
                        <Text style={[styles.planPrice, active && { color: theme.primary }]}>{plan.price}</Text>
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
              <Text style={styles.modalTitle}>Rate Consultant</Text>
              <TouchableOpacity onPress={() => setRatingTarget(null)}>
                <Ionicons name="close" size={22} color="#334155" />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalSubtitle}>
              Your rating updates {ratingTarget?.name || 'Consultant'}&apos;s public profile score.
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
