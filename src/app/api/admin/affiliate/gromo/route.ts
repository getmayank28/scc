import { getServerSession } from "next-auth";
import { authOptions } from "../../../auth/[...nextauth]/options";
import dbConnect from "@/lib/utils/dbConnet";
import { ApiResponse } from "@/lib/utils/ApiResponse";
import { isAdmin } from "@/lib/constants/admin";
import PartnerCard, { type PartnerCardProps } from "@/models/PartnerCard";
import { loadOurCards } from "@/lib/cashkaro/sync";
import { applyGroMoAction } from "@/lib/gromo/admin";
import type { GroMoAction, GroMoOverview, GroMoRow } from "@/types/gromo";

/**
 * GET  /api/admin/affiliate/gromo                         — GroMo entries
 * POST /api/admin/affiliate/gromo {action:"save", …}      — add or change an entry
 * POST /api/admin/affiliate/gromo {action, id}            — enable / disable / delete
 *
 * Admin only: it decides where Apply clicks go.
 */
export const runtime = "nodejs";

const MAX_FIELD = 2000;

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
    const [cards, ourCards] = await Promise.all([
      PartnerCard.find({ partner: "gromo" }).sort({ name: 1 }).lean<
        (PartnerCardProps & { _id: unknown })[]
      >(),
      loadOurCards(),
    ]);
    const ourName = new Map(ourCards.map((c) => [c.slug, c.name]));
    const rows: GroMoRow[] = cards.map((c) => ({
      _id: String(c._id),
      name: c.name,
      cardSlug: c.cardSlug ?? "",
      cardName: c.cardSlug ? (ourName.get(c.cardSlug) ?? null) : null,
      link: typeof c.raw?.link === "string" ? c.raw.link : c.linkTemplate,
      linkTemplate: c.linkTemplate,
      enabled: c.enabled,
      disabledReason: c.disabledReason ?? null,
      reviewedBy: c.reviewedBy ?? null,
      updatedAt: c.updatedAt.toISOString(),
    }));
    const body: GroMoOverview = {
      cards: rows,
      ourCards: ourCards.sort((a, b) => a.name.localeCompare(b.name)),
    };
    return ApiResponse.success("ok", 200, body);
  } catch (err) {
    console.error("[/api/admin/affiliate/gromo] load failed", err);
    return ApiResponse.error("Couldn't load the GroMo links", 500);
  }
}

const str = (v: unknown): v is string => typeof v === "string" && v.length <= MAX_FIELD;

function parseAction(body: unknown): GroMoAction | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  if (b.action === "save") {
    if (!str(b.cardSlug) || !str(b.link)) return null;
    if (b.id !== undefined && !str(b.id)) return null;
    if (b.name !== undefined && !str(b.name)) return null;
    return {
      action: "save",
      ...(b.id ? { id: b.id as string } : {}),
      ...(b.name ? { name: b.name as string } : {}),
      cardSlug: b.cardSlug,
      link: b.link,
    };
  }
  if ((b.action === "enable" || b.action === "disable" || b.action === "delete") && str(b.id)) {
    return { action: b.action, id: b.id };
  }
  return null;
}

export async function POST(req: Request) {
  const admin = await adminId();
  if (!admin) return ApiResponse.error("Forbidden", 403);

  let action: GroMoAction | null;
  try {
    action = parseAction(await req.json());
  } catch {
    return ApiResponse.error("Invalid JSON body", 400);
  }
  if (!action) return ApiResponse.error("Unknown or malformed action", 400);

  try {
    await dbConnect();
    const result = await applyGroMoAction(action, admin);
    return result.ok
      ? ApiResponse.success("ok", 200, result)
      : ApiResponse.error(result.error, 400);
  } catch (err) {
    console.error("[/api/admin/affiliate/gromo] action failed", err);
    return ApiResponse.error("Couldn't apply the change", 500);
  }
}
