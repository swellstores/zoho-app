import { describe, expect, it } from "vitest";
import { config as orderRetry } from "../../functions/order-retry";
import { config as productBackfill } from "../../functions/product-backfill";
import { config as webhookMaintenance } from "../../functions/webhook-maintenance";

// The platform's condition evaluator supports $eq $ne $lt $lte $gt $gte $in
// $exists $empty $objectid $or $and $regex; anything else never matches.
const SUPPORTED = new Set(["$eq", "$ne", "$lt", "$lte", "$gt", "$gte", "$in", "$exists", "$empty", "$objectid", "$or", "$and", "$regex", "$settings"]);
const operators = (value: unknown): string[] =>
  value && typeof value === "object"
    ? Object.entries(value).flatMap(([key, inner]) => [...(key.startsWith("$") ? [key] : []), ...operators(inner)])
    : [];
const CONFIGURED = { connection: { client_id: { $empty: false } } };

describe("hourly crons", () => {
  it("run only once the Zoho app credentials are filled in, order-retry only while order sync is on", () => {
    expect(productBackfill.cron).toEqual({ schedule: "27 * * * *", conditions: { $settings: CONFIGURED } });
    expect(webhookMaintenance.cron).toEqual({ schedule: "47 * * * *", conditions: { $settings: CONFIGURED } });
    expect(orderRetry.cron).toEqual({
      schedule: "37 * * * *",
      conditions: { $settings: { ...CONFIGURED, sync: { orders: { $ne: false } } } },
    });
    for (const cron of [productBackfill.cron, webhookMaintenance.cron, orderRetry.cron]) {
      expect(operators((cron as Record<string, unknown>).conditions).every((op) => SUPPORTED.has(op))).toBe(true);
    }
  });
});
