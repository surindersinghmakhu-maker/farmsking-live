import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  ScrollView,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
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
import { LabourFamilySwitcher } from '@/src/components/LabourFamilySwitcher';
import { useExecutiveTheme } from '@/src/store/theme-context';

export const LabourDashboardView: React.FC = () => {
  const theme = RoleThemes.LABOUR;
  const { colors: tConfig } = useExecutiveTheme();
  const { user } = useAuth();
  const { data, isLoading } = useLabourDashboard();

  // View modes: DOUBLE_ENTRY (T-Ledger Debit/Credit format) vs ITEMIZED (Tabbed lists)
  const [viewMode, setViewMode] = useState<'DOUBLE_ENTRY' | 'ITEMIZED'>('DOUBLE_ENTRY');
  const [activeTab, setActiveTab] = useState<'WORK' | 'PAYMENTS'>('WORK');
  const [visibleLedgerCount, setVisibleLedgerCount] = useState(10);

  const router = useRouter();

  const [selectedWorkerId, setSelectedWorkerId] = useState<string | null>(null);
  const [selectedFarmerId, setSelectedFarmerId] = useState<string | null>(null);

  const profiles = (data as any)?.profiles || [];
  const workersList = useMemo(() => profiles.map((p: any) => p.worker), [profiles]);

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
        particulars: `${w.workType} (${w.quantity} ${w.unit} @ ₹${w.rate})`,
        credit: Number(w.totalAmount),
        debit: 0,
        notes: w.notes,
      })),
      ...payments.map((p: any) => ({
        id: p.id,
        type: 'PAYMENT' as const,
        date: p.paymentDate,
        particulars: `Payment Received (${p.paymentMode || 'CASH'})`,
        credit: 0,
        debit: Number(p.amount),
        notes: p.notes,
      })),
    ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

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
      Linking.openURL(`tel:${farmer.mobile}`);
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
      {/* Header */}
      <RoleHeader
        currentRole="LABOUR"
        profileName={worker?.name || user?.name || 'Worker'}
        subtitle={worker?.relation ? `${worker.relation} · Worker` : 'Worker Account'}
        avatarUrl={worker?.photoUrl || undefined}
        secondaryAvatarUrl={farmer?.photoUrl || undefined}
        secondaryName={farmer?.name || 'Farmer'}
        onAvatarPress={() => router.push('/profile' as never)}
      />

      <View style={styles.content}>
        {/* Farmer & Family Member Profile Switchers Bar */}
        {workersList.length > 0 && (
          <LabourFamilySwitcher
            workers={workersList}
            selectedWorkerId={selectedWorkerId}
            onSelectWorker={(w) => setSelectedWorkerId(w.id)}
            selectedFarmerId={selectedFarmerId}
            onSelectFarmer={(fId) => setSelectedFarmerId(fId)}
            hideFarmerSwitcher={false}
            showActiveCard={false}
            showAddButton={false}
          />
        )}

        {/* 2. Top Balance Card - Ultra Compact & Vividly Highlighted */}
        {/* 2. Top Balance Card - Ultra Compact & Vividly Highlighted */}
        <View
          style={[
            {
              backgroundColor: '#04160c',
              borderRadius: RADIUS.lg,
              padding: 10,
              borderWidth: 1.2,
              borderColor: summary.pendingBalance > 0 ? 'rgba(234, 88, 12, 0.35)' : 'rgba(0, 255, 135, 0.35)',
            },
            premiumShadow(summary.pendingBalance > 0 ? '#ea580c' : '#00ff87', 'sm'),
          ]}
        >
          {/* Highlight Header Row */}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 13,
                  backgroundColor: summary.pendingBalance > 0 ? 'rgba(234, 88, 12, 0.15)' : 'rgba(0, 255, 135, 0.15)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons
                  name="wallet-outline"
                  size={14}
                  color={summary.pendingBalance > 0 ? '#ea580c' : '#00ff87'}
                />
              </View>
              <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: '#ffffff' }}>
                Total Balance Summary
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255, 255, 255, 0.08)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.pill, borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.15)' }}>
              <Ionicons name="eye-outline" size={12} color="#94a3b8" />
              <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#cbd5e1' }}>View Only</Text>
            </View>
          </View>

          {/* Multi-Farmer Labour King ID Card */}
          <View style={{ backgroundColor: '#072414', borderRadius: RADIUS.md, padding: 8, marginBottom: 8, borderWidth: 1, borderColor: 'rgba(0, 255, 135, 0.18)' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="git-network-outline" size={14} color="#ea580c" />
                <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#ffffff' }}>
                  Multi-Farmer Labour ID:
                </Text>
                <View style={{ backgroundColor: 'rgba(234, 88, 12, 0.15)', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 4, borderWidth: 1, borderColor: 'rgba(234, 88, 12, 0.35)' }}>
                  <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: '#fb923c' }}>
                    {user?.kingId || 'FK-LABOUR'}
                  </Text>
                </View>
              </View>
              <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#00ff87' }}>● Active</Text>
            </View>
            <Text style={{ fontSize: 10, fontFamily: FONT.medium, color: '#64748b', marginTop: 3 }}>
              If another farmer employs you, they can record entries using this King ID or your mobile number.
            </Text>
          </View>

          {/* 3-Column Vivid Metrics Row: Total Earned, Received Payment, Pending Balance */}
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {/* 1. Total Earned */}
            <View
              style={{
                flex: 1,
                backgroundColor: '#fff7ed',
                borderWidth: 1.5,
                borderColor: '#ffedd5',
                paddingHorizontal: 6,
                paddingVertical: 6,
                borderRadius: RADIUS.md,
                alignItems: 'center',
              }}
            >
              <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: '#9a3412', marginBottom: 2 }}>
                Total Earned
              </Text>
              <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: '#c2410c' }}>
                {formatInr(summary.totalEarned)}
              </Text>
            </View>

            {/* 2. Received Payment */}
            <View
              style={{
                flex: 1,
                backgroundColor: '#f0fdf4',
                borderWidth: 1.5,
                borderColor: '#bbf7d0',
                paddingHorizontal: 6,
                paddingVertical: 6,
                borderRadius: RADIUS.md,
                alignItems: 'center',
              }}
            >
              <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: '#166534', marginBottom: 2 }}>
                Received Payment
              </Text>
              <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: '#15803d' }}>
                {formatInr(summary.totalPaid)}
              </Text>
            </View>

            {/* 3. Pending Balance */}
            <View
              style={{
                flex: 1,
                backgroundColor: summary.pendingBalance > 0 ? '#fef2f2' : '#f0fdf4',
                borderWidth: 1.5,
                borderColor: summary.pendingBalance > 0 ? '#fecaca' : '#bbf7d0',
                paddingHorizontal: 6,
                paddingVertical: 6,
                borderRadius: RADIUS.md,
                alignItems: 'center',
              }}
            >
              <Text
                style={{
                  fontSize: 9.5,
                  fontFamily: FONT.bold,
                  color: summary.pendingBalance > 0 ? '#991b1b' : '#166534',
                  marginBottom: 2,
                }}
              >
                Pending Bal
              </Text>
              <Text
                style={{
                  fontSize: 13,
                  fontFamily: FONT.extraBold,
                  color: summary.pendingBalance > 0 ? '#dc2626' : '#16a34a',
                }}
              >
                {formatInr(summary.pendingBalance)}
              </Text>
            </View>
          </View>
        </View>

        {/* 3. View Mode Toggle: Double Entry vs Itemized */}
        <View style={styles.viewModeToggleRow}>
          <TouchableOpacity
            style={[styles.viewModeBtn, viewMode === 'DOUBLE_ENTRY' && styles.viewModeBtnActive]}
            activeOpacity={0.8}
            onPress={() => setViewMode('DOUBLE_ENTRY')}
          >
            <Ionicons
              name="book-outline"
              size={15}
              color={viewMode === 'DOUBLE_ENTRY' ? '#ffffff' : '#64748b'}
            />
            <Text style={[styles.viewModeText, viewMode === 'DOUBLE_ENTRY' && styles.viewModeTextActive]}>
              Double Entry Ledger
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.viewModeBtn, viewMode === 'ITEMIZED' && styles.viewModeBtnActive]}
            activeOpacity={0.8}
            onPress={() => setViewMode('ITEMIZED')}
          >
            <Ionicons
              name="list-outline"
              size={15}
              color={viewMode === 'ITEMIZED' ? '#ffffff' : '#64748b'}
            />
            <Text style={[styles.viewModeText, viewMode === 'ITEMIZED' && styles.viewModeTextActive]}>
              Itemized List
            </Text>
          </TouchableOpacity>
        </View>

        {/* 4. Display Selected View Mode */}
        {isLoading ? (
          <ActivityIndicator color={theme.primary} style={{ marginTop: 24 }} size="large" />
        ) : viewMode === 'DOUBLE_ENTRY' ? (
          /* DOUBLE ENTRY VIEW (T-LEDGER FORMAT) */
          <View style={styles.doubleEntryContainer}>
            <View style={styles.doubleEntryHeader}>
              <Text style={{ width: 56, fontSize: 11, fontFamily: FONT.bold, color: '#475569' }}>Date</Text>
              <Text style={{ flex: 1, fontSize: 11, fontFamily: FONT.bold, color: '#475569' }}>Particulars</Text>
              <Text style={{ width: 58, fontSize: 11, fontFamily: FONT.bold, color: '#c2410c', textAlign: 'right' }}>Credit (+)</Text>
              <Text style={{ width: 58, fontSize: 11, fontFamily: FONT.bold, color: '#166534', textAlign: 'right' }}>Debit (-)</Text>
              <Text style={{ width: 64, fontSize: 11, fontFamily: FONT.bold, color: '#0f172a', textAlign: 'right' }}>Balance</Text>
            </View>

            {doubleEntryLedger.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="book-outline" size={36} color="#cbd5e1" />
                <Text style={styles.emptyText}>No ledger entries found.</Text>
              </View>
            ) : (
              <>
                {doubleEntryLedger.slice(0, visibleLedgerCount).map((row) => (
                  <View key={row.id} style={styles.doubleEntryRow}>
                    {/* Left Column: Date */}
                    <Text style={{ width: 56, fontSize: 11, fontFamily: FONT.bold, color: '#64748b' }}>
                      {new Date(row.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                    </Text>

                    {/* Middle Column: Particulars */}
                    <View style={{ flex: 1, paddingRight: 4 }}>
                      <Text style={styles.rowParticulars}>{row.particulars}</Text>
                      {row.notes ? <Text style={styles.rowDate}>📝 {row.notes}</Text> : null}
                    </View>

                    {/* Right Columns: Credit (+), Debit (-), Balance */}
                    <Text style={[styles.rowCredit, { width: 58 }]}>
                      {row.credit > 0 ? `+${formatInr(row.credit)}` : '—'}
                    </Text>
                    <Text style={[styles.rowDebit, { width: 58 }]}>
                      {row.debit > 0 ? `-${formatInr(row.debit)}` : '—'}
                    </Text>
                    <Text style={[styles.rowBalance, { width: 64, color: row.runningBalance > 0 ? '#dc2626' : '#16a34a' }]}>
                      ₹{row.runningBalance.toLocaleString('en-IN')}
                    </Text>
                  </View>
                ))}

                {doubleEntryLedger.length > visibleLedgerCount ? (
                  <TouchableOpacity
                    style={{
                      paddingVertical: 9,
                      backgroundColor: '#fff7ed',
                      borderRadius: RADIUS.md,
                      alignItems: 'center',
                      borderWidth: 1,
                      borderColor: '#ffedd5',
                      marginTop: 4,
                    }}
                    onPress={() => setVisibleLedgerCount((prev) => prev + 10)}
                  >
                    <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#c2410c' }}>
                      🔽 Load More ({doubleEntryLedger.length - visibleLedgerCount} remaining)
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </>
            )}
          </View>
        ) : (
          /* ITEMIZED TAB VIEW */
          <View style={{ gap: 12 }}>
            <View style={styles.tabContainer}>
              <TouchableOpacity
                style={[styles.tabBtn, activeTab === 'WORK' && styles.tabBtnActive]}
                activeOpacity={0.8}
                onPress={() => setActiveTab('WORK')}
              >
                <Ionicons name="construct-outline" size={15} color={activeTab === 'WORK' ? '#fff' : '#64748b'} />
                <Text style={[styles.tabBtnText, activeTab === 'WORK' && styles.tabBtnTextActive]}>
                  Work Records ({workEntries.length})
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.tabBtn, activeTab === 'PAYMENTS' && styles.tabBtnActive]}
                activeOpacity={0.8}
                onPress={() => setActiveTab('PAYMENTS')}
              >
                <Ionicons name="cash-outline" size={15} color={activeTab === 'PAYMENTS' ? '#fff' : '#64748b'} />
                <Text style={[styles.tabBtnText, activeTab === 'PAYMENTS' && styles.tabBtnTextActive]}>
                  Payment History ({payments.length})
                </Text>
              </TouchableOpacity>
            </View>

            {activeTab === 'WORK' ? (
              workEntries.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Ionicons name="document-text-outline" size={40} color="#cbd5e1" />
                  <Text style={styles.emptyText}>No work records found.</Text>
                </View>
              ) : (
                <View style={{ gap: 10 }}>
                  {workEntries.map((w: any) => (
                    <View key={w.id} style={[styles.itemCard, premiumShadow('#0f172a', 'sm')]}>
                      <View style={styles.itemHeader}>
                        <View style={styles.itemTypeBadge}>
                          <Ionicons name="hammer-outline" size={14} color="#ea580c" />
                          <Text style={styles.itemTypeText}>{w.workType}</Text>
                        </View>
                        <Text style={styles.itemDate}>
                          {new Date(w.workDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </Text>
                      </View>
                      <View style={styles.itemBody}>
                        <Text style={styles.itemQtyRate}>
                          {w.quantity} {w.unit} @ ₹{w.rate}/{w.unit}
                        </Text>
                        <Text style={styles.itemAmount}>+{formatInr(w.totalAmount)}</Text>
                      </View>
                      {w.notes ? <Text style={styles.itemNotes}>📝 {w.notes}</Text> : null}
                    </View>
                  ))}
                </View>
              )
            ) : payments.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="wallet-outline" size={40} color="#cbd5e1" />
                <Text style={styles.emptyText}>No payment records found.</Text>
              </View>
            ) : (
              <View style={{ gap: 10 }}>
                {payments.map((p: any) => (
                  <View key={p.id} style={[styles.itemCard, premiumShadow('#0f172a', 'sm')]}>
                    <View style={styles.itemHeader}>
                      <View style={[styles.itemTypeBadge, { backgroundColor: '#dcfce7' }]}>
                        <Ionicons name="checkmark-circle-outline" size={14} color="#166534" />
                        <Text style={[styles.itemTypeText, { color: '#166534' }]}>{p.paymentMode || 'CASH'}</Text>
                      </View>
                      <Text style={styles.itemDate}>
                        {new Date(p.paymentDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                      </Text>
                    </View>
                    <View style={styles.itemBody}>
                      <Text style={{ fontSize: 13, color: '#64748b', fontFamily: FONT.medium }}>Payment Received</Text>
                      <Text style={[styles.itemAmount, { color: '#166534' }]}>-{formatInr(p.amount)}</Text>
                    </View>
                    {p.notes ? <Text style={styles.itemNotes}>📝 {p.notes}</Text> : null}
                  </View>
                ))}
              </View>
            )}
          </View>
        )}
      </View>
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
    paddingVertical: 7,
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
