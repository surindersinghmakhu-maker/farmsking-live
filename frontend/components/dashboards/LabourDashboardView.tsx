import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  ScrollView,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePullToRefresh } from '@/src/hooks/usePullToRefresh';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { RoleHeader } from './RoleHeader';
import { Avatar } from '@/src/components/Avatar';
import { RoleThemes } from '@/constants/Colors';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { useAuth } from '@/src/store/auth-context';
import { useLabourDashboard } from '@/src/hooks/useLabour';
import { formatInr } from '@/src/utils/formatInr';
import { useExecutiveTheme } from '@/src/store/theme-context';

export const LabourDashboardView: React.FC = () => {
  const theme = RoleThemes.LABOUR;
  const { colors: tConfig, isDark, cardBg, cardBorder, textColor, subTextColor, innerBg } = useExecutiveTheme();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768;
  const { user } = useAuth();
  const { data, isLoading } = useLabourDashboard();

  const [visibleLedgerCount, setVisibleLedgerCount] = useState(10);
  const [showWorkerSwitchModal, setShowWorkerSwitchModal] = useState(false);

  const router = useRouter();

  const [selectedWorkerId, setSelectedWorkerId] = useState<string | null>(null);
  const [selectedFarmerId, setSelectedFarmerId] = useState<string | null>(null);

  const profiles = (data as any)?.profiles || [];
  const uniqueWorkers = useMemo(() => {
    const map = new Map<string, any>();
    for (const p of profiles) {
      if (p?.worker?.id && !map.has(p.worker.id)) {
        map.set(p.worker.id, p.worker);
      }
    }
    return Array.from(map.values());
  }, [profiles]);

  const uniqueFarmers = useMemo(() => {
    const map = new Map<string, any>();
    for (const p of profiles) {
      const f = p?.worker?.farmer;
      if (f?.id && !map.has(f.id)) {
        map.set(f.id, f);
      }
    }
    return Array.from(map.values());
  }, [profiles]);

  // Filter profiles by selected Farmer
  const filteredProfiles = useMemo(() => {
    if (!selectedFarmerId) return profiles;
    return profiles.filter((p: any) => p.worker?.farmer?.id === selectedFarmerId);
  }, [profiles, selectedFarmerId]);

  // Active profile selection (multi-worker & farmer support)
  const activeProfile = useMemo(() => {
    if (selectedWorkerId) {
      const foundInFiltered = (filteredProfiles || [])?.find((p: any) => p.worker?.id === selectedWorkerId);
      if (foundInFiltered) return foundInFiltered;
      const foundInAll = (profiles || [])?.find((p: any) => p.worker?.id === selectedWorkerId);
      if (foundInAll) return foundInAll;
    }
    if (filteredProfiles && filteredProfiles.length > 0) {
      return filteredProfiles[0];
    }
    if (profiles && profiles.length > 0) {
      return profiles[0];
    }
    return null;
  }, [filteredProfiles, profiles, selectedWorkerId]);

  const summary = activeProfile?.summary || data?.summary || { totalEarned: 0, totalPaid: 0, pendingBalance: 0 };
  const worker = activeProfile?.worker || data?.worker;
  const farmer = worker?.farmer;
  const workEntries = activeProfile?.workEntries || data?.workEntries || [];
  const payments = activeProfile?.payments || data?.payments || [];

  // Compute Double Entry Ledger Timeline with Running Balance
  const doubleEntryLedger = useMemo(() => {
    const combined = [
      ...workEntries.map((w: any) => ({
        id: w.id,
        type: 'WORK' as const,
        date: w.workDate,
        createdAt: w.createdAt,
        particulars: `${w.workType} (${w.quantity} ${w.unit} @ ₹${w.rate})`,
        credit: Number(w.totalAmount),
        debit: 0,
        notes: w.notes,
      })),
      ...payments.map((p: any) => {
        const rawAmt = Number(p.amount);
        const isGivenToFarmer = rawAmt < 0;
        const absAmt = Math.abs(rawAmt);
        return {
          id: p.id,
          type: 'PAYMENT' as const,
          date: p.paymentDate,
          createdAt: p.createdAt,
          particulars: isGivenToFarmer
            ? `Payment Given (${p.paymentMode || 'CASH'})`
            : `Payment Received (${p.paymentMode || 'CASH'})`,
          credit: isGivenToFarmer ? absAmt : 0,
          debit: isGivenToFarmer ? 0 : absAmt,
          notes: p.notes,
        };
      }),
    ].sort((a, b) => {
      const dateDiff = new Date(a.date).getTime() - new Date(b.date).getTime();
      if (dateDiff !== 0) return dateDiff;
      return new Date(a.createdAt || a.date).getTime() - new Date(b.createdAt || b.date).getTime();
    });

    let running = 0;
    const calculated = combined.map((item) => {
      running += item.credit - item.debit;
      return {
        ...item,
        runningBalance: running,
      };
    });

    // Datewise descending order (latest date first)
    return calculated.reverse();
  }, [workEntries, payments]);

  const callFarmer = () => {
    if (farmer?.mobile) {
      const clean = String(farmer.mobile).replace(/[^\d+]/g, '');
      if (clean) {
        Linking.openURL(`tel:${clean}`);
      }
    }
  };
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
      {/* Header — Tapping photo/card opens Worker Switcher if multiple workers share this mobile */}
      <RoleHeader
        currentRole="LABOUR"
        profileName={worker?.name || user?.name || 'Worker'}
        subtitle={uniqueWorkers.length > 1 ? 'Tap photo to switch worker' : 'Worker'}
        avatarUrl={worker?.photoUrl || undefined}
        onAvatarPress={() => {
          if (uniqueWorkers.length > 1) {
            setShowWorkerSwitchModal(true);
          } else {
            router.push('/profile' as never);
          }
        }}
      />

      <View style={[styles.content, isDesktop && { maxWidth: 960, width: '100%', alignSelf: 'center' }]}>
        {/* Farmer Heading (Single Farmer) OR Visual Photo Tabs (Multiple Farmers — Illiterate-Friendly) */}
        {uniqueFarmers.length === 1 && farmer ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              paddingHorizontal: 12,
              paddingVertical: 10,
              borderRadius: RADIUS.lg,
              backgroundColor: cardBg,
              borderWidth: 1,
              borderColor: cardBorder,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
              <Avatar uri={farmer.photoUrl || undefined} size={32} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: subTextColor }}>
                  Working With Farmer
                </Text>
                <Text style={{ fontSize: 14.5, fontFamily: FONT.extraBold, color: textColor }} numberOfLines={1}>
                  {farmer.name || 'Farmer'}
                </Text>
              </View>
            </View>
            {farmer.mobile ? (
              <TouchableOpacity activeOpacity={0.85} onPress={callFarmer} style={styles.callBtn}>
                <Ionicons name="phone-portrait-outline" size={14} color="#ffffff" />
                <Ionicons name="call" size={13} color="#ffffff" />
                <Text style={styles.callBtnText}>Call</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : uniqueFarmers.length > 1 ? (
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <Text style={{ fontSize: 11.5, fontFamily: FONT.extraBold, color: subTextColor }}>
                Select Farmer ({uniqueFarmers.length})
              </Text>
              {farmer?.mobile ? (
                <TouchableOpacity activeOpacity={0.85} onPress={callFarmer} style={styles.callBtn}>
                  <Ionicons name="phone-portrait-outline" size={14} color="#ffffff" />
                  <Ionicons name="call" size={13} color="#ffffff" />
                  <Text style={styles.callBtnText}>Call</Text>
                </TouchableOpacity>
              ) : null}
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {uniqueFarmers.map((f: any) => {
                const isSelected = (selectedFarmerId ? selectedFarmerId === f.id : farmer?.id === f.id);
                return (
                  <TouchableOpacity
                    key={f.id}
                    activeOpacity={0.85}
                    onPress={() => setSelectedFarmerId(f.id)}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 999,
                      borderWidth: 1.5,
                      borderColor: isSelected ? '#16a34a' : cardBorder,
                      backgroundColor: isSelected ? (isDark ? 'rgba(22,163,74,0.22)' : '#dcfce7') : cardBg,
                    }}
                  >
                    <Avatar uri={f.photoUrl || undefined} size={30} />
                    <Text
                      style={{
                        fontSize: 13,
                        fontFamily: FONT.extraBold,
                        color: isSelected ? (isDark ? '#86efac' : '#14532d') : textColor,
                      }}
                      numberOfLines={1}
                    >
                      {f.name || 'Farmer'}
                    </Text>
                    {isSelected ? <Ionicons name="checkmark-circle" size={16} color="#16a34a" /> : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {/* 2. Ultra-Simple Balance Summary Card */}
        <View
          style={[
            {
              backgroundColor: cardBg,
              borderRadius: RADIUS.lg,
              padding: 14,
              borderWidth: 1.5,
              borderColor: summary.pendingBalance > 0
                ? (isDark ? 'rgba(22, 163, 74, 0.45)' : '#86efac')
                : summary.pendingBalance < 0
                  ? (isDark ? 'rgba(234, 88, 12, 0.45)' : '#fed7aa')
                  : cardBorder,
              gap: 12,
            },
            premiumShadow('#0f172a', 'sm'),
          ]}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: subTextColor }}>
                {summary.pendingBalance > 0
                  ? 'Balance to Receive'
                  : summary.pendingBalance < 0
                    ? 'Advance Taken'
                    : 'All Settled'}
              </Text>
              <Text
                style={{
                  fontSize: 28,
                  fontFamily: FONT.extraBold,
                  color: summary.pendingBalance > 0
                    ? '#16a34a'
                    : summary.pendingBalance < 0
                      ? '#dc2626'
                      : textColor,
                  marginTop: 2,
                }}
              >
                {formatInr(Math.abs(summary.pendingBalance))}
              </Text>
            </View>
            <View
              style={{
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 999,
                backgroundColor: innerBg,
                borderWidth: 1,
                borderColor: cardBorder,
              }}
            >
              <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: textColor }}>
                ID: {user?.kingId || 'FK-LABOUR'}
              </Text>
            </View>
          </View>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View
              style={{
                flex: 1,
                backgroundColor: isDark ? 'rgba(234, 88, 12, 0.14)' : '#fff7ed',
                borderWidth: 1,
                borderColor: isDark ? 'rgba(234, 88, 12, 0.35)' : '#fed7aa',
                paddingVertical: 10,
                paddingHorizontal: 10,
                borderRadius: RADIUS.md,
                alignItems: 'center',
              }}
            >
              <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: isDark ? '#fdba74' : '#9a3412' }}>
                Total Work
              </Text>
              <Text style={{ fontSize: 16, fontFamily: FONT.extraBold, color: isDark ? '#fb923c' : '#c2410c', marginTop: 2 }}>
                {formatInr(summary.totalEarned)}
              </Text>
            </View>

            <View
              style={{
                flex: 1,
                backgroundColor: isDark ? 'rgba(22, 163, 74, 0.14)' : '#f0fdf4',
                borderWidth: 1,
                borderColor: isDark ? 'rgba(22, 163, 74, 0.35)' : '#bbf7d0',
                paddingVertical: 10,
                paddingHorizontal: 10,
                borderRadius: RADIUS.md,
                alignItems: 'center',
              }}
            >
              <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: isDark ? '#86efac' : '#166534' }}>
                Paid to You
              </Text>
              <Text style={{ fontSize: 16, fontFamily: FONT.extraBold, color: '#16a34a', marginTop: 2 }}>
                {formatInr(summary.totalPaid)}
              </Text>
            </View>
          </View>
        </View>

        {/* 3. Simple Work & Payment History */}
        {isLoading ? (
          <ActivityIndicator color={theme.primary} style={{ marginTop: 24 }} size="large" />
        ) : (
          <View style={[styles.doubleEntryContainer, { backgroundColor: cardBg, borderColor: cardBorder }]}>
            <Text style={{ fontSize: 14, fontFamily: FONT.extraBold, color: textColor }}>
              Work & Payment History
            </Text>

            {doubleEntryLedger.length === 0 ? (
              <View style={[styles.emptyCard, { backgroundColor: innerBg, borderColor: cardBorder }]}>
                <Ionicons name="book-outline" size={34} color={subTextColor} />
                <Text style={[styles.emptyText, { color: subTextColor }]}>No work or payment entries yet.</Text>
              </View>
            ) : (
              <>
                {doubleEntryLedger.slice(0, visibleLedgerCount).map((row) => {
                  const isWork = row.type === 'WORK';
                  const dateLabel = new Date(row.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
                  return (
                    <View
                      key={row.id}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 10,
                        paddingVertical: 10,
                        borderBottomWidth: 1,
                        borderBottomColor: cardBorder,
                      }}
                    >
                      <View
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 17,
                          backgroundColor: isWork
                            ? (isDark ? 'rgba(234, 88, 12, 0.16)' : '#ffedd5')
                            : (isDark ? 'rgba(22, 163, 74, 0.16)' : '#dcfce7'),
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Ionicons
                          name={isWork ? 'hammer-outline' : 'cash-outline'}
                          size={16}
                          color={isWork ? '#ea580c' : '#16a34a'}
                        />
                      </View>

                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={{ fontSize: 13.5, fontFamily: FONT.bold, color: textColor }} numberOfLines={1}>
                          {row.particulars}
                        </Text>
                        <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: subTextColor, marginTop: 1 }} numberOfLines={1}>
                          {dateLabel}{row.notes ? ` • ${row.notes}` : ''}
                        </Text>
                      </View>

                      <View style={{ alignItems: 'flex-end', flexShrink: 0 }}>
                        <Text
                          style={{
                            fontSize: 14,
                            fontFamily: FONT.extraBold,
                            color: isWork ? '#ea580c' : '#16a34a',
                          }}
                        >
                          {isWork ? `+${formatInr(row.credit)}` : `-${formatInr(row.debit)}`}
                        </Text>
                        <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: subTextColor }}>
                          Bal: ₹{Math.abs(row.runningBalance).toLocaleString('en-IN')}
                        </Text>
                      </View>
                    </View>
                  );
                })}

                {doubleEntryLedger.length > visibleLedgerCount ? (
                  <TouchableOpacity
                    style={{
                      paddingVertical: 10,
                      backgroundColor: isDark ? 'rgba(234, 88, 12, 0.16)' : '#fff7ed',
                      borderRadius: RADIUS.md,
                      alignItems: 'center',
                      borderWidth: 1,
                      borderColor: isDark ? 'rgba(234, 88, 12, 0.35)' : '#ffedd5',
                      marginTop: 4,
                    }}
                    onPress={() => setVisibleLedgerCount((prev) => prev + 10)}
                  >
                    <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: isDark ? '#fb923c' : '#c2410c' }}>
                      Show More ({doubleEntryLedger.length - visibleLedgerCount} more)
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </>
            )}
          </View>
        )}
      </View>

      {/* Worker Profile Switcher Modal (when same mobile has multiple worker profiles) */}
      <Modal visible={showWorkerSwitchModal} animationType="fade" transparent onRequestClose={() => setShowWorkerSwitchModal(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 20 }}>
          <View style={{ backgroundColor: cardBg, borderRadius: 20, borderWidth: 1, borderColor: cardBorder, padding: 16, gap: 12, maxWidth: 420, width: '100%', alignSelf: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: 16, fontFamily: FONT.extraBold, color: textColor }}>Switch Worker Profile</Text>
              <TouchableOpacity onPress={() => setShowWorkerSwitchModal(false)}>
                <Ionicons name="close-circle" size={24} color={subTextColor} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 280 }} contentContainerStyle={{ gap: 8 }}>
              {uniqueWorkers.map((w: any) => {
                const isSelected = w.id === worker?.id;
                return (
                  <TouchableOpacity
                    key={w.id}
                    activeOpacity={0.85}
                    onPress={() => {
                      setSelectedWorkerId(w.id);
                      setShowWorkerSwitchModal(false);
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 10,
                      padding: 10,
                      borderRadius: 12,
                      borderWidth: 1.5,
                      borderColor: isSelected ? '#16a34a' : cardBorder,
                      backgroundColor: isSelected ? (isDark ? 'rgba(22,163,74,0.2)' : '#f0fdf4') : innerBg,
                    }}
                  >
                    <Avatar uri={w.photoUrl || undefined} size={36} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ fontSize: 14, fontFamily: FONT.extraBold, color: textColor }} numberOfLines={1}>
                        {w.name}
                      </Text>
                      {w.farmer?.name ? (
                        <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: subTextColor }} numberOfLines={1}>
                          Farmer: {w.farmer.name}
                        </Text>
                      ) : null}
                    </View>
                    {isSelected ? <Ionicons name="checkmark-circle" size={20} color="#16a34a" /> : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => {
                setShowWorkerSwitchModal(false);
                router.push('/profile' as never);
              }}
              style={{
                minHeight: 44,
                borderRadius: 12,
                backgroundColor: innerBg,
                borderWidth: 1,
                borderColor: cardBorder,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: textColor }}>Open Account Profile</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: SPACING.lg, gap: 14, paddingBottom: SPACING.xxl },
  farmerTopCard: {
    backgroundColor: '#04160c',
    borderRadius: RADIUS.lg,
    padding: 12,
    borderWidth: 1.2,
    borderColor: 'rgba(249, 115, 22, 0.28)',
    ...premiumShadow('#f97316', 'sm'),
  },
  farmerPhoto: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1.5,
    borderColor: '#ea580c',
  },
  farmerAvatarPlaceholder: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(249, 115, 22, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#ea580c',
  },
  farmerAvatarInitials: {
    fontSize: 18,
    fontFamily: FONT.extraBold,
    color: '#fb923c',
  },
  farmerLabel: { fontSize: 10.5, fontFamily: FONT.medium, color: '#94a3b8' },
  farmerName: { fontSize: 15.5, fontFamily: FONT.extraBold, color: '#ffffff', marginTop: 1 },
  farmerMetaText: { fontSize: 11.5, fontFamily: FONT.medium, color: '#fb923c' },
  callBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ea580c',
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 40,
    borderRadius: RADIUS.pill,
  },
  callBtnText: { fontSize: 12, fontFamily: FONT.bold, color: '#ffffff' },

  balanceCard: { borderRadius: RADIUS.xl, padding: SPACING.xl, overflow: 'hidden' },
  watermark: { position: 'absolute', top: -12, right: -16, opacity: 0.08 },
  cardSubTitle: { fontSize: 13, fontFamily: FONT.semiBold, color: '#94a3b8' },
  balanceAmount: { fontSize: 34, fontFamily: FONT.extraBold, marginTop: 4, letterSpacing: -0.6 },
  heroRow: { flexDirection: 'row', gap: 10, marginTop: 18 },
  heroBox: { flex: 1, borderRadius: RADIUS.md, padding: 12, alignItems: 'center' },
  heroBoxLabel: { fontSize: 11, fontFamily: FONT.medium, color: '#94a3b8' },
  heroBoxVal: { fontSize: 15, fontFamily: FONT.extraBold, marginTop: 4 },

  viewModeToggleRow: {
    flexDirection: 'row',
    backgroundColor: '#03140a',
    borderRadius: RADIUS.pill,
    padding: 3,
    gap: 4,
    borderWidth: 1,
    borderColor: 'rgba(249, 115, 22, 0.20)',
  },
  viewModeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
  },
  viewModeBtnActive: { backgroundColor: '#ea580c' },
  viewModeText: { fontSize: 12, fontFamily: FONT.bold, color: '#94a3b8' },
  viewModeTextActive: { color: '#ffffff' },

  doubleEntryContainer: {
    backgroundColor: '#04160c',
    borderRadius: RADIUS.lg,
    padding: 12,
    borderWidth: 1.2,
    borderColor: 'rgba(249, 115, 22, 0.22)',
    gap: 8,
    ...premiumShadow('#f97316', 'sm'),
  },
  doubleEntryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(249, 115, 22, 0.12)',
    borderRadius: RADIUS.sm,
    padding: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(249, 115, 22, 0.25)',
  },
  doubleEntryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  rowParticulars: { fontSize: 12.5, fontFamily: FONT.bold, color: '#ffffff' },
  rowDate: { fontSize: 11, fontFamily: FONT.medium, color: '#94a3b8', marginTop: 1 },
  rowCredit: { fontSize: 12.5, fontFamily: FONT.bold, color: '#fb923c', textAlign: 'right' },
  rowDebit: { fontSize: 12.5, fontFamily: FONT.bold, color: '#00ff87', textAlign: 'right' },
  rowBalance: { fontSize: 12.5, fontFamily: FONT.extraBold, color: '#ffffff', textAlign: 'right' },

  tabContainer: {
    flexDirection: 'row',
    backgroundColor: '#03140a',
    borderRadius: RADIUS.md,
    padding: 4,
    gap: 4,
    borderWidth: 1,
    borderColor: 'rgba(249, 115, 22, 0.20)',
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: RADIUS.sm,
  },
  tabBtnActive: { backgroundColor: '#ea580c' },
  tabBtnText: { fontSize: 12.5, fontFamily: FONT.bold, color: '#94a3b8' },
  tabBtnTextActive: { color: '#ffffff' },
  emptyCard: {
    backgroundColor: '#04160c',
    borderRadius: RADIUS.lg,
    padding: 30,
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.2,
    borderColor: 'rgba(234, 88, 12, 0.25)',
    ...premiumShadow('#ea580c', 'sm'),
  },
  emptyText: { fontSize: 13.5, fontFamily: FONT.medium, color: '#94a3b8' },
  itemCard: {
    backgroundColor: '#04160c',
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    borderWidth: 1.2,
    borderColor: 'rgba(234, 88, 12, 0.22)',
    ...premiumShadow('#ea580c', 'sm'),
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  itemTypeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(234, 88, 12, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  itemTypeText: { fontSize: 12, fontFamily: FONT.bold, color: '#fb923c' },
  itemDate: { fontSize: 12, fontFamily: FONT.medium, color: '#94a3b8' },
  itemBody: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  itemQtyRate: { fontSize: 14, fontFamily: FONT.semiBold, color: '#cbd5e1' },
  itemAmount: { fontSize: 16, fontFamily: FONT.extraBold, color: '#ea580c' },
  itemNotes: { fontSize: 12, color: '#94a3b8', fontFamily: FONT.medium, marginTop: 6 },
  profileSwitcherCard: {
    backgroundColor: '#04160c',
    borderRadius: RADIUS.lg,
    padding: 10,
    borderWidth: 1.2,
    borderColor: 'rgba(0, 255, 135, 0.20)',
    ...premiumShadow('#00ff87', 'sm'),
  },
  switcherHeaderTitle: {
    fontSize: 12.5,
    fontFamily: FONT.extraBold,
    color: '#0f172a',
  },
  switcherHeaderSub: {
    fontSize: 10.5,
    fontFamily: FONT.medium,
    color: '#ea580c',
  },
  profilePillCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#f8fafc',
    borderRadius: RADIUS.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    minWidth: 170,
  },
  profilePillCardActive: {
    backgroundColor: '#ea580c',
  },
  profilePillName: {
    fontSize: 13,
    fontFamily: FONT.extraBold,
    color: '#0f172a',
  },
  profilePillFarmer: {
    fontSize: 10,
    fontFamily: FONT.medium,
    color: '#64748b',
    marginTop: 1,
  },
  profilePillBalanceBadge: {
    backgroundColor: '#ffedd5',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  profilePillBalanceText: {
    fontSize: 10.5,
    fontFamily: FONT.extraBold,
    color: '#ea580c',
  },
});
