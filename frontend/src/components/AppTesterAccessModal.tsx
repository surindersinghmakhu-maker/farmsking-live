import React, { useState } from 'react';
import {
  Linking,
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
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { FONT, RADIUS } from '@/constants/theme';
import { useAuth } from '@/src/store/auth-context';
import { sendAdminChatMessage, submitTesterAccessRequest } from '@/src/api/admin-chat.api';
import {
  buildAppDownloadUrl,
  getStoredReferralCode,
  resolveShareKingId,
} from '@/src/utils/referralTracking';

const ADMIN_WHATSAPP_NUMBER = '919577622000';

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
  const [email, setEmail] = useState(user?.email || '');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [storedRef, setStoredRef] = useState<string | null>(null);

  React.useEffect(() => {
    getStoredReferralCode().then((c) => {
      if (c) setStoredRef(c);
    });
  }, []);

  const effectiveRefKingId = resolveShareKingId(user, storedRef);
  const playStoreUrlWithRef = buildAppDownloadUrl(effectiveRefKingId);

  const handleSubmit = () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Please enter a valid Gmail or email address.');
      return;
    }

    setErrorMsg(null);
    const refLine = effectiveRefKingId ? `\nInvited By King ID: ${effectiveRefKingId}` : '';
    // Log into Admin Support Chat module so Admin can see & track all tester requests
    if (user?.id) {
      sendAdminChatMessage({
        message: `Play Store App Tester Request\nEmail ID: ${cleanEmail}${refLine}\nPlease add me as an app tester so I can download the FarmsKing app.`,
      }).catch(() => {});
    } else {
      submitTesterAccessRequest({ email: cleanEmail }).catch(() => {});
    }

    const waText = encodeURIComponent(
      `Hello FarmsKing Admin, please add me as a Play Store app tester so I can download the FarmsKing Android App.\n\nMy Email ID: ${cleanEmail}${refLine}`
    );
    const waUrl = `https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${waText}`;

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(waUrl, '_blank', 'noopener,noreferrer');
    } else {
      Linking.openURL(waUrl).catch(() => {});
    }
    setSubmitted(true);
  };

  const handleOpenPlayStore = () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(playStoreUrlWithRef, '_blank', 'noopener,noreferrer');
    } else {
      Linking.openURL(playStoreUrlWithRef).catch(() => {});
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
            <Text style={styles.badgeText}>COMING SOON ON PLAY STORE</Text>
          </View>
          <Text style={styles.title}>FarmsKing Android App</Text>
          <Text style={styles.subtitle}>
            Early Tester Access &amp; Direct Play Store Download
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
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.infoBox}>
          <Ionicons name="information-circle" size={18} color="#0284c7" style={{ marginTop: 1 }} />
          <Text style={styles.infoText}>
            Our Android app is currently in final Play Store testing and will be published publicly very soon. Enter your Google / Gmail ID below to send it to Admin on WhatsApp. Once our team adds you as a tester, you can download the app right away.
          </Text>
        </View>

        {submitted ? (
          <View style={styles.successBox}>
            <View style={styles.successIconWrap}>
              <Ionicons name="logo-whatsapp" size={26} color="#16a34a" />
            </View>
            <Text style={styles.successTitle}>WhatsApp Message Ready</Text>
            <Text style={styles.successSub}>
              Please tap Send in WhatsApp to share <Text style={{ fontFamily: FONT.bold, color: '#0f172a' }}>{email.trim()}</Text> with FarmsKing Admin. As soon as you are added as a tester, you can download the app from Play Store. Public launch is coming very soon!
            </Text>

            <TouchableOpacity
              style={styles.playBtn}
              onPress={handleOpenPlayStore}
              activeOpacity={0.85}
            >
              <Ionicons name="download-outline" size={17} color="#ffffff" />
              <Text style={styles.playBtnText}>Open Google Play Store</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.formWrap}>
            <Text style={styles.inputLabel}>Your Google / Gmail ID (for Play Store Tester Access)</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter your Gmail ID (e.g. name@gmail.com)"
              placeholderTextColor="#94a3b8"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              value={email}
              onChangeText={(val) => {
                setEmail(val);
                if (errorMsg) setErrorMsg(null);
              }}
            />

            {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

            <TouchableOpacity
              style={styles.submitBtn}
              onPress={handleSubmit}
              activeOpacity={0.85}
            >
              <Ionicons name="logo-whatsapp" size={17} color="#ffffff" />
              <Text style={styles.submitBtnText}>Send Email on WhatsApp to Admin</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.secondaryPlayBtn}
              onPress={handleOpenPlayStore}
              activeOpacity={0.85}
            >
              <Ionicons name="logo-google-playstore" size={15} color="#0f172a" />
              <Text style={styles.secondaryPlayBtnText}>Already Approved? Open Play Store</Text>
            </TouchableOpacity>
          </View>
        )}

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
