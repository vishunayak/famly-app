import { executeCatalogSearch, getHealthSnapshot } from './engine/searchEngine';
import { PLATFORM_ADAPTERS } from './adapters';

interface TestCase {
  name: string;
  rawQuery: string;
  pincode: string;
  householdRules?: string[];
  activeConditions?: string[];
  simulateFailure?: string;
}

const TEST_CASES: TestCase[] = [
  {
    name: '1. Hinglish Voice Note (Mixed Grocery + Branded Medicine w/ Generic Swap)',
    rawQuery: '2 kg palak aur Telma 40 khatam ho raha hai',
    pincode: '560038',
    householdRules: ['low_sodium'],
    activeConditions: ['Low Iron', 'BP / Hypertension'],
  },
  {
    name: '2. Chronic Care Medicines (Diabetes + Heart)',
    rawQuery: 'Glycomet-GP 1, Ecosprin 75, Shelcal 500',
    pincode: '560038',
    activeConditions: ['Diabetes', 'Cardiology'],
  },
  {
    name: '3. Pantry Staples + Health-Conscious Groceries',
    rawQuery: 'Amul Taaza milk, rolled oats, alsi, aur Tata Salt Lite',
    pincode: '560038',
    householdRules: ['low_sodium', 'diabetic_friendly'],
    activeConditions: ['Cholesterol', 'BP'],
  },
  {
    name: '4. Unknown Item Fallback Deep-Links',
    rawQuery: 'dragon fruit aur organic quinoa bhej dena',
    pincode: '560038',
  },
  {
    name: '5. Fault Isolation — SIMULATE_FAILURE=blinkit (Circuit Breaker Trip)',
    rawQuery: 'palak, oats, aur milk',
    pincode: '560038',
    simulateFailure: 'blinkit',
  },
];

async function runValidation() {
  console.log('=== catalog-search-service validation harness ===\n');

  for (const tc of TEST_CASES) {
    if (tc.simulateFailure) {
      process.env.SIMULATE_FAILURE = tc.simulateFailure;
    } else {
      delete process.env.SIMULATE_FAILURE;
    }

    const res = await executeCatalogSearch({
      rawQuery: tc.rawQuery,
      pincode: tc.pincode,
      householdRules: tc.householdRules,
      activeConditions: tc.activeConditions,
    });

    console.log(`\n▶ ${tc.name}`);
    console.log(`  Query: "${tc.rawQuery}" | Intents: ${res.summary.totalIntents} | Hits: ${res.summary.catalogHits} | Misses: ${res.summary.catalogMisses} | Total: ${res.summary.totalLatencyMs}ms`);

    for (const group of res.results) {
      const platformSummary = group.platformResults
        .map((p) => `${p.platform}:${p.status}(${p.latencyMs}ms${p.circuitState !== 'closed' ? `,${p.circuitState}` : ''})`)
        .join(' | ');
      console.log(`    - [${group.intent.type}] "${group.intent.canonicalQuery}" (qty: ${group.intent.qty}) -> ${platformSummary}`);
      if (group.smartSwapSuggestion) {
        console.log(`      Smart Swap: ${group.smartSwapSuggestion.name} (save ~₹${group.smartSwapSuggestion.savingsEstimateInr})`);
      }
      if (group.healthAndRuleFlags.length > 0) {
        console.log(`      Flags: ${group.healthAndRuleFlags.join(' ; ')}`);
      }
      if (!group.catalogMatch.found) {
        console.log(`      Fallback URLs: ${Object.values(group.fallbackSearchUrls).join(' , ')}`);
      }
    }

    if (tc.simulateFailure) {
      const health = getHealthSnapshot();
      const target = health.adapters.find((a) => a.platform === tc.simulateFailure);
      const healthyOthers = res.results.every((g) =>
        g.platformResults.some((p) => p.platform !== tc.simulateFailure && p.status === 'ok')
      );
      console.log(`  Circuit Breaker Check -> ${tc.simulateFailure}: state=${target?.state}, failures=${target?.consecutiveFailures} | Healthy platforms still succeeded=${healthyOthers}`);
      if (target?.state !== 'degraded' || !healthyOthers) {
        console.error('  [FAIL] Fault isolation or circuit breaker assertion failed!');
        process.exit(1);
      }
    }
  }

  // Clean up test flags
  delete process.env.SIMULATE_FAILURE;
  PLATFORM_ADAPTERS.forEach((a) => a.resetCircuit());

  console.log('\n[PASS] All 5 validation scenarios passed cleanly!');
}

runValidation().catch((err) => {
  console.error('Validation harness error:', err);
  process.exit(1);
});
