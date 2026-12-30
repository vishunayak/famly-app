import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCoordinatorInviteMessage,
  computeCoordinatorPlanBreakdown,
  formatMonthlyCareSpendWhatsApp,
  generateNestInviteCode,
  getAvailableOrderMonths,
  summarizeMonthlyCareSpend,
  validatePlannedShares,
} from '../coordinatorLedger';

test('generateNestInviteCode returns 6 unambiguous uppercase alphanumeric chars', () => {
  for (let i = 0; i < 20; i += 1) {
    const code = generateNestInviteCode();
    assert.match(code, /^[A-HJ-NP-Z2-9]{6}$/);
  }
});

test('summarizeMonthlyCareSpend scopes by month and attributes spend neutrally', () => {
  const orders = [
    { total: 1200, monthKey: 'Dec', placedByName: 'Arjun', placedByCoordinatorId: 'coord-owner' },
    { total: 800, monthKey: 'Dec', placedByName: 'Kavya', placedByCoordinatorId: 'coord-2' },
    { total: 500, monthKey: 'Dec', handledBy: 'arjun' },
    { total: 2310, monthKey: 'Nov', placedByName: 'Arjun' },
  ];

  const months = getAvailableOrderMonths(orders);
  assert.deepEqual(months, ['Dec', 'Nov']);

  const dec = summarizeMonthlyCareSpend(orders, 'Dec', 'Owner');
  assert.equal(dec.totalSpend, 2500);
  assert.equal(dec.totalOrders, 3);
  assert.equal(dec.contributors.length, 2);
  assert.equal(dec.contributors[0].name, 'Arjun');
  assert.equal(dec.contributors[0].totalSpend, 1700);
  assert.equal(dec.contributors[0].orderCount, 2);
  assert.equal(dec.contributors[0].sharePct, 68);
  assert.equal(dec.contributors[1].name, 'Kavya');
  assert.equal(dec.contributors[1].totalSpend, 800);
  assert.equal(dec.contributors[1].sharePct, 32);
});

test('formatMonthlyCareSpendWhatsApp stays neutral with zero debt/settlement language', () => {
  const summary = summarizeMonthlyCareSpend(
    [
      { total: 1500, monthKey: 'Dec', placedByName: 'Arjun' },
      { total: 900, monthKey: 'Dec', placedByName: 'Kavya' },
    ],
    'Dec',
    'You'
  );
  const text = formatMonthlyCareSpendWhatsApp(summary, 'FamlyNest');
  assert.match(text, /Family Care Spend \(Dec\) · FamlyNest/);
  assert.match(text, /- Arjun: ₹1500 \(1 order\)/);
  assert.match(text, /- Kavya: ₹900 \(1 order\)/);
  assert.match(text, /Total: ₹2400 across 2 orders/);
  assert.doesNotMatch(text, /\b(owes?|debt|settle|settled|unpaid|due)\b/i);
});

test('buildCoordinatorInviteMessage includes code and private-account reassurance', () => {
  const msg = buildCoordinatorInviteMessage({
    appName: 'FamlyNest',
    ownerName: 'Arjun',
    inviteCode: 'nest4k',
    invitedName: 'Kavya',
  });
  assert.match(msg, /Hi Kavya,/);
  assert.match(msg, /Invite Code: NEST4K/);
  assert.match(msg, /own Amazon, Tata 1mg, or FirstClub account/);
  assert.match(msg, /never need to install the app/);
});

test('validatePlannedShares and summary attach optional share % and budgets neutrally', () => {
  assert.equal(
    validatePlannedShares([{ id: '1', name: 'Arjun' }]).hint,
    null
  );
  assert.equal(
    validatePlannedShares([
      { id: '1', name: 'Arjun', plannedSharePct: 60 },
      { id: '2', name: 'Kavya', plannedSharePct: 40 },
    ]).isBalanced,
    true
  );
  assert.match(
    validatePlannedShares([
      { id: '1', name: 'Arjun', plannedSharePct: 50 },
      { id: '2', name: 'Kavya', plannedSharePct: 30 },
    ]).hint || '',
    /20% unassigned/
  );
  assert.match(
    validatePlannedShares([
      { id: '1', name: 'Arjun', plannedSharePct: null },
      { id: '2', name: 'Kavya', plannedSharePct: 25 },
    ]).hint || '',
    /totals 100% \(75% auto-assigned\)/
  );

  const summary = summarizeMonthlyCareSpend(
    [
      { total: 1800, monthKey: 'Dec', placedByName: 'Arjun', placedByCoordinatorId: 'coord-owner' },
      { total: 1200, monthKey: 'Dec', placedByName: 'Kavya', placedByCoordinatorId: 'coord-2' },
    ],
    'Dec',
    'You',
    [
      { id: 'coord-owner', name: 'Arjun', plannedSharePct: 60, monthlyBudgetInr: 4000 },
      { id: 'coord-2', name: 'Kavya', plannedSharePct: 40, monthlyBudgetInr: 2500 },
    ],
    6500
  );
  assert.equal(summary.householdBudgetInr, 6500);
  assert.equal(summary.contributors[0].plannedSharePct, 60);
  assert.equal(summary.contributors[0].plannedAmountInr, 3900);
  assert.equal(summary.contributors[1].plannedSharePct, 40);
  assert.equal(summary.contributors[1].plannedAmountInr, 2600);

  const msg = formatMonthlyCareSpendWhatsApp(summary, 'FamlyNest');
  assert.match(msg, /plan 60% \/ ₹3900/);
  assert.match(msg, /Total: ₹3000 of ₹6500 budget/);
  assert.doesNotMatch(msg, /\b(owes?|debt|settle|settled|unpaid|due)\b/i);
});

test('setting one coordinator share auto-computes remaining share & amount for all others', () => {
  // Single owner defaults to 100% until another coordinator joins
  const solo = computeCoordinatorPlanBreakdown(
    [{ id: 'owner', name: 'Arjun', plannedSharePct: null }],
    8000
  );
  assert.deepEqual(solo[0], {
    id: 'owner',
    name: 'Arjun',
    sharePct: 100,
    amountInr: 8000,
    isAuto: true,
  });

  const twoCoord = computeCoordinatorPlanBreakdown(
    [
      { id: 'owner', name: 'Arjun', plannedSharePct: null },
      { id: 'kavya', name: 'Kavya', plannedSharePct: 40 },
    ],
    8000
  );
  assert.deepEqual(twoCoord[0], {
    id: 'owner',
    name: 'Arjun',
    sharePct: 60,
    amountInr: 4800,
    isAuto: true,
  });
  assert.deepEqual(twoCoord[1], {
    id: 'kavya',
    name: 'Kavya',
    sharePct: 40,
    amountInr: 3200,
    isAuto: false,
  });

  // Even if Kavya hasn't placed an order yet this month, she appears in the summary
  const summary = summarizeMonthlyCareSpend(
    [{ total: 1500, monthKey: 'Dec', placedByName: 'Arjun', placedByCoordinatorId: 'owner' }],
    'Dec',
    'You',
    [
      { id: 'owner', name: 'Arjun', plannedSharePct: null },
      { id: 'kavya', name: 'Kavya', plannedSharePct: 40 },
    ],
    8000
  );
  assert.equal(summary.contributors.length, 2);
  const arjun = summary.contributors.find((c) => c.name === 'Arjun')!;
  const kavya = summary.contributors.find((c) => c.name === 'Kavya')!;
  assert.equal(arjun.plannedSharePct, 60);
  assert.equal(arjun.plannedAmountInr, 4800);
  assert.equal(arjun.isAutoShare, true);
  assert.equal(kavya.totalSpend, 0);
  assert.equal(kavya.plannedSharePct, 40);
  assert.equal(kavya.plannedAmountInr, 3200);
  assert.equal(kavya.isAutoShare, false);

  // 3 coordinators: remaining 60% splits evenly (30/30)
  const threeCoord = computeCoordinatorPlanBreakdown(
    [
      { id: 'a', name: 'Arjun', plannedSharePct: null },
      { id: 'k', name: 'Kavya', plannedSharePct: 40 },
      { id: 'r', name: 'Rohan', plannedSharePct: null },
    ],
    10000
  );
  assert.equal(threeCoord[0].sharePct, 30);
  assert.equal(threeCoord[0].amountInr, 3000);
  assert.equal(threeCoord[2].sharePct, 30);
  assert.equal(threeCoord[2].amountInr, 3000);
});
