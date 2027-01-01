import {
  buildTagExtractionPrompt,
  parseLlmTagExtractionJson,
  tagProductFromKnowledgeGraph,
  type ProductTagExtraction,
} from '@app/care-brain';
import type {
  HouseholdCalibration,
  PromotedGlobalTagRule,
} from '@app/flywheel-core';
import { createDatabaseAdapter } from '@app/service-core';

type StoredCalibrationDoc = HouseholdCalibration & { id: string };

const calibrationDb = createDatabaseAdapter<StoredCalibrationDoc>();
const promotedRuleDb = createDatabaseAdapter<PromotedGlobalTagRule>();

export async function loadBrainFlywheelContext(householdId: string): Promise<{
  calibration: HouseholdCalibration | null;
  promotedTagRules: PromotedGlobalTagRule[];
}> {
  try {
    const [calibration, promotedTagRules] = await Promise.all([
      calibrationDb.getById(`households/${householdId}/flywheel_calibration`, 'default'),
      promotedRuleDb.list('flywheel_promoted_tags'),
    ]);
    return {
      calibration: calibration || null,
      promotedTagRules: promotedTagRules || [],
    };
  } catch {
    return { calibration: null, promotedTagRules: [] };
  }
}

export async function extractTagsWithGeminiOrFallback(
  productName: string,
  categoryHint: 'medicine' | 'grocery',
  rawLabelText?: string,
  promotedTagRules: PromotedGlobalTagRule[] = []
): Promise<{ extraction: ProductTagExtraction; provider: 'gemini' | 'knowledge-graph' }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey) {
    try {
      const prompt = buildTagExtractionPrompt(productName, rawLabelText);
      const model = process.env.GEMINI_TAGGER_MODEL || 'gemini-2.5-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: 'application/json',
          },
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const parsed = parseLlmTagExtractionJson(productName, rawText);
        if (parsed) {
          return { extraction: parsed, provider: 'gemini' };
        }
      }
    } catch {
      // Deterministic fallback below
    }
  }

  const graphTagged = tagProductFromKnowledgeGraph(productName, categoryHint, promotedTagRules);
  return {
    provider: 'knowledge-graph',
    extraction: {
      productName,
      category: categoryHint,
      tags: graphTagged.tags,
      activeIngredients: [],
      confidence: graphTagged.matchedSources.length > 0 ? 0.9 : 0.45,
      reasoning:
        graphTagged.matchedSources.length > 0
          ? `Matched deterministically via ${graphTagged.matchedSources.join(', ')}`
          : 'No dictionary match yet — candidate queued for flywheel review.',
    },
  };
}
