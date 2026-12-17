import React, { useState } from 'react';
import { StyleProp, StyleSheet, Text, TouchableOpacity, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CalendarDatePickerModal, formatDateString } from '@/components/CalendarDatePickerModal';
import { FONT, RADIUS } from '@/constants/theme';
import { useExecutiveTheme } from '@/src/store/theme-context';

interface DatePickerFieldProps {
  value: string;
  onChange: (isoDate: string) => void;
  placeholder?: string;
  title?: string;
  style?: StyleProp<ViewStyle>;
  textColor?: string;
  borderColor?: string;
  backgroundColor?: string;
  accentColor?: string;
}

/**
 * Reusable calendar date field that opens CalendarDatePickerModal and returns an ISO YYYY-MM-DD string.
 * Eliminates manual YYYY-MM-DD typing across forms and filters.
 */
export function DatePickerField({
  value,
  onChange,
  placeholder = 'Select date',
  title = 'Select Date',
  style,
  textColor,
  borderColor,
  backgroundColor,
  accentColor = '#16a34a',
}: DatePickerFieldProps) {
  const { colors, isDark } = useExecutiveTheme();
  const [open, setOpen] = useState(false);

  const displayLabel = (() => {
    if (!value?.trim()) return placeholder;
    const parsed = new Date(value.trim());
    if (Number.isNaN(parsed.getTime())) return value;
    return formatDateString(parsed);
  })();

  const resolvedText = value?.trim()
    ? (textColor ?? (isDark ? colors.text : '#0f172a'))
    : (isDark ? '#64748b' : '#94a3b8');

  return (
    <>
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => setOpen(true)}
        style={[
          styles.field,
          {
            backgroundColor: backgroundColor ?? (isDark ? colors.cardBg : '#f8fafc'),
            borderColor: borderColor ?? (isDark ? colors.cardBorder : '#e2e8f0'),
          },
          style,
        ]}
      >
        <Ionicons name="calendar-outline" size={15} color={accentColor} />
        <Text style={[styles.text, { color: resolvedText }]} numberOfLines={1}>
          {displayLabel}
        </Text>
      </TouchableOpacity>

      <CalendarDatePickerModal
        visible={open}
        onClose={() => setOpen(false)}
        initialDate={value}
        title={title}
        hideSeason
        onSelectDate={() => {}}
        onSelectIsoDate={(iso) => onChange(iso)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    height: 38,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderRadius: RADIUS.md,
  },
  text: {
    flex: 1,
    minWidth: 0,
    fontSize: 12.5,
    fontFamily: FONT.semiBold,
  },
});
