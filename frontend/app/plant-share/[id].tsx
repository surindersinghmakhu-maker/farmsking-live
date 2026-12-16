import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import { FONT } from '@/constants/theme';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { resolveMediaUrl } from '@/src/api/client';
import {
  getPublicPlantShare,
  recordPublicPlantShareView,
  type PublicPlantShareResponse,
} from '@/src/api/gardens.api';
import { saveIncomingReferralCode } from '@/src/utils/referralTracking';

const VIEWER_KEY_STORAGE = 'fk_plant_share_viewer_v1';
const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.farmsking.app';
const FARMSKING_K_ICON = require('@/assets/images/farmsking_logo_icon.png');

async function getOrCreateViewerKey(): Promise<string> {
  try {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
      const existing = window.localStorage.getItem(VIEWER_KEY_STORAGE);
      if (existing) return existing;
      const created = `v_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      window.localStorage.setItem(VIEWER_KEY_STORAGE, created);
      return created;
    }
    const existing = await SecureStore.getItemAsync(VIEWER_KEY_STORAGE);
    if (existing) return existing;
    const created = `v_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    await SecureStore.setItemAsync(VIEWER_KEY_STORAGE, created);
    return created;
  } catch {
    return `v_${Date.now()}`;
  }
}

export default function PublicPlantShareScreen() {
  const { id, ref, name } = useLocalSearchParams<{ id: string; ref?: string; name?: string }>();
  const router = useRouter();
  const { isDark, cardBg, cardBorder, textColor, subTextColor } = useExecutiveTheme();
  const [loading, setLoading] = useState(true);
  const [shareData, setShareData] = useState<PublicPlantShareResponse | null>(null);

  useEffect(() => {
    const plantId = typeof id === 'string' ? id : '';
    const refCode = typeof ref === 'string' ? ref.trim().toUpperCase() : undefined;
    if (!plantId) {
      setLoading(false);
      return;
    }

    if (refCode) {
      void saveIncomingReferralCode(refCode);
    }

    let mounted = true;
    (async () => {
      try {
        const [data, viewerKey] = await Promise.all([
          getPublicPlantShare(plantId, refCode),
          getOrCreateViewerKey(),
        ]);
        if (!mounted) return;
        setShareData(data);

        const viewRes = await recordPublicPlantShareView(plantId, { ref: refCode, viewerKey }).catch(() => null);
        if (mounted && viewRes) {
          setShareData((prev) =>
            prev
              ? { ...prev, viewCount: viewRes.viewCount, earnedPoints: viewRes.earnedPoints }
              : prev,
          );
        }
      } catch {
        // Fallback for offline/demo preview
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [id, ref]);

  const title = shareData?.name || (typeof name === 'string' && name) || 'Shared Plant Gallery';
  const refCode = shareData?.referralCode || (typeof ref === 'string' ? ref.trim().toUpperCase() : '');
  const photos = shareData?.photos ?? [];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: isDark ? '#090e17' : '#f8fafc' }}
      contentContainerStyle={styles.container}
    >
      <View style={[styles.headerCard, { backgroundColor: cardBg, borderColor: cardBorder }]}>
        <View style={styles.headerTop}>
          <View style={styles.badge}>
            <Ionicons name="leaf" size={14} color="#15803d" />
            <Text style={styles.badgeText}>FarmsKing Plant Gallery</Text>
          </View>
          {shareData ? (
            <View style={styles.viewsPill}>
              <Ionicons name="eye-outline" size={13} color="#0284c7" />
              <Text style={styles.viewsText}>{shareData.viewCount} views</Text>
            </View>
          ) : null}
        </View>
        <Text style={[styles.title, { color: textColor }]}>{title}</Text>
        <Text style={[styles.sub, { color: subTextColor }]}>
          Shared by {shareData?.ownerName || 'FarmsKing Gardener'}
        </Text>
      </View>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#16a34a" />
        </View>
      ) : photos.length === 0 ? (
        <View style={[styles.emptyCard, { backgroundColor: cardBg, borderColor: cardBorder }]}>
          <Ionicons name="images-outline" size={34} color={subTextColor} />
          <Text style={[styles.emptyText, { color: subTextColor }]}>
            No uploaded growth photos yet for this plant.
          </Text>
        </View>
      ) : (
        <View style={styles.galleryList}>
          {photos.map((photo) => (
            <View key={photo.id} style={[styles.photoCard, { backgroundColor: cardBg, borderColor: cardBorder }]}>
              <View style={{ position: 'relative' }}>
                <Image
                  source={{ uri: resolveMediaUrl(photo.url) || photo.url }}
                  resizeMode="cover"
                  style={styles.largePhoto}
                />
                <View style={styles.kBadgeWrap}>
                  <Image source={FARMSKING_K_ICON} resizeMode="contain" style={{ width: '100%', height: '100%' }} />
                </View>
              </View>
              <View style={styles.photoFooter}>
                <Ionicons name="time-outline" size={12} color="#16a34a" />
                <Text style={[styles.photoDate, { color: subTextColor }]}>{photo.dateLabel}</Text>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Referral Cashback Motivation Card */}
      <View style={[styles.referralCard, { backgroundColor: isDark ? '#052e16' : '#f0fdf4', borderColor: '#16a34a' }]}>
        <View style={styles.referralIconWrap}>
          <Ionicons name="gift" size={22} color="#16a34a" />
        </View>
        <Text style={[styles.referralTitle, { color: isDark ? '#dcfce7' : '#14532d' }]}>
          Get Cashback on FarmsKing!
        </Text>
        <Text style={[styles.referralSub, { color: isDark ? '#bbf7d0' : '#166534' }]}>
          Download the FarmsKing app using this referral link and get cashback when you join.
        </Text>
        {refCode ? (
          <View style={styles.refCodeBox}>
            <Text style={styles.refCodeLabel}>Referral Code: {refCode}</Text>
          </View>
        ) : null}
        <View style={styles.referralBtns}>
          <TouchableOpacity
            activeOpacity={0.88}
            onPress={() => {
              if (Platform.OS === 'web') {
                Linking.openURL(PLAY_STORE_URL).catch(() => {});
              } else {
                router.push((refCode ? `/?ref=${encodeURIComponent(refCode)}` : '/') as any);
              }
            }}
            style={styles.downloadBtn}
          >
            <Ionicons name="download-outline" size={16} color="#ffffff" />
            <Text style={styles.downloadBtnText}>Download FarmsKing App</Text>
          </TouchableOpacity>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    gap: 14,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  headerCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 6,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#dcfce7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeText: {
    fontSize: 11,
    fontFamily: FONT.extraBold,
    color: '#15803d',
  },
  viewsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#e0f2fe',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  viewsText: {
    fontSize: 11,
    fontFamily: FONT.extraBold,
    color: '#0284c7',
  },
  title: {
    fontSize: 20,
    fontFamily: FONT.extraBold,
    marginTop: 4,
  },
  sub: {
    fontSize: 13,
    fontFamily: FONT.medium,
  },
  centerBox: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  emptyCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  emptyText: {
    fontSize: 13,
    fontFamily: FONT.medium,
    textAlign: 'center',
  },
  galleryList: {
    gap: 14,
  },
  photoCard: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  largePhoto: {
    width: '100%',
    height: 300,
  },
  kBadgeWrap: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    padding: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  photoDate: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
  },
  referralCard: {
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 16,
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  referralIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#dcfce7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  referralTitle: {
    fontSize: 16,
    fontFamily: FONT.extraBold,
    textAlign: 'center',
  },
  referralSub: {
    fontSize: 12.5,
    fontFamily: FONT.medium,
    textAlign: 'center',
  },
  refCodeBox: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#86efac',
  },
  refCodeLabel: {
    fontSize: 12,
    fontFamily: FONT.extraBold,
    color: '#15803d',
  },
  referralBtns: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  downloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#16a34a',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
  downloadBtnText: {
    fontSize: 13,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
});
