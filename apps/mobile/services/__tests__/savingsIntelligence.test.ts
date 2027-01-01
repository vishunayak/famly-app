import test from 'node:test';
import assert from 'node:assert/strict';
import type { GenericSaltAlternative } from '@app/shared';
import type { CartBasketItem } from '../../context/HouseholdContext';
import {
  analyzeStoreSplitFeeRisk,
  buildBatchedGenericWhatsAppDraft,
  collectBatchedGenericMatches,
  formatRelativeAge,
  isPriceFresh,
  parseUnitPrice,
} from '../savingsIntelligence';

const makeItem = (overrides: Partial<CartBasketItem>): CartBasketItem => ({
  id: 'it-1',
  category: 'Grocery',
  name: 'Test Item',
  shortLabel: 'Test Item',
  packLabel: '1 pack',
  store: 'tata_1mg',
  price: 100,
  mrp: 120,
  priceVerified: true,
  qty: 1,
  whySuggested: 'test',
  status: 'active',
  url: 'https://example.com',
  ...overrides,
});

const STORE_NAMES = {
  tata_1mg: 'Tata 1mg',
  amazon_pharmacy: 'Amazon',
  amazon_now: 'Amazon Now',
  firstclub: 'FirstClub',
};

const GENERICS: GenericSaltAlternative[] = [
  {
    id: 'g-telma',
    brandedName: 'Telma 40',
    brandedStore: 'tata_1mg',
    saltComposition: 'Telmisartan 40mg',
    genericName: 'Telmisartan 40mg Generic',
    genericManufacturer: 'Zeelab',
    brandedPriceInr: 476,
    genericPriceInr: 136,
    savingsInr: 340,
    packLabel: 'Strip of 30',
    inStock: true,
    requiresDoctorConfirm: true,
  },
  {
    id: 'g-eco',
    brandedName: 'Ecosprin 75',
    brandedStore: 'tata_1mg',
    saltComposition: 'Aspirin 75mg',
    genericName: 'Aspirin 75mg Generic',
    genericManufacturer: 'Jan Aushadhi',
    brandedPriceInr: 12,
    genericPriceInr: 5,
    savingsInr: 7,
    packLabel: 'Strip of 14',
    inStock: true,
    requiresDoctorConfirm: true,
  },
];

test('parseUnitPrice calculates exact units and returns null when unverified or ambiguous', () => {
  assert.equal(parseUnitPrice('Telma 40 Tablet', 'Strip of 30', 476, true)?.display, '₹16/tab');
  assert.equal(parseUnitPrice('Accu-Chek Active', 'Box of 50 strips', 986, true)?.display, '₹20/strip');
  assert.equal(parseUnitPrice('Khapli Atta', '5 kg', 350, true)?.display, '₹70/kg');
  assert.equal(parseUnitPrice('Fresh Spinach', '500g', 45, true)?.display, '₹9.0/100g');
  assert.equal(parseUnitPrice('Fresh Milk', '1 L', 64, true)?.display, '₹64/L');
  assert.equal(parseUnitPrice('Curd Cup', '400 ml', 40, true)?.display, '₹10/100ml');

  // Strict honesty: never invent unit price for unverified/zero/ambiguous packs
  assert.equal(parseUnitPrice('Telma 40', 'Strip of 30', 476, false), null);
  assert.equal(parseUnitPrice('Khapli Atta', '5 kg', 0, true), null);
  assert.equal(parseUnitPrice('Surprise Item', '1 pack', 120, true), null);
});

test('analyzeStoreSplitFeeRisk flags tiny split baskets only across 2+ stores', () => {
  const singleStore = {
    tata_1mg: [makeItem({ price: 50, store: 'tata_1mg' })],
    amazon_pharmacy: [],
    amazon_now: [],
    firstclub: [],
  };
  assert.equal(analyzeStoreSplitFeeRisk(singleStore, STORE_NAMES).length, 0);

  const splitRisk = {
    tata_1mg: [makeItem({ id: '1', price: 476, store: 'tata_1mg' })],
    amazon_pharmacy: [],
    amazon_now: [makeItem({ id: '2', price: 28, store: 'amazon_now' })],
    firstclub: [],
  };
  const alerts = analyzeStoreSplitFeeRisk(splitRisk, STORE_NAMES);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].storeKey, 'amazon_now');
  assert.equal(alerts[0].suggestedTargetStoreName, 'Tata 1mg');
  assert.match(alerts[0].message, /Small ₹28 basket/);

  const healthySplit = {
    tata_1mg: [makeItem({ id: '1', price: 476, store: 'tata_1mg' })],
    amazon_pharmacy: [],
    amazon_now: [makeItem({ id: '2', price: 320, store: 'amazon_now' })],
    firstclub: [],
  };
  assert.equal(analyzeStoreSplitFeeRisk(healthySplit, STORE_NAMES).length, 0);
});

test('collectBatchedGenericMatches deduplicates and builds honest doctor WhatsApp draft', () => {
  const matches = collectBatchedGenericMatches(
    ['Telma 40 Tablet', 'Telma 40 Extra', 'Ecosprin 75 Tablet'],
    GENERICS
  );
  assert.equal(matches.length, 2);

  const draft = buildBatchedGenericWhatsAppDraft('FamlyNest', 'Papa', matches);
  assert.match(draft, /FamlyNest/);
  assert.match(draft, /Papa/);
  assert.match(draft, /Telmisartan 40mg/);
  assert.match(draft, /~₹347\/pack/);
  assert.match(draft, /never switch without your confirmation/i);
});

test('formatRelativeAge and isPriceFresh handle valid, stale, and invalid timestamps', () => {
  const now = Date.now();
  assert.equal(formatRelativeAge(new Date(now - 30 * 1000).toISOString()), 'just now');
  assert.equal(formatRelativeAge(new Date(now - 15 * 60 * 1000).toISOString()), '15m ago');
  assert.equal(formatRelativeAge(new Date(now - 5 * 3600 * 1000).toISOString()), '5h ago');
  assert.equal(formatRelativeAge(new Date(now - 3 * 24 * 3600 * 1000).toISOString()), '3d ago');
  assert.equal(formatRelativeAge(null), null);
  assert.equal(formatRelativeAge('not-a-date'), null);

  assert.equal(isPriceFresh(new Date(now - 2 * 3600 * 1000).toISOString(), 24), true);
  assert.equal(isPriceFresh(new Date(now - 30 * 3600 * 1000).toISOString(), 24), false);
  assert.equal(isPriceFresh(null, 24), false);
});

test('Priority 3: optimizeSplitCart weighs delivery fees and respects household split threshold', async () => {
  const { optimizeSplitCart } = await import('../savingsIntelligence');

  // Splitting saves only ₹15 on item price, but triggers an extra ₹40 delivery fee -> Single store wins!
  const singleWins = optimizeSplitCart([
    {
      itemId: 'i1',
      name: 'Telma 40 Tablet',
      qty: 1,
      quotes: {
        tata_1mg: { storeKey: 'tata_1mg', priceInr: 476, inStock: true },
        amazon_pharmacy: { storeKey: 'amazon_pharmacy', priceInr: 495, inStock: true },
      },
    },
    {
      itemId: 'i2',
      name: 'Shelcal 500mg',
      qty: 1,
      quotes: {
        tata_1mg: { storeKey: 'tata_1mg', priceInr: 145, inStock: true },
        amazon_pharmacy: { storeKey: 'amazon_pharmacy', priceInr: 130, inStock: true },
      },
    },
  ]);
  assert.equal(singleWins.recommendedMode, 'single_store');
  assert.equal(singleWins.bestSingleStore?.storeKey, 'tata_1mg');
  assert.equal(singleWins.bestSingleStore?.landedTotalInr, 621); // >499 free delivery

  // Large split savings (₹120 net after fees) -> Split wins at default ₹25 threshold
  const splitWins = optimizeSplitCart([
    {
      itemId: 'm1',
      name: 'Telma 40',
      qty: 1,
      quotes: {
        tata_1mg: { storeKey: 'tata_1mg', priceInr: 520, inStock: true },
        amazon_pharmacy: { storeKey: 'amazon_pharmacy', priceInr: 680, inStock: true },
      },
    },
    {
      itemId: 'm2',
      name: 'Accu-Chek Strips',
      qty: 1,
      quotes: {
        tata_1mg: { storeKey: 'tata_1mg', priceInr: 1120, inStock: true },
        amazon_pharmacy: { storeKey: 'amazon_pharmacy', priceInr: 920, inStock: true },
      },
    },
  ]);
  assert.equal(splitWins.recommendedMode, 'split_cart');
  assert.ok(splitWins.netSavingsVsBestSingleInr >= 100);
});

test('Priority 1 & 3: Swap price preview, chronic 30-tab pack arbitrage, and 8-salt generics memory work cleanly', async () => {
  const {
    analyzePackSizeValue,
    CHRONIC_SALT_GENERIC_CATALOG,
    isGenericConfirmedForMember,
    resolveSwapPricePreview,
  } = await import('../savingsIntelligence');

  const packHint = analyzePackSizeValue('Telma 40 Tablet', 'Strip of 15', 248, true);
  assert.ok(packHint);
  assert.equal(packHint.recommendedPackLabel, 'Strip of 30');
  assert.equal(analyzePackSizeValue('Telma 40 Tablet', 'Strip of 30', 476, true), null);

  const swapPreview = resolveSwapPricePreview({
    originalPrice: 28,
    targetName: 'Tata Salt Lite (Low Sodium)',
  });
  assert.equal(swapPreview.targetPriceInr, 45);
  assert.equal(swapPreview.deltaInr, 17);
  assert.equal(swapPreview.targetPriceVerified, false);

  assert.ok(CHRONIC_SALT_GENERIC_CATALOG.length >= 8);
  const confirmed = isGenericConfirmedForMember(
    CHRONIC_SALT_GENERIC_CATALOG[0],
    'fam_papa',
    {
      householdId: 'hh',
      updatedAt: '',
      swapAffinity: {},
      dismissedSoftSwapKeys: [],
      splitSavingsThresholdInr: 25,
      confirmedGenericsByMember: { fam_papa: ['telmisartan 40mg'] },
      declinedGenericsByMember: {},
      storeReliabilityBias: {},
      eventCount: 1,
    }
  );
  assert.equal(confirmed, true);
});
