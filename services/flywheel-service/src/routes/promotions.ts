import { Router, Request, Response } from 'express';
import {
  candidateToPromotedRule,
  rejectPromotionCandidate,
} from '@app/flywheel-core';
import { okResponse } from '@app/service-core';
import {
  CANDIDATES_COL,
  candidateDb,
  FEE_CAL_COL,
  feeCalDb,
  PROMOTED_RULES_COL,
  promotedRuleDb,
} from '../store';

export function createPromotionsRouter(serviceName: string): Router {
  const router = Router();

  router.get('/promotions', async (_req: Request, res: Response) => {
    const [candidates, activeRules, feeCalibrations] = await Promise.all([
      candidateDb.list(CANDIDATES_COL),
      promotedRuleDb.list(PROMOTED_RULES_COL),
      feeCalDb.list(FEE_CAL_COL),
    ]);
    okResponse(res, serviceName, {
      pendingCandidates: candidates.filter((c) => c.status === 'pending_review'),
      allCandidatesCount: candidates.length,
      activePromotedRules: activeRules,
      calibratedStoreFees: feeCalibrations,
    });
  });

  router.post('/promotions/:id/approve', async (req: Request, res: Response) => {
    const id = String(req.params.id);
    const existing = await candidateDb.getById(CANDIDATES_COL, id);
    if (!existing) {
      res.status(404).json({ ok: false, service: serviceName, error: 'Candidate not found' });
      return;
    }
    const reviewer = String(req.body?.reviewedBy || 'curator');
    const { candidate, rule } = candidateToPromotedRule(existing, reviewer);
    await Promise.all([
      candidateDb.put(CANDIDATES_COL, candidate),
      promotedRuleDb.put(PROMOTED_RULES_COL, rule),
    ]);
    okResponse(res, serviceName, { candidate, rule });
  });

  router.post('/promotions/:id/reject', async (req: Request, res: Response) => {
    const id = String(req.params.id);
    const existing = await candidateDb.getById(CANDIDATES_COL, id);
    if (!existing) {
      res.status(404).json({ ok: false, service: serviceName, error: 'Candidate not found' });
      return;
    }
    const reviewer = String(req.body?.reviewedBy || 'curator');
    const reason = String(req.body?.reason || 'Rejected by review gate');
    const updated = rejectPromotionCandidate(existing, reviewer, reason);
    await candidateDb.put(CANDIDATES_COL, updated);
    okResponse(res, serviceName, { candidate: updated });
  });

  return router;
}
