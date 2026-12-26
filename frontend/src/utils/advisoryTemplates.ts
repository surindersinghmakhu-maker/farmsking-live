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

const LEGACY_SAMPLE_TEMPLATE_IDS = new Set(['tpl-wheat-1', 'tpl-rose-1', 'tpl-veg-1']);

export const DEFAULT_ADVISORY_TEMPLATES: AdvisoryTemplate[] = [];

export async function loadAdvisoryTemplates(doctorKey?: string | null): Promise<AdvisoryTemplate[]> {
  try {
    const raw = await AppStorage.getItemAsync(keyForDoctor(doctorKey));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const cleaned = parsed.filter(
      (t: AdvisoryTemplate) => t && t.id && !LEGACY_SAMPLE_TEMPLATE_IDS.has(t.id),
    );
    return cleaned;
  } catch {
    return [];
  }
}

export async function saveAdvisoryTemplates(list: AdvisoryTemplate[], doctorKey?: string | null): Promise<void> {
  try {
    await AppStorage.setItemAsync(keyForDoctor(doctorKey), JSON.stringify(list));
  } catch {
    // Ignore storage errors
  }
}
