import type { AppContext } from './lib/swell-client';
import { pruneEvents, retryStuckEvents } from './lib/webhooks/maintenance';

export const config: SwellConfig = {
  description: 'Every hour: retry unprocessed Zoho webhook calls and delete old ones',
  cron: {
    schedule: '47 * * * *',
    // Not run at all until the Zoho app credentials are filled in
    conditions: { $settings: { connection: { client_id: { $empty: false } } } },
  },
};

// Functions time out at 10s; the prune stops in time to finish its last delete.
const RUN_BUDGET_MS = 7000;

export default async function (req: SwellRequest) {
  const start = Date.now();
  const ctx: AppContext = { swell: req.swell, appId: req.appId, storeId: req.store.id };
  await retryStuckEvents(ctx);
  await pruneEvents(ctx, Date.now(), start + RUN_BUDGET_MS);
}
