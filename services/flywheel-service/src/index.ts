import { createServiceApp, startService } from '@app/service-core';
import { getBrandConfig } from '@app/shared';
import { createCalibrationRouter } from './routes/calibration';
import { createEventsRouter } from './routes/events';
import { createPromotionsRouter } from './routes/promotions';

const brand = getBrandConfig();
const SERVICE_NAME = `${brand.servicePrefix}-flywheel-service`;
const PORT = Number(process.env.PORT || 8095);
const PROJECT_ID = process.env.GCP_PROJECT_ID || `${brand.appSlug}-app-2026`;

const app = createServiceApp({ serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });

app.use('/v1/flywheel', createEventsRouter(SERVICE_NAME));
app.use('/v1/flywheel', createCalibrationRouter(SERVICE_NAME));
app.use('/v1/flywheel', createPromotionsRouter(SERVICE_NAME));

startService(app, { serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });
