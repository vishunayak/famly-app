import type { ItemCategory, ParsedIntent } from '../../shared/src';

export type DetectedMessageLanguage =
  | 'en'
  | 'hinglish'
  | 'hi_mr'
  | 'kn'
  | 'tulu'
  | 'ta'
  | 'te'
  | 'ml'
  | 'gu'
  | 'bn';

/**
 * Optional hook for Phase 2 multimodal WhatsApp voice/text LLM extraction
 * (e.g., Gemini audio / Sarvam AI). When unconfigured, parsing falls back
 * cleanly to the deterministic multilingual parser below.
 */
export type LlmIntentExtractor = (
  rawQuery: string,
  detectedLanguage: DetectedMessageLanguage
) => Promise<ParsedIntent[] | null>;

const MEDICINE_HINTS = [
  'telma', 'ecosprin', 'dolo', 'glycomet', 'shelcal', 'atorva', 'rosuvas', 'thyronorm',
  'eltroxin', 'warfarin', 'acitrom', 'autrin', 'orofer', 'dexorange',
  'ibuprofen', 'combiflam', 'brufen', 'diclofenac', 'naproxen', 'meftal', 'aceclofenac',
  'goli', 'maatre', 'maathre', 'matra', 'gulika', 'dawa', 'davai', 'aushadh',
  'tablet', 'tablets', 'tab', 'capsule', 'syrup', 'strips', 'strip',
  'bp', 'sugar', 'diabetes', 'fever', 'calcium', 'vitamin', 'iron', 'thyroid',
  'aspirin', 'paracetamol', 'telmisartan', 'medicine', 'med', 'rx',
  'गोली', 'दवा', 'औषध', 'ಮಾತ್ರೆ', 'மாத்திரை', 'మాత్ర', 'ಗುಳಿಗೆ',
];

// Code-mixed filler phrases across Hinglish, Marathi, Kanglish, Tanglish, Tenglish, Malayalam
const FILLER_PHRASES = [
  // Hindi / Hinglish / Marathi
  /\bkhatam ho raha hai\b/gi,
  /\bkhatam ho gay[ia]\b/gi,
  /\bkhatam hai\b/gi,
  /\bsampun? gel[ae]?\b/gi,
  /\bbhej dena\b/gi,
  /\bbhej do\b/gi,
  /\bmangwa do\b/gi,
  /\bmanga do\b/gi,
  /\bpathav(?:a)?\b/gi,
  /\bpathva\b/gi,
  /\banun dya\b/gi,
  /\ble aana\b/gi,
  /\bla do\b/gi,
  /\bchahiye\b/gi,
  /\bpahije\b/gi,
  // Kannada / Kanglish
  /\bmugidu hoytu\b/gi,
  /\bmugide\b/gi,
  /\bkalisi\b/gi,
  /\bkalsu\b/gi,
  /\bkalsi\b/gi,
  /\btanni\b/gi,
  /\btandu kodi\b/gi,
  /\bbeku\b/gi,
  // Tulu (coastal Karnataka / Mangalore / Udupi)
  /\bkadapu\b/gi,
  /\bkadapule\b/gi,
  /\bkadapud\b/gi,
  /\bbodu\b/gi,
  /\btheernd\b/gi,
  /\btheernad\b/gi,
  /\bkondopule\b/gi,
  // Tamil / Tanglish
  /\bmudinjiduchi\b/gi,
  /\bmudinjiruchu\b/gi,
  /\banuppunga\b/gi,
  /\banuppu\b/gi,
  /\bvaangi kodu\b/gi,
  /\bvenum\b/gi,
  // Telugu / Tenglish
  /\bayipoyindi\b/gi,
  /\baipoyindi\b/gi,
  /\bpampinchandi\b/gi,
  /\bpampinchu\b/gi,
  /\bkavali\b/gi,
  // Malayalam
  /\bkazhinju\b/gi,
  /\bayakku\b/gi,
  /\bvenam\b/gi,
  // Polite / kinship words & modifiers
  /\bplease\b/gi,
  /\bpls\b/gi,
  /\bbeta\b/gi,
  /\bamma\b/gi,
  /\bpapa\b/gi,
  /\bji\b/gi,
  /\bna\b/gi,
  /\bek\b/gi,
  /\bondu\b/gi,
  /\bonnu\b/gi,
  /\bokati\b/gi,
  /\bnormal\b/gi,
  /\bregular\b/gi,
  /\bsimple\b/gi,
  // Common Devanagari / Southern script filler endings
  /(?:भेज\s*दो|मंगवा\s*दो|ला\s*दो|चाहिए|खत्म\s*हो\s*गया|पाठवा|पाहिजे|ಕಳಿಸಿ|ಬೇಕು|முடிந்தது|அனுப்பு|வேணும்|కావాలి|పంపించు)/g,
];

const QUERY_SYNONYMS: Array<[RegExp, string]> = [
  [/(\b(dahi|curd|mosaru|thayir|perugu)\b|दही|ಮೊಸರು|தயிர்|పెరుగు)/i, 'Fresh Curd (Dahi)'],
  [/(\b(atta|aata|wheat atta|chakki atta|godhi hittu)\b|आटा|आत्ता|गव्हाचे पीठ|ಗೋಧಿ ಹಿಟ್ಟು|கோதுமை மாவு|గోధుమ పిండి)/i, 'Whole Wheat Atta'],
  [/(\b(palak|spinach|palak soppu|keerai)\b|पालक|ಪಾಲಕ್|கீரை|పాలకూర)/i, 'Fresh Spinach (Palak)'],
  [/(\b(doodh|dudh|milk|haalu|paal|paalu|per|peer)\b|दूध|ಹಾಲು|பால்|పాలు)/i, 'Fresh Milk'],
  [/(\b(namak|salt|meeth|uppu)\b|नमक|मीठ|ಉಪ್ಪು|உப்பு|ఉప్పు)/i, 'Salt'],
  [/(\b(alsi|flax|flaxseed|flaxseeds|agase)\b|अलसी|ಅಗಸೆ)/i, 'Flaxseeds (Alsi)'],
  [/(\b(adrak|ginger|aale|shunti|inji|allam)\b|अदरक|आले|ಶುಂಠಿ|இஞ்சி|అల్లం)/i, 'Fresh Ginger'],
  [/(\b(pyaz|kanda|onion|onions|eerulli|vengayam|ullipaya)\b|प्याज|कांदा|ಈರುಳ್ಳಿ|வெங்காயம்|ఉల్లిపాయ)/i, 'Onions'],
  [/(\b(tamatar|tomato|tomatoes|thakkali)\b|टमाटर|टोमॅटो|ಟೊಮ್ಯಾಟೊ|தக்காளி|టమాటా)/i, 'Tomatoes'],
  [/(\b(kela|banana|bananas|balehannu|vazhapazham|aratipandu)\b|केला|केळी|ಬಾಳೆಹಣ್ಣು|வாழைப்பழம்|అరటిపండు)/i, 'Bananas'],
  [/(\b(aloo|batata|potato|potatoes|urulaikizhangu|bangaladumpa)\b|आलू|बटाटा|ಆಲೂಗಡ್ಡೆ|உருளைக்கிழங்கு|బంగాళదుంప)/i, 'Potatoes'],
];

const TULU_HINTS = /\b(kadapule|kadapud|kadapu|bodu|theernd|theernad|kondopule|kudupule)\b/i;

const ROMAN_INDIC_HINTS =
  /\b(mangwa|bhej|khatam|chahiye|pahije|pathva|dahi|palak|alsi|doodh|namak|atta|aata|goli|beku|kalisi|kalsu|mugide|mosaru|haalu|venum|anuppu|thayir|kavali|pampinchu|perugu|ayipoyindi)\b/i;

export function detectMessageLanguage(rawQuery: string): DetectedMessageLanguage {
  const s = String(rawQuery || '');
  if (/[\u0C80-\u0CFF]/.test(s)) return 'kn';
  if (/[\u0B80-\u0BFF]/.test(s)) return 'ta';
  if (/[\u0C00-\u0C7F]/.test(s)) return 'te';
  if (/[\u0D00-\u0D7F]/.test(s)) return 'ml';
  if (/[\u0A80-\u0AFF]/.test(s)) return 'gu';
  if (/[\u0980-\u09FF]/.test(s)) return 'bn';
  if (/[\u0900-\u097F]/.test(s)) return 'hi_mr';
  if (TULU_HINTS.test(s)) return 'tulu';
  if (ROMAN_INDIC_HINTS.test(s)) return 'hinglish';
  return 'en';
}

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
  working = working.replace(/[.,!?।|]+/g, ' ').replace(/\s+/g, ' ').trim();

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
    .replace(/\b(aur|and|ani|mattu|matrum|mariyu)\b/gi, ',')
    .replace(/(?:और|आणि|ಮತ್ತು|மற்றும்|మరియు)/g, ',')
    .replace(/[;\n।]+/g, ',');

  const parts = normalized
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p.length >= 2);

  if (parts.length === 0) return [];

  const results: ParsedIntent[] = [];
  for (const raw of parts) {
    const { qty, clean } = extractQtyAndClean(raw);
    // Drop pure filler / punctuation / bare unit clauses (e.g. ", mangwa do.", ", ondu strip kalisi")
    if (!clean || clean.length < 2) continue;
    if (/^(strips?|packs?|box(?:es)?|bottles?|tablets?|tabs?|capsules?|golis?|kg|g|gm|gms|l|ltr|litre|ml|pcs?)$/i.test(clean)) {
      continue;
    }
    let canonicalQuery = clean;
    for (const [rx, replacement] of QUERY_SYNONYMS) {
      if (rx.test(canonicalQuery)) {
        // Keep exact specific products (e.g., "Tata Salt Lite", "Khapli Atta", "Gluten-Free Atta")
        const isQualifiedSalt = replacement === 'Salt' && /lite|low|sodium|sendha|rock|black|kala/i.test(canonicalQuery);
        const isQualifiedAtta = replacement === 'Whole Wheat Atta' && /khapli|multigrain|gluten|ragi|jowar|bajra|besan/i.test(canonicalQuery);
        if (!isQualifiedSalt && !isQualifiedAtta) {
          canonicalQuery = replacement;
        }
        break;
      }
    }
    results.push({
      raw,
      type: detectCategory(`${raw} ${canonicalQuery}`),
      canonicalQuery,
      qty,
    });
  }
  return results;
}

/**
 * Pluggable async entry point ready for live WhatsApp webhook integration.
 * Uses `extractor` (Gemini/Sarvam) when provided, otherwise falls back cleanly
 * to the deterministic multilingual rule parser.
 */
export async function parseQueryWithExtractor(
  rawQuery: string,
  extractor?: LlmIntentExtractor
): Promise<{ language: DetectedMessageLanguage; intents: ParsedIntent[] }> {
  const language = detectMessageLanguage(rawQuery);
  if (extractor) {
    try {
      const llmIntents = await extractor(rawQuery, language);
      if (Array.isArray(llmIntents) && llmIntents.length > 0) {
        return { language, intents: llmIntents };
      }
    } catch {
      // Fall through cleanly to deterministic multilingual parser
    }
  }
  return { language, intents: parseNaturalQuery(rawQuery) };
}
