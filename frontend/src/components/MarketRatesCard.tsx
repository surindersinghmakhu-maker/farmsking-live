import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, Linking, Modal, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Sharing from 'expo-sharing';
import ViewShot, { captureRef } from 'react-native-view-shot';
import { BrandLogo } from './BrandLogo';
import { useMyCropRates } from '../hooks/useMarketRates';
import { useAuth } from '../store/auth-context';
import { useCrops } from '../store/crops-context';
import { useAppSettings } from '../hooks/useAppSettings';
import { formatInr } from '../utils/formatInr';
import { RoleThemes } from '../../constants/Colors';
import { FONT, RADIUS, SPACING, premiumShadow } from '../../constants/theme';
import { useExecutiveTheme } from '../store/theme-context';
import { useLanguage } from '../store/language-context';
import { buildReferralShareLinksFooter, resolveShareKingId } from '../utils/referralTracking';

const theme = RoleThemes.FARMER;

interface CropRateItem {
  displayTitle: string;
  unit: string;
  localMinRate: number | null;
  localMaxRate: number | null;
  localAvgRate: number | null;
  nationalMinRate: number | null;
  nationalMaxRate: number | null;
  nationalAvgRate: number | null;
  stateRates?: Array<{
    state: string;
    minRate: number;
    maxRate: number;
    avgRate: number;
    sampleCount: number;
  }>;
}

/**
 * Convert base rate between measurement units (e.g. KG, Quintal, 50KG Bag, Grams, Tonne).
 */
function convertRateForCropUnit(rawRate: number, sourceUnit: string, targetUnit: string): number {
  const src = (sourceUnit || 'KG').toUpperCase();
  const tgt = (targetUnit || 'KG').toUpperCase();

  if (src === tgt) return Math.round(rawRate);

  // Normalize source rate to per-KG rate
  let perKg = rawRate;
  if (src.includes('QUINTAL') || src.includes('QTL')) {
    perKg = rawRate / 100;
  } else if (src.includes('50') || src.includes('BAG_50')) {
    perKg = rawRate / 50;
  } else if (src.includes('35') || src.includes('BAG_35')) {
    perKg = rawRate / 35;
  } else if (src.includes('40') || src.includes('MANN')) {
    perKg = rawRate / 40;
  } else if (src.includes('TON')) {
    perKg = rawRate / 1000;
  } else if (src.includes('GRAM') || src.includes('GM')) {
    perKg = rawRate * 1000;
  }

  // Convert per-KG rate to target crop measurement unit
  if (tgt.includes('QUINTAL') || tgt.includes('QTL')) {
    return Math.round(perKg * 100);
  }
  if (tgt.includes('50') || tgt.includes('BAG_50')) {
    return Math.round(perKg * 50);
  }
  if (tgt.includes('35') || tgt.includes('BAG_35')) {
    return Math.round(perKg * 35);
  }
  if (tgt.includes('40') || tgt.includes('MANN')) {
    return Math.round(perKg * 40);
  }
  if (tgt.includes('TON')) {
    return Math.round(perKg * 1000);
  }
  if (tgt.includes('GRAM') || tgt.includes('GM')) {
    return Math.round((perKg / 1000) * 100) / 100;
  }
  if (tgt.includes('KG')) {
    return Math.round(perKg);
  }

  return Math.round(rawRate);
}

export function MarketRatesCard() {
  const { user } = useAuth();
  const { data, isLoading, isError } = useMyCropRates();
  const { cropFields } = useCrops();
  const { data: settingsData } = useAppSettings();

  const bonusAmount = settingsData?.newUserSignupBonusAmount ?? settingsData?.referralSignupBonusAmount ?? 10;

  const [selectedCropForShare, setSelectedCropForShare] = useState<CropRateItem | null>(null);
  const [isSharingImage, setIsSharingImage] = useState(false);
  const [showMultiMandiModal, setShowMultiMandiModal] = useState(false);
  const [selectedMultiMandiCrop, setSelectedMultiMandiCrop] = useState<string>('Wheat');
  const posterRef = useRef<any>(null);

  const getStateWiseRatesForCrop = (cropName: string) => {
    const homeState = (userState || '').trim().toLowerCase();
    const cropRateObj = (subcategoryRates || [])?.find(
      (r) => r.displayTitle?.toLowerCase() === cropName.toLowerCase(),
    );
    const unitStr = cropRateObj?.unit || 'Quintal';

    // Show ONLY states where farmers have actually added sale entries for this crop
    const stateList = (cropRateObj?.stateRates || [])
      .filter((sr) => Boolean(sr.state && sr.state.trim()) && Number(sr.avgRate) > 0)
      .map((sr) => {
        const cleanState = sr.state.trim();
        const isHome = Boolean(homeState) && cleanState.toLowerCase() === homeState;
        return {
          state: isHome ? `${cleanState} (Home State)` : cleanState,
          rawState: cleanState,
          hasRateData: true,
          lowPrice: sr.minRate,
          highPrice: sr.maxRate,
          isHome,
        };
      })
      .sort((a, b) => (b.highPrice ?? 0) - (a.highPrice ?? 0));

    let maxPriceVal = 0;
    let maxStateIdx = -1;
    stateList.forEach((item, idx) => {
      if (item.highPrice != null && item.highPrice > maxPriceVal) {
        maxPriceVal = item.highPrice;
        maxStateIdx = idx;
      }
    });

    let minPriceVal = Infinity;
    let minStateIdx = -1;
    stateList.forEach((item, idx) => {
      if (item.lowPrice != null && item.lowPrice < minPriceVal) {
        minPriceVal = item.lowPrice;
        minStateIdx = idx;
      }
    });

    return {
      unitStr,
      highestState: maxStateIdx >= 0 ? stateList[maxStateIdx] : null,
      lowestState: minStateIdx >= 0 ? stateList[minStateIdx] : null,
      stateList: stateList.map((item, idx) => ({
        ...item,
        isBest: idx === maxStateIdx && maxStateIdx >= 0,
      })),
    };
  };

  const userState = user?.state || data?.state || 'Punjab';

  // Calculate 24h Min, Max & Avg for State level and National level for crops.
  // Calculate 24h Min, Max & Avg for State level and National level for active crops of logged in farmer.
  const subcategoryRates = useMemo(() => {
    const userCropUnitMap = new Map<string, string>();
    const userCropDisplayNameMap = new Map<string, string>();
    const allUserCropNames = new Set<string>();

    (cropFields || []).forEach((c) => {
      const stage = String(c.stage || '').toUpperCase();
      if (stage !== 'HARVESTING' && stage !== 'FLOWERING') return;
      let baseName = c.cropName.split('(')[0].trim();
      if (c.variety && baseName.toLowerCase().includes(c.variety.toLowerCase())) {
        baseName = baseName.replace(new RegExp(c.variety, 'gi'), '').trim();
      }
      const key = baseName.toLowerCase();
      allUserCropNames.add(key);
      userCropDisplayNameMap.set(key, c.cropName.split('(')[0].trim());
      userCropUnitMap.set(key, c.unit || 'KG');
    });

    if (allUserCropNames.size === 0) {
      // Logged in farmer has no active crops added
      return [];
    }

    const ratesList = data?.rates || [];

    // Filter rates: ONLY include rates for crops present in logged in farmer's active crops
    const canonicalCropKey = (raw: string): string => {
      const k = raw.split('(')[0].trim().toLowerCase();
      if (['wheat', 'kanak', 'gehu', 'ਕਣਕ', 'गेहूं'].some((s) => k.includes(s))) return 'wheat';
      if (['paddy', 'rice', 'jona', 'dhan', 'ਝੋਨਾ', 'ਚਾਵਲ', 'धान'].some((s) => k.includes(s))) return 'paddy';
      if (['mustard', 'sarson', 'ਸਰ੍ਹੋਂ', 'सरसों'].some((s) => k.includes(s))) return 'mustard';
      if (['cotton', 'narma', 'kapas', 'ਨਰਮਾ', 'ਕਪਾਹ', 'कपास'].some((s) => k.includes(s))) return 'cotton';
      if (['maize', 'makki', 'ਮੱਕੀ', 'मक्का'].some((s) => k.includes(s))) return 'maize';
      if (['sugarcane', 'ganna', 'kamaad', 'ਗੰਨਾ', 'ਕਮਾਦ', 'गन्ना'].some((s) => k.includes(s))) return 'sugarcane';
      if (['tomato', 'tamatar', 'ਟਮਾਟਰ', 'टमाटर'].some((s) => k.includes(s))) return 'tomato';
      if (['potato', 'aloo', 'ਆਲੂ', 'आलू'].some((s) => k.includes(s))) return 'potato';
      if (['onion', 'pyaz', 'ਪਿਆਜ਼', 'प्याज'].some((s) => k.includes(s))) return 'onion';
      if (['marigold', 'genda', 'ਗੈਂਦਾ', 'गेंदा'].some((s) => k.includes(s))) return 'marigold';
      if (['rose', 'gulab', 'ਗੁਲਾਬ', 'गुलाब'].some((s) => k.includes(s))) return 'rose';
      return k;
    };

    const ratesMap = new Map<string, (typeof ratesList)[0]>();
    const hasRateValues = (entry?: (typeof ratesList)[0]) =>
      Boolean(entry && ((entry.localAvgRate ?? 0) > 0 || (entry.nationalAvgRate ?? 0) > 0));

    ratesList.forEach((r) => {
      const rKey = canonicalCropKey(r.cropName);
      const setIfBetter = (mapKey: string) => {
        const existing = ratesMap.get(mapKey);
        const targetUnit = (userCropUnitMap.get(mapKey) || '').toLowerCase();
        const rUnit = (r.unit || '').toLowerCase();
        const existingUnit = (existing?.unit || '').toLowerCase();
        const rMatchesUnit = Boolean(targetUnit && rUnit === targetUnit);
        const existingMatchesUnit = Boolean(targetUnit && existingUnit === targetUnit);

        if (!existing) {
          ratesMap.set(mapKey, r);
        } else if (rMatchesUnit && hasRateValues(r) && !(existingMatchesUnit && hasRateValues(existing))) {
          ratesMap.set(mapKey, r);
        } else if (hasRateValues(r) && !hasRateValues(existing)) {
          ratesMap.set(mapKey, r);
        }
      };

      if (allUserCropNames.has(rKey)) {
        setIfBetter(rKey);
      } else {
        allUserCropNames.forEach((uKey) => {
          const uCanon = canonicalCropKey(uKey);
          if (rKey === uCanon || rKey.includes(uCanon) || uCanon.includes(rKey)) {
            setIfBetter(uKey);
          }
        });
      }
    });

    const items: CropRateItem[] = [];

    allUserCropNames.forEach((cropKey) => {
      const r = ratesMap.get(cropKey);
      const userUnit = userCropUnitMap.get(cropKey);
      const displayTitle = userCropDisplayNameMap.get(cropKey) || (r ? r.cropName : cropKey.toUpperCase());
      const sourceUnit = r?.unit || 'KG';
      const targetUnit = userUnit || (r?.cropName === 'Wheat' || r?.cropName === 'Paddy' ? 'Quintal' : 'KG');

      const localAvgRate =
        r?.localAvgRate != null && r.localAvgRate > 0
          ? convertRateForCropUnit(r.localAvgRate, sourceUnit, targetUnit)
          : null;

      const localMinRate =
        localAvgRate != null
          ? convertRateForCropUnit(r?.localMinRate ?? r?.localAvgRate!, sourceUnit, targetUnit)
          : null;

      const localMaxRate =
        localAvgRate != null
          ? convertRateForCropUnit(r?.localMaxRate ?? r?.localAvgRate!, sourceUnit, targetUnit)
          : null;

      const nationalAvgRate =
        r?.nationalAvgRate != null && r.nationalAvgRate > 0
          ? convertRateForCropUnit(r.nationalAvgRate, sourceUnit, targetUnit)
          : null;

      const nationalMinRate =
        nationalAvgRate != null
          ? convertRateForCropUnit(r?.nationalMinRate ?? r?.nationalAvgRate!, sourceUnit, targetUnit)
          : null;

      const nationalMaxRate =
        nationalAvgRate != null
          ? convertRateForCropUnit(r?.nationalMaxRate ?? r?.nationalAvgRate!, sourceUnit, targetUnit)
          : null;

      const stateRates = (r?.stateRates || []).map((sr) => ({
        state: sr.state,
        minRate: convertRateForCropUnit(sr.minRate, sourceUnit, targetUnit),
        maxRate: convertRateForCropUnit(sr.maxRate, sourceUnit, targetUnit),
        avgRate: convertRateForCropUnit(sr.avgRate, sourceUnit, targetUnit),
        sampleCount: sr.sampleCount,
      }));

      items.push({
        displayTitle,
        unit: targetUnit,
        localMinRate,
        localMaxRate,
        localAvgRate,
        nationalMinRate,
        nationalMaxRate,
        nationalAvgRate,
        stateRates,
      });
    });

    return items;
  }, [cropFields, data]);

  // Handler for sharing crop rates as Text
  const handleShareText = async (crop: CropRateItem) => {
    setSelectedCropForShare(null);

    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yy = String(now.getFullYear()).slice(-2);
    const todayDateStr = `${dd}/${mm}/${yy}`;
    const currentTimeStr = now.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });

    const sharerKingId = resolveShareKingId(user);
    const linksBlock = buildReferralShareLinksFooter(sharerKingId, {
      customAppUrl: settingsData?.appDownloadUrl,
    });

    const unitTag = crop.unit ? ` / ${crop.unit}` : '';
    const localMinStr = crop.localMinRate != null ? `${formatInr(crop.localMinRate)}${unitTag}` : '-';
    const localMaxStr = crop.localMaxRate != null ? `${formatInr(crop.localMaxRate)}${unitTag}` : '-';
    const localAvgStr = crop.localAvgRate != null ? `${formatInr(crop.localAvgRate)}${unitTag}` : '-';

    const natMinStr = crop.nationalMinRate != null ? `${formatInr(crop.nationalMinRate)}${unitTag}` : '-';
    const natMaxStr = crop.nationalMaxRate != null ? `${formatInr(crop.nationalMaxRate)}${unitTag}` : '-';
    const natAvgStr = crop.nationalAvgRate != null ? `${formatInr(crop.nationalAvgRate)}${unitTag}` : '-';

    const textMessage =
      `🌾 *FarmsKing — Live Mandi Price Card* 📊\n` +
      `🌱 *Crop:* ${crop.displayTitle} (${todayDateStr} ${currentTimeStr})\n` +
      `🏛️ *State:* Avg ${localAvgStr} (Min ${localMinStr} · Max ${localMaxStr})\n` +
      `🇮🇳 *National:* Avg ${natAvgStr}\n\n` +
      `✨ *FarmsKing Features:* Live Mandi Rates • Farm Accounts & Expenses • Crop Doctor Advisory\n\n` +
      (sharerKingId ? `🎁 *GET ₹${bonusAmount} WELCOME CASH BONUS!*\n` : '') +
      `${linksBlock}`;

    try {
      await Share.share({
        message: textMessage,
        title: `${crop.displayTitle} Live Mandi Price Card`,
      });
    } catch (err) {
      console.warn('Share text failed, fallback to WhatsApp:', err);
      const whatsappUrl = `whatsapp://send?text=${encodeURIComponent(textMessage)}`;
      Linking.openURL(whatsappUrl).catch(() => {});
    }
  };

  // Helper for generating dynamic poster file name: CropName_DDMMYY_HHMM.png
  const getCropRateFileName = (cropTitle: string) => {
    const now = new Date();
    const cleanCropName = cropTitle.trim().replace(/[^a-zA-Z0-9]/g, '');
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yy = String(now.getFullYear()).slice(-2);
    const dateStr = `${dd}${mm}${yy}`;

    const hh = String(now.getHours()).padStart(2, '0');
    const min = String(now.getMinutes()).padStart(2, '0');
    const timeStr = `${hh}${min}`;

    return `${cleanCropName}_PriceCard_${dateStr}_${timeStr}.png`;
  };

  // Helper for generating high quality image card poster on Web browsers
  const generateWebImageCard = async (crop: CropRateItem) => {
    try {
      const now = new Date();
      const dd = String(now.getDate()).padStart(2, '0');
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      const yy = String(now.getFullYear()).slice(-2);
      const todayDateStr = `${dd}/${mm}/${yy}`;
      const currentTimeStr = now.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });

      const logoImg = new window.Image();
      try {
        const rawLogo = require('../../assets/images/farmsking_logo_hd.png');
        const resolvedUri = Image.resolveAssetSource ? Image.resolveAssetSource(rawLogo)?.uri : null;
        const logoSrc = resolvedUri || (typeof rawLogo === 'string' ? rawLogo : rawLogo?.default || rawLogo?.uri);
        if (logoSrc) {
          logoImg.crossOrigin = 'anonymous';
          logoImg.src = logoSrc;
          await new Promise((resolve) => {
            if (logoImg.complete && logoImg.naturalWidth > 0) {
              resolve(null);
            } else {
              logoImg.onload = () => resolve(null);
              logoImg.onerror = () => resolve(null);
              setTimeout(resolve, 500);
            }
          });
        }
      } catch {
        // Fallback: Proceed with text logo
      }

      const canvas = document.createElement('canvas');
      const userRefCode = user?.kingId ? user.kingId : 'FARMSKING';

      const W = 640;
      const H = 585;
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // 1. Premium Soft Gradient Card Background
      const bgGradient = ctx.createLinearGradient(0, 0, 0, H);
      bgGradient.addColorStop(0, '#ffffff');
      bgGradient.addColorStop(1, '#f8fafc');
      ctx.fillStyle = bgGradient;
      ctx.fillRect(0, 0, W, H);

      // 2. Outer Emerald Card Border
      ctx.strokeStyle = '#16a34a';
      ctx.lineWidth = 4;
      ctx.strokeRect(0, 0, W, H);

      // 4. Dual Top Stripe Accent (Green 75%, Red 25%)
      ctx.fillStyle = '#16a34a';
      ctx.fillRect(0, 0, 480, 6);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(480, 0, 160, 6);

      // 5. Header Row (Date & Time Pill on Left)
      ctx.fillStyle = '#f0fdf4';
      ctx.strokeStyle = '#bbf7d0';
      ctx.lineWidth = 1.5;
      if (typeof (ctx as any).roundRect === 'function') {
        ctx.beginPath();
        (ctx as any).roundRect(24, 20, 165, 30, 15);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillRect(24, 20, 165, 30);
        ctx.strokeRect(24, 20, 165, 30);
      }

      ctx.fillStyle = '#15803d';
      ctx.font = 'bold 11.5px sans-serif';
      ctx.fillText(`🕒 ${todayDateStr}  ${currentTimeStr}`, 32, 39);

      // Header Center: Official Brand Logo + Title + Tagline
      if (logoImg.naturalWidth > 0) {
        ctx.drawImage(logoImg, 215, 14, 38, 38);
        ctx.fillStyle = '#16a34a';
        ctx.font = 'bold 24px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('FarmsKing', 260, 39);
        ctx.fillStyle = '#64748b';
        ctx.font = '500 11px sans-serif';
        ctx.fillText('Smart Farming • Live Mandi Rates', 260, 53);
      } else {
        ctx.fillStyle = '#16a34a';
        ctx.font = 'bold 24px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('👑 FarmsKing', 320, 34);
        ctx.fillStyle = '#64748b';
        ctx.font = '500 11px sans-serif';
        ctx.fillText('Smart Farming • Live Mandi Rates', 320, 51);
        ctx.textAlign = 'left';
      }

      // 6. Green Heading Pill Banner (Ratecard Aligned & Clear)
      ctx.fillStyle = '#16a34a';
      if (typeof (ctx as any).roundRect === 'function') {
        ctx.beginPath();
        (ctx as any).roundRect(110, 64, 420, 30, 15);
        ctx.fill();
      } else {
        ctx.fillRect(110, 64, 420, 30);
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🌾 DAILY LIVE CROP MANDI RATE CARD 🌾', 320, 84);
      ctx.textAlign = 'left';

      // 7. Crop Info Header Container (Vibrant Emerald Box)
      ctx.fillStyle = '#f0fdf4';
      ctx.strokeStyle = '#16a34a';
      ctx.lineWidth = 2;
      if (typeof (ctx as any).roundRect === 'function') {
        ctx.beginPath();
        (ctx as any).roundRect(24, 106, 592, 46, 10);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillRect(24, 106, 592, 46);
        ctx.strokeRect(24, 106, 592, 46);
      }

      ctx.fillStyle = '#166534';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText('🌱 CROP NAME:', 38, 134);

      ctx.fillStyle = '#0f172a';
      ctx.font = '800 20px sans-serif';
      ctx.fillText(crop.displayTitle, 148, 135);

      const titleWidth = ctx.measureText(crop.displayTitle).width;
      ctx.fillStyle = '#16a34a';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(`(Per ${crop.unit})`, 160 + titleWidth, 134);

      ctx.fillStyle = '#15803d';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('📍 Live Mandi', 600, 134);
      ctx.textAlign = 'left';

      const localAvg = crop.localAvgRate != null ? `₹${crop.localAvgRate.toLocaleString('en-IN')}` : '-';
      const localMin = crop.localMinRate != null ? `₹${crop.localMinRate.toLocaleString('en-IN')}` : '-';
      const localMax = crop.localMaxRate != null ? `₹${crop.localMaxRate.toLocaleString('en-IN')}` : '-';

      const natAvg = crop.nationalAvgRate != null ? `₹${crop.nationalAvgRate.toLocaleString('en-IN')}` : '-';
      const natMin = crop.nationalMinRate != null ? `₹${crop.nationalMinRate.toLocaleString('en-IN')}` : '-';
      const natMax = crop.nationalMaxRate != null ? `₹${crop.nationalMaxRate.toLocaleString('en-IN')}` : '-';

      // 8 & 9. UNIFIED HIGH-CONTRAST VIBRANT MANDI PRICE TABLE
      const tableX = 24;
      const tableY = 166;
      const tableW = 592;
      const tableH = 154;

      // Outer Table Border
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      if (typeof (ctx as any).roundRect === 'function') {
        ctx.beginPath();
        (ctx as any).roundRect(tableX, tableY, tableW, tableH, 10);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillRect(tableX, tableY, tableW, tableH);
        ctx.strokeRect(tableX, tableY, tableW, tableH);
      }

      // Dark Navy High-Contrast Header Bar
      ctx.fillStyle = '#0f172a';
      if (typeof (ctx as any).roundRect === 'function') {
        ctx.beginPath();
        (ctx as any).roundRect(tableX, tableY, tableW, 32, [10, 10, 0, 0]);
        ctx.fill();
      } else {
        ctx.fillRect(tableX, tableY, tableW, 32);
      }

      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 11px sans-serif';
      ctx.fillText('MARKET LEVEL', tableX + 16, tableY + 20);
      ctx.fillText('AVERAGE RATE', tableX + 215, tableY + 20);
      ctx.fillText('MIN — MAX RATE', tableX + 420, tableY + 20);

      // --- ROW 1: LOCAL MANDI (Soft Emerald Background Card) ---
      const row1Y = tableY + 34;
      const rowH = 58;

      ctx.fillStyle = '#f0fdf4'; // Light Emerald Tint
      ctx.fillRect(tableX + 2, row1Y, tableW - 4, rowH);

      // Left Market Pill Badge
      ctx.fillStyle = '#dcfce7';
      ctx.strokeStyle = '#86efac';
      ctx.lineWidth = 1;
      if (typeof (ctx as any).roundRect === 'function') {
        ctx.beginPath();
        (ctx as any).roundRect(tableX + 10, row1Y + 11, 180, 34, 8);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillRect(tableX + 10, row1Y + 11, 180, 34);
      }
      ctx.fillStyle = '#166534';
      ctx.font = '800 12.5px sans-serif';
      ctx.fillText('🏛️ STATE', tableX + 18, row1Y + 32);

      // Center Average Price Pill Box (Super Vibrant Emerald Pill)
      ctx.fillStyle = '#16a34a';
      if (typeof (ctx as any).roundRect === 'function') {
        ctx.beginPath();
        (ctx as any).roundRect(tableX + 205, row1Y + 10, 185, 36, 18);
        ctx.fill();
      } else {
        ctx.fillRect(tableX + 205, row1Y + 10, 185, 36);
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 18.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${localAvg} / ${crop.unit}`, tableX + 297, row1Y + 33);
      ctx.textAlign = 'left';

      // Right Min - Max Range
      ctx.fillStyle = '#15803d';
      ctx.font = '800 13.5px sans-serif';
      ctx.fillText(localMin, tableX + 420, row1Y + 33);

      const localMinW = ctx.measureText(localMin).width;
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(' - ', tableX + 422 + localMinW, row1Y + 33);

      ctx.fillStyle = '#dc2626';
      ctx.font = '800 13.5px sans-serif';
      ctx.fillText(localMax, tableX + 437 + localMinW, row1Y + 33);

      // Row Divider Line
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(tableX + 8, row1Y + rowH);
      ctx.lineTo(tableX + tableW - 8, row1Y + rowH);
      ctx.stroke();

      // --- ROW 2: ALL INDIA (Soft Sky Blue Background Card) ---
      const row2Y = row1Y + rowH + 1;

      ctx.fillStyle = '#f0f9ff'; // Light Sky Blue Tint
      ctx.fillRect(tableX + 2, row2Y, tableW - 4, rowH - 2);

      // Left Market Pill Badge
      ctx.fillStyle = '#e0f2fe';
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 1;
      if (typeof (ctx as any).roundRect === 'function') {
        ctx.beginPath();
        (ctx as any).roundRect(tableX + 10, row2Y + 11, 180, 34, 8);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillRect(tableX + 10, row2Y + 11, 180, 34);
      }
      ctx.fillStyle = '#0369a1';
      ctx.font = '800 12.5px sans-serif';
      ctx.fillText('🇮🇳 NATIONAL', tableX + 18, row2Y + 32);

      // Center Average Price Pill Box (Super Vibrant Ocean Blue Pill)
      ctx.fillStyle = '#0284c7';
      if (typeof (ctx as any).roundRect === 'function') {
        ctx.beginPath();
        (ctx as any).roundRect(tableX + 205, row2Y + 10, 185, 36, 18);
        ctx.fill();
      } else {
        ctx.fillRect(tableX + 205, row2Y + 10, 185, 36);
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 18.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${natAvg} / ${crop.unit}`, tableX + 297, row2Y + 33);
      ctx.textAlign = 'left';

      // Right Min - Max Range
      ctx.fillStyle = '#15803d';
      ctx.font = '800 13.5px sans-serif';
      ctx.fillText(natMin, tableX + 420, row2Y + 33);

      const natMinW = ctx.measureText(natMin).width;
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(' - ', tableX + 422 + natMinW, row2Y + 33);

      ctx.fillStyle = '#dc2626';
      ctx.font = '800 13.5px sans-serif';
      ctx.fillText(natMax, tableX + 437 + natMinW, row2Y + 33);

      // 9. App Update Call To Action Banner
      const ctaY = tableY + tableH + 12;
      ctx.fillStyle = '#f0fdf4';
      ctx.strokeStyle = '#bbf7d0';
      ctx.lineWidth = 1.5;
      if (typeof (ctx as any).roundRect === 'function') {
        ctx.beginPath();
        (ctx as any).roundRect(24, ctaY, 592, 36, 8);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillRect(24, ctaY, 592, 36);
        ctx.strokeRect(24, ctaY, 592, 36);
      }

      ctx.fillStyle = '#166534';
      ctx.font = 'bold 11.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText("🌟 NEW FARMER FEATURES: Live Mandi Rates • Farm Accounts & Ledger • Crop Doctor Advisory", 320, ctaY + 23);
      ctx.textAlign = 'left';

      // 10. Official Welcome Bonus Voucher Container
      const vchY = ctaY + 48;
      ctx.fillStyle = '#fffdf0';
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 1.5;
      if (typeof (ctx as any).roundRect === 'function') {
        ctx.beginPath();
        (ctx as any).roundRect(24, vchY, 592, 90, 10);
        ctx.fill();
        ctx.setLineDash([6, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.fillRect(24, vchY, 592, 90);
        ctx.strokeRect(24, vchY, 592, 90);
      }

      // Voucher Header Banner Bar
      ctx.fillStyle = '#fef3c7';
      if (typeof (ctx as any).roundRect === 'function') {
        ctx.beginPath();
        (ctx as any).roundRect(24, vchY, 592, 25, [10, 10, 0, 0]);
        ctx.fill();
      } else {
        ctx.fillRect(24, vchY, 592, 25);
      }
      ctx.fillStyle = '#b45309';
      ctx.font = '800 11.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🎟️ OFFICIAL WELCOME BONUS VOUCHER 🎟️', 320, vchY + 17);
      ctx.textAlign = 'left';

      // Voucher Body Left: Offer & Benefit
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText('Register on FarmsKing Web/App & Get', 38, vchY + 48);

      ctx.fillStyle = '#16a34a'; // Bold Emerald Green for Benefit
      ctx.font = '800 15px sans-serif';
      ctx.fillText(`Rs. ${bonusAmount} FREE BONUS!`, 282, vchY + 49);

      ctx.fillStyle = '#64748b';
      ctx.font = '500 11px sans-serif';
      ctx.fillText('Enter Referral Code during signup on web/app to claim instant cash benefit', 38, vchY + 71);

      // Voucher Body Right: Code Badge Box
      ctx.fillStyle = '#16a34a';
      if (typeof (ctx as any).roundRect === 'function') {
        ctx.beginPath();
        (ctx as any).roundRect(420, vchY + 32, 180, 46, 8);
        ctx.fill();
      } else {
        ctx.fillRect(420, vchY + 32, 180, 46);
      }

      ctx.fillStyle = '#dcfce7';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('REFERRAL CODE', 510, vchY + 46);

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 16px monospace';
      ctx.fillText(userRefCode, 510, vchY + 67);
      ctx.textAlign = 'left';

      // 11. Bottom Footer with VERIFIED Badge & Visit Web Domain
      const ftrY = vchY + 104;
      ctx.fillStyle = '#64748b';
      ctx.font = 'bold 10.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Computer Generated Official Rate Card • FarmsKing Platform', 320, ftrY);

      ctx.fillStyle = '#047857';
      ctx.font = '800 12px sans-serif';
      ctx.fillText('🌐 Visit: www.farmsking.in', 320, ftrY + 16);

      // Bottom Centered VERIFIED Badge Pill
      ctx.fillStyle = '#f0fdf4';
      ctx.strokeStyle = '#16a34a';
      ctx.lineWidth = 1.5;
      if (typeof (ctx as any).roundRect === 'function') {
        ctx.beginPath();
        (ctx as any).roundRect(230, ftrY + 24, 180, 24, 12);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillRect(230, ftrY + 24, 180, 24);
        ctx.strokeRect(230, ftrY + 24, 180, 24);
      }
      ctx.fillStyle = '#16a34a';
      ctx.font = '800 10.5px sans-serif';
      ctx.fillText('✓ VERIFIED DIGITAL RECORD', 320, ftrY + 40);
      ctx.textAlign = 'left';

      // 12. Top-Layer Watermark Overlay across Rates & Content (Visible over table boxes)
      ctx.save();
      ctx.globalAlpha = 0.08;
      ctx.fillStyle = '#166534';
      ctx.font = 'bold 18px sans-serif';
      ctx.rotate((-15 * Math.PI) / 180);
      for (let y = -100; y < 850; y += 80) {
        for (let x = -200; x < 850; x += 185) {
          if (logoImg.naturalWidth > 0) {
            ctx.drawImage(logoImg, x, y - 16, 20, 20);
            ctx.fillText('FarmsKing', x + 24, y);
          } else {
            ctx.fillText('👑 FarmsKing', x, y);
          }
        }
      }
      ctx.restore();

      const fileName = getCropRateFileName(crop.displayTitle);
      if (typeof canvas.toBlob === 'function') {
        canvas.toBlob((blob) => {
          const downloadUrl = blob ? URL.createObjectURL(blob) : canvas.toDataURL('image/png');
          const link = document.createElement('a');
          link.download = fileName;
          link.href = downloadUrl;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          if (blob) setTimeout(() => URL.revokeObjectURL(downloadUrl), 10000);
          Alert.alert('Success 🖼️', `${crop.displayTitle} Price Card poster saved as ${fileName}! You can now share it on WhatsApp.`);
        }, 'image/png');
      } else {
        const dataUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.download = fileName;
        link.href = dataUrl;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        Alert.alert('Success 🖼️', `${crop.displayTitle} Price Card poster saved as ${fileName}! You can now share it on WhatsApp.`);
      }
    } catch (err) {
      console.error('Web Canvas image generation error:', err);
      Alert.alert('Error', 'Failed to generate web image card.');
    }
  };

  // Handler for sharing crop rates as Image Poster
  const handleShareImage = async (crop: CropRateItem) => {
    setIsSharingImage(true);

    if (Platform.OS === 'web') {
      generateWebImageCard(crop);
      setIsSharingImage(false);
      setSelectedCropForShare(null);
      return;
    }

    try {
      setTimeout(async () => {
        try {
          if (!posterRef.current) {
            Alert.alert('Error', 'Could not generate poster image.');
            setIsSharingImage(false);
            setSelectedCropForShare(null);
            return;
          }

          const fileName = getCropRateFileName(crop.displayTitle);

          const uri = await captureRef(posterRef, {
            format: 'png',
            quality: 0.95,
            fileName: fileName.replace('.png', ''),
          });

          const isSharingAvailable = await Sharing.isAvailableAsync();
          if (isSharingAvailable) {
            await Sharing.shareAsync(uri, {
              mimeType: 'image/png',
              dialogTitle: `Share ${crop.displayTitle} Price Card (${fileName})`,
              UTI: 'public.png',
            });
          } else {
            Alert.alert('Notice', 'Image sharing is not supported on this device.');
          }
        } catch (err) {
          console.error('Image capture error:', err);
          Alert.alert('Error', 'Failed to create price card image.');
        } finally {
          setIsSharingImage(false);
          setSelectedCropForShare(null);
        }
      }, 300);
    } catch (err) {
      setIsSharingImage(false);
      setSelectedCropForShare(null);
    }
  };

  const { colors, isFreshNature, isDark } = useExecutiveTheme();
  const { t } = useLanguage();
  const userRefCode = user?.kingId ? user.kingId : 'FARMSKING';

  return (
    <View
    style={[
      styles.card,
      {
        backgroundColor: isFreshNature ? (isDark ? '#173024' : '#eef9f0') : colors.cardBg,
        borderColor: isFreshNature ? (isDark ? 'rgba(114,203,138,0.34)' : '#a7d7b1') : colors.cardBorder,
        borderRadius: isFreshNature ? 22 : styles.card.borderRadius,
        borderWidth: isFreshNature ? 1.5 : styles.card.borderWidth,
      },
      premiumShadow(isFreshNature ? (isDark ? '#000000' : 'rgba(22,101,52,0.10)') : colors.shadowColor, isFreshNature ? 'md' : 'sm'),
      { position: 'relative', overflow: 'hidden' },
    ]}
  >
      {/* Light Centered FarmsKing Logo Watermark */}
      <View
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          left: 0,
          right: 0,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: isDark ? 0.065 : 0.06,
        }}
        pointerEvents="none"
      >
        <BrandLogo size={104} useHdQuality useFastBundledOnly />
      </View>

      {/* Subtle Diagonal Background Logo-Only Watermark Grid */}
      <View style={[styles.posterWatermarkGridContainer, { opacity: colors.isDark ? 0.20 : 0.16 }]} pointerEvents="none">
        {Array.from({ length: 5 }).map((_, rowIndex) => (
          <View key={rowIndex} style={styles.posterWatermarkRow}>
            {Array.from({ length: 3 }).map((_, colIndex) => (
              <View key={colIndex} style={{ alignItems: 'center', justifyContent: 'center', marginHorizontal: 14 }}>
                <BrandLogo size={22} useGoldRing />
              </View>
            ))}
          </View>
        ))}
      </View>

      {/* Compact Header with LIVE Indicator & Mobile Widget Launcher */}
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Text style={[styles.title, { color: colors.text }]}>{t('cropPricesLive', 'Crops Price')}</Text>
          <View style={styles.liveBadge}>
            <View style={styles.redDot} />
            <Text style={styles.liveText}>Live</Text>
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={[styles.pill, !colors.isDark && { backgroundColor: '#f0fdf4', borderColor: '#bbf7d0', borderWidth: 1 }]}>
            <Ionicons name="time-outline" size={10} color={colors.isDark ? theme.primary : '#15803d'} />
            <Text style={[styles.pillText, !colors.isDark && { color: '#15803d', fontFamily: FONT.bold }]}>Previous 24 hrs</Text>
          </View>
        </View>
      </View>

      {isLoading ? (
        <ActivityIndicator color={theme.primary} style={styles.spinner} />
      ) : isError ? (
        <Text style={[styles.emptyText, { color: colors.isDark ? '#94a3b8' : '#334155' }]}>{t('noMandiData', 'Could not load crop prices right now.')}</Text>
      ) : (
        <View style={{ position: 'relative', overflow: 'hidden' }}>
          {/* Table Header */}
          <View style={[styles.columnHeaderRow, { borderBottomColor: colors.isDark ? 'rgba(255, 255, 255, 0.08)' : '#cbd5e1' }]}>
            <Text style={[styles.columnHeader, styles.cropColumn, { color: colors.isDark ? '#cbd5e1' : '#0f172a' }]}>{t('tabCrops', 'CROP')}</Text>
            <Text style={[styles.columnHeader, styles.rateColumn, { color: colors.isDark ? '#cbd5e1' : '#0f172a' }]} numberOfLines={1}>STATE</Text>
            <Text style={[styles.columnHeader, styles.rateColumn, { color: colors.isDark ? '#cbd5e1' : '#0f172a' }]} numberOfLines={1}>NATIONAL</Text>
            <View style={styles.shareColumn} />
          </View>

          {/* Subcategory Rates List */}
          {subcategoryRates.length === 0 ? (
            <Text style={[styles.emptyText, { textAlign: 'center', marginVertical: 8, color: colors.isDark ? '#94a3b8' : '#334155' }]}>
              No crops in Flowering or Harvesting stage to show live prices.
            </Text>
          ) : (
            subcategoryRates.map((rate, idx) => {
              const hasLocal = rate.localAvgRate != null && rate.localAvgRate > 0;
              const hasNational = rate.nationalAvgRate != null && rate.nationalAvgRate > 0;

              // Multi-light pastel row palette (soft, readable, theme-aware)
              const multiLightPalette = [
                { bg: '#f0fdf4', border: '#bbf7d0', accent: '#16a34a', darkBg: 'rgba(22, 163, 74, 0.10)', darkBorder: 'rgba(74, 222, 128, 0.24)' },
                { bg: '#f0f9ff', border: '#bae6fd', accent: '#0284c7', darkBg: 'rgba(2, 132, 199, 0.10)', darkBorder: 'rgba(56, 189, 248, 0.24)' },
                { bg: '#fffbeb', border: '#fde68a', accent: '#d97706', darkBg: 'rgba(217, 119, 6, 0.10)', darkBorder: 'rgba(251, 191, 36, 0.24)' },
                { bg: '#f5f3ff', border: '#ddd6fe', accent: '#7c3aed', darkBg: 'rgba(124, 58, 237, 0.10)', darkBorder: 'rgba(167, 139, 250, 0.24)' },
                { bg: '#fff1f2', border: '#fecdd3', accent: '#e11d48', darkBg: 'rgba(225, 29, 72, 0.10)', darkBorder: 'rgba(251, 113, 133, 0.24)' },
              ];
              const rowTone = multiLightPalette[idx % multiLightPalette.length];

              return (
                <View
                  key={rate.displayTitle}
                  style={[
                    styles.row,
                    {
                      backgroundColor: isDark ? rowTone.darkBg : rowTone.bg,
                      borderColor: isDark ? rowTone.darkBorder : rowTone.border,
                      borderWidth: 1,
                      borderTopWidth: 1,
                      borderTopColor: isDark ? rowTone.darkBorder : rowTone.border,
                      borderLeftWidth: 3.5,
                      borderLeftColor: rowTone.accent,
                      borderRadius: 10,
                      paddingHorizontal: 8,
                      paddingVertical: 7,
                      marginVertical: 2.5,
                    },
                  ]}
                >
                  {/* 1. Crop Name (Clickable to open Multi-Mandi State-wise comparison) */}
                  <TouchableOpacity
                    style={styles.cropColumn}
                    activeOpacity={0.7}
                    onPress={() => {
                      setSelectedMultiMandiCrop(rate.displayTitle);
                      setShowMultiMandiModal(true);
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, minWidth: 0 }}>
                      <Text style={[styles.cropNameClickable, { color: colors.isDark ? '#38bdf8' : '#1d4ed8', flexShrink: 1 }]} numberOfLines={1}>
                        {rate.displayTitle}
                      </Text>
                      <Ionicons name="stats-chart" size={11} color={colors.isDark ? '#38bdf8' : '#2563eb'} style={{ flexShrink: 0 }} />
                    </View>
                    <Text style={[styles.cropUnitSub, { color: colors.isDark ? '#94a3b8' : '#334155' }]} numberOfLines={1}>Per {rate.unit}</Text>
                  </TouchableOpacity>

                  {/* 2. Local (State) Rate Box */}
                  <View style={styles.rateColumn}>
                    {hasLocal ? (
                      <View style={styles.rateDetailBox}>
                        <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 2, minWidth: 0 }}>
                          <Text style={[styles.rateLabelPrefix, { color: colors.isDark ? '#94a3b8' : '#334155' }]}>Avg:</Text>
                          <Text
                            style={[styles.rateValueAvg, { color: colors.isDark ? colors.primary : '#15803d', flexShrink: 1 }]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.8}
                          >
                            {formatInr(rate.localAvgRate!)}
                          </Text>
                        </View>
                        <View style={styles.minMaxRow}>
                          <Text style={styles.minText} numberOfLines={1}>
                            Min: <Text style={{ fontFamily: FONT.bold, color: '#15803d' }}>{formatInr(rate.localMinRate!)}</Text>
                          </Text>
                          <Text style={styles.maxText} numberOfLines={1}>
                            Max: <Text style={{ fontFamily: FONT.bold, color: '#dc2626' }}>{formatInr(rate.localMaxRate!)}</Text>
                          </Text>
                        </View>
                      </View>
                    ) : (
                      <Text style={[styles.dashText, { color: colors.isDark ? '#94a3b8' : '#1e293b' }]}>-</Text>
                    )}
                  </View>

                  {/* 3. National Rate Box */}
                  <View style={styles.rateColumn}>
                    {hasNational ? (
                      <View style={styles.rateDetailBox}>
                        <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 2, minWidth: 0 }}>
                          <Text style={[styles.rateLabelPrefix, { color: colors.isDark ? '#94a3b8' : '#334155' }]}>Avg:</Text>
                          <Text
                            style={[styles.rateValueAvg, { color: colors.isDark ? '#ffffff' : '#0f172a', flexShrink: 1 }]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.8}
                          >
                            {formatInr(rate.nationalAvgRate!)}
                          </Text>
                        </View>
                        <View style={styles.minMaxRow}>
                          <Text style={styles.minText} numberOfLines={1}>
                            Min: <Text style={{ fontFamily: FONT.bold, color: '#15803d' }}>{formatInr(rate.nationalMinRate!)}</Text>
                          </Text>
                          <Text style={styles.maxText} numberOfLines={1}>
                            Max: <Text style={{ fontFamily: FONT.bold, color: '#dc2626' }}>{formatInr(rate.nationalMaxRate!)}</Text>
                          </Text>
                        </View>
                      </View>
                    ) : (
                      <Text style={[styles.dashText, { color: colors.isDark ? '#94a3b8' : '#1e293b' }]}>-</Text>
                    )}
                  </View>

                  {/* 4. Crop-wise Share Button */}
                  <TouchableOpacity
                    style={styles.shareButton}
                    activeOpacity={0.7}
                    onPress={() => setSelectedCropForShare(rate)}
                  >
                    <Ionicons name="share-social-outline" size={16} color="#16a34a" />
                  </TouchableOpacity>
                </View>
              );
            })
          )}

          {/* Diagonal Table Logo-Only Watermark Overlay (visible in screenshots over opaque rows, non-blocking) */}
          {subcategoryRates.length > 0 && (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                zIndex: 5,
                justifyContent: 'space-evenly',
                alignItems: 'center',
                opacity: colors.isDark ? 0.22 : 0.18,
                transform: [{ rotate: '-18deg' }],
              }}
            >
              {Array.from({ length: 3 }).map((_, rIdx) => (
                <View key={rIdx} style={{ flexDirection: 'row', alignItems: 'center', gap: 44 }}>
                  {Array.from({ length: 3 }).map((__, cIdx) => (
                    <View key={cIdx} style={{ alignItems: 'center', justifyContent: 'center' }}>
                      <BrandLogo size={30} useGoldRing />
                    </View>
                  ))}
                </View>
              ))}
            </View>
          )}
        </View>
      )}

      {/* Share Options Modal (Text vs Image Card) */}
      <Modal
        visible={selectedCropForShare !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedCropForShare(null)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setSelectedCropForShare(null)}>
          <View style={styles.modalContent} onStartShouldSetResponder={() => true}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={{ fontSize: 18 }}>🌾</Text>
                <Text style={styles.modalTitle}>Share {selectedCropForShare?.displayTitle} Price Card</Text>
              </View>
              <TouchableOpacity onPress={() => setSelectedCropForShare(null)}>
                <Ionicons name="close" size={20} color="#64748b" />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalSub}>How would you like to share this compact price card?</Text>

            {/* Share as Text Option */}
            <TouchableOpacity
              style={styles.shareOptionCard}
              activeOpacity={0.8}
              onPress={() => selectedCropForShare && handleShareText(selectedCropForShare)}
            >
              <View style={[styles.iconCircle, { backgroundColor: '#dcfce7' }]}>
                <Ionicons name="logo-whatsapp" size={22} color="#16a34a" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.optionTitle}>💬 Share as Text Message</Text>
                <Text style={styles.optionSub}>Formatted text with Min, Max & Avg prices + Referral Voucher</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#94a3b8" />
            </TouchableOpacity>

            {/* Share as Image Card Option */}
            <TouchableOpacity
              style={styles.shareOptionCard}
              activeOpacity={0.8}
              onPress={() => selectedCropForShare && handleShareImage(selectedCropForShare)}
              disabled={isSharingImage}
            >
              <View style={[styles.iconCircle, { backgroundColor: '#e0f2fe' }]}>
                {isSharingImage ? (
                  <ActivityIndicator size="small" color="#0284c7" />
                ) : (
                  <Ionicons name="image-outline" size={22} color="#0284c7" />
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.optionTitle}>🖼️ Share as Image Poster</Text>
                <Text style={styles.optionSub}>Compact branded FarmsKing price card image with Referral Voucher</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#94a3b8" />
            </TouchableOpacity>
          </View>
        </Pressable>
      </Modal>

      {/* 📊 State-Wise Price Comparison Dialogue Modal */}
      <Modal
        visible={showMultiMandiModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowMultiMandiModal(false)}
      >
        <View style={styles.mandiModalOverlay}>
          <View style={styles.mandiModalContainer}>
            {/* Header */}
            <View style={styles.mandiModalHeaderRow}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="location-outline" size={20} color="#2563eb" />
                  <Text style={styles.mandiModalTitle}>State-Wise Price Comparison</Text>
                </View>
                <Text style={{ fontSize: 12.5, fontFamily: FONT.extraBold, color: '#1d4ed8', marginTop: 2 }}>
                  🌾 Crop: {selectedMultiMandiCrop}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setShowMultiMandiModal(false)}>
                <Ionicons name="close-circle" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>

            {(() => {
              const data = getStateWiseRatesForCrop(selectedMultiMandiCrop);
              return (
                <>
                  {/* High vs Low Summary Box */}
                  <View style={styles.stateSummaryBox}>
                    <View style={styles.summaryItemCardGreen}>
                      <Text style={styles.summaryLabelGreen}>📈 HIGHEST STATE PRICE</Text>
                      <Text style={styles.summaryValueGreen}>
                        {data.highestState && data.highestState.highPrice != null
                          ? `${formatInr(data.highestState.highPrice)} / ${data.unitStr}`
                          : '-'}
                      </Text>
                      <Text style={styles.summarySubGreen}>
                        {data.highestState ? data.highestState.state : '-'}
                      </Text>
                    </View>

                    <View style={styles.summaryItemCardRed}>
                      <Text style={styles.summaryLabelRed}>📉 LOWEST STATE PRICE</Text>
                      <Text style={styles.summaryValueRed}>
                        {data.lowestState && data.lowestState.lowPrice != null
                          ? `${formatInr(data.lowestState.lowPrice)} / ${data.unitStr}`
                          : '-'}
                      </Text>
                      <Text style={styles.summarySubRed}>
                        {data.lowestState ? data.lowestState.state : '-'}
                      </Text>
                    </View>
                  </View>

                  {/* Section Subtitle */}
                  <Text style={styles.sectionSubtitleText}>
                    📍 States With Farmer Sale Entries ({data.stateList.length}):
                  </Text>

                  {/* States Comparison List */}
                  <View style={styles.mandiTable}>
                    {data.stateList.length === 0 ? (
                      <View style={{ padding: 16, alignItems: 'center' }}>
                        <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: '#64748b', textAlign: 'center' }}>
                          No farmer sale entries recorded in any state for this crop yet.
                        </Text>
                      </View>
                    ) : (
                      data.stateList.map((item) => (
                        <View
                          key={item.state}
                          style={[
                            styles.mandiTableRow,
                            item.isBest && styles.mandiTableRowBest,
                          ]}
                        >
                          <View style={{ flex: 1, minWidth: 100 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <Text style={[styles.mandiNameText, item.isHome && { color: '#047857', fontFamily: FONT.extraBold }]}>
                                🏛️ {item.state}
                              </Text>
                              {item.isBest && (
                                <View style={styles.bestPriceBadge}>
                                  <Ionicons name="star" size={10} color="#ffffff" />
                                  <Text style={styles.bestPriceBadgeText}>BEST PRICE</Text>
                                </View>
                              )}
                            </View>
                          </View>

                          <View style={{ alignItems: 'flex-end', flexShrink: 0 }}>
                            {item.hasRateData && item.highPrice != null ? (
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                <Text style={{ fontSize: 11.5, fontFamily: FONT.extraBold, color: '#16a34a' }}>
                                  High: {formatInr(item.highPrice)}
                                </Text>
                                <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#cbd5e1' }}>|</Text>
                                <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#dc2626' }}>
                                  Low: {item.lowPrice != null ? formatInr(item.lowPrice) : '-'}
                                </Text>
                                <Text style={{ fontSize: 9.5, fontFamily: FONT.medium, color: '#64748b' }}>
                                  /{data.unitStr}
                                </Text>
                              </View>
                            ) : (
                              <Text style={styles.dashText}>-</Text>
                            )}
                          </View>
                        </View>
                      ))
                    )}
                  </View>
                </>
              );
            })()}

            <TouchableOpacity
              style={styles.mandiModalCloseBtn}
              onPress={() => setShowMultiMandiModal(false)}
            >
              <Text style={styles.mandiModalCloseText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Offscreen ViewShot Poster Component for generating Crop Rate Image Card */}
      {selectedCropForShare && (
        <View style={styles.offscreenContainer}>
          <ViewShot ref={posterRef} options={{ format: 'png', quality: 0.95 }} style={styles.posterCard}>
            {/* Top Green & Red Stripe Accent */}
            <View style={styles.posterTopGreenStripe} />

            {/* Voucher Header Row (Date formatted as DD/MM/YY + current time highlighted) */}
            {(() => {
              const posterNow = new Date();
              const pDd = String(posterNow.getDate()).padStart(2, '0');
              const pMm = String(posterNow.getMonth() + 1).padStart(2, '0');
              const pYy = String(posterNow.getFullYear()).slice(-2);
              const pDateStr = `${pDd}/${pMm}/${pYy}`;
              const pTimeStr = posterNow.toLocaleTimeString('en-US', {
                hour: '2-digit',
                minute: '2-digit',
                hour12: true,
              });

              return (
                <View style={styles.posterVoucherHeader}>
                  <View style={{ flex: 1.3 }}>
                    <View style={styles.posterDateTimePill}>
                      <Ionicons name="time-outline" size={11} color="#15803d" />
                      <Text style={styles.posterDateTimePillText}>
                        {pDateStr}  {pTimeStr}
                      </Text>
                    </View>
                  </View>

                  <View style={{ flex: 1.7, alignItems: 'flex-end' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <BrandLogo size={32} useGoldRing useHdQuality />
                      <Text style={styles.posterVchBrandTitle}>FarmsKing</Text>
                    </View>
                    <Text style={styles.posterVchBrandSub}>Smart Farming, Live Mandi Rates</Text>
                  </View>
                </View>
              );
            })()}

            {/* Green Heading Pill Banner */}
            <View style={styles.posterRedPillBanner}>
              <Text style={styles.posterRedPillText}>🌾 DAILY LIVE CROP MANDI RATE CARD 🌾</Text>
            </View>

            {/* Crop Grid Header (Highlighted Box with Big Bold Title) */}
            <View style={styles.posterCropHeaderBoxHighlight}>
              <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={{ fontSize: 16 }}>🌱</Text>
                <View>
                  <Text style={styles.posterCropLabelSub}>CROP NAME</Text>
                  <Text style={styles.posterCropTitleHighlight}>
                    {selectedCropForShare.displayTitle} <Text style={styles.posterCropUnitBadge}>(Per {selectedCropForShare.unit})</Text>
                  </Text>
                </View>
              </View>
              <View style={styles.liveMandiPill}>
                <Text style={styles.liveMandiText}>📍 Live Mandi</Text>
              </View>
            </View>

            {/* UNIFIED HIGH-CONTRAST MANDI PRICE TABLE */}
            <View style={styles.posterUnifiedTableBox}>
              <View style={styles.posterTableHeaderRowDark}>
                <Text style={[styles.posterTableColHeaderDark, { flex: 1.25 }]}>MARKET LEVEL</Text>
                <Text style={[styles.posterTableColHeaderDark, { flex: 1.1 }]}>AVERAGE RATE</Text>
                <Text style={[styles.posterTableColHeaderDark, { flex: 1.25, textAlign: 'right' }]}>MIN — MAX RATE</Text>
              </View>

              {/* Row 1: Local (State) Level */}
              <View style={styles.posterTableRowLocal}>
                <View style={{ flex: 1.25 }}>
                  <View style={styles.posterMarketTagLocalBadge}>
                    <Text style={styles.posterMarketTagLocalText}>🏛️ STATE</Text>
                  </View>
                </View>
                <View style={{ flex: 1.1 }}>
                  <View style={styles.posterAvgPillLocal}>
                    <Text style={styles.posterAvgRateWhite}>
                      {selectedCropForShare.localAvgRate != null ? `${formatInr(selectedCropForShare.localAvgRate)}` : '-'}
                      <Text style={styles.posterUnitInlineWhite}>/{selectedCropForShare.unit}</Text>
                    </Text>
                  </View>
                </View>
                <View style={{ flex: 1.25, alignItems: 'flex-end' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                    <Text style={styles.posterMinValTextSmall}>{selectedCropForShare.localMinRate != null ? formatInr(selectedCropForShare.localMinRate) : '-'}</Text>
                    <Text style={{ fontSize: 9.5, color: '#94a3b8' }}>-</Text>
                    <Text style={styles.posterMaxValTextSmall}>{selectedCropForShare.localMaxRate != null ? formatInr(selectedCropForShare.localMaxRate) : '-'}</Text>
                  </View>
                </View>
              </View>

              <View style={styles.posterTableDividerLine} />

              {/* Row 2: All India Level */}
              <View style={styles.posterTableRowNational}>
                <View style={{ flex: 1.25 }}>
                  <View style={styles.posterMarketTagNationalBadge}>
                    <Text style={styles.posterMarketTagNationalText}>🇮🇳 NATIONAL</Text>
                  </View>
                </View>
                <View style={{ flex: 1.1 }}>
                  <View style={styles.posterAvgPillNational}>
                    <Text style={styles.posterAvgRateWhite}>
                      {selectedCropForShare.nationalAvgRate != null ? `${formatInr(selectedCropForShare.nationalAvgRate)}` : '-'}
                      <Text style={styles.posterUnitInlineWhite}>/{selectedCropForShare.unit}</Text>
                    </Text>
                  </View>
                </View>
                <View style={{ flex: 1.25, alignItems: 'flex-end' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                    <Text style={styles.posterMinValTextSmall}>{selectedCropForShare.nationalMinRate != null ? formatInr(selectedCropForShare.nationalMinRate) : '-'}</Text>
                    <Text style={{ fontSize: 9.5, color: '#94a3b8' }}>-</Text>
                    <Text style={styles.posterMaxValTextSmall}>{selectedCropForShare.nationalMaxRate != null ? formatInr(selectedCropForShare.nationalMaxRate) : '-'}</Text>
                  </View>
                </View>
              </View>
            </View>

            {/* App CTA Text Banner (English ONLY) */}
            <View style={styles.posterAppCtaBox}>
              <Text style={styles.posterAppCtaText}>
                🌟 NEW FARMER FEATURES: Live Mandi Rates • Farm Accounts & Ledger • Crop Doctor Advisory
              </Text>
            </View>

            {/* OFFICIAL WELCOME BONUS VOUCHER CARD */}
            <View style={styles.posterVoucherCardBox}>
              <View style={styles.posterVoucherTopHeader}>
                <Text style={styles.posterVoucherTitle}>🎟️ OFFICIAL WELCOME BONUS VOUCHER 🎟️</Text>
              </View>
              <View style={styles.posterVoucherBodyContainer}>
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 3 }}>
                    <Text style={styles.posterVoucherMainText}>Register on Web/App & Get</Text>
                    <Text style={styles.posterVoucherBenefitHighlight}>Rs. {bonusAmount} FREE BONUS!</Text>
                  </View>
                  <Text style={styles.posterVoucherSubtext}>Enter referral code during signup on web/app to claim reward</Text>
                </View>
                <View style={styles.posterVoucherCodeBadgeBox}>
                  <Text style={styles.posterVoucherCodeLabel}>REFERRAL CODE</Text>
                  <Text style={styles.posterVoucherCodeText}>{userRefCode}</Text>
                </View>
              </View>
            </View>

            {/* Bottom Footer Note with VERIFIED Badge */}
            <View style={styles.posterFooterVoucherNote}>
              <Text style={styles.posterFooterVoucherText}>
                Computer Generated Official Rate Card • FarmsKing Platform
              </Text>
              <View style={styles.posterOfficialPillBottom}>
                <BrandLogo size={14} useGoldRing useHdQuality />
                <Text style={styles.posterOfficialText}>✓ VERIFIED DIGITAL RECORD</Text>
              </View>
            </View>

            {/* Top-Layer Overlay Watermark Grid across Rates & Card Content */}
            <View style={styles.posterWatermarkGridContainer} pointerEvents="none">
              {Array.from({ length: 9 }).map((_, rowIndex) => (
                <View key={rowIndex} style={styles.posterWatermarkRow}>
                  {Array.from({ length: 3 }).map((_, colIndex) => (
                    <View key={colIndex} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginHorizontal: 4 }}>
                      <BrandLogo size={16} useGoldRing />
                      <Text style={styles.posterWatermarkTileText}>FarmsKing</Text>
                    </View>
                  ))}
                </View>
              ))}
            </View>
          </ViewShot>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.lg,
    padding: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginVertical: 0,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    paddingBottom: 5,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    fontSize: 15,
    fontFamily: FONT.extraBold,
    color: '#0f172a',
    letterSpacing: -0.1,
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fee2e2',
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: RADIUS.pill,
  },
  redDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#dc2626',
  },
  liveText: {
    fontSize: 9,
    fontFamily: FONT.bold,
    color: '#dc2626',
    letterSpacing: 0.2,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#dcfce7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  pillText: {
    fontSize: 9.5,
    fontFamily: FONT.bold,
    color: '#15803d',
  },
  spinner: { marginVertical: 8 },
  emptyText: { color: '#64748b', fontSize: 11.5, fontFamily: FONT.medium },
  columnHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
    paddingBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  columnHeader: {
    fontSize: 10.5,
    fontFamily: FONT.extraBold,
    color: '#0f172a',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  cropColumn: { flex: 1.05, minWidth: 0, paddingRight: 4 },
  rateColumn: { flex: 1, minWidth: 0, alignItems: 'flex-start', paddingRight: 4 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#f8fafc',
  },
  cropName: {
    fontSize: 13.5,
    fontFamily: FONT.bold,
    color: '#0f172a',
  },
  cropNameClickable: {
    fontSize: 13.5,
    fontFamily: FONT.extraBold,
    color: '#1d4ed8',
    textDecorationLine: 'underline',
  },
  cropUnitSub: {
    fontSize: 10,
    fontFamily: FONT.bold,
    color: '#334155',
    marginTop: 1,
  },
  rateDetailBox: {
    gap: 2,
    width: '100%',
    minWidth: 0,
  },
  rateLabelPrefix: {
    fontSize: 10,
    fontFamily: FONT.bold,
    color: '#334155',
  },
  rateValueAvg: {
    fontSize: 12.5,
    fontFamily: FONT.extraBold,
    color: theme.primary,
  },
  minMaxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    columnGap: 5,
    rowGap: 1,
  },
  minText: {
    fontSize: 9,
    fontFamily: FONT.medium,
    color: '#15803d',
  },
  maxText: {
    fontSize: 9,
    fontFamily: FONT.medium,
    color: '#dc2626',
  },
  dashText: {
    fontSize: 15,
    fontFamily: FONT.extraBold,
    color: '#1e293b',
  },
  shareColumn: { width: 34, alignItems: 'center', flexShrink: 0 },
  shareButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  uiCtaBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#f0fdf4',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  uiCtaText: {
    fontSize: 10,
    fontFamily: FONT.bold,
    color: '#166534',
  },
  uiCtaTextHindi: {
    fontSize: 9.5,
    fontFamily: FONT.bold,
    color: '#15803d',
    marginTop: 1,
  },
  uiReferralBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#fffbe6',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
    marginTop: 4,
    borderWidth: 1,
    borderColor: '#fde68a',
  },
  uiReferralLabel: {
    fontSize: 10,
    fontFamily: FONT.bold,
    color: '#92400e',
  },
  uiReferralLabelHindi: {
    fontSize: 9.5,
    fontFamily: FONT.bold,
    color: '#b45309',
    marginTop: 1,
  },
  uiCodeBadge: {
    backgroundColor: '#16a34a',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  uiCodeBadgeText: {
    fontSize: 10.5,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
    letterSpacing: 0.5,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: RADIUS.lg,
    borderTopRightRadius: RADIUS.lg,
    padding: SPACING.md,
    gap: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  modalTitle: {
    fontSize: 15,
    fontFamily: FONT.bold,
    color: '#0f172a',
  },
  modalSub: {
    fontSize: 12,
    fontFamily: FONT.medium,
    color: '#64748b',
    marginBottom: 4,
  },
  shareOptionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#f8fafc',
    padding: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionTitle: {
    fontSize: 13,
    fontFamily: FONT.bold,
    color: '#0f172a',
  },
  optionSub: {
    fontSize: 10.5,
    fontFamily: FONT.medium,
    color: '#64748b',
    marginTop: 2,
  },
  offscreenContainer: {
    position: 'absolute',
    left: -9999,
    top: -9999,
    opacity: 0,
  },
  posterCard: {
    width: 340,
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.lg,
    padding: 12,
    borderWidth: 2,
    borderColor: '#16a34a',
    gap: 8,
    position: 'relative',
    overflow: 'hidden',
  },
  posterWatermarkGridContainer: {
    position: 'absolute',
    top: -40,
    bottom: -40,
    left: -50,
    right: -50,
    flexDirection: 'column',
    justifyContent: 'space-around',
    opacity: 0.08,
    transform: [{ rotate: '-15deg' }],
  },
  posterWatermarkRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginVertical: 4,
  },
  posterWatermarkTileText: {
    fontSize: 16,
    fontFamily: FONT.extraBold,
    color: '#166534',
    marginHorizontal: 4,
  },
  posterTopGreenStripe: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 4,
    backgroundColor: '#16a34a',
  },
  posterVoucherHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    paddingTop: 4,
    paddingBottom: 6,
    borderBottomWidth: 1.5,
    borderBottomColor: '#e2e8f0',
  },
  posterVchNo: {
    fontSize: 11,
    fontFamily: FONT.extraBold,
    color: '#0f172a',
  },
  posterVchDate: {
    fontSize: 9.5,
    fontFamily: FONT.bold,
    color: '#475569',
  },
  posterDateTimePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  posterDateTimePillText: {
    fontSize: 9.5,
    fontFamily: FONT.extraBold,
    color: '#15803d',
  },
  posterVchBrandTitle: {
    fontSize: 16,
    fontFamily: FONT.extraBold,
    color: '#16a34a',
    letterSpacing: -0.2,
  },
  posterVchBrandSub: {
    fontSize: 8.5,
    fontFamily: FONT.medium,
    color: '#64748b',
  },
  posterOfficialPill: {
    borderWidth: 1.5,
    borderColor: '#16a34a',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  posterOfficialText: {
    fontSize: 8.5,
    fontFamily: FONT.extraBold,
    color: '#16a34a',
    letterSpacing: 0.5,
  },
  posterOfficialPillBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginTop: 3,
    alignSelf: 'center',
  },
  posterRedPillBanner: {
    backgroundColor: '#16a34a',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    alignSelf: 'center',
    marginVertical: 2,
  },
  posterRedPillText: {
    fontSize: 10,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
    letterSpacing: 0.4,
  },
  posterCropHeaderBoxHighlight: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1.5,
    borderColor: '#16a34a',
    borderRadius: RADIUS.md,
    paddingHorizontal: 10,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  posterCropLabelSub: {
    fontSize: 8.5,
    fontFamily: FONT.extraBold,
    color: '#166534',
    letterSpacing: 0.3,
  },
  posterCropTitleHighlight: {
    fontSize: 14.5,
    fontFamily: FONT.extraBold,
    color: '#0f172a',
    marginTop: 1,
  },
  posterCropUnitBadge: {
    fontSize: 10,
    fontFamily: FONT.bold,
    color: '#16a34a',
  },
  liveMandiPill: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  liveMandiText: {
    fontSize: 9,
    fontFamily: FONT.bold,
    color: '#15803d',
  },
  posterUnifiedTableBox: {
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#0f172a',
    borderRadius: RADIUS.md,
    overflow: 'hidden',
  },
  posterTableHeaderRowDark: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0f172a',
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  posterTableColHeaderDark: {
    fontSize: 8.5,
    fontFamily: FONT.extraBold,
    color: '#f8fafc',
    letterSpacing: 0.3,
  },
  posterTableRowLocal: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0fdf4',
    paddingHorizontal: 8,
    paddingVertical: 7,
  },
  posterTableRowNational: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0f9ff',
    paddingHorizontal: 8,
    paddingVertical: 7,
  },
  posterTableDividerLine: {
    height: 1,
    backgroundColor: '#cbd5e1',
  },
  posterMarketTagLocalBadge: {
    backgroundColor: '#dcfce7',
    borderWidth: 1,
    borderColor: '#86efac',
    borderRadius: RADIUS.sm,
    paddingHorizontal: 6,
    paddingVertical: 3,
    alignSelf: 'flex-start',
  },
  posterMarketTagLocalText: {
    fontSize: 9,
    fontFamily: FONT.extraBold,
    color: '#166534',
  },
  posterMarketTagNationalBadge: {
    backgroundColor: '#e0f2fe',
    borderWidth: 1,
    borderColor: '#7dd3fc',
    borderRadius: RADIUS.sm,
    paddingHorizontal: 6,
    paddingVertical: 3,
    alignSelf: 'flex-start',
  },
  posterMarketTagNationalText: {
    fontSize: 9,
    fontFamily: FONT.extraBold,
    color: '#0369a1',
  },
  posterAvgPillLocal: {
    backgroundColor: '#16a34a',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
    alignSelf: 'flex-start',
  },
  posterAvgPillNational: {
    backgroundColor: '#0284c7',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
    alignSelf: 'flex-start',
  },
  posterAvgRateWhite: {
    fontSize: 12,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
  posterUnitInlineWhite: {
    fontSize: 8,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  posterMinValTextSmall: {
    fontSize: 10,
    fontFamily: FONT.extraBold,
    color: '#15803d',
  },
  posterMaxValTextSmall: {
    fontSize: 10,
    fontFamily: FONT.extraBold,
    color: '#dc2626',
  },
  posterMinValText: {
    fontSize: 10,
    fontFamily: FONT.medium,
    color: '#475569',
  },
  posterMaxValText: {
    fontSize: 10,
    fontFamily: FONT.medium,
    color: '#475569',
  },
  posterAppCtaBox: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: RADIUS.md,
    padding: 6,
    alignItems: 'center',
  },
  posterAppCtaText: {
    fontSize: 9.5,
    fontFamily: FONT.bold,
    color: '#166534',
    textAlign: 'center',
  },
  posterAppCtaTextHindi: {
    fontSize: 9,
    fontFamily: FONT.bold,
    color: '#15803d',
    textAlign: 'center',
    marginTop: 1,
  },
  posterVoucherCardBox: {
    backgroundColor: '#fffdf0',
    borderWidth: 1.5,
    borderColor: '#d97706',
    borderStyle: 'dashed',
    borderRadius: RADIUS.md,
    overflow: 'hidden',
  },
  posterVoucherTopHeader: {
    backgroundColor: '#fef3c7',
    paddingVertical: 3.5,
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#fde68a',
  },
  posterVoucherTitle: {
    fontSize: 9.5,
    fontFamily: FONT.extraBold,
    color: '#b45309',
    letterSpacing: 0.4,
  },
  posterVoucherBodyContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 8,
    gap: 8,
  },
  posterVoucherMainText: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
    color: '#0f172a',
  },
  posterVoucherBenefitHighlight: {
    fontSize: 11.5,
    fontFamily: FONT.extraBold,
    color: '#16a34a',
  },
  posterVoucherSubtext: {
    fontSize: 8.5,
    fontFamily: FONT.medium,
    color: '#64748b',
  },
  posterVoucherCodeBadgeBox: {
    backgroundColor: '#16a34a',
    borderRadius: RADIUS.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignItems: 'center',
    minWidth: 95,
  },
  posterVoucherCodeLabel: {
    fontSize: 7.5,
    fontFamily: FONT.extraBold,
    color: '#dcfce7',
    letterSpacing: 0.4,
  },
  posterVoucherCodeText: {
    fontSize: 11.5,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
    letterSpacing: 0.8,
  },
  posterFooterVoucherNote: {
    alignItems: 'center',
    marginTop: 2,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  posterFooterVoucherText: {
    fontSize: 8.5,
    fontFamily: FONT.bold,
    color: '#64748b',
  },
  posterFooterVoucherSub: {
    fontSize: 8,
    fontFamily: FONT.medium,
    color: '#94a3b8',
  },
  multiMandiBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    borderRadius: RADIUS.md,
    paddingVertical: 6,
    paddingHorizontal: 10,
    marginTop: 4,
    marginBottom: 8,
  },
  multiMandiBtnText: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
    color: '#1d4ed8',
  },
  mandiModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  mandiModalContainer: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: '#93c5fd',
    gap: 12,
  },
  mandiModalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  mandiModalTitle: {
    fontSize: 14,
    fontFamily: FONT.extraBold,
    color: '#1e40af',
  },
  mandiCropPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill || 12,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  mandiCropPillActive: {
    backgroundColor: '#2563eb',
    borderColor: '#2563eb',
  },
  mandiCropPillText: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#475569',
  },
  mandiCropPillTextActive: {
    color: '#ffffff',
  },
  mandiTable: {
    gap: 8,
  },
  mandiTableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f8fafc',
    padding: 10,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  mandiTableRowBest: {
    backgroundColor: '#f0fdf4',
    borderColor: '#86efac',
  },
  mandiNameText: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#0f172a',
  },
  mandiDistanceText: {
    fontSize: 10,
    fontFamily: FONT.medium,
    color: '#64748b',
    marginTop: 2,
  },
  mandiPriceText: {
    fontSize: 13,
    fontFamily: FONT.extraBold,
    color: '#0f172a',
  },
  bestPriceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#16a34a',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.xs,
  },
  bestPriceBadgeText: {
    fontSize: 8.5,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
  mandiModalCloseBtn: {
    alignItems: 'center',
    paddingVertical: 9,
    backgroundColor: '#f1f5f9',
    borderRadius: RADIUS.sm,
    marginTop: 4,
  },
  mandiModalCloseText: {
    color: '#475569',
    fontSize: 11.5,
    fontFamily: FONT.bold,
  },
  stateSummaryBox: {
    flexDirection: 'row',
    gap: 8,
    marginVertical: 4,
  },
  summaryItemCardGreen: {
    flex: 1,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: RADIUS.sm,
    padding: 8,
  },
  summaryLabelGreen: {
    fontSize: 9,
    fontFamily: FONT.extraBold,
    color: '#166534',
  },
  summaryValueGreen: {
    fontSize: 13.5,
    fontFamily: FONT.extraBold,
    color: '#15803d',
    marginTop: 2,
  },
  summarySubGreen: {
    fontSize: 9.5,
    fontFamily: FONT.medium,
    color: '#166534',
    marginTop: 1,
  },
  summaryItemCardRed: {
    flex: 1,
    backgroundColor: '#fff1f2',
    borderWidth: 1,
    borderColor: '#fecdd3',
    borderRadius: RADIUS.sm,
    padding: 8,
  },
  summaryLabelRed: {
    fontSize: 9,
    fontFamily: FONT.extraBold,
    color: '#9f1239',
  },
  summaryValueRed: {
    fontSize: 13.5,
    fontFamily: FONT.extraBold,
    color: '#be123c',
    marginTop: 2,
  },
  summarySubRed: {
    fontSize: 9.5,
    fontFamily: FONT.medium,
    color: '#9f1239',
    marginTop: 1,
  },
  sectionSubtitleText: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
    color: '#475569',
    marginTop: 2,
    marginBottom: 2,
  },
  mandiLowPriceText: {
    fontSize: 10,
    fontFamily: FONT.medium,
    color: '#64748b',
  },
});

