import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ViewShot, { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { FONT, RADIUS } from '@/constants/theme';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { useAuth } from '@/src/store/auth-context';
import {
  BillPreview,
  useShareBillAsJpg,
  type SavedSaleInvoice,
} from '@/src/components/SaleBillPreview';
import { formatInr } from '@/src/utils/formatInr';
import { formatDateDDMMYYYY } from '@/src/utils/formatDate';
import { showAppToast } from '@/src/components/GlobalToastHost';
import type {
  NurseryBatch,
  NurseryBookingOrder,
  NurseryInputCategory,
  NurseryInputItem,
  NurseryInventoryItem,
} from '@/src/api/nursery.api';
import {
  useCreateNurseryBooking,
  useCreateNurseryInputCategory,
  useRecordNurseryMultiItemSale,
  useRecordNurseryPurchase,
} from '@/src/hooks/useNursery';

const DEFAULT_CATEGORIES = ['Seeds', 'Plants', 'Cuttings', 'Vermicompost', 'Fertilizer', 'Cocopeat', 'Trays', 'Other'];
const UNITS = ['PCS', 'KG', 'PACKET', 'BAG', 'TRAY', 'PLANT', 'LITRE'];
const PAYMENT_MODES = ['CASH', 'UPI', 'BANK', 'CREDIT'] as const;
const DELIVERY_METHODS = [
  { key: 'SELF_PICKUP', label: 'Self Pickup' },
  { key: 'NURSERY_DELIVERY', label: 'Nursery Delivery' },
  { key: 'TRANSPORT', label: 'Transport / Tempo' },
] as const;

interface PartyLite {
  id: string;
  name: string;
  mobile?: string | null;
  address?: string | null;
}

// ─── 1. NURSERY PURCHASE ENTRY MODAL (Multi-Item + Custom Categories) ─────────

export function NurseryPurchaseModal({
  visible,
  onClose,
  parties,
  customCategories,
  onQuickAddParty,
}: {
  visible: boolean;
  onClose: () => void;
  parties: PartyLite[];
  customCategories: NurseryInputCategory[];
  onQuickAddParty?: () => void;
}) {
  const { colors, isDark } = useExecutiveTheme();
  const recordPurchase = useRecordNurseryPurchase();
  const createCategory = useCreateNurseryInputCategory();

  const [supplierPartyId, setSupplierPartyId] = useState<string>('');
  const [supplierName, setSupplierName] = useState('');
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'UPI' | 'BANK' | 'CREDIT'>('CASH');
  const [paidAmount, setPaidAmount] = useState('');
  const [notes, setNotes] = useState('');

  const [newCategoryName, setNewCategoryName] = useState('');
  const [showAddCat, setShowAddCat] = useState(false);

  const [items, setItems] = useState<
    Array<{ name: string; category: string; unit: string; qty: string; buyRate: string; sellRate: string }>
  >([{ name: '', category: 'Seeds', unit: 'KG', qty: '1', buyRate: '', sellRate: '' }]);

  const allCategories = useMemo(() => {
    const merged = [...DEFAULT_CATEGORIES, ...customCategories.map((c) => c.name)];
    return Array.from(new Set(merged));
  }, [customCategories]);

  const grandTotal = useMemo(
    () => items.reduce((sum, it) => sum + (Number(it.qty) || 0) * (Number(it.buyRate) || 0), 0),
    [items],
  );

  const handleAddCategory = async () => {
    const clean = newCategoryName.trim();
    if (!clean) return;
    try {
      await createCategory.mutateAsync(clean);
      setNewCategoryName('');
      setShowAddCat(false);
      showAppToast(`Category "${clean}" added!`, 'success');
    } catch (err: any) {
      showAppToast(err?.response?.data?.message || 'Could not add category.', 'error');
    }
  };

  const handleSave = async () => {
    const validItems = items
      .filter((it) => it.name.trim() && Number(it.qty) > 0)
      .map((it) => ({
        name: it.name.trim(),
        category: it.category,
        unit: it.unit,
        qty: Number(it.qty),
        buyRate: Number(it.buyRate || 0),
        sellRate: Number(it.sellRate || it.buyRate || 0),
      }));

    if (validItems.length === 0) {
      showAppToast('Add at least one purchase item with name and quantity.', 'error');
      return;
    }

    try {
      const selectedParty = parties.find((p) => p.id === supplierPartyId);
      await recordPurchase.mutateAsync({
        supplierPartyId: supplierPartyId || undefined,
        supplierName: selectedParty?.name || supplierName.trim() || undefined,
        paymentMode,
        paidAmount: paymentMode === 'CREDIT' ? Number(paidAmount || 0) : Number(paidAmount || grandTotal),
        notes: notes.trim() || undefined,
        items: validItems,
      });
      showAppToast('Purchase added to Nursery Stock & Accounts!', 'success');
      setItems([{ name: '', category: 'Seeds', unit: 'KG', qty: '1', buyRate: '', sellRate: '' }]);
      setPaidAmount('');
      setNotes('');
      onClose();
    } catch (err: any) {
      showAppToast(err?.response?.data?.message || 'Failed to save purchase.', 'error');
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.sheet, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
          <View style={styles.sheetHeader}>
            <Text style={[styles.sheetTitle, { color: colors.text }]}>🛒 Nursery Purchase Entry</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={22} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 14 }}>
            {/* Supplier Party Picker */}
            <View style={{ gap: 4 }}>
              <View style={styles.rowBetween}>
                <Text style={[styles.label, { color: colors.textMuted }]}>Supplier / Party (Optional)</Text>
                {onQuickAddParty ? (
                  <TouchableOpacity onPress={onQuickAddParty}>
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#16a34a' }}>+ New Party</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                <TouchableOpacity
                  onPress={() => setSupplierPartyId('')}
                  style={[styles.chip, !supplierPartyId && styles.chipActive]}
                >
                  <Text style={[styles.chipText, !supplierPartyId && styles.chipTextActive]}>Walk-in / Cash</Text>
                </TouchableOpacity>
                {parties.map((p) => (
                  <TouchableOpacity
                    key={p.id}
                    onPress={() => setSupplierPartyId(p.id)}
                    style={[styles.chip, supplierPartyId === p.id && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, supplierPartyId === p.id && styles.chipTextActive]}>{p.name}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              {!supplierPartyId && (
                <TextInput
                  style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]}
                  placeholder="Supplier Name (optional)"
                  placeholderTextColor={colors.textMuted}
                  value={supplierName}
                  onChangeText={setSupplierName}
                />
              )}
            </View>

            {/* Category Creator */}
            <View style={{ gap: 4 }}>
              <View style={styles.rowBetween}>
                <Text style={[styles.label, { color: colors.textMuted }]}>Purchase Items ({items.length})</Text>
                <TouchableOpacity onPress={() => setShowAddCat((v) => !v)}>
                  <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#0284c7' }}>
                    {showAddCat ? 'Close' : '+ New Category'}
                  </Text>
                </TouchableOpacity>
              </View>
              {showAddCat && (
                <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                  <TextInput
                    style={[styles.input, { flex: 1, marginBottom: 0, color: colors.text, borderColor: colors.cardBorder }]}
                    placeholder="New Category (e.g. Cocopeat, Bio-Fertilizer)"
                    placeholderTextColor={colors.textMuted}
                    value={newCategoryName}
                    onChangeText={setNewCategoryName}
                  />
                  <TouchableOpacity
                    style={[styles.smallBtn, { backgroundColor: '#0284c7' }]}
                    onPress={handleAddCategory}
                    disabled={createCategory.isPending}
                  >
                    <Text style={{ color: '#fff', fontSize: 11, fontFamily: FONT.bold }}>Add</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            {/* Multi-Item Lines */}
            {items.map((item, idx) => (
              <View
                key={idx}
                style={{
                  padding: 10,
                  borderRadius: RADIUS.md,
                  borderWidth: 1,
                  borderColor: colors.cardBorder,
                  backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : '#f8fafc',
                  gap: 6,
                }}
              >
                <View style={styles.rowBetween}>
                  <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: '#16a34a' }}>Item #{idx + 1}</Text>
                  {items.length > 1 && (
                    <TouchableOpacity onPress={() => setItems((prev) => prev.filter((_, i) => i !== idx))}>
                      <Ionicons name="trash-outline" size={15} color="#dc2626" />
                    </TouchableOpacity>
                  )}
                </View>

                <TextInput
                  style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]}
                  placeholder="Item Name (e.g. Marigold Seed, Vermicompost)"
                  placeholderTextColor={colors.textMuted}
                  value={item.name}
                  onChangeText={(v) =>
                    setItems((prev) => prev.map((row, i) => (i === idx ? { ...row, name: v } : row)))
                  }
                />

                <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: colors.textMuted }}>Category:</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 5 }}>
                  {allCategories.map((cat) => (
                    <TouchableOpacity
                      key={cat}
                      onPress={() =>
                        setItems((prev) => prev.map((row, i) => (i === idx ? { ...row, category: cat } : row)))
                      }
                      style={[styles.chip, item.category === cat && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, item.category === cat && styles.chipTextActive]}>{cat}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: colors.textMuted }}>Unit:</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 5 }}>
                  {UNITS.map((u) => (
                    <TouchableOpacity
                      key={u}
                      onPress={() =>
                        setItems((prev) => prev.map((row, i) => (i === idx ? { ...row, unit: u } : row)))
                      }
                      style={[styles.chip, item.unit === u && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, item.unit === u && styles.chipTextActive]}>{u}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <TextInput
                    style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.cardBorder }]}
                    placeholder="Qty"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="numeric"
                    value={item.qty}
                    onChangeText={(v) =>
                      setItems((prev) => prev.map((row, i) => (i === idx ? { ...row, qty: v } : row)))
                    }
                  />
                  <TextInput
                    style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.cardBorder }]}
                    placeholder="Buy Rate (₹)"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="numeric"
                    value={item.buyRate}
                    onChangeText={(v) =>
                      setItems((prev) => prev.map((row, i) => (i === idx ? { ...row, buyRate: v } : row)))
                    }
                  />
                  <TextInput
                    style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.cardBorder }]}
                    placeholder="Sell Rate (₹)"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="numeric"
                    value={item.sellRate}
                    onChangeText={(v) =>
                      setItems((prev) => prev.map((row, i) => (i === idx ? { ...row, sellRate: v } : row)))
                    }
                  />
                </View>
              </View>
            ))}

            <TouchableOpacity
              style={[styles.outlineBtn, { borderColor: '#16a34a' }]}
              onPress={() =>
                setItems((prev) => [...prev, { name: '', category: 'Seeds', unit: 'KG', qty: '1', buyRate: '', sellRate: '' }])
              }
            >
              <Ionicons name="add-circle-outline" size={16} color="#16a34a" />
              <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#16a34a' }}>+ Add Another Item</Text>
            </TouchableOpacity>

            <View style={{ padding: 10, borderRadius: RADIUS.md, backgroundColor: isDark ? 'rgba(22,163,74,0.12)' : '#f0fdf4' }}>
              <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: '#16a34a' }}>
                Total Purchase Bill: {formatInr(grandTotal)}
              </Text>
            </View>

            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              {PAYMENT_MODES.map((m) => (
                <TouchableOpacity
                  key={m}
                  onPress={() => setPaymentMode(m)}
                  style={[styles.chip, paymentMode === m && styles.chipActive]}
                >
                  <Text style={[styles.chipText, paymentMode === m && styles.chipTextActive]}>{m}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <TextInput
              style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]}
              placeholder={`Paid Amount (Default: ₹${grandTotal})`}
              placeholderTextColor={colors.textMuted}
              keyboardType="numeric"
              value={paidAmount}
              onChangeText={setPaidAmount}
            />

            <TextInput
              style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]}
              placeholder="Notes (optional)"
              placeholderTextColor={colors.textMuted}
              value={notes}
              onChangeText={setNotes}
            />

            <TouchableOpacity
              style={[styles.primaryBtn, recordPurchase.isPending && { opacity: 0.7 }]}
              disabled={recordPurchase.isPending}
              onPress={handleSave}
            >
              {recordPurchase.isPending ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.primaryBtnText}>Save Purchase to Stock & Accounts</Text>
              )}
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

// ─── 2. NURSERY MULTI-ITEM SALE BILL MODAL (Farmer Sale Parity) ─────────────

export function NurserySaleModal({
  visible,
  onClose,
  parties,
  inventoryItems,
  inputItems,
  onQuickAddParty,
  onBillCreated,
}: {
  visible: boolean;
  onClose: () => void;
  parties: PartyLite[];
  inventoryItems: NurseryInventoryItem[];
  inputItems: NurseryInputItem[];
  onQuickAddParty?: () => void;
  onBillCreated?: (bill: any) => void;
}) {
  const { colors, isDark } = useExecutiveTheme();
  const { user } = useAuth();
  const recordSale = useRecordNurseryMultiItemSale();
  const { billShotRef, isSharingBill, shareInvoiceAsJpg, shareInvoiceAsPdf } = useShareBillAsJpg();
  const [savedInvoice, setSavedInvoice] = useState<SavedSaleInvoice | null>(null);

  const [buyerPartyId, setBuyerPartyId] = useState('');
  const [buyerName, setBuyerName] = useState('');
  const [buyerMobile, setBuyerMobile] = useState('');
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'UPI' | 'BANK' | 'CREDIT'>('CASH');
  const [paidAmount, setPaidAmount] = useState('');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [notes, setNotes] = useState('');

  // Show ONLY Nursery's stocked plant products
  const sellableCatalog = useMemo(() => {
    return inventoryItems
      .filter((i) => i.availableQty > 0)
      .map((i) => ({
        key: `INV_${i.id}`,
        sourceType: 'INVENTORY' as const,
        itemId: i.id,
        label: `${i.plantName}${i.variety ? ` (${i.variety})` : ''}${i.locationTag ? ` · ${i.locationTag}` : ''}`,
        avail: i.availableQty,
        unit: 'Plant',
        defaultRate: Number(i.sellingPricePerPlant || 0),
      }));
  }, [inventoryItems]);

  const [lines, setLines] = useState<Array<{ key: string; qty: string; rate: string }>>([]);

  const addLine = (catItem: (typeof sellableCatalog)[number]) => {
    setLines((prev) => {
      if (prev.some((l) => l.key === catItem.key)) return prev;
      return [...prev, { key: catItem.key, qty: '1', rate: String(catItem.defaultRate) }];
    });
  };

  const subtotal = useMemo(
    () => lines.reduce((sum, l) => sum + (Number(l.qty) || 0) * (Number(l.rate) || 0), 0),
    [lines],
  );
  const netTotal = Math.max(0, subtotal - (Number(discountAmount) || 0));

  const handleSaveSale = async () => {
    const payloadItems = lines
      .map((l) => {
        const meta = sellableCatalog.find((c) => c.key === l.key);
        if (!meta || Number(l.qty) <= 0) return null;
        return {
          sourceType: meta.sourceType,
          itemId: meta.itemId,
          qty: Number(l.qty),
          rate: Number(l.rate || 0),
        };
      })
      .filter(Boolean);

    if (payloadItems.length === 0) {
      showAppToast('Select at least one plant or stock item to sell.', 'error');
      return;
    }

    const selectedParty = parties.find((p) => p.id === buyerPartyId);
    const resolvedName = selectedParty?.name || buyerName.trim() || 'Walk-in Buyer';

    try {
      const actualPaid = paymentMode === 'CREDIT' ? Number(paidAmount || 0) : Number(paidAmount || netTotal);
      const discVal = Number(discountAmount || 0);
      const res = await recordSale.mutateAsync({
        buyerPartyId: buyerPartyId || undefined,
        buyerName: resolvedName,
        buyerMobile: selectedParty?.mobile || buyerMobile.trim() || undefined,
        buyerAddress: selectedParty?.address || undefined,
        paymentMode,
        paidAmount: actualPaid,
        discountAmount: discVal,
        notes: notes.trim() || undefined,
        items: payloadItems,
      });
      const billNo = res?.bill?.billNo || `N-${Date.now().toString().slice(-4)}`;
      showAppToast(`Sale Bill #${billNo} created!`, 'success');
      const invoiceItems = lines
        .map((l, idx) => {
          const meta = sellableCatalog.find((c) => c.key === l.key);
          const q = Number(l.qty) || 0;
          const r = Number(l.rate) || 0;
          if (!meta || q <= 0) return null;
          return {
            id: String(idx),
            cropId: meta.itemId,
            cropName: meta.label,
            unit: meta.unit,
            qty: q,
            rate: r,
            amount: q * r,
          };
        })
        .filter(Boolean) as SavedSaleInvoice['items'];

      setSavedInvoice({
        billNo,
        farmerName: user?.farmName || user?.name || 'Nursery',
        partyName: resolvedName,
        partyMobile: selectedParty?.mobile || buyerMobile.trim() || undefined,
        partyAddress: selectedParty?.address || undefined,
        isCash: paymentMode !== 'CREDIT',
        amountReceivedMode: paymentMode === 'UPI' ? 'UPI' : 'CASH',
        items: invoiceItems,
        totalItems: invoiceItems.length,
        discountAmount: discVal,
        totalAmount: netTotal,
        previousBalance: 0,
        amountReceived: actualPaid,
        thisSaleBalance: Math.max(0, netTotal - actualPaid),
        netReceivable: Math.max(0, netTotal - actualPaid),
        date: new Date().toISOString(),
        time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        notes: notes.trim() || undefined,
      });
      setLines([]);
      setPaidAmount('');
      setDiscountAmount('0');
      setNotes('');
      if (res?.bill && onBillCreated) onBillCreated(res.bill);
    } catch (err: any) {
      showAppToast(err?.response?.data?.message || 'Sale failed.', 'error');
    }
  };

  const handleCloseModal = () => {
    setSavedInvoice(null);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleCloseModal}>
      <View style={styles.overlay}>
        <View style={[styles.sheet, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
          <View style={styles.sheetHeader}>
            <Text style={[styles.sheetTitle, { color: colors.text }]}>🧾 Nursery Sale Bill</Text>
            <TouchableOpacity onPress={handleCloseModal}>
              <Ionicons name="close" size={22} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          {savedInvoice ? (
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 14 }}>
              <ViewShot ref={billShotRef} options={{ format: 'jpg', quality: 1.0 }}>
                <BillPreview inv={savedInvoice} />
              </ViewShot>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TouchableOpacity
                  style={[styles.primaryBtn, { flex: 1, backgroundColor: '#16a34a' }]}
                  disabled={isSharingBill}
                  onPress={() => shareInvoiceAsJpg(`Nursery_Bill_${savedInvoice.billNo}.jpg`)}
                >
                  <Text style={styles.primaryBtnText}>📸 Share JPG</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.primaryBtn, { flex: 1, backgroundColor: '#0284c7' }]}
                  disabled={isSharingBill}
                  onPress={() => shareInvoiceAsPdf(savedInvoice, `Nursery_Bill_${savedInvoice.billNo}.pdf`)}
                >
                  <Text style={styles.primaryBtnText}>📄 Print / PDF</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          ) : (
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 14 }}>
            <View style={{ gap: 4 }}>
              <View style={styles.rowBetween}>
                <Text style={[styles.label, { color: colors.textMuted }]}>Select Party / Customer</Text>
                {onQuickAddParty ? (
                  <TouchableOpacity onPress={onQuickAddParty}>
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#16a34a' }}>+ Add Party</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                <TouchableOpacity
                  onPress={() => setBuyerPartyId('')}
                  style={[styles.chip, !buyerPartyId && styles.chipActive]}
                >
                  <Text style={[styles.chipText, !buyerPartyId && styles.chipTextActive]}>Walk-in Customer</Text>
                </TouchableOpacity>
                {parties.map((p) => (
                  <TouchableOpacity
                    key={p.id}
                    onPress={() => setBuyerPartyId(p.id)}
                    style={[styles.chip, buyerPartyId === p.id && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, buyerPartyId === p.id && styles.chipTextActive]}>{p.name}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              {!buyerPartyId && (
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <TextInput
                    style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.cardBorder }]}
                    placeholder="Customer Name"
                    placeholderTextColor={colors.textMuted}
                    value={buyerName}
                    onChangeText={setBuyerName}
                  />
                  <TextInput
                    style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.cardBorder }]}
                    placeholder="Mobile (optional)"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="phone-pad"
                    value={buyerMobile}
                    onChangeText={setBuyerMobile}
                  />
                </View>
              )}
            </View>

            <View style={{ gap: 4 }}>
              <Text style={[styles.label, { color: colors.textMuted }]}>Tap Item to Add (Bed-Wise Plants & Stock)</Text>
              {sellableCatalog.length === 0 ? (
                <Text style={{ fontSize: 11.5, color: '#d97706' }}>
                  No ready plants or purchased stock items available. Add Purchase or mark a Bed Ready first.
                </Text>
              ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  {sellableCatalog.map((c) => {
                    const added = lines.some((l) => l.key === c.key);
                    return (
                      <TouchableOpacity
                        key={c.key}
                        onPress={() => addLine(c)}
                        style={[styles.chip, added && styles.chipActive]}
                      >
                        <Text style={[styles.chipText, added && styles.chipTextActive]}>
                          {c.label} ({c.avail} {c.unit})
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}
            </View>

            {lines.map((line) => {
              const meta = sellableCatalog.find((c) => c.key === line.key);
              if (!meta) return null;
              return (
                <View
                  key={line.key}
                  style={{
                    padding: 10,
                    borderRadius: RADIUS.md,
                    borderWidth: 1,
                    borderColor: colors.cardBorder,
                    gap: 6,
                  }}
                >
                  <View style={styles.rowBetween}>
                    <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: colors.text, flex: 1 }} numberOfLines={1}>
                      {meta.label} (Avail: {meta.avail} {meta.unit})
                    </Text>
                    <TouchableOpacity onPress={() => setLines((prev) => prev.filter((l) => l.key !== line.key))}>
                      <Ionicons name="trash-outline" size={15} color="#dc2626" />
                    </TouchableOpacity>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TextInput
                      style={[styles.input, { flex: 1, marginBottom: 0, color: colors.text, borderColor: colors.cardBorder }]}
                      placeholder="Qty"
                      keyboardType="numeric"
                      value={line.qty}
                      onChangeText={(v) =>
                        setLines((prev) => prev.map((l) => (l.key === line.key ? { ...l, qty: v } : l)))
                      }
                    />
                    <TextInput
                      style={[styles.input, { flex: 1, marginBottom: 0, color: colors.text, borderColor: colors.cardBorder }]}
                      placeholder="Rate (₹)"
                      keyboardType="numeric"
                      value={line.rate}
                      onChangeText={(v) =>
                        setLines((prev) => prev.map((l) => (l.key === line.key ? { ...l, rate: v } : l)))
                      }
                    />
                  </View>
                </View>
              );
            })}

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.cardBorder }]}
                placeholder="Discount (₹)"
                placeholderTextColor={colors.textMuted}
                keyboardType="numeric"
                value={discountAmount}
                onChangeText={setDiscountAmount}
              />
              <TextInput
                style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.cardBorder }]}
                placeholder={`Paid (₹${netTotal})`}
                placeholderTextColor={colors.textMuted}
                keyboardType="numeric"
                value={paidAmount}
                onChangeText={setPaidAmount}
              />
            </View>

            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              {PAYMENT_MODES.map((m) => (
                <TouchableOpacity
                  key={m}
                  onPress={() => setPaymentMode(m)}
                  style={[styles.chip, paymentMode === m && styles.chipActive]}
                >
                  <Text style={[styles.chipText, paymentMode === m && styles.chipTextActive]}>{m}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={{ padding: 10, borderRadius: RADIUS.md, backgroundColor: isDark ? 'rgba(22,163,74,0.12)' : '#f0fdf4' }}>
              <Text style={{ fontSize: 13.5, fontFamily: FONT.extraBold, color: '#16a34a' }}>
                Bill Total: {formatInr(netTotal)}
              </Text>
            </View>

            <TouchableOpacity
              style={[styles.primaryBtn, recordSale.isPending && { opacity: 0.7 }]}
              disabled={recordSale.isPending}
              onPress={handleSaveSale}
            >
              {recordSale.isPending ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.primaryBtnText}>Generate Sale Bill</Text>
              )}
            </TouchableOpacity>
          </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

// ─── 3. NURSERY ORDER BOOKING MODAL (Advance, Balance, Valid Date, Referral) ──

export function NurseryOrderBookingModal({
  visible,
  onClose,
  parties,
  inventoryItems,
  growingBatches = [],
  onBookingCreated,
}: {
  visible: boolean;
  onClose: () => void;
  parties: PartyLite[];
  inventoryItems: NurseryInventoryItem[];
  growingBatches?: NurseryBatch[];
  onBookingCreated?: (booking: NurseryBookingOrder) => void;
}) {
  const { colors, isDark } = useExecutiveTheme();
  const createBooking = useCreateNurseryBooking();

  const todayIso = new Date().toISOString().slice(0, 10);
  const defaultDelivery = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const defaultValid = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);

  const [buyerPartyId, setBuyerPartyId] = useState('');
  const [buyerName, setBuyerName] = useState('');
  const [buyerMobile, setBuyerMobile] = useState('');
  const [buyerVillage, setBuyerVillage] = useState('');
  const [inventoryItemId, setInventoryItemId] = useState('');
  const [plantName, setPlantName] = useState('');
  const [qty, setQty] = useState('100');
  const [ratePerPlant, setRatePerPlant] = useState('');
  const [perPlantDiscount, setPerPlantDiscount] = useState('0');
  const [advancePaid, setAdvancePaid] = useState('0');
  const [bookingDate, setBookingDate] = useState(todayIso);
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState(defaultDelivery);
  const [orderValidDate, setOrderValidDate] = useState(defaultValid);
  const [deliveryMethod, setDeliveryMethod] = useState<'SELF_PICKUP' | 'NURSERY_DELIVERY' | 'TRANSPORT'>('SELF_PICKUP');
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'UPI' | 'BANK'>('CASH');
  const [isReferred, setIsReferred] = useState(false);
  const [referrerPartyId, setReferrerPartyId] = useState('');
  const [referrerName, setReferrerName] = useState('');
  const [commissionType, setCommissionType] = useState<'PERCENT' | 'PER_PLANT'>('PERCENT');
  const [commissionRate, setCommissionRate] = useState('5');
  const [notes, setNotes] = useState('');

  const qNum = Math.max(0, Number(qty) || 0);
  const rNum = Math.max(0, Number(ratePerPlant) || 0);
  const dNum = Math.max(0, Number(perPlantDiscount) || 0);
  const totalDiscount = Math.round(qNum * dNum * 100) / 100;
  const grandTotal = Math.max(0, Math.round((qNum * rNum - totalDiscount) * 100) / 100);
  const advNum = Math.min(grandTotal, Math.max(0, Number(advancePaid) || 0));
  const balanceDue = Math.max(0, Math.round((grandTotal - advNum) * 100) / 100);

  const handleSave = async () => {
    const selectedBuyer = parties.find((p) => p.id === buyerPartyId);
    const resolvedBuyerName = selectedBuyer?.name || buyerName.trim();
    if (!resolvedBuyerName || !plantName.trim() || qNum <= 0) {
      showAppToast('Enter Farmer Name, Plant Name & Quantity.', 'error');
      return;
    }

    const selectedRef = parties.find((p) => p.id === referrerPartyId);

    try {
      const created = await createBooking.mutateAsync({
        status: 'CONFIRMED',
        buyerPartyId: buyerPartyId || undefined,
        buyerName: resolvedBuyerName,
        buyerMobile: selectedBuyer?.mobile || buyerMobile.trim() || undefined,
        buyerVillage: selectedBuyer?.address || buyerVillage.trim() || undefined,
        inventoryItemId: inventoryItemId || undefined,
        plantName: plantName.trim(),
        qty: qNum,
        ratePerPlant: rNum,
        perPlantDiscount: dNum,
        discountAmount: totalDiscount,
        advancePaid: advNum,
        paymentMode,
        bookingDate,
        expectedDeliveryDate,
        orderValidDate,
        deliveryMethod,
        isReferred,
        referrerPartyId: isReferred ? referrerPartyId || undefined : undefined,
        referrerName: isReferred ? selectedRef?.name || referrerName.trim() || undefined : undefined,
        commissionType: isReferred ? commissionType : 'NONE',
        commissionRate: isReferred ? Number(commissionRate || 0) : 0,
        notes: notes.trim() || undefined,
      });
      showAppToast(`Order ${created?.bookingCode || ''} booked!`, 'success');
      onClose();
      if (created && onBookingCreated) onBookingCreated(created);
    } catch (err: any) {
      showAppToast(err?.response?.data?.message || 'Booking failed.', 'error');
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.sheet, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
          <View style={styles.sheetHeader}>
            <Text style={[styles.sheetTitle, { color: colors.text }]}>📋 Nursery Order Booking</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={22} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 9, paddingBottom: 14 }}>
            <Text style={[styles.label, { color: colors.textMuted }]}>Farmer / Buyer Party</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              <TouchableOpacity
                onPress={() => setBuyerPartyId('')}
                style={[styles.chip, !buyerPartyId && styles.chipActive]}
              >
                <Text style={[styles.chipText, !buyerPartyId && styles.chipTextActive]}>Manual Entry</Text>
              </TouchableOpacity>
              {parties.map((p) => (
                <TouchableOpacity
                  key={p.id}
                  onPress={() => setBuyerPartyId(p.id)}
                  style={[styles.chip, buyerPartyId === p.id && styles.chipActive]}
                >
                  <Text style={[styles.chipText, buyerPartyId === p.id && styles.chipTextActive]}>{p.name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {!buyerPartyId && (
              <>
                <TextInput
                  style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]}
                  placeholder="Farmer Name *"
                  placeholderTextColor={colors.textMuted}
                  value={buyerName}
                  onChangeText={setBuyerName}
                />
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <TextInput
                    style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.cardBorder }]}
                    placeholder="Mobile"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="phone-pad"
                    value={buyerMobile}
                    onChangeText={setBuyerMobile}
                  />
                  <TextInput
                    style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.cardBorder }]}
                    placeholder="Village / Address"
                    placeholderTextColor={colors.textMuted}
                    value={buyerVillage}
                    onChangeText={setBuyerVillage}
                  />
                </View>
              </>
            )}

            {growingBatches.length > 0 ? (
              <View style={{ gap: 4 }}>
                <Text style={[styles.label, { color: colors.textMuted }]}>Preparing / Growing Nursery Batches</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  {growingBatches.map((b) => {
                    const estQty = b.estimatedReadyQty || b.plantedQty || 0;
                    const batchLabel = `${b.cropName}${b.variety ? ` (${b.variety})` : ''}`;
                    const selected = plantName === batchLabel;
                    return (
                      <TouchableOpacity
                        key={b.id}
                        onPress={() => {
                          setInventoryItemId('');
                          setPlantName(batchLabel);
                        }}
                        style={[styles.chip, selected && styles.chipActive]}
                      >
                        <Text style={[styles.chipText, selected && styles.chipTextActive]}>
                          🌱 {batchLabel} (Est: {estQty})
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            ) : (
              <Text style={{ fontSize: 11.5, color: '#d97706' }}>
                No growing nursery batches found. Type plant name below to book.
              </Text>
            )}

            <TextInput
              style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]}
              placeholder="Plant / Seedling Name *"
              placeholderTextColor={colors.textMuted}
              value={plantName}
              onChangeText={setPlantName}
            />

            <View style={{ flexDirection: 'row', gap: 6 }}>
              <TextInput
                style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.cardBorder }]}
                placeholder="Plants Qty"
                placeholderTextColor={colors.textMuted}
                keyboardType="numeric"
                value={qty}
                onChangeText={setQty}
              />
              <TextInput
                style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.cardBorder }]}
                placeholder="Rate / Plant (₹)"
                placeholderTextColor={colors.textMuted}
                keyboardType="numeric"
                value={ratePerPlant}
                onChangeText={setRatePerPlant}
              />
              <TextInput
                style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.cardBorder }]}
                placeholder="Discount / Plant (₹)"
                placeholderTextColor={colors.textMuted}
                keyboardType="numeric"
                value={perPlantDiscount}
                onChangeText={setPerPlantDiscount}
              />
            </View>

            <View style={{ flexDirection: 'row', gap: 6 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.miniLbl}>Booking Date</Text>
                <TextInput
                  style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]}
                  value={bookingDate}
                  onChangeText={setBookingDate}
                  placeholder="YYYY-MM-DD"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.miniLbl}>Delivery Date</Text>
                <TextInput
                  style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]}
                  value={expectedDeliveryDate}
                  onChangeText={setExpectedDeliveryDate}
                  placeholder="YYYY-MM-DD"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.miniLbl}>Order Valid Until</Text>
                <TextInput
                  style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]}
                  value={orderValidDate}
                  onChangeText={setOrderValidDate}
                  placeholder="YYYY-MM-DD"
                />
              </View>
            </View>

            <Text style={[styles.label, { color: colors.textMuted }]}>Delivery Method</Text>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              {DELIVERY_METHODS.map((dm) => (
                <TouchableOpacity
                  key={dm.key}
                  onPress={() => setDeliveryMethod(dm.key)}
                  style={[styles.chip, deliveryMethod === dm.key && styles.chipActive]}
                >
                  <Text style={[styles.chipText, deliveryMethod === dm.key && styles.chipTextActive]}>{dm.label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={{ flexDirection: 'row', gap: 6 }}>
              <TextInput
                style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.cardBorder }]}
                placeholder="Advance Payment (₹)"
                placeholderTextColor={colors.textMuted}
                keyboardType="numeric"
                value={advancePaid}
                onChangeText={setAdvancePaid}
              />
              <View style={{ flex: 1, flexDirection: 'row', gap: 4, alignItems: 'center' }}>
                {(['CASH', 'UPI', 'BANK'] as const).map((m) => (
                  <TouchableOpacity
                    key={m}
                    onPress={() => setPaymentMode(m)}
                    style={[styles.chip, paymentMode === m && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, paymentMode === m && styles.chipTextActive]}>{m}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Referral Commission Toggle */}
            <View style={[styles.refBox, { borderColor: colors.cardBorder }]}>
              <View style={styles.rowBetween}>
                <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: colors.text }}>
                  Is this customer referred?
                </Text>
                <Switch value={isReferred} onValueChange={setIsReferred} trackColor={{ true: '#16a34a' }} />
              </View>
              {isReferred && (
                <View style={{ gap: 6, marginTop: 6 }}>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 5 }}>
                    {parties.map((p) => (
                      <TouchableOpacity
                        key={p.id}
                        onPress={() => setReferrerPartyId(p.id)}
                        style={[styles.chip, referrerPartyId === p.id && styles.chipActive]}
                      >
                        <Text style={[styles.chipText, referrerPartyId === p.id && styles.chipTextActive]}>{p.name}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                  {!referrerPartyId && (
                    <TextInput
                      style={[styles.input, { color: colors.text, borderColor: colors.cardBorder }]}
                      placeholder="Referrer Name"
                      placeholderTextColor={colors.textMuted}
                      value={referrerName}
                      onChangeText={setReferrerName}
                    />
                  )}
                  <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                    {(['PERCENT', 'PER_PLANT'] as const).map((ct) => (
                      <TouchableOpacity
                        key={ct}
                        onPress={() => setCommissionType(ct)}
                        style={[styles.chip, commissionType === ct && styles.chipActive]}
                      >
                        <Text style={[styles.chipText, commissionType === ct && styles.chipTextActive]}>
                          {ct === 'PERCENT' ? '% Commission' : '₹ / Plant'}
                        </Text>
                      </TouchableOpacity>
                    ))}
                    <TextInput
                      style={[styles.input, { flex: 1, marginBottom: 0, color: colors.text, borderColor: colors.cardBorder }]}
                      placeholder="Rate"
                      keyboardType="numeric"
                      value={commissionRate}
                      onChangeText={setCommissionRate}
                    />
                  </View>
                </View>
              )}
            </View>

            {/* Summary Strip */}
            <View style={{ padding: 10, borderRadius: RADIUS.md, backgroundColor: isDark ? 'rgba(22,163,74,0.12)' : '#f0fdf4', gap: 2 }}>
              <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: colors.text }}>
                Total: {formatInr(grandTotal)} (Discount: {formatInr(totalDiscount)})
              </Text>
              <Text style={{ fontSize: 12.5, fontFamily: FONT.extraBold, color: '#16a34a' }}>
                Advance: {formatInr(advNum)} · Balance Due: {formatInr(balanceDue)}
              </Text>
            </View>

            <TouchableOpacity
              style={[styles.primaryBtn, createBooking.isPending && { opacity: 0.7 }]}
              disabled={createBooking.isPending}
              onPress={handleSave}
            >
              {createBooking.isPending ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.primaryBtnText}>Save Booking & Generate JPG Slip</Text>
              )}
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

// ─── 4. ORDER BOOKING JPG SLIP MODAL ──────────────────────────────────────────

export function NurseryBookingSlipModal({
  visible,
  booking,
  onClose,
}: {
  visible: boolean;
  booking: NurseryBookingOrder | null;
  onClose: () => void;
}) {
  const slipRef = useRef<any>(null);
  const [isExporting, setIsExporting] = useState(false);

  if (!booking) return null;

  const handleShareJpg = async () => {
    setIsExporting(true);
    try {
      const uri = await captureRef(slipRef, { format: 'jpg', quality: 0.95 });
      if (Platform.OS === 'web') {
        const a = document.createElement('a');
        a.href = uri;
        a.download = `Nursery_Booking_${booking.bookingCode}.jpg`;
        a.click();
        showAppToast('Booking Slip JPG downloaded!', 'success');
      } else if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'image/jpeg', dialogTitle: `Booking ${booking.bookingCode}` });
      } else {
        showAppToast('JPG saved!', 'success');
      }
    } catch {
      showAppToast('Could not generate JPG slip.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.sheet, { backgroundColor: '#ffffff', borderColor: '#cbd5e1', maxWidth: 460 }]}>
          <View style={styles.sheetHeader}>
            <Text style={[styles.sheetTitle, { color: '#0f172a' }]}>📄 Order Booking Slip (JPG)</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={22} color="#64748b" />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            <ViewShot ref={slipRef} options={{ format: 'jpg', quality: 0.95 }}>
              <View style={{ backgroundColor: '#ffffff', padding: 16, borderRadius: 12, borderWidth: 1.5, borderColor: '#16a34a', gap: 10 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#e2e8f0', paddingBottom: 8 }}>
                  <View>
                    <Text style={{ fontSize: 16, fontFamily: FONT.extraBold, color: '#065f46' }}>FARMSKING NURSERY</Text>
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#16a34a' }}>ORDER BOOKING RECEIPT</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: '#0f172a' }}>{booking.bookingCode}</Text>
                    <Text style={{ fontSize: 10.5, color: '#64748b' }}>
                      Date: {formatDateDDMMYYYY(booking.bookingDate || booking.createdAt)}
                    </Text>
                  </View>
                </View>

                <View style={{ gap: 2 }}>
                  <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: '#0f172a' }}>
                    Farmer: {booking.buyerName} {booking.buyerMobile ? `(${booking.buyerMobile})` : ''}
                  </Text>
                  {booking.buyerVillage ? (
                    <Text style={{ fontSize: 11, color: '#475569' }}>Village: {booking.buyerVillage}</Text>
                  ) : null}
                  {booking.isReferred && booking.referrerName ? (
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#7c3aed' }}>
                      Referred By: {booking.referrerName}
                    </Text>
                  ) : null}
                </View>

                <View style={{ backgroundColor: '#f8fafc', padding: 10, borderRadius: 8, borderWidth: 1, borderColor: '#e2e8f0', gap: 4 }}>
                  <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: '#0f172a' }}>
                    {booking.plantName} {booking.variety ? `(${booking.variety})` : ''}
                  </Text>
                  <Text style={{ fontSize: 11.5, color: '#334155' }}>
                    Plants Qty: {booking.qty} · Rate: {formatInr(Number(booking.ratePerPlant))}/plant · Discount/Plant: {formatInr(Number(booking.perPlantDiscount || 0))}
                  </Text>
                  <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#0f172a', marginTop: 2 }}>
                    Total Amount: {formatInr(Number(booking.totalAmount))}
                  </Text>
                  <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#16a34a' }}>
                    Advance Paid: {formatInr(Number(booking.advancePaid))} ({booking.paymentMode})
                  </Text>
                  <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: '#dc2626' }}>
                    Balance Due: {formatInr(Number(booking.balanceDue))}
                  </Text>
                </View>

                <View style={{ gap: 2 }}>
                  <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#0284c7' }}>
                    Expected Delivery: {booking.expectedDeliveryDate ? formatDateDDMMYYYY(booking.expectedDeliveryDate) : 'TBD'} · Mode: {(booking.deliveryMethod || 'SELF_PICKUP').replace(/_/g, ' ')}
                  </Text>
                </View>

                {booking.orderValidDate ? (
                  <View style={{ backgroundColor: '#fef2f2', padding: 9, borderRadius: 8, borderWidth: 1, borderColor: '#fecaca' }}>
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#b91c1c' }}>
                      ⚠️ Order Valid Until: {formatDateDDMMYYYY(booking.orderValidDate)}
                    </Text>
                    <Text style={{ fontSize: 10.5, color: '#991b1b', marginTop: 2 }}>
                      If the farmer does not collect the order by {formatDateDDMMYYYY(booking.orderValidDate)}, the booking advance will be forfeited.
                    </Text>
                  </View>
                ) : null}
              </View>
            </ViewShot>
          </ScrollView>

          <TouchableOpacity
            style={[styles.primaryBtn, { marginTop: 10 }]}
            onPress={handleShareJpg}
            disabled={isExporting}
          >
            {isExporting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.primaryBtnText}>📤 Send / Save Booking JPG</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 14 },
  sheet: { width: '100%', maxWidth: 520, maxHeight: '90%', borderRadius: RADIUS.xl, borderWidth: 1, padding: 16 },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  sheetTitle: { fontSize: 16, fontFamily: FONT.extraBold },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { fontSize: 11.5, fontFamily: FONT.bold },
  miniLbl: { fontSize: 10, fontFamily: FONT.bold, color: '#64748b', marginBottom: 2 },
  input: { borderWidth: 1, borderRadius: RADIUS.sm, paddingHorizontal: 10, paddingVertical: 8, fontSize: 12.5, marginBottom: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.pill, borderWidth: 1, borderColor: '#cbd5e1' },
  chipActive: { backgroundColor: '#16a34a', borderColor: '#16a34a' },
  chipText: { fontSize: 11, fontFamily: FONT.bold, color: '#475569' },
  chipTextActive: { color: '#ffffff' },
  smallBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADIUS.sm },
  outlineBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderRadius: RADIUS.md, paddingVertical: 9 },
  primaryBtn: { backgroundColor: '#16a34a', borderRadius: RADIUS.md, paddingVertical: 12, alignItems: 'center' },
  primaryBtnText: { color: '#ffffff', fontSize: 13, fontFamily: FONT.extraBold },
  refBox: { borderWidth: 1, borderRadius: RADIUS.md, padding: 10 },
});
