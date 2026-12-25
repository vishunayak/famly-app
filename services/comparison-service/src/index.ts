import { Request, Response } from 'express';
import {
  createServiceApp,
  okResponse,
  startService,
} from '@famly/service-core';
import { getBrandConfig, type StoreKey } from '@famly/shared';

const brand = getBrandConfig();
const SERVICE_NAME = `${brand.servicePrefix}-comparison-service`;
const PORT = Number(process.env.PORT || 8087);
const PROJECT_ID = process.env.GCP_PROJECT_ID || `${brand.appSlug}-app-2026`;

interface PriceOffer {
  platform: StoreKey;
  productName: string;
  priceInr: number;
  mrpInr: number;
  savingsInr: number;
  inStock: boolean;
  deliveryEta: string;
}

const SAMPLE_OFFERS: PriceOffer[] = [
  { platform: 'tata_1mg', productName: 'Telmisartan 40mg (Strip of 15)', priceInr: 185, mrpInr: 220, savingsInr: 35, inStock: true, deliveryEta: 'Same day' },
  { platform: 'amazon_pharmacy', productName: 'Telmisartan 40mg (Strip of 15)', priceInr: 179, mrpInr: 220, savingsInr: 41, inStock: true, deliveryEta: 'Next day' },
  { platform: 'amazon_pharmacy', productName: 'Accu-Chek Active Test Strips (50)', priceInr: 890, mrpInr: 1099, savingsInr: 209, inStock: true, deliveryEta: 'Next day' },
  { platform: 'tata_1mg', productName: 'Accu-Chek Active Test Strips (50)', priceInr: 925, mrpInr: 1099, savingsInr: 174, inStock: true, deliveryEta: 'Same day' },
  { platform: 'firstclub', productName: 'Tata Salt Lite (Low Sodium, 1kg)', priceInr: 45, mrpInr: 50, savingsInr: 5, inStock: true, deliveryEta: '2 hrs' },
];

const app = createServiceApp({ serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });

app.post('/v1/compare/product', (req: Request, res: Response) => {
  const query = String(req.body?.query || '').trim().toLowerCase();
  const offers = SAMPLE_OFFERS
    .filter((o) => !query || o.productName.toLowerCase().includes(query))
    .sort((a, b) => a.priceInr - b.priceInr);

  okResponse(res, SERVICE_NAME, {
    query,
    bestOffer: offers[0] || null,
    offers,
  });
});

app.post('/v1/compare/split-cart', (req: Request, res: Response) => {
  const items: string[] = Array.isArray(req.body?.items) ? req.body.items.map(String) : [];
  const allocation: Record<StoreKey, PriceOffer[]> = {
    tata_1mg: [],
    amazon_pharmacy: [],
    firstclub: [],
  };

  let totalPriceInr = 0;
  let totalSavingsInr = 0;

  for (const item of items) {
    const lower = item.toLowerCase();
    const best = SAMPLE_OFFERS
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
