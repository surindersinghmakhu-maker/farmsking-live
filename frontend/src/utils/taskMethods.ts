import * as AppStorage from '@/src/lib/storage';
import { ActivityType } from '@/src/types/api';

export interface TaskMethodItem {
  id: string;
  name: string;
  activityType: ActivityType;
  videoUrl?: string;
  tips?: string;
  isDefault?: boolean;
}

const STORAGE_KEY = '@farmsking_task_methods_v1';

export const DEFAULT_TASK_METHODS: TaskMethodItem[] = [
  {
    id: 'm_spray',
    name: 'Foliar Spray',
    activityType: 'SPRAY',
    tips: 'Spray evenly on both upper and lower leaf surfaces during early morning or late evening. Avoid spraying in strong wind or peak afternoon sun.',
    isDefault: true,
  },
  {
    id: 'm_drenching',
    name: 'Drenching',
    activityType: 'SPRAY',
    tips: 'Pour the prepared solution directly around the root zone of each plant on moist soil so roots absorb nutrients effectively.',
    isDefault: true,
  },
  {
    id: 'm_flow_water',
    name: 'Flow with Water',
    activityType: 'IRRIGATION',
    tips: 'Mix the dose in a drum and release it steadily at the irrigation inlet so water carries it uniformly across the field.',
    isDefault: true,
  },
  {
    id: 'm_broadcast',
    name: 'Fertilizer Broadcast',
    activityType: 'FERTILIZER',
    tips: 'Broadcast granules evenly across the field when leaves are dry and soil has light moisture, or just before light irrigation.',
    isDefault: true,
  },
  {
    id: 'm_drip',
    name: 'Drip Fertigation',
    activityType: 'IRRIGATION',
    tips: 'Use only 100% water-soluble fertilizers via venturi or dosing tank. Flush drip lines with clean water for 10-15 minutes afterward.',
    isDefault: true,
  },
  {
    id: 'm_basal',
    name: 'Basal Soil Dose',
    activityType: 'FERTILIZER',
    tips: 'Incorporate fertilizer into the soil near the root zone before sowing or transplanting for strong early root development.',
    isDefault: true,
  },
  {
    id: 'm_side_dress',
    name: 'Side Dressing',
    activityType: 'FERTILIZER',
    tips: 'Apply fertilizer in bands or rings 3-5 inches away from the plant stem and cover lightly with soil.',
    isDefault: true,
  },
  {
    id: 'm_seed_treat',
    name: 'Seed Treatment',
    activityType: 'OTHER',
    tips: 'Coat seeds gently with the recommended solution in shade, dry for 20-30 minutes on a clean sheet, and sow immediately.',
    isDefault: true,
  },
  {
    id: 'm_root_dip',
    name: 'Root Dipping',
    activityType: 'OTHER',
    tips: 'Dip seedling roots in the prepared solution for 10-15 minutes right before transplanting into the main field.',
    isDefault: true,
  },
  {
    id: 'm_monitoring',
    name: 'Field Monitoring',
    activityType: 'MONITORING',
    tips: 'Inspect leaves, stems, and soil moisture at 5-10 spots across the plot for early signs of pests or nutrient deficiency.',
    isDefault: true,
  },
  {
    id: 'm_harvest',
    name: 'Harvest',
    activityType: 'HARVEST',
    tips: 'Harvest during cool morning hours using clean tools and store produce in ventilated crates away from direct sunlight.',
    isDefault: true,
  },
];

export async function loadTaskMethods(): Promise<TaskMethodItem[]> {
  try {
    const raw = await AppStorage.getItemAsync(STORAGE_KEY);
    if (!raw) return DEFAULT_TASK_METHODS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_TASK_METHODS;
    return parsed;
  } catch {
    return DEFAULT_TASK_METHODS;
  }
}

export async function saveTaskMethods(items: TaskMethodItem[]): Promise<void> {
  try {
    await AppStorage.setItemAsync(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export function findTaskMethod(
  methods: TaskMethodItem[],
  title?: string | null,
  activityType?: string | null,
): TaskMethodItem | undefined {
  const t = (title || '').trim().toLowerCase();
  if (t) {
    const exact = methods.find((m) => m.name.toLowerCase() === t);
    if (exact) return exact;
    const partial = methods.find((m) => t.includes(m.name.toLowerCase()) || m.name.toLowerCase().includes(t));
    if (partial) return partial;
  }
  if (activityType) {
    return methods.find((m) => m.activityType === activityType);
  }
  return undefined;
}
