import { NextRequest } from "next/server";
import dbConnect from "@/lib/utils/dbConnet";
import { forbidden, requireAdmin } from "@/lib/admin/requireAdmin";
import User from "@/models/User";
import { toWa } from "@/lib/whatsapp/phone";

export const dynamic = "force-dynamic";

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** GET /api/admin/whatsapp/lookup?q= — users with a verified number, by phone, name or email. */
export async function GET(req: NextRequest) {
  if (!(await requireAdmin())) return forbidden();
  const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (q.length < 3) return Response.json({ users: [] });

  const digits = q.replace(/\D/g, "");
  const isPhone = digits.length >= 3 && digits.length === q.replace(/[\s+()-]/g, "").length;
  const local = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
  const rx = new RegExp(escapeRegex(q), "i");

  try {
    await dbConnect();
    const users = await User.find(
      {
        isPhoneVerified: true,
        ...(isPhone
          ? { phoneNumber: { $regex: escapeRegex(local) } }
          : { phoneNumber: { $exists: true }, $or: [{ name: rx }, { email: rx }] }),
      },
      "name email phoneNumber",
    )
      .limit(10)
      .lean<{ _id: { toString(): string }; name?: string; email?: string; phoneNumber: string }[]>();

    return Response.json({
      users: users.map((u) => ({
        userId: u._id.toString(),
        name: u.name ?? null,
        email: u.email ?? null,
        phone: toWa(u.phoneNumber),
      })),
    });
  } catch (err) {
    console.error("[admin/whatsapp/lookup] failed", err);
    return Response.json({ message: "Lookup failed" }, { status: 500 });
  }
}
