import type { ItemCategory, ParsedIntent } from '../../shared/src';

const MEDICINE_HINTS = [
  'telma', 'ecosprin', 'dolo', 'glycomet', 'shelcal',
  'goli', 'tablet', 'tablets', 'tab', 'capsule', 'syrup',
  'bp', 'sugar', 'diabetes', 'fever', 'calcium', 'vitamin',
  'aspirin', 'paracetamol', 'telmisartan', 'medicine', 'med', 'rx',
];

const FILLER_PHRASES = [
  /\bkhatam ho raha hai\b/gi,
  /\bkhatam ho gay[ia]\b/gi,
  /\bbhej dena\b/gi,
  /\bmangwa do\b/gi,
  /\ble aana\b/gi,
  /\bchahiye\b/gi,
  /\bplease\b/gi,
  /\bpls\b/gi,
  /\bbeta\b/gi,
  /\bji\b/gi,
  /\bek\b/gi,
  /\bnormal\b/gi,
  /\bregular\b/gi,
  /\bsimple\b/gi,
];

const QUERY_SYNONYMS: Array<[RegExp, string]> = [
  [/\b(dahi|curd)\b/i, 'Fresh Curd (Dahi)'],
  [/\b(atta|aata|wheat atta|chakki atta)\b/i, 'Whole Wheat Atta'],
];

function detectCategory(text: string): ItemCategory {
  const lower = text.toLowerCase();
  if (MEDICINE_HINTS.some((kw) => lower.includes(kw))) {
    return 'medicine';
  }
  return 'grocery';
}

function extractQtyAndClean(raw: string): { qty: string; clean: string } {
  let working = raw.trim();
  for (const rx of FILLER_PHRASES) {
    working = working.replace(rx, ' ');
  }
  working = working.replace(/\s+/g, ' ').trim();

  const qtyMatch = working.match(
    /^(\d+(?:\.\d+)?\s*(?:kg|g|gm|gms|l|ltr|litre|ml|pack|packs|strip|strips|box|boxes|bottle|bottles|pcs|pc)?)\s+(.+)$/i
  );
  if (qtyMatch) {
    return {
      qty: qtyMatch[1].trim(),
      clean: qtyMatch[2].trim(),
    };
  }
  return { qty: '1', clean: working };
}

export function parseNaturalQuery(rawQuery: string): ParsedIntent[] {
  const normalized = String(rawQuery || '')
    .replace(/\baur\b/gi, ',')
    .replace(/\band\b/gi, ',')
    .replace(/[;\n]+/g, ',');

  const parts = normalized
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p.length >= 2);

  if (parts.length === 0) return [];

  return parts.map((raw) => {
    const { qty, clean } = extractQtyAndClean(raw);
    let canonicalQuery = clean || raw;
    for (const [rx, replacement] of QUERY_SYNONYMS) {
      if (rx.test(canonicalQuery)) {
        canonicalQuery = replacement;
        break;
      }
    }
    return {
      raw,
      type: detectCategory(canonicalQuery),
      canonicalQuery,
      qty,
    };
  });
}
