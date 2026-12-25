import dbConnect from "@/lib/utils/dbConnet";
import { ApiResponse } from "@/lib/utils/ApiResponse";
import { requireAdmin } from "@/lib/admin/requireAdmin";
import { shareLink } from "@/lib/admin/shareLink";

/**
 * GET /api/admin/share-link?slug=<card>[&phone=<customer>] — a shareable
 * /api/out link for a card, optionally credited to a customer. Admin only.
 */
export const runtime = "nodejs";

export async function GET(req: Request) {
  if (!(await requireAdmin())) return ApiResponse.error("Forbidden", 403);
  const sp = new URL(req.url).searchParams;
  const slug = sp.get("slug")?.trim();
  if (!slug) return ApiResponse.error("slug is required", 400);

  try {
    await dbConnect();
    const result = await shareLink(slug, sp.get("phone")?.trim() || undefined);
    if (typeof result === "string") return ApiResponse.error(result, 400);
    return ApiResponse.success("ok", 200, result);
  } catch (err) {
    console.error("[/api/admin/share-link] failed", err);
    return ApiResponse.error("Couldn't make the link", 500);
  }
}
