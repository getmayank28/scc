import type { CardMatch } from "@/models/PartnerCard";

/** Shared between /api/admin/affiliate/cashkaro and the admin CashKaro tab. */

export interface PartnerCardRow {
  _id: string;
  partnerCardId: string;
  name: string;
  bankName: string | null;
  cardSlug: string | null;
  /** Our card's name for `cardSlug`, when it exists. */
  cardName: string | null;
  match: CardMatch;
  candidates: { slug: string; name: string; score: number; sameBank: boolean }[];
  campaignId: number | null;
  partnerActive: boolean;
  commissionable: boolean;
  enabled: boolean;
  disabledReason: string | null;
  /** CashKaro's stated payout per approved card, for comparing against Cuelinks. */
  commission: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  lastSeenAt: string;
}

export interface CashKaroOverview {
  cards: PartnerCardRow[];
  ourCards: { slug: string; name: string; bank: string | null }[];
  sync: { lastRunAt: string | null; lastResult: Record<string, unknown> | null } | null;
}

export type ReviewAction =
  | { action: "confirm" | "ignore" | "reset" | "enable" | "disable"; ids: string[] }
  | { action: "set"; id: string; cardSlug: string };

export interface ReviewResult {
  done: string[];
  skipped: { id: string; reason: string }[];
}
