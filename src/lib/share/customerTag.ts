import "server-only";
import { createHmac, timingSafeEqual } from "crypto";
import { Types } from "mongoose";

/**
 * Signed customer tag for admin-shared card links (`/api/out?...&c=<tag>`).
 * It lets a click be credited to the customer the link was made for even when
 * they open it signed out (WhatsApp's in-app browser). Signed so nobody can
 * pin clicks on another user by editing the URL.
 */

const sign = (userId: string) =>
  createHmac("sha256", process.env.NEXT_AUTH_SECRET!)
    .update(`share-link:${userId}`)
    .digest("base64url")
    .slice(0, 16);

export function customerTag(userId: string): string {
  return `${userId}.${sign(userId)}`;
}

/** The user id inside a valid tag, else null. Never throws. */
export function readCustomerTag(tag: string | null | undefined): string | null {
  if (!tag || !process.env.NEXT_AUTH_SECRET) return null;
  const [userId, sig] = tag.split(".");
  if (!userId || !sig || !Types.ObjectId.isValid(userId)) return null;
  const expected = Buffer.from(sign(userId));
  const given = Buffer.from(sig);
  return given.length === expected.length && timingSafeEqual(given, expected) ? userId : null;
}
