import { runBackgroundWork } from './lib/background';
import type { AppContext } from './lib/swell-client';

export const config: SwellConfig = {
  description:
    'Every hour: update the Zoho webhooks after a new install or a change in Zoho, and take over background work whose scheduled run was lost',
  cron: {
    schedule: '27 * * * *',
    // Not run at all until the Zoho app credentials are filled in
    conditions: { $settings: { connection: { client_id: { $empty: false } } } },
  },
};

export default async function (req: SwellRequest) {
  const ctx: AppContext = { swell: req.swell, appId: req.appId, storeId: req.store.id, publicKey: req.publicKey };
  return runBackgroundWork(ctx, 'cron');
}
