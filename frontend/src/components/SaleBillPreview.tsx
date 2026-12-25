import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Image,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from '@/src/utils/haptics';
import * as Sharing from 'expo-sharing';
import * as Print from 'expo-print';
import ViewShot, { captureRef } from 'react-native-view-shot';
import { downloadFileToDevice, shareFileToApps } from '@/src/utils/shareOrDownload';
import { formatInr } from '@/src/utils/formatInr';
import { formatDateDDMMYYYY } from '@/src/utils/formatDate';
import { FONT, RADIUS } from '@/constants/theme';
import { useAppSettings } from '@/src/hooks/useAppSettings';
import { useAuth } from '@/src/store/auth-context';
import { resolveMediaUrl } from '@/src/api/client';
import { BrandLogo } from '@/src/components/BrandLogo';
import { useLanguage } from '@/src/store/language-context';

const DEFAULT_LOGO = require('@/assets/images/farmsking_logo_hd.png');

function getAssetUri(source: any): string | undefined {
  if (!source) return undefined;
  if (typeof source === 'string') return source;
  if (typeof source === 'number') {
    const resolved = Image.resolveAssetSource(source);
    return resolved?.uri;
  }
  if (typeof source === 'object' && source.uri) {
    return source.uri;
  }
  return undefined;
}

/** Converts any remote network logo image URL into a base64 Data URI so that view-shot and HTML canvas capture on both Web and Mobile devices include the logo 100% reliably in the exported JPG file without missing graphics or cross-origin drops. */
function useCaptureSafeImageUri(uri: string | undefined): string | undefined {
  const [dataUri, setDataUri] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!uri) {
      setDataUri(undefined);
      return;
    }
    if (uri.startsWith('data:') || uri.startsWith('file:')) {
      setDataUri(uri);
      return;
    }

    let cancelled = false;
    fetch(uri)
      .then((res) => res.blob())
      .then((blob) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          if (!cancelled && typeof reader.result === 'string') {
            setDataUri(reader.result);
          }
        };
        reader.readAsDataURL(blob);
      })
      .catch(() => {
        if (!cancelled) setDataUri(undefined);
      });

    return () => {
      cancelled = true;
    };
  }, [uri]);

  return dataUri;
}

const BUNDLED_BILL_LOGO_HD = require('@/assets/images/farmsking_logo_hd.png');

/** Super Admin's uploaded logo, falling back to the bundled FarmsKing HD brand logo. */
export function BillLogo({ size = 28 }: { size?: number }) {
  return <BrandLogo height={size} useHdQuality useFastBundledOnly dark={false} />;
}

/** Mask buyer mobile showing first 2 and last 3 digits with X in between (e.g. 98XXXXX210). */
function maskBuyerMobile(mobile?: string | null): string {
  if (!mobile) return '';
  const digits = mobile.replace(/\D/g, '');
  if (digits.length <= 5) return mobile;
  const clean10 = digits.length > 10 ? digits.slice(-10) : digits;
  const middleLen = Math.max(2, clean10.length - 5);
  return `${clean10.slice(0, 2)}${'X'.repeat(middleLen)}${clean10.slice(-3)}`;
}

/** Compact Brand Logo + Tagline below logo for bills & invoices */
function BillBrand() {
  return (
    <View style={billStyles.billBrandInlineRow}>
      <BillLogo size={26} />
      <Text style={billStyles.billBrandTagline} numberOfLines={1}>
        Smart Farming
      </Text>
    </View>
  );
}

const tap = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};

export interface SaleCartItem {
  id: string;
  cropId: string;
  cropName: string;
  unit: string;
  qty: number;
  rate: number;
  amount: number;
}

export interface SavedSaleInvoice {
  billNo: string;
  farmerName: string;
  farmerUpiId?: string;
  partyId?: string;
  partyName: string;
  partyMobile?: string;
  partyAddress?: string;
  isCash: boolean;
  amountReceivedMode?: 'CASH' | 'UPI';
  items: SaleCartItem[];
  totalItems: number;
  totalAmount: number;
  amountReceived: number;
  thisSaleBalance: number;
  previousBalance: number;
  netReceivable: number;
  date: string;
  time: string;
  discountAmount?: number;
  deliveryCharge?: number;
  notes?: string;
}

export interface PaymentReceiptData {
  receiptNo: string;
  receiverName: string;
  farmerMobile?: string | null;
  partyName: string;
  partyMobile?: string | null;
  partyAddress?: string | null;
  isReceived: boolean;
  paymentMode?: string;
  previousBalance: number;
  paymentAmount: number;
  netBalance: number;
  date: string;
  time: string;
}

const WORD_ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const WORD_TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitWords(n: number): string {
  if (n < 20) return WORD_ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return `${WORD_TENS[t]}${o ? ' ' + WORD_ONES[o] : ''}`;
}

function threeDigitWords(n: number): string {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  return `${h ? WORD_ONES[h] + ' Hundred' : ''}${h && rest ? ' ' : ''}${rest ? twoDigitWords(rest) : ''}`;
}

export function amountToWords(amount: number): string {
  const n = Math.round(amount);
  if (n <= 0) return 'Zero Rupees Only';
  const crore = Math.floor(n / 1e7);
  const lakh = Math.floor((n % 1e7) / 1e5);
  const thousand = Math.floor((n % 1e5) / 1e3);
  const hundred = n % 1000;
  const parts: string[] = [];
  if (crore) parts.push(`${threeDigitWords(crore)} Crore`);
  if (lakh) parts.push(`${threeDigitWords(lakh)} Lakh`);
  if (thousand) parts.push(`${threeDigitWords(thousand)} Thousand`);
  if (hundred) parts.push(threeDigitWords(hundred));
  return `Rupees ${parts.join(' ')} Only`;
}

export function BillPreview({ inv }: { inv: SavedSaleInvoice }) {
  const { user } = useAuth();
  const { tBill: t } = useLanguage();
  const { data: settings } = useAppSettings();
  const prevBal = Number(inv.previousBalance) || 0;
  const totalAmt = Number(inv.totalAmount) || 0;
  const rcvd = Number(inv.amountReceived) || 0;
  const discountVal = Number(inv.discountAmount) || 0;
  const deliveryVal = Number(inv.deliveryCharge) || 0;
  const rawSubtotal = (inv.items || []).reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const grossBal = prevBal + totalAmt;
  const netBal = inv.netReceivable !== undefined && !isNaN(Number(inv.netReceivable))
    ? Number(inv.netReceivable)
    : grossBal - rcvd;

  const farmerUpiId = (inv.farmerUpiId || user?.upiId || '').trim();
  const hasFarmerUpi = Boolean(farmerUpiId);
  const isNetPayable = netBal < 0; // Party has overpaid — we owe them money
  // QR: Only generate if farmer has registered their personal UPI ID in profile.
  // Otherwise, leave QR empty/blank without falling back to company/admin UPI.
  const upiPayUrl = hasFarmerUpi
    ? (isNetPayable
        ? `upi://pay?pa=${encodeURIComponent(farmerUpiId)}&pn=${encodeURIComponent(inv.farmerName || user?.name || 'Farmer')}&cu=INR`
        : `upi://pay?pa=${encodeURIComponent(farmerUpiId)}&pn=${encodeURIComponent(inv.farmerName || user?.name || 'Farmer')}&am=${netBal}&cu=INR`)
    : null;
  const qrCodeUri = upiPayUrl
    ? `https://api.qrserver.com/v1/create-qr-code/?size=600x600&margin=1&ecc=H&data=${encodeURIComponent(upiPayUrl)}`
    : null;
  const captureSafeQrUri = useCaptureSafeImageUri(qrCodeUri ?? undefined);
  const resolvedQrUri = Platform.OS === 'web' ? captureSafeQrUri : qrCodeUri;
  const totalQtyText = useMemo(() => {
    const qtyByUnit: Record<string, number> = {};
    inv.items.forEach((item) => {
      const u = item.unit || 'Units';
      qtyByUnit[u] = (qtyByUnit[u] || 0) + Number(item.qty || 0);
    });
    return Object.entries(qtyByUnit)
      .map(([unit, qty]) => `${qty} ${unit}`)
      .join(', ');
  }, [inv.items]);

  return (
    <View style={billStyles.billCard} collapsable={false}>
      {/* Top Emerald Metallic Line Accent */}
      <View style={billStyles.cardTopAccent} />

      {/* Unified Single Header Row: Bill No (Left) | Centered Logo + Tagline | Date (Right) */}
      <View style={billStyles.billHeaderRowUnified}>
        <View style={billStyles.headerMetaLeft}>
          <View style={billStyles.metaBadgePill}>
            <Text style={billStyles.billMetaLabel}>{t('refNoLabel', 'REF. NO.')}</Text>
            <Text style={billStyles.billMetaValue}>{inv.billNo}</Text>
          </View>
        </View>

        <View style={billStyles.headerCenterBrand}>
          <BillBrand />
        </View>

        <View style={billStyles.headerMetaRight}>
          <View style={[billStyles.metaBadgePill, { alignItems: 'flex-end' }]}>
            <Text style={billStyles.billMetaLabel}>{t('dateLabelCaps', 'DATE')}</Text>
            <Text style={billStyles.billMetaValue}>{formatDateDDMMYYYY(inv.date || new Date())}</Text>
          </View>
        </View>
      </View>

      {/* Official Title Banner */}
      <View style={billStyles.billTitleBanner}>
        <Text style={billStyles.billTitleBannerText}>🌾 {t('billTitle', 'CROP SALE BILL')} 🌾</Text>
      </View>

      {/* Farmer & Buyer Information Cards */}
      <View style={billStyles.billPartyRow}>
        <View style={[billStyles.billPartyBox, { borderColor: '#16a34a' }]}>
          <View style={[billStyles.billPartyHeader, { backgroundColor: '#16a34a' }]}>
            <Text style={billStyles.billPartyHeaderText}>{t('fromSeller', 'FROM (SELLER)')}</Text>
          </View>
          <View style={billStyles.billPartyBody}>
            <Text style={billStyles.billPartyLine}>
              {t('nameLabel', 'Name')}: <Text style={billStyles.billPartyLineBold}>{user?.farmName || inv.farmerName || user?.name}</Text>
            </Text>
            {(user?.farmMobile || user?.mobile) ? (
              <Text style={billStyles.billPartyLine}>
                {t('mobLabel', 'Mob')}: <Text style={billStyles.billPartyLineBold}>{user?.farmMobile || user?.mobile}</Text>
              </Text>
            ) : null}
            {user?.farmAddress ? (
              <Text style={billStyles.billPartyLine}>
                {t('addrLabel', 'Addr')}: <Text style={billStyles.billPartyLineBold}>{user.farmAddress}</Text>
              </Text>
            ) : user?.village || user?.district ? (
              <Text style={billStyles.billPartyLine}>
                {t('addrLabel', 'Addr')}: <Text style={billStyles.billPartyLineBold}>{[user?.village, user?.district].filter(Boolean).join(', ')}</Text>
              </Text>
            ) : null}
          </View>
        </View>

        <View style={[billStyles.billPartyBox, { borderColor: '#1e40af' }]}>
          <View style={[billStyles.billPartyHeader, { backgroundColor: '#1e40af' }]}>
            <Text style={billStyles.billPartyHeaderText}>{t('toBuyer', 'TO (BUYER)')}</Text>
          </View>
          <View style={billStyles.billPartyBody}>
            {inv.partyName ? (
              <Text style={billStyles.billPartyLine}>
                {t('nameLabel', 'Name')}: <Text style={billStyles.billPartyLineBold}>{inv.partyName}</Text>
              </Text>
            ) : null}
            <Text style={billStyles.billPartyLine}>
              {t('addrLabel', 'Addr')}: <Text style={billStyles.billPartyLineBold}>{String(inv.partyAddress || '').replace(/\[(BUYER|SUPPLIER|SERVICE|WORKER|OTHER)\]/gi, '').replace(/^\s*buyer\s*[:-]?\s*/i, '').trim() || '-'}</Text>
            </Text>
            {inv.partyMobile ? (
              <Text style={billStyles.billPartyLine}>
                {t('mobLabel', 'Mob')}: <Text style={billStyles.billPartyLineBold}>{maskBuyerMobile(inv.partyMobile)}</Text>
              </Text>
            ) : null}
          </View>
        </View>
      </View>

      {/* Itemized Sale Table */}
      <View style={billStyles.billTable}>
        <View style={[billStyles.billTableRow, billStyles.billTableHeaderRow]}>
          <Text style={[billStyles.billTableCell, billStyles.billTableHeaderCell, { flex: 0.4 }]}>{t('srCol', 'SR')}</Text>
          <Text style={[billStyles.billTableCell, billStyles.billTableHeaderCell, { flex: 1.8 }]}>{t('itemCol', 'ITEM')}</Text>
          <Text style={[billStyles.billTableCell, billStyles.billTableHeaderCell, { flex: 1, textAlign: 'right' }]}>{t('qtyCol', 'QTY')}</Text>
          <Text style={[billStyles.billTableCell, billStyles.billTableHeaderCell, { flex: 1, textAlign: 'right' }]}>{t('rateCol', 'RATE')}</Text>
          <Text style={[billStyles.billTableCell, billStyles.billTableHeaderCell, { flex: 1.3, textAlign: 'right' }]}>{t('amtCol', 'AMOUNT')}</Text>
        </View>
        {inv.items.map((item, idx) => (
          <View key={item.id || idx} style={[billStyles.billTableRow, idx % 2 === 1 && { backgroundColor: '#f8fafc' }]}>
            <Text style={[billStyles.billTableCell, { flex: 0.4 }]}>{idx + 1}</Text>
            <Text style={[billStyles.billTableCell, { flex: 1.8, fontFamily: FONT.bold }]}>{item.cropName}</Text>
            <Text style={[billStyles.billTableCell, { flex: 1, textAlign: 'right' }]}>
              {item.qty} {item.unit}
            </Text>
            <Text style={[billStyles.billTableCell, { flex: 1, textAlign: 'right' }]}>₹{item.rate}</Text>
            <Text style={[billStyles.billTableCell, { flex: 1.3, textAlign: 'right', fontFamily: FONT.bold }]}>{formatInr(item.amount)}</Text>
          </View>
        ))}

        <View style={[billStyles.billTableRow, billStyles.billTotalRow]}>
          <Text style={[billStyles.billTableCell, billStyles.billTotalLabel, { flex: 2.2 }]}>
            {inv.totalItems} ITEM(S)
          </Text>
          <Text style={[billStyles.billTableCell, billStyles.billTotalLabel, { flex: 1, textAlign: 'right', color: '#0f172a', fontSize: 10.5 }]}>
            {totalQtyText}
          </Text>
          <View style={{ flex: 1 }} />
          <Text style={[billStyles.billTableCell, billStyles.billTotalLabel, { flex: 1.3, textAlign: 'right', color: '#15803d', fontSize: 12 }]}>
            {formatInr(rawSubtotal)}
          </Text>
        </View>
      </View>

      {/* Discount, Delivery & Net Amount Calculation Card */}
      {(discountVal > 0 || deliveryVal > 0 || (inv.notes && inv.notes.trim())) ? (
        <View style={{ backgroundColor: '#f8fafc', padding: 10, borderRadius: 8, borderWidth: 1, borderColor: '#cbd5e1', marginBottom: 10 }}>
          {(discountVal > 0 || deliveryVal > 0) ? (
            <View style={{ marginBottom: inv.notes && inv.notes.trim() ? 8 : 0 }}>
              {/* Upper Row: Headings */}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#cbd5e1', paddingBottom: 5, marginBottom: 6 }}>
                <Text style={{ flex: 1.2, fontSize: 9.5, color: '#475569', fontFamily: FONT.bold }}>Sale Amount</Text>
                {discountVal > 0 && (
                  <Text style={{ flex: 1, fontSize: 9.5, color: '#dc2626', fontFamily: FONT.bold, textAlign: 'center' }}>(-) Discount</Text>
                )}
                {deliveryVal > 0 && (
                  <Text style={{ flex: 1, fontSize: 9.5, color: '#2563eb', fontFamily: FONT.bold, textAlign: 'center' }}>(+) Delivery</Text>
                )}
                <Text style={{ flex: 1.3, fontSize: 9.5, color: '#15803d', fontFamily: FONT.extraBold, textAlign: 'right' }}>Net Sale Amount</Text>
              </View>

              {/* Lower Row: Values in single row! */}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={{ flex: 1.2, fontSize: 11, color: '#0f172a', fontFamily: FONT.bold }}>{formatInr(rawSubtotal)}</Text>
                {discountVal > 0 && (
                  <Text style={{ flex: 1, fontSize: 11, color: '#dc2626', fontFamily: FONT.bold, textAlign: 'center' }}>-₹{discountVal.toLocaleString('en-IN')}</Text>
                )}
                {deliveryVal > 0 && (
                  <Text style={{ flex: 1, fontSize: 11, color: '#2563eb', fontFamily: FONT.bold, textAlign: 'center' }}>+₹{deliveryVal.toLocaleString('en-IN')}</Text>
                )}
                <Text style={{ flex: 1.3, fontSize: 12.5, color: '#15803d', fontFamily: FONT.extraBold, textAlign: 'right' }}>{formatInr(totalAmt)}</Text>
              </View>
            </View>
          ) : null}

          {/* Remarks / Notes (if present) */}
          {inv.notes && inv.notes.trim() ? (
            <View style={{ borderTopWidth: (discountVal > 0 || deliveryVal > 0) ? 1 : 0, borderTopColor: '#cbd5e1', paddingTop: (discountVal > 0 || deliveryVal > 0) ? 6 : 0, marginTop: (discountVal > 0 || deliveryVal > 0) ? 6 : 0 }}>
              <Text style={{ fontSize: 9.5, color: '#475569', fontFamily: FONT.bold }}>
                📝 REMARKS / NOTES: <Text style={{ fontFamily: FONT.medium, color: '#0f172a' }}>{inv.notes.trim()}</Text>
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Cash Sale Payment Summary Box OR Credit Party Account Statement */}
      <View style={billStyles.billBottomRow}>
        {inv.isCash ? (
          <View style={[billStyles.billSummaryBox, { borderColor: '#bbf7d0', backgroundColor: '#f0fdf4' }]}>
            <View style={[billStyles.billSummaryHeaderRow, { borderBottomColor: '#bbf7d0' }]}>
              <Text style={[billStyles.billSummaryTitle, { color: '#15803d' }]}>💵 {t('cashSummary', 'CASH SUMMARY')}</Text>
            </View>
            <View style={billStyles.billSummaryLine}>
              <Text style={billStyles.billSummaryLabel}>{t('totalBillAmt', 'Bill Total')}</Text>
              <Text style={billStyles.billSummaryValue}>{formatInr(totalAmt)}</Text>
            </View>
            <View style={billStyles.billSummaryLine}>
              <Text style={billStyles.billSummaryLabel}>
                {t('cashReceivedLabel', 'Cash Received')} {inv.amountReceivedMode ? `(${inv.amountReceivedMode})` : '(Cash)'}
              </Text>
              <Text style={[billStyles.billSummaryValue, { color: '#16a34a', fontFamily: FONT.bold }]}>{formatInr(totalAmt)}</Text>
            </View>
            <View style={[billStyles.billSummaryLine, billStyles.billSummaryNetLine, { borderTopColor: '#bbf7d0' }]}>
              <Text style={[billStyles.billSummaryNetLabel, { color: '#15803d' }]}>{t('remainingBalance', 'BALANCE')}</Text>
              <Text style={[billStyles.billSummaryNetValue, { color: '#16a34a' }]}>₹0</Text>
            </View>
          </View>
        ) : (
          <View style={billStyles.billSummaryBox}>
            <View style={billStyles.billSummaryHeaderRow}>
              <Text style={billStyles.billSummaryTitle}>📊 {t('partyStatementTitle', 'ACCOUNT STATEMENT')}</Text>
            </View>
            <View style={billStyles.billSummaryLine}>
              <Text style={billStyles.billSummaryLabel}>{t('prevBalance', 'Prev. Balance')}</Text>
              <Text style={billStyles.billSummaryValue}>{formatInr(prevBal)}</Text>
            </View>
            <View style={billStyles.billSummaryLine}>
              <Text style={billStyles.billSummaryLabel}>{t('currBillTotal', '+ Current Bill')}</Text>
              <Text style={billStyles.billSummaryValue}>{formatInr(totalAmt)}</Text>
            </View>
            <View style={billStyles.billSummaryLine}>
              <Text style={billStyles.billSummaryLabel}>{t('grossBal', 'Gross Balance')}</Text>
              <Text style={billStyles.billSummaryValue}>{formatInr(grossBal)}</Text>
            </View>
            <View style={billStyles.billSummaryLine}>
              <Text style={billStyles.billSummaryLabel}>
                (-) {t('receivedOnly', 'Received')} {rcvd > 0 ? `(${inv.amountReceivedMode || 'Cash'})` : ''}
              </Text>
              <Text style={[billStyles.billSummaryValue, { color: '#dc2626' }]}>{formatInr(rcvd)}</Text>
            </View>
            <View style={[billStyles.billSummaryLine, billStyles.billSummaryNetLine, isNetPayable && { borderTopColor: '#fecaca', backgroundColor: '#fef2f2' }]}>
              <Text style={[billStyles.billSummaryNetLabel, isNetPayable && { color: '#dc2626' }]}>
                {isNetPayable ? t('netPayableBal', 'PAYABLE BALANCE') : t('netDueBal', 'DUE BALANCE')}
              </Text>
              <Text style={[billStyles.billSummaryNetValue, isNetPayable && { color: '#dc2626' }]}>
                {isNetPayable ? `- ${formatInr(Math.abs(netBal))}` : formatInr(netBal)}
              </Text>
            </View>
          </View>
        )}
      </View>

      {/* Side-by-Side Bottom Cards: UPI QR (Left, Credit only) | Amount in Words */}
      <View style={billStyles.billBottomTwoCardsRow}>
        {/* Left: UPI QR Code Box - Hidden for Cash Sales */}
        {!inv.isCash ? (
          <View style={[billStyles.billUpiQrBoxLeft, isNetPayable && { borderColor: '#fecaca', backgroundColor: '#fef2f2' }]}>
            <View style={{ flex: 1, justifyContent: 'center', gap: 1 }}>
              <Text style={[billStyles.billUpiTitle, isNetPayable && { color: '#dc2626' }]}>
                {hasFarmerUpi ? (isNetPayable ? '↩️ Pay via UPI' : '📲 Pay via UPI') : 'Payment Details'}
              </Text>
              <Text style={[billStyles.billUpiAmtText, isNetPayable && { color: '#dc2626' }]}>
                {isNetPayable ? 'Net Payable:' : 'Net Receivable:'}
              </Text>
              <Text style={{ fontFamily: FONT.extraBold, color: isNetPayable ? '#dc2626' : '#15803d', fontSize: 11.5 }}>
                {isNetPayable ? `- ${formatInr(Math.abs(netBal))}` : formatInr(netBal)}
              </Text>
            </View>
            <View style={billStyles.billQrWrapper}>
              {resolvedQrUri ? (
                <Image source={{ uri: resolvedQrUri }} style={billStyles.billQrImage} resizeMode="contain" />
              ) : (
                <View style={[billStyles.billQrImage, { borderWidth: 1, borderColor: '#cbd5e1', borderStyle: 'dashed', borderRadius: 4, backgroundColor: '#f8fafc', alignItems: 'center', justifyContent: 'center' }]}>
                  <Text style={{ fontSize: 7, fontFamily: FONT.semiBold, color: '#94a3b8', textAlign: 'center' }}>No UPI</Text>
                </View>
              )}
            </View>
          </View>
        ) : null}

        {/* Right: Amount in Words Box (Full width on Cash Sale) */}
        <View style={[billStyles.billWordsBoxRight, inv.isCash && { flex: 1 }]}>
          <Text style={billStyles.billWordsLabel}>AMOUNT IN WORDS</Text>
          <Text style={billStyles.billWordsValue} numberOfLines={2}>{amountToWords(inv.isCash ? totalAmt : (netBal !== 0 ? netBal : totalAmt))}</Text>
        </View>
      </View>

      {/* Professional Footer & Stamp Signatory */}
      <View style={billStyles.billFooterRow}>
        <View style={{ flex: 1.5, gap: 2 }}>
          <Text style={billStyles.billFooterThanks}>🌾 Thank you for your business! 🌾</Text>
          <Text style={billStyles.billFooterTerms}>
            Computer generated verified bill · FarmsKing Platform.
          </Text>
        </View>
        <View style={billStyles.signatoryBox}>
          <Text style={billStyles.signatorySignature} numberOfLines={1}>
            {inv.farmerName || user?.name || 'Farmer'}
          </Text>
          <View style={billStyles.signatoryLine} />
          <Text style={billStyles.signatoryText}>Farmer</Text>
        </View>
      </View>
    </View>
  );
}

export function PaymentReceiptPreview({ inv }: { inv: PaymentReceiptData }) {
  const { user } = useAuth();
  const { tBill: t } = useLanguage();
  const displayReceiptNo = inv.receiptNo && inv.receiptNo.trim() && inv.receiptNo.trim() !== '—'
    ? inv.receiptNo.trim()
    : 'RCT-0001';
  const displayDate = formatDateDDMMYYYY(inv.date || new Date());
  const farmerDisplayMobile = maskBuyerMobile(inv.farmerMobile || user?.farmMobile || user?.mobile);
  const partyDisplayMobile = maskBuyerMobile(inv.partyMobile);
  const cleanPartyAddr = String(inv.partyAddress || '')
    .replace(/\[(BUYER|SUPPLIER|SERVICE|WORKER|OTHER)\]/gi, '')
    .replace(/^\s*buyer\s*[:-]?\s*/i, '')
    .trim();

  const prevBal = Number(inv.previousBalance) || 0;
  const paidAmt = Number(inv.paymentAmount) || 0;
  const netBal = Number(inv.netBalance) || 0;
  const isSettled = Math.abs(netBal) < 0.01;
  const isNetPayable = netBal < -0.01;
  const accentColor = inv.isReceived ? '#16a34a' : '#dc2626';

  return (
    <View style={billStyles.billCard} collapsable={false}>
      {/* Top Metallic Line Accent */}
      <View style={[billStyles.cardTopAccent, { backgroundColor: accentColor }]} />

      {/* Unified Single Header Row: Receipt No (Left) | Centered Logo + Tagline | Date (Right) */}
      <View style={billStyles.billHeaderRowUnified}>
        <View style={billStyles.headerMetaLeft}>
          <View style={billStyles.metaBadgePill}>
            <Text style={billStyles.billMetaLabel}>{t('refNoLabel', 'REF. NO.')}</Text>
            <Text style={billStyles.billMetaValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
              {displayReceiptNo}
            </Text>
          </View>
        </View>

        <View style={billStyles.headerCenterBrand}>
          <BillBrand />
        </View>

        <View style={billStyles.headerMetaRight}>
          <View style={[billStyles.metaBadgePill, { alignItems: 'flex-end' }]}>
            <Text style={billStyles.billMetaLabel}>{t('dateLabelCaps', 'DATE')}</Text>
            <Text style={billStyles.billMetaValue} numberOfLines={1}>
              {displayDate}
            </Text>
          </View>
        </View>
      </View>

      {/* Compact Title Banner */}
      <View style={[billStyles.billTitleBanner, { backgroundColor: inv.isReceived ? '#15803d' : '#dc2626', paddingVertical: 5, marginBottom: 6 }]}>
        <Text style={billStyles.billTitleBannerText}>
          {inv.isReceived ? `💰 ${t('receiptTitle', 'PAYMENT RECEIPT')}` : `💸 ${t('voucherTitle', 'PAYMENT VOUCHER')}`}
        </Text>
      </View>

      {/* Farmer & Party Information Cards */}
      <View style={[billStyles.billPartyRow, { marginBottom: 6 }]}>
        <View style={[billStyles.billPartyBox, { borderColor: '#16a34a' }]}>
          <View style={[billStyles.billPartyHeader, { backgroundColor: '#16a34a', paddingVertical: 4 }]}>
            <Text style={billStyles.billPartyHeaderText}>
              {inv.isReceived ? t('receivedBy', 'RECEIVED BY') : t('paidBy', 'PAID BY')}
            </Text>
          </View>
          <View style={[billStyles.billPartyBody, { padding: 6, gap: 2 }]}>
            <Text style={billStyles.billPartyLine} numberOfLines={1}>
              <Text style={billStyles.billPartyLineBold}>{user?.farmName || inv.receiverName || user?.name || 'Farmer'}</Text>
            </Text>
            {farmerDisplayMobile ? (
              <Text style={billStyles.billPartyLine}>
                {t('mobLabel', 'Mob')}: <Text style={billStyles.billPartyLineBold}>{farmerDisplayMobile}</Text>
              </Text>
            ) : null}
            {user?.farmAddress ? (
              <Text style={billStyles.billPartyLine} numberOfLines={2}>
                {t('addrLabel', 'Addr')}: <Text style={billStyles.billPartyLineBold}>{user.farmAddress}</Text>
              </Text>
            ) : user?.village || user?.district ? (
              <Text style={billStyles.billPartyLine} numberOfLines={1}>
                {t('addrLabel', 'Addr')}: <Text style={billStyles.billPartyLineBold}>{[user?.village, user?.district].filter(Boolean).join(', ')}</Text>
              </Text>
            ) : null}
          </View>
        </View>

        <View style={[billStyles.billPartyBox, { borderColor: '#1e40af' }]}>
          <View style={[billStyles.billPartyHeader, { backgroundColor: '#1e40af', paddingVertical: 4 }]}>
            <Text style={billStyles.billPartyHeaderText}>
              {inv.isReceived ? t('receivedFrom', 'RECEIVED FROM') : t('paidTo', 'PAID TO')}
            </Text>
          </View>
          <View style={[billStyles.billPartyBody, { padding: 6, gap: 2 }]}>
            <Text style={billStyles.billPartyLine} numberOfLines={1}>
              <Text style={billStyles.billPartyLineBold}>{inv.partyName || '-'}</Text>
            </Text>
            {partyDisplayMobile ? (
              <Text style={billStyles.billPartyLine}>
                {t('mobLabel', 'Mob')}: <Text style={billStyles.billPartyLineBold}>{partyDisplayMobile}</Text>
              </Text>
            ) : null}
            {cleanPartyAddr ? (
              <Text style={billStyles.billPartyLine} numberOfLines={2}>
                {t('addrLabel', 'Addr')}: <Text style={billStyles.billPartyLineBold}>{cleanPartyAddr}</Text>
              </Text>
            ) : null}
          </View>
        </View>
      </View>

      {/* Compact Account & Payment Summary */}
      <View style={[billStyles.billSummaryBox, { marginBottom: 6 }]}>
        <View style={[billStyles.billSummaryHeaderRow, { paddingVertical: 4 }]}>
          <Text style={billStyles.billSummaryTitle}>{t('paymentSummaryTitle', 'PAYMENT SUMMARY')}</Text>
        </View>

        <View style={[billStyles.billSummaryLine, { paddingVertical: 5 }]}>
          <Text style={billStyles.billSummaryLabel}>
            {prevBal < 0
              ? t('prevBalPayable', 'Prev. Bal (Payable)')
              : prevBal > 0
                ? t('prevBalDue', 'Prev. Bal (Due)')
                : t('prevBalance', 'Prev. Balance')}
          </Text>
          <Text style={[billStyles.billSummaryValue, prevBal < 0 && { color: '#dc2626' }]}>
            {prevBal < 0 ? `- ${formatInr(Math.abs(prevBal))}` : formatInr(prevBal)}
          </Text>
        </View>

        <View style={[billStyles.billSummaryLine, { paddingVertical: 5 }]}>
          <Text style={billStyles.billSummaryLabel}>
            {inv.isReceived
              ? `(-) ${t('receivedOnly', 'Received')}`
              : prevBal < 0
                ? `(-) ${t('paidOnly', 'Paid')}`
                : `(+) ${t('paidOnly', 'Paid')}`}
            {inv.paymentMode ? ` (${inv.paymentMode})` : ''}
          </Text>
          <Text style={[billStyles.billSummaryValue, { color: inv.isReceived ? '#16a34a' : '#dc2626' }]}>
            {inv.isReceived || prevBal < 0 ? `- ${formatInr(paidAmt)}` : `+ ${formatInr(paidAmt)}`}
          </Text>
        </View>

        <View
          style={[
            billStyles.billSummaryLine,
            billStyles.billSummaryNetLine,
            isSettled && { borderTopColor: '#bbf7d0', backgroundColor: '#f0fdf4' },
            isNetPayable && { borderTopColor: '#fecaca', backgroundColor: '#fef2f2' },
          ]}
        >
          <Text
            style={[
              billStyles.billSummaryNetLabel,
              isSettled && { color: '#15803d' },
              isNetPayable && { color: '#dc2626' },
            ]}
          >
            {isSettled
              ? t('balanceSettled', 'SETTLED')
              : isNetPayable
                ? t('netPayableBal', 'PAYABLE BALANCE')
                : t('netDueBal', 'DUE BALANCE')}
          </Text>
          <Text
            style={[
              billStyles.billSummaryNetValue,
              isSettled && { color: '#15803d' },
              isNetPayable && { color: '#dc2626' },
            ]}
          >
            {isSettled ? '₹0' : isNetPayable ? `- ${formatInr(Math.abs(netBal))}` : formatInr(netBal)}
          </Text>
        </View>
      </View>

      {/* Amount in Words */}
      <View style={[billStyles.billWordsBoxRight, { flex: undefined, marginBottom: 6, padding: 6 }]}>
        <Text style={billStyles.billWordsLabel}>{t('inWords', 'IN WORDS')}</Text>
        <Text style={billStyles.billWordsValue}>{amountToWords(paidAmt)}</Text>
      </View>

      {/* Professional Footer & Signatory */}
      <View style={billStyles.billFooterRow}>
        <View style={{ flex: 1.5, gap: 1 }}>
          <Text style={billStyles.billFooterThanks}>🌾 {t('thankYouShort', 'Thank you!')}</Text>
          <Text style={billStyles.billFooterTerms}>
            {t('verifiedReceiptFooter', 'Verified receipt · FarmsKing')}{inv.time ? ` · ${inv.time}` : ''}
          </Text>
        </View>
        <View style={billStyles.signatoryBox}>
          <Text style={billStyles.signatorySignature} numberOfLines={1}>
            {inv.receiverName || user?.name || 'Farmer'}
          </Text>
          <View style={billStyles.signatoryLine} />
          <Text style={billStyles.signatoryText}>Farmer</Text>
        </View>
      </View>
    </View>
  );
}

/** Shared imperative capture + share/download-as-JPG for whatever is currently mounted inside the returned ref.
 * Auto-saves a temporary cached copy on device/web system temporary files when previewed.
 */
export function useShareBillAsJpg() {
  const billShotRef = useRef<any>(null);
  const [isSharingBill, setIsSharingBill] = useState(false);
  const [tempCachedUri, setTempCachedUri] = useState<string | null>(null);

  /** Auto-saves the rendered bill view to system/mobile temporary files */
  const autoSaveTempPreview = async () => {
    if (!billShotRef.current) return;
    try {
      const uri = await captureRef(billShotRef, {
        format: 'jpg',
        quality: 1.0,
        result: Platform.OS === 'web' ? 'data-uri' : 'tmpfile',
      });
      setTempCachedUri(uri);
    } catch (err) {
      // Silent cache fill
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      autoSaveTempPreview();
    }, 500);
    return () => clearTimeout(timer);
  }, []);

  const shareInvoiceAsJpg = async (fileName?: string) => {
    if (!billShotRef.current) return;
    tap();
    setIsSharingBill(true);
    try {
      // High Definition 1.0 Quality Capture
      const uri = await captureRef(billShotRef, {
        format: 'jpg',
        quality: 1.0,
        result: Platform.OS === 'web' ? 'data-uri' : 'tmpfile',
      });
      setTempCachedUri(uri);

      const rawName = fileName || 'bill';
      const cleanFileName = rawName.toLowerCase().endsWith('.jpg') ? rawName : `${rawName}.jpg`;

      if (Platform.OS !== 'web') {
        try {
          const MediaLibrary = require('expo-media-library');
          if (MediaLibrary?.requestPermissionsAsync && MediaLibrary?.saveToLibraryAsync) {
            const perm = await MediaLibrary.requestPermissionsAsync(true);
            if (perm?.granted) {
              await MediaLibrary.saveToLibraryAsync(uri);
              Alert.alert('Saved to Phone', `${cleanFileName} has been saved to your phone gallery.`);
              return;
            }
          }
        } catch {
          // Fall back to system share sheet if MediaLibrary is unavailable
        }
      }

      await downloadFileToDevice(uri, cleanFileName, 'image/jpeg');
    } catch {
      Alert.alert('Bill Not Shared', 'Could not generate the HD bill image. Please try again.');
    } finally {
      setIsSharingBill(false);
    }
  };

  const shareInvoiceAsPdf = async (inv?: SavedSaleInvoice, fileName?: string) => {
    if (!inv) return;
    tap();
    setIsSharingBill(true);
    try {
      await exportBillAsPdf(inv, fileName);
    } catch (err: any) {
      console.error('PDF export failed:', err);
      Alert.alert('PDF Export Failed', 'Could not generate PDF bill. Please try again.');
    } finally {
      setIsSharingBill(false);
    }
  };

  const shareInvoiceDirect = async (inv?: SavedSaleInvoice, fileName?: string) => {
    if (!billShotRef.current) return;
    tap();
    setIsSharingBill(true);
    try {
      const uri = await captureRef(billShotRef, {
        format: 'jpg',
        quality: 1.0,
        result: Platform.OS === 'web' ? 'data-uri' : 'tmpfile',
      });
      setTempCachedUri(uri);

      const rawName = fileName || (inv?.billNo ? `Bill-${inv.billNo}` : 'bill');
      const cleanFileName = rawName.toLowerCase().endsWith('.jpg') ? rawName : `${rawName}.jpg`;
      const summaryText = inv
        ? `FarmsKing Sale Ref. No. ${inv.billNo}\nBuyer: ${inv.partyName || '-'}\nCrop: ${(inv as any).cropName || '-'}\nNet Amount: Rs ${Number(inv.netReceivable || inv.totalAmount || 0).toLocaleString('en-IN')}`
        : `FarmsKing Sale Bill (${cleanFileName})`;

      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && (navigator as any).share) {
        try {
          const resp = await fetch(uri);
          const blob = await resp.blob();
          const file = new File([blob], cleanFileName, { type: 'image/jpeg' });
          if ((navigator as any).canShare && (navigator as any).canShare({ files: [file] })) {
            await (navigator as any).share({
              title: cleanFileName,
              text: summaryText,
              files: [file],
            });
            return;
          }
          await (navigator as any).share({ title: cleanFileName, text: summaryText });
          return;
        } catch (webShareErr: any) {
          if (webShareErr?.name === 'AbortError') return;
        }
      }

      await shareFileToApps(uri, cleanFileName, 'image/jpeg', summaryText, `Share ${cleanFileName}`);
    } catch {
      Alert.alert('Bill Not Shared', 'Could not share the bill right now. Please try again.');
    } finally {
      setIsSharingBill(false);
    }
  };

  return { billShotRef, isSharingBill, tempCachedUri, autoSaveTempPreview, shareInvoiceAsJpg, shareInvoiceAsPdf, shareInvoiceDirect };
}

async function fetchAsBase64DataUri(url?: string | null): Promise<string | null> {
  if (!url) return null;
  if (url.startsWith('data:')) return url;
  try {
    const res = await fetch(url);
    const blob = await res.blob();
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result);
        } else {
          resolve(null);
        }
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/** Generates clean PDF bill file and opens Print/Download/Share dialog */
export async function exportBillAsPdf(inv: SavedSaleInvoice, fileName?: string, appSettings?: any, user?: any) {
  const discountVal = Number(inv.discountAmount) || 0;
  const deliveryVal = Number(inv.deliveryCharge) || 0;
  const rawSubtotal = (inv.items || []).reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const appName = appSettings?.appName || 'FarmsKing';
  const tagline = 'Smart Farming';
  const logoUrl = appSettings?.logoUrl || user?.photoUrl;
  const resolvedLogoUrl = logoUrl ? resolveMediaUrl(logoUrl) : null;
  const logoBase64 = await fetchAsBase64DataUri(resolvedLogoUrl);

  const logoHtml = logoBase64
    ? `<img src="${logoBase64}" style="width:42px; height:42px; border-radius:8px; object-fit:contain; vertical-align:middle;" />`
    : `<div style="width:42px; height:42px; border-radius:10px; background:linear-gradient(135deg, #15803d, #16a34a); display:inline-flex; align-items:center; justify-content:center; color:#ffffff; font-size:22px; font-weight:bold; vertical-align:middle;">👑</div>`;

  const itemsRows = inv.items
    .map(
      (item, idx) => `
      <tr>
        <td style="padding: 8px; border-bottom: 1px solid #e2e8f0; font-size: 12px;">${idx + 1}</td>
        <td style="padding: 8px; border-bottom: 1px solid #e2e8f0; font-size: 12px; font-weight: 700;">${item.cropName}</td>
        <td style="padding: 8px; border-bottom: 1px solid #e2e8f0; font-size: 12px; text-align: center;">${item.qty} ${item.unit}</td>
        <td style="padding: 8px; border-bottom: 1px solid #e2e8f0; font-size: 12px; text-align: right;">₹${item.rate}</td>
        <td style="padding: 8px; border-bottom: 1px solid #e2e8f0; font-size: 12px; text-align: right; font-weight: 700; color: #15803d;">₹${item.amount.toLocaleString('en-IN')}</td>
      </tr>
    `
    )
    .join('');

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>Sale Bill ${inv.billNo}</title>
        <style>
          @page {
            size: A4 portrait;
            margin: 12mm 15mm;
          }
          body {
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            margin: 0;
            padding: 0;
            color: #0f172a;
            background: #ffffff;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .bill-card {
            width: 100%;
            box-sizing: border-box;
            border: 1.5px solid #cbd5e1;
            border-radius: 12px;
            padding: 24px;
            background: #ffffff;
          }
          .header-row {
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-bottom: 2px solid #e2e8f0;
            padding-bottom: 12px;
            margin-bottom: 14px;
          }
          .brand-wrap {
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 2px;
            text-align: center;
          }
          .brand-title {
            font-size: 22px;
            font-weight: 800;
            color: #15803d;
            margin: 0;
            letter-spacing: -0.3px;
          }
          .brand-sub {
            font-size: 11px;
            color: #64748b;
            margin: 1px 0 0 0;
          }
          .banner {
            background: #15803d;
            color: #ffffff;
            font-size: 13px;
            font-weight: 800;
            text-align: center;
            padding: 6px 20px;
            border-radius: 20px;
            width: fit-content;
            margin: 12px auto 16px auto;
            letter-spacing: 0.5px;
          }
          .party-grid {
            display: flex;
            gap: 14px;
            margin-bottom: 16px;
          }
          .party-box {
            flex: 1;
            border: 1px solid #cbd5e1;
            border-radius: 8px;
            overflow: hidden;
            background: #ffffff;
          }
          .party-header {
            background: #16a34a;
            color: #ffffff;
            font-size: 11px;
            font-weight: 800;
            padding: 6px 10px;
            letter-spacing: 0.4px;
          }
          .party-header.buyer {
            background: #0284c7;
          }
          .party-body {
            padding: 10px;
            font-size: 12px;
            line-height: 18px;
            color: #334155;
          }
          .items-table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 16px;
            border: 1px solid #cbd5e1;
            border-radius: 8px;
            overflow: hidden;
          }
          .items-table th {
            background: #334155;
            color: #ffffff;
            font-size: 11px;
            font-weight: 700;
            padding: 9px;
            text-align: left;
          }
          .summary-box {
            border: 1.5px solid #ddd6fe;
            background: #fcfbfe;
            border-radius: 8px;
            padding: 12px;
            margin-bottom: 16px;
          }
          .summary-line {
            display: flex;
            justify-content: space-between;
            font-size: 12px;
            padding: 3px 0;
            color: #334155;
          }
          .summary-net {
            border-top: 1.5px solid #c4b5fd;
            background: #f3e8ff;
            padding: 8px 10px;
            margin-top: 6px;
            border-radius: 4px;
            font-weight: 800;
            color: #5b21b6;
            font-size: 14px;
          }
          .footer {
            text-align: center;
            font-size: 11px;
            color: #64748b;
            margin-top: 20px;
            border-top: 1px solid #e2e8f0;
            padding-top: 12px;
          }
        </style>
      </head>
      <body>
        <div class="bill-card">
          <div class="header-row">
            <div>
              <div style="font-size: 9px; color: #94a3b8; font-weight: 700; letter-spacing: 0.3px;">REF. NO.</div>
              <div style="font-size: 13px; color: #0f172a; font-weight: 800;">${inv.billNo}</div>
            </div>
            <div class="brand-wrap">
              ${logoHtml}
              <div class="brand-sub">${tagline}</div>
            </div>
            <div style="text-align: right;">
              <div style="font-size: 9px; color: #94a3b8; font-weight: 700; letter-spacing: 0.3px;">DATE</div>
              <div style="font-size: 12px; color: #0f172a; font-weight: 700;">${inv.date}</div>
            </div>
          </div>

          <div class="banner">📑 SALE INVOICE / CROP BILL</div>

          <div class="party-grid">
            <div class="party-box">
              <div class="party-header">👨‍🌾 SELLER (FARMER)</div>
              <div class="party-body">
                <strong>${user?.farmName || inv.farmerName || user?.name}</strong><br/>
                ${(user?.farmMobile || user?.mobile) ? `Mobile: ${user?.farmMobile || user?.mobile}<br/>` : ''}
                ${(user?.farmAddress || user?.village) ? `Address: ${user?.farmAddress || [user?.village, user?.district, user?.state].filter(Boolean).join(', ')}<br/>` : ''}
              </div>
            </div>
            <div class="party-box">
              <div class="party-header buyer">TO (BUYER)</div>
              <div class="party-body">
                <strong>${inv.partyName || 'Cash Sale'}</strong><br/>
                Address: ${inv.partyAddress || '-'}<br/>
                ${inv.partyMobile ? `Mobile: ${maskBuyerMobile(inv.partyMobile)}<br/>` : ''}
              </div>
            </div>
          </div>

          <table class="items-table">
            <thead>
              <tr>
                <th style="width: 28px;">#</th>
                <th>CROP / ITEM</th>
                <th style="text-align: center;">QTY</th>
                <th style="text-align: right;">RATE</th>
                <th style="text-align: right;">AMOUNT</th>
              </tr>
            </thead>
            <tbody>
              ${itemsRows}
              <tr style="background: #f0fdf4; font-weight: 800;">
                <td colspan="4" style="text-align: right; padding: 8px; font-size: 12px;">ITEMS TOTAL:</td>
                <td style="text-align: right; padding: 8px; color: #15803d; font-size: 13px;">₹${rawSubtotal.toLocaleString('en-IN')}</td>
              </tr>
            </tbody>
          </table>

          ${(discountVal > 0 || deliveryVal > 0 || (inv.notes && inv.notes.trim())) ? `
            <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px; margin-bottom: 14px;">
              ${(discountVal > 0 || deliveryVal > 0) ? `
                <div style="margin-bottom: ${inv.notes && inv.notes.trim() ? '8px' : '0'};">
                  <table style="width: 100%; border-collapse: collapse; font-size: 11px;">
                    <thead>
                      <tr style="border-bottom: 1px solid #cbd5e1; color: #475569; font-weight: 700;">
                        <th style="text-align: left; padding-bottom: 4px; font-size: 10px;">Sale Amount</th>
                        ${discountVal > 0 ? `<th style="text-align: center; padding-bottom: 4px; color: #dc2626; font-size: 10px;">(-) Discount</th>` : ''}
                        ${deliveryVal > 0 ? `<th style="text-align: center; padding-bottom: 4px; color: #2563eb; font-size: 10px;">(+) Delivery</th>` : ''}
                        <th style="text-align: right; padding-bottom: 4px; color: #15803d; font-weight: 800; font-size: 10px;">Net Sale Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td style="text-align: left; padding-top: 6px; font-weight: 700; color: #0f172a; font-size: 12px;">₹${rawSubtotal.toLocaleString('en-IN')}</td>
                        ${discountVal > 0 ? `<td style="text-align: center; padding-top: 6px; font-weight: 700; color: #dc2626; font-size: 12px;">-₹${discountVal.toLocaleString('en-IN')}</td>` : ''}
                        ${deliveryVal > 0 ? `<td style="text-align: center; padding-top: 6px; font-weight: 700; color: #2563eb; font-size: 12px;">+₹${deliveryVal.toLocaleString('en-IN')}</td>` : ''}
                        <td style="text-align: right; padding-top: 6px; font-weight: 800; color: #15803d; font-size: 13px;">₹${inv.totalAmount.toLocaleString('en-IN')}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              ` : ''}
              ${inv.notes && inv.notes.trim() ? `
                <div style="border-top: ${discountVal > 0 || deliveryVal > 0 ? '1px solid #e2e8f0' : 'none'}; padding-top: 6px; margin-top: 6px; font-size: 11px; color: #334155;">
                  <strong>📝 Remarks / Notes:</strong> ${inv.notes.trim()}
                </div>
              ` : ''}
            </div>
          ` : ''}

          <div class="summary-box">
            <div class="summary-line">
              <span>Sale Total Amount</span>
              <strong>₹${inv.totalAmount.toLocaleString('en-IN')}</strong>
            </div>
            <div class="summary-line">
              <span>Amount Received / Paid ${inv.amountReceivedMode ? `(${inv.amountReceivedMode})` : ''}</span>
              <strong style="color: #16a34a;">₹${inv.amountReceived.toLocaleString('en-IN')}</strong>
            </div>
            <div class="summary-line">
              <span>${Number(inv.previousBalance) < 0 ? 'Previous Payable Balance' : 'Previous Balance'}</span>
              <strong style="${Number(inv.previousBalance) < 0 ? 'color: #dc2626;' : ''}">${Number(inv.previousBalance) < 0 ? '- ₹' + Math.abs(Number(inv.previousBalance)).toLocaleString('en-IN') : '₹' + Number(inv.previousBalance).toLocaleString('en-IN')}</strong>
            </div>
            <div class="summary-line summary-net" style="${Number(inv.netReceivable) < 0 ? 'border-top-color: #fecaca; background: #fef2f2;' : ''}">
              <span style="${Number(inv.netReceivable) < 0 ? 'color: #dc2626; font-weight: 800;' : ''}">${Number(inv.netReceivable) < 0 ? 'Net Payable Balance' : 'Net Receivable Balance'}</span>
              <span style="${Number(inv.netReceivable) < 0 ? 'color: #dc2626; font-weight: 800;' : ''}">${Number(inv.netReceivable) < 0 ? '- ₹' + Math.abs(Number(inv.netReceivable)).toLocaleString('en-IN') : '₹' + Number(inv.netReceivable).toLocaleString('en-IN')}</span>
            </div>
          </div>

          <div style="margin-bottom: 14px; padding: 8px 12px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 11px; color: #334155;">
            <strong>AMOUNT IN WORDS:</strong> ${amountToWords(inv.isCash ? inv.totalAmount : (inv.netReceivable ? Number(inv.netReceivable) : inv.totalAmount))}
          </div>

          <div class="footer" style="display: flex; justify-content: space-between; align-items: flex-end; text-align: left;">
            <div>
              🌾 Thank you for your business! 🌾<br/>
              <span style="font-size: 9px; color: #94a3b8;">Computer Generated Bill · FarmsKing Application</span>
            </div>
            <div style="text-align: center; min-width: 130px;">
              <div style="font-family: 'Georgia', 'Times New Roman', serif; font-style: italic; font-weight: 700; font-size: 14px; color: #0f172a; margin-bottom: 2px;">${inv.farmerName || user?.name || 'Farmer'}</div>
              <div style="border-top: 1px solid #64748b; padding-top: 3px; font-size: 9px; font-weight: 700; color: #475569;">Farmer</div>
            </div>
          </div>
        </div>
      </body>
    </html>
  `;

  if (Platform.OS === 'web') {
    await Print.printAsync({ html });
  } else {
    const file = await Print.printToFileAsync({ html });
    const rawName = fileName || `Bill-${inv.billNo}`;
    const cleanFileName = rawName.toLowerCase().endsWith('.pdf') ? rawName : `${rawName}.pdf`;

    await downloadFileToDevice(file.uri, cleanFileName, 'application/pdf');
  }
}

export const billStyles = StyleSheet.create({
  billCard: {
    width: 350,
    maxWidth: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    padding: 14,
    overflow: 'hidden',
    position: 'relative',
  },
  cardTopAccent: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 4,
    backgroundColor: '#16a34a',
  },
  billHeaderRowUnified: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    borderBottomWidth: 1.5,
    borderBottomColor: '#e2e8f0',
    paddingTop: 4,
    paddingBottom: 8,
    marginBottom: 8,
  },
  headerMetaLeft: {
    flexShrink: 0,
    alignItems: 'flex-start',
  },
  headerCenterBrand: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerMetaRight: {
    flexShrink: 0,
    alignItems: 'flex-end',
  },
  metaBadgePill: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  billBrandInlineRow: {
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    maxWidth: '100%',
  },
  billBrandTextGroup: {
    alignItems: 'flex-start',
    justifyContent: 'center',
    flexShrink: 1,
  },
  billLogoCircle: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#16a34a', alignItems: 'center', justifyContent: 'center' },
  billLogoImage: { width: 28, height: 28, borderRadius: 14, backgroundColor: 'transparent' },
  billBrandTitle: { fontSize: 13.5, fontFamily: FONT.extraBold, color: '#15803d', letterSpacing: -0.2 },
  billBrandTagline: { fontSize: 8.5, fontFamily: FONT.semiBold, color: '#64748b', marginTop: 0 },
  billMetaLabel: { fontSize: 8, fontFamily: FONT.bold, color: '#94a3b8', letterSpacing: 0.3 },
  billMetaValue: { fontSize: 10.5, fontFamily: FONT.bold, color: '#0f172a' },
  billTitleBanner: {
    alignSelf: 'center',
    backgroundColor: '#15803d',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 16,
    paddingVertical: 5,
    marginBottom: 10,
  },
  billTitleBannerText: { fontSize: 11, fontFamily: FONT.extraBold, color: '#ffffff', letterSpacing: 0.5 },
  billPartyRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  billPartyBox: { flex: 1, borderWidth: 1, borderRadius: 8, overflow: 'hidden', backgroundColor: '#ffffff' },
  billPartyHeader: { paddingVertical: 4, paddingHorizontal: 8 },
  billPartyHeaderText: { fontSize: 8.5, fontFamily: FONT.extraBold, color: '#ffffff', letterSpacing: 0.4 },
  billPartyBody: { padding: 7, gap: 2 },
  billPartyLine: { fontSize: 10, fontFamily: FONT.medium, color: '#475569' },
  billPartyLineBold: { fontFamily: FONT.bold, color: '#0f172a' },
  billTable: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, overflow: 'hidden', marginBottom: 10 },
  billTableRow: { flexDirection: 'row', paddingVertical: 6, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: '#f1f5f9', alignItems: 'center' },
  billTableHeaderRow: { backgroundColor: '#334155', borderBottomColor: '#1e293b' },
  billTableCell: { fontSize: 10, fontFamily: FONT.medium, color: '#334155' },
  billTableHeaderCell: { fontFamily: FONT.bold, color: '#ffffff', fontSize: 8.5, letterSpacing: 0.3 },
  billTotalRow: { backgroundColor: '#f0fdf4', borderBottomWidth: 0, borderTopWidth: 1.5, borderTopColor: '#bbf7d0' },
  billTotalLabel: { fontFamily: FONT.extraBold, color: '#0f172a', fontSize: 10.5 },
  billBottomRow: { gap: 8, marginBottom: 10 },
  billPayModeBox: { borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 6, padding: 8 },
  billPayModeLabel: { fontSize: 8.5, fontFamily: FONT.bold, color: '#94a3b8', letterSpacing: 0.4 },
  billPayModeValue: { fontSize: 12, fontFamily: FONT.extraBold, color: '#0f172a', marginTop: 2 },
  billSummaryBox: { borderWidth: 1.5, borderColor: '#ddd6fe', backgroundColor: '#fcfbfe', borderRadius: 8, padding: 8 },
  billSummaryHeaderRow: { marginBottom: 4, borderBottomWidth: 1, borderBottomColor: '#f3e8ff', paddingBottom: 3 },
  billSummaryTitle: { fontSize: 9.5, fontFamily: FONT.extraBold, color: '#6d28d9', letterSpacing: 0.3 },
  billSummaryLine: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 },
  billSummaryLabel: { fontSize: 10, fontFamily: FONT.medium, color: '#475569' },
  billSummaryValue: { fontSize: 10, fontFamily: FONT.bold, color: '#0f172a' },
  billSummaryNetLine: { borderTopWidth: 1.5, borderTopColor: '#c4b5fd', marginTop: 4, paddingTop: 4, backgroundColor: '#f3e8ff', paddingHorizontal: 6, borderRadius: 4 },
  billSummaryNetLabel: { fontSize: 10.5, fontFamily: FONT.extraBold, color: '#5b21b6' },
  billSummaryNetValue: { fontSize: 12, fontFamily: FONT.extraBold, color: '#5b21b6' },
  billBottomTwoCardsRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 8,
  },
  billUpiQrBoxLeft: {
    flex: 1.15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 5,
    gap: 4,
  },
  billWordsBoxRight: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 5,
    justifyContent: 'center',
  },
  billUpiTitle: { fontSize: 10, fontFamily: FONT.extraBold, color: '#15803d', letterSpacing: -0.1 },
  billUpiAmtText: { fontSize: 8.5, fontFamily: FONT.medium, color: '#334155' },
  billWordsLabel: { fontSize: 7.5, fontFamily: FONT.bold, color: '#64748b', letterSpacing: 0.3, marginBottom: 1 },
  billWordsValue: { fontSize: 9, fontFamily: FONT.bold, color: '#0f172a', lineHeight: 11.5 },
  billQrWrapper: {
    backgroundColor: '#ffffff',
    padding: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  billQrImage: { width: 38, height: 38 },
  billFooterRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', paddingTop: 2 },
  billFooterThanks: { fontSize: 10.5, fontFamily: FONT.bold, color: '#15803d' },
  billFooterTerms: { fontSize: 6.5, fontFamily: FONT.medium, color: '#94a3b8', lineHeight: 9 },
  signatoryBox: { alignItems: 'center', minWidth: 115, maxWidth: 145 },
  signatorySignature: {
    fontSize: 12.5,
    fontStyle: 'italic',
    fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 2,
    letterSpacing: 0.3,
    textAlign: 'center',
  },
  signatoryLine: { width: '100%', height: 1, backgroundColor: '#64748b', marginBottom: 3 },
  signatoryText: { fontSize: 8, fontFamily: FONT.bold, color: '#475569', textAlign: 'center' },
});
