import { Router, Response } from 'express';
import {
  buildCareProfileSummary,
  buildCartContextReminders,
  evaluateItemCareFit,
  extractLabMarkerSignals,
  getActiveDrugPantryAlerts,
  INFORMATION_ONLY_DISCLAIMER,
  type CareContext,
} from '@app/care-brain';
import {
  AuthedRequest,
  okResponse,
  requireHouseholdAuth,
} from '@app/service-core';
import { loadBrainFlywheelContext } from '../services/contextLoader';

interface CartEvalItemInput {
  itemId?: string;
  name: string;
  category: 'Medicine' | 'Grocery' | 'medicine' | 'grocery';
  forMemberName?: string | null;
}

export function createEvaluateRouter(serviceName: string): Router {
  const router = Router();

  router.post('/evaluate-item', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
    const householdId = req.householdId!;
    const body = (req.body || {}) as {
      itemName?: string;
      category?: 'Medicine' | 'Grocery' | 'medicine' | 'grocery';
      context?: Partial<CareContext>;
    };

    const itemName = String(body.itemName || '').trim();
    if (!itemName) {
      res.status(400).json({ ok: false, service: serviceName, error: 'itemName is required' });
      return;
    }

    const fw = await loadBrainFlywheelContext(householdId);
    const ctx: CareContext = {
      targetName: body.context?.targetName || 'Everyone',
      familyMembers: body.context?.familyMembers || [],
      medicines: body.context?.medicines || [],
      rules: body.context?.rules || [],
      guardrails: body.context?.guardrails || [],
      genericAlts: body.context?.genericAlts || [],
      symptoms: body.context?.symptoms || [],
      records: body.context?.records || [],
      labMarkers: body.context?.labMarkers,
      promotedTagRules: body.context?.promotedTagRules || fw.promotedTagRules,
      calibration: body.context?.calibration ?? fw.calibration,
    };

    const fit = evaluateItemCareFit(itemName, body.category || 'Grocery', ctx);
    const summary = buildCareProfileSummary(ctx);

    okResponse(res, serviceName, {
      householdId,
      itemName,
      fit,
      profileSummary: summary,
      disclaimer: INFORMATION_ONLY_DISCLAIMER,
    });
  });

  router.post('/evaluate-cart', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
    const householdId = req.householdId!;
    const body = (req.body || {}) as {
      items?: CartEvalItemInput[];
      context?: Partial<CareContext>;
    };
    const items = Array.isArray(body.items) ? body.items : [];
    const fw = await loadBrainFlywheelContext(householdId);

    const baseCtx: CareContext = {
      targetName: body.context?.targetName || 'Everyone',
      familyMembers: body.context?.familyMembers || [],
      medicines: body.context?.medicines || [],
      rules: body.context?.rules || [],
      guardrails: body.context?.guardrails || [],
      genericAlts: body.context?.genericAlts || [],
      symptoms: body.context?.symptoms || [],
      records: body.context?.records || [],
      labMarkers: body.context?.labMarkers,
      promotedTagRules: body.context?.promotedTagRules || fw.promotedTagRules,
      calibration: body.context?.calibration ?? fw.calibration,
    };

    const labMarkers =
      baseCtx.labMarkers ||
      extractLabMarkerSignals({
        records: baseCtx.records,
        guardrails: baseCtx.guardrails,
        members: baseCtx.familyMembers,
      });

    const evaluations = items.map((item) => {
      const scopedCtx: CareContext = {
        ...baseCtx,
        targetName: item.forMemberName || baseCtx.targetName || 'Everyone',
        labMarkers,
      };
      return {
        itemId: item.itemId || null,
        name: item.name,
        forMemberName: scopedCtx.targetName,
        fit: evaluateItemCareFit(item.name, item.category || 'Grocery', scopedCtx),
      };
    });

    const memberIdsInScope = new Set(baseCtx.familyMembers.map((m) => m.id));
    const reminders = buildCartContextReminders({
      symptoms: baseCtx.symptoms,
      labMarkers,
      medicines: baseCtx.medicines,
      memberIdsInScope,
      cartItemNames: items.map((i) => i.name),
    });

    const unknownItems = evaluations
      .filter((e) => e.fit.needsTagDiscovery)
      .map((e) => e.name);

    okResponse(res, serviceName, {
      householdId,
      evaluations,
      labMarkers,
      contextReminders: reminders,
      drugPantryAlerts: getActiveDrugPantryAlerts(baseCtx),
      unknownItemsForFlywheel: unknownItems,
      disclaimer: INFORMATION_ONLY_DISCLAIMER,
    });
  });

  return router;
}
