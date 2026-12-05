import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FONT, RADIUS } from '@/constants/theme';

export type AppToastVariant = 'success' | 'error' | 'warning' | 'info';

export interface AppToastPayload {
  id: number;
  message: string;
  title?: string;
  variant: AppToastVariant;
  durationMs: number;
}

type ToastListener = (toast: AppToastPayload) => void;

const listeners = new Set<ToastListener>();
let nextToastId = 1;

/** Show a crisp global in-app toast banner across Android, iOS, and Web. */
export function showAppToast(
  message: string,
  variant: AppToastVariant = 'info',
  title?: string,
  durationMs = 3400,
): void {
  const payload: AppToastPayload = {
    id: nextToastId++,
    message,
    title,
    variant,
    durationMs,
  };
  listeners.forEach((fn) => {
    try {
      fn(payload);
    } catch {}
  });
}

export const showToastSuccess = (message: string, title = 'Success') =>
  showAppToast(message, 'success', title);

export const showToastError = (message: string, title = 'Notice') =>
  showAppToast(message, 'error', title, 4200);

export const showToastInfo = (message: string, title?: string) =>
  showAppToast(message, 'info', title);

const VARIANT_META: Record<
  AppToastVariant,
  { icon: keyof typeof Ionicons.glyphMap; accent: string; bg: string; border: string }
> = {
  success: {
    icon: 'checkmark-circle',
    accent: '#4ade80',
    bg: 'rgba(6, 78, 59, 0.96)',
    border: 'rgba(74, 222, 128, 0.45)',
  },
  error: {
    icon: 'alert-circle',
    accent: '#f87171',
    bg: 'rgba(127, 29, 29, 0.96)',
    border: 'rgba(248, 113, 113, 0.45)',
  },
  warning: {
    icon: 'warning',
    accent: '#fbbf24',
    bg: 'rgba(120, 53, 15, 0.96)',
    border: 'rgba(251, 191, 36, 0.45)',
  },
  info: {
    icon: 'information-circle',
    accent: '#38bdf8',
    bg: 'rgba(15, 23, 42, 0.96)',
    border: 'rgba(56, 189, 248, 0.45)',
  },
};

export function GlobalToastHost() {
  const insets = useSafeAreaInsets();
  const [activeToast, setActiveToast] = useState<AppToastPayload | null>(null);
  const translateY = useRef(new Animated.Value(-90)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismiss = useCallback(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    Animated.parallel([
      Animated.timing(translateY, {
        toValue: -90,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setActiveToast(null);
    });
  }, [opacity, translateY]);

  useEffect(() => {
    const onToast: ToastListener = (payload) => {
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
      }
      setActiveToast(payload);
      translateY.setValue(-80);
      opacity.setValue(0);
      Animated.parallel([
        Animated.spring(translateY, {
          toValue: 0,
          friction: 8,
          tension: 70,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start();

      hideTimerRef.current = setTimeout(dismiss, payload.durationMs);
    };

    listeners.add(onToast);
    return () => {
      listeners.delete(onToast);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, [dismiss, opacity, translateY]);

  if (!activeToast) return null;

  const meta = VARIANT_META[activeToast.variant];

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.overlay,
        {
          top: Math.max(insets.top, 8) + 8,
        },
      ]}
    >
      <Animated.View
        style={[
          styles.toastWrap,
          {
            opacity,
            transform: [{ translateY }],
            backgroundColor: meta.bg,
            borderColor: meta.border,
          },
        ]}
      >
        <Pressable style={styles.toastInner} onPress={dismiss}>
          <Ionicons name={meta.icon} size={20} color={meta.accent} />
          <View style={styles.textCol}>
            {activeToast.title ? (
              <Text style={styles.titleText} numberOfLines={1}>
                {activeToast.title}
              </Text>
            ) : null}
            <Text style={styles.messageText} numberOfLines={3}>
              {activeToast.message}
            </Text>
          </View>
          <Ionicons name="close" size={16} color="rgba(255,255,255,0.65)" />
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: (Platform.OS === 'web' ? 'fixed' : 'absolute') as any,
    left: 14,
    right: 14,
    zIndex: 999999,
    alignItems: 'center',
  },
  toastWrap: {
    width: '100%',
    maxWidth: 460,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 12,
  },
  toastInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  textCol: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  titleText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontFamily: FONT.extraBold,
  },
  messageText: {
    color: 'rgba(255, 255, 255, 0.92)',
    fontSize: 12,
    fontFamily: FONT.medium,
    lineHeight: 16,
  },
});
