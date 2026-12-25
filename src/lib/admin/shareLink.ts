import "server-only";
import { Types } from "mongoose";
import Bank from "@/models/Bank";
import Card from "@/models/Card";
import User from "@/models/User";
import { channelFor, resolveOutbound } from "@/lib/cuelinks/destinations";
import { outUrl } from "@/lib/cuelinks/outUrl";
import { customerTag } from "@/lib/share/customerTag";
import type { ShareCard, ShareLink } from "@/types/shareLink";

/**
 * Card links an admin can send a customer. The link is our own /api/out URL,
 * never the partner's: every click then gets its own click id / sub code,
 * the usual GroMo → CashKaro → Cuelinks routing, and a click log row.
 */

type CardLite = { slug: string; name: string; bankName?: string; bankId?: Types.ObjectId | null };

/**
 * Bank names via `bankId`: `cards.bankName` held the card network ("visa")
 * until a backfill, and some databases still do.
 */
async function withBankNames(cards: CardLite[]): Promise<ShareCard[]> {
  const ids = [...new Set(cards.flatMap((c) => (c.bankId ? [c.bankId.toString()] : [])))];
  const banks = ids.length
    ? await Bank.find({ _id: { $in: ids } }, "name").lean<{ _id: Types.ObjectId; name: string }[]>()
    : [];
  const nameById = new Map(banks.map((b) => [b._id.toString(), b.name]));
  return cards.map((c) => ({
    slug: c.slug,
    name: c.name,
    bankName: (c.bankId && nameById.get(c.bankId.toString())) || c.bankName || "",
  }));
}

/** Live cards, by name. */
export async function shareCards(): Promise<ShareCard[]> {
  const cards = await Card.find({ is_active: true }, "slug name bankName bankId")
    .sort({ name: 1 })
    .lean<CardLite[]>();
  return withBankNames(cards);
}

/** Last 10 digits, so "+91 95059 78611" and "9505978611" match. */
export const normalizePhone = (raw: string) => raw.replace(/\D/g, "").slice(-10);

export async function shareLink(slug: string, phone?: string): Promise<ShareLink | string> {
  const found = await Card.findOne({ slug }, "slug name bankName bankId").lean<CardLite | null>();
  if (!found) return "Card not found";
  const [card] = await withBankNames([found]);

  let customer: ShareLink["customer"] = null;
  if (phone) {
    const digits = normalizePhone(phone);
    if (digits.length !== 10) return "Enter a 10-digit phone number";
    const user = await User.findOne(
      { phoneNumber: { $in: [digits, `91${digits}`, `+91${digits}`] } },
      "_id name phoneNumber",
    )
      .sort({ isPhoneVerified: -1 })
      .lean<{ _id: { toString(): string }; name?: string; phoneNumber: string } | null>();
    if (!user) return "No FiSense user with this phone number";
    customer = { id: user._id.toString(), name: user.name?.trim() || null, phone: user.phoneNumber };
  }

  const base = outUrl({ type: "card", id: card.slug, surface: "share" });
  const path = customer ? `${base}&c=${encodeURIComponent(customerTag(customer.id))}` : base;

  // Preview only: no click ids, so partner links come back as their template.
  let route: ShareLink["route"] = { step: "internal", affiliated: false, host: null };
  try {
    const r = await resolveOutbound("card", card.slug, channelFor("card"), { subid: "admin-preview" });
    if (r) {
      let host: string | null = null;
      try {
        host = new URL(r.destination).host;
      } catch {}
      route = { step: r.step, affiliated: r.affiliated, host };
    }
  } catch (err) {
    console.error("[shareLink] route preview failed", { slug, err });
  }

  return { path, card: { slug: card.slug, name: card.name, bankName: card.bankName }, route, customer };
}
