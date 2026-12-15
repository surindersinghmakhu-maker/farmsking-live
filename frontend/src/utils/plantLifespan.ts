export const PLANT_LIFESPAN_PRESETS = [
  { label: '90 Days (3M)', days: '90' },
  { label: '180 Days (6M)', days: '180' },
  { label: '1 Year', days: '365' },
  { label: '2 Years', days: '730' },
];

export function computePlantExpiryIso(lifespanDaysInput: string | number): string | undefined {
  const days = Number(lifespanDaysInput);
  if (!Number.isFinite(days) || days <= 0) return undefined;
  const expiry = new Date(Date.now() + Math.round(days) * 24 * 60 * 60 * 1000);
  return `${expiry.getFullYear()}-${String(expiry.getMonth() + 1).padStart(2, '0')}-${String(expiry.getDate()).padStart(2, '0')}`;
}

export function attachLifeTagToNotes(notes: string | undefined, expiryIso: string | undefined): string | undefined {
  const clean = (notes || '').replace(/\[LIFE:\d{4}-\d{2}-\d{2}\]/g, '').trim();
  if (!expiryIso) return clean || undefined;
  return clean ? `${clean} [LIFE:${expiryIso}]` : `[LIFE:${expiryIso}]`;
}

export function getPlantExpiryStatus(
  healthNotes?: string | null,
  explicitExpiryIso?: string | null,
): { expiryIso?: string; isExpired: boolean; daysLeft?: number } {
  let expiryIso = explicitExpiryIso || undefined;
  if (!expiryIso && healthNotes) {
    const match = healthNotes.match(/\[LIFE:(\d{4}-\d{2}-\d{2})\]/);
    if (match) expiryIso = match[1];
  }
  if (!expiryIso) return { isExpired: false };

  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const isExpired = todayIso >= expiryIso;
  const diffMs = new Date(`${expiryIso}T00:00:00`).getTime() - new Date(`${todayIso}T00:00:00`).getTime();
  const daysLeft = Math.ceil(diffMs / (24 * 60 * 60 * 1000));
  return { expiryIso, isExpired, daysLeft };
}
