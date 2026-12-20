import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/utils/dbConnet";
import { SYNC_KEYS, touchSyncState } from "@/models/SyncState";
import { syncTransactions } from "@/lib/cuelinks/sync";
import { refreshOffers } from "@/lib/cuelinks/offers";
import { runHealthCheck } from "@/lib/affiliate/health";
import { runCampaignJobs } from "@/lib/campaign/jobs";
import { syncCatalogue } from "@/lib/cashkaro/sync";
import { CashKaroOutOfTime, fetchCatalogue, isCashKaroConfigured } from "@/lib/cashkaro/client";

/**
 * Daily affiliate jobs, run by Vercel Cron (see vercel.json): the Cuelinks
 * transaction sync, the live-offers refresh, campaign-claim upkeep
 * (reconcile, voucher reminders, WhatsApp retries), the CashKaro card
 * catalogue, then the link-health check with whatever time
 * is left. One cron entry for all of them because the Hobby plan limits how many
 * cron jobs a project can have. They're independent — one failing doesn't skip
 * the others — and the health check resumes on the next run if time runs out.
 * Vercel sends `Authorization: Bearer $CRON_SECRET`; anything else is refused.
 */
export const maxDuration = 60;

// Leave headroom under maxDuration for the final writes and the response.
const HEALTH_DEADLINE_MS = 50_000;
// Claims are a handful a day; cap them so the health check keeps its share.
const CAMPAIGN_DEADLINE_MS = 30_000;
// CashKaro's catalogue takes ~1–3s in production; whatever it doesn't use goes to health.
const CASHKARO_DEADLINE_MS = 40_000;
// Below this, don't start: the token + catalogue calls wouldn't finish.
const CASHKARO_MIN_MS = 5_000;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const startedAt = Date.now();
  await dbConnect();

  let transactions: unknown = null;
  let offers: unknown = null;
  let ok = true;

  try {
    transactions = await syncTransactions();
  } catch (err) {
    ok = false;
    console.error("[cron/cuelinks-sync] transactions failed", err);
    // Record the failure without touching the cursor, so admin shows it and
    // the next run retries the same window.
    await touchSyncState(SYNC_KEYS.transactions, {
      lastResult: { ok: false, error: String(err) },
    });
  }

  try {
    offers = await refreshOffers();
  } catch (err) {
    ok = false;
    console.error("[cron/cuelinks-sync] offers failed", err);
    await touchSyncState(SYNC_KEYS.offers, { lastResult: { ok: false, error: String(err) } });
  }

  let campaign: unknown = null;
  try {
    campaign = await runCampaignJobs({ deadline: startedAt + CAMPAIGN_DEADLINE_MS });
    await touchSyncState(SYNC_KEYS.campaignJobs, { lastResult: { ...(campaign as object), ok: true } });
  } catch (err) {
    ok = false;
    console.error("[cron/cuelinks-sync] campaign jobs failed", err);
    await touchSyncState(SYNC_KEYS.campaignJobs, { lastResult: { ok: false, error: String(err) } });
  }

  // After campaign upkeep, and held to its own deadline, so a slow CashKaro
  // can't starve the jobs above. Skipped, not failed, where the keys aren't
  // set yet or the earlier jobs left too little time — neither is a CashKaro
  // fault, and failing would turn every such run into a 500. A skipped day
  // just leaves yesterday's catalogue in place.
  let cashkaro: unknown = null;
  const cashkaroDeadline = startedAt + CASHKARO_DEADLINE_MS;
  if (!isCashKaroConfigured()) {
    cashkaro = { skipped: "CASHKARO_API_KEY / CASHKARO_PARTNER_SECRET not set" };
  } else if (cashkaroDeadline - Date.now() < CASHKARO_MIN_MS) {
    cashkaro = { skipped: "out of time after the earlier jobs" };
  } else {
    try {
      cashkaro = await syncCatalogue(() => fetchCatalogue({ deadline: cashkaroDeadline }));
      await touchSyncState(SYNC_KEYS.cashkaroCatalogue, {
        lastResult: { ...(cashkaro as object), ok: true },
      });
    } catch (err) {
      if (err instanceof CashKaroOutOfTime) {
        cashkaro = { skipped: err.message };
      } else {
        ok = false;
        console.error("[cron/cuelinks-sync] cashkaro catalogue failed", err);
        await touchSyncState(SYNC_KEYS.cashkaroCatalogue, {
          lastResult: { ok: false, error: String(err) },
        });
      }
    }
  }

  let health: unknown = null;
  try {
    health = await runHealthCheck({ deadline: startedAt + HEALTH_DEADLINE_MS });
    await touchSyncState(SYNC_KEYS.linkHealth, { lastResult: { ...(health as object), ok: true } });
  } catch (err) {
    ok = false;
    console.error("[cron/cuelinks-sync] link health failed", err);
    await touchSyncState(SYNC_KEYS.linkHealth, { lastResult: { ok: false, error: String(err) } });
  }

  return NextResponse.json(
    { ok, transactions, offers, cashkaro, campaign, health },
    { status: ok ? 200 : 500 },
  );
}
