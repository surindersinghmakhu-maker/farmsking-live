import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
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
import { useAvailableAdvisors, useChooseAdvisor, useMyAdvisor } from '@/src/hooks/useAdvisorAssignments';
import { resolveMediaUrl } from '@/src/api/client';
import { showToastError, showToastSuccess } from '@/src/components/GlobalToastHost';
import type { AvailableAdvisor } from '@/src/types/api';

const theme = RoleThemes.GARDENER;

export default function AdvisorsMarketplaceScreen() {
  const router = useRouter();
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | 'KITCHEN' | 'HOME'>('ALL');

  const { data: advisors = [], isLoading, isError, refetch, isRefetching } = useAvailableAdvisors(true);
  const { data: currentAssignment } = useMyAdvisor();
  const chooseAdvisor = useChooseAdvisor();

  const filteredAdvisors = useMemo(() => {
    const list = Array.isArray(advisors) ? advisors : [];
    if (selectedCategory === 'ALL') return list;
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
      if (selectedCategory === 'KITCHEN') {
        return hay.includes('kitchen') || hay.includes('vegetable') || hay.includes('herb');
      }
      return hay.includes('home') || hay.includes('indoor') || hay.includes('flower') || hay.includes('garden');
    });
  }, [advisors, selectedCategory]);

  const handleHireAdvisor = async (advisor: AvailableAdvisor) => {
    try {
      await chooseAdvisor.mutateAsync(advisor.id);
      showToastSuccess(
        `Request sent to ${advisor.name}. You will be notified once accepted.`,
        'Advisor Requested',
      );
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Could not send hire request.';
      showToastError(Array.isArray(msg) ? msg.join(', ') : msg);
    }
  };

  return (
    <View style={styles.container}>
      <LinearGradient colors={['#e2f1e7', '#f8fafc']} style={styles.headerGradient}>
        <View style={styles.headerTop}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={24} color="#0f172a" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Garden Advisors</Text>
          <View style={{ width: 24 }} />
        </View>
        <Text style={styles.headerSubtitle}>
          Hire a FarmsKing certified expert to guide your kitchen or home garden.
        </Text>

        <View style={styles.filterRow}>
          {(['ALL', 'KITCHEN', 'HOME'] as const).map((cat) => (
            <TouchableOpacity
              key={cat}
              style={[styles.filterBtn, selectedCategory === cat && styles.filterBtnActive]}
              onPress={() => setSelectedCategory(cat)}
            >
              <Text style={[styles.filterText, selectedCategory === cat && styles.filterTextActive]}>
                {cat === 'ALL' ? 'All Experts' : cat === 'KITCHEN' ? 'Kitchen Garden' : 'Home Plants'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </LinearGradient>

      <ScrollView
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} />}
        contentContainerStyle={styles.list}
      >
        {isLoading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={theme.primary} />
            <Text style={styles.stateText}>Loading certified garden advisors...</Text>
          </View>
        ) : isError ? (
          <View style={styles.centerBox}>
            <Ionicons name="cloud-offline-outline" size={36} color="#dc2626" />
            <Text style={styles.stateText}>Could not load advisors right now.</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={() => refetch()}>
              <Text style={styles.retryBtnText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : filteredAdvisors.length === 0 ? (
          <View style={styles.centerBox}>
            <Ionicons name="leaf-outline" size={36} color="#64748b" />
            <Text style={styles.stateText}>No matching garden advisors available right now.</Text>
          </View>
        ) : (
          filteredAdvisors.map((advisor) => {
            const avatarUrl = advisor.photoUrl ? resolveMediaUrl(advisor.photoUrl) : null;
            const monthlyFee = Number(advisor.feeVipMonthly || advisor.doctorConsultationFee || 0);
            const perVisitFee = Number(advisor.feePerConsultation || 0);
            const displayPrice =
              monthlyFee > 0
                ? `₹${monthlyFee}/mo`
                : perVisitFee > 0
                ? `₹${perVisitFee}/visit`
                : 'Free Consultation';
            const tags = [
              ...(advisor.specializedCategories || []),
              ...(advisor.specializedCrops || []),
            ].slice(0, 4);
            const isAssigned = currentAssignment?.advisorId === advisor.id;

            return (
              <View key={advisor.id} style={[styles.card, premiumShadow('#0f172a', 'sm')]}>
                <View style={styles.cardHeader}>
                  {avatarUrl ? (
                    <Image source={{ uri: avatarUrl }} style={styles.avatar} />
                  ) : (
                    <View style={[styles.avatar, styles.avatarPlaceholder]}>
                      <Ionicons name="person" size={24} color={theme.primary} />
                    </View>
                  )}
                  <View style={styles.headerInfo}>
                    <View style={styles.nameRow}>
                      <Text style={styles.name} numberOfLines={1}>
                        {advisor.name}
                      </Text>
                      <Ionicons name="checkmark-circle" size={16} color={theme.primary} style={{ marginLeft: 4 }} />
                    </View>
                    <View style={styles.ratingRow}>
                      <Ionicons name="star" size={14} color="#fbbf24" />
                      <Text style={styles.ratingText}>
                        {advisor.rating ? advisor.rating.toFixed(1) : 'New'}
                      </Text>
                      <Text style={styles.reviewText}>
                        ({advisor.ratingCount ?? 0} reviews) · {advisor.activeFarmerCount ?? 0} active gardens
                      </Text>
                    </View>
                  </View>
                </View>

                <Text style={styles.description} numberOfLines={2}>
                  {advisor.bio || advisor.specialization || advisor.profileTitle || 'Certified FarmsKing Garden & Plant Care Advisor.'}
                </Text>

                {tags.length > 0 && (
                  <View style={styles.expertiseRow}>
                    {tags.map((exp, idx) => (
                      <View key={`${advisor.id}-tag-${idx}`} style={styles.expertiseBadge}>
                        <Text style={styles.expertiseText}>{exp}</Text>
                      </View>
                    ))}
                  </View>
                )}

                <View style={styles.footerRow}>
                  <View style={styles.priceContainer}>
                    <Text style={styles.priceLabel}>Starting from</Text>
                    <Text style={styles.priceValue}>{displayPrice}</Text>
                  </View>
                  <TouchableOpacity
                    style={[
                      styles.hireBtn,
                      (chooseAdvisor.isPending || isAssigned) && { opacity: 0.7 },
                    ]}
                    disabled={chooseAdvisor.isPending || isAssigned}
                    onPress={() => handleHireAdvisor(advisor)}
                  >
                    <Text style={styles.hireBtnText}>
                      {isAssigned ? 'Assigned' : chooseAdvisor.isPending ? 'Sending...' : 'Hire Advisor'}
                    </Text>
                    {!isAssigned && <Ionicons name="arrow-forward" size={16} color="#fff" style={{ marginLeft: 4 }} />}
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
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
  filterRow: { flexDirection: 'row', justifyContent: 'center', gap: SPACING.sm, flexWrap: 'wrap' },
  filterBtn: {
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.pill,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  filterBtnActive: { backgroundColor: theme.primary, borderColor: theme.primary },
  filterText: { fontFamily: FONT.medium, fontSize: 13, color: '#64748b' },
  filterTextActive: { color: '#ffffff' },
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
