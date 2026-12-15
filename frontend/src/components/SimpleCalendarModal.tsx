import React, { useMemo, useState } from 'react';
import { Modal, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FONT, RADIUS, premiumShadow } from '@/constants/theme';
import { useExecutiveTheme } from '@/src/store/theme-context';

interface SimpleCalendarModalProps {
  visible: boolean;
  selectedIso?: string;
  minIso?: string;
  maxIso?: string;
  title?: string;
  onClose: () => void;
  onSelect: (isoDate: string, formattedDate: string) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function toIso(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function formatIsoToDisplay(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export const SimpleCalendarModal: React.FC<SimpleCalendarModalProps> = ({
  visible,
  selectedIso,
  minIso,
  maxIso,
  title = 'Select Date',
  onClose,
  onSelect,
}) => {
  const { isDark } = useExecutiveTheme();
  const cardBg = isDark ? '#0f172a' : '#ffffff';
  const cardBorder = isDark ? 'rgba(148,163,184,0.22)' : '#e2e8f0';
  const titleColor = isDark ? '#f8fafc' : '#0f172a';
  const mutedColor = isDark ? '#94a3b8' : '#64748b';
  const subtleBg = isDark ? '#1e293b' : '#f8fafc';

  const now = new Date();
  const todayIso = toIso(now.getFullYear(), now.getMonth(), now.getDate());
  const initialRef = selectedIso && /^\d{4}-\d{2}-\d{2}$/.test(selectedIso)
    ? new Date(`${selectedIso}T12:00:00`)
    : now;

  const [viewYear, setViewYear] = useState(initialRef.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialRef.getMonth());

  const cells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const grid: Array<{ day: number | null; iso?: string }> = [];
    for (let i = 0; i < firstDay; i++) grid.push({ day: null });
    for (let d = 1; d <= daysInMonth; d++) {
      grid.push({ day: d, iso: toIso(viewYear, viewMonth, d) });
    }
    while (grid.length % 7 !== 0) grid.push({ day: null });
    return grid;
  }, [viewYear, viewMonth]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  return (
    <Modal visible={visible} animationType="fade" transparent>
      <View
        style={{
          flex: 1,
          backgroundColor: 'rgba(2, 6, 23, 0.65)',
          justifyContent: 'center',
          alignItems: 'center',
          padding: 18,
        }}
      >
        <View
          style={[
            {
              width: '100%',
              maxWidth: 360,
              backgroundColor: cardBg,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: cardBorder,
              padding: 16,
              gap: 12,
            },
            premiumShadow('#0f172a', 'md'),
          ]}
        >
          {/* Header */}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="calendar" size={19} color="#16a34a" />
              <Text style={{ fontSize: 15.5, fontFamily: FONT.extraBold, color: titleColor }}>
                {title}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="close-circle" size={24} color={mutedColor} />
            </TouchableOpacity>
          </View>

          {/* Month Navigation */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: subtleBg,
              borderRadius: 12,
              paddingHorizontal: 10,
              paddingVertical: 8,
            }}
          >
            <TouchableOpacity onPress={goPrevMonth} style={{ padding: 4 }}>
              <Ionicons name="chevron-back" size={20} color={titleColor} />
            </TouchableOpacity>
            <Text style={{ fontSize: 14, fontFamily: FONT.extraBold, color: titleColor }}>
              {MONTHS[viewMonth]} {viewYear}
            </Text>
            <TouchableOpacity onPress={goNextMonth} style={{ padding: 4 }}>
              <Ionicons name="chevron-forward" size={20} color={titleColor} />
            </TouchableOpacity>
          </View>

          {/* Weekday Headers */}
          <View style={{ flexDirection: 'row' }}>
            {WEEKDAYS.map((w) => (
              <Text
                key={w}
                style={{
                  flex: 1,
                  textAlign: 'center',
                  fontSize: 11,
                  fontFamily: FONT.bold,
                  color: mutedColor,
                }}
              >
                {w}
              </Text>
            ))}
          </View>

          {/* Calendar Grid */}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {cells.map((cell, idx) => {
              if (!cell.day || !cell.iso) {
                return <View key={`empty-${idx}`} style={{ width: '14.285%', height: 38 }} />;
              }
              const isSelected = selectedIso === cell.iso;
              const isToday = todayIso === cell.iso;
              const disabled =
                (minIso ? cell.iso < minIso : false) || (maxIso ? cell.iso > maxIso : false);

              return (
                <TouchableOpacity
                  key={cell.iso}
                  disabled={disabled}
                  activeOpacity={0.8}
                  onPress={() => {
                    onSelect(cell.iso!, formatIsoToDisplay(cell.iso!));
                    onClose();
                  }}
                  style={{
                    width: '14.285%',
                    height: 38,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 10,
                    backgroundColor: isSelected ? '#16a34a' : 'transparent',
                    borderWidth: isToday && !isSelected ? 1.5 : 0,
                    borderColor: '#16a34a',
                    opacity: disabled ? 0.3 : 1,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 13,
                      fontFamily: isSelected || isToday ? FONT.extraBold : FONT.medium,
                      color: isSelected ? '#ffffff' : titleColor,
                    }}
                  >
                    {cell.day}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Footer: Quick Today Button */}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <TouchableOpacity
              onPress={() => {
                setViewYear(now.getFullYear());
                setViewMonth(now.getMonth());
                onSelect(todayIso, formatIsoToDisplay(todayIso));
                onClose();
              }}
              style={{
                backgroundColor: isDark ? 'rgba(22,163,74,0.2)' : '#dcfce7',
                paddingHorizontal: 14,
                paddingVertical: 7,
                borderRadius: RADIUS.pill,
              }}
            >
              <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: isDark ? '#86efac' : '#15803d' }}>
                Select Today
              </Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={onClose} style={{ paddingHorizontal: 10, paddingVertical: 6 }}>
              <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: mutedColor }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};
