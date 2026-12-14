import { Platform } from 'react-native';

const webTimerMap = new Map<string, ReturnType<typeof setTimeout>>();
const nativeNotifMap = new Map<string, string>();

/**
 * Parses a "HH:mm" time string and combines it with an optional YYYY-MM-DD date.
 */
function buildTriggerDate(dateIso?: string, timeHHmm = '07:30'): Date {
  const [hhRaw, mmRaw] = timeHHmm.split(':');
  const hh = Math.min(23, Math.max(0, Number(hhRaw) || 7));
  const mm = Math.min(59, Math.max(0, Number(mmRaw) || 30));

  const target = dateIso ? new Date(`${dateIso.slice(0, 10)}T00:00:00`) : new Date();
  if (Number.isNaN(target.getTime())) {
    const fallback = new Date();
    fallback.setHours(hh, mm, 0, 0);
    return fallback;
  }
  target.setHours(hh, mm, 0, 0);
  if (target.getTime() <= Date.now()) {
    // Schedule 1 minute from now if the chosen time already passed today
    return new Date(Date.now() + 60 * 1000);
  }
  return target;
}

export async function scheduleCareTaskReminder(params: {
  taskId: string;
  title: string;
  plantingName: string;
  dateIso?: string;
  timeHHmm?: string;
}): Promise<boolean> {
  const { taskId, title, plantingName, dateIso, timeHHmm = '07:30' } = params;
  await cancelCareTaskReminder(taskId);

  const triggerDate = buildTriggerDate(dateIso, timeHHmm);
  const body = `${plantingName}: ${title}`;

  if (Platform.OS === 'web') {
    if (typeof window === 'undefined' || !('Notification' in window)) return false;
    try {
      let permission = window.Notification.permission;
      if (permission === 'default') {
        permission = await window.Notification.requestPermission();
      }
      if (permission !== 'granted') return false;
      const delayMs = Math.min(Math.max(triggerDate.getTime() - Date.now(), 1000), 2147483000);
      const timer = setTimeout(() => {
        try {
          new window.Notification('FarmsKing Care Reminder', { body });
        } catch {}
        webTimerMap.delete(taskId);
      }, delayMs);
      webTimerMap.set(taskId, timer);
      return true;
    } catch {
      return false;
    }
  }

  try {
    const Notifications = await import('expo-notifications');
    const perms = await Notifications.getPermissionsAsync();
    let status = perms.status;
    if (status !== 'granted') {
      const requested = await Notifications.requestPermissionsAsync();
      status = requested.status;
    }
    if (status !== 'granted') return false;

    const secondsFromNow = Math.max(1, Math.round((triggerDate.getTime() - Date.now()) / 1000));
    const notifId = await Notifications.scheduleNotificationAsync({
      content: {
        title: 'FarmsKing Care Reminder',
        body,
        sound: true,
        data: { taskId, source: 'garden_care' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: secondsFromNow,
      },
    });
    nativeNotifMap.set(taskId, notifId);
    return true;
  } catch {
    return false;
  }
}

export async function cancelCareTaskReminder(taskId: string): Promise<void> {
  if (Platform.OS === 'web') {
    const existing = webTimerMap.get(taskId);
    if (existing) {
      clearTimeout(existing);
      webTimerMap.delete(taskId);
    }
    return;
  }
  const existingId = nativeNotifMap.get(taskId);
  if (existingId) {
    try {
      const Notifications = await import('expo-notifications');
      await Notifications.cancelScheduledNotificationAsync(existingId);
    } catch {}
    nativeNotifMap.delete(taskId);
  }
}
