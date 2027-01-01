import { createServiceApp, startService } from '@app/service-core';
import { getBrandConfig } from '@app/shared';
import { createGenericsRouter } from './routes/generics';
import { createOptimizeRouter } from './routes/optimize';
import { createPacksRouter } from './routes/packs';

const brand = getBrandConfig();
const SERVICE_NAME = `${brand.servicePrefix}-cost-engine-service`;
const PORT = Number(process.env.PORT || 8094);
const PROJECT_ID = process.env.GCP_PROJECT_ID || `${brand.appSlug}-app-2026`;

const app = createServiceApp({ serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });

app.use('/v1/cost', createOptimizeRouter(SERVICE_NAME));
app.use('/v1/cost', createPacksRouter(SERVICE_NAME));
app.use('/v1/cost', createGenericsRouter(SERVICE_NAME));

startService(app, { serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });
