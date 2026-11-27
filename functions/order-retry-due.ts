import { retryOrderWhenDue } from './lib/orders/retry';
import type { AppContext } from './lib/swell-client';
import { createZohoClient } from './lib/zoho/client';

export const config: SwellConfig = {
  description: "Retry an order's failed or unfinished Zoho sync at its retry time",
  model: {
    events: ['order.updated'],
    conditions: { '$app.zoho.zoho_status': { $in: ['error', 'pending'] } },
    // Runs at the order's back-off time; each failed try sets the next one
    schedule: { formula: '$app.zoho.zoho_retry_at' },
  },
};

export default async function (req: SwellRequest) {
  const start = Date.now();
  const settings = await req.swell.settings();
  if (settings?.sync?.orders === false) return;

  const ctx: AppContext = { swell: req.swell, appId: req.appId, storeId: req.store.id };
  const zoho = await createZohoClient(ctx);
  if (!zoho) return;
  await retryOrderWhenDue(ctx, zoho, req.data.id, start);
}
