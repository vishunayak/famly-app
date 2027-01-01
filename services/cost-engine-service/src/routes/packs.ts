import { Router, Response } from 'express';
import {
  analyzePackSizeValue,
  parseUnitPrice,
} from '@app/cost-engine';
import {
  AuthedRequest,
  okResponse,
  requireHouseholdAuth,
} from '@app/service-core';

export function createPacksRouter(serviceName: string): Router {
  const router = Router();

  router.post('/pack-arbitrage', requireHouseholdAuth, (req: AuthedRequest, res: Response) => {
    const items = Array.isArray(req.body?.items)
      ? (req.body.items as Array<{
          itemId?: string;
          name: string;
          packLabel?: string;
          price?: number;
          priceVerified?: boolean;
        }>)
      : [];

    const results = items.map((item) => ({
      itemId: item.itemId || null,
      name: item.name,
      unitPrice: parseUnitPrice(item.name, item.packLabel, item.price, item.priceVerified),
      packHint: analyzePackSizeValue(item.name, item.packLabel, item.price, item.priceVerified),
    }));

    okResponse(res, serviceName, {
      householdId: req.householdId,
      results,
      hintsCount: results.filter((r) => Boolean(r.packHint)).length,
    });
  });

  return router;
}
