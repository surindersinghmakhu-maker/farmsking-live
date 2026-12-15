import React, { useMemo, useState } from 'react';
import { ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FONT } from '@/constants/theme';
import { useExecutiveTheme } from '@/src/store/theme-context';

export interface PlantingDropdownOption {
  id: string;
  name: string;
  subtitle?: string;
}

interface PlantingAutocompleteInputProps {
  value: string;
  options: PlantingDropdownOption[];
  placeholder?: string;
  onChangeText: (text: string) => void;
  onSelectOption: (option: PlantingDropdownOption) => void;
}

/**
 * Searchable dropdown + live-typing combobox for selecting a planting
 * in Logs, Tasks, and Schedules across Web and Mobile.
 */
export const PlantingAutocompleteInput: React.FC<PlantingAutocompleteInputProps> = ({
  value,
  options,
  placeholder = 'Select or type planting name...',
  onChangeText,
  onSelectOption,
}) => {
  const { isDark } = useExecutiveTheme();
  const [open, setOpen] = useState(false);

  const bg = isDark ? '#1e293b' : '#f8fafc';
  const listBg = isDark ? '#0f172a' : '#ffffff';
  const border = isDark ? 'rgba(148,163,184,0.28)' : '#cbd5e1';
  const titleColor = isDark ? '#f8fafc' : '#0f172a';
  const mutedColor = isDark ? '#94a3b8' : '#64748b';

  const filtered = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.name.toLowerCase().includes(q) ||
        (o.subtitle ? o.subtitle.toLowerCase().includes(q) : false)
    );
  }, [options, value]);

  return (
    <View style={{ gap: 4 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: bg,
          borderWidth: 1,
          borderColor: open ? '#16a34a' : border,
          borderRadius: 11,
          paddingHorizontal: 10,
          minHeight: 44,
          gap: 8,
        }}
      >
        <Ionicons name="leaf-outline" size={16} color="#16a34a" />
        <TextInput
          style={{
            flex: 1,
            fontSize: 13.5,
            fontFamily: FONT.semiBold,
            color: titleColor,
            paddingVertical: 8,
          }}
          placeholder={placeholder}
          placeholderTextColor={mutedColor}
          value={value}
          onFocus={() => setOpen(true)}
          onChangeText={(txt) => {
            onChangeText(txt);
            if (!open) setOpen(true);
          }}
        />
        <TouchableOpacity
          onPress={() => setOpen((v) => !v)}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons
            name={open ? 'chevron-up' : 'chevron-down'}
            size={18}
            color={mutedColor}
          />
        </TouchableOpacity>
      </View>

      {open ? (
        <View
          style={{
            backgroundColor: listBg,
            borderWidth: 1,
            borderColor: border,
            borderRadius: 11,
            maxHeight: 165,
            overflow: 'hidden',
          }}
        >
          {filtered.length === 0 ? (
            <Text
              style={{
                padding: 10,
                fontSize: 12,
                fontFamily: FONT.medium,
                color: mutedColor,
              }}
            >
              No matching planting found.
            </Text>
          ) : (
            <ScrollView nestedScrollEnabled showsVerticalScrollIndicator keyboardShouldPersistTaps="handled">
              {filtered.map((opt, idx) => {
                const selected = value.trim().toLowerCase() === opt.name.toLowerCase();
                return (
                  <TouchableOpacity
                    key={`${opt.id}-${opt.name}`}
                    activeOpacity={0.8}
                    onPress={() => {
                      onChangeText(opt.name);
                      onSelectOption(opt);
                      setOpen(false);
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingHorizontal: 12,
                      paddingVertical: 9,
                      borderBottomWidth: idx === filtered.length - 1 ? 0 : 1,
                      borderBottomColor: border,
                      backgroundColor: selected
                        ? isDark
                          ? 'rgba(22,163,74,0.20)'
                          : '#f0fdf4'
                        : 'transparent',
                    }}
                  >
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text
                        style={{
                          fontSize: 13,
                          fontFamily: selected ? FONT.extraBold : FONT.semiBold,
                          color: selected ? '#16a34a' : titleColor,
                        }}
                        numberOfLines={1}
                      >
                        {opt.name}
                      </Text>
                      {opt.subtitle ? (
                        <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: mutedColor }} numberOfLines={1}>
                          {opt.subtitle}
                        </Text>
                      ) : null}
                    </View>
                    {selected ? <Ionicons name="checkmark-circle" size={16} color="#16a34a" /> : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
        </View>
      ) : null}
    </View>
  );
};
