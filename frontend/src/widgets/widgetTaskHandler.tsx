import React from 'react';
import { Platform } from 'react-native';
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { requestWidgetUpdate } from 'react-native-android-widget';
import { getMyCropRates } from '@/src/api/marketRates.api';
import { FarmsKingCropsPriceWidget } from './FarmsKingCropsPriceWidget';

export const FARMSKING_WIDGET_NAME = 'FarmsKingCropsPrice';

function formatNowTime(): string {
  try {
    return new Date().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return 'Just now';
  }
}

async function fetchAndBuildWidget() {
  const res = await getMyCropRates();
  return (
    <FarmsKingCropsPriceWidget
      rates={res?.rates || []}
      stateName={res?.state}
      updatedAtText={formatNowTime()}
    />
  );
}

export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  const { widgetAction, clickAction, renderWidget } = props;

  switch (widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED': {
      const element = await fetchAndBuildWidget();
      renderWidget(element);
      break;
    }

    case 'WIDGET_CLICK': {
      if (clickAction === 'REFRESH_RATES') {
        renderWidget(
          <FarmsKingCropsPriceWidget
            rates={[]}
            updatedAtText="Refreshing..."
            isLoading
          />
        );
        const element = await fetchAndBuildWidget();
        renderWidget(element);
      }
      break;
    }

    case 'WIDGET_DELETED':
    default:
      break;
  }
}

/**
 * Best-effort helper to push fresh Crops Price data to any pinned Android home screen widget.
 */
export async function refreshFarmsKingCropsWidget() {
  if (Platform.OS !== 'android') return;
  try {
    await requestWidgetUpdate({
      widgetName: FARMSKING_WIDGET_NAME,
      renderWidget: async () => fetchAndBuildWidget(),
    });
  } catch {
    // Ignore when no widget is pinned or running in Expo Go
  }
}
