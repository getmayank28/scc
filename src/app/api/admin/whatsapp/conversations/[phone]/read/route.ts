import dbConnect from "@/lib/utils/dbConnet";
import { forbidden, requireAdmin } from "@/lib/admin/requireAdmin";
import { parsePhoneParam } from "@/lib/whatsapp/inbox";
import WhatsAppConversation from "@/models/WhatsAppConversation";

/** POST /api/admin/whatsapp/conversations/:phone/read — clears the unread count. */
export async function POST(_req: Request, { params }: { params: Promise<{ phone: string }> }) {
  if (!(await requireAdmin())) return forbidden();
  const phone = parsePhoneParam((await params).phone);
  if (!phone) return Response.json({ message: "Invalid phone number" }, { status: 400 });

  try {
    await dbConnect();
    await WhatsAppConversation.updateOne({ phone }, { $set: { unreadCount: 0 } });
    return Response.json({ ok: true });
  } catch (err) {
    console.error("[admin/whatsapp/read] failed", err);
    return Response.json({ message: "Failed to mark as read" }, { status: 500 });
  }
}
