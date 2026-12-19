import React from 'react';
import { FlexWidget, TextWidget } from 'react-native-android-widget';
import type { CropRateSummary } from '@/src/api/marketRates.api';

interface FarmsKingCropsPriceWidgetProps {
  rates: CropRateSummary[];
  stateName?: string | null;
  updatedAtText?: string;
  isLoading?: boolean;
}

function formatWidgetPrice(val: number | null | undefined): string {
  if (val == null || isNaN(val) || val <= 0) return '-';
  return `₹${Math.round(val).toLocaleString('en-IN')}`;
}

export function FarmsKingCropsPriceWidget({
  rates,
  stateName,
  updatedAtText = 'Just now',
  isLoading = false,
}: FarmsKingCropsPriceWidgetProps) {
  const visibleRates = (rates || []).slice(0, 4);

  return (
    <FlexWidget
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: '#090e17',
        borderRadius: 18,
        padding: 12,
        borderWidth: 1,
        borderColor: '#1e293b',
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
      clickAction="OPEN_URI"
      clickActionData={{ uri: 'farmsking:///(user)/(tabs)' }}
    >
      {/* Header Row: Brand + Live Pill + Refresh Button */}
      <FlexWidget
        style={{
          width: 'match_parent',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 8,
        }}
      >
        <FlexWidget
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            flexGap: 6,
          }}
          clickAction="OPEN_URI"
          clickActionData={{ uri: 'farmsking:///(user)/(tabs)' }}
        >
          <TextWidget
            text="FarmsKing"
            style={{
              fontSize: 14,
              fontWeight: 'bold',
              color: '#4ade80',
            }}
          />
          <TextWidget
            text="• Crops Price (24h)"
            style={{
              fontSize: 12,
              fontWeight: '600',
              color: '#f8fafc',
            }}
          />
        </FlexWidget>

        <FlexWidget
          style={{
            backgroundColor: '#16a34a',
            paddingHorizontal: 10,
            paddingVertical: 5,
            borderRadius: 12,
          }}
          clickAction="REFRESH_RATES"
          accessibilityLabel="Refresh live crops price"
        >
          <TextWidget
            text={isLoading ? '...' : '↻ Refresh'}
            style={{
              fontSize: 11,
              fontWeight: 'bold',
              color: '#ffffff',
            }}
          />
        </FlexWidget>
      </FlexWidget>

      {/* Column Headers */}
      <FlexWidget
        style={{
          width: 'match_parent',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingBottom: 4,
          borderBottomWidth: 1,
          borderBottomColor: '#1e293b',
        }}
      >
        <TextWidget
          text="CROP"
          style={{
            fontSize: 10,
            fontWeight: 'bold',
            color: '#94a3b8',
            width: 110,
          }}
        />
        <TextWidget
          text={stateName ? stateName.toUpperCase() : 'STATE AVG'}
          style={{
            fontSize: 10,
            fontWeight: 'bold',
            color: '#94a3b8',
          }}
        />
        <TextWidget
          text="NATIONAL"
          style={{
            fontSize: 10,
            fontWeight: 'bold',
            color: '#94a3b8',
          }}
        />
      </FlexWidget>

      {/* Crop Price Rows */}
      <FlexWidget
        style={{
          width: 'match_parent',
          flex: 1,
          flexDirection: 'column',
          justifyContent: 'center',
          flexGap: 5,
          paddingVertical: 4,
        }}
      >
        {visibleRates.length === 0 ? (
          <FlexWidget
            style={{
              width: 'match_parent',
              alignItems: 'center',
              justifyContent: 'center',
              paddingVertical: 10,
            }}
          >
            <TextWidget
              text="Tap to open FarmsKing & view live 24h crops price"
              style={{
                fontSize: 12,
                color: '#cbd5e1',
                textAlign: 'center',
              }}
            />
          </FlexWidget>
        ) : (
          visibleRates.map((item, idx) => (
            <FlexWidget
              key={`${item.cropName}_${idx}`}
              style={{
                width: 'match_parent',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: '#0f172a',
                borderRadius: 8,
                paddingHorizontal: 8,
                paddingVertical: 5,
              }}
            >
              <TextWidget
                text={`${item.cropName} (${item.unit || 'KG'})`}
                style={{
                  fontSize: 12,
                  fontWeight: 'bold',
                  color: '#f8fafc',
                  width: 110,
                }}
                maxLines={1}
              />
              <TextWidget
                text={formatWidgetPrice(item.localAvgRate)}
                style={{
                  fontSize: 12,
                  fontWeight: 'bold',
                  color: '#4ade80',
                }}
              />
              <TextWidget
                text={formatWidgetPrice(item.nationalAvgRate)}
                style={{
                  fontSize: 12,
                  fontWeight: 'bold',
                  color: '#38bdf8',
                }}
              />
            </FlexWidget>
          ))
        )}
      </FlexWidget>

      {/* Footer: Updated Time + Deep Link Hint */}
      <FlexWidget
        style={{
          width: 'match_parent',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingTop: 4,
          borderTopWidth: 1,
          borderTopColor: '#1e293b',
        }}
      >
        <TextWidget
          text={`Updated: ${updatedAtText}`}
          style={{
            fontSize: 10,
            color: '#94a3b8',
          }}
        />
        <TextWidget
          text="Tap to open FarmsKing →"
          style={{
            fontSize: 10,
            fontWeight: 'bold',
            color: '#fbbf24',
          }}
        />
      </FlexWidget>
    </FlexWidget>
  );
}
