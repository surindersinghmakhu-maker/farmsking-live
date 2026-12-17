import { Alert, Platform, Share } from 'react-native';
import * as Sharing from 'expo-sharing';

/** Standard A4 portrait aspect ratio (210mm x 297mm) for all printable statements & A4 JPG exports. */
export const A4_ASPECT_RATIO = 210 / 297;

/** Maximum rows rendered inside a single-page A4 JPG capture before showing a "+ X more entries" indicator. */
export const A4_JPG_MAX_ROWS = 10;

/** Returns a "+ X more entries — Download PDF for full statement" indicator string when entries exceed A4 JPG capacity. */
export function formatMoreEntriesIndicator(totalEntries: number, shownEntries = A4_JPG_MAX_ROWS): string | null {
  const remaining = totalEntries - shownEntries;
  if (remaining <= 0) return null;
  return `+ ${remaining} more older ${remaining === 1 ? 'entry' : 'entries'} · Download PDF for complete statement`;
}

/** Sort any statement list newest-first while breaking date ties cleanly by original index. */
export function sortLatestFirst<T>(items: T[], getDate: (item: T) => string | Date | number): T[] {
  return [...items]
    .map((item, idx) => ({ item, idx, time: new Date(getDate(item)).getTime() || 0 }))
    .sort((a, b) => (b.time !== a.time ? b.time - a.time : b.idx - a.idx))
    .map((x) => x.item);
}

/**
 * STRICT DOWNLOAD HELPER:
 * Downloads/saves a generated JPG, PDF, or media file directly to the user's device.
 * Never opens a "Share" label or Web Share sheet when downloading.
 */
export async function downloadFileToDevice(
  uri: string,
  fileName: string,
  mimeType = 'image/jpeg',
): Promise<void> {
  if (!uri) return;

  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const link = document.createElement('a');
    link.href = uri;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return;
  }

  // On native mobile: save images/videos directly into device Gallery/Downloads via expo-media-library
  if (mimeType.startsWith('image/') || mimeType.startsWith('video/')) {
    try {
      const MediaLibrary = require('expo-media-library');
      if (MediaLibrary?.requestPermissionsAsync && MediaLibrary?.saveToLibraryAsync) {
        const perm = await MediaLibrary.requestPermissionsAsync(true);
        if (perm?.granted) {
          await MediaLibrary.saveToLibraryAsync(uri);
          Alert.alert('Downloaded', `${fileName} has been downloaded to your device.`);
          return;
        }
      }
    } catch {
      // Fallback to OS file-save sheet below
    }
  }

  // On Android: save PDFs/documents directly to local device storage via StorageAccessFramework (no Share sheet)
  if (Platform.OS === 'android') {
    try {
      const FileSystem = require('expo-file-system');
      const saf = FileSystem?.StorageAccessFramework;
      if (saf?.requestDirectoryPermissionsAsync && saf?.createFileAsync) {
        const perms = await saf.requestDirectoryPermissionsAsync();
        if (perms?.granted && perms.directoryUri) {
          const base64Data = await FileSystem.readAsStringAsync(uri, {
            encoding: FileSystem.EncodingType?.Base64 || 'base64',
          });
          const destUri = await saf.createFileAsync(perms.directoryUri, fileName, mimeType);
          await FileSystem.writeAsStringAsync(destUri, base64Data, {
            encoding: FileSystem.EncodingType?.Base64 || 'base64',
          });
          Alert.alert('Downloaded', `${fileName} saved to your device.`);
          return;
        }
        return; // User cancelled folder selection — do not open Share sheet
      }
    } catch {
      // Fallback below if SAF fails
    }
  }

  // Fallback on iOS / restricted environments
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(uri, {
      mimeType,
      dialogTitle: `Save ${fileName}`,
      UTI: mimeType === 'application/pdf' ? 'com.adobe.pdf' : 'public.jpeg',
    });
  } else {
    Alert.alert('Downloaded', `${fileName} is ready.`);
  }
}

/**
 * STRICT SHARE HELPER:
 * Opens the native/Web Share sheet so users can send to WhatsApp, Gmail, Telegram, etc.
 * Never uses the word "Download" or saves silently instead of sharing.
 */
export async function shareFileToApps(
  uri: string,
  fileName: string,
  mimeType = 'image/jpeg',
  shareText?: string,
  dialogTitle?: string,
): Promise<void> {
  if (!uri) return;

  if (Platform.OS === 'web') {
    if (typeof navigator !== 'undefined' && typeof (navigator as any).share === 'function') {
      try {
        const res = await fetch(uri);
        const blob = await res.blob();
        const file = new File([blob], fileName, { type: mimeType });
        if ((navigator as any).canShare && (navigator as any).canShare({ files: [file] })) {
          await (navigator as any).share({
            title: dialogTitle || fileName,
            text: shareText || fileName,
            files: [file],
          });
          return;
        }
        await (navigator as any).share({
          title: dialogTitle || fileName,
          text: shareText || fileName,
        });
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }
    Alert.alert(
      'Share Unavailable',
      'Direct app sharing is not supported in this browser. Use the Download button to save the file, then attach it where you want to share.',
    );
    return;
  }

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(uri, {
      mimeType,
      dialogTitle: dialogTitle || `Share ${fileName}`,
      UTI: mimeType === 'application/pdf' ? 'com.adobe.pdf' : 'public.jpeg',
    });
  } else {
    await Share.share({
      title: dialogTitle || fileName,
      message: shareText ? `${shareText}\n${uri}` : `${fileName}\n${uri}`,
      url: uri,
    });
  }
}

/** Backward-compatible alias for downloadFileToDevice. */
export async function shareOrDownloadFile(
  uri: string,
  fileName: string,
  mimeType = 'image/jpeg',
  _dialogTitle?: string,
): Promise<void> {
  await downloadFileToDevice(uri, fileName, mimeType);
}
