import React, { useEffect, useRef, useState } from 'react';
import { AppState, Platform, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { FONT, RADIUS, premiumShadow } from '@/constants/theme';
import {
  flushOfflineQueue,
  getOfflineQueue,
  subscribeOfflineQueue,
} from '@/src/utils/offlineQueue';

/**
 * Watches connectivity, app foregrounding, and a lightweight retry timer
 * whenever offline entries/media are waiting, automatically syncing them silently
 * and showing one brief confirmation pill once all offline data is uploaded.
 */
export function OfflineSyncGlobalizer() {
  const queryClient = useQueryClient();
  const [pendingCount, setPendingCount] = useState(0);
  const [showUploadedMsg, setShowUploadedMsg] = useState(false);
  const prevPendingRef = useRef(0);

  const triggerSync = async () => {
    await flushOfflineQueue({
      onSynced: () => {
        queryClient.invalidateQueries();
      },
    });
  };

  useEffect(() => {
    getOfflineQueue().then((items) => {
      prevPendingRef.current = items.length;
      setPendingCount(items.length);
      if (items.length > 0) {
        void triggerSync();
      }
    });

    const unsub = subscribeOfflineQueue((count) => {
      if (prevPendingRef.current > 0 && count === 0) {
        setShowUploadedMsg(true);
      }
      prevPendingRef.current = count;
      setPendingCount(count);
    });

    const appSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void triggerSync();
      }
    });

    const handleOnline = () => {
      void triggerSync();
    };
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.addEventListener('online', handleOnline);
    }

    // Background retry timer so Native & Web auto-upload offline videos/photos/entries
    // silently as soon as network returns.
    const retryInterval = setInterval(() => {
      void getOfflineQueue().then((items) => {
        if (items.length > 0) {
          void triggerSync();
        }
      });
    }, 8000);

    return () => {
      clearInterval(retryInterval);
      unsub();
      appSub.remove();
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnline);
      }
    };
  }, []);

  // Poll every 8s ONLY while items are waiting in the offline queue
  useEffect(() => {
    if (pendingCount === 0) return;
    const timer = setInterval(() => {
      void triggerSync();
    }, 8000);
    return () => clearInterval(timer);
  }, [pendingCount]);

  useEffect(() => {
    if (!showUploadedMsg) return;
    const t = setTimeout(() => setShowUploadedMsg(false), 4000);
    return () => clearTimeout(t);
  }, [showUploadedMsg]);

  if (!showUploadedMsg) return null;

  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        bottom: Platform.OS === 'web' ? 18 : 74,
        left: 16,
        right: 16,
        alignItems: 'center',
        zIndex: 9998,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 7,
          backgroundColor: '#052e16',
          borderWidth: 1,
          borderColor: '#22c55e',
          paddingHorizontal: 14,
          paddingVertical: 8,
          borderRadius: RADIUS.pill,
          ...premiumShadow('#000000', 'md'),
        }}
      >
        <Ionicons name="checkmark-circle" size={16} color="#4ade80" />
        <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#ffffff' }}>
          Offline data uploaded successfully
        </Text>
      </View>
    </View>
  );
}
