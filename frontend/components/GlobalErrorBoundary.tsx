import React from 'react';
import { Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View, useColorScheme } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { FONT, RADIUS } from '@/constants/theme';

export function GlobalErrorBoundary({ error, retry }: { error: Error; retry: () => void }) {
  const router = useRouter();
  const isDark = useColorScheme() === 'dark';

  React.useEffect(() => {
    if (typeof console !== 'undefined') {
      console.error('[GlobalErrorBoundary]', error?.message, error?.stack);
    }
  }, [error]);

  const handleRetry = () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      if (error?.message?.includes('insertBefore') || error?.message?.includes('find')) {
        window.location.reload();
        return;
      }
    }
    retry();
  };

  const handleGoHome = () => {
    try {
      router.replace('/');
    } catch {
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.location.href = '/';
      }
    }
  };

  return (
    <SafeAreaView style={[styles.safeContainer, { backgroundColor: isDark ? '#090e17' : '#f8fafc' }]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={[
            styles.card,
            {
              backgroundColor: isDark ? '#0f172a' : '#ffffff',
              borderColor: isDark ? 'rgba(255,255,255,0.1)' : '#e2e8f0',
            },
          ]}
        >
          <View style={[styles.iconCircle, { backgroundColor: isDark ? 'rgba(239,68,68,0.16)' : '#fee2e2' }]}>
            <Ionicons name="alert-circle" size={34} color="#ef4444" />
          </View>

          <Text style={[styles.title, { color: isDark ? '#ffffff' : '#0f172a' }]}>
            Something went wrong
          </Text>
          <Text style={[styles.subtitle, { color: isDark ? '#94a3b8' : '#64748b' }]}>
            This screen ran into an unexpected problem. Your account and farm records are safe.
          </Text>

          <View
            style={[
              styles.errorBox,
              {
                backgroundColor: isDark ? 'rgba(15, 23, 42, 0.85)' : '#f8fafc',
                borderColor: isDark ? 'rgba(239,68,68,0.35)' : '#fecaca',
              },
            ]}
          >
            <Text style={[styles.errorLabel, { color: isDark ? '#fca5a5' : '#991b1b' }]}>
              Technical Details
            </Text>
            <Text style={[styles.errorText, { color: isDark ? '#f87171' : '#dc2626' }]} numberOfLines={4}>
              {error?.message || 'An unexpected application error occurred.'}
            </Text>
          </View>

          <TouchableOpacity style={styles.retryBtn} onPress={handleRetry} activeOpacity={0.85}>
            <Ionicons name="refresh" size={18} color="#ffffff" />
            <Text style={styles.retryBtnText}>Try Again</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.homeBtn,
              {
                backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#f1f5f9',
                borderColor: isDark ? 'rgba(255,255,255,0.14)' : '#cbd5e1',
              },
            ]}
            onPress={handleGoHome}
            activeOpacity={0.85}
          >
            <Ionicons name="home-outline" size={18} color={isDark ? '#e2e8f0' : '#334155'} />
            <Text style={[styles.homeBtnText, { color: isDark ? '#e2e8f0' : '#334155' }]}>Go to Home</Text>
          </TouchableOpacity>

          <Text style={styles.brandNote}>FARMSKING TECHNOLOGIES PRIVATE LIMITED</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

interface AppReactErrorBoundaryState {
  error: Error | null;
}

/** Root React Class ErrorBoundary wrapping top-level providers/navigation */
export class AppReactErrorBoundary extends React.Component<
  { children: React.ReactNode },
  AppReactErrorBoundaryState
> {
  state: AppReactErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): AppReactErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error) {
    if (typeof console !== 'undefined') {
      console.error('[AppReactErrorBoundary]', error);
    }
  }

  resetError = () => {
    this.setState({ error: null });
  };

  render() {
    if (this.state.error) {
      return <GlobalErrorBoundary error={this.state.error} retry={this.resetError} />;
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  safeContainer: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 440,
    borderRadius: 20,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 20,
    fontFamily: FONT.extraBold,
    marginBottom: 6,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13.5,
    fontFamily: FONT.medium,
    lineHeight: 20,
    marginBottom: 18,
    textAlign: 'center',
  },
  errorBox: {
    width: '100%',
    padding: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    marginBottom: 20,
    gap: 4,
  },
  errorLabel: {
    fontSize: 11,
    fontFamily: FONT.bold,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  errorText: {
    fontSize: 12.5,
    fontFamily: FONT.medium,
    lineHeight: 18,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#16a34a',
    width: '100%',
    minHeight: 46,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    marginBottom: 10,
  },
  retryBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontFamily: FONT.bold,
  },
  homeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    width: '100%',
    minHeight: 46,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  homeBtnText: {
    fontSize: 14,
    fontFamily: FONT.bold,
  },
  brandNote: {
    marginTop: 18,
    fontSize: 10,
    fontFamily: FONT.bold,
    color: '#64748b',
    letterSpacing: 0.5,
    textAlign: 'center',
  },
});
