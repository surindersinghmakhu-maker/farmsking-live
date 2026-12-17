import * as ImagePicker from 'expo-image-picker';
import { apiClient } from '@/src/api/client';

export interface PlantAiIdentificationResult {
  uri: string;
  commonName: string;
  species: string;
  confidenceScore: number;
  healthNote?: string;
}

/**
 * Splits "Pothos / Money Plant (Epipremnum aureum)" into commonName and species.
 */
function parseIdentifiedPlantName(rawCropName: string): { commonName: string; species: string } {
  const cleaned = String(rawCropName || '').trim();
  if (!cleaned || cleaned.toLowerCase().includes('unidentified') || cleaned.toLowerCase().includes('domestic houseplant / ornamental')) {
    return { commonName: '', species: '' };
  }
  const match = cleaned.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
  if (match) {
    return {
      commonName: match[1].trim(),
      species: match[2].trim(),
    };
  }
  return { commonName: cleaned, species: '' };
}

/**
 * Picks or captures a plant photo and identifies the plant using AI (/ai-chat/diagnose-leaf).
 */
export async function scanPlantPhotoWithAi(
  source: 'camera' | 'gallery',
): Promise<PlantAiIdentificationResult | null> {
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      throw new Error('CAMERA_PERMISSION_DENIED');
    }
  } else {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      throw new Error('GALLERY_PERMISSION_DENIED');
    }
  }

  const pickerOpts: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.7,
    base64: true,
  };

  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(pickerOpts)
      : await ImagePicker.launchImageLibraryAsync(pickerOpts);

  if (result.canceled || !result.assets?.[0]) {
    return null;
  }

  const asset = result.assets[0];
  const base64Data = asset.base64
    ? `data:${asset.mimeType || 'image/jpeg'};base64,${asset.base64}`
    : asset.uri;

  const { data } = await apiClient.post('/ai-chat/diagnose-leaf', {
    imageBase64: base64Data,
    plantMode: 'GARDEN',
  });

  const { commonName, species } = parseIdentifiedPlantName(data?.cropName || '');
  return {
    uri: asset.uri,
    commonName,
    species,
    confidenceScore: Number(data?.confidenceScore ?? 90),
    healthNote: data?.diseaseName && data?.category !== 'HEALTHY' ? String(data.diseaseName) : undefined,
  };
}

/**
 * Identifies a plant from an already-captured/uploaded local image URI or data URL.
 */
export async function scanExistingPlantPhoto(uri: string): Promise<Omit<PlantAiIdentificationResult, 'uri'>> {
  let imageBase64 = uri;
  if (!uri.startsWith('data:')) {
    const res = await fetch(uri);
    const blob = await res.blob();
    imageBase64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || uri));
      reader.onerror = () => reject(new Error('IMAGE_READ_FAILED'));
      reader.readAsDataURL(blob);
    });
  }
  const { data } = await apiClient.post('/ai-chat/diagnose-leaf', {
    imageBase64,
    plantMode: 'GARDEN',
  });
  const { commonName, species } = parseIdentifiedPlantName(data?.cropName || '');
  return {
    commonName,
    species,
    confidenceScore: Number(data?.confidenceScore ?? 90),
    healthNote: data?.diseaseName && data?.category !== 'HEALTHY' ? String(data.diseaseName) : undefined,
  };
}
