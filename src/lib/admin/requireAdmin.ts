import "server-only";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { isAdmin } from "@/lib/constants/admin";

/**
 * The signed-in admin's phone number, or null. API routes are not covered by
 * middleware.ts, so every admin route must call this itself:
 *
 *   const admin = await requireAdmin();
 *   if (!admin) return forbidden();
 */
export async function requireAdmin(): Promise<{ phoneNumber: string } | null> {
  const session = await getServerSession(authOptions);
  const phoneNumber = session?.user?.phoneNumber;
  return phoneNumber && isAdmin(phoneNumber) ? { phoneNumber } : null;
}

export const forbidden = () =>
  Response.json({ success: false, message: "Forbidden" }, { status: 403 });
