import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectMessageLanguage,
  parseNaturalQuery,
  parseQueryWithExtractor,
} from './parser';

test('detectMessageLanguage classifies scripts and Hinglish/Roman Indic accurately', () => {
  assert.equal(detectMessageLanguage('2 kg rice and olive oil'), 'en');
  assert.equal(detectMessageLanguage('1 kg palak, 500g dahi, mangwa do.'), 'hinglish');
  assert.equal(detectMessageLanguage('1 kg पालक और दही भेज दो'), 'hi_mr');
  assert.equal(detectMessageLanguage('2 ಪಾಲಕ್ ಮತ್ತು ಹಾಲು ಕಳಿಸಿ'), 'kn');
  assert.equal(detectMessageLanguage('Telma 40 theernd, kadapule bodu'), 'tulu');
  assert.equal(detectMessageLanguage('தயிர் மற்றும் பால் வேணும்'), 'ta');
  assert.equal(detectMessageLanguage('పెరుగు మరియు పాలు కావాలి'), 'te');
  assert.equal(detectMessageLanguage('പാൽ വേണം'), 'ml');
  assert.equal(detectMessageLanguage('દૂધ અને દહીં'), 'gu');
  assert.equal(detectMessageLanguage('দুধ এবং দই'), 'bn');
});

test('parseNaturalQuery handles Hinglish fillers, trailing punctuation, and quantities', () => {
  const intents = parseNaturalQuery('1 kg palak, 500g dahi, normal atta, mangwa do.');
  assert.equal(intents.length, 3);
  assert.deepEqual(
    intents.map((i) => ({ q: i.canonicalQuery, qty: i.qty, type: i.type })),
    [
      { q: 'Fresh Spinach (Palak)', qty: '1 kg', type: 'grocery' },
      { q: 'Fresh Curd (Dahi)', qty: '500g', type: 'grocery' },
      { q: 'Whole Wheat Atta', qty: '1', type: 'grocery' },
    ]
  );
});

test('parseNaturalQuery handles Kanglish and drops bare trailing unit clauses', () => {
  const med = parseNaturalQuery('Telma 40 mugide, ondu strip kalisi');
  assert.equal(med.length, 1);
  assert.equal(med[0].canonicalQuery, 'Telma 40');
  assert.equal(med[0].type, 'medicine');

  const groc = parseNaturalQuery('2 pack mosaru mattu haalu beku');
  assert.deepEqual(
    groc.map((i) => ({ q: i.canonicalQuery, qty: i.qty, type: i.type })),
    [
      { q: 'Fresh Curd (Dahi)', qty: '2 pack', type: 'grocery' },
      { q: 'Fresh Milk', qty: '1', type: 'grocery' },
    ]
  );
});

test('parseNaturalQuery handles Tanglish, Tenglish, Marathi, and Devanagari scripts', () => {
  const ta = parseNaturalQuery('thayir venum, anuppu');
  assert.deepEqual(ta.map((i) => i.canonicalQuery), ['Fresh Curd (Dahi)']);

  const te = parseNaturalQuery('perugu mariyu paalu kavali');
  assert.deepEqual(te.map((i) => i.canonicalQuery), ['Fresh Curd (Dahi)', 'Fresh Milk']);

  const mr = parseNaturalQuery('dahi ani doodh pathva');
  assert.deepEqual(mr.map((i) => i.canonicalQuery), ['Fresh Curd (Dahi)', 'Fresh Milk']);

  const hi = parseNaturalQuery('1 kg पालक और दही भेज दो');
  assert.deepEqual(
    hi.map((i) => ({ q: i.canonicalQuery, qty: i.qty })),
    [
      { q: 'Fresh Spinach (Palak)', qty: '1 kg' },
      { q: 'Fresh Curd (Dahi)', qty: '1' },
    ]
  );
});

test('parseNaturalQuery preserves qualified salt and atta variants', () => {
  const res = parseNaturalQuery('tata salt lite, khapli atta, gluten-free atta');
  assert.deepEqual(
    res.map((i) => i.canonicalQuery),
    ['tata salt lite', 'khapli atta', 'gluten-free atta']
  );
});

test('parseNaturalQuery classifies OTC NSAIDs and regional medicine terms as medicine', () => {
  const nsaid = parseNaturalQuery('ibuprofen, combiflam, diclofenac');
  assert.ok(nsaid.every((i) => i.type === 'medicine'));

  const regional = parseNaturalQuery('BP wali goli, Atorva 10, Thyronorm 50');
  assert.ok(regional.every((i) => i.type === 'medicine'));
});

test('parseQueryWithExtractor prefers LLM result and falls back cleanly on errors', async () => {
  const mocked = await parseQueryWithExtractor('dahi bhej do', async (_q, lang) => {
    assert.equal(lang, 'hinglish');
    return [{ raw: 'dahi', type: 'grocery', canonicalQuery: 'Low Fat Curd', qty: '500g' }];
  });
  assert.equal(mocked.language, 'hinglish');
  assert.equal(mocked.intents[0].canonicalQuery, 'Low Fat Curd');

  const thrown = await parseQueryWithExtractor('1 kg palak', async () => {
    throw new Error('LLM timeout');
  });
  assert.equal(thrown.intents.length, 1);
  assert.equal(thrown.intents[0].canonicalQuery, 'Fresh Spinach (Palak)');

  const empty = await parseQueryWithExtractor('2 pack dahi', async () => []);
  assert.equal(empty.intents.length, 1);
  assert.equal(empty.intents[0].canonicalQuery, 'Fresh Curd (Dahi)');
});

test('brand-agnostic compound tags & chronic generic catalog evaluate accurately', async () => {
  const { buildValidationCatalogItems } = await import('../../shared/src');
  const { evaluateDietaryAndClinicalFlags, isExactSaltSwapMatch } = await import('./ruleMatcher');

  const items = buildValidationCatalogItems();
  const coldact = items.find((i) => i.id === 'med-coldact-otc')!;
  const digene = items.find((i) => i.id === 'med-digene-antacid')!;
  const coconut = items.find((i) => i.id === 'groc-coconut-water')!;
  const atorva = items.find((i) => i.id === 'med-atorva-10')!;
  const glycomet = items.find((i) => i.id === 'med-glycomet-gp1')!;

  const coldFlags = evaluateDietaryAndClinicalFlags(coldact, ['low_sodium'], ['BP / Hypertension']);
  assert.ok(coldFlags.some((f) => /decongestant/i.test(f)));

  const digeneFlags = evaluateDietaryAndClinicalFlags(digene, [], ['Thyroid']);
  assert.ok(digeneFlags.some((f) => /4 hours/i.test(f)));

  const cocoFlags = evaluateDietaryAndClinicalFlags(coconut, [], ['Kidney / Potassium']);
  assert.ok(cocoFlags.some((f) => /potassium/i.test(f)));

  assert.equal(isExactSaltSwapMatch(atorva), true);
  assert.equal(isExactSaltSwapMatch(glycomet), true);
});
