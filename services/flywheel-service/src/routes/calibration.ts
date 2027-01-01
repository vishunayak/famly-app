import { Router, Response } from 'express';
import {
  recomputeCalibrationFromEvents,
} from '@app/flywheel-core';
import {
  AuthedRequest,
  okResponse,
  requireHouseholdAuth,
} from '@app/service-core';
import {
  calibrationCol,
  calibrationDb,
  eventDb,
  eventsCol,
  getOrInitHouseholdCalibration,
  graphEdgeDb,
  GRAPH_EDGES_COL,
} from '../store';

export function createCalibrationRouter(serviceName: string): Router {
  const router = Router();

  router.get('/calibration', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
    const householdId = req.householdId!;
    const calibration = await getOrInitHouseholdCalibration(householdId);
    const events = await eventDb.list(eventsCol(householdId));
    okResponse(res, serviceName, {
      householdId,
      calibration,
      recentEventsCount: events.length,
    });
  });

  router.post('/calibration/recompute', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
    const householdId = req.householdId!;
    const events = await eventDb.list(eventsCol(householdId));
    const recomputed = {
      id: 'default',
      ...recomputeCalibrationFromEvents(householdId, events),
    };
    await calibrationDb.put(calibrationCol(householdId), recomputed);
    okResponse(res, serviceName, {
      householdId,
      replayedEvents: events.length,
      calibration: recomputed,
    });
  });

  router.get('/graph-edges', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit || 50)));
    const edges = await graphEdgeDb.list(GRAPH_EDGES_COL);
    okResponse(res, serviceName, {
      totalEdges: edges.length,
      edges: edges.slice(0, limit),
    });
  });

  return router;
}
