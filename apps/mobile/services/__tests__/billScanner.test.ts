import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBillWhatsAppUpdate,
  parseBillTextOrOcr,
  parseBillWithExtractor,
} from '../billScanner';
import {
  findMatchingUtilityAccount,
  findProviderByKey,
  suggestProvidersForPin,
  validateConsumerId,
} from '../billProviders';

test('parseBillTextOrOcr parses Indian electricity bill SMS cleanly', () => {
  const draft = parseBillTextOrOcr(
    'BESCOM Bill for Account ID 4920184712: Amt Rs. 1,850.40 is due on 05 Jan 2027. Please pay before due date.'
  );
  assert.equal(draft.category, 'electricity');
  assert.equal(draft.provider, 'BESCOM');
  assert.equal(draft.consumerNumber, '4920184712');
  assert.equal(draft.amountInr, 1850);
  assert.equal(draft.dueDate, '05 Jan 2027');
  assert.equal(draft.confidence, 'high');
});

test('parseBillTextOrOcr detects LPG gas provider and official booking number', () => {
  const draft = parseBillTextOrOcr(
    'Indane Gas refill reminder for LPG ID 7210948271. Estimated Rs 903.'
  );
  assert.equal(draft.category, 'gas');
  assert.equal(draft.provider, 'Indane Gas');
  assert.equal(draft.consumerNumber, '7210948271');
  assert.equal(draft.amountInr, 903);
  assert.equal(draft.bookingPhone, '917588888824');
});

test('parseBillTextOrOcr handles broadband and low-confidence vague messages honestly', () => {
  const bb = parseBillTextOrOcr('ACT Fibernet bill of INR 1,178 due by 12/01/2027');
  assert.equal(bb.category, 'broadband');
  assert.equal(bb.provider, 'ACT Fibernet');
  assert.equal(bb.amountInr, 1178);
  assert.equal(bb.dueDate, '12/01/2027');

  const vague = parseBillTextOrOcr('beta bill aa gaya');
  assert.equal(vague.amountInr, null);
  assert.equal(vague.consumerNumber, null);
  assert.equal(vague.confidence, 'low');
});

test('parseBillWithExtractor falls back cleanly when vision extractor fails', async () => {
  const res = await parseBillWithExtractor(
    { text: 'MSEDCL Consumer No. 1234567890 amount ₹2,410 due on 18 Jan 2027' },
    {
      async extract() {
        throw new Error('vision offline');
      },
    }
  );
  assert.equal(res.source, 'text_parser');
  assert.equal(res.draft.provider, 'MSEDCL');
  assert.equal(res.draft.amountInr, 2410);
});

test('buildBillWhatsAppUpdate explicitly states coordinator paid via own UPI/bank', () => {
  const paidMsg = buildBillWhatsAppUpdate({
    action: 'paid',
    actorName: 'Kavya',
    title: 'BESCOM Electricity',
    amountInr: 1850,
    appName: 'FamlyNest',
  });
  assert.match(paidMsg, /Kavya paid BESCOM Electricity \(₹1850\)/);
  assert.match(paidMsg, /own UPI\/bank app/);
  assert.doesNotMatch(paidMsg, /\b(owes?|debt|settle|unpaid)\b/i);
});

test('suggestProvidersForPin sorts local providers first for Indian PIN prefixes', () => {
  const blrElec = suggestProvidersForPin('560066', 'electricity');
  assert.equal(blrElec[0].provider.key, 'bescom');
  assert.equal(blrElec[0].localMatch, true);

  const blrWater = suggestProvidersForPin('560066', 'water');
  assert.equal(blrWater[0].provider.key, 'bwssb');
  assert.equal(blrWater[0].localMatch, true);

  const udupiElec = suggestProvidersForPin('576107', 'electricity');
  assert.equal(udupiElec[0].provider.key, 'mescom');
  assert.equal(udupiElec[0].localMatch, true);

  const mumElec = suggestProvidersForPin('400001', 'electricity');
  assert.equal(mumElec[0].provider.key, 'tata_power');
  assert.equal(mumElec[0].localMatch, true);
  assert.equal(mumElec.some((p) => p.provider.key === 'adani_electricity' && p.localMatch), true);
});

test('validateConsumerId enforces provider format when non-empty and allows optional blanks', () => {
  const bescom = findProviderByKey('bescom');
  assert.equal(validateConsumerId(bescom, '').valid, true);
  assert.equal(validateConsumerId(bescom, '4920184712').valid, true);
  const bad = validateConsumerId(bescom, '123');
  assert.equal(bad.valid, false);
  assert.match(bad.hint || '', /10-digit/);

  const msedcl = findProviderByKey('msedcl');
  assert.equal(validateConsumerId(msedcl, '123456789012').valid, true);
  assert.equal(validateConsumerId(msedcl, '12345').valid, false);
});

test('parseBillTextOrOcr populates providerKey, official portal URL, and safe actions', () => {
  const draft = parseBillTextOrOcr('BESCOM Account ID 4920184712 amt Rs. 1,420 due on 10 Feb 2027');
  assert.equal(draft.providerKey, 'bescom');
  assert.equal(draft.officialPortalUrl, 'https://www.bescom.co.in/');
  assert.deepEqual(draft.actions, ['copy_id', 'official_portal', 'upi_handoff']);
});

test('findMatchingUtilityAccount matches repeat SMS/photo scans to saved account without duplicates', () => {
  const saved = [
    {
      id: 'uacc_1',
      memberId: 'mem_papa',
      category: 'electricity' as const,
      providerKey: 'bescom',
      providerName: 'BESCOM',
      consumerNumber: '4920184712',
    },
    {
      id: 'uacc_2',
      memberId: 'mem_amma',
      category: 'gas' as const,
      providerKey: 'indane',
      providerName: 'Indane Gas',
      consumerNumber: '7210948271',
    },
  ];

  // Exact ID match (ignores spacing/dashes)
  const byId = findMatchingUtilityAccount(saved, {
    providerKey: 'bescom',
    consumerNumber: '4920-1847-12',
  });
  assert.equal(byId?.id, 'uacc_1');

  // Fallback match by memberId + providerKey when SMS omits ID
  const byMember = findMatchingUtilityAccount(
    saved,
    { providerKey: 'indane', provider: 'Indane Gas', consumerNumber: null },
    'mem_amma'
  );
  assert.equal(byMember?.id, 'uacc_2');

  // Unknown provider returns null
  const miss = findMatchingUtilityAccount(saved, {
    providerKey: 'act_fibernet',
    consumerNumber: '99998888',
  });
  assert.equal(miss, null);
});
