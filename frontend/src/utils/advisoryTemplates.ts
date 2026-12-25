import * as AppStorage from '@/src/lib/storage';
import { ActivityType } from '@/src/types/api';

export interface TemplateDayTask {
  id: string;
  dayNumber: number;
  taskType?: string;
  activityType?: ActivityType;
  taskTitle: string;
  description?: string;
}

export interface AdvisoryTemplate {
  id: string;
  templateId?: string;
  advisorKingId?: string;
  templateName: string;
  targetCrop: string;
  description?: string;
  tasks: TemplateDayTask[];
}

const STORAGE_KEY_PREFIX = '@farmsking_advisory_templates_v1';

function keyForDoctor(doctorKey?: string | null): string {
  const clean = String(doctorKey || '').trim();
  return clean ? `${STORAGE_KEY_PREFIX}_${clean}` : STORAGE_KEY_PREFIX;
}

export const DEFAULT_ADVISORY_TEMPLATES: AdvisoryTemplate[] = [
  {
    id: 'tpl-wheat-1',
    templateId: 'wheat-schedule',
    templateName: 'Wheat Master Schedule',
    targetCrop: 'Wheat',
    description: 'Standard wheat nutrition and protection plan.',
    tasks: [
      { id: 'w1', dayNumber: 0, taskType: 'Basal Soil Dose', activityType: 'FERTILIZER', taskTitle: 'Basal Soil Dose', description: 'DAP + MOP basal dose before/at sowing.' },
      { id: 'w2', dayNumber: 21, taskType: 'Flow with Water', activityType: 'IRRIGATION', taskTitle: 'Flow with Water', description: 'Crown Root Initiation (CRI) irrigation + Urea top dressing.' },
      { id: 'w3', dayNumber: 45, taskType: 'Foliar Spray', activityType: 'SPRAY', taskTitle: 'Foliar Spray', description: 'Items: NPK 19-19-19 (1 kg/Acre), Zinc EDTA (100 gm/Acre)' },
      { id: 'w4', dayNumber: 65, taskType: 'Foliar Spray', activityType: 'SPRAY', taskTitle: 'Foliar Spray', description: 'Yellow rust preventive spray & potassium boost.' },
    ],
  },
  {
    id: 'tpl-rose-1',
    templateId: 'rose-schedule',
    templateName: 'Rose Floriculture Plan',
    targetCrop: 'Rose',
    description: 'High-yield rose blooming and root care schedule.',
    tasks: [
      { id: 'r1', dayNumber: 0, taskType: 'Drenching', activityType: 'SPRAY', taskTitle: 'Drenching', description: 'Root zone drenching for healthy white roots.' },
      { id: 'r2', dayNumber: 7, taskType: 'Foliar Spray', activityType: 'SPRAY', taskTitle: 'Foliar Spray', description: 'Thrips & mites preventive spray.' },
      { id: 'r3', dayNumber: 15, taskType: 'Drip Fertigation', activityType: 'IRRIGATION', taskTitle: 'Drip Fertigation', description: 'Water-soluble NPK 19-19-19 + micronutrients.' },
    ],
  },
  {
    id: 'tpl-veg-1',
    templateId: 'veg-schedule',
    templateName: 'Vegetable Crop Protection Package',
    targetCrop: 'Vegetables',
    description: 'Balanced early establishment, flowering, and fruiting care.',
    tasks: [
      { id: 'v1', dayNumber: 0, taskType: 'Drenching', activityType: 'SPRAY', taskTitle: 'Drenching', description: 'Root establishment drenching on moist soil.' },
      { id: 'v2', dayNumber: 10, taskType: 'Foliar Spray', activityType: 'SPRAY', taskTitle: 'Foliar Spray', description: 'Sucking pest prevention + foliar nutrition.' },
      { id: 'v3', dayNumber: 25, taskType: 'Fertilizer Broadcast', activityType: 'FERTILIZER', taskTitle: 'Fertilizer Broadcast', description: 'Side dressing / broadcast before light irrigation.' },
    ],
  },
];

export async function loadAdvisoryTemplates(doctorKey?: string | null): Promise<AdvisoryTemplate[]> {
  try {
    const raw = await AppStorage.getItemAsync(keyForDoctor(doctorKey));
    if (!raw) return DEFAULT_ADVISORY_TEMPLATES;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_ADVISORY_TEMPLATES;
    return parsed;
  } catch {
    return DEFAULT_ADVISORY_TEMPLATES;
  }
}

export async function saveAdvisoryTemplates(list: AdvisoryTemplate[], doctorKey?: string | null): Promise<void> {
  try {
    await AppStorage.setItemAsync(keyForDoctor(doctorKey), JSON.stringify(list));
  } catch {
    // Ignore storage errors
  }
}
