import React, { useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import * as Haptics from '@/src/utils/haptics';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { PLANT_ENCYCLOPEDIA, PlantGuideItem } from '@/src/data/plantEncyclopedia';

type FilterTab = 'ALL' | 'HOME' | 'PET_SAFE' | 'NASA' | 'OXYGEN' | 'FRUIT' | 'MEDICINAL' | 'FLOWERING';

const FILTER_TABS: { key: FilterTab; label: string }[] = [
  { key: 'ALL', label: 'All Plants' },
  { key: 'HOME', label: 'Home Plants' },
  { key: 'PET_SAFE', label: 'Child & Pet Safe' },
  { key: 'NASA', label: 'NASA Approved' },
  { key: 'OXYGEN', label: 'Oxygen Boost' },
  { key: 'FRUIT', label: 'Fruit Benefits' },
  { key: 'MEDICINAL', label: 'Medicinal' },
  { key: 'FLOWERING', label: 'Flowering' },
];

export default function PlantGuideScreen() {
  const router = useRouter();
  const { colors, isDark } = useExecutiveTheme();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768;

  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<FilterTab>('ALL');
  const [selectedPlant, setSelectedPlant] = useState<PlantGuideItem | null>(null);
  const [showBioGuideModal, setShowBioGuideModal] = useState(false);

  const tap = () => {
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const cardSurface = {
    backgroundColor: isDark ? '#111827' : '#ffffff',
    borderColor: isDark ? 'rgba(255,255,255,0.09)' : '#e2e8f0',
  };
  const titleColor = isDark ? '#f8fafc' : '#0f172a';
  const mutedColor = isDark ? '#94a3b8' : '#64748b';
  const subtleBg = isDark ? 'rgba(255,255,255,0.06)' : '#f8fafc';

  const filteredPlants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return PLANT_ENCYCLOPEDIA.filter((item) => {
      if (activeTab === 'HOME' && !item.homePlant) return false;
      if (activeTab === 'PET_SAFE' && !item.childPetSafe) return false;
      if (activeTab === 'NASA' && !item.nasaApproved) return false;
      if (activeTab === 'OXYGEN' && !item.oxygenBadge) return false;
      if (activeTab === 'FRUIT' && item.category !== 'FRUIT') return false;
      if (activeTab === 'MEDICINAL' && item.category !== 'MEDICINAL') return false;
      if (activeTab === 'FLOWERING' && item.category !== 'FLOWERING') return false;

      if (!q) return true;
      const haystack = [
        item.name,
        item.botanicalName,
        item.shortTag,
        item.summary,
        item.specialHighlight,
        ...item.benefits,
        item.nasaApproved ? 'nasa approved air purifier' : '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [searchQuery, activeTab]);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]} edges={['top', 'bottom']}>
      {/* Header */}
      <LinearGradient colors={['#052e16', '#14532d', '#166534']} style={styles.header}>
        <View style={[styles.headerInner, isDesktop && styles.desktopInner]}>
          <TouchableOpacity
            onPress={() => {
              tap();
              router.back();
            }}
            style={styles.backBtn}
            activeOpacity={0.8}
          >
            <Ionicons name="arrow-back" size={22} color="#ffffff" />
          </TouchableOpacity>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              Plant Encyclopedia & Benefits
            </Text>
            <Text style={styles.headerSub} numberOfLines={1}>
              NASA Air Purifiers • Oxygen Boosters • Fruit Nutrition
            </Text>
          </View>
        </View>
      </LinearGradient>

      {/* Search + Filters */}
      <View style={[styles.controlsWrap, isDesktop && styles.desktopInner]}>
        <View style={[styles.searchBox, { backgroundColor: cardSurface.backgroundColor, borderColor: cardSurface.borderColor }]}>
          <Ionicons name="search" size={18} color={mutedColor} />
          <TextInput
            style={[styles.searchInput, { color: titleColor }]}
            placeholder="Search plant, NASA, oxygen, vitamin C, immunity..."
            placeholderTextColor={mutedColor}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 ? (
            <TouchableOpacity onPress={() => setSearchQuery('')} style={styles.clearBtn}>
              <Ionicons name="close-circle" size={18} color={mutedColor} />
            </TouchableOpacity>
          ) : null}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {FILTER_TABS.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                activeOpacity={0.85}
                onPress={() => {
                  tap();
                  setActiveTab(tab.key);
                }}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active ? '#16a34a' : cardSurface.backgroundColor,
                    borderColor: active ? '#16a34a' : cardSurface.borderColor,
                  },
                ]}
              >
                <Text style={[styles.filterText, { color: active ? '#ffffff' : titleColor }]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Compact Bio-Fertilizer & Child/Pet Safety Guide Banner */}
        <TouchableOpacity
          activeOpacity={0.86}
          onPress={() => {
            tap();
            setShowBioGuideModal(true);
          }}
          style={[
            {
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              padding: 11,
              borderRadius: RADIUS.lg,
              borderWidth: 1,
              backgroundColor: isDark ? 'rgba(22,163,74,0.14)' : '#f0fdf4',
              borderColor: isDark ? 'rgba(34,197,94,0.32)' : '#bbf7d0',
            },
          ]}
        >
          <Ionicons name="shield-checkmark" size={20} color="#16a34a" />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontSize: 12.5, fontFamily: FONT.extraBold, color: titleColor }} numberOfLines={1}>
              Why Use Bio-Fertilizers? (Kid &amp; Pet Safety)
            </Text>
            <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: mutedColor }} numberOfLines={1}>
              Tap to learn why organic care keeps children, pets &amp; home air safe
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color="#16a34a" />
        </TouchableOpacity>
      </View>

      {/* Compact Plant List (Tap for Full Details) */}
      <ScrollView
        contentContainerStyle={[styles.scrollBody, isDesktop && styles.desktopInner]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.countLabel, { color: mutedColor }]}>
          Showing {filteredPlants.length} {filteredPlants.length === 1 ? 'plant' : 'plants'} • Tap any card for full benefits
        </Text>

        {filteredPlants.length === 0 ? (
          <View style={[styles.emptyCard, cardSurface]}>
            <Ionicons name="leaf-outline" size={34} color={mutedColor} />
            <Text style={[styles.emptyTitle, { color: titleColor }]}>No Matching Plants Found</Text>
            <Text style={[styles.emptySub, { color: mutedColor }]}>
              Try searching another keyword like "NASA", "oxygen", "mango", or "tulsi".
            </Text>
          </View>
        ) : (
          <View style={styles.listGrid}>
            {filteredPlants.map((item) => (
              <TouchableOpacity
                key={item.id}
                activeOpacity={0.86}
                onPress={() => {
                  tap();
                  setSelectedPlant(item);
                }}
                style={[styles.plantCard, cardSurface, premiumShadow('#0f172a', 'xs')]}
              >
                <View style={[styles.iconBox, { backgroundColor: `${item.accentColor}1A` }]}>
                  <Ionicons name={item.icon as any} size={22} color={item.accentColor} />
                </View>

                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <Text style={[styles.cardTitle, { color: titleColor }]} numberOfLines={1}>
                      {item.name}
                    </Text>
                    {item.nasaApproved ? (
                      <View style={styles.nasaBadge}>
                        <Ionicons name="shield-checkmark" size={10} color="#0369a1" />
                        <Text style={styles.nasaBadgeText}>NASA Approved</Text>
                      </View>
                    ) : null}
                    {item.oxygenBadge ? (
                      <View style={styles.oxyBadge}>
                        <Text style={styles.oxyBadgeText}>{item.oxygenBadge}</Text>
                      </View>
                    ) : null}
                    {item.childPetSafe ? (
                      <View style={styles.petSafeBadge}>
                        <Text style={styles.petSafeBadgeText}>Kid &amp; Pet Safe</Text>
                      </View>
                    ) : null}
                  </View>

                  <Text style={[styles.cardSummary, { color: mutedColor }]} numberOfLines={2}>
                    {item.summary}
                  </Text>
                </View>

                <Ionicons name="chevron-forward" size={18} color={mutedColor} />
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Details on Ask Modal */}
      <Modal
        visible={Boolean(selectedPlant)}
        animationType="slide"
        transparent
        onRequestClose={() => setSelectedPlant(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, cardSurface]}>
            {selectedPlant ? (
              <>
                <View style={styles.modalHeader}>
                  <View style={[styles.iconBox, { backgroundColor: `${selectedPlant.accentColor}1A` }]}>
                    <Ionicons name={selectedPlant.icon as any} size={24} color={selectedPlant.accentColor} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.modalTitle, { color: titleColor }]} numberOfLines={1}>
                      {selectedPlant.name}
                    </Text>
                    <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: mutedColor }} numberOfLines={1}>
                      {selectedPlant.botanicalName} • {selectedPlant.shortTag}
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => setSelectedPlant(null)} style={styles.closeBtn}>
                    <Ionicons name="close-circle" size={26} color={mutedColor} />
                  </TouchableOpacity>
                </View>

                <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingBottom: 14 }}>
                  <View
                    style={{
                      backgroundColor: isDark ? 'rgba(22,163,74,0.16)' : '#f0fdf4',
                      borderWidth: 1,
                      borderColor: isDark ? 'rgba(34,197,94,0.35)' : '#bbf7d0',
                      borderRadius: 12,
                      padding: 12,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <Ionicons name="sparkles" size={18} color="#16a34a" />
                    <Text style={{ fontSize: 12.5, fontFamily: FONT.extraBold, color: isDark ? '#86efac' : '#15803d', flex: 1 }}>
                      {selectedPlant.specialHighlight}
                    </Text>
                  </View>

                  <View style={{ gap: 6 }}>
                    <Text style={[styles.sectionHeading, { color: titleColor }]}>Key Benefits & Qualities</Text>
                    {selectedPlant.benefits.map((b, i) => (
                      <View key={i} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                        <Ionicons name="checkmark-circle" size={16} color="#16a34a" style={{ marginTop: 2 }} />
                        <Text style={{ fontSize: 13, fontFamily: FONT.medium, color: titleColor, flex: 1, lineHeight: 19 }}>
                          {b}
                        </Text>
                      </View>
                    ))}
                  </View>

                  <View style={[styles.careBox, { backgroundColor: subtleBg, borderColor: cardSurface.borderColor }]}>
                    <Text style={[styles.sectionHeading, { color: titleColor }]}>Quick Care Guide</Text>
                    <Text style={[styles.careRow, { color: mutedColor }]}>
                      <Text style={{ fontFamily: FONT.bold, color: titleColor }}>Sunlight: </Text>
                      {selectedPlant.sunlight}
                    </Text>
                    <Text style={[styles.careRow, { color: mutedColor }]}>
                      <Text style={{ fontFamily: FONT.bold, color: titleColor }}>Watering: </Text>
                      {selectedPlant.watering}
                    </Text>
                    <Text style={[styles.careRow, { color: mutedColor }]}>
                      <Text style={{ fontFamily: FONT.bold, color: titleColor }}>Care Tip: </Text>
                      {selectedPlant.careTip}
                    </Text>
                    <Text style={[styles.careRow, { color: selectedPlant.childPetSafe ? '#15803d' : '#b45309' }]}>
                      <Text style={{ fontFamily: FONT.bold }}>Home Safety: </Text>
                      {selectedPlant.childPetSafe
                        ? 'Safe around children and pets when grown with organic bio-fertilizers.'
                        : 'Place on a higher shelf—mildly irritating if chewed by small children or pets.'}
                    </Text>
                  </View>
                </ScrollView>
              </>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Bio-Fertilizer & Home Safety Modal */}
      <Modal
        visible={showBioGuideModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowBioGuideModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, cardSurface]}>
            <View style={styles.modalHeader}>
              <View style={[styles.iconBox, { backgroundColor: 'rgba(22,163,74,0.14)' }]}>
                <Ionicons name="leaf" size={22} color="#16a34a" />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.modalTitle, { color: titleColor }]} numberOfLines={1}>
                  Why Bio-Fertilizers &amp; Home Safety
                </Text>
                <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: mutedColor }}>
                  Protecting children, pets, and indoor air quality
                </Text>
              </View>
              <TouchableOpacity onPress={() => setShowBioGuideModal(false)} style={styles.closeBtn}>
                <Ionicons name="close-circle" size={26} color={mutedColor} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 14 }}>
              <View style={[styles.careBox, { backgroundColor: subtleBg, borderColor: cardSurface.borderColor }]}>
                <Text style={[styles.sectionHeading, { color: titleColor }]}>1. Why Choose Bio / Organic Fertilizers?</Text>
                <Text style={[styles.careRow, { color: mutedColor }]}>
                  • <Text style={{ fontFamily: FONT.bold, color: titleColor }}>Zero Toxic Residue: </Text>
                  Vermicompost, neem cake, and seaweed extract leave no harsh chemical residue on homegrown fruits, herbs, or leaves.
                </Text>
                <Text style={[styles.careRow, { color: mutedColor }]}>
                  • <Text style={{ fontFamily: FONT.bold, color: titleColor }}>Safe Soil for Kids &amp; Pets: </Text>
                  Children and pets often touch pot soil; chemical granules or synthetic sprays can cause skin or stomach irritation.
                </Text>
                <Text style={[styles.careRow, { color: mutedColor }]}>
                  • <Text style={{ fontFamily: FONT.bold, color: titleColor }}>Clean Indoor Air: </Text>
                  Organic bio-manures feed living soil microbes without releasing synthetic chemical fumes inside bedrooms or living rooms.
                </Text>
              </View>

              <View style={[styles.careBox, { backgroundColor: subtleBg, borderColor: cardSurface.borderColor }]}>
                <Text style={[styles.sectionHeading, { color: titleColor }]}>2. Best Home &amp; Family-Safe Practices</Text>
                <Text style={[styles.careRow, { color: mutedColor }]}>
                  • Filter by <Text style={{ fontFamily: FONT.bold, color: '#15803d' }}>Child &amp; Pet Safe</Text> for plants like Areca Palm, Spider Plant, Boston Fern, Tulsi, and Guava.
                </Text>
                <Text style={[styles.careRow, { color: mutedColor }]}>
                  • Keep Peace Lily, Snake Plant, and Rubber Plant on elevated stands out of reach of toddlers and pets.
                </Text>
                <Text style={[styles.careRow, { color: mutedColor }]}>
                  • Use cold-pressed neem oil spray instead of chemical pesticides for indoor and balcony gardens.
                </Text>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  headerInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    width: '100%',
  },
  desktopInner: {
    maxWidth: 1000,
    width: '100%',
    alignSelf: 'center',
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
  headerSub: {
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: 'rgba(255,255,255,0.82)',
    marginTop: 2,
  },
  controlsWrap: {
    paddingHorizontal: 14,
    paddingTop: 12,
    gap: 10,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    minHeight: 46,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    fontFamily: FONT.medium,
    paddingVertical: 8,
  },
  clearBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterRow: {
    gap: 8,
    paddingBottom: 4,
  },
  filterPill: {
    minHeight: 38,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    justifyContent: 'center',
  },
  filterText: {
    fontSize: 12,
    fontFamily: FONT.bold,
  },
  scrollBody: {
    padding: 14,
    paddingBottom: 40,
    gap: 10,
  },
  countLabel: {
    fontSize: 11.5,
    fontFamily: FONT.semiBold,
  },
  listGrid: {
    gap: 10,
  },
  plantCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  cardTitle: {
    fontSize: 14.5,
    fontFamily: FONT.extraBold,
  },
  cardSummary: {
    fontSize: 12,
    fontFamily: FONT.medium,
    lineHeight: 17,
  },
  nasaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#e0f2fe',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  nasaBadgeText: {
    fontSize: 9.5,
    fontFamily: FONT.extraBold,
    color: '#0369a1',
  },
  oxyBadge: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  oxyBadgeText: {
    fontSize: 9.5,
    fontFamily: FONT.extraBold,
    color: '#15803d',
  },
  petSafeBadge: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  petSafeBadgeText: {
    fontSize: 9.5,
    fontFamily: FONT.extraBold,
    color: '#92400e',
  },
  emptyCard: {
    padding: 28,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: {
    fontSize: 15,
    fontFamily: FONT.extraBold,
  },
  emptySub: {
    fontSize: 12.5,
    fontFamily: FONT.medium,
    textAlign: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    maxHeight: '84%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 18,
    borderWidth: 1,
    gap: 14,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  modalTitle: {
    fontSize: 17,
    fontFamily: FONT.extraBold,
  },
  closeBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeading: {
    fontSize: 13.5,
    fontFamily: FONT.extraBold,
  },
  careBox: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
  },
  careRow: {
    fontSize: 12.5,
    fontFamily: FONT.medium,
    lineHeight: 18,
  },
});
