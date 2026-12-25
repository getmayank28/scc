import dbConnect from "@/lib/utils/dbConnet";
import { ApiResponse } from "@/lib/utils/ApiResponse";
import { requireAdmin } from "@/lib/admin/requireAdmin";
import { parseSignupQuery, signupReport } from "@/lib/admin/signups";

/**
 * GET /api/admin/signups?campaign=&from=&to=&partner=&clicked= — users who
 * signed up from a campaign in an IST date window (default today, max 7 days),
 * split by whether they clicked out (through `partner`, default all). Admin only.
 */
export const runtime = "nodejs";

export async function GET(req: Request) {
  if (!(await requireAdmin())) return ApiResponse.error("Forbidden", 403);

  const query = parseSignupQuery(new URL(req.url).searchParams);
  if (typeof query === "string") return ApiResponse.error(query, 400);

  try {
    await dbConnect();
    return ApiResponse.success("ok", 200, await signupReport(query));
  } catch (err) {
    console.error("[/api/admin/signups] failed", err);
    return ApiResponse.error("Signups report failed", 500);
  }
}
