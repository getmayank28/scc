import { NextRequest } from "next/server";
import dbConnect from "@/lib/utils/dbConnet";
import { forbidden, requireAdmin } from "@/lib/admin/requireAdmin";
import { listConversations } from "@/lib/whatsapp/inbox";
import type { InboxView } from "@/types/whatsappInbox";

export const dynamic = "force-dynamic";

const VIEWS: InboxView[] = ["unread", "open", "closed", "all"];

/** GET /api/admin/whatsapp/conversations?view=unread|open|closed|all&q=&limit=30 */
export async function GET(req: NextRequest) {
  if (!(await requireAdmin())) return forbidden();

  const sp = req.nextUrl.searchParams;
  const view = (sp.get("view") ?? "open") as InboxView;
  if (!VIEWS.includes(view)) {
    return Response.json({ message: "view must be unread, open, closed or all" }, { status: 400 });
  }

  try {
    await dbConnect();
    return Response.json(
      await listConversations({
        view,
        q: sp.get("q") ?? undefined,
        limit: parseInt(sp.get("limit") ?? "30", 10) || 30,
      }),
    );
  } catch (err) {
    console.error("[admin/whatsapp/conversations] failed", err);
    return Response.json({ message: "Failed to load conversations" }, { status: 500 });
  }
}
