import { Request, Response } from 'express';
import {
  createDatabaseAdapter,
  createServiceApp,
  okResponse,
  startService,
} from '@famly/service-core';
import { getBrandConfig, type GenericSaltAlternative, type StoreKey } from '@famly/shared';

const brand = getBrandConfig();
const SERVICE_NAME = `${brand.servicePrefix}-comparison-service`;
const PORT = Number(process.env.PORT || 8087);
const PROJECT_ID = process.env.GCP_PROJECT_ID || `${brand.appSlug}-app-2026`;

interface PriceOffer {
  id: string;
  platform: StoreKey;
  productName: string;
  priceInr: number;
  mrpInr: number;
  savingsInr: number;
  inStock: boolean;
  deliveryEta: string;
}

const genericDb = createDatabaseAdapter<GenericSaltAlternative>();
const offerDb = createDatabaseAdapter<PriceOffer>();

const app = createServiceApp({ serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });

app.get('/v1/compare/generic-swaps', async (_req: Request, res: Response) => {
  const alternatives = await genericDb.list('generic_alternatives');
  okResponse(res, SERVICE_NAME, { alternatives });
});

app.post('/v1/compare/product', async (req: Request, res: Response) => {
  const query = String(req.body?.query || '').trim().toLowerCase();
  const all = await offerDb.list('catalog_offers');
  const offers = all
    .filter((o) => !query || o.productName.toLowerCase().includes(query))
    .sort((a, b) => a.priceInr - b.priceInr);

  okResponse(res, SERVICE_NAME, {
    query,
    bestOffer: offers[0] || null,
    offers,
  });
});

app.post('/v1/compare/split-cart', async (req: Request, res: Response) => {
  const items: string[] = Array.isArray(req.body?.items) ? req.body.items.map(String) : [];
  const all = await offerDb.list('catalog_offers');
  const allocation: Record<StoreKey, PriceOffer[]> = {
    tata_1mg: [],
    amazon_pharmacy: [],
    firstclub: [],
  };

  let totalPriceInr = 0;
  let totalSavingsInr = 0;

  for (const item of items) {
    const lower = item.toLowerCase();
    const best = all
      .filter((o) => o.productName.toLowerCase().includes(lower))
      .sort((a, b) => a.priceInr - b.priceInr)[0];

    if (best) {
      allocation[best.platform].push(best);
      totalPriceInr += best.priceInr;
      totalSavingsInr += best.savingsInr;
    }
  }

  okResponse(res, SERVICE_NAME, {
    itemsRequested: items.length,
    totalPriceInr,
    totalSavingsInr,
    allocation,
  });
});

startService(app, { serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });
