import { normalizeGenericKey, type HouseholdCalibration } from '@app/flywheel-core';

export interface GenericAltLike {
  id: string;
  brandedName: string;
  brandedStore?: string;
  saltComposition: string;
  genericName: string;
  genericManufacturer: string;
  brandedPriceInr: number;
  genericPriceInr: number;
  savingsInr: number;
  packLabel: string;
  inStock: boolean;
  requiresDoctorConfirm: boolean;
}

/**
 * Expanded chronic exact-salt generic reference matrix (India chronic therapies).
 * Strictly reference information only — NEVER auto-swapped without doctor confirmation.
 */
export const CHRONIC_SALT_GENERIC_CATALOG: GenericAltLike[] = [
  {
    id: 'gen_telmisartan_40',
    brandedName: 'Telma 40 Tablet',
    brandedStore: 'tata_1mg',
    saltComposition: 'Telmisartan 40mg',
    genericName: 'Jan Aushadhi / Zeelab Telmisartan 40mg',
    genericManufacturer: 'Zeelab / BPPI',
    brandedPriceInr: 476,
    genericPriceInr: 136,
    savingsInr: 340,
    packLabel: 'Strip of 30',
    inStock: true,
    requiresDoctorConfirm: true,
  },
  {
    id: 'gen_metformin_500',
    brandedName: 'Glycomet 500 SR Tablet',
    brandedStore: 'tata_1mg',
    saltComposition: 'Metformin 500mg SR',
    genericName: 'Zeelab Metformin 500mg SR',
    genericManufacturer: 'Zeelab / BPPI',
    brandedPriceInr: 86,
    genericPriceInr: 28,
    savingsInr: 58,
    packLabel: 'Strip of 20',
    inStock: true,
    requiresDoctorConfirm: true,
  },
  {
    id: 'gen_glimepiride_met',
    brandedName: 'Amaryl M 1mg/500mg Tablet',
    brandedStore: 'tata_1mg',
    saltComposition: 'Glimepiride 1mg + Metformin 500mg',
    genericName: 'Jan Aushadhi Glimepiride + Metformin',
    genericManufacturer: 'BPPI / Cipla Generic',
    brandedPriceInr: 168,
    genericPriceInr: 42,
    savingsInr: 126,
    packLabel: 'Strip of 15',
    inStock: true,
    requiresDoctorConfirm: true,
  },
  {
    id: 'gen_atorvastatin_10',
    brandedName: 'Atorva 10mg Tablet',
    brandedStore: 'tata_1mg',
    saltComposition: 'Atorvastatin 10mg',
    genericName: 'Zeelab Atorvastatin 10mg',
    genericManufacturer: 'Zeelab / BPPI',
    brandedPriceInr: 112,
    genericPriceInr: 34,
    savingsInr: 78,
    packLabel: 'Strip of 15',
    inStock: true,
    requiresDoctorConfirm: true,
  },
  {
    id: 'gen_rosuvastatin_10',
    brandedName: 'Rosuvas 10mg Tablet',
    brandedStore: 'tata_1mg',
    saltComposition: 'Rosuvastatin 10mg',
    genericName: 'Jan Aushadhi Rosuvastatin 10mg',
    genericManufacturer: 'BPPI / Generic',
    brandedPriceInr: 265,
    genericPriceInr: 58,
    savingsInr: 207,
    packLabel: 'Strip of 15',
    inStock: true,
    requiresDoctorConfirm: true,
  },
  {
    id: 'gen_amlodipine_5',
    brandedName: 'Amlong 5mg Tablet',
    brandedStore: 'tata_1mg',
    saltComposition: 'Amlodipine 5mg',
    genericName: 'Zeelab Amlodipine 5mg',
    genericManufacturer: 'Zeelab / BPPI',
    brandedPriceInr: 52,
    genericPriceInr: 14,
    savingsInr: 38,
    packLabel: 'Strip of 15',
    inStock: true,
    requiresDoctorConfirm: true,
  },
  {
    id: 'gen_levothyroxine_50',
    brandedName: 'Thyronorm 50mcg Tablet',
    brandedStore: 'amazon_pharmacy',
    saltComposition: 'Levothyroxine Sodium 50mcg',
    genericName: 'Levothyroxine 50mcg (Note: maintain same lab-monitored brand)',
    genericManufacturer: 'Abbott / Generic',
    brandedPriceInr: 118,
    genericPriceInr: 74,
    savingsInr: 44,
    packLabel: 'Bottle of 120',
    inStock: true,
    requiresDoctorConfirm: true,
  },
  {
    id: 'gen_ecosprin_75',
    brandedName: 'Ecosprin 75 Tablet',
    brandedStore: 'tata_1mg',
    saltComposition: 'Aspirin 75mg',
    genericName: 'Aspirin 75mg Enteric Coated Generic',
    genericManufacturer: 'Jan Aushadhi',
    brandedPriceInr: 12,
    genericPriceInr: 5,
    savingsInr: 7,
    packLabel: 'Strip of 14',
    inStock: true,
    requiresDoctorConfirm: true,
  },
];

export interface BatchedGenericMatch<T extends GenericAltLike = GenericAltLike> {
  itemName?: string;
  medicineName?: string;
  alt: T;
  isDoctorConfirmed?: boolean;
}

export function mergeWithDefaultChronicGenerics(
  existingAlts: GenericAltLike[]
): GenericAltLike[] {
  const seen = new Set(existingAlts.map((g) => normalizeGenericKey(g.saltComposition)));
  const combined = [...existingAlts];
  for (const g of CHRONIC_SALT_GENERIC_CATALOG) {
    const k = normalizeGenericKey(g.saltComposition);
    if (!seen.has(k)) {
      seen.add(k);
      combined.push(g);
    }
  }
  return combined;
}

export function isGenericConfirmedForMember(
  alt: GenericAltLike,
  memberId: string | null | undefined,
  calibration?: HouseholdCalibration | null
): boolean {
  if (!calibration) return false;
  const key = normalizeGenericKey(alt.saltComposition);
  const memberKey = (memberId || 'household').trim() || 'household';
  const confirmed = calibration.confirmedGenericsByMember[memberKey] || [];
  const hhConfirmed = calibration.confirmedGenericsByMember['household'] || [];
  return confirmed.includes(key) || hhConfirmed.includes(key);
}

export function collectBatchedGenericMatches<T extends GenericAltLike>(
  itemNames: string[],
  genericAlts: T[],
  memberId?: string | null,
  calibration?: HouseholdCalibration | null
): BatchedGenericMatch<T>[] {
  const seenAltIds = new Set<string>();
  const matches: BatchedGenericMatch<T>[] = [];
  for (const rawName of itemNames) {
    const lower = rawName.trim().toLowerCase();
    const alt = genericAlts.find((g) => {
      const firstWord = g.brandedName.toLowerCase().split(/\s+/)[0];
      return firstWord.length >= 3 && lower.includes(firstWord);
    });
    if (alt && alt.savingsInr > 0 && !seenAltIds.has(alt.id)) {
      seenAltIds.add(alt.id);
      matches.push({
        itemName: rawName,
        medicineName: rawName,
        alt,
        isDoctorConfirmed: isGenericConfirmedForMember(alt, memberId, calibration),
      });
    }
  }
  return matches;
}

export function buildBatchedGenericWhatsAppDraft<T extends GenericAltLike>(
  appName: string,
  targetMemberLabel: string,
  matches: BatchedGenericMatch<T>[]
): string {
  const totalSaved = matches.reduce((sum, m) => sum + Math.max(0, m.alt.savingsInr), 0);
  const lines = matches.map(
    (m, i) =>
      `${i + 1}. ${m.alt.brandedName} -> Ask about exact salt ${m.alt.saltComposition} (${m.alt.genericName}, ~₹${m.alt.genericPriceInr} vs ₹${m.alt.brandedPriceInr}, save ~₹${m.alt.savingsInr})`
  );
  return [
    `Hello Doctor, quick medicine refill check for ${targetMemberLabel} (from ${appName} — information only):`,
    '',
    ...lines,
    '',
    `Total potential monthly savings: ~₹${totalSaved}/pack.`,
    'We never switch without your confirmation. Please let us know which of these are okay on the next refill. Thank you!',
  ].join('\n');
}

export function formatRelativeAge(isoDate: string | null | undefined, nowMs = Date.now()): string | null {
  if (!isoDate) return null;
  const ts = Date.parse(isoDate);
  if (!Number.isFinite(ts)) return null;
  const diffSec = Math.max(0, Math.round((nowMs - ts) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 48) return `${diffHr}h ago`;
  const diffDay = Math.round(diffHr / 24);
  return `${diffDay}d ago`;
}

export function isPriceFresh(isoDate: string | null | undefined, maxAgeHours = 24, nowMs = Date.now()): boolean {
  if (!isoDate) return false;
  const ts = Date.parse(isoDate);
  if (!Number.isFinite(ts)) return false;
  return nowMs - ts <= maxAgeHours * 3600 * 1000;
}
