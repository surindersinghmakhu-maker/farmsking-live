import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Linking,
  Alert,
  Modal,
  TextInput,
  Platform,
 RefreshControl } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack, useRouter } from 'expo-router';
import * as Haptics from '@/src/utils/haptics';
import { useAuth } from '@/src/store/auth-context';
import { useRole } from '@/src/store/role-context';
import { SafeAreaView } from 'react-native-safe-area-context';
import { showToastError, showToastSuccess } from '@/src/components/GlobalToastHost';
import { FONT, RADIUS, premiumShadow } from '@/constants/theme';
import { apiClient } from '@/src/api/client';
import { DeleteAccountModal } from '@/src/components/DeleteAccountModal';
import { usePullToRefresh } from '@/src/hooks/usePullToRefresh';

interface PolicyModule {
  id: string;
  titleEn: string;
  purposeEn: string;
  dataCollected: string[];
  isMandatory: boolean;
}

const FALLBACK_MODULES: PolicyModule[] = [
  {
    id: 'user_account_identity',
    titleEn: 'User Account & Identity Data',
    purposeEn: 'To create your unique FarmsKing ID (King ID), authenticate your account, process orders, and send agricultural advisory notifications.',
    dataCollected: ['Full Name', 'Mobile Number', 'Email Address', 'Village/District/State', 'Pincode', 'Role Type (Farmer, Gardener, Advisor, Partner, Customer)'],
    isMandatory: true,
  },
  {
    id: 'gps_location_satellite',
    titleEn: 'Location & Satellite Monitoring Services',
    purposeEn: 'Used for precise field boundary mapping, satellite crop health index monitoring, weather forecasts, and real-time delivery tracking.',
    dataCollected: ['Fine GPS Location', 'Coarse Location', 'Farm Geo-Polygon Coordinates'],
    isMandatory: false,
  },
  {
    id: 'voice_ai_microphone',
    titleEn: 'Microphone & Voice AI Assistant',
    purposeEn: 'Used exclusively when you tap the mic button to speak your query to our Agri Voice AI Assistant for crop advice.',
    dataCollected: ['Audio Speech Streams (Processed in real-time, never stored permanently)'],
    isMandatory: false,
  },
  {
    id: 'camera_photo_media',
    titleEn: 'Camera & Gallery Access',
    purposeEn: 'Allows uploading profile pictures, scanning QR codes, and submitting crop disease photos for instant AI/Advisor diagnosis.',
    dataCollected: ['Selected Crop Photos', 'Profile Avatar Images', 'Receipt Scans'],
    isMandatory: false,
  },
  {
    id: 'mandi_expense_calculator',
    titleEn: 'Farm Expense & Mandi Accounting Tool',
    purposeEn: 'Used as an accounting ledger for farmers to record crop yields, labor costs, and commission agent interest calculations. This is strictly a record-keeping tool and DOES NOT act as a loan/lending service.',
    dataCollected: ['Farmer Expense Entries', 'Crop Yield Quantities', 'Sale Bills Records'],
    isMandatory: false,
  },
  {
    id: 'coupon_rewards_royalty',
    titleEn: 'Advisor & Partner Reward Program',
    purposeEn: 'Calculates cashback, referral commissions, and coupon redemptions for authorized Agri Advisors and Agents.',
    dataCollected: ['Coupon Redemption History', 'Royalty Earnings Balance', 'UPI ID for Payouts'],
    isMandatory: false,
  },
  {
    id: 'push_notifications',
    titleEn: 'System & Push Notifications',
    purposeEn: 'Delivers real-time crop spray reminders, doctor prescriptions, order updates, and mandi price alerts to your device even when the app is closed.',
    dataCollected: ['Device Push Notification Token (Expo/FCM)', 'Notification Preference Toggle'],
    isMandatory: false,
  },
  {
    id: 'garden_plant_care',
    titleEn: 'Gardener Spaces, Plant Photos & AI Plant Doctor',
    purposeEn: 'Stores your home garden setups, plant care schedules, weekly plant health photos, and AI Plant Doctor leaf diagnoses to provide personalized horticultural care and advisor support.',
    dataCollected: ['Garden & Plant Profiles', 'Plant Health Photos', 'AI Leaf Scan Results', 'Gardener Subscription Status'],
    isMandatory: false,
  },
  {
    id: 'data_deletion_rights',
    titleEn: 'User Control & Complete Account Deletion',
    purposeEn: 'In compliance with Google Play Store rules, users have the full right to delete their FarmsKing account and purge all personal data at any time via in-app Profile Settings or the Web Deletion Portal.',
    dataCollected: ['Deletion Requests', 'Purge Timestamps'],
    isMandatory: true,
  },
];

export default function PrivacyPolicyScreen() {
  const { refreshing, onRefresh } = usePullToRefresh();
  const router = useRouter();
  const { user, logout } = useAuth();
  const { role } = useRole();
  const activeRole = role || user?.role || null;

  const [loading, setLoading] = useState(false);
  const [modules, setModules] = useState<PolicyModule[]>(FALLBACK_MODULES);
  const [lastUpdated, setLastUpdated] = useState<string>('December 2026');

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  const tap = () => {
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  useEffect(() => {
    const fetchPolicyData = async () => {
      setLoading(true);
      try {
        const res = await apiClient.get('/api/privacy-policy');
        if (res.data?.success && Array.isArray(res.data.modules)) {
          setModules(res.data.modules);
          if (res.data.lastUpdated) {
            setLastUpdated(new Date(res.data.lastUpdated).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }));
          }
        }
      } catch (e) {
        // Fallback to static modules if backend offline
      } finally {
        setLoading(false);
      }
    };
    fetchPolicyData();
  }, []);

  const handleDeleteAccount = async () => {
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
      Alert.alert('Invalid Confirmation', 'Please type DELETE in capital letters to confirm account deletion.');
      return;
    }
    setIsDeleting(true);
    try {
      await apiClient.delete('/users/me');
      setIsDeleteModalOpen(false);
      if (Platform.OS === 'web') {
        showToastSuccess('Your FarmsKing account and personal data have been unlinked and deleted. Thank you.');
        logout();
      } else {
        Alert.alert(
          'Account Deleted',
          'Your FarmsKing account and personal data have been unlinked and deleted. Thank you.',
          [
            {
              text: 'OK',
              onPress: () => logout(),
            },
          ]
        );
      }
    } catch (err: any) {
      const errMsg = err?.response?.data?.message || 'Could not delete account. Please try again.';
      if (Platform.OS === 'web') {
        showToastError(errMsg);
      } else {
        Alert.alert('Error', errMsg);
      }
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Header */}
      <LinearGradient colors={['#064E3B', '#047857']} style={styles.headerBar}>
        <TouchableOpacity style={styles.backBtn} activeOpacity={0.75} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color="#ffffff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          Privacy &amp; Data Protection
        </Text>
      </LinearGradient>

      <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Play Store Compliance Header Card */}
        <View style={[styles.card, premiumShadow('#0f172a', 'sm')]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 }}>
            <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: '#ecfdf5', alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="shield-checkmark" size={22} color="#10b981" />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontSize: 16, fontFamily: FONT.extraBold, color: '#0f172a' }}>
                👑 FarmsKing Data Privacy Policy
              </Text>
              <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#15803d' }}>
                Google Play Store Compliant • Last Sync: {lastUpdated}
              </Text>
            </View>
          </View>

          <Text style={{ fontSize: 12.5, fontFamily: FONT.medium, color: '#475569', lineHeight: 18, marginTop: 4 }}>
            FARMSKING TECHNOLOGIES PRIVATE LIMITED (CIN: U62013PB2026PTC070389) is committed to safeguarding the personal identity, GPS location, camera/media, microphone audio, and agricultural ledger data of all FarmsKing users.
          </Text>

          <View style={{ marginTop: 10, padding: 10, borderRadius: RADIUS.md, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', gap: 3 }}>
            <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#0f172a' }}>
              FARMSKING TECHNOLOGIES PRIVATE LIMITED
            </Text>
            <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#475569' }}>
              CIN: U62013PB2026PTC070389 · PAN: AAHCF3566C · TAN: AMRF11527F
            </Text>
            <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#475569' }}>
              Regd. Office: C/o BALDEV SINGH, VILLAGE BOOH, Kapurthala, Kapurthala, Kapurthala - 144601, Punjab
            </Text>
            <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#0284c7' }}>
              Contact &amp; Privacy Desk: farmskingindia@gmail.com · https://farmsking.in
            </Text>
          </View>

          <View style={styles.autoSyncBadge}>
            <Ionicons name="sync-circle" size={18} color="#059669" />
            <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#065f46', flex: 1 }}>
              🔄 Auto-Dynamic System: Synchronized live with active platform modules to ensure continuous Google Play Store compliance.
            </Text>
          </View>

          {!!user && activeRole && (
            <View style={{ marginTop: 10, padding: 10, borderRadius: RADIUS.md, backgroundColor: '#ecfdf5', borderWidth: 1, borderColor: '#a7f3d0' }}>
              <Text style={{ fontSize: 11.5, fontFamily: FONT.extraBold, color: '#065f46' }}>
                Role-Scoped Privacy Notice ({activeRole.replace('_', ' ')})
              </Text>
              <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#047857', marginTop: 2, lineHeight: 16 }}>
                {activeRole === 'GARDENER'
                  ? 'Your plant photos, AI Plant Doctor scans, and garden logs are private to you and only shared with your actively assigned Garden Consultant (with your mobile number masked), or publicly when you explicitly share a plant gallery link.'
                  : activeRole === 'GARDEN_ADVISOR'
                    ? 'You only receive botanical profiles and masked gardener identifiers for active assignments; client contact details remain protected.'
                    : activeRole === 'FARMER'
                      ? 'Your Farmer UPI ID is used solely for Sale Bill QR generation, your saved delivery addresses are shared across your King ID account, and weather alerts use your current GPS location.'
                      : activeRole === 'LABOUR'
                        ? 'Your Worker account only accesses work & wage entries linked to your mobile number or King ID by your employer farmer(s).'
                        : 'Only data required for your active FarmsKing role is processed under strict access controls.'}
              </Text>
            </View>
          )}
        </View>

        {loading ? (
          <ActivityIndicator color="#10b981" size="large" style={{ marginVertical: 20 }} />
        ) : (
          modules.map((m, idx) => (
            <View key={m.id || idx} style={[styles.card, styles.moduleCard]}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
                <View style={styles.numCircle}>
                  <Text style={{ color: '#FFF', fontSize: 12, fontFamily: FONT.extraBold }}>{idx + 1}</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ fontSize: 14.5, fontFamily: FONT.extraBold, color: '#0f172a' }}>
                    {m.titleEn}
                  </Text>
                  <View style={[styles.reqBadge, { backgroundColor: m.isMandatory ? '#fef2f2' : '#f0fdf4', borderColor: m.isMandatory ? '#fca5a5' : '#bbf7d0' }]}>
                    <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: m.isMandatory ? '#991b1b' : '#166534' }}>
                      {m.isMandatory ? 'Core Requirement' : 'Optional Feature'}
                    </Text>
                  </View>
                </View>
              </View>

              <Text style={{ fontSize: 12.5, fontFamily: FONT.medium, color: '#334155', marginTop: 8, lineHeight: 18 }}>
                <Text style={{ fontFamily: FONT.bold, color: '#0f172a' }}>
                  Purpose: {' '}
                </Text>
                {m.purposeEn}
              </Text>

              <View style={styles.dataBox}>
                <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#0369a1', marginBottom: 4 }}>
                  📌 Data Items Collected:
                </Text>
                {m.dataCollected.map((item, i) => (
                  <Text key={i} style={{ fontSize: 11.5, fontFamily: FONT.medium, color: '#1e293b' }}>
                    • {item}
                  </Text>
                ))}
              </View>
            </View>
          ))
        )}

        {/* Play Store Account Deletion Requirement Card */}
        <View style={[styles.card, { backgroundColor: '#fef2f2', borderColor: '#fca5a5' }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <Ionicons name="trash-bin-outline" size={20} color="#dc2626" />
            <Text style={{ fontSize: 14.5, fontFamily: FONT.extraBold, color: '#991b1b' }}>
              🗑️ Account Deletion Right
            </Text>
          </View>
          <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: '#7f1d1d', lineHeight: 17 }}>
            As per Google Play policies, you can request full account deletion and data purge at any time.
          </Text>

          <TouchableOpacity
            style={styles.deleteBtn}
            activeOpacity={0.8}
            onPress={() => {
              tap();
              if (!user) {
                router.push('/account-deletion' as any);
                return;
              }
              setIsDeleteModalOpen(true);
            }}
          >
            <Ionicons name="trash-outline" size={16} color="#ffffff" />
            <Text style={{ color: '#FFF', fontSize: 13, fontFamily: FONT.bold }}>
              Delete Account Now
            </Text>
          </TouchableOpacity>

          <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#7f1d1d', marginTop: 8, textAlign: 'center' }}>
            Web Deletion Portal: https://farmsking.in/account-deletion
          </Text>
        </View>

        {/* Public Web Policy Link */}
        <TouchableOpacity
          style={styles.webLinkBtn}
          onPress={() => Linking.openURL('https://farmsking.in/privacy-policy')}
        >
          <Ionicons name="globe-outline" size={16} color="#0284c7" />
          <Text style={{ color: '#0284c7', fontSize: 12.5, fontFamily: FONT.bold }}>
            View Web Privacy Policy Page
          </Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Delete Account Modal */}
      <DeleteAccountModal
        visible={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        portal={user?.role && ['SELLER', 'ADVISOR', 'AGENT', 'NURSERY_OWNER', 'TECHNICAL_TRAINER'].includes(user.role) ? 'PARTNER' : 'USER'}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  headerBar: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 16, fontFamily: FONT.extraBold, color: '#ffffff', flex: 1, minWidth: 0 },
  langToggle: { backgroundColor: 'rgba(255,255,255,0.25)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.pill },
  langText: { color: '#FFF', fontSize: 11.5, fontFamily: FONT.bold },
  scrollContent: { padding: 16, paddingBottom: 90, gap: 12, maxWidth: 820, alignSelf: 'center', width: '100%' },
  card: { backgroundColor: '#ffffff', borderRadius: RADIUS.lg, padding: 14, borderWidth: 1, borderColor: '#e2e8f0' },
  autoSyncBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#ecfdf5', padding: 8, borderRadius: RADIUS.md, marginTop: 10, borderWidth: 1, borderColor: '#a7f3d0' },
  moduleCard: { gap: 4 },
  numCircle: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#059669', alignItems: 'center', justifyContent: 'center' },
  reqBadge: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: RADIUS.sm, borderWidth: 1, marginTop: 4 },
  dataBox: { backgroundColor: '#f0f9ff', padding: 10, borderRadius: RADIUS.md, marginTop: 8, borderWidth: 1, borderColor: '#bae6fd' },
  deleteBtn: { backgroundColor: '#dc2626', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: RADIUS.md, marginTop: 10 },
  webLinkBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#f0f9ff', paddingVertical: 12, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: '#bae6fd', marginBottom: 20 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalContent: { backgroundColor: '#FFF', borderRadius: RADIUS.xl, padding: 20, width: '100%', maxWidth: 400 },
  confirmInput: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, fontFamily: FONT.bold, letterSpacing: 2, textAlign: 'center', color: '#0f172a' },
});
