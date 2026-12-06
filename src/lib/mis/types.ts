import { Types } from "mongoose";
import {
  APPLICATION_STAGES,
  type ApplicationOutcome,
  type ApplicationStage,
  type StageDates,
} from "@/models/PartnerApplication";
import type { Partner } from "@/models/PartnerCard";

/**
 * The contract every bank's MIS reader implements. A reader knows one bank's
 * columns; everything after it (matching, upsert, analytics) only sees
 * `ParsedApplication`, so adding a bank is one new reader file and a line in
 * `readers/index.ts`.
 */

/** One CSV row, keyed by the file's own (trimmed) header names. */
export type MisRow = Record<string, string>;

export interface ParsedApplication {
  /** The partner's application id; the upsert key with partner + brand. */
  externalId: string;
  /** Our click id from the sub ID we put on the link (CashKaro p2). */
  clickId: string | null;
  /** Our user id from the link (CashKaro p3). */
  userId: string | null;

  partnerRef: string | null;
  exitId: string | null;
  campaignId: number | null;
  bankApplicationId: string | null;
  bankLeadId: string | null;

  stageDates: StageDates;
  outcome: ApplicationOutcome;
  partnerState: string | null;
  rejectReason: string | null;
  rejectCategory: string | null;
  lastStatusAt: Date | null;
  /** The partner state wasn't one the reader knows; stored raw and flagged. */
  unknownState: boolean;

  /** The row with personal data removed. */
  raw: Record<string, string>;
}

export interface MisReader {
  partner: Partner;
  brand: string;
  /** Shown in errors and the import summary, e.g. "Kiwi". */
  label: string;
  /** True when a file with these headers is this bank's report. */
  detect(headers: string[]): boolean;
  parse(row: MisRow): ParsedApplication | { error: string };
}

// ---- helpers shared by readers -------------------------------------------------

const BLANK = new Set(["", "-", "na", "n/a", "null", "nan"]);

/** Trimmed value, or null for the placeholders reports use for "nothing". */
export function cell(row: MisRow, column: string): string | null {
  const v = row[column]?.trim() ?? "";
  return BLANK.has(v.toLowerCase()) ? null : v;
}

/** A sub ID that is one of our ObjectIds, or null. */
export function objectIdOrNull(v: string | null): string | null {
  return v && /^[0-9a-f]{24}$/i.test(v) && Types.ObjectId.isValid(v) ? v.toLowerCase() : null;
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * "02-09-2026" (DD-MM-YYYY) → that calendar date at 00:00 UTC.
 * "02-09-2026 14:33[:05]" → that moment, read as Indian time.
 * Undefined if it isn't a real date/time.
 */
export function parseDmy(v: string): Date | undefined {
  const m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(v.trim());
  if (!m) return undefined;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const day = new Date(Date.UTC(y, mo - 1, d));
  if (day.getUTCDate() !== d || day.getUTCMonth() !== mo - 1) return undefined;
  if (m[4] === undefined) return day;
  const [h, min, s] = [Number(m[4]), Number(m[5]), Number(m[6] ?? 0)];
  if (h > 23 || min > 59 || s > 59) return undefined;
  return new Date(day.getTime() + ((h * 60 + min) * 60 + s) * 1000 - IST_OFFSET_MS);
}

/** The furthest stage that has a date, or null when none do. */
export function furthestStage(dates: StageDates): ApplicationStage | null {
  for (let i = APPLICATION_STAGES.length - 1; i >= 0; i--) {
    if (dates[APPLICATION_STAGES[i]]) return APPLICATION_STAGES[i];
  }
  return null;
}
