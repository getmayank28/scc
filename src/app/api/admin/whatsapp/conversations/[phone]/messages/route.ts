import { NextRequest } from "next/server";
import dbConnect from "@/lib/utils/dbConnet";
import { forbidden, requireAdmin } from "@/lib/admin/requireAdmin";
import { listMessages, parsePhoneParam } from "@/lib/whatsapp/inbox";

export const dynamic = "force-dynamic";

/** GET /api/admin/whatsapp/conversations/:phone/messages?limit=50 — newest `limit`, oldest first. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ phone: string }> }) {
  if (!(await requireAdmin())) return forbidden();
  const phone = parsePhoneParam((await params).phone);
  if (!phone) return Response.json({ message: "Invalid phone number" }, { status: 400 });

  const limit = parseInt(req.nextUrl.searchParams.get("limit") ?? "50", 10) || 50;
  try {
    await dbConnect();
    return Response.json(await listMessages(phone, limit));
  } catch (err) {
    console.error("[admin/whatsapp/messages] failed", err);
    return Response.json({ message: "Failed to load messages" }, { status: 500 });
  }
}
