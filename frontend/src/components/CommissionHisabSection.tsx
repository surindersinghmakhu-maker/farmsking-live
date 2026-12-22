import React, { useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FONT, RADIUS } from '@/constants/theme';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { useLanguage } from '@/src/store/language-context';
import { useCreateNurseryBooking, useMyNurseryCommissions } from '@/src/hooks/useNursery';
import { lookupKingIdUser } from '@/src/api/nursery.api';
import { formatInr } from '@/src/utils/formatInr';
import { formatDateDDMMYYYY } from '@/src/utils/formatDate';
import { showAppToast } from '@/src/components/GlobalToastHost';

/**
 * Displays reference-wise Nursery & Farm Commissions + Enquiries/Orders referred
 * by the logged-in user (Farmer, Crop Doctor, Agent, or Nursery Owner),
 * and lets them refer a new customer Enquiry or Order directly to a Nursery Owner.
 */
export function CommissionHisabSection() {
  const { colors, isDark } = useExecutiveTheme();
  const { t } = useLanguage();
  const { data, isLoading } = useMyNurseryCommissions(true);
  const createBooking = useCreateNurseryBooking();

  const [showReferModal, setShowReferModal] = useState(false);
  const [referType, setReferType] = useState<'ENQUIRY' | 'CONFIRMED'>('ENQUIRY');
  const [form, setForm] = useState({
    nurseryKingIdOrMobile: '',
    nurseryFoundName: '',
    buyerName: '',
    buyerMobile: '',
    buyerVillage: '',
    plantName: '',
    qty: '',
    ratePerPlant: '',
    advancePaid: '0',
    commissionRate: '10',
    notes: '',
  });

  const entries = data?.entries ?? [];
  const totalCommission = data?.totalCommission ?? 0;
  const pendingCommission = data?.pendingCommission ?? 0;

  const handleLookupNursery = async () => {
    const q = form.nurseryKingIdOrMobile.trim();
    if (!q) return;
    try {
      const found = await lookupKingIdUser(q);
      if (found) {
        setForm((f) => ({ ...f, nurseryFoundName: found.name || q }));
        showAppToast(`Nursery found: ${found.name}`, 'success');
      } else {
        showAppToast('No user found with this King ID / Mobile.', 'error');
      }
    } catch {
      showAppToast('Lookup failed.', 'error');
    }
  };

  const handleSubmitRefer = async () => {
    if (!form.nurseryKingIdOrMobile.trim() || !form.buyerName.trim() || !form.plantName.trim()) {
      showAppToast('Enter Nursery ID/Mobile, Customer Name & Plant Name.', 'error');
      return;
    }
    try {
      await createBooking.mutateAsync({
        nurseryKingIdOrMobile: form.nurseryKingIdOrMobile.trim(),
        status: referType,
        isOnBehalf: true,
        buyerName: form.buyerName.trim(),
        buyerMobile: form.buyerMobile.trim() || undefined,
        buyerVillage: form.buyerVillage.trim() || undefined,
        plantName: form.plantName.trim(),
        qty: Number(form.qty || 1),
        ratePerPlant: Number(form.ratePerPlant || 0),
        advancePaid: referType === 'CONFIRMED' ? Number(form.advancePaid || 0) : 0,
        commissionType: 'PERCENT',
        commissionRate: Number(form.commissionRate || 0),
        notes: form.notes.trim() || undefined,
      });
      showAppToast(referType === 'ENQUIRY' ? 'Enquiry sent to Nursery!' : 'Order placed with Nursery!', 'success');
      setShowReferModal(false);
      setForm((f) => ({ ...f, buyerName: '', buyerMobile: '', buyerVillage: '', plantName: '', qty: '', ratePerPlant: '', advancePaid: '0', notes: '' }));
    } catch (err: any) {
      showAppToast(err?.response?.data?.message || 'Could not submit referral.', 'error');
    }
  };

  return (
    <View
      style={{
        backgroundColor: colors.cardBg,
        borderColor: colors.cardBorder,
        borderWidth: 1,
        borderRadius: RADIUS.lg,
        padding: 12,
        gap: 8,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
          <Ionicons name="ribbon-outline" size={18} color="#7c3aed" />
          <Text style={{ fontSize: 13.5, fontFamily: FONT.extraBold, color: colors.text }} numberOfLines={1}>
            {t('commTitle', 'My Commission & Linked Hisab')}
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => setShowReferModal(true)}
          style={{ backgroundColor: '#7c3aed', paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.pill }}
        >
          <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#fff' }}>
            + {t('commReferBtn', 'Refer Enquiry / Order')}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View
          style={{
            flex: 1,
            backgroundColor: isDark ? 'rgba(124,58,237,0.14)' : '#f5f3ff',
            borderColor: isDark ? 'rgba(124,58,237,0.35)' : '#ddd6fe',
            borderWidth: 1,
            borderRadius: RADIUS.sm,
            padding: 8,
          }}
        >
          <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#7c3aed' }}>
            {t('commTotalEarned', 'Total Commission')}
          </Text>
          <Text style={{ fontSize: 14, fontFamily: FONT.extraBold, color: '#7c3aed', marginTop: 2 }}>
            {formatInr(totalCommission)}
          </Text>
        </View>
        <View
          style={{
            flex: 1,
            backgroundColor: isDark ? 'rgba(245,158,11,0.14)' : '#fffbeb',
            borderColor: isDark ? 'rgba(245,158,11,0.35)' : '#fde68a',
            borderWidth: 1,
            borderRadius: RADIUS.sm,
            padding: 8,
          }}
        >
          <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#d97706' }}>
            {t('commPending', 'Pending')}
          </Text>
          <Text style={{ fontSize: 14, fontFamily: FONT.extraBold, color: '#d97706', marginTop: 2 }}>
            {formatInr(pendingCommission)}
          </Text>
        </View>
      </View>

      {isLoading ? (
        <ActivityIndicator color="#7c3aed" style={{ marginVertical: 12 }} />
      ) : entries.length === 0 ? (
        <Text style={{ fontSize: 11.5, color: colors.textMuted, textAlign: 'center', paddingVertical: 10 }}>
          {t('commNoEntries', 'No commission entries yet.')}
        </Text>
      ) : (
        <View style={{ gap: 6 }}>
          {entries.map((item: any) => (
            <View
              key={item.id}
              style={{
                borderWidth: 1,
                borderColor: colors.cardBorder,
                borderRadius: RADIUS.sm,
                padding: 9,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: colors.text }} numberOfLines={1}>
                  {item.reference} · {item.itemName}
                </Text>
                <Text style={{ fontSize: 10.5, color: colors.textMuted, marginTop: 1 }} numberOfLines={1}>
                  {item.nurseryName} → {item.buyerName} {item.buyerMobile ? `(${item.buyerMobile})` : ''}
                </Text>
                <Text style={{ fontSize: 10, color: colors.textMuted, marginTop: 1 }}>
                  {formatDateDDMMYYYY(item.date)}{item.commissionRate > 0 ? ` · ${item.commissionRate}%` : ''}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: item.commissionAmount > 0 ? '#16a34a' : colors.textMuted }}>
                  {item.commissionAmount > 0 ? `+${formatInr(item.commissionAmount)}` : '—'}
                </Text>
                <Text
                  style={{
                    fontSize: 9.5,
                    fontFamily: FONT.bold,
                    color: item.status === 'ENQUIRY' ? '#0284c7' : item.status === 'PENDING' ? '#d97706' : '#16a34a',
                    marginTop: 2,
                  }}
                >
                  {item.status === 'ADDED_TO_KHATA' ? 'IN KHATA' : item.status}
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}

      <Modal visible={showReferModal} transparent animationType="slide" onRequestClose={() => setShowReferModal(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 16 }}>
          <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
            <View style={{ backgroundColor: colors.cardBg, borderRadius: RADIUS.lg, padding: 16, gap: 8, maxWidth: 440, width: '100%', alignSelf: 'center' }}>
              <Text style={{ fontSize: 15, fontFamily: FONT.extraBold, color: colors.text }}>
                {t('commReferBtn', 'Refer Enquiry / Order')}
              </Text>

              <View style={{ flexDirection: 'row', gap: 6 }}>
                <TouchableOpacity
                  onPress={() => setReferType('ENQUIRY')}
                  style={{ flex: 1, paddingVertical: 8, borderRadius: RADIUS.sm, alignItems: 'center', backgroundColor: referType === 'ENQUIRY' ? '#0284c7' : (isDark ? '#1e293b' : '#e2e8f0') }}
                >
                  <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: referType === 'ENQUIRY' ? '#fff' : colors.text }}>
                    {t('commEnquiry', 'Enquiry Only')}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setReferType('CONFIRMED')}
                  style={{ flex: 1, paddingVertical: 8, borderRadius: RADIUS.sm, alignItems: 'center', backgroundColor: referType === 'CONFIRMED' ? '#16a34a' : (isDark ? '#1e293b' : '#e2e8f0') }}
                >
                  <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: referType === 'CONFIRMED' ? '#fff' : colors.text }}>
                    {t('commOrder', 'Book Order')}
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={{ flexDirection: 'row', gap: 6 }}>
                <TextInput
                  style={{ flex: 1, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: RADIUS.sm, paddingHorizontal: 10, paddingVertical: 7, fontSize: 12.5, color: colors.text }}
                  placeholder="Nursery King ID or Mobile *"
                  placeholderTextColor={colors.textMuted}
                  value={form.nurseryKingIdOrMobile}
                  onChangeText={(v) => setForm((f) => ({ ...f, nurseryKingIdOrMobile: v }))}
                />
                <TouchableOpacity
                  onPress={handleLookupNursery}
                  style={{ backgroundColor: '#16a34a', paddingHorizontal: 12, justifyContent: 'center', borderRadius: RADIUS.sm }}
                >
                  <Text style={{ color: '#fff', fontSize: 11.5, fontFamily: FONT.bold }}>Check</Text>
                </TouchableOpacity>
              </View>
              {form.nurseryFoundName ? (
                <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#16a34a' }}>✓ {form.nurseryFoundName}</Text>
              ) : null}

              <TextInput style={{ borderWidth: 1, borderColor: colors.cardBorder, borderRadius: RADIUS.sm, paddingHorizontal: 10, paddingVertical: 7, fontSize: 12.5, color: colors.text }} placeholder="Customer Name *" placeholderTextColor={colors.textMuted} value={form.buyerName} onChangeText={(v) => setForm((f) => ({ ...f, buyerName: v }))} />
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <TextInput style={{ flex: 1, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: RADIUS.sm, paddingHorizontal: 10, paddingVertical: 7, fontSize: 12.5, color: colors.text }} placeholder="Customer Mobile" placeholderTextColor={colors.textMuted} keyboardType="phone-pad" value={form.buyerMobile} onChangeText={(v) => setForm((f) => ({ ...f, buyerMobile: v }))} />
                <TextInput style={{ flex: 1, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: RADIUS.sm, paddingHorizontal: 10, paddingVertical: 7, fontSize: 12.5, color: colors.text }} placeholder="Village" placeholderTextColor={colors.textMuted} value={form.buyerVillage} onChangeText={(v) => setForm((f) => ({ ...f, buyerVillage: v }))} />
              </View>
              <TextInput style={{ borderWidth: 1, borderColor: colors.cardBorder, borderRadius: RADIUS.sm, paddingHorizontal: 10, paddingVertical: 7, fontSize: 12.5, color: colors.text }} placeholder="Plant / Seed Name *" placeholderTextColor={colors.textMuted} value={form.plantName} onChangeText={(v) => setForm((f) => ({ ...f, plantName: v }))} />
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <TextInput style={{ flex: 1, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: RADIUS.sm, paddingHorizontal: 10, paddingVertical: 7, fontSize: 12.5, color: colors.text }} placeholder="Qty *" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={form.qty} onChangeText={(v) => setForm((f) => ({ ...f, qty: v }))} />
                <TextInput style={{ flex: 1, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: RADIUS.sm, paddingHorizontal: 10, paddingVertical: 7, fontSize: 12.5, color: colors.text }} placeholder="Rate (₹)" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={form.ratePerPlant} onChangeText={(v) => setForm((f) => ({ ...f, ratePerPlant: v }))} />
              </View>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {referType === 'CONFIRMED' ? (
                  <TextInput style={{ flex: 1, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: RADIUS.sm, paddingHorizontal: 10, paddingVertical: 7, fontSize: 12.5, color: colors.text }} placeholder="Advance (₹)" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={form.advancePaid} onChangeText={(v) => setForm((f) => ({ ...f, advancePaid: v }))} />
                ) : null}
                <TextInput style={{ flex: 1, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: RADIUS.sm, paddingHorizontal: 10, paddingVertical: 7, fontSize: 12.5, color: colors.text }} placeholder="Comm %" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={form.commissionRate} onChangeText={(v) => setForm((f) => ({ ...f, commissionRate: v }))} />
              </View>
              <TextInput style={{ borderWidth: 1, borderColor: colors.cardBorder, borderRadius: RADIUS.sm, paddingHorizontal: 10, paddingVertical: 7, fontSize: 12.5, color: colors.text }} placeholder="Notes / Remarks" placeholderTextColor={colors.textMuted} value={form.notes} onChangeText={(v) => setForm((f) => ({ ...f, notes: v }))} />

              <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                <TouchableOpacity onPress={() => setShowReferModal(false)} style={{ flex: 1, paddingVertical: 10, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: colors.cardBorder, alignItems: 'center' }}>
                  <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: colors.text }}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={handleSubmitRefer} style={{ flex: 1, paddingVertical: 10, borderRadius: RADIUS.sm, backgroundColor: '#7c3aed', alignItems: 'center' }}>
                  <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: '#fff' }}>Submit</Text>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}
