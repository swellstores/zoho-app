import { runBackgroundWork } from './lib/background';
import type { AppContext } from './lib/swell-client';

export const config: SwellConfig = {
  description:
    'Run the next batch of background work (the catalog sync, the webhook repair after a new install, the stock refresh that follows) at its scheduled time. Runs only while there is work',
  model: {
    events: ['connection.created', 'connection.updated'],
    conditions: { date_next_work: { $ne: null } },
    // Set while work is left, moved by each batch, cleared when it's done
    schedule: { formula: 'date_next_work' },
  },
};

export default async function (req: SwellRequest) {
  const ctx: AppContext = { swell: req.swell, appId: req.appId, storeId: req.store.id, publicKey: req.publicKey };
  return runBackgroundWork(ctx, 'schedule');
}
