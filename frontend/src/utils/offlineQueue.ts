import { Platform } from 'react-native';
import * as Storage from '../lib/storage';
import { showAppToast } from '../components/GlobalToastHost';

const QUEUE_STORAGE_KEY = 'farmsking_offline_sync_queue_v1';
const URL_MAP_STORAGE_KEY = 'farmsking_offline_url_map_v1';
const IDB_NAME = 'farmsking_offline_media_db';
const IDB_STORE = 'media_blobs';

function openMediaIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

export async function getBlobFromIdb(idbUri: string): Promise<Blob | null> {
  if (Platform.OS !== 'web' || !idbUri.startsWith('idb://')) return null;
  const key = idbUri.slice(6);
  try {
    const db = await openMediaIdb();
    return await new Promise<Blob | null>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function deleteBlobFromIdb(idbUri: string): Promise<void> {
  if (Platform.OS !== 'web' || !idbUri.startsWith('idb://')) return;
  const key = idbUri.slice(6);
  try {
    const db = await openMediaIdb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}

export type OfflineQueueItem =
  | {
      id: string;
      type: 'MEDIA_PHOTO';
      localUri: string;
      createdAt: number;
    }
  | {
      id: string;
      type: 'MEDIA_CROP';
      localUri: string;
      cropMediaOptions: {
        cropId?: string;
        mediaType: 'IMAGE' | 'VIDEO' | 'AUDIO';
        filenamePrefix: string;
        sourceType?: 'LIVE' | 'UPLOADED';
      };
      createdAt: number;
    }
  | {
      id: string;
      type: 'API_MUTATION';
      method: 'POST' | 'PATCH' | 'PUT';
      url: string;
      data?: any;
      createdAt: number;
    };

type Listener = (count: number, isSyncing: boolean) => void;
const listeners = new Set<Listener>();
let cachedCount = 0;
let isFlushing = false;

function notifyListeners() {
  listeners.forEach((fn) => {
    try {
      fn(cachedCount, isFlushing);
    } catch {
      // ignore listener errors
    }
  });
}

export function subscribeOfflineQueue(listener: Listener): () => void {
  listeners.add(listener);
  listener(cachedCount, isFlushing);
  return () => {
    listeners.delete(listener);
  };
}

export async function getOfflineQueue(): Promise<OfflineQueueItem[]> {
  try {
    const raw = await Storage.getItemAsync(QUEUE_STORAGE_KEY);
    if (!raw) {
      cachedCount = 0;
      return [];
    }
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? (parsed as OfflineQueueItem[]) : [];
    cachedCount = list.length;
    return list;
  } catch {
    return [];
  }
}

async function saveOfflineQueue(list: OfflineQueueItem[]): Promise<void> {
  cachedCount = list.length;
  try {
    if (list.length === 0) {
      await Storage.deleteItemAsync(QUEUE_STORAGE_KEY);
    } else {
      await Storage.setItemAsync(QUEUE_STORAGE_KEY, JSON.stringify(list));
    }
  } catch {
    // ignore storage quota errors
  }
  notifyListeners();
}

async function getUrlMap(): Promise<Record<string, string>> {
  try {
    const raw = await Storage.getItemAsync(URL_MAP_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

async function saveUrlMap(map: Record<string, string>): Promise<void> {
  try {
    const keys = Object.keys(map);
    if (keys.length === 0) {
      await Storage.deleteItemAsync(URL_MAP_STORAGE_KEY);
    } else {
      // Keep only the most recent 100 mappings
      const trimmed: Record<string, string> = {};
      keys.slice(-100).forEach((k) => {
        trimmed[k] = map[k];
      });
      await Storage.setItemAsync(URL_MAP_STORAGE_KEY, JSON.stringify(trimmed));
    }
  } catch {
    // ignore
  }
}

/** True when an Axios/fetch error indicates offline, weak field signal, or gateway timeout. */
export function isNetworkOrOfflineError(error: any): boolean {
  if (!error) return false;
  if (error?.config?.headers?.['x-skip-offline-queue']) return false;
  const code = String(error?.code || '').toUpperCase();
  const msg = String(error?.message || '').toLowerCase();
  const status = error?.response?.status;

  if (!error?.response) {
    return (
      code === 'ERR_NETWORK' ||
      code === 'ECONNABORTED' ||
      code === 'ETIMEDOUT' ||
      msg.includes('network error') ||
      msg.includes('timeout') ||
      msg.includes('failed to fetch') ||
      msg.includes('network request failed')
    );
  }
  return status === 502 || status === 503 || status === 504;
}

const QUEUEABLE_PATH_PREFIXES = [
  '/crops',
  '/crop-gallery',
  '/crop-problems',
  '/expenses',
  '/labour',
  '/parties',
  '/sale-bills',
  '/sales',
  '/farms',
  '/plots',
  '/spray-schedules',
  '/crop-activity-schedules',
  '/gardens',
];

const BLOCKED_PATH_PREFIXES = [
  '/auth',
  '/payments',
  '/farmer-plan-payments',
  '/plan-payments',
  '/orders',
  '/health',
];

export function shouldQueueApiRequest(method?: string, url?: string): boolean {
  const m = (method || '').toUpperCase();
  if (m !== 'POST' && m !== 'PATCH' && m !== 'PUT') return false;
  const cleanUrl = (url || '').toLowerCase();
  if (!cleanUrl) return false;
  if (BLOCKED_PATH_PREFIXES.some((p) => cleanUrl.includes(p))) return false;
  return QUEUEABLE_PATH_PREFIXES.some((p) => cleanUrl.includes(p));
}

async function persistWebBlobIfNeeded(uri: string): Promise<string> {
  if (Platform.OS !== 'web' || !uri.startsWith('blob:')) return uri;
  try {
    const res = await fetch(uri);
    const blob = await res.blob();
    // Store large blobs (e.g. 10-50MB videos) in IndexedDB so localStorage quota is never exceeded
    if (typeof indexedDB !== 'undefined') {
      try {
        const key = `media_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const db = await openMediaIdb();
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(IDB_STORE, 'readwrite');
          tx.objectStore(IDB_STORE).put(blob, key);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
        return `idb://${key}`;
      } catch {
        // Fallback to FileReader for small blobs if IndexedDB fails
      }
    }
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        resolve(typeof reader.result === 'string' ? reader.result : uri);
      };
      reader.onerror = () => resolve(uri);
      reader.readAsDataURL(blob);
    });
  } catch {
    return uri;
  }
}

export async function enqueueOfflineMedia(params: {
  type: 'MEDIA_PHOTO' | 'MEDIA_CROP';
  localUri: string;
  cropMediaOptions?: {
    cropId?: string;
    mediaType: 'IMAGE' | 'VIDEO' | 'AUDIO';
    filenamePrefix: string;
    sourceType?: 'LIVE' | 'UPLOADED';
  };
}): Promise<string> {
  const persistedUri = await persistWebBlobIfNeeded(params.localUri);
  const list = await getOfflineQueue();
  const id = `off_media_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  if (params.type === 'MEDIA_PHOTO') {
    list.push({ id, type: 'MEDIA_PHOTO', localUri: persistedUri, createdAt: Date.now() });
  } else {
    list.push({
      id,
      type: 'MEDIA_CROP',
      localUri: persistedUri,
      cropMediaOptions: params.cropMediaOptions!,
      createdAt: Date.now(),
    });
  }

  await saveOfflineQueue(list);
  showAppToast('📶 Low network: Media saved on device. Will auto-upload when online!', 'info');
  return persistedUri;
}

export async function enqueueOfflineApiMutation(params: {
  method: 'POST' | 'PATCH' | 'PUT';
  url: string;
  data?: any;
}): Promise<OfflineQueueItem> {
  const list = await getOfflineQueue();
  const item: OfflineQueueItem = {
    id: `off_api_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    type: 'API_MUTATION',
    method: params.method,
    url: params.url,
    data: params.data,
    createdAt: Date.now(),
  };
  list.push(item);
  await saveOfflineQueue(list);
  showAppToast('📶 Low network: Entry saved on device. Will auto-upload when online!', 'info');
  return item;
}

function replacePendingUrlsDeep(value: any, urlMap: Record<string, string>): any {
  if (typeof value === 'string') {
    return urlMap[value] || value;
  }
  if (Array.isArray(value)) {
    return value.map((v) => replacePendingUrlsDeep(v, urlMap));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = replacePendingUrlsDeep(v, urlMap);
    }
    return out;
  }
  return value;
}

export async function flushOfflineQueue(options?: {
  onSynced?: () => void;
  silent?: boolean;
}): Promise<{ syncedCount: number; remainingCount: number }> {
  if (isFlushing) {
    return { syncedCount: 0, remainingCount: cachedCount };
  }

  const queue = await getOfflineQueue();
  if (queue.length === 0) {
    return { syncedCount: 0, remainingCount: 0 };
  }

  isFlushing = true;
  notifyListeners();

  let syncedCount = 0;
  try {
    // Lazy-require to avoid circular import cycles with client.ts / uploads.api.ts / crop-media.ts
    const { apiClient } = require('../api/client');
    const { uploadPhoto } = require('../api/uploads.api');
    const { uploadSingleCropMedia } = require('./crop-media');

    // Quick health check before attempting uploads
    try {
      await apiClient.get('/health', {
        timeout: 4500,
        headers: { 'x-skip-offline-queue': '1' },
      });
    } catch {
      return { syncedCount: 0, remainingCount: queue.length };
    }

    const urlMap = await getUrlMap();
    const remaining: OfflineQueueItem[] = [];
    let abortedDueToNetwork = false;

    for (let i = 0; i < queue.length; i++) {
      const item = queue[i];
      if (abortedDueToNetwork) {
        remaining.push(item);
        continue;
      }

      try {
        if (item.type === 'MEDIA_PHOTO') {
          const res = await uploadPhoto(item.localUri, { skipOfflineQueue: true });
          if (res?.fileUrl) {
            urlMap[item.localUri] = res.fileUrl;
          }
          syncedCount++;
        } else if (item.type === 'MEDIA_CROP') {
          const serverUrl = await uploadSingleCropMedia(item.localUri, {
            ...item.cropMediaOptions,
            skipOfflineQueue: true,
          });
          if (serverUrl) {
            urlMap[item.localUri] = serverUrl;
          }
          await deleteBlobFromIdb(item.localUri);
          syncedCount++;
        } else if (item.type === 'API_MUTATION') {
          const resolvedData = replacePendingUrlsDeep(item.data, urlMap);
          await apiClient.request({
            method: item.method,
            url: item.url,
            data: resolvedData,
            headers: { 'x-skip-offline-queue': '1' },
          });
          syncedCount++;
        }
      } catch (err: any) {
        if (isNetworkOrOfflineError({ ...err, config: undefined })) {
          // Network dropped mid-sync: stop and preserve remaining items
          abortedDueToNetwork = true;
          remaining.push(item);
        } else {
          // Non-network error (e.g. 4xx validation): drop bad item so queue doesn't stall
        }
      }
    }

    await saveUrlMap(urlMap);
    await saveOfflineQueue(remaining);

    if (syncedCount > 0) {
      options?.onSynced?.();
      if (!options?.silent) {
        showAppToast(`✅ Back online! Synced ${syncedCount} saved item(s) to cloud.`, 'success');
      }
    }

    return { syncedCount, remainingCount: remaining.length };
  } finally {
    isFlushing = false;
    notifyListeners();
  }
}
