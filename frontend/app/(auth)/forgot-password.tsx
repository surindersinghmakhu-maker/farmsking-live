import { useEffect } from 'react';
import { useRouter } from 'expo-router';
import { View, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

/**
 * Passwordless Architecture:
 * Passwords are not used anywhere in the platform.
 * Users sign in exclusively via verified Mobile OTP.
 */
export default function ForgotPasswordScreen() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/(auth)/login');
  }, []);

  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: '#090e17', justifyContent: 'center', alignItems: 'center' }}>
      <ActivityIndicator size="large" color="#10b981" />
    </SafeAreaView>
  );
}
