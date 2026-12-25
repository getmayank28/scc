import "server-only";
import { Types } from "mongoose";
import OutboundClick, { type OutboundStep } from "@/models/OutboundClick";
import User from "@/models/User";
import Card from "@/models/Card";
import UserCard from "@/models/UserCard";
import {
  EMPLOYMENT_TYPES,
  RETIRED_INCOME_RANGES,
  SALARIED_INCOME_RANGES,
  SELF_EMPLOYED_INCOME_RANGES,
} from "@/schemas/userInfoSchema";
import type { Attribution } from "@/lib/analytics/attribution";
import {
  MAX_SIGNUP_RANGE_DAYS,
  NO_CAMPAIGN,
  SIGNUP_PARTNERS,
  type ClickPartner,
  type SignupCampaign,
  type SignupPartnerFilter,
  type SignupQuery,
  type SignupReport,
  type SignupRow,
} from "@/types/signups";

/**
 * New users by signup campaign (`signupAttribution.utm_campaign`, stamped from
 * the fs_attr cookie at sign-up) and whether they clicked out through /api/out.
 *
 * - Users have no createdAt; the ObjectId's timestamp is the signup time.
 * - A click counts whenever it happened after signup, not only inside the
 *   date window. Clicks made before signing in are stored as "anon" and can't
 *   be tied to the user.
 */

const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const PARTNER_BY_STEP: Partial<Record<OutboundStep, ClickPartner>> = {
  cuelinks: "cuelinks",
  cuelinks_static: "cuelinks",
  cashkaro: "cashkaro",
  gromo: "gromo",
};
const partnerOf = (step: OutboundStep): ClickPartner => PARTNER_BY_STEP[step] ?? "other";

const EMPLOYMENT_LABEL = new Map(EMPLOYMENT_TYPES.map((o) => [o.value as string, o.label]));
const SALARY_LABEL = new Map(
  [...SALARIED_INCOME_RANGES, ...SELF_EMPLOYED_INCOME_RANGES, ...RETIRED_INCOME_RANGES].map((o) => [
    o.value as string,
    o.label,
  ]),
);

/** Today's date in IST as YYYY-MM-DD. */
export function todayIst(): string {
  return new Date(Date.now() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** Midnight IST at the start of a YYYY-MM-DD day, as a UTC instant. */
function istDayStart(day: string): Date {
  return new Date(Date.parse(`${day}T00:00:00Z`) - IST_OFFSET_MS);
}

/** Validates raw query params; returns the query or an error message. */
export function parseSignupQuery(sp: URLSearchParams): SignupQuery | string {
  const campaign = sp.get("campaign")?.trim();
  if (!campaign) return "campaign is required";

  const from = sp.get("from") || todayIst();
  const to = sp.get("to") || from;
  if (!DATE_RE.test(from) || !DATE_RE.test(to) || isNaN(Date.parse(from)) || isNaN(Date.parse(to))) {
    return "from and to must be YYYY-MM-DD";
  }
  const days = (Date.parse(to) - Date.parse(from)) / DAY_MS + 1;
  if (days < 1) return "from must be on or before to";
  if (days > MAX_SIGNUP_RANGE_DAYS) return `date range can be at most ${MAX_SIGNUP_RANGE_DAYS} days`;

  const partner = (sp.get("partner") || "all") as SignupPartnerFilter;
  if (partner !== "all" && !SIGNUP_PARTNERS.includes(partner)) {
    return `partner must be all, ${SIGNUP_PARTNERS.join(", ")}`;
  }

  const clickedRaw = sp.get("clicked") ?? "true";
  if (clickedRaw !== "true" && clickedRaw !== "false") return "clicked must be true or false";

  return { campaign, from, to, partner, clicked: clickedRaw === "true" };
}

const campaignMatch = (campaign: string) =>
  campaign === NO_CAMPAIGN
    ? { $in: [null, ""] } // missing, null or empty utm_campaign
    : campaign;

/** Every signup campaign with its signup count, most recently active first. */
export async function signupCampaigns(): Promise<SignupCampaign[]> {
  const rows = await User.aggregate<{
    _id: string | null;
    signups: number;
    first: Types.ObjectId;
    last: Types.ObjectId;
  }>([
    {
      $group: {
        _id: "$signupAttribution.utm_campaign",
        signups: { $sum: 1 },
        first: { $min: "$_id" },
        last: { $max: "$_id" },
      },
    },
  ]);

  // null and "" both mean no campaign; fold them into one entry.
  const merged = new Map<string, { signups: number; first: Date; last: Date }>();
  for (const r of rows) {
    const campaign = r._id || NO_CAMPAIGN;
    const first = r.first.getTimestamp();
    const last = r.last.getTimestamp();
    const prev = merged.get(campaign);
    merged.set(campaign, {
      signups: (prev?.signups ?? 0) + r.signups,
      first: prev && prev.first < first ? prev.first : first,
      last: prev && prev.last > last ? prev.last : last,
    });
  }

  return [...merged]
    .map(([campaign, v]) => ({
      campaign,
      signups: v.signups,
      firstSignupAt: v.first.toISOString(),
      lastSignupAt: v.last.toISOString(),
    }))
    .sort((a, b) => b.lastSignupAt.localeCompare(a.lastSignupAt));
}

type UserLite = {
  _id: Types.ObjectId;
  phoneNumber?: string;
  name?: string;
  email?: string;
  employmentType?: string;
  salaryRange?: string;
  promotionalConsent?: boolean;
  signupAttribution?: Attribution;
};
type ClickAgg = {
  _id: { userId: string; step: OutboundStep };
  count: number;
  first: Date;
  last: Date;
  cards: (string | null)[];
};

export async function signupReport(query: SignupQuery): Promise<SignupReport> {
  const start = istDayStart(query.from);
  const end = new Date(istDayStart(query.to).getTime() + DAY_MS);

  const users = await User.find(
    {
      "signupAttribution.utm_campaign": campaignMatch(query.campaign),
      _id: {
        $gte: Types.ObjectId.createFromTime(Math.floor(start.getTime() / 1000)),
        $lt: Types.ObjectId.createFromTime(Math.floor(end.getTime() / 1000)),
      },
    },
    "phoneNumber name email employmentType salaryRange promotionalConsent signupAttribution",
  )
    .sort({ _id: -1 })
    .lean<UserLite[]>();

  const ids = users.map((u) => u._id.toString());
  const clicks = ids.length
    ? await OutboundClick.aggregate<ClickAgg>([
        { $match: { userId: { $in: ids } } },
        {
          $group: {
            _id: { userId: "$userId", step: "$step" },
            count: { $sum: 1 },
            first: { $min: "$createdAt" },
            last: { $max: "$createdAt" },
            cards: { $addToSet: "$cardSlug" },
          },
        },
      ])
    : [];

  type Acc = {
    clicks: number;
    partners: Set<ClickPartner>;
    first: Date | null;
    last: Date | null;
    cards: Set<string>;
  };
  const byUser = new Map<string, Acc>();
  for (const c of clicks) {
    const acc = byUser.get(c._id.userId) ?? {
      clicks: 0,
      partners: new Set(),
      first: null,
      last: null,
      cards: new Set(),
    };
    acc.clicks += c.count;
    acc.partners.add(partnerOf(c._id.step));
    if (!acc.first || c.first < acc.first) acc.first = c.first;
    if (!acc.last || c.last > acc.last) acc.last = c.last;
    for (const card of c.cards) if (card) acc.cards.add(card);
    byUser.set(c._id.userId, acc);
  }

  const byPartner: Record<ClickPartner, number> = { cuelinks: 0, cashkaro: 0, gromo: 0, other: 0 };
  for (const acc of byUser.values()) for (const p of acc.partners) byPartner[p]++;

  const hasClick = (id: string) => {
    const acc = byUser.get(id);
    if (!acc) return false;
    return query.partner === "all" ? acc.clicks > 0 : acc.partners.has(query.partner);
  };

  // Wallet cards (UserCard.cardId → Card._id) and names for clicked slugs.
  const held = ids.length
    ? await UserCard.find({ userId: { $in: ids } }, "userId cardId").lean<{ userId: string; cardId: Types.ObjectId }[]>()
    : [];
  const clickedSlugs = [...new Set([...byUser.values()].flatMap((a) => [...a.cards]))];
  const cardDocs = await Card.find(
    { $or: [{ _id: { $in: held.map((h) => h.cardId) } }, { slug: { $in: clickedSlugs } }] },
    "name slug",
  ).lean<{ _id: Types.ObjectId; name: string; slug: string }[]>();
  const nameById = new Map(cardDocs.map((c) => [c._id.toString(), c.name]));
  const nameBySlug = new Map(cardDocs.map((c) => [c.slug, c.name]));
  const heldByUser = new Map<string, string[]>();
  for (const h of held) {
    const name = nameById.get(h.cardId.toString());
    if (!name) continue;
    heldByUser.set(h.userId, [...(heldByUser.get(h.userId) ?? []), name]);
  }

  const rows: SignupRow[] = [];
  let withClick = 0;
  for (const u of users) {
    const id = u._id.toString();
    const clicked = hasClick(id);
    if (clicked) withClick++;
    if (clicked !== query.clicked) continue;
    const acc = byUser.get(id);
    rows.push({
      id,
      phone: u.phoneNumber ?? null,
      name: u.name?.trim() || null,
      email: u.email ?? null,
      employmentType: u.employmentType ? (EMPLOYMENT_LABEL.get(u.employmentType) ?? u.employmentType) : null,
      salaryRange: u.salaryRange ? (SALARY_LABEL.get(u.salaryRange) ?? u.salaryRange) : null,
      promotionalConsent: u.promotionalConsent ?? true,
      cardsHeld: (heldByUser.get(id) ?? []).sort(),
      utmSource: u.signupAttribution?.utm_source ?? null,
      utmContent: u.signupAttribution?.utm_content ?? null,
      landingPath: u.signupAttribution?.landingPath ?? null,
      signedUpAt: u._id.getTimestamp().toISOString(),
      clicks: acc?.clicks ?? 0,
      partners: acc ? [...acc.partners].sort() : [],
      firstClickAt: acc?.first?.toISOString() ?? null,
      lastClickAt: acc?.last?.toISOString() ?? null,
      cards: acc ? [...acc.cards].map((s) => nameBySlug.get(s) ?? s).sort() : [],
    });
  }

  return {
    query,
    totals: { signups: users.length, withClick, withoutClick: users.length - withClick },
    byPartner,
    rows,
  };
}
