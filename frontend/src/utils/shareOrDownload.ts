import { Platform, Share } from 'react-native';
import * as Sharing from 'expo-sharing';

/**
 * Downloads a local/captured file on Web or opens the native Share/Save sheet on Mobile
 * so users can save bills/images to Gallery/Files or share to WhatsApp, Gmail, Telegram, etc.
 */
export async function shareOrDownloadFile(
  uri: string,
  fileName: string,
  mimeType = 'image/jpeg',
  dialogTitle?: string,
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

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(uri, {
      mimeType,
      dialogTitle: dialogTitle || `Share / Save ${fileName}`,
      UTI: mimeType === 'application/pdf' ? 'com.adobe.pdf' : 'public.jpeg',
    });
  } else {
    await Share.share({
      title: dialogTitle || fileName,
      message: `${dialogTitle || fileName}\n${uri}`,
      url: uri,
    });
  }
}
