import type { ItemType, ParsedIntent } from '../types';
import { lookupCatalogItem } from '../catalog/masterCatalog';

const FILLER_PHRASES = [
  'khatam ho raha hai',
  'khatam ho gaya hai',
  'khatam ho gayi hai',
  'khatam ho raha',
  'khatam ho gaya',
  'bhej dena',
  'mangwa do',
  'la dena',
  'chahiye',
  'please',
  'beta',
  'urgent',
  'shaam tak',
  'subah tak',
  'also add',
  'order',
  'send',
  'need',
  'buy',
  'get',
  'bhi',
  'ek',
];

const MEDICINE_KEYWORDS = [
  'tablet',
  'tablets',
  'goli',
  'capsule',
  'syrup',
  'strip',
  'drops',
  'injection',
  'mg',
  'bp',
  'sugar',
  'telma',
  'ecosprin',
  'dolo',
  'paracetamol',
  'glycomet',
  'shelcal',
  'metformin',
  'aspirin',
  'insulin',
];

function stripFillers(segment: string): string {
  let clean = segment.trim();
  for (const phrase of FILLER_PHRASES) {
    const regex = new RegExp(`\\b${phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
    clean = clean.replace(regex, ' ');
  }
  return clean.replace(/\s+/g, ' ').replace(/^[.,\-–—]+|[.,\-–—]+$/g, '').trim();
}

function extractQuantity(text: string): { qty: string; remaining: string } {
  const match = text.match(/(\d+(?:\.\d+)?\s*(?:kg|g|gm|gms|l|ltr|ml|strip|strips|pack|packs|packet|packets|box|boxes|bottle|bottles|dozen))\b/i);
  if (match) {
    return {
      qty: match[1].trim(),
      remaining: text.replace(match[0], ' ').replace(/\s+/g, ' ').trim(),
    };
  }
  const leadingNum = text.match(/^(\d+)\s+(.+)$/);
  if (leadingNum && Number(leadingNum[1]) <= 20) {
    return {
      qty: leadingNum[1],
      remaining: leadingNum[2].trim(),
    };
  }
  return { qty: '1', remaining: text };
}

function inferItemType(query: string): ItemType {
  // Check master catalog first for highest accuracy
  const catalogHit = lookupCatalogItem(query);
  if (catalogHit) return catalogHit.type;

  const lower = query.toLowerCase();
  if (MEDICINE_KEYWORDS.some((kw) => lower.includes(kw))) {
    return 'medicine';
  }
  return 'grocery';
}

/**
 * Step 1: Parse messy English/Hinglish voice or text queries into structured intents.
 * Example: "2 kg palak aur Telma 40 khatam ho raha hai"
 *   -> [
 *        { raw: "2 kg palak", type: "grocery", canonicalQuery: "Fresh Spinach (Palak)", qty: "2 kg" },
 *        { raw: "Telma 40 khatam ho raha hai", type: "medicine", canonicalQuery: "Telma 40", qty: "1" }
 *      ]
 */
export function parseNaturalQuery(rawQuery: string): ParsedIntent[] {
  const normalized = rawQuery.trim();
  if (!normalized) return [];

  // Split on English/Hinglish conjunctions and punctuation
  const segments = normalized
    .split(/(?:,|;|\+|\n|\band\b|\baur\b|\bplus\b)/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const intents: ParsedIntent[] = [];

  for (const segment of segments) {
    const withoutFillers = stripFillers(segment);
    if (!withoutFillers) continue;

    const { qty, remaining } = extractQuantity(withoutFillers);
    const cleaned = remaining.trim() || withoutFillers;
    const type = inferItemType(cleaned);
    const catalogHit = lookupCatalogItem(cleaned, type) || lookupCatalogItem(cleaned);

    intents.push({
      raw: segment,
      type: catalogHit ? catalogHit.type : type,
      canonicalQuery: catalogHit ? catalogHit.canonicalName : cleaned,
      qty,
    });
  }

  return intents;
}
