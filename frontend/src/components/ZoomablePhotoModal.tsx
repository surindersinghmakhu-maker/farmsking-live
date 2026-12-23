import React, { useEffect, useState } from 'react';
import {
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FONT } from '@/constants/theme';

interface ZoomablePhotoModalProps {
  visible: boolean;
  uri: string | null;
  onClose: () => void;
  title?: string;
  inlineOverlay?: boolean;
}

const ZOOM_STEPS = [1, 1.5, 2, 2.5, 3, 4] as const;

/**
 * Cross-platform fullscreen photo viewer with interactive zoom (1x–4x) and 2D pan
 * so Crop Doctors can closely inspect leaf spots, pests, and plant symptoms on Web & Native.
 */
export function ZoomablePhotoModal({ visible, uri, onClose, title, inlineOverlay = false }: ZoomablePhotoModalProps) {
  const { width, height } = useWindowDimensions();
  const [zoomScale, setZoomScale] = useState<number>(1);

  useEffect(() => {
    if (visible) {
      setZoomScale(1);
    }
  }, [visible, uri]);

  const baseWidth = Math.min(width - 24, 860);
  const baseHeight = Math.max(280, height * 0.72);
  const zoomedWidth = Math.round(baseWidth * zoomScale);
  const zoomedHeight = Math.round(baseHeight * zoomScale);

  const zoomIn = () => {
    const next = ZOOM_STEPS.find((z) => z > zoomScale);
    if (next) setZoomScale(next);
  };

  const zoomOut = () => {
    const prev = [...ZOOM_STEPS].reverse().find((z) => z < zoomScale);
    if (prev) setZoomScale(prev);
  };

  const handleTapImage = () => {
    if (zoomScale === 1) setZoomScale(2);
    else if (zoomScale < 3) setZoomScale(3);
    else setZoomScale(1);
  };

  const content = (
    <View
      style={
        inlineOverlay
          ? { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 9999, backgroundColor: 'rgba(2, 6, 23, 0.96)' }
          : { flex: 1, backgroundColor: 'rgba(2, 6, 23, 0.96)' }
      }
    >
        {/* Top Controls Bar */}
        <View
          style={{
            paddingTop: Platform.OS === 'ios' ? 50 : 20,
            paddingHorizontal: 16,
            paddingBottom: 10,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            zIndex: 20,
          }}
        >
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: '#ffffff' }} numberOfLines={1}>
              {title || 'Crop Photo Inspection'}
            </Text>
            <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: '#94a3b8', marginTop: 1 }} numberOfLines={1}>
              Tap photo or use +/- to zoom · Drag to pan
            </Text>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <TouchableOpacity
              onPress={zoomOut}
              disabled={zoomScale <= 1}
              style={{
                width: 34,
                height: 34,
                borderRadius: 17,
                backgroundColor: zoomScale <= 1 ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.2)',
                alignItems: 'center',
                justifyContent: 'center',
                opacity: zoomScale <= 1 ? 0.45 : 1,
              }}
              accessibilityLabel="Zoom out"
            >
              <Ionicons name="remove" size={18} color="#ffffff" />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setZoomScale(1)}
              style={{
                paddingHorizontal: 10,
                height: 34,
                borderRadius: 17,
                backgroundColor: zoomScale > 1 ? '#16a34a' : 'rgba(255,255,255,0.16)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ fontSize: 11.5, fontFamily: FONT.extraBold, color: '#ffffff' }}>
                {zoomScale}x
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={zoomIn}
              disabled={zoomScale >= 4}
              style={{
                width: 34,
                height: 34,
                borderRadius: 17,
                backgroundColor: zoomScale >= 4 ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.2)',
                alignItems: 'center',
                justifyContent: 'center',
                opacity: zoomScale >= 4 ? 0.45 : 1,
              }}
              accessibilityLabel="Zoom in"
            >
              <Ionicons name="add" size={18} color="#ffffff" />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={onClose}
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: 'rgba(239, 68, 68, 0.85)',
                alignItems: 'center',
                justifyContent: 'center',
                marginLeft: 4,
              }}
              accessibilityLabel="Close photo viewer"
            >
              <Ionicons name="close" size={20} color="#ffffff" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Zoomable & Pannable Viewport */}
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          {uri ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={zoomScale > 1}
              bounces={false}
              contentContainerStyle={{
                flexGrow: 1,
                justifyContent: 'center',
                alignItems: 'center',
                minWidth: width,
              }}
            >
              <ScrollView
                showsVerticalScrollIndicator={zoomScale > 1}
                bounces={false}
                maximumZoomScale={4}
                minimumZoomScale={1}
                centerContent
                contentContainerStyle={{
                  flexGrow: 1,
                  justifyContent: 'center',
                  alignItems: 'center',
                  minHeight: baseHeight,
                  padding: 12,
                }}
              >
                <Pressable onPress={handleTapImage}>
                  <Image
                    source={{ uri }}
                    style={{ width: zoomedWidth, height: zoomedHeight }}
                    resizeMode="contain"
                  />
                </Pressable>
              </ScrollView>
            </ScrollView>
          ) : null}
        </View>
      </View>
  );

  if (inlineOverlay) {
    return visible ? content : null;
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      {content}
    </Modal>
  );
}
