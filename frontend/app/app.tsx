import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { AppTesterAccessCard } from '@/src/components/AppTesterAccessModal';

export default function AppDownloadRedirectPage() {
  const router = useRouter();

  return (
    <LinearGradient
      colors={['#070c18', '#0f172a', '#062817']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.container}
    >
      <View style={styles.cardWrap}>
        <AppTesterAccessCard
          showCloseButton={false}
          onContinueWeb={() => router.replace('/' as any)}
        />
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  cardWrap: {
    width: '100%',
    maxWidth: 460,
    alignItems: 'center',
  },
});
