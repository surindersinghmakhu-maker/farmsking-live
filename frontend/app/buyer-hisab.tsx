import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { apiClient } from '@/src/api/client';
import { FONT, RADIUS } from '@/constants/theme';
import { formatInr } from '@/src/utils/formatInr';
import { formatDateDDMMYYYY } from '@/src/utils/formatDate';
import PublicHeader from '@/components/PublicHeader';

/**
 * Public Read-Only Buyer Hisab / Statement screen.
 * Allows buyers who received a shared WhatsApp link to view their bills,
 * payments, and balance without logging in — and seamlessly sign in with OTP
 * later to link all past records to their FarmsKing King ID.
 */
export default function BuyerHisabScreen() {
  const params = useLocalSearchParams<{ f?: string; b?: string }>();
  const router = useRouter();

  const [farmerRef, setFarmerRef] = useState(String(params.f || ''));
  const [buyerMobile, setBuyerMobile] = useState(String(params.b || ''));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<any>(null);

  const fetchStatement = async (fVal?: string, bVal?: string) => {
    const f = (fVal ?? farmerRef).trim();
    const b = (bVal ?? buyerMobile).trim();
    if (!f || !b) {
      setError('Please enter both Farmer/Nursery Mobile (or King ID) and Buyer Mobile.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { data } = await apiClient.post('/parties/public/lookup-statement', {
        farmerMobileOrKingId: f,
        buyerMobile: b,
      });
      setResult(data);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Statement not found. Check mobile or King ID.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (params.f && params.b) {
      void fetchStatement(String(params.f), String(params.b));
    }
  }, [params.f, params.b]);

  const balance = Number(result?.balance ?? 0);
  const entries = Array.isArray(result?.entries) ? result.entries : [];

  return (
    <View style={styles.root}>
      <PublicHeader />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.card}>
          <Text style={styles.title}>Buyer Khata & Hisab Statement</Text>
          <Text style={styles.sub}>Read-only statement shared by Farm / Nursery</Text>

          <View style={styles.row}>
            <TextInput
              style={styles.input}
              placeholder="Farm / Nursery Mobile or King ID"
              placeholderTextColor="#94a3b8"
              value={farmerRef}
              onChangeText={setFarmerRef}
            />
            <TextInput
              style={styles.input}
              placeholder="Your Mobile (10 digits)"
              placeholderTextColor="#94a3b8"
              keyboardType="phone-pad"
              value={buyerMobile}
              onChangeText={setBuyerMobile}
            />
          </View>
          <TouchableOpacity style={styles.btn} onPress={() => void fetchStatement()}>
            <Ionicons name="search" size={16} color="#fff" />
            <Text style={styles.btnText}>View My Hisab</Text>
          </TouchableOpacity>
          {error ? <Text style={styles.err}>{error}</Text> : null}
        </View>

        {loading ? <ActivityIndicator size="large" color="#16a34a" style={{ marginTop: 20 }} /> : null}

        {result ? (
          <View style={styles.card}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.farmName}>{result.farmer?.farmName || result.farmer?.name || 'FarmsKing Farm'}</Text>
                <Text style={styles.sub}>
                  Buyer: {result.party?.name || buyerMobile} {result.farmer?.kingId ? `· King ID: ${result.farmer.kingId}` : ''}
                </Text>
              </View>
              <View style={[styles.balBox, { backgroundColor: balance > 0 ? '#fef2f2' : '#f0fdf4' }]}>
                <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: balance > 0 ? '#dc2626' : '#16a34a' }}>
                  {balance > 0 ? 'Balance Due' : 'Settled / Credit'}
                </Text>
                <Text style={{ fontSize: 16, fontFamily: FONT.extraBold, color: balance > 0 ? '#dc2626' : '#16a34a' }}>
                  {formatInr(Math.abs(balance))}
                </Text>
              </View>
            </View>

            <View style={{ marginTop: 12, gap: 8 }}>
              {entries.length === 0 ? (
                <Text style={styles.sub}>No transactions recorded yet.</Text>
              ) : (
                entries.map((e: any) => {
                  const isPayment = e.type === 'SALE_PAYMENT' || e.type === 'EXPENSE_PAYMENT';
                  return (
                    <View key={e.id} style={styles.entryRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.entryTitle}>{e.reason || e.type}</Text>
                        <Text style={styles.entryDate}>{formatDateDDMMYYYY(e.createdAt)}</Text>
                      </View>
                      <Text style={{ fontSize: 13.5, fontFamily: FONT.extraBold, color: isPayment ? '#16a34a' : '#dc2626' }}>
                        {isPayment ? '-' : '+'}{formatInr(Number(e.amount))}
                      </Text>
                    </View>
                  );
                })
              )}
            </View>

            <TouchableOpacity
              style={[styles.btn, { backgroundColor: '#0284c7', marginTop: 14 }]}
              onPress={() => router.push('/(auth)/login' as never)}
            >
              <Ionicons name="log-in-outline" size={16} color="#fff" />
              <Text style={styles.btnText}>Sign in with OTP to Link Account</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f8fafc' },
  scroll: { padding: 14, gap: 12, maxWidth: 760, width: '100%', alignSelf: 'center' },
  card: { backgroundColor: '#fff', borderRadius: RADIUS.lg, padding: 14, borderWidth: 1, borderColor: '#e2e8f0', gap: 8 },
  title: { fontSize: 16, fontFamily: FONT.extraBold, color: '#0f172a' },
  farmName: { fontSize: 15, fontFamily: FONT.extraBold, color: '#16a34a' },
  sub: { fontSize: 12, fontFamily: FONT.medium, color: '#64748b' },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  input: { flex: 1, minWidth: 140, borderWidth: 1, borderColor: '#cbd5e1', borderRadius: RADIUS.md, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13, color: '#0f172a' },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#16a34a', paddingVertical: 10, borderRadius: RADIUS.md },
  btnText: { color: '#fff', fontSize: 13, fontFamily: FONT.bold },
  err: { color: '#dc2626', fontSize: 12, fontFamily: FONT.bold },
  balBox: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: RADIUS.md, alignItems: 'flex-end' },
  entryRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  entryTitle: { fontSize: 12.5, fontFamily: FONT.bold, color: '#0f172a' },
  entryDate: { fontSize: 10.5, color: '#64748b', marginTop: 2 },
});
