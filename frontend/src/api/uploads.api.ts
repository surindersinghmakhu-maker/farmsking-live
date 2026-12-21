import { Platform } from 'react-native';
import { apiClient } from './client';
import { enqueueOfflineMedia, isNetworkOrOfflineError } from '../utils/offlineQueue';

export interface UploadResponse {
  id: string;
  fileUrl: string;
}

/** Uploads a device photo (from expo-image-picker) to the backend and returns its public URL. */
export async function uploadPhoto(
  localUri: string,
  opts?: { skipOfflineQueue?: boolean },
): Promise<UploadResponse> {
  const rawFilename = localUri.split('/').pop()?.split('?')[0] ?? `photo-${Date.now()}.jpg`;
  const match = /\.(\w+)$/.exec(rawFilename);
  const rawExt = match?.[1]?.toLowerCase() ?? '';
  const validExts = ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'ico', 'svg'];
  const ext = validExts.includes(rawExt) ? rawExt : 'jpg';
  const filename = rawFilename.replace(/\.\w+$/, '') + `.${ext}`;
  const mimeType =
    ext === 'png'
      ? 'image/png'
      : ext === 'webp'
      ? 'image/webp'
      : ext === 'ico'
      ? 'image/x-icon'
      : ext === 'svg'
      ? 'image/svg+xml'
      : 'image/jpeg';

  const formData = new FormData();
  if (Platform.OS === 'web') {
    // On web, expo-image-picker returns a blob:/data: URI — FormData needs a real Blob/File, not the
    // {uri,name,type} shape React Native's native FormData polyfill accepts.
    const response = await fetch(localUri);
    const blob = await response.blob();
    formData.append('file', blob, filename);
  } else {
    formData.append('file', {
      uri: localUri,
      name: filename,
      type: mimeType,
    } as unknown as Blob);
  }

  try {
    const { data } = await apiClient.post<UploadResponse>('/uploads', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
        ...(opts?.skipOfflineQueue ? { 'x-skip-offline-queue': '1' } : {}),
      },
    });
    return data;
  } catch (err) {
    if (!opts?.skipOfflineQueue && isNetworkOrOfflineError(err)) {
      const persistedUri = await enqueueOfflineMedia({
        type: 'MEDIA_PHOTO',
        localUri,
      });
      return { id: 'offline_pending', fileUrl: persistedUri };
    }
    throw err;
  }
}
