import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { apiClient } from '@/src/api/client';
import { useFarmerPlan } from '@/src/hooks/useFarmerPlan';
import { useAuth } from '@/src/store/auth-context';
import { FarmerPlanUpgradeModal } from '@/src/components/FarmerPlanUpgradeModal';

export interface ChatMessage {
  id: string;
  sender: 'USER' | 'AI';
  text: string;
  timestamp: string;
  category?: 'FARMING' | 'NON_FARMING_BLOCKED';
}

const EXPLICIT_NON_FARMING_KEYWORDS = [
  'movie', 'film', 'song', 'gaana', 'cinema', 'bollywood', 'hollywood',
  'cricket', 'ipl', 'match', 'score', 'football', 'game',
  'politics', 'modi', 'bjp', 'congress', 'election', 'vote', 'minister',
  'actress', 'actor', 'dance', 'comedy', 'pubg', 'freefire'
];

const QUICK_FARMING_SUGGESTIONS = [
  { icon: "🌾", label: "What is the average yield of Wheat per acre?" },
  { icon: "🌾", label: "Which month is best for Paddy sowing?" },
  { icon: "🌼", label: "How to prevent Marigold leaf drying disease?" },
  { icon: "📊", label: "Today's Live Mandi Rates" },
];

export type LanguageCode = 'GURMUKHI' | 'DEVANAGARI' | 'ENGLISH';

export type CropTopic =
  | 'GENDA'
  | 'CHILLI'
  | 'ONION'
  | 'GOBHI'
  | 'GARLIC'
  | 'WHEAT'
  | 'PADDY'
  | 'COTTON'
  | 'SUGARCANE'
  | 'POTATO'
  | 'TOMATO'
  | 'MUSTARD'
  | 'DAIRY'
  | 'STORE'
  | 'MANDI'
  | 'WEATHER'
  | 'FERTILIZER'
  | 'PLANT_AGE_20'
  | 'GENERAL';

export type ActionTopic =
  | 'MONTH_SEASON'
  | 'YIELD_PROFIT'
  | 'WATER'
  | 'SPRAY_DISEASE'
  | 'FERTILIZER_DOSAGE'
  | 'GROWTH_TILLERING'
  | 'WEED_CONTROL'
  | 'SEED_SOWING'
  | 'MANDI_RATE'
  | 'WEATHER_INFO'
  | 'GENERAL_CARE';

interface AgriAiChatbotProps {
  isModal?: boolean;
}

export function AgriAiChatbot({ isModal = false }: AgriAiChatbotProps) {
  const { width: windowWidth } = useWindowDimensions();
  const isMobile = windowWidth < 768;
  const { user } = useAuth();
  const { plan, isExpired, hasActiveSoftwarePlan } = useFarmerPlan();
  
  const isPaidUser = React.useMemo(() => {
    if (!user) return false;
    const role = (user.role || '').toUpperCase();
    if (['SUPER_ADMIN', 'ADMIN', 'ADVISOR', 'FARM_ADVISOR', 'GARDEN_ADVISOR', 'SUPERVISOR', 'AGENT'].includes(role)) {
      return true;
    }
    if (hasActiveSoftwarePlan) return true;
    if (plan && plan.toUpperCase() !== 'FREE' && !isExpired) return true;
    const userPlan = ((user as any)?.plan || (user as any)?.activePlan || (user as any)?.softwarePlan || (user as any)?.membership || '').toUpperCase();
    if (userPlan && userPlan !== 'FREE') return true;
    if (typeof window !== 'undefined' && window.localStorage && localStorage.getItem('farmsking_vip_plan_active') === 'true') {
      return true;
    }
    return false;
  }, [user, plan, isExpired, hasActiveSoftwarePlan]);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);

  const [askedCount, setAskedCount] = useState<number>(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const val = localStorage.getItem('farmsking_ai_free_asked_count');
        return val ? parseInt(val, 10) || 0 : 0;
      }
    } catch {}
    return 0;
  });

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'init-1',
      sender: 'AI',
      text: "🌾 **Farmsking Kisan AI Doctor (National Farmers Expert)**\n\nHello / Namaste! I am the AI Agriculture Doctor for farmers across India.\n\nAsk your question about any crop, disease, fertilizer (Urea/DAP), spray, weather, or mandi prices — you will get a short & direct answer instantly!",
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      category: 'FARMING',
    },
  ]);

  const [inputQuery, setInputQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const scrollViewRef = useRef<ScrollView>(null);

  const isExplicitNonFarming = (query: string): boolean => {
    const qLower = query.toLowerCase();
    return EXPLICIT_NON_FARMING_KEYWORDS.some((kw) => qLower.includes(kw));
  };

  const detectLanguage = (_query: string): LanguageCode => {
    return 'ENGLISH';
  };

  // Extract crop entity from current text
  const extractCropTopic = (text: string): CropTopic | null => {
    const q = text.toLowerCase();
    if (q.includes('mirch') || q.includes('mircha') || q.includes('mirchan') || q.includes('chilli') || q.includes('chili') || q.includes('chillies')) return 'CHILLI';
    if (q.includes('pyaaz') || q.includes('piaz') || q.includes('gandha') || q.includes('onion')) return 'ONION';
    if (q.includes('lassan') || q.includes('lesan') || q.includes('garlic')) return 'GARLIC';
    if (q.includes('gobhi') || q.includes('cauliflower') || q.includes('cabbage')) return 'GOBHI';
    if (q.includes('genda') || q.includes('gende') || q.includes('marigold')) return 'GENDA';
    if (q.includes('kanak') || q.includes('gehu') || q.includes('wheat') || q.includes('rust')) return 'WHEAT';
    if (q.includes('jhona') || q.includes('dhan') || q.includes('paddy') || q.includes('rice') || q.includes('blast')) return 'PADDY';
    if (q.includes('narma') || q.includes('kapas') || q.includes('cotton') || q.includes('whitefly')) return 'COTTON';
    if (q.includes('ganna') || q.includes('kumaad') || q.includes('sugarcane')) return 'SUGARCANE';
    if (q.includes('aloo') || q.includes('potato')) return 'POTATO';
    if (q.includes('tamatar') || q.includes('tomato') || q.includes('sabzi')) return 'TOMATO';
    if (q.includes('sarson') || q.includes('mustard')) return 'MUSTARD';
    if (q.includes('majh') || q.includes('gai') || q.includes('cow') || q.includes('buffalo') || q.includes('milk') || q.includes('doodh')) return 'DAIRY';
    if (q.includes('farmsking') || q.includes('app') || q.includes('store') || q.includes('wallet') || q.includes('dukan')) return 'STORE';
    if (q.includes('mandi') || q.includes('bhav') || q.includes('rate') || q.includes('price')) return 'MANDI';
    if (q.includes('mausam') || q.includes('weather') || q.includes('rain') || q.includes('barish')) return 'WEATHER';
    if (q.includes('urea') || q.includes('dap') || q.includes('npk') || q.includes('khad')) return 'FERTILIZER';
    if (q.includes('20 din') || q.includes('15 din') || q.includes('25 din') || q.includes('30 din') || q.includes('paude')) return 'PLANT_AGE_20';
    return null;
  };

  // Find active crop context from recent conversation history ONLY IF continuation pronoun is used
  const getContextCrop = (query: string, history: ChatMessage[]): { crop: CropTopic; fromMemory: boolean } => {
    const directCrop = extractCropTopic(query);
    if (directCrop) {
      return { crop: directCrop, fromMemory: false };
    }

    const qLower = query.toLowerCase();
    const hasContinuationWord =
      qLower.includes('eh') ||
      qLower.includes('ehda') ||
      qLower.includes('ehnu') ||
      qLower.includes('isda') ||
      qLower.includes('isdi') ||
      qLower.includes('isnu') ||
      qLower.includes('isvich');

    // ONLY inherit previous crop from history IF the user used explicit continuation pronouns!
    if (hasContinuationWord) {
      for (let i = history.length - 1; i >= 0; i--) {
        const topic = extractCropTopic(history[i].text);
        if (topic && topic !== 'STORE' && topic !== 'MANDI' && topic !== 'WEATHER') {
          return { crop: topic, fromMemory: true };
        }
      }
    }

    return { crop: 'GENERAL', fromMemory: false };
  };

  // Extract action/concern from query
  const extractActionTopic = (query: string): ActionTopic => {
    const q = query.toLowerCase();

    // Priority 1: Month / Season / Timing / Sowing questions
    if (
      q.includes('mahine') ||
      q.includes('maheene') ||
      q.includes('month') ||
      q.includes('months') ||
      q.includes('kab') ||
      q.includes('kado') ||
      q.includes('kadon') ||
      q.includes('kad') ||
      q.includes('kehde') ||
      q.includes('kede') ||
      q.includes('kaunse') ||
      q.includes('samay') ||
      q.includes('lagai') ||
      q.includes('lagaye') ||
      q.includes('lagaee') ||
      q.includes('bijiye') ||
      q.includes('bijai') ||
      q.includes('bijaai') ||
      q.includes('bije') ||
      q.includes('sowing')
    ) {
      return 'MONTH_SEASON';
    }

    // Priority 2: Yield / Profit / Production / Jhaad questions
    if (
      q.includes('jhad') ||
      q.includes('jhaad') ||
      q.includes('jhar') ||
      q.includes('jhaar') ||
      q.includes('jhadu') ||
      q.includes('yield') ||
      q.includes('production') ||
      q.includes('output') ||
      q.includes('kamai') ||
      q.includes('profit') ||
      q.includes('quintel') ||
      q.includes('quintal') ||
      q.includes('kuintal')
    ) {
      return 'YIELD_PROFIT';
    }

    // Priority 3: Water / Irrigation questions
    if (q.includes('pani') || q.includes('paani') || q.includes('water') || q.includes('irrigation')) {
      return 'WATER';
    }

    // Priority 4: Spray / Disease / Pest / Leaf Drying / Cure questions
    if (
      q.includes('spray') ||
      q.includes('dawai') ||
      q.includes('dawaii') ||
      q.includes('dawa') ||
      q.includes('sundi') ||
      q.includes('keeda') ||
      q.includes('beemari') ||
      q.includes('bimari') ||
      q.includes('ilaaj') ||
      q.includes('ilaj') ||
      q.includes('sukk') ||
      q.includes('sukke') ||
      q.includes('sukkde') ||
      q.includes('sukh') ||
      q.includes('sukka') ||
      q.includes('sukki') ||
      q.includes('pila') ||
      q.includes('peela') ||
      q.includes('patte') ||
      q.includes('patta') ||
      q.includes('leaves') ||
      q.includes('leaf') ||
      q.includes('blight') ||
      q.includes('wilt')
    ) {
      return 'SPRAY_DISEASE';
    }

    // Priority 5: Fertilizer questions
    if (q.includes('khad') || q.includes('urea') || q.includes('dap') || q.includes('npk') || q.includes('kini') || q.includes('dosage')) {
      return 'FERTILIZER_DOSAGE';
    }

    // Priority 6: Growth / Tillering
    if (q.includes('growth') || q.includes('phutara') || q.includes('futara') || q.includes('vadhara')) {
      return 'GROWTH_TILLERING';
    }

    // Priority 7: Weed control
    if (q.includes('nadin') || q.includes('gulli') || q.includes('danda') || q.includes('weed') || q.includes('ghas')) {
      return 'WEED_CONTROL';
    }

    // Priority 8: Seeds & Sowing
    if (q.includes('beej') || q.includes('sowing') || q.includes('bijai') || q.includes('variety')) {
      return 'SEED_SOWING';
    }

    // Priority 9: Mandi Rates
    if (q.includes('mandi') || q.includes('rate') || q.includes('bhav') || q.includes('price')) {
      return 'MANDI_RATE';
    }

    // Priority 10: Weather
    if (q.includes('weather') || q.includes('rain') || q.includes('mausam')) {
      return 'WEATHER_INFO';
    }

    return 'GENERAL_CARE';
  };

  const generateAgriResponse = (query: string, history: ChatMessage[]): string => {
    const q = query.toLowerCase().trim();
    const { crop } = getContextCrop(query, history);
    const action = extractActionTopic(query);

    // 1. MARIGOLD / GENDA FLOWER FARMING
    if (crop === 'GENDA') {
      if (action === 'MONTH_SEASON') {
        return `🌼 **Marigold Sowing Months & Seasons:**\n\n1. **Rainy Crop:** Sow nursery in June - July (Harvest: Sept - Oct).\n2. **Winter Crop:** Sow nursery in Sept - Oct (Harvest: Dec - Feb).\n3. **Summer Crop:** Sow nursery in Jan - Feb (Harvest: April - May).`;
      }
      if (action === 'YIELD_PROFIT') {
        return `🌼 **Marigold Expected Yield:**\n\n1. Fresh flower yield averages 80 to 100 quintals per acre with timely picking and balanced fertilization.`;
      }
      if (action === 'WATER') {
        return `🌼 **Marigold Irrigation Advice:**\n\n1. **First Irrigation:** Give a light irrigation immediately after transplanting seedlings.\n2. **Schedule:** Water every 7 to 8 days during the first 20 days while avoiding waterlogging.`;
      }
      if (action === 'SPRAY_DISEASE' || q.includes('sukk') || q.includes('sukh') || q.includes('patte') || q.includes('ilaj') || q.includes('ilaaj')) {
        return `🌼 **Marigold Leaf Blight & Wilt Treatment:**\n\n1. **Leaf Blight / Drying Leaves:** Spray **Mancozeb 75% WP** at 2g per liter of water (400g/acre).\n2. **Root Rot / Wilt:** Drench the root zone with **Carbendazim (Bavistin)** at 1.5g per liter of water.\n3. **Sap-Sucking Pests:** Spray **Thiamethoxam (Actara)** at 40g per acre if aphids or whiteflies appear.`;
      }
      return `🌼 **Marigold Farming Advisory:**\n\n1. **Sowing Months:** June - July (Rainy crop) and Sept - Oct (Winter crop).\n2. **Top Varieties:** Pusa Narangi Gainda and Pusa Basanti Gainda.`;
    }

    // 2. CHILLI / MIRCH FARMING
    if (crop === 'CHILLI') {
      if (action === 'SPRAY_DISEASE' || q.includes('bimari') || q.includes('beemari') || q.includes('ilaj') || q.includes('ilaaj') || q.includes('sukk') || q.includes('patte') || q.includes('curling') || q.includes('churda')) {
        return `🌶️ **Chilli Diseases & Spray Schedule:**\n\n1. **Leaf Curl Virus (Thrips / Whitefly):** Spray **Sefina** at 400ml/acre or **Imidacloprid** at 0.5ml per liter of water.\n2. **Fruit Rot / Die-Back (Anthracnose):** Spray **Tebuconazole (Folicur)** at 1ml per liter of water.\n3. **Root Wilt Control:** Apply **Trichoderma** at 2kg/acre mixed with well-decomposed farmyard manure.`;
      }
      if (action === 'MONTH_SEASON') {
        return `🌶️ **Chilli Sowing & Transplanting Schedule:**\n\n1. **Nursery Sowing:** Oct - Nov (Winter) and April - May (Summer).\n2. **Main Field Transplanting:** Feb - March (Spring) and June - July (Monsoon).`;
      }
      if (action === 'YIELD_PROFIT') {
        return `🌶️ **Chilli Yield per Acre:**\n\n1. **Green Chillies:** 80 to 100 quintals per acre.\n2. **Dried Red Chillies:** 15 to 18 quintals per acre.`;
      }
      return `🌶️ **Chilli Farming Advisory:**\n\n1. **Common Issues:** Leaf Curl Virus, Thrips, and Fruit Rot.\n2. **Recommended Care:** Control thrips/whitefly early with Sefina (400ml/acre) and prevent fungal fruit rot with Folicur.`;
    }

    // 3. WHEAT / KANAK / GEHU
    if (crop === 'WHEAT') {
      if (action === 'YIELD_PROFIT') {
        return `🌾 **Wheat Yield per Acre:**\n\n1. **Average Yield:** 22 to 26 quintals per acre with timely sowing and balanced nutrient management.`;
      }
      if (action === 'MONTH_SEASON') {
        return `🌾 **Wheat Sowing Period:**\n\n1. **Optimum Time:** October 25 to November 15.\n2. **Late Sowing:** November 16 to December 10.`;
      }
      if (action === 'WATER') {
        return `🌾 **Wheat First Irrigation (CRI Stage):**\n\n1. Apply the first light irrigation 20 to 22 days after sowing.\n2. Top-dress 45kg Urea (1 bag) per acre immediately after irrigation.`;
      }
      if (action === 'SPRAY_DISEASE') {
        return `🌾 **Wheat Yellow Rust Treatment:**\n\n1. Spray **Propiconazole 25% EC (Tilt)** at 200ml per acre mixed in 200 liters of water at first signs of yellow streaks.`;
      }
      if (action === 'WEED_CONTROL') {
        return `🌾 **Wheat Weed Control (Phalaris minor / Gulli Danda):**\n\n1. Spray **Axial** at 400ml/acre 3 to 4 days after the first irrigation on clear, calm days.`;
      }
      return `🌾 **Wheat Yield & Care:**\n\n1. **Average Yield:** 22 to 26 quintals per acre.\n2. Apply first light irrigation at 20-22 days with 45kg Urea/acre.`;
    }

    // 4. PADDY / RICE / JHONA
    if (crop === 'PADDY') {
      if (action === 'YIELD_PROFIT') {
        return `🌱 **Paddy Yield per Acre:**\n\n1. **Parmal Paddy:** 30 to 35 quintals per acre.\n2. **Basmati Rice:** 20 to 25 quintals per acre.`;
      }
      if (action === 'MONTH_SEASON') {
        return `🌱 **Paddy Transplanting Dates (PAU Advisory):**\n\n1. **Nursery Sowing:** May 15 to May 30.\n2. **Main Field Transplanting:** June 15 to June 30.`;
      }
      return `🌱 **Paddy Blast / Sheath Blight Care:**\n\n1. **Spray:** Apply **Tricyclazole 75% WP (Beam)** at 120g per acre in 200L water for blast symptoms.`;
    }

    // 5. COTTON / NARMA
    if (crop === 'COTTON') {
      if (action === 'YIELD_PROFIT') {
        return `☁️ **Cotton Yield per Acre:**\n\n1. **Average Yield:** 10 to 14 quintals of seed cotton per acre.`;
      }
      if (action === 'MONTH_SEASON') {
        return `☁️ **Cotton Sowing Window:**\n\n1. **Optimum Time:** April 15 to May 15.`;
      }
      return `☁️ **Cotton Bollworm & Whitefly Care:**\n\n1. **Spray:** Use **Emamectin Benzoate 5% SG** (100g/acre) + **Sefina** (400ml/acre) in 200L water when pest counts cross threshold.`;
    }

    // 6. MUSTARD / SARSON
    if (crop === 'MUSTARD') {
      if (action === 'YIELD_PROFIT') {
        return `🌼 **Mustard Yield per Acre:**\n\n1. **Average Yield:** 8 to 11 quintals per acre.`;
      }
      if (action === 'MONTH_SEASON') {
        return `🌼 **Mustard Sowing Period:**\n\n1. **Optimum Time:** September 25 to October 20.`;
      }
      return `🌼 **Mustard Aphid Control:**\n\n1. **Spray:** Apply **Thiamethoxam (Actara)** at 40g per acre in 200L water when aphids cluster on twigs.`;
    }

    // 7. POTATO / ALOO
    if (crop === 'POTATO') {
      if (action === 'YIELD_PROFIT') {
        return `🥔 **Potato Yield per Acre:**\n\n1. **Average Yield:** 120 to 150 quintals per acre.`;
      }
      return `🥔 **Potato Late Blight Treatment:**\n\n1. **Spray:** Mix **Acrobat** (400g) + **Mancozeb** (600g) per acre in 200L water before humid fog spells intensify.`;
    }

    // 8. 20-30 DAY PLANT AGE ADVISORY
    if (crop === 'PLANT_AGE_20' || action === 'WATER') {
      return `🌱 **Irrigation & Urea for 20-25 Day Crops:**\n\n1. **First Irrigation:** Give a light irrigation at 20-22 days and apply 45kg Urea per acre for steady vegetative growth.`;
    }

    // 9. DAIRY / LIVESTOCK
    if (crop === 'DAIRY') {
      return `🥛 **Dairy Milk Yield Advisory:**\n\n1. **Mineral Mixture:** Feed 50g to 100g quality mineral mixture daily to milch cattle and provide clean drinking water at all times.`;
    }

    // 10. MANDI RATES
    if (crop === 'MANDI' || action === 'MANDI_RATE') {
      return `📊 **Reference Mandi Rates:**\n\n• **Wheat:** ₹2,275 - ₹2,450 / quintal\n• **Basmati Paddy:** ₹3,800 - ₹4,250 / quintal\n• **Tomato:** ₹1,400 - ₹1,800 / quintal\n• **Mustard:** ₹5,400 - ₹5,850 / quintal\n\nOpen the **Live Mandi** tab for real-time APMC updates.`;
    }

    // 11. WEATHER ADVISORY
    if (crop === 'WEATHER' || action === 'WEATHER_INFO') {
      return `🌤️ **Field Spray & Weather Rule:**\n\n• Avoid foliar sprays when wind speed exceeds 15 km/h or when rain is expected within the next 6 hours.`;
    }

    // 12. GENERAL YIELD FALLBACK
    if (action === 'YIELD_PROFIT') {
      return `🌾 **Average Crop Yields per Acre:**\n\n• **Wheat:** 22 - 26 quintals/acre\n• **Paddy:** 30 - 35 quintals/acre\n• **Marigold:** 80 - 100 quintals/acre\n• **Cotton:** 10 - 14 quintals/acre`;
    }

    // 13. DIRECT TARGETED DYNAMIC FALLBACK WITH KEYWORD CHECK
    const farmingKeywords = [
      'kheti', 'baadi', 'kisan', 'fasal', 'khet', 'paani', 'beej', 'mitti', 'tractor', 'hal',
      'guddai', 'katai', 'bijai', 'mandi', 'dhaan', 'kanak', 'narma', 'kapas', 'makki', 'jowar',
      'bajra', 'ganna', 'sarson', 'aaloo', 'sabzi', 'fal', 'pashu', 'majh', 'gaaw', 'motor',
      'tubewell', 'khad', 'khaad', 'urea', 'dap', 'spray', 'dawai', 'disease', 'bimari', 'ilaj',
      'rate', 'bhav', 'price', 'weed', 'nadin', 'machhli', 'murgi', 'dairy', 'pashupalan',
      'krishi', 'kisaan', 'fasle', 'beejai', 'sinchai', 'boai', 'kheti-badi', 'jhaad', 'yield',
      'kuintal', 'genda', 'marigold', 'chilli', 'mirch', 'wheat', 'paddy', 'rice', 'dhan',
      'jhona', 'cotton', 'mustard', 'potato', 'onion', 'pyaaz', 'garlic', 'lasan', 'gobhi',
      'tomato', 'tamatar', 'baingan', 'bhindi', 'moong', 'chana', 'matar', 'agriculture',
      'farm', 'crop', 'soil', 'water', 'weather', 'mausam', 'baarish', 'rain', 'dudh',
      'milk', 'cow', 'buffalo', 'goat', 'sheep', 'bee', 'honey', 'poultry', 'fish', 'meat',
      'farmer', 'kisaani', 'faslan', 'boota', 'paude', 'patte', 'jad'
    ];

    const isFarmingRelated = farmingKeywords.some(kw => q.includes(kw));

    if (isFarmingRelated) {
      return `🌾 **FarmsKing Kisan Advisory:**\n\n1. **Irrigation:** Water early morning or late evening based on soil moisture, and prevent water stagnation.\n2. **Fertilizer:** Top-dress 45kg Urea per acre during active growth stage when soil is moist.\n3. **Pest Control:** Inspect leaves weekly for pests or fungal spots and apply ICAR/PAU recommended sprays.`;
    } else {
      return "⚠️ **Agricultural Questions Only:**\n\nI can only answer questions related to crops, fertilizers, sprays, seeds, weather, and mandi rates. Please ask a farming-related question!";
    }
  };

  const handleSend = async (textToSend?: string) => {
    const rawInput = (textToSend || inputQuery).trim();
    const query = rawInput || 'Farming and fertilizer advisory';
    if (isLoading) return;

    // Check Free User 10 Question Limit
    if (!isPaidUser && askedCount >= 10) {
      setMessages((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}`,
          sender: 'AI',
          text: "🔒 **Free AI Consultation Limit Reached (10/10 Used)**\n\nYou have used your 10 free AI questions on the Free Plan.\n\n✨ **Upgrade to FarmsKing VIP Pass / Paid Card** to unlock **UNLIMITED AI Doctor Consultations**, live mandi predictions, and priority PAU expert guidance!",
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          category: 'NON_FARMING_BLOCKED',
        },
      ]);
      setIsLoading(false);
      setShowUpgradeModal(true);
      return;
    }

    const userMsg: ChatMessage = {
      id: `usr-${Date.now()}`,
      sender: 'USER',
      text: query,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const updatedMessages = [...messages, userMsg];
    setMessages(updatedMessages);
    setInputQuery('');
    setIsLoading(true);

    if (!isPaidUser) {
      const nextCount = askedCount + 1;
      setAskedCount(nextCount);
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          localStorage.setItem('farmsking_ai_free_asked_count', nextCount.toString());
        }
      } catch {}
    }

    setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 100);

    const lang = detectLanguage(query);

    // Explicit non-farming filter on client side as first line of defense
    if (isExplicitNonFarming(query)) {
      const aiText = '⚠️ **Agricultural Questions Only:**\n\nI can only answer questions related to crops, fertilizers, sprays, seeds, weather, mandi rates, and FarmsKing app features. Please ask a farming-related question!';

      setMessages((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}`,
          sender: 'AI',
          text: aiText,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          category: 'NON_FARMING_BLOCKED',
        },
      ]);
      setIsLoading(false);
      return;
    }

    // Try backend NestJS AI API route (authenticated via apiClient)
    try {
      const historyPayload = updatedMessages.slice(-6).map((m) => ({
        role: m.sender === 'USER' ? ('user' as const) : ('assistant' as const),
        content: m.text,
      }));
      const { data } = await apiClient.post('/ai-chat/ask', {
        message: query,
        history: historyPayload,
      });

      if (data && data.answer) {
        setMessages((prev) => [
          ...prev,
          {
            id: `ai-${Date.now()}`,
            sender: 'AI',
            text: data.answer,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            category: 'FARMING',
          },
        ]);
        setIsLoading(false);
        setTimeout(() => scrollViewRef.current?.scrollToEnd({ animated: true }), 100);
        return;
      }
    } catch (err) {
      console.warn('Backend AI Chat API failed, using fallback generator:', err);
    }

    // Fallback to internal rule-based engine if network/API fails
    const fallbackText = generateAgriResponse(query, updatedMessages);
    setMessages((prev) => [
      ...prev,
      {
        id: `ai-${Date.now()}`,
        sender: 'AI',
        text: fallbackText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        category: 'FARMING',
      },
    ]);
    setIsLoading(false);
    setTimeout(() => scrollViewRef.current?.scrollToEnd({ animated: true }), 100);
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, styles.containerModal]}
      behavior={Platform.OS === 'web' ? undefined : 'padding'}
    >
      {/* Header Banner */}
      {!isModal && (
        <View style={[styles.header, isMobile && { paddingHorizontal: 10, paddingVertical: 8 }]}>
          <View style={styles.headerTitleRow}>
            <View style={[styles.botAvatarCircle, isMobile && { width: 28, height: 28, borderRadius: 14 }]}>
              <Ionicons name="sparkles" size={isMobile ? 14 : 18} color="#ffffff" />
            </View>
            <View style={{ flex: 1, flexShrink: 1, paddingRight: 4 }}>
              <Text style={[styles.headerTitle, isMobile && { fontSize: 12.5 }]} numberOfLines={1}>
                ✨ Farmsking Kisan AI Doctor
              </Text>
              <Text style={[styles.headerSubtitle, isMobile && { fontSize: 9.5 }]} numberOfLines={1}>
                100% Free · Google Search Grounded
              </Text>
            </View>
            <View style={[styles.badgeFree, isMobile && { paddingHorizontal: 6, paddingVertical: 2 }]}>
              <Text style={[styles.badgeFreeText, isMobile && { fontSize: 8.5 }]}>FREE 🌾</Text>
            </View>
          </View>
        </View>
      )}

      {/* Quick Suggestion Chips */}
      <View style={styles.suggestionsRow}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: 12 }}>
          {QUICK_FARMING_SUGGESTIONS.map((item, idx) => (
            <TouchableOpacity
              key={idx}
              style={styles.suggestionChip}
              onPress={() => handleSend(item.label)}
              activeOpacity={0.8}
            >
              <Text style={styles.suggestionChipText}>
                {item.icon} {item.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Messages List */}
      <ScrollView
        ref={scrollViewRef}
        style={styles.chatScroll}
        contentContainerStyle={styles.chatScrollContent}
        showsVerticalScrollIndicator={false}
      >
        {messages.map((msg) => (
          <View
            key={msg.id}
            style={[
              styles.msgBubbleWrap,
              msg.sender === 'USER' ? styles.msgWrapUser : styles.msgWrapAi,
            ]}
          >
            {msg.sender === 'AI' && (
              <View style={[styles.miniAvatar, msg.category === 'NON_FARMING_BLOCKED' && { backgroundColor: '#ef4444' }]}>
                <Ionicons name={msg.category === 'NON_FARMING_BLOCKED' ? 'alert-circle' : 'leaf'} size={12} color="#ffffff" />
              </View>
            )}

            <View
              style={[
                styles.msgBubble,
                msg.sender === 'USER' ? styles.bubbleUser : styles.bubbleAi,
                msg.category === 'NON_FARMING_BLOCKED' && styles.bubbleBlocked,
              ]}
            >
              <Text
                style={[
                  styles.msgText,
                  msg.sender === 'USER' ? styles.textUser : styles.textAi,
                  msg.category === 'NON_FARMING_BLOCKED' && { color: '#991b1b' },
                ]}
              >
                {msg.text}
              </Text>
              <Text style={[styles.timeText, msg.sender === 'USER' ? { color: 'rgba(255,255,255,0.7)' } : { color: '#94a3b8' }]}>
                {msg.timestamp}
              </Text>
            </View>
          </View>
        ))}

        {isLoading && (
          <View style={[styles.msgBubbleWrap, styles.msgWrapAi]}>
            <View style={styles.miniAvatar}>
              <Ionicons name="sparkles" size={12} color="#ffffff" />
            </View>
            <View style={[styles.msgBubble, styles.bubbleAi, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
              <ActivityIndicator size="small" color="#16a34a" />
              <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: '#15803d' }}>
                AI Doctor is calculating answer...
              </Text>
            </View>
          </View>
        )}
      </ScrollView>

      {/* Free Plan 10 Questions Usage Counter Banner */}
      {!isPaidUser ? (
        <View style={styles.askedCounterBar}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="help-circle" size={14} color="#d97706" />
            <Text style={styles.askedCounterText}>
              Free Plan: <Text style={{ fontFamily: FONT.extraBold, color: '#b45309' }}>{askedCount}/10</Text> AI Questions Used
            </Text>
          </View>
          <TouchableOpacity
            style={styles.upgradeInlineBtn}
            onPress={() => setShowUpgradeModal(true)}
            activeOpacity={0.8}
          >
            <Ionicons name="sparkles" size={11} color="#ffffff" />
            <Text style={styles.upgradeInlineBtnText}>VIP Pass 👑</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={[styles.askedCounterBar, { backgroundColor: '#f0fdf4', borderColor: '#bbf7d0' }]}>
          <Ionicons name="checkmark-circle" size={14} color="#16a34a" />
          <Text style={[styles.askedCounterText, { color: '#15803d' }]}>
            FarmsKing Paid VIP Card: <Text style={{ fontFamily: FONT.extraBold }}>UNLIMITED AI Consultations</Text> ✨
          </Text>
        </View>
      )}

      {/* Input Bar */}
      <View style={[styles.inputBar, isMobile && { paddingHorizontal: 10, paddingVertical: 8 }]}>
        <TextInput
          style={[
            styles.input,
            { height: isMobile ? 42 : 46, fontSize: isMobile ? 12.5 : 13.5, paddingHorizontal: 14 },
          ]}
          placeholder={isMobile ? "Ask about crops, sprays, mandi rates..." : "Ask about wheat, paddy, fertilizers, sprays or mandi rates..."}
          placeholderTextColor="#94a3b8"
          value={inputQuery}
          onChangeText={setInputQuery}
          onSubmitEditing={() => handleSend()}
          returnKeyType="send"
          blurOnSubmit={false}
          onKeyPress={(e: any) => {
            if (Platform.OS === 'web' && e?.nativeEvent?.key === 'Enter' && !e?.nativeEvent?.shiftKey) {
              e.preventDefault?.();
              handleSend();
            }
          }}
        />
        <TouchableOpacity
          style={[styles.sendBtn, { width: isMobile ? 42 : 46, height: isMobile ? 42 : 46, borderRadius: isMobile ? 21 : 23 }]}
          onPress={() => handleSend()}
          disabled={isLoading}
          activeOpacity={0.85}
        >
          <Ionicons name="send" size={isMobile ? 16 : 18} color="#ffffff" />
        </TouchableOpacity>
      </View>

      <FarmerPlanUpgradeModal
        visible={showUpgradeModal}
        onClose={() => setShowUpgradeModal(false)}
        tiers={['PRO', 'SMART', 'SUPER']}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
    borderColor: '#bbf7d0',
    overflow: 'hidden',
    marginVertical: 8,
  },
  containerModal: {
    flex: 1,
    height: '100%',
    borderRadius: 0,
    borderWidth: 0,
    marginVertical: 0,
  },
  header: {
    backgroundColor: '#14532d',
    padding: 12,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  botAvatarCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#16a34a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 14,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
  headerSubtitle: {
    fontSize: 10.5,
    fontFamily: FONT.medium,
    color: '#dcfce7',
    marginTop: 1,
  },
  badgeFree: {
    backgroundColor: '#fef08a',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  badgeFreeText: {
    fontSize: 10,
    fontFamily: FONT.extraBold,
    color: '#854d0e',
  },
  suggestionsRow: {
    backgroundColor: '#f0fdf4',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#dcfce7',
  },
  suggestionChip: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#86efac',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  suggestionChipText: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#15803d',
  },
  chatScroll: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  chatScrollContent: {
    padding: 12,
    gap: 10,
  },
  msgBubbleWrap: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
    maxWidth: '88%',
  },
  msgWrapUser: {
    alignSelf: 'flex-end',
    flexDirection: 'row-reverse',
  },
  msgWrapAi: {
    alignSelf: 'flex-start',
  },
  miniAvatar: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#16a34a',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  msgBubble: {
    borderRadius: RADIUS.md,
    padding: 10,
  },
  bubbleUser: {
    backgroundColor: '#16a34a',
    borderBottomRightRadius: 2,
  },
  bubbleAi: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderBottomLeftRadius: 2,
  },
  bubbleBlocked: {
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
  },
  msgText: {
    fontSize: 12.5,
    fontFamily: FONT.medium,
    lineHeight: 18,
  },
  textUser: {
    color: '#ffffff',
  },
  textAi: {
    color: '#0f172a',
  },
  timeText: {
    fontSize: 9.5,
    fontFamily: FONT.medium,
    marginTop: 4,
    alignSelf: 'flex-end',
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    gap: 6,
  },
  input: {
    flex: 1,
    height: 38,
    backgroundColor: '#f1f5f9',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    fontSize: 12.5,
    fontFamily: FONT.medium,
    color: '#0f172a',
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#16a34a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  askedCounterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#fffbeb',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#fef3c7',
  },
  askedCounterText: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#92400e',
  },
  upgradeInlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#d97706',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  upgradeInlineBtnText: {
    fontSize: 10,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
});
