import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FONT, RADIUS, premiumShadow } from '@/constants/theme';
import { Plant } from '@/src/api/gardens.api';
import { resolveMediaUrl } from '@/src/api/client';
import { getPlantExpiryStatus } from '@/src/utils/plantLifespan';

interface GardenPlantCardProps {
  plant: Plant;
  isTree?: boolean;
  onPress: (plant: Plant) => void;
  isDark: boolean;
  titleColor: string;
  mutedColor: string;
}

/**
 * Compact, high-contrast Plant/Tree card with photo thumbnail and Healthy/Expired badge.
 */
export const GardenPlantCard: React.FC<GardenPlantCardProps> = ({
  plant,
  isTree,
  onPress,
  isDark,
  titleColor,
  mutedColor,
}) => {
  const cardBg = isDark ? '#111827' : '#ffffff';
  const cardBorder = isDark ? 'rgba(255,255,255,0.09)' : '#e2e8f0';
  const photo = plant.photoUrl ? resolveMediaUrl(plant.photoUrl) : null;
  const exp = getPlantExpiryStatus(plant.healthNotes);
  const spaceName = plant.garden?.name || plant.locationType || 'Standalone Pot';
  const potText = plant.potSizeInches ? `${plant.potSizeInches}" ${plant.potType || 'Pot'}` : plant.potType || '';

  return (
    <TouchableOpacity
      activeOpacity={0.86}
      onPress={() => onPress(plant)}
      style={[styles.card, { backgroundColor: cardBg, borderColor: cardBorder }, premiumShadow('#0f172a', 'xs')]}
    >
      {photo ? (
        <Image source={{ uri: photo }} style={styles.thumb} />
      ) : (
        <View style={[styles.thumbFallback, { backgroundColor: isTree ? 'rgba(22,163,74,0.14)' : 'rgba(225,29,72,0.12)' }]}>
          <Ionicons
            name={isTree ? 'leaf' : 'flower'}
            size={22}
            color={isTree ? '#16a34a' : '#e11d48'}
          />
        </View>
      )}

      <View style={styles.body}>
        <View style={styles.topRow}>
          <Text style={[styles.name, { color: titleColor }]} numberOfLines={1}>
            {plant.name}
          </Text>
          {exp.expiryIso ? (
            <View
              style={[
                styles.badge,
                { backgroundColor: exp.isExpired ? (isDark ? 'rgba(220,38,38,0.24)' : '#fee2e2') : isDark ? 'rgba(22,163,74,0.22)' : '#dcfce7' },
              ]}
            >
              <Text
                style={[
                  styles.badgeText,
                  { color: exp.isExpired ? (isDark ? '#fca5a5' : '#dc2626') : isDark ? '#86efac' : '#15803d' },
                ]}
              >
                {exp.isExpired ? 'Expired' : `${exp.daysLeft}d life`}
              </Text>
            </View>
          ) : (
            <View
              style={[
                styles.badge,
                { backgroundColor: isDark ? 'rgba(22,163,74,0.2)' : '#dcfce7' },
              ]}
            >
              <Text style={[styles.badgeText, { color: isDark ? '#86efac' : '#15803d' }]}>
                {plant.healthStatus || 'Healthy'}
              </Text>
            </View>
          )}
        </View>

        <Text style={[styles.meta, { color: mutedColor }]} numberOfLines={1}>
          {spaceName}{potText ? ` • ${potText}` : ''}
        </Text>
      </View>

      <Ionicons name="chevron-forward" size={18} color={mutedColor} />
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    minHeight: 68,
  },
  thumb: {
    width: 48,
    height: 48,
    borderRadius: 12,
    flexShrink: 0,
  },
  thumbFallback: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  name: {
    fontSize: 14.5,
    fontFamily: FONT.extraBold,
    flexShrink: 1,
  },
  badge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    flexShrink: 0,
  },
  badgeText: {
    fontSize: 10,
    fontFamily: FONT.extraBold,
  },
  meta: {
    fontSize: 12,
    fontFamily: FONT.medium,
  },
});
