export type DoseApplicationMode = 'SPRAY' | 'SOIL';

export interface ParsedDoseSpec {
  mode: DoseApplicationMode;
  value: number;
  unit: string; // e.g. 'ml/L', 'gm/L', 'kg/Acre', 'gm/Acre', 'L/Acre'
  baseUnit: 'ml' | 'gm' | 'kg' | 'L';
  raw: string;
}

const AREA_TO_ACRE: Record<string, number> = {
  ACRE: 1,
  ACRES: 1,
  HECTARE: 2.47105,
  HECTARES: 2.47105,
  HA: 2.47105,
  KANAL: 0.125, // 8 Kanal = 1 Acre
  KANALS: 0.125,
  MARLA: 0.00625, // 160 Marla = 1 Acre
  MARLAS: 0.00625,
  BIGHA: 0.625, // Standard North India ~1.6 Bigha/Acre
  BIGHAS: 0.625,
};

/** Converts an area value + unit into Acres (defaults to Acres if unit is omitted/unknown). */
export function convertAreaToAcres(areaValue?: number | string | null, areaUnit?: string | null): number | null {
  if (areaValue === undefined || areaValue === null || areaValue === '') return null;
  const str = String(areaValue).trim();
  const numMatch = str.match(/[\d.]+/);
  if (!numMatch) return null;
  const num = Number(numMatch[0]);
  if (!Number.isFinite(num) || num <= 0) return null;

  const detectedUnit =
    (areaUnit || str.replace(/[\d.\s]+/g, '') || 'ACRE')
      .trim()
      .toUpperCase();

  for (const [key, factor] of Object.entries(AREA_TO_ACRE)) {
    if (detectedUnit.includes(key)) {
      return Math.round(num * factor * 1000) / 1000;
    }
  }
  return num;
}

/** Parses a dose string (e.g. "2 ml/L", "45 kg/Acre", "2.5 gm/L", or legacy "45 kg") into structured fields. */
export function parseDoseSpec(doseStr?: string | null): ParsedDoseSpec | null {
  if (!doseStr || !doseStr.trim()) return null;
  const raw = doseStr.trim();
  const match = raw.match(/^([\d.]+)\s*(.*)$/);
  if (!match) return null;
  const value = Number(match[1]);
  if (!Number.isFinite(value) || value <= 0) return null;

  const unitRaw = (match[2] || '').trim();
  const unitLower = unitRaw.toLowerCase();

  let baseUnit: 'ml' | 'gm' | 'kg' | 'L' = 'ml';
  if (unitLower.includes('kg')) baseUnit = 'kg';
  else if (unitLower.includes('gm') || unitLower.includes('g/')) baseUnit = 'gm';
  else if (unitLower.startsWith('l') || unitLower.includes('l/') || unitLower.includes('litre')) baseUnit = 'L';
  else baseUnit = 'ml';

  const isSoil =
    unitLower.includes('acre') ||
    unitLower.includes('kanal') ||
    unitLower.includes('bigha') ||
    unitLower.includes('hectare') ||
    baseUnit === 'kg' ||
    (baseUnit === 'L' && !unitLower.includes('/l'));

  const mode: DoseApplicationMode = isSoil ? 'SOIL' : 'SPRAY';
  const normalizedUnit =
    unitRaw || (mode === 'SPRAY' ? `${baseUnit}/L` : `${baseUnit}/Acre`);

  return {
    mode,
    value,
    unit: normalizedUnit,
    baseUnit,
    raw,
  };
}

function formatScaledQty(qty: number, baseUnit: 'ml' | 'gm' | 'kg' | 'L'): string {
  if (baseUnit === 'ml' && qty >= 1000) {
    const liters = Math.round((qty / 1000) * 100) / 100;
    return `${liters} L`;
  }
  if (baseUnit === 'gm' && qty >= 1000) {
    const kg = Math.round((qty / 1000) * 100) / 100;
    return `${kg} kg`;
  }
  const rounded = Math.round(qty * 100) / 100;
  return `${rounded} ${baseUnit}`;
}

/** Calculates exact spray mix for a farmer's spray tank size (Liters). */
export function computeSprayTankMix(doseStr?: string | null, tankSizeL?: number | null): string | null {
  const spec = parseDoseSpec(doseStr);
  if (!spec || spec.mode !== 'SPRAY') return null;
  const tank = Number(tankSizeL);
  if (!Number.isFinite(tank) || tank <= 0) return null;

  const totalForTank = spec.value * tank;
  return `${formatScaledQty(totalForTank, spec.baseUnit)} per ${tank}L Tank (${spec.value} ${spec.baseUnit}/L)`;
}

/** Calculates total soil/ground dose for a crop's plot area. */
export function computeAreaDose(
  doseStr?: string | null,
  areaValue?: number | string | null,
  areaUnit?: string | null,
): string | null {
  const spec = parseDoseSpec(doseStr);
  if (!spec || spec.mode !== 'SOIL') return null;
  const acres = convertAreaToAcres(areaValue, areaUnit);
  if (!acres || acres <= 0) return null;

  const totalForField = spec.value * acres;
  const areaLabel = areaUnit ? `${areaValue} ${areaUnit}` : `${acres} Acre${acres === 1 ? '' : 's'}`;
  return `${formatScaledQty(totalForField, spec.baseUnit)} total for ${areaLabel} (${spec.value} ${spec.baseUnit}/Acre)`;
}

/** Returns automatic Tank Mix (for Spray) or Field Total (for Soil) summary string. */
export function formatPrescribedDoseSummary(
  doseStr?: string | null,
  opts?: {
    tankSizeL?: number | null;
    areaValue?: number | string | null;
    areaUnit?: string | null;
  },
): string | null {
  const spec = parseDoseSpec(doseStr);
  if (!spec) return null;
  if (spec.mode === 'SPRAY') {
    return computeSprayTankMix(doseStr, opts?.tankSizeL) || `${spec.value} ${spec.baseUnit}/L`;
  }
  return computeAreaDose(doseStr, opts?.areaValue, opts?.areaUnit) || `${spec.value} ${spec.baseUnit}/Acre`;
}
