import React, { useMemo, useState, useRef, useEffect } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from '@/src/utils/haptics';
import * as ImagePicker from 'expo-image-picker';
import * as Clipboard from 'expo-clipboard';
import QRCode from 'react-native-qrcode-svg';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { RoleThemes } from '@/constants/Colors';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { useLanguage } from '@/src/store/language-context';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { useAuth } from '@/src/store/auth-context';
import { useRole } from '@/src/store/role-context';
import { ENABLE_COUPON_SYSTEM } from '@/src/constants/featureFlags';
import { resolveMediaUrl } from '@/src/api/client';
import { resolveGatewayCheckoutUrl } from '@/src/services/cashfree-payment';
import { openPaymentGateway } from '@/src/utils/openPaymentGateway';
import { buildReferralShareLinksFooter, resolveShareKingId } from '@/src/utils/referralTracking';
import { usePullToRefresh } from '@/src/hooks/usePullToRefresh';
import { useCreateProduct, useProducts, useProductReviews, useRemoveProduct, useUpdateProduct } from '@/src/hooks/useProducts';
import {
  useAllOrders,
  useCancelOrder,
  useConfirmOrder,
  useCreateOrder,
  useOrderUpiLink,
  useInitiateCashfreePayment,
  useMyOrders,
  useStartPackingOrder,
  useMarkOrderPacked,
  useDispatchOrder,
  useMarkOrderDelivered,
} from '@/src/hooks/useOrders';
import { useCouponPreview } from '@/src/hooks/useCoupons';
import { useMyAddresses, useCreateAddress, useUpdateAddress, useSetDefaultAddress } from '@/src/hooks/useAddresses';
import { useAppSettings } from '@/src/hooks/useAppSettings';
import { useMyWallet } from '@/src/hooks/useWallet';
import { CustomerAddress, CreateAddressPayload } from '@/src/api/addresses.api';
import { lookupPincode, PincodeOffice } from '@/src/api/pincode.api';
import { useCart } from '@/src/store/cart-context';
import { Product, CustomerOrder, OrderStatus } from '@/src/types/api';
import { showToastError, showToastInfo, showToastSuccess } from '@/src/components/GlobalToastHost';
import { BrandLogo } from '@/src/components/BrandLogo';
import { StoreComingSoonBanner } from '@/src/components/StoreComingSoonBanner';
import { ProductReviewsSection } from '@/src/components/ProductReviewsSection';
import { CustomerTrustStrip } from '@/src/components/CustomerTrustStrip';
import { LegalPoliciesModal, PolicyType } from '@/src/components/LegalPoliciesModal';
import PublicHeader from '@/components/PublicHeader';

const theme = RoleThemes.CUSTOMER;

export const ALL_MEASUREMENT_UNITS = [
  'Kg', 'gram', 'mg', 'Quintal', 'Ton', 'Pound (lb)',
  'Litre', 'ml', 'Gallon', 'Barrel', 'Can', 'Bottle', 'Jar', 'Vial', 'Bucket',
  'Packet', 'Bag', 'Piece', 'Box', 'Carton', 'Crate', 'Pouch', 'Drum', 'Strip',
  'Canister', 'Tin', 'Bundle', 'Sack', 'Tube', 'Container', 'Blister',
  'Dozen', 'Bunch', 'Pair', 'Set', 'Roll',
  'Meter', 'cm', 'mm', 'Feet (ft)', 'Inch', 'Acre', 'Hectare', 'Bigha', 'Kanal', 'Marla', 'Kattha', 'Sq Ft', 'Sq Meter',
  'Hour', 'Day', 'Trip', 'Service', 'Unit'
];


const parseImageUrls = (urlStr?: string | null): string[] => {
  if (!urlStr || typeof urlStr !== 'string') return [];
  const str = urlStr.trim();
  if (!str) return [];

  const rawParts = str.split(/\|\||\n/).map((s) => s.trim()).filter(Boolean);
  const result: string[] = [];

  for (const part of rawParts) {
    if (part.startsWith('data:')) {
      result.push(part);
    } else {
      const subParts = part.split(',').map((s) => s.trim()).filter(Boolean);
      for (const sp of subParts) {
        if (sp) result.push(sp);
      }
    }
  }
  return result;
};

const isRealImageString = (s?: string | null): boolean => {
  if (!s || typeof s !== 'string') return false;
  const str = s.trim();
  if (str.length < 5) return false;
  if (str === 'null' || str === 'undefined' || str === '[object Object]' || str === 'none') return false;
  if (
    str.startsWith('Brand:') ||
    str.startsWith('SubCat:') ||
    str.startsWith('Crop:') ||
    str.startsWith('PrimaryVariant:') ||
    str.startsWith('PackSizes:') ||
    str.startsWith('MRP:') ||
    str.startsWith('Selling:') ||
    str.startsWith('VariantRates:') ||
    str.startsWith('GST:') ||
    str.startsWith('Formula:') ||
    str.startsWith('Dosage:') ||
    str.startsWith('SKU:') ||
    str.startsWith('MOQ:') ||
    str.startsWith('Status:') ||
    str.startsWith('Description:') ||
    str.startsWith('Gallery:')
  ) {
    return false;
  }
  if (str.includes(' ') && !str.startsWith('data:') && !str.startsWith('file:') && !str.startsWith('http')) {
    return false;
  }
  return true;
};

const getCategoryIcon = (cat: string): { name: string; iconColor?: string } => {
  if (cat === 'All') return { name: 'apps', iconColor: '#15803d' };
  if (cat.includes('Deals') || cat.includes('Coupon')) return { name: 'flame', iconColor: '#d97706' };
  if (cat.includes('Seed')) return { name: 'leaf', iconColor: '#16a34a' };
  if (cat.includes('Fertiliz')) return { name: 'flask', iconColor: '#0284c7' };
  if (cat.includes('Crop Prot')) return { name: 'shield-checkmark', iconColor: '#7c3aed' };
  if (cat.includes('Plant') || cat.includes('Nursery')) return { name: 'flower', iconColor: '#ea580c' };
  if (cat.includes('Bio') || cat.includes('Organic')) return { name: 'water', iconColor: '#059669' };
  if (cat.includes('Food') || cat.includes('Farmer Made')) return { name: 'nutrition', iconColor: '#d97706' };
  if (cat.includes('Hidden')) return { name: 'eye-off', iconColor: '#dc2626' };
  return { name: 'pricetag', iconColor: '#64748b' };
};

const cleanProductDisplayDescription = (desc?: string | null): string => {
  if (!desc || typeof desc !== 'string') return '';
  let str = desc.trim();

  // 1. Remove embedded Gallery section and any base64 image strings
  const galleryIdx = str.search(/\n\nGallery:\n|\nGallery:\n|Gallery:\s*/i);
  if (galleryIdx > -1) {
    str = str.substring(0, galleryIdx).trim();
  }

  // 2. Extract actual description text after "Description:\n"
  const descIdx = str.indexOf('\n\nDescription:\n');
  if (descIdx > -1) {
    str = str.substring(descIdx + '\n\nDescription:\n'.length).trim();
  } else if (str.includes('Description:\n')) {
    str = str.split('Description:\n')[1] || str;
  } else if (str.startsWith('Brand:') || str.startsWith('SubCat:') || str.startsWith('Crop:')) {
    const lines = str.split('\n').map((l) => l.trim()).filter(Boolean);
    const nonMetaLines = lines.filter(
      (l) =>
        !l.startsWith('Brand:') &&
        !l.startsWith('SubCat:') &&
        !l.startsWith('Crop:') &&
        !l.startsWith('PrimaryVariant:') &&
        !l.startsWith('PackSizes:') &&
        !l.startsWith('MRP:') &&
        !l.startsWith('Selling:') &&
        !l.startsWith('VariantRates:') &&
        !l.startsWith('GST:') &&
        !l.startsWith('Formula:') &&
        !l.startsWith('Dosage:') &&
        !l.startsWith('SKU:') &&
        !l.startsWith('MOQ:') &&
        !l.startsWith('Status:') &&
        !l.startsWith('Gallery:') &&
        !l.startsWith('data:')
    );
    str = nonMetaLines.join('\n');
  }

  // 3. Remove [FARMER_MADE] tag if present
  str = str.replace(/\[FARMER_MADE\]/g, '').trim();

  return str.trim();
};

const getProductDisplayImage = (p: Product | null | undefined): string | null => {
  if (!p) return null;

  const pushIfValid = (urlStr?: string | null): string | null => {
    if (!urlStr || typeof urlStr !== 'string') return null;
    const parts = parseImageUrls(urlStr);
    for (const pt of parts) {
      if (isRealImageString(pt)) {
        const resolved = resolveMediaUrl(pt);
        if (resolved) return resolved;
      }
    }
    return null;
  };

  // 1. Primary imageUrl
  const fromMain = pushIfValid(p.imageUrl);
  if (fromMain) return fromMain;

  // 2. Candidate array or string fields
  const candidates = [(p as any).images, (p as any).productImages, (p as any).galleryImages, (p as any).photos];
  for (const raw of candidates) {
    if (Array.isArray(raw)) {
      for (const item of raw) {
        if (typeof item === 'string') {
          const res = pushIfValid(item);
          if (res) return res;
        }
      }
    } else if (typeof raw === 'string') {
      const res = pushIfValid(raw);
      if (res) return res;
    }
  }

  // 3. Description embedded Gallery:
  if (p.description) {
    const galleryIdx = p.description.search(/Gallery:\s*/i);
    if (galleryIdx > -1) {
      const gContent = p.description.substring(galleryIdx).replace(/^Gallery:\s*/i, '');
      const res = pushIfValid(gContent);
      if (res) return res;
    }
  }

  return null;
};

const tap = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};

type EcomAdminTab = 'OVERVIEW' | 'INVENTORY' | 'ORDERS' | 'PAYMENTS' | 'DEALS' | 'SETTINGS';

const ORDER_STATUS_META: Record<OrderStatus, { label: string; bg: string; color: string }> = {
  PLACED: { label: 'Placed', bg: '#fef3c7', color: '#b45309' },
  CONFIRMED: { label: 'Confirmed', bg: '#d1fae5', color: '#047857' },
  PACKING: { label: 'Packing', bg: '#e0e7ff', color: '#4338ca' },
  PACKED: { label: 'Packed', bg: '#dbeafe', color: '#1d4ed8' },
  DISPATCHED: { label: 'Dispatched', bg: '#dbeafe', color: '#1d4ed8' },
  DELIVERED: { label: 'Delivered', bg: '#f1f5f9', color: '#334155' },
  CANCELLED: { label: 'Cancelled', bg: '#fee2e2', color: '#dc2626' },
};

const CATEGORY_TREE: Record<string, string[]> = {
  Seeds: ['Grain Seeds', 'Vegetable Seeds', 'Hybrid Cotton', 'Oilseeds', 'Fodder Seeds'],
  Fertilizers: ['Urea & Nitrogen', 'DAP & Phosphatic', 'NPK Complex', 'Micronutrients', 'Organic Bio-Fertilizer'],
  'Crop Protection': ['Insecticide', 'Fungicide', 'Herbicide / Weedicide', 'Plant Growth Regulator (PGR)'],
  'Live Plants & Nursery': ['Indoor Air-Purifying Plants', 'Flowering Varieties & Marigolds', 'Herbal & Medicinal Saplings', 'Balcony & Terrace Greens', 'Ornamental Foliage'],
  'Bio & Organics': ['Neem Oil & Extracts', 'Vermicompost', 'Bio-Stimulants', 'Soil Conditioners'],
  'Farmer Made Foods': [
    'Pure Organic Jaggery & Shakkar',
    'Cold-Pressed Mustard & Sesame Oils',
    'A2 Desi Cow Ghee',
    'Raw Forest Honey',
    'Handmade Spices & Turmeric',
    'Organic Pulses & Grains',
    'Pickles & Preserves',
  ],
  'Natural Farmer Foods': [
    'Pure Organic Jaggery & Shakkar',
    'Cold-Pressed Mustard & Sesame Oils',
    'A2 Desi Cow Ghee',
    'Raw Forest Honey',
    'Handmade Spices & Turmeric',
    'Organic Pulses & Grains',
    'Pickles & Preserves',
  ],
  'Farmer Plan & Coupons': [
    'VIP Gold Farmer Membership Pass',
    'Crop Advisory Voucher',
    'Agri Store Flat ₹500 Discount Pass',
    'Soil Testing & Precision Agronomy Pass',
    'Live Plant Nursery & Potting Voucher',
  ],
};

const UNITS_OF_MEASUREMENT = ['bag', 'kg', 'gram', 'litre', 'ml', 'piece', 'packet', 'quintal', 'acre kit', 'drum', 'box'];
const PACK_SIZES = ['250 ml', '500 ml', '1 Litre', '5 Litres', '500 gram', '1 Kg', '5 Kg', '25 Kg Bag', '50 Kg Bag', 'Universal Size'];
const GST_RATES = ['Exempt (0%)', '5% GST', '12% GST', '18% GST'];
const BRANDS_LIST = ['FarmsKing Certified', 'Syngenta', 'Bayer CropScience', 'UPL Ltd', 'Tata Rallis', 'IFFCO', 'Corteva', 'FMC', 'Dhanuka', 'PI Industries'];
const TARGET_CROPS = ['Paddy / Rice', 'Wheat', 'Cotton', 'Sugarcane', 'Vegetables', 'Mustard', 'Potato', 'Pulses', 'Fruits', 'All Crops'];
const STOCK_STATUS_OPTIONS = [
  { value: 'IN_STOCK', label: 'In Stock', color: '#16a34a' },
  { value: 'LOW_STOCK', label: 'Low Stock', color: '#d97706' },
  { value: 'OUT_OF_STOCK', label: 'Out of Stock', color: '#dc2626' },
  { value: 'PRE_ORDER', label: 'Pre-Order', color: '#2563eb' },
];

function renderDeliveryAddressCard(order: any) {
  const rawAddress = order.deliveryAddress || '';
  const customerName = order.customer?.name || order.user?.name || '';
  const customerMobile = order.customer?.mobile || order.user?.mobile || order.user?.phone || '';

  const nameMatch = rawAddress.match(/Name:\s*([^,]+)/i);
  const mobileMatch = rawAddress.match(/Mobile:\s*([^,]+)/i);
  const lineMatch = rawAddress.match(/Address:\s*([^,]+)/i);
  const poMatch = rawAddress.match(/Post Office:\s*([^,]+)/i);
  const distMatch = rawAddress.match(/District:\s*([^,]+)/i);
  const stateMatch = rawAddress.match(/State:\s*([^,]+)/i);
  const pinMatch = rawAddress.match(/(?:PIN|Pincode):\s*([^,]+)/i);

  const name = nameMatch ? nameMatch[1].trim() : customerName || 'Customer';
  const mobile = mobileMatch ? mobileMatch[1].trim() : customerMobile || 'N/A';

  let rawLine = lineMatch ? lineMatch[1].trim() : rawAddress;
  rawLine = rawLine
    .replace(/Name:\s*[^,]+,?/gi, '')
    .replace(/Mobile:\s*[^,]+,?/gi, '')
    .replace(/Post Office:\s*[^,]+,?/gi, '')
    .replace(/District:\s*[^,]+,?/gi, '')
    .replace(/State:\s*[^,]+,?/gi, '')
    .replace(/(?:PIN|Pincode):\s*[^,]+,?/gi, '')
    .replace(/^[\s,]+|[\s,]+$/g, '')
    .trim();

  const line = rawLine || rawAddress;
  const postOffice = poMatch ? poMatch[1].trim() : '';
  const district = distMatch ? distMatch[1].trim() : '';
  const state = stateMatch ? stateMatch[1].trim() : '';
  const pincode = pinMatch ? pinMatch[1].trim() : '';

  return (
    <View style={{ backgroundColor: '#f8fafc', borderRadius: 8, padding: 10, borderWidth: 1, borderColor: '#e2e8f0', gap: 6, marginVertical: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#cbd5e1', paddingBottom: 4 }}>
        <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#15803d' }}>📍 Customer Delivery Address</Text>
        <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#64748b' }}>Verified Dispatch Details</Text>
      </View>

      <View style={{ gap: 4 }}>
        {/* 1. Name */}
        <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#0f172a' }}>
          👤 Name: <Text style={{ fontFamily: FONT.extraBold, color: '#166534' }}>{name}</Text>
        </Text>

        {/* 2. Address Line */}
        <Text style={{ fontSize: 11.5, fontFamily: FONT.semiBold, color: '#334155' }}>
          🏠 <Text style={{ fontFamily: FONT.bold }}>Address:</Text> {line}
        </Text>

        {/* 3. Post Office, District, State, PIN Badges */}
        {(postOffice || district || state || pincode) ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 2 }}>
            {postOffice ? (
              <View style={{ backgroundColor: '#e0f2fe', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, borderWidth: 1, borderColor: '#bae6fd' }}>
                <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#0369a1' }}>📮 PO: {postOffice}</Text>
              </View>
            ) : null}
            {district ? (
              <View style={{ backgroundColor: '#fef3c7', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, borderWidth: 1, borderColor: '#fde68a' }}>
                <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#92400e' }}>🏢 Dist: {district}</Text>
              </View>
            ) : null}
            {state ? (
              <View style={{ backgroundColor: '#f0fdf4', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, borderWidth: 1, borderColor: '#bbf7d0' }}>
                <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#15803d' }}>🗺️ State: {state}</Text>
              </View>
            ) : null}
            {pincode ? (
              <View style={{ backgroundColor: '#f3e8ff', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, borderWidth: 1, borderColor: '#e9d5ff' }}>
                <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#7e22ce' }}>📌 PIN: {pincode}</Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* 4. Mobile Number (AT THE VERY END) */}
        <View style={{ backgroundColor: '#e0f2fe', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, borderWidth: 1, borderColor: '#bae6fd', alignSelf: 'flex-start', marginTop: 2 }}>
          <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#0369a1' }}>
            📱 Mobile Number: <Text style={{ fontFamily: FONT.extraBold, color: '#0284c7' }}>{mobile}</Text>
          </Text>
        </View>
      </View>
    </View>
  );
}

export default function AgriStoreScreen({
  isPublicRoute = false,
}: {
  isPublicRoute?: boolean;
} = {}) {
  const { width: storeWindowWidth } = useWindowDimensions();
  const isCompactStore = storeWindowWidth < 768;
  const storeGridCols = storeWindowWidth >= 960 ? 4 : storeWindowWidth >= 600 ? 3 : 2;
  const gridGap = isCompactStore ? 10 : 12;
  const computedGridCardWidth =
    Platform.OS === 'web'
      ? (`calc(${100 / storeGridCols}% - ${((storeGridCols - 1) * gridGap) / storeGridCols}px)` as any)
      : (storeGridCols === 4 ? '23.6%' : storeGridCols === 3 ? '31.6%' : '48.4%');
  const { colors, isDark } = useExecutiveTheme();
  const { t } = useLanguage();
  const router = useRouter();
  const { user } = useAuth();
  const { role } = useRole();
  const { data: settings } = useAppSettings();
  const isAdminOrSuperAdmin = role === 'SUPER_ADMIN' || role === 'ADMIN';

  // Mode: STORE preview vs E-COMMERCE MANAGEMENT SYSTEM
  const [viewMode, setViewMode] = useState<'STORE' | 'MANAGEMENT'>(
    isAdminOrSuperAdmin ? 'MANAGEMENT' : 'STORE'
  );

  React.useEffect(() => {
    setViewMode(isAdminOrSuperAdmin ? 'MANAGEMENT' : 'STORE');
  }, [isAdminOrSuperAdmin]);

  const isMaintenanceOn = Boolean(settings?.storefrontMaintenanceMode);
  // Public launch preview: keep Store browsable while Add to Cart / ordering is disabled until live fulfillment starts.
  const isStoreComingSoon = !isAdminOrSuperAdmin || isMaintenanceOn;
  const [comingSoonAlertVisible, setComingSoonAlertVisible] = useState(false);
  const triggerComingSoonAlert = () => {
    tap();
    setComingSoonAlertVisible(true);
  };

  // E-Commerce Admin Sub-tab
  const [adminTab, setAdminTab] = useState<EcomAdminTab>('OVERVIEW');

  // Products Data
  const { data: products, isLoading: isLoadingProducts, refetch: refetchProducts } = useProducts(true);
  const createProduct = useCreateProduct();
  const updateProduct = useUpdateProduct();
  const removeProduct = useRemoveProduct();
  const createOrder = useCreateOrder();

  // Cart & Route Navigation Params (supports Care Today Buy • COUPON deep-links)
  const params = useLocalSearchParams<{
    tab?: string;
    subTab?: string;
    productId?: string;
    q?: string;
    coupon?: string;
    productType?: string;
  }>();
  const [activeSubTab, setActiveSubTab] = useState<'CATALOG' | 'CHECKOUT' | 'ORDERS'>(() => {
    const target = (params?.subTab || params?.tab || '').toLowerCase();
    if (target === 'checkout' || target === 'cart') return 'CHECKOUT';
    if (target === 'orders') return 'ORDERS';
    return 'CATALOG';
  });

  // Orders Data (Smart conditional fetching)
  const [orderFilter, setOrderFilter] = useState<OrderStatus | 'ALL'>('ALL');
  const shouldFetchAllOrders = Boolean(isAdminOrSuperAdmin && viewMode === 'MANAGEMENT');
  const { data: allOrders, isLoading: isLoadingOrders } = useAllOrders(
    orderFilter === 'ALL' ? undefined : orderFilter,
    shouldFetchAllOrders
  );
  const shouldFetchMyOrders = Boolean(user && (activeSubTab === 'ORDERS' || activeSubTab === 'CHECKOUT'));
  const { data: myOrders, isLoading: isLoadingMyOrders } = useMyOrders(shouldFetchMyOrders);
  const confirmOrder = useConfirmOrder();
  const cancelOrder = useCancelOrder();
  const startPackingOrder = useStartPackingOrder();
  const markOrderPacked = useMarkOrderPacked();
  const dispatchOrderMutation = useDispatchOrder();
  const markOrderDelivered = useMarkOrderDelivered();

  // Dispatch Order & Tax Invoice Modal State
  const [dispatchingOrder, setDispatchingOrder] = useState<CustomerOrder | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<CustomerOrder | null>(null);
  const [courierNameInput, setCourierNameInput] = useState('Delhivery Express');
  const [trackingIdInput, setTrackingIdInput] = useState('');
  const [activeCropFilter, setActiveCropFilter] = useState<string>('All');
  const [inventoryStatusTab, setInventoryStatusTab] = useState<'ACTIVE' | 'INACTIVE'>('ACTIVE');
  const [expandedOrderIds, setExpandedOrderIds] = useState<Record<string, boolean>>({});

  // Cart & Checkout State
  const { addItem, items, itemCount, subtotal, updateQuantity, removeItem, clearCart } = useCart();
  const [searchQuery, setSearchQuery] = useState('');
  const [appliedSearchQuery, setAppliedSearchQuery] = useState('');
  const [isStoreNavCategoryDropdownOpen, setIsStoreNavCategoryDropdownOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState('All');
  const [activeProductType, setActiveProductType] = useState<'AGRICULTURE' | 'GARDENING' | 'FOOD'>(
    role === 'GARDENER' || role === 'GARDEN_ADVISOR' ? 'GARDENING' : 'AGRICULTURE',
  );

  useEffect(() => {
    const target = (params?.subTab || params?.tab || '').toLowerCase();
    if (target === 'checkout' || target === 'cart') {
      setActiveSubTab('CHECKOUT');
    } else if (target === 'orders') {
      setActiveSubTab('ORDERS');
    } else if (target === 'catalog' || target === 'products') {
      setActiveSubTab('CATALOG');
    }
  }, [params?.tab, params?.subTab]);
  const [storeLayoutMode, setStoreLayoutMode] = useState<'GRID' | 'COMPACT_LIST'>('GRID');



  // 📸 AI Crop Doctor Diagnostic State
  const [diseasePhotoUri, setDiseasePhotoUri] = useState<string | null>(null);
  const [selectedSymptom, setSelectedSymptom] = useState('Yellow Leaves / Rust Symptoms');
  const [diagnosedResult, setDiagnosedResult] = useState<any>(null);
  const [isDiagnosing, setIsDiagnosing] = useState(false);

  // 📑 Farmer Expense Ledger (Khata) State
  const [khataEntries, setKhataEntries] = useState([
    { id: '1', title: 'Wheat Seed Purchase (HD-3086)', category: 'Seeds', amount: 4500, date: '2026-09-15' },
    { id: '2', title: 'DAP Fertilizer 5 Bags', category: 'Fertilizer', amount: 6750, date: '2026-09-20' },
  ]);
  const [newKhataTitle, setNewKhataTitle] = useState('');
  const [newKhataAmount, setNewKhataAmount] = useState('');
  const [newKhataCategory, setNewKhataCategory] = useState('Fertilizer');

  // Direct QR Code Payment Modal State
  const [isQrPaymentModalOpen, setIsQrPaymentModalOpen] = useState(false);
  const [deliveryAddress, setDeliveryAddress] = useState(
    [user?.village, user?.district, user?.state].filter(Boolean).join(', ')
  );
  const [paymentMethod, setPaymentMethod] = useState<'DIRECT_QR' | 'COD' | 'ONLINE'>('ONLINE');
  const [utrTransactionId, setUtrTransactionId] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [useWalletBalance, setUseWalletBalance] = useState(false);
  const { data: myWalletData } = useMyWallet(Boolean(user));
  const myWalletBal = Number(myWalletData?.balance ?? 0);

  // Modals & Settings State
  const [isAddProductModalOpen, setIsAddProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  const [selectedProductForDetail, setSelectedProductForDetail] = useState<Product | null>(null);

  useEffect(() => {
    if (!params?.productId || !Array.isArray(products) || products.length === 0) return;
    const match = products.find((p) => p.id === params.productId);
    if (match) {
      setActiveSubTab('CATALOG');
      setSelectedProductForDetail(match);
    }
  }, [params?.productId, products]);
  const [editingPhotoProduct, setEditingPhotoProduct] = useState<Product | null>(null);
  const [updatePhotoUrl, setUpdatePhotoUrl] = useState('');

  // E-Commerce Settings
  const [gstEnabled, setGstEnabled] = useState(true);
  const [codEnabled, setCodEnabled] = useState(true);
  const [onlinePayEnabled, setOnlinePayEnabled] = useState(true);

  useEffect(() => {
    if (settings) {
      const remoteCod = ((settings as any)?.featureFlags as any)?.storeCodEnabled ?? true;
      setCodEnabled(remoteCod);
      if (!remoteCod && paymentMethod === 'COD') {
        setPaymentMethod('ONLINE');
      }
    }
  }, [settings, paymentMethod]);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [whatsappOrderBtn, setWhatsappOrderBtn] = useState(true);
  const [farmerFoodsEnabled, setFarmerFoodsEnabled] = useState(true);
  const [freeShippingThreshold, setFreeShippingThreshold] = useState('999');
  const [lowStockAlertThreshold, setLowStockAlertThreshold] = useState('5');
  const [settingsNotice, setSettingsNotice] = useState<string | null>(null);

  const handleSaveSettings = () => {
    tap();
    setSettingsNotice('✅ Store settings updated successfully!');
    setTimeout(() => setSettingsNotice(null), 3000);
  };

  // 🔥 Shop Launch Hot Deal Popup Banner States
  const [hotDealBannerEnabled, setHotDealBannerEnabled] = useState(true);
  const [hotDealTitle, setHotDealTitle] = useState('🔥 MEGA FARMER FLASH SALE - 40% OFF!');
  const [isHotDealModalVisible, setIsHotDealModalVisible] = useState(true);

  // Full Customer Cart System States & Hooks
  const couponPreview = useCouponPreview();
  const orderUpiLink = useOrderUpiLink();
  const initiateCashfree = useInitiateCashfreePayment();
  const { refreshing, onRefresh } = usePullToRefresh();
  const { data: savedAddresses = [] } = useMyAddresses(Boolean(user));
  const createAddressMutation = useCreateAddress();
  const updateAddressMutation = useUpdateAddress();
  const setDefaultAddressMutation = useSetDefaultAddress();

  const [isEditAddressModalOpen, setIsEditAddressModalOpen] = useState(false);
  const [editingAddressItem, setEditingAddressItem] = useState<CustomerAddress | null>(null);
  const [addrTag, setAddrTag] = useState<'HOME' | 'FARM' | 'WORK'>('HOME');
  const [addrName, setAddrName] = useState(user?.name || '');
  const [addrLine, setAddrLine] = useState('');
  const [addrPostOffice, setAddrPostOffice] = useState('');
  const [addrDistrict, setAddrDistrict] = useState('');
  const [addrState, setAddrState] = useState('');
  const [addrPincode, setAddrPincode] = useState('');
  const [addrMobile, setAddrMobile] = useState('');
  const [addrOffices, setAddrOffices] = useState<PincodeOffice[]>([]);
  const [isAddrOfficeExpanded, setIsAddrOfficeExpanded] = useState(false);
  const [addrError, setAddrError] = useState<string | null>(null);
  const [isLookingUpPincode, setIsLookingUpPincode] = useState(false);

  const handlePincodeChange = async (pin: string) => {
    setAddrPincode(pin);
    setAddrError(null);
    if (pin.length === 6 && /^\d{6}$/.test(pin)) {
      try {
        setIsLookingUpPincode(true);
        const res = await lookupPincode(pin);
        setAddrOffices(res.offices || []);
        setAddrPostOffice(res.postOffice);
        setAddrDistrict(res.district);
        setAddrState(res.state);
        if (res.offices && res.offices.length > 1) {
          setIsAddrOfficeExpanded(true);
        }
      } catch (e: any) {
        setAddrOffices([]);
        setAddrPostOffice('');
        setAddrDistrict('');
        setAddrState('');
        setAddrError('Invalid PIN code — no branch post office found.');
      } finally {
        setIsLookingUpPincode(false);
      }
    } else {
      setAddrOffices([]);
    }
  };

  const handleOpenEditAddressModal = (addr: CustomerAddress | null) => {
    setEditingAddressItem(addr);
    if (addr) {
      setAddrTag(addr.tag || 'HOME');
      setAddrName(addr.name || user?.name || '');
      setAddrLine(addr.line || '');
      setAddrPostOffice(addr.postOffice || '');
      setAddrDistrict(addr.district || '');
      setAddrState(addr.state || '');
      setAddrPincode(addr.pincode || '');
      setAddrMobile(addr.mobile || user?.mobile || (user as any)?.phone || '');
      setAddrOffices([]);
    } else {
      setAddrTag('HOME');
      setAddrName(user?.name || '');
      setAddrLine('');
      setAddrPostOffice('');
      setAddrDistrict('');
      setAddrState('');
      setAddrPincode('');
      setAddrMobile(user?.mobile || (user as any)?.phone || '');
      setAddrOffices([]);
    }
    setAddrError(null);
    setIsAddrOfficeExpanded(false);
    setIsEditAddressModalOpen(true);
  };

  const handleSaveAddress = async () => {
    if (!addrName.trim()) {
      setAddrError('Please enter recipient full name.');
      return;
    }
    if (!addrLine.trim()) {
      setAddrError('Please enter House No. / Street / Village line.');
      return;
    }
    if (!addrPincode.trim() || !/^\d{6}$/.test(addrPincode.trim())) {
      setAddrError('Please enter a valid 6-digit PIN code.');
      return;
    }
    if (!addrPostOffice.trim() || !addrDistrict.trim() || !addrState.trim()) {
      setAddrError('Please select a valid Post Office from the branches.');
      return;
    }
    try {
      tap();
      const payload: CreateAddressPayload = {
        tag: addrTag,
        name: addrName.trim(),
        line: addrLine.trim(),
        postOffice: addrPostOffice.trim(),
        district: addrDistrict.trim(),
        state: addrState.trim(),
        pincode: addrPincode.trim(),
        mobile: addrMobile.trim() || undefined,
      };

      let saved: CustomerAddress;
      if (editingAddressItem?.id) {
        saved = await updateAddressMutation.mutateAsync({ id: editingAddressItem.id, payload });
      } else {
        saved = await createAddressMutation.mutateAsync(payload);
      }

      setSelectedAddressId(saved.id);
      setDeliveryAddress(composeAddress(saved));
      setIsEditAddressModalOpen(false);
      setEditingAddressItem(null);
    } catch (err: any) {
      setAddrError(err?.response?.data?.message || err?.message || 'Failed to save address.');
    }
  };
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);

  React.useEffect(() => {
    if (savedAddresses.length > 0) {
      const currentExists = selectedAddressId ? savedAddresses?.find((a) => a.id === selectedAddressId) : null;
      if (!currentExists) {
        const target = savedAddresses?.find((a) => a.isDefault) || savedAddresses[0];
        setSelectedAddressId(target.id);
        setDeliveryAddress(composeAddress(target));
      }
    } else {
      setSelectedAddressId(null);
      setDeliveryAddress('');
    }
  }, [savedAddresses, selectedAddressId]);
  const [couponCode, setCouponCode] = useState(() =>
    typeof params?.coupon === 'string' ? params.coupon.trim().toUpperCase() : '',
  );
  const [appliedDiscount, setAppliedDiscount] = useState<{ code: string; amount: number } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);

  // Deep-link sync from Garden Care Today "Buy • COUPON" button
  useEffect(() => {
    const incomingQ = typeof params?.q === 'string' ? params.q.trim() : '';
    if (incomingQ) {
      setSearchQuery(incomingQ);
      setAppliedSearchQuery(incomingQ);
    }
    const incomingType = typeof params?.productType === 'string' ? params.productType.toUpperCase() : '';
    if (incomingType === 'GARDENING' || incomingType === 'GARDEN') {
      setActiveProductType('GARDENING');
    } else if (incomingType === 'FOOD') {
      setActiveProductType('FOOD');
    } else if (incomingType === 'AGRICULTURE' || incomingType === 'FARM') {
      setActiveProductType('AGRICULTURE');
    }
    const incomingCoupon = typeof params?.coupon === 'string' ? params.coupon.trim().toUpperCase() : '';
    if (incomingCoupon) {
      setCouponCode(incomingCoupon);
    }
  }, [params?.q, params?.coupon, params?.productType]);

  // Auto-apply deep-linked advisor coupon once cart has a positive subtotal
  useEffect(() => {
    const incomingCoupon = typeof params?.coupon === 'string' ? params.coupon.trim().toUpperCase() : '';
    if (!incomingCoupon || !subtotal || subtotal <= 0 || appliedDiscount?.code === incomingCoupon) return;
    couponPreview
      .mutateAsync({ code: incomingCoupon, amount: subtotal })
      .then((preview) => {
        setAppliedDiscount({ code: incomingCoupon, amount: Number((preview as any).discountAmount ?? (preview as any).discount ?? 0) });
        setCouponError(null);
      })
      .catch(() => {
        // Keep code pre-filled so user can see or adjust it at checkout.
      });
  }, [params?.coupon, subtotal]);
  // 2-Step Checkout Wizard Step State
  const [checkoutStep, setCheckoutStep] = useState<1 | 2>(2);
  const [legalModalVisible, setLegalModalVisible] = useState(false);
  const [legalPolicyType, setLegalPolicyType] = useState<PolicyType>('TERMS_OF_SERVICE');

  const discountAmount = appliedDiscount?.amount ?? 0;
  const deliveryFeeAmount = (subtotal || 0) >= 999 ? 0 : 100;
  const grossPayable = Math.max((subtotal || 0) - discountAmount + deliveryFeeAmount, 0);
  const maxWalletForBill = Math.round(grossPayable * 0.10 * 100) / 100;
  const walletDeduction = useWalletBalance ? Math.min(myWalletBal, maxWalletForBill) : 0;
  const finalPayableAmount = Math.max(grossPayable - walletDeduction, 0);

  const composeAddress = (addr: (typeof savedAddresses)[number]) => {
    const parts = [];
    if (addr.name) parts.push(`Name: ${addr.name}`);
    parts.push(`Address: ${addr.line}`);
    if (addr.postOffice) parts.push(`PO: ${addr.postOffice}`);
    if (addr.district) parts.push(`District: ${addr.district}`);
    if (addr.state) parts.push(`State: ${addr.state}`);
    if (addr.pincode) parts.push(`PIN: ${addr.pincode}`);
    const mob = addr.mobile || user?.mobile || (user as any)?.phone;
    if (mob) parts.push(`Mobile: ${mob}`);
    return parts.join(', ');
  };

  const handleApplyCoupon = async () => {
    const code = couponCode.trim().toUpperCase();
    if (!code) return;
    setCouponError(null);
    try {
      const preview = await couponPreview.mutateAsync({ code, amount: subtotal || 0 });
      setAppliedDiscount({ code, amount: Number(preview.discountAmount) });
    } catch (err: any) {
      setAppliedDiscount(null);
      setCouponError(err?.response?.data?.message ?? 'Invalid coupon code.');
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedDiscount(null);
    setCouponCode('');
    setCouponError(null);
  };

  // Product Creation Form
  const [newProductName, setNewProductName] = useState('');
  const [newBrand, setNewBrand] = useState('FarmsKing Certified');
  const [newCategory, setNewCategory] = useState('Seeds');
  const [newUsageTypes, setNewUsageTypes] = useState<Array<'FARM' | 'GARDEN' | 'FOOD'>>(['FARM']);

  const toggleUsageType = (type: 'FARM' | 'GARDEN' | 'FOOD') => {
    setNewUsageTypes((prev) => {
      if (type === 'FOOD') {
        // Food is strictly mutually exclusive with Farm & Garden
        return prev.includes('FOOD') ? ['FARM'] : ['FOOD'];
      }
      const withoutFood = prev.filter((t) => t !== 'FOOD');
      if (withoutFood.includes(type)) {
        const next = withoutFood.filter((t) => t !== type);
        return next.length > 0 ? next : [type];
      }
      return [...withoutFood, type];
    });
  };
  const [newSubCategory, setNewSubCategory] = useState('Grain Seeds');
  const [newUnit, setNewUnit] = useState('bag');
  const [newPackSize, setNewPackSize] = useState('50 Kg Bag');
  const [newPackSizes, setNewPackSizes] = useState<string[]>([]);
  const [newCustomPackSizeInput, setNewCustomPackSizeInput] = useState('');
  const [variantDetailsMap, setVariantDetailsMap] = useState<Record<string, { mrp: string; sellingPrice: string; stockQty: string; sku: string }>>({});
  const [primaryVariant, setPrimaryVariant] = useState<string>('');
  const [newMrpPrice, setNewMrpPrice] = useState('');
  const [newSellingPrice, setNewSellingPrice] = useState('');

  // Format Builder & Edit States for Pack Size Variants
  const [builderVal, setBuilderVal] = useState('');
  const [builderUnit, setBuilderUnit] = useState('');
  const [builderMrp, setBuilderMrp] = useState('');
  const [builderSelling, setBuilderSelling] = useState('');
  const [builderStock, setBuilderStock] = useState('');
  const [builderSku, setBuilderSku] = useState('');
  const [editingVariantKey, setEditingVariantKey] = useState<string | null>(null);

  const updateVariantDetail = (sz: string, field: 'mrp' | 'sellingPrice' | 'stockQty' | 'sku', value: string) => {
    setVariantDetailsMap((prev) => ({
      ...prev,
      [sz]: {
        mrp: prev[sz]?.mrp ?? newMrpPrice,
        sellingPrice: prev[sz]?.sellingPrice ?? newSellingPrice,
        stockQty: prev[sz]?.stockQty ?? newStockQty,
        sku: prev[sz]?.sku ?? '',
        [field]: value,
      },
    }));
  };
  const [newGstRate, setNewGstRate] = useState('5% GST');
  const [newStockQty, setNewStockQty] = useState('50');
  const [newMoq, setNewMoq] = useState('1');
  const [newStockStatus, setNewStockStatus] = useState('IN_STOCK');
  const [newSkuCode, setNewSkuCode] = useState('');
  const [newTechnicalFormula, setNewTechnicalFormula] = useState('');
  const [newDosageInstructions, setNewDosageInstructions] = useState('');
  const [newProductDescription, setNewProductDescription] = useState('');
  const [newTargetCrop, setNewTargetCrop] = useState('All Crops');
  const [newImageUrl, setNewImageUrl] = useState('');
  const [newProductImages, setNewProductImages] = useState<string[]>([]);
  const [productError, setProductError] = useState<string | null>(null);

  // Dedicated Natural Farmer Food Form States
  const [isFarmerMadeProduct, setIsFarmerMadeProduct] = useState(false);
  const [farmerProducerName, setFarmerProducerName] = useState('');
  const [harvestBatchDate, setHarvestBatchDate] = useState('');
  const [processingMethod, setProcessingMethod] = useState('Cold-Pressed / Traditional Desi Kohlu');
  const [purityGuarantee, setPurityGuarantee] = useState('100% Organic & Chemical-Free · No Preservatives');
  const [shelfLifeInfo, setShelfLifeInfo] = useState('Best before 6 months in cool dry place');

  const [isBrandDropdownOpen, setIsBrandDropdownOpen] = useState(false);
  const [isCategoryDropdownOpen, setIsCategoryDropdownOpen] = useState(false);
  const [isSubCategoryDropdownOpen, setIsSubCategoryDropdownOpen] = useState(false);
  const [isTargetCropDropdownOpen, setIsTargetCropDropdownOpen] = useState(false);
  const [isUnitDropdownOpen, setIsUnitDropdownOpen] = useState(false);
  const [isPrimaryCategoryDropdownOpen, setIsPrimaryCategoryDropdownOpen] = useState(false);
  const [isBuilderUnitDropdownOpen, setIsBuilderUnitDropdownOpen] = useState(false);
  const [unitSearchQuery, setUnitSearchQuery] = useState('');

  const filteredBuilderUnits = ALL_MEASUREMENT_UNITS.filter((u: string) =>
    u.toLowerCase().includes(unitSearchQuery.trim().toLowerCase())
  );
  const [plantBotanicalName, setPlantBotanicalName] = useState('Sansevieria Trifasciata / Marigold Hybrid');
  const [plantPotSize, setPlantPotSize] = useState('6 Inch Nursery Pot / Root-Ball Pack');
  const [plantSunlightCare, setPlantSunlightCare] = useState('Moderate Indirect Sunlight & Low Water Care');

  const [chemicalActiveIngredient, setChemicalActiveIngredient] = useState('');
  const [chemicalFormulation, setChemicalFormulation] = useState('Liquid EC (Emulsifiable Concentrate)');
  const [chemicalDosageAcre, setChemicalDosageAcre] = useState('250 ml per acre in 150L water');

  const [bioBotanicalSource, setBioBotanicalSource] = useState('Pure Neem Seed Kernel Extract (10000 PPM)');
  const [bioCertificationStandard, setBioCertificationStandard] = useState('NPOP Certified Organic Inputs');

  const [seedVarietyName, setSeedVarietyName] = useState('');
  const [isSeedHybrid, setIsSeedHybrid] = useState(false);
  const [seedGerminationRate, setSeedGerminationRate] = useState('98% Minimum Germination Rate');
  const [seedMaturityDays, setSeedMaturityDays] = useState('120 - 130 Days to Harvest');

  const [couponPassValue, setCouponPassValue] = useState('Flat ₹500 Discount Voucher');
  const [couponValidityPeriod, setCouponValidityPeriod] = useState('Valid for 1 Year from Purchase Date');
  const [isBrowsingImage, setIsBrowsingImage] = useState(false);

  // UPI ID for Shop Direct Payment
  const activeShopUpiId = (settings as any)?.upiId || 'surindersinghmakhu-5@oksbi';
  const qrUpiLink = `upi://pay?pa=${activeShopUpiId}&pn=FarmsKing%20Shop&am=${finalPayableAmount}&cu=INR`;

  // Image Browser (Supports Multiple Photo Selection at Once + Auto Resizing)
  const convertAssetToBase64 = async (asset: ImagePicker.ImagePickerAsset): Promise<string | null> => {
    if (asset.base64) {
      const mime = asset.mimeType || 'image/jpeg';
      return `data:${mime};base64,${asset.base64}`;
    }
    if (!asset.uri) return null;
    if (asset.uri.startsWith('data:')) return asset.uri;

    try {
      const response = await fetch(asset.uri);
      const blob = await response.blob();
      return new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === 'string') {
            resolve(reader.result);
          } else {
            resolve(asset.uri);
          }
        };
        reader.onerror = () => resolve(asset.uri);
        reader.readAsDataURL(blob);
      });
    } catch (err) {
      console.warn('Blob to base64 conversion failed:', err);
      return asset.uri;
    }
  };

  const handleBrowseImage = async () => {
    try {
      tap();
      setIsBrowsingImage(true);
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        showToastError('Permission to access image library is required.');
        setIsBrowsingImage(false);
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: 10,
        quality: 0.4,
        base64: true,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const converted = await Promise.all(result.assets.map((asset) => convertAssetToBase64(asset)));
        const newUris = converted.filter((u): u is string => Boolean(u && typeof u === 'string' && u.trim().length > 3));

        setNewProductImages((prev) => {
          const combined = [...prev, ...newUris];
          return Array.from(new Set(combined.filter((u) => u && typeof u === 'string' && u.trim().length > 3)));
        });
        if (!newImageUrl && newUris[0]) setNewImageUrl(newUris[0]);
        if (editingPhotoProduct && newUris[0]) setUpdatePhotoUrl(newUris[0]);
      }
    } catch (err) {
      console.warn('Image picker error:', err);
    } finally {
      setIsBrowsingImage(false);
    }
  };

  const handleCopyUpiId = async () => {
    tap();
    await Clipboard.setStringAsync(activeShopUpiId);
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 2500);
  };

  // Metrics
  const totalRevenue = useMemo(() => {
    return (allOrders ?? [])
      .filter((o) => o.status !== 'CANCELLED')
      .reduce((sum, o) => sum + Number(o.totalAmount || 0), 0);
  }, [allOrders]);

  const paidOrdersCount = useMemo(() => {
    return (allOrders ?? []).filter((o) => o.paymentStatus === 'PAID').length;
  }, [allOrders]);

  const placedOrdersCount = useMemo(() => {
    return (allOrders ?? []).filter((o) => o.status === 'PLACED').length;
  }, [allOrders]);

  const categoriesList = useMemo(() => {
    const defaults = ['All', 'Deals', 'Seeds', 'Fertilizers', 'Crop Protection', 'Live Plants & Nursery', 'Bio & Organics'];
    if (farmerFoodsEnabled) defaults.push('Farmer Made Foods');
    if (isAdminOrSuperAdmin) defaults.push('🔴 Hidden / Off Products');
    const mappedDistinct = (products ?? [])
      .map((p) => {
        if (!p.category) return '';
        const c = p.category.trim();
        if (c.toLowerCase().startsWith('fertiliz')) return 'Fertilizers';
        if (c.toLowerCase().startsWith('seed')) return 'Seeds';
        if (c.toLowerCase().startsWith('plant') || c.toLowerCase().startsWith('live plant') || c.toLowerCase().startsWith('nursery')) return 'Live Plants & Nursery';
        if (c.toLowerCase().startsWith('crop prot') || c.toLowerCase().startsWith('insect') || c.toLowerCase().startsWith('pestic')) return 'Crop Protection';
        if (c.toLowerCase().includes('farmer made') || c.toLowerCase().startsWith('natural farmer') || c.toLowerCase().includes('jaggery') || c.toLowerCase().includes('ghee') || c.toLowerCase().includes('honey')) return 'Farmer Made Foods';
        if (c.toLowerCase().includes('coupon') || c.toLowerCase().includes('plan') || c.toLowerCase().includes('deal')) return 'Deals';
        if (c.toLowerCase().startsWith('bio') || c.toLowerCase().startsWith('organic')) return 'Bio & Organics';
        return c;
      })
      .filter(Boolean);
    return Array.from(new Set([...defaults, ...mappedDistinct]));
  }, [products, farmerFoodsEnabled, isAdminOrSuperAdmin]);

  const matchesProductTypeTab = (p: any, tab: 'AGRICULTURE' | 'GARDENING' | 'FOOD'): boolean => {
    const explicitType = String(p?.productType || '').toUpperCase().trim();
    const explicitList: string[] = Array.isArray(p?.usageTypes)
      ? p.usageTypes.map((x: any) => String(x).toUpperCase().trim())
      : Array.isArray(p?.productTypes)
        ? p.productTypes.map((x: any) => String(x).toUpperCase().trim())
        : [];
    const tokens = new Set([...(explicitType ? [explicitType] : []), ...explicitList]);

    // Explicit backend metadata takes priority; Food is strictly mutually exclusive.
    if (tokens.size > 0) {
      const isFoodExplicit = tokens.has('FOOD');
      if (isFoodExplicit) return tab === 'FOOD';
      if (tab === 'FOOD') return false;
      if (tab === 'GARDENING') return tokens.has('GARDENING') || tokens.has('GARDEN');
      return tokens.has('AGRICULTURE') || tokens.has('FARM') || tokens.has('FARMING');
    }

    const hay = `${p?.category || ''} ${p?.name || ''}`.toLowerCase();
    const isFood =
      /\b(food|foods|grocery|honey|ghee|pickle|spice|masala|flour|atta|dal|pulse|jaggery|gur|tea|dry fruit|dairy|milk|juice|snack|edible|basmati|cooking oil|mustard oil|farmer food)\b/.test(
        hay,
      );
    // Keep Food strictly isolated from Agriculture and Gardening tabs.
    if (isFood) return tab === 'FOOD';
    if (tab === 'FOOD') return false;

    const isGarden =
      /\b(garden|gardening|plant|plants|flower|flowers|pot|pots|planter|cocopeat|vermicompost|soil|potting|terrace|balcony|nursery|sapling|rose|ornamental|indoor|outdoor|succulent|herb|pruner|watering|lawn|bonsai|seedling|seed|seeds|neem|bio|organic)\b/.test(
        hay,
      );
    const isAgri =
      /\b(agri|agriculture|farm|farming|crop|seed|seeds|fertilizer|pesticide|herbicide|fungicide|insecticide|micronutrient|tractor|sprayer|machinery|machine|tool|tools|equipment|irrigation|drip|urea|dap|npk|neem|vermicompost|bio|organic|coupon|plan|deal)\b/.test(
        hay,
      );

    if (tab === 'GARDENING') return isGarden;
    // Default non-food products to Agriculture so nothing active is silently hidden.
    return isAgri || !isGarden;
  };

  const filteredProducts = useMemo(() => {
    const q = appliedSearchQuery.trim().toLowerCase();
    return (products ?? []).filter((p) => {
      // 1. Regular customers only see active products
      if (!isAdminOrSuperAdmin && !p.isActive) return false;

      // 2. If '🔴 Hidden / Off Products' or 'Hidden / Off' category is selected by Admin
      if (activeCategory === '🔴 Hidden / Off Products' || activeCategory === 'Hidden / Off') {
        const matchesSearch =
          !q ||
          p.name.toLowerCase().includes(q) ||
          (p.category && p.category.toLowerCase().includes(q));
        return !p.isActive && matchesSearch;
      }

      // 3. Standard active products filtered by the 3 Product Type tabs
      if (!p.isActive) return false;

      const matchesType = matchesProductTypeTab(p, activeProductType);
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.category && p.category.toLowerCase().includes(q));
      return matchesType && matchesSearch;
    });
  }, [products, activeCategory, activeProductType, appliedSearchQuery, isAdminOrSuperAdmin]);

  const outOfStockCount = (products ?? []).filter((p) => p.stockQty <= 0).length;
  const lowStockCount = (products ?? []).filter((p) => p.stockQty > 0 && p.stockQty <= Number(lowStockAlertThreshold)).length;
  const activeProductCount = (products ?? []).filter((p) => p.isActive).length;
  const inactiveProductCount = (products ?? []).filter((p) => !p.isActive).length;

  const cartQtyFor = (productId: string) => (items || [])?.find((i) => i.productId === productId)?.quantity ?? 0;

  const discountPercent = useMemo(() => {
    const mrp = Number(newMrpPrice);
    const selling = Number(newSellingPrice);
    if (mrp > 0 && selling > 0 && mrp > selling) {
      return Math.round(((mrp - selling) / mrp) * 100);
    }
    return 0;
  }, [newMrpPrice, newSellingPrice]);

  const handleOpenEditModal = (p: Product) => {
    setEditingProduct(p);
    setNewProductName(p.name);
    setNewCategory(p.category || 'Seeds');
    const existingUsage = Array.isArray((p as any).usageTypes) && (p as any).usageTypes.length > 0
      ? (p as any).usageTypes.map((u: string) => String(u).toUpperCase()).filter((u: string) => u === 'FARM' || u === 'GARDEN' || u === 'FOOD')
      : ['FARM'];
    setNewUsageTypes(existingUsage.includes('FOOD') ? ['FOOD'] : (existingUsage as Array<'FARM' | 'GARDEN' | 'FOOD'>));
    setNewUnit(p.unit || 'bag');
    setNewSellingPrice(String(p.price));
    setNewStockQty(String(p.stockQty));

    const desc = p.description || '';

    // 1. Brand
    const brandMatch = desc.match(/Brand:\s*([^|]+)/i);
    setNewBrand(brandMatch ? brandMatch[1].trim() : ((p as any).brand || 'FarmsKing Certified'));

    // 2. SubCategory
    const subCatMatch = desc.match(/SubCat:\s*([^|]+)/i);
    setNewSubCategory(subCatMatch ? subCatMatch[1].trim() : ((p as any).subCategory || 'General'));

    // 3. Target Crop
    const cropMatch = desc.match(/Crop:\s*([^|]+)/i);
    setNewTargetCrop(cropMatch ? cropMatch[1].trim() : ((p as any).targetCrop || 'All Crops'));

    // 4. Primary Variant
    const primMatch = desc.match(/PrimaryVariant:\s*([^|]+)/i);
    const primVar = primMatch ? primMatch[1].trim() : '';
    setPrimaryVariant(primVar);

    // 5. Pack Sizes
    const packSizesMatch = desc.match(/PackSizes:\s*([^|]+)/i);
    let extractedPackSizes: string[] = [];
    if (packSizesMatch && packSizesMatch[1]) {
      extractedPackSizes = packSizesMatch[1].split(',').map((s) => s.trim()).filter(Boolean);
    } else if ((p as any).packSizes && Array.isArray((p as any).packSizes)) {
      extractedPackSizes = (p as any).packSizes;
    }
    if (extractedPackSizes.length === 0) {
      extractedPackSizes = [p.unit || '1 Pack'];
    }
    setNewPackSizes(extractedPackSizes);

    // 6. MRP
    const mrpMatch = desc.match(/MRP:\s*₹?\s*([\d.]+)/i);
    const parsedMrp = mrpMatch ? mrpMatch[1].trim() : ((p as any).mrp ? String((p as any).mrp) : String(Math.round(Number(p.price) * 1.25)));
    setNewMrpPrice(parsedMrp);

    // 7. Selling Price
    const sellMatch = desc.match(/Selling:\s*₹?\s*([\d.]+)/i);
    setNewSellingPrice(sellMatch ? sellMatch[1].trim() : String(p.price));

    // 8. Variant Rates Map
    const varRatesMatch = desc.match(/VariantRates:\s*([^|]+)/i);
    const vMap: Record<string, { mrp: string; sellingPrice: string; stockQty: string; sku: string }> = {};
    if (varRatesMatch && varRatesMatch[1]) {
      const parts = varRatesMatch[1].split('|').map((s) => s.trim());
      parts.forEach((pt) => {
        const colonIdx = pt.indexOf(':');
        if (colonIdx > -1) {
          let packName = pt.substring(0, colonIdx).replace(/\[PRIMARY MAIN ITEM\]/gi, '').trim();
          const details = pt.substring(colonIdx + 1);
          const vSelling = details.match(/Selling\s*₹?\s*([\d.]+)/i)?.[1] || String(p.price);
          const vMrp = details.match(/MRP\s*₹?\s*([\d.]+)/i)?.[1] || parsedMrp;
          const vStock = details.match(/Stock\s*([\d.]+)/i)?.[1] || String(p.stockQty);
          const vSku = details.match(/SKU:\s*([^\s,]+)/i)?.[1] || '';
          if (packName) {
            vMap[packName] = { mrp: vMrp, sellingPrice: vSelling, stockQty: vStock, sku: vSku };
          }
        }
      });
    }
    // 11. SKU & MOQ & Status
    const skuMatch = desc.match(/SKU:\s*([^|]+)/i);
    const skuVal = skuMatch ? skuMatch[1].trim() : ((p as any).sku || '');
    setNewSkuCode(skuVal);

    extractedPackSizes.forEach((sz) => {
      if (!vMap[sz]) {
        vMap[sz] = {
          mrp: parsedMrp || String(Math.round(Number(p.price) * 1.25)),
          sellingPrice: String(p.price),
          stockQty: String(p.stockQty),
          sku: skuVal || '',
        };
      }
    });
    setVariantDetailsMap(vMap);

    // Pre-fill builder with first/primary variant
    const firstSz = primVar && extractedPackSizes.includes(primVar) ? primVar : extractedPackSizes[0];
    if (firstSz) {
      const v = vMap[firstSz] || { mrp: parsedMrp, sellingPrice: String(p.price), stockQty: String(p.stockQty), sku: '' };
      const trimmed = firstSz.trim();
      const match = trimmed.match(/^([\d.]+)\s*(.*)$/);
      let valPart = trimmed;
      let unitPart = '';
      if (match) {
        valPart = match[1];
        unitPart = match[2] || '';
      } else {
        const parts = trimmed.split(/\s+/);
        valPart = parts[0] || trimmed;
        unitPart = parts.slice(1).join(' ');
      }
      setBuilderVal(valPart);
      setBuilderUnit(unitPart || p.unit || 'Pack');
      setBuilderMrp(v.mrp || parsedMrp);
      setBuilderSelling(v.sellingPrice || String(p.price));
      setBuilderStock(v.stockQty || String(p.stockQty));
      setBuilderSku(v.sku || skuVal);
      setEditingVariantKey(firstSz);
    }

    // 9. GST
    const gstMatch = desc.match(/GST:\s*([^|]+)/i);
    if (gstMatch && gstMatch[1]) {
      const gVal = gstMatch[1].trim();
      if (gVal.toLowerCase() === 'exempt') {
        setGstEnabled(false);
      } else {
        setGstEnabled(true);
        setNewGstRate(gVal);
      }
    }

    // 10. Formula & Dosage
    const formulaMatch = desc.match(/Formula:\s*([^|]+)/i);
    setNewTechnicalFormula(formulaMatch ? formulaMatch[1].trim() : ((p as any).technicalFormula || ''));

    const dosageMatch = desc.match(/Dosage:\s*([^|]+)/i);
    setNewDosageInstructions(dosageMatch ? dosageMatch[1].trim() : ((p as any).dosageInstructions || ''));

    // 11. MOQ & Status
    const moqMatch = desc.match(/MOQ:\s*([^|]+)/i);
    setNewMoq(moqMatch ? moqMatch[1].trim() : '1');

    const statusMatch = desc.match(/Status:\s*([^|]+)/i);
    setNewStockStatus(statusMatch ? statusMatch[1].trim() : (p.stockQty > 0 ? 'IN_STOCK' : 'OUT_OF_STOCK'));

    // 12. Farmer Food Details
    const isFarmerProduct = p.category === 'Natural Farmer Foods' || p.category === 'Farmer Made Foods' || (p as any).isFarmerFood || desc.includes('[FARMER_MADE]');
    setIsFarmerMadeProduct(isFarmerProduct);

    const producerMatch = desc.match(/Producer:\s*([^|]+)/i);
    setFarmerProducerName(producerMatch ? producerMatch[1].trim() : ((p as any).farmerProducerName || 'Direct Farmer Product'));

    const batchMatch = desc.match(/Batch:\s*([^|]+)/i);
    setHarvestBatchDate(batchMatch ? batchMatch[1].trim() : ((p as any).harvestBatchDate || 'Fresh Batch'));

    const methodMatch = desc.match(/Method:\s*([^|]+)/i);
    setProcessingMethod(methodMatch ? methodMatch[1].trim() : ((p as any).processingMethod || 'Cold-Pressed / Traditional Desi Kohlu'));

    const purityMatch = desc.match(/Purity:\s*([^|]+)/i);
    setPurityGuarantee(purityMatch ? purityMatch[1].trim() : ((p as any).purityGuarantee || '100% Organic & Chemical-Free · No Preservatives'));

    const shelfMatch = desc.match(/ShelfLife:\s*([^|]+)/i);
    setShelfLifeInfo(shelfMatch ? shelfMatch[1].trim() : ((p as any).shelfLifeInfo || 'Best before 6 months in cool dry place'));

    // 13. Clean Description
    let cleanDesc = desc;
    const descIdx = cleanDesc.indexOf('\n\nDescription:\n');
    if (descIdx > -1) {
      cleanDesc = cleanDesc.substring(descIdx + '\n\nDescription:\n'.length);
    } else if (cleanDesc.includes('Description:\n')) {
      cleanDesc = cleanDesc.split('Description:\n')[1] || cleanDesc;
    }
    const galleryIdx = cleanDesc.search(/\n\nGallery:\n|\nGallery:\n|Gallery:\s*/i);
    if (galleryIdx > -1) {
      cleanDesc = cleanDesc.substring(0, galleryIdx);
    }
    setNewProductDescription(cleanDesc.trim());

    // 14. Images & Multiple Photos
    const imageList: string[] = [];
    const isRealImageString = (s?: string | null): boolean => {
      if (!s || typeof s !== 'string') return false;
      const str = s.trim();
      if (str.length < 3) return false;
      if (
        str.startsWith('Brand:') ||
        str.startsWith('SubCat:') ||
        str.startsWith('Crop:') ||
        str.startsWith('PrimaryVariant:') ||
        str.startsWith('PackSizes:') ||
        str.startsWith('MRP:') ||
        str.startsWith('Selling:') ||
        str.startsWith('VariantRates:') ||
        str.startsWith('GST:') ||
        str.startsWith('Formula:') ||
        str.startsWith('Dosage:') ||
        str.startsWith('SKU:') ||
        str.startsWith('MOQ:') ||
        str.startsWith('Status:') ||
        str.startsWith('Description:') ||
        str.startsWith('Gallery:')
      ) {
        return false;
      }
      if (str.includes(' ') && !str.startsWith('data:') && !str.startsWith('file:') && !str.startsWith('http')) {
        return false;
      }
      return true;
    };

    const checkValidImg = (urlStr?: string | null) => {
      if (!urlStr || typeof urlStr !== 'string') return;
      const parts = parseImageUrls(urlStr);
      for (const pStr of parts) {
        if (isRealImageString(pStr) && !imageList.includes(pStr)) {
          imageList.push(pStr);
        }
      }
    };

    checkValidImg(p.imageUrl);

    const candidateImgs = [(p as any).images, (p as any).productImages, (p as any).galleryImages, (p as any).photos];
    candidateImgs.forEach((raw) => {
      if (Array.isArray(raw)) {
        raw.forEach((img) => {
          if (typeof img === 'string') checkValidImg(img);
        });
      } else if (typeof raw === 'string') {
        checkValidImg(raw);
      }
    });

    const descGalleryIdx = desc.search(/Gallery:\s*/i);
    if (descGalleryIdx > -1) {
      const gContent = desc.substring(descGalleryIdx).replace(/^Gallery:\s*/i, '');
      checkValidImg(gContent);
    }

    setNewProductImages(imageList);
    setNewImageUrl(imageList[0] || p.imageUrl || '');

    setProductError(null);
    setIsAddProductModalOpen(true);
  };

  const handleOpenAddModal = (defaultCategory?: string, defaultTitle?: string, defaultPrice?: string) => {
    setEditingProduct(null);
    setNewProductName(defaultTitle || '');
    setNewBrand('FarmsKing Certified');
    setNewCategory(defaultCategory || 'Seeds');
    setNewSubCategory('Grain Seeds');
    setNewUnit('bag');
    setNewPackSize('50 Kg Bag');
    setNewPackSizes([]);
    setNewCustomPackSizeInput('');
    setVariantDetailsMap({});
    setPrimaryVariant('');
    setNewMrpPrice('');
    setNewSellingPrice(defaultPrice || '');

    setBuilderVal('');
    setBuilderUnit('');
    setBuilderMrp('');
    setBuilderSelling('');
    setBuilderStock('');
    setBuilderSku('');
    setEditingVariantKey(null);

    setNewGstRate('5% GST');
    setNewStockQty('50');
    setNewMoq('1');
    setNewStockStatus('IN_STOCK');
    setNewSkuCode('');
    setNewTechnicalFormula('');
    setNewDosageInstructions('');
    setNewProductDescription('');
    setNewTargetCrop('All Crops');
    setNewImageUrl('');
    setNewProductImages([]);
    setProductError(null);

    setIsFarmerMadeProduct(false);
    setFarmerProducerName('');
    setHarvestBatchDate('');
    setProcessingMethod('Cold-Pressed / Traditional Desi Kohlu');
    setPurityGuarantee('100% Organic & Chemical-Free · No Preservatives');
    setShelfLifeInfo('Best before 6 months in cool dry place');

    setIsAddProductModalOpen(true);
  };

  const handleAddProduct = async () => {
    if (!newProductName.trim()) {
      setProductError('Please enter product title.');
      return;
    }
    if (newPackSizes.length === 0) {
      setProductError('Please select at least 1 Available Pack Size / Model variant.');
      return;
    }

    // Validate that every selected pack size has mandatory MRP, Selling Price and Stock filled
    for (const sz of newPackSizes) {
      const v = variantDetailsMap[sz] || {
        mrp: newMrpPrice,
        sellingPrice: newSellingPrice,
        stockQty: newStockQty,
      };
      if (!v.sellingPrice || Number(v.sellingPrice) <= 0) {
        setProductError(`⚠️ Variant "${sz}" da Selling Offer Price (₹) fill krna jruri hai.`);
        return;
      }
      if (!v.mrp || Number(v.mrp) <= 0) {
        setProductError(`⚠️ Variant "${sz}" da MRP Maximum Price (₹) fill krna jruri hai.`);
        return;
      }
      if (v.stockQty === undefined || v.stockQty === '' || Number(v.stockQty) < 0) {
        setProductError(`⚠️ Variant "${sz}" da Stock Quantity fill krna jruri hai.`);
        return;
      }
    }

    try {
      tap();
      const selectedPrimary = primaryVariant && newPackSizes.includes(primaryVariant) ? primaryVariant : newPackSizes[0];

      const variantRatesFormatted = newPackSizes.map((sz) => {
        const v = variantDetailsMap[sz] || { mrp: newMrpPrice, sellingPrice: newSellingPrice, stockQty: newStockQty, sku: '' };
        const isPrimTag = sz === selectedPrimary ? ' [PRIMARY MAIN ITEM]' : '';
        const skuTag = v.sku ? `, SKU: ${v.sku}` : '';
        return `${sz}${isPrimTag}: Selling ₹${v.sellingPrice}, MRP ₹${v.mrp}, Stock ${v.stockQty}${skuTag}`;
      }).join(' | ');

      const baseVariant = variantDetailsMap[selectedPrimary] || { mrp: newMrpPrice, sellingPrice: newSellingPrice, stockQty: newStockQty, sku: newSkuCode };
      const effectiveSellingPrice = Number(baseVariant.sellingPrice || newSellingPrice) || 0;
      const effectiveMrpPrice = Number(baseVariant.mrp || newMrpPrice) || Math.round(effectiveSellingPrice * 1.25);
      const effectiveStockQty = Number(baseVariant.stockQty || newStockQty) || 0;
      const computedStockStatus = effectiveStockQty >= 5 ? 'IN_STOCK' : (effectiveStockQty > 0 ? 'LOW_STOCK' : 'OUT_OF_STOCK');

      const packSizesFormatted = newPackSizes.length > 0 ? newPackSizes.join(', ') : (newPackSize || '50 Kg Bag');
      const validPhotos: string[] = [];
      const isRealImageString = (s?: string | null): boolean => {
        if (!s || typeof s !== 'string') return false;
        const str = s.trim();
        if (str.length < 3) return false;
        if (
          str.startsWith('Brand:') ||
          str.startsWith('SubCat:') ||
          str.startsWith('Crop:') ||
          str.startsWith('PrimaryVariant:') ||
          str.startsWith('PackSizes:') ||
          str.startsWith('MRP:') ||
          str.startsWith('Selling:') ||
          str.startsWith('VariantRates:') ||
          str.startsWith('GST:') ||
          str.startsWith('Formula:') ||
          str.startsWith('Dosage:') ||
          str.startsWith('SKU:') ||
          str.startsWith('MOQ:') ||
          str.startsWith('Status:') ||
          str.startsWith('Description:') ||
          str.startsWith('Gallery:')
        ) {
          return false;
        }
        if (str.includes(' ') && !str.startsWith('data:') && !str.startsWith('file:') && !str.startsWith('http')) {
          return false;
        }
        return true;
      };

      const checkAndPushPhoto = (pStr?: string) => {
        if (!pStr || typeof pStr !== 'string') return;
        const s = pStr.trim();
        if (isRealImageString(s) && !validPhotos.includes(s)) {
          validPhotos.push(s);
        }
      };

      if (newProductImages && newProductImages.length > 0) {
        newProductImages.forEach(checkAndPushPhoto);
      } else {
        if (newImageUrl && newImageUrl.trim()) checkAndPushPhoto(newImageUrl.trim());
        if (editingProduct && editingProduct.imageUrl && editingProduct.imageUrl.trim()) {
          checkAndPushPhoto(editingProduct.imageUrl.trim());
        }
      }

      const imagesCombined = validPhotos.join(' || ');
      const primaryPhoto = validPhotos[0] || (editingProduct ? editingProduct.imageUrl : undefined);

      const skuFormatted = (baseVariant.sku && baseVariant.sku.trim()) ? baseVariant.sku.trim() : (newSkuCode.trim() || `FK-SKU-${Date.now().toString().slice(-6)}`);
      const isFarmerMade = isFarmerMadeProduct || newCategory === 'Natural Farmer Foods';
      const farmerBadgeTag = isFarmerMade ? ` | [FARMER_MADE] | Producer: ${farmerProducerName.trim() || 'Direct Farmer Natural Food Product'} | Batch: ${harvestBatchDate.trim() || 'Fresh Batch'} | Method: ${processingMethod.trim() || 'Cold-Pressed / Traditional Desi Kohlu'} | Purity: ${purityGuarantee.trim() || '100% Organic & Chemical-Free · No Preservatives'} | ShelfLife: ${shelfLifeInfo.trim() || 'Best before 6 months in cool dry place'}` : ``;
      const descCombined = `Brand: ${newBrand} | SubCat: ${newSubCategory}${farmerBadgeTag} | Crop: ${newTargetCrop} | PrimaryVariant: ${selectedPrimary} | PackSizes: ${packSizesFormatted} | Size: ${selectedPrimary} | MRP: ₹${effectiveMrpPrice} | Selling: ₹${effectiveSellingPrice} | VariantRates: ${variantRatesFormatted} | GST: ${gstEnabled ? newGstRate : 'Exempt'} | Formula: ${newTechnicalFormula || 'Standard'} | Dosage: ${newDosageInstructions || 'As per advice'} | SKU: ${skuFormatted} | MOQ: ${newMoq} | Status: ${computedStockStatus}\n\nDescription:\n${newProductDescription.trim() || (isFarmerMade ? '100% Natural, chemical-free food product produced directly by local farmers.' : 'Factory genuine certified agriculture product.')}${imagesCombined ? `\n\nGallery:\n${imagesCombined}` : ''}`;

      if (editingProduct) {
        if (primaryPhoto) editingProduct.imageUrl = primaryPhoto;
        editingProduct.description = descCombined;

        await updateProduct.mutateAsync({
          id: editingProduct.id,
          payload: {
            name: newProductName.trim(),
            category: newCategory,
            usageTypes: newUsageTypes,
            unit: newUnit,
            price: Math.max(effectiveSellingPrice, 0),
            stockQty: Math.max(Math.round(effectiveStockQty), 0),
            imageUrl: primaryPhoto || undefined,
            description: descCombined,
          },
        });
      } else {
        await createProduct.mutateAsync({
          name: `${newProductName.trim()} (${packSizesFormatted})`,
          category: newCategory,
          usageTypes: newUsageTypes,
          unit: newUnit,
          price: Math.max(effectiveSellingPrice, 0),
          stockQty: Math.max(Math.round(effectiveStockQty), 0),
          imageUrl: primaryPhoto || undefined,
          description: descCombined,
        });
      }

      setEditingProduct(null);
      setIsFarmerMadeProduct(false);
      setNewProductName('');
      setNewBrand('FarmsKing Certified');
      setNewCategory('Seeds');
      setNewUsageTypes(['FARM']);
      setNewSubCategory('Grain Seeds');
      setIsFarmerMadeProduct(false);
      setFarmerProducerName('');
      setHarvestBatchDate('');
      setProcessingMethod('Cold-Pressed / Traditional Desi Kohlu');
      setPurityGuarantee('100% Organic & Chemical-Free · No Preservatives');
      setShelfLifeInfo('Best before 6 months in cool dry place');
      setNewUnit('bag');
      setNewPackSize('50 Kg Bag');
      setVariantDetailsMap({});
      setNewMrpPrice('');
      setNewSellingPrice('');
      setNewGstRate('5% GST');
      setNewStockQty('50');
      setNewMoq('1');
      setNewStockStatus('IN_STOCK');
      setNewSkuCode('');
      setNewTechnicalFormula('');
      setNewDosageInstructions('');
      setNewProductDescription('');
      setNewTargetCrop('All Crops');
      setNewImageUrl('');
      setNewProductImages([]);
      setProductError(null);
      setIsAddProductModalOpen(false);
      refetchProducts();
    } catch (err: any) {
      const serverMsg = Array.isArray(err?.response?.data?.message)
        ? err.response.data.message.join(', ')
        : err?.response?.data?.message || err?.message || 'Could not save product SKU.';
      setProductError(serverMsg);
    }
  };

  const handlePlaceOrderDirect = async () => {
    if (items.length === 0) return;
    if (!deliveryAddress.trim()) {
      setCheckoutError('Please enter delivery address.');
      return;
    }
    if (paymentMethod === 'DIRECT_QR' && finalPayableAmount > 0 && !utrTransactionId.trim()) {
      setCheckoutError('Please enter 12-digit UTR / Payment Reference ID.');
      return;
    }
    setCheckoutError(null);
    try {
      tap();
      let addressParts = [deliveryAddress.trim()];
      if (paymentMethod === 'DIRECT_QR' && utrTransactionId.trim()) {
        addressParts.push(`[UPI UTR: ${utrTransactionId.trim()}]`);
      }
      const finalAddressNote = addressParts.join(' | ');

      const order = await createOrder.mutateAsync({
        items: items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
        deliveryAddress: finalAddressNote,
        couponCode: appliedDiscount?.code || couponCode.trim() || undefined,
        paymentMode: paymentMethod === 'COD' ? 'COD' : 'ONLINE',
        useWalletBalance,
      } as any);

      if (paymentMethod === 'ONLINE') {
        try {
          const res = await initiateCashfree.mutateAsync({ id: order.id });
          const checkoutUrl = resolveGatewayCheckoutUrl(res);
          if (checkoutUrl) {
            await openPaymentGateway(checkoutUrl);
            if (Platform.OS === 'web') return;
          }
        } catch (e: any) {
          console.warn('Cashfree initiation failed:', e);
          setCheckoutError('Payment initiation failed. Your order is placed, but you can try paying from the Orders screen later.');
        }
      }

      const placedOrderNum = order?.orderNumber || 'PLACED';
      clearCart();
      setIsQrPaymentModalOpen(false);
      const utrSubmitted = utrTransactionId.trim();
      setUtrTransactionId('');
      setCouponCode('');
      setAppliedDiscount(null);
      setCheckoutStep(2);

      const msg = `Order #${placedOrderNum} confirmed successfully! ${paymentMethod === 'DIRECT_QR' ? 'UTR transaction reference saved.' : ''}`;
      showToastSuccess(msg, 'Order Confirmed');

      // Redirect to Products tab after order completion
      setActiveCategory('All');
      setAppliedSearchQuery('');
      setIsStoreNavCategoryDropdownOpen(false);
      setActiveSubTab('CATALOG');

    } catch (err: any) {
      console.error('Order placement failed:', err);
      const serverMsg = err?.response?.data?.message || err?.message || 'Could not place order. Please try again.';
      setCheckoutError(Array.isArray(serverMsg) ? serverMsg.join(', ') : serverMsg);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      {isPublicRoute ? (
        <>
          <PublicHeader
            onCartPress={() => {
              tap();
              if (isStoreComingSoon) {
                triggerComingSoonAlert();
                return;
              }
              setActiveSubTab('CHECKOUT');
            }}
            cartItemCount={isStoreComingSoon ? 0 : itemCount}
          />
          <View style={{ height: storeWindowWidth <= 640 ? 68 : 84 }} />
        </>
      ) : null}

      {/* Top E-Commerce Mode Switcher for Admins */}
      {isAdminOrSuperAdmin && (
        <View style={styles.adminTopBar}>
          <View style={styles.brandBadge}>
            <Ionicons name="bag-check" size={14} color="#f59e0b" />
            <Text style={styles.brandBadgeText}>AGRISTORE E-COMMERCE MANAGEMENT HUB</Text>
          </View>

          <View style={styles.modeSwitchGroup}>
            <TouchableOpacity
              style={[styles.modeBtn, viewMode === 'MANAGEMENT' && styles.modeBtnActive]}
              onPress={() => {
                tap();
                setViewMode('MANAGEMENT');
              }}
            >
              <Ionicons name="settings" size={12} color={viewMode === 'MANAGEMENT' ? '#ffffff' : '#94a3b8'} />
              <Text style={[styles.modeBtnText, viewMode === 'MANAGEMENT' && styles.modeBtnTextActive]}>
                AgriStore Console
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.modeBtn, viewMode === 'STORE' && styles.modeBtnActiveStore]}
              onPress={() => {
                tap();
                setViewMode('STORE');
              }}
            >
              <Ionicons name="eye" size={12} color={viewMode === 'STORE' ? '#ffffff' : '#94a3b8'} />
              <Text style={[styles.modeBtnText, viewMode === 'STORE' && styles.modeBtnTextActive]}>
                Customer Store View
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {viewMode === 'MANAGEMENT' ? (
        /* 🏬 FULL-FEATURED E-COMMERCE MANAGEMENT SYSTEM */
        <View style={{ flex: 1 }}>
          <LinearGradient colors={['#1e293b', '#0f172a']} style={styles.sellerHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sellerHeaderTitle}>AgriStore Console 🌾</Text>
              <Text style={styles.sellerHeaderSubtitle}>Product SKU Inventory, Orders Fulfillment & Payments</Text>
            </View>

            <TouchableOpacity
              style={styles.sellerAddBtn}
              activeOpacity={0.85}
              onPress={() => {
                tap();
                handleOpenAddModal();
              }}
            >
              <Ionicons name="add-circle" size={16} color="#ffffff" />
              <Text style={styles.sellerAddBtnText}>+ Add SKU Product</Text>
            </TouchableOpacity>
          </LinearGradient>

          <View style={styles.ecomNavBar}>
            {(
              [
                { key: 'OVERVIEW', label: '📊 Dashboard' },
                { key: 'INVENTORY', label: '📦 Stock & Catalog' },
                { key: 'ORDERS', label: `🚚 Sales (${allOrders?.length ?? 0})` },
                { key: 'PAYMENTS', label: '💳 Payments' },
                { key: 'DEALS', label: '🏷️ Deals' },
                { key: 'SETTINGS', label: '⚙️ Settings' },
              ] as const
            ).map((tab) => (
              <TouchableOpacity
                key={tab.key}
                style={[styles.ecomNavItem, adminTab === tab.key && styles.ecomNavItemActive]}
                onPress={() => {
                  tap();
                  setAdminTab(tab.key);
                }}
              >
                <Text style={[styles.ecomNavText, adminTab === tab.key && styles.ecomNavTextActive]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: SPACING.md, gap: 12 }} showsVerticalScrollIndicator={false}>
            {adminTab === 'OVERVIEW' ? (
              <View style={{ gap: 12 }}>
                <View style={styles.analyticsGrid}>
                  <LinearGradient colors={['#065f46', '#047857']} style={styles.analyticsCard}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Text style={styles.analyticsTitle}>TOTAL GROSS SALES (GMV)</Text>
                      <Ionicons name="cash" size={18} color="#a7f3d0" />
                    </View>
                    <Text style={styles.analyticsValue}>₹{(totalRevenue ?? 0).toLocaleString('en-IN')}</Text>
                    <Text style={styles.analyticsSub}>Paid & Dispatched Customer Orders</Text>
                  </LinearGradient>

                  <LinearGradient colors={['#1e40af', '#1d4ed8']} style={styles.analyticsCard}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Text style={styles.analyticsTitle}>TOTAL SALES ORDERS</Text>
                      <Ionicons name="receipt" size={18} color="#bfdbfe" />
                    </View>
                    <Text style={styles.analyticsValue}>{allOrders?.length ?? 0}</Text>
                    <Text style={styles.analyticsSub}>
                      {placedOrdersCount > 0 ? `⚠️ ${placedOrdersCount} order(s) pending dispatch` : 'Fulfillment complete'}
                    </Text>
                  </LinearGradient>
                </View>

                <View style={styles.kpiRow}>
                  <View style={styles.kpiBox}>
                    <Ionicons name="cube" size={16} color="#0284c7" />
                    <Text style={styles.kpiVal}>{activeProductCount}</Text>
                    <Text style={styles.kpiLbl}>Active SKUs</Text>
                  </View>

                  <View style={styles.kpiBox}>
                    <Ionicons name="warning" size={16} color="#d97706" />
                    <Text style={[styles.kpiVal, { color: lowStockCount > 0 ? '#d97706' : '#16a34a' }]}>
                      {lowStockCount}
                    </Text>
                    <Text style={styles.kpiLbl}>Low Stock</Text>
                  </View>

                  <View style={styles.kpiBox}>
                    <Ionicons name="close-circle" size={16} color="#dc2626" />
                    <Text style={[styles.kpiVal, { color: outOfStockCount > 0 ? '#dc2626' : '#16a34a' }]}>
                      {outOfStockCount}
                    </Text>
                    <Text style={styles.kpiLbl}>Out of Stock</Text>
                  </View>
                </View>
              </View>
            ) : adminTab === 'INVENTORY' ? (
              <View style={{ gap: 10 }}>
                <View style={styles.tableHeaderRow}>
                  <Text style={styles.tableHeaderTitle}>📦 SKU Inventory & Multi-Crop Catalog</Text>
                  <Text style={styles.tableHeaderCount}>({(products ?? []).length} total items)</Text>
                </View>

                {/* Status Sub-Tabs: 🟢 Active SKUs vs 🔴 Inactive / Hidden SKUs */}
                <View style={{ flexDirection: 'row', gap: 8, marginVertical: 2 }}>
                  <TouchableOpacity
                    style={{
                      flex: 1,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      paddingVertical: 10,
                      borderRadius: RADIUS.md,
                      backgroundColor: inventoryStatusTab === 'ACTIVE' ? '#15803d' : '#ffffff',
                      borderWidth: 1.5,
                      borderColor: inventoryStatusTab === 'ACTIVE' ? '#166534' : '#cbd5e1',
                    }}
                    onPress={() => {
                      tap();
                      setInventoryStatusTab('ACTIVE');
                    }}
                  >
                    <Ionicons name="checkmark-circle" size={16} color={inventoryStatusTab === 'ACTIVE' ? '#ffffff' : '#16a34a'} />
                    <Text style={{ fontSize: 12.5, fontFamily: FONT.extraBold, color: inventoryStatusTab === 'ACTIVE' ? '#ffffff' : '#334155' }}>
                      🟢 Active SKUs ({activeProductCount})
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={{
                      flex: 1,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      paddingVertical: 10,
                      borderRadius: RADIUS.md,
                      backgroundColor: inventoryStatusTab === 'INACTIVE' ? '#dc2626' : '#ffffff',
                      borderWidth: 1.5,
                      borderColor: inventoryStatusTab === 'INACTIVE' ? '#b91c1c' : '#cbd5e1',
                    }}
                    onPress={() => {
                      tap();
                      setInventoryStatusTab('INACTIVE');
                    }}
                  >
                    <Ionicons name="eye-off" size={16} color={inventoryStatusTab === 'INACTIVE' ? '#ffffff' : '#dc2626'} />
                    <Text style={{ fontSize: 12.5, fontFamily: FONT.extraBold, color: inventoryStatusTab === 'INACTIVE' ? '#ffffff' : '#334155' }}>
                      🔴 Inactive / Hidden ({inactiveProductCount})
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Crop Filter Bar */}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 2 }}>
                  {['All', 'Seeds', 'Fertilizers', 'Crop Protection', 'Live Plants & Nursery', 'Bio & Organics'].map((cropCat) => {
                    const isActive = activeCropFilter === cropCat;
                    return (
                      <TouchableOpacity
                        key={cropCat}
                        style={[
                          styles.filterChip,
                          isActive && {
                            backgroundColor: '#0284c7',
                            borderColor: '#0369a1',
                          },
                        ]}
                        onPress={() => setActiveCropFilter(cropCat)}
                      >
                        <Text style={[styles.filterChipText, isActive && { color: '#ffffff' }]}>{cropCat}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                {(() => {
                  const listToRender = (products ?? []).filter((p) => {
                    // 1. Status Tab Filter: Active vs Inactive list
                    if (inventoryStatusTab === 'ACTIVE' && !p.isActive) return false;
                    if (inventoryStatusTab === 'INACTIVE' && p.isActive) return false;

                    // 2. Search Query Filter
                    if (searchQuery.trim()) {
                      const q = searchQuery.toLowerCase();
                      const matchName = p.name.toLowerCase().includes(q);
                      const matchCat = p.category && p.category.toLowerCase().includes(q);
                      if (!matchName && !matchCat) return false;
                    }

                    // 3. Crop Category Filter
                    if (activeCropFilter === 'All' || activeCropFilter === 'Hidden / Off') return true;
                    return p.category && (p.category.toLowerCase().includes(activeCropFilter.toLowerCase()) || activeCropFilter.toLowerCase().includes(p.category.toLowerCase()));
                  });

                  if (listToRender.length === 0) {
                    return (
                      <View style={[styles.emptyCenter, { paddingVertical: 36, backgroundColor: '#ffffff', borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0' }]}>
                        <Ionicons name={inventoryStatusTab === 'INACTIVE' ? "eye-off-outline" : "cube-outline"} size={40} color="#cbd5e1" />
                        <Text style={[styles.emptyText, { fontFamily: FONT.bold, color: '#64748b', marginTop: 4 }]}>
                          {inventoryStatusTab === 'INACTIVE'
                            ? 'No inactive / hidden products in this list.'
                            : 'No active products found.'}
                        </Text>
                        <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#94a3b8' }}>
                          {inventoryStatusTab === 'INACTIVE'
                            ? 'Items turned OFF using the switch toggle will appear here.'
                            : 'Items turned ON using the switch toggle will appear here.'}
                        </Text>
                      </View>
                    );
                  }

                  return listToRender.map((p) => {
                    const isLow = p.stockQty > 0 && p.stockQty < 5;
                    const isOut = p.stockQty <= 0;
                    return (
                      <View key={p.id} style={[styles.mgmtProductCard, premiumShadow('#0f172a', 'sm'), !p.isActive && { backgroundColor: '#fff1f2', borderColor: '#fca5a5' }]}>
                        {(() => {
                          const displayImg = getProductDisplayImage(p);
                          return displayImg ? (
                            <Image source={{ uri: displayImg }} style={[styles.mgmtProductImg, !p.isActive && { opacity: 0.6 }]} resizeMode="cover" />
                          ) : (
                            <View style={[styles.mgmtProductImgPlaceholder, !p.isActive && { backgroundColor: '#fee2e2' }]}>
                              <BrandLogo size={26} style={{ opacity: !p.isActive ? 0.6 : 1 }} />
                            </View>
                          );
                        })()}

                        <View style={{ flex: 1, gap: 2 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                            {!p.isActive && (
                              <View style={{ backgroundColor: '#dc2626', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4 }}>
                                <Text style={{ fontSize: 8.5, fontFamily: FONT.extraBold, color: '#ffffff' }}>HIDDEN</Text>
                              </View>
                            )}
                            <Text style={[styles.mgmtProductName, !p.isActive && { color: '#991b1b' }]} numberOfLines={1}>{p.name}</Text>
                          </View>
                          <Text style={styles.mgmtProductMeta}>
                            💰 ₹{p.price} / {p.unit} · {p.category || 'General'}
                          </Text>

                          {/* In-Line Quick Stock Adjuster */}
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                            <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#334155' }}>Stock:</Text>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#f1f5f9', borderRadius: RADIUS.pill, paddingHorizontal: 6, paddingVertical: 2 }}>
                              <TouchableOpacity
                                style={styles.qtyBtn}
                                onPress={() => {
                                  tap();
                                  updateProduct.mutate({ id: p.id, payload: { stockQty: Math.max(p.stockQty - 1, 0) } });
                                }}
                              >
                                <Ionicons name="remove" size={12} color="#334155" />
                              </TouchableOpacity>

                              <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: isOut ? '#dc2626' : isLow ? '#b45309' : '#16a34a', minWidth: 20, textAlign: 'center' }}>
                                {p.stockQty}
                              </Text>

                              <TouchableOpacity
                                style={styles.qtyBtn}
                                onPress={() => {
                                  tap();
                                  updateProduct.mutate({ id: p.id, payload: { stockQty: p.stockQty + 1 } });
                                }}
                              >
                                <Ionicons name="add" size={12} color="#334155" />
                              </TouchableOpacity>
                            </View>
                          </View>
                        </View>

                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <TouchableOpacity
                            style={[styles.updatePhotoBtn, { backgroundColor: '#fef3c7' }]}
                            onPress={() => {
                              tap();
                              handleOpenEditModal(p);
                            }}
                          >
                            <Ionicons name="create-outline" size={13} color="#b45309" />
                            <Text style={[styles.updatePhotoBtnText, { color: '#b45309' }]}>Edit</Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={styles.updatePhotoBtn}
                            onPress={() => {
                              tap();
                              setEditingPhotoProduct(p);
                              setUpdatePhotoUrl(p.imageUrl || '');
                            }}
                          >
                            <Ionicons name="camera" size={12} color="#0284c7" />
                            <Text style={styles.updatePhotoBtnText}>Photo</Text>
                          </TouchableOpacity>

                          <View style={{ alignItems: 'center', gap: 1 }}>
                            <Text style={{ fontSize: 8.5, fontFamily: FONT.extraBold, color: p.isActive ? '#16a34a' : '#dc2626' }}>
                              {p.isActive ? 'ON' : 'OFF'}
                            </Text>
                            <Switch
                              value={p.isActive}
                              trackColor={{ false: '#fca5a5', true: '#86efac' }}
                              thumbColor={p.isActive ? '#16a34a' : '#dc2626'}
                              onValueChange={(val) => {
                                tap();
                                updateProduct.mutate({ id: p.id, payload: { isActive: val } });
                              }}
                            />
                          </View>

                          <TouchableOpacity onPress={() => { tap(); removeProduct.mutate(p.id); }}>
                            <Ionicons name="trash-outline" size={16} color="#dc2626" />
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  });
                })()}
              </View>
            ) : adminTab === 'ORDERS' ? (
              <View style={{ gap: 12 }}>
                {/* Status Filter Chips */}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 4 }}>
                  {(['ALL', 'PLACED', 'CONFIRMED', 'PACKING', 'PACKED', 'DISPATCHED', 'DELIVERED', 'CANCELLED'] as const).map((st) => {
                    const isActive = orderFilter === st;
                    const count = st === 'ALL' ? (allOrders?.length ?? 0) : (allOrders ?? []).filter((o) => o.status === st).length;
                    return (
                      <TouchableOpacity
                        key={st}
                        style={[
                          styles.filterChip,
                          isActive && { backgroundColor: '#0284c7', borderColor: '#0369a1' },
                        ]}
                        onPress={() => setOrderFilter(st)}
                      >
                        <Text style={[styles.filterChipText, isActive && { color: '#ffffff' }]}>
                          {st} ({count})
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                {isLoadingOrders ? (
                  <ActivityIndicator color="#0284c7" style={{ marginTop: 20 }} />
                ) : !allOrders || allOrders.length === 0 ? (
                  <View style={styles.emptyCenter}>
                    <Ionicons name="cube-outline" size={44} color="#cbd5e1" />
                    <Text style={styles.emptyText}>No customer sales orders found.</Text>
                  </View>
                ) : (
                  allOrders.map((order) => {
                    const statusMeta = ORDER_STATUS_META[order.status] || { label: order.status, bg: '#f1f5f9', color: '#334155' };
                    return (
                      <View key={order.id} style={[styles.cartItemRow, premiumShadow('#0f172a', 'sm'), { backgroundColor: '#ffffff', borderRadius: RADIUS.lg, padding: 14, borderWidth: 1, borderColor: '#e2e8f0', flexDirection: 'column', gap: 10 }]}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: '100%', borderBottomWidth: 1, borderBottomColor: '#f1f5f9', paddingBottom: 8 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <View style={{ width: 36, height: 36, borderRadius: RADIUS.md, backgroundColor: '#e0f2fe', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#bae6fd' }}>
                              <Ionicons name="receipt" size={18} color="#0284c7" />
                            </View>
                            <View>
                              <Text style={{ fontSize: 14, fontFamily: FONT.bold, color: '#0f172a' }}>{order.orderNumber}</Text>
                              <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#64748b' }}>
                                {new Date((order as any).createdAt || (order as any).date || Date.now()).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                              </Text>
                            </View>
                          </View>
                          <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.pill, backgroundColor: statusMeta.bg }}>
                            <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: statusMeta.color }}>{statusMeta.label}</Text>
                          </View>
                        </View>

                        {/* Customer Details & Structured Delivery Address Card */}
                        {renderDeliveryAddressCard(order)}
                        <Text style={{ fontSize: 11.5, fontFamily: FONT.semiBold, color: '#334155', marginTop: 2 }}>
                          🛍️ Items: {order.items.map((i) => `${i.productName} (x${i.quantity})`).join(', ')}
                        </Text>

                        {/* Payment Info & Status Actions */}
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: '100%', borderTopWidth: 1, borderTopColor: '#f1f5f9', paddingTop: 8, flexWrap: 'wrap', gap: 6 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#0f172a' }}>₹{Number(order.totalAmount).toLocaleString('en-IN')}</Text>
                            <View style={{ backgroundColor: order.paymentStatus === 'PAID' ? '#d1fae5' : '#fef3c7', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 }}>
                              <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: order.paymentStatus === 'PAID' ? '#047857' : '#b45309' }}>
                                {order.paymentStatus || 'PENDING'} · {order.paymentMode || 'COD'}
                              </Text>
                            </View>
                          </View>

                          {/* Status Action Buttons */}
                          <View style={{ flexDirection: 'row', gap: 6 }}>
                            <TouchableOpacity
                              style={{ backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: '#cbd5e1', paddingHorizontal: 8, paddingVertical: 6, borderRadius: RADIUS.md, flexDirection: 'row', alignItems: 'center', gap: 4 }}
                              onPress={() => { tap(); setInvoiceOrder(order); }}
                            >
                              <Ionicons name="document-text-outline" size={13} color="#334155" />
                              <Text style={{ color: '#334155', fontSize: 11, fontFamily: FONT.bold }}>Invoice</Text>
                            </TouchableOpacity>

                            {order.status === 'PLACED' && (
                              <>
                                <TouchableOpacity
                                  style={{ backgroundColor: '#16a34a', paddingHorizontal: 10, paddingVertical: 6, borderRadius: RADIUS.md }}
                                  disabled={confirmOrder.isPending}
                                  onPress={() => { tap(); confirmOrder.mutate(order.id); }}
                                >
                                  <Text style={{ color: '#ffffff', fontSize: 11, fontFamily: FONT.bold }}>✅ Confirm</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                  style={{ backgroundColor: '#fee2e2', paddingHorizontal: 10, paddingVertical: 6, borderRadius: RADIUS.md }}
                                  disabled={cancelOrder.isPending}
                                  onPress={() => { tap(); cancelOrder.mutate(order.id); }}
                                >
                                  <Text style={{ color: '#dc2626', fontSize: 11, fontFamily: FONT.bold }}>Cancel</Text>
                                </TouchableOpacity>
                              </>
                            )}

                            {(order.status === 'CONFIRMED' || order.status === 'PACKING') && (
                              <TouchableOpacity
                                style={{ backgroundColor: '#0284c7', paddingHorizontal: 10, paddingVertical: 6, borderRadius: RADIUS.md }}
                                onPress={() => {
                                  tap();
                                  setDispatchingOrder(order);
                                }}
                              >
                                <Text style={{ color: '#ffffff', fontSize: 11, fontFamily: FONT.bold }}>🚚 Dispatch</Text>
                              </TouchableOpacity>
                            )}

                            {order.status === 'DISPATCHED' && (
                              <TouchableOpacity
                                style={{ backgroundColor: '#059669', paddingHorizontal: 10, paddingVertical: 6, borderRadius: RADIUS.md }}
                                disabled={markOrderDelivered.isPending}
                                onPress={() => { tap(); markOrderDelivered.mutate(order.id); }}
                              >
                                <Text style={{ color: '#ffffff', fontSize: 11, fontFamily: FONT.bold }}>🎉 Mark Delivered</Text>
                              </TouchableOpacity>
                            )}
                          </View>
                        </View>
                      </View>
                    );
                  })
                )}
              </View>
            ) : adminTab === 'PAYMENTS' ? (
              <View style={{ gap: 12 }}>
                <View style={styles.analyticsGrid}>
                  <LinearGradient colors={['#0f766e', '#0d9488']} style={styles.analyticsCard}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Text style={styles.analyticsTitle}>PAID REVENUE</Text>
                      <Ionicons name="checkmark-circle" size={18} color="#99f6e4" />
                    </View>
                    <Text style={styles.analyticsValue}>₹{(totalRevenue ?? 0).toLocaleString('en-IN')}</Text>
                    <Text style={styles.analyticsSub}>{paidOrdersCount} Paid Orders</Text>
                  </LinearGradient>

                  <LinearGradient colors={['#4338ca', '#3730a3']} style={styles.analyticsCard}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Text style={styles.analyticsTitle}>SHOP UPI ID</Text>
                      <Ionicons name="qr-code" size={18} color="#c7d2fe" />
                    </View>
                    <Text style={[styles.analyticsValue, { fontSize: 13 }]} numberOfLines={1}>{activeShopUpiId}</Text>
                    <Text style={styles.analyticsSub}>Official Store UPI Address</Text>
                  </LinearGradient>
                </View>

                {/* QR Code Verification Preview Card */}
                <View style={[styles.settingsCard, { alignItems: 'center', gap: 8 }]}>
                  <Text style={styles.settingsCardTitle}>📱 Active Direct QR Code Merchant Link</Text>
                  <View style={styles.qrBox}>
                    <QRCode value={`upi://pay?pa=${activeShopUpiId}&pn=FarmsKing%20Store&cu=INR`} size={140} />
                  </View>
                  <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#0f172a' }}>{activeShopUpiId}</Text>
                  <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#64748b', textAlign: 'center' }}>
                    Customers can scan this QR code or enter this UPI ID for instant direct payments.
                  </Text>
                </View>
              </View>
            ) : adminTab === 'DEALS' ? (
              <View style={{ gap: 12 }}>
                <LinearGradient colors={['#7c3aed', '#6d28d9']} style={styles.analyticsCard}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text style={styles.analyticsTitle}>🌾 MANDI FLASH SALES & SEASONAL DEALS</Text>
                    <Ionicons name="flame" size={20} color="#fde047" />
                  </View>
                  <Text style={[styles.analyticsValue, { fontSize: 20 }]}>Active 24-Hour Deals</Text>
                  <Text style={styles.analyticsSub}>Special discounted prices for farmers during crop sowing seasons</Text>
                </LinearGradient>

                <View style={styles.settingsCard}>
                  <Text style={styles.settingsCardTitle}>🔥 Current Active Flash Deals</Text>
                  {[
                    { title: 'Kharif Special: Bio Vermicompost 5kg', discount: '20% OFF', price: '₹280', original: '₹350', timer: 'Ends in 14h 22m' },
                    { title: 'Pusa Bt Cotton Hybrid Seed Pack (500g)', discount: '15% OFF', price: '₹950', original: '₹1,120', timer: 'Ends in 08h 10m' },
                    { title: 'Battery Sprayer Pump 16L Heavy Duty', discount: '25% OFF', price: '₹2,450', original: '₹3,200', timer: 'Ends in 19h 45m' },
                  ].map((deal, idx) => (
                    <View key={idx} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#f8fafc', padding: 10, borderRadius: RADIUS.md, borderWidth: 1, borderColor: '#e2e8f0' }}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: '#0f172a' }}>{deal.title}</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: '#16a34a' }}>{deal.price}</Text>
                          <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#94a3b8', textDecorationLine: 'line-through' }}>{deal.original}</Text>
                          <View style={{ backgroundColor: '#fef3c7', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 }}>
                            <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#b45309' }}>{deal.discount}</Text>
                          </View>
                        </View>
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 2 }}>
                        <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#dc2626' }}>⏳ {deal.timer}</Text>
                        <TouchableOpacity style={{ backgroundColor: '#7c3aed', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 }}>
                          <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#ffffff' }}>Active</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}

                  <TouchableOpacity style={styles.saveSettingsBtn} onPress={() => { tap(); showToastSuccess('New Mandi Flash Sale Deal Created!', 'Create Deal'); }}>
                    <Ionicons name="add-circle" size={16} color="#ffffff" />
                    <Text style={styles.saveSettingsBtnText}>+ Create New Flash Sale Deal</Text>
                  </TouchableOpacity>
                </View>

                {/* 🎟️ Farmer VIP Plans & Discount Coupons Hub in DEALS tab */}
                <View style={styles.settingsCard}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text style={styles.settingsCardTitle}>🎟️ Farmer VIP Plans & Discount Coupons Hub</Text>
                    <View style={{ backgroundColor: '#fef3c7', paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.pill }}>
                      <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#b45309' }}>DEALS & SUBSIDIES</Text>
                    </View>
                  </View>
                  <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: '#64748b', marginTop: -4 }}>
                    Manage Farmer VIP Pass plans, Store discount vouchers & Organic Live Plant vouchers under Deals. Delivered via WhatsApp or optional Hard-Copy card (+₹100 courier fee).
                  </Text>

                  {[
                    { title: '🥇 VIP Gold Farmer VIP Pass', type: 'Annual Pass', price: '₹999', original: '₹1,999', desc: '10% Extra Store Discount + Priority Agronomist Call Support' },
                    { title: '🌱 Organic Bio-Inputs & Live Plant Voucher', type: 'Plant Voucher', price: '₹499', original: '₹800', desc: 'Flat ₹500 voucher on Organic Vermicompost & Nursery Live Plants' },
                    { title: '🧪 Soil Testing & Precision Agronomy Voucher', type: 'Service Pass', price: '₹299', original: '₹500', desc: 'Free 1 Acre Soil NPK Test + Certified Agronomist Advisory' },
                    { title: '🎟️ Agri Store Flat ₹500 Discount Coupon', type: 'Store Discount', price: '₹350', original: '₹500', desc: 'Redeemable on any Fertilizers or Seeds order above ₹2,000' },
                  ].map((plan, idx) => (
                    <View key={idx} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#fffbeb', padding: 10, borderRadius: RADIUS.md, borderWidth: 1, borderColor: '#fde68a' }}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: '#78350f' }}>{plan.title}</Text>
                          <View style={{ backgroundColor: '#d97706', paddingHorizontal: 6, paddingVertical: 1.5, borderRadius: 4 }}>
                            <Text style={{ fontSize: 9.5, fontFamily: FONT.extraBold, color: '#ffffff' }}>{plan.type}</Text>
                          </View>
                        </View>
                        <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#92400e' }}>{plan.desc}</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
                          <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: '#15803d' }}>{plan.price}</Text>
                          <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#94a3b8', textDecorationLine: 'line-through' }}>{plan.original}</Text>
                        </View>
                      </View>
                      <TouchableOpacity
                        style={{ backgroundColor: '#b45309', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6 }}
                        onPress={() => {
                          tap();
                          handleOpenAddModal(
                            'Farmer Plan & Coupons',
                            plan.title.replace(/^[^\w]+/, '').trim(),
                            plan.price.replace('₹', '').replace(',', '')
                          );
                        }}
                      >
                        <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#ffffff' }}>+ Add to Store</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              </View>
            ) : adminTab === 'SETTINGS' ? (
              <View style={styles.settingsCard}>
                <Text style={styles.settingsCardTitle}>⚙️ AgriStore E-Commerce Global Settings</Text>

                <View style={styles.settingRow}>
                  <View>
                    <Text style={styles.settingLabel}>🏷️ Enable GST Calculations (0%, 5%, 12%, 18%)</Text>
                    <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: '#64748b' }}>Calculate GST breakdown on product checkout</Text>
                  </View>
                  <Switch value={gstEnabled} onValueChange={setGstEnabled} />
                </View>

                <View style={styles.settingRow}>
                  <View>
                    <Text style={styles.settingLabel}>💵 Cash on Delivery (COD)</Text>
                    <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: '#64748b' }}>Allow farmers to pay cash upon order delivery</Text>
                  </View>
                  <Switch value={codEnabled} onValueChange={setCodEnabled} />
                </View>

                <View style={styles.settingRow}>
                  <View>
                    <Text style={styles.settingLabel}>💳 Online Payments & UPI QR</Text>
                    <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: '#64748b' }}>Accept Cashfree, Google Pay, BHIM & Netbanking</Text>
                  </View>
                  <Switch value={onlinePayEnabled} onValueChange={setOnlinePayEnabled} />
                </View>

                <View style={styles.settingRow}>
                  <View>
                    <Text style={styles.settingLabel}>💬 WhatsApp Direct Order Button</Text>
                    <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: '#64748b' }}>Allow direct WhatsApp order inquiries</Text>
                  </View>
                  <Switch value={whatsappOrderBtn} onValueChange={setWhatsappOrderBtn} />
                </View>

                {/* 🔥 Hot Deal Popup Setting Row */}
                <View style={[styles.settingRow, { flexDirection: 'column', alignItems: 'stretch', gap: 6, backgroundColor: '#fff7ed', padding: 12, borderRadius: RADIUS.md, borderWidth: 1, borderColor: '#ffedd5', marginVertical: 6 }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#c2410c' }}>🔥 Shop Launch Hot Deal Popup Banner</Text>
                        <View style={{ backgroundColor: '#ea580c', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 4 }}>
                          <Text style={{ fontSize: 8.5, fontFamily: FONT.extraBold, color: '#ffffff' }}>POPUP ACTIVE</Text>
                        </View>
                      </View>
                      <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: '#9a3412', marginTop: 2 }}>
                        Automatically show a promotional sale popup banner every time customers open the shop tab.
                      </Text>
                    </View>
                    <Switch
                      value={hotDealBannerEnabled}
                      onValueChange={(val) => {
                        setHotDealBannerEnabled(val);
                        if (val) setIsHotDealModalVisible(true);
                      }}
                      trackColor={{ false: '#cbd5e1', true: '#fdba74' }}
                      thumbColor={hotDealBannerEnabled ? '#ea580c' : '#94a3b8'}
                    />
                  </View>

                  {hotDealBannerEnabled && (
                    <View style={{ gap: 4, marginTop: 4, borderTopWidth: 1, borderTopColor: '#fed7aa', paddingTop: 6 }}>
                      <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#9a3412' }}>Promotional Headline Banner Text</Text>
                      <TextInput
                        style={[styles.modalInput, { backgroundColor: '#ffffff', height: 38 }]}
                        value={hotDealTitle}
                        onChangeText={setHotDealTitle}
                        placeholder="e.g. 🔥 MEGA FARMER FLASH SALE - 40% OFF!"
                      />
                    </View>
                  )}
                </View>

                <View style={styles.settingRow}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={styles.settingLabel}>🌾 Natural & Organic Farmer Foods Category</Text>
                    <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: '#64748b' }}>
                      Enable sale of 100% natural, chemical-free farmer produced foods (Gur, Shakkar, Kacchi Ghani Oils, A2 Ghee, Forest Honey, Spices & Pulses)
                    </Text>
                  </View>
                  <Switch value={farmerFoodsEnabled} onValueChange={setFarmerFoodsEnabled} />
                </View>

                <View style={{ gap: 4, marginTop: 4 }}>
                  <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#334155' }}>🚚 Free Shipping Minimum Order Amount (₹)</Text>
                  <TextInput
                    style={styles.modalInput}
                    keyboardType="numeric"
                    value={freeShippingThreshold}
                    onChangeText={setFreeShippingThreshold}
                    placeholder="e.g. 999"
                  />
                </View>

                <View style={{ gap: 4 }}>
                  <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#334155' }}>⚠️ Low Stock Warning Threshold (Qty)</Text>
                  <TextInput
                    style={styles.modalInput}
                    keyboardType="numeric"
                    value={lowStockAlertThreshold}
                    onChangeText={setLowStockAlertThreshold}
                    placeholder="e.g. 5"
                  />
                </View>

                {/* Discount Coupons Link */}
                <TouchableOpacity
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    backgroundColor: '#1e1b4b',
                    paddingVertical: 11,
                    borderRadius: RADIUS.md,
                    marginTop: 6,
                  }}
                  onPress={() => {
                    tap();
                    router.push('/(user)/(tabs)/coupons' as never);
                  }}
                >
                  <Ionicons name="pricetag" size={16} color="#ffffff" />
                  <Text style={{ color: '#ffffff', fontSize: 12.5, fontFamily: FONT.bold }}>
                    🎟️ Open Discount Coupons & Offers Engine
                  </Text>
                </TouchableOpacity>

                {settingsNotice ? (
                  <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#16a34a', textAlign: 'center' }}>
                    {settingsNotice}
                  </Text>
                ) : null}

                <TouchableOpacity style={styles.saveSettingsBtn} onPress={handleSaveSettings}>
                  <Ionicons name="checkmark-circle" size={16} color="#ffffff" />
                  <Text style={styles.saveSettingsBtnText}>Save Store Configurations</Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </ScrollView>
        </View>
      ) : (
        /* 🛒 CUSTOMER STOREFRONT VIEW & EMBEDDED DASHBOARD CART */
        <View style={{ flex: 1 }}>
          {isStoreComingSoon ? <StoreComingSoonBanner /> : null}
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ flexGrow: 1, paddingBottom: !isStoreComingSoon && itemCount > 0 && activeSubTab !== 'CHECKOUT' ? 84 : 24 }}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                tintColor="#16a34a"
                colors={['#16a34a', '#10b981']}
              />
            }
          >
            {/* Official FarmsKing Compact Premium Hero Header */}
            <LinearGradient
              colors={
                isDark
                  ? ['#021208', '#052b14', '#083d1c']
                  : ['#f0fdf4', '#ffffff', '#f0fdf4']
              }
              style={[
                styles.hero,
                {
                  borderBottomWidth: 1,
                  borderBottomColor: isDark ? 'rgba(34, 197, 94, 0.25)' : '#bbf7d0',
                  paddingTop: 10,
                  paddingBottom: 10,
                  gap: 8,
                },
              ]}
            >
              <View style={{ width: '100%', maxWidth: 1200, alignSelf: 'center', gap: 8 }}>
                {/* Single Compact Row: Logo + Store Info + Search + Cart */}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  {/* Store Icon Badge */}
                  <View style={[styles.storeBadgeWrap, { width: 40, height: 40, borderRadius: 13 }, isDark && { backgroundColor: 'rgba(34, 197, 94, 0.15)', borderColor: '#22c55e' }]}>
                    <Ionicons name="storefront" size={20} color={isDark ? '#4ade80' : '#15803d'} />
                  </View>

                  {/* Store Name */}
                  <View style={{ flex: 1, gap: 1 }}>
                    <Text style={[styles.heroTitle, { fontSize: 16, color: isDark ? '#ffffff' : '#0f172a' }]}>
                      Official Agri Store
                    </Text>
                  </View>

                  {/* Cart Button */}
                  <TouchableOpacity
                    style={[
                      styles.cartIconBtn,
                      !isStoreComingSoon && itemCount > 0 && styles.cartIconBtnFilled,
                      !isDark && { backgroundColor: '#ffffff', borderColor: '#cbd5e1' },
                    ]}
                    activeOpacity={0.85}
                    onPress={() => {
                      tap();
                      if (isStoreComingSoon) {
                        triggerComingSoonAlert();
                        return;
                      }
                      setActiveSubTab('CHECKOUT');
                    }}
                  >
                    <Ionicons name="bag-handle" size={19} color={!isStoreComingSoon && itemCount > 0 ? '#ffffff' : isDark ? '#ffffff' : '#0f172a'} />
                    {!isStoreComingSoon && itemCount > 0 ? (
                      <View style={styles.cartBadge}>
                        <Text style={styles.cartBadgeText}>{itemCount}</Text>
                      </View>
                    ) : null}
                  </TouchableOpacity>
                </View>

                {/* Search Row removed from top header */}
              </View>
            </LinearGradient>

            {/* Sub Nav Bar */}
            <View
              style={[
                styles.subTabBar,
                {
                  backgroundColor: isDark ? colors.cardBg : '#ffffff',
                  borderBottomColor: isDark ? colors.cardBorder : '#e2e8f0',
                  position: 'relative',
                  zIndex: 40,
                },
              ]}
            >
              <View
                style={{
                  flexDirection: 'row',
                  width: '100%',
                  maxWidth: 1200,
                  alignSelf: 'center',
                }}
              >
                {/* Products Tab (Top Navigation) */}
                <TouchableOpacity
                  style={[
                    styles.subTabItem,
                    { flex: 1, minWidth: 0 },
                    activeSubTab === 'CATALOG' && (isDark ? styles.subTabItemActiveDark : styles.subTabItemActive),
                  ]}
                  onPress={() => {
                    tap();
                    setActiveSubTab('CATALOG');
                    setIsStoreNavCategoryDropdownOpen(false);
                  }}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name="storefront-outline"
                    size={14}
                    color={activeSubTab === 'CATALOG' ? (isDark ? '#4ade80' : '#15803d') : (isDark ? '#94a3b8' : '#64748b')}
                  />
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.85}
                    style={[
                      styles.subTabText,
                      { color: isDark ? '#94a3b8' : '#64748b', fontSize: 12 },
                      activeSubTab === 'CATALOG' && (isDark ? styles.subTabTextActiveDark : styles.subTabTextActive),
                    ]}
                  >
                    Products
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.subTabItem,
                    { flex: 1, minWidth: 0 },
                    activeSubTab === 'CHECKOUT' && (isDark ? styles.subTabItemActiveDark : styles.subTabItemActive),
                  ]}
                  onPress={() => {
                    tap();
                    setActiveSubTab('CHECKOUT');
                    setIsStoreNavCategoryDropdownOpen(false);
                  }}
                >
                  <Ionicons
                    name="bag-check-outline"
                    size={14}
                    color={activeSubTab === 'CHECKOUT' ? (isDark ? '#4ade80' : '#15803d') : (isDark ? '#94a3b8' : '#64748b')}
                  />
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.85}
                    style={[
                      styles.subTabText,
                      { color: isDark ? '#94a3b8' : '#64748b', fontSize: 12 },
                      activeSubTab === 'CHECKOUT' && (isDark ? styles.subTabTextActiveDark : styles.subTabTextActive),
                    ]}
                  >
                    {t('tabCart', 'Cart')} ({itemCount})
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.subTabItem,
                    { flex: 1, minWidth: 0 },
                    activeSubTab === 'ORDERS' && (isDark ? styles.subTabItemActiveDark : styles.subTabItemActive),
                  ]}
                  onPress={() => {
                    tap();
                    if (!user) {
                      router.push('/(auth)/login?redirect=/shop' as any);
                      return;
                    }
                    setActiveSubTab('ORDERS');
                    setIsStoreNavCategoryDropdownOpen(false);
                  }}
                >
                  <Ionicons
                    name="receipt-outline"
                    size={14}
                    color={activeSubTab === 'ORDERS' ? (isDark ? '#4ade80' : '#15803d') : (isDark ? '#94a3b8' : '#64748b')}
                  />
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.85}
                    style={[
                      styles.subTabText,
                      { color: isDark ? '#94a3b8' : '#64748b', fontSize: 12 },
                      activeSubTab === 'ORDERS' && (isDark ? styles.subTabTextActiveDark : styles.subTabTextActive),
                    ]}
                  >
                    {t('myOrders', 'My Orders')}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Category Dropdown List Panel */}
            {isStoreNavCategoryDropdownOpen && (
              <View
                style={{
                  backgroundColor: isDark ? '#0f172a' : '#ffffff',
                  borderBottomWidth: 1,
                  borderBottomColor: isDark ? 'rgba(255,255,255,0.1)' : '#e2e8f0',
                  paddingHorizontal: 16,
                  paddingVertical: 12,
                  shadowColor: '#000',
                  shadowOffset: { width: 0, height: 4 },
                  shadowOpacity: 0.1,
                  shadowRadius: 8,
                  elevation: 5,
                  zIndex: 50,
                }}
              >
                <View style={{ maxWidth: 1200, alignSelf: 'center', width: '100%' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                    <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: isDark ? '#94a3b8' : '#64748b', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                      Select Department / Category
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      {activeCategory !== 'All' && (
                        <TouchableOpacity
                          onPress={() => {
                            tap();
                            setActiveCategory('All');
                            setIsStoreNavCategoryDropdownOpen(false);
                          }}
                          style={{
                            paddingHorizontal: 8,
                            paddingVertical: 3,
                            borderRadius: 6,
                            backgroundColor: isDark ? 'rgba(239,68,68,0.2)' : '#fee2e2',
                          }}
                        >
                          <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#dc2626' }}>Reset Filter</Text>
                        </TouchableOpacity>
                      )}
                      <TouchableOpacity onPress={() => setIsStoreNavCategoryDropdownOpen(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                        <Ionicons name="close" size={18} color={isDark ? '#94a3b8' : '#64748b'} />
                      </TouchableOpacity>
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {categoriesList.filter((cat) => cat !== 'All').map((cat) => {
                      const isSelected = activeCategory === cat;
                      return (
                        <TouchableOpacity
                          key={cat}
                          onPress={() => {
                            tap();
                            setActiveCategory(activeCategory === cat ? 'All' : cat);
                            setIsStoreNavCategoryDropdownOpen(false);
                          }}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 6,
                            paddingHorizontal: 12,
                            paddingVertical: 7,
                            borderRadius: 16,
                            backgroundColor: isSelected
                              ? (isDark ? '#15803d' : '#059669')
                              : (isDark ? '#1e293b' : '#f1f5f9'),
                            borderWidth: 1,
                            borderColor: isSelected ? '#22c55e' : (isDark ? '#334155' : '#e2e8f0'),
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 12,
                              fontFamily: isSelected ? FONT.bold : FONT.medium,
                              color: isSelected ? '#ffffff' : (isDark ? '#e2e8f0' : '#334155'),
                            }}
                          >
                            {cat}
                          </Text>
                          {isSelected && <Ionicons name="checkmark" size={13} color="#ffffff" />}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              </View>
            )}

            {activeSubTab === 'CATALOG' ? (
              <View style={{ flex: 1, backgroundColor: isDark ? '#090e17' : '#f8fafc' }}>
                {/* Admin Quick Alert Banner for Hidden / Turned Off Products */}
                {isAdminOrSuperAdmin && inactiveProductCount > 0 && (
                  <View style={{ width: '100%', backgroundColor: isDark ? colors.cardBg : '#ffffff', borderBottomWidth: 1, borderBottomColor: isDark ? colors.cardBorder : '#f1f5f9' }}>
                    <TouchableOpacity
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        backgroundColor: activeCategory === '🔴 Hidden / Off Products' ? '#dc2626' : isDark ? 'rgba(239, 68, 68, 0.15)' : '#fef2f2',
                        borderColor: activeCategory === '🔴 Hidden / Off Products' ? '#b91c1c' : '#fca5a5',
                        borderWidth: 1,
                        borderRadius: 8,
                        paddingHorizontal: 14,
                        paddingVertical: 9,
                        marginHorizontal: 16,
                        marginVertical: 8,
                        maxWidth: 1200,
                        alignSelf: Platform.OS === 'web' ? 'center' : 'stretch',
                        ...(Platform.OS === 'web' ? { width: 'calc(100% - 32px)' as any } : {}),
                      }}
                      onPress={() => {
                        tap();
                        setActiveCategory(activeCategory === '🔴 Hidden / Off Products' ? 'All' : '🔴 Hidden / Off Products');
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Ionicons name="eye-off" size={16} color={activeCategory === '🔴 Hidden / Off Products' ? '#ffffff' : '#dc2626'} />
                        <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: activeCategory === '🔴 Hidden / Off Products' ? '#ffffff' : isDark ? '#fca5a5' : '#991b1b' }}>
                          {inactiveProductCount} Product(s) Hidden / Turned OFF
                        </Text>
                      </View>
                      <View style={{ backgroundColor: activeCategory === '🔴 Hidden / Off Products' ? '#ffffff' : '#dc2626', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 }}>
                        <Text style={{ fontSize: 10.5, fontFamily: FONT.extraBold, color: activeCategory === '🔴 Hidden / Off Products' ? '#dc2626' : '#ffffff' }}>
                          {activeCategory === '🔴 Hidden / Off Products' ? 'Showing Hidden (Click for All)' : '🔴 Show Hidden Products'}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  </View>
                )}

                {/* Compact Aligned Toolbar: Mobile 2 Clean Rows / PC Single Unified Bar */}
                <View
                  style={{
                    width: '100%',
                    backgroundColor: isDark ? colors.bg : '#ffffff',
                    borderBottomWidth: 1,
                    borderBottomColor: isDark ? colors.cardBorder : '#e2e8f0',
                  }}
                >
                  <View
                    style={{
                      flexDirection: isCompactStore ? 'column' : 'row',
                      alignItems: isCompactStore ? 'stretch' : 'center',
                      justifyContent: 'space-between',
                      paddingHorizontal: isCompactStore ? 12 : 16,
                      paddingVertical: 9,
                      maxWidth: 1200,
                      width: '100%',
                      alignSelf: 'center',
                      gap: 8,
                    }}
                  >
                    {/* Mobile Utility Row OR PC Left+Right Controls */}
                    {isCompactStore ? (
                      <>
                        {/* Search Box Full-Width on Mobile */}
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#f8fafc',
                            borderRadius: 9,
                            borderWidth: 1,
                            borderColor: isDark ? 'rgba(74, 222, 128, 0.35)' : '#cbd5e1',
                            paddingLeft: 10,
                            paddingRight: 4,
                            height: 38,
                            width: '100%',
                            gap: 6,
                          }}
                        >
                          <Ionicons name="search" size={14} color={isDark ? '#4ade80' : '#15803d'} />
                          <TextInput
                            style={{
                              flex: 1,
                              minWidth: 0,
                              fontSize: 12.5,
                              fontFamily: FONT.medium,
                              color: isDark ? '#ffffff' : '#0f172a',
                              padding: 0,
                            }}
                            placeholder="Search seeds, fertilizers, tools..."
                            placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                            value={searchQuery}
                            onChangeText={setSearchQuery}
                            onSubmitEditing={() => {
                              tap();
                              setAppliedSearchQuery(searchQuery.trim());
                            }}
                            returnKeyType="search"
                          />
                          {searchQuery ? (
                            <TouchableOpacity
                              onPress={() => {
                                setSearchQuery('');
                                setAppliedSearchQuery('');
                              }}
                              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                              style={{ padding: 2 }}
                            >
                              <Ionicons name="close-circle" size={15} color={isDark ? '#cbd5e1' : '#94a3b8'} />
                            </TouchableOpacity>
                          ) : null}
                          <TouchableOpacity
                            onPress={() => {
                              tap();
                              setAppliedSearchQuery(searchQuery.trim());
                            }}
                            activeOpacity={0.8}
                            style={{
                              backgroundColor: '#16a34a',
                              paddingHorizontal: 11,
                              height: 30,
                              borderRadius: 6,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#ffffff' }}>Search</Text>
                          </TouchableOpacity>
                        </View>

                        {/* Product Type 3-Tab Switcher + Grid/List cleanly side-by-side */}
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, width: '100%' }}>
                          <View
                            style={{
                              flex: 1,
                              minWidth: 0,
                              height: 36,
                              flexDirection: 'row',
                              alignItems: 'center',
                              padding: 3,
                              borderRadius: RADIUS.pill,
                              borderWidth: 1,
                              backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : '#ffffff',
                              borderColor: isDark ? 'rgba(74, 222, 128, 0.28)' : '#e2e8f0',
                              ...premiumShadow('#0f172a', 'sm'),
                            }}
                          >
                            {([
                              { key: 'AGRICULTURE', label: 'Agriculture' },
                              { key: 'GARDENING', label: 'Gardening' },
                              { key: 'FOOD', label: 'Food' },
                            ] as const).map((tab) => {
                              const active = activeCategory !== '🔴 Hidden / Off Products' && activeProductType === tab.key;
                              return (
                                <TouchableOpacity
                                  key={tab.key}
                                  activeOpacity={0.85}
                                  onPress={() => {
                                    tap();
                                    setActiveCategory('All');
                                    setActiveProductType(tab.key);
                                    setIsStoreNavCategoryDropdownOpen(false);
                                  }}
                                  style={{
                                    flex: 1,
                                    minWidth: 0,
                                    height: '100%',
                                    borderRadius: RADIUS.pill,
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    paddingHorizontal: 4,
                                    backgroundColor: active ? '#15803d' : 'transparent',
                                    ...(active ? premiumShadow('#15803d', 'sm') : {}),
                                  }}
                                >
                                  <Text
                                    numberOfLines={1}
                                    adjustsFontSizeToFit
                                    minimumFontScale={0.8}
                                    style={{
                                      fontSize: 11,
                                      fontFamily: active ? FONT.bold : FONT.semiBold,
                                      color: active ? '#ffffff' : isDark ? '#cbd5e1' : '#475569',
                                    }}
                                  >
                                    {tab.label}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })}
                          </View>

                          <View
                            style={[
                              styles.segmentedControlWrap,
                              { height: 36, flexShrink: 0 },
                              isDark && {
                                backgroundColor: 'rgba(255, 255, 255, 0.06)',
                                borderColor: 'rgba(255, 255, 255, 0.12)',
                              },
                            ]}
                          >
                            <TouchableOpacity
                              style={[
                                styles.segmentBtn,
                                isDark ? styles.segmentBtnActiveDark : styles.segmentBtnActive,
                                { paddingHorizontal: 10, minHeight: 34, gap: 5 },
                              ]}
                              activeOpacity={0.8}
                              accessibilityLabel={storeLayoutMode === 'GRID' ? 'Switch to List View' : 'Switch to Grid View'}
                              onPress={() => {
                                tap();
                                setStoreLayoutMode(storeLayoutMode === 'GRID' ? 'COMPACT_LIST' : 'GRID');
                              }}
                            >
                              <Ionicons
                                name={storeLayoutMode === 'GRID' ? 'list' : 'grid'}
                                size={14}
                                color={isDark ? '#4ade80' : '#15803d'}
                              />
                              <Text
                                style={[
                                  styles.segmentBtnText,
                                  isDark ? styles.segmentBtnTextActiveDark : styles.segmentBtnTextActive,
                                ]}
                              >
                                {storeLayoutMode === 'GRID' ? 'List' : 'Grid'}
                              </Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      </>
                    ) : (
                      <>
                        {/* Desktop Left: Product Type 3-Tab Switcher */}
                        <View
                          style={{
                            height: 36,
                            flexDirection: 'row',
                            alignItems: 'center',
                            padding: 3,
                            borderRadius: RADIUS.pill,
                            borderWidth: 1,
                            backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : '#ffffff',
                            borderColor: isDark ? 'rgba(74, 222, 128, 0.28)' : '#e2e8f0',
                            ...premiumShadow('#0f172a', 'sm'),
                          }}
                        >
                          {([
                            { key: 'AGRICULTURE', label: 'Agriculture' },
                            { key: 'GARDENING', label: 'Gardening' },
                            { key: 'FOOD', label: 'Food' },
                          ] as const).map((tab) => {
                            const active = activeCategory !== '🔴 Hidden / Off Products' && activeProductType === tab.key;
                            return (
                              <TouchableOpacity
                                key={tab.key}
                                activeOpacity={0.85}
                                onPress={() => {
                                  tap();
                                  setActiveCategory('All');
                                  setActiveProductType(tab.key);
                                  setIsStoreNavCategoryDropdownOpen(false);
                                }}
                                style={{
                                  height: '100%',
                                  paddingHorizontal: 14,
                                  borderRadius: RADIUS.pill,
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  backgroundColor: active ? '#15803d' : 'transparent',
                                  ...(active ? premiumShadow('#15803d', 'sm') : {}),
                                }}
                              >
                                <Text
                                  numberOfLines={1}
                                  style={{
                                    fontSize: 12,
                                    fontFamily: active ? FONT.bold : FONT.semiBold,
                                    color: active ? '#ffffff' : isDark ? '#cbd5e1' : '#475569',
                                  }}
                                >
                                  {tab.label}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>

                        {/* Desktop Center: Expanding Search Bar */}
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#f8fafc',
                            borderRadius: 8,
                            borderWidth: 1,
                            borderColor: isDark ? 'rgba(74, 222, 128, 0.35)' : '#cbd5e1',
                            paddingLeft: 10,
                            paddingRight: 4,
                            height: 36,
                            flex: 1,
                            maxWidth: 460,
                            gap: 6,
                          }}
                        >
                          <Ionicons name="search" size={14} color={isDark ? '#4ade80' : '#15803d'} />
                          <TextInput
                            style={{
                              flex: 1,
                              minWidth: 0,
                              fontSize: 12.5,
                              fontFamily: FONT.medium,
                              color: isDark ? '#ffffff' : '#0f172a',
                              padding: 0,
                            }}
                            placeholder="Search products..."
                            placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                            value={searchQuery}
                            onChangeText={setSearchQuery}
                            onSubmitEditing={() => {
                              tap();
                              setAppliedSearchQuery(searchQuery.trim());
                            }}
                            returnKeyType="search"
                          />
                          {searchQuery ? (
                            <TouchableOpacity
                              onPress={() => {
                                setSearchQuery('');
                                setAppliedSearchQuery('');
                              }}
                              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                              style={{ padding: 2 }}
                            >
                              <Ionicons name="close-circle" size={15} color={isDark ? '#cbd5e1' : '#94a3b8'} />
                            </TouchableOpacity>
                          ) : null}
                          <TouchableOpacity
                            onPress={() => {
                              tap();
                              setAppliedSearchQuery(searchQuery.trim());
                            }}
                            activeOpacity={0.8}
                            style={{
                              backgroundColor: '#16a34a',
                              paddingHorizontal: 12,
                              height: 28,
                              borderRadius: 6,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#ffffff' }}>Search</Text>
                          </TouchableOpacity>
                        </View>

                        {/* Desktop Right: Grid vs List */}
                        <View
                          style={[
                            styles.segmentedControlWrap,
                            { height: 36, flexShrink: 0 },
                            isDark && {
                              backgroundColor: 'rgba(255, 255, 255, 0.06)',
                              borderColor: 'rgba(255, 255, 255, 0.12)',
                            },
                          ]}
                        >
                          <TouchableOpacity
                            style={[
                              styles.segmentBtn,
                              isDark ? styles.segmentBtnActiveDark : styles.segmentBtnActive,
                              { paddingHorizontal: 10, minHeight: 34, gap: 5 },
                            ]}
                            activeOpacity={0.8}
                            accessibilityLabel={storeLayoutMode === 'GRID' ? 'Switch to List View' : 'Switch to Grid View'}
                            onPress={() => {
                              tap();
                              setStoreLayoutMode(storeLayoutMode === 'GRID' ? 'COMPACT_LIST' : 'GRID');
                            }}
                          >
                            <Ionicons
                              name={storeLayoutMode === 'GRID' ? 'list' : 'grid'}
                              size={15}
                              color={isDark ? '#4ade80' : '#15803d'}
                            />
                            <Text
                              style={[
                                styles.segmentBtnText,
                                isDark ? styles.segmentBtnTextActiveDark : styles.segmentBtnTextActive,
                              ]}
                            >
                              {storeLayoutMode === 'GRID' ? 'List' : 'Grid'}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </>
                    )}
                  </View>
                </View>

              <View
                style={
                  storeLayoutMode === 'COMPACT_LIST'
                    ? [styles.grid, { flexDirection: 'column', gap: 8, justifyContent: 'flex-start' }]
                    : [styles.grid, { gap: gridGap, padding: isCompactStore ? 12 : SPACING.md }]
                }
              >

                {isLoadingProducts && (!products || (products as Product[]).length === 0) ? (
                  <View style={{ width: '100%', paddingVertical: 40, alignItems: 'center', justifyContent: 'center', gap: 10 }}>
                    <ActivityIndicator size="large" color="#16a34a" />
                    <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#16a34a' }}>Loading agri products...</Text>
                  </View>
                ) : filteredProducts.length === 0 ? (
                  <View style={styles.emptyCenter}>
                    <Ionicons name="storefront-outline" size={44} color="#cbd5e1" />
                    <Text style={styles.emptyText}>
                      {activeCategory === '🔴 Hidden / Off Products' ? 'No hidden products found.' : 'No products available right now.'}
                    </Text>
                  </View>
                ) : (
                  filteredProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      cartQty={cartQtyFor(product.id)}
                      layoutMode={storeLayoutMode}
                      cardWidth={computedGridCardWidth}
                      isAdmin={isAdminOrSuperAdmin}
                      isOrderingDisabled={isStoreComingSoon}
                      onToggleActive={(p) => {
                        updateProduct.mutate({ id: p.id, payload: { isActive: !p.isActive } });
                      }}
                      onPressProduct={(p) => setSelectedProductForDetail(p)}
                      onAdd={() => {
                        if (isStoreComingSoon) {
                          triggerComingSoonAlert();
                          return;
                        }
                        addItem({
                          productId: product.id,
                          name: product.name,
                          price: Number(product?.price ?? 0),
                          unit: product.unit,
                          imageUrl: product.imageUrl,
                        });
                      }}
                    />
                  ))
                )}
              </View>
            </View>

          ) : activeSubTab === 'CHECKOUT' ? (
            /* 🛒 COMPLETE CUSTOMER DASHBOARD CART SYSTEM */
            <View style={{ padding: SPACING.md, gap: 12, paddingBottom: 40, maxWidth: 1200, width: '100%', alignSelf: 'center' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#f1f5f9', paddingBottom: 8 }}>
                <Text style={styles.tableHeaderTitle}>🛒 My Shopping Cart Items ({items.length})</Text>
                {items.length > 0 && (
                  <TouchableOpacity onPress={clearCart} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Ionicons name="trash-outline" size={14} color="#dc2626" />
                    <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#dc2626' }}>Clear Cart</Text>
                  </TouchableOpacity>
                )}
              </View>

              {items.length === 0 ? (
                <View style={styles.emptyCenter}>
                  <Ionicons name="cart-outline" size={48} color="#cbd5e1" />
                  <Text style={[styles.emptyText, { fontSize: 14, fontFamily: FONT.bold, color: '#475569' }]}>Your shopping cart is empty</Text>
                  <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: '#94a3b8', textAlign: 'center', marginTop: 2 }}>
                    Browse our product catalog to add genuine seeds, fertilizers, and farm equipment.
                  </Text>
                  <TouchableOpacity
                    style={{ marginTop: 12, backgroundColor: '#15803d', paddingHorizontal: 16, paddingVertical: 8, borderRadius: RADIUS.md }}
                    onPress={() => { tap(); setActiveSubTab('CATALOG'); }}
                  >
                    <Text style={{ color: '#ffffff', fontFamily: FONT.bold, fontSize: 12.5 }}>🌾 Browse Products</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                items.map((item) => (
                  <View key={item.productId} style={[styles.cartItemRow, premiumShadow('#0f172a', 'sm'), { backgroundColor: '#ffffff', borderRadius: RADIUS.lg, padding: 12, borderWidth: 1, borderColor: '#e2e8f0' }]}>
                    <View style={{ width: 44, height: 44, borderRadius: RADIUS.md, backgroundColor: '#f0fdf4', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#bbf7d0' }}>
                      <Ionicons name="cube-outline" size={22} color="#15803d" />
                    </View>
                    <View style={{ flex: 1, paddingHorizontal: 6 }}>
                      <Text style={[styles.mgmtProductName, { fontSize: 13.5, fontFamily: FONT.bold, color: '#0f172a' }]}>{item.name}</Text>
                      <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#64748b', marginTop: 1 }}>{item.unit}</Text>
                      <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: '#15803d', marginTop: 2 }}>₹{item.price.toLocaleString('en-IN')}</Text>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 6 }}>
                      <TouchableOpacity onPress={() => removeItem(item.productId)} style={{ padding: 2 }}>
                        <Ionicons name="trash-outline" size={15} color="#dc2626" />
                      </TouchableOpacity>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#f1f5f9', borderRadius: RADIUS.pill, paddingHorizontal: 8, paddingVertical: 4 }}>
                        <TouchableOpacity onPress={() => updateQuantity(item.productId, item.quantity - 1)} style={{ width: 22, height: 22, alignItems: 'center', justifyContent: 'center' }}>
                          <Ionicons name="remove" size={14} color="#334155" />
                        </TouchableOpacity>
                        <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: '#0f172a', minWidth: 16, textAlign: 'center' }}>{item.quantity}</Text>
                        <TouchableOpacity onPress={() => updateQuantity(item.productId, item.quantity + 1)} style={{ width: 22, height: 22, alignItems: 'center', justifyContent: 'center' }}>
                          <Ionicons name="add" size={14} color="#334155" />
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                ))
              )}

              {items.length > 0 && (
                checkoutStep === 1 ? (
                  <View style={[styles.checkoutBox, premiumShadow('#0f172a', 'md'), { backgroundColor: '#ffffff', borderRadius: RADIUS.lg, padding: 16, borderWidth: 1.5, borderColor: '#cbd5e1', gap: 16 }]}>
                    {/* Checkout Header Banner */}
                    <View style={{ backgroundColor: '#0f172a', borderRadius: 10, padding: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Ionicons name="bag-check" size={22} color="#facc15" />
                        <View>
                          <Text style={{ fontSize: 14, fontFamily: FONT.extraBold, color: '#ffffff' }}>⚡ Checkout — Step 1 of 2</Text>
                          <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: '#94a3b8' }}>Review Bill & Discount Coupon</Text>
                        </View>
                      </View>
                      <View style={{ backgroundColor: '#15803d', paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.pill }}>
                        <Text style={{ fontSize: 10, fontFamily: FONT.extraBold, color: '#ffffff' }}>Step 1 of 2</Text>
                      </View>
                    </View>

                    {/* 🎟️ & 🧾 STEP 1: DISCOUNT COUPON & BILL SUMMARY */}
                    <View style={{ backgroundColor: '#ffffff', borderRadius: 12, padding: 14, borderWidth: 1.5, borderColor: '#bbf7d0', borderLeftWidth: 5, borderLeftColor: '#15803d', gap: 12 }}>
                      {/* Coupon Section — Isolated when ENABLE_COUPON_SYSTEM is false */}
                      {ENABLE_COUPON_SYSTEM ? (
                        <>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderBottomWidth: 1, borderBottomColor: '#f1f5f9', paddingBottom: 6 }}>
                            <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: '#b45309', alignItems: 'center', justifyContent: 'center' }}>
                              <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: '#ffffff' }}>1</Text>
                            </View>
                            <Text style={{ fontSize: 13.5, fontFamily: FONT.bold, color: '#0f172a' }}>🎟️ Have a Discount Coupon?</Text>
                          </View>

                          {appliedDiscount ? (
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#f0fdf4', borderRadius: RADIUS.md, borderWidth: 1, borderColor: '#bbf7d0', paddingVertical: 8, paddingHorizontal: 10 }}>
                              <Ionicons name="pricetag" size={16} color="#16a34a" />
                              <Text style={{ flex: 1, fontSize: 12, fontFamily: FONT.bold, color: '#15803d' }}>
                                Discount Code '{appliedDiscount.code}' Applied — Savings: ₹{appliedDiscount.amount.toLocaleString('en-IN')}
                              </Text>
                              <TouchableOpacity onPress={handleRemoveCoupon}>
                                <Ionicons name="close-circle" size={18} color="#94a3b8" />
                              </TouchableOpacity>
                            </View>
                          ) : (
                            <View style={{ flexDirection: 'row', gap: 8 }}>
                              <TextInput
                                style={[styles.modalInput, { flex: 1, height: 40, textTransform: 'uppercase', fontFamily: FONT.bold, fontSize: 12.5 }]}
                                placeholder="Enter coupon code (e.g. KISAAN50)"
                                placeholderTextColor="#94a3b8"
                                autoCapitalize="characters"
                                value={couponCode}
                                onChangeText={setCouponCode}
                              />
                              <TouchableOpacity
                                style={{ backgroundColor: '#15803d', paddingHorizontal: 16, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center' }}
                                disabled={!couponCode.trim() || couponPreview.isPending}
                                onPress={handleApplyCoupon}
                              >
                                {couponPreview.isPending ? (
                                  <ActivityIndicator color="#ffffff" size="small" />
                                ) : (
                                  <Text style={{ color: '#ffffff', fontSize: 12.5, fontFamily: FONT.bold }}>Apply Code</Text>
                                )}
                              </TouchableOpacity>
                            </View>
                          )}
                          {couponError ? <Text style={{ color: '#dc2626', fontSize: 11.5, fontFamily: FONT.medium }}>{couponError}</Text> : null}
                        </>
                      ) : null}

                      {/* Live Bill Summary Breakdown */}
                      <View style={{ gap: 6, marginTop: 4, backgroundColor: '#f8fafc', padding: 12, borderRadius: 10, borderWidth: 1, borderColor: '#e2e8f0' }}>
                        <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: '#0f172a', marginBottom: 2 }}>🧾 Order Bill Summary:</Text>
                        
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                          <Text style={{ fontSize: 12.5, fontFamily: FONT.medium, color: '#64748b' }}>Items Subtotal:</Text>
                          <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#334155' }}>₹{(subtotal || 0).toLocaleString('en-IN')}</Text>
                        </View>

                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                          <Text style={{ fontSize: 12.5, fontFamily: FONT.medium, color: deliveryFeeAmount === 0 ? '#16a34a' : '#64748b' }}>
                            Delivery Fee:
                          </Text>
                          <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: deliveryFeeAmount === 0 ? '#16a34a' : '#0f172a' }}>
                            {deliveryFeeAmount === 0 ? 'FREE (Order >= ₹999) 🎉' : '+₹100 (Free above ₹999)'}
                          </Text>
                        </View>

                        {appliedDiscount ? (
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                            <Text style={{ fontSize: 12.5, fontFamily: FONT.medium, color: '#16a34a' }}>Coupon Savings:</Text>
                            <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#16a34a' }}>-₹{discountAmount.toLocaleString('en-IN')}</Text>
                          </View>
                        ) : null}

                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#cbd5e1', paddingTop: 8, marginTop: 4 }}>
                          <Text style={{ fontFamily: FONT.extraBold, fontSize: 15, color: '#0f172a' }}>Total Amount Payable:</Text>
                          <Text style={{ fontFamily: FONT.extraBold, fontSize: 20, color: '#15803d' }}>
                            ₹{finalPayableAmount.toLocaleString('en-IN')}
                          </Text>
                        </View>
                      </View>

                      {/* Guest Cart Preservation Notice if not logged in */}
                      {!user ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#ecfdf5', borderWidth: 1, borderColor: '#a7f3d0', borderRadius: 10, padding: 12, marginTop: 4 }}>
                          <Ionicons name="cart" size={20} color="#059669" />
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#065f46' }}>
                              Cart Saved for Checkout
                            </Text>
                            <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#047857', marginTop: 1 }}>
                              Sign in or register to add your delivery address and confirm your order.
                            </Text>
                          </View>
                        </View>
                      ) : null}

                      {/* Prominent Button to Step 2 */}
                      <TouchableOpacity
                        style={[styles.placeOrderBtn, { backgroundColor: '#15803d', marginTop: 4, paddingVertical: 14, borderRadius: RADIUS.md }]}
                        activeOpacity={0.88}
                        onPress={() => {
                          tap();
                          if (!user) {
                            router.push('/(auth)/login?redirect=/shop' as any);
                            return;
                          }
                          setCheckoutStep(2);
                        }}
                      >
                        <Text style={[styles.placeOrderBtnText, { fontSize: 15, fontFamily: FONT.extraBold }]}>
                          {user ? 'Proceed to Select Address & Payment ➔' : 'Sign In / Register to Checkout ➔'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : (
                  /* 📍 & 💳 STEP 2 PAGE: DELIVERY ADDRESS, PAYMENT & ORDER CONFIRMATION */
                  <View style={[styles.checkoutBox, premiumShadow('#0f172a', 'md'), { backgroundColor: '#ffffff', borderRadius: RADIUS.lg, padding: 16, borderWidth: 1.5, borderColor: '#cbd5e1', gap: 16 }]}>
                    {/* Checkout Header Banner */}
                    <View style={{ backgroundColor: '#15803d', borderRadius: 10, padding: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Ionicons name="location" size={22} color="#ffffff" />
                        <View>
                          <Text style={{ fontSize: 14, fontFamily: FONT.extraBold, color: '#ffffff' }}>⚡ Checkout</Text>
                          <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: '#dcfce7' }}>Select Address & Payment Mode</Text>
                        </View>
                      </View>
                      <TouchableOpacity
                        style={{ backgroundColor: '#ffffff22', paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.pill }}
                        onPress={() => { tap(); setActiveSubTab('CATALOG'); }}
                      >
                        <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#ffffff' }}>← Products</Text>
                      </TouchableOpacity>
                    </View>

                    {/* 📍 STEP 1 IN PAGE 2: DELIVERY ADDRESS SELECTION */}
                    <View style={{ backgroundColor: '#f8fafc', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#e2e8f0', gap: 8 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#cbd5e1', paddingBottom: 6 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: '#15803d', alignItems: 'center', justifyContent: 'center' }}>
                            <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: '#ffffff' }}>1</Text>
                          </View>
                          <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#0f172a' }}>📍 Select Delivery Address</Text>
                        </View>
                        <TouchableOpacity onPress={() => handleOpenEditAddressModal(null)}>
                          <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#15803d' }}>+ Add New</Text>
                        </TouchableOpacity>
                      </View>

                      {savedAddresses.length > 0 ? (
                        <View style={{ gap: 8 }}>
                          {savedAddresses.map((addr) => {
                            const isSelected = selectedAddressId === addr.id;
                            return (
                              <TouchableOpacity
                                key={addr.id}
                                style={{
                                  flexDirection: 'row',
                                  alignItems: 'flex-start',
                                  gap: 10,
                                  padding: 10,
                                  borderRadius: RADIUS.md,
                                  borderWidth: 1.5,
                                  borderColor: isSelected ? '#15803d' : '#cbd5e1',
                                  backgroundColor: isSelected ? '#f0fdf4' : '#ffffff',
                                }}
                                onPress={() => {
                                  setSelectedAddressId(addr.id);
                                  setDeliveryAddress(composeAddress(addr));
                                }}
                              >
                                <Ionicons
                                  name={isSelected ? 'checkmark-circle' : 'ellipse-outline'}
                                  size={20}
                                  color={isSelected ? '#15803d' : '#94a3b8'}
                                  style={{ marginTop: 2 }}
                                />
                                <View style={{ flex: 1 }}>
                                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                    <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: isSelected ? '#15803d' : '#0f172a' }}>
                                      🏷️ {addr.tag || 'Address'}
                                    </Text>
                                    {addr.isDefault && (
                                      <View style={{ backgroundColor: '#fef3c7', borderWidth: 1, borderColor: '#fcd34d', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 4 }}>
                                        <Text style={{ fontSize: 9, fontFamily: FONT.extraBold, color: '#b45309' }}>⭐ DEFAULT</Text>
                                      </View>
                                    )}
                                    {isSelected && (
                                      <View style={{ backgroundColor: '#dcfce7', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 4 }}>
                                        <Text style={{ fontSize: 9, fontFamily: FONT.extraBold, color: '#15803d' }}>SELECTED</Text>
                                      </View>
                                    )}
                                  </View>
                                  <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: '#334155', marginTop: 2, lineHeight: 16 }}>
                                    {composeAddress(addr)}
                                  </Text>
                                  {!addr.isDefault && (
                                    <TouchableOpacity
                                      style={{ marginTop: 6, alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.pill, backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: '#cbd5e1' }}
                                      onPress={async (e) => {
                                        e.stopPropagation();
                                        tap();
                                        await setDefaultAddressMutation.mutateAsync(addr.id);
                                        setSelectedAddressId(addr.id);
                                        setDeliveryAddress(composeAddress(addr));
                                      }}
                                    >
                                      <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#0369a1' }}>⭐ Set as Default</Text>
                                    </TouchableOpacity>
                                  )}
                                </View>
                                <TouchableOpacity
                                  style={{ padding: 4 }}
                                  onPress={(e) => {
                                    e.stopPropagation();
                                    handleOpenEditAddressModal(addr);
                                  }}
                                >
                                  <Ionicons name="pencil" size={16} color={isSelected ? '#15803d' : '#64748b'} />
                                </TouchableOpacity>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      ) : (
                        <View style={{ padding: 14, backgroundColor: '#fef2f2', borderRadius: 8, borderWidth: 1.5, borderColor: '#fca5a5', gap: 8 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Ionicons name="alert-circle" size={18} color="#dc2626" />
                            <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: '#991b1b' }}>No Delivery Address Added</Text>
                          </View>
                          <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: '#7f1d1d' }}>
                            Please add a delivery address to place your order.
                          </Text>
                          <TouchableOpacity
                            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, paddingHorizontal: 14, backgroundColor: '#15803d', borderRadius: 6, marginTop: 4 }}
                            onPress={() => handleOpenEditAddressModal(null)}
                          >
                            <Ionicons name="add-circle" size={18} color="#ffffff" />
                            <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#ffffff' }}>Add Delivery Address Now</Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>

                    {/* 💳 STEP 2 IN PAGE 2: SELECT PAYMENT MODE */}
                    <View style={{ backgroundColor: '#f8fafc', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#e2e8f0', gap: 10 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: '#4338ca', alignItems: 'center', justifyContent: 'center' }}>
                          <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: '#ffffff' }}>2</Text>
                        </View>
                        <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#0f172a' }}>💳 Select Payment Mode *</Text>
                      </View>

                      <View style={{ flexDirection: 'column', gap: 8 }}>
                        {onlinePayEnabled && (
                          <TouchableOpacity
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 10,
                              padding: 12,
                              borderRadius: RADIUS.md,
                              borderWidth: 1.5,
                              borderColor: paymentMethod === 'ONLINE' ? '#6366f1' : '#cbd5e1',
                              backgroundColor: paymentMethod === 'ONLINE' ? '#eeef2' : '#ffffff',
                            }}
                            onPress={() => setPaymentMethod('ONLINE')}
                          >
                            <Ionicons name={paymentMethod === 'ONLINE' ? 'checkmark-circle' : 'ellipse-outline'} size={20} color={paymentMethod === 'ONLINE' ? '#6366f1' : '#94a3b8'} />
                            <View style={{ flex: 1 }}>
                              <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: paymentMethod === 'ONLINE' ? '#4338ca' : '#0f172a' }}>
                                💳 Online Payment Gateway (Cashfree / Debit Card / Netbanking)
                              </Text>
                              <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#64748b', marginTop: 1 }}>
                                Automatic online checkout via integrated payment gateway.
                              </Text>
                            </View>
                          </TouchableOpacity>
                        )}

                        {codEnabled && (
                          <TouchableOpacity
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 10,
                              padding: 12,
                              borderRadius: RADIUS.md,
                              borderWidth: 1.5,
                              borderColor: paymentMethod === 'COD' ? '#16a34a' : '#cbd5e1',
                              backgroundColor: paymentMethod === 'COD' ? '#f0fdf4' : '#ffffff',
                            }}
                            onPress={() => setPaymentMethod('COD')}
                          >
                            <Ionicons name={paymentMethod === 'COD' ? 'checkmark-circle' : 'ellipse-outline'} size={20} color={paymentMethod === 'COD' ? '#16a34a' : '#94a3b8'} />
                            <View style={{ flex: 1 }}>
                              <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: paymentMethod === 'COD' ? '#15803d' : '#0f172a' }}>
                                📦 Cash on Delivery
                              </Text>
                              <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#64748b', marginTop: 1 }}>
                                Pay in cash when order arrives at your village doorstep.
                              </Text>
                            </View>
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>

                    {/* 💳 Wallet Balance Deduction Toggle */}
                    {myWalletBal > 0 && (
                      <TouchableOpacity
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 12,
                          padding: 14,
                          borderRadius: RADIUS.md,
                          borderWidth: 1.5,
                          borderColor: useWalletBalance ? '#7c3aed' : '#e2e8f0',
                          backgroundColor: useWalletBalance ? '#f5f3ff' : '#ffffff',
                          marginBottom: 6,
                        }}
                        onPress={() => setUseWalletBalance(!useWalletBalance)}
                        activeOpacity={0.8}
                      >
                        <Ionicons
                          name={useWalletBalance ? 'checkmark-circle' : 'ellipse-outline'}
                          size={22}
                          color={useWalletBalance ? '#7c3aed' : '#94a3b8'}
                        />
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: useWalletBalance ? '#5b21b6' : '#0f172a' }}>
                            Use Wallet Balance (Max 10% of Bill)
                          </Text>
                          <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#64748b', marginTop: 1 }}>
                            Available: ₹{myWalletBal.toLocaleString('en-IN')} • Only up to 10% (₹{maxWalletForBill.toLocaleString('en-IN')}) can be used in a single billing
                          </Text>
                        </View>
                      </TouchableOpacity>
                    )}

                    {/* Total Amount Summary Bar */}
                    {useWalletBalance && walletDeduction > 0 && (
                      <View style={{ backgroundColor: '#f5f3ff', borderRadius: 8, padding: 10, borderWidth: 1, borderColor: '#ddd6fe', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <Text style={{ fontFamily: FONT.bold, fontSize: 12.5, color: '#6d28d9' }}>💜 Wallet Balance Applied:</Text>
                        <Text style={{ fontFamily: FONT.extraBold, fontSize: 14, color: '#6d28d9' }}>-₹{walletDeduction.toLocaleString('en-IN')}</Text>
                      </View>
                    )}
                    <View style={{ backgroundColor: '#ffffff', borderRadius: 10, padding: 12, borderWidth: 1.5, borderColor: '#bbf7d0', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={{ fontFamily: FONT.extraBold, fontSize: 14, color: '#0f172a' }}>Total Amount Payable:</Text>
                      <Text style={{ fontFamily: FONT.extraBold, fontSize: 20, color: '#15803d' }}>
                        ₹{finalPayableAmount.toLocaleString('en-IN')}
                      </Text>
                    </View>

                    {/* Helper Banner */}
                    <View style={{ backgroundColor: '#fffbebe6', borderRadius: 8, padding: 8, borderWidth: 1, borderColor: '#fef3c7', flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Ionicons name="information-circle" size={16} color="#b45309" />
                      <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#92400e', flex: 1 }}>
                        {paymentMethod === 'DIRECT_QR'
                          ? '👇 Tap button below to scan QR code and confirm order.'
                          : paymentMethod === 'ONLINE'
                          ? '👇 Tap button below to open Online Payment Gateway.'
                          : '👇 Tap button below to place your Cash on Delivery order.'}
                      </Text>
                    </View>

                    {/* Statutory & Payment Gateway Legal Consent */}
                    <View style={{ backgroundColor: '#f8fafc', borderRadius: RADIUS.md, padding: 10, borderWidth: 1, borderColor: '#cbd5e1', marginBottom: 8 }}>
                      <Text style={{ fontSize: 11, lineHeight: 16, color: '#475569' }}>
                        By placing this order with <Text style={{ fontWeight: '700', color: '#0f172a' }}>FARMSKING TECHNOLOGIES PRIVATE LIMITED</Text>, you agree to our{' '}
                        <Text
                          style={{ color: '#059669', fontWeight: '700', textDecorationLine: 'underline' }}
                          onPress={() => {
                            setLegalPolicyType('TERMS_OF_SERVICE');
                            setLegalModalVisible(true);
                          }}
                        >
                          Terms of Service
                        </Text>
                        ,{' '}
                        <Text
                          style={{ color: '#059669', fontWeight: '700', textDecorationLine: 'underline' }}
                          onPress={() => {
                            setLegalPolicyType('REFUND_POLICY');
                            setLegalModalVisible(true);
                          }}
                        >
                          Refund Policy
                        </Text>{' '}
                        (5–7 working days gateway refunds), and{' '}
                        <Text
                          style={{ color: '#059669', fontWeight: '700', textDecorationLine: 'underline' }}
                          onPress={() => {
                            setLegalPolicyType('SHIPPING_POLICY');
                            setLegalModalVisible(true);
                          }}
                        >
                          Shipping Policy
                        </Text>.
                      </Text>
                    </View>

                    {/* Actions Row */}
                    <View style={{ flexDirection: 'row', gap: 10 }}>
                      <TouchableOpacity
                        style={{ flex: 1, backgroundColor: '#f1f5f9', borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center', paddingVertical: 14, borderWidth: 1, borderColor: '#cbd5e1' }}
                        onPress={() => { tap(); setActiveSubTab('CATALOG'); }}
                      >
                        <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#475569' }}>← Back</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[styles.placeOrderBtn, { flex: 2.5, backgroundColor: '#15803d', paddingVertical: 14, borderRadius: RADIUS.md }]}
                        activeOpacity={0.88}
                        onPress={() => {
                          if (savedAddresses.length === 0 || !deliveryAddress.trim()) {
                            setCheckoutError('Please add a delivery address before confirming your order.');
                            handleOpenEditAddressModal(null);
                            return;
                          }
                          setCheckoutError(null);
                          if (finalPayableAmount === 0) {
                            handlePlaceOrderDirect();
                          } else if (paymentMethod === 'DIRECT_QR') {
                            setIsQrPaymentModalOpen(true);
                          } else {
                            handlePlaceOrderDirect();
                          }
                        }}
                      >
                        <Text style={[styles.placeOrderBtnText, { fontSize: 14, fontFamily: FONT.extraBold }]}>
                          {finalPayableAmount === 0
                            ? '🎉 Confirm Order with Wallet (₹0 Payable)'
                            : paymentMethod === 'DIRECT_QR'
                            ? `📱 Scan QR & Confirm (₹${finalPayableAmount.toLocaleString('en-IN')})`
                            : paymentMethod === 'ONLINE'
                            ? `💳 Pay Online (₹${finalPayableAmount.toLocaleString('en-IN')})`
                            : `📦 Confirm COD Order (₹${finalPayableAmount.toLocaleString('en-IN')})`}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )
              )}
            </View>
          ) : (
            <View style={{ padding: isCompactStore ? 12 : SPACING.md, gap: 8, paddingBottom: 140, maxWidth: 960, width: '100%', alignSelf: 'center' }}>
              {/* 📦 COMPACT COLLAPSIBLE MY ORDERS SUB-TAB UI */}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: isDark ? 'rgba(255,255,255,0.08)' : '#e2e8f0', paddingBottom: 8 }}>
                <Text style={[styles.tableHeaderTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>My Orders ({myOrders?.length ?? 0})</Text>
              </View>

              {isLoadingMyOrders ? (
                <ActivityIndicator color="#15803d" style={{ marginTop: 20 }} />
              ) : !myOrders || myOrders.length === 0 ? (
                <View style={styles.emptyCenter}>
                  <Ionicons name="receipt-outline" size={44} color="#cbd5e1" />
                  <Text style={[styles.emptyText, { fontSize: 13.5, fontFamily: FONT.bold, color: '#475569' }]}>No orders yet</Text>
                  <TouchableOpacity
                    style={{ marginTop: 10, backgroundColor: '#15803d', paddingHorizontal: 16, paddingVertical: 8, borderRadius: RADIUS.md }}
                    onPress={() => { tap(); setActiveSubTab('CATALOG'); }}
                  >
                    <Text style={{ color: '#ffffff', fontFamily: FONT.bold, fontSize: 12.5 }}>Browse Products</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                myOrders.map((order) => {
                  const statusMeta = ORDER_STATUS_META[order.status] || { label: order.status, bg: '#f1f5f9', color: '#334155' };
                  const canCancel = order.status === 'PLACED';
                  const isExpanded = Boolean(expandedOrderIds[order.id]);
                  const totalQty = order.items.reduce((sum, i) => sum + Number(i.quantity || 1), 0);
                  const dateLabel = new Date((order as any).createdAt || (order as any).date || Date.now()).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
                  const deliveryAddress = (order as any).deliveryAddress as string | undefined;

                  return (
                    <View
                      key={order.id}
                      style={[
                        premiumShadow('#0f172a', 'sm'),
                        {
                          backgroundColor: isDark ? colors.cardBg : '#ffffff',
                          borderRadius: 12,
                          paddingHorizontal: 12,
                          paddingVertical: 10,
                          borderWidth: 1,
                          borderColor: isDark ? colors.cardBorder : '#e2e8f0',
                          width: '100%',
                          overflow: 'hidden',
                        },
                      ]}
                    >
                      <TouchableOpacity
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, width: '100%' }}
                        activeOpacity={0.8}
                        onPress={() => {
                          tap();
                          setExpandedOrderIds((prev) => ({ ...prev, [order.id]: !prev[order.id] }));
                        }}
                      >
                        <View style={{ width: 32, height: 32, borderRadius: 9, backgroundColor: isDark ? 'rgba(16,185,129,0.15)' : '#f0fdf4', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: isDark ? 'rgba(16,185,129,0.3)' : '#bbf7d0', flexShrink: 0 }}>
                          <Ionicons name="receipt-outline" size={16} color={isDark ? '#4ade80' : '#15803d'} />
                        </View>
                        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                          <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: isDark ? '#ffffff' : '#0f172a' }} numberOfLines={1} ellipsizeMode="tail">
                            {order.orderNumber}
                          </Text>
                          <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#64748b' }} numberOfLines={1} ellipsizeMode="tail">
                            {dateLabel} · {totalQty} {totalQty === 1 ? 'item' : 'items'}
                          </Text>
                        </View>
                        <View style={{ alignItems: 'flex-end', gap: 4, flexShrink: 0 }}>
                          <Text style={{ fontSize: 13.5, fontFamily: FONT.extraBold, color: isDark ? '#4ade80' : '#15803d' }} numberOfLines={1}>
                            ₹{Number(order.totalAmount).toLocaleString('en-IN')}
                          </Text>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                            <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: RADIUS.pill, backgroundColor: statusMeta.bg }}>
                              <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: statusMeta.color }} numberOfLines={1}>{statusMeta.label}</Text>
                            </View>
                            <Ionicons name={isExpanded ? 'chevron-up' : 'chevron-down'} size={14} color="#64748b" />
                          </View>
                        </View>
                      </TouchableOpacity>

                      {isExpanded && (
                        <View style={{ marginTop: 9, paddingTop: 8, borderTopWidth: 1, borderTopColor: isDark ? 'rgba(255,255,255,0.08)' : '#f1f5f9', gap: 6 }}>
                          <View style={{ gap: 3 }}>
                            {order.items.map((i, idx) => (
                              <View key={`${order.id}-${idx}`} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                                <Text style={{ flex: 1, minWidth: 0, fontSize: 11.5, fontFamily: FONT.medium, color: isDark ? '#cbd5e1' : '#334155' }} numberOfLines={1} ellipsizeMode="tail">
                                  • {i.productName}
                                </Text>
                                <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: isDark ? '#ffffff' : '#0f172a', flexShrink: 0 }}>
                                  ×{i.quantity}
                                </Text>
                              </View>
                            ))}
                          </View>

                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                            <Text style={{ fontSize: 11, fontFamily: FONT.semiBold, color: '#64748b' }}>
                              Pay: {order.paymentMode || 'COD'}
                            </Text>
                            {order.courierName ? (
                              <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#2563eb', flexShrink: 1 }} numberOfLines={1} ellipsizeMode="tail">
                                🚚 {order.courierName}{order.trackingId ? ` · ${order.trackingId}` : ''}
                              </Text>
                            ) : null}
                          </View>

                          {deliveryAddress ? (
                            <Text style={{ fontSize: 11, fontFamily: FONT.regular, color: '#64748b', lineHeight: 15 }} numberOfLines={2} ellipsizeMode="tail">
                              📍 {deliveryAddress}
                            </Text>
                          ) : null}

                          {canCancel && (
                            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 2 }}>
                              <TouchableOpacity
                                style={{ backgroundColor: '#fee2e2', paddingHorizontal: 11, paddingVertical: 5, borderRadius: RADIUS.pill }}
                                disabled={cancelOrder.isPending}
                                onPress={() => { tap(); cancelOrder.mutate(order.id); }}
                              >
                                <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#dc2626' }}>Cancel Order</Text>
                              </TouchableOpacity>
                            </View>
                          )}
                        </View>
                      )}
                    </View>
                  );
                })
              )}
            </View>
          )}
          </ScrollView>

          {/* Cart Bottom Checkout Banner */}
          {!isStoreComingSoon && itemCount > 0 && activeSubTab !== 'CHECKOUT' && (
            <TouchableOpacity
              style={styles.cartFooterBanner}
              activeOpacity={0.9}
              onPress={() => {
                tap();
                setActiveSubTab('CHECKOUT');
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={styles.cartFooterBadge}>
                  <Text style={styles.cartFooterBadgeText}>{itemCount}</Text>
                </View>
                <View>
                  <Text style={styles.cartFooterText}>{itemCount} Item{itemCount > 1 ? 's' : ''} in Cart</Text>
                  <Text style={styles.cartFooterSub}>Total: ₹{finalPayableAmount.toLocaleString('en-IN')}</Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Text style={styles.cartFooterAction}>Proceed to Checkout</Text>
                <Ionicons name="arrow-forward" size={16} color="#ffffff" />
              </View>
            </TouchableOpacity>
          )}
        </View>
      )}

      <LegalPoliciesModal
        visible={legalModalVisible}
        initialType={legalPolicyType}
        onClose={() => setLegalModalVisible(false)}
      />

      {/* 📱 DIRECT UPI QR CODE PAYMENT MODAL (WITH UTR INPUT) */}
      <Modal visible={isQrPaymentModalOpen} transparent animationType="fade" onRequestClose={() => setIsQrPaymentModalOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { alignItems: 'center', gap: 8 }]}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="qr-code" size={20} color="#0284c7" />
                <Text style={styles.modalTitle}>Direct UPI QR Payment</Text>
              </View>
              <TouchableOpacity onPress={() => setIsQrPaymentModalOpen(false)}>
                <Ionicons name="close-circle" size={22} color="#64748b" />
              </TouchableOpacity>
            </View>

            <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: '#64748b', textAlign: 'center' }}>
              Scan the QR Code below with Google Pay, Cashfree, Paytm or BHIM to pay:
            </Text>

            <View style={styles.qrBox}>
              <QRCode value={qrUpiLink} size={180} />
            </View>

            <Text style={{ fontSize: 22, fontFamily: FONT.extraBold, color: '#0d9488' }}>
              ₹{finalPayableAmount.toLocaleString('en-IN')}
            </Text>

            {/* UPI ID Badge & Copy Button */}
            <View style={styles.upiCopyBadge}>
              <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#334155' }}>
                UPI ID: {activeShopUpiId}
              </Text>
              <TouchableOpacity onPress={handleCopyUpiId} style={styles.copyBtn}>
                <Ionicons name={copiedUpi ? 'checkmark' : 'copy'} size={12} color="#ffffff" />
                <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#ffffff' }}>
                  {copiedUpi ? 'Copied!' : 'Copy UPI'}
                </Text>
              </TouchableOpacity>
            </View>

            {/* UTR Transaction ID Entry */}
            <View style={{ width: '100%', gap: 4, marginTop: 4 }}>
              <Text style={styles.inputLabel}>Enter 12-Digit UTR / Transaction Reference ID *</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="e.g. 329182938102"
                keyboardType="numeric"
                value={utrTransactionId}
                onChangeText={setUtrTransactionId}
              />
            </View>

            {checkoutError ? <Text style={styles.errorText}>{checkoutError}</Text> : null}

            <TouchableOpacity
              style={[styles.modalSubmitBtn, { width: '100%', backgroundColor: '#0d9488' }]}
              disabled={createOrder.isPending}
              onPress={handlePlaceOrderDirect}
            >
              {createOrder.isPending ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text style={styles.modalSubmitText}>✅ Verify Payment & Place Order</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Add New SKU Product Modal */}
      <Modal visible={isAddProductModalOpen} transparent animationType="fade" onRequestClose={() => setIsAddProductModalOpen(false)}>
        <View style={styles.modalOverlay}>
          {(isPrimaryCategoryDropdownOpen || isSubCategoryDropdownOpen || isBrandDropdownOpen || isBuilderUnitDropdownOpen) && (
            <Pressable
              style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, zIndex: 150 }}
              onPress={() => {
                setIsPrimaryCategoryDropdownOpen(false);
                setIsSubCategoryDropdownOpen(false);
                setIsBrandDropdownOpen(false);
                setIsBuilderUnitDropdownOpen(false);
              }}
            />
          )}

          <View style={[styles.modalContent, { width: '95%', maxWidth: 580, padding: 14, zIndex: 200 }]}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, paddingRight: 10 }}>
                <Ionicons name={editingProduct ? "create" : "add-circle"} size={20} color="#0284c7" />
                <Text style={styles.modalTitle} numberOfLines={1}>
                  {editingProduct ? `Edit SKU: ${editingProduct.name}` : 'Add Product SKU (Multiple Photos & Specs)'}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setIsAddProductModalOpen(false)}>
                <Ionicons name="close-circle" size={22} color="#64748b" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 540 }} nestedScrollEnabled showsVerticalScrollIndicator={false}>
              {/* 0. Product Type Checkboxes (Agriculture / Gardening can combine; Food is exclusive) */}
              <View style={{ marginBottom: 12, gap: 6 }}>
                <Text style={styles.inputLabel}>Product Type * (Food cannot mix with Farm or Garden)</Text>
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  {([
                    { key: 'FARM', label: 'Agriculture (Farm)', icon: 'leaf-outline' },
                    { key: 'GARDEN', label: 'Gardening', icon: 'flower-outline' },
                    { key: 'FOOD', label: 'Food Only', icon: 'nutrition-outline' },
                  ] as const).map((opt) => {
                    const checked = newUsageTypes.includes(opt.key);
                    const activeColor = opt.key === 'FOOD' ? '#b45309' : opt.key === 'GARDEN' ? '#059669' : '#15803d';
                    return (
                      <TouchableOpacity
                        key={opt.key}
                        activeOpacity={0.85}
                        onPress={() => {
                          tap();
                          toggleUsageType(opt.key);
                        }}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 6,
                          paddingHorizontal: 11,
                          paddingVertical: 8,
                          borderRadius: 10,
                          borderWidth: 1.5,
                          borderColor: checked ? activeColor : '#cbd5e1',
                          backgroundColor: checked ? (opt.key === 'FOOD' ? '#fef3c7' : '#dcfce7') : '#ffffff',
                        }}
                      >
                        <Ionicons
                          name={checked ? 'checkbox' : 'square-outline'}
                          size={16}
                          color={checked ? activeColor : '#64748b'}
                        />
                        <Text
                          style={{
                            fontSize: 12,
                            fontFamily: FONT.bold,
                            color: checked ? activeColor : '#334155',
                          }}
                        >
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* 1. Primary Category & Sub-Category Side-by-Side Dropdown Selection */}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'flex-start', marginBottom: 12, position: 'relative', zIndex: 200 }}>
                {/* Primary Category Dropdown */}
                <View style={{ flex: 1.2, minWidth: 160, gap: 4, position: 'relative' }}>
                  <Text style={styles.inputLabel}>1. Select Primary Category *</Text>
                  {(() => {
                    const catList = [
                      { key: 'Seeds', icon: '🌾', label: 'Seeds' },
                      { key: 'Fertilizers', icon: '🧪', label: 'Fertilizers & Chemicals' },
                      { key: 'Live Plants & Nursery', icon: '🪴', label: 'Live Plants & Nursery' },
                      { key: 'Bio & Organics', icon: '🌿', label: 'Bio & Organics' },
                      { key: 'Farmer Made Foods', icon: '👨‍🌾', label: 'Farmer Made Foods' },
                      { key: 'Farmer Plan & Coupons', icon: '🎟️', label: 'Deals & VIP Coupons' },
                    ];
                    const currentCatObj = catList?.find(c => c.key === newCategory) || catList[0];
                    return (
                      <View style={{ position: 'relative' }}>
                        <TouchableOpacity
                          style={[
                            styles.modalInput,
                            {
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              paddingRight: 8,
                              backgroundColor: '#ffffff',
                              borderColor: isPrimaryCategoryDropdownOpen ? '#166534' : '#cbd5e1',
                              borderWidth: 1.5,
                            },
                          ]}
                          activeOpacity={0.85}
                          onPress={() => {
                            tap();
                            setIsPrimaryCategoryDropdownOpen(!isPrimaryCategoryDropdownOpen);
                            setIsSubCategoryDropdownOpen(false);
                          }}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                            <Text style={{ fontSize: 14 }}>{currentCatObj.icon}</Text>
                            <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#0f172a' }} numberOfLines={1}>
                              {currentCatObj.label}
                            </Text>
                          </View>
                          <Ionicons name={isPrimaryCategoryDropdownOpen ? "chevron-up" : "chevron-down"} size={16} color="#166534" />
                        </TouchableOpacity>

                        {isPrimaryCategoryDropdownOpen && (
                          <View
                            style={{
                              position: Platform.OS === 'web' ? 'absolute' : 'relative',
                              top: Platform.OS === 'web' ? 48 : 4,
                              left: 0,
                              right: 0,
                              backgroundColor: '#ffffff',
                              borderRadius: RADIUS.md,
                              borderWidth: 1.5,
                              borderColor: '#166534',
                              maxHeight: 220,
                              zIndex: 999,
                              ...premiumShadow('#0f172a', 'md'),
                            }}
                          >
                            <ScrollView nestedScrollEnabled showsVerticalScrollIndicator={true} style={{ maxHeight: 215 }}>
                              {catList.map((cat) => {
                                const isSelected = newCategory === cat.key;
                                const isFood = cat.key === 'Farmer Made Foods' || cat.key === 'Natural Farmer Foods';
                                return (
                                  <TouchableOpacity
                                    key={cat.key}
                                    style={{
                                      paddingHorizontal: 10,
                                      paddingVertical: 9,
                                      backgroundColor: isSelected ? '#f0fdf4' : '#ffffff',
                                      borderBottomWidth: 0.5,
                                      borderBottomColor: '#f1f5f9',
                                      flexDirection: 'row',
                                      alignItems: 'center',
                                      justifyContent: 'space-between',
                                    }}
                                    onPress={() => {
                                      tap();
                                      setNewCategory(cat.key);
                                      setNewSubCategory(CATEGORY_TREE[cat.key]?.[0] || 'General');
                                      setIsFarmerMadeProduct(isFood);
                                      setIsPrimaryCategoryDropdownOpen(false);
                                    }}
                                  >
                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                                      <Text style={{ fontSize: 14 }}>{cat.icon}</Text>
                                      <Text style={{ fontSize: 11.5, fontFamily: isSelected ? FONT.bold : FONT.medium, color: isSelected ? '#166534' : '#334155' }} numberOfLines={1}>
                                        {cat.label}
                                      </Text>
                                    </View>
                                    {isSelected && <Ionicons name="checkmark-circle" size={14} color="#166534" />}
                                  </TouchableOpacity>
                                );
                              })}
                            </ScrollView>
                          </View>
                        )}
                      </View>
                    );
                  })()}
                </View>

                {/* Sub-Category Dropdown (Optional) */}
                <View style={{ flex: 1, minWidth: 140, gap: 4, position: 'relative' }}>
                  <Text style={styles.inputLabel}>Sub-Category (Optional)</Text>
                  <TouchableOpacity
                    style={[
                      styles.modalInput,
                      {
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        paddingRight: 8,
                        backgroundColor: '#ffffff',
                        borderColor: isSubCategoryDropdownOpen ? '#4338ca' : '#cbd5e1',
                        borderWidth: 1.5,
                      },
                    ]}
                    activeOpacity={0.85}
                    onPress={() => {
                      tap();
                      setIsSubCategoryDropdownOpen(!isSubCategoryDropdownOpen);
                      setIsPrimaryCategoryDropdownOpen(false);
                      setIsBrandDropdownOpen(false);
                    }}
                  >
                    <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: newSubCategory ? '#4338ca' : '#64748b' }} numberOfLines={1}>
                      {newSubCategory || '-- None (Select Optional) --'}
                    </Text>
                    <Ionicons name={isSubCategoryDropdownOpen ? "chevron-up" : "chevron-down"} size={16} color="#4338ca" />
                  </TouchableOpacity>

                  {/* Sub-Category Dropdown List */}
                  {isSubCategoryDropdownOpen && (
                    <View
                      style={{
                        position: Platform.OS === 'web' ? 'absolute' : 'relative',
                        top: Platform.OS === 'web' ? 48 : 4,
                        left: 0,
                        right: 0,
                        backgroundColor: '#ffffff',
                        borderRadius: RADIUS.md,
                        borderWidth: 1.5,
                        borderColor: '#4338ca',
                        maxHeight: 210,
                        zIndex: 999,
                        ...premiumShadow('#0f172a', 'md'),
                      }}
                    >
                      <ScrollView nestedScrollEnabled showsVerticalScrollIndicator={true} style={{ maxHeight: 200 }}>
                        {['-- None (Clear Sub-Category) --', ...(CATEGORY_TREE[newCategory] || ['General'])].map((sub) => {
                          const isNoneOpt = sub === '-- None (Clear Sub-Category) --';
                          const isSel = isNoneOpt ? !newSubCategory : newSubCategory === sub;
                          return (
                            <TouchableOpacity
                              key={sub}
                              style={{
                                paddingHorizontal: 10,
                                paddingVertical: 8,
                                borderBottomWidth: 1,
                                borderBottomColor: '#f1f5f9',
                                backgroundColor: isSel ? '#e0e7ff' : '#ffffff',
                                flexDirection: 'row',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                              }}
                              onPress={() => {
                                tap();
                                setNewSubCategory(isNoneOpt ? '' : sub);
                                setIsSubCategoryDropdownOpen(false);
                              }}
                            >
                              <Text style={{ fontSize: 11.5, fontFamily: isSel ? FONT.bold : FONT.medium, color: isNoneOpt ? '#dc2626' : isSel ? '#4338ca' : '#334155' }}>
                                {sub}
                              </Text>
                              {isSel && <Ionicons name="checkmark-circle" size={14} color={isNoneOpt ? '#dc2626' : '#4338ca'} />}
                            </TouchableOpacity>
                          );
                        })}
                      </ScrollView>
                    </View>
                  )}
                </View>
              </View>

              {/* 📷 Multiple Product Photos Section */}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, marginBottom: 4 }}>
                <Text style={styles.inputLabel}>2. Product Photos *</Text>
                <TouchableOpacity
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 5,
                    backgroundColor: '#e0f2fe',
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: RADIUS.pill,
                    borderWidth: 1,
                    borderColor: '#7dd3fc',
                  }}
                  onPress={handleBrowseImage}
                  disabled={isBrowsingImage}
                >
                  {isBrowsingImage ? (
                    <ActivityIndicator color="#0284c7" size="small" />
                  ) : (
                    <>
                      <Ionicons name="images" size={14} color="#0284c7" />
                      <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#0369a1' }}>
                        + Add Multiple Photos ({newProductImages.length})
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>


              {newProductImages.length > 0 && (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 6 }}>
                    {newProductImages.map((imgUri, index) => {
                      const isPrimary = index === 0;
                      return (
                        <TouchableOpacity
                          key={index}
                          activeOpacity={0.8}
                          style={{ position: 'relative' }}
                          onPress={() => {
                            tap();
                            const reordered = [imgUri, ...newProductImages.filter((_, i) => i !== index)];
                            setNewProductImages(reordered);
                            setNewImageUrl(imgUri);
                          }}
                        >
                          <Image
                            source={{ uri: imgUri }}
                            style={{
                              width: 75,
                              height: 75,
                              borderRadius: 8,
                              borderWidth: isPrimary ? 2.5 : 1,
                              borderColor: isPrimary ? '#16a34a' : '#cbd5e1',
                            }}
                            resizeMode="cover"
                          />
                          <TouchableOpacity
                            style={{
                              position: 'absolute',
                              top: -4,
                              right: -4,
                              backgroundColor: '#dc2626',
                              borderRadius: 10,
                              width: 20,
                              height: 20,
                              alignItems: 'center',
                              justifyContent: 'center',
                              zIndex: 10,
                            }}
                            onPress={() => {
                              const remaining = newProductImages.filter((_, i) => i !== index);
                              setNewProductImages(remaining);
                              if (newImageUrl === imgUri) setNewImageUrl(remaining[0] || '');
                            }}
                          >
                            <Ionicons name="close" size={12} color="#ffffff" />
                          </TouchableOpacity>

                          {isPrimary ? (
                            <View style={{ position: 'absolute', bottom: 2, left: 2, right: 2, backgroundColor: '#16a34a', borderRadius: 4, paddingVertical: 1 }}>
                              <Text style={{ fontSize: 8, fontFamily: FONT.extraBold, color: '#ffffff', textAlign: 'center' }}>⭐ PRIMARY</Text>
                            </View>
                          ) : (
                            <View style={{ position: 'absolute', bottom: 2, left: 2, right: 2, backgroundColor: 'rgba(15, 23, 42, 0.75)', borderRadius: 4, paddingVertical: 1 }}>
                              <Text style={{ fontSize: 7.5, fontFamily: FONT.bold, color: '#ffffff', textAlign: 'center' }}>Set Primary</Text>
                            </View>
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                )}

              {/* 🏷️ Product Title & Brand Manufacturer Dropdown Row */}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'flex-start', marginVertical: 2, zIndex: 100 }}>
                <View style={{ flex: 1.5, minWidth: 180, gap: 4 }}>
                  <Text style={styles.inputLabel}>2. Product Title *</Text>
                  <TextInput
                    style={styles.modalInput}
                    placeholder="e.g. Syngenta Virtako Insecticide"
                    value={newProductName}
                    onChangeText={setNewProductName}
                  />
                </View>

                <View style={{ flex: 1, minWidth: 140, gap: 4, position: 'relative' }}>
                  <Text style={styles.inputLabel}>Brand Manufacturer (Optional)</Text>
                  <TouchableOpacity
                    style={[
                      styles.modalInput,
                      {
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        paddingRight: 8,
                        backgroundColor: '#ffffff',
                        borderColor: isBrandDropdownOpen ? '#0284c7' : '#cbd5e1',
                        borderWidth: 1.5,
                      },
                    ]}
                    activeOpacity={0.85}
                    onPress={() => {
                      tap();
                      setIsBrandDropdownOpen(!isBrandDropdownOpen);
                      setIsPrimaryCategoryDropdownOpen(false);
                      setIsSubCategoryDropdownOpen(false);
                    }}
                  >
                    <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: newBrand ? '#0f172a' : '#64748b' }} numberOfLines={1}>
                      {newBrand || '-- None (Select Optional) --'}
                    </Text>
                    <Ionicons name={isBrandDropdownOpen ? "chevron-up" : "chevron-down"} size={16} color="#0284c7" />
                  </TouchableOpacity>

                  {/* Brand Selector Dropdown List */}
                  {isBrandDropdownOpen && (
                    <View
                      style={{
                        position: Platform.OS === 'web' ? 'absolute' : 'relative',
                        top: Platform.OS === 'web' ? 60 : 4,
                        left: 0,
                        right: 0,
                        backgroundColor: '#ffffff',
                        borderRadius: RADIUS.md,
                        borderWidth: 1.5,
                        borderColor: '#0284c7',
                        maxHeight: 180,
                        zIndex: 999,
                        ...premiumShadow('#0f172a', 'md'),
                      }}
                    >
                      <ScrollView nestedScrollEnabled showsVerticalScrollIndicator={true} style={{ maxHeight: 175 }}>
                        {['-- None (Clear Brand) --', ...BRANDS_LIST.filter(b => !b.includes('Select Brand'))].map((b) => {
                          const isNoneOpt = b === '-- None (Clear Brand) --';
                          const isSel = isNoneOpt ? !newBrand : newBrand === b;
                          return (
                            <TouchableOpacity
                              key={b}
                              style={{
                                paddingHorizontal: 10,
                                paddingVertical: 8,
                                borderBottomWidth: 1,
                                borderBottomColor: '#f1f5f9',
                                backgroundColor: isSel ? '#f0f9ff' : '#ffffff',
                                flexDirection: 'row',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                              }}
                              onPress={() => {
                                tap();
                                setNewBrand(isNoneOpt ? '' : b);
                                setIsBrandDropdownOpen(false);
                              }}
                            >
                              <Text style={{ fontSize: 12, fontFamily: isSel ? FONT.bold : FONT.medium, color: isNoneOpt ? '#dc2626' : isSel ? '#0284c7' : '#334155' }}>
                                {b}
                              </Text>
                              {isSel && <Ionicons name="checkmark-circle" size={14} color={isNoneOpt ? '#dc2626' : '#0284c7'} />}
                            </TouchableOpacity>
                          );
                        })}
                      </ScrollView>
                    </View>
                  )}
                </View>
              </View>





              {/* 👨‍🌾 1. FARMER MADE FOODS PRODUCT FORM & PURITY CHECKBOXES */}
              <View style={{ marginVertical: 6, gap: 6 }}>
                <TouchableOpacity
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: isFarmerMadeProduct ? '#dcfce7' : '#f8fafc',
                    padding: 10,
                    borderRadius: RADIUS.md,
                    borderWidth: 1.5,
                    borderColor: isFarmerMadeProduct ? '#166534' : '#cbd5e1',
                  }}
                  activeOpacity={0.85}
                  onPress={() => {
                    tap();
                    setIsFarmerMadeProduct(!isFarmerMadeProduct);
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Ionicons
                      name={isFarmerMadeProduct ? "checkbox" : "square-outline"}
                      size={20}
                      color={isFarmerMadeProduct ? "#15803d" : "#64748b"}
                    />
                    <View>
                      <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: isFarmerMadeProduct ? "#14532d" : "#334155" }}>
                        🌿 100% Pure Natural Farmer Product
                      </Text>
                      <Text style={{ fontSize: 10, fontFamily: FONT.medium, color: '#64748b' }}>
                        Enable 100% Purity Guarantee, Producer Name, & Chemical-Free Badge
                      </Text>
                    </View>
                  </View>
                  <View style={{ backgroundColor: isFarmerMadeProduct ? '#15803d' : '#cbd5e1', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12 }}>
                    <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: isFarmerMadeProduct ? '#ffffff' : '#475569' }}>
                      {isFarmerMadeProduct ? 'ON' : 'OFF'}
                    </Text>
                  </View>
                </TouchableOpacity>

                {(isFarmerMadeProduct || newCategory === 'Farmer Made Foods' || newCategory === 'Natural Farmer Foods') && (
                  <View style={{ backgroundColor: '#f0fdf4', padding: 12, borderRadius: RADIUS.md, borderWidth: 1.5, borderColor: '#86efac', gap: 10 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderBottomWidth: 1, borderBottomColor: '#bbf7d0', paddingBottom: 6 }}>
                      <Text style={{ fontSize: 16 }}>👨‍🌾</Text>
                      <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#14532d' }}>
                        Farmer Made Foods & Purity Details
                      </Text>
                      <View style={{ backgroundColor: '#166534', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, marginLeft: 'auto' }}>
                        <Text style={{ fontSize: 9, fontFamily: FONT.extraBold, color: '#ffffff' }}>100% PURE GUARANTEE</Text>
                      </View>
                    </View>

                    <View style={{ gap: 4 }}>
                      <Text style={[styles.inputLabel, { color: '#166534' }]}>Farmer Producer / Creator Name *</Text>
                      <TextInput
                        style={[styles.modalInput, { backgroundColor: '#ffffff', borderColor: '#86efac' }]}
                        placeholder="e.g. Sardar Gurdev Singh (Village Makhu)"
                        placeholderTextColor="#94a3b8"
                        value={farmerProducerName}
                        onChangeText={setFarmerProducerName}
                      />
                    </View>

                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <View style={{ flex: 1, gap: 4 }}>
                        <Text style={[styles.inputLabel, { color: '#166534' }]}>Harvest / Batch Date</Text>
                        <TextInput
                          style={[styles.modalInput, { backgroundColor: '#ffffff', borderColor: '#86efac' }]}
                          placeholder="e.g. August 2026 Batch"
                          placeholderTextColor="#94a3b8"
                          value={harvestBatchDate}
                          onChangeText={setHarvestBatchDate}
                        />
                      </View>

                      <View style={{ flex: 1, gap: 4 }}>
                        <Text style={[styles.inputLabel, { color: '#166534' }]}>Processing Method</Text>
                        <TextInput
                          style={[styles.modalInput, { backgroundColor: '#ffffff', borderColor: '#86efac' }]}
                          placeholder="e.g. Cold-Pressed / Desi Kohlu"
                          placeholderTextColor="#94a3b8"
                          value={processingMethod}
                          onChangeText={setProcessingMethod}
                        />
                      </View>
                    </View>

                    <View style={{ gap: 4 }}>
                      <Text style={[styles.inputLabel, { color: '#166534' }]}>Purity Guarantee Badges (Click to ON / OFF):</Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 2 }}>
                        {[
                          '100% Natural',
                          'Chemical-Free',
                          'Organic',
                          'No Preservatives',
                          'Lab Tested Purity',
                          'Pure Desi A2',
                        ].map((opt) => {
                          const isSelected = purityGuarantee
                            ? purityGuarantee.toLowerCase().includes(opt.toLowerCase())
                            : false;
                          return (
                            <TouchableOpacity
                              key={opt}
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 5,
                                paddingHorizontal: 10,
                                paddingVertical: 6,
                                borderRadius: RADIUS.md,
                                borderWidth: 1.5,
                                borderColor: isSelected ? '#15803d' : '#cbd5e1',
                                backgroundColor: isSelected ? '#dcfce7' : '#ffffff',
                              }}
                              onPress={() => {
                                tap();
                                let parts = purityGuarantee
                                  ? purityGuarantee.split('·').map((s) => s.trim()).filter(Boolean)
                                  : [];
                                const exists = parts.some((p) => p.toLowerCase() === opt.toLowerCase());
                                if (exists) {
                                  parts = parts.filter((p) => p.toLowerCase() !== opt.toLowerCase());
                                } else {
                                  parts.push(opt);
                                }
                                setPurityGuarantee(parts.join(' · '));
                              }}
                            >
                              <Ionicons
                                name={isSelected ? 'checkbox' : 'square-outline'}
                                size={16}
                                color={isSelected ? '#15803d' : '#64748b'}
                              />
                              <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: isSelected ? '#14532d' : '#334155' }}>
                                {opt}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>
                  </View>
                )}
              </View>

              {/* 🪴 2. LIVE PLANTS & NURSERY FORM */}
              {newCategory === 'Live Plants & Nursery' && (
                <View style={{ backgroundColor: '#f0fdf4', padding: 12, borderRadius: RADIUS.md, borderWidth: 1.5, borderColor: '#86efac', gap: 10, marginVertical: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderBottomWidth: 1, borderBottomColor: '#bbf7d0', paddingBottom: 6 }}>
                    <Text style={{ fontSize: 16 }}>🪴</Text>
                    <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#166534' }}>
                      Live Plants & Nursery Botanical Details
                    </Text>
                    <View style={{ backgroundColor: '#15803d', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, marginLeft: 'auto' }}>
                      <Text style={{ fontSize: 9, fontFamily: FONT.extraBold, color: '#ffffff' }}>PLANT FORM</Text>
                    </View>
                  </View>

                  <View style={{ gap: 4 }}>
                    <Text style={[styles.inputLabel, { color: '#166534' }]}>Botanical / Variety Name *</Text>
                    <TextInput
                      style={[styles.modalInput, { backgroundColor: '#ffffff', borderColor: '#86efac' }]}
                      placeholder="e.g. Sansevieria Trifasciata / Marigold Hybrid / Tulsi"
                      placeholderTextColor="#94a3b8"
                      value={plantBotanicalName}
                      onChangeText={setPlantBotanicalName}
                    />
                  </View>

                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={[styles.inputLabel, { color: '#166534' }]}>Pot / Root-Ball Size</Text>
                      <TextInput
                        style={[styles.modalInput, { backgroundColor: '#ffffff', borderColor: '#86efac' }]}
                        placeholder="e.g. 6 Inch Pot / Root Ball"
                        placeholderTextColor="#94a3b8"
                        value={plantPotSize}
                        onChangeText={setPlantPotSize}
                      />
                    </View>

                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={[styles.inputLabel, { color: '#166534' }]}>Sunlight & Care Instructions</Text>
                      <TextInput
                        style={[styles.modalInput, { backgroundColor: '#ffffff', borderColor: '#86efac' }]}
                        placeholder="e.g. Moderate Sunlight, Water Twice Weekly"
                        placeholderTextColor="#94a3b8"
                        value={plantSunlightCare}
                        onChangeText={setPlantSunlightCare}
                      />
                    </View>
                  </View>
                </View>
              )}



              {/* 🧪 2. FERTILIZERS & CHEMICALS FORM */}
              {(newCategory === 'Fertilizers' || newCategory === 'Fertilizers & Chemicals' || newCategory === 'Crop Protection') && (
                <View style={{ backgroundColor: '#fff7ed', padding: 12, borderRadius: RADIUS.md, borderWidth: 1.5, borderColor: '#fdba74', gap: 10, marginVertical: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderBottomWidth: 1, borderBottomColor: '#ffedd5', paddingBottom: 6 }}>
                    <Text style={{ fontSize: 16 }}>🧪</Text>
                    <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#c2410c' }}>
                      Fertilizers & Chemicals Required Details
                    </Text>
                    <View style={{ backgroundColor: '#ea580c', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, marginLeft: 'auto' }}>
                      <Text style={{ fontSize: 9, fontFamily: FONT.extraBold, color: '#ffffff' }}>FERTILIZER FORM</Text>
                    </View>
                  </View>

                  <View style={{ gap: 4 }}>
                    <Text style={[styles.inputLabel, { color: '#c2410c' }]}>Active Technical Ingredient / NPK Ratio *</Text>
                    <TextInput
                      style={[styles.modalInput, { backgroundColor: '#ffffff', borderColor: '#fdba74' }]}
                      placeholder="e.g. NPK 19:19:19 / Chlorpyrifos 50% EC / Urea 46% N"
                      placeholderTextColor="#94a3b8"
                      value={chemicalActiveIngredient}
                      onChangeText={setChemicalActiveIngredient}
                    />
                  </View>



                  <View style={{ gap: 4 }}>
                    <Text style={[styles.inputLabel, { color: '#c2410c' }]}>Technical Chemical Formula / Active Composition</Text>
                    <TextInput
                      style={[styles.modalInput, { backgroundColor: '#ffffff', borderColor: '#fdba74' }]}
                      placeholder="e.g. Chlorantraniliprole 18.5% SC"
                      placeholderTextColor="#94a3b8"
                      value={newTechnicalFormula}
                      onChangeText={setNewTechnicalFormula}
                    />
                  </View>

                  <View style={{ gap: 4 }}>
                    <Text style={[styles.inputLabel, { color: '#c2410c' }]}>Recommended Dosage & Application Instructions</Text>
                    <TextInput
                      style={[styles.modalInput, { backgroundColor: '#ffffff', borderColor: '#fdba74' }]}
                      placeholder="e.g. 60 ml per acre in 150-200 Litres water. Spray during pest emergence."
                      placeholderTextColor="#94a3b8"
                      value={newDosageInstructions}
                      onChangeText={setNewDosageInstructions}
                    />
                  </View>
                </View>
              )}
              {newCategory === 'Bio & Organics' && (
                <View style={{ backgroundColor: '#f0fdf4', padding: 12, borderRadius: RADIUS.md, borderWidth: 1.5, borderColor: '#86efac', gap: 10, marginVertical: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderBottomWidth: 1, borderBottomColor: '#bbf7d0', paddingBottom: 6 }}>
                    <Text style={{ fontSize: 16 }}>🌿</Text>
                    <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#166534' }}>
                      Bio-Inputs & Organics Required Details
                    </Text>
                    <View style={{ backgroundColor: '#15803d', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, marginLeft: 'auto' }}>
                      <Text style={{ fontSize: 9, fontFamily: FONT.extraBold, color: '#ffffff' }}>ORGANIC FORM</Text>
                    </View>
                  </View>

                  <View style={{ gap: 4 }}>
                    <Text style={[styles.inputLabel, { color: '#166534' }]}>Botanical Source / Bio-Organism *</Text>
                    <TextInput
                      style={[styles.modalInput, { backgroundColor: '#ffffff', borderColor: '#86efac' }]}
                      placeholder="e.g. Neem Seed Kernel Extract (10000 PPM) / Trichoderma Viride"
                      placeholderTextColor="#94a3b8"
                      value={bioBotanicalSource}
                      onChangeText={setBioBotanicalSource}
                    />
                  </View>

                  <View style={{ gap: 4 }}>
                    <Text style={[styles.inputLabel, { color: '#166534' }]}>Organic Standard</Text>
                    <TextInput
                      style={[styles.modalInput, { backgroundColor: '#ffffff', borderColor: '#86efac' }]}
                      placeholder="e.g. NPOP Certified Organic Inputs / EcoCert Approved"
                      placeholderTextColor="#94a3b8"
                      value={bioCertificationStandard}
                      onChangeText={setBioCertificationStandard}
                    />
                  </View>

                  <View style={{ gap: 4 }}>
                    <Text style={[styles.inputLabel, { color: '#166534' }]}>Recommended Dosage & Application Instructions</Text>
                    <TextInput
                      style={[styles.modalInput, { backgroundColor: '#ffffff', borderColor: '#86efac' }]}
                      placeholder="e.g. 2-3 ml per Litre of water. Apply every 15 days."
                      placeholderTextColor="#94a3b8"
                      value={newDosageInstructions}
                      onChangeText={setNewDosageInstructions}
                    />
                  </View>
                </View>
              )}

              {/* 🌾 5. SEEDS & VARIETY FORM */}
              {newCategory === 'Seeds' && (
                <View style={{ backgroundColor: '#fefce8', padding: 12, borderRadius: RADIUS.md, borderWidth: 1.5, borderColor: '#fde047', gap: 10, marginVertical: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderBottomWidth: 1, borderBottomColor: '#fef08a', paddingBottom: 6 }}>
                    <Text style={{ fontSize: 16 }}>🌾</Text>
                    <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#854d0e' }}>
                      Seeds & Crop Variety Required Details
                    </Text>
                    <View style={{ backgroundColor: '#ca8a04', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, marginLeft: 'auto' }}>
                      <Text style={{ fontSize: 9, fontFamily: FONT.extraBold, color: '#ffffff' }}>SEEDS FORM</Text>
                    </View>
                  </View>

                  <View style={{ gap: 4 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Text style={[styles.inputLabel, { color: '#854d0e' }]}>Seed Variety Name *</Text>
                      <TouchableOpacity
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 5,
                          paddingHorizontal: 8,
                          paddingVertical: 3,
                          borderRadius: RADIUS.sm,
                          backgroundColor: isSeedHybrid ? '#fef3c7' : '#ffffff',
                          borderWidth: 1.5,
                          borderColor: isSeedHybrid ? '#ca8a04' : '#cbd5e1',
                        }}
                        onPress={() => {
                          tap();
                          setIsSeedHybrid(!isSeedHybrid);
                        }}
                      >
                        <Ionicons
                          name={isSeedHybrid ? 'checkbox' : 'square-outline'}
                          size={15}
                          color={isSeedHybrid ? '#ca8a04' : '#64748b'}
                        />
                        <Text style={{ fontSize: 11, fontFamily: isSeedHybrid ? FONT.bold : FONT.medium, color: isSeedHybrid ? '#854d0e' : '#475569' }}>
                          Hybrid
                        </Text>
                      </TouchableOpacity>
                    </View>
                    <TextInput
                      style={[styles.modalInput, { backgroundColor: '#ffffff', borderColor: '#fde047' }]}
                      placeholder="e.g. PB-1121 Basmati Paddy / HD-3086 Wheat"
                      placeholderTextColor="#94a3b8"
                      value={seedVarietyName}
                      onChangeText={setSeedVarietyName}
                    />
                  </View>

                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={[styles.inputLabel, { color: '#854d0e' }]}>Aprox. Germination Rate (%)</Text>
                      <TextInput
                        style={[styles.modalInput, { backgroundColor: '#ffffff', borderColor: '#fde047' }]}
                        placeholder="e.g. 98% Aprox. Germination Rate"
                        placeholderTextColor="#94a3b8"
                        value={seedGerminationRate}
                        onChangeText={setSeedGerminationRate}
                      />
                    </View>

                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={[styles.inputLabel, { color: '#854d0e' }]}>Aprox. Maturity Days</Text>
                      <TextInput
                        style={[styles.modalInput, { backgroundColor: '#ffffff', borderColor: '#fde047' }]}
                        placeholder="e.g. 120 - 130 Days"
                        placeholderTextColor="#94a3b8"
                        value={seedMaturityDays}
                        onChangeText={setSeedMaturityDays}
                      />
                    </View>
                  </View>
                </View>
              )}

              {/* 🎟️ 6. DEALS & VIP COUPONS FORM */}
              {newCategory === 'Farmer Plan & Coupons' && (
                <View style={{ backgroundColor: '#fffbeb', padding: 12, borderRadius: RADIUS.md, borderWidth: 1.5, borderColor: '#fcd34d', gap: 10, marginVertical: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderBottomWidth: 1, borderBottomColor: '#fef3c7', paddingBottom: 6 }}>
                    <Text style={{ fontSize: 16 }}>🎟️</Text>
                    <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#78350f' }}>
                      Deals & VIP Pass Coupon Required Details
                    </Text>
                    <View style={{ backgroundColor: '#d97706', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, marginLeft: 'auto' }}>
                      <Text style={{ fontSize: 9, fontFamily: FONT.extraBold, color: '#ffffff' }}>COUPON FORM</Text>
                    </View>
                  </View>

                  <View style={{ gap: 4 }}>
                    <Text style={[styles.inputLabel, { color: '#78350f' }]}>Coupon Benefit / Pass Value *</Text>
                    <TextInput
                      style={[styles.modalInput, { backgroundColor: '#ffffff', borderColor: '#fcd34d' }]}
                      placeholder="e.g. Flat ₹500 Off / 10% Extra Cashback"
                      placeholderTextColor="#94a3b8"
                      value={couponPassValue}
                      onChangeText={setCouponPassValue}
                    />
                  </View>

                  <View style={{ gap: 4 }}>
                    <Text style={[styles.inputLabel, { color: '#78350f' }]}>Validity Period</Text>
                    <TextInput
                      style={[styles.modalInput, { backgroundColor: '#ffffff', borderColor: '#fcd34d' }]}
                      placeholder="e.g. Valid for 1 Year from Purchase Date"
                      placeholderTextColor="#94a3b8"
                      value={couponValidityPeriod}
                      onChangeText={setCouponValidityPeriod}
                    />
                  </View>
                </View>
              )}



              {/* 🏷️ Dynamic Pack Size Variant Format Builder & List Manager */}
              <View style={{ backgroundColor: '#fffbeb', borderRadius: RADIUS.md, padding: 12, borderWidth: 1.5, borderColor: '#fcd34d', gap: 10, marginVertical: 6, zIndex: isBuilderUnitDropdownOpen ? 999 : 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#fef3c7', paddingBottom: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={{ fontSize: 16 }}>🏷️</Text>
                    <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#78350f' }}>
                      {editingVariantKey ? `✏️ Edit Variant Format: ${editingVariantKey}` : '1. Add / Format New Pack Size Variant'}
                    </Text>
                  </View>
                  {editingVariantKey && (
                    <TouchableOpacity
                      onPress={() => {
                        tap();
                        setEditingVariantKey(null);
                        setBuilderVal('');
                        setBuilderUnit('');
                        setBuilderMrp('');
                        setBuilderSelling('');
                        setBuilderStock('');
                        setBuilderSku('');
                      }}
                      style={{ backgroundColor: '#fee2e2', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 4 }}
                    >
                      <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#dc2626' }}>Cancel Edit</Text>
                    </TouchableOpacity>
                  )}
                </View>

                {/* Single Row Form: Value, Unit, MRP, Offer, Stock, SKU */}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexDirection: 'row', gap: 6, minWidth: '100%', alignItems: 'flex-start', paddingBottom: 6 }}>
                  {/* 1. Value */}
                  <View style={{ width: 68, gap: 2 }}>
                    <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: '#78350f' }} numberOfLines={1}>Value *</Text>
                    <TextInput
                      style={[styles.modalInput, { height: 34, fontSize: 11, paddingHorizontal: 6, backgroundColor: '#ffffff', borderColor: '#fcd34d' }]}
                      placeholder="e.g. 500"
                      value={builderVal}
                      onChangeText={(text) => {
                        setBuilderVal(text);
                        const bPart = (newBrand && newBrand.trim() !== '' && newBrand !== 'Select Brand')
                          ? newBrand.trim().charAt(0).toUpperCase() + '-'
                          : '';
                        const cPart = newCategory ? newCategory.trim().charAt(0).toUpperCase() : '';
                        const tPart = newProductName
                          ? newProductName.trim().split(/\s+/).filter(Boolean).map(w => w.charAt(0)).join('').toUpperCase()
                          : '';
                        const mPart = text.trim();
                        setBuilderSku(`${bPart}${cPart}${tPart}${mPart}`);
                      }}
                    />
                  </View>

                  {/* 2. Unit */}
                  <View style={{ width: 82, gap: 2, position: 'relative', zIndex: 999 }}>
                    <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: '#78350f' }} numberOfLines={1}>Unit *</Text>
                    <TouchableOpacity
                      style={[
                        styles.modalInput,
                        {
                          height: 34,
                          paddingHorizontal: 6,
                          backgroundColor: '#ffffff',
                          borderColor: isBuilderUnitDropdownOpen ? '#b45309' : '#fcd34d',
                          borderWidth: 1.5,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        },
                      ]}
                      activeOpacity={0.85}
                      onPress={() => {
                        tap();
                        setIsBuilderUnitDropdownOpen(!isBuilderUnitDropdownOpen);
                        setIsPrimaryCategoryDropdownOpen(false);
                        setIsSubCategoryDropdownOpen(false);
                        setIsBrandDropdownOpen(false);
                      }}
                    >
                      <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#78350f' }} numberOfLines={1}>
                        {builderUnit || 'Unit'}
                      </Text>
                      <Ionicons name={isBuilderUnitDropdownOpen ? "chevron-up" : "chevron-down"} size={14} color="#b45309" />
                    </TouchableOpacity>

                    <Modal
                      visible={isBuilderUnitDropdownOpen}
                      transparent
                      animationType="fade"
                      onRequestClose={() => {
                        setIsBuilderUnitDropdownOpen(false);
                        setUnitSearchQuery('');
                      }}
                    >
                      <TouchableOpacity
                        style={{
                          flex: 1,
                          backgroundColor: 'rgba(15, 23, 42, 0.45)',
                          justifyContent: 'center',
                          alignItems: 'center',
                          padding: 20,
                        }}
                        activeOpacity={1}
                        onPress={() => {
                          setIsBuilderUnitDropdownOpen(false);
                          setUnitSearchQuery('');
                        }}
                      >
                        <TouchableOpacity
                          activeOpacity={1}
                          style={{
                            width: '90%',
                            maxWidth: 340,
                            backgroundColor: '#ffffff',
                            borderRadius: 16,
                            borderWidth: 1.5,
                            borderColor: '#b45309',
                            padding: 14,
                            maxHeight: 400,
                            gap: 10,
                            ...premiumShadow('#0f172a', 'lg'),
                          }}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#f1f5f9', paddingBottom: 8 }}>
                            <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: '#78350f' }}>
                              📐 Select Measurement Unit
                            </Text>
                            <TouchableOpacity
                              onPress={() => {
                                tap();
                                setIsBuilderUnitDropdownOpen(false);
                                setUnitSearchQuery('');
                              }}
                            >
                              <Ionicons name="close-circle" size={22} color="#64748b" />
                            </TouchableOpacity>
                          </View>

                          <TextInput
                            style={{
                              height: 38,
                              paddingHorizontal: 10,
                              fontSize: 12,
                              fontFamily: FONT.medium,
                              backgroundColor: '#f8fafc',
                              borderRadius: 8,
                              borderWidth: 1,
                              borderColor: '#cbd5e1',
                              color: '#0f172a',
                            }}
                            placeholder="🔍 Search unit (e.g. Kg, Litre, Box, Acre)..."
                            placeholderTextColor="#94a3b8"
                            value={unitSearchQuery}
                            onChangeText={setUnitSearchQuery}
                          />

                          <ScrollView nestedScrollEnabled showsVerticalScrollIndicator={true} style={{ maxHeight: 260 }}>
                            {filteredBuilderUnits.map((u: string) => {
                              const isSel = builderUnit.toLowerCase() === u.toLowerCase();
                              return (
                                <TouchableOpacity
                                  key={u}
                                  style={{
                                    paddingHorizontal: 12,
                                    paddingVertical: 10,
                                    backgroundColor: isSel ? '#fef3c7' : '#ffffff',
                                    borderRadius: 8,
                                    marginBottom: 4,
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    borderWidth: isSel ? 1 : 0,
                                    borderColor: '#f59e0b',
                                  }}
                                  onPress={() => {
                                    tap();
                                    setBuilderUnit(u);
                                    setIsBuilderUnitDropdownOpen(false);
                                    setUnitSearchQuery('');
                                  }}
                                >
                                  <Text style={{ fontSize: 12.5, fontFamily: isSel ? FONT.bold : FONT.medium, color: isSel ? '#b45309' : '#1e293b' }}>
                                    {u}
                                  </Text>
                                  {isSel && <Ionicons name="checkmark-circle" size={16} color="#b45309" />}
                                </TouchableOpacity>
                              );
                            })}

                            {filteredBuilderUnits.length === 0 && unitSearchQuery.trim() !== '' && (
                              <TouchableOpacity
                                style={{ padding: 12, backgroundColor: '#eff6ff', borderRadius: 8, marginTop: 4, alignItems: 'center' }}
                                onPress={() => {
                                  tap();
                                  setBuilderUnit(unitSearchQuery.trim());
                                  setIsBuilderUnitDropdownOpen(false);
                                  setUnitSearchQuery('');
                                }}
                              >
                                <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#0284c7' }}>
                                  + Use custom unit "{unitSearchQuery.trim()}"
                                </Text>
                              </TouchableOpacity>
                            )}
                          </ScrollView>
                        </TouchableOpacity>
                      </TouchableOpacity>
                    </Modal>
                  </View>

                  {/* 3. MRP */}
                  <View style={{ width: 64, gap: 2 }}>
                    <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: '#475569' }} numberOfLines={1}>MRP (₹)</Text>
                    <TextInput
                      style={[styles.modalInput, { height: 34, fontSize: 11, paddingHorizontal: 6, backgroundColor: '#ffffff' }]}
                      placeholder="600"
                      keyboardType="numeric"
                      value={builderMrp}
                      onChangeText={setBuilderMrp}
                    />
                  </View>

                  {/* 4. Selling */}
                  <View style={{ width: 68, gap: 2 }}>
                    <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: '#dc2626' }} numberOfLines={1}>Offer (₹) *</Text>
                    <TextInput
                      style={[styles.modalInput, { height: 34, fontSize: 11, paddingHorizontal: 6, backgroundColor: '#ffffff', borderColor: '#fca5a5' }]}
                      placeholder="500"
                      keyboardType="numeric"
                      value={builderSelling}
                      onChangeText={setBuilderSelling}
                    />
                  </View>

                  {/* 5. Stock */}
                  <View style={{ width: 58, gap: 2 }}>
                    <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: '#15803d' }} numberOfLines={1}>Stock *</Text>
                    <TextInput
                      style={[styles.modalInput, { height: 34, fontSize: 11, paddingHorizontal: 6, backgroundColor: '#ffffff', borderColor: '#86efac' }]}
                      placeholder="50"
                      keyboardType="numeric"
                      value={builderStock}
                      onChangeText={setBuilderStock}
                    />
                  </View>

                  {/* 6. SKU */}
                  <View style={{ width: 92, gap: 2 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: '#0369a1' }} numberOfLines={1}>SKU</Text>
                      <TouchableOpacity
                        onPress={() => {
                          tap();
                          const bPart = (newBrand && newBrand.trim() !== '' && newBrand !== 'Select Brand')
                            ? newBrand.trim().charAt(0).toUpperCase() + '-'
                            : '';
                          const cPart = newCategory ? newCategory.trim().charAt(0).toUpperCase() : '';
                          const tPart = newProductName
                            ? newProductName.trim().split(/\s+/).filter(Boolean).map(w => w.charAt(0)).join('').toUpperCase()
                            : '';
                          const mPart = builderVal ? builderVal.trim() : '';
                          setBuilderSku(`${bPart}${cPart}${tPart}${mPart}`);
                        }}
                      >
                        <Text style={{ fontSize: 8, fontFamily: FONT.bold, color: '#0284c7' }}>⚡Auto</Text>
                      </TouchableOpacity>
                    </View>
                    <TextInput
                      style={[styles.modalInput, { height: 34, fontSize: 10.5, paddingHorizontal: 5, backgroundColor: '#ffffff', borderColor: '#bae6fd' }]}
                      placeholder="SKU"
                      value={builderSku}
                      onChangeText={setBuilderSku}
                    />
                  </View>
                </ScrollView>

                {/* Add to List Button */}
                <TouchableOpacity
                  style={{
                    backgroundColor: editingVariantKey ? '#0284c7' : '#b45309',
                    paddingVertical: 9,
                    borderRadius: RADIUS.md,
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexDirection: 'row',
                    gap: 6,
                    marginTop: 2,
                  }}
                  onPress={() => {
                    const trimmedVal = builderVal.trim();
                    if (!trimmedVal) {
                      showToastError('Please enter a measurement value (e.g. 1, 500, 250).', 'Missing Value');
                      return;
                    }
                    if (!builderSelling || Number(builderSelling) <= 0) {
                      showToastError('Please enter a valid Selling Offer Price (₹).', 'Invalid Price');
                      return;
                    }
                    const fullVariantName = `${trimmedVal} ${builderUnit.trim()}`.trim();

                    tap();
                    if (editingVariantKey) {
                      // Updating item in list
                      if (editingVariantKey !== fullVariantName) {
                        const updatedPackSizes = newPackSizes.map((s) => (s === editingVariantKey ? fullVariantName : s));
                        setNewPackSizes(updatedPackSizes);
                        const newMap = { ...variantDetailsMap };
                        delete newMap[editingVariantKey];
                        newMap[fullVariantName] = {
                          mrp: builderMrp || builderSelling,
                          sellingPrice: builderSelling,
                          stockQty: builderStock || '50',
                          sku: builderSku,
                        };
                        setVariantDetailsMap(newMap);
                        if (primaryVariant === editingVariantKey) setPrimaryVariant(fullVariantName);
                      } else {
                        setVariantDetailsMap((prev) => ({
                          ...prev,
                          [fullVariantName]: {
                            mrp: builderMrp || builderSelling,
                            sellingPrice: builderSelling,
                            stockQty: builderStock || '50',
                            sku: builderSku,
                          },
                        }));
                      }
                      setEditingVariantKey(null);
                    } else {
                      // Adding new item to list
                      if (!newPackSizes.includes(fullVariantName)) {
                        setNewPackSizes([...newPackSizes, fullVariantName]);
                      }
                      setVariantDetailsMap((prev) => ({
                        ...prev,
                        [fullVariantName]: {
                          mrp: builderMrp || builderSelling,
                          sellingPrice: builderSelling,
                          stockQty: builderStock || '50',
                          sku: builderSku,
                        },
                      }));
                      if (!primaryVariant) setPrimaryVariant(fullVariantName);
                    }

                    // Reset builder inputs
                    setBuilderVal('');
                    setBuilderUnit('');
                    setBuilderMrp('');
                    setBuilderSelling('');
                    setBuilderStock('');
                    setBuilderSku('');
                  }}
                >
                  <Ionicons name={editingVariantKey ? "checkmark-circle" : "add-circle"} size={16} color="#ffffff" />
                  <Text style={{ color: '#ffffff', fontSize: 12, fontFamily: FONT.bold }}>
                    {editingVariantKey ? `Update Variant (${editingVariantKey}) in List` : '+ Add Format to Variant List'}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* 📋 Active Variant List Single Card Table */}
              {newPackSizes.length > 0 && (
                <View
                  style={{
                    backgroundColor: '#ffffff',
                    borderRadius: RADIUS.md,
                    borderWidth: 1.5,
                    borderColor: '#fcd34d',
                    overflow: 'hidden',
                    marginVertical: 6,
                    ...premiumShadow('#0f172a', 'sm'),
                  }}
                >
                  {/* Card Header */}
                  <View style={{ backgroundColor: '#fffbeb', paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1.5, borderBottomColor: '#fde68a', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#78350f' }}>
                      🏷️ Mandatory Variant Details Table ({newPackSizes.length})
                    </Text>
                    <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#b45309' }}>
                      Tap ✏️ to Edit
                    </Text>
                  </View>

                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View style={{ minWidth: 480, width: '100%' }}>
                      {/* Table Header Row */}
                  <View style={{ flexDirection: 'row', backgroundColor: '#f8fafc', paddingVertical: 7, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: '#e2e8f0', alignItems: 'center' }}>
                    <Text style={{ flex: 1.2, fontSize: 9.5, fontFamily: FONT.extraBold, color: '#475569' }}>VARIANT</Text>
                    <Text style={{ flex: 0.9, fontSize: 9.5, fontFamily: FONT.extraBold, color: '#64748b', textAlign: 'center' }}>MRP</Text>
                    <Text style={{ flex: 1, fontSize: 9.5, fontFamily: FONT.extraBold, color: '#dc2626', textAlign: 'center' }}>OFFER</Text>
                    <Text style={{ flex: 0.9, fontSize: 9.5, fontFamily: FONT.extraBold, color: '#15803d', textAlign: 'center' }}>STOCK</Text>
                    <Text style={{ flex: 1.2, fontSize: 9.5, fontFamily: FONT.extraBold, color: '#0369a1', textAlign: 'center' }}>SKU</Text>
                    <Text style={{ flex: 1.1, fontSize: 9.5, fontFamily: FONT.extraBold, color: '#475569', textAlign: 'right' }}>ACTION</Text>
                  </View>

                  {/* Table Data Rows */}
                  {newPackSizes.map((sz, index) => {
                    const isPrimary = primaryVariant ? primaryVariant === sz : index === 0;
                    const vDetails = variantDetailsMap[sz] || {
                      mrp: newMrpPrice,
                      sellingPrice: newSellingPrice,
                      stockQty: newStockQty,
                      sku: '',
                    };
                    const vMrp = Number(vDetails.mrp || newMrpPrice);
                    const vSell = Number(vDetails.sellingPrice || newSellingPrice);
                    const vDisc = vMrp > vSell && vSell > 0 ? Math.round(((vMrp - vSell) / vMrp) * 100) : 0;

                    return (
                      <View
                        key={sz}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          paddingVertical: 8,
                          paddingHorizontal: 8,
                          backgroundColor: isPrimary ? '#fefce8' : (index % 2 === 0 ? '#ffffff' : '#f8fafc'),
                          borderBottomWidth: index === newPackSizes.length - 1 ? 0 : 1,
                          borderBottomColor: '#f1f5f9',
                        }}
                      >
                        {/* Variant Name & Main Badge */}
                        <View style={{ flex: 1.2, gap: 2 }}>
                          <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#0f172a' }} numberOfLines={1}>{sz}</Text>
                          {isPrimary && (
                            <View style={{ backgroundColor: '#d97706', paddingHorizontal: 4, paddingVertical: 1, borderRadius: 3, alignSelf: 'flex-start' }}>
                              <Text style={{ fontSize: 7.5, fontFamily: FONT.extraBold, color: '#ffffff' }}>⭐ MAIN</Text>
                            </View>
                          )}
                        </View>

                        {/* MRP */}
                        <Text style={{ flex: 0.9, fontSize: 11, fontFamily: FONT.medium, color: '#64748b', textAlign: 'center', textDecorationLine: vDisc > 0 ? 'line-through' : 'none' }}>
                          ₹{vDetails.mrp || '-'}
                        </Text>

                        {/* Selling Offer */}
                        <View style={{ flex: 1, alignItems: 'center' }}>
                          <Text style={{ fontSize: 11.5, fontFamily: FONT.extraBold, color: '#dc2626' }}>
                            ₹{vDetails.sellingPrice || '-'}
                          </Text>
                          {vDisc > 0 && (
                            <Text style={{ fontSize: 7.5, fontFamily: FONT.bold, color: '#16a34a' }}>{vDisc}% OFF</Text>
                          )}
                        </View>

                        {/* Stock Qty */}
                        <Text style={{ flex: 0.9, fontSize: 11, fontFamily: FONT.bold, color: '#16a34a', textAlign: 'center' }}>
                          {vDetails.stockQty || '0'}
                        </Text>

                        {/* SKU Code */}
                        <Text style={{ flex: 1.2, fontSize: 10, fontFamily: FONT.bold, color: '#0284c7', textAlign: 'center' }} numberOfLines={1}>
                          {vDetails.sku || '-'}
                        </Text>

                        {/* Action Buttons: Edit, Set Primary, Delete */}
                        <View style={{ flex: 1.1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4 }}>
                          {/* Edit */}
                          <TouchableOpacity
                            style={{ padding: 4, backgroundColor: '#e0f2fe', borderRadius: 4 }}
                            onPress={() => {
                              tap();
                              const v = variantDetailsMap[sz] || { mrp: newMrpPrice, sellingPrice: newSellingPrice, stockQty: newStockQty, sku: '' };
                              const trimmed = sz.trim();
                              const match = trimmed.match(/^([\d.]+)\s*(.*)$/);
                              let valPart = trimmed;
                              let unitPart = '';
                              if (match) {
                                valPart = match[1];
                                unitPart = match[2] || '';
                              } else {
                                const parts = trimmed.split(/\s+/);
                                valPart = parts[0] || trimmed;
                                unitPart = parts.slice(1).join(' ');
                              }
                              setBuilderVal(valPart);
                              setBuilderUnit(unitPart || newUnit || 'Pack');
                              setBuilderMrp(v.mrp || newMrpPrice);
                              setBuilderSelling(v.sellingPrice || newSellingPrice);
                              setBuilderStock(v.stockQty || newStockQty || '50');
                              setBuilderSku(v.sku || newSkuCode || '');
                              setEditingVariantKey(sz);
                            }}
                          >
                            <Ionicons name="pencil" size={12} color="#0284c7" />
                          </TouchableOpacity>

                          {/* Set Primary */}
                          <TouchableOpacity
                            style={{ padding: 4, backgroundColor: isPrimary ? '#fef08a' : '#f1f5f9', borderRadius: 4 }}
                            onPress={() => {
                              tap();
                              setPrimaryVariant(sz);
                            }}
                          >
                            <Ionicons name={isPrimary ? 'star' : 'star-outline'} size={12} color={isPrimary ? '#ca8a04' : '#64748b'} />
                          </TouchableOpacity>

                          {/* Delete */}
                          <TouchableOpacity
                            style={{ padding: 4, backgroundColor: '#fee2e2', borderRadius: 4 }}
                            onPress={() => {
                              tap();
                              setNewPackSizes(newPackSizes.filter((s) => s !== sz));
                              if (primaryVariant === sz) {
                                const remaining = newPackSizes.filter((s) => s !== sz);
                                setPrimaryVariant(remaining[0] || '');
                              }
                            }}
                          >
                            <Ionicons name="trash-outline" size={12} color="#dc2626" />
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })}
                    </View>
                  </ScrollView>
                </View>
              )}



              <Text style={styles.inputLabel}>GST Tax Rate</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginVertical: 2 }}>
                {GST_RATES.map((gst) => {
                  const selected = newGstRate === gst;
                  return (
                    <TouchableOpacity
                      key={gst}
                      style={[styles.filterChip, selected && { backgroundColor: '#15803d', borderColor: '#166534' }]}
                      onPress={() => setNewGstRate(gst)}
                    >
                      <Text style={[styles.filterChipText, selected && { color: '#ffffff' }]}>{gst}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>





              {/* 📝 Multiline Description */}
              <Text style={styles.inputLabel}>Detailed Product Description & Features *</Text>
              <TextInput
                style={[styles.modalInput, { minHeight: 80, textAlignVertical: 'top' }]}
                placeholder="Enter rich details, features, crop benefits, storage conditions, safety guidelines..."
                multiline
                numberOfLines={4}
                value={newProductDescription}
                onChangeText={setNewProductDescription}
              />

              {productError ? <Text style={styles.errorText}>{productError}</Text> : null}
            </ScrollView>

            <TouchableOpacity
              style={styles.modalSubmitBtn}
              disabled={createProduct.isPending}
              onPress={handleAddProduct}
            >
              {createProduct.isPending ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text style={styles.modalSubmitText}>+ Save & Publish Complete Product SKU</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* 📷 UPDATE PRODUCT PHOTO MODAL (BROWSE + AI SAMPLE GALLERY) */}
      {editingPhotoProduct && (
        <Modal visible transparent animationType="fade" onRequestClose={() => setEditingPhotoProduct(null)}>
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <View style={styles.modalHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="camera" size={20} color="#0284c7" />
                  <Text style={styles.modalTitle}>Update Photo: {editingPhotoProduct.name}</Text>
                </View>
                <TouchableOpacity onPress={() => setEditingPhotoProduct(null)}>
                  <Ionicons name="close-circle" size={22} color="#64748b" />
                </TouchableOpacity>
              </View>

              <ScrollView style={{ maxHeight: 380 }} nestedScrollEnabled showsVerticalScrollIndicator={false}>
                {/* 1. Device Image Browser */}
                <Text style={styles.inputLabel}>1. Browse Photo from Device Storage *</Text>
                <TouchableOpacity
                  style={styles.imageBrowseBtn}
                  onPress={handleBrowseImage}
                  disabled={isBrowsingImage}
                >
                  {isBrowsingImage ? (
                    <ActivityIndicator color="#0284c7" />
                  ) : (
                    <>
                      <Ionicons name="cloud-upload" size={24} color="#0284c7" />
                      <Text style={styles.imageBrowseText}>📁 Browse Image File from PC / Mobile</Text>
                    </>
                  )}
                </TouchableOpacity>

                {/* 2. Photo URL Input */}
                <Text style={styles.inputLabel}>2. Or Paste Photo URL</Text>
                <TextInput
                  style={styles.modalInput}
                  placeholder="https://example.com/photo.jpg"
                  value={updatePhotoUrl}
                  onChangeText={setUpdatePhotoUrl}
                />

                {/* Photo Preview */}
                {updatePhotoUrl ? (
                  <View style={{ alignItems: 'center', marginVertical: 10 }}>
                    <Text style={styles.inputLabel}>Current Preview:</Text>
                    <Image source={{ uri: updatePhotoUrl }} style={{ width: 100, height: 100, borderRadius: 10 }} resizeMode="cover" />
                  </View>
                ) : null}
              </ScrollView>

              <TouchableOpacity
                style={styles.modalSubmitBtn}
                disabled={updateProduct.isPending}
                onPress={async () => {
                  tap();
                  if (editingPhotoProduct && updatePhotoUrl) {
                    try {
                      await updateProduct.mutateAsync({
                        id: editingPhotoProduct.id,
                        payload: { imageUrl: updatePhotoUrl.trim() },
                      });
                      refetchProducts();
                    } catch (err) {
                      console.warn('Quick photo update failed:', err);
                    }
                  }
                  setEditingPhotoProduct(null);
                }}
              >
                {updateProduct.isPending ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <Text style={styles.modalSubmitText}>💾 Save & Apply Photo Update</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}

      {/* 🚚 DISPATCH ORDER MODAL */}
      {dispatchingOrder && (
        <Modal visible transparent animationType="fade" onRequestClose={() => setDispatchingOrder(null)}>
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <View style={styles.modalHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="cube" size={20} color="#0284c7" />
                  <Text style={styles.modalTitle}>Dispatch Order: {dispatchingOrder.orderNumber}</Text>
                </View>
                <TouchableOpacity onPress={() => setDispatchingOrder(null)}>
                  <Ionicons name="close-circle" size={22} color="#64748b" />
                </TouchableOpacity>
              </View>

              <Text style={styles.inputLabel}>Courier / Transport Partner Name *</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="e.g. Delhivery, BlueDart, India Post"
                value={courierNameInput}
                onChangeText={setCourierNameInput}
              />

              <Text style={styles.inputLabel}>Tracking ID / AWB Number (Optional)</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="e.g. 129381928301"
                value={trackingIdInput}
                onChangeText={setTrackingIdInput}
              />

              <TouchableOpacity
                style={[styles.modalSubmitBtn, { backgroundColor: '#0284c7' }]}
                disabled={dispatchOrderMutation.isPending}
                onPress={() => {
                  tap();
                  dispatchOrderMutation.mutate({
                    id: dispatchingOrder.id,
                    courierName: courierNameInput.trim() || 'Standard Delivery',
                    trackingId: trackingIdInput.trim() || undefined,
                  });
                  setDispatchingOrder(null);
                }}
              >
                {dispatchOrderMutation.isPending ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <Text style={styles.modalSubmitText}>🚚 Confirm Dispatch & Notify Customer</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}

      {/* 📄 OFFICIAL TAX INVOICE & SHIPPING SLIP MODAL */}
      {invoiceOrder && (
        <Modal visible transparent animationType="fade" onRequestClose={() => setInvoiceOrder(null)}>
          <View style={styles.modalOverlay}>
            <View style={[styles.modalContent, { maxWidth: 500, padding: 16 }]}>
              <View style={styles.modalHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <BrandLogo size={28} useFastBundledOnly={true} />
                  <Text style={styles.modalTitle}>Tax Invoice & Shipping Label</Text>
                </View>
                <TouchableOpacity onPress={() => setInvoiceOrder(null)}>
                  <Ionicons name="close-circle" size={24} color="#64748b" />
                </TouchableOpacity>
              </View>

              <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
                {/* Printable Invoice Header Box */}
                <View style={{ backgroundColor: '#f8fafc', padding: 12, borderRadius: RADIUS.md, borderWidth: 1, borderColor: '#cbd5e1', gap: 6 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ fontSize: 16, fontFamily: FONT.extraBold, color: '#15803d' }}>FarmsKing Official Store</Text>
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#475569' }}>INVOICE: #{invoiceOrder.orderNumber}</Text>
                  </View>

                  <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: '#64748b' }}>
                    CIN: U62013PB2026PTC070389 | FARMSKING TECHNOLOGIES PRIVATE LIMITED · 100% Certified Genuine Agri Products
                  </Text>
                </View>

                {/* Shipping & Billing Address Box */}
                <View style={{ flexDirection: 'row', gap: 10, marginVertical: 10 }}>
                  <View style={{ flex: 1, backgroundColor: '#f1f5f9', padding: 10, borderRadius: RADIUS.md, gap: 2 }}>
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#0f172a' }}>📍 SHIP TO (CUSTOMER):</Text>
                    <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#1e293b' }}>{(invoiceOrder as any).user?.name || 'Customer'}</Text>
                    <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#475569' }}>{(invoiceOrder as any).user?.phone || 'N/A'}</Text>
                    <Text style={{ fontSize: 10.5, fontFamily: FONT.regular, color: '#64748b' }}>{invoiceOrder.deliveryAddress || 'No address'}</Text>
                  </View>
                </View>

                {/* Items Table */}
                <View style={{ borderWidth: 1, borderColor: '#e2e8f0', borderRadius: RADIUS.md, overflow: 'hidden' }}>
                  <View style={{ flexDirection: 'row', backgroundColor: '#e2e8f0', paddingHorizontal: 10, paddingVertical: 6 }}>
                    <Text style={{ flex: 2, fontSize: 11, fontFamily: FONT.bold, color: '#334155' }}>Item Description</Text>
                    <Text style={{ flex: 1, fontSize: 11, fontFamily: FONT.bold, color: '#334155', textAlign: 'center' }}>Qty</Text>
                    <Text style={{ flex: 1, fontSize: 11, fontFamily: FONT.bold, color: '#334155', textAlign: 'right' }}>Total</Text>
                  </View>

                  {invoiceOrder.items.map((item, idx) => (
                    <View key={idx} style={{ flexDirection: 'row', paddingHorizontal: 10, paddingVertical: 8, borderTopWidth: idx > 0 ? 1 : 0, borderTopColor: '#f1f5f9' }}>
                      <Text style={{ flex: 2, fontSize: 11.5, fontFamily: FONT.medium, color: '#0f172a' }}>{item.productName}</Text>
                      <Text style={{ flex: 1, fontSize: 11.5, fontFamily: FONT.bold, color: '#334155', textAlign: 'center' }}>{item.quantity}</Text>
                      <Text style={{ flex: 1, fontSize: 11.5, fontFamily: FONT.extraBold, color: '#16a34a', textAlign: 'right' }}>
                        ₹{(Number(item.price) * item.quantity).toLocaleString('en-IN')}
                      </Text>
                    </View>
                  ))}
                </View>

                {/* Total Summary */}
                <View style={{ marginTop: 10, borderTopWidth: 1.5, borderTopColor: '#0f172a', paddingTop: 8, gap: 4 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: '#64748b' }}>Payment Mode:</Text>
                    <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#0f172a' }}>{invoiceOrder.paymentMode || 'COD'}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ fontSize: 14, fontFamily: FONT.extraBold, color: '#0f172a' }}>Grand Total (Inc. GST):</Text>
                    <Text style={{ fontSize: 16, fontFamily: FONT.extraBold, color: '#15803d' }}>₹{Number(invoiceOrder.totalAmount).toLocaleString('en-IN')}</Text>
                  </View>
                </View>
              </ScrollView>

              <TouchableOpacity
                style={[styles.modalSubmitBtn, { backgroundColor: '#15803d', marginTop: 10 }]}
                onPress={() => {
                  tap();
                  if (Platform.OS === 'web') window.print();
                  else Alert.alert('Print Invoice', 'Invoice sent to printer / PDF viewer');
                }}
              >
                <Ionicons name="print" size={16} color="#ffffff" />
                <Text style={styles.modalSubmitText}>🖨️ Print / Download Official Invoice PDF</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}

      {/* 📍 Edit Registered Address Modal */}
      <Modal visible={isEditAddressModalOpen} animationType="fade" transparent onRequestClose={() => setIsEditAddressModalOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 460, padding: 18, borderRadius: RADIUS.xl }]}>
            <View style={[styles.modalHeader, { paddingBottom: 8, marginBottom: 8 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="location-sharp" size={18} color="#15803d" />
                <Text style={[styles.modalTitle, { fontSize: 15 }]}>
                  {editingAddressItem ? 'Edit Registered Address' : 'Add Registered Address'}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setIsEditAddressModalOpen(false)} style={{ padding: 2 }}>
                <Ionicons name="close-circle" size={22} color="#64748b" />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 4 }} showsVerticalScrollIndicator={false} style={{ maxHeight: 480 }}>
              {/* Address Tag Selector */}
              <View style={{ flexDirection: 'row', gap: 6, marginBottom: 2 }}>
                {(['HOME', 'FARM', 'WORK'] as const).map((t) => (
                  <TouchableOpacity
                    key={t}
                    style={[
                      styles.filterChip,
                      { paddingVertical: 5, paddingHorizontal: 12 },
                      addrTag === t && { backgroundColor: '#15803d', borderColor: '#166534' },
                    ]}
                    onPress={() => { tap(); setAddrTag(t); }}
                  >
                    <Text style={[styles.filterChipText, { fontSize: 11 }, addrTag === t && { color: '#ffffff' }]}>
                      {t === 'HOME' ? '🏠 HOME' : t === 'FARM' ? '🌾 FARM' : '🏢 WORK'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Field 1: Recipient Full Name */}
              <View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={[styles.inputLabel, { fontSize: 11.5, marginBottom: 3 }]}>Recipient Full Name *</Text>
                  <Text style={{ fontSize: 9.5, fontFamily: FONT.medium, color: '#64748b' }}>Default: your name (editable)</Text>
                </View>
                <TextInput
                  style={[styles.modalInput, { paddingVertical: 7, fontSize: 13 }]}
                  placeholder="Recipient full name *"
                  placeholderTextColor="#94a3b8"
                  value={addrName}
                  onChangeText={setAddrName}
                />
              </View>

              {/* Field 2: House No. / Street / Village Line */}
              <View>
                <Text style={[styles.inputLabel, { fontSize: 11.5, marginBottom: 3 }]}>House No. / Street / Village Line *</Text>
                <TextInput
                  style={[styles.modalInput, { paddingVertical: 7, fontSize: 13 }]}
                  placeholder="e.g. House #14, Main Road, VPO Makhu"
                  placeholderTextColor="#94a3b8"
                  value={addrLine}
                  onChangeText={setAddrLine}
                />
              </View>

              {/* Field 3: 6-Digit PIN Code */}
              <View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={[styles.inputLabel, { fontSize: 11.5, marginBottom: 3 }]}>6-Digit PIN Code *</Text>
                  {isLookingUpPincode ? (
                    <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#15803d' }}>Fetching branches...</Text>
                  ) : null}
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <TextInput
                    style={[styles.modalInput, { flex: 1, paddingVertical: 7, fontSize: 14, fontFamily: FONT.bold, letterSpacing: 1 }]}
                    placeholder="Enter 6-digit PIN code *"
                    placeholderTextColor="#94a3b8"
                    keyboardType="numeric"
                    maxLength={6}
                    value={addrPincode}
                    onChangeText={handlePincodeChange}
                  />
                  {isLookingUpPincode ? (
                    <ActivityIndicator size="small" color="#15803d" />
                  ) : addrPincode.length === 6 && addrDistrict ? (
                    <Ionicons name="checkmark-circle" size={20} color="#15803d" />
                  ) : null}
                </View>
              </View>

              {/* Field 4: Post Office Branch (Select from branches) */}
              <View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 3 }}>
                  <Text style={[styles.inputLabel, { fontSize: 11.5, marginBottom: 0 }]}>Post Office Branch *</Text>
                  {addrOffices.length > 1 && (
                    <TouchableOpacity onPress={() => setIsAddrOfficeExpanded((prev) => !prev)}>
                      <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#0369a1' }}>
                        {isAddrOfficeExpanded ? '▲ Hide Branches' : `▼ Change Branch (${addrOffices.length})`}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>

                {addrOffices.length > 0 ? (
                  addrPostOffice && !isAddrOfficeExpanded ? (
                    <TouchableOpacity
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        paddingHorizontal: 10,
                        paddingVertical: 8,
                        borderRadius: RADIUS.md,
                        backgroundColor: '#f0fdf4',
                        borderWidth: 1,
                        borderColor: '#86efac',
                      }}
                      onPress={() => setIsAddrOfficeExpanded(true)}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                        <Ionicons name="checkmark-circle" size={16} color="#15803d" />
                        <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: '#15803d' }}>
                          {addrPostOffice}
                        </Text>
                        <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#475569' }}>
                          ({addrDistrict})
                        </Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 6, paddingVertical: 2, backgroundColor: '#ffffff', borderRadius: 4, borderWidth: 1, borderColor: '#86efac' }}>
                        <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#15803d' }}>Select</Text>
                        <Ionicons name="chevron-down" size={12} color="#15803d" />
                      </View>
                    </TouchableOpacity>
                  ) : (
                    <View style={{ maxHeight: 130, borderWidth: 1, borderColor: '#cbd5e1', borderRadius: RADIUS.md, backgroundColor: '#ffffff', overflow: 'hidden' }}>
                      <ScrollView nestedScrollEnabled showsVerticalScrollIndicator>
                        {addrOffices.map((office) => {
                          const isSel = addrPostOffice === office.name;
                          return (
                            <TouchableOpacity
                              key={office.name}
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 8,
                                paddingHorizontal: 10,
                                paddingVertical: 7,
                                borderBottomWidth: 1,
                                borderBottomColor: '#f1f5f9',
                                backgroundColor: isSel ? '#f0fdf4' : '#ffffff',
                              }}
                              onPress={() => {
                                tap();
                                setAddrPostOffice(office.name);
                                setAddrDistrict(office.district);
                                setAddrState(office.state);
                                setIsAddrOfficeExpanded(false);
                              }}
                            >
                              <Ionicons
                                name={isSel ? 'radio-button-on' : 'radio-button-off'}
                                size={14}
                                color={isSel ? '#15803d' : '#94a3b8'}
                              />
                              <Text style={{ fontSize: 12, fontFamily: isSel ? FONT.bold : FONT.medium, color: isSel ? '#15803d' : '#334155', flex: 1 }}>
                                {office.name} ({office.district})
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </ScrollView>
                    </View>
                  )
                ) : (
                  <View style={{ paddingHorizontal: 10, paddingVertical: 8, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: RADIUS.md }}>
                    <Text style={{ fontSize: 11.5, fontFamily: FONT.regular, color: '#94a3b8' }}>
                      Auto-fetched when you enter 6-digit PIN code
                    </Text>
                  </View>
                )}
              </View>

              {/* Field 5 & 6: District * & State * (Read Only from PIN) */}
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 3 }}>
                    <Text style={[styles.inputLabel, { fontSize: 11, marginBottom: 0 }]}>District *</Text>
                    <Ionicons name="lock-closed" size={10} color="#94a3b8" />
                  </View>
                  <TextInput
                    style={[styles.modalInput, { paddingVertical: 7, fontSize: 12, backgroundColor: '#f1f5f9', color: '#475569' }]}
                    placeholder="District (from PIN)"
                    placeholderTextColor="#94a3b8"
                    value={addrDistrict}
                    editable={false}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 3 }}>
                    <Text style={[styles.inputLabel, { fontSize: 11, marginBottom: 0 }]}>State *</Text>
                    <Ionicons name="lock-closed" size={10} color="#94a3b8" />
                  </View>
                  <TextInput
                    style={[styles.modalInput, { paddingVertical: 7, fontSize: 12, backgroundColor: '#f1f5f9', color: '#475569' }]}
                    placeholder="State (from PIN)"
                    placeholderTextColor="#94a3b8"
                    value={addrState}
                    editable={false}
                  />
                </View>
              </View>

              {/* Contact Mobile Number */}
              <View>
                <Text style={[styles.inputLabel, { fontSize: 11.5, marginBottom: 3 }]}>Contact Mobile Number *</Text>
                <TextInput
                  style={[styles.modalInput, { paddingVertical: 7, fontSize: 13 }]}
                  placeholder="10-digit delivery mobile"
                  placeholderTextColor="#94a3b8"
                  keyboardType="phone-pad"
                  maxLength={10}
                  value={addrMobile}
                  onChangeText={setAddrMobile}
                />
              </View>

              {addrError ? <Text style={[styles.errorText, { fontSize: 11.5, marginTop: 2 }]}>{addrError}</Text> : null}

              {/* Submit CTA */}
              <TouchableOpacity
                style={[styles.modalSubmitBtn, { backgroundColor: '#15803d', marginTop: 6, paddingVertical: 10 }]}
                disabled={createAddressMutation.isPending || updateAddressMutation.isPending}
                onPress={handleSaveAddress}
              >
                {createAddressMutation.isPending || updateAddressMutation.isPending ? (
                  <ActivityIndicator color="#ffffff" size="small" />
                ) : (
                  <Text style={[styles.modalSubmitText, { fontSize: 13.5 }]}>
                    💾 {editingAddressItem ? 'Update & Save Address' : 'Save Delivery Address'}
                  </Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* FarmsKing Certified Product Details Modal */}
      <FarmsKingProductDetailModal
        product={selectedProductForDetail}
        cartQty={selectedProductForDetail ? cartQtyFor(selectedProductForDetail.id) : 0}
        isOrderingDisabled={isStoreComingSoon}
        onClose={() => setSelectedProductForDetail(null)}
        onAddToCart={() => {
          if (isStoreComingSoon) {
            setSelectedProductForDetail(null);
            triggerComingSoonAlert();
            return;
          }
          if (selectedProductForDetail) {
            addItem({
              productId: selectedProductForDetail.id,
              name: selectedProductForDetail.name,
              price: Number(selectedProductForDetail.price),
              unit: selectedProductForDetail.unit,
              imageUrl: selectedProductForDetail.imageUrl,
            });
          }
        }}
        onBuyNow={() => {
          if (isStoreComingSoon) {
            setSelectedProductForDetail(null);
            triggerComingSoonAlert();
            return;
          }
          if (selectedProductForDetail) {
            addItem({
              productId: selectedProductForDetail.id,
              name: selectedProductForDetail.name,
              price: Number(selectedProductForDetail.price),
              unit: selectedProductForDetail.unit,
              imageUrl: selectedProductForDetail.imageUrl,
            });
            setSelectedProductForDetail(null);
            setActiveSubTab('CHECKOUT');
          }
        }}
      />

      {/* 🔥 Shop Launch Hot Deal Promotional Popup Banner */}
      <HotDealPopupModal
        visible={isHotDealModalVisible && hotDealBannerEnabled && !isStoreComingSoon}
        featuredProduct={products && products.length > 0 ? (products?.find(p => p.stockQty > 0) || products[0]) : null}
        headlineTitle={hotDealTitle}
        onClose={() => setIsHotDealModalVisible(false)}
        onAddToCartAndBuy={(prod) => {
          if (isStoreComingSoon) {
            triggerComingSoonAlert();
            return;
          }
          addItem({
            productId: prod.id,
            name: prod.name,
            price: Number(prod.price),
            unit: prod.unit,
            imageUrl: prod.imageUrl,
          });
          setIsHotDealModalVisible(false);
          setActiveSubTab('CHECKOUT');
        }}
      />

      {/* Coming Soon Preview Alert Modal */}
      <Modal
        visible={comingSoonAlertVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setComingSoonAlertVisible(false)}
      >
        <Pressable
          style={{
            flex: 1,
            backgroundColor: 'rgba(15, 23, 42, 0.6)',
            justifyContent: 'center',
            alignItems: 'center',
            padding: 20,
          }}
          onPress={() => setComingSoonAlertVisible(false)}
        >
          <Pressable
            onPress={() => {}}
            style={{
              width: '100%',
              maxWidth: 400,
              backgroundColor: isDark ? '#0f172a' : '#ffffff',
              borderRadius: RADIUS.xl,
              padding: 22,
              borderWidth: 1.5,
              borderColor: isDark ? 'rgba(245, 158, 11, 0.35)' : '#fde68a',
              alignItems: 'center',
              gap: 12,
              ...premiumShadow('#0f172a', 'md'),
            }}
          >
            <View
              style={{
                width: 56,
                height: 56,
                borderRadius: 28,
                backgroundColor: isDark ? 'rgba(245, 158, 11, 0.16)' : '#fef3c7',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="time-outline" size={30} color="#d97706" />
            </View>

            <Text
              style={{
                fontSize: 18,
                fontFamily: FONT.extraBold,
                color: isDark ? '#f8fafc' : '#0f172a',
                textAlign: 'center',
              }}
            >
              {t('storeAlertTitle', 'Store is Coming Soon')}
            </Text>

            <Text
              style={{
                fontSize: 13.5,
                fontFamily: FONT.medium,
                color: isDark ? '#cbd5e1' : '#475569',
                textAlign: 'center',
                lineHeight: 20,
              }}
            >
              {t('storeAlertMessage', 'Store is going live soon! Ordering is currently paused while we finalize delivery. Farming Products, Farmer-Made Pure Foods, and Gardening Products will be available shortly.')}
            </Text>

            <TouchableOpacity
              style={{
                width: '100%',
                minHeight: 44,
                backgroundColor: '#16a34a',
                borderRadius: RADIUS.md,
                alignItems: 'center',
                justifyContent: 'center',
                marginTop: 4,
              }}
              activeOpacity={0.85}
              onPress={() => {
                tap();
                setComingSoonAlertVisible(false);
              }}
            >
              <Text style={{ fontSize: 14, fontFamily: FONT.bold, color: '#ffffff' }}>
                {t('gotIt', 'Got It')}
              </Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

function getVariantMultiplier(sizeStr: string): number {
  if (!sizeStr) return 1;
  const match = sizeStr.match(/^([\d.]+)\s*(.*)$/);
  if (!match) return 1;
  const num = parseFloat(match[1]);
  if (isNaN(num) || num <= 0) return 1;
  const unit = match[2].trim().toLowerCase();
  if (unit.startsWith('gm') || unit.startsWith('g') || unit.startsWith('ml')) {
    if (num >= 50) return num / 1000;
  }
  if (num === 2) return 1.9;
  if (num === 3) return 2.8;
  if (num === 5) return 4.5;
  if (num >= 10) return num * 0.85;
  return num;
}

function FarmsKingProductDetailModal({
  product,
  cartQty,
  isOrderingDisabled = false,
  onClose,
  onAddToCart,
  onBuyNow,
}: {
  product: Product | null;
  cartQty: number;
  isOrderingDisabled?: boolean;
  onClose: () => void;
  onAddToCart: () => void;
  onBuyNow: () => void;
}) {
  const { t } = useLanguage();
  const { user } = useAuth();
  const { data: reviewsSummary } = useProductReviews(product?.id);

  const images = useMemo(() => {
    const list: string[] = [];
    if (!product) return [];
    const pushIfValid = (urlStr?: string | null) => {
      if (!urlStr || typeof urlStr !== 'string') return;
      const parts = parseImageUrls(urlStr);
      for (const p of parts) {
        const resolved = resolveMediaUrl(p);
        if (resolved && !list.includes(resolved)) {
          list.push(resolved);
        }
      }
    };

    // 1. Primary imageUrl
    pushIfValid(product?.imageUrl);

    // 2. Direct array or string fields
    const candidateArrays = [
      (product as any).images,
      (product as any).productImages,
      (product as any).galleryImages,
      (product as any).photos,
      (product as any).imageUrls,
      (product as any).gallery,
    ];

    candidateArrays.forEach((raw) => {
      if (!raw) return;
      if (typeof raw === 'string') {
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            parsed.forEach((img: any) => {
              if (typeof img === 'string') pushIfValid(img);
              else if (img?.uri) pushIfValid(img.uri);
              else if (img?.url) pushIfValid(img.url);
            });
          } else {
            pushIfValid(raw);
          }
        } catch {
          pushIfValid(raw);
        }
      } else if (Array.isArray(raw)) {
        raw.forEach((img: any) => {
          if (typeof img === 'string') pushIfValid(img);
          else if (img?.uri) pushIfValid(img.uri);
          else if (img?.url) pushIfValid(img.url);
        });
      }
    });

    // 3. Extract gallery URLs embedded in product.description if present
    if (product?.description) {
      const galleryMatch = product?.description?.match(/Gallery:\s*([^\n]+(?:\n[^\n]+)*)/i);
      if (galleryMatch && galleryMatch[1]) {
        pushIfValid(galleryMatch[1]);
      }
      const httpMatches = product?.description?.match(/https?:\/\/[^\s"',]+\.(?:png|jpg|jpeg|webp|gif)/gi);
      if (httpMatches) {
        httpMatches.forEach((m) => pushIfValid(m));
      }
    }

    return list;
  }, [product]);

  const [selectedImgIndex, setSelectedImgIndex] = useState(0);
  const [imgErrorMap, setImgErrorMap] = useState<Record<number, boolean>>({});
  const [selectedPackSize, setSelectedPackSize] = useState((product as any)?.packSize || (product as any)?.unit || '1 Pack');

  const mainScrollRef = useRef<ScrollView>(null);
  const [containerWidth, setContainerWidth] = useState(320);

  const handleScroll = (event: any) => {
    const contentOffsetX = event.nativeEvent.contentOffset.x;
    const viewWidth = event.nativeEvent.layoutMeasurement.width || containerWidth;
    if (viewWidth > 0) {
      const pageIndex = Math.round(contentOffsetX / viewWidth);
      if (pageIndex >= 0 && pageIndex < images.length && pageIndex !== selectedImgIndex) {
        setSelectedImgIndex(pageIndex);
      }
    }
  };

  const handleSelectThumbnail = (index: number) => {
    setSelectedImgIndex(index);
    if (mainScrollRef.current && containerWidth > 0) {
      mainScrollRef.current.scrollTo({ x: index * containerWidth, animated: true });
    }
  };

  React.useEffect(() => {
    setSelectedImgIndex(0);
    setImgErrorMap({});
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTo({ x: 0, animated: false });
    }
  }, [product?.id]);

  const desc = product?.description || '';

  const packSizesMatch = desc.match(/PackSizes:\s*([^|]+)/i);
  const PACK_SIZES = useMemo(() => {
    if (!product) return [];
    if (packSizesMatch && packSizesMatch[1]) {
      const extracted = packSizesMatch[1].split(',').map((s) => s.trim()).filter(Boolean);
      if (extracted.length > 0) return extracted;
    }
    if ((product as any)?.packSizes && Array.isArray((product as any).packSizes) && (product as any).packSizes.length > 0) {
      return (product as any).packSizes;
    }
    const unit = product?.unit || 'Pack';
    return [`1 ${unit}`, `2 ${unit}s`, `5 ${unit}s`, `10 ${unit}s`];
  }, [product, desc]);

  const basePrice = Number(product?.price ?? 0);
  const baseMrp = (product as any)?.mrp ? Number((product as any).mrp) : Math.round(basePrice * 1.25);

  const varRatesMatch = desc.match(/VariantRates:\s*([^|]+)/i);
  const variantPrices = useMemo(() => {
    const map: Record<string, { price: number; mrp: number; stock: number; sku: string }> = {};
    if (!product) return map;
    if (varRatesMatch && varRatesMatch[1]) {
      const parts = varRatesMatch[1].split('|').map((s) => s.trim());
      parts.forEach((pt) => {
        const colonIdx = pt.indexOf(':');
        if (colonIdx > -1) {
          const packName = pt.substring(0, colonIdx).replace(/\[PRIMARY MAIN ITEM\]/gi, '').trim();
          const details = pt.substring(colonIdx + 1);
          const vSelling = details.match(/Selling\s*₹?\s*([\d.]+)/i)?.[1];
          const vMrp = details.match(/MRP\s*₹?\s*([\d.]+)/i)?.[1];
          const vStock = details.match(/Stock\s*([\d.]+)/i)?.[1];
          const vSku = details.match(/SKU:\s*([^\s,]+)/i)?.[1];
          if (packName && vSelling) {
            map[packName] = {
              price: Number(vSelling),
              mrp: Number(vMrp || Math.round(Number(vSelling) * 1.25)),
              stock: Number(vStock !== undefined ? vStock : (product?.stockQty ?? 0)),
              sku: vSku || '',
            };
          }
        }
      });
    }

    PACK_SIZES.forEach((sz: string) => {
      if (!map[sz]) {
        let p = basePrice;
        let m = baseMrp;
        if ((product as any)?.variants && Array.isArray((product as any).variants)) {
          const found = (product as any).variants?.find((v: any) => v.packSize === sz || v.size === sz || v.name === sz);
          if (found) {
            p = Number(found.price || basePrice);
            m = Number(found.mrp || Math.round(p * 1.25));
          } else {
            const mult = getVariantMultiplier(sz);
            p = Math.round(basePrice * mult);
            m = Math.round(baseMrp * mult);
          }
        } else {
          const mult = getVariantMultiplier(sz);
          p = Math.round(basePrice * mult);
          m = Math.round(baseMrp * mult);
        }
        map[sz] = { price: p, mrp: m, stock: Number(product?.stockQty ?? 0), sku: '' };
      }
    });
    return map;
  }, [product, desc, PACK_SIZES, basePrice, baseMrp]);

  React.useEffect(() => {
    setSelectedImgIndex(0);
    setImgErrorMap({});
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTo({ x: 0, animated: false });
    }
    if (PACK_SIZES.length > 0) {
      const primMatch = desc.match(/PrimaryVariant:\s*([^|]+)/i);
      const primVar = primMatch ? primMatch[1].trim() : '';
      if (primVar && PACK_SIZES.includes(primVar)) {
        setSelectedPackSize(primVar);
      } else {
        setSelectedPackSize(PACK_SIZES[0]);
      }
    }
  }, [product?.id, PACK_SIZES]);

  if (!product) return null;

  const isFarmerFood = (product as any).isFarmerFood || product.category === 'Natural Farmer Foods' || product.category === 'Farmer Made Foods' || desc.includes('[FARMER_MADE]');

  const producerMatch = desc.match(/Producer:\s*([^|]+)/i);
  const farmerProducerName = producerMatch ? producerMatch[1].trim() : ((product as any).farmerProducerName || (product as any).producerName || (product as any).brand || 'Local Direct Farmer');

  const batchMatch = desc.match(/Batch:\s*([^|]+)/i);
  const harvestBatchDate = batchMatch ? batchMatch[1].trim() : ((product as any).harvestBatchDate || 'Fresh Batch');

  const methodMatch = desc.match(/Method:\s*([^|]+)/i);
  const processingMethod = methodMatch ? methodMatch[1].trim() : ((product as any).processingMethod || (product as any).method || 'Cold-Pressed / Traditional Desi Kohlu');

  const purityMatch = desc.match(/Purity:\s*([^|]+)/i);
  const purityGuarantee = purityMatch ? purityMatch[1].trim() : ((product as any).purityGuarantee || (product as any).guarantee || '100% Organic & Chemical-Free · No Preservatives');

  const shelfMatch = desc.match(/ShelfLife:\s*([^|]+)/i);
  const shelfLifeInfo = shelfMatch ? shelfMatch[1].trim() : ((product as any).shelfLifeInfo || (product as any).shelfLife || 'Best before 6 months in cool dry place');

  const brandMatch = desc.match(/Brand:\s*([^|]+)/i);
  const brandName = brandMatch ? brandMatch[1].trim() : ((product as any).brand || 'FarmsKing Certified');

  const subCatMatch = desc.match(/SubCat:\s*([^|]+)/i);
  const subCategoryName = subCatMatch ? subCatMatch[1].trim() : ((product as any).subCategory || 'General');

  const cropMatch = desc.match(/Crop:\s*([^|]+)/i);
  const targetCropsName = cropMatch ? cropMatch[1].trim() : ((product as any).targetCrops || (product as any).targetCrop || 'All Crops');

  const formulaMatch = desc.match(/Formula:\s*([^|]+)/i);
  const technicalFormula = formulaMatch ? formulaMatch[1].trim() : ((product as any).activeIngredients || (product as any).technicalFormula || '100% Genuine Certified Formulation');

  const dosageMatch = desc.match(/Dosage:\s*([^|]+)/i);
  const dosageInstructions = dosageMatch ? dosageMatch[1].trim() : ((product as any).dosage || (product as any).dosageInstructions || 'As per package label or Agri Expert advisory');

  const skuMatch = desc.match(/SKU:\s*([^|]+)/i);
  const mainSkuCode = skuMatch ? skuMatch[1].trim() : ((product as any).sku || '');

  const gstMatch = desc.match(/GST:\s*([^|]+)/i);
  const gstInfo = gstMatch ? gstMatch[1].trim() : '5% GST';

  const moqMatch = desc.match(/MOQ:\s*([^|]+)/i);
  const moqVal = moqMatch ? moqMatch[1].trim() : '1';

  const currentVariant = variantPrices[selectedPackSize] || { price: basePrice, mrp: baseMrp, stock: product?.stockQty, sku: mainSkuCode };
  const sellingPrice = currentVariant.price;
  const mrpPrice = currentVariant.mrp;
  const variantStock = currentVariant.stock;
  const variantSku = currentVariant.sku || mainSkuCode;
  const savings = Math.max(0, mrpPrice - sellingPrice);
  const discountPercent = mrpPrice > sellingPrice ? Math.round((savings / mrpPrice) * 100) : 20;
  const outOfStock = variantStock <= 0;

  const currentImg = images[selectedImgIndex] || product.imageUrl;

  const handleShareWhatsApp = () => {
    tap();
    const msg = `Hi FarmsKing! I want to order/inquire about *${product.name}* (Price: ₹${product.price}/${product.unit}). Please provide more details.`;
    Linking.openURL(`https://wa.me/919577622000?text=${encodeURIComponent(msg)}`);
  };

  const handleShareProduct = async () => {
    tap();
    const sharerKingId = resolveShareKingId(user);
    const linksBlock = buildReferralShareLinksFooter(sharerKingId, {
      websitePath: '/shop',
      websiteLabel: 'View on FarmsKing Store',
    });
    const shareMsg =
      `🌾 *${product.name}*\n` +
      `💰 *Price:* ₹${sellingPrice}/${product.unit || 'pack'}\n` +
      `Check out genuine farming supplies on FarmsKing Agri Store!\n\n` +
      `${linksBlock}`;
    if (Platform.OS === 'web') {
      window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(shareMsg)}`, '_blank');
      return;
    }
    try {
      await Share.share({ message: shareMsg, title: product.name });
    } catch {
      Linking.openURL(`https://api.whatsapp.com/send?text=${encodeURIComponent(shareMsg)}`).catch(() => {});
    }
  };

  return (
    <Modal visible={Boolean(product)} animationType="slide" transparent={false} onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#f8fafc' }}>
        {/* FarmsKing Header Bar */}
        <LinearGradient colors={['#0f172a', '#1e293b']} style={{ paddingTop: 44, paddingBottom: 14, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <TouchableOpacity onPress={onClose} style={{ padding: 4 }}>
              <Ionicons name="arrow-back" size={24} color="#ffffff" />
            </TouchableOpacity>
            <View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={{ color: '#f59e0b', fontSize: 11, fontFamily: FONT.extraBold, letterSpacing: 0.4 }}>FarmsKing Official Store</Text>
                <View style={{ backgroundColor: '#15803d', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 4 }}>
                  <Text style={{ color: '#ffffff', fontSize: 9, fontFamily: FONT.bold }}>FarmsKing Certified</Text>
                </View>
              </View>
              <Text style={{ color: '#ffffff', fontSize: 13, fontFamily: FONT.bold }} numberOfLines={1}>
                {product.name}
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <TouchableOpacity onPress={handleShareProduct} style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(16, 185, 129, 0.25)', alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Share product">
              <Ionicons name="share-social-outline" size={18} color="#4ade80" />
            </TouchableOpacity>
            <TouchableOpacity onPress={onClose} style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="close" size={20} color="#ffffff" />
            </TouchableOpacity>
          </View>
        </LinearGradient>

        <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 100 }} showsVerticalScrollIndicator={false}>
          {/* Main Hero Gallery */}
          <View style={{ backgroundColor: '#ffffff', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: '#e2e8f0', alignItems: 'center', gap: 12, ...premiumShadow('#0f172a', 'sm') }}>
            {/* FarmsKing Verified / Top Seller Tag */}
            <View style={{ width: '100%', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View style={{ backgroundColor: product.isTopSeller ? '#fff7ed' : '#ecfdf5', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 4, borderWidth: 1, borderColor: product.isTopSeller ? '#ffedd5' : '#a7f3d0', flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Ionicons name={product.isTopSeller ? 'ribbon' : 'checkmark-circle'} size={14} color={product.isTopSeller ? '#ea580c' : '#059669'} />
                <Text style={{ fontSize: 10.5, fontFamily: FONT.extraBold, color: product.isTopSeller ? '#c2410c' : '#047857' }}>
                  {product.isTopSeller ? `Top Seller in ${product.category || 'Agri Store'}` : `Verified ${product.category || 'Agri Store'} Product`}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                <Ionicons name="shield-checkmark" size={14} color="#16a34a" />
                <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#16a34a' }}>KYC Verified</Text>
              </View>
            </View>

            {/* Main Horizontal Swipeable Product Image Gallery */}
            <View
              style={{ width: '100%', height: 260, borderRadius: 12, overflow: 'hidden' }}
              onLayout={(e) => {
                const w = e.nativeEvent.layout.width;
                if (w > 0) setContainerWidth(w);
              }}
            >
              {images.length > 0 ? (
                <ScrollView
                  ref={mainScrollRef}
                  horizontal
                  pagingEnabled
                  showsHorizontalScrollIndicator={false}
                  onScroll={handleScroll}
                  scrollEventThrottle={16}
                >
                  {images.map((img, idx) => (
                    <View key={idx} style={{ width: containerWidth, height: 260, alignItems: 'center', justifyContent: 'center' }}>
                      {img && !imgErrorMap[idx] ? (
                        <Image
                          source={{ uri: img }}
                          style={{ width: containerWidth, height: 260, borderRadius: 12 }}
                          resizeMode="contain"
                          onError={() => {
                            setImgErrorMap((prev) => ({ ...prev, [idx]: true }));
                          }}
                        />
                      ) : (
                        <View style={{ width: containerWidth, height: 220, borderRadius: 12, backgroundColor: '#f0fdf4', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                          <Ionicons name="leaf" size={56} color="#15803d" />
                          <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: '#15803d' }}>Image preview unavailable</Text>
                        </View>
                      )}
                    </View>
                  ))}
                </ScrollView>
              ) : (
                <View style={{ width: '100%', height: 220, borderRadius: 12, backgroundColor: '#f0fdf4', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                  <Ionicons name="leaf" size={56} color="#15803d" />
                  <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: '#15803d' }}>Image preview unavailable</Text>
                </View>
              )}
            </View>

            {/* Pagination Dots Indicator */}
            {images.length > 1 && (
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginVertical: 2 }}>
                {images.map((_, idx) => (
                  <TouchableOpacity
                    key={idx}
                    onPress={() => handleSelectThumbnail(idx)}
                    style={{
                      width: selectedImgIndex === idx ? 18 : 7,
                      height: 7,
                      borderRadius: 4,
                      backgroundColor: selectedImgIndex === idx ? '#0284c7' : '#cbd5e1',
                    }}
                  />
                ))}
              </View>
            )}

            {/* Thumbnail Selector */}
            {images.length > 1 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 4 }}>
                {images.map((img, idx) => (
                  <TouchableOpacity
                    key={idx}
                    onPress={() => handleSelectThumbnail(idx)}
                    style={{
                      borderWidth: 2,
                      borderColor: selectedImgIndex === idx ? '#0284c7' : '#cbd5e1',
                      borderRadius: 8,
                      overflow: 'hidden',
                      padding: 2,
                      backgroundColor: '#ffffff',
                    }}
                  >
                    {imgErrorMap[idx] ? (
                      <View style={{ width: 50, height: 50, borderRadius: 6, backgroundColor: '#f1f5f9', alignItems: 'center', justifyContent: 'center' }}>
                        <Ionicons name="image-outline" size={20} color="#94a3b8" />
                      </View>
                    ) : (
                      <Image
                        source={{ uri: img }}
                        style={{ width: 50, height: 50, borderRadius: 6 }}
                        resizeMode="cover"
                        onError={() => setImgErrorMap((prev) => ({ ...prev, [idx]: true }))}
                      />
                    )}
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}
          </View>

          {/* Product Title & Ratings Section */}
          <View style={{ backgroundColor: '#ffffff', borderRadius: 14, padding: 16, borderWidth: 1, borderColor: '#e2e8f0', gap: 8, ...premiumShadow('#0f172a', 'sm') }}>
            <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#0284c7', textTransform: 'uppercase', letterSpacing: 0.5 }}>
              Brand: {brandName}
            </Text>

            <Text style={{ fontSize: 17, fontFamily: FONT.bold, color: '#0f172a', lineHeight: 23 }}>
              {product.name}
            </Text>

            {/* Genuine Customer Ratings & Reviews Summary */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 }}>
              {reviewsSummary?.avgRating != null ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: '#fef3c7', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, borderWidth: 1, borderColor: '#fde68a' }}>
                  <Ionicons name="star" size={13} color="#d97706" />
                  <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: '#b45309' }}>
                    {reviewsSummary.avgRating.toFixed(1)}
                  </Text>
                </View>
              ) : null}
              <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: '#0369a1' }}>
                {reviewsSummary && reviewsSummary.total > 0
                  ? `${reviewsSummary.total} verified review${reviewsSummary.total === 1 ? '' : 's'} · ${reviewsSummary.verifiedBuyerCount ?? 0} verified buyer${reviewsSummary.verifiedBuyerCount === 1 ? '' : 's'}`
                  : 'New Listing · Genuine buyer reviews enabled'}
              </Text>
            </View>

            {/* Price Breakdown */}
            <View style={{ borderTopWidth: 1, borderTopColor: '#f1f5f9', paddingTop: 10, marginTop: 4, gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#dc2626' }}>-{discountPercent}%</Text>
                <Text style={{ fontSize: 26, fontFamily: FONT.extraBold, color: '#0f172a' }}>₹{sellingPrice.toLocaleString('en-IN')}</Text>
                <Text style={{ fontSize: 13, fontFamily: FONT.medium, color: '#64748b', textDecorationLine: 'line-through' }}>
                  M.R.P.: ₹{mrpPrice.toLocaleString('en-IN')}
                </Text>
              </View>

              <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#16a34a' }}>
                You Save: ₹{savings.toLocaleString('en-IN')} (Inclusive of all GST taxes)
              </Text>
            </View>

            {/* 👨‍🌾 Farmer Direct Food Product Certification Banner */}
            {((product.category === 'Natural Farmer Foods') || (product?.description || '').includes('[FARMER_MADE]')) && (
              <View style={{ backgroundColor: '#f0fdf4', padding: 12, borderRadius: 12, borderWidth: 1.5, borderColor: '#86efac', flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 }}>
                <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: '#15803d', alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontSize: 18 }}>👨‍🌾</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={{ fontSize: 12.5, fontFamily: FONT.extraBold, color: '#166534' }}>100% Direct Farmer Natural Product</Text>
                    <Ionicons name="checkmark-circle" size={15} color="#166534" />
                  </View>
                  <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: '#15803d', marginTop: 1 }}>
                    Handmade & processed directly by local farmers with zero chemicals, pure natural ingredients & traditional processing methods.
                  </Text>
                </View>
              </View>
            )}

            {/* In Stock & Fast Village Delivery Guarantee */}
            <View style={{ backgroundColor: '#f0fdf4', borderRadius: 10, padding: 12, borderWidth: 1, borderColor: '#bbf7d0', gap: 6, marginTop: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="checkmark-circle" size={18} color="#16a34a" />
                <Text style={{ fontSize: 14, fontFamily: FONT.bold, color: '#166534' }}>
                  {outOfStock ? 'Out of Stock' : 'In Stock · Ready to Dispatch'}
                </Text>
              </View>
              <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: '#15803d' }}>
                🚚 FREE Fast Express Delivery to your village within 24-48 Hours.
              </Text>
            </View>
          </View>

          {/* Pack Size Variant Selector */}
          <View style={{ backgroundColor: '#ffffff', borderRadius: 14, padding: 16, borderWidth: 1, borderColor: '#e2e8f0', gap: 10, ...premiumShadow('#0f172a', 'sm') }}>
            <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#0f172a' }}>
              📦 Select Pack Size Variant:
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {PACK_SIZES.map((sz: string) => {
                const isSelected = selectedPackSize === sz;
                const vData = variantPrices[sz];
                const vPrice = vData ? vData.price : basePrice;
                return (
                  <TouchableOpacity
                    key={sz}
                    onPress={() => { tap(); setSelectedPackSize(sz); }}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 8,
                      borderWidth: 1.5,
                      borderColor: isSelected ? '#15803d' : '#cbd5e1',
                      backgroundColor: isSelected ? '#f0fdf4' : '#ffffff',
                      alignItems: 'center',
                      minWidth: 80,
                    }}
                  >
                    <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: isSelected ? '#15803d' : '#334155' }}>
                      {sz}
                    </Text>
                    <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: isSelected ? '#166534' : '#64748b', marginTop: 2 }}>
                      ₹{vPrice.toLocaleString('en-IN')}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* 👨‍🌾 Direct Farmer Natural Produce Guarantee Card (Compact) */}
          {isFarmerFood && (
            <View style={{ backgroundColor: '#f0fdf4', borderRadius: 12, padding: 12, borderWidth: 1.5, borderColor: '#86efac', gap: 6, ...premiumShadow('#0f172a', 'sm') }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#bbf7d0', paddingBottom: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <Text style={{ fontSize: 15 }}>👨‍🌾</Text>
                  <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#14532d' }}>
                    Farmer Foods & Purity Info
                  </Text>
                </View>
                <View style={{ backgroundColor: '#166534', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 4 }}>
                  <Text style={{ fontSize: 8.5, fontFamily: FONT.extraBold, color: '#ffffff' }}>100% PURE</Text>
                </View>
              </View>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -3 }}>
                {[
                  { icon: '👨‍🌾', label: 'Producer', value: farmerProducerName || 'Local Direct Farmer' },
                  { icon: '📅', label: 'Harvest/Batch', value: harvestBatchDate || 'Fresh Batch' },
                  { icon: '⚙️', label: 'Processing', value: processingMethod || 'Cold-Pressed / Kohlu' },
                  { icon: '📦', label: 'Shelf Life', value: shelfLifeInfo || '6 Months' },
                ].map((item) => (
                  <View key={item.label} style={{ width: '50%', paddingHorizontal: 3, paddingVertical: 3 }}>
                    <View style={{ backgroundColor: '#ffffff', paddingHorizontal: 8, paddingVertical: 6, borderRadius: 6, borderWidth: 1, borderColor: '#bbf7d0' }}>
                      <Text style={{ fontSize: 9, fontFamily: FONT.bold, color: '#15803d' }}>{item.icon} {item.label}</Text>
                      <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#14532d', marginTop: 1 }} numberOfLines={1}>{item.value}</Text>
                    </View>
                  </View>
                ))}
              </View>

              {purityGuarantee ? (
                <View style={{ backgroundColor: '#ffffff', padding: 6, borderRadius: 6, borderWidth: 1, borderColor: '#bbf7d0' }}>
                  <Text style={{ fontSize: 9, fontFamily: FONT.bold, color: '#15803d' }}>🌿 Purity Badges:</Text>
                  <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#14532d', marginTop: 1 }}>{purityGuarantee}</Text>
                </View>
              ) : null}
            </View>
          )}

          {/* Technical Specifications & SKU Metadata Grid (Compact) */}
          <View style={{ backgroundColor: '#ffffff', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: '#e2e8f0', gap: 8, ...premiumShadow('#0f172a', 'sm') }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#f1f5f9', paddingBottom: 6 }}>
              <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#0f172a' }}>
                📋 Product SKU & Specifications
              </Text>
              <View style={{ backgroundColor: '#f1f5f9', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 4 }}>
                <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: '#475569' }}>SKU: {variantSku || mainSkuCode || 'FK-CERTIFIED'}</Text>
              </View>
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 }}>
              {[
                { label: 'Category', value: product.category || 'Agri Store' },
                { label: 'Sub-Category', value: subCategoryName },
                { label: 'Brand', value: brandName },
                { label: 'Selected Pack', value: selectedPackSize },
                { label: 'Base Unit', value: product.unit || 'bag' },
                { label: 'SKU Code', value: variantSku || mainSkuCode || 'FK-CERTIFIED' },
                { label: 'MOQ (Min Order)', value: moqVal + ' Unit(s)' },
                { label: 'Stock Available', value: variantStock + ' Units (' + (variantStock > 0 ? 'In Stock' : 'Out') + ')' },
                { label: 'GST Tax Rate', value: gstInfo },
                { label: 'Target Crops', value: targetCropsName },
                { label: 'Formula / Active', value: technicalFormula },
                { label: 'Dosage / Acre', value: dosageInstructions },
              ].map((item, idx) => (
                <View key={item.label} style={{ width: '50%', paddingHorizontal: 4, paddingVertical: 4 }}>
                  <View style={{ backgroundColor: idx % 4 === 0 || idx % 4 === 3 ? '#f8fafc' : '#ffffff', padding: 8, borderRadius: 6, borderWidth: 1, borderColor: '#f1f5f9', height: '100%', justifyContent: 'center' }}>
                    <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: '#64748b', textTransform: 'uppercase' }}>{item.label}</Text>
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#0f172a', marginTop: 1 }} numberOfLines={2}>{item.value}</Text>
                  </View>
                </View>
              ))}
            </View>
          </View>

          {/* Description & Key Features */}
          {cleanProductDisplayDescription(product.description) ? (
            <View style={{ backgroundColor: '#ffffff', borderRadius: 14, padding: 16, borderWidth: 1, borderColor: '#e2e8f0', gap: 8, ...premiumShadow('#0f172a', 'sm') }}>
              <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#0f172a' }}>
                💡 About This Item & Highlights:
              </Text>
              <Text style={{ fontSize: 12.5, fontFamily: FONT.regular, color: '#334155', lineHeight: 19 }}>
                {cleanProductDisplayDescription(product.description)}
              </Text>
            </View>
          ) : null}

          <ProductReviewsSection productId={product.id} />


        </ScrollView>

        {/* Sticky FarmsKing Bottom Action Bar */}
        <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: '#ffffff', paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: '#e2e8f0', flexDirection: 'row', alignItems: 'center', gap: 10, ...premiumShadow('#0f172a', 'md') }}>
          <TouchableOpacity
            style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: '#25d366', alignItems: 'center', justifyContent: 'center' }}
            onPress={handleShareWhatsApp}
          >
            <Ionicons name="logo-whatsapp" size={22} color="#ffffff" />
          </TouchableOpacity>

          <TouchableOpacity
            style={{
              flex: 1,
              backgroundColor: isOrderingDisabled ? '#cbd5e1' : cartQty > 0 ? '#166534' : '#15803d',
              paddingVertical: 12,
              borderRadius: 10,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: outOfStock || isOrderingDisabled ? 0.7 : 1,
            }}
            disabled={outOfStock}
            onPress={() => {
              tap();
              onAddToCart();
            }}
          >
            <Text style={{ color: isOrderingDisabled ? '#475569' : '#ffffff', fontSize: 13, fontFamily: FONT.bold }}>
              {isOrderingDisabled ? `🕒 ${t('addToCartSoon', 'Add to Cart (Soon)')}` : cartQty > 0 ? `In Cart (${cartQty}) · Add More` : '🛒 Add to Cart'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={{
              flex: 1,
              backgroundColor: isOrderingDisabled ? '#e2e8f0' : '#f59e0b',
              paddingVertical: 12,
              borderRadius: 10,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: outOfStock || isOrderingDisabled ? 0.7 : 1,
            }}
            disabled={outOfStock}
            onPress={() => {
              tap();
              onBuyNow();
            }}
          >
            <Text style={{ color: isOrderingDisabled ? '#64748b' : '#0f172a', fontSize: 13, fontFamily: FONT.extraBold }}>
              {isOrderingDisabled ? t('comingSoonBtn', 'Coming Soon') : '⚡ Buy Now'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

function ProductCard({
  // Unified Executive Theme

  product,
  cartQty,
  onAdd,
  onPressProduct,
  layoutMode = 'GRID',
  cardWidth,
  isAdmin,
  isOrderingDisabled = false,
  onToggleActive,
}: {
  product: Product;
  cartQty: number;
  onAdd: () => void;
  onPressProduct?: (product: Product) => void;
  layoutMode?: 'GRID' | 'COMPACT_LIST';
  cardWidth?: any;
  isAdmin?: boolean;
  isOrderingDisabled?: boolean;
  onToggleActive?: (product: Product) => void;
}) {
  const { t } = useLanguage();
  const outOfStock = product?.stockQty <= 0;
  const isHidden = !product.isActive;

  const sellingPrice = Number(product?.price ?? 0);
  const mrpPrice = (product as any).mrp ? Number((product as any).mrp) : Math.round(sellingPrice * 1.25);
  const discountPercent = mrpPrice > sellingPrice ? Math.round(((mrpPrice - sellingPrice) / mrpPrice) * 100) : 20;

  const isFarmerFood = product.category === 'Natural Farmer Foods' || (product?.description || '').includes('[FARMER_MADE]');
  const isCouponProduct = product.category === 'Farmer Plan & Coupons' || (product.category || '').includes('Coupon') || (product.category || '').includes('Plan');

  if (layoutMode === 'COMPACT_LIST') {
    return (
      <TouchableOpacity
        style={[
          styles.listRowCard,
          premiumShadow('#0f172a', 'sm'),
          isHidden && { backgroundColor: '#fff1f2', borderColor: '#fca5a5', borderWidth: 1.5 },
          isFarmerFood && !isHidden && { backgroundColor: '#f0fdf4', borderColor: '#16a34a', borderWidth: 1.5 },
          isCouponProduct && !isHidden && { backgroundColor: '#fffbeb', borderColor: '#fcd34d', borderWidth: 1.5 },
        ]}
        activeOpacity={0.88}
        onPress={() => {
          tap();
          if (onPressProduct) onPressProduct(product);
        }}
      >
        {(() => {
          const displayImg = getProductDisplayImage(product);
          return displayImg ? (
            <Image source={{ uri: displayImg }} style={{ width: 56, height: 56, borderRadius: 8, opacity: isHidden ? 0.6 : 1 }} resizeMode="cover" />
          ) : (
            <View style={{ width: 56, height: 56, borderRadius: 8, backgroundColor: isHidden ? '#fee2e2' : '#f0fdf4', alignItems: 'center', justifyContent: 'center' }}>
              <BrandLogo size={32} style={{ opacity: isHidden ? 0.6 : 1 }} />
            </View>
          );
        })()}

        <View style={{ flex: 1, minWidth: 0, paddingHorizontal: 10, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {isHidden ? (
              <View style={{ backgroundColor: '#dc2626', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4 }}>
                <Text style={{ fontSize: 8.5, fontFamily: FONT.extraBold, color: '#ffffff' }}>🔴 HIDDEN / OFF</Text>
              </View>
            ) : (
              <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: '#0284c7', textTransform: 'uppercase', flexShrink: 1 }} numberOfLines={1}>
                {product.category || 'Agri Inputs'}
              </Text>
            )}
            {discountPercent > 0 && !isHidden && (
              <View style={{ backgroundColor: '#dcfce7', paddingHorizontal: 4, paddingVertical: 1, borderRadius: 4 }}>
                <Text style={{ fontSize: 8.5, fontFamily: FONT.extraBold, color: '#15803d' }}>{discountPercent}% OFF</Text>
              </View>
            )}
          </View>

          <Text style={[{ fontSize: 12.5, fontFamily: FONT.bold, color: '#0f172a' }, isHidden && { color: '#991b1b', textDecorationLine: 'line-through' }]} numberOfLines={1}>
            {product.name}
          </Text>

          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
            <Text style={{ fontSize: 14, fontFamily: FONT.extraBold, color: isHidden ? '#dc2626' : '#166534' }}>
              ₹{sellingPrice.toLocaleString('en-IN')}
            </Text>
            <Text style={{ fontSize: 10, fontFamily: FONT.medium, color: '#64748b' }}>/ {product.unit}</Text>
          </View>
        </View>

        {isHidden && isAdmin && onToggleActive ? (
          <TouchableOpacity
            style={[styles.addBtn, { paddingHorizontal: 10, paddingVertical: 8, marginTop: 0, backgroundColor: '#16a34a', borderColor: '#15803d' }]}
            activeOpacity={0.88}
            onPress={(e) => {
              e.stopPropagation();
              tap();
              onToggleActive(product);
            }}
          >
            <Ionicons name="power" size={13} color="#ffffff" />
            <Text style={[styles.addBtnText, { color: '#ffffff' }]}>Turn ON</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[styles.addBtn, { paddingHorizontal: 12, paddingVertical: 8, marginTop: 0, flexShrink: 0, minWidth: 74 }, outOfStock && styles.addBtnDisabled, cartQty > 0 && styles.addBtnActive]}
            activeOpacity={0.88}
            disabled={outOfStock}
            onPress={(e) => {
              e.stopPropagation();
              tap();
              onAdd();
            }}
          >
            <Ionicons name={cartQty > 0 ? 'checkmark-circle' : 'cart'} size={14} color={outOfStock ? '#94a3b8' : '#ffffff'} />
            <Text style={[styles.addBtnText, outOfStock && { color: '#94a3b8' }]}>
              {outOfStock ? 'Out' : cartQty > 0 ? `(${cartQty})` : '+ Add'}
            </Text>
          </TouchableOpacity>
        )}
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity
      style={[
        styles.card,
        cardWidth ? { width: cardWidth } : null,
        premiumShadow('#0f172a', 'sm'),
        isHidden && { backgroundColor: '#fff1f2', borderColor: '#fca5a5', borderWidth: 1.5 },
        isFarmerFood && !isHidden && { backgroundColor: '#f0fdf4', borderColor: '#16a34a', borderWidth: 2 },
        isCouponProduct && !isHidden && { backgroundColor: '#fffbeb', borderColor: '#fcd34d', borderWidth: 1.5 },
      ]}
      activeOpacity={0.88}
      onPress={() => {
        tap();
        if (onPressProduct) onPressProduct(product);
      }}
    >
      <View style={styles.cardBadgeRow}>
        {isHidden ? (
          <View style={[styles.certifiedTag, { backgroundColor: '#dc2626', borderColor: '#b91c1c', borderWidth: 1 }]}>
            <Ionicons name="eye-off" size={9} color="#ffffff" />
            <Text style={[styles.certifiedTagText, { color: '#ffffff', fontFamily: FONT.extraBold }]}>HIDDEN / OFF</Text>
          </View>
        ) : isFarmerFood ? (
          <View style={[styles.certifiedTag, { backgroundColor: '#dcfce7', borderColor: '#16a34a', borderWidth: 1 }]}>
            <Text style={{ fontSize: 9 }}>👨‍🌾</Text>
            <Text style={[styles.certifiedTagText, { color: '#14532d', fontFamily: FONT.bold }]}>Direct Farmer</Text>
          </View>
        ) : isCouponProduct ? (
          <View style={[styles.certifiedTag, { backgroundColor: '#fef3c7', borderColor: '#fcd34d' }]}>
            <Text style={{ fontSize: 9 }}>🎟️</Text>
            <Text style={[styles.certifiedTagText, { color: '#92400e' }]}>Coupon / Card</Text>
          </View>
        ) : (
          <View style={styles.certifiedTag}>
            <Ionicons name="star" size={9} color="#b45309" />
            <Text style={styles.certifiedTagText}>4.0⭐ Top Rated</Text>
          </View>
        )}
      </View>

      {(() => {
        const displayImg = getProductDisplayImage(product);
        return displayImg ? (
          <Image source={{ uri: displayImg }} style={[styles.productImage, isHidden && { opacity: 0.65 }]} resizeMode="cover" />
        ) : (
          <View style={[styles.productImage, styles.productImagePlaceholder, isHidden && { backgroundColor: '#fee2e2' }]}>
            <Ionicons name={isHidden ? 'eye-off' : 'leaf'} size={28} color={isHidden ? '#dc2626' : '#15803d'} />
          </View>
        );
      })()}

      <View style={[styles.cardContent, { minWidth: 0 }]}>
        <Text style={styles.productCategoryTag} numberOfLines={1}>{product.category || 'Agri Inputs'}</Text>
        <Text style={[styles.productName, isHidden && { color: '#991b1b', textDecorationLine: 'line-through' }]} numberOfLines={2}>{product.name}</Text>

        <View style={{ gap: 2, marginVertical: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
            <View style={{ backgroundColor: '#dcfce7', paddingHorizontal: 4, paddingVertical: 1, borderRadius: 4, borderWidth: 1, borderColor: '#86efac' }}>
              <Text style={{ fontSize: 9, fontFamily: FONT.extraBold, color: '#15803d' }}>{discountPercent}% OFF</Text>
            </View>
            <Text style={{ fontSize: 10, fontFamily: FONT.medium, color: '#94a3b8', textDecorationLine: 'line-through' }}>
              M.R.P. ₹{mrpPrice.toLocaleString('en-IN')}
            </Text>
          </View>

          <View style={styles.priceRow}>
            <Text style={[styles.productPrice, isHidden && { color: '#dc2626' }]}>₹{sellingPrice.toLocaleString('en-IN')}</Text>
            <Text style={styles.productUnit}>/ {product.unit}</Text>
          </View>
        </View>

        {isHidden && isAdmin && onToggleActive ? (
          <TouchableOpacity
            style={[styles.addBtn, { backgroundColor: '#16a34a', borderColor: '#15803d' }]}
            activeOpacity={0.88}
            onPress={(e) => {
              e.stopPropagation();
              tap();
              onToggleActive(product);
            }}
          >
            <Ionicons name="power" size={14} color="#ffffff" />
            <Text style={[styles.addBtnText, { color: '#ffffff' }]}>
              🟢 Turn ON / Restore
            </Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[
              styles.addBtn,
              (outOfStock || isOrderingDisabled) && styles.addBtnDisabled,
              !isOrderingDisabled && cartQty > 0 && styles.addBtnActive,
            ]}
            activeOpacity={0.88}
            disabled={outOfStock}
            onPress={(e) => {
              e.stopPropagation();
              tap();
              onAdd();
            }}
          >
            <Ionicons
              name={isOrderingDisabled ? 'time-outline' : cartQty > 0 ? 'checkmark-circle' : 'cart'}
              size={14}
              color={outOfStock || isOrderingDisabled ? '#64748b' : '#ffffff'}
            />
            <Text style={[styles.addBtnText, (outOfStock || isOrderingDisabled) && { color: '#64748b' }]}>
              {outOfStock
                ? t('outOfStockLabel', 'Out of Stock')
                : isOrderingDisabled
                  ? t('addToCartSoon', 'Add to Cart (Soon)')
                  : cartQty > 0
                    ? `In Cart (${cartQty})`
                    : '+ Add to Cart'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  adminTopBar: { backgroundColor: '#0f172a', paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#334155' },
  brandBadge: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  brandBadgeText: { fontSize: 10, fontFamily: FONT.extraBold, color: '#f59e0b', letterSpacing: 0.4 },
  modeSwitchGroup: { flexDirection: 'row', gap: 6 },
  modeBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.pill, backgroundColor: '#1e293b' },
  modeBtnActive: { backgroundColor: '#0284c7' },
  modeBtnActiveStore: { backgroundColor: '#15803d' },
  modeBtnText: { fontSize: 10.5, fontFamily: FONT.bold, color: '#94a3b8' },
  modeBtnTextActive: { color: '#ffffff' },

  sellerHeader: { borderRadius: 14, padding: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sellerHeaderTitle: { color: '#ffffff', fontSize: 15, fontFamily: FONT.extraBold },
  sellerHeaderSubtitle: { color: '#94a3b8', fontSize: 10.5, fontFamily: FONT.medium, marginTop: 1 },
  sellerAddBtn: { backgroundColor: '#0284c7', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, flexDirection: 'row', alignItems: 'center', gap: 4 },
  sellerAddBtnText: { color: '#ffffff', fontSize: 11, fontFamily: FONT.bold },

  ecomNavBar: { flexDirection: 'row', backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  ecomNavItem: { flex: 1, alignItems: 'center', paddingVertical: 9, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  ecomNavItemActive: { borderBottomColor: '#0284c7' },
  ecomNavText: { fontSize: 10, fontFamily: FONT.medium, color: '#64748b' },
  ecomNavTextActive: { fontSize: 10, fontFamily: FONT.bold, color: '#0284c7' },

  analyticsGrid: { flexDirection: 'row', gap: 10 },
  analyticsCard: { flex: 1, borderRadius: 12, padding: 12, gap: 4 },
  analyticsTitle: { color: 'rgba(255,255,255,0.85)', fontSize: 9.5, fontFamily: FONT.extraBold, letterSpacing: 0.3 },
  analyticsValue: { color: '#ffffff', fontSize: 19, fontFamily: FONT.extraBold },
  analyticsSub: { color: 'rgba(255,255,255,0.75)', fontSize: 9.5, fontFamily: FONT.medium },

  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiBox: { flex: 1, backgroundColor: '#ffffff', borderRadius: 12, padding: 10, alignItems: 'center', gap: 2 },
  kpiVal: { fontSize: 17, fontFamily: FONT.extraBold, color: '#0f172a' },
  kpiLbl: { fontSize: 10, fontFamily: FONT.bold, color: '#64748b' },

  tableHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  tableHeaderTitle: { fontSize: 13, fontFamily: FONT.bold, color: '#0f172a' },
  tableHeaderCount: { fontSize: 11, fontFamily: FONT.medium, color: '#64748b' },

  mgmtProductCard: { backgroundColor: '#ffffff', borderRadius: 12, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12, },
  mgmtProductImg: { width: 44, height: 44, borderRadius: 8 },
  mgmtProductImgPlaceholder: { width: 44, height: 44, borderRadius: 8, backgroundColor: '#e0f2fe', alignItems: 'center', justifyContent: 'center' },
  mgmtProductName: { fontSize: 12.5, fontFamily: FONT.bold, color: '#0f172a' },
  mgmtProductMeta: { fontSize: 10.5, fontFamily: FONT.medium, color: '#64748b' },
  updatePhotoBtn: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: '#e0f2fe' },
  updatePhotoBtnText: { fontSize: 10, fontFamily: FONT.bold, color: '#0284c7' },

  settingsCard: { backgroundColor: '#ffffff', borderRadius: 12, padding: 14, gap: 12, },
  settingsCardTitle: { fontSize: 14, fontFamily: FONT.bold, color: '#0f172a' },
  settingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  settingLabel: { fontSize: 12, fontFamily: FONT.bold, color: '#0f172a' },
  saveSettingsBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#0284c7', borderRadius: RADIUS.md, paddingVertical: 10, marginTop: 6 },
  saveSettingsBtnText: { fontSize: 12.5, fontFamily: FONT.bold, color: '#ffffff' },

  imageBrowseContainer: { gap: 6, marginTop: 2 },
  imageBrowseBtn: { borderStyle: 'dashed', borderWidth: 1.5, borderColor: '#0284c7', borderRadius: RADIUS.md, padding: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f0f9ff', gap: 4 },
  imageBrowseText: { fontSize: 12, fontFamily: FONT.bold, color: '#0284c7' },
  previewImage: { width: 90, height: 90, borderRadius: 8 },
  removeImgBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  removeImgText: { fontSize: 10.5, fontFamily: FONT.bold, color: '#dc2626' },

  hero: { paddingTop: 14, paddingBottom: 10, paddingHorizontal: SPACING.md, gap: 10 },
  headerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  storeBadgeWrap: { width: 48, height: 48, borderRadius: 16, backgroundColor: 'rgba(34, 197, 94, 0.22)', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'rgba(74, 222, 128, 0.45)' },
  logoBadgeWrap: { width: 44, height: 44, borderRadius: 14, backgroundColor: 'rgba(34, 197, 94, 0.22)', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'rgba(74, 222, 128, 0.45)' },
  heroTitle: { color: '#ffffff', fontSize: 20, fontFamily: FONT.extraBold, letterSpacing: -0.2 },
  verifiedTag: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(250, 204, 21, 0.18)', paddingHorizontal: 7, paddingVertical: 2.5, borderRadius: RADIUS.pill, borderWidth: 1, borderColor: 'rgba(250, 204, 21, 0.45)' },
  verifiedTagText: { fontSize: 9.5, fontFamily: FONT.bold, color: '#facc15' },
  heroSubtitle: { color: 'rgba(255,255,255,0.85)', fontSize: 11, fontFamily: FONT.medium, marginTop: 2 },
  liveSyncBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(34, 197, 94, 0.15)', paddingHorizontal: 7, paddingVertical: 2, borderRadius: RADIUS.pill, borderWidth: 1, borderColor: 'rgba(74, 222, 128, 0.3)' },
  livePulseDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#4ade80' },
  liveSyncText: { fontSize: 9.5, fontFamily: FONT.bold, color: '#4ade80' },
  trustHighlightsStrip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6, paddingHorizontal: 12, borderRadius: RADIUS.pill, borderWidth: 1, flexWrap: 'wrap', gap: 6 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cartIconBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' },
  cartIconBtnFilled: { backgroundColor: '#16a34a', borderColor: '#22c55e' },
  cartBadge: { position: 'absolute', top: -3, right: -3, backgroundColor: '#ef4444', minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderWidth: 1.5, borderColor: '#ffffff' },
  cartBadgeText: { color: '#ffffff', fontSize: 9.5, fontFamily: FONT.extraBold },
  searchBarBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#ffffff', borderRadius: RADIUS.md, paddingHorizontal: 12, height: 46, gap: 8 },
  searchInput: { flex: 1, fontFamily: FONT.regular, fontSize: 13, color: '#0f172a' },
  searchShortcutBadge: { backgroundColor: 'rgba(34, 197, 94, 0.12)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, borderWidth: 1, borderColor: 'rgba(74, 222, 128, 0.25)' },
  searchShortcutText: { fontSize: 10, fontFamily: FONT.bold, color: '#16a34a' },
  trustRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', backgroundColor: 'rgba(0,0,0,0.25)', paddingVertical: 6, paddingHorizontal: 10, borderRadius: RADIUS.pill, borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)' },
  trustItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  trustItemText: { fontSize: 10.5, fontFamily: FONT.bold, color: '#ffffff' },
  trustDivider: { width: 1, height: 12, backgroundColor: 'rgba(255,255,255,0.25)' },

  subTabBar: { backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  subTabItem: { flexGrow: 1, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 12, borderBottomWidth: 2.5, borderBottomColor: 'transparent' },
  subTabItemActive: { borderBottomColor: '#15803d' },
  subTabItemActiveDark: { borderBottomColor: '#22c55e' },
  subTabText: { fontSize: 12.5, fontFamily: FONT.medium, color: '#64748b' },
  subTabTextActive: { color: '#15803d', fontFamily: FONT.bold },
  subTabTextActiveDark: { color: '#4ade80', fontFamily: FONT.bold },
  categoryFilterRow: { backgroundColor: 'transparent', flexGrow: 0, height: 52, minHeight: 52 },
  filterChip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: RADIUS.pill, borderWidth: 1.5, borderColor: '#cbd5e1', backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center', minHeight: 34 },
  filterChipText: { fontSize: 12, fontFamily: FONT.bold, color: '#334155', textAlign: 'center', includeFontPadding: false, lineHeight: 16 },

  premiumCategoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    minHeight: 36,
  },
  premiumCategoryChipActive: {
    backgroundColor: '#15803d',
    borderWidth: 1.5,
    borderColor: '#166534',
    ...premiumShadow('#15803d', 'sm'),
  },
  premiumCategoryChipActiveDark: {
    backgroundColor: '#15803d',
    borderWidth: 1.5,
    borderColor: '#22c55e',
    ...premiumShadow('#15803d', 'sm'),
  },
  premiumCategoryChipInactive: {
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
  },
  premiumCategoryChipInactiveDark: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  premiumCategoryChipActiveDeals: {
    backgroundColor: '#d97706',
    borderWidth: 1.5,
    borderColor: '#b45309',
    ...premiumShadow('#d97706', 'sm'),
  },
  premiumCategoryChipInactiveDeals: {
    backgroundColor: '#fffbeb',
    borderWidth: 1.5,
    borderColor: '#fde68a',
  },
  premiumCategoryChipInactiveDealsDark: {
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderWidth: 1.5,
    borderColor: 'rgba(245, 158, 11, 0.3)',
  },
  premiumCategoryChipActiveDanger: {
    backgroundColor: '#dc2626',
    borderWidth: 1.5,
    borderColor: '#b91c1c',
    ...premiumShadow('#dc2626', 'sm'),
  },
  premiumCategoryChipInactiveDanger: {
    backgroundColor: '#fee2e2',
    borderWidth: 1.5,
    borderColor: '#fca5a5',
  },
  premiumCategoryChipText: {
    fontSize: 12,
    lineHeight: 16,
    includeFontPadding: false,
  },
  premiumCategoryChipTextActive: {
    color: '#ffffff',
    fontFamily: FONT.bold,
  },
  premiumCategoryChipTextInactive: {
    color: '#334155',
    fontFamily: FONT.semiBold,
  },
  premiumCategoryChipTextInactiveDark: {
    color: '#e2e8f0',
    fontFamily: FONT.semiBold,
  },
  hotPill: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: RADIUS.xs,
    marginLeft: 2,
    borderWidth: 1,
    borderColor: '#fde68a',
  },
  hotPillText: {
    fontSize: 8.5,
    fontFamily: FONT.extraBold,
    color: '#b45309',
  },
  toolbarIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: '#f0fdf4',
    borderWidth: 1.5,
    borderColor: '#bbf7d0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolbarTitle: {
    fontSize: 13.5,
    fontFamily: FONT.extraBold,
    color: '#0f172a',
    letterSpacing: 0.2,
  },
  toolbarCountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  statusPulseDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#16a34a',
  },
  toolbarCountText: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
    color: '#15803d',
  },
  toolbarSubText: {
    fontSize: 10.5,
    fontFamily: FONT.medium,
    color: '#64748b',
    marginTop: 1,
  },
  segmentedControlWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    borderRadius: RADIUS.pill,
    padding: 3,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 2,
  },
  segmentBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: 'transparent',
  },
  segmentBtnActive: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    ...premiumShadow('#000000', 'sm'),
  },
  segmentBtnActiveDark: {
    backgroundColor: 'rgba(34, 197, 94, 0.22)',
    borderWidth: 1,
    borderColor: 'rgba(74, 222, 128, 0.4)',
  },
  segmentBtnText: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#64748b',
  },
  segmentBtnTextActive: {
    fontFamily: FONT.bold,
    color: '#0f172a',
  },
  segmentBtnTextActiveDark: {
    fontFamily: FONT.bold,
    color: '#4ade80',
  },
  grid: { padding: SPACING.md, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-start', rowGap: 10, columnGap: 10, paddingBottom: 170, maxWidth: 1200, width: '100%', alignSelf: 'center' },
  emptyCenter: { width: '100%', alignItems: 'center', justifyContent: 'center', padding: 50, gap: 8 },
  emptyText: { fontSize: 13, fontFamily: FONT.medium, color: '#94a3b8' },

  card: { width: (Platform.OS === 'web' ? 'calc(50% - 6px)' : '48.4%') as any, backgroundColor: '#ffffff', borderRadius: RADIUS.lg, padding: 8, gap: 4, overflow: 'hidden' },
  cardBadgeRow: { position: 'absolute', top: 6, left: 6, zIndex: 10 },
  certifiedTag: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: '#fef3c7', paddingHorizontal: 6, paddingVertical: 2, borderRadius: RADIUS.xs, borderWidth: 1, borderColor: '#fde68a' },
  certifiedTagText: { fontSize: 8.5, fontFamily: FONT.extraBold, color: '#92400e' },
  productImage: { width: '100%', height: 125, borderRadius: RADIUS.md },
  productImagePlaceholder: { backgroundColor: '#dcfce7', alignItems: 'center', justifyContent: 'center' },
  cardContent: { gap: 4, flex: 1, justifyContent: 'space-between' },
  productCategoryTag: { fontSize: 9.5, fontFamily: FONT.bold, color: '#0284c7', textTransform: 'uppercase' },
  productName: { fontSize: 12, fontFamily: FONT.bold, color: '#0f172a', minHeight: 32, lineHeight: 15 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 3 },
  productPrice: { fontSize: 14, fontFamily: FONT.extraBold, color: '#166534' },
  productUnit: { fontSize: 9.5, fontFamily: FONT.medium, color: '#64748b' },

  listRowCard: { width: '100%', flexDirection: 'row', alignItems: 'center', backgroundColor: '#ffffff', borderRadius: RADIUS.md, padding: 8, },

  addBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, backgroundColor: '#15803d', paddingVertical: 8, borderRadius: RADIUS.md, marginTop: 4 },
  addBtnActive: { backgroundColor: '#166534' },
  addBtnDisabled: { backgroundColor: '#e2e8f0' },
  addBtnText: { fontSize: 11, fontFamily: FONT.bold, color: '#ffffff' },

  cartFooterBanner: { position: 'absolute', bottom: 14, left: 12, right: 12, backgroundColor: '#15803d', borderRadius: RADIUS.lg, paddingVertical: 11, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', ...premiumShadow('#0f172a', 'md') },
  cartFooterBadge: { backgroundColor: '#ffffff', width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  cartFooterBadgeText: { color: '#15803d', fontSize: 13, fontFamily: FONT.extraBold },
  cartFooterText: { color: '#ffffff', fontSize: 13, fontFamily: FONT.bold },
  cartFooterSub: { color: 'rgba(255,255,255,0.9)', fontSize: 11, fontFamily: FONT.medium },
  cartFooterAction: { color: '#ffffff', fontSize: 12.5, fontFamily: FONT.bold },

  cartItemRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#ffffff', padding: 12, borderRadius: 10, borderWidth: 1, borderColor: '#e2e8f0' },
  qtyBtn: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#f1f5f9', alignItems: 'center', justifyContent: 'center' },
  checkoutBox: { backgroundColor: '#ffffff', borderRadius: 12, padding: 14, gap: 10, marginTop: 10 },
  payMethodBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 9, borderRadius: 8, borderWidth: 1, borderColor: '#cbd5e1' },
  payMethodBtnActive: { backgroundColor: '#15803d', borderColor: '#166534' },
  payMethodText: { fontSize: 11.5, fontFamily: FONT.bold, color: '#334155' },
  placeOrderBtn: { backgroundColor: '#15803d', borderRadius: 10, paddingVertical: 12, alignItems: 'center', marginTop: 8 },
  placeOrderBtnText: { color: '#ffffff', fontSize: 14, fontFamily: FONT.bold },

  qrBox: { padding: 14, backgroundColor: '#ffffff', borderRadius: RADIUS.lg, marginVertical: 6 },
  upiCopyBadge: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#f0fdf4', paddingHorizontal: 12, paddingVertical: 6, borderRadius: RADIUS.pill, borderWidth: 1, borderColor: '#bbf7d0' },
  copyBtn: { backgroundColor: '#15803d', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, flexDirection: 'row', alignItems: 'center', gap: 4 },

  modalOverlay: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(15, 23, 42, 0.65)', justifyContent: 'center', alignItems: 'center', padding: 20, zIndex: 999 },
  modalContent: { width: '100%', maxWidth: 460, backgroundColor: '#ffffff', borderRadius: RADIUS.xl, padding: SPACING.lg },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  modalTitle: { fontSize: 14.5, fontFamily: FONT.bold, color: '#0f172a' },
  inputLabel: { fontSize: 11, fontFamily: FONT.bold, color: '#334155', marginTop: 8, marginBottom: 3 },
  modalInput: { borderWidth: 1.5, borderColor: '#e2e8f0', borderRadius: RADIUS.md, paddingHorizontal: 10, paddingVertical: 7, fontSize: 12.5, color: '#0f172a', backgroundColor: '#f8fafc' },
  errorText: { fontSize: 11, fontFamily: FONT.bold, color: '#dc2626', marginTop: 8 },
  modalSubmitBtn: { marginTop: 14, borderRadius: RADIUS.md, paddingVertical: 11, backgroundColor: '#15803d', alignItems: 'center' },
  modalSubmitText: { color: '#ffffff', fontFamily: FONT.bold, fontSize: 13 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.pill },
  badgeText: { fontSize: 9, fontFamily: FONT.extraBold },

  maintenanceContainer: { flex: 1, backgroundColor: '#f8fafc', justifyContent: 'center', alignItems: 'center' },
  maintenanceContent: { paddingHorizontal: 20, paddingVertical: 32, alignItems: 'center', maxWidth: 520, width: '100%', gap: 14 },
  maintenanceHeaderBanner: { width: '100%', alignItems: 'center', justifyContent: 'center', backgroundColor: '#f0fdf4', borderRadius: RADIUS.xl, padding: 16, borderWidth: 1.5, borderColor: '#bbf7d0' },
  maintenanceImg: { width: '100%', height: 210 },
  maintenanceBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#fef2f2', borderWidth: 1.5, borderColor: '#fca5a5', paddingHorizontal: 14, paddingVertical: 6, borderRadius: RADIUS.pill },
  maintenanceBadgeText: { fontSize: 11, fontFamily: FONT.extraBold, color: '#dc2626', letterSpacing: 0.6 },
  maintenanceTitle: { fontSize: 22, fontFamily: FONT.extraBold, color: '#0f172a', textAlign: 'center', letterSpacing: -0.4 },
  maintenanceSubPunjabi: { fontSize: 14, fontFamily: FONT.extraBold, color: '#15803d', textAlign: 'center', lineHeight: 21, backgroundColor: '#dcfce7', paddingHorizontal: 14, paddingVertical: 10, borderRadius: RADIUS.md, borderWidth: 1, borderColor: '#86efac' },
  maintenanceSub: { fontSize: 12.5, fontFamily: FONT.medium, color: '#64748b', textAlign: 'center', lineHeight: 19 },
  teaserStack: { width: '100%', gap: 10, marginVertical: 4 },
  teaserItem: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#ffffff', padding: 12, borderRadius: RADIUS.lg, ...premiumShadow('#0f172a', 'sm') },
  teaserIconCircle: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  teaserTitle: { fontSize: 13, fontFamily: FONT.bold, color: '#0f172a' },
  teaserSub: { fontSize: 11, fontFamily: FONT.medium, color: '#64748b', marginTop: 1 },
  maintenanceBox: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#f0f9ff', borderRadius: RADIUS.lg, padding: 12, marginTop: 4 },
  pulseDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#0284c7' },
  maintenanceBoxText: { flex: 1, fontSize: 12, fontFamily: FONT.medium, color: '#0369a1', lineHeight: 18 },
  maintenanceBtnRow: { flexDirection: 'row', gap: 10, marginTop: 10, width: '100%' },
  maintenanceRefreshBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#16a34a', paddingVertical: 13, borderRadius: RADIUS.md, ...premiumShadow('#16a34a', 'sm') },
  maintenanceRefreshBtnText: { fontSize: 13.5, fontFamily: FONT.bold, color: '#ffffff' },
  maintenanceSupportBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#dcfce7', borderWidth: 1.5, borderColor: '#86efac', paddingVertical: 13, borderRadius: RADIUS.md },
  maintenanceSupportBtnText: { fontSize: 13.5, fontFamily: FONT.bold, color: '#15803d' },
});


function HotDealPopupModal({
  visible,
  featuredProduct,
  headlineTitle,
  onClose,
  onAddToCartAndBuy,
}: {
  visible: boolean;
  featuredProduct: Product | null;
  headlineTitle: string;
  onClose: () => void;
  onAddToCartAndBuy: (product: Product) => void;
}) {
  if (!visible || !featuredProduct) return null;

  const sellingPrice = Number(featuredProduct.price);
  const mrpPrice = Math.round(sellingPrice * 1.35);
  const discountPercent = Math.round(((mrpPrice - sellingPrice) / mrpPrice) * 100);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.75)', justifyContent: 'center', alignItems: 'center', padding: 14 }}>
        <View style={{ width: '100%', maxWidth: 290, backgroundColor: '#ffffff', borderRadius: 14, overflow: 'hidden', borderWidth: 1.5, borderColor: '#ea580c', ...premiumShadow('#0f172a', 'md') }}>
          
          {/* Fire Orange Gradient Header */}
          <LinearGradient colors={['#ea580c', '#c2410c']} style={{ paddingVertical: 8, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, paddingRight: 6 }}>
              <Ionicons name="flame" size={16} color="#fef08a" />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: '#ffffff', letterSpacing: 0.2 }} numberOfLines={1}>
                  {headlineTitle || '🔥 LIMITED TIME HOT DEAL OFFER!'}
                </Text>
                <Text style={{ fontSize: 9, fontFamily: FONT.medium, color: '#fed7aa' }} numberOfLines={1}>
                  Special Farmer Offer · Express Delivery
                </Text>
              </View>
            </View>

            {/* X Cross Close Button */}
            <TouchableOpacity
              onPress={() => {
                tap();
                onClose();
              }}
              style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(255, 255, 255, 0.25)', alignItems: 'center', justifyContent: 'center' }}
            >
              <Ionicons name="close" size={15} color="#ffffff" />
            </TouchableOpacity>
          </LinearGradient>

          {/* Modal Body Card */}
          <View style={{ padding: 10, alignItems: 'center', gap: 6 }}>
            
            {/* Discount Badge */}
            <View style={{ alignSelf: 'flex-start', backgroundColor: '#fff7ed', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 5, borderWidth: 1, borderColor: '#ffedd5', flexDirection: 'row', alignItems: 'center', gap: 3 }}>
              <Ionicons name="sparkles" size={11} color="#ea580c" />
              <Text style={{ fontSize: 9.5, fontFamily: FONT.extraBold, color: '#c2410c' }}>
                🔥 SAVE {discountPercent > 0 ? discountPercent : 35}% OFF TODAY!
              </Text>
            </View>

            {/* Featured Product Image */}
            {(() => {
              const displayImg = getProductDisplayImage(featuredProduct);
              return displayImg ? (
                <Image source={{ uri: displayImg }} style={{ width: '100%', height: 76, borderRadius: 8 }} resizeMode="contain" />
              ) : (
                <View style={{ width: '100%', height: 68, borderRadius: 8, backgroundColor: '#f0fdf4', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="leaf" size={30} color="#15803d" />
                </View>
              );
            })()}

            {/* Product Title & Brand */}
            <View style={{ width: '100%', alignItems: 'center', gap: 1 }}>
              <Text style={{ fontSize: 9, fontFamily: FONT.bold, color: '#0284c7', textTransform: 'uppercase', letterSpacing: 0.4 }} numberOfLines={1}>
                {(featuredProduct as any).brand || 'FarmsKing Certified Hot Sale'}
              </Text>
              <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: '#0f172a', textAlign: 'center' }} numberOfLines={1}>
                {featuredProduct.name}
              </Text>
            </View>

            {/* Pricing Section */}
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, backgroundColor: '#f8fafc', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: '#e2e8f0' }}>
              <Text style={{ fontSize: 16, fontFamily: FONT.extraBold, color: '#16a34a' }}>
                ₹{sellingPrice.toLocaleString('en-IN')}
              </Text>
              <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: '#94a3b8', textDecorationLine: 'line-through' }}>
                M.R.P. ₹{mrpPrice.toLocaleString('en-IN')}
              </Text>
              <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: '#ea580c' }}>
                / {featuredProduct.unit}
              </Text>
            </View>

            {/* Urgency Stock Tag */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
              <Ionicons name="time" size={11} color="#b45309" />
              <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: '#b45309' }}>
                ⚡ Limited Stock Offer!
              </Text>
            </View>

            {/* Action Buttons */}
            <View style={{ width: '100%', gap: 5, marginTop: 2 }}>
              <TouchableOpacity
                style={{ backgroundColor: '#15803d', paddingVertical: 8, borderRadius: 9, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 5, ...premiumShadow('#15803d', 'sm') }}
                onPress={() => {
                  tap();
                  onAddToCartAndBuy(featuredProduct);
                }}
              >
                <Ionicons name="cart" size={14} color="#ffffff" />
                <Text style={{ color: '#ffffff', fontSize: 11.5, fontFamily: FONT.extraBold }}>
                  Add to Cart &amp; Buy (₹{sellingPrice.toLocaleString('en-IN')})
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={{ backgroundColor: '#f1f5f9', paddingVertical: 6, borderRadius: 8, alignItems: 'center', justifyContent: 'center' }}
                onPress={() => {
                  tap();
                  onClose();
                }}
              >
                <Text style={{ color: '#64748b', fontSize: 10, fontFamily: FONT.bold }}>
                  Dismiss
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}
