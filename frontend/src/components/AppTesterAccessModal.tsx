import React, { useState } from 'react';
import {
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { FONT, RADIUS } from '@/constants/theme';
import { useAuth } from '@/src/store/auth-context';
import {
  buildAppDownloadUrl,
  getStoredReferralCode,
  resolveShareKingId,
} from '@/src/utils/referralTracking';

interface AppTesterAccessCardProps {
  onClose?: () => void;
  showCloseButton?: boolean;
  onContinueWeb?: () => void;
}

export function AppTesterAccessCard({
  onClose,
  showCloseButton = true,
  onContinueWeb,
}: AppTesterAccessCardProps) {
  const { user } = useAuth();
  const { height: windowHeight } = useWindowDimensions();
  const [copied, setCopied] = useState(false);
  const [storedRef, setStoredRef] = useState<string | null>(null);

  React.useEffect(() => {
    getStoredReferralCode().then((c) => {
      if (c) setStoredRef(c);
    });
  }, []);

  const effectiveRefKingId = resolveShareKingId(user, storedRef);
  const playStoreUrlWithRef = buildAppDownloadUrl(effectiveRefKingId);

  const handleOpenPlayStore = () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(playStoreUrlWithRef, '_blank', 'noopener,noreferrer');
    } else {
      Linking.openURL(playStoreUrlWithRef).catch(() => {});
    }
  };

  const handleCopyLink = async () => {
    try {
      await Clipboard.setStringAsync(playStoreUrlWithRef);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Ignore clipboard failures on unsupported browsers
    }
  };

  return (
    <View style={[styles.card, { maxHeight: Math.round(windowHeight * 0.9) }]}>
      <LinearGradient
        colors={['#090e17', '#0f172a', '#064e3b']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.header}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.badge}>
            <Ionicons name="logo-google-playstore" size={12} color="#4ade80" />
            <Text style={styles.badgeText}>OFFICIAL GOOGLE PLAY APP</Text>
          </View>
          <Text style={styles.title}>Download FarmsKing App</Text>
          <Text style={styles.subtitle}>
            Smart Farming, AI Crop Doctor &amp; Live Mandi on Android
          </Text>
        </View>

        {showCloseButton && onClose ? (
          <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.75}>
            <Ionicons name="close" size={20} color="#cbd5e1" />
          </TouchableOpacity>
        ) : null}
      </LinearGradient>

      <ScrollView
        style={{ maxHeight: Math.round(windowHeight * 0.68) }}
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.infoBox}>
          <Ionicons name="checkmark-circle" size={18} color="#16a34a" style={{ marginTop: 1 }} />
          <Text style={styles.infoText}>
            Install the official FarmsKing Android App directly from Google Play Store — fast, free, and ready for instant login with your mobile number.
          </Text>
        </View>

        <View style={{ gap: 8 }}>
          {[
            { icon: 'medkit-outline' as const, text: 'AI Crop Doctor & Instant Spray Advice' },
            { icon: 'trending-up-outline' as const, text: 'Daily Live APMC Mandi Rates & Alerts' },
            { icon: 'leaf-outline' as const, text: 'Digital Bahi-Khata, Plot Logs & AgriStore' },
          ].map((feat) => (
            <View
              key={feat.text}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                backgroundColor: '#f8fafc',
                borderWidth: 1,
                borderColor: '#e2e8f0',
                borderRadius: RADIUS.sm,
                paddingHorizontal: 12,
                paddingVertical: 9,
              }}
            >
              <Ionicons name={feat.icon} size={17} color="#059669" />
              <Text style={{ flex: 1, fontSize: 12.5, fontFamily: FONT.semiBold, color: '#0f172a' }}>
                {feat.text}
              </Text>
            </View>
          ))}
        </View>

        <View style={styles.formWrap}>
          <TouchableOpacity
            style={styles.submitBtn}
            onPress={handleOpenPlayStore}
            activeOpacity={0.85}
          >
            <Ionicons name="logo-google-playstore" size={18} color="#ffffff" />
            <Text style={styles.submitBtnText}>Download on Google Play Store</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryPlayBtn}
            onPress={handleCopyLink}
            activeOpacity={0.85}
          >
            <Ionicons name={copied ? 'checkmark-circle' : 'copy-outline'} size={15} color={copied ? '#16a34a' : '#0f172a'} />
            <Text style={[styles.secondaryPlayBtnText, copied && { color: '#16a34a' }]}>
              {copied ? 'Play Store Link Copied!' : 'Copy Play Store Download Link'}
            </Text>
          </TouchableOpacity>
        </View>

        {onContinueWeb ? (
          <TouchableOpacity
            style={styles.webLinkBtn}
            onPress={onContinueWeb}
            activeOpacity={0.8}
          >
            <Text style={styles.webLinkText}>Continue to FarmsKing Website</Text>
          </TouchableOpacity>
        ) : null}

        <Text style={styles.footerNote}>
          FARMSKING TECHNOLOGIES PRIVATE LIMITED · CIN: U62013PB2026PTC070389
        </Text>
      </ScrollView>
    </View>
  );
}

export function AppTesterAccessModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <AppTesterAccessCard onClose={onClose} showCloseButton />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: '#ffffff',
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(34, 197, 94, 0.35)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.35,
    shadowRadius: 24,
    elevation: 16,
  },
  header: {
    paddingHorizontal: 18,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    borderBottomWidth: 2,
    borderBottomColor: '#22c55e',
  },
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(34, 197, 94, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(74, 222, 128, 0.45)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    marginBottom: 8,
  },
  badgeText: {
    fontSize: 10,
    fontFamily: FONT.extraBold,
    color: '#86efac',
    letterSpacing: 0.4,
  },
  title: {
    fontSize: 18,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
  subtitle: {
    fontSize: 12,
    fontFamily: FONT.medium,
    color: '#cbd5e1',
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    padding: 16,
    gap: 14,
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#f0f9ff',
    borderWidth: 1,
    borderColor: '#bae6fd',
    borderRadius: 12,
    padding: 12,
  },
  infoText: {
    flex: 1,
    fontSize: 12.5,
    fontFamily: FONT.medium,
    color: '#0c4a6e',
    lineHeight: 18,
  },
  formWrap: {
    gap: 10,
  },
  inputLabel: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#1e293b',
  },
  input: {
    backgroundColor: '#f8fafc',
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 13.5,
    fontFamily: FONT.medium,
    color: '#0f172a',
  },
  errorText: {
    fontSize: 12,
    fontFamily: FONT.semiBold,
    color: '#dc2626',
  },
  submitBtn: {
    backgroundColor: '#16a34a',
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  submitBtnText: {
    fontSize: 13.5,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
  secondaryPlayBtn: {
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  secondaryPlayBtnText: {
    fontSize: 12.5,
    fontFamily: FONT.bold,
    color: '#0f172a',
  },
  successBox: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1.5,
    borderColor: '#86efac',
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    gap: 8,
  },
  successIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#dcfce7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  successTitle: {
    fontSize: 15,
    fontFamily: FONT.extraBold,
    color: '#14532d',
    textAlign: 'center',
  },
  successSub: {
    fontSize: 12.5,
    fontFamily: FONT.medium,
    color: '#334155',
    textAlign: 'center',
    lineHeight: 18,
  },
  playBtn: {
    marginTop: 6,
    width: '100%',
    backgroundColor: '#16a34a',
    borderRadius: 10,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  playBtnText: {
    fontSize: 13.5,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
  webLinkBtn: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  webLinkText: {
    fontSize: 12.5,
    fontFamily: FONT.bold,
    color: '#0284c7',
    textDecorationLine: 'underline',
  },
  footerNote: {
    fontSize: 9.5,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    textAlign: 'center',
    marginTop: 2,
  },
});
