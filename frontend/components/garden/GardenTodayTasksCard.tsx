import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FONT, RADIUS, premiumShadow } from '@/constants/theme';
import { PlantCareType } from '@/src/api/gardens.api';

export interface GardenTaskItem {
  id: string;
  isApi: boolean;
  plantingName: string;
  title: string;
  careType: PlantCareType;
  dueDateIso: string;
}

interface GardenTodayTasksCardProps {
  tasks: GardenTaskItem[];
  onDone: (task: GardenTaskItem) => void;
  onAddTask: () => void;
  isDark: boolean;
  titleColor: string;
  mutedColor: string;
}

const CARE_ICON: Record<PlantCareType, { icon: keyof typeof Ionicons.glyphMap; color: string }> = {
  WATERING: { icon: 'water', color: '#0284c7' },
  FERTILIZER: { icon: 'flask', color: '#16a34a' },
  PRUNING: { icon: 'cut', color: '#d97706' },
  REPOTTING: { icon: 'cube', color: '#9333ea' },
  PEST_INSPECTION: { icon: 'bug', color: '#dc2626' },
  MISTING: { icon: 'cloud-outline', color: '#0d9488' },
  SUNLIGHT_ROTATION: { icon: 'sunny', color: '#ea580c' },
};

/**
 * Compact Today's Care card with 1-tap Done buttons and + Task shortcut.
 */
export const GardenTodayTasksCard: React.FC<GardenTodayTasksCardProps> = ({
  tasks,
  onDone,
  onAddTask,
  isDark,
  titleColor,
  mutedColor,
}) => {
  const cardBg = isDark ? '#111827' : '#ffffff';
  const cardBorder = isDark ? 'rgba(255,255,255,0.09)' : '#e2e8f0';
  const rowBg = isDark ? 'rgba(255,255,255,0.03)' : '#f8fafc';

  return (
    <View style={[styles.card, { backgroundColor: cardBg, borderColor: cardBorder }, premiumShadow('#0f172a', 'xs')]}>
      <View style={styles.headerRow}>
        <Text style={[styles.heading, { color: '#22c55e' }]}>
          TODAY'S CARE ({tasks.length})
        </Text>
        <TouchableOpacity activeOpacity={0.8} onPress={onAddTask} style={styles.addLink}>
          <Ionicons name="add-circle-outline" size={16} color="#16a34a" />
          <Text style={styles.addLinkText}>Task</Text>
        </TouchableOpacity>
      </View>

      {tasks.length === 0 ? (
        <View style={[styles.emptyBox, { backgroundColor: rowBg, borderColor: cardBorder }]}>
          <Ionicons name="checkmark-done-circle" size={24} color="#22c55e" />
          <Text style={[styles.emptyText, { color: mutedColor }]}>
            All caught up! Tap + Task to add a reminder.
          </Text>
        </View>
      ) : (
        <View style={styles.list}>
          {tasks.slice(0, 4).map((task) => {
            const cfg = CARE_ICON[task.careType] || CARE_ICON.WATERING;
            return (
              <View key={task.id} style={[styles.row, { backgroundColor: rowBg, borderColor: cardBorder }]}>
                <View style={[styles.iconCircle, { backgroundColor: `${cfg.color}1A` }]}>
                  <Ionicons name={cfg.icon} size={18} color={cfg.color} />
                </View>
                <View style={styles.rowTextWrap}>
                  <Text style={[styles.rowTitle, { color: titleColor }]} numberOfLines={1}>
                    {task.title}
                  </Text>
                  <Text style={[styles.rowSub, { color: mutedColor }]} numberOfLines={1}>
                    {task.plantingName} • {task.dueDateIso}
                  </Text>
                </View>
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => onDone(task)}
                  style={styles.doneBtn}
                >
                  <Text style={styles.doneBtnText}>Done</Text>
                </TouchableOpacity>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heading: {
    fontSize: 12,
    fontFamily: FONT.extraBold,
    letterSpacing: 0.4,
  },
  addLink: {
    minHeight: 36,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  addLinkText: {
    fontSize: 12.5,
    fontFamily: FONT.extraBold,
    color: '#16a34a',
  },
  emptyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  emptyText: {
    fontSize: 12,
    fontFamily: FONT.medium,
    flex: 1,
  },
  list: {
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  rowTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  rowTitle: {
    fontSize: 13,
    fontFamily: FONT.bold,
  },
  rowSub: {
    fontSize: 11,
    fontFamily: FONT.medium,
    marginTop: 1,
  },
  doneBtn: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: '#16a34a',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  doneBtnText: {
    fontSize: 12,
    fontFamily: FONT.extraBold,
    color: '#ffffff',
  },
});
