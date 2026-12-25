import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Modal, ScrollView, ImageBackground, Platform } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { useAuth } from '@/src/store/auth-context';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { useLanguage } from '@/src/store/language-context';

interface HourlyForecastItem {
  timeLabel: string;
  temp: number;
  rainProb: number;
  windSpeed: number;
  icon: keyof typeof Ionicons.glyphMap;
  isCurrentHour?: boolean;
  isPastHour?: boolean;
}

interface WeatherData {
  temp: number;
  feelsLike: number;
  humidity: number;
  windSpeed: number;
  precipitation: number;
  weatherCode: number;
  conditionText: string;
  conditionIcon: keyof typeof Ionicons.glyphMap;
  advice: string;
  isSpraySafe: boolean;
  isDay: boolean;
  locationName: string;
  daily: Array<{
    dateStr: string;
    day: string;
    maxTemp: number;
    minTemp: number;
    weatherCode: number;
    icon: keyof typeof Ionicons.glyphMap;
    rainProb: number;
  }>;
  hourlyByDate: Record<string, HourlyForecastItem[]>;
  rolling24h: HourlyForecastItem[];
}

function getWeatherInfo(code: number, rainProb: number = 0): {
  text: string;
  icon: keyof typeof Ionicons.glyphMap;
  advice: string;
  isSpraySafe: boolean;
} {
  switch (code) {
    case 0:
      return {
        text: 'Sunny Clear Sky',
        icon: 'sunny-outline',
        advice: '🌾 Great day for crop spraying & field irrigation.',
        isSpraySafe: true,
      };
    case 1:
    case 2:
      return {
        text: 'Partly Cloudy',
        icon: 'cloudy-night-outline',
        advice: '🌱 Inspect crop conditions; weather is favorable for spraying.',
        isSpraySafe: true,
      };
    case 3:
      return {
        text: 'Cloudy Sky',
        icon: 'cloud-outline',
        advice: '⛅ Cloudy sky; avoid crop spraying during strong winds.',
        isSpraySafe: true,
      };
    case 45:
    case 48:
      return {
        text: 'Foggy / Mist',
        icon: 'cloud-sharp',
        advice: '🌫️ Dense fog: monitor crops closely for fungal diseases.',
        isSpraySafe: false,
      };
    case 51:
    case 53:
    case 55:
      return {
        text: 'Light Drizzle',
        icon: 'rainy-outline',
        advice: '🌧️ Light drizzle: delay crop spraying for a while.',
        isSpraySafe: false,
      };
    case 61:
    case 63:
    case 65:
    case 80:
    case 81:
    case 82:
      return {
        text: 'Rain Showers',
        icon: 'rainy',
        advice: '⚠️ Rain expected: postpone pesticide & fertilizer spray.',
        isSpraySafe: false,
      };
    case 95:
    case 96:
    case 99:
      return {
        text: 'Thunderstorm',
        icon: 'thunderstorm-outline',
        advice: '🌩️ High winds & storm: stop field irrigation immediately.',
        isSpraySafe: false,
      };
    default:
      return {
        text: rainProb > 40 ? 'Rain Likely' : 'Normal Weather',
        icon: rainProb > 40 ? 'rainy-outline' : 'partly-sunny-outline',
        advice: rainProb > 40 ? '⚠️ Rain likely today: spray with caution.' : '🌾 Favorable weather for field activities.',
        isSpraySafe: rainProb <= 40,
      };
  }
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Resolve exact latitude, longitude & place name from user's postal PIN code or district */
async function getCoordsForPincode(
  pincode?: string,
  district?: string,
  postOffice?: string,
  village?: string
): Promise<{ lat: number; lon: number; name: string }> {
  const defaultCoords = { lat: 30.9010, lon: 75.8573, name: 'Ludhiana, PB' };

  try {
    let searchTerm = postOffice || district || village || '';
    let pinDistrictName = postOffice || '';

    if (pincode && pincode.trim().length === 6) {
      try {
        const pinRes = await fetch(`https://api.postalpincode.in/pincode/${pincode.trim()}`);
        if (pinRes.ok) {
          const pinJson = await pinRes.json();
          if (pinJson?.[0]?.Status === 'Success' && pinJson[0].PostOffice?.[0]) {
            const po = pinJson[0].PostOffice[0];
            pinDistrictName = postOffice || po.District || po.Name;
            searchTerm = `${postOffice || pinDistrictName}, ${po.State || 'Punjab'}, India`;
          }
        }
      } catch (e) {
        console.warn('Postal PIN lookup failed:', e);
      }
    }

    if (!searchTerm && (district || village)) {
      searchTerm = `${district || village}, Punjab, India`;
    }

    if (!searchTerm) {
      return defaultCoords;
    }

    const geoRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(searchTerm)}&count=1&language=en&format=json`
    );

    if (geoRes.ok) {
      const geoJson = await geoRes.json();
      if (geoJson.results && geoJson.results.length > 0) {
        const result = geoJson.results[0];
        const placeName = postOffice || result.name || pinDistrictName || district || 'Location';
        const displayLocationName = pincode ? `${placeName} (${pincode})` : `${placeName}, ${result.admin1 || 'PB'}`;
        return {
          lat: result.latitude,
          lon: result.longitude,
          name: displayLocationName,
        };
      }
    }
  } catch (e) {
    console.warn('Geocoding error:', e);
  }

  const fallbackName = pincode
    ? `${postOffice || district || village || 'PIN'} (${pincode})`
    : `${postOffice || district || village || 'Ludhiana, PB'}`;
  return { ...defaultCoords, name: fallbackName };
}

export function OpenMeteoWeatherCard({ onPressLocation }: { onPressLocation?: () => void } = {}) {
  const { user } = useAuth();
  const { colors, isFreshNature, isDark } = useExecutiveTheme();
  const { t } = useLanguage();
  const [data, setData] = useState<WeatherData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [selectedForecastDate, setSelectedForecastDate] = useState<string | null>(null);

  const getLocalizedCondition = (code: number, fallback: string) => {
    switch (code) {
      case 0: return t('sunnyClear', 'Sunny Clear Sky');
      case 1:
      case 2: return t('partlyCloudy', 'Partly Cloudy');
      case 3: return t('overcast', 'Cloudy Sky');
      case 61:
      case 63:
      case 65:
      case 80:
      case 81:
      case 82: return t('rainExpected', 'Rain Showers');
      default: return fallback;
    }
  };

  const getLocalizedAdvice = (code: number, fallback: string) => {
    switch (code) {
      case 0: return t('advisoryGreatDay', 'Great day for crop spraying & field irrigation.');
      case 1:
      case 2: return t('advisoryInspectCrop', 'Inspect crop conditions; weather is favorable for spraying.');
      case 3: return t('advisoryAvoidWind', 'Cloudy sky; avoid crop spraying during strong winds.');
      default: return fallback;
    }
  };

  const fetchWeather = async () => {
    setLoading(true);
    setError(false);
    try {
      let location: { lat: number; lon: number; name: string };
      
      if (user?.locationPreference === 'GPS' && user?.gpsLat && user?.gpsLng) {
        location = {
          lat: Number(user.gpsLat),
          lon: Number(user.gpsLng),
          name: (user as any).gpsLocationName || `GPS (${Number(user.gpsLat).toFixed(2)}°, ${Number(user.gpsLng).toFixed(2)}°)`,
        };
      } else {
        location = await getCoordsForPincode(
          user?.pincode || undefined,
          user?.district || undefined,
          (user as any)?.postOffice || undefined,
          user?.village || undefined
        );
      }

      const res = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${location.lat}&longitude=${location.lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&hourly=temperature_2m,precipitation_probability,weather_code,wind_speed_10m&forecast_days=7&timezone=auto`
      );

      if (!res.ok) throw new Error('Open-Meteo HTTP error');

      const json = await res.json();
      const current = json.current;
      const daily = json.daily;
      const hourly = json.hourly;

      const code = current.weather_code ?? 0;
      const isDay = current.is_day !== 0;
      const windSpeed = Math.round(current.wind_speed_10m ?? 0);
      const rainProb = daily?.precipitation_probability_max?.[0] ?? 0;
      const info = getWeatherInfo(code, rainProb);
      const effectiveSpraySafe = info.isSpraySafe && windSpeed <= 18;
      const conditionText = !isDay && (code === 0 || code === 1) ? 'Clear Night Sky' : info.text;
      const conditionIcon = !isDay && (code === 0 || code === 1) ? ('moon-outline' as keyof typeof Ionicons.glyphMap) : info.icon;
      const finalAdvice =
        !isDay && effectiveSpraySafe
          ? 'Nighttime at your location. Weather is clear — plan your spray for Next Morning (6–9 AM) or Evening (4–6 PM).'
          : info.advice;

      const dailyList = (daily.time || []).slice(0, 7).map((timeStr: string, idx: number) => {
        const d = new Date(timeStr);
        const dayLabel = idx === 0 ? 'Today' : (WEEKDAYS[d.getDay()] || timeStr);
        const dCode = daily.weather_code[idx] ?? 0;
        const dInfo = getWeatherInfo(dCode);
        return {
          dateStr: timeStr,
          day: dayLabel,
          maxTemp: Math.round(daily.temperature_2m_max[idx] ?? 0),
          minTemp: Math.round(daily.temperature_2m_min[idx] ?? 0),
          weatherCode: dCode,
          icon: dInfo.icon,
          rainProb: daily.precipitation_probability_max[idx] ?? 0,
        };
      });

      const hourlyByDate: Record<string, HourlyForecastItem[]> = {};
      const allHourlyItems: Array<HourlyForecastItem & { iso: string }> = [];
      const hourlyTimes: string[] = Array.isArray(hourly?.time) ? hourly.time : [];
      const currentIsoHour = typeof current?.time === 'string' ? current.time.slice(0, 13) : '';
      let currentHourIdx = hourlyTimes.findIndex((isoStr: string) => currentIsoHour && isoStr.startsWith(currentIsoHour));
      if (currentHourIdx === -1 && hourlyTimes.length > 0) {
        const nowHr = new Date().getHours();
        currentHourIdx = hourlyTimes.findIndex((isoStr: string) => Number(isoStr.slice(11, 13)) === nowHr);
      }

      hourlyTimes.forEach((isoStr: string, hIdx: number) => {
        const datePart = isoStr.slice(0, 10);
        const hourNum = Number(isoStr.slice(11, 13));
        const ampm = hourNum >= 12 ? 'PM' : 'AM';
        const hour12 = hourNum % 12 === 0 ? 12 : hourNum % 12;
        const hCode = hourly?.weather_code?.[hIdx] ?? 0;
        const hRain = hourly?.precipitation_probability?.[hIdx] ?? 0;
        const hInfo = getWeatherInfo(hCode, hRain);
        const hIcon =
          (hourNum < 6 || hourNum >= 19) && (hCode === 0 || hCode === 1)
            ? ('moon-outline' as keyof typeof Ionicons.glyphMap)
            : hInfo.icon;

        const isCurrentHour = hIdx === currentHourIdx;
        const isPastHour = currentHourIdx >= 0 && hIdx === currentHourIdx - 1;
        const itemObj: HourlyForecastItem = {
          timeLabel: isCurrentHour ? 'Now' : `${hour12} ${ampm}`,
          temp: Math.round(hourly?.temperature_2m?.[hIdx] ?? 0),
          rainProb: Math.round(hRain),
          windSpeed: Math.round(hourly?.wind_speed_10m?.[hIdx] ?? 0),
          icon: hIcon,
          isCurrentHour,
          isPastHour,
        };

        if (!hourlyByDate[datePart]) hourlyByDate[datePart] = [];
        hourlyByDate[datePart].push(itemObj);
        allHourlyItems.push({ ...itemObj, iso: isoStr });
      });

      const startIdx = Math.max(0, currentHourIdx > 0 ? currentHourIdx - 1 : 0);
      const endIdx = Math.min(allHourlyItems.length, startIdx + 25); // Past 1 hr + Current hr + Next 23 hrs
      const rolling24h = allHourlyItems.slice(startIdx, endIdx).map(({ iso: _iso, ...rest }) => rest);

      setData({
        temp: Math.round(current.temperature_2m),
        feelsLike: Math.round(current.apparent_temperature),
        humidity: Math.round(current.relative_humidity_2m),
        windSpeed: Math.round(current.wind_speed_10m),
        precipitation: current.precipitation ?? 0,
        weatherCode: code,
        conditionText,
        conditionIcon,
        advice: finalAdvice,
        isSpraySafe: effectiveSpraySafe,
        isDay,
        locationName: location.name,
        daily: dailyList,
        hourlyByDate,
        rolling24h,
      });
    } catch (e) {
      console.warn('OpenMeteo fetch failed:', e);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWeather();
  }, [user?.locationPreference, user?.gpsLat, user?.gpsLng, user?.pincode, (user as any)?.postOffice, user?.district, user?.village]);

  return (
    <>
      <TouchableOpacity
        activeOpacity={0.92}
        onPress={() => {
          setExpanded((prev) => {
            if (prev) setSelectedForecastDate(null);
            return !prev;
          });
        }}
        style={[
          styles.card,
          {
            backgroundColor: colors.cardBg,
            borderColor: isFreshNature
              ? isDark
                ? 'rgba(114,203,138,0.30)'
                : 'rgba(255,255,255,0.95)'
              : colors.cardBorder,
            borderRadius: isFreshNature ? 20 : styles.card.borderRadius,
            overflow: 'hidden',
          },
          premiumShadow(isFreshNature ? (isDark ? '#000000' : 'rgba(2,132,199,0.16)') : colors.shadowColor, isFreshNature ? 'md' : 'sm'),
        ]}
      >
        {isFreshNature ? (
          <ImageBackground
            source={require('@/assets/images/weather_field_bg.jpg')}
            resizeMode="cover"
            style={StyleSheet.absoluteFill}
          >
            <LinearGradient
              colors={
                isDark
                  ? ['rgba(6, 18, 14, 0.84)', 'rgba(6, 18, 14, 0.62)', 'rgba(8, 24, 18, 0.28)', 'rgba(8, 24, 18, 0.08)']
                  : ['rgba(9, 24, 18, 0.76)', 'rgba(9, 24, 18, 0.52)', 'rgba(15, 32, 24, 0.20)', 'rgba(15, 32, 24, 0.04)']
              }
              locations={[0, 0.42, 0.72, 1]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={StyleSheet.absoluteFill}
            />
          </ImageBackground>
        ) : null}
        {/* Compact Header Bar */}
        <View style={styles.headerRow}>
          <View style={styles.headerLeft}>
            {onPressLocation ? (
              <TouchableOpacity
                style={[
                  styles.locationChipBtn,
                  isFreshNature
                    ? {
                        backgroundColor: isDark ? 'rgba(22, 101, 52, 0.90)' : '#15803d',
                        borderColor: isDark ? 'rgba(74, 222, 128, 0.45)' : '#166534',
                      }
                    : {
                        backgroundColor: colors.isDark ? 'rgba(16, 185, 129, 0.14)' : '#ecfdf5',
                        borderColor: colors.isDark ? 'rgba(52, 211, 153, 0.4)' : '#86efac',
                      },
                ]}
                activeOpacity={0.78}
                onPress={(e) => {
                  e.stopPropagation?.();
                  onPressLocation();
                }}
              >
                <Ionicons
                  name="location-sharp"
                  size={12}
                  color={isFreshNature ? '#ffffff' : colors.isDark ? '#34d399' : '#15803d'}
                />
                <Text
                  style={[
                    styles.locationChipText,
                    { color: isFreshNature ? '#ffffff' : colors.isDark ? '#a7f3d0' : '#14532d' },
                  ]}
                  numberOfLines={1}
                >
                  {data?.locationName || (user?.pincode ? `PIN ${user.pincode}` : `${user?.district || 'Farm Location'}`)}
                </Text>
                <Ionicons
                  name={isFreshNature ? 'chevron-down' : 'create-outline'}
                  size={11}
                  color={isFreshNature ? '#ffffff' : colors.isDark ? '#34d399' : '#15803d'}
                />
              </TouchableOpacity>
            ) : (
              <Text style={[styles.locationText, { color: colors.isDark ? colors.primary : '#0f172a', fontFamily: FONT.extraBold }]} numberOfLines={1}>
                📍 {data?.locationName || (user?.pincode ? `PIN ${user.pincode}` : `${user?.district || 'Punjab'}`)}
              </Text>
            )}
          </View>

          <View style={styles.headerRight}>
            {isFreshNature && !expanded && data ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingHorizontal: 8,
                  paddingVertical: 4,
                  borderRadius: 999,
                  backgroundColor: isDark ? 'rgba(15, 35, 25, 0.78)' : 'rgba(255, 255, 255, 0.88)',
                  borderWidth: 1,
                  borderColor: isDark ? 'rgba(114, 203, 138, 0.30)' : 'rgba(255, 255, 255, 0.96)',
                }}
              >
                <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: isDark ? '#e2e8f0' : '#0f172a' }} numberOfLines={1}>
                  💧 {data.humidity}%
                </Text>
                <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: isDark ? '#e2e8f0' : '#0f172a' }} numberOfLines={1}>
                  💨 {data.windSpeed} km/h
                </Text>
              </View>
            ) : null}
            <TouchableOpacity
              style={[
                styles.refreshBtn,
                isFreshNature
                  ? {
                      backgroundColor: isDark ? 'rgba(15, 35, 25, 0.78)' : 'rgba(255, 255, 255, 0.88)',
                      borderWidth: 1,
                      borderColor: isDark ? 'rgba(114, 203, 138, 0.35)' : 'rgba(255, 255, 255, 0.96)',
                    }
                  : colors.isDark
                  ? { backgroundColor: '#1e293b' }
                  : { backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: '#cbd5e1' },
              ]}
              onPress={(e) => {
                e.stopPropagation?.();
                fetchWeather();
              }}
            >
              <Ionicons name="refresh" size={13} color={colors.isDark ? colors.primary : '#0f172a'} />
            </TouchableOpacity>
            <Ionicons
              name={expanded ? 'chevron-up-circle-outline' : 'chevron-down-circle-outline'}
              size={18}
              color={colors.isDark ? colors.primary : '#0f172a'}
            />
          </View>
        </View>

        {loading ? (
          <View style={styles.centerBoxCompact}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={[styles.loadingText, { color: colors.isDark ? '#94a3b8' : '#334155' }]}>Fetching live weather...</Text>
          </View>
        ) : error || !data ? (
          <View style={styles.centerBoxCompact}>
            <Text style={[styles.errorText, { color: colors.isDark ? '#94a3b8' : '#334155' }]}>Weather service unavailable</Text>
            <TouchableOpacity style={[styles.retryBtn, { backgroundColor: colors.primary }]} onPress={fetchWeather}>
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.contentBody}>
            {/* Collapsed Compact Row */}
            {!expanded && (
              isFreshNature ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingTop: 2, paddingBottom: 2, paddingHorizontal: 2 }}>
                  {/* Left: Compact Sun + Temp + Condition */}
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
                    <View
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: 18,
                        backgroundColor: data.isDay && data.weatherCode <= 1 ? 'rgba(250, 204, 21, 0.28)' : 'rgba(56, 189, 248, 0.22)',
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderWidth: 1.5,
                        borderColor: data.isDay && data.weatherCode <= 1 ? 'rgba(250, 204, 21, 0.65)' : 'rgba(56, 189, 248, 0.45)',
                      }}
                    >
                      <Ionicons
                        name={data.isDay && data.weatherCode <= 1 ? 'sunny' : data.conditionIcon}
                        size={21}
                        color={data.isDay && data.weatherCode <= 1 ? '#f59e0b' : isDark ? '#7dd3fc' : '#0284c7'}
                      />
                    </View>
                    <View style={{ minWidth: 0 }}>
                      <Text style={{ fontSize: 22, fontFamily: FONT.extraBold, color: '#ffffff', lineHeight: 24 }}>
                        {data.temp}°C
                      </Text>
                      <Text
                        style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#bbf7d0', marginTop: 0 }}
                        numberOfLines={1}
                      >
                        {getLocalizedCondition(data.weatherCode, data.conditionText)}
                      </Text>
                    </View>
                  </View>

                  {/* Right: Translucent dim Night / Day Spray Pill so background photo shows through equally */}
                  {!data.isDay && data.isSpraySafe ? (
                    <LinearGradient
                      colors={
                        isDark
                          ? ['rgba(15, 23, 42, 0.42)', 'rgba(30, 41, 59, 0.40)']
                          : ['rgba(15, 23, 42, 0.42)', 'rgba(30, 41, 59, 0.40)']
                      }
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={{
                        paddingHorizontal: 9,
                        paddingVertical: 4,
                        borderRadius: 10,
                        borderWidth: 1,
                        borderColor: 'rgba(253, 230, 138, 0.45)',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <Ionicons name="moon" size={11} color="#fde68a" />
                        <Text style={{ fontSize: 10.5, fontFamily: FONT.extraBold, color: '#fef9c3', letterSpacing: 0.2 }}>
                          Night
                        </Text>
                      </View>
                      <Text style={{ fontSize: 9.5, fontFamily: FONT.semiBold, color: 'rgba(241, 245, 249, 0.92)', marginTop: 1.5 }}>
                        Spray Tomorrow
                      </Text>
                    </LinearGradient>
                  ) : (
                    <LinearGradient
                      colors={
                        data.isSpraySafe
                          ? ['rgba(22, 163, 74, 0.42)', 'rgba(21, 128, 61, 0.40)']
                          : ['rgba(239, 68, 68, 0.42)', 'rgba(185, 28, 28, 0.40)']
                      }
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={{
                        paddingHorizontal: 9,
                        paddingVertical: 4,
                        borderRadius: 10,
                        borderWidth: 1,
                        borderColor: data.isSpraySafe ? 'rgba(187, 247, 208, 0.55)' : 'rgba(254, 202, 202, 0.55)',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                        <Ionicons
                          name={data.isSpraySafe ? 'checkmark-circle' : 'warning'}
                          size={11}
                          color="#ffffff"
                        />
                        <Text style={{ fontSize: 10.5, fontFamily: FONT.extraBold, color: '#ffffff' }}>
                          {data.isSpraySafe ? 'Spray Safe' : 'Avoid'}
                        </Text>
                      </View>
                      <Text style={{ fontSize: 9.5, fontFamily: FONT.semiBold, color: 'rgba(255,255,255,0.92)', marginTop: 1.5 }}>
                        {data.isSpraySafe ? 'Good Conditions' : 'Avoid Spray'}
                      </Text>
                    </LinearGradient>
                  )}
                </View>
              ) : (
                <View
                  style={[
                    styles.compactBar,
                    {
                      backgroundColor: colors.isDark ? '#1e293b' : '#f8fafc',
                      borderColor: colors.isDark ? '#334155' : '#cbd5e1',
                    },
                  ]}
                >
                  <View style={styles.compactBarLeft}>
                    <Ionicons name={data.conditionIcon} size={22} color={colors.isDark ? colors.primary : '#0284c7'} />
                    <Text style={[styles.compactTempText, { color: colors.isDark ? '#ffffff' : '#0f172a' }]}>
                      {data.temp}°C
                    </Text>
                    <Text
                      style={[styles.compactConditionText, { color: colors.isDark ? colors.primary : '#0369a1' }]}
                      numberOfLines={1}
                    >
                      {getLocalizedCondition(data.weatherCode, data.conditionText)}
                    </Text>
                  </View>

                  <View style={styles.compactBarRight}>
                    <Text
                      style={[styles.compactMetricsText, { color: colors.isDark ? '#cbd5e1' : '#1e293b' }]}
                      numberOfLines={1}
                    >
                      💧 {data.humidity}% · 💨 {data.windSpeed}km/h
                    </Text>

                    <View
                      style={[
                        styles.sprayPill,
                        {
                          backgroundColor: !data.isDay && data.isSpraySafe
                            ? '#fef3c7'
                            : data.isSpraySafe
                              ? '#dcfce7'
                              : '#fee2e2',
                        },
                      ]}
                    >
                      <Ionicons
                        name={!data.isDay && data.isSpraySafe ? 'moon' : data.isSpraySafe ? 'checkmark-circle' : 'warning'}
                        size={12}
                        color={!data.isDay && data.isSpraySafe ? '#b45309' : data.isSpraySafe ? '#15803d' : '#dc2626'}
                      />
                      <Text
                        style={[
                          styles.sprayPillText,
                          { color: !data.isDay && data.isSpraySafe ? '#92400e' : data.isSpraySafe ? '#166534' : '#991b1b' },
                        ]}
                        numberOfLines={1}
                      >
                        {!data.isDay && data.isSpraySafe
                          ? 'Night · Spray Tomorrow'
                          : data.isSpraySafe
                            ? t('spraySafe', 'Spray Safe')
                            : t('sprayUnsafe', 'Avoid Spray')}
                      </Text>
                    </View>
                  </View>
                </View>
              )
            )}

          {/* Expanded Executive Details View */}
          {expanded && (
            <View style={[styles.expandedContent, { borderTopColor: isFreshNature ? (isDark ? 'rgba(114,203,138,0.22)' : 'rgba(255,255,255,0.65)') : colors.isDark ? '#1e293b' : '#f1f5f9' }]}>
              {/* Main Weather Metric Banner */}
              <View
                style={[
                  styles.mainBanner,
                  isFreshNature
                    ? {
                        backgroundColor: isDark ? 'rgba(15, 35, 25, 0.72)' : 'rgba(255, 255, 255, 0.72)',
                        borderColor: isDark ? 'rgba(114, 203, 138, 0.28)' : 'rgba(255, 255, 255, 0.90)',
                      }
                    : {
                        backgroundColor: colors.isDark ? '#1e293b' : '#f8fafc',
                        borderColor: colors.isDark ? '#334155' : '#e2e8f0',
                      },
                ]}
              >
                <View style={styles.tempSection}>
                  <Ionicons name={data.conditionIcon} size={34} color={colors.isDark ? colors.primary : '#0284c7'} />
                  <View>
                    <Text style={[styles.mainTempText, { color: colors.isDark ? '#ffffff' : '#0f172a' }]}>{data.temp}°C</Text>
                    <Text style={[styles.feelsLikeText, { color: colors.isDark ? '#94a3b8' : '#334155' }]}>
                      {t('temperature', 'Feels like')} {data.feelsLike}°C
                    </Text>
                  </View>
                </View>

                <View style={styles.detailSection}>
                  <Text style={[styles.expandedConditionText, { color: colors.isDark ? colors.primary : '#0284c7' }]} numberOfLines={1}>
                    {getLocalizedCondition(data.weatherCode, data.conditionText)}
                  </Text>
                  <View style={styles.metricsPillsRow}>
                    <View
                      style={[
                        styles.metricChip,
                        {
                          backgroundColor: colors.isDark ? '#0f172a' : '#ffffff',
                          borderColor: colors.isDark ? '#334155' : '#e2e8f0',
                        },
                      ]}
                    >
                      <Ionicons name="water-outline" size={11} color={colors.isDark ? colors.primary : '#0284c7'} />
                      <Text style={[styles.metricChipText, { color: colors.isDark ? '#e2e8f0' : '#334155' }]} numberOfLines={1}>
                        {t('humidity', 'Humidity')} {data.humidity}%
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.metricChip,
                        {
                          backgroundColor: colors.isDark ? '#0f172a' : '#ffffff',
                          borderColor: colors.isDark ? '#334155' : '#e2e8f0',
                        },
                      ]}
                    >
                      <Ionicons name="navigate-outline" size={11} color={colors.isDark ? '#38bdf8' : '#0369a1'} />
                      <Text style={[styles.metricChipText, { color: colors.isDark ? '#e2e8f0' : '#334155' }]} numberOfLines={1}>
                        {t('windSpeed', 'Wind')} {data.windSpeed}km/h
                      </Text>
                    </View>
                  </View>
                </View>
              </View>

              {/* Spray Advisory Alert */}
              <View
                style={[
                  styles.advisoryAlert,
                  {
                    backgroundColor: !data.isDay && data.isSpraySafe ? '#fef3c7' : data.isSpraySafe ? '#f0fdf4' : '#fff1f2',
                    borderColor: !data.isDay && data.isSpraySafe ? '#fde68a' : data.isSpraySafe ? '#bbf7d0' : '#fca5a5',
                  },
                ]}
              >
                <Ionicons
                  name={!data.isDay && data.isSpraySafe ? 'moon' : data.isSpraySafe ? 'checkmark-circle' : 'alert-circle'}
                  size={16}
                  color={!data.isDay && data.isSpraySafe ? '#b45309' : data.isSpraySafe ? '#166534' : '#991b1b'}
                />
                <Text
                  style={[
                    styles.advisoryAlertText,
                    { color: !data.isDay && data.isSpraySafe ? '#92400e' : data.isSpraySafe ? '#15803d' : '#991b1b' },
                  ]}
                >
                  {!data.isDay && data.isSpraySafe
                    ? data.advice
                    : getLocalizedAdvice(data.weatherCode, data.advice)}
                </Text>
              </View>

              {/* 7-Day Right-Scrollable Forecast */}
              {data.daily && data.daily.length > 0 && (
                <View style={styles.forecastBox}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                    <Text style={[styles.forecastHeaderTitle, { color: colors.isDark ? '#e2e8f0' : '#1e293b', marginBottom: 0 }]}>
                      📅 7-Day Forecast
                    </Text>
                    <Text style={{ fontSize: 10, fontFamily: FONT.medium, color: colors.isDark ? '#94a3b8' : '#64748b' }}>
                      Tap a day for 24h view
                    </Text>
                  </View>
                  <ScrollView
                    horizontal
                    nestedScrollEnabled
                    directionalLockEnabled
                    showsHorizontalScrollIndicator={Platform.OS === 'web'}
                    style={{ width: '100%' }}
                    contentContainerStyle={{ gap: 8, paddingVertical: 4, paddingRight: 8 }}
                  >
                    {data.daily.map((item, index) => {
                      const isSelected = selectedForecastDate === item.dateStr;
                      return (
                        <TouchableOpacity
                          key={item.dateStr || index}
                          activeOpacity={0.8}
                          onPress={() =>
                            setSelectedForecastDate((prev) => (prev === item.dateStr ? null : item.dateStr))
                          }
                          style={[
                            styles.forecastItemCard,
                            {
                              minWidth: 74,
                              flex: undefined,
                              backgroundColor: isSelected
                                ? (colors.isDark ? 'rgba(16, 185, 129, 0.18)' : '#ecfdf5')
                                : (colors.isDark ? '#1e293b' : '#ffffff'),
                              borderColor: isSelected
                                ? '#10b981'
                                : (colors.isDark ? '#334155' : '#cbd5e1'),
                              borderWidth: isSelected ? 1.5 : 1,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.forecastDayText,
                              { color: isSelected ? '#10b981' : (colors.isDark ? '#cbd5e1' : '#334155') },
                            ]}
                            numberOfLines={1}
                          >
                            {item.day}
                          </Text>
                          <Ionicons
                            name={item.icon}
                            size={18}
                            color={isSelected ? '#10b981' : (colors.isDark ? colors.primary : '#0284c7')}
                            style={{ marginVertical: 2 }}
                          />
                          <Text
                            style={[styles.forecastTempRange, { color: colors.isDark ? '#ffffff' : '#0f172a' }]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.78}
                          >
                            {item.maxTemp}°/{item.minTemp}°
                          </Text>
                          {item.rainProb > 20 && (
                            <Text
                              style={styles.forecastRainProb}
                              numberOfLines={1}
                              adjustsFontSizeToFit
                              minimumFontScale={0.78}
                            >
                              🌧️ {item.rainProb}%
                            </Text>
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>

                  {/* Scrollable Hourly Forecast: Shown ONLY when user taps a day */}
                  {(() => {
                    if (!selectedForecastDate) return null;
                    const isTodaySelected = selectedForecastDate === data.daily[0]?.dateStr;
                    const hourlyList = isTodaySelected
                      ? data.rolling24h
                      : data.hourlyByDate?.[selectedForecastDate] || [];
                    if (!hourlyList.length) return null;
                    const headingText = isTodaySelected
                      ? '🕒 Past 1 hr & Next 23 hrs Forecast'
                      : `🕒 24-Hour Forecast (${data.daily.find((d) => d.dateStr === selectedForecastDate)?.day || selectedForecastDate})`;
                    return (
                      <View
                        style={{
                          marginTop: 10,
                          paddingTop: 8,
                          borderTopWidth: 1,
                          borderTopColor: colors.isDark ? '#334155' : '#e2e8f0',
                          gap: 6,
                        }}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                          <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: colors.isDark ? '#4ade80' : '#15803d' }}>
                            {headingText}
                          </Text>
                          {selectedForecastDate ? (
                            <TouchableOpacity onPress={() => setSelectedForecastDate(null)} hitSlop={8}>
                              <Ionicons name="close-circle" size={16} color={colors.isDark ? '#94a3b8' : '#64748b'} />
                            </TouchableOpacity>
                          ) : null}
                        </View>
                        <ScrollView
                          horizontal
                          nestedScrollEnabled
                          directionalLockEnabled
                          showsHorizontalScrollIndicator={Platform.OS === 'web'}
                          style={{ width: '100%' }}
                          contentContainerStyle={{ gap: 6, paddingVertical: 4, paddingRight: 8 }}
                        >
                          {hourlyList.map((hr, hIdx) => (
                            <View
                              key={`${selectedForecastDate || 'rolling'}_${hIdx}`}
                              style={{
                                minWidth: 66,
                                alignItems: 'center',
                                paddingVertical: 7,
                                paddingHorizontal: 6,
                                borderRadius: RADIUS.sm,
                                borderWidth: hr.isCurrentHour ? 1.5 : 1,
                                borderColor: hr.isCurrentHour
                                  ? '#16a34a'
                                  : hr.isPastHour
                                  ? colors.isDark
                                    ? '#475569'
                                    : '#94a3b8'
                                  : colors.isDark
                                  ? '#334155'
                                  : '#cbd5e1',
                                backgroundColor: hr.isCurrentHour
                                  ? colors.isDark
                                    ? 'rgba(22, 163, 74, 0.22)'
                                    : '#dcfce7'
                                  : colors.isDark
                                  ? '#0f172a'
                                  : '#f8fafc',
                                opacity: hr.isPastHour ? 0.8 : 1,
                                gap: 3,
                              }}
                            >
                              <Text
                                style={{
                                  fontSize: 10,
                                  fontFamily: hr.isCurrentHour ? FONT.extraBold : FONT.bold,
                                  color: hr.isCurrentHour
                                    ? colors.isDark
                                      ? '#4ade80'
                                      : '#15803d'
                                    : colors.isDark
                                    ? '#cbd5e1'
                                    : '#475569',
                                }}
                              >
                                {hr.timeLabel}
                              </Text>
                              <Ionicons name={hr.icon} size={16} color={colors.isDark ? '#38bdf8' : '#0284c7'} />
                              <Text style={{ fontSize: 11.5, fontFamily: FONT.extraBold, color: colors.isDark ? '#ffffff' : '#0f172a' }}>
                                {hr.temp}°C
                              </Text>
                              <Text style={{ fontSize: 9.5, fontFamily: FONT.semiBold, color: '#0284c7' }}>
                                🌧️ {hr.rainProb}%
                              </Text>
                              <Text style={{ fontSize: 9.5, fontFamily: FONT.medium, color: colors.isDark ? '#94a3b8' : '#64748b' }}>
                                💨 {hr.windSpeed}km/h
                              </Text>
                            </View>
                          ))}
                        </ScrollView>
                      </View>
                    );
                  })()}
                </View>
              )}

              <View style={styles.collapseRow}>
                <Text style={[styles.collapseText, { color: colors.isDark ? colors.primary : '#0284c7' }]}>Tap to collapse weather details</Text>
                <Ionicons name="chevron-up" size={12} color={colors.isDark ? colors.primary : '#0284c7'} />
              </View>
            </View>
          )}
        </View>
      )}
      </TouchableOpacity>
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#ffffff',
    borderRadius: RADIUS.lg,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    marginVertical: 2,
    overflow: 'hidden',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  liveTag: {
    backgroundColor: '#0284c7',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: RADIUS.xs,
    flexShrink: 0,
  },
  liveTagText: {
    color: '#ffffff',
    fontSize: 8,
    fontFamily: FONT.extraBold,
    letterSpacing: 0.2,
  },
  headerTitle: {
    fontSize: 12,
    fontFamily: FONT.extraBold,
    color: '#0f172a',
  },
  locationText: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#0284c7',
    flex: 1,
  },
  locationChipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    flexShrink: 1,
    minWidth: 0,
  },
  locationChipText: {
    fontSize: 11,
    fontFamily: FONT.extraBold,
    flexShrink: 1,
  },
  refreshBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#f0f9ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerBoxCompact: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    gap: 4,
  },
  loadingText: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#64748b',
  },
  errorText: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#64748b',
  },
  retryBtn: {
    backgroundColor: '#0284c7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.xs,
  },
  retryText: {
    color: '#ffffff',
    fontSize: 10.5,
    fontFamily: FONT.bold,
  },
  contentBody: {
    marginTop: 2,
  },

  /* Compact Collapsed Row */
  compactBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: '#f8fafc',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  compactBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
    minWidth: 0,
  },
  compactBarRight: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  compactTempText: {
    fontSize: 15,
    fontFamily: FONT.extraBold,
    color: '#0f172a',
  },
  compactConditionText: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
    color: '#0284c7',
    flexShrink: 1,
  },
  metricDotDivider: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: '#cbd5e1',
  },
  compactMetricsText: {
    fontSize: 10.5,
    fontFamily: FONT.semiBold,
    color: '#334155',
    flexShrink: 1,
  },
  sprayPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill || 12,
    flexShrink: 0,
  },
  sprayPillText: {
    fontSize: 9.5,
    fontFamily: FONT.bold,
  },

  /* Expanded Executive View */
  expandedContent: {
    gap: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  mainBanner: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: '#f8fafc',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#f1f5f9',
  },
  tempSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  mainTempText: {
    fontSize: 22,
    fontFamily: FONT.extraBold,
    color: '#0f172a',
    lineHeight: 26,
  },
  feelsLikeText: {
    fontSize: 9.5,
    fontFamily: FONT.medium,
    color: '#334155',
  },
  detailSection: {
    flex: 1,
    alignItems: 'flex-end',
    gap: 4,
    minWidth: 0,
  },
  expandedConditionText: {
    fontSize: 11.5,
    fontFamily: FONT.extraBold,
    color: '#0284c7',
  },
  metricsPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 4,
  },
  metricChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#ffffff',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.xs,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  metricChipText: {
    fontSize: 9,
    fontFamily: FONT.semiBold,
    color: '#334155',
  },
  advisoryAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  advisoryAlertText: {
    flex: 1,
    minWidth: 0,
    fontSize: 10.5,
    fontFamily: FONT.bold,
    lineHeight: 14,
  },
  forecastBox: {
    paddingTop: 4,
  },
  forecastHeaderTitle: {
    fontSize: 10.5,
    fontFamily: FONT.extraBold,
    color: '#1e293b',
    marginBottom: 4,
  },
  forecastGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 4,
  },
  forecastItemCard: {
    flex: 1,
    minWidth: 0,
    overflow: 'hidden',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    paddingVertical: 5,
    paddingHorizontal: 3,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  forecastDayText: {
    fontSize: 9,
    fontFamily: FONT.bold,
    color: '#334155',
  },
  forecastTempRange: {
    fontSize: 9,
    fontFamily: FONT.bold,
    color: '#0f172a',
  },
  forecastRainProb: {
    fontSize: 8,
    fontFamily: FONT.extraBold,
    color: '#0284c7',
    marginTop: 1,
  },
  collapseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingTop: 2,
  },
  collapseText: {
    fontSize: 9,
    fontFamily: FONT.medium,
    color: '#0284c7',
  },
});
