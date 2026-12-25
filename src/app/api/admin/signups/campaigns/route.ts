import dbConnect from "@/lib/utils/dbConnet";
import { ApiResponse } from "@/lib/utils/ApiResponse";
import { requireAdmin } from "@/lib/admin/requireAdmin";
import { signupCampaigns } from "@/lib/admin/signups";

/** GET /api/admin/signups/campaigns — every signup utm_campaign with its signup count. Admin only. */
export const runtime = "nodejs";

export async function GET() {
  if (!(await requireAdmin())) return ApiResponse.error("Forbidden", 403);
  try {
    await dbConnect();
    return ApiResponse.success("ok", 200, await signupCampaigns());
  } catch (err) {
    console.error("[/api/admin/signups/campaigns] failed", err);
    return ApiResponse.error("Campaigns failed", 500);
  }
}
