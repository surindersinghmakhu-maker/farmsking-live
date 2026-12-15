import { Platform } from 'react-native';

const webTimerMap = new Map<string, ReturnType<typeof setTimeout>>();
const nativeNotifMap = new Map<string, string>();
let lastSyncedDayIso: string | null = null;
let nativeHandlerConfigured = false;

const MORNING_ID = 'daily-garden-morning';
const EVENING_ID = 'daily-garden-evening';

/**
 * 60+ warm, joyful morning messages to brighten the gardener's day
 * and remind them of their beloved plants.
 */
export const MORNING_PLANT_MESSAGES: string[] = [
  'Good morning! Your lovely plants are waking up with fresh green energy—say hello to them today.',
  'Rise and shine! A quick morning smile with your beloved plants is the best way to start the day.',
  'Good morning! Your little green family grew a bit more overnight—go see what is new today.',
  'Fresh morning light is here! Spend two peaceful minutes with your favorite plants before the day begins.',
  'Good morning, Gardener! Your plants are glowing in the morning breeze and waiting for your visit.',
  'A cheerful morning to you! Every leaf in your garden is a quiet thank-you for your love and care.',
  'Good morning! Take a deep breath beside your beloved plants and enjoy the calm they bring.',
  'Sunlit greetings! Your potted friends are soaking up the morning rays—go admire their fresh leaves.',
  'Good morning! Even the smallest sprout in your garden is cheering you on for a wonderful day ahead.',
  'Happy morning! A quick glance at your green corner can lift your mood for the whole day.',
  'Good morning! Your garden looks brighter when you step out to greet your lovely plants.',
  'Morning joy! Check if a new bud, leaf, or tiny flower has opened to surprise you today.',
  'Good morning! Your beloved plants thrive on your kindness—enjoy a quiet moment together.',
  'Wake up to green happiness! Your terrace, balcony, or indoor plants are looking fresh this morning.',
  'Good morning! Nature is smiling right outside your door—take a moment to enjoy your plants.',
  'Bright morning wishes! Your care turns simple soil and seeds into living beauty every single day.',
  'Good morning! Let your lovely plants remind you how peaceful and steady growth can be.',
  'Hello morning! Your leafy companions are ready to share fresh oxygen and calm vibes with you.',
  'Good morning! Step into your garden with a warm cup of tea and enjoy your thriving greens.',
  'A lovely morning to you! Your favorite plants are stretching toward the sun—go say hi.',
  'Good morning! Little drops of care make big, happy blooms—your garden is proof of that.',
  'Sweet morning greetings! Check on your newest plant baby and celebrate its tiny new leaves.',
  'Good morning! Your green space is your personal sanctuary—spend a happy moment in it today.',
  'Morning sunshine! Your beloved plants are standing tall and bright thanks to your daily love.',
  'Good morning! Nothing beats the quiet happiness of seeing healthy green leaves first thing today.',
  'Rise with joy! Your garden is full of quiet life waiting to greet you this morning.',
  'Good morning! A gentle touch on the leaves and a warm look at your plants makes any morning better.',
  'Happy new day! Your indoor and outdoor plants are looking extra fresh in this morning air.',
  'Good morning! Every flower and leaf in your care adds a little magic to your home.',
  'Peaceful morning! Pause for a moment by your planters and soak in the natural calm.',
  'Good morning, Plant Lover! Your garden is your happy place—visit it for a quick smile today.',
  'Morning bliss! Watch how your beloved plants turn simple sunlight into pure beauty.',
  'Good morning! Your green friends never rush, yet they always grow—take inspiration from them today.',
  'Fresh start! Take a joyful walk past your pots and notice how vibrant your garden looks.',
  'Good morning! A healthy garden starts with a happy gardener—have a wonderful day ahead.',
  'Warm morning wishes! Your lovely plants are thriving under your thoughtful care.',
  'Good morning! See if any morning dew is sparkling on your favorite leaves right now.',
  'Hello, sunshine! Your plants are quietly thanking you for every drop of water and care.',
  'Good morning! Spend a peaceful minute admiring the colors and textures of your garden.',
  'Bright & green morning! Your home feels fresher and happier because of your beloved plants.',
  'Good morning! Notice the gentle progress on your plants—small steps lead to lush growth.',
  'Joyful morning! Your green corner is waiting to give you a calm, refreshing start today.',
  'Good morning! Touch the soil, admire the leaves, and carry that garden peace into your day.',
  'A fresh morning hello! Your lovely plants are looking lively and full of promise today.',
  'Good morning! Watching your own plants grow is one of life’s purest joys—enjoy it today.',
  'Sunny morning! Your garden family is doing great—give them a cheerful morning visit.',
  'Good morning! May your day be as bright and thriving as your favorite green plant.',
  'Gentle morning reminder: Your beloved plants are waiting to share a peaceful moment with you.',
  'Good morning! Take pride in every green leaf you have nurtured with patience and care.',
  'Happy morning! Step outside, breathe in the fresh air, and smile at your thriving plants.',
  'Good morning! Even a 60-second visit to your plants can bring calm and clarity to your day.',
  'Lovely morning! Your garden is growing stronger every day because you care so deeply.',
  'Good morning! Look closely at your plants today—there is always a new tiny leaf to discover.',
  'Morning cheer! Your green companions are ready to brighten your home and heart today.',
  'Good morning! Let the fresh green of your plants fill your morning with positive energy.',
  'Sweet morning! Your care has turned your space into a thriving little oasis.',
  'Good morning! Celebrate the quiet beauty of your plants before the busy day starts.',
  'Fresh morning vibes! Your beloved plants are soaking up the early light just for you.',
  'Good morning! A happy heart and a green thumb go hand in hand—enjoy your garden today.',
  'Wishing you a lush, joyful morning! Your lovely plants are glad to have you looking after them.',
];

/**
 * 60+ caring evening messages focused on gentle plant care,
 * watering checks, misting, and keeping plants healthy overnight.
 */
export const EVENING_PLANT_CARE_MESSAGES: string[] = [
  'Good evening! Check your plants’ soil—water gently only if the top inch feels dry to the touch.',
  'Evening plant care: Clear away any dry or fallen leaves so your pots stay clean and healthy.',
  'Good evening! As the sun sets, it is the best time to water thirsty plants without harsh evaporation.',
  'Evening care check: Peek under a few leaves to make sure your beloved plants are free from pests.',
  'Good evening! Give your indoor foliage a light misting if the air feels dry today.',
  'Evening garden time: Rotate your indoor pots a quarter-turn so all sides grow evenly tomorrow.',
  'Good evening! Gently loosen the top soil in your pots if it looks compacted so roots can breathe.',
  'Evening care reminder: Empty any standing water from pot saucers to keep plant roots happy.',
  'Good evening! Check your newly planted saplings and make sure they feel settled and hydrated.',
  'Evening plant love: Snip off faded flowers so your flowering plants put energy into fresh buds.',
  'Good evening! The cool evening air is ideal for a gentle foliar mist or organic neem care if due.',
  'Evening care check: Touch the leaves of your favorite plants—droopy leaves may simply need a sip of water.',
  'Good evening! Make sure climbers and tall stems have soft support before breezy night hours.',
  'Evening care routine: Wipe dust off broad indoor leaves with a damp cloth so they breathe better.',
  'Good evening! Check moisture levels in hanging baskets—they dry out faster than ground pots.',
  'Evening plant care: Group moisture-loving plants closer together to keep them cozy overnight.',
  'Good evening! Inspect young shoots for aphids or whiteflies while the evening light is soft.',
  'Evening care tip: Always water at the base of the plant rather than soaking leaves late at night.',
  'Good evening! Take a calm walk through your garden and check which plants need care tomorrow.',
  'Evening care reminder: Keep tender seedlings sheltered if tonight’s breeze or temperature drops.',
  'Good evening! Check your compost or mulch layer—a thin mulch helps keep soil moisture balanced.',
  'Evening plant care: Remove any weeds competing for nutrients in your pots and garden beds.',
  'Good evening! Give your herbs and kitchen greens a quick hydration check before dusk.',
  'Evening care check: Healthy roots mean happy plants—avoid overwatering if the soil is still damp.',
  'Good evening! Look for yellowing lower leaves; trimming them keeps your plant neat and strong.',
  'Evening care tip: Use room-temperature water for indoor plants so their roots stay comfortable.',
  'Good evening! Check if any pot needs a little fresh potting mix to cover exposed surface roots.',
  'Evening plant love: A calm 3-minute evening check keeps small plant issues from growing bigger.',
  'Good evening! Ensure drainage holes at the bottom of your planters are clear and flowing.',
  'Evening care reminder: If you fertilized recently, keep the soil lightly moist so nutrients absorb well.',
  'Good evening! Check sun-sensitive indoor plants and move them slightly back if afternoon sun was harsh.',
  'Evening care check: Notice new buds forming on your flowering plants—give them gentle support.',
  'Good evening! Keep your watering can ready and check which pots feel light when lifted.',
  'Evening plant care: Softly mist ferns, money plants, and tropical greens to refresh their leaves.',
  'Good evening! Inspect tomato, chili, or vegetable plants for any curled leaves or early spots.',
  'Evening care tip: Clean your pruning shears after trimming so your plants stay infection-free.',
  'Good evening! Let your plants rest in cool, fresh air—open a nearby window for indoor pots if helpful.',
  'Evening care reminder: Check fruit and terrace plants for steady moisture after a warm afternoon.',
  'Good evening! Give your succulents and cacti a quick look—only water when their soil is bone dry.',
  'Evening plant care: Gently press loose soil around newly potted cuttings to keep them steady.',
  'Good evening! Your beloved plants worked hard all day—give them a quick, caring evening check.',
  'Evening care check: Look at leaf tips; brown crispy tips often mean your plant wants a bit more humidity.',
  'Good evening! Remove spent blooms from roses and marigolds to encourage more flowers soon.',
  'Evening care tip: Avoid heavy watering right before midnight; early evening watering lets excess drain.',
  'Good evening! Check your balcony railings and pot stands to ensure everything is secure for the night.',
  'Evening plant love: Log any new leaf or flower change in your Planting Log while it is fresh in mind.',
  'Good evening! If a plant looks stressed, snap a quick photo for the AI Plant Doctor to inspect.',
  'Evening care reminder: Refresh water in bamboo or water-propagated cuttings every few days.',
  'Good evening! Keep an eye on soil texture—crumbly, airy soil helps roots stay strong.',
  'Evening care check: Check shaded corners of your garden where moisture lingers longer.',
  'Good evening! Give your mint, basil, or coriander a gentle pinch at the tips for bushier growth.',
  'Evening plant care: Make sure outdoor pots are not sitting in puddles after watering.',
  'Good evening! A little organic compost top-dressing works wonders during active growing weeks.',
  'Evening care tip: Watch how your leaves fold or relax in the evening—plants have their own quiet rhythm.',
  'Good evening! Check stakes and ties on tall plants so nothing bends in night winds.',
  'Evening care reminder: Keep pets away from any freshly sprayed or treated pots tonight.',
  'Good evening! Spend a relaxing minute tidying your garden tools and watering area.',
  'Evening plant love: Consistent, gentle evening care is the secret behind every lush garden.',
  'Good evening! Check your garden one last time—your healthy plants are ready for a peaceful night.',
  'Warm evening wishes! Thanks to your care today, your plants will wake up even happier tomorrow.',
];

function pickRandomMessage(pool: string[]): string {
  const idx = Math.floor(Math.random() * pool.length);
  return pool[idx] || pool[0];
}

function getLocalTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

async function ensureNativeNotificationSetup(Notifications: typeof import('expo-notifications')) {
  if (!nativeHandlerConfigured) {
    nativeHandlerConfigured = true;
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
  }
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('garden-care-tasks', {
      name: 'Garden Care Reminders',
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#16a34a',
    }).catch(() => {});
  }
}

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
    return new Date(Date.now() + 60 * 1000);
  }
  return target;
}

/**
 * Computes milliseconds until the next HH:mm today (returns null if already passed today).
 */
function msUntilTodayTime(hour: number, minute: number): number | null {
  const target = new Date();
  target.setHours(hour, minute, 0, 0);
  const diff = target.getTime() - Date.now();
  return diff > 1000 ? diff : null;
}

async function clearPreviousGardenNotifications() {
  if (Platform.OS === 'web') {
    for (const [key, timer] of webTimerMap.entries()) {
      clearTimeout(timer);
      webTimerMap.delete(key);
    }
    return;
  }

  try {
    const Notifications = await import('expo-notifications');
    // Cancel any legacy per-task or previous daily garden notifications so gardeners never get spammed
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const item of scheduled) {
      const source = (item.content?.data as any)?.source;
      if (source === 'garden_care' || source === 'garden_daily_morning' || source === 'garden_daily_evening') {
        await Notifications.cancelScheduledNotificationAsync(item.identifier).catch(() => {});
      }
    }
    nativeNotifMap.clear();
  } catch {}
}

/**
 * Schedules ONLY 2 daily routine notifications for the Gardener:
 * 1. Morning (08:00 AM): Warm, joyful message about their beloved plants.
 * 2. Evening (06:00 PM): Loving evening plant-care reminder.
 */
export async function syncDailyGardenNotifications(options?: {
  plantNames?: string[];
  dueTaskCount?: number;
  forceRefresh?: boolean;
}): Promise<number> {
  const todayIso = getLocalTodayIso();
  if (!options?.forceRefresh && lastSyncedDayIso === todayIso) {
    return 0;
  }

  const firstPlant = options?.plantNames?.[0];
  const dueCount = options?.dueTaskCount ?? 0;

  let morningBody = pickRandomMessage(MORNING_PLANT_MESSAGES);
  if (firstPlant) {
    morningBody = `${morningBody} (${firstPlant} & friends are waiting!)`;
  }

  let eveningBody = pickRandomMessage(EVENING_PLANT_CARE_MESSAGES);
  if (dueCount > 0) {
    eveningBody = `${eveningBody} (${dueCount} care ${dueCount === 1 ? 'task' : 'tasks'} ready today)`;
  }

  await clearPreviousGardenNotifications();

  if (Platform.OS === 'web') {
    if (typeof window === 'undefined' || !('Notification' in window)) return 0;
    try {
      let permission = window.Notification.permission;
      if (permission === 'default') {
        permission = await window.Notification.requestPermission();
      }
      if (permission !== 'granted') return 0;

      let count = 0;
      const morningMs = msUntilTodayTime(8, 0);
      if (morningMs !== null) {
        const t = setTimeout(() => {
          try {
            new window.Notification('Good Morning from Your Garden', { body: morningBody });
          } catch {}
          webTimerMap.delete(MORNING_ID);
        }, Math.min(morningMs, 2147483000));
        webTimerMap.set(MORNING_ID, t);
        count += 1;
      }

      const eveningMs = msUntilTodayTime(18, 0);
      if (eveningMs !== null) {
        const t = setTimeout(() => {
          try {
            new window.Notification('Evening Plant Care Reminder', { body: eveningBody });
          } catch {}
          webTimerMap.delete(EVENING_ID);
        }, Math.min(eveningMs, 2147483000));
        webTimerMap.set(EVENING_ID, t);
        count += 1;
      }

      lastSyncedDayIso = todayIso;
      return count;
    } catch {
      return 0;
    }
  }

  try {
    const Notifications = await import('expo-notifications');
    await ensureNativeNotificationSetup(Notifications);
    const perms = await Notifications.getPermissionsAsync();
    let status = perms.status;
    if (status !== 'granted') {
      const requested = await Notifications.requestPermissionsAsync();
      status = requested.status;
    }
    if (status !== 'granted') return 0;

    const channelOpt = Platform.OS === 'android' ? { channelId: 'garden-care-tasks' } : {};

    const morningId = await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Good Morning from Your Garden',
        body: morningBody,
        sound: true,
        data: { source: 'garden_daily_morning' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: 8,
        minute: 0,
        ...channelOpt,
      },
    });
    nativeNotifMap.set(MORNING_ID, morningId);

    const eveningId = await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Evening Plant Care Reminder',
        body: eveningBody,
        sound: true,
        data: { source: 'garden_daily_evening' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: 18,
        minute: 0,
        ...channelOpt,
      },
    });
    nativeNotifMap.set(EVENING_ID, eveningId);

    lastSyncedDayIso = todayIso;
    return 2;
  } catch {
    return 0;
  }
}

/**
 * Schedules a specific reminder for a user-demand or consultant-prescribed task.
 * Routine daily reminders are handled separately by syncDailyGardenNotifications (2/day).
 */
export async function scheduleCareTaskReminder(params: {
  taskId: string;
  title: string;
  plantingName: string;
  dateIso?: string;
  timeHHmm?: string;
  source?: 'garden_user_demand' | 'garden_consultant';
}): Promise<boolean> {
  const { taskId, title, plantingName, dateIso, timeHHmm = '07:30', source = 'garden_user_demand' } = params;
  await cancelCareTaskReminder(taskId);

  const triggerDate = buildTriggerDate(dateIso, timeHHmm);
  const body = `${plantingName}: ${title}`;
  const notifTitle =
    source === 'garden_consultant' ? 'Garden Consultant Care Task' : 'FarmsKing Care Reminder';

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
          new window.Notification(notifTitle, { body });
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
    await ensureNativeNotificationSetup(Notifications);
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
        title: notifTitle,
        body,
        sound: true,
        data: { taskId, source },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: secondsFromNow,
        ...(Platform.OS === 'android' ? { channelId: 'garden-care-tasks' } : {}),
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

/**
 * Syncs routine gardening notifications to strictly 2 daily reminders (Morning + Evening),
 * while preserving & scheduling any Consultant-prescribed or User-demand tasks.
 */
export async function syncCareTaskReminders(
  tasks: {
    taskId: string;
    title: string;
    plantingName: string;
    dateIso?: string;
    timeHHmm?: string;
    isConsultantPrescribed?: boolean;
    isUserDemand?: boolean;
  }[]
): Promise<number> {
  const plantNames = Array.from(new Set(tasks.map((t) => t.plantingName).filter(Boolean)));
  let scheduledCount = await syncDailyGardenNotifications({
    plantNames,
    dueTaskCount: tasks.length,
  });

  for (const t of tasks) {
    if (!t.isConsultantPrescribed && !t.isUserDemand) continue;
    const ok = await scheduleCareTaskReminder({
      ...t,
      source: t.isConsultantPrescribed ? 'garden_consultant' : 'garden_user_demand',
    });
    if (ok) scheduledCount += 1;
  }

  return scheduledCount;
}

/**
 * Fires an immediate notification on Web/Native when the gardener explicitly requests a preview/test.
 */
export async function showImmediateTaskNotification(params: {
  title: string;
  plantingName: string;
}): Promise<boolean> {
  const body = `${params.plantingName}: ${params.title}`;
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined' || !('Notification' in window)) return false;
    try {
      let permission = window.Notification.permission;
      if (permission === 'default') {
        permission = await window.Notification.requestPermission();
      }
      if (permission !== 'granted') return false;
      new window.Notification('FarmsKing Garden Care', { body });
      return true;
    } catch {
      return false;
    }
  }
  try {
    const Notifications = await import('expo-notifications');
    await ensureNativeNotificationSetup(Notifications);
    const perms = await Notifications.getPermissionsAsync();
    let status = perms.status;
    if (status !== 'granted') {
      const requested = await Notifications.requestPermissionsAsync();
      status = requested.status;
    }
    if (status !== 'granted') return false;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'FarmsKing Garden Care',
        body,
        sound: true,
        data: { source: 'garden_care_now' },
      },
      trigger: null,
    });
    return true;
  } catch {
    return false;
  }
}
