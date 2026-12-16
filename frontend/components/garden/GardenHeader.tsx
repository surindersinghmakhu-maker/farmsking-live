import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { FONT } from '@/constants/theme';

interface GardenHeaderProps {
  activeCount: number;
  dueTasksCount: number;
  onAddPress: () => void;
  onAccountsPress: () => void;
}

/**
 * Compact executive header for the My Garden tab with 44px touch targets.
 */
export const GardenHeader: React.FC<GardenHeaderProps> = ({
  activeCount,
  dueTasksCount,
  onAddPress,
  onAccountsPress,
}) => {
  return (
    <LinearGradient
      colors={['#052e16', '#14532d', '#166534']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.header}
    >
      <View style={styles.inner}>
        <View style={styles.titleWrap}>
          <Text style={styles.title} numberOfLines={1}>
            My Garden
          </Text>
          <Text style={styles.sub} numberOfLines={1}>
            {activeCount} Active • {dueTasksCount} Care {dueTasksCount === 1 ? 'Task' : 'Tasks'} Due
          </Text>
        </View>

        <View style={styles.actions}>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={onAddPress}
            style={styles.addBtn}
          >
            <Ionicons name="add" size={18} color="#ffffff" />
            <Text style={styles.addBtnText}>Add</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={onAccountsPress}
            style={styles.iconBtn}
            accessibilityLabel="Garden Accounts"
          >
            <Ionicons name="wallet-outline" size={20} color="#ffffff" />
          </TouchableOpacity>
        </View>
      </View>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 14,
  },
  inner: {
    maxWidth: 1040,
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  titleWrap: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 20,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
  sub: {
    fontSize: 12,
    fontFamily: FONT.medium,
    color: 'rgba(220,252,231,0.9)',
    marginTop: 2,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  addBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: '#22c55e',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  addBtnText: {
    fontSize: 13,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
