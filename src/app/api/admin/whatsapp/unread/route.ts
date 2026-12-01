import dbConnect from "@/lib/utils/dbConnet";
import { forbidden, requireAdmin } from "@/lib/admin/requireAdmin";
import { unreadConversationCount } from "@/lib/whatsapp/inbox";

export const dynamic = "force-dynamic";

/** GET /api/admin/whatsapp/unread — number of conversations with unread messages, for the tab badge. */
export async function GET() {
  if (!(await requireAdmin())) return forbidden();
  try {
    await dbConnect();
    return Response.json({ count: await unreadConversationCount() });
  } catch (err) {
    console.error("[admin/whatsapp/unread] failed", err);
    return Response.json({ message: "Failed to count unread" }, { status: 500 });
  }
}
