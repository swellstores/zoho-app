import { loadConnection, updateConnection } from './connection/store';
import { runProductSyncBatch } from './products/backfill';
import type { AppContext } from './swell-client';
import { runStockCatchup } from './webhooks/catchup';
import { repairZohoWebhooks } from './webhooks/repair';

// The app's background work: the catalog sync started from the Zoho page, the
// webhook repair after a new install, and the stock refresh that follows. It
// runs at the connection's date_next_work (functions/background-work.ts), which
// is set while there is work and cleared when there's none, so an idle install
// runs nothing. The hourly cron (functions/product-backfill.ts) runs it too: it
// notices a new install or webhooks edited in Zoho, and takes over a scheduled
// run that was lost.

// Functions time out at 10s; leave room to save progress.
const BUDGET_MS = 7000;
// Held while a run works, past the 10s function limit, so the schedule and the
// hourly cron never run the same batch twice.
const LEASE_MS = 30 * 1000;
// Between batches of work still in progress.
const NEXT_BATCH_MS = 20 * 1000;
// After a run that failed, before the scheduled run tries again.
const RETRY_AFTER_ERROR_MS = 15 * 60 * 1000;
// A scheduled run this late was lost; the hourly cron takes it over.
const OVERDUE_MS = 5 * 60 * 1000;
// A scheduled run may come a little early.
const EARLY_MS = 5 * 1000;

const iso = (ms: number) => new Date(ms).toISOString();

export type BackgroundTrigger = 'schedule' | 'cron';

export interface BackgroundRun {
  ran: boolean;
  next?: string | null;
}

/** When the next run should come, or null when nothing is left. */
async function nextWork(ctx: AppContext, repaired: number | null): Promise<string | null> {
  const connection = await loadConnection(ctx.swell, ctx.appId);
  if (!connection) return null;
  const now = Date.now();
  const sync = connection.product_sync;
  if (sync?.status === 'running') {
    // Paused at a Zoho API limit: not before Zoho allows it again
    const resume = sync.resume_at ? Date.parse(sync.resume_at) : 0;
    return iso(Math.max(resume, now + NEXT_BATCH_MS));
  }
  if (connection.stock_catchup?.status === 'running') return iso(now + NEXT_BATCH_MS);
  // A repair the time budget cut short leaves webhook_checked_at empty
  if (repaired && !connection.webhook_checked_at) return iso(now + NEXT_BATCH_MS);
  return null;
}

export async function runBackgroundWork(
  ctx: AppContext,
  trigger: BackgroundTrigger,
  start = Date.now(),
): Promise<BackgroundRun> {
  const connection = await loadConnection(ctx.swell, ctx.appId);
  if (!connection) return { ran: false };

  const due = connection.date_next_work ? Date.parse(connection.date_next_work) : null;
  if (trigger === 'schedule') {
    // Cleared or moved since this run was scheduled (a run a few seconds early
    // still counts: nothing else is scheduled until it saves)
    if (due === null || due > start + EARLY_MS) return { ran: false };
  } else if (due !== null && due > start - OVERDUE_MS) {
    // The scheduled run has it, a run holds it, or the work is paused
    return { ran: false };
  }

  await updateConnection(ctx.swell, ctx.appId, connection.id, { date_next_work: iso(start + LEASE_MS) });
  let next: string | null;
  try {
    const repaired = await repairZohoWebhooks(ctx, start);
    if (!repaired) {
      const job = await runProductSyncBatch(ctx, start);
      if (job?.status !== 'running') await runStockCatchup(ctx, start + BUDGET_MS);
    }
    next = await nextWork(ctx, repaired);
  } catch (error) {
    await updateConnection(ctx.swell, ctx.appId, connection.id, {
      date_next_work: iso(Date.now() + RETRY_AFTER_ERROR_MS),
    });
    throw error;
  }
  await updateConnection(ctx.swell, ctx.appId, connection.id, { date_next_work: next });
  return { ran: true, next };
}
