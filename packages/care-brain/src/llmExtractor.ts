import { filterAllowedIngredientTags } from '@app/flywheel-core';
import type { ProductTagExtraction } from './types';

export function buildTagExtractionPrompt(productName: string, rawLabelText?: string): string {
  return [
    'Extract factual product ingredient & nutrition attributes as strict JSON for an informational household shopping app.',
    'Do NOT provide clinical advice, diagnosis, or clearance.',
    'Allowed tags ONLY: high_sodium, high_potassium, high_gi, refined_sugar, gluten, dairy, vitamin_k, grapefruit_cyp3a4, nsaid, decongestant, caffeine, antacid_cation, iron_rich, high_fiber, calcium_rich, omega_3.',
    `Product: ${productName}`,
    rawLabelText ? `Label / Notes: ${rawLabelText}` : '',
    'Respond with JSON only: {"category":"medicine|grocery","tags":["..."],"activeIngredients":["..."],"confidence":0.0-1.0,"reasoning":"brief label fact"}',
  ]
    .filter(Boolean)
    .join('\n');
}

export function parseLlmTagExtractionJson(
  productName: string,
  rawResponse: string
): ProductTagExtraction | null {
  try {
    const cleaned = rawResponse
      .replace(/```json\s*/gi, '')
      .replace(/```/g, '')
      .trim();
    const parsed = JSON.parse(cleaned) as Record<string, unknown>;
    const category = parsed.category === 'medicine' ? 'medicine' : 'grocery';
    const rawTags = Array.isArray(parsed.tags) ? parsed.tags : [];
    const tags = filterAllowedIngredientTags(rawTags);
    const activeIngredients = Array.isArray(parsed.activeIngredients)
      ? parsed.activeIngredients.map(String).filter(Boolean).slice(0, 8)
      : [];
    const conf = Number(parsed.confidence ?? 0.65);
    return {
      productName,
      category,
      tags,
      activeIngredients,
      confidence: Number.isFinite(conf) ? Math.max(0.1, Math.min(0.99, conf)) : 0.65,
      reasoning: typeof parsed.reasoning === 'string' ? parsed.reasoning.trim() : 'Structured attribute extract',
    };
  } catch {
    return null;
  }
}
