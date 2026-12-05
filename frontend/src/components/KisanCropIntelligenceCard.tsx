import React, { useEffect, useMemo, useState } from 'react';
// Kisan Crop Intelligence Component - 2 Categories Architecture with Exact Dates, Advance vs Seasonal Filter & Language Selector
import {
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from '@/src/utils/haptics';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { useLanguage } from '@/src/store/language-context';
import { showToastInfo } from '@/src/components/GlobalToastHost';

const tap = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};

export type LangCode = 'en' | 'pa' | 'hi' | 'bn' | 'mr' | 'gu' | 'ta' | 'te' | 'kn' | 'ml';
export type MainTabType = 'DEMAND_PRICE' | 'SOWING_PLANNING';
export type SeasonType = 'ADVANCE_SEASONAL' | 'SEASONAL';

export interface LanguageItem {
  code: LangCode;
  nativeName: string;
}

export const LANG_LIST: LanguageItem[] = [
  { code: 'en', nativeName: 'English' },
];

export const EVENT_DAYS_OPTIONS = [
  { days: 30, labelEn: '📅 Next 30 Days' },
  { days: 60, labelEn: '📅 Next 60 Days' },
  { days: 90, labelEn: '📅 Next 90 Days' },
  { days: 120, labelEn: '📅 Next 120 Days' },
  { days: 999, labelEn: '🌟 All Days' },
];

export const SEASON_FILTER_OPTIONS = [
  { id: 'ALL_SEASONS', labelEn: '🌐 All Seasons' },
  { id: 'ADVANCE_SEASONAL', labelEn: '🌱 Advance Seasonal' },
  { id: 'SEASONAL', labelEn: '🌾 Main Seasonal' },
];

export const CROP_FILTER_OPTIONS = [
  { id: 'MY_CROPS', labelEn: '🌟 My Saved Crops' },
  { id: 'ALL', labelEn: '🌐 All Crops' },
  { id: 'VEG', labelEn: '🥬 Vegetables' },
  { id: 'FLOWERS', labelEn: '🌸 Flowers' },
  { id: 'GRAINS_CASH', labelEn: '🌾 Grains & Commercial' },
  { id: 'FRUITS', labelEn: '🍉 Fruits' },
  { id: 'FODDER', labelEn: '🌿 Green Fodder' },
];

export interface CropIntelligenceItem {
  cropName: Partial<Record<LangCode, string>> & { en: string };
  category: 'VEG' | 'FLOWERS' | 'GRAINS_CASH' | 'FRUITS' | 'FODDER';
  seasonType: SeasonType;
  stateRegion: string;
  statesListText: Partial<Record<LangCode, string>> & { en: string };
  localLangName: string;
  daysToEvent: number;
  eventDate: Partial<Record<LangCode, string>> & { en: string };
  sowWindow: Partial<Record<LangCode, string>> & { en: string };
  sowDates: Partial<Record<LangCode, string>> & { en: string };
  priceChange: Partial<Record<LangCode, string>> & { en: string };
  festivalName: Partial<Record<LangCode, string>> & { en: string };
  faithCategory: string;
  farmerAdvice: Partial<Record<LangCode, string>> & { en: string };
  harvestDelayAdvice: Partial<Record<LangCode, string>> & { en: string };
  targetFestivalSeason: Partial<Record<LangCode, string>> & { en: string };
  significance: Partial<Record<LangCode, string>> & { en: string };
  mandiImpact: Partial<Record<LangCode, string>> & { en: string };
  historicalMandiTrend?: Partial<Record<LangCode, string>> & { en: string };
}

export const UI_TRANSLATIONS: Record<string, {
  headerTitle: string;
  headerSub: string;
  tabDemand: string;
  tabSowing: string;
  cropFilterLabel: string;
  daysFilterLabel: string;
  seasonFilterLabel: string;
  eventDateLabel: string;
  sowDateLabel: string;
  cropLabel: string;
  stateLabel: string;
  localLangLabel: string;
  adviceHeaderLabel: string;
  harvestDelayHeaderLabel: string;
  targetFestivalHeaderLabel: string;
  significanceHeaderLabel: string;
  mandiHeaderLabel: string;
  historicalHeaderLabel: string;
  shareBtnLabel: string;
  emptyText: string;
}> = {
  en: {
    headerTitle: "Kisan Crop Demand & Sowing Intelligence Engine",
    headerSub: "Differentiate Advance Seasonal (Early Sowing) vs Main Seasonal crops to earn 2x-3x higher profits",
    tabDemand: "1. 📊 Mandi Demand & Rates",
    tabSowing: "2. 🌱 Sowing & Crop Planning",
    cropFilterLabel: "🌾 Select Crops:",
    daysFilterLabel: "📅 Days Filter:",
    seasonFilterLabel: "🌱 Sowing Season Type:",
    eventDateLabel: "📅 Peak Mandi Demand Date:",
    sowDateLabel: "⏱️ Optimal Sowing Window:",
    cropLabel: "🌾 Crop:",
    stateLabel: "📍 Target Regions:",
    localLangLabel: "🌐 Regional Names:",
    adviceHeaderLabel: "💡 Sowing & Field Prep Advice:",
    harvestDelayHeaderLabel: "🛑 Harvesting & Picking Stoppage Advisory:",
    targetFestivalHeaderLabel: "🎯 Target Season & Festival to Target:",
    significanceHeaderLabel: "📖 Cultural & Festive Significance:",
    mandiHeaderLabel: "📊 Mandi Demand & Price Impact:",
    historicalHeaderLabel: "📈 5-Year Historical Mandi Record (2021-2025):",
    shareBtnLabel: "📲 Share Advisory & Calendar Dates on WhatsApp",
    emptyText: "No crops match your selected filter in this tab. Try changing filters above!"
  },
};

export const CROP_INTELLIGENCE_DATA: CropIntelligenceItem[] = [
  // ==========================================
  // 🌸 FLOWERS (ONLY COMMERCIAL FLORICULTURE)
  // ==========================================
  {
    cropName: {
      en: "Flowers (Commercial Flowers & Floriculture)",
    },
    category: "FLOWERS",
    seasonType: "SEASONAL",
    stateRegion: "ALL_INDIA",
    statesListText: {
      en: "Punjab, Maharashtra, UP, West Bengal, Tamil Nadu, Karnataka, MP, Gujarat",
    },
    localLangName: "Flowers",
    daysToEvent: 37,
    eventDate: {
      en: "Oct 11 - Oct 19 (Sharad Navratri & Durga Puja)",
    },
    sowWindow: { en: "🌱 Year-round Flush Sowing: Jun 15 - Jul 15", },
    sowDates: { en: "Sowing / Transplanting: Jun 15 - Jul 15", },
    priceChange: { en: "▲ 3x Mandi Surge (₹120-₹250/kg)", },
    festivalName: {
      en: "🛕 Sharad Navratri, Durga Puja & Wedding Season",
    },
    faithCategory: "⭐ Worship & Festival Decoration",
    harvestDelayAdvice: {
      en: "🛑 Picking Delay Advisory: Stop picking flowers 4 days prior to Navratri/Durga Puja to capture 3x peak surge rates (₹120-₹250/kg) in wholesale mandis.",
    },
    targetFestivalSeason: {
      en: "🎯 Target Season: Sharad Navratri, Durga Puja & Diwali Worship (Peak Market: Oct 11 - Nov 01)",
    },
    farmerAdvice: {
      en: "🌹 Plant early saplings in mid-June with 45x45 cm spacing. Apply neem oil spray every 10 days to protect blooms for October festival flushes.",
    },
    significance: {
      en: "Navratri & Durga Puja festival where millions offer fresh garlands & petals for deity worship and mandap decorations.",
    },
    mandiImpact: {
      en: "Wholesale mandi rate for flower garlands hits ₹120-₹250/kg across Ghazipur, Dadar & Bangalore flower markets.",
    },
    historicalMandiTrend: {
      en: "📊 5-Year Mandi Record (2021-2025): Flowers surge 3x-4x to ₹120-₹250/kg during Navratri & Diwali compared to normal ₹30-₹50/kg off-season rates.",
    }
  },

  // ==========================================
  // 🌱 ADVANCE SEASONAL VEGETABLES & CROPS
  // ==========================================
  {
    cropName: { en: "Early Peas (Pisum sativum)", },
    category: "VEG",
    seasonType: "ADVANCE_SEASONAL",
    stateRegion: "NORTH",
    statesListText: {
      en: "Punjab, Himachal, UP, MP, Karnataka",
    },
    localLangName: "Pan-India Market",
    daysToEvent: 63,
    eventDate: { en: "Nov 06 - Dec 31 (Diwali & Winter Weddings)", },
    sowWindow: { en: "🌱 Advance Sowing: Sep 05 - Sep 20 (AP-3 / Matar 10)", },
    sowDates: { en: "Sowing Window: Sep 05 - Sep 20", },
    priceChange: { en: "▲ 3x Rate Surge (₹80-₹140/kg)", },
    festivalName: { en: "🪔 Diwali & Winter Wedding Catering Demand", },
    faithCategory: "⭐ Advance Festive & Marriage Catering Demand",
    harvestDelayAdvice: {
      en: "🛑 Harvesting Delay Advisory: Do not pick immature pods. Delay pod picking by 3-5 days to align with Diwali week when rates peak at ₹80-₹140/kg.",
    },
    targetFestivalSeason: {
      en: "🎯 Target Season: Early Winter, Diwali & Marriage Season Catering (Target Harvest: Nov 01 - Nov 20)",
    },
    farmerAdvice: {
      en: "🫛 Sow early varieties AP-3 or Matar 10 between Sep 05-20. Treat seed with Rhizobium culture to harvest during Diwali & marriage season.",
    },
    significance: {
      en: "Diwali feasts and lavish North Indian wedding banquets consume massive quantities of fresh green peas (Matar Paneer, Pulao).",
    },
    mandiImpact: {
      en: "Early peas arriving in early November command ₹80-₹140/kg in Delhi Azadpur, Ludhiana & Chandigarh mandis before bulk harvest arrives.",
    },
    historicalMandiTrend: {
      en: "📊 5-Year Mandi Record (2021-2025): Early November peas opened at ₹80-₹140/kg, whereas main-season December crop fell to ₹20-₹30/kg.",
    }
  },

  {
    cropName: { en: "Early Cauliflower (Brassica oleracea)", },
    category: "VEG",
    seasonType: "ADVANCE_SEASONAL",
    stateRegion: "NORTH",
    statesListText: {
      en: "Punjab, Haryana, HP, UP, Bihar",
    },
    localLangName: "Pan-India Market",
    daysToEvent: 44,
    eventDate: { en: "Oct 18 - Nov 05 (Post-Navratri & Dussehra)", },
    sowWindow: { en: "🌱 Advance Nursery: Jul 15 - Aug 10 (Pusa Katki)", },
    sowDates: { en: "Nursery / Transplanting: Jul 15 - Aug 10", },
    priceChange: { en: "▲ +120% Price Premium (₹45-₹70/kg)", },
    festivalName: { en: "🏹 Dussehra & Post-Fasting Feast Demand", },
    faithCategory: "⭐ Post-Fasting Fresh Veggie Demand",
    harvestDelayAdvice: {
      en: "🛑 Picking Delay Advisory: Delay cauliflower harvesting by 5 days until Navratri fasting ends (Oct 18). Demand surges immediately after fasting, pushing rates to ₹45-₹70/kg.",
    },
    targetFestivalSeason: {
      en: "🎯 Target Season: Post-Navratri, Dussehra & Diwali Fresh Veggie Demand (Target Harvest: Oct 15 - Oct 30)",
    },
    farmerAdvice: {
      en: "🥦 Sow early variety Pusa Katki or Early Kunwari in July. Ensure ridge planting to protect young plants from monsoon waterlogging.",
    },
    significance: {
      en: "After 9 days of strict Navratri fasting, North Indian households resume buying fresh green vegetables, causing a massive demand spike.",
    },
    mandiImpact: {
      en: "Early cauliflower commands ₹45-₹70/kg in October mandis, compared to ₹10-₹15/kg in peak winter (January).",
    },
    historicalMandiTrend: {
      en: "📊 5-Year Mandi Record (2021-2025): October early cauliflower fetched ₹45-₹70/kg average across Punjab & Haryana mandis.",
    }
  },

  {
    cropName: { en: "Potato (Solanum tuberosum)", },
    category: "VEG",
    seasonType: "ADVANCE_SEASONAL",
    stateRegion: "NORTH",
    statesListText: {
      en: "Punjab, UP, West Bengal, Gujarat, MP",
    },
    localLangName: "Pan-India Market",
    daysToEvent: 34,
    eventDate: { en: "Oct 08 - Oct 18 (Navratri Fasting Period)", },
    sowWindow: { en: "🌱 Cold-Storage Release / Early Planting: Sep 15 - Oct 05", },
    sowDates: { en: "Sow / Release Window: Sep 15 - Oct 05", },
    priceChange: { en: "▲ +85% Mandi Surge (₹25-₹35/kg)", },
    festivalName: { en: "🛕 Navratri Fasting (Falahar) Consumption", },
    faithCategory: "⭐ Essential Navratri Fasting Food",
    harvestDelayAdvice: {
      en: "🛑 Store Release Delay Advisory: Hold potato release until Oct 07. Non-onion/garlic Navratri fasting pushes potato consumption, driving rates to ₹25-₹35/kg from Oct 08.",
    },
    targetFestivalSeason: {
      en: "🎯 Target Season: Navratri Fasting (Falahar) & Dussehra Feast (Target Release: Oct 08 - Oct 18)",
    },
    farmerAdvice: {
      en: "🥔 Release cold storage stock systematically starting Oct 08. For early sowing, use Kufri Pukhraj seed tubers treated with Emesto Prime.",
    },
    significance: {
      en: "Potato is the primary allowed staple food (Falahar) during Navratri when millions refrain from grains, onion, and garlic.",
    },
    mandiImpact: {
      en: "Table potato rates surge to ₹25-₹35/kg in North Indian wholesale mandis due to Navratri falahar demand.",
    },
    historicalMandiTrend: {
      en: "📊 5-Year Mandi Record (2021-2025): Navratri week potato prices recorded an 85% price jump compared to August off-season averages.",
    }
  },

  // ==========================================
  // 🌾 GRAINS & COMMERCIAL CASH CROPS
  // ==========================================
  {
    cropName: { en: "Paddy / Basmati Rice (Oryza sativa)", },
    category: "GRAINS_CASH",
    seasonType: "SEASONAL",
    stateRegion: "ALL_INDIA",
    statesListText: {
      en: "Punjab, Haryana, UP, West Bengal, AP, Odisha, Telangana",
    },
    localLangName: "Pan-India Market",
    daysToEvent: 50,
    eventDate: { en: "Oct 15 - Nov 10 (Diwali Mandi Procurement)", },
    sowWindow: { en: "🌱 Nursery / Sowing: May 20 - Jun 25 (Pusa 1121 / PR 126)", },
    sowDates: { en: "Nursery / Transplanting: May 20 - Jun 25", },
    priceChange: { en: "▲ MSP & Export Surge (₹4,200-₹4,850/qtl)", },
    festivalName: { en: "🪔 Post-Diwali Mill Procurement Season", },
    faithCategory: "⭐ Main Festive Grain & Basmati Export Demand",
    harvestDelayAdvice: {
      en: "🛑 Harvesting Delay Advisory: Do not harvest high-moisture paddy (>17%). Delay combine harvesting by 4-6 days to let grains dry naturally for full ₹4,200-₹4,850/qtl price.",
    },
    targetFestivalSeason: {
      en: "🎯 Target Season: Post-Diwali Mill Procurement & Basmati Rice Export Season (Target Harvest: Oct 15 - Nov 10)",
    },
    farmerAdvice: {
      en: "🌾 Sow nursery between May 20-Jun 15. Apply recommended NPK doses and avoid excess nitrogen near maturity to ensure long grain quality for Basmati export.",
    },
    significance: {
      en: "Basmati rice is the centerpiece of festive biryanis, kheer, and religious rituals across India during Diwali and New Year.",
    },
    mandiImpact: {
      en: "Pusa 1121 & 1509 Basmati paddy fetch ₹4,200-₹4,850/qtl in Punjab & Haryana mandis during post-Diwali export buying.",
    },
    historicalMandiTrend: {
      en: "📊 5-Year Mandi Record (2021-2025): Basmati paddy prices averaged ₹4,200-₹4,850/qtl in October-November mandi buying.",
    }
  },

  {
    cropName: { en: "Red Sugarcane (Saccharum officinarum)", },
    category: "GRAINS_CASH",
    seasonType: "SEASONAL",
    stateRegion: "ALL_INDIA",
    statesListText: {
      en: "UP, Punjab, Maharashtra, Karnataka, Tamil Nadu, Bihar",
    },
    localLangName: "Pan-India Market",
    daysToEvent: 58,
    eventDate: { en: "Nov 05 - Nov 08 (Chhath Puja Worship)", },
    sowWindow: { en: "🌱 Spring / Autumn Planting: Feb 15 - Mar 30 (Co 0238 / CoPB 92)", },
    sowDates: { en: "Sowing Window: Feb 15 - Mar 30", },
    priceChange: { en: "▲ ₹40-₹70 per Stick / Mill SAP", },
    festivalName: { en: "☀️ Chhath Puja & Sugar Mill Crushing Season", },
    faithCategory: "⭐ Chhath Sacred Offerings & Cash Crop",
    harvestDelayAdvice: {
      en: "🛑 Harvest Delay Advisory: Reserve whole red sugarcane sticks for Chhath Puja (Nov 05-07). Selling whole stalks for worship yields ₹40-₹70 per stick instead of mill rates.",
    },
    targetFestivalSeason: {
      en: "🎯 Target Season: Chhath Puja Worship & Sugar Mill Crushing Operations (Target Harvest: Oct 25 - Nov 10)",
    },
    farmerAdvice: {
      en: "🎋 Plant high-sucrose varieties Co 0238 or CoPB 92 in Feb-March. Tie cane stalks in August to prevent lodging and maintain straight whole canes for festival sale.",
    },
    significance: {
      en: "Full intact red sugarcane stalks with leaves are mandatory offerings to the Sun God during the ancient festival of Chhath Puja.",
    },
    mandiImpact: {
      en: "Whole sugarcane stalks fetch ₹40-₹70 per cane in retail urban mandis during Chhath Puja, yielding 5x higher profit than sugar mill rate.",
    },
    historicalMandiTrend: {
      en: "📊 5-Year Mandi Record (2021-2025): Chhath Puja festive demand pushed retail whole-cane prices to ₹40-₹70/stick across North India.",
    }
  },

  {
    cropName: { en: "Cotton / Narma (Gossypium hirsutum)", },
    category: "GRAINS_CASH",
    seasonType: "SEASONAL",
    stateRegion: "NORTH",
    statesListText: {
      en: "Punjab, Haryana, Rajasthan, Gujarat, Maharashtra",
    },
    localLangName: "Pan-India Market",
    daysToEvent: 52,
    eventDate: { en: "Oct 20 - Nov 15 (Festive Textile Mill Buying)", },
    sowWindow: { en: "🌱 Kharif Sowing: Apr 15 - May 15 (Bt Cotton Hybrids)", },
    sowDates: { en: "Sowing Window: Apr 15 - May 15", },
    priceChange: { en: "▲ High Mill Demand (₹7,200-₹8,100/qtl)", },
    festivalName: { en: "🪔 Post-Diwali Textile Festive Wear Demand", },
    faithCategory: "⭐ Commercial Cash Crop & Spinner Demand",
    harvestDelayAdvice: {
      en: "🛑 Picking Delay Advisory: Avoid picking dew-moistened cotton early in the morning. Delay daily picking until 10 AM to prevent yellow staining and command ₹7,200-₹8,100/qtl.",
    },
    targetFestivalSeason: {
      en: "🎯 Target Season: Post-Diwali Textile Festive Wear & Spinning Mill Season (Target Picking: Oct 10 - Nov 15)",
    },
    farmerAdvice: {
      en: "☁️ Sow Bt Cotton hybrids between Apr 15-May 15 with 67.5 cm row spacing. Manage pink bollworm with pheromone traps to protect lint quality.",
    },
    significance: {
      en: "Massive festive apparel manufacturing ahead of Diwali and winter marriage seasons drives intense cotton spinner buying.",
    },
    mandiImpact: {
      en: "Clean dry cotton fetches ₹7,200-₹8,100/qtl in Abohar, Bhatinda & Sirsa mandis during October-November.",
    },
    historicalMandiTrend: {
      en: "📊 5-Year Mandi Record (2021-2025): Cotton prices hovered between ₹7,200-₹8,100/qtl in peak November mill buying.",
    }
  },

  {
    cropName: { en: "Mustard / Raya (Brassica juncea)", },
    category: "GRAINS_CASH",
    seasonType: "SEASONAL",
    stateRegion: "NORTH",
    statesListText: {
      en: "Rajasthan, Haryana, Punjab, MP, UP",
    },
    localLangName: "Pan-India Market",
    daysToEvent: 25,
    eventDate: { en: "Oct 01 - Oct 25 (Optimal Rabi Sowing)", },
    sowWindow: { en: "🌱 Rabi Sowing Window: Oct 01 - Oct 25 (Pusa Mustard 30 / RLC 3)", },
    sowDates: { en: "Sowing Window: Oct 01 - Oct 25", },
    priceChange: { en: "▲ High Oil Mill Demand (₹5,800-₹6,400/qtl)", },
    festivalName: { en: "🪔 Winter Oil & Festive Cooking Demand", },
    faithCategory: "⭐ Rabi Cash Crop & Edible Oil Demand",
    harvestDelayAdvice: {
      en: "🛑 Threshing Delay Advisory: Do not thresh damp mustard pods. Sun-dry harvested plants in bundles for 3-4 days to achieve 40%+ oil content for top ₹5,800-₹6,400/qtl rate.",
    },
    targetFestivalSeason: {
      en: "🎯 Target Season: Rabi Optimal Sowing & Winter Mustard Oil Festive Demand (Target Sowing: Oct 01 - Oct 25)",
    },
    farmerAdvice: {
      en: "🌼 Sow Pusa Mustard 30 or RLC 3 between Oct 01-25. Treat seeds with Trichoderma to avoid stem rot and maximize oil yield.",
    },
    significance: {
      en: "Mustard oil is the foundation of winter festive cooking and traditional North Indian dishes.",
    },
    mandiImpact: {
      en: "Mustard seed commands ₹5,800-₹6,400/qtl in Bharatpur, Alwar & Bathinda oil mill mandis.",
    },
    historicalMandiTrend: {
      en: "📊 5-Year Mandi Record (2021-2025): Dry mustard seed averaged ₹5,800-₹6,400/qtl during peak crush season.",
    }
  },

  // ==========================================
  // 🍉 FRUITS (ADVANCE WATERMELON)
  // ==========================================
  {
    cropName: { en: "Hybrid Watermelon (Citrullus lanatus)", },
    category: "FRUITS",
    seasonType: "ADVANCE_SEASONAL",
    stateRegion: "NORTH_CENTRAL",
    statesListText: {
      en: "Punjab, Haryana, UP, MP, Rajasthan, Maharashtra",
    },
    localLangName: "Pan-India Market",
    daysToEvent: 190,
    eventDate: { en: "Mar 15 - Apr 10 (Holy Ramadan Iftar)", },
    sowWindow: { en: "🌱 Low-Tunnel Advance Sowing: Dec 15 - Jan 15 (Max / Saraswati)", },
    sowDates: { en: "Sowing Window: Dec 15 - Jan 15", },
    priceChange: { en: "▲ 2.5x Early Surge (₹30-₹45/kg)", },
    festivalName: { en: "🌙 Holy Ramadan Iftar & Early Summer Demand", },
    faithCategory: "⭐ Holy Iftar Hydration Fruit",
    harvestDelayAdvice: {
      en: "🛑 Harvesting Delay Advisory: Do not pick unripe melons. Delay harvesting by 5 days for sugar accumulation before Ramadan Iftar to capture peak ₹30-₹45/kg rates.",
    },
    targetFestivalSeason: {
      en: "🎯 Target Season: Holy Ramadan Iftar & Early Summer Heat Peak Demand (Target Harvest: Mar 15 - Apr 10)",
    },
    farmerAdvice: {
      en: "🍉 Plant hybrid varieties Max or Saraswati under plastic low-tunnels in Dec-Jan. Early harvest in March gets 2.5x higher price.",
    },
    significance: {
      en: "Watermelon is the #1 preferred hydrating fruit to break the day-long fast during Holy Ramadan Iftar.",
    },
    mandiImpact: {
      en: "March early watermelon commands ₹30-₹45/kg wholesale rate versus ₹10-₹12/kg in peak summer (May).",
    },
    historicalMandiTrend: {
      en: "📊 5-Year Mandi Record (2021-2025): Early March watermelon harvested under low tunnels consistently fetched ₹30-₹45/kg.",
    }
  },

  // ==========================================
  // 🌿 GREEN FODDER (ADVANCE GREEN FODDER)
  // ==========================================
  {
    cropName: { en: "Early Jowar & Maize Fodder (Sorghum bicolor)", },
    category: "FODDER",
    seasonType: "ADVANCE_SEASONAL",
    stateRegion: "NORTH",
    statesListText: {
      en: "Punjab, Haryana, UP, Rajasthan, Gujarat",
    },
    localLangName: "Pan-India Market",
    daysToEvent: 270,
    eventDate: { en: "Jun 01 - Jun 15 (Pre-Bakrid Animal Mandis)", },
    sowWindow: { en: "🌱 Advance Summer Sowing: Mar 01 - Mar 25 (Jowar Chari / African Tall)", },
    sowDates: { en: "Sowing Window: Mar 01 - Mar 25", },
    priceChange: { en: "▲ +150% Mandi Rate (₹600-₹900/qtl)", },
    festivalName: { en: "🐐 Bakrid Livestock Mandi Feed Demand", },
    faithCategory: "⭐ Livestock Festive Feed Supply",
    harvestDelayAdvice: {
      en: "🛑 Cutting Delay Advisory: Hold fodder harvesting for 4 days until Bakrid animal mandis open (Jun 05). Livestock traders pay premium ₹600-₹900/qtl for fresh green fodder.",
    },
    targetFestivalSeason: {
      en: "🎯 Target Season: Bakrid Livestock Mandi & Summer Dairy Feeding (Target Harvest: Jun 01 - Jun 15)",
    },
    farmerAdvice: {
      en: "🌾 Sow early Jowar chari or African Tall maize in March with frequent irrigation to harvest succulent green fodder during June livestock markets.",
    },
    significance: {
      en: "Millions of sacrifice animals gathered in festive urban mandis require enormous daily fresh green fodder.",
    },
    mandiImpact: {
      en: "Green fodder rates reach ₹600-₹900/qtl near urban livestock mandis, compared to normal ₹200-₹250/qtl dairy rates.",
    },
    historicalMandiTrend: {
      en: "📊 5-Year Mandi Record (2021-2025): Pre-Bakrid green fodder prices jumped +150% in Delhi, Ludhiana, and Lucknow livestock mandis.",
    }
  },

  {
    cropName: { en: "Wheat (Triticum aestivum)", },
    category: "GRAINS_CASH",
    seasonType: "SEASONAL",
    stateRegion: "NORTH",
    statesListText: {
      en: "Punjab, Haryana, UP, MP, Rajasthan, Bihar",
    },
    localLangName: "Pan-India Market",
    daysToEvent: 215,
    eventDate: { en: "Apr 10 - Apr 30 (Baisakhi Harvest & MSP Buying)", },
    sowWindow: { en: "🌱 Rabi Sowing Window: Oct 25 - Nov 15 (HD 3086 / PBW 826)", },
    sowDates: { en: "Sowing Window: Oct 25 - Nov 15", },
    priceChange: { en: "▲ Govt MSP Purchase (₹2,275/qtl)", },
    festivalName: { en: "🌾 Baisakhi Harvest Festival & Govt Procurement", },
    faithCategory: "⭐ Staple Grain Harvest & MSP Procurement",
    harvestDelayAdvice: {
      en: "🛑 Harvesting Delay Advisory: Do not harvest green-tinged wheat. Delay combine harvest by 5 days for full grain maturity to receive full ₹2,275/qtl MSP.",
    },
    targetFestivalSeason: {
      en: "🎯 Target Season: Baisakhi Mandi Procurement & Govt MSP Season (Target Harvest: Apr 10 - Apr 30)",
    },
    farmerAdvice: {
      en: "🌾 Sow HD 3086 or PBW 826 between Oct 25-Nov 15 using Happy Seeder in standing paddy stubble. Apply first irrigation at 21 days (CRI stage).",
    },
    significance: {
      en: "Baisakhi marks the golden harvest of wheat, celebrated across Punjab with traditional Bhangra and thanksgiving.",
    },
    mandiImpact: {
      en: "Govt MSP procurement centers buy clean dry wheat at ₹2,275/qtl across all Punjab and Haryana mandis.",
    },
    historicalMandiTrend: {
      en: "📊 5-Year Mandi Record (2021-2025): Wheat procurement completed smoothly at full MSP rates during April Baisakhi season.",
    }
  },

  {
    cropName: { en: "Maize (Zea mays)", },
    category: "GRAINS_CASH",
    seasonType: "SEASONAL",
    stateRegion: "NORTH",
    statesListText: {
      en: "Punjab, Bihar, UP, Rajasthan, Karnataka, Telangana",
    },
    localLangName: "Pan-India Market",
    daysToEvent: 30,
    eventDate: { en: "Sep 15 - Oct 10 (Feed Mill Procurement)", },
    sowWindow: { en: "🌱 Kharif Sowing Window: May 25 - Jun 20 (PMH 1 / Bio 9681)", },
    sowDates: { en: "Sowing Window: May 25 - Jun 20", },
    priceChange: { en: "▲ High Feed Demand (₹2,090-₹2,450/qtl)", },
    festivalName: { en: "🌽 Green Cob Street Food & Poultry Feed Demand", },
    faithCategory: "⭐ Grain & Industrial Poultry Feed Demand",
    harvestDelayAdvice: {
      en: "🛑 Cob Harvesting Delay Advisory: Hold cob picking for 4 days until grains mature past milk stage to secure ₹2,090-₹2,450/qtl in feed mandis.",
    },
    targetFestivalSeason: {
      en: "🎯 Target Season: Green Cob Street Food & Poultry Feed Industry Demand (Target Harvest: Sep 15 - Oct 10)",
    },
    farmerAdvice: {
      en: "🌽 Sow hybrid maize PMH 1 or Bio 9681 between May 25-Jun 20. Ensure ridge sowing for water drainage during monsoon rains.",
    },
    significance: {
      en: "Monsoon street food roasted cobs and starch industry processing consume vast quantities of early harvested maize.",
    },
    mandiImpact: {
      en: "Dry grain maize fetches ₹2,090-₹2,450/qtl in Khanna, Rajpura & Bihar mandis.",
    },
    historicalMandiTrend: {
      en: "📊 5-Year Mandi Record (2021-2025): Maize prices averaged ₹2,090-₹2,450/qtl during autumn procurement.",
    }
  }
];

export const KisanCropIntelligenceCard: React.FC = () => {
  const { language } = useLanguage();
  const [selectedLang, setSelectedLang] = useState<LangCode>('en');
  const [activeMainTab, setActiveMainTab] = useState<MainTabType>('DEMAND_PRICE');
  const [selectedSeasonFilter, setSelectedSeasonFilter] = useState<string>('ALL_SEASONS');
  const [selectedCropFilter, setSelectedCropFilter] = useState<string>('ALL');
  const [selectedDays, setSelectedDays] = useState<number>(999);
  const [farmerCrops, setFarmerCrops] = useState<string[]>(['Potato', 'Paddy', 'Peas', 'Wheat']);

  useEffect(() => {
    setSelectedLang('en');
  }, [language]);

  const uiText = useMemo(() => {
    return UI_TRANSLATIONS[selectedLang] || UI_TRANSLATIONS.en;
  }, [selectedLang]);

  const filteredCrops = useMemo(() => {
    let list = CROP_INTELLIGENCE_DATA;

    if (selectedDays !== 999) {
      list = list.filter((item) => item.daysToEvent <= selectedDays);
    }

    if (selectedSeasonFilter === 'ADVANCE_SEASONAL') {
      list = list.filter((item) => item.seasonType === 'ADVANCE_SEASONAL');
    } else if (selectedSeasonFilter === 'SEASONAL') {
      list = list.filter((item) => item.seasonType === 'SEASONAL');
    }

    if (selectedCropFilter === 'MY_CROPS') {
      list = list.filter((item) => {
        const cEn = item.cropName.en.toLowerCase();
        const cPa = (item.cropName.pa || '').toLowerCase();
        const cHi = (item.cropName.hi || '').toLowerCase();
        return farmerCrops.some((fc) => {
          const f = fc.toLowerCase();
          return cEn.includes(f) || cPa.includes(f) || cHi.includes(f);
        });
      });
    } else if (selectedCropFilter === 'VEG') {
      list = list.filter((item) => item.category === 'VEG');
    } else if (selectedCropFilter === 'FLOWERS') {
      list = list.filter((item) => item.category === 'FLOWERS');
    } else if (selectedCropFilter === 'FRUITS') {
      list = list.filter((item) => item.category === 'FRUITS');
    } else if (selectedCropFilter === 'FODDER') {
      list = list.filter((item) => item.category === 'FODDER');
    } else if (selectedCropFilter === 'GRAINS_CASH') {
      list = list.filter((item) => item.category === 'GRAINS_CASH');
    }

    return list;
  }, [selectedDays, selectedSeasonFilter, selectedCropFilter, farmerCrops]);

  const shareWhatsApp = () => {
    tap();
    const titleText = activeMainTab === 'DEMAND_PRICE' ? uiText.tabDemand : uiText.tabSowing;
    const text =
      `🌾 *${titleText}*\n\n` +
      filteredCrops
        .map(
          (c) => {
            const cropNameStr = c.cropName[selectedLang] || c.cropName.en;
            const priceStr = c.priceChange[selectedLang] || c.priceChange.en;
            if (activeMainTab === 'DEMAND_PRICE') {
              const eventStr = c.eventDate[selectedLang] || c.eventDate.en;
              const delayStr = c.harvestDelayAdvice[selectedLang] || c.harvestDelayAdvice.en;
              const mandiStr = c.mandiImpact[selectedLang] || c.mandiImpact.en;
              return `• ${cropNameStr} (${priceStr})\n  ${uiText.eventDateLabel} ${eventStr}\n  ${uiText.harvestDelayHeaderLabel} ${delayStr}\n  ${uiText.mandiHeaderLabel} ${mandiStr}`;
            } else {
              const sowStr = c.sowDates[selectedLang] || c.sowDates.en;
              const targetStr = c.targetFestivalSeason[selectedLang] || c.targetFestivalSeason.en;
              const adviceStr = c.farmerAdvice[selectedLang] || c.farmerAdvice.en;
              return `• ${cropNameStr} (${priceStr})\n  ${uiText.sowDateLabel} ${sowStr}\n  ${uiText.targetFestivalHeaderLabel} ${targetStr}\n  ${uiText.adviceHeaderLabel} ${adviceStr}`;
            }
          }
        )
        .join('\n\n') +
      `\n\n📲 FarmsKing App`;
    const url = `whatsapp://send?text=${encodeURIComponent(text)}`;
    Linking.openURL(url).catch(() => {
      showToastInfo(text);
    });
  };

  return (
    <View style={[styles.mainEngineContainer, premiumShadow('#0f172a', 'md')]}>
      {/* 🌟 HEADER BANNER WITH INTEGRATED 1-TAP LANGUAGE SELECTOR */}
      <LinearGradient colors={['#1e293b', '#0f172a']} style={styles.headerBanner}>
        <View style={styles.headerTopRow}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
            <Ionicons name="analytics" size={20} color="#38bdf8" />
            <Text style={styles.headerTitle}>{uiText.headerTitle}</Text>
          </View>
        </View>

        <Text style={styles.headerSub}>{uiText.headerSub}</Text>
      </LinearGradient>

      {/* 🌟 2 MAIN TABS BAR */}
      <View style={styles.mainTabBar}>
        <TouchableOpacity
          style={[styles.mainTabBtn, activeMainTab === 'DEMAND_PRICE' && styles.mainTabBtnActiveA]}
          onPress={() => {
            tap();
            setActiveMainTab('DEMAND_PRICE');
          }}
        >
          <Ionicons name="trending-up" size={16} color={activeMainTab === 'DEMAND_PRICE' ? '#ffffff' : '#94a3b8'} />
          <Text style={[styles.mainTabBtnText, activeMainTab === 'DEMAND_PRICE' && styles.mainTabBtnTextActive]}>
            {uiText.tabDemand}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.mainTabBtn, activeMainTab === 'SOWING_PLANNING' && styles.mainTabBtnActiveB]}
          onPress={() => {
            tap();
            setActiveMainTab('SOWING_PLANNING');
          }}
        >
          <Ionicons name="leaf" size={16} color={activeMainTab === 'SOWING_PLANNING' ? '#ffffff' : '#94a3b8'} />
          <Text style={[styles.mainTabBtnText, activeMainTab === 'SOWING_PLANNING' && styles.mainTabBtnTextActive]}>
            {uiText.tabSowing}
          </Text>
        </TouchableOpacity>
      </View>

      {/* ⚙️ TOP CONTROL FILTERS BAR */}
      <View style={styles.topBarContainer}>
        {/* Season Type Filter Dropdown */}
        <View style={styles.controlBoxBlue}>
          <Text style={styles.controlBoxTitleBlue}>{uiText.seasonFilterLabel}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginTop: 4 }}>
            {SEASON_FILTER_OPTIONS.map((opt) => {
              const isActive = selectedSeasonFilter === opt.id;
              const optLabel = opt.labelEn;
              return (
                <TouchableOpacity
                  key={opt.id}
                  style={[styles.pillBtnBlue, isActive && styles.pillBtnBlueActive]}
                  onPress={() => {
                    tap();
                    setSelectedSeasonFilter(opt.id);
                  }}
                >
                  <Text style={[styles.pillBtnTextBlue, isActive && styles.pillBtnTextBlueActive]}>
                    {optLabel}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Crop Category Dropdown */}
        <View style={styles.controlBoxGreen}>
          <Text style={styles.controlBoxTitleGreen}>{uiText.cropFilterLabel}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginTop: 4 }}>
            {CROP_FILTER_OPTIONS.map((opt) => {
              const isActive = selectedCropFilter === opt.id;
              const optLabel = opt.labelEn;
              return (
                <TouchableOpacity
                  key={opt.id}
                  style={[styles.pillBtnGreen, isActive && styles.pillBtnGreenActive]}
                  onPress={() => {
                    tap();
                    setSelectedCropFilter(opt.id);
                  }}
                >
                  <Text style={[styles.pillBtnTextGreen, isActive && styles.pillBtnTextGreenActive]}>
                    {optLabel}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Days Window Filter */}
        <View style={styles.controlBoxSlate}>
          <Text style={styles.controlBoxTitleSlate}>{uiText.daysFilterLabel}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginTop: 4 }}>
            {EVENT_DAYS_OPTIONS.map((opt) => {
              const isActive = selectedDays === opt.days;
              const optLabel = opt.labelEn;
              return (
                <TouchableOpacity
                  key={opt.days}
                  style={[styles.pillBtnSlate, isActive && styles.pillBtnSlateActive]}
                  onPress={() => {
                    tap();
                    setSelectedDays(opt.days);
                  }}
                >
                  <Text style={[styles.pillBtnTextSlate, isActive && styles.pillBtnTextSlateActive]}>
                    {optLabel}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      </View>

      {/* 📋 CROPS INTELLIGENCE CARDS FEED */}
      <View style={styles.cardsFeed}>
        {filteredCrops.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="information-circle-outline" size={28} color="#64748b" />
            <Text style={styles.emptyText}>{uiText.emptyText}</Text>
          </View>
        ) : (
          filteredCrops.map((item, idx) => {
            const cropTitle = item.cropName[selectedLang] || item.cropName.en;
            const eventDateStr = item.eventDate[selectedLang] || item.eventDate.en;
            const sowDatesStr = item.sowDates[selectedLang] || item.sowDates.en;
            const priceChangeStr = item.priceChange[selectedLang] || item.priceChange.en;
            const festivalNameStr = item.festivalName[selectedLang] || item.festivalName.en;
            const statesTextStr = item.statesListText[selectedLang] || item.statesListText.en;
            const farmerAdviceStr = item.farmerAdvice[selectedLang] || item.farmerAdvice.en;
            const harvestDelayAdviceStr = item.harvestDelayAdvice[selectedLang] || item.harvestDelayAdvice.en;
            const targetFestivalSeasonStr = item.targetFestivalSeason[selectedLang] || item.targetFestivalSeason.en;
            const significanceStr = item.significance[selectedLang] || item.significance.en;
            const mandiImpactStr = item.mandiImpact[selectedLang] || item.mandiImpact.en;
            const historicalTrendStr = item.historicalMandiTrend
              ? item.historicalMandiTrend[selectedLang] || item.historicalMandiTrend.en
              : null;

            return (
              <View key={`${item.category}-${idx}`} style={[styles.cropCardItem, premiumShadow('#0f172a', 'sm')]}>
                {/* Crop Card Header Banner */}
                <View style={styles.cropCardHeader}>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <Text style={styles.cropCardTitle}>{cropTitle}</Text>
                      
                      {/* Advance Seasonal vs Seasonal Badge Pill */}
                      {item.seasonType === 'ADVANCE_SEASONAL' ? (
                        <View style={styles.advanceSeasonBadge}>
                          <Ionicons name="sparkles" size={10} color="#065f46" />
                          <Text style={styles.advanceSeasonBadgeText}>
                            '🌱 Advance Seasonal'
                          </Text>
                        </View>
                      ) : (
                        <View style={styles.regularSeasonBadge}>
                          <Ionicons name="calendar-outline" size={10} color="#1e3a8a" />
                          <Text style={styles.regularSeasonBadgeText}>
                            '🌾 Main Seasonal'
                          </Text>
                        </View>
                      )}
                    </View>

                    <Text style={styles.cropCardSubNames}>{item.localLangName}</Text>
                  </View>

                  <View style={styles.pricePill}>
                    <Text style={styles.pricePillText}>{priceChangeStr}</Text>
                  </View>
                </View>

                <View style={styles.cropCardBody}>
                  {/* Festival / Event Tag Row */}
                  <View style={styles.eventRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flex: 1 }}>
                      <Ionicons name="sparkles" size={14} color="#d97706" />
                      <Text style={styles.festivalNameText}>{festivalNameStr}</Text>
                    </View>
                    <View style={styles.faithTag}>
                      <Text style={styles.faithTagText}>{item.faithCategory}</Text>
                    </View>
                  </View>

                  {/* Regions / States Row */}
                  <View style={styles.metaRow}>
                    <Ionicons name="location-sharp" size={13} color="#0284c7" />
                    <Text style={styles.metaLabel}>{uiText.stateLabel}</Text>
                    <Text style={styles.metaValue} numberOfLines={1}>
                      {statesTextStr}
                    </Text>
                  </View>

                  {/* ==================================================== */}
                  {/* TAB 1: DEMAND & PRICE FOCUS */}
                  {/* ==================================================== */}
                  {activeMainTab === 'DEMAND_PRICE' ? (
                    <>
                      {/* Date Grid Box for Peak Mandi Date */}
                      <View style={styles.dateGridBox}>
                        <View style={[styles.dateGridCol, { width: '100%' }]}>
                          <Text style={styles.dateGridLabel}>{uiText.eventDateLabel}</Text>
                          <Text style={styles.dateGridValueRed}>{eventDateStr}</Text>
                        </View>
                      </View>

                      {/* 🛑 HARVESTING & PICKING STOPPAGE ADVISORY BOX */}
                      <View style={styles.harvestDelayBox}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                          <Ionicons name="alert-circle" size={16} color="#b45309" />
                          <Text style={styles.harvestDelayTitle}>{uiText.harvestDelayHeaderLabel}</Text>
                        </View>
                        <Text style={styles.harvestDelayText}>{harvestDelayAdviceStr}</Text>
                      </View>

                      {/* Mandi Price Impact Box */}
                      <View style={styles.mandiBox}>
                        <Text style={styles.sectionHeaderTitle}>{uiText.mandiHeaderLabel}</Text>
                        <Text style={styles.mandiBodyText}>{mandiImpactStr}</Text>
                      </View>

                      {/* 5-Year Historical Trend Box */}
                      {historicalTrendStr ? (
                        <View style={styles.historicalBox}>
                          <Text style={styles.sectionHeaderTitle}>{uiText.historicalHeaderLabel}</Text>
                          <Text style={styles.historicalBodyText}>{historicalTrendStr}</Text>
                        </View>
                      ) : null}
                    </>
                  ) : (
                    /* ==================================================== */
                    /* TAB 2: SOWING & CROP PLANNING FOCUS */
                    /* ==================================================== */
                    <>
                      {/* Date Grid Box for Optimal Sowing Window */}
                      <View style={styles.dateGridBox}>
                        <View style={[styles.dateGridCol, { width: '100%' }]}>
                          <Text style={styles.dateGridLabel}>{uiText.sowDateLabel}</Text>
                          <Text style={styles.dateGridValueGreen}>{sowDatesStr}</Text>
                        </View>
                      </View>

                      {/* 🎯 TARGET SEASON & FESTIVAL TO TARGET BOX */}
                      <View style={styles.targetFestivalBox}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                          <Ionicons name="ribbon-outline" size={16} color="#047857" />
                          <Text style={styles.targetFestivalTitle}>{uiText.targetFestivalHeaderLabel}</Text>
                        </View>
                        <Text style={styles.targetFestivalText}>{targetFestivalSeasonStr}</Text>
                      </View>

                      {/* Sowing & Field Prep Farmer Advice Box */}
                      <View style={styles.adviceBox}>
                        <Text style={styles.sectionHeaderTitle}>{uiText.adviceHeaderLabel}</Text>
                        <Text style={styles.adviceBodyText}>{farmerAdviceStr}</Text>
                      </View>

                      {/* Cultural Significance Box */}
                      <View style={styles.significanceBox}>
                        <Text style={styles.significanceTitle}>{uiText.significanceHeaderLabel}</Text>
                        <Text style={styles.significanceText}>{significanceStr}</Text>
                      </View>
                    </>
                  )}
                </View>
              </View>
            );
          })
        )}
      </View>

      {/* 📲 WHATSAPP SHARE ACTION FOOTER */}
      <View style={styles.footerContainer}>
        <TouchableOpacity style={styles.shareWhatsappBtn} activeOpacity={0.85} onPress={shareWhatsApp}>
          <Ionicons name="logo-whatsapp" size={18} color="#ffffff" />
          <Text style={styles.shareWhatsappBtnText}>{uiText.shareBtnLabel}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  mainEngineContainer: {
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    marginTop: 6,
    marginBottom: 16,
  },
  headerBanner: {
    padding: 14,
    gap: 6,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerTitle: {
    fontSize: 14.5,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
    letterSpacing: -0.2,
  },
  headerSub: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    lineHeight: 15,
  },
  topLangPillBox: {
    flexDirection: 'row',
    gap: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    padding: 2,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  topLangBtn: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  topLangBtnActive: {
    backgroundColor: '#ffffff',
  },
  topLangBtnText: {
    fontSize: 9.5,
    fontFamily: FONT.bold,
    color: 'rgba(255, 255, 255, 0.8)',
  },
  topLangBtnTextActive: {
    color: '#0f172a',
  },
  mainTabBar: {
    flexDirection: 'row',
    backgroundColor: '#f8fafc',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    padding: 4,
    gap: 4,
  },
  mainTabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  mainTabBtnActiveA: {
    backgroundColor: '#0284c7',
    borderColor: '#0369a1',
  },
  mainTabBtnActiveB: {
    backgroundColor: '#059669',
    borderColor: '#047857',
  },
  mainTabBtnText: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#64748b',
  },
  mainTabBtnTextActive: {
    color: '#ffffff',
  },
  topBarContainer: {
    padding: 10,
    backgroundColor: '#f1f5f9',
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  controlBoxBlue: {
    backgroundColor: '#eff6ff',
    padding: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  controlBoxTitleBlue: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
    color: '#1e40af',
  },
  pillBtnBlue: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  pillBtnBlueActive: {
    backgroundColor: '#2563eb',
    borderColor: '#1d4ed8',
  },
  pillBtnTextBlue: {
    fontSize: 10.5,
    fontFamily: FONT.semiBold,
    color: '#334155',
  },
  pillBtnTextBlueActive: {
    color: '#ffffff',
    fontFamily: FONT.bold,
  },
  controlBoxGreen: {
    backgroundColor: '#f0fdf4',
    padding: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  controlBoxTitleGreen: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
    color: '#166534',
  },
  pillBtnGreen: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  pillBtnGreenActive: {
    backgroundColor: '#16a34a',
    borderColor: '#15803d',
  },
  pillBtnTextGreen: {
    fontSize: 10.5,
    fontFamily: FONT.semiBold,
    color: '#334155',
  },
  pillBtnTextGreenActive: {
    color: '#ffffff',
    fontFamily: FONT.bold,
  },
  controlBoxSlate: {
    backgroundColor: '#f8fafc',
    padding: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  controlBoxTitleSlate: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
    color: '#475569',
  },
  pillBtnSlate: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  pillBtnSlateActive: {
    backgroundColor: '#475569',
    borderColor: '#334155',
  },
  pillBtnTextSlate: {
    fontSize: 10.5,
    fontFamily: FONT.semiBold,
    color: '#334155',
  },
  pillBtnTextSlateActive: {
    color: '#ffffff',
    fontFamily: FONT.bold,
  },
  cardsFeed: {
    padding: 10,
    gap: 10,
  },
  emptyCard: {
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8,
  },
  emptyText: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: '#64748b',
    textAlign: 'center',
  },
  cropCardItem: {
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    overflow: 'hidden',
  },
  cropCardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    padding: 10,
    backgroundColor: '#f8fafc',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    gap: 8,
  },
  cropCardTitle: {
    fontSize: 13,
    fontFamily: FONT.extraBold,
    color: '#0f172a',
  },
  advanceSeasonBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#d1fae5',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  advanceSeasonBadgeText: {
    fontSize: 9,
    fontFamily: FONT.bold,
    color: '#065f46',
  },
  regularSeasonBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#dbeafe',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  regularSeasonBadgeText: {
    fontSize: 9,
    fontFamily: FONT.bold,
    color: '#1e3a8a',
  },
  cropCardSubNames: {
    fontSize: 10,
    fontFamily: FONT.medium,
    color: '#64748b',
    marginTop: 2,
  },
  pricePill: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: '#fde68a',
  },
  pricePillText: {
    fontSize: 10,
    fontFamily: FONT.extraBold,
    color: '#92400e',
  },
  cropCardBody: {
    padding: 10,
    gap: 8,
  },
  eventRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  festivalNameText: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#b45309',
  },
  faithTag: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.xs,
  },
  faithTagText: {
    fontSize: 9,
    fontFamily: FONT.semiBold,
    color: '#92400e',
  },
  dateGridBox: {
    flexDirection: 'row',
    backgroundColor: '#f8fafc',
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 8,
  },
  dateGridCol: {
    gap: 2,
  },
  dateGridLabel: {
    fontSize: 9.5,
    fontFamily: FONT.bold,
    color: '#64748b',
  },
  dateGridValueRed: {
    fontSize: 11,
    fontFamily: FONT.extraBold,
    color: '#dc2626',
  },
  dateGridValueGreen: {
    fontSize: 11,
    fontFamily: FONT.extraBold,
    color: '#16a34a',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaLabel: {
    fontSize: 10,
    fontFamily: FONT.bold,
    color: '#0369a1',
  },
  metaValue: {
    fontSize: 10,
    fontFamily: FONT.medium,
    color: '#334155',
    flex: 1,
  },
  harvestDelayBox: {
    backgroundColor: '#fffbe6',
    padding: 8,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: '#fef08a',
  },
  harvestDelayTitle: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#92400e',
  },
  harvestDelayText: {
    fontSize: 10.5,
    fontFamily: FONT.medium,
    color: '#78350f',
    lineHeight: 15,
  },
  targetFestivalBox: {
    backgroundColor: '#ecfdf5',
    padding: 8,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  targetFestivalTitle: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#065f46',
  },
  targetFestivalText: {
    fontSize: 10.5,
    fontFamily: FONT.medium,
    color: '#047857',
    lineHeight: 15,
  },
  adviceBox: {
    backgroundColor: '#f0fdf4',
    padding: 8,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  sectionHeaderTitle: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
    color: '#166534',
    marginBottom: 2,
  },
  adviceBodyText: {
    fontSize: 10.5,
    fontFamily: FONT.medium,
    color: '#14532d',
    lineHeight: 15,
  },
  mandiBox: {
    backgroundColor: '#f0f9ff',
    padding: 8,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: '#bae6fd',
  },
  mandiBodyText: {
    fontSize: 10.5,
    fontFamily: FONT.medium,
    color: '#0c4a6e',
    lineHeight: 15,
  },
  historicalBox: {
    backgroundColor: '#f8fafc',
    padding: 8,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  historicalBodyText: {
    fontSize: 10,
    fontFamily: FONT.semiBold,
    color: '#334155',
    lineHeight: 14,
  },
  significanceBox: {
    backgroundColor: '#faf5ff',
    padding: 8,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: '#e9d5ff',
  },
  significanceTitle: {
    fontSize: 10,
    fontFamily: FONT.bold,
    color: '#6b21a8',
    marginBottom: 2,
  },
  significanceText: {
    fontSize: 10,
    fontFamily: FONT.medium,
    color: '#581c87',
    lineHeight: 14,
  },
  footerContainer: {
    padding: 10,
    backgroundColor: '#f8fafc',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  shareWhatsappBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#25d366',
    paddingVertical: 10,
    borderRadius: RADIUS.md,
  },
  shareWhatsappBtnText: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
});
