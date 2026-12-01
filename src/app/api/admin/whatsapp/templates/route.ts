import dbConnect from "@/lib/utils/dbConnet";
import { forbidden, requireAdmin } from "@/lib/admin/requireAdmin";
import WhatsAppTemplate from "@/models/WhatsAppTemplate";
import { type TemplateLean, toInboxTemplate } from "@/lib/whatsapp/templates";

export const dynamic = "force-dynamic";

/** GET /api/admin/whatsapp/templates — every synced template, approved first. */
export async function GET() {
  if (!(await requireAdmin())) return forbidden();
  try {
    await dbConnect();
    const rows = await WhatsAppTemplate.find({}).sort({ elementName: 1 }).lean<TemplateLean[]>();
    const templates = rows
      .map(toInboxTemplate)
      .sort((a, b) => Number(b.status === "APPROVED" && b.inGupshup) - Number(a.status === "APPROVED" && a.inGupshup));
    const lastSyncedAt = rows.reduce<Date | null>((max, t) => (!max || t.syncedAt > max ? t.syncedAt : max), null);
    return Response.json({
      templates,
      lastSyncedAt: lastSyncedAt?.toISOString() ?? null,
      syncConfigured: Boolean(process.env.GUPSHUP_APP_ID?.trim()),
    });
  } catch (err) {
    console.error("[admin/whatsapp/templates] failed", err);
    return Response.json({ message: "Failed to load templates" }, { status: 500 });
  }
}
