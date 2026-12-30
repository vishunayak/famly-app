export interface CoordinatorSpendOrder {
  total: number;
  monthKey: string;
  handledBy?: string | null;
  placedByCoordinatorId?: string | null;
  placedByName?: string | null;
}

export interface CoordinatorPlanInput {
  id: string;
  name: string;
  plannedSharePct?: number | null;
  monthlyBudgetInr?: number | null;
}

export interface PlannedShareValidation {
  totalPct: number;
  configuredCount: number;
  isBalanced: boolean;
  hint: string | null;
}

export interface CoordinatorPlanBreakdownItem {
  id: string;
  name: string;
  sharePct: number | null;
  amountInr: number | null;
  isAuto: boolean;
}

export interface CoordinatorContribution {
  key: string;
  coordinatorId: string | null;
  name: string;
  orderCount: number;
  totalSpend: number;
  sharePct: number;
  plannedSharePct: number | null;
  plannedAmountInr: number | null;
  isAutoShare: boolean;
  monthlyBudgetInr: number | null;
}

/**
 * Computes share % and ₹ amount for EVERY coordinator from Total Monthly Budget.
 * If at least one coordinator sets a share % and others are unset, remaining %
 * is distributed evenly across unset coordinators (marked `isAuto: true`).
 */
export function computeCoordinatorPlanBreakdown(
  coordinators: CoordinatorPlanInput[],
  totalBudgetInr: number | null | undefined
): CoordinatorPlanBreakdownItem[] {
  const cleanBudget =
    typeof totalBudgetInr === 'number' && Number.isFinite(totalBudgetInr) && totalBudgetInr > 0
      ? Math.round(totalBudgetInr)
      : null;

  let explicitSum = 0;
  let explicitCount = 0;
  const unsetIndices: number[] = [];

  coordinators.forEach((c, idx) => {
    if (typeof c.plannedSharePct === 'number' && Number.isFinite(c.plannedSharePct)) {
      explicitSum += Math.max(0, Math.round(c.plannedSharePct));
      explicitCount += 1;
    } else {
      unsetIndices.push(idx);
    }
  });

  const remaining = Math.max(0, 100 - explicitSum);
  const soloAuto = coordinators.length === 1 && explicitCount === 0;
  const autoBase =
    soloAuto
      ? 100
      : explicitCount > 0 && unsetIndices.length > 0
      ? Math.floor(remaining / unsetIndices.length)
      : 0;
  const autoRemainder =
    !soloAuto && explicitCount > 0 && unsetIndices.length > 0
      ? remaining % unsetIndices.length
      : 0;
  const autoMap = new Map<number, number>();
  if (soloAuto) {
    autoMap.set(0, 100);
  } else if (explicitCount > 0 && unsetIndices.length > 0) {
    unsetIndices.forEach((coordIdx, i) => {
      autoMap.set(coordIdx, autoBase + (i < autoRemainder ? 1 : 0));
    });
  }

  return coordinators.map((c, idx) => {
    const isExplicit = typeof c.plannedSharePct === 'number' && Number.isFinite(c.plannedSharePct);
    const sharePct = isExplicit
      ? Math.max(0, Math.round(c.plannedSharePct as number))
      : autoMap.has(idx)
      ? (autoMap.get(idx) as number)
      : null;
    return {
      id: c.id,
      name: c.name,
      sharePct,
      amountInr: calculateShareAmountInr(cleanBudget, sharePct),
      isAuto: !isExplicit && sharePct !== null,
    };
  });
}

/**
 * Auto-calculates a coordinator's monthly share amount from Total Monthly Budget * Share %.
 */
export function calculateShareAmountInr(
  totalBudgetInr: number | null | undefined,
  sharePct: number | null | undefined
): number | null {
  if (
    typeof totalBudgetInr !== 'number' ||
    !Number.isFinite(totalBudgetInr) ||
    totalBudgetInr <= 0 ||
    typeof sharePct !== 'number' ||
    !Number.isFinite(sharePct) ||
    sharePct < 0
  ) {
    return null;
  }
  return Math.round((totalBudgetInr * sharePct) / 100);
}

export interface MonthlyCareSpendSummary {
  monthKey: string;
  totalSpend: number;
  totalOrders: number;
  householdBudgetInr: number | null;
  contributors: CoordinatorContribution[];
}

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Generates a human-friendly 6-character Nest invite code (no ambiguous 0/O/1/I).
 */
export function generateNestInviteCode(): string {
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += INVITE_ALPHABET[Math.floor(Math.random() * INVITE_ALPHABET.length)];
  }
  return code;
}

/**
 * Builds a warm WhatsApp invite message for a sibling/spouse co-coordinator.
 */
export function buildCoordinatorInviteMessage(params: {
  appName: string;
  ownerName: string;
  inviteCode: string;
  invitedName?: string;
}): string {
  const greeting = params.invitedName?.trim()
    ? `Hi ${params.invitedName.trim()},`
    : 'Hi,';
  const from = params.ownerName.trim() || 'I';
  return [
    `${greeting}`,
    `${from} invited you to join our family care Nest on ${params.appName} as a Co-Coordinator.`,
    '',
    `Invite Code: ${params.inviteCode.trim().toUpperCase()}`,
    '',
    'You can use your own Amazon, Tata 1mg, or FirstClub account to help with orders, view prescriptions, and see incoming WhatsApp requests. Parents/members never need to install the app.',
  ].join('\n');
}

/**
 * Returns unique month keys present in real orders, preserving newest-first order.
 */
export function getAvailableOrderMonths(orders: CoordinatorSpendOrder[]): string[] {
  const seen = new Set<string>();
  const months: string[] = [];
  for (const ord of orders) {
    const key = (ord.monthKey || '').trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    months.push(key);
  }
  return months;
}

/**
 * Validates optional family-defined share percentages neutrally (never blocks saving).
 */
export function validatePlannedShares(coordinators: CoordinatorPlanInput[]): PlannedShareValidation {
  let totalPct = 0;
  let configuredCount = 0;
  for (const c of coordinators) {
    if (typeof c.plannedSharePct === 'number' && Number.isFinite(c.plannedSharePct)) {
      totalPct += Math.max(0, Math.round(c.plannedSharePct));
      configuredCount += 1;
    }
  }
  const hasUnset = configuredCount < coordinators.length;
  if (configuredCount === 0) {
    return { totalPct: 0, configuredCount: 0, isBalanced: true, hint: null };
  }
  if (totalPct === 100) {
    return {
      totalPct,
      configuredCount,
      isBalanced: true,
      hint: 'Family share plan totals 100%',
    };
  }
  if (totalPct < 100) {
    if (hasUnset) {
      return {
        totalPct: 100,
        configuredCount,
        isBalanced: true,
        hint: `Family share plan totals 100% (${100 - totalPct}% auto-assigned)`,
      };
    }
    return {
      totalPct,
      configuredCount,
      isBalanced: false,
      hint: `Family share plan totals ${totalPct}% (${100 - totalPct}% unassigned)`,
    };
  }
  return {
    totalPct,
    configuredCount,
    isBalanced: false,
    hint: `Family share plan totals ${totalPct}% (above 100%)`,
  };
}

/**
 * Produces a strictly neutral, factual monthly spend breakdown across coordinators.
 * Optionally includes family-defined planned share % and budget reference lines.
 * Intentionally avoids any "owes", "debt", or "settlement" calculations.
 */
export function summarizeMonthlyCareSpend(
  orders: CoordinatorSpendOrder[],
  monthKey?: string | null,
  fallbackCoordinatorName = 'You',
  coordinators: CoordinatorPlanInput[] = [],
  householdBudgetInr: number | null = null
): MonthlyCareSpendSummary {
  const scoped = monthKey
    ? orders.filter((o) => (o.monthKey || '').trim() === monthKey.trim())
    : orders;

  const planById = new Map<string, CoordinatorPlanInput>();
  const planByName = new Map<string, CoordinatorPlanInput>();
  for (const c of coordinators) {
    planById.set(c.id, c);
    planByName.set(c.name.trim().toLowerCase(), c);
  }

  const map = new Map<
    string,
    { coordinatorId: string | null; name: string; orderCount: number; totalSpend: number }
  >();

  let totalSpend = 0;

  for (const ord of scoped) {
    const amount = Number.isFinite(ord.total) ? Math.max(0, ord.total) : 0;
    const name =
      ord.placedByName?.trim() ||
      ord.handledBy?.trim() ||
      fallbackCoordinatorName.trim() ||
      'You';
    const coordinatorId = ord.placedByCoordinatorId?.trim() || null;
    const key = name.toLowerCase();

    const prev = map.get(key) || {
      coordinatorId,
      name,
      orderCount: 0,
      totalSpend: 0,
    };
    map.set(key, {
      coordinatorId: prev.coordinatorId || coordinatorId,
      name: prev.name,
      orderCount: prev.orderCount + 1,
      totalSpend: prev.totalSpend + amount,
    });
    totalSpend += amount;
  }

  const cleanBudget =
    typeof householdBudgetInr === 'number' && Number.isFinite(householdBudgetInr) && householdBudgetInr > 0
      ? Math.round(householdBudgetInr)
      : null;

  const breakdown = computeCoordinatorPlanBreakdown(coordinators, cleanBudget);
  const breakdownById = new Map<string, CoordinatorPlanBreakdownItem>();
  const breakdownByName = new Map<string, CoordinatorPlanBreakdownItem>();
  for (const b of breakdown) {
    breakdownById.set(b.id, b);
    breakdownByName.set(b.name.trim().toLowerCase(), b);
  }

  // Ensure every active coordinator appears when any share % is configured.
  const hasAnySharePlan = breakdown.some((b) => b.sharePct !== null);
  if (hasAnySharePlan) {
    for (const c of coordinators) {
      const key = c.name.trim().toLowerCase();
      if (!key || map.has(key)) continue;
      map.set(key, {
        coordinatorId: c.id,
        name: c.name,
        orderCount: 0,
        totalSpend: 0,
      });
    }
  }

  const contributors: CoordinatorContribution[] = Array.from(map.entries())
    .map(([key, value]) => {
      const plan =
        (value.coordinatorId ? planById.get(value.coordinatorId) : undefined) ||
        planByName.get(key);
      const computed =
        (value.coordinatorId ? breakdownById.get(value.coordinatorId) : undefined) ||
        breakdownByName.get(key);
      const plannedSharePct = computed?.sharePct ?? null;
      return {
        key,
        ...value,
        sharePct: totalSpend > 0 ? Math.round((value.totalSpend / totalSpend) * 100) : 0,
        plannedSharePct,
        plannedAmountInr: computed?.amountInr ?? null,
        isAutoShare: Boolean(computed?.isAuto),
        monthlyBudgetInr:
          typeof plan?.monthlyBudgetInr === 'number' && Number.isFinite(plan.monthlyBudgetInr)
            ? plan.monthlyBudgetInr
            : null,
      };
    })
    .sort((a, b) => b.totalSpend - a.totalSpend || b.orderCount - a.orderCount);

  return {
    monthKey: monthKey || 'All',
    totalSpend,
    totalOrders: scoped.length,
    householdBudgetInr: cleanBudget,
    contributors,
  };
}

/**
 * Formats a calm, neutral WhatsApp summary of real orders placed (zero debt language).
 */
export function formatMonthlyCareSpendWhatsApp(
  summary: MonthlyCareSpendSummary,
  appName: string
): string {
  const heading =
    summary.monthKey && summary.monthKey !== 'All'
      ? `Family Care Spend (${summary.monthKey}) · ${appName}`
      : `Family Care Spend · ${appName}`;

  if (summary.totalOrders === 0) {
    return `${heading}\nNo orders recorded yet.`;
  }

  const lines = [
    heading,
    ...summary.contributors.map((c) => {
      const extras: string[] = [];
      if (c.plannedSharePct !== null) {
        extras.push(
          c.plannedAmountInr !== null
            ? `plan ${c.plannedSharePct}% / ₹${c.plannedAmountInr}`
            : `plan ${c.plannedSharePct}%`
        );
      } else if (c.monthlyBudgetInr !== null && c.monthlyBudgetInr > 0) {
        extras.push(`budget ₹${c.monthlyBudgetInr}`);
      }
      const extraText = extras.length > 0 ? ` · ${extras.join(', ')}` : '';
      return `- ${c.name}: ₹${c.totalSpend} (${c.orderCount} order${c.orderCount === 1 ? '' : 's'}${extraText})`;
    }),
    summary.householdBudgetInr
      ? `Total: ₹${summary.totalSpend} of ₹${summary.householdBudgetInr} budget (${summary.totalOrders} order${summary.totalOrders === 1 ? '' : 's'})`
      : `Total: ₹${summary.totalSpend} across ${summary.totalOrders} order${
          summary.totalOrders === 1 ? '' : 's'
        }`,
  ];
  return lines.join('\n');
}
