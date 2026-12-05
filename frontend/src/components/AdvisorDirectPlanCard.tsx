import React, { useState } from 'react';
import { ActivityIndicator, Alert, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { advisorAssignPlanDirect, FarmerLookupResult, lookupFarmerForPlan } from '@/src/api/farmerPlans.api';
import { showAppToast } from '@/src/components/GlobalToastHost';

const PLAN_OPTIONS = [
  { plan: 'PRO', days: 30, label: 'PRO (30 Days)' },
  { plan: 'PRO', days: 90, label: 'PRO (90 Days)' },
  { plan: 'PREMIUM', days: 30, label: 'PREMIUM (30 Days)' },
  { plan: 'PREMIUM', days: 365, label: 'PREMIUM (365 Days)' },
];

export function AdvisorDirectPlanCard({ theme }: { theme: { primary: string } }) {
  const queryClient = useQueryClient();
  const [kingIdInput, setKingIdInput] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [farmer, setFarmer] = useState<FarmerLookupResult | null>(null);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [assigning, setAssigning] = useState(false);

  const handleLookup = async () => {
    if (!kingIdInput.trim()) {
      setLookupError('Please enter Farmer King ID or mobile number.');
      return;
    }
    setLookupLoading(true);
    setLookupError(null);
    setFarmer(null);
    try {
      const res = await lookupFarmerForPlan(kingIdInput.trim());
      setFarmer(res);
    } catch (err: any) {
      setLookupError(err?.response?.data?.message || 'Farmer not found.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleApplyPlan = async () => {
    if (!farmer) return;
    const chosen = PLAN_OPTIONS[selectedIdx];
    setAssigning(true);
    try {
      await advisorAssignPlanDirect({
        farmerIdOrKingId: farmer.kingId || farmer.id,
        plan: chosen.plan,
        daysGranted: chosen.days,
      });
      queryClient.invalidateQueries({ queryKey: ['wallet'] });
      queryClient.invalidateQueries({ queryKey: ['farmer-plans'] });
      const msg = `${chosen.label} activated for ${farmer.name}! FarmsKing share was deducted from your wallet and credited to FarmsKing.`;
      Platform.OS === 'web' ? showAppToast(msg, 'info') : Alert.alert('Plan Activated', msg);
      setFarmer(null);
      setKingIdInput('');
    } catch (err: any) {
      const errMsg = err?.response?.data?.message || 'Insufficient wallet balance or failed to assign plan. Please ask Admin to add funds to your wallet.';
      Platform.OS === 'web' ? showAppToast(errMsg, 'info') : Alert.alert('Cannot Assign Plan', errMsg);
    } finally {
      setAssigning(false);
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={[styles.iconBox, { backgroundColor: `${theme.primary}18` }]}>
          <Ionicons name="person-add" size={18} color={theme.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Assign Plan Directly to Farmer</Text>
          <Text style={styles.subtitle}>
            Enter Farmer King ID, verify details, and pay FarmsKing share from your wallet
          </Text>
        </View>
      </View>

      <View style={styles.searchRow}>
        <TextInput
          style={styles.input}
          value={kingIdInput}
          onChangeText={setKingIdInput}
          placeholder="Enter Farmer King ID or Mobile"
          placeholderTextColor="#94a3b8"
          autoCapitalize="characters"
        />
        <TouchableOpacity
          style={[styles.findBtn, { backgroundColor: theme.primary }]}
          onPress={handleLookup}
          disabled={lookupLoading}
        >
          {lookupLoading ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <Text style={styles.findBtnText}>Find Farmer</Text>
          )}
        </TouchableOpacity>
      </View>

      {lookupError ? <Text style={styles.errorText}>{lookupError}</Text> : null}

      {farmer && (
        <View style={styles.farmerBox}>
          <Text style={styles.farmerLabel}>VERIFIED FARMER DETAILS</Text>
          <Text style={styles.farmerName}>
            {farmer.name} {farmer.kingId ? `(${farmer.kingId})` : ''}
          </Text>
          <Text style={styles.farmerMeta}>Mobile: {farmer.mobile}</Text>
          <Text style={styles.farmerMeta}>Address: {farmer.address}</Text>

          <Text style={[styles.farmerLabel, { marginTop: 10 }]}>SELECT PLAN TO APPLY</Text>
          <View style={styles.planRow}>
            {PLAN_OPTIONS.map((opt, idx) => {
              const active = idx === selectedIdx;
              return (
                <TouchableOpacity
                  key={`${opt.plan}-${opt.days}`}
                  style={[styles.planChip, active && { backgroundColor: theme.primary, borderColor: theme.primary }]}
                  onPress={() => setSelectedIdx(idx)}
                >
                  <Text style={[styles.planChipText, active && { color: '#ffffff' }]}>{opt.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <TouchableOpacity
            style={[styles.applyBtn, { backgroundColor: '#15803d' }, assigning && { opacity: 0.6 }]}
            disabled={assigning}
            onPress={handleApplyPlan}
          >
            {assigning ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Text style={styles.applyBtnText}>Apply Plan & Activate</Text>
            )}
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 14,
    ...premiumShadow('#0f172a', 'sm'),
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  iconBox: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 14, fontFamily: FONT.extraBold, color: '#0f172a' },
  subtitle: { fontSize: 11, fontFamily: FONT.medium, color: '#64748b', marginTop: 1 },
  searchRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    fontFamily: FONT.semiBold,
    color: '#0f172a',
    backgroundColor: '#f8fafc',
  },
  findBtn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: RADIUS.md },
  findBtnText: { color: '#ffffff', fontSize: 12.5, fontFamily: FONT.bold },
  errorText: { fontSize: 12, fontFamily: FONT.bold, color: '#dc2626', marginTop: 6 },
  farmerBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: RADIUS.md,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  farmerLabel: { fontSize: 10, fontFamily: FONT.bold, color: '#15803d', letterSpacing: 0.6 },
  farmerName: { fontSize: 14, fontFamily: FONT.extraBold, color: '#0f172a', marginTop: 2 },
  farmerMeta: { fontSize: 12, fontFamily: FONT.medium, color: '#334155', marginTop: 2 },
  planRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  planChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
  },
  planChipText: { fontSize: 11.5, fontFamily: FONT.bold, color: '#334155' },
  applyBtn: {
    marginTop: 12,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  applyBtnText: { color: '#ffffff', fontSize: 13, fontFamily: FONT.bold },
});
