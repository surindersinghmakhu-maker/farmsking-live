import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FONT, RADIUS } from '@/constants/theme';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { useAuth } from '@/src/store/auth-context';
import { formatInr } from '@/src/utils/formatInr';
import { showAppToast } from '@/src/components/GlobalToastHost';
import type { NurseryMarketplaceItem } from '@/src/api/nursery.api';
import { useCreateNurseryBooking, useNurseryMarketplace } from '@/src/hooks/useNursery';

/**
 * Farmer-facing directory of Ready Plants available across nearby FarmsKing Nurseries,
 * allowing farmers to directly book seedling/plant orders in 1 tap.
 */
export function NurseryMarketplaceModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const { colors, isDark } = useExecutiveTheme();
  const { user } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const { data: items = [], isLoading } = useNurseryMarketplace(searchQuery, visible);
  const createBooking = useCreateNurseryBooking();

  const [selectedItem, setSelectedItem] = useState<NurseryMarketplaceItem | null>(null);
  const [qty, setQty] = useState('100');
  const [deliveryDate, setDeliveryDate] = useState(() => new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');

  const handleBookNow = async () => {
    if (!selectedItem) return;
    const q = Math.max(1, Math.round(Number(qty || 0)));
    if (q > selectedItem.availableQty) {
      showAppToast(`Only ${selectedItem.availableQty} plants available.`, 'error');
      return;
    }
    try {
      const created = await createBooking.mutateAsync({
        nurseryOwnerId: selectedItem.nurseryOwnerId,
        inventoryItemId: selectedItem.id,
        status: 'CONFIRMED',
        buyerName: user?.name || 'Farmer',
        buyerMobile: user?.mobile || undefined,
        buyerKingId: user?.kingId || undefined,
        buyerVillage: [user?.village, user?.district].filter(Boolean).join(', ') || undefined,
        plantName: selectedItem.plantName,
        variety: selectedItem.variety || undefined,
        qty: q,
        ratePerPlant: selectedItem.sellingPricePerPlant,
        advancePaid: 0,
        expectedDeliveryDate: deliveryDate,
        orderValidDate: deliveryDate,
        deliveryMethod: 'SELF_PICKUP',
        notes: notes.trim() || 'Booked via Nearby Nurseries Marketplace',
      });
      showAppToast(`Booked #${created?.bookingCode || ''} with ${selectedItem.nurseryName}!`, 'success');
      setSelectedItem(null);
      setNotes('');
    } catch (err: any) {
      showAppToast(err?.response?.data?.message || 'Booking failed.', 'error');
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.sheet, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: colors.text }]}>🌱 Nearby Nurseries (Ready Plants)</Text>
              <Text style={{ fontSize: 11, color: colors.textMuted }}>
                Browse verified nursery stock & book plants directly
              </Text>
            </View>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={22} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <TextInput
            style={[styles.searchInput, { color: colors.text, borderColor: colors.cardBorder, backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : '#f8fafc' }]}
            placeholder="Search crop or variety (e.g. Marigold, Chilli, Tomato)..."
            placeholderTextColor={colors.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 14 }}>
            {selectedItem ? (
              <View style={[styles.bookCard, { borderColor: '#16a34a', backgroundColor: isDark ? 'rgba(22,163,74,0.1)' : '#f0fdf4' }]}>
                <Text style={{ fontSize: 14, fontFamily: FONT.extraBold, color: '#15803d' }}>
                  Book {selectedItem.plantName} {selectedItem.variety ? `(${selectedItem.variety})` : ''}
                </Text>
                <Text style={{ fontSize: 11.5, color: colors.textMuted }}>
                  {selectedItem.nurseryName} · {selectedItem.location || 'Punjab'} · {formatInr(selectedItem.sellingPricePerPlant)}/plant
                </Text>
                <TextInput
                  style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]}
                  placeholder="Quantity Needed"
                  keyboardType="numeric"
                  value={qty}
                  onChangeText={setQty}
                />
                <TextInput
                  style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]}
                  placeholder="Expected Pickup Date (YYYY-MM-DD)"
                  value={deliveryDate}
                  onChangeText={setDeliveryDate}
                />
                <TextInput
                  style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]}
                  placeholder="Notes (optional)"
                  placeholderTextColor={colors.textMuted}
                  value={notes}
                  onChangeText={setNotes}
                />
                <Text style={{ fontSize: 12.5, fontFamily: FONT.extraBold, color: '#16a34a' }}>
                  Estimated Total: {formatInr((Number(qty) || 0) * selectedItem.sellingPricePerPlant)}
                </Text>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                  <TouchableOpacity
                    style={[styles.secondaryBtn, { flex: 1, borderColor: colors.cardBorder }]}
                    onPress={() => setSelectedItem(null)}
                  >
                    <Text style={{ fontFamily: FONT.bold, color: colors.text }}>Back</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.primaryBtn, { flex: 2 }]}
                    disabled={createBooking.isPending}
                    onPress={handleBookNow}
                  >
                    {createBooking.isPending ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <Text style={styles.primaryBtnText}>Confirm Booking</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            ) : isLoading ? (
              <ActivityIndicator color="#16a34a" style={{ marginVertical: 24 }} />
            ) : items.length === 0 ? (
              <View style={{ alignItems: 'center', padding: 24, gap: 6 }}>
                <Ionicons name="leaf-outline" size={32} color={colors.textMuted} />
                <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: colors.text }}>No Ready Plants Listed Right Now</Text>
                <Text style={{ fontSize: 11.5, color: colors.textMuted, textAlign: 'center' }}>
                  Check back soon or try a different crop search.
                </Text>
              </View>
            ) : (
              items.map((item) => (
                <View
                  key={item.id}
                  style={[styles.itemCard, { borderColor: colors.cardBorder, backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : '#ffffff' }]}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ fontSize: 13.5, fontFamily: FONT.extraBold, color: colors.text }} numberOfLines={1}>
                        {item.plantName} {item.variety ? `(${item.variety})` : ''} {item.isGrafted ? '· Grafted' : ''}
                      </Text>
                      <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#0284c7', marginTop: 2 }} numberOfLines={1}>
                        🏡 {item.nurseryName} {item.nurseryKingId ? `(${item.nurseryKingId})` : ''}
                      </Text>
                      {item.location ? (
                        <Text style={{ fontSize: 10.5, color: colors.textMuted, marginTop: 1 }} numberOfLines={1}>
                          📍 {item.location}
                        </Text>
                      ) : null}
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: '#16a34a' }}>
                        {formatInr(item.sellingPricePerPlant)}/pl
                      </Text>
                      <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: colors.textMuted }}>
                        {item.availableQty} avail
                      </Text>
                    </View>
                  </View>
                  <TouchableOpacity
                    style={[styles.primaryBtn, { marginTop: 8, paddingVertical: 8 }]}
                    onPress={() => {
                      setSelectedItem(item);
                      setQty(String(Math.min(100, item.availableQty)));
                    }}
                  >
                    <Text style={styles.primaryBtnText}>Book Plants</Text>
                  </TouchableOpacity>
                </View>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 14 },
  sheet: { width: '100%', maxWidth: 520, maxHeight: '88%', borderRadius: RADIUS.xl, borderWidth: 1, padding: 16, gap: 10 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 16, fontFamily: FONT.extraBold },
  searchInput: { borderWidth: 1, borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 9, fontSize: 12.5 },
  itemCard: { borderWidth: 1, borderRadius: RADIUS.md, padding: 12 },
  bookCard: { borderWidth: 1.5, borderRadius: RADIUS.md, padding: 12, gap: 8 },
  input: { borderWidth: 1, borderRadius: RADIUS.sm, paddingHorizontal: 10, paddingVertical: 8, fontSize: 12.5 },
  primaryBtn: { backgroundColor: '#16a34a', borderRadius: RADIUS.md, paddingVertical: 10, alignItems: 'center' },
  primaryBtnText: { color: '#ffffff', fontSize: 12.5, fontFamily: FONT.extraBold },
  secondaryBtn: { borderWidth: 1, borderRadius: RADIUS.md, paddingVertical: 10, alignItems: 'center' },
});
