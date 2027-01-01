import { Router, Response } from 'express';
import {
  CHRONIC_SALT_GENERIC_CATALOG,
  isGenericConfirmedForMember,
  mergeWithDefaultChronicGenerics,
} from '@app/cost-engine';
import {
  AuthedRequest,
  createDatabaseAdapter,
  okResponse,
  requireHouseholdAuth,
} from '@app/service-core';
import type { GenericSaltAlternative } from '@app/shared';
import { loadCostCalibrationContext } from '../services/calibrationLoader';

const genericDb = createDatabaseAdapter<GenericSaltAlternative>();

export function createGenericsRouter(serviceName: string): Router {
  const router = Router();

  router.get('/generics', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
    const householdId = req.householdId!;
    const memberId = typeof req.query.memberId === 'string' ? req.query.memberId : undefined;
    const [stored, { calibration }] = await Promise.all([
      genericDb.list('generic_alternatives').catch(() => [] as GenericSaltAlternative[]),
      loadCostCalibrationContext(householdId),
    ]);

    const merged = mergeWithDefaultChronicGenerics(stored);
    const enriched = merged.map((alt) => ({
      ...alt,
      confirmedByDoctor: isGenericConfirmedForMember(alt, memberId, calibration),
    }));

    okResponse(res, serviceName, {
      householdId,
      memberId: memberId || null,
      totalCount: enriched.length,
      catalogBaselineCount: CHRONIC_SALT_GENERIC_CATALOG.length,
      alternatives: enriched,
      disclaimer:
        'Same-salt price references are for information only. Never auto-swapped without doctor confirmation.',
    });
  });

  return router;
}
