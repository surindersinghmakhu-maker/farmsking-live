import React, { useEffect, useState } from 'react';
import { AppState, Platform, Text, TouchableOpacity, View } from 'react-native';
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
 * whenever offline entries/media are waiting, automatically syncing them to the cloud.
 */
export function OfflineSyncGlobalizer() {
  const queryClient = useQueryClient();
  const [pendingCount, setPendingCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);

  const triggerSync = async () => {
    await flushOfflineQueue({
      onSynced: () => {
        queryClient.invalidateQueries();
      },
    });
  };

  useEffect(() => {
    getOfflineQueue().then((items) => {
      setPendingCount(items.length);
      if (items.length > 0) {
        void triggerSync();
      }
    });

    const unsub = subscribeOfflineQueue((count, syncing) => {
      setPendingCount(count);
      setIsSyncing(syncing);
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
    // as soon as network returns, even while the app stays open in the field.
    const retryInterval = setInterval(() => {
      void getOfflineQueue().then((items) => {
        if (items.length > 0) {
          void triggerSync();
        }
      });
    }, 15000);

    return () => {
      clearInterval(retryInterval);
      unsub();
      appSub.remove();
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnline);
      }
    };
  }, []);

  // Poll every 15s ONLY while items are waiting in the offline queue
  useEffect(() => {
    if (pendingCount === 0) return;
    const timer = setInterval(() => {
      void triggerSync();
    }, 15000);
    return () => clearInterval(timer);
  }, [pendingCount]);

  if (pendingCount === 0) return null;

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        bottom: Platform.OS === 'web' ? 18 : 74,
        left: 16,
        right: 16,
        alignItems: 'center',
        zIndex: 9998,
      }}
    >
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => void triggerSync()}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          backgroundColor: '#0f172a',
          borderWidth: 1,
          borderColor: '#f59e0b',
          paddingHorizontal: 14,
          paddingVertical: 8,
          borderRadius: RADIUS.pill,
          ...premiumShadow('#000000', 'md'),
        }}
      >
        <Ionicons
          name={isSyncing ? 'cloud-upload' : 'cloud-offline-outline'}
          size={15}
          color="#fbbf24"
        />
        <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#ffffff' }}>
          {isSyncing
            ? `Syncing ${pendingCount} saved item(s) to cloud...`
            : `${pendingCount} item(s) saved offline · Tap to sync`}
        </Text>
      </TouchableOpacity>
    </View>
  );
}
