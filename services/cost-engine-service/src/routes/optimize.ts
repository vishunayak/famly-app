import { Router, Response } from 'express';
import {
  buildEffectiveStorePolicies,
  optimizeSplitCart,
  resolveSwapPricePreview,
  type OptimizableCartLine,
} from '@app/cost-engine';
import {
  AuthedRequest,
  okResponse,
  requireHouseholdAuth,
} from '@app/service-core';
import { loadCostCalibrationContext } from '../services/calibrationLoader';

export function createOptimizeRouter(serviceName: string): Router {
  const router = Router();

  router.post('/optimize-cart', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
    const householdId = req.householdId!;
    const body = (req.body || {}) as {
      items?: OptimizableCartLine[];
      minSplitSavingsThresholdInr?: number;
    };
    const items = Array.isArray(body.items) ? body.items : [];
    const { calibration, feeCalibrations } = await loadCostCalibrationContext(householdId);

    const plan = optimizeSplitCart(items, {
      minSplitSavingsThresholdInr: body.minSplitSavingsThresholdInr,
      calibration,
      feeCalibrations,
    });

    okResponse(res, serviceName, {
      householdId,
      plan,
      effectivePolicies: buildEffectiveStorePolicies(feeCalibrations),
      calibratedThresholdInr: plan.minSplitSavingsThresholdInr,
    });
  });

  router.post('/swap-preview', requireHouseholdAuth, (req: AuthedRequest, res: Response) => {
    const body = (req.body || {}) as {
      originalPrice?: number;
      targetName?: string;
      cachedCatalogOffers?: Array<{ itemName: string; price: number; mrp?: number; verified?: boolean }>;
    };
    const targetName = String(body.targetName || '').trim();
    if (!targetName) {
      res.status(400).json({ ok: false, service: serviceName, error: 'targetName is required' });
      return;
    }

    const preview = resolveSwapPricePreview({
      originalPrice: Number(body.originalPrice ?? 0),
      targetName,
      cachedCatalogOffers: body.cachedCatalogOffers,
    });
    okResponse(res, serviceName, { targetName, preview });
  });

  return router;
}
