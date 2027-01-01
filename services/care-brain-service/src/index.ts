import { createServiceApp, startService } from '@app/service-core';
import { getBrandConfig } from '@app/shared';
import { createEvaluateRouter } from './routes/evaluate';
import { createPillCheckRouter } from './routes/pillCheck';
import { createTagsRouter } from './routes/tags';

const brand = getBrandConfig();
const SERVICE_NAME = `${brand.servicePrefix}-brain-service`;
const PORT = Number(process.env.PORT || 8093);
const PROJECT_ID = process.env.GCP_PROJECT_ID || `${brand.appSlug}-app-2026`;

const app = createServiceApp({ serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });

app.use('/v1/brain', createEvaluateRouter(SERVICE_NAME));
app.use('/v1/brain', createPillCheckRouter(SERVICE_NAME));
app.use('/v1/brain', createTagsRouter(SERVICE_NAME));

startService(app, { serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });
