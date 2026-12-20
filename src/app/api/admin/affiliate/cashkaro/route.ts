import { getServerSession } from "next-auth";
import { authOptions } from "../../../auth/[...nextauth]/options";
import dbConnect from "@/lib/utils/dbConnet";
import { ApiResponse } from "@/lib/utils/ApiResponse";
import { isAdmin } from "@/lib/constants/admin";
import PartnerCard, { type PartnerCardProps } from "@/models/PartnerCard";
import SyncState, { SYNC_KEYS, touchSyncState } from "@/models/SyncState";
import { loadOurCards, syncCatalogue } from "@/lib/cashkaro/sync";
import { applyReview } from "@/lib/cashkaro/review";
import { fetchCatalogue } from "@/lib/cashkaro/client";
import type { CashKaroOverview, PartnerCardRow, ReviewAction } from "@/types/cashkaro";

/**
 * GET  /api/admin/affiliate/cashkaro                  — card mapping for review
 * POST /api/admin/affiliate/cashkaro {action:"sync"}  — pull CashKaro's catalogue now
 * POST /api/admin/affiliate/cashkaro {action, ids…}   — confirm / set / ignore / reset / enable / disable
 *
 * Admin only: it exposes CashKaro's payouts and decides where Apply clicks go.
 */
export const runtime = "nodejs";
export const maxDuration = 60;

const SYNC_DEADLINE_MS = 50_000;
const LIST_ACTIONS = new Set(["ignore", "reset", "enable", "disable"]);
const MAX_IDS = 500;

async function adminId(): Promise<string | null> {
  const session = await getServerSession(authOptions);
  const phone = session?.user?.phoneNumber;
  if (!isAdmin(phone)) return null;
  return session?.user?.email || phone || "admin";
}

export async function GET() {
  if (!(await adminId())) return ApiResponse.error("Forbidden", 403);
  try {
    await dbConnect();
    const [cards, ourCards, sync] = await Promise.all([
      PartnerCard.find({ partner: "cashkaro" }).sort({ bankName: 1, name: 1 }).lean<
        (PartnerCardProps & { _id: unknown })[]
      >(),
      loadOurCards(),
      SyncState.findOne({ key: SYNC_KEYS.cashkaroCatalogue }, "lastRunAt lastResult").lean<{
        lastRunAt: Date | null;
        lastResult: Record<string, unknown> | null;
      }>(),
    ]);
    const ourName = new Map(ourCards.map((c) => [c.slug, c.name]));
    const rows: PartnerCardRow[] = cards.map((c) => ({
      _id: String(c._id),
      partnerCardId: c.partnerCardId,
      name: c.name,
      bankName: c.bankName,
      cardSlug: c.cardSlug,
      cardName: c.cardSlug ? (ourName.get(c.cardSlug) ?? null) : null,
      match: c.match,
      candidates: c.candidates ?? [],
      campaignId: c.campaignId,
      partnerActive: c.partnerActive,
      commissionable: c.commissionable,
      enabled: c.enabled,
      disabledReason: c.disabledReason ?? null,
      commission: c.raw?.commission != null ? String(c.raw.commission) : null,
      reviewedBy: c.reviewedBy ?? null,
      reviewedAt: c.reviewedAt ? c.reviewedAt.toISOString() : null,
      lastSeenAt: c.lastSeenAt.toISOString(),
    }));
    const body: CashKaroOverview = {
      cards: rows,
      ourCards: ourCards.sort((a, b) => a.name.localeCompare(b.name)),
      sync: sync
        ? { lastRunAt: sync.lastRunAt?.toISOString() ?? null, lastResult: sync.lastResult }
        : null,
    };
    return ApiResponse.success("ok", 200, body);
  } catch (err) {
    console.error("[/api/admin/affiliate/cashkaro] load failed", err);
    return ApiResponse.error("Couldn't load the CashKaro card list", 500);
  }
}

function parseAction(body: unknown): ReviewAction | "sync" | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  if (b.action === "sync") return "sync";
  if (b.action === "set") {
    return typeof b.id === "string" && typeof b.cardSlug === "string" && b.cardSlug.trim()
      ? { action: "set", id: b.id, cardSlug: b.cardSlug.trim() }
      : null;
  }
  if (b.action === "confirm") {
    const ids = b.ids;
    const expect = b.expect as Record<string, unknown> | undefined;
    const valid =
      Array.isArray(ids) &&
      ids.length > 0 &&
      ids.length <= MAX_IDS &&
      !!expect &&
      typeof expect === "object" &&
      ids.every((id) => typeof id === "string" && typeof expect[id] === "string");
    return valid
      ? { action: "confirm", ids: ids as string[], expect: expect as Record<string, string> }
      : null;
  }
  if (
    typeof b.action === "string" &&
    LIST_ACTIONS.has(b.action) &&
    Array.isArray(b.ids) &&
    b.ids.length > 0 &&
    b.ids.length <= MAX_IDS &&
    b.ids.every((id) => typeof id === "string")
  ) {
    return {
      action: b.action as "ignore" | "reset" | "enable" | "disable",
      ids: b.ids as string[],
    };
  }
  return null;
}

export async function POST(req: Request) {
  const admin = await adminId();
  if (!admin) return ApiResponse.error("Forbidden", 403);

  let action: ReturnType<typeof parseAction>;
  try {
    action = parseAction(await req.json());
  } catch {
    return ApiResponse.error("Invalid JSON body", 400);
  }
  if (!action) return ApiResponse.error("Unknown or malformed action", 400);

  await dbConnect();
  if (action === "sync") {
    try {
      // Inside maxDuration, so a slow CashKaro ends in a recorded, readable
      // failure rather than the platform killing the function mid-sync.
      const deadline = Date.now() + SYNC_DEADLINE_MS;
      const result = await syncCatalogue(() => fetchCatalogue({ deadline }));
      await touchSyncState(SYNC_KEYS.cashkaroCatalogue, { lastResult: { ...result, ok: true } });
      return ApiResponse.success("synced", 200, result);
    } catch (err) {
      console.error("[/api/admin/affiliate/cashkaro] sync failed", err);
      await touchSyncState(SYNC_KEYS.cashkaroCatalogue, {
        lastResult: { ok: false, error: String(err) },
      });
      return ApiResponse.error(`Sync failed: ${err instanceof Error ? err.message : err}`, 502);
    }
  }

  try {
    return ApiResponse.success("ok", 200, await applyReview(action, admin));
  } catch (err) {
    console.error("[/api/admin/affiliate/cashkaro] review failed", err);
    return ApiResponse.error("Couldn't apply the change", 500);
  }
}
