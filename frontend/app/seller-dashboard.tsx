import React, { useState, useEffect, useMemo } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  SafeAreaView,
  StatusBar,
  Image,
  Platform,
  Modal,
 RefreshControl } from 'react-native';
import { useRouter } from 'expo-router';
import { MaterialCommunityIcons, Ionicons, FontAwesome5 } from '@expo/vector-icons';
import { apiClient } from '@/src/api/client';
import { lookupPincode } from '@/src/api/pincode.api';
import * as ImagePicker from 'expo-image-picker';
import { BrandLogo } from '@/src/components/BrandLogo';
import { useAuth } from '@/src/store/auth-context';
import { RADIUS, FONT } from '@/constants/theme';
import { usePullToRefresh } from '@/src/hooks/usePullToRefresh';
import {
  getCategoryFieldConfig,
  getAllCategoryConfigs,
  CategoryFieldConfig,
} from '@/constants/categorySchema';
import { showAppToast } from '@/src/components/GlobalToastHost';

export interface ProductVariantItem {
  id: string;
  packSize: string;
  price: string;
  mrp: string;
  stockQty: string;
  sku: string;
  deadWeightKg: string;
  lengthCm: string;
  widthCm: string;
  heightCm: string;
}

export default function SellerDashboardScreen() {
  const { refreshing, onRefresh } = usePullToRefresh();
  const router = useRouter();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [hasStore, setHasStore] = useState(false);
  const [storeData, setStoreData] = useState<any>(null);
  const [sellerOrders, setSellerOrders] = useState<any[]>([]);
  const [updatingSubOrderId, setUpdatingSubOrderId] = useState<string | null>(null);
  const [togglingProductId, setTogglingProductId] = useState<string | null>(null);
  const [sellerWorkspaceTab, setSellerWorkspaceTab] = useState<'ORDERS' | 'PRODUCTS'>('ORDERS');
  const [stats, setStats] = useState<any>({
    activeProducts: 0,
    totalOrders: 0,
    pendingPayoutsAmount: 0,
    settledPayoutsAmount: 0,
    commissionRate: 10.0,
  });

  // Onboarding Wizard Step (1 to 5)
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [showAgreementModal, setShowAgreementModal] = useState(false);

  // Seller Type: FARMER vs COMMERCIAL
  const [sellerType, setSellerType] = useState<'FARMER' | 'COMMERCIAL'>('FARMER');

  // Step 1: Business Identity & Brand Details
  const [storeName, setStoreName] = useState('');
  const [slug, setSlug] = useState('');
  const [entityType, setEntityType] = useState<'PROPRIETORSHIP' | 'PARTNERSHIP' | 'PVT_LTD' | 'INDIVIDUAL_FARMER' | 'PESTICIDE_DEALER'>('INDIVIDUAL_FARMER');
  const [legalName, setLegalName] = useState('');

  // Step 2: Legal & Tax Compliance & FSSAI
  const [gstin, setGstin] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [wantsToSellFood, setWantsToSellFood] = useState(false);
  const [fssaiNo, setFssaiNo] = useState('');
  const [fssaiExpiryDate, setFssaiExpiryDate] = useState('');
  const [agriLicenseNo, setAgriLicenseNo] = useState('');
  const [agriLicenseExpiryDate, setAgriLicenseExpiryDate] = useState('');
  const [seedLicenseNo, setSeedLicenseNo] = useState('');
  const [seedLicenseExpiry, setSeedLicenseExpiry] = useState('');
  const [pesticideLicenseNo, setPesticideLicenseNo] = useState('');
  const [pesticideLicenseExpiry, setPesticideLicenseExpiry] = useState('');
  const [fertilizerLicenseNo, setFertilizerLicenseNo] = useState('');
  const [fertilizerLicenseExpiry, setFertilizerLicenseExpiry] = useState('');
  const [aadhaarLast4, setAadhaarLast4] = useState('');
  const [isCompositionDealer, setIsCompositionDealer] = useState(false);
  const [gstEnrolmentId, setGstEnrolmentId] = useState('');
  const [gstStateDetected, setGstStateDetected] = useState<string | null>(null);

  // Step 3: Bank Account & Live IFSC Auto-Lookup
  const [bankAccountNo, setBankAccountNo] = useState('');
  const [confirmAccountNo, setConfirmAccountNo] = useState('');
  const [bankIfsc, setBankIfsc] = useState('');
  const [bankHolderName, setBankHolderName] = useState('');
  const [isIfscLoading, setIsIfscLoading] = useState(false);
  const [ifscDetails, setIfscDetails] = useState<{ bank: string; branch: string; city: string; state: string; address: string } | null>(null);
  const [ifscError, setIfscError] = useState<string | null>(null);

  // Step 4: Logistics & Pickup Warehouse Hub
  const [pickupAddress, setPickupAddress] = useState('');
  const [pickupPincode, setPickupPincode] = useState('');
  const [pickupCity, setPickupCity] = useState('');
  const [pickupState, setPickupState] = useState('');
  const [pickupPostOffice, setPickupPostOffice] = useState('');
  const [pickupLandmark, setPickupLandmark] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [contactMobile, setContactMobile] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [isPincodeLoading, setIsPincodeLoading] = useState(false);

  // Step 5: Document Uploads & Verification
  const [sellerPhotoDoc, setSellerPhotoDoc] = useState<string | null>(null);
  const [businessLogoDoc, setBusinessLogoDoc] = useState<string | null>(null);
  const [gstCertDoc, setGstCertDoc] = useState<string | null>(null);
  const [panCardDoc, setPanCardDoc] = useState<string | null>(null);
  const [chequeDoc, setChequeDoc] = useState<string | null>(null);
  const [aadhaarFrontDoc, setAadhaarFrontDoc] = useState<string | null>(null);
  const [aadhaarBackDoc, setAadhaarBackDoc] = useState<string | null>(null);
  const [fssaiCertDoc, setFssaiCertDoc] = useState<string | null>(null);
  const [tradeLicenseDoc, setTradeLicenseDoc] = useState<string | null>(null);
  const [seedLicenseDoc, setSeedLicenseDoc] = useState<string | null>(null);
  const [pesticideLicenseDoc, setPesticideLicenseDoc] = useState<string | null>(null);
  const [fertilizerLicenseDoc, setFertilizerLicenseDoc] = useState<string | null>(null);
  const [termsAccepted, setTermsAccepted] = useState(false);

  // Validation Error State
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Product Builder State with 4 Mandatory Photo Angles & Dimensional Metrics
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [productName, setProductName] = useState('');
  const [skuCode, setSkuCode] = useState(`FK-${Math.floor(100000 + Math.random() * 900000)}`);
  const [unitsInBox, setUnitsInBox] = useState('1');
  const [isDangerousGood, setIsDangerousGood] = useState(false);
  const [productPrice, setProductPrice] = useState('');
  const [newMrpPrice, setNewMrpPrice] = useState('');
  const [productCategorySlug, setProductCategorySlug] = useState<'bio-fertilizers' | 'handmade-products' | 'pesticides' | 'khad-spray' | 'food-products'>('bio-fertilizers');
  const [productCategory, setProductCategory] = useState('Bio & Organics');
  const [isFarmerMadeProduct, setIsFarmerMadeProduct] = useState(false);
  const [packSizes, setPackSizes] = useState<string[]>([]);
  const [newBrand, setNewBrand] = useState('FarmsKing Certified');
  const [newUnit, setNewUnit] = useState('kg');
  const [stockQty, setStockQty] = useState('50');
  const [hsnCode, setHsnCode] = useState('120991');
  const [newGstRate, setNewGstRate] = useState('0%');

  // Dropdown Toggle States
  const [showBrandDropdown, setShowBrandDropdown] = useState(false);
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);
  const [showOrganicCertDropdown, setShowOrganicCertDropdown] = useState(false);
  const [showPhysicalFormDropdown, setShowPhysicalFormDropdown] = useState(false);
  const [showModeOfActionDropdown, setShowModeOfActionDropdown] = useState(false);
  const [showToxicityDropdown, setShowToxicityDropdown] = useState(false);

  // Dimensional Metrics Inputs (in cm & kg)
  const [deadWeightKg, setDeadWeightKg] = useState('0.5');
  const [lengthCm, setLengthCm] = useState('10');
  const [widthCm, setWidthCm] = useState('10');
  const [heightCm, setHeightCm] = useState('10');

  // Dynamic Product Variants Matrix (Per-Variant Price, Stock, Weight & Shiprocket Dimensions)
  const [productVariants, setProductVariants] = useState<ProductVariantItem[]>([
    {
      id: 'var-1',
      packSize: '1 Kg',
      price: '450',
      mrp: '600',
      stockQty: '50',
      sku: `FK-${Math.floor(100000 + Math.random() * 900000)}`,
      deadWeightKg: '1.0',
      lengthCm: '15',
      widthCm: '10',
      heightCm: '8',
    },
  ]);

  const addVariantByChip = (sz: string) => {
    const exists = productVariants.some((v) => v.packSize === sz);
    if (exists) {
      if (productVariants.length > 1) {
        setProductVariants(productVariants.filter((v) => v.packSize !== sz));
      } else {
        showAlert('Primary Variant Required ⚠️', 'At least 1 product variant is required.');
      }
    } else {
      let w = '1.0', l = '15', wi = '10', h = '8';
      if (sz.includes('250') || sz.includes('500 gram')) { w = '0.5'; l = '10'; wi = '10'; h = '5'; }
      else if (sz.includes('5 Kg')) { w = '5.2'; l = '25'; wi = '20'; h = '15'; }
      else if (sz.includes('25 Kg')) { w = '25.5'; l = '50'; wi = '35'; h = '20'; }
      else if (sz.includes('50 Kg')) { w = '50.5'; l = '70'; wi = '45'; h = '30'; }
      else if (sz.includes('5 Litre')) { w = '5.1'; l = '22'; wi = '18'; h = '30'; }

      const newVar: ProductVariantItem = {
        id: `var-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        packSize: sz,
        price: productPrice || '450',
        mrp: newMrpPrice || '600',
        stockQty: '50',
        sku: `FK-${sz.replace(/[^a-zA-Z0-9]/g, '').toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`,
        deadWeightKg: w,
        lengthCm: l,
        widthCm: wi,
        heightCm: h,
      };
      setProductVariants([...productVariants, newVar]);
    }
  };

  const updateVariantField = (id: string, field: keyof ProductVariantItem, val: string) => {
    setProductVariants((prev) =>
      prev.map((v) => (v.id === id ? { ...v, [field]: val } : v))
    );
  };

  const removeVariant = (id: string) => {
    if (productVariants.length <= 1) {
      showAlert('Variant Required ⚠️', 'At least one variant must remain.');
      return;
    }
    setProductVariants((prev) => prev.filter((v) => v.id !== id));
  };

  const addCustomVariant = () => {
    const newVar: ProductVariantItem = {
      id: `var-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      packSize: 'Custom Pack Size',
      price: '500',
      mrp: '650',
      stockQty: '25',
      sku: `FK-VAR-${Math.floor(1000 + Math.random() * 9000)}`,
      deadWeightKg: '1.0',
      lengthCm: '15',
      widthCm: '10',
      heightCm: '10',
    };
    setProductVariants([...productVariants, newVar]);
  };

  // Agri Technical Formulation & Dosage
  const [technicalName, setTechnicalName] = useState('');
  const [dosageInstructions, setDosageInstructions] = useState('');
  const [suitableCrops, setSuitableCrops] = useState('');
  const [targetPests, setTargetPests] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [newTargetCrop, setNewTargetCrop] = useState('');
  const [newTechnicalFormula, setNewTechnicalFormula] = useState('');
  const [newDosageInstructions, setNewDosageInstructions] = useState('');
  const [farmerProducerName, setFarmerProducerName] = useState('');
  const [harvestBatchDate, setHarvestBatchDate] = useState('');
  const [processingMethod, setProcessingMethod] = useState('');
  const [newProductDescription, setNewProductDescription] = useState('');

  // Additional Agri E-Commerce Specifications (BigHaat / AgroStar / Amazon Agri Standards)
  const [physicalForm, setPhysicalForm] = useState('Liquid / Spray');
  const [modeOfAction, setModeOfAction] = useState('Systemic Action');
  const [toxicityBand, setToxicityBand] = useState('🟢 Green (Safe / Organic)');
  const [shelfLife, setShelfLife] = useState('2 Years from Mfg');
  const [returnPolicy, setReturnPolicy] = useState('Replacement Only (Agri Inputs)');

  // 12. FSSAI Packaged Food Compliance & Nutritional Matrix States
  const [isVegProduct, setIsVegProduct] = useState(true);
  const [ingredientsList, setIngredientsList] = useState('');
  const [allergenInfo, setAllergenInfo] = useState('Gluten Free');
  const [energyKcal, setEnergyKcal] = useState('380 Kcal');
  const [proteinG, setProteinG] = useState('8.5 g');
  const [carbsG, setCarbsG] = useState('72 g');
  const [fatG, setFatG] = useState('4.2 g');
  const [sugarG, setSugarG] = useState('1.5 g');
  const [fiberG, setFiberG] = useState('2.8 g');
  const [sodiumMg, setSodiumMg] = useState('35 mg');
  const [foodNetQty, setFoodNetQty] = useState('1 Kg / 1 L');
  const [storageInstruction, setStorageInstruction] = useState('Store in a cool, dry place away from direct sunlight.');
  const [foodShelfLife, setFoodShelfLife] = useState('9 Months from MFD');
  const [organicCertStatus, setOrganicCertStatus] = useState<'Jaivik Bharat Certified' | 'Natural Farmer Direct' | 'Conventional / Regular'>('Jaivik Bharat Certified');

  // 13. Dynamic Category-Specific Attributes (Seeds, Nursery, Nutrition, Protection)
  const [germinationRate, setGerminationRate] = useState('85%');
  const [seedPurity, setSeedPurity] = useState('98%');
  const [sowingSeason, setSowingSeason] = useState('Rabi (Winter)');
  const [seedVarietyType, setSeedVarietyType] = useState('Hybrid F1');
  const [cropDurationDays, setCropDurationDays] = useState('120 - 135 Days');

  // Live Plants & Nursery Specifications
  const [plantAgeHeight, setPlantAgeHeight] = useState('1 - 2 Feet (6 Months)');
  const [plantPropagationType, setPlantPropagationType] = useState('Grafted / Budded');
  const [containerType, setContainerType] = useState('Nursery Polybag');

  // Fertilizer & Nutrition Specifications
  const [npkRatio, setNpkRatio] = useState('19:19:19 NPK');
  const [applicationMethod, setApplicationMethod] = useState('Foliar Spray & Fertigation');

  // Crop Protection Specifications
  const [waitingPeriodPhi, setWaitingPeriodPhi] = useState('14 Days (PHI)');

  // 4 Mandatory Photo Angles
  const [imageFrontUrl, setImageFrontUrl] = useState<string | null>(null);
  const [imageBackLabelUrl, setImageBackLabelUrl] = useState<string | null>(null);
  const [imageDosageUrl, setImageDosageUrl] = useState<string | null>(null);
  const [imageProductUrl, setImageProductUrl] = useState<string | null>(null);
  const [newProductImages, setNewProductImages] = useState<string[]>([]);

  const pickProductPhotos = async () => {
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsMultipleSelection: true,
        quality: 0.7,
        base64: true,
      });
      if (!res.canceled && res.assets && res.assets.length > 0) {
        const uris = res.assets.map((a) => (a.base64 ? `data:image/jpeg;base64,${a.base64}` : a.uri));
        setNewProductImages((prev) => [...prev, ...uris]);
        if (uris[0] && !imageFrontUrl) setImageFrontUrl(uris[0]);
      }
    } catch (err) {
      showAlert('Photo Picker Error', 'Could not open image gallery.');
    }
  };

  const setDefaultSamplePhoto = () => {
    const sampleUrl = 'https://images.unsplash.com/photo-1592417817098-8f3d6ef23a80?q=80&w=600&auto=format&fit=crop';
    setImageFrontUrl(sampleUrl);
    setNewProductImages((prev) => Array.from(new Set([sampleUrl, ...prev])));
    showAlert('Sample Photo Attached 📸', 'Default high-resolution agricultural product sample photo attached successfully!');
  };

  const pickSingleImage = async (setter: (url: string) => void) => {
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.7,
        base64: true,
      });
      if (!res.canceled && res.assets[0]?.uri) {
        const uri = res.assets[0].base64 ? `data:image/jpeg;base64,${res.assets[0].base64}` : res.assets[0].uri;
        setter(uri);
      }
    } catch (err) {
      showAlert('Photo Picker Error', 'Could not open image gallery.');
    }
  };

  const pickDocPhoto = pickSingleImage;

  // Live Dimensional Volumetric Weight & Billable Weight Calculation
  const parsedDeadWeight = parseFloat(deadWeightKg || '0.5');
  const parsedLength = parseFloat(lengthCm || '10');
  const parsedWidth = parseFloat(widthCm || '10');
  const parsedHeight = parseFloat(heightCm || '10');

  const volumetricWeightKg = (parsedLength * parsedWidth * parsedHeight) / 5000;
  const billableWeightKg = Math.max(parsedDeadWeight, volumetricWeightKg);
  const isCodAllowedAuto = !(productCategorySlug === 'khad-spray' || billableWeightKg >= 25);

  const resetProductForm = () => {
    setProductName('');
    setProductPrice('');
    setNewMrpPrice('');
    setProductCategorySlug('bio-fertilizers');
    setStockQty('50');
    setTechnicalName('');
    setDosageInstructions('');
    setSuitableCrops('');
    setTargetPests('');
    setBatchNumber('');
    setExpiryDate('');
    setImageFrontUrl(null);
    setImageBackLabelUrl(null);
    setImageDosageUrl(null);
    setImageProductUrl(null);
  };

  // Edit state for resubmitting rejected or modifying store
  const [isEditingRejected, setIsEditingRejected] = useState(false);

  // Product Type selection before builder: 'FOOD' | 'FARM'
  const [productType, setProductType] = useState<'FOOD' | 'FARM' | null>(null);

  // QA & Developer Testing Account Bypass (Mobile: 9501529971)
  const isTestingAccount = Boolean(
    (user && (user.mobile === '9501529971' || (user as any).farmMobile === '9501529971')) ||
    storeData?.panNumber === 'BFAPS5771J' ||
    storeData?.seller?.mobile === '9501529971'
  );

  // Domain Approval & License Compliance Checks (Mutual Exclusivity: Food vs Chemical)
  const hasFssaiLicense = Boolean(
    isTestingAccount ||
    (storeData?.fssaiNo && storeData.fssaiNo.trim()) ||
    (fssaiNo && fssaiNo.trim())
  );

  const hasChemicalLicense = Boolean(
    isTestingAccount ||
    (storeData?.pesticideLicenseNo && storeData.pesticideLicenseNo.trim()) ||
    (storeData?.fertilizerLicenseNo && storeData.fertilizerLicenseNo.trim()) ||
    (storeData?.agriLicenseNo && storeData.agriLicenseNo.trim()) ||
    storeData?.entityType === 'PESTICIDE_DEALER' ||
    (pesticideLicenseNo && pesticideLicenseNo.trim()) ||
    (fertilizerLicenseNo && fertilizerLicenseNo.trim()) ||
    (agriLicenseNo && agriLicenseNo.trim()) ||
    entityType === 'PESTICIDE_DEALER'
  );

  // A seller cannot be both Food and Chemical seller (except official testing account)!
  const isChemicalSeller = isTestingAccount ? false : hasChemicalLicense;
  const isFoodSeller = isTestingAccount ? false : (hasFssaiLicense && !hasChemicalLicense);

  // Active Category Config derived from Category Attribute Engine
  const activeCategoryConfig = useMemo(() => {
    return getCategoryFieldConfig(productCategory, productType || undefined);
  }, [productCategory, productType]);

  const availableCategories = useMemo(() => {
    const all = getAllCategoryConfigs();
    if (isTestingAccount) {
      if (productType === 'FOOD') return all.filter((c) => c.type === 'FOOD');
      if (productType === 'FARM') return all.filter((c) => c.type === 'FARM');
      return all;
    }
    if (productType === 'FOOD') {
      if (isChemicalSeller) return [];
      return all.filter((c) => c.type === 'FOOD');
    }
    if (productType === 'FARM') {
      if (isFoodSeller) {
        return all.filter((c) => c.type === 'FARM' && !c.isPesticideOrProtection && c.slug !== 'fertilizers');
      }
      return all.filter((c) => c.type === 'FARM');
    }
    return all;
  }, [productType, isChemicalSeller, isFoodSeller, isTestingAccount]);

  useEffect(() => {
    fetchStoreData();
    restoreDraftLocal();
  }, []);

  const populateStoreFields = (data: any) => {
    if (!data) return;
    if (data.sellerType) setSellerType(data.sellerType);
    if (data.storeName) setStoreName(data.storeName);
    if (data.slug) setSlug(data.slug);
    if (data.legalName) setLegalName(data.legalName);
    if (data.gstin) setGstin(data.gstin);
    if (data.panNumber) setPanNumber(data.panNumber);
    if (data.wantsToSellFood !== undefined) setWantsToSellFood(data.wantsToSellFood);
    if (data.fssaiNo) setFssaiNo(data.fssaiNo);
    if (data.fssaiExpiryDate) setFssaiExpiryDate(String(data.fssaiExpiryDate).slice(0, 10));
    if (data.fssaiCertificateUrl) setFssaiCertDoc(data.fssaiCertificateUrl);
    if (data.agriLicenseNo) setAgriLicenseNo(data.agriLicenseNo);
    if (data.agriLicenseExpiryDate) setAgriLicenseExpiryDate(String(data.agriLicenseExpiryDate).slice(0, 10));
    if (data.seedLicenseNo) setSeedLicenseNo(data.seedLicenseNo);
    if (data.seedLicenseExpiry) setSeedLicenseExpiry(String(data.seedLicenseExpiry).slice(0, 10));
    if (data.seedLicenseDocUrl) setSeedLicenseDoc(data.seedLicenseDocUrl);
    if (data.pesticideLicenseNo) setPesticideLicenseNo(data.pesticideLicenseNo);
    if (data.pesticideLicenseExpiry) setPesticideLicenseExpiry(String(data.pesticideLicenseExpiry).slice(0, 10));
    if (data.pesticideLicenseDocUrl) setPesticideLicenseDoc(data.pesticideLicenseDocUrl);
    if (data.fertilizerLicenseNo) setFertilizerLicenseNo(data.fertilizerLicenseNo);
    if (data.fertilizerLicenseExpiry) setFertilizerLicenseExpiry(String(data.fertilizerLicenseExpiry).slice(0, 10));
    if (data.fertilizerLicenseDocUrl) setFertilizerLicenseDoc(data.fertilizerLicenseDocUrl);
    if (data.aadhaarLast4) setAadhaarLast4(data.aadhaarLast4);
    if (data.isCompositionDealer !== undefined) setIsCompositionDealer(Boolean(data.isCompositionDealer));
    if (data.gstEnrolmentId) setGstEnrolmentId(data.gstEnrolmentId);
    if (data.bankAccountNo) setBankAccountNo(data.bankAccountNo);
    if (data.bankIfsc) setBankIfsc(data.bankIfsc);
    if (data.bankBeneficiaryName) setBankHolderName(data.bankBeneficiaryName);
    if (data.pickupAddress) setPickupAddress(data.pickupAddress);
    if (data.pickupCity) setPickupCity(data.pickupCity);
    if (data.pickupState) setPickupState(data.pickupState);
    if (data.pickupPincode) setPickupPincode(data.pickupPincode);
    if (data.sellerPhotoUrl) setSellerPhotoDoc(data.sellerPhotoUrl);
    if (data.logoDocUrl) setBusinessLogoDoc(data.logoDocUrl);
    if (data.gstDocUrl) setGstCertDoc(data.gstDocUrl);
    if (data.panDocUrl) setPanCardDoc(data.panDocUrl);
    if (data.chequeDocUrl) setChequeDoc(data.chequeDocUrl);
    if (data.aadhaarFrontUrl) setAadhaarFrontDoc(data.aadhaarFrontUrl);
    if (data.aadhaarBackUrl) setAadhaarBackDoc(data.aadhaarBackUrl);
    if (data.tradeLicenseUrl) setTradeLicenseDoc(data.tradeLicenseUrl);
  };

  const saveDraftLocal = (nextStep?: number) => {
    try {
      const draft = {
        sellerType,
        storeName,
        slug,
        entityType,
        legalName,
        gstin,
        panNumber,
        wantsToSellFood,
        fssaiNo,
        fssaiExpiryDate,
        agriLicenseNo,
        bankAccountNo,
        confirmAccountNo,
        bankIfsc,
        bankHolderName,
        pickupAddress,
        pickupPincode,
        pickupCity,
        pickupState,
        contactPerson,
        contactMobile,
        gstCertDoc,
        panCardDoc,
        chequeDoc,
        aadhaarFrontDoc,
        aadhaarBackDoc,
        tradeLicenseDoc,
        step: nextStep || step,
      };
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem('farmsking_seller_onboarding_draft', JSON.stringify(draft));
      }
    } catch (e) {
      // ignore
    }
  };

  const restoreDraftLocal = () => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = window.localStorage.getItem('farmsking_seller_onboarding_draft');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed.sellerType) setSellerType(parsed.sellerType);
          if (parsed.storeName) setStoreName(parsed.storeName);
          if (parsed.slug) setSlug(parsed.slug);
          if (parsed.entityType) setEntityType(parsed.entityType);
          if (parsed.legalName) setLegalName(parsed.legalName);
          if (parsed.gstin) setGstin(parsed.gstin);
          if (parsed.panNumber) setPanNumber(parsed.panNumber);
          if (parsed.wantsToSellFood !== undefined) setWantsToSellFood(parsed.wantsToSellFood);
          if (parsed.fssaiNo) setFssaiNo(parsed.fssaiNo);
          if (parsed.agriLicenseNo) setAgriLicenseNo(parsed.agriLicenseNo);
          if (parsed.bankAccountNo) setBankAccountNo(parsed.bankAccountNo);
          if (parsed.bankIfsc) setBankIfsc(parsed.bankIfsc);
          if (parsed.bankHolderName) setBankHolderName(parsed.bankHolderName);
          if (parsed.pickupAddress) setPickupAddress(parsed.pickupAddress);
          if (parsed.pickupCity) setPickupCity(parsed.pickupCity);
          if (parsed.pickupState) setPickupState(parsed.pickupState);
          if (parsed.pickupPincode) setPickupPincode(parsed.pickupPincode);
          if (parsed.contactPerson) setContactPerson(parsed.contactPerson);
          if (parsed.contactMobile) setContactMobile(parsed.contactMobile);
          if (parsed.gstCertDoc) setGstCertDoc(parsed.gstCertDoc);
          if (parsed.panCardDoc) setPanCardDoc(parsed.panCardDoc);
          if (parsed.chequeDoc) setChequeDoc(parsed.chequeDoc);
          if (parsed.aadhaarFrontDoc) setAadhaarFrontDoc(parsed.aadhaarFrontDoc);
          if (parsed.aadhaarBackDoc) setAadhaarBackDoc(parsed.aadhaarBackDoc);
          if (parsed.tradeLicenseDoc) setTradeLicenseDoc(parsed.tradeLicenseDoc);
          if (parsed.step) setStep(parsed.step);
        }
      }
    } catch (e) {
      // ignore
    }
  };

  const fetchStoreData = async () => {
    try {
      setLoading(true);
      const res = await apiClient.get('/seller/store/me');
      setStoreData(res.data);
      setHasStore(true);
      populateStoreFields(res.data);
      fetchStats();
      fetchSellerOrders();
    } catch (err: any) {
      setHasStore(false);
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    try {
      const res = await apiClient.get('/seller/dashboard/stats');
      setStats(res.data);
    } catch (err: any) {
      console.log('Error fetching stats:', err);
    }
  };

  const fetchSellerOrders = async () => {
    try {
      const res = await apiClient.get('/seller/orders');
      setSellerOrders(Array.isArray(res.data) ? res.data : []);
    } catch (err: any) {
      console.log('Error fetching seller orders:', err?.response?.data || err?.message);
    }
  };

  const handleUpdateSubOrderStatus = async (subOrderId: string, status: 'ACCEPTED' | 'PACKED') => {
    try {
      setUpdatingSubOrderId(subOrderId);
      await apiClient.patch(`/seller/orders/${subOrderId}/status`, { status });
      await fetchSellerOrders();
      showAlert('Order Updated', `Store sub-order marked as ${status}.`);
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Could not update sub-order status.';
      showAlert('Update Error', Array.isArray(msg) ? msg.join(', ') : msg);
    } finally {
      setUpdatingSubOrderId(null);
    }
  };

  const handleToggleProductActive = async (prod: any) => {
    try {
      setTogglingProductId(prod.id);
      await apiClient.patch(`/products/${prod.id}`, { isActive: !prod.isActive });
      await fetchStoreData();
      showAlert('Catalog Updated', `${prod.name} is now ${!prod.isActive ? 'Active' : 'Paused'}.`);
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Could not update product status.';
      showAlert('Update Error', Array.isArray(msg) ? msg.join(', ') : msg);
    } finally {
      setTogglingProductId(null);
    }
  };

  // Live IFSC Code Auto-Lookup via Razorpay Free Public API
  const handleIfscLookup = async (code: string) => {
    const formatted = code.trim().toUpperCase();
    setBankIfsc(formatted);
    setIfscError(null);
    setIfscDetails(null);

    if (formatted.length === 11) {
      try {
        setIsIfscLoading(true);
        const res = await fetch(`https://ifsc.razorpay.com/${formatted}`);
        if (res.ok) {
          const data = await res.json();
          setIfscDetails({
            bank: data.BANK,
            branch: data.BRANCH,
            city: data.CITY,
            state: data.STATE,
            address: data.ADDRESS,
          });
        } else {
          setIfscError('Invalid IFSC Code. Please check code on cheque leaf.');
        }
      } catch (err) {
        setIfscError('Could not verify IFSC code.');
      } finally {
        setIsIfscLoading(false);
      }
    }
  };

  // Live Pincode Lookup
  const handlePincodeLookup = async (code: string) => {
    setPickupPincode(code);
    if (code.length === 6 && /^\d{6}$/.test(code)) {
      try {
        setIsPincodeLoading(true);
        const res = await lookupPincode(code);
        setPickupCity(res.postOffice && res.postOffice !== res.district ? `${res.postOffice}, ${res.district}` : res.district);
        setPickupState(res.state);
        setPickupPostOffice(res.postOffice);
      } catch (err) {
        // ignore
      } finally {
        setIsPincodeLoading(false);
      }
    }
  };

  const showAlert = (title: string, message: string) => {
    if (Platform.OS === 'web') {
      showAppToast(`${title}\n\n${message}`, 'info');
    } else {
      Alert.alert(title, message);
    }
  };

  const handleGstinChange = (val: string) => {
    const uppercase = val.trim().toUpperCase();
    setGstin(uppercase);

    if (uppercase.length >= 2) {
      const stateCode = uppercase.substring(0, 2);
      const stateMap: Record<string, string> = {
        '03': 'Punjab',
        '06': 'Haryana',
        '07': 'Delhi',
        '08': 'Rajasthan',
        '02': 'Himachal Pradesh',
        '01': 'Jammu & Kashmir',
        '09': 'Uttar Pradesh',
        '27': 'Maharashtra',
        '24': 'Gujarat',
        '10': 'Bihar',
        '19': 'West Bengal',
        '33': 'Tamil Nadu',
        '36': 'Telangana',
        '29': 'Karnataka',
        '37': 'Andhra Pradesh',
        '21': 'Odisha',
        '22': 'Chhattisgarh',
        '23': 'Madhya Pradesh',
        '05': 'Uttarakhand',
        '18': 'Assam',
      };
      setGstStateDetected(stateMap[stateCode] || 'Valid State GST Code');
    } else {
      setGstStateDetected(null);
    }

    if (uppercase.length >= 12) {
      const extractedPan = uppercase.substring(2, 12);
      if (/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(extractedPan)) {
        setPanNumber(extractedPan);
      }
    }
  };

  const [showProductPreviewModal, setShowProductPreviewModal] = useState(false);

  const validateStep1 = () => {
    if (!storeName.trim()) {
      setErrors({ storeName: 'Store Name is required.' });
      showAlert('Required Field ⚠️', 'Please enter your Store / Brand Name.');
      return false;
    }
    setErrors({});
    return true;
  };

  const validateStep2 = () => {
    const isFarmerProducer = sellerType === 'FARMER' || entityType === 'INDIVIDUAL_FARMER';

    // 1. GSTIN Validation: Optional for Farmer/Producer, Mandatory for Commercial Sellers
    if (!isFarmerProducer) {
      if (!gstin.trim()) {
        showAlert('GSTIN Required ⚠️', '15-Digit GSTIN Number is mandatory for Commercial Sellers.');
        return false;
      }
      if (gstin.trim().length !== 15) {
        showAlert('Invalid GSTIN ⚠️', 'Please enter a valid 15-Digit GSTIN Number.');
        return false;
      }
    } else {
      if (gstin.trim() && gstin.trim().length !== 15) {
        showAlert('Invalid GSTIN ⚠️', 'Please enter a valid 15-Digit GSTIN Number or leave it empty.');
        return false;
      }
    }

    // 2. PAN Number Validation
    if (!panNumber.trim() || !/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(panNumber.trim())) {
      showAlert(
        'PAN Required ⚠️',
        isFarmerProducer
          ? 'Please enter a valid 10-Digit PAN Number.'
          : 'Please enter a valid 10-Digit Business PAN Number.'
      );
      return false;
    }

    // 2b. Aadhaar Last 4 Digits (Mandatory for Individual Farmer / Proprietorship KYC)
    if ((isFarmerProducer || entityType === 'PROPRIETORSHIP') && !/^\d{4}$/.test(aadhaarLast4.trim())) {
      showAlert('Aadhaar Last 4 Required ⚠️', 'Please enter the last 4 digits of Owner Aadhaar Card for individual KYC.');
      return false;
    }

    // 3. FSSAI Validation if provided or food enabled
    if (wantsToSellFood || fssaiNo.trim()) {
      if (!fssaiNo.trim() || !/^\d{14}$/.test(fssaiNo.trim())) {
        showAlert('FSSAI Code Error ⚠️', 'FSSAI License Number must be a valid 14-digit numeric code when selling food items.');
        return false;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(fssaiExpiryDate.trim()) || new Date(fssaiExpiryDate) <= new Date()) {
        showAlert('FSSAI Validity Date Required ⚠️', 'Please enter an active FSSAI Expiry Date (YYYY-MM-DD in the future).');
        return false;
      }
    }

    // 3b. Statutory Mutual Exclusivity Check (Food vs Agrochemicals)
    const isSupplyingChemical = Boolean(
      pesticideLicenseNo.trim() ||
      fertilizerLicenseNo.trim() ||
      entityType === 'PESTICIDE_DEALER'
    );
    const isSupplyingFood = Boolean(wantsToSellFood || fssaiNo.trim());

    if (!isTestingAccount && isSupplyingChemical && isSupplyingFood) {
      showAlert(
        'Statutory Restriction: Food & Agrochemicals ⚠️',
        'Under FSSAI (Food Safety) and CIBRC (Insecticides Act) regulations, a seller cannot hold licenses for or list both Edible Food products and Agrochemicals (Pesticides / Chemical Fertilizers) under the same store account. Please register separate specialized accounts for Food and Agrochemicals.'
      );
      return false;
    }

    // 4. Pesticide / Seed Dealer License Notice
    if (entityType === 'PESTICIDE_DEALER' && !agriLicenseNo.trim() && !pesticideLicenseNo.trim() && !seedLicenseNo.trim()) {
      showAlert('Agri Input License Required ⚠️', 'Pesticide / Seed Dealers must provide Seed, Insecticide, or Agri Input License No.');
      return false;
    }
    return true;
  };

  const validateStep3 = () => {
    if (!bankHolderName.trim()) {
      showAlert('Account Holder Required ⚠️', 'Please enter the Account Holder Name matching Bank Passbook / Cheque.');
      return false;
    }
    if (!bankIfsc.trim() || !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(bankIfsc.trim().toUpperCase())) {
      showAlert('IFSC Code Required ⚠️', 'Please enter a valid 11-character Bank IFSC code (e.g. SBIN0001234).');
      return false;
    }
    if (!bankAccountNo.trim() || bankAccountNo.trim().length < 8) {
      showAlert('Account Number Required ⚠️', 'Please enter a valid Bank Account Number.');
      return false;
    }
    if (!confirmAccountNo.trim() || confirmAccountNo.trim() !== bankAccountNo.trim()) {
      showAlert('Account Number Mismatch ⚠️', 'Please re-enter and match your Bank Account Number carefully.');
      return false;
    }
    return true;
  };

  const validateStep4 = () => {
    if (!pickupPincode.trim() || !/^\d{6}$/.test(pickupPincode.trim())) {
      showAlert('Pincode Required ⚠️', 'Please enter a valid 6-digit Pickup Pincode.');
      return false;
    }
    if (!pickupAddress.trim()) {
      showAlert('Pickup Address Required ⚠️', 'Please enter your Full Pickup Warehouse Address.');
      return false;
    }
    if (!contactPerson.trim()) {
      showAlert('Dispatch Manager Required ⚠️', 'Please enter Dispatch Manager Name.');
      return false;
    }
    if (!contactMobile.trim() || !/^\d{10}$/.test(contactMobile.trim())) {
      showAlert('Dispatch Mobile Required ⚠️', 'Please enter a valid 10-digit Dispatch Manager Mobile Number.');
      return false;
    }
    return true;
  };

  const validateStep5 = () => {
    const isFarmerProducer = sellerType === 'FARMER' || entityType === 'INDIVIDUAL_FARMER';
    const isCommercial = sellerType === 'COMMERCIAL' || entityType !== 'INDIVIDUAL_FARMER';

    // 0. Seller/Owner Photo & Business Logo Mandatory
    if (!sellerPhotoDoc) {
      showAlert('Seller Photo Required ⚠️', 'Seller / Business Owner Photo is mandatory. Please upload a clear photo.');
      return false;
    }

    if (!businessLogoDoc) {
      showAlert('Business Logo Required ⚠️', 'Store / Business Logo is mandatory. Please upload your logo.');
      return false;
    }

    // 1. Cheque / Passbook Copy is mandatory for all payout nodal accounts
    if (!chequeDoc) {
      showAlert('Passbook / Cheque Copy Required ⚠️', 'Please upload a clear photo of your Bank Passbook / Cancelled Cheque for payout verification.');
      return false;
    }

    // 2. PAN Card photo mandatory for all sellers
    if (!panCardDoc) {
      showAlert('PAN Card Photo Required ⚠️', 'Please upload a clear photo of your PAN Card.');
      return false;
    }

    // 3. GST Certificate mandatory for Commercial sellers
    if (isCommercial && !gstCertDoc) {
      showAlert('GST Certificate Required ⚠️', 'Commercial Businesses must upload a copy of their GST Certificate.');
      return false;
    }

    // 4. Aadhaar Front & Back mandatory for Farmers & Proprietors
    if ((isFarmerProducer || entityType === 'PROPRIETORSHIP') && (!aadhaarFrontDoc || !aadhaarBackDoc)) {
      showAlert('Aadhaar Front & Back Required ⚠️', 'Farmers and Sole Proprietors must upload both Aadhaar Card Front & Back Photos for identity verification.');
      return false;
    }

    // 5. FSSAI Certificate mandatory if selling food
    if ((wantsToSellFood || fssaiNo.trim()) && !fssaiCertDoc) {
      showAlert('FSSAI Certificate Upload Required ⚠️', 'Please upload a photo/scan of your valid FSSAI License Certificate.');
      return false;
    }

    if (!termsAccepted) {
      showAlert('Agreement Acceptance Required ⚠️', 'Please read and accept the FarmsKing Platform Commission, GST TCS / Income Tax 194-O TDS & Section 79 Intermediary Agreement.');
      return false;
    }

    return true;
  };

  const handleFinalSubmission = async () => {
    if (!storeName.trim()) {
      setStep(1);
      setErrors({ storeName: 'Store Name is required.' });
      showAlert('Required Field ⚠️', 'Please enter your Store / Brand Name in Step 1.');
      return;
    }

    if (!validateStep2()) {
      setStep(2);
      return;
    }

    if (!validateStep3()) {
      setStep(3);
      return;
    }

    if (!validateStep4()) {
      setStep(4);
      return;
    }

    if (!validateStep5()) {
      setStep(5);
      return;
    }

    try {
      setLoading(true);
      const rawSlug = slug.trim() || storeName.trim().toLowerCase().replace(/\s+/g, '-');
      const autoSlug = rawSlug.replace(/[^a-z0-9-]/g, '') || `seller-${Date.now().toString(36)}`;

      const payload = {
        sellerType,
        storeName: storeName.trim(),
        slug: autoSlug,
        legalName: legalName.trim() || storeName.trim(),
        gstin: gstin.trim() || undefined,
        isCompositionDealer,
        gstEnrolmentId: gstEnrolmentId.trim() || undefined,
        panNumber: panNumber.trim() || undefined,
        aadhaarLast4: aadhaarLast4.trim() || undefined,
        wantsToSellFood,
        fssaiNo: fssaiNo.trim() || undefined,
        fssaiCertificateUrl: fssaiCertDoc || undefined,
        fssaiExpiryDate: fssaiExpiryDate || undefined,
        agriLicenseNo: agriLicenseNo.trim() || undefined,
        agriLicenseExpiryDate: agriLicenseExpiryDate || undefined,
        seedLicenseNo: seedLicenseNo.trim() || undefined,
        seedLicenseExpiry: seedLicenseExpiry || undefined,
        seedLicenseDocUrl: seedLicenseDoc || undefined,
        pesticideLicenseNo: pesticideLicenseNo.trim() || undefined,
        pesticideLicenseExpiry: pesticideLicenseExpiry || undefined,
        pesticideLicenseDocUrl: pesticideLicenseDoc || undefined,
        fertilizerLicenseNo: fertilizerLicenseNo.trim() || undefined,
        fertilizerLicenseExpiry: fertilizerLicenseExpiry || undefined,
        fertilizerLicenseDocUrl: fertilizerLicenseDoc || undefined,
        termsAccepted: true,
        bankAccountNo: bankAccountNo.trim() || undefined,
        bankIfsc: bankIfsc.trim() || undefined,
        bankBeneficiaryName: bankHolderName.trim() || storeName.trim(),
        pickupAddress: pickupAddress.trim() ? `${pickupAddress.trim()}${pickupPostOffice ? `, ${pickupPostOffice}` : ''}` : undefined,
        pickupCity: pickupCity.trim() || undefined,
        pickupState: pickupState.trim() || undefined,
        pickupPincode: pickupPincode.trim() || undefined,
        sellerPhotoUrl: sellerPhotoDoc || undefined,
        logoDocUrl: businessLogoDoc || undefined,
        gstDocUrl: gstCertDoc || undefined,
        panDocUrl: panCardDoc || undefined,
        chequeDocUrl: chequeDoc || undefined,
        aadhaarFrontUrl: aadhaarFrontDoc || undefined,
        aadhaarBackUrl: aadhaarBackDoc || undefined,
        tradeLicenseUrl: tradeLicenseDoc || undefined,
      };

      if (storeData?.id) {
        await apiClient.patch('/seller/store/kyc', payload);
      } else {
        try {
          await apiClient.post('/seller/store', payload);
        } catch (postErr: any) {
          if (postErr?.response?.status === 409) {
            await apiClient.patch('/seller/store/kyc', payload);
          } else {
            throw postErr;
          }
        }
      }

      showAlert('🎉 Application Submitted!', 'Your Seller Store application has been submitted successfully for Admin review.');
      setIsEditingRejected(false);
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.removeItem('farmsking_seller_onboarding_draft');
        }
      } catch (e) {}
      await fetchStoreData();
    } catch (err: any) {
      const rawMsg = err?.response?.data?.message || err?.message || 'Failed to submit seller registration.';
      const msg = Array.isArray(rawMsg) ? rawMsg.join(', ') : rawMsg;
      showAlert('Submission Error', msg);
    } finally {
      setLoading(false);
    }
  };

  const handleAddProduct = async () => {
    if (!productName || productVariants.length === 0) {
      showAlert('Error ⚠️', 'Please enter Product Title and add at least 1 Product Variant.');
      return;
    }

    const primaryVariant = productVariants[0];
    const basePrice = parseFloat(primaryVariant.price || '0');
    if (!basePrice || basePrice <= 0) {
      showAlert('Error ⚠️', 'Please enter a valid Selling Price for the primary variant.');
      return;
    }

    const activeFssaiNo = storeData?.fssaiNo || fssaiNo;
    const activeAgriLicenseNo = storeData?.agriLicenseNo || agriLicenseNo;

    // Mutual Exclusivity Enforcement: Food vs Chemical Agrochemicals
    if (!isTestingAccount && activeCategoryConfig.isFoodProduct && isChemicalSeller) {
      showAlert(
        'Compliance Violation 🚫',
        'Chemical and pesticide dealers are strictly prohibited from listing food produce under statutory FSSAI cross-contamination regulations.'
      );
      return;
    }

    if (!isTestingAccount && (activeCategoryConfig.isPesticideOrProtection || activeCategoryConfig.slug === 'fertilizers') && isFoodSeller) {
      showAlert(
        'Compliance Violation 🚫',
        'Food-licensed vendors are strictly prohibited from listing toxic chemical pesticides or fertilizers.'
      );
      return;
    }

    // FSSAI License Enforcement for Food Products (Mandatory)
    if (!isTestingAccount && activeCategoryConfig.isFoodProduct && !hasFssaiLicense) {
      showAlert(
        'FSSAI License Required ⚠️',
        `A verified 14-digit FSSAI License No. must be attached in store settings to list products under ${activeCategoryConfig.name}.`
      );
      return;
    }

    // Agri Inputs License Enforcement for Seeds, Fertilizers & Pesticides
    if (!isTestingAccount && activeCategoryConfig.requiresAgriLicense && (!activeAgriLicenseNo || !activeAgriLicenseNo.trim())) {
      showAlert(
        'Agri Inputs License Required ⚠️',
        `Agri Inputs License No. must be filled in store settings to list products under ${activeCategoryConfig.name}.`
      );
      return;
    }

    try {
      const variantPackNames = productVariants.map((v) => v.packSize);
      const totalStock = productVariants.reduce((sum, v) => sum + parseInt(v.stockQty || '0', 10), 0);
      const parsedGst = parseFloat((newGstRate || '0').replace(/[^0-9.]/g, '')) || 0;
      const baseMrpVal = parseFloat(primaryVariant.mrp || String(basePrice)) || basePrice;
      const variantRatesFormatted = productVariants
        .map((v) => `${v.packSize}: Selling ₹${v.price || basePrice} MRP ₹${v.mrp || baseMrpVal} Stock ${v.stockQty || 0} SKU: ${v.sku || skuCode}`)
        .join(' | ');

      const headerMeta = `Brand: ${newBrand || storeData?.storeName || 'FarmsKing Certified'} | Crop: ${suitableCrops || newTargetCrop || 'All Crops'} | PrimaryVariant: ${primaryVariant.packSize} | PackSizes: ${variantPackNames.join(', ')} | MRP: ₹${baseMrpVal} | Selling: ₹${basePrice} | VariantRates: ${variantRatesFormatted} | GST: ${parsedGst}% | Formula: ${technicalName || newTechnicalFormula || 'Standard'} | Dosage: ${dosageInstructions || newDosageInstructions || 'As per advice'} | SKU: ${primaryVariant.sku}`;
      const descMeta: string[] = [headerMeta];
      if (newProductDescription) descMeta.push(`\nDescription:\n${newProductDescription}`);
      descMeta.push(`\nVARIANTS_MATRIX:${JSON.stringify(productVariants)}`);

      if (activeCategoryConfig.isSeed) {
        descMeta.push(`\nSEED_SPECS: Germination ${germinationRate} | Purity ${seedPurity} | Season ${sowingSeason} | Variety ${seedVarietyType} | Duration ${cropDurationDays}`);
      } else if (activeCategoryConfig.isLivePlantOrNursery) {
        descMeta.push(`\nNURSERY_SPECS: Height ${plantAgeHeight} | Method ${plantPropagationType} | Container ${containerType}`);
      } else if (activeCategoryConfig.isFertilizer) {
        descMeta.push(`\nFERTILIZER_SPECS: Formula/NPK ${npkRatio || newTechnicalFormula} | Form ${physicalForm} | AppMethod ${applicationMethod} | Dosage ${newDosageInstructions || dosageInstructions}`);
      } else if (activeCategoryConfig.isPesticideOrProtection) {
        descMeta.push(`\nCROP_PROTECTION_SPECS: ActiveIngredient ${newTechnicalFormula} | Mode ${modeOfAction} | Toxicity ${toxicityBand} | PHI ${waitingPeriodPhi} | TargetPests ${targetPests}`);
      } else if (activeCategoryConfig.isFoodProduct) {
        descMeta.push(`\nFOOD_SPECS: Veg ${isVegProduct ? 'VEG' : 'NON_VEG'} | FSSAI ${storeData?.fssaiNo || fssaiNo} | Organic ${organicCertStatus} | Ingredients ${ingredientsList} | Allergens ${allergenInfo} | Nutrition Energy:${energyKcal},Protein:${proteinG},Carbs:${carbsG},Fat:${fatG},Sugar:${sugarG},Fiber:${fiberG},Sodium:${sodiumMg} | NetQty ${foodNetQty} | Storage ${storageInstruction} | ShelfLife ${foodShelfLife} | Producer ${farmerProducerName}`);
      }

      await apiClient.post('/products', {
        name: productName.trim(),
        brand: newBrand || storeData?.storeName,
        price: basePrice,
        sellingPrice: basePrice,
        mrp: baseMrpVal,
        unit: newUnit || 'kg',
        categorySlug: activeCategoryConfig.slug || productCategorySlug,
        category: productCategory,
        stockQty: totalStock || 50,
        hsnCode: hsnCode || '120991',
        gstPercentage: parsedGst,
        sellerStoreId: storeData?.id,
        weightKg: parseFloat(primaryVariant.deadWeightKg || '1.0'),
        deadWeightKg: parseFloat(primaryVariant.deadWeightKg || '1.0'),
        lengthCm: parseFloat(primaryVariant.lengthCm || '15'),
        widthCm: parseFloat(primaryVariant.widthCm || '10'),
        heightCm: parseFloat(primaryVariant.heightCm || '8'),
        sku: primaryVariant.sku,
        skuCode: primaryVariant.sku,
        technicalName,
        dosageInstructions,
        suitableCrops,
        targetPests,
        batchNumber,
        expiryDate,
        imageFrontUrl: imageFrontUrl || newProductImages[0],
        imageBackLabelUrl,
        imageDosageUrl,
        imageProductUrl,
        description: descMeta.join('\n'),
      });

      showAlert('Success 🎉', `Product with ${productVariants.length} Variants added successfully to AgriStore catalog!`);
      setShowAddProduct(false);
      resetProductForm();
      await fetchStoreData();
    } catch (err: any) {
      const rawMsg = err?.response?.data?.message || err?.message || 'Failed to add product.';
      const msg = Array.isArray(rawMsg) ? rawMsg.join(', ') : rawMsg;
      showAlert('Error', msg);
    }
  };


  if (loading) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: '#0B0F17' }]}>
        <StatusBar barStyle="light-content" backgroundColor="#0B0F17" />
        <View style={{ alignItems: 'center', justifyContent: 'center' }}>
          {/* Official FarmsKing Brand Logo from Settings */}
          <BrandLogo size={110} style={{ marginBottom: 20 }} />
          <ActivityIndicator size="large" color="#10B981" style={{ marginVertical: 12 }} />
          <Text style={{ color: '#F9FAFB', fontSize: 18, fontWeight: '800', letterSpacing: 0.5 }}>FarmsKing National Vendor Portal</Text>
          <Text style={{ color: '#10B981', fontSize: 12, fontWeight: '700', marginTop: 4, letterSpacing: 1.5, textTransform: 'uppercase' }}>
            Enterprise Seller Ecosystem
          </Text>
        </View>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#064E3B" />

      {/* Header Row */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#FFF" />
        </TouchableOpacity>

        {hasStore && storeData?.storeName ? (
          /* Responsive Store Profile Header Component */
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', marginLeft: 10, marginRight: 8, gap: 10 }}>
            {/* Avatar Circle / Round Logo Box - Touch to edit seller proforma */}
            <TouchableOpacity
              style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: '#059669', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: '#34D399' }}
              onPress={() => {
                populateStoreFields(storeData);
                setIsEditingRejected(true);
                setStep(1);
              }}
              activeOpacity={0.8}
            >
              {storeData?.logoDocUrl ? (
                <Image source={{ uri: storeData.logoDocUrl }} style={{ width: 36, height: 36, borderRadius: 18 }} resizeMode="cover" />
              ) : (
                <Text style={{ color: '#FFF', fontSize: 18, fontWeight: '800' }}>
                  {storeData.storeName.charAt(0).toUpperCase()}
                </Text>
              )}
            </TouchableOpacity>

            {/* Store Details: Name, URL, Status Badge */}
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <Text style={{ color: '#FFF', fontSize: 15, fontWeight: '800' }} numberOfLines={1}>
                  {storeData.storeName}
                </Text>

                {/* Status Badge */}
                <View style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 3,
                  backgroundColor: storeData.kycStatus === 'BLOCKED' ? '#7F1D1D' : '#047857',
                  paddingHorizontal: 6,
                  paddingVertical: 2,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: storeData.kycStatus === 'BLOCKED' ? '#EF4444' : '#10B981',
                }}>
                  <Ionicons
                    name={storeData.kycStatus === 'BLOCKED' ? 'ban-outline' : 'checkmark-circle'}
                    size={11}
                    color={storeData.kycStatus === 'BLOCKED' ? '#FCA5A5' : '#6EE7B7'}
                  />
                  <Text style={{ color: storeData.kycStatus === 'BLOCKED' ? '#FCA5A5' : '#6EE7B7', fontSize: 9.5, fontWeight: '800' }}>
                    {storeData.kycStatus === 'BLOCKED' ? 'BLOCKED' : 'VERIFIED'}
                  </Text>
                </View>
              </View>

              <Text style={{ color: '#6EE7B7', fontSize: 11, fontWeight: '600', marginTop: 1 }} numberOfLines={1}>
                farmsking.in/store/{storeData.slug}
              </Text>
            </View>
          </View>
        ) : (
          /* Default Vendor Hub Header */
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.headerTitle}>🏪 National Seller Hub</Text>
            <Text style={styles.headerSub}>FarmsKing Direct Vendor Portal</Text>
          </View>
        )}

        <TouchableOpacity style={styles.refreshBtn} onPress={fetchStoreData}>
          <Ionicons name="refresh" size={18} color="#10B981" />
        </TouchableOpacity>
      </View>

      {/* Compact Compliance Info Strip */}
      <View style={{ backgroundColor: '#022C22', paddingHorizontal: 14, paddingVertical: 5, flexDirection: 'row', alignItems: 'center', gap: 6, borderBottomWidth: 1, borderBottomColor: '#064E3B' }}>
        <Ionicons name="shield-checkmark" size={11} color="#34D399" />
        <Text style={{ color: '#6EE7B7', fontSize: 10, fontWeight: '800' }}>FarmsKing Nodal Settlement</Text>
        <Text style={{ color: '#374151', fontSize: 10 }}>•</Text>
        <Text style={{ color: '#9CA3AF', fontSize: 10, fontWeight: '600' }}>Platform Fee: {stats.commissionRate}% (+18% GST)  •  0.5% Sec 52 TCS &amp; Sec 194-O TDS</Text>
      </View>

      <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {!hasStore || isEditingRejected ? (
          /* Multi-Step International Seller Onboarding Wizard */
          <View style={styles.card}>
            {/* Step Progress Bar */}
            <View style={styles.progressContainer}>
              <Text style={styles.wizardStepText}>STEP {step} OF 5</Text>
              <View style={styles.progressBarBg}>
                <View style={[styles.progressBarFill, { width: `${(step / 5) * 100}%` }]} />
              </View>
            </View>

            {/* STEP 1: Business Identity & Brand Details */}
            {step === 1 && (
              <View>
                <View style={styles.stepHeaderRow}>
                  <MaterialCommunityIcons name="domain" size={26} color="#10B981" />
                  <Text style={styles.stepTitle}>1. Business Identity & Brand</Text>
                </View>

                <Text style={styles.inputLabel}>Select Entity / Business Type *</Text>
                <View style={styles.entityRow}>
                  {[
                    { id: 'PROPRIETORSHIP', label: 'Proprietorship' },
                    { id: 'PARTNERSHIP', label: 'Partnership' },
                    { id: 'PVT_LTD', label: 'Pvt Ltd / LLP' },
                    { id: 'PESTICIDE_DEALER', label: 'Seed / Pesticide Dealer' },
                    { id: 'INDIVIDUAL_FARMER', label: 'Farmer Producer' },
                  ].map((ent) => (
                    <TouchableOpacity
                      key={ent.id}
                      style={[styles.entityChip, entityType === ent.id && styles.activeEntityChip]}
                      onPress={() => {
                        setEntityType(ent.id as any);
                        setSellerType(ent.id === 'INDIVIDUAL_FARMER' ? 'FARMER' : 'COMMERCIAL');
                      }}
                    >
                      <Text style={[styles.entityText, entityType === ent.id && styles.activeEntityText]}>
                        {ent.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={styles.inputLabel}>Store / Brand Name *</Text>
                <TextInput
                  style={[styles.input, errors.storeName && styles.inputError]}
                  placeholder="e.g. Royal Punjab Seeds & Agro"
                  placeholderTextColor="#9CA3AF"
                  value={storeName}
                  onChangeText={(val) => {
                    setStoreName(val);
                    if (!slug) setSlug(val.toLowerCase().replace(/\s+/g, '-'));
                  }}
                />
                {errors.storeName ? <Text style={styles.errText}>{errors.storeName}</Text> : null}

                <Text style={styles.inputLabel}>Store Web Handle / Slug * (Unique Identifier)</Text>
                <TextInput
                  style={[styles.input, errors.slug && styles.inputError]}
                  placeholder="e.g. royal-punjab-seeds"
                  placeholderTextColor="#9CA3AF"
                  value={slug}
                  onChangeText={setSlug}
                />
                {errors.slug ? <Text style={styles.errText}>{errors.slug}</Text> : null}

                <Text style={styles.inputLabel}>Legal Registered Firm Name</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. Royal Punjab Enterprises Private Limited"
                  placeholderTextColor="#9CA3AF"
                  value={legalName}
                  onChangeText={setLegalName}
                />

                <TouchableOpacity
                  style={styles.nextBtn}
                  onPress={() => {
                    if (validateStep1()) setStep(2);
                  }}
                >
                  <Text style={styles.nextBtnText}>Continue to Step 2: Legal & Tax ➔</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* STEP 2: Tax & Regulatory Compliance */}
            {step === 2 && (
              <View>
                <View style={styles.stepHeaderRow}>
                  <FontAwesome5 name="file-invoice-dollar" size={24} color="#10B981" />
                  <Text style={styles.stepTitle}>2. Tax & Legal Compliance</Text>
                </View>

                {/* Structured Tax & Legal Inputs Grid */}
                <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', marginVertical: 4 }}>
                  <View style={{ flex: 1.2 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={styles.inputLabel}>
                        {sellerType === 'FARMER' || entityType === 'INDIVIDUAL_FARMER' ? 'GSTIN (Optional)' : 'GSTIN Number *'}
                      </Text>
                      <Text style={{ color: '#10B981', fontSize: 10, fontWeight: '800' }}>15 Chars</Text>
                    </View>
                    <TextInput
                      style={[styles.input, { letterSpacing: 1.5, fontWeight: '700', fontSize: 13 }, errors.gstin && styles.inputError]}
                      placeholder="03AAAAA0000A1Z5"
                      placeholderTextColor="#6B7280"
                      value={gstin}
                      onChangeText={handleGstinChange}
                      maxLength={15}
                      autoCapitalize="characters"
                    />
                    {gstStateDetected ? (
                      <View style={styles.verifiedBadgeRow}>
                        <Ionicons name="checkmark-circle" size={14} color="#10B981" />
                        <Text style={styles.verifiedText}>State: {gstStateDetected}</Text>
                      </View>
                    ) : null}
                    {errors.gstin ? <Text style={styles.errText}>{errors.gstin}</Text> : null}
                  </View>

                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={styles.inputLabel}>PAN Number *</Text>
                      <Text style={{ color: '#10B981', fontSize: 10, fontWeight: '800' }}>10 Chars (Sec 194-O)</Text>
                    </View>
                    <TextInput
                      style={[styles.input, { letterSpacing: 2, fontWeight: '800', fontSize: 13 }, errors.panNumber && styles.inputError]}
                      placeholder="ABCDE1234F"
                      placeholderTextColor="#6B7280"
                      value={panNumber}
                      onChangeText={(val) => setPanNumber(val.trim().toUpperCase())}
                      maxLength={10}
                      autoCapitalize="characters"
                    />
                    {errors.panNumber ? <Text style={styles.errText}>{errors.panNumber}</Text> : null}
                  </View>
                </View>

                {/* Masked Aadhaar + GST Enrolment / Composition Dealer Row */}
                <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', marginVertical: 4 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>
                      Owner Aadhaar Last 4 {sellerType === 'FARMER' || entityType === 'INDIVIDUAL_FARMER' || entityType === 'PROPRIETORSHIP' ? '*' : '(Optional)'}
                    </Text>
                    <TextInput
                      style={[styles.input, { letterSpacing: 2, fontWeight: '700' }]}
                      placeholder="Last 4 digits (e.g. 4321)"
                      placeholderTextColor="#6B7280"
                      keyboardType="number-pad"
                      maxLength={4}
                      value={aadhaarLast4}
                      onChangeText={(v) => setAadhaarLast4(v.replace(/\D/g, '').slice(0, 4))}
                    />
                  </View>

                  <View style={{ flex: 1.2 }}>
                    <Text style={styles.inputLabel}>GST Enrolment ID (Optional Exempt)</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="GST Unregistered Enrolment ID"
                      placeholderTextColor="#6B7280"
                      value={gstEnrolmentId}
                      onChangeText={(v) => setGstEnrolmentId(v.trim().toUpperCase())}
                    />
                  </View>
                </View>

                {/* Food Seller Toggle & FSSAI Compliance */}
                <TouchableOpacity
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, backgroundColor: '#111827', borderRadius: RADIUS.md, borderWidth: 1, borderColor: wantsToSellFood ? '#10B981' : '#374151', marginVertical: 6 }}
                  onPress={() => {
                    if (!wantsToSellFood && (pesticideLicenseNo.trim() || fertilizerLicenseNo.trim() || entityType === 'PESTICIDE_DEALER')) {
                      showAlert(
                        'Statutory Domain Restriction ⚠️',
                        'Under FSSAI & CIBRC regulations, Agrochemical (pesticide/fertilizer) sellers cannot sell food products under the same account. Please remove chemical licenses or create a separate food store account.'
                      );
                      return;
                    }
                    setWantsToSellFood(!wantsToSellFood);
                  }}
                >
                  <MaterialCommunityIcons name={wantsToSellFood ? 'checkbox-marked' : 'checkbox-blank-outline'} size={22} color={wantsToSellFood ? '#10B981' : '#9CA3AF'} />
                  <Text style={{ color: '#E5E7EB', fontSize: 12, fontWeight: '600', flex: 1 }}>
                    I plan to sell Food / Edible Grocery Products (Requires active 14-digit FSSAI License)
                  </Text>
                </TouchableOpacity>

                <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', marginVertical: 4 }}>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={styles.inputLabel}>FSSAI License No.{wantsToSellFood ? ' *' : ''}</Text>
                      <Text style={{ color: '#F59E0B', fontSize: 10, fontWeight: '800' }}>14 Digits</Text>
                    </View>
                    <TextInput
                      style={[styles.input, { letterSpacing: 1.5, fontWeight: '700', fontSize: 13 }]}
                      placeholder="14-digit FSSAI License"
                      placeholderTextColor="#6B7280"
                      value={fssaiNo}
                      onChangeText={setFssaiNo}
                      keyboardType="number-pad"
                      maxLength={14}
                    />
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>FSSAI Expiry Date{wantsToSellFood ? ' *' : ''}</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor="#6B7280"
                      value={fssaiExpiryDate}
                      onChangeText={setFssaiExpiryDate}
                    />
                  </View>
                </View>

                <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', marginVertical: 4 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Agri Inputs License No.</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="General Agri Dealer License"
                      placeholderTextColor="#6B7280"
                      value={agriLicenseNo}
                      onChangeText={setAgriLicenseNo}
                    />
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Agri License Expiry</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor="#6B7280"
                      value={agriLicenseExpiryDate}
                      onChangeText={setAgriLicenseExpiryDate}
                    />
                  </View>
                </View>

                {/* Statutory Agri Licenses (Seeds Act, Insecticides Act, FCO) */}
                <View style={{ flexDirection: 'row', gap: 10, marginVertical: 4 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Seed License No.</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="Seeds Act License"
                      placeholderTextColor="#6B7280"
                      value={seedLicenseNo}
                      onChangeText={setSeedLicenseNo}
                    />
                    <TextInput
                      style={[styles.input, { marginTop: 4 }]}
                      placeholder="Exp YYYY-MM-DD"
                      placeholderTextColor="#6B7280"
                      value={seedLicenseExpiry}
                      onChangeText={setSeedLicenseExpiry}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Pesticide License No.</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="Insecticides Act"
                      placeholderTextColor="#6B7280"
                      value={pesticideLicenseNo}
                      onChangeText={(val) => {
                        if (val.trim() && (wantsToSellFood || fssaiNo.trim())) {
                          showAlert('Statutory Exclusivity ⚠️', 'Pesticide licenses cannot be added to a food seller account under FSSAI and CIBRC safety laws.');
                          return;
                        }
                        setPesticideLicenseNo(val);
                      }}
                    />
                    <TextInput
                      style={[styles.input, { marginTop: 4 }]}
                      placeholder="Exp YYYY-MM-DD"
                      placeholderTextColor="#6B7280"
                      value={pesticideLicenseExpiry}
                      onChangeText={setPesticideLicenseExpiry}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Fertilizer / FCO No.</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="FCO Reg No."
                      placeholderTextColor="#6B7280"
                      value={fertilizerLicenseNo}
                      onChangeText={(val) => {
                        if (val.trim() && (wantsToSellFood || fssaiNo.trim())) {
                          showAlert('Statutory Exclusivity ⚠️', 'Chemical fertilizer licenses cannot be added to a food seller account under FSSAI safety laws.');
                          return;
                        }
                        setFertilizerLicenseNo(val);
                      }}
                    />
                    <TextInput
                      style={[styles.input, { marginTop: 4 }]}
                      placeholder="Exp YYYY-MM-DD"
                      placeholderTextColor="#6B7280"
                      value={fertilizerLicenseExpiry}
                      onChangeText={setFertilizerLicenseExpiry}
                    />
                  </View>
                </View>

                <View style={styles.wizardBtnRow}>
                  <TouchableOpacity style={styles.prevBtn} onPress={() => setStep(1)}>
                    <Text style={styles.prevBtnText}>⬅️ Back</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.nextBtn, { flex: 1, marginLeft: 10 }]}
                    onPress={() => {
                      if (validateStep2()) setStep(3);
                    }}
                  >
                    <Text style={styles.nextBtnText}>Continue to Step 3 ➔</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* STEP 3: Bank Account & Live IFSC Auto-Lookup */}
            {step === 3 && (
              <View>
                <View style={styles.stepHeaderRow}>
                  <MaterialCommunityIcons name="bank" size={26} color="#10B981" />
                  <Text style={styles.stepTitle}>3. Bank Account & Live IFSC</Text>
                </View>
                <Text style={styles.cardSubtitle}>
                  FarmsKing Daily Nodal Auto-Payout Nodal Account integration for direct earnings transfers.
                </Text>

                {/* Compact Bank IFSC & Account Number Grid */}
                <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', marginVertical: 4 }}>
                  <View style={{ width: 190 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={styles.inputLabel}>Bank IFSC Code *</Text>
                      <Text style={{ color: '#10B981', fontSize: 10, fontWeight: '800' }}>11 Chars</Text>
                    </View>
                    <View style={styles.inputWithLoader}>
                      <TextInput
                        style={[styles.input, { width: 190, letterSpacing: 2, fontWeight: '800', fontSize: 13, borderColor: '#059669' }, errors.bankIfsc && styles.inputError]}
                        placeholder="SBIN0001234"
                        placeholderTextColor="#6B7280"
                        value={bankIfsc}
                        onChangeText={handleIfscLookup}
                        maxLength={11}
                        autoCapitalize="characters"
                      />
                      {isIfscLoading && <ActivityIndicator size="small" color="#10B981" style={{ position: 'absolute', right: 8 }} />}
                    </View>
                    {ifscError ? <Text style={styles.errText}>{ifscError}</Text> : null}
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Account Holder Name *</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="As printed on Passbook / Cheque"
                      placeholderTextColor="#6B7280"
                      value={bankHolderName}
                      onChangeText={setBankHolderName}
                    />
                  </View>
                </View>

                {/* Auto-Fetched Bank Branch Card */}
                {ifscDetails && (
                  <View style={styles.bankBranchCard}>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Ionicons name="checkmark-circle" size={18} color="#10B981" />
                      <Text style={styles.bankBranchName}>{ifscDetails.bank}</Text>
                    </View>
                    <Text style={styles.bankBranchSub}>Branch: {ifscDetails.branch}, {ifscDetails.city}</Text>
                    <Text style={styles.bankBranchSub}>Address: {ifscDetails.address}</Text>
                  </View>
                )}

                <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', marginVertical: 4 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Bank Account Number *</Text>
                    <TextInput
                      style={[styles.input, { letterSpacing: 1.5, fontWeight: '700' }]}
                      placeholder="123456789012"
                      placeholderTextColor="#6B7280"
                      keyboardType="number-pad"
                      value={bankAccountNo}
                      onChangeText={setBankAccountNo}
                    />
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Re-Enter Account Number *</Text>
                    <TextInput
                      style={[styles.input, { letterSpacing: 1.5, fontWeight: '700' }, errors.confirmAccountNo && styles.inputError]}
                      placeholder="Re-enter to confirm"
                      placeholderTextColor="#6B7280"
                      keyboardType="number-pad"
                      value={confirmAccountNo}
                      onChangeText={setConfirmAccountNo}
                    />
                    {errors.confirmAccountNo ? <Text style={styles.errText}>{errors.confirmAccountNo}</Text> : null}
                  </View>
                </View>

                <View style={styles.wizardBtnRow}>
                  <TouchableOpacity style={styles.prevBtn} onPress={() => setStep(2)}>
                    <Text style={styles.prevBtnText}>⬅️ Back</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.nextBtn, { flex: 1, marginLeft: 10 }]}
                    onPress={() => {
                      if (validateStep3()) setStep(4);
                    }}
                  >
                    <Text style={styles.nextBtnText}>Continue to Step 4 ➔</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* STEP 4: Logistics & Pickup Warehouse Hub */}
            {step === 4 && (
              <View>
                <View style={styles.stepHeaderRow}>
                  <MaterialCommunityIcons name="truck-delivery" size={26} color="#10B981" />
                  <Text style={styles.stepTitle}>4. Pickup Warehouse Hub</Text>
                </View>
                <Text style={styles.cardSubtitle}>
                  FarmsKing Express Logistics Multi-Origin warehouse pickup location for automated dispatch.
                </Text>

                {/* Compact 6-Digit Pincode & Auto-City/State Grid */}
                <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', marginVertical: 4 }}>
                  <View style={{ width: 170 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={styles.inputLabel}>Pickup Pincode *</Text>
                      <Text style={{ color: '#10B981', fontSize: 10, fontWeight: '800' }}>6 Digits</Text>
                    </View>
                    <View style={styles.inputWithLoader}>
                      <TextInput
                        style={[styles.input, { width: 170, textAlign: 'center', letterSpacing: 3, fontWeight: '800', fontSize: 15, borderColor: '#059669' }, errors.pickupPincode && styles.inputError]}
                        placeholder="141001"
                        placeholderTextColor="#6B7280"
                        keyboardType="number-pad"
                        value={pickupPincode}
                        onChangeText={handlePincodeLookup}
                        maxLength={6}
                      />
                      {isPincodeLoading && <ActivityIndicator size="small" color="#10B981" style={{ position: 'absolute', right: 8 }} />}
                    </View>
                    {errors.pickupPincode ? <Text style={styles.errText}>{errors.pickupPincode}</Text> : null}
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>City / District</Text>
                    <TextInput style={styles.input} value={pickupCity} onChangeText={setPickupCity} placeholder="Auto-detected city" placeholderTextColor="#6B7280" />
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>State</Text>
                    <TextInput style={styles.input} value={pickupState} onChangeText={setPickupState} placeholder="Auto-state" placeholderTextColor="#6B7280" />
                  </View>
                </View>

                <Text style={styles.inputLabel}>Full Pickup Warehouse Address *</Text>
                <TextInput
                  style={[styles.input, { height: 60 }]}
                  placeholder="Street, Building No, Industrial Area / Village"
                  placeholderTextColor="#9CA3AF"
                  multiline
                  value={pickupAddress}
                  onChangeText={setPickupAddress}
                />

                <Text style={styles.inputLabel}>Warehouse Landmark (Near Market / GT Road)</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. Near Main Grain Market Gate No. 2"
                  placeholderTextColor="#9CA3AF"
                  value={pickupLandmark}
                  onChangeText={setPickupLandmark}
                />

                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Dispatch Manager Name *</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="Contact Person Name"
                      placeholderTextColor="#9CA3AF"
                      value={contactPerson}
                      onChangeText={setContactPerson}
                    />
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Dispatch Mobile Number *</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="10-digit Mobile"
                      placeholderTextColor="#9CA3AF"
                      keyboardType="phone-pad"
                      value={contactMobile}
                      onChangeText={setContactMobile}
                    />
                  </View>
                </View>

                <Text style={styles.inputLabel}>Dispatch Manager Email (SMS / Tracking Alerts)</Text>
                <TextInput
                  style={styles.input}
                  placeholder="dispatch@seller.com"
                  placeholderTextColor="#9CA3AF"
                  keyboardType="email-address"
                  value={contactEmail}
                  onChangeText={setContactEmail}
                />

                <View style={styles.wizardBtnRow}>
                  <TouchableOpacity style={styles.prevBtn} onPress={() => setStep(3)}>
                    <Text style={styles.prevBtnText}>⬅️ Back</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.nextBtn, { flex: 1, marginLeft: 10 }]}
                    onPress={() => {
                      if (validateStep4()) setStep(5);
                    }}
                  >
                    <Text style={styles.nextBtnText}>Continue to Step 5 ➔</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* STEP 5: Document Uploads & Agreement Submission */}
            {step === 5 && (
              <View>
                <View style={styles.stepHeaderRow}>
                  <MaterialCommunityIcons name="file-certificate" size={26} color="#10B981" />
                  <Text style={styles.stepTitle}>5. Documents & Final Agreement</Text>
                </View>

                {/* Upload Buttons */}
                <Text style={styles.inputLabel}>
                  Upload Seller / Business Owner Photo * Mandatory
                </Text>
                <TouchableOpacity style={styles.uploadBox} onPress={() => pickDocPhoto(setSellerPhotoDoc)}>
                  <Ionicons name={sellerPhotoDoc ? 'checkmark-circle' : 'cloud-upload-outline'} size={24} color="#10B981" />
                  <Text style={styles.uploadText}>{sellerPhotoDoc ? 'Seller Photo Attached' : 'Select Seller/Owner Photo from Gallery'}</Text>
                </TouchableOpacity>

                <Text style={styles.inputLabel}>
                  Upload Store / Business Logo * Mandatory
                </Text>
                <TouchableOpacity style={styles.uploadBox} onPress={() => pickDocPhoto(setBusinessLogoDoc)}>
                  <Ionicons name={businessLogoDoc ? 'checkmark-circle' : 'cloud-upload-outline'} size={24} color="#10B981" />
                  <Text style={styles.uploadText}>{businessLogoDoc ? 'Business Logo Attached' : 'Select Store Logo from Gallery'}</Text>
                </TouchableOpacity>

                <Text style={styles.inputLabel}>
                  Upload Cancelled Cheque / Bank Passbook Copy * Mandatory
                </Text>
                <TouchableOpacity style={styles.uploadBox} onPress={() => pickDocPhoto(setChequeDoc)}>
                  <Ionicons name={chequeDoc ? 'checkmark-circle' : 'cloud-upload-outline'} size={24} color="#10B981" />
                  <Text style={styles.uploadText}>{chequeDoc ? 'Bank Cheque/Passbook Attached' : 'Select Photo from Gallery'}</Text>
                </TouchableOpacity>

                <Text style={styles.inputLabel}>
                  Upload PAN Card Photo * Mandatory
                </Text>
                <TouchableOpacity style={styles.uploadBox} onPress={() => pickDocPhoto(setPanCardDoc)}>
                  <Ionicons name={panCardDoc ? 'checkmark-circle' : 'cloud-upload-outline'} size={24} color="#10B981" />
                  <Text style={styles.uploadText}>{panCardDoc ? 'PAN Card Photo Attached' : 'Select Photo from Gallery'}</Text>
                </TouchableOpacity>

                <Text style={styles.inputLabel}>
                  Upload GST Certificate {sellerType === 'FARMER' || entityType === 'INDIVIDUAL_FARMER' ? '(Optional for Farmer/Producer)' : '* Mandatory'}
                </Text>
                <TouchableOpacity style={styles.uploadBox} onPress={() => pickDocPhoto(setGstCertDoc)}>
                  <Ionicons name={gstCertDoc ? 'checkmark-circle' : 'cloud-upload-outline'} size={24} color="#10B981" />
                  <Text style={styles.uploadText}>{gstCertDoc ? 'GST Certificate Attached' : 'Select Photo from Gallery'}</Text>
                </TouchableOpacity>

                <Text style={styles.inputLabel}>
                  Upload Aadhaar Card Front Photo {sellerType === 'FARMER' || entityType === 'INDIVIDUAL_FARMER' || entityType === 'PROPRIETORSHIP' ? '* Mandatory for Identity' : '(Optional)'}
                </Text>
                <TouchableOpacity style={styles.uploadBox} onPress={() => pickDocPhoto(setAadhaarFrontDoc)}>
                  <Ionicons name={aadhaarFrontDoc ? 'checkmark-circle' : 'cloud-upload-outline'} size={24} color="#10B981" />
                  <Text style={styles.uploadText}>{aadhaarFrontDoc ? 'Aadhaar Front Photo Attached' : 'Select Aadhaar Front from Gallery'}</Text>
                </TouchableOpacity>

                <Text style={styles.inputLabel}>
                  Upload Aadhaar Card Back Photo {sellerType === 'FARMER' || entityType === 'INDIVIDUAL_FARMER' || entityType === 'PROPRIETORSHIP' ? '* Mandatory for Address Proof' : '(Optional)'}
                </Text>
                <TouchableOpacity style={styles.uploadBox} onPress={() => pickDocPhoto(setAadhaarBackDoc)}>
                  <Ionicons name={aadhaarBackDoc ? 'checkmark-circle' : 'cloud-upload-outline'} size={24} color="#10B981" />
                  <Text style={styles.uploadText}>{aadhaarBackDoc ? 'Aadhaar Back Photo Attached' : 'Select Aadhaar Back from Gallery'}</Text>
                </TouchableOpacity>

                {(wantsToSellFood || fssaiNo.trim()) ? (
                  <>
                    <Text style={styles.inputLabel}>Upload FSSAI License Certificate * Mandatory for Food</Text>
                    <TouchableOpacity style={styles.uploadBox} onPress={() => pickDocPhoto(setFssaiCertDoc)}>
                      <Ionicons name={fssaiCertDoc ? 'checkmark-circle' : 'cloud-upload-outline'} size={24} color="#10B981" />
                      <Text style={styles.uploadText}>{fssaiCertDoc ? 'FSSAI Certificate Attached' : 'Select FSSAI Certificate from Gallery'}</Text>
                    </TouchableOpacity>
                  </>
                ) : null}

                {(seedLicenseNo.trim() || entityType === 'PESTICIDE_DEALER') ? (
                  <>
                    <Text style={styles.inputLabel}>Upload Seed License Document</Text>
                    <TouchableOpacity style={styles.uploadBox} onPress={() => pickDocPhoto(setSeedLicenseDoc)}>
                      <Ionicons name={seedLicenseDoc ? 'checkmark-circle' : 'cloud-upload-outline'} size={24} color="#10B981" />
                      <Text style={styles.uploadText}>{seedLicenseDoc ? 'Seed License Attached' : 'Select Seed License Photo'}</Text>
                    </TouchableOpacity>
                  </>
                ) : null}

                {(pesticideLicenseNo.trim() || entityType === 'PESTICIDE_DEALER') ? (
                  <>
                    <Text style={styles.inputLabel}>Upload Pesticide / Insecticide License Document</Text>
                    <TouchableOpacity style={styles.uploadBox} onPress={() => pickDocPhoto(setPesticideLicenseDoc)}>
                      <Ionicons name={pesticideLicenseDoc ? 'checkmark-circle' : 'cloud-upload-outline'} size={24} color="#10B981" />
                      <Text style={styles.uploadText}>{pesticideLicenseDoc ? 'Pesticide License Attached' : 'Select Pesticide License Photo'}</Text>
                    </TouchableOpacity>
                  </>
                ) : null}

                {fertilizerLicenseNo.trim() ? (
                  <>
                    <Text style={styles.inputLabel}>Upload Fertilizer FCO Certificate</Text>
                    <TouchableOpacity style={styles.uploadBox} onPress={() => pickDocPhoto(setFertilizerLicenseDoc)}>
                      <Ionicons name={fertilizerLicenseDoc ? 'checkmark-circle' : 'cloud-upload-outline'} size={24} color="#10B981" />
                      <Text style={styles.uploadText}>{fertilizerLicenseDoc ? 'Fertilizer License Attached' : 'Select FCO License Photo'}</Text>
                    </TouchableOpacity>
                  </>
                ) : null}

                {/* Interactive Agreement Trigger Button */}
                <TouchableOpacity
                  style={{
                    backgroundColor: '#1e293b',
                    padding: 12,
                    borderRadius: RADIUS.md,
                    marginVertical: 10,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                  onPress={() => setShowAgreementModal(true)}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Ionicons name="document-text" size={20} color="#10b981" />
                    <Text style={{ color: '#FFF', fontSize: 12, fontFamily: FONT.bold }}>
                      📄 Read Seller Commission ({stats.commissionRate}%), Sec 52 TCS &amp; Sec 79 Indemnity Bond
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color="#94a3b8" />
                </TouchableOpacity>

                {/* Seller Agreement Checkbox */}
                <TouchableOpacity
                  style={styles.agreementRow}
                  onPress={() => setTermsAccepted(!termsAccepted)}
                  activeOpacity={0.8}
                >
                  <MaterialCommunityIcons
                    name={termsAccepted ? 'checkbox-marked' : 'checkbox-blank-outline'}
                    size={24}
                    color={termsAccepted ? '#10B981' : '#6B7280'}
                  />
                  <Text style={styles.agreementText}>
                    I accept FarmsKing Code of Conduct, Platform Commission ({stats.commissionRate}% + 18% GST), Statutory 0.5% Sec 52 GST TCS &amp; Sec 194-O TDS, and Section 79 IT Act Indemnity Bond.
                  </Text>
                </TouchableOpacity>

                <View style={styles.wizardBtnRow}>
                  <TouchableOpacity style={styles.prevBtn} onPress={() => setStep(4)}>
                    <Text style={styles.prevBtnText}>⬅️ Back</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.primarySubmitBtn, { flex: 1, marginLeft: 10 }]}
                    onPress={handleFinalSubmission}
                  >
                    <Text style={styles.primarySubmitBtnText}>🚀 SUBMIT SELLER REGISTRATION</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* FULL SELLER AGREEMENT & INDEMNITY BOND MODAL */}
            <Modal visible={showAgreementModal} transparent animationType="slide" onRequestClose={() => setShowAgreementModal(false)}>
              <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'center', padding: 16 }}>
                <View style={{ backgroundColor: '#111827', borderRadius: 16, padding: 16, maxHeight: '90%', borderWidth: 1, borderColor: '#374151' }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, borderBottomWidth: 1, borderBottomColor: '#374151', paddingBottom: 10 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Ionicons name="shield-checkmark" size={22} color="#10B981" />
                      <Text style={{ color: '#FFF', fontSize: 14, fontWeight: '700' }}>FarmsKing Seller Merchant Agreement & Indemnity</Text>
                    </View>
                    <TouchableOpacity onPress={() => setShowAgreementModal(false)}>
                      <Ionicons name="close-circle" size={24} color="#9CA3AF" />
                    </TouchableOpacity>
                  </View>

                  <ScrollView showsVerticalScrollIndicator={true} style={{ marginBottom: 12 }}>
                    <Text style={{ color: '#10B981', fontSize: 13, fontWeight: '700', marginBottom: 6 }}>
                      📜 STATUTORY MERCHANT AGREEMENT & INDEMNIFICATION BOND
                    </Text>

                    <Text style={{ color: '#D1D5DB', fontSize: 11, lineHeight: 17, marginBottom: 10 }}>
                      This Agreement is entered into between FarmsKing E-Commerce Marketplace ("Platform") and the Registering Vendor/Farmer Producer ("Seller"). By registering as a seller, you explicitly agree to the following legally binding terms:
                    </Text>

                    <Text style={{ color: '#FBBF24', fontSize: 11.5, fontWeight: '700', marginTop: 6 }}>
                      1. Section 79 IT Act 2000 Intermediary Safe Harbor & Statutory Indemnity
                    </Text>
                    <Text style={{ color: '#9CA3AF', fontSize: 10.5, lineHeight: 16, marginBottom: 8 }}>
                      FarmsKing operates as a neutral marketplace intermediary under Section 79 of the Information Technology Act, 2000. Seller warrants that all listed products, seeds, organic inputs, and farm produce are authentic, legally owned, and strictly compliant with the Seeds Act 1966, Insecticides Act 1968, PPV&FR Act 2001, and FSSAI rules. Seller hereby assumes sole legal responsibility for product efficacy, seed germination, and quality, and agrees to fully indemnify, defend, and hold harmless FarmsKing, its Directors, Admins, and Officers against any legal claims, consumer complaints, or regulatory proceedings.
                    </Text>

                    <Text style={{ color: '#FBBF24', fontSize: 11.5, fontWeight: '700', marginTop: 6 }}>
                      2. Platform Commission ({stats.commissionRate}% + 18% GST), Sec 52 TCS &amp; Sec 194-O TDS
                    </Text>
                    <Text style={{ color: '#9CA3AF', fontSize: 10.5, lineHeight: 16, marginBottom: 8 }}>
                      FARMSKING TECHNOLOGIES PRIVATE LIMITED charges the agreed marketplace commission ({stats.commissionRate}% default or category slab) plus 18% GST (SAC 998599), collects 0.5% GST TCS under Section 52 CGST Act for GST-registered sellers (GSTR-8), and deducts applicable Income Tax TDS under Section 194-O (0.1% with valid PAN, or 5% under Sec 206AA without PAN). Net settled funds are remitted after delivery confirmation.
                    </Text>

                    <Text style={{ color: '#FBBF24', fontSize: 11.5, fontWeight: '700', marginTop: 6 }}>
                      3. Quality Assurance & Auto-Block Governance Policy
                    </Text>
                    <Text style={{ color: '#9CA3AF', fontSize: 10.5, lineHeight: 16, marginBottom: 8 }}>
                      Products receiving 3 consecutive reviews rated ≤ 2 stars will be automatically suspended. If a seller accumulates 2 or more suspended products, the seller store will be deactivated pending mandatory KYC re-approval by Admin.
                    </Text>

                    <Text style={{ color: '#FBBF24', fontSize: 11.5, fontWeight: '700', marginTop: 6 }}>
                      4. Truthfulness & Authenticity Warranties
                    </Text>
                    <Text style={{ color: '#9CA3AF', fontSize: 10.5, lineHeight: 16, marginBottom: 8 }}>
                      Seller affirms under penalty of perjury that all uploaded documents (Aadhaar, PAN, GST, Passbook, Licenses) are authentic, accurate, and belong to the registering individual or business entity.
                    </Text>
                  </ScrollView>

                  <TouchableOpacity
                    style={{
                      backgroundColor: '#10B981',
                      paddingVertical: 10,
                      borderRadius: 8,
                      alignItems: 'center',
                    }}
                    onPress={() => {
                      setTermsAccepted(true);
                      setShowAgreementModal(false);
                    }}
                  >
                    <Text style={{ color: '#FFF', fontSize: 12.5, fontWeight: '700' }}>
                      ✅ I Have Read, Understood & Accept All Terms
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </Modal>
          </View>
        ) : storeData?.kycStatus === 'REJECTED' ? (
          /* Application Rejected Screen */
          <View style={styles.rejectionCard}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
              <Ionicons name="alert-circle" size={28} color="#EF4444" />
              <Text style={styles.rejectionTitle}>Application Rejected by FarmsKing Admin</Text>
            </View>
            <Text style={styles.rejectionReasonText}>
              <Text style={{ fontWeight: '800', color: '#FCA5A5' }}>Rejection Reason: </Text>
              {storeData?.rejectionReason || 'Uploaded documents or store registration details require correction.'}
            </Text>
            <Text style={{ color: '#FEE2E2', fontSize: 12, marginTop: 10, lineHeight: 18 }}>
              Your store details have been preserved. Please review the rejection reason, correct the required documents or business info, and resubmit for immediate review.
            </Text>
            <TouchableOpacity
              style={[styles.resubmitBtn, { marginTop: 16 }]}
              onPress={() => {
                populateStoreFields(storeData);
                setIsEditingRejected(true);
                setStep(1);
              }}
            >
              <Ionicons name="create" size={20} color="#FFF" />
              <Text style={styles.resubmitBtnText}> ✏️ Edit & Resubmit Seller Application</Text>
            </TouchableOpacity>
          </View>
        ) : (storeData?.kycStatus === 'SUBMITTED' || storeData?.kycStatus === 'PENDING' || storeData?.kycStatus === 'UNVERIFIED') ? (
          /* Pending Admin Verification Notice Card */
          <View style={[styles.card, { backgroundColor: '#111827', borderColor: '#374151', borderWidth: 1, marginBottom: 20 }]}>
            <View style={{ alignItems: 'center', paddingVertical: 16 }}>
              <MaterialCommunityIcons name="clock-outline" size={56} color="#F59E0B" />
              <Text style={{ color: '#FBBF24', fontSize: 18, fontWeight: '800', marginTop: 10, textAlign: 'center' }}>
                ⏳ Application Under Official Review
              </Text>
              <Text style={{ color: '#9CA3AF', fontSize: 13, marginTop: 6, textAlign: 'center', lineHeight: 20, paddingHorizontal: 10 }}>
                Waiting for KYC Verification by FarmsKing Admin. Your store registration details and uploaded business documents (GST/PAN/Bank details) have been received officially.
              </Text>

              <View style={{ backgroundColor: '#1F2937', padding: 12, borderRadius: 8, width: '100%', marginTop: 14, borderWidth: 1, borderColor: '#374151' }}>
                <Text style={{ color: '#9CA3AF', fontSize: 12, marginBottom: 4 }}>🏪 Store Name: <Text style={{ color: '#FFF', fontWeight: '700' }}>{storeData?.storeName}</Text></Text>
                <Text style={{ color: '#9CA3AF', fontSize: 12, marginBottom: 4 }}>🏢 Registered Legal Firm: <Text style={{ color: '#FFF', fontWeight: '700' }}>{storeData?.legalName || storeData?.storeName}</Text></Text>
                <Text style={{ color: '#9CA3AF', fontSize: 12 }}>📋 Status: <Text style={{ color: '#F59E0B', fontWeight: '800' }}>Waiting for KYC Verification by FarmsKing Admin</Text></Text>
              </View>

              <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
                <TouchableOpacity style={{ backgroundColor: '#10B981', paddingVertical: 10, paddingHorizontal: 16, borderRadius: 8, flexDirection: 'row', alignItems: 'center', gap: 6 }} onPress={fetchStoreData}>
                  <Ionicons name="refresh" size={16} color="#FFF" />
                  <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 12.5 }}>Check Status</Text>
                </TouchableOpacity>
                <TouchableOpacity style={{ backgroundColor: '#374151', paddingVertical: 10, paddingHorizontal: 16, borderRadius: 8, flexDirection: 'row', alignItems: 'center', gap: 6 }} onPress={() => { populateStoreFields(storeData); setIsEditingRejected(true); setStep(1); }}>
                  <Ionicons name="create-outline" size={16} color="#FFF" />
                  <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 12.5 }}>Edit Application</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        ) : (
          /* Active Verified Seller Dashboard */
          <>

            {/* Compact 4-Column Analytics Toolbar */}
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
              <View style={{ flex: 1, backgroundColor: '#111827', borderRadius: 10, padding: 10, borderWidth: 1, borderColor: '#10B981', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#FFF', fontSize: 16, fontWeight: '800' }}>{stats.activeProducts}</Text>
                <Text style={{ color: '#9CA3AF', fontSize: 10, fontWeight: '600', marginTop: 2 }}>Active Products</Text>
              </View>

              <View style={{ flex: 1, backgroundColor: '#111827', borderRadius: 10, padding: 10, borderWidth: 1, borderColor: '#3B82F6', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#FFF', fontSize: 16, fontWeight: '800' }}>{stats.totalOrders}</Text>
                <Text style={{ color: '#9CA3AF', fontSize: 10, fontWeight: '600', marginTop: 2 }}>Total Orders</Text>
              </View>

              <TouchableOpacity
                style={{ flex: 1, backgroundColor: '#111827', borderRadius: 10, padding: 10, borderWidth: 1, borderColor: '#F59E0B', alignItems: 'center', justifyContent: 'center' }}
                onPress={() => router.push('/seller-payouts')}
              >
                <Text style={{ color: '#FFF', fontSize: 15, fontWeight: '800' }}>₹{stats.pendingPayoutsAmount}</Text>
                <Text style={{ color: '#9CA3AF', fontSize: 10, fontWeight: '600', marginTop: 2 }}>Pending Payouts</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={{ flex: 1, backgroundColor: '#111827', borderRadius: 10, padding: 10, borderWidth: 1, borderColor: '#8B5CF6', alignItems: 'center', justifyContent: 'center' }}
                onPress={() => router.push('/seller-payouts')}
              >
                <Text style={{ color: '#FFF', fontSize: 15, fontWeight: '800' }}>₹{stats.settledPayoutsAmount}</Text>
                <Text style={{ color: '#9CA3AF', fontSize: 10, fontWeight: '600', marginTop: 2 }}>Settled Earnings</Text>
              </TouchableOpacity>
            </View>

            {/* Blocked Store Alert Banner */}
            {storeData?.kycStatus === 'BLOCKED' && (
              <View style={{
                backgroundColor: '#1C0505',
                borderRadius: 12,
                padding: 14,
                marginBottom: 12,
                borderWidth: 1.5,
                borderColor: '#DC2626',
                flexDirection: 'row',
                alignItems: 'flex-start',
                gap: 10,
              }}>
                <Ionicons name="ban" size={24} color="#EF4444" />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: '#EF4444', fontSize: 15, fontWeight: '800', marginBottom: 4 }}>
                    Store Temporarily Blocked
                  </Text>
                  <Text style={{ color: '#FCA5A5', fontSize: 12, lineHeight: 18 }}>
                    Your store has been blocked by FarmsKing Admin. Product listing is disabled until unblocked.
                  </Text>
                  {storeData?.rejectionReason && (
                    <View style={{ backgroundColor: '#2D0A0A', borderRadius: 6, padding: 8, marginTop: 8, borderWidth: 1, borderColor: '#991B1B' }}>
                      <Text style={{ color: '#F87171', fontSize: 11, fontWeight: '700' }}>
                        Admin Note: {storeData.rejectionReason}
                      </Text>
                    </View>
                  )}
                  <Text style={{ color: '#9CA3AF', fontSize: 11, marginTop: 8 }}>
                    Contact FarmsKing Support to resolve this block and restore your selling access.
                  </Text>
                </View>
              </View>
            )}

            {/* Header: Premium Product Builder & Go to FK Store */}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, marginBottom: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <MaterialCommunityIcons name="package-variant-closed" size={24} color="#10B981" />
                <Text style={{ color: '#F9FAFB', fontSize: 18, fontWeight: '800' }}>
                  Premium Product Builder
                </Text>
              </View>
              <TouchableOpacity
                style={{ backgroundColor: '#1E40AF', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, flexDirection: 'row', alignItems: 'center', gap: 6 }}
                onPress={() => router.push('/shop')}
              >
                <Ionicons name="storefront-outline" size={16} color="#FFF" />
                <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '700' }}>FK Store</Text>
              </TouchableOpacity>
            </View>

            {/* Radio Options: Select Product Category to Open Builder */}
            <View style={{ backgroundColor: '#111827', borderRadius: 12, padding: 10, marginBottom: 16, borderWidth: 1, borderColor: '#374151' }}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {/* LEFT BUTTON: Farm / Agri Use Product */}
                <TouchableOpacity
                  style={{
                    flex: 1,
                    backgroundColor: productType === 'FARM' ? '#1E3A5F' : '#1F2937',
                    borderRadius: 10,
                    paddingHorizontal: 10,
                    paddingVertical: 10,
                    borderWidth: 1.5,
                    borderColor: productType === 'FARM' ? '#3B82F6' : '#374151',
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 6,
                    opacity: storeData?.kycStatus === 'BLOCKED' ? 0.5 : 1,
                  }}
                  activeOpacity={0.8}
                  onPress={() => {
                    if (storeData?.kycStatus === 'BLOCKED') {
                      showAlert('Store Blocked 🚫', 'Your store is currently blocked by Admin. Product listing is disabled.');
                      return;
                    }
                    setProductType(productType === 'FARM' ? null : 'FARM');
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                    <Ionicons
                      name={productType === 'FARM' ? 'radio-button-on' : 'radio-button-off'}
                      size={18}
                      color={productType === 'FARM' ? '#3B82F6' : '#9CA3AF'}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: '#F9FAFB', fontSize: 13, fontWeight: '800' }} numberOfLines={1}>
                        Farm / Agri Product
                      </Text>
                      <Text style={{ color: productType === 'FARM' ? '#BFDBFE' : '#9CA3AF', fontSize: 10, marginTop: 1 }} numberOfLines={1}>
                        {isTestingAccount
                          ? 'All Agri Inputs, Tools & Fertilizers (Test Mode)'
                          : isFoodSeller
                          ? 'Non-Chemical (Tools & Farm)'
                          : 'Agri Inputs & Machinery'}
                      </Text>
                    </View>
                  </View>

                  {productType === 'FARM' && (
                    <View style={{ backgroundColor: '#3B82F6', paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4 }}>
                      <Text style={{ color: '#1E3A5F', fontSize: 8.5, fontWeight: '800' }}>ACTIVE</Text>
                    </View>
                  )}
                </TouchableOpacity>

                {/* RIGHT BUTTON: Food Product (Strictly Gated by FSSAI & Chemical Exclusivity, 100% Unlocked for Testing ID) */}
                <TouchableOpacity
                  style={{
                    flex: 1,
                    backgroundColor: isTestingAccount
                      ? (productType === 'FOOD' ? '#064E3B' : '#1F2937')
                      : isChemicalSeller
                      ? '#1F1A24'
                      : !hasFssaiLicense
                      ? '#1C1917'
                      : productType === 'FOOD'
                      ? '#064E3B'
                      : '#1F2937',
                    borderRadius: 10,
                    paddingHorizontal: 10,
                    paddingVertical: 10,
                    borderWidth: 1.5,
                    borderColor: isTestingAccount
                      ? (productType === 'FOOD' ? '#10B981' : '#059669')
                      : isChemicalSeller
                      ? '#7F1D1D'
                      : !hasFssaiLicense
                      ? '#D97706'
                      : productType === 'FOOD'
                      ? '#10B981'
                      : '#374151',
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 6,
                    opacity: storeData?.kycStatus === 'BLOCKED' ? 0.5 : !isTestingAccount && (isChemicalSeller || !hasFssaiLicense) ? 0.75 : 1,
                  }}
                  activeOpacity={0.8}
                  onPress={() => {
                    if (storeData?.kycStatus === 'BLOCKED') {
                      showAlert('Store Blocked 🚫', 'Your store is currently blocked by Admin. Product listing is disabled.');
                      return;
                    }
                    if (!isTestingAccount && isChemicalSeller) {
                      showAlert(
                        'Food Listing Prohibited 🚫',
                        'Agrochemical / Pesticide vendors cannot sell Food products under the same license due to statutory FSSAI & CIBRC cross-contamination safety regulations. Please register a separate specialized account for food items.'
                      );
                      return;
                    }
                    if (!isTestingAccount && !hasFssaiLicense) {
                      showAlert(
                        'FSSAI Food License Required 🔒',
                        'Listing Food products requires a verified 14-digit FSSAI License Number. Please update your seller profile under KYC details to unlock Food Products.'
                      );
                      return;
                    }
                    setProductType(productType === 'FOOD' ? null : 'FOOD');
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                    <Ionicons
                      name={
                        isTestingAccount
                          ? (productType === 'FOOD' ? 'radio-button-on' : 'radio-button-off')
                          : isChemicalSeller
                          ? 'ban-outline'
                          : !hasFssaiLicense
                          ? 'lock-closed-outline'
                          : productType === 'FOOD'
                          ? 'radio-button-on'
                          : 'radio-button-off'
                      }
                      size={18}
                      color={
                        isTestingAccount
                          ? (productType === 'FOOD' ? '#10B981' : '#34D399')
                          : isChemicalSeller
                          ? '#EF4444'
                          : !hasFssaiLicense
                          ? '#F59E0B'
                          : productType === 'FOOD'
                          ? '#10B981'
                          : '#9CA3AF'
                      }
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: '#F9FAFB', fontSize: 13, fontWeight: '800' }} numberOfLines={1}>
                        Food Product
                      </Text>
                      <Text
                        style={{
                          color: isTestingAccount
                            ? '#A7F3D0'
                            : isChemicalSeller
                            ? '#FCA5A5'
                            : !hasFssaiLicense
                            ? '#FCD34D'
                            : productType === 'FOOD'
                            ? '#A7F3D0'
                            : '#9CA3AF',
                          fontSize: 10,
                          marginTop: 1,
                        }}
                        numberOfLines={1}
                      >
                        {isTestingAccount
                          ? 'FSSAI Fresh & Processed Food (Test Mode)'
                          : isChemicalSeller
                          ? 'Prohibited (Chemical Vendor)'
                          : !hasFssaiLicense
                          ? 'Locked (Needs FSSAI License)'
                          : 'FSSAI Packaged & Fresh Food'}
                      </Text>
                    </View>
                  </View>

                  {productType === 'FOOD' && (
                    <View style={{ backgroundColor: '#10B981', paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4 }}>
                      <Text style={{ color: '#064E3B', fontSize: 8.5, fontWeight: '800' }}>ACTIVE</Text>
                    </View>
                  )}
                  {isTestingAccount && productType !== 'FOOD' && (
                    <View style={{ backgroundColor: '#065F46', paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4 }}>
                      <Text style={{ color: '#A7F3D0', fontSize: 8.5, fontWeight: '800' }}>TEST ON</Text>
                    </View>
                  )}
                  {!isTestingAccount && isChemicalSeller && (
                    <View style={{ backgroundColor: '#991B1B', paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4 }}>
                      <Text style={{ color: '#FFF', fontSize: 8.5, fontWeight: '800' }}>PROHIBITED</Text>
                    </View>
                  )}
                  {!isTestingAccount && !isChemicalSeller && !hasFssaiLicense && (
                    <View style={{ backgroundColor: '#B45309', paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4 }}>
                      <Text style={{ color: '#FFF', fontSize: 8.5, fontWeight: '800' }}>FSSAI REQ</Text>
                    </View>
                  )}
                </TouchableOpacity>
              </View>

              {/* Informational Guidance Banners */}
              {isTestingAccount ? (
                <View style={{ marginTop: 8, backgroundColor: '#064E3B', borderRadius: 8, padding: 8, borderWidth: 1, borderColor: '#10B981', flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="flask" size={16} color="#34D399" />
                  <Text style={{ color: '#A7F3D0', fontSize: 11, flex: 1, fontWeight: '700' }}>
                    🧪 Testing Sandbox Active (9501529971): All product types (Food + Farm + Agrochemicals) and categories are 100% unlocked for testing.
                  </Text>
                </View>
              ) : (
                <>
                  {isChemicalSeller && (
                    <View style={{ marginTop: 8, backgroundColor: '#2D0A0A', borderRadius: 8, padding: 8, borderWidth: 1, borderColor: '#991B1B', flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Ionicons name="information-circle-outline" size={16} color="#F87171" />
                      <Text style={{ color: '#FCA5A5', fontSize: 11, flex: 1 }}>
                        Statutory Rule: Agrochemical / Pesticide vendors cannot sell Food products in the same store due to FSSAI & CIBRC cross-contamination safety laws.
                      </Text>
                    </View>
                  )}
                  {!isChemicalSeller && !hasFssaiLicense && (
                    <View style={{ marginTop: 8, backgroundColor: '#2D1F08', borderRadius: 8, padding: 8, borderWidth: 1, borderColor: '#B45309', flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Ionicons name="shield-outline" size={16} color="#FBBF24" />
                      <Text style={{ color: '#FDE68A', fontSize: 11, flex: 1 }}>
                        Food Products Locked: Attach a verified 14-digit FSSAI License in Seller KYC Settings to unlock Food Product creation.
                      </Text>
                    </View>
                  )}
                </>
              )}
            </View>

            {/* Premium Product Builder Form (Opens when Radio Option is selected) */}
            {productType && (
              <View style={styles.card}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                  <Text style={{ color: '#F9FAFB', fontSize: 16, fontWeight: '800' }}>📦 FarmsKing Product Listing Form</Text>
                  <TouchableOpacity onPress={() => setProductType(null)}>
                    <Ionicons name="close-circle" size={24} color="#9CA3AF" />
                  </TouchableOpacity>
                </View>

                <View>
                  {/* Selected Type Banner */}
                    <TouchableOpacity
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 8,
                        backgroundColor: productType === 'FOOD' ? '#064E3B' : '#1E3A5F',
                        borderRadius: 8,
                        padding: 8,
                        marginBottom: 14,
                        borderWidth: 1,
                        borderColor: productType === 'FOOD' ? '#10B981' : '#3B82F6',
                      }}
                      onPress={() => setProductType(null)}
                    >
                      <MaterialCommunityIcons
                        name={productType === 'FOOD' ? 'food-apple' : 'sprout'}
                        size={18}
                        color={productType === 'FOOD' ? '#34D399' : '#60A5FA'}
                      />
                      <Text style={{ color: '#F9FAFB', fontSize: 12, fontWeight: '800', flex: 1 }}>
                        {productType === 'FOOD' ? '🥗 Food Product Mode Active' : '🌾 Farm / Agri Use Mode Active'}
                      </Text>
                      <View style={{ backgroundColor: '#374151', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 }}>
                        <Text style={{ color: '#9CA3AF', fontSize: 10, fontWeight: '700' }}>Change</Text>
                      </View>
                    </TouchableOpacity>
                {/* 1. NON-GST SELLER COMPLIANCE BANNER */}
                {!storeData?.gstin ? (
                  <View style={{ backgroundColor: '#064E3B', borderRadius: 8, padding: 10, marginBottom: 12, borderWidth: 1, borderColor: '#10B981' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Ionicons name="leaf" size={18} color="#34D399" />
                      <Text style={{ color: '#34D399', fontSize: 13, fontWeight: '800' }}>🌾 Non-GST Local Farmer Mode Active</Text>
                    </View>
                    <Text style={{ color: '#D1D5DB', fontSize: 11.5, marginTop: 4, lineHeight: 16 }}>
                      You are listing as a Non-GST seller. Products are restricted to 100% Tax-Exempt Local Organic Foods & Fresh Farm Produce.
                    </Text>
                  </View>
                ) : null}

                {/* 2. FSSAI FOOD LICENSE NOTICE (Food Mode Only) */}
                {productType === 'FOOD' && (
                  <View style={{ backgroundColor: storeData?.fssaiNo ? '#065F46' : '#78350F', borderRadius: 8, padding: 10, marginBottom: 12, borderWidth: 1, borderColor: storeData?.fssaiNo ? '#10B981' : '#F59E0B' }}>
                    <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '700' }}>
                      {storeData?.fssaiNo ? `✅ FSSAI Licensed Seller (${storeData.fssaiNo}): National Delivery Active` : '⚠️ No FSSAI Food License Attached: Restricted to Intra-State Local Delivery'}
                    </Text>
                  </View>
                )}

                {/* 1. PRIMARY CATEGORY SELECTOR */}
                <Text style={styles.inputLabel}>Primary Category *</Text>
                <TouchableOpacity
                  style={{
                    backgroundColor: '#1F2937',
                    borderWidth: 1,
                    borderColor: '#374151',
                    borderRadius: 8,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 8,
                  }}
                  onPress={() => setShowCategoryDropdown(!showCategoryDropdown)}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Ionicons name={(activeCategoryConfig.icon as any) || 'leaf-outline'} size={18} color="#10B981" />
                    <Text style={{ color: '#F9FAFB', fontSize: 13, fontWeight: '700' }}>
                      {productCategory || 'Select Category'}
                    </Text>
                    <View style={{ backgroundColor: '#064E3B', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, marginLeft: 4 }}>
                      <Text style={{ color: '#34D399', fontSize: 10, fontWeight: '700' }}>
                        {activeCategoryConfig.badge || activeCategoryConfig.type}
                      </Text>
                    </View>
                  </View>
                  <Ionicons name={showCategoryDropdown ? 'chevron-up' : 'chevron-down'} size={18} color="#9CA3AF" />
                </TouchableOpacity>

                {showCategoryDropdown && (
                  <View style={{ backgroundColor: '#111827', borderRadius: 8, borderWidth: 1, borderColor: '#374151', padding: 4, marginBottom: 10 }}>
                    {availableCategories.map((c) => (
                      <TouchableOpacity
                        key={c.id || c.name}
                        style={{
                          paddingVertical: 9,
                          paddingHorizontal: 12,
                          borderRadius: 6,
                          backgroundColor: productCategory === c.name ? '#1E3A5F' : 'transparent',
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        }}
                        onPress={() => {
                          const activeAgriLicenseNo = storeData?.agriLicenseNo || agriLicenseNo;
                          if (c.requiresAgriLicense && (!activeAgriLicenseNo || !activeAgriLicenseNo.trim())) {
                            showAlert('Agri Inputs License Required ⚠️', `Agri Inputs License No. (Seeds / Pesticide License) must be filled in store settings to select ${c.name}.`);
                            return;
                          }
                          setProductCategory(c.name);
                          setProductCategorySlug(c.slug as any);
                          if (c.isFoodProduct) setIsFarmerMadeProduct(true);
                          else setIsFarmerMadeProduct(false);
                          setShowCategoryDropdown(false);
                        }}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                          <Ionicons name={(c.icon as any) || 'ellipse-outline'} size={16} color={productCategory === c.name ? '#60A5FA' : '#9CA3AF'} />
                          <View style={{ flex: 1 }}>
                            <Text style={{ color: productCategory === c.name ? '#60A5FA' : '#E5E7EB', fontSize: 13, fontWeight: productCategory === c.name ? '700' : '500' }}>
                              {c.name}
                            </Text>
                            <Text style={{ color: '#9CA3AF', fontSize: 10 }}>{c.description}</Text>
                          </View>
                        </View>
                        {productCategory === c.name && <Ionicons name="checkmark" size={16} color="#60A5FA" />}
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                {/* 2. PRODUCT NAME */}
                <Text style={styles.inputLabel}>Product Title / Name *</Text>
                <TextInput
                  style={styles.input}
                  placeholder={productType === 'FOOD' ? 'e.g. Pure Organic Desi Sugarcane Jaggery (Gur)' : 'e.g. Wheat Seed Certified HD-3086 or NPK 19:19:19'}
                  placeholderTextColor="#9CA3AF"
                  value={productName}
                  onChangeText={setProductName}
                />

                {/* 3. BRAND SELECTOR DROPDOWN */}
                <Text style={styles.inputLabel}>Brand / Producer *</Text>
                <TouchableOpacity
                  style={{
                    backgroundColor: '#1F2937',
                    borderWidth: 1,
                    borderColor: '#374151',
                    borderRadius: 8,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 8,
                  }}
                  onPress={() => setShowBrandDropdown(!showBrandDropdown)}
                >
                  <Text style={{ color: '#F9FAFB', fontSize: 13, fontWeight: '600' }}>
                    🏢 {newBrand || 'Select Brand / Producer'}
                  </Text>
                  <Ionicons name={showBrandDropdown ? 'chevron-up' : 'chevron-down'} size={18} color="#9CA3AF" />
                </TouchableOpacity>

                {showBrandDropdown && (
                  <View style={{ backgroundColor: '#111827', borderRadius: 8, borderWidth: 1, borderColor: '#374151', padding: 4, marginBottom: 10 }}>
                    {(productType === 'FOOD'
                      ? ['FarmsKing Certified', 'Natural Farmer Direct', 'Desi Organics', 'Gramin Udyog', 'Self Help Group (SHG)']
                      : ['FarmsKing Certified', 'Syngenta', 'Bayer CropScience', 'UPL Ltd', 'Tata Rallis', 'IFFCO', 'Natural Farmer Direct']
                    ).map((b) => (
                      <TouchableOpacity
                        key={b}
                        style={{
                          paddingVertical: 9,
                          paddingHorizontal: 12,
                          borderRadius: 6,
                          backgroundColor: newBrand === b ? '#1E3A5F' : 'transparent',
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        }}
                        onPress={() => {
                          setNewBrand(b);
                          setShowBrandDropdown(false);
                        }}
                      >
                        <Text style={{ color: newBrand === b ? '#60A5FA' : '#E5E7EB', fontSize: 13, fontWeight: newBrand === b ? '700' : '400' }}>
                          {b}
                        </Text>
                        {newBrand === b && <Ionicons name="checkmark" size={16} color="#60A5FA" />}
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                {/* 4. MULTI-PHOTO GALLERY & PRESET SAMPLE PHOTOS */}
                <Text style={styles.inputLabel}>Product Photo(s) * (Select Gallery, Angle Photo, or Preset Sample)</Text>
                
                {/* Preset Sample Photo Buttons */}
                <View style={{ marginBottom: 8 }}>
                  <Text style={{ color: '#9CA3AF', fontSize: 11, marginBottom: 4 }}>
                    ⚡ Quick Select Sample {productType === 'FOOD' ? 'Food' : 'Agri'} Photo if gallery photo is not ready:
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      {(productType === 'FOOD'
                        ? [
                            { label: '🍯 Organic Gur/Honey', url: 'https://images.unsplash.com/photo-1587049352846-4a222e784d38?q=80&w=600&auto=format&fit=crop' },
                            { label: '🥦 Fresh Farm Produce', url: 'https://images.unsplash.com/photo-1610348725531-843dff563e2c?q=80&w=600&auto=format&fit=crop' },
                            { label: '🌾 Desi Wheat Grains', url: 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?q=80&w=600&auto=format&fit=crop' },
                          ]
                        : [
                            { label: '🌾 Seeds Bag', url: 'https://images.unsplash.com/photo-1592417817098-8f3d6ef23a80?q=80&w=600&auto=format&fit=crop' },
                            { label: '🧪 Bio-Spray Bottle', url: 'https://images.unsplash.com/photo-1585314062340-f1a5a7c9328d?q=80&w=600&auto=format&fit=crop' },
                            { label: '⚡ Fertilizer Sack', url: 'https://images.unsplash.com/photo-1628352081506-83c43123ed6d?q=80&w=600&auto=format&fit=crop' },
                          ]
                      ).map((item, i) => (
                        <TouchableOpacity
                          key={i}
                          style={{ backgroundColor: productType === 'FOOD' ? '#064E3B' : '#1E3A5F', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6, borderWidth: 1, borderColor: productType === 'FOOD' ? '#10B981' : '#3B82F6', flexDirection: 'row', alignItems: 'center', gap: 4 }}
                          onPress={() => {
                            setImageFrontUrl(item.url);
                            setNewProductImages((prev) => Array.from(new Set([item.url, ...prev])));
                            showAlert('Sample Photo Selected 📸', `${item.label} photo set as primary product image!`);
                          }}
                        >
                          <Text style={{ color: productType === 'FOOD' ? '#34D399' : '#60A5FA', fontSize: 11, fontWeight: '700' }}>{item.label}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </ScrollView>
                </View>

                {/* Upload Gallery & Angle Pickers */}
                <TouchableOpacity style={styles.uploadBox} onPress={pickProductPhotos}>
                  <Ionicons name="images-outline" size={24} color="#10B981" />
                  <Text style={styles.uploadText}>
                    {newProductImages.length > 0 ? `Attach ${newProductImages.length} Gallery Photo(s)` : 'Browse & Upload Photos from Gallery'}
                  </Text>
                </TouchableOpacity>

                {/* Individual Angle Slots */}
                <View style={{ flexDirection: 'row', gap: 6, marginVertical: 8 }}>
                  {[
                    { label: 'Front Main', state: imageFrontUrl, setter: setImageFrontUrl },
                    { label: 'Back Label', state: imageBackLabelUrl, setter: setImageBackLabelUrl },
                    { label: 'Dosage Chart', state: imageDosageUrl, setter: setImageDosageUrl },
                    { label: 'Pack Unit', state: imageProductUrl, setter: setImageProductUrl },
                  ].map((ang, idx) => (
                    <TouchableOpacity
                      key={idx}
                      style={{ flex: 1, height: 60, borderRadius: 8, backgroundColor: '#1F2937', borderWidth: 1, borderColor: ang.state ? '#10B981' : '#374151', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}
                      onPress={() => pickSingleImage(ang.setter)}
                    >
                      {ang.state ? (
                        <Image source={{ uri: ang.state }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                      ) : (
                        <View style={{ alignItems: 'center' }}>
                          <Ionicons name="camera-outline" size={16} color="#9CA3AF" />
                          <Text style={{ color: '#9CA3AF', fontSize: 9, marginTop: 2, textAlign: 'center' }}>{ang.label}</Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  ))}
                </View>

                {/* Thumbnails list */}
                {(newProductImages.length > 0 || imageFrontUrl) ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 6 }}>
                    {Array.from(new Set([...(imageFrontUrl ? [imageFrontUrl] : []), ...newProductImages])).map((img, idx) => (
                      <View key={idx} style={{ position: 'relative', marginRight: 8 }}>
                        <Image source={{ uri: img }} style={{ width: 64, height: 64, borderRadius: 8, borderWidth: 1.5, borderColor: '#10B981' }} resizeMode="cover" />
                        <TouchableOpacity
                          style={{ position: 'absolute', top: -4, right: -4, backgroundColor: '#EF4444', borderRadius: 10, padding: 3 }}
                          onPress={() => {
                            setNewProductImages(newProductImages.filter((i) => i !== img));
                            if (imageFrontUrl === img) setImageFrontUrl(null);
                          }}
                        >
                          <Ionicons name="close" size={12} color="#FFF" />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </ScrollView>
                ) : null}

                {/* 5. FULL PRODUCT DESCRIPTION */}
                <Text style={styles.inputLabel}>Full Product Description</Text>
                <TextInput
                  style={[styles.input, { height: 80 }]}
                  placeholder="Enter detailed benefits, usage guide, application instructions..."
                  placeholderTextColor="#9CA3AF"
                  multiline
                  value={newProductDescription}
                  onChangeText={setNewProductDescription}
                />

                {/* 7 & 8. DYNAMIC PRODUCT VARIANTS MATRIX (PRICE, MRP, STOCK, WEIGHT & DIMENSIONS PER VARIANT) */}
                <View style={{ backgroundColor: '#111827', borderRadius: 12, padding: 12, marginVertical: 10, borderWidth: 1, borderColor: '#059669' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                    <Text style={{ color: '#10B981', fontSize: 13.5, fontWeight: '800' }}>
                      📦 Product Variants Pricing & FarmsKing Express Logistics Matrix ({productVariants.length})
                    </Text>
                    <TouchableOpacity
                      style={{ backgroundColor: '#059669', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6, flexDirection: 'row', alignItems: 'center', gap: 4 }}
                      onPress={addCustomVariant}
                    >
                      <Ionicons name="add-circle-outline" size={14} color="#FFF" />
                      <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '800' }}>+ Custom Variant</Text>
                    </TouchableOpacity>
                  </View>
                  <Text style={{ color: '#9CA3AF', fontSize: 11, marginBottom: 8 }}>
                    Click pack size chips below to add/remove variants. Set individual Price, Stock, Weight & Dimensions for each size variant:
                  </Text>

                  {/* Variant Quick Select Chips */}
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                    {(productType === 'FOOD' || activeCategoryConfig.isFoodProduct
                      ? ['100 g', '250 g', '500 g', '1 Kg Pack', '2 Kg Pack', '5 Kg Bag', '10 Kg Bag', '250 ml', '500 ml', '1 Litre Jar', '5 Litres Can']
                      : ['250 ml', '500 ml', '1 Litre', '5 Litres', '500 gram', '1 Kg', '5 Kg Bag', '25 Kg Bag', '50 Kg Bag']
                    ).map((sz) => {
                      const isAdded = productVariants.some((v) => v.packSize === sz);
                      return (
                        <TouchableOpacity
                          key={sz}
                          style={[styles.entityChip, isAdded && styles.activeEntityChip]}
                          onPress={() => addVariantByChip(sz)}
                        >
                          <Text style={[styles.entityText, isAdded && styles.activeEntityText]}>
                            {isAdded ? `✅ ${sz}` : `+ ${sz}`}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  {/* Render Variant Matrix Cards */}
                  {productVariants.map((v, idx) => {
                    const dW = parseFloat(v.deadWeightKg || '0.5');
                    const l = parseFloat(v.lengthCm || '10');
                    const w = parseFloat(v.widthCm || '10');
                    const h = parseFloat(v.heightCm || '10');
                    const volKg = (l * w * h) / 5000;
                    const billableKg = Math.max(dW, volKg);

                    return (
                      <View key={v.id} style={{ backgroundColor: '#1F2937', borderRadius: 10, padding: 10, marginBottom: 10, borderWidth: 1, borderColor: '#374151' }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, borderBottomWidth: 1, borderBottomColor: '#374151', paddingBottom: 6 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Ionicons name="cube" size={16} color="#34D399" />
                            <Text style={{ color: '#34D399', fontSize: 13, fontWeight: '800' }}>Variant #{idx + 1}: {v.packSize}</Text>
                          </View>
                          {productVariants.length > 1 && (
                            <TouchableOpacity onPress={() => removeVariant(v.id)}>
                              <Ionicons name="trash-outline" size={18} color="#EF4444" />
                            </TouchableOpacity>
                          )}
                        </View>

                        {/* Variant Pack Name, Price, MRP, Stock */}
                        <View style={{ flexDirection: 'row', gap: 6, marginBottom: 8 }}>
                          <View style={{ flex: 1.2 }}>
                            <Text style={styles.inputLabel}>Pack Size Name *</Text>
                            <TextInput
                              style={[styles.input, { fontSize: 12 }]}
                              value={v.packSize}
                              onChangeText={(val) => updateVariantField(v.id, 'packSize', val)}
                              placeholder="e.g. 5 Kg Bag"
                              placeholderTextColor="#9CA3AF"
                            />
                          </View>

                          <View style={{ flex: 1 }}>
                            <Text style={styles.inputLabel}>Price (₹) *</Text>
                            <TextInput
                              style={[styles.input, { fontSize: 12 }]}
                              value={v.price}
                              onChangeText={(val) => updateVariantField(v.id, 'price', val)}
                              placeholder="450"
                              placeholderTextColor="#9CA3AF"
                              keyboardType="numeric"
                            />
                          </View>

                          <View style={{ flex: 1 }}>
                            <Text style={styles.inputLabel}>MRP (₹)</Text>
                            <TextInput
                              style={[styles.input, { fontSize: 12 }]}
                              value={v.mrp}
                              onChangeText={(val) => updateVariantField(v.id, 'mrp', val)}
                              placeholder="600"
                              placeholderTextColor="#9CA3AF"
                              keyboardType="numeric"
                            />
                          </View>

                          <View style={{ flex: 1 }}>
                            <Text style={styles.inputLabel}>Stock</Text>
                            <TextInput
                              style={[styles.input, { fontSize: 12 }]}
                              value={v.stockQty}
                              onChangeText={(val) => updateVariantField(v.id, 'stockQty', val)}
                              placeholder="50"
                              placeholderTextColor="#9CA3AF"
                              keyboardType="number-pad"
                            />
                          </View>
                        </View>

                        {/* Variant Courier Dimensions & Weight */}
                        <View style={{ backgroundColor: '#111827', borderRadius: 8, padding: 8 }}>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                            <Text style={{ color: '#D1D5DB', fontSize: 11, fontWeight: '700' }}>🚚 Courier Size & Weight for {v.packSize}:</Text>
                            <Text style={{ color: '#F59E0B', fontSize: 11, fontWeight: '800' }}>Billable: {billableKg.toFixed(2)} kg</Text>
                          </View>

                          <View style={{ flexDirection: 'row', gap: 6 }}>
                            <View style={{ flex: 1 }}>
                              <Text style={{ color: '#9CA3AF', fontSize: 10 }}>Weight (Kg) *</Text>
                              <TextInput
                                style={[styles.input, { height: 34, fontSize: 11 }]}
                                value={v.deadWeightKg}
                                onChangeText={(val) => updateVariantField(v.id, 'deadWeightKg', val)}
                                keyboardType="numeric"
                              />
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={{ color: '#9CA3AF', fontSize: 10 }}>L (cm) *</Text>
                              <TextInput
                                style={[styles.input, { height: 34, fontSize: 11 }]}
                                value={v.lengthCm}
                                onChangeText={(val) => updateVariantField(v.id, 'lengthCm', val)}
                                keyboardType="numeric"
                              />
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={{ color: '#9CA3AF', fontSize: 10 }}>W (cm) *</Text>
                              <TextInput
                                style={[styles.input, { height: 34, fontSize: 11 }]}
                                value={v.widthCm}
                                onChangeText={(val) => updateVariantField(v.id, 'widthCm', val)}
                                keyboardType="numeric"
                              />
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={{ color: '#9CA3AF', fontSize: 10 }}>H (cm) *</Text>
                              <TextInput
                                style={[styles.input, { height: 34, fontSize: 11 }]}
                                value={v.heightCm}
                                onChangeText={(val) => updateVariantField(v.id, 'heightCm', val)}
                                keyboardType="numeric"
                              />
                            </View>
                            <View style={{ flex: 1.5 }}>
                              <Text style={{ color: '#9CA3AF', fontSize: 10 }}>Variant SKU *</Text>
                              <TextInput
                                style={[styles.input, { height: 34, fontSize: 10 }]}
                                value={v.sku}
                                onChangeText={(val) => updateVariantField(v.id, 'sku', val)}
                              />
                            </View>
                          </View>
                        </View>
                      </View>
                    );
                  })}
                </View>

                {/* 9. FARMSKING SKU CODE & MASTER BOX UNITS */}
                <View style={{ flexDirection: 'row', gap: 10, marginVertical: 4 }}>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={styles.inputLabel}>FarmsKing SKU Code *</Text>
                      <TouchableOpacity
                        onPress={() => setSkuCode(`FK-${productCategorySlug.substring(0, 3).toUpperCase()}-${Math.floor(10000 + Math.random() * 90000)}`)}
                      >
                        <Text style={{ color: '#34D399', fontSize: 11, fontWeight: '700' }}>⚡ Auto SKU</Text>
                      </TouchableOpacity>
                    </View>
                    <TextInput
                      style={styles.input}
                      value={skuCode}
                      onChangeText={setSkuCode}
                      placeholder="FK-SEED-10023"
                      placeholderTextColor="#9CA3AF"
                    />
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Inner Units per Box</Text>
                    <TextInput
                      style={styles.input}
                      value={unitsInBox}
                      onChangeText={setUnitsInBox}
                      placeholder="1"
                      placeholderTextColor="#9CA3AF"
                      keyboardType="number-pad"
                    />
                  </View>
                </View>

                {/* 11. DYNAMIC CATEGORY-SPECIFIC ATTRIBUTES ENGINE */}
                {/* Section Header */}
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: 8, paddingHorizontal: 2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name={(activeCategoryConfig.icon as any) || 'options-outline'} size={18} color="#10B981" />
                    <Text style={{ color: '#10B981', fontSize: 13.5, fontWeight: '800' }}>
                      {activeCategoryConfig.name} Specifications & Regulatory Profile
                    </Text>
                  </View>
                  <View style={{ backgroundColor: '#064E3B', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 }}>
                    <Text style={{ color: '#34D399', fontSize: 10, fontWeight: '700' }}>
                      {activeCategoryConfig.badge}
                    </Text>
                  </View>
                </View>

                {/* A. LIQUID / HAZARDOUS CARGO MODE TOGGLE (Only when allowed for category) */}
                {activeCategoryConfig.isLiquidOptionAllowed && (
                  <TouchableOpacity
                    style={{
                      backgroundColor: isDangerousGood ? '#78350F' : '#1F2937',
                      borderRadius: 8,
                      padding: 10,
                      marginVertical: 6,
                      borderWidth: 1,
                      borderColor: isDangerousGood ? '#F59E0B' : '#374151',
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                    onPress={() => setIsDangerousGood(!isDangerousGood)}
                  >
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '700' }}>
                        🧪 Liquid / Bio-Chemical Cargo Mode ({isDangerousGood ? 'Surface Transport Mandatory' : 'Standard Packaging'})
                      </Text>
                      <Text style={{ color: '#9CA3AF', fontSize: 10.5, marginTop: 2 }}>
                        Enable for liquid sprays, bio-fertilizers, or oils (Mandatory Surface Transport rule).
                      </Text>
                    </View>
                    <Ionicons
                      name={isDangerousGood ? 'checkbox' : 'square-outline'}
                      size={22}
                      color={isDangerousGood ? '#F59E0B' : '#9CA3AF'}
                    />
                  </TouchableOpacity>
                )}

                {/* B. TARGET CROP (For Seeds, Fertilizers, and Crop Protection) */}
                {(activeCategoryConfig.isSeed || activeCategoryConfig.isFertilizer || activeCategoryConfig.isPesticideOrProtection) && (
                  <View style={{ marginVertical: 4 }}>
                    <Text style={styles.inputLabel}>Target Crop / Recommended For</Text>
                    <TextInput
                      style={styles.input}
                      value={newTargetCrop}
                      onChangeText={setNewTargetCrop}
                      placeholder={activeCategoryConfig.isSeed ? "e.g. Wheat, Basmati Paddy, Cotton, Mustard" : "e.g. Wheat, Cotton, Sugarcane, Vegetables"}
                      placeholderTextColor="#9CA3AF"
                    />
                  </View>
                )}

                {/* C. SEEDS SPECIFICATIONS & GERMINATION PROFILE (Only for Seeds) */}
                {activeCategoryConfig.isSeed && (
                  <View style={{ backgroundColor: '#111827', borderRadius: 10, padding: 12, marginVertical: 8, borderWidth: 1, borderColor: '#059669' }}>
                    <Text style={{ color: '#10B981', fontSize: 13, fontWeight: '800', marginBottom: 6 }}>
                      🌱 Seed Quality & Certified Agronomy Specifications
                    </Text>

                    {/* Germination % and Genetic Purity % */}
                    <View style={{ flexDirection: 'row', gap: 10, marginBottom: 8 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.inputLabel}>Germination Rate (%)</Text>
                        <TextInput
                          style={styles.input}
                          value={germinationRate}
                          onChangeText={setGerminationRate}
                          placeholder="e.g. 85%"
                          placeholderTextColor="#9CA3AF"
                        />
                        <View style={{ flexDirection: 'row', gap: 4, marginTop: 4 }}>
                          {['80%', '85%', '90%', '95%'].map((g) => (
                            <TouchableOpacity
                              key={g}
                              style={[styles.entityChip, germinationRate === g && styles.activeEntityChip]}
                              onPress={() => setGerminationRate(g)}
                            >
                              <Text style={[styles.entityText, germinationRate === g && styles.activeEntityText, { fontSize: 10 }]}>{g}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </View>

                      <View style={{ flex: 1 }}>
                        <Text style={styles.inputLabel}>Physical / Genetic Purity (%)</Text>
                        <TextInput
                          style={styles.input}
                          value={seedPurity}
                          onChangeText={setSeedPurity}
                          placeholder="e.g. 98%"
                          placeholderTextColor="#9CA3AF"
                        />
                        <View style={{ flexDirection: 'row', gap: 4, marginTop: 4 }}>
                          {['95%', '98%', '99%'].map((p) => (
                            <TouchableOpacity
                              key={p}
                              style={[styles.entityChip, seedPurity === p && styles.activeEntityChip]}
                              onPress={() => setSeedPurity(p)}
                            >
                              <Text style={[styles.entityText, seedPurity === p && styles.activeEntityText, { fontSize: 10 }]}>{p}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </View>
                    </View>

                    {/* Sowing Season */}
                    <Text style={styles.inputLabel}>Suitable Sowing Season</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 4 }}>
                      {['Rabi (Winter)', 'Kharif (Monsoon)', 'Zaid (Summer)', 'All Season Sowing'].map((s) => (
                        <TouchableOpacity
                          key={s}
                          style={[styles.entityChip, sowingSeason === s && styles.activeEntityChip]}
                          onPress={() => setSowingSeason(s)}
                        >
                          <Text style={[styles.entityText, sowingSeason === s && styles.activeEntityText, { fontSize: 10.5 }]}>
                            {sowingSeason === s ? `✅ ${s}` : s}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    {/* Seed Variety / Type */}
                    <Text style={[styles.inputLabel, { marginTop: 6 }]}>Seed Variety / Breeding Category</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 4 }}>
                      {['Hybrid F1', 'Certified Desi / OP', 'Research Variety', 'Breeder / Foundation'].map((v) => (
                        <TouchableOpacity
                          key={v}
                          style={[styles.entityChip, seedVarietyType === v && styles.activeEntityChip]}
                          onPress={() => setSeedVarietyType(v)}
                        >
                          <Text style={[styles.entityText, seedVarietyType === v && styles.activeEntityText, { fontSize: 10.5 }]}>
                            {seedVarietyType === v ? `✅ ${v}` : v}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    {/* Crop Duration Days */}
                    <View style={{ marginTop: 6 }}>
                      <Text style={styles.inputLabel}>Crop Duration to Harvest</Text>
                      <TextInput
                        style={styles.input}
                        value={cropDurationDays}
                        onChangeText={setCropDurationDays}
                        placeholder="e.g. 120 - 135 Days"
                        placeholderTextColor="#9CA3AF"
                      />
                    </View>
                  </View>
                )}

                {/* D. LIVE PLANTS & NURSERY SPECIFICATIONS (Only for Nursery) */}
                {activeCategoryConfig.isLivePlantOrNursery && (
                  <View style={{ backgroundColor: '#111827', borderRadius: 10, padding: 12, marginVertical: 8, borderWidth: 1, borderColor: '#10B981' }}>
                    <Text style={{ color: '#10B981', fontSize: 13, fontWeight: '800', marginBottom: 6 }}>
                      🌸 Live Plant & Nursery Horticulture Specifications
                    </Text>

                    <Text style={styles.inputLabel}>Plant Age & Height</Text>
                    <TextInput
                      style={styles.input}
                      value={plantAgeHeight}
                      onChangeText={setPlantAgeHeight}
                      placeholder="e.g. 1 - 2 Feet (6 Months Old)"
                      placeholderTextColor="#9CA3AF"
                    />

                    <Text style={styles.inputLabel}>Propagation Method</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 4 }}>
                      {['Grafted / Budded', 'Seedling Grown', 'Air Layered / Cutting', 'Tissue Culture'].map((m) => (
                        <TouchableOpacity
                          key={m}
                          style={[styles.entityChip, plantPropagationType === m && styles.activeEntityChip]}
                          onPress={() => setPlantPropagationType(m)}
                        >
                          <Text style={[styles.entityText, plantPropagationType === m && styles.activeEntityText, { fontSize: 10.5 }]}>
                            {plantPropagationType === m ? `✅ ${m}` : m}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    <Text style={[styles.inputLabel, { marginTop: 6 }]}>Container & Root Packaging</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 4 }}>
                      {['Nursery Polybag', 'Plastic Pot', 'Root Ball / Bare Root', 'Plug Tray'].map((cnt) => (
                        <TouchableOpacity
                          key={cnt}
                          style={[styles.entityChip, containerType === cnt && styles.activeEntityChip]}
                          onPress={() => setContainerType(cnt)}
                        >
                          <Text style={[styles.entityText, containerType === cnt && styles.activeEntityText, { fontSize: 10.5 }]}>
                            {containerType === cnt ? `✅ ${cnt}` : cnt}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                )}

                {/* E. FERTILIZERS & PLANT NUTRITION (Only for Fertilizers & Bio-Organics) */}
                {activeCategoryConfig.isFertilizer && (
                  <View style={{ backgroundColor: '#111827', borderRadius: 10, padding: 12, marginVertical: 8, borderWidth: 1, borderColor: '#2563EB' }}>
                    <Text style={{ color: '#60A5FA', fontSize: 13, fontWeight: '800', marginBottom: 6 }}>
                      🧪 Plant Nutrition & Fertilizer Specification (FCO Standard)
                    </Text>

                    <Text style={styles.inputLabel}>Technical Formula / NPK Ratio / Nutrient Content</Text>
                    <TextInput
                      style={styles.input}
                      value={newTechnicalFormula || npkRatio}
                      onChangeText={(val) => {
                        setNewTechnicalFormula(val);
                        setNpkRatio(val);
                      }}
                      placeholder="e.g. NPK 19:19:19, Zinc Sulphate 33%, Humic Acid 12%"
                      placeholderTextColor="#9CA3AF"
                    />

                    {/* Physical State Form */}
                    <Text style={[styles.inputLabel, { marginTop: 6 }]}>Physical Form / State</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                      {['Granules / Khad', 'Liquid / Spray', 'Water Soluble Powder / WP'].map((f) => (
                        <TouchableOpacity
                          key={f}
                          style={[styles.entityChip, physicalForm === f && styles.activeEntityChip]}
                          onPress={() => setPhysicalForm(f)}
                        >
                          <Text style={[styles.entityText, physicalForm === f && styles.activeEntityText, { fontSize: 10.5 }]}>
                            {physicalForm === f ? `✅ ${f}` : f}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    {/* Application Method */}
                    <Text style={[styles.inputLabel, { marginTop: 8 }]}>Method of Application</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                      {['Foliar Spray', 'Fertigation / Drip', 'Broadcasting / Soil', 'Seed Treatment'].map((m) => (
                        <TouchableOpacity
                          key={m}
                          style={[styles.entityChip, applicationMethod === m && styles.activeEntityChip]}
                          onPress={() => setApplicationMethod(m)}
                        >
                          <Text style={[styles.entityText, applicationMethod === m && styles.activeEntityText, { fontSize: 10.5 }]}>
                            {applicationMethod === m ? `✅ ${m}` : m}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    <Text style={[styles.inputLabel, { marginTop: 8 }]}>Dosage Instructions per Acre</Text>
                    <TextInput
                      style={styles.input}
                      value={newDosageInstructions}
                      onChangeText={setNewDosageInstructions}
                      placeholder="e.g. 500 ml / 250 g per acre in 150L water"
                      placeholderTextColor="#9CA3AF"
                    />
                  </View>
                )}

                {/* F. CROP PROTECTION & CIBRC SAFETY RATING (Only for Crop Protection) */}
                {activeCategoryConfig.isPesticideOrProtection && (
                  <View style={{ backgroundColor: '#111827', borderRadius: 10, padding: 12, marginVertical: 8, borderWidth: 1, borderColor: '#D97706' }}>
                    <Text style={{ color: '#F59E0B', fontSize: 13, fontWeight: '800', marginBottom: 6 }}>
                      ⚠️ CIBRC Regulated Crop Protection & Agrochemical Safety Matrix
                    </Text>

                    <Text style={styles.inputLabel}>Active Chemical Formula / Technical Name *</Text>
                    <TextInput
                      style={styles.input}
                      value={newTechnicalFormula}
                      onChangeText={setNewTechnicalFormula}
                      placeholder="e.g. Chlorpyrifos 50% + Cypermethrin 5% EC"
                      placeholderTextColor="#9CA3AF"
                    />

                    <Text style={styles.inputLabel}>Target Pests / Diseases / Weeds</Text>
                    <TextInput
                      style={styles.input}
                      value={targetPests}
                      onChangeText={setTargetPests}
                      placeholder="e.g. Aphids, Bollworm, Stem Borer, Blight"
                      placeholderTextColor="#9CA3AF"
                    />

                    {/* Physical State Form & Mode of Action */}
                    <View style={{ flexDirection: 'row', gap: 10, marginBottom: 8, marginTop: 4 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.inputLabel}>Physical Form</Text>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                          {['Liquid / Spray', 'Granules / Khad', 'Powder / WP'].map((f) => (
                            <TouchableOpacity
                              key={f}
                              style={[styles.entityChip, physicalForm === f && styles.activeEntityChip]}
                              onPress={() => setPhysicalForm(f)}
                            >
                              <Text style={[styles.entityText, physicalForm === f && styles.activeEntityText, { fontSize: 10 }]}>{f}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </View>

                      <View style={{ flex: 1 }}>
                        <Text style={styles.inputLabel}>Mode of Action</Text>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                          {['Systemic Action', 'Contact Action', 'Preventive & Curative'].map((m) => (
                            <TouchableOpacity
                              key={m}
                              style={[styles.entityChip, modeOfAction === m && styles.activeEntityChip]}
                              onPress={() => setModeOfAction(m)}
                            >
                              <Text style={[styles.entityText, modeOfAction === m && styles.activeEntityText, { fontSize: 10 }]}>{m}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </View>
                    </View>

                    {/* CIBRC Toxicity Warning Band */}
                    <Text style={styles.inputLabel}>CIBRC Insecticide Toxicity Safety Rating</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 4 }}>
                      {[
                        { label: '🟢 Green (Safe / Organic)', color: '#059669' },
                        { label: '🔵 Blue (Moderate Toxicity)', color: '#2563EB' },
                        { label: '🟡 Yellow (High Toxicity)', color: '#D97706' },
                        { label: '🔴 Red (Extremely Toxic)', color: '#DC2626' },
                      ].map((b) => (
                        <TouchableOpacity
                          key={b.label}
                          style={[styles.entityChip, toxicityBand === b.label && { backgroundColor: b.color, borderColor: '#FFF' }]}
                          onPress={() => setToxicityBand(b.label)}
                        >
                          <Text style={[styles.entityText, toxicityBand === b.label && { color: '#FFF', fontWeight: '800' }, { fontSize: 10.5 }]}>
                            {b.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.inputLabel}>Waiting Period / PHI</Text>
                        <TextInput
                          style={styles.input}
                          value={waitingPeriodPhi}
                          onChangeText={setWaitingPeriodPhi}
                          placeholder="e.g. 14 Days Waiting Period"
                          placeholderTextColor="#9CA3AF"
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.inputLabel}>Dosage Instructions</Text>
                        <TextInput
                          style={styles.input}
                          value={newDosageInstructions}
                          onChangeText={setNewDosageInstructions}
                          placeholder="e.g. 250 ml per acre"
                          placeholderTextColor="#9CA3AF"
                        />
                      </View>
                    </View>
                  </View>
                )}

                {/* G. COMMON SHELF LIFE & RETURN POLICY (For Agri Products) */}
                {!activeCategoryConfig.isFoodProduct && (
                  <View style={{ flexDirection: 'row', gap: 10, marginTop: 6, marginBottom: 8 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.inputLabel}>Shelf Life / Expiry Duration</Text>
                      <TextInput
                        style={styles.input}
                        value={shelfLife}
                        onChangeText={setShelfLife}
                        placeholder="e.g. 2 Years from Mfg Date"
                        placeholderTextColor="#9CA3AF"
                      />
                    </View>

                    <View style={{ flex: 1 }}>
                      <Text style={styles.inputLabel}>Return & Replacement Policy</Text>
                      <TextInput
                        style={styles.input}
                        value={returnPolicy}
                        onChangeText={setReturnPolicy}
                        placeholder="Replacement Only"
                        placeholderTextColor="#9CA3AF"
                      />
                    </View>
                  </View>
                )}

                {/* 12. FSSAI PACKAGED FOOD COMPLIANCE & NUTRITIONAL MATRIX (Food Mode Only) */}
                {(productType === 'FOOD' || activeCategoryConfig.isFoodProduct) && (
                  <View style={{ backgroundColor: '#064E3B', borderRadius: 12, padding: 12, marginVertical: 10, borderWidth: 1.5, borderColor: '#10B981' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <MaterialCommunityIcons name="silverware-fork-knife" size={18} color="#34D399" />
                        <Text style={{ color: '#FFF', fontSize: 13.5, fontWeight: '800' }}>
                          🥗 FSSAI Packaged Food Compliance & Nutritional Matrix
                        </Text>
                      </View>
                      <View style={{ backgroundColor: isVegProduct ? '#059669' : '#DC2626', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '800' }}>{isVegProduct ? '🟢 Veg' : '🔴 Non-Veg'}</Text>
                      </View>
                    </View>

                    <Text style={{ color: '#A7F3D0', fontSize: 11, marginBottom: 8 }}>
                      Mandatory FSSAI E-Commerce Regulations 2024 compliance parameters for processed food & farm items:
                    </Text>

                    {/* Veg / Non-Veg Indicator Selector */}
                    <Text style={styles.inputLabel}>FSSAI Veg / Non-Veg Classification *</Text>
                    <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
                      <TouchableOpacity
                        style={[styles.entityChip, isVegProduct && { backgroundColor: '#059669', borderColor: '#34D399' }, { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }]}
                        onPress={() => setIsVegProduct(true)}
                      >
                        <View style={{ width: 14, height: 14, borderRadius: 2, borderWidth: 2, borderColor: '#34D399', justifyContent: 'center', alignItems: 'center' }}>
                          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#34D399' }} />
                        </View>
                        <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '800' }}>🟢 100% Vegetarian (Green Dot)</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[styles.entityChip, !isVegProduct && { backgroundColor: '#991B1B', borderColor: '#EF4444' }, { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }]}
                        onPress={() => setIsVegProduct(false)}
                      >
                        <View style={{ width: 14, height: 14, borderRadius: 2, borderWidth: 2, borderColor: '#EF4444', justifyContent: 'center', alignItems: 'center' }}>
                          <View style={{ width: 6, height: 6, backgroundColor: '#EF4444' }} />
                        </View>
                        <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '800' }}>🔴 Non-Vegetarian (Red Mark)</Text>
                      </TouchableOpacity>
                    </View>

                    {/* FSSAI License Confirmation Badge */}
                    <View style={{ backgroundColor: '#111827', borderRadius: 8, padding: 8, marginBottom: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Ionicons name="shield-checkmark" size={18} color="#10B981" />
                        <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '700' }}>
                          FSSAI License: <Text style={{ color: '#10B981', fontWeight: '800' }}>{storeData?.fssaiNo || fssaiNo || '14-Digit Required'}</Text>
                        </Text>
                      </View>
                      <View style={{ backgroundColor: (storeData?.fssaiNo || fssaiNo) ? '#065F46' : '#7F1D1D', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 }}>
                        <Text style={{ color: '#FFF', fontSize: 9, fontWeight: '800' }}>
                          {(storeData?.fssaiNo || fssaiNo) ? 'FSSAI ATTACHED' : 'UNLICENSED'}
                        </Text>
                      </View>
                    </View>

                    {/* Organic Certification Selector Dropdown */}
                    <Text style={styles.inputLabel}>Organic & Natural Certification Status</Text>
                    <TouchableOpacity
                      style={{
                        backgroundColor: '#111827',
                        borderWidth: 1,
                        borderColor: '#374151',
                        borderRadius: 8,
                        paddingHorizontal: 12,
                        paddingVertical: 10,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginBottom: 8,
                      }}
                      onPress={() => setShowOrganicCertDropdown(!showOrganicCertDropdown)}
                    >
                      <Text style={{ color: '#F9FAFB', fontSize: 12.5, fontWeight: '600' }}>
                        📜 {organicCertStatus}
                      </Text>
                      <Ionicons name={showOrganicCertDropdown ? 'chevron-up' : 'chevron-down'} size={18} color="#9CA3AF" />
                    </TouchableOpacity>

                    {showOrganicCertDropdown && (
                      <View style={{ backgroundColor: '#1F2937', borderRadius: 8, borderWidth: 1, borderColor: '#374151', padding: 4, marginBottom: 10 }}>
                        {['Jaivik Bharat Certified', 'Natural Farmer Direct', 'Conventional / Regular'].map((status) => (
                          <TouchableOpacity
                            key={status}
                            style={{
                              paddingVertical: 8,
                              paddingHorizontal: 12,
                              borderRadius: 6,
                              backgroundColor: organicCertStatus === status ? '#065F46' : 'transparent',
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                            }}
                            onPress={() => {
                              setOrganicCertStatus(status as any);
                              setShowOrganicCertDropdown(false);
                            }}
                          >
                            <Text style={{ color: organicCertStatus === status ? '#34D399' : '#E5E7EB', fontSize: 12, fontWeight: organicCertStatus === status ? '700' : '400' }}>
                              {status === 'Jaivik Bharat Certified' ? '🇮🇳 Jaivik Bharat Certified' : status}
                            </Text>
                            {organicCertStatus === status && <Ionicons name="checkmark" size={16} color="#34D399" />}
                          </TouchableOpacity>
                        ))}
                      </View>
                    )}

                    {/* Ingredients List & Allergen Warning */}
                    <Text style={styles.inputLabel}>Ingredients List *</Text>
                    <TextInput
                      style={styles.input}
                      value={ingredientsList}
                      onChangeText={setIngredientsList}
                      placeholder="e.g. 100% Pure Mustard Seeds, Cold Pressed Oil"
                      placeholderTextColor="#9CA3AF"
                    />

                    <Text style={styles.inputLabel}>Allergen Information</Text>
                    <TextInput
                      style={styles.input}
                      value={allergenInfo}
                      onChangeText={setAllergenInfo}
                      placeholder="e.g. Contains Mustard. Processed in a facility handling Nuts and Wheat."
                      placeholderTextColor="#9CA3AF"
                    />

                    {/* Nutritional Information Grid (Per 100g / 100ml) */}
                    <Text style={[styles.inputLabel, { marginTop: 8 }]}>Nutritional Facts (Per 100g / 100ml)</Text>
                    <View style={{ flexDirection: 'row', gap: 6, marginBottom: 8 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: '#9CA3AF', fontSize: 10 }}>Energy (kcal)</Text>
                        <TextInput
                          style={[styles.input, { height: 36, fontSize: 11 }]}
                          value={energyKcal}
                          onChangeText={setEnergyKcal}
                          placeholder="380 kcal"
                          placeholderTextColor="#9CA3AF"
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: '#9CA3AF', fontSize: 10 }}>Protein (g)</Text>
                        <TextInput
                          style={[styles.input, { height: 36, fontSize: 11 }]}
                          value={proteinG}
                          onChangeText={setProteinG}
                          placeholder="8.5 g"
                          placeholderTextColor="#9CA3AF"
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: '#9CA3AF', fontSize: 10 }}>Carbs (g)</Text>
                        <TextInput
                          style={[styles.input, { height: 36, fontSize: 11 }]}
                          value={carbsG}
                          onChangeText={setCarbsG}
                          placeholder="72 g"
                          placeholderTextColor="#9CA3AF"
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: '#9CA3AF', fontSize: 10 }}>Fat (g)</Text>
                        <TextInput
                          style={[styles.input, { height: 36, fontSize: 11 }]}
                          value={fatG}
                          onChangeText={setFatG}
                          placeholder="4.2 g"
                          placeholderTextColor="#9CA3AF"
                        />
                      </View>
                    </View>

                    {/* Second Nutritional Row: Sugar, Fiber, Sodium, Net Weight */}
                    <View style={{ flexDirection: 'row', gap: 6, marginBottom: 8 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: '#9CA3AF', fontSize: 10 }}>Sugar (g)</Text>
                        <TextInput
                          style={[styles.input, { height: 36, fontSize: 11 }]}
                          value={sugarG}
                          onChangeText={setSugarG}
                          placeholder="2.1 g"
                          placeholderTextColor="#9CA3AF"
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: '#9CA3AF', fontSize: 10 }}>Dietary Fiber (g)</Text>
                        <TextInput
                          style={[styles.input, { height: 36, fontSize: 11 }]}
                          value={fiberG}
                          onChangeText={setFiberG}
                          placeholder="3.4 g"
                          placeholderTextColor="#9CA3AF"
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: '#9CA3AF', fontSize: 10 }}>Sodium (mg)</Text>
                        <TextInput
                          style={[styles.input, { height: 36, fontSize: 11 }]}
                          value={sodiumMg}
                          onChangeText={setSodiumMg}
                          placeholder="12 mg"
                          placeholderTextColor="#9CA3AF"
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: '#9CA3AF', fontSize: 10 }}>Net Quantity</Text>
                        <TextInput
                          style={[styles.input, { height: 36, fontSize: 11 }]}
                          value={foodNetQty}
                          onChangeText={setFoodNetQty}
                          placeholder="500 g / 1 L"
                          placeholderTextColor="#9CA3AF"
                        />
                      </View>
                    </View>

                    {/* Storage & Expiry / Best Before */}
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.inputLabel}>Storage Conditions</Text>
                        <TextInput
                          style={styles.input}
                          value={storageInstruction}
                          onChangeText={setStorageInstruction}
                          placeholder="Store in cool, dry place"
                          placeholderTextColor="#9CA3AF"
                        />
                      </View>

                      <View style={{ flex: 1 }}>
                        <Text style={styles.inputLabel}>Best Before / Expiry</Text>
                        <TextInput
                          style={styles.input}
                          value={foodShelfLife}
                          onChangeText={setFoodShelfLife}
                          placeholder="9 Months from MFD"
                          placeholderTextColor="#9CA3AF"
                        />
                      </View>
                    </View>

                    {/* Direct Farmer Producer Details */}
                    <Text style={[styles.inputLabel, { marginTop: 8 }]}>Direct Farmer Producer Name</Text>
                    <TextInput
                      style={styles.input}
                      value={farmerProducerName}
                      onChangeText={setFarmerProducerName}
                      placeholder="Producer / Farmer Group Name"
                      placeholderTextColor="#9CA3AF"
                    />
                  </View>
                )}

                {/* Compact & Responsive Action Buttons */}
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
                  <TouchableOpacity
                    style={{
                      flex: 1,
                      backgroundColor: '#1E40AF',
                      paddingVertical: 10,
                      paddingHorizontal: 8,
                      borderRadius: 8,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                    }}
                    onPress={() => setShowProductPreviewModal(true)}
                  >
                    <Ionicons name="eye-outline" size={16} color="#FFF" />
                    <Text style={{ color: '#FFF', fontSize: 12.5, fontWeight: '700' }} numberOfLines={1}>👁 Preview</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={{
                      flex: 1,
                      backgroundColor: '#10B981',
                      paddingVertical: 10,
                      paddingHorizontal: 8,
                      borderRadius: 8,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                    }}
                    onPress={handleAddProduct}
                  >
                    <Ionicons name="checkmark-circle" size={16} color="#FFF" />
                    <Text style={{ color: '#FFF', fontSize: 12.5, fontWeight: '700' }} numberOfLines={1}>💾 Save Product</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          )}


            {/* LIVE CUSTOMER PRODUCT PREVIEW MODAL */}
            <Modal visible={showProductPreviewModal} transparent animationType="slide" onRequestClose={() => setShowProductPreviewModal(false)}>
              <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'center', padding: 16 }}>
                <View style={{ backgroundColor: '#111827', borderRadius: 16, padding: 16, maxHeight: '90%', borderWidth: 1, borderColor: '#374151' }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, borderBottomWidth: 1, borderBottomColor: '#374151', paddingBottom: 10 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Ionicons name="eye" size={20} color="#10B981" />
                      <Text style={{ color: '#FFF', fontSize: 16, fontWeight: '700' }}>Customer Live View Preview</Text>
                    </View>
                    <TouchableOpacity onPress={() => setShowProductPreviewModal(false)}>
                      <Ionicons name="close-circle" size={26} color="#9CA3AF" />
                    </TouchableOpacity>
                  </View>

                  <ScrollView showsVerticalScrollIndicator={false}>
                    {/* Simulated Product Card */}
                    <View style={{ backgroundColor: '#1F2937', borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: '#374151' }}>
                      {/* Product Image & Overlay Badges */}
                      <View style={{ height: 260, backgroundColor: '#0F172A', position: 'relative', justifyContent: 'center', alignItems: 'center' }}>
                        {imageFrontUrl || newProductImages[0] ? (
                          <Image source={{ uri: imageFrontUrl || newProductImages[0] }} style={{ width: '100%', height: '100%' }} resizeMode="contain" />
                        ) : (
                          <View style={{ alignItems: 'center' }}>
                            <Ionicons name="image-outline" size={48} color="#9CA3AF" />
                            <Text style={{ color: '#9CA3AF', fontSize: 12, marginTop: 4 }}>No Image Attached</Text>
                          </View>
                        )}

                        {/* Visual Highlighting Badges on Photo */}
                        <View style={{ position: 'absolute', top: 8, left: 8, flexDirection: 'column', gap: 4 }}>
                          {activeCategoryConfig.isFoodProduct && (
                            <View style={{ backgroundColor: isVegProduct ? '#059669' : '#DC2626', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                              <View style={{ width: 10, height: 10, borderRadius: isVegProduct ? 5 : 0, backgroundColor: '#FFF', justifyContent: 'center', alignItems: 'center' }}>
                                <View style={{ width: 4, height: 4, borderRadius: isVegProduct ? 2 : 0, backgroundColor: isVegProduct ? '#059669' : '#DC2626' }} />
                              </View>
                              <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '800' }}>{isVegProduct ? '🟢 100% Veg Food' : '🔴 Non-Veg Food'}</Text>
                            </View>
                          )}
                          {activeCategoryConfig.isSeed && (
                            <View style={{ backgroundColor: '#059669', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 }}>
                              <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '800' }}>🌱 {germinationRate} Germination | {seedVarietyType}</Text>
                            </View>
                          )}
                          {activeCategoryConfig.isLivePlantOrNursery && (
                            <View style={{ backgroundColor: '#0D9488', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 }}>
                              <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '800' }}>🌸 {plantAgeHeight} | {plantPropagationType}</Text>
                            </View>
                          )}
                          {activeCategoryConfig.isFertilizer && (
                            <View style={{ backgroundColor: '#2563EB', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 }}>
                              <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '800' }}>🧪 {npkRatio || newTechnicalFormula || 'Plant Nutrition'}</Text>
                            </View>
                          )}
                          {activeCategoryConfig.isPesticideOrProtection && (
                            <View style={{ backgroundColor: toxicityBand.includes('Green') ? '#059669' : toxicityBand.includes('Blue') ? '#2563EB' : toxicityBand.includes('Yellow') ? '#D97706' : '#DC2626', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 }}>
                              <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '800' }}>⚠️ {toxicityBand.split(' ')[0]} CIBRC Rated</Text>
                            </View>
                          )}
                          {activeCategoryConfig.isFoodProduct && organicCertStatus ? (
                            <View style={{ backgroundColor: '#1D4ED8', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 }}>
                              <Text style={{ color: '#FFF', fontSize: 10.5, fontWeight: '800' }}>🇮🇳 {organicCertStatus}</Text>
                            </View>
                          ) : null}
                          {newBrand === 'FarmsKing Certified' && (
                            <View style={{ backgroundColor: '#047857', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 }}>
                              <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '800' }}>👑 FarmsKing Direct</Text>
                            </View>
                          )}
                        </View>

                        <View style={{ position: 'absolute', bottom: 8, right: 8, backgroundColor: 'rgba(0,0,0,0.7)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4 }}>
                          <Text style={{ color: '#F59E0B', fontSize: 11, fontWeight: '700' }}>⭐ 4.0 Top Rated</Text>
                        </View>
                      </View>

                      {/* Details Content */}
                      <View style={{ padding: 14 }}>
                        <Text style={{ color: '#9CA3AF', fontSize: 12, textTransform: 'uppercase', fontWeight: '700' }}>{newBrand || storeData?.storeName}</Text>
                        <Text style={{ color: '#FFF', fontSize: 18, fontWeight: '800', marginVertical: 4 }}>{productName || 'Untitled Product'}</Text>

                        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginVertical: 6 }}>
                          <Text style={{ color: '#10B981', fontSize: 20, fontWeight: '900' }}>₹{productPrice || '0'}</Text>
                          {newMrpPrice ? <Text style={{ color: '#9CA3AF', fontSize: 14, textDecorationLine: 'line-through' }}>₹{newMrpPrice}</Text> : null}
                          <Text style={{ color: '#34D399', fontSize: 12, fontWeight: '700' }}>Per {newUnit || 'unit'}</Text>
                        </View>

                        {/* FSSAI & Packaged Food Preview Card */}
                        {(productCategorySlug === 'food-products' || isFarmerMadeProduct || productCategory.includes('Food')) && (
                          <View style={{ backgroundColor: '#064E3B', borderRadius: 10, padding: 10, marginVertical: 6, borderWidth: 1, borderColor: '#10B981' }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                              <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '800' }}>🥗 FSSAI License: {storeData?.fssaiNo || fssaiNo || 'Exempt Direct Farmer'}</Text>
                              <Text style={{ color: '#34D399', fontSize: 10, fontWeight: '800' }}>{organicCertStatus}</Text>
                            </View>
                            {ingredientsList ? (
                              <Text style={{ color: '#D1D5DB', fontSize: 11, marginTop: 2 }}>
                                🥣 <Text style={{ fontWeight: '700' }}>Ingredients:</Text> {ingredientsList}
                              </Text>
                            ) : null}
                            {allergenInfo ? (
                              <Text style={{ color: '#FCA5A5', fontSize: 10.5, marginTop: 2 }}>
                                ⚠️ <Text style={{ fontWeight: '700' }}>Allergens:</Text> {allergenInfo}
                              </Text>
                            ) : null}
                            
                            {/* Nutritional Matrix Table */}
                            <View style={{ backgroundColor: '#111827', borderRadius: 6, padding: 6, marginTop: 6, flexDirection: 'row', justifyContent: 'space-around' }}>
                              <View style={{ alignItems: 'center' }}>
                                <Text style={{ color: '#9CA3AF', fontSize: 9 }}>Energy</Text>
                                <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '700' }}>{energyKcal}</Text>
                              </View>
                              <View style={{ alignItems: 'center' }}>
                                <Text style={{ color: '#9CA3AF', fontSize: 9 }}>Protein</Text>
                                <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '700' }}>{proteinG}</Text>
                              </View>
                              <View style={{ alignItems: 'center' }}>
                                <Text style={{ color: '#9CA3AF', fontSize: 9 }}>Carbs</Text>
                                <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '700' }}>{carbsG}</Text>
                              </View>
                              <View style={{ alignItems: 'center' }}>
                                <Text style={{ color: '#9CA3AF', fontSize: 9 }}>Fat</Text>
                                <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '700' }}>{fatG}</Text>
                              </View>
                            </View>
                          </View>
                        )}

                        {/* Logistics Metric */}
                        <View style={{ backgroundColor: '#111827', borderRadius: 8, padding: 8, marginVertical: 6 }}>
                          <Text style={{ color: '#D1D5DB', fontSize: 11 }}>📦 Billable Express Weight: <Text style={{ color: '#F59E0B', fontWeight: '700' }}>{billableWeightKg.toFixed(2)} kg</Text></Text>
                          <Text style={{ color: '#D1D5DB', fontSize: 11, marginTop: 2 }}>
                            🚚 Delivery Rule: {isCodAllowedAuto ? '✅ COD Available' : '⚠️ Online Payment Only (Heavy SKU / Khad)'}
                          </Text>
                        </View>

                        {/* Technical info or dynamic category specs */}
                        {activeCategoryConfig.isSeed && (
                          <View style={{ backgroundColor: '#064E3B', borderRadius: 8, padding: 8, marginVertical: 6, borderWidth: 1, borderColor: '#059669' }}>
                            <Text style={{ color: '#34D399', fontSize: 11, fontWeight: '700' }}>🌱 Seed Quality Specs</Text>
                            <Text style={{ color: '#D1D5DB', fontSize: 10.5, marginTop: 2 }}>
                              Germination: {germinationRate} | Purity: {seedPurity} | Season: {sowingSeason} | Variety: {seedVarietyType}
                            </Text>
                          </View>
                        )}
                        {activeCategoryConfig.isLivePlantOrNursery && (
                          <View style={{ backgroundColor: '#134E4A', borderRadius: 8, padding: 8, marginVertical: 6, borderWidth: 1, borderColor: '#0D9488' }}>
                            <Text style={{ color: '#2DD4BF', fontSize: 11, fontWeight: '700' }}>🌸 Nursery Live Plant Profile</Text>
                            <Text style={{ color: '#D1D5DB', fontSize: 10.5, marginTop: 2 }}>
                              Height/Age: {plantAgeHeight} | Method: {plantPropagationType} | Root: {containerType}
                            </Text>
                          </View>
                        )}
                        {activeCategoryConfig.isFertilizer && (
                          <View style={{ backgroundColor: '#1E3A8A', borderRadius: 8, padding: 8, marginVertical: 6, borderWidth: 1, borderColor: '#2563EB' }}>
                            <Text style={{ color: '#60A5FA', fontSize: 11, fontWeight: '700' }}>🧪 Plant Nutrition Profile</Text>
                            <Text style={{ color: '#D1D5DB', fontSize: 10.5, marginTop: 2 }}>
                              Formula/NPK: {npkRatio || newTechnicalFormula || 'Standard'} | Form: {physicalForm} | App: {applicationMethod}
                            </Text>
                          </View>
                        )}
                        {activeCategoryConfig.isPesticideOrProtection && (
                          <View style={{ backgroundColor: '#78350F', borderRadius: 8, padding: 8, marginVertical: 6, borderWidth: 1, borderColor: '#D97706' }}>
                            <Text style={{ color: '#FCD34D', fontSize: 11, fontWeight: '700' }}>⚠️ CIBRC Regulated Protection</Text>
                            <Text style={{ color: '#D1D5DB', fontSize: 10.5, marginTop: 2 }}>
                              Active: {newTechnicalFormula || 'Standard'} | Toxicity: {toxicityBand} | PHI: {waitingPeriodPhi}
                            </Text>
                          </View>
                        )}
                        {technicalName && !activeCategoryConfig.isSeed && !activeCategoryConfig.isLivePlantOrNursery ? (
                          <Text style={{ color: '#A7F3D0', fontSize: 12, marginVertical: 4 }}>🧪 Technical: {technicalName}</Text>
                        ) : null}

                        {/* Seller Trust Tag */}
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
                          <Ionicons name="shield-checkmark" size={16} color="#10B981" />
                          <Text style={{ color: '#10B981', fontSize: 12, fontWeight: '700' }}>🛡️ Trusted Seller: {storeData?.storeName || 'Verified Vendor'}</Text>
                        </View>

                        {/* Legal Intermediary Disclaimer Banner */}
                        <View style={{ backgroundColor: '#374151', borderRadius: 8, padding: 10, marginTop: 12, borderWidth: 1, borderColor: '#4B5563' }}>
                          <Text style={{ color: '#F3F4F6', fontSize: 11, fontWeight: '700', marginBottom: 2 }}>⚖️ Platform Legal Intermediary Disclaimer</Text>
                          <Text style={{ color: '#9CA3AF', fontSize: 10, lineHeight: 14 }}>
                            FarmsKing is an e-commerce marketplace platform connecting independent verified sellers with buyers. Efficacy, germination rates, and crop yield outcomes are the sole responsibility of the brand/seller under Section 79 of IT Act 2000.
                          </Text>
                        </View>
                      </View>
                    </View>
                  </ScrollView>

                  <TouchableOpacity
                    style={{ backgroundColor: '#10B981', paddingVertical: 12, borderRadius: 8, alignItems: 'center', marginTop: 14 }}
                    onPress={() => setShowProductPreviewModal(false)}
                  >
                    <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 14 }}>Looks Satisfactory! Return to Editing</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </Modal>

            {/* SELLER WORKSPACE: INCOMING ORDERS & LIVE PRODUCT CATALOG */}
            <View style={{ backgroundColor: '#111827', borderRadius: 16, padding: 14, marginTop: 8, marginBottom: 24, borderWidth: 1, borderColor: 'rgba(16,185,129,0.3)' }}>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
                <TouchableOpacity
                  style={{
                    flex: 1,
                    paddingVertical: 9,
                    borderRadius: 10,
                    backgroundColor: sellerWorkspaceTab === 'ORDERS' ? '#10B981' : '#1F2937',
                    alignItems: 'center',
                  }}
                  onPress={() => setSellerWorkspaceTab('ORDERS')}
                >
                  <Text style={{ color: sellerWorkspaceTab === 'ORDERS' ? '#04160c' : '#9CA3AF', fontSize: 12.5, fontWeight: '800' }}>
                    Incoming Orders ({sellerOrders.length})
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={{
                    flex: 1,
                    paddingVertical: 9,
                    borderRadius: 10,
                    backgroundColor: sellerWorkspaceTab === 'PRODUCTS' ? '#10B981' : '#1F2937',
                    alignItems: 'center',
                  }}
                  onPress={() => setSellerWorkspaceTab('PRODUCTS')}
                >
                  <Text style={{ color: sellerWorkspaceTab === 'PRODUCTS' ? '#04160c' : '#9CA3AF', fontSize: 12.5, fontWeight: '800' }}>
                    My Catalog ({storeData?.products?.length ?? 0})
                  </Text>
                </TouchableOpacity>
              </View>

              {sellerWorkspaceTab === 'ORDERS' ? (
                sellerOrders.length === 0 ? (
                  <View style={{ alignItems: 'center', paddingVertical: 20 }}>
                    <Ionicons name="receipt-outline" size={30} color="#6B7280" />
                    <Text style={{ color: '#9CA3AF', fontSize: 13, fontWeight: '700', marginTop: 6 }}>No store orders yet</Text>
                    <Text style={{ color: '#6B7280', fontSize: 11, marginTop: 2, textAlign: 'center' }}>
                      Customer orders for your store items will appear here with net payout details.
                    </Text>
                  </View>
                ) : (
                  <View style={{ gap: 10 }}>
                    {sellerOrders.map((sub: any) => {
                      const ord = sub.order || {};
                      const itemsList = Array.isArray(ord.items) ? ord.items : [];
                      return (
                        <View key={sub.id} style={{ backgroundColor: '#1F2937', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#374151', borderLeftWidth: 4, borderLeftColor: sub.orderStatus === 'DELIVERED' ? '#10B981' : sub.orderStatus === 'CANCELLED' ? '#EF4444' : '#3B82F6' }}>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                            <Text style={{ color: '#F9FAFB', fontSize: 13.5, fontWeight: '800' }}>{ord.orderNumber || 'Order'}</Text>
                            <View style={{ backgroundColor: 'rgba(16,185,129,0.16)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 }}>
                              <Text style={{ color: '#34D399', fontSize: 10.5, fontWeight: '800' }}>{sub.orderStatus}</Text>
                            </View>
                          </View>
                          <Text style={{ color: '#9CA3AF', fontSize: 11.5 }}>
                            Buyer: {ord.customer?.name || 'Customer'} ({ord.customer?.district || ''}{ord.customer?.state ? `, ${ord.customer.state}` : ''}) · {ord.paymentMode} ({ord.paymentStatus})
                          </Text>
                          {itemsList.map((it: any) => (
                            <Text key={it.id} style={{ color: '#E5E7EB', fontSize: 11.5, marginTop: 3 }}>
                              • {it.productName} x {it.quantity} — ₹{Number(it.subtotal || Number(it.price) * it.quantity).toFixed(2)}
                            </Text>
                          ))}
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#374151' }}>
                            <Text style={{ color: '#9CA3AF', fontSize: 11 }}>
                              Subtotal: ₹{Number(sub.subtotal).toFixed(2)} · Comm: -₹{Number(sub.commissionAmount).toFixed(2)}
                            </Text>
                            <Text style={{ color: '#10B981', fontSize: 12, fontWeight: '800' }}>
                              Net: ₹{Number(sub.vendorNetPayout).toFixed(2)}
                            </Text>
                          </View>
                          {ord.trackingId ? (
                            <Text style={{ color: '#60A5FA', fontSize: 11, marginTop: 4 }}>
                              Courier: {ord.courierName || 'Shiprocket'} · Tracking: {ord.trackingId}
                            </Text>
                          ) : null}
                          {(sub.orderStatus === 'PLACED' || sub.orderStatus === 'ACCEPTED') && (
                            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                              {sub.orderStatus === 'PLACED' && (
                                <TouchableOpacity
                                  style={{ flex: 1, backgroundColor: '#059669', paddingVertical: 8, borderRadius: 8, alignItems: 'center' }}
                                  disabled={updatingSubOrderId === sub.id}
                                  onPress={() => handleUpdateSubOrderStatus(sub.id, 'ACCEPTED')}
                                >
                                  <Text style={{ color: '#FFF', fontSize: 11.5, fontWeight: '800' }}>
                                    {updatingSubOrderId === sub.id ? 'Updating...' : 'Accept Order'}
                                  </Text>
                                </TouchableOpacity>
                              )}
                              <TouchableOpacity
                                style={{ flex: 1, backgroundColor: '#1D4ED8', paddingVertical: 8, borderRadius: 8, alignItems: 'center' }}
                                disabled={updatingSubOrderId === sub.id}
                                onPress={() => handleUpdateSubOrderStatus(sub.id, 'PACKED')}
                              >
                                <Text style={{ color: '#FFF', fontSize: 11.5, fontWeight: '800' }}>
                                  {updatingSubOrderId === sub.id ? 'Updating...' : 'Mark Packed'}
                                </Text>
                              </TouchableOpacity>
                            </View>
                          )}
                        </View>
                      );
                    })}
                  </View>
                )
              ) : (storeData?.products || []).length === 0 ? (
                <View style={{ alignItems: 'center', paddingVertical: 20 }}>
                  <Ionicons name="cube-outline" size={30} color="#6B7280" />
                  <Text style={{ color: '#9CA3AF', fontSize: 13, fontWeight: '700', marginTop: 6 }}>No products listed yet</Text>
                  <Text style={{ color: '#6B7280', fontSize: 11, marginTop: 2 }}>
                    Select Farm or Food Product above to publish your first product.
                  </Text>
                </View>
              ) : (
                <View style={{ gap: 10 }}>
                  {(storeData.products || []).map((prod: any) => (
                    <View key={prod.id} style={{ backgroundColor: '#1F2937', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#374151', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: '#F9FAFB', fontSize: 13.5, fontWeight: '800' }} numberOfLines={1}>{prod.name}</Text>
                        <Text style={{ color: '#9CA3AF', fontSize: 11, marginTop: 2 }}>
                          ₹{Number(prod.price || 0).toFixed(2)} / {prod.unit || 'unit'} · Stock: {prod.stockQty ?? 0} · {prod.moderationStatus || 'ACTIVE'}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={{
                          backgroundColor: prod.isActive ? '#065F46' : '#7F1D1D',
                          paddingHorizontal: 10,
                          paddingVertical: 6,
                          borderRadius: 8,
                          borderWidth: 1,
                          borderColor: prod.isActive ? '#10B981' : '#EF4444',
                        }}
                        disabled={togglingProductId === prod.id}
                        onPress={() => handleToggleProductActive(prod)}
                      >
                        <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '800' }}>
                          {togglingProductId === prod.id ? '...' : prod.isActive ? 'Active (Pause)' : 'Paused (Enable)'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}
            </View>

          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B0F17' },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0B0F17' },
  loadingText: { color: '#9CA3AF', marginTop: 12, fontSize: 15 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#064E3B',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  backBtn: { padding: 4 },
  refreshBtn: { backgroundColor: '#065F46', padding: 8, borderRadius: 8 },
  headerTitle: { color: '#FFF', fontSize: 17, fontWeight: '700' },
  headerSub: { color: '#A7F3D0', fontSize: 11, marginTop: 1 },
  scrollContent: { padding: 16 },

  card: {
    backgroundColor: '#1F2937',
    borderRadius: 16,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#374151',
  },
  progressContainer: { marginBottom: 16 },
  wizardStepText: { color: '#10B981', fontSize: 11, fontWeight: '800', letterSpacing: 1, marginBottom: 4 },
  progressBarBg: { height: 6, backgroundColor: '#374151', borderRadius: 3, overflow: 'hidden' },
  progressBarFill: { height: '100%', backgroundColor: '#10B981' },

  stepHeaderRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  stepTitle: { color: '#F9FAFB', fontSize: 17, fontWeight: '700', marginLeft: 10 },
  cardSubtitle: { color: '#9CA3AF', fontSize: 12, marginBottom: 14, lineHeight: 18 },

  inputLabel: { color: '#D1D5DB', fontSize: 12.5, fontWeight: '600', marginBottom: 4, marginTop: 10 },
  input: {
    backgroundColor: '#111827',
    color: '#FFF',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    borderWidth: 1,
    borderColor: '#374151',
  },
  inputError: { borderColor: '#EF4444' },
  errText: { color: '#EF4444', fontSize: 11, marginTop: 2 },

  entityRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 6 },
  entityChip: { backgroundColor: '#111827', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: '#374151' },
  activeEntityChip: { backgroundColor: '#065F46', borderColor: '#10B981' },
  entityText: { color: '#9CA3AF', fontSize: 12, fontWeight: '600' },
  activeEntityText: { color: '#FFF', fontWeight: '700' },

  inputWithLoader: { flexDirection: 'row', alignItems: 'center' },
  verifiedBadgeRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  verifiedText: { color: '#10B981', fontSize: 12, marginLeft: 4, fontWeight: '600' },

  bankBranchCard: { backgroundColor: '#064E3B', borderRadius: 8, padding: 10, marginVertical: 8 },
  bankBranchName: { color: '#FFF', fontSize: 14, fontWeight: '700', marginLeft: 6 },
  bankBranchSub: { color: '#D1D5DB', fontSize: 11, marginTop: 2 },

  uploadBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#111827', borderWidth: 1, borderColor: '#374151', borderRadius: 8, padding: 12, marginVertical: 4 },
  uploadText: { color: '#9CA3AF', fontSize: 13, marginLeft: 10 },

  agreementRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 14 },
  agreementText: { color: '#D1D5DB', fontSize: 12, marginLeft: 8, flex: 1, lineHeight: 18 },

  wizardBtnRow: { flexDirection: 'row', marginTop: 16 },
  prevBtn: { backgroundColor: '#374151', paddingHorizontal: 16, paddingVertical: 12, borderRadius: 10, justifyContent: 'center' },
  prevBtnText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  nextBtn: { backgroundColor: '#10B981', paddingVertical: 12, paddingHorizontal: 16, borderRadius: 10, alignItems: 'center' },
  nextBtnText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  primarySubmitBtn: { backgroundColor: '#059669', paddingVertical: 14, borderRadius: 10, alignItems: 'center' },
  primarySubmitBtnText: { color: '#FFF', fontSize: 14, fontWeight: '800' },

  storeCard: { backgroundColor: '#111827', borderRadius: 16, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: '#059669' },
  storeRow: { flexDirection: 'row', alignItems: 'center' },
  storeAvatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#059669', justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  avatarText: { color: '#FFF', fontSize: 22, fontWeight: '800' },
  storeNameText: { color: '#FFF', fontSize: 18, fontWeight: '700' },
  slugText: { color: '#10B981', fontSize: 13, marginTop: 2 },
  kycBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
  kycText: { color: '#FFF', fontSize: 11, fontWeight: '700', marginLeft: 4 },

  kpiGrid: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  kpiCard: { flex: 1, backgroundColor: '#1F2937', borderRadius: 12, padding: 14, alignItems: 'center', marginHorizontal: 4, borderWidth: 1 },
  kpiValue: { color: '#FFF', fontSize: 20, fontWeight: '800', marginVertical: 4 },
  kpiLabel: { color: '#9CA3AF', fontSize: 12 },

  addProductBtn: { flexDirection: 'row', backgroundColor: '#047857', borderRadius: 12, paddingVertical: 14, justifyContent: 'center', alignItems: 'center', marginVertical: 12 },
  addProductBtnText: { color: '#FFF', fontSize: 15, fontWeight: '700', marginLeft: 8 },

  primaryBtn: { backgroundColor: '#10B981', borderRadius: 10, paddingVertical: 14, alignItems: 'center', marginTop: 12 },
  primaryBtnText: { color: '#FFF', fontSize: 15, fontWeight: '700' },

  infoBox: { flexDirection: 'row', backgroundColor: '#064E3B', borderRadius: 12, padding: 12, alignItems: 'center', marginTop: 8 },
  infoTitle: { color: '#A7F3D0', fontSize: 13, fontWeight: '700' },
  infoDesc: { color: '#D1D5DB', fontSize: 12, marginTop: 2 },

  rejectionCard: {
    backgroundColor: '#450A0A',
    borderColor: '#DC2626',
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
  },
  rejectionTitle: { color: '#F87171', fontSize: 16, fontWeight: '800', marginLeft: 8 },
  rejectionReasonText: { color: '#FEE2E2', fontSize: 13, marginTop: 6, lineHeight: 18 },
  resubmitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#DC2626',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginTop: 12,
  },
  resubmitBtnText: { color: '#FFF', fontSize: 13, fontWeight: '800' },
});
