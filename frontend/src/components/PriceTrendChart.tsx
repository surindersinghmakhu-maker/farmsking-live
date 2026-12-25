import React, { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Rect } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { FONT, RADIUS } from '@/constants/theme';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { useCropPriceHistory } from '@/src/hooks/useMarketRates';
import { formatInr } from '@/src/utils/formatInr';

interface PriceTrendChartProps {
  cropName: string;
  state?: string | null;
  fallbackAvgRate?: number | null;
  fallbackMinRate?: number | null;
  fallbackMaxRate?: number | null;
  unit?: string;
}

const CHART_W = 310;
const CHART_H = 128;
const PAD_X = 12;
const PAD_Y = 14;

/**
 * Interactive 7D / 30D / 90D Mandi Price Trend Graph (Min=Red, Avg=Blue, Max=Green)
 * with a 7-Day Indicative Estimate Band.
 */
export function PriceTrendChart({
  cropName,
  state,
  fallbackAvgRate,
  fallbackMinRate,
  fallbackMaxRate,
  unit = 'Quintal',
}: PriceTrendChartProps) {
  const { isDark, cardBorder, textColor, subTextColor, innerBg } = useExecutiveTheme();
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const { data, isLoading } = useCropPriceHistory(cropName, days, state, true);

  const points = useMemo(() => {
    if (data?.points && data.points.length > 0) return data.points;
    if (fallbackAvgRate && fallbackAvgRate > 0) {
      return [
        {
          date: new Date().toISOString().slice(0, 10),
          minPrice: Math.round(fallbackMinRate || fallbackAvgRate),
          avgPrice: Math.round(fallbackAvgRate),
          maxPrice: Math.round(fallbackMaxRate || fallbackAvgRate),
        },
      ];
    }
    return [];
  }, [data?.points, fallbackAvgRate, fallbackMinRate, fallbackMaxRate]);

  const estimate = useMemo(() => {
    if (data?.estimate7d) return data.estimate7d;
    if (fallbackAvgRate && fallbackAvgRate > 0) {
      const avg = Math.round(fallbackAvgRate);
      const spread = Math.max(Math.round(avg * 0.035), 20);
      return {
        minEst: Math.max(0, avg - spread),
        midEst: avg,
        maxEst: avg + spread,
        trend: 'STABLE' as const,
        changePct: 0,
      };
    }
    return null;
  }, [data?.estimate7d, fallbackAvgRate]);

  const chartCoords = useMemo(() => {
    if (points.length === 0) return null;
    const allVals = points.flatMap((p) => [p.minPrice, p.avgPrice, p.maxPrice]).filter((v) => v > 0);
    if (estimate) {
      allVals.push(estimate.minEst, estimate.maxEst);
    }
    const minVal = Math.min(...allVals);
    const maxVal = Math.max(...allVals);
    const span = Math.max(10, maxVal - minVal);
    const plotW = CHART_W - PAD_X * 2 - (estimate ? 38 : 0);
    const plotH = CHART_H - PAD_Y * 2;

    const toY = (val: number) => PAD_Y + plotH - ((val - minVal) / span) * plotH;
    const toX = (idx: number) =>
      points.length === 1 ? PAD_X + plotW / 2 : PAD_X + (idx / (points.length - 1)) * plotW;

    const minPts = points.map((p, i) => `${toX(i).toFixed(1)},${toY(p.minPrice).toFixed(1)}`).join(' ');
    const avgPts = points.map((p, i) => `${toX(i).toFixed(1)},${toY(p.avgPrice).toFixed(1)}`).join(' ');
    const maxPts = points.map((p, i) => `${toX(i).toFixed(1)},${toY(p.maxPrice).toFixed(1)}`).join(' ');

    const lastIdx = points.length - 1;
    const lastX = toX(lastIdx);
    const lastAvgY = toY(points[lastIdx].avgPrice);
    const estX = CHART_W - PAD_X - 4;
    const estMidY = estimate ? toY(estimate.midEst) : lastAvgY;
    const estTopY = estimate ? toY(estimate.maxEst) : lastAvgY;
    const estBotY = estimate ? toY(estimate.minEst) : lastAvgY;

    return {
      minVal,
      maxVal,
      minPts,
      avgPts,
      maxPts,
      lastX,
      lastAvgY,
      estX,
      estMidY,
      estTopY,
      estBotY,
      dots: points.map((p, i) => ({ x: toX(i), y: toY(p.avgPrice) })),
    };
  }, [points, estimate]);

  const trendMeta =
    estimate?.trend === 'UP'
      ? { label: `Likely Firm (+${estimate.changePct}%)`, color: '#16a34a', bg: isDark ? 'rgba(22,163,74,0.18)' : '#dcfce7', icon: 'trending-up' as const }
      : estimate?.trend === 'DOWN'
        ? { label: `Softening (${estimate.changePct}%)`, color: '#dc2626', bg: isDark ? 'rgba(220,38,38,0.18)' : '#fee2e2', icon: 'trending-down' as const }
        : { label: 'Stable Trend', color: '#2563eb', bg: isDark ? 'rgba(37,99,235,0.18)' : '#dbeafe', icon: 'remove-outline' as const };

  return (
    <View
      style={[
        styles.wrap,
        {
          backgroundColor: isDark ? innerBg : '#f8fafc',
          borderColor: isDark ? cardBorder : '#e2e8f0',
        },
      ]}
    >
      {/* Header + 7D / 30D / 90D Pills */}
      <View style={styles.topRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: textColor }]}>📈 Price Trend & 7-Day Estimate</Text>
          <Text style={[styles.sub, { color: subTextColor }]}>
            Last {days} days · Per {unit}
          </Text>
        </View>
        <View style={styles.pillsRow}>
          {([7, 30, 90] as const).map((d) => {
            const active = days === d;
            return (
              <TouchableOpacity
                key={d}
                onPress={() => setDays(d)}
                style={[
                  styles.rangePill,
                  {
                    backgroundColor: active ? '#2563eb' : (isDark ? 'rgba(255,255,255,0.06)' : '#ffffff'),
                    borderColor: active ? '#2563eb' : (isDark ? cardBorder : '#cbd5e1'),
                  },
                ]}
              >
                <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: active ? '#ffffff' : textColor }}>
                  {d}D
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Legend */}
      <View style={styles.legendRow}>
        <Text style={[styles.legendItem, { color: '#dc2626' }]}>● Min</Text>
        <Text style={[styles.legendItem, { color: '#2563eb' }]}>● Avg</Text>
        <Text style={[styles.legendItem, { color: '#16a34a' }]}>● Max</Text>
        <Text style={[styles.legendItem, { color: '#7c3aed' }]}>┄ 7D Est.</Text>
      </View>

      {isLoading ? (
        <ActivityIndicator color="#2563eb" style={{ marginVertical: 24 }} />
      ) : !chartCoords ? (
        <Text style={{ fontSize: 11.5, color: subTextColor, textAlign: 'center', paddingVertical: 16 }}>
          Not enough historical data for this crop yet.
        </Text>
      ) : (
        <View style={{ alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', width: '100%', paddingHorizontal: 4 }}>
            <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#16a34a' }}>
              High: {formatInr(chartCoords.maxVal)}
            </Text>
            <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#dc2626' }}>
              Low: {formatInr(chartCoords.minVal)}
            </Text>
          </View>
          <Svg width="100%" height={CHART_H} viewBox={`0 0 ${CHART_W} ${CHART_H}`}>
            {/* Subtle horizontal grid */}
            <Line x1={PAD_X} y1={PAD_Y} x2={CHART_W - PAD_X} y2={PAD_Y} stroke={isDark ? '#334155' : '#e2e8f0'} strokeWidth="1" />
            <Line x1={PAD_X} y1={CHART_H / 2} x2={CHART_W - PAD_X} y2={CHART_H / 2} stroke={isDark ? '#334155' : '#e2e8f0'} strokeDasharray="3,3" strokeWidth="1" />
            <Line x1={PAD_X} y1={CHART_H - PAD_Y} x2={CHART_W - PAD_X} y2={CHART_H - PAD_Y} stroke={isDark ? '#334155' : '#e2e8f0'} strokeWidth="1" />

            {/* 7-Day Estimate Shaded Band */}
            {estimate ? (
              <Rect
                x={chartCoords.lastX}
                y={Math.min(chartCoords.estTopY, chartCoords.estBotY)}
                width={Math.max(8, chartCoords.estX - chartCoords.lastX)}
                height={Math.max(6, Math.abs(chartCoords.estBotY - chartCoords.estTopY))}
                fill="rgba(124, 58, 237, 0.14)"
                rx={4}
              />
            ) : null}

            {/* Min (Red), Max (Green), Avg (Blue) lines */}
            {points.length > 1 ? (
              <>
                <Polyline points={chartCoords.minPts} fill="none" stroke="#dc2626" strokeWidth="1.6" strokeOpacity={0.85} />
                <Polyline points={chartCoords.maxPts} fill="none" stroke="#16a34a" strokeWidth="1.6" strokeOpacity={0.85} />
                <Polyline points={chartCoords.avgPts} fill="none" stroke="#2563eb" strokeWidth="2.4" />
              </>
            ) : null}

            {/* Dashed projection to 7D estimate */}
            {estimate ? (
              <Line
                x1={chartCoords.lastX}
                y1={chartCoords.lastAvgY}
                x2={chartCoords.estX}
                y2={chartCoords.estMidY}
                stroke="#7c3aed"
                strokeWidth="2"
                strokeDasharray="4,3"
              />
            ) : null}

            {chartCoords.dots.map((d, i) => (
              <Circle key={i} cx={d.x} cy={d.y} r={points.length <= 10 ? 3 : 2} fill="#2563eb" />
            ))}
            {estimate ? <Circle cx={chartCoords.estX} cy={chartCoords.estMidY} r={3.5} fill="#7c3aed" /> : null}
          </Svg>
        </View>
      )}

      {/* 7-Day Indicative Estimate Box */}
      {estimate ? (
        <View
          style={[
            styles.estCard,
            {
              backgroundColor: isDark ? 'rgba(124, 58, 237, 0.12)' : '#f5f3ff',
              borderColor: isDark ? 'rgba(167, 139, 250, 0.3)' : '#ddd6fe',
            },
          ]}
        >
          <View style={styles.topRow}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 10.5, fontFamily: FONT.extraBold, color: isDark ? '#c4b5fd' : '#6d28d9' }}>
                NEXT 7 DAYS INDICATIVE ESTIMATE
              </Text>
              <Text style={{ fontSize: 14, fontFamily: FONT.extraBold, color: textColor, marginTop: 2 }}>
                {formatInr(estimate.minEst)} – {formatInr(estimate.maxEst)}
              </Text>
            </View>
            <View style={[styles.trendBadge, { backgroundColor: trendMeta.bg }]}>
              <Ionicons name={trendMeta.icon} size={13} color={trendMeta.color} />
              <Text style={{ fontSize: 10.5, fontFamily: FONT.extraBold, color: trendMeta.color }}>
                {trendMeta.label}
              </Text>
            </View>
          </View>
          <Text style={{ fontSize: 10, fontFamily: FONT.medium, color: subTextColor, marginTop: 4 }}>
            Indicative estimate based on recent mandi trends. Actual auction prices may vary with arrivals and weather.
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 10,
    gap: 6,
    marginBottom: 10,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    fontSize: 12.5,
    fontFamily: FONT.extraBold,
  },
  sub: {
    fontSize: 10.5,
    fontFamily: FONT.medium,
  },
  pillsRow: {
    flexDirection: 'row',
    gap: 4,
  },
  rangePill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  legendRow: {
    flexDirection: 'row',
    gap: 12,
    flexWrap: 'wrap',
  },
  legendItem: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
  },
  estCard: {
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    padding: 8,
  },
  trendBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
});
