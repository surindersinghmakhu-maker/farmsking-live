import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { FONT, RADIUS } from '@/constants/theme';

/**
 * Admin Portal does not allow public self-registration.
 * Authorized staff accounts are provisioned by Super Admin.
 */
export default function AdminRegisterRestrictedScreen() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.card}>
        <View style={styles.iconCircle}>
          <Ionicons name="shield-checkmark" size={32} color="#10b981" />
        </View>
        <Text style={styles.title}>Admin Staff Access Only</Text>
        <Text style={styles.subtitle}>
          Public customer or farmer registration is disabled on the FarmsKing Admin Portal. Staff credentials are issued internally by Super Admin.
        </Text>
        <TouchableOpacity
          activeOpacity={0.88}
          style={styles.btnWrap}
          onPress={() => router.replace('/(auth)/login')}
        >
          <LinearGradient colors={['#10b981', '#059669']} style={styles.btnGradient}>
            <Ionicons name="log-in-outline" size={18} color="#ffffff" />
            <Text style={styles.btnText}>Go to Admin Sign In</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#040f1c',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: 'rgba(16, 25, 40, 0.72)',
    borderRadius: RADIUS.xl,
    padding: 28,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.28)',
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  title: {
    fontSize: 20,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    textAlign: 'center',
    lineHeight: 20,
  },
  btnWrap: {
    width: '100%',
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
    marginTop: 8,
  },
  btnGradient: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnText: {
    fontSize: 14,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
});
