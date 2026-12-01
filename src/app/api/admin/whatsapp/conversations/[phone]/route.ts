import { z } from "zod";
import dbConnect from "@/lib/utils/dbConnet";
import { forbidden, requireAdmin } from "@/lib/admin/requireAdmin";
import { getConversationDetail, parsePhoneParam } from "@/lib/whatsapp/inbox";
import WhatsAppConversation from "@/models/WhatsAppConversation";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ phone: string }> };

/** GET /api/admin/whatsapp/conversations/:phone — conversation + the user's FiSense profile. */
export async function GET(_req: Request, { params }: Ctx) {
  if (!(await requireAdmin())) return forbidden();
  const phone = parsePhoneParam((await params).phone);
  if (!phone) return Response.json({ message: "Invalid phone number" }, { status: 400 });

  try {
    await dbConnect();
    return Response.json(await getConversationDetail(phone));
  } catch (err) {
    console.error("[admin/whatsapp/conversation] failed", err);
    return Response.json({ message: "Failed to load conversation" }, { status: 500 });
  }
}

const PatchBody = z
  .object({
    status: z.enum(["open", "waiting", "closed"]).optional(),
    notes: z.string().max(2000).optional(),
  })
  .refine((b) => b.status !== undefined || b.notes !== undefined, "Nothing to update");

/** PATCH /api/admin/whatsapp/conversations/:phone { status?, notes? } */
export async function PATCH(req: Request, { params }: Ctx) {
  if (!(await requireAdmin())) return forbidden();
  const phone = parsePhoneParam((await params).phone);
  if (!phone) return Response.json({ message: "Invalid phone number" }, { status: 400 });

  const parsed = PatchBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ message: parsed.error.issues[0]?.message ?? "Invalid body" }, { status: 400 });
  }

  try {
    await dbConnect();
    const res = await WhatsAppConversation.updateOne({ phone }, { $set: parsed.data });
    if (!res.matchedCount) return Response.json({ message: "No conversation with this number" }, { status: 404 });
    return Response.json({ ok: true });
  } catch (err) {
    console.error("[admin/whatsapp/conversation] patch failed", err);
    return Response.json({ message: "Failed to update conversation" }, { status: 500 });
  }
}
