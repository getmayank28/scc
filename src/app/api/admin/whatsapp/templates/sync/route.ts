import dbConnect from "@/lib/utils/dbConnet";
import { forbidden, requireAdmin } from "@/lib/admin/requireAdmin";
import { syncTemplates, TemplateSyncError } from "@/lib/whatsapp/templates";

export const dynamic = "force-dynamic";

/** POST /api/admin/whatsapp/templates/sync — refresh the local copy from Gupshup. */
export async function POST() {
  if (!(await requireAdmin())) return forbidden();
  try {
    await dbConnect();
    return Response.json(await syncTemplates());
  } catch (err) {
    if (err instanceof TemplateSyncError) return Response.json({ message: err.message }, { status: 502 });
    console.error("[admin/whatsapp/templates/sync] failed", err);
    return Response.json({ message: "Sync failed" }, { status: 500 });
  }
}
