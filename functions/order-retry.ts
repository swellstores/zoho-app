import { retryFailedOrders } from './lib/orders/retry';

export const config: SwellConfig = {
  description:
    'Every hour: retry orders held by a run that was killed, and failed orders whose scheduled retry was lost',
  cron: {
    schedule: '37 * * * *',
  },
};

export default async function (req: SwellRequest) {
  await retryFailedOrders({ swell: req.swell, appId: req.appId, storeId: req.store.id });
}
