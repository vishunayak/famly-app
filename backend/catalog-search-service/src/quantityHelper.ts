export interface QuantityMeasure {
  value: number;
  unit: 'g' | 'ml' | 'count';
}

export interface PackRecommendation {
  packLabel: string;
  requestedPacks: number;
  recommendedQty: number;
  maxOrderQty: number | null;
  availableQty: number | null;
  isPartialFulfillment: boolean;
  deliveredMeasure: number;
  measureUnit: 'g' | 'ml' | 'count';
  totalPrice: number | null;
  totalMrp: number | null;
  quantityNote: string | null;
}

export function parseMeasure(input: string | null | undefined): QuantityMeasure | null {
  if (!input) return null;
  const clean = String(input).trim().toLowerCase();
  const match = clean.match(/(\d+(?:\.\d+)?)\s*(kg|kgs|g|gm|gms|grams?|l|ltr|ltrs|litre|litres|ml|pack|packs|unit|units|strip|strips)?/i);
  if (!match) return null;
  const num = Number(match[1]);
  if (!Number.isFinite(num) || num <= 0) return null;
  const rawUnit = (match[2] || '').toLowerCase();

  if (rawUnit === 'kg' || rawUnit === 'kgs') return { value: num * 1000, unit: 'g' };
  if (rawUnit === 'g' || rawUnit === 'gm' || rawUnit === 'gms' || rawUnit.startsWith('gram')) {
    return { value: num, unit: 'g' };
  }
  if (rawUnit === 'l' || rawUnit === 'ltr' || rawUnit === 'ltrs' || rawUnit.startsWith('litre')) {
    return { value: num * 1000, unit: 'ml' };
  }
  if (rawUnit === 'ml') return { value: num, unit: 'ml' };
  return { value: num, unit: 'count' };
}

export function formatMeasure(value: number, unit: 'g' | 'ml' | 'count'): string {
  if (unit === 'count') return `${Math.round(value)}`;
  if (value >= 1000 && value % 50 === 0) {
    const big = Number((value / 1000).toFixed(2));
    return unit === 'g' ? `${big} kg` : `${big} L`;
  }
  return `${Math.round(value)}${unit}`;
}

/**
 * Computes how many available platform packs fulfill a user's requested quantity,
 * strictly respecting any known store stock / per-order max quantity caps.
 *
 * Example: requested "2 kg", pack "250g", maxOrderQty=3
 *   -> requestedPacks=8, recommendedQty=3 (partial!), 750g of 2 kg.
 */
export function computePackRecommendation(
  requestedQtyRaw: string,
  packLabelRaw: string | null | undefined,
  unitPrice: number | null,
  unitMrp: number | null,
  availableQty?: number | null,
  maxOrderQty?: number | null
): PackRecommendation {
  const packLabel = (packLabelRaw || '').trim() || '1 unit';
  const req = parseMeasure(requestedQtyRaw);
  const pack = parseMeasure(packLabel);

  const validAvail = typeof availableQty === 'number' && Number.isFinite(availableQty) && availableQty >= 0 ? availableQty : null;
  const validMax = typeof maxOrderQty === 'number' && Number.isFinite(maxOrderQty) && maxOrderQty >= 0 ? maxOrderQty : null;
  const cap =
    validAvail !== null && validMax !== null
      ? Math.min(validAvail, validMax)
      : validAvail ?? validMax;

  if (!req || !pack || req.unit !== pack.unit || pack.unit === 'count') {
    const requestedPacks = req && req.unit === 'count' ? Math.max(1, Math.round(req.value)) : 1;
    const isPartial = cap !== null && requestedPacks > cap;
    const qty = isPartial ? Math.max(0, cap!) : requestedPacks;
    return {
      packLabel,
      requestedPacks,
      recommendedQty: qty,
      maxOrderQty: validMax,
      availableQty: validAvail,
      isPartialFulfillment: isPartial,
      deliveredMeasure: qty,
      measureUnit: 'count',
      totalPrice: unitPrice !== null ? unitPrice * qty : null,
      totalMrp: unitMrp !== null ? unitMrp * qty : null,
      quantityNote: isPartial
        ? `${qty} of ${requestedPacks} (${validMax !== null ? `max ${validMax}/order` : `only ${validAvail} left`})`
        : qty > 1
        ? `${qty} × ${packLabel}`
        : packLabel,
    };
  }

  const requestedPacks = Math.max(1, Math.ceil(req.value / pack.value));
  const isPartial = cap !== null && requestedPacks > cap;
  const fulfillQty = isPartial ? Math.max(0, cap!) : requestedPacks;
  const deliveredMeasure = fulfillQty * pack.value;
  const deliveredLabel = formatMeasure(deliveredMeasure, pack.unit);
  const reqLabel = formatMeasure(req.value, pack.unit);
  const exact = Math.abs(deliveredMeasure - req.value) < 0.01;

  let quantityNote: string;
  if (isPartial) {
    const capReason =
      validMax !== null && (validAvail === null || validMax <= validAvail)
        ? `max ${validMax}/order`
        : `only ${validAvail} left`;
    quantityNote = `${fulfillQty} of ${requestedPacks} packs (${capReason} · ${deliveredLabel} of ${reqLabel})`;
  } else if (fulfillQty > 1) {
    quantityNote = exact
      ? `${fulfillQty} × ${packLabel} = ${deliveredLabel}`
      : `${fulfillQty} × ${packLabel} (~${deliveredLabel})`;
  } else {
    quantityNote = packLabel;
  }

  return {
    packLabel,
    requestedPacks,
    recommendedQty: fulfillQty,
    maxOrderQty: validMax,
    availableQty: validAvail,
    isPartialFulfillment: isPartial,
    deliveredMeasure,
    measureUnit: pack.unit,
    totalPrice: unitPrice !== null ? unitPrice * fulfillQty : null,
    totalMrp: unitMrp !== null ? unitMrp * fulfillQty : null,
    quantityNote,
  };
}
