import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { FONT } from '@/constants/theme';
import { useLanguage } from '@/src/store/language-context';
import UserWalletScreen from './(user)/(tabs)/wallet';

/**
 * Standalone FarmsKing Wallet screen opened from the More menu.
 * Rendered outside (tabs)/ so the main bottom tab bar stays hidden,
 * with a Back button returning directly to More.
 */
export default function StandaloneWalletScreen() {
  const router = useRouter();
  const { t } = useLanguage();

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(user)/(tabs)/more' as any);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <LinearGradient
        colors={['#0f172a', '#064e3b']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.topBar}
      >
        <TouchableOpacity
          style={styles.backBtn}
          activeOpacity={0.75}
          onPress={handleBack}
          accessibilityLabel={t('backToMore', 'Back to More')}
        >
          <Ionicons name="arrow-back" size={19} color="#ffffff" />
        </TouchableOpacity>
        <Text style={styles.title} numberOfLines={1}>
          {t('walletTitle', 'FarmsKing Wallet')}
        </Text>
        <View style={{ width: 36 }} />
      </LinearGradient>

      <View style={{ flex: 1 }}>
        <UserWalletScreen />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0f172a',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 16,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
});
