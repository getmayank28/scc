import dbConnect from "@/lib/utils/dbConnet";
import { ApiResponse } from "@/lib/utils/ApiResponse";
import { requireAdmin } from "@/lib/admin/requireAdmin";
import { shareCards } from "@/lib/admin/shareLink";

/** GET /api/admin/share-link/cards — live cards for the share-link picker. Admin only. */
export const runtime = "nodejs";

export async function GET() {
  if (!(await requireAdmin())) return ApiResponse.error("Forbidden", 403);
  try {
    await dbConnect();
    return ApiResponse.success("ok", 200, await shareCards());
  } catch (err) {
    console.error("[/api/admin/share-link/cards] failed", err);
    return ApiResponse.error("Cards failed", 500);
  }
}
