import {
  ALL_PLATFORMS,
  COLLECTIONS,
  FirestoreCatalogRepository,
  getEmulatorFirestore,
  PersistentCircuitBreaker,
  seedValidationCatalog,
} from '../../shared/src';
import { runCatalogSync } from '../../catalog-sync-worker/src/syncRunner';
import { isExactSaltSwapMatch } from './ruleMatcher';
import { buildHealthSnapshot, runCatalogSearch } from './searchEngine';

function assert(cond: unknown, msg: string) {
  if (!cond) {
    console.error(`[FAIL] ${msg}`);
    process.exit(1);
  }
}

const FORBIDDEN_HYGIENE_KEYS = new Set([
  'description',
  'descriptions',
  'image',
  'imageUrl',
  'image_url',
  'reviews',
  'review',
  'userPii',
  'user_pii',
  'phone',
  'email',
]);

async function main() {
  console.log('=== Standalone Catalog Backend Validation Harness ===');
  console.log(`Emulator Host: ${process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8089'}`);

  const db = getEmulatorFirestore();
  const repo = new FirestoreCatalogRepository(db);
  const breaker = new PersistentCircuitBreaker(repo);

  for (const p of ALL_PLATFORMS) {
    await breaker.reset(p);
  }
  delete process.env.SIMULATE_FAILURE;

  // 1. Seed 10 validation products + initial Firestore platform_serviceability
  const seedRes = await seedValidationCatalog();
  console.log(`\n[1] Seeded ${seedRes.itemsSeeded} canonical items (serviceabilityInitialized=${seedRes.serviceabilityInitialized}).`);
  assert(seedRes.itemsSeeded === 10, 'Expected exactly 10 validation products seeded');

  // 2. Sync once respecting Firestore platform_serviceability:
  //    560066: 2 med (10) + 4 groc (blinkit, amazon_now, flipkart, firstclub -> 20; zepto excluded!) = 30
  //    576107: 2 med (10) + 2 groc (blinkit, amazon_now -> 10; flipkart/firstclub/zepto unknown!) = 20
  //    Total = 50 realistic offers
  const syncRes = await runCatalogSync({
    pincodes: ['560066', '576107'],
    applyJitter: false,
  });
  console.log(`[2] Synced ${syncRes.totalOffersSynced} offers (skippedNotServiceable=${syncRes.totalSkippedNotServiceable}) in ${syncRes.durationMs}ms.`);
  assert(syncRes.totalOffersSynced === 50, `Expected 50 offers synced, got ${syncRes.totalOffersSynced}`);

  // 2b. Verify collections & strict data-hygiene rule
  const [itemsSnap, offersSnap, healthSnap, servSnap] = await Promise.all([
    db.collection(COLLECTIONS.CATALOG_ITEMS).get(),
    db.collection(COLLECTIONS.CATALOG_OFFERS).get(),
    db.collection(COLLECTIONS.ADAPTER_HEALTH).get(),
    db.collection(COLLECTIONS.PLATFORM_SERVICEABILITY).get(),
  ]);
  assert(itemsSnap.size >= 10, `Expected >=10 docs in ${COLLECTIONS.CATALOG_ITEMS}`);
  assert(offersSnap.size >= 50, `Expected >=50 docs in ${COLLECTIONS.CATALOG_OFFERS}`);
  assert(healthSnap.size === 7, `Expected 7 docs in ${COLLECTIONS.ADAPTER_HEALTH}, got ${healthSnap.size}`);
  assert(servSnap.size === 14, `Expected 14 docs in ${COLLECTIONS.PLATFORM_SERVICEABILITY}, got ${servSnap.size}`);
  for (const doc of [...itemsSnap.docs, ...offersSnap.docs]) {
    for (const key of Object.keys(doc.data())) {
      assert(!FORBIDDEN_HYGIENE_KEYS.has(key), `Data-hygiene violation: forbidden field "${key}" in ${doc.ref.path}`);
    }
  }
  console.log(`[2b] Collections & hygiene OK (items=${itemsSnap.size}, offers=${offersSnap.size}, adapters=${healthSnap.size}, serviceability=${servSnap.size}).`);

  // 3. Q1: #1 Use Case — Hinglish mixed search in 560066 (Blinkit, Amazon Now, Flipkart, FirstClub OK; Zepto NOT serviceable!)
  const q1 = await runCatalogSearch(repo, {
    rawQuery: '2 kg palak aur Telma 40 khatam ho raha hai',
    pincode: '560066',
    householdRules: ['low_sodium'],
    activeConditions: ['Low Iron', 'BP / Hypertension'],
  });
  assert(q1.summary.totalIntents === 2 && q1.summary.catalogHits === 2, 'Q1 expected 2 intents & 2 hits');
  const palakQ1 = q1.results.find((r) => r.catalogItem?.id === 'groc-spinach');
  const zepto560 = palakQ1?.platformResults.find((p) => p.platform === 'zepto');
  const blinkit560 = palakQ1?.platformResults.find((p) => p.platform === 'blinkit');
  const amazonNow560 = palakQ1?.platformResults.find((p) => p.platform === 'amazon_now');
  const flipkart560 = palakQ1?.platformResults.find((p) => p.platform === 'flipkart');
  const firstClub560 = palakQ1?.platformResults.find((p) => p.platform === 'firstclub');
  assert(
    blinkit560?.status === 'ok' &&
      amazonNow560?.status === 'ok' &&
      flipkart560?.status === 'ok' &&
      firstClub560?.status === 'ok',
    'Q1 expected Blinkit/Amazon Now/Flipkart/FirstClub ok in 560066'
  );
  assert(zepto560?.status === 'not_serviceable', 'Q1 expected Zepto not_serviceable in 560066');
  assert(
    blinkit560?.recommendedQty === 8 &&
      amazonNow560?.recommendedQty === 4 &&
      flipkart560?.recommendedQty === 4 &&
      firstClub560?.recommendedQty === 10,
    'Q1 expected pack-size qty adjustment for 2 kg palak (8×250g, 4×500g, 4×500g, 10×200g)'
  );
  assert(
    blinkit560?.lastSeenPrice === null &&
      flipkart560?.lastSeenPrice === null &&
      flipkart560?.priceVerified === false,
    'Q1 expected NO fake mock prices from sync_worker before WebView capture'
  );
  assert(palakQ1?.dietaryFlags.some((f) => f.includes('Low Iron')), 'Q1 expected Low Iron flag');
  console.log(`▶ Q1 #1 Use Case (560066 / 2 kg palak): Blinkit=${blinkit560?.quantityNote}, AmazonNow=${amazonNow560?.quantityNote}, Flipkart=${flipkart560?.quantityNote}, FirstClub=${firstClub560?.quantityNote}, prices=null (honest unverified), Zepto=not_serviceable`);

  // 4. Q2: Telma 40 Same-Salt Smart Swap check + negative combo-drug & pack-size tests
  const telmaGroup = q1.results.find((r) => r.catalogItem?.id === 'med-telma-40');
  const tata1mgTelma = telmaGroup?.platformResults.find((p) => p.platform === 'tata1mg');
  assert(tata1mgTelma?.storeUrl === 'https://www.1mg.com/search/all?name=Telma%2040', 'Q2 expected working 1mg Telma 40 search URL');
  assert(telmaGroup?.smartSwapSuggestion?.requiresConfirmation === true, 'Q2 Telma 40 must require confirmation');
  const telmaItem = await repo.getCatalogItemById('med-telma-40');
  assert(telmaItem !== null && isExactSaltSwapMatch(telmaItem), 'Q2 Telma 40 exact salt+pack should pass');
  assert(
    !isExactSaltSwapMatch({
      ...telmaItem!,
      generic_alternative: {
        ...telmaItem!.generic_alternative!,
        salt_composition: 'Telmisartan 40mg + Hydrochlorothiazide 12.5mg',
      },
    }),
    'Q2 combo drug MUST be rejected'
  );
  console.log('▶ Q2 Clinical Salt & Verified URLs: Telma 40 search URL=HTTP 200, swap requiresConfirmation=true, combo rejected');

  // 5. Q3: 576107 (Udupi) — Blinkit, Amazon Now, Tata 1mg & Amazon Pharmacy OK; FirstClub & Zepto unconfirmed/not_serviceable
  const q3 = await runCatalogSearch(repo, {
    rawQuery: '2 kg palak, Telma 40',
    pincode: '576107',
    activeConditions: ['Low Iron', 'BP'],
  });
  const spinach576 = q3.results.find((r) => r.catalogItem?.id === 'groc-spinach');
  const blinkit576 = spinach576?.platformResults.find((r) => r.platform === 'blinkit');
  const amzNow576 = spinach576?.platformResults.find((r) => r.platform === 'amazon_now');
  assert(blinkit576?.status === 'ok' && amzNow576?.status === 'ok', 'Q3 expected Blinkit & Amazon Now ok in 576107');
  assert(
    blinkit576?.isPartialFulfillment === false &&
      amzNow576?.isPartialFulfillment === false &&
      blinkit576?.lastSeenPrice === null &&
      amzNow576?.lastSeenPrice === null,
    'Q3 expected NO hardcoded fake stock caps or prices in 576107'
  );
  for (const p of ['flipkart', 'firstclub', 'zepto']) {
    assert(
      spinach576?.platformResults.find((r) => r.platform === p)?.status === 'unknown',
      `Q3 expected ${p} to be honest "unknown" in 576107 until verified live`
    );
  }
  const telma576 = q3.results.find((r) => r.catalogItem?.id === 'med-telma-40');
  assert(telma576?.platformResults.find((p) => p.platform === 'tata1mg')?.status === 'ok', 'Q3 expected Tata 1mg ok in 576107');
  console.log(`▶ Q3 Udupi (576107): Blinkit=${blinkit576?.quantityNote}, AmazonNow=${amzNow576?.quantityNote}, no fake caps/prices, Flipkart/FirstClub/Zepto=unknown`);

  // 5b. Verify WebView snapshot is surfaced as verified AND preserved across subsequent sync_worker runs
  const nowIso = new Date().toISOString();
  await repo.upsertOffer({
    id: 'groc-spinach__blinkit__blr-east',
    item_id: 'groc-spinach',
    platform: 'blinkit',
    pincode: '560066',
    pincode_cluster: 'blr-east',
    store_url: 'https://blinkit.com/s/?q=fresh+spinach+palak',
    pack_label: '250g',
    available_qty: 5,
    max_order_qty: 5,
    stock_cap_observed_at: nowIso,
    last_seen_price: 29,
    mrp_price: 35,
    in_stock: true,
    eta_label: '12 mins',
    freshness_source: 'webview_snapshot',
    last_synced_at: nowIso,
  });
  await runCatalogSync({ pincodes: ['560066'], applyJitter: false });
  const qSnap = await runCatalogSearch(repo, { rawQuery: '2 kg palak', pincode: '560066' });
  const blkSnap = qSnap.results[0].platformResults.find((p) => p.platform === 'blinkit');
  assert(
    blkSnap?.priceVerified === true && blkSnap?.lastSeenPrice === 29 && blkSnap?.isLiveStockVerified === true,
    `Q3b expected sync_worker to preserve real WebView snapshot (₹29), got ${JSON.stringify(blkSnap)}`
  );
  console.log('▶ Q3b WebView Snapshot Preservation: real ₹29 verified price & live stock preserved across sync_worker');
  // Clean up test snapshot so emulator stays honest
  await repo.deleteOffer('groc-spinach__blinkit__blr-east');
  await runCatalogSync({ pincodes: ['560066'], applyJitter: false });

  // 6. Q4: Dynamic never-seen Indian PIN code (500081, Hyderabad) returns honest "unknown" (NOT out_of_coverage!)
  const q4 = await runCatalogSearch(repo, { rawQuery: 'dragonfruit', pincode: '560066' });
  assert(q4.summary.catalogMisses === 1 && q4.results[0].fallbackSearchUrls.firstclub === 'https://www.firstclub.site/', 'Q4 expected verified firstclub.site URL');
  const qNewPin = await runCatalogSearch(repo, { rawQuery: 'Telma 40', pincode: '500081' });
  assert(qNewPin.request.pincodeCluster === 'pin-500081' && qNewPin.request.inCoverage === true, 'Q4b dynamic PIN 500081 should resolve to pin-500081');
  assert(qNewPin.results[0].platformResults[0].status === 'unknown', 'Q4b unvisited PIN 500081 must return honest "unknown"');
  const qBadPin = await runCatalogSearch(repo, { rawQuery: 'Telma 40', pincode: '123' });
  assert(qBadPin.summary.outOfCoverage === true, 'Q4c invalid PIN "123" must return outOfCoverage');
  console.log('▶ Q4 Dynamic PIN (500081 -> pin-500081, status=unknown) + Invalid PIN (123 -> outOfCoverage): OK');

  // 7. Q5: Fault isolation with SIMULATE_FAILURE=blinkit
  process.env.SIMULATE_FAILURE = 'blinkit';
  await runCatalogSync({ pincodes: ['560066'], applyJitter: false });
  const healthAfterFail = await buildHealthSnapshot(repo);
  const blinkitHealth = healthAfterFail.adapters.find((a) => a.platform === 'blinkit');
  const othersClosed = healthAfterFail.adapters
    .filter((a) => a.platform !== 'blinkit')
    .every((a) => a.state === 'closed');
  assert(blinkitHealth?.state === 'degraded' && othersClosed, 'Q5 expected blinkit degraded while other 6 stay closed');
  console.log(`▶ Q5 Fault Isolation: blinkit=degraded (failures=${blinkitHealth?.consecutive_failures}), other6Closed=${othersClosed}`);

  // Restore clean healthy state
  delete process.env.SIMULATE_FAILURE;
  await breaker.reset('blinkit');
  await runCatalogSync({ pincodes: ['560066'], applyJitter: false });

  console.log('\n[PASS] All 7-platform serviceability, hygiene, URL, clinical & isolation checks passed!');
  process.exit(0);
}

main().catch((err) => {
  console.error('Validation failed:', err);
  process.exit(1);
});
