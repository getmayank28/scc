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
  /**
   * `expect` is the card each row pointed at when the admin looked: a row the
   * sync has since re-matched is skipped, so Confirm never approves a match
   * nobody saw.
   */
  | { action: "confirm"; ids: string[]; expect: Record<string, string> }
  | { action: "ignore" | "reset" | "enable" | "disable"; ids: string[] }
  | { action: "set"; id: string; cardSlug: string };

export interface MisFileRow {
  _id: string;
  brand: string | null;
  fileName: string;
  receivedVia: string;
  receivedBy: string | null;
  status: "imported" | "rejected" | "failed";
  error: string | null;
  rowCount: number;
  matched: number;
  unmatched: number;
  created: number;
  updated: number;
  unchanged: number;
  errorRows: number;
  errorSamples: { row: number; message: string }[];
  unknownStates: string[];
  createdAt: string;
}

export interface UnmatchedApplication {
  _id: string;
  brand: string;
  externalId: string;
  partnerRef: string | null;
  stage: string | null;
  outcome: string;
  partnerState: string | null;
  rejectReason: string | null;
  updatedAt: string;
  raw?: { sub2?: string; sub3?: string };
}

export interface MisOverview {
  files: MisFileRow[];
  unmatched: UnmatchedApplication[];
  byOutcome: { _id: { brand: string; outcome: string }; count: number; matched: number }[];
}

export interface ReviewResult {
  done: string[];
  skipped: { id: string; reason: string }[];
}
