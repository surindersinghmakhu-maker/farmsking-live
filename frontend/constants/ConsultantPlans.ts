export type ConsultantPlanTier = 'ONE_TIME' | 'SCHEDULE_PACK' | 'MONTHLY_30D';
export type PlantingConsultCategory = 'PLANT' | 'TREE' | 'GARDEN';

export const CONSULTANT_PLAN_PRICING: Record<
  PlantingConsultCategory,
  Record<ConsultantPlanTier, number>
> = {
  PLANT: {
    ONE_TIME: 99,
    SCHEDULE_PACK: 149,
    MONTHLY_30D: 299,
  },
  TREE: {
    ONE_TIME: 149,
    SCHEDULE_PACK: 249,
    MONTHLY_30D: 499,
  },
  GARDEN: {
    ONE_TIME: 299,
    SCHEDULE_PACK: 449,
    MONTHLY_30D: 799,
  },
};

export const CONSULTANT_PLAN_META: Array<{
  tier: ConsultantPlanTier;
  title: string;
  shortTitle: string;
  desc: string;
}> = [
  {
    tier: 'ONE_TIME',
    title: 'One-Time Consult',
    shortTitle: 'One-Time',
    desc: '1 consultation • Consultant writes 1 schedule only',
  },
  {
    tier: 'SCHEDULE_PACK',
    title: 'Get a Schedule',
    shortTitle: 'Schedule',
    desc: 'Same-day to 30-day multi-task schedule saved in one batch',
  },
  {
    tier: 'MONTHLY_30D',
    title: 'Monthly Service (30 Days)',
    shortTitle: 'Monthly',
    desc: 'Ongoing care for 30 days • Days count down & close at Day 30',
  },
];

export function computeDaysRemaining(startDateIso?: string | null, totalDays = 30): number {
  if (!startDateIso) return totalDays;
  const startMs = new Date(startDateIso).getTime();
  if (Number.isNaN(startMs)) return totalDays;
  const elapsedDays = Math.max(0, Math.floor((Date.now() - startMs) / (24 * 60 * 60 * 1000)));
  return Math.max(0, totalDays - elapsedDays);
}
