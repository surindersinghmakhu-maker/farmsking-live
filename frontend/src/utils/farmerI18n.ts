import type { Language } from '@/src/constants/translations';

const STAGE_MAP: Record<string, { en: string; pa: string; hi: string }> = {
  PLANTATION: { en: '🌱 Plantation', pa: '🌱 ਬਿਜਾਈ / ਲਵਾਈ', hi: '🌱 बुवाई / रोपाई' },
  SOWING: { en: '🌱 Plantation / Sowing', pa: '🌱 ਬਿਜਾਈ / ਲਵਾਈ', hi: '🌱 बुवाई / रोपाई' },
  VEGETATIVE: { en: '🌿 Growing Stage', pa: '🌿 ਵਧਣ ਦਾ ਸਮਾਂ', hi: '🌿 बढ़ने की अवस्था' },
  GROWTH: { en: '🌿 Growing Stage', pa: '🌿 ਵਧਣ ਦਾ ਸਮਾਂ', hi: '🌿 बढ़ने की अवस्था' },
  FLOWERING: { en: '🌸 Flowering', pa: '🌸 ਫੁੱਲ ਆਉਣਾ', hi: '🌸 फूल आना' },
  HARVESTING: { en: '🌾 Harvesting', pa: '🌾 ਵਾਢੀ / ਕਟਾਈ', hi: '🌾 कटाई / तुड़ाई' },
  COMPLETED: { en: 'Completed', pa: 'ਮੁਕੰਮਲ', hi: 'पूर्ण' },
};

const WORK_TYPE_MAP: Record<string, { en: string; pa: string; hi: string }> = {
  planting: { en: 'Planting', pa: 'ਬਿਜਾਈ / ਲਵਾਈ', hi: 'बुवाई / रोपाई' },
  sowing: { en: 'Sowing', pa: 'ਬਿਜਾਈ', hi: 'बुवाई' },
  weeding: { en: 'Weeding', pa: 'ਗੋਡੀ / ਨਦੀਨ', hi: 'निराई / गुड़ाई' },
  harvesting: { en: 'Harvesting', pa: 'ਵਾਢੀ / ਤੁੜਾਈ', hi: 'कटाई / तुड़ाई' },
  spraying: { en: 'Spraying', pa: 'ਸਪਰੇਅ', hi: 'स्प्रे' },
  irrigation: { en: 'Irrigation', pa: 'ਸਿੰਚਾਈ / ਪਾਣੀ', hi: 'सिंचाई / पानी' },
  fertilizer: { en: 'Fertilizer', pa: 'ਖਾਦ ਪਾਉਣਾ', hi: 'खाद डालना' },
  pruning: { en: 'Pruning', pa: 'ਕਟਾਈ-ਛਾਂਟੀ', hi: 'कटाई-छंटाई' },
  general: { en: 'General', pa: 'ਆਮ ਕੰਮ', hi: 'सामान्य काम' },
  leave: { en: 'Leave / Absent', pa: 'ਛੁੱਟੀ / ਗੈਰ-ਹਾਜ਼ਰ', hi: 'छुट्टी / अनुपस्थित' },
  absent: { en: 'Leave / Absent', pa: 'ਛੁੱਟੀ / ਗੈਰ-ਹਾਜ਼ਰ', hi: 'छुट्टी / अनुपस्थित' },
};

const UNIT_MAP: Record<string, { en: string; pa: string; hi: string }> = {
  days: { en: 'Days', pa: 'ਦਿਨ', hi: 'दिन' },
  day: { en: 'Day', pa: 'ਦਿਨ', hi: 'दिन' },
  daily: { en: 'Daily', pa: 'ਰੋਜ਼ਾਨਾ', hi: 'दैनिक' },
  hours: { en: 'Hours', pa: 'ਘੰਟੇ', hi: 'घंटे' },
  hour: { en: 'Hour', pa: 'ਘੰਟਾ', hi: 'घंटा' },
  lumpsum: { en: 'Lumpsum', pa: 'ਠੇਕਾ', hi: 'एकमुश्त' },
  contract: { en: 'Contract', pa: 'ਠੇਕਾ', hi: 'ठेका' },
  kg: { en: 'Kg', pa: 'ਕਿਲੋ', hi: 'किग्रा' },
  quintal: { en: 'Quintal', pa: 'ਕੁਇੰਟਲ', hi: 'क्विंटल' },
  ton: { en: 'Ton', pa: 'ਟਨ', hi: 'टन' },
  bag: { en: 'Bag', pa: 'ਥੈਲਾ', hi: 'बैग' },
  bags: { en: 'Bags', pa: 'ਥੈਲੇ', hi: 'बैग' },
  litre: { en: 'Litre', pa: 'ਲੀਟਰ', hi: 'लीटर' },
  acre: { en: 'Acre', pa: 'ਏਕੜ', hi: 'एकड़' },
  kanal: { en: 'Kanal', pa: 'ਕਨਾਲ', hi: 'कनाल' },
  bigha: { en: 'Bigha', pa: 'ਵਿੱਘਾ', hi: 'बीघा' },
};

const PAYMENT_MODE_MAP: Record<string, { en: string; pa: string; hi: string }> = {
  CASH: { en: 'Cash', pa: 'ਨਕਦ', hi: 'नकद' },
  UPI: { en: 'UPI', pa: 'UPI', hi: 'UPI' },
  BANK_TRANSFER: { en: 'Bank', pa: 'ਬੈਂਕ', hi: 'बैंक' },
  CHEQUE: { en: 'Cheque', pa: 'ਚੈੱਕ', hi: 'चेक' },
  CREDIT: { en: 'Credit (Udhar)', pa: 'ਉਧਾਰ', hi: 'उधार' },
  ONLINE: { en: 'Online', pa: 'ਆਨਲਾਈਨ', hi: 'ऑनलाइन' },
};

const EXPENSE_CAT_MAP: Record<string, { pa: string; hi: string }> = {
  cultivation: { pa: 'ਵਹਾਈ ਤੇ ਜ਼ਮੀਨ ਤਿਆਰੀ', hi: 'जुताई और खेत की तैयारी' },
  sowing_seeds: { pa: 'ਬੀਜ ਤੇ ਬਿਜਾਈ', hi: 'बीज और बुवाई' },
  fertilizer: { pa: 'ਖਾਦ ਤੇ ਰੂੜੀ', hi: 'खाद और उर्वरक' },
  crop_care: { pa: 'ਫਸਲ ਸੰਭਾਲ ਤੇ ਸੁਰੱਖਿਆ', hi: 'फसल देखभाल और सुरक्षा' },
  irrigation_power: { pa: 'ਸਿੰਚਾਈ, ਡੀਜ਼ਲ ਤੇ ਬਿਜਲੀ', hi: 'सिंचाई, डीजल और बिजली' },
  spray_pesticide: { pa: 'ਸਪਰੇਅ ਤੇ ਦਵਾਈਆਂ', hi: 'स्प्रे और कीटनाशक' },
  labour: { pa: 'ਲੇਬਰ ਤੇ ਦਿਹਾੜੀ', hi: 'मजदूरी और दिहाड़ी' },
  machinery_equipment: { pa: 'ਮਸ਼ੀਨਰੀ ਤੇ ਟਰੈਕਟਰ ਕਿਰਾਇਆ', hi: 'मशीनरी और ट्रैक्टर किराया' },
  harvesting: { pa: 'ਵਾਢੀ ਤੇ ਥ੍ਰੈਸ਼ਿੰਗ', hi: 'कटाई और थ्रेशिंग' },
  transport: { pa: 'ਢੁਆਈ ਤੇ ਕਿਰਾਇਆ', hi: 'परिवहन और भाड़ा' },
  mandi_packing: { pa: 'ਪੈਕਿੰਗ ਤੇ ਮੰਡੀ ਖਰਚੇ', hi: 'पैकिंग और मंडी खर्च' },
  other: { pa: 'ਹੋਰ ਖੇਤੀ ਖਰਚੇ', hi: 'अन्य खेती खर्च' },
};

function pickLang(lang: Language): 'en' | 'pa' | 'hi' {
  if (lang === 'pa' || lang === 'hi') return lang;
  return 'en';
}

export function translateCropStage(stage: string | undefined | null, lang: Language): string {
  const key = String(stage || '').trim().toUpperCase();
  const entry = STAGE_MAP[key];
  if (!entry) return String(stage || '');
  return entry[pickLang(lang)];
}

export function translateWorkTypeLabel(workType: string | undefined | null, lang: Language): string {
  const raw = String(workType || '').trim();
  const key = raw.toLowerCase();
  if (key.includes('leave') || key === 'absent') return WORK_TYPE_MAP.leave[pickLang(lang)];
  const entry = WORK_TYPE_MAP[key];
  return entry ? entry[pickLang(lang)] : raw;
}

export function translateUnitLabel(unit: string | undefined | null, lang: Language): string {
  const raw = String(unit || '').trim();
  const entry = UNIT_MAP[raw.toLowerCase()];
  return entry ? entry[pickLang(lang)] : raw;
}

export function translatePaymentModeLabel(mode: string | undefined | null, lang: Language): string {
  const raw = String(mode || '').trim();
  const entry = PAYMENT_MODE_MAP[raw.toUpperCase()];
  return entry ? entry[pickLang(lang)] : raw;
}

export function getExpenseCategoryLabel(
  cat: { key?: string; labelEn?: string; labelPa?: string; labelHi?: string } | undefined | null,
  lang: Language,
): string {
  if (!cat) return '';
  const l = pickLang(lang);
  if (l === 'pa') {
    if (cat.labelPa && cat.labelPa !== cat.labelEn) return cat.labelPa;
    if (cat.key && EXPENSE_CAT_MAP[cat.key]) return EXPENSE_CAT_MAP[cat.key].pa;
  }
  if (l === 'hi') {
    if (cat.labelHi && cat.labelHi !== cat.labelEn) return cat.labelHi;
    if (cat.key && EXPENSE_CAT_MAP[cat.key]) return EXPENSE_CAT_MAP[cat.key].hi;
  }
  return cat.labelEn || cat.labelPa || cat.labelHi || cat.key || '';
}

const ORDER_STATUS_MAP: Record<string, { en: string; pa: string; hi: string }> = {
  PLACED: { en: 'Placed', pa: 'ਦਰਜ', hi: 'दर्ज' },
  PENDING: { en: 'Pending', pa: 'ਬਕਾਇਆ', hi: 'लंबित' },
  CONFIRMED: { en: 'Confirmed', pa: 'ਪੱਕਾ', hi: 'पुष्ट' },
  PACKING: { en: 'Packing', pa: 'ਪੈਕਿੰਗ', hi: 'पैकिंग' },
  PACKED: { en: 'Packed', pa: 'ਪੈਕ', hi: 'पैक' },
  DISPATCHED: { en: 'Dispatched', pa: 'ਭੇਜਿਆ', hi: 'रवाना' },
  PROCESSING: { en: 'Processing', pa: 'ਪ੍ਰਕਿਰਿਆ', hi: 'प्रक्रियाधीन' },
  SHIPPED: { en: 'Shipped', pa: 'ਭੇਜਿਆ ਗਿਆ', hi: 'भेजा गया' },
  DELIVERED: { en: 'Delivered', pa: 'ਪਹੁੰਚਿਆ', hi: 'पहुँचाया गया' },
  CANCELLED: { en: 'Cancelled', pa: 'ਰੱਦ', hi: 'रद्द' },
  COMPLETED: { en: 'Completed', pa: 'ਪੂਰਾ', hi: 'पूर्ण' },
  ACTIVE: { en: 'Active', pa: 'ਸਰਗਰਮ', hi: 'सक्रिय' },
  READY_TO_SALE: { en: 'Ready', pa: 'ਤਿਆਰ', hi: 'तैयार' },
  BOOKED: { en: 'Booked', pa: 'ਬੁੱਕ', hi: 'बुक' },
  REJECTED: { en: 'Rejected', pa: 'ਨਾਮਨਜ਼ੂਰ', hi: 'अस्वीकृत' },
  PAID: { en: 'Paid', pa: 'ਭੁਗਤਾਨ', hi: 'भुगतान' },
  UNPAID: { en: 'Unpaid', pa: 'ਬਕਾਇਆ', hi: 'बकाया' },
};

export function translateOrderStatus(status: string | undefined | null, lang: Language): string {
  const raw = String(status || '').trim();
  const entry = ORDER_STATUS_MAP[raw.toUpperCase()];
  return entry ? entry[pickLang(lang)] : raw;
}

const NOTIF_TYPE_TITLE_MAP: Record<string, { en: string; pa: string; hi: string }> = {
  SPRAY_REMINDER: { en: 'Spray Reminder', pa: 'ਸਪਰੇਅ ਯਾਦ-ਦਹਾਨੀ', hi: 'स्प्रे रिमाइंडर' },
  PAYMENT_DUE: { en: 'Payment Due', pa: 'ਭੁਗਤਾਨ ਬਕਾਇਆ', hi: 'भुगतान बकाया' },
  ADVISOR_MESSAGE: { en: 'Doctor Message', pa: 'ਡਾਕਟਰ ਸੁਨੇਹਾ', hi: 'डॉक्टर संदेश' },
  CROP_PROBLEM_UPDATE: { en: 'Crop Update', pa: 'ਫ਼ਸਲ ਅੱਪਡੇਟ', hi: 'फसल अपडेट' },
  MARKET_RATE_ALERT: { en: 'Mandi Rate Alert', pa: 'ਮੰਡੀ ਭਾਅ ਅਲਰਟ', hi: 'मंडी भाव अलर्ट' },
  SYSTEM: { en: 'System Alert', pa: 'ਸਿਸਟਮ ਸੂਚਨਾ', hi: 'सिस्टम सूचना' },
};

export function translateNotificationTitle(type: string | undefined | null, rawTitle: string | undefined | null, lang: Language): string {
  const l = pickLang(lang);
  if (l === 'en') return String(rawTitle || '').trim();
  const key = String(type || '').trim().toUpperCase();
  const titleStr = String(rawTitle || '').trim();
  if (!titleStr) return NOTIF_TYPE_TITLE_MAP[key]?.[l] || '';
  // Localize known standard titles; keep custom user-generated titles untouched
  const lower = titleStr.toLowerCase();
  if (lower.includes('spray reminder')) return NOTIF_TYPE_TITLE_MAP.SPRAY_REMINDER[l];
  if (lower.includes('payment due')) return NOTIF_TYPE_TITLE_MAP.PAYMENT_DUE[l];
  if (lower.includes('new message') || lower.includes('advisor message') || lower.includes('doctor message')) {
    return NOTIF_TYPE_TITLE_MAP.ADVISOR_MESSAGE[l];
  }
  if (lower.includes('crop problem') || lower.includes('prescribed') || lower.includes('solution')) {
    return NOTIF_TYPE_TITLE_MAP.CROP_PROBLEM_UPDATE[l];
  }
  if (lower.includes('mandi') || lower.includes('market rate')) {
    return NOTIF_TYPE_TITLE_MAP.MARKET_RATE_ALERT[l];
  }
  return titleStr;
}

export function translateRelativeTime(iso: string, lang: Language): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  const l = pickLang(lang);
  if (mins < 1) return l === 'pa' ? 'ਹੁਣੇ' : l === 'hi' ? 'अभी' : 'Just now';
  if (mins < 60) return l === 'pa' ? `${mins} ਮਿੰਟ ਪਹਿਲਾਂ` : l === 'hi' ? `${mins} मिनट पहले` : `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return l === 'pa' ? `${hours} ਘੰਟੇ ਪਹਿਲਾਂ` : l === 'hi' ? `${hours} घंटे पहले` : `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return l === 'pa' ? `${days} ਦਿਨ ਪਹਿਲਾਂ` : l === 'hi' ? `${days} दिन पहले` : `${days}d ago`;
}
