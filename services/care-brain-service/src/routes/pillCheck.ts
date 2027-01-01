import { Router, Response } from 'express';
import { getBrandConfig } from '@app/shared';
import {
  buildPillCheckReplyText,
  checkPillStripAgainstMeds,
  INFORMATION_ONLY_DISCLAIMER,
  type ActiveMedSummary,
} from '@app/care-brain';
import {
  AuthedRequest,
  okResponse,
  requireHouseholdAuth,
} from '@app/service-core';

export function createPillCheckRouter(serviceName: string): Router {
  const router = Router();

  router.post('/pill-check', requireHouseholdAuth, (req: AuthedRequest, res: Response) => {
    const body = (req.body || {}) as {
      inputText?: string;
      activeMeds?: ActiveMedSummary[];
      baselinePricesByMedId?: Record<string, number>;
      memberCallName?: string;
      language?: 'English' | 'Hinglish';
      appName?: string;
    };

    const inputText = String(body.inputText || '').trim();
    if (!inputText) {
      res.status(400).json({ ok: false, service: serviceName, error: 'inputText is required' });
      return;
    }

    const result = checkPillStripAgainstMeds(
      inputText,
      Array.isArray(body.activeMeds) ? body.activeMeds : [],
      body.baselinePricesByMedId || {}
    );
    const replyText = buildPillCheckReplyText({
      result,
      memberCallName: body.memberCallName || 'Family',
      language: body.language || 'English',
      appName: body.appName || getBrandConfig().appName,
    });

    okResponse(res, serviceName, {
      householdId: req.householdId,
      result,
      replyText,
      disclaimer: INFORMATION_ONLY_DISCLAIMER,
    });
  });

  return router;
}
