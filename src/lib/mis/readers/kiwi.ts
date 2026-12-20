import type { ApplicationStage, StageDates } from "@/models/PartnerApplication";
import { cell, objectIdOrNull, parseDmy, type MisReader, type MisRow } from "../types";

/**
 * Kiwi (Yes Bank Kiwi Klick) MIS from CashKaro.
 *
 * Columns used (everything else is ignored):
 *   sub1 → partnerRef (CashKaro's own p1)  sub2 → clickId  sub3 → userId
 *   user_id → externalId (Kiwi's application id, the upsert key)
 *   clean_Exit → exitId; "TQ_337_<campaign>_<hex>", campaign must be Kiwi's
 *   application_id_bank, lead_id → bank references
 *   one DD-MM-YYYY date column per stage (STAGE_COLUMNS)
 *   current_state, reject_reason, current_state_time
 * `raw` keeps only these columns (RAW_COLUMNS). Names, and any personal
 * column CashKaro adds later (mobile, email, PAN…), are never stored.
 */

/** CashKaro campaign ids that are Kiwi. A row from any other campaign is refused. */
const KIWI_CAMPAIGNS = new Set([299]);

const STAGE_COLUMNS: [string, ApplicationStage][] = [
  ["registration", "registered"],
  ["Pan_Submit", "details_submitted"],
  ["Form_Fetch", "form_started"],
  ["Form_Submit", "form_submitted"],
  ["IPA", "approved_in_principle"],
  ["VKYC", "kyc_done"],
  ["Card_Created", "issued"],
  ["First_txn", "activated"],
];

const REQUIRED = [
  "sub1",
  "sub2",
  "sub3",
  "clean_Exit",
  "user_id",
  "current_state",
  "reject_reason",
  ...STAGE_COLUMNS.map(([c]) => c),
];

// An allowlist, not a denylist: an unexpected column is dropped, not stored.
const RAW_COLUMNS = [
  ...REQUIRED,
  "EXIT_ID",
  "application_id_bank",
  "lead_id",
  "current_state_time",
  "partner",
  "partner_group",
  "medium",
];

// Grouping for the reject-reason breakdown. Unlisted reasons fall into "other"
// until we've seen them; the raw reason is always kept.
const REJECT_CATEGORY: Record<string, string> = {
  REJECTED_BANK_PRIORITY_POLICY: "bank_policy",
  REJECTED_UNSERVICEABLE_PINCODE: "pincode",
  REJECTED_BY_BANK: "bank_decision",
};

const KNOWN_STATES = new Set(["REJECTED", "NOT_STARTED"]);

export const kiwiReader: MisReader = {
  partner: "cashkaro",
  brand: "kiwi",
  label: "Kiwi",

  detect(headers) {
    const have = new Set(headers);
    return REQUIRED.every((h) => have.has(h));
  },

  parse(row: MisRow) {
    const externalId = cell(row, "user_id");
    if (!externalId) return { error: "No user_id (Kiwi application id)" };

    const exitId = cell(row, "clean_Exit") ?? cell(row, "EXIT_ID");
    const campaignMatch = exitId ? /^TQ_\d+_(\d+)_/i.exec(exitId) : null;
    const campaignId = campaignMatch ? Number(campaignMatch[1]) : null;
    if (campaignId !== null && !KIWI_CAMPAIGNS.has(campaignId)) {
      return { error: `Campaign ${campaignId} isn't Kiwi; is this the right bank's file?` };
    }

    const stageDates: StageDates = {};
    for (const [column, stage] of STAGE_COLUMNS) {
      const v = cell(row, column);
      if (!v) continue;
      const date = parseDmy(v);
      if (!date) return { error: `${column} isn't a DD-MM-YYYY date: "${v}"` };
      stageDates[stage] = date;
    }

    const state = cell(row, "current_state")?.toUpperCase() ?? null;
    const outcome =
      state === "REJECTED"
        ? "rejected"
        : state === "NOT_STARTED"
          ? "not_started"
          : stageDates.issued
            ? "issued"
            : "in_progress";

    const rejectReason = outcome === "rejected" ? cell(row, "reject_reason") : null;
    const stateTime = cell(row, "current_state_time");
    const lastStatusAt = stateTime ? parseDmy(stateTime) : null;
    if (lastStatusAt === undefined) {
      return { error: `current_state_time isn't a DD-MM-YYYY date or time: "${stateTime}"` };
    }

    return {
      externalId,
      clickId: objectIdOrNull(cell(row, "sub2")),
      userId: cell(row, "sub3"),
      partnerRef: cell(row, "sub1"),
      exitId,
      campaignId,
      bankApplicationId: cell(row, "application_id_bank"),
      bankLeadId: cell(row, "lead_id"),
      stageDates,
      outcome,
      partnerState: state,
      rejectReason,
      rejectCategory: rejectReason ? (REJECT_CATEGORY[rejectReason] ?? "other") : null,
      lastStatusAt,
      unknownState: !!state && !KNOWN_STATES.has(state),
      raw: Object.fromEntries(RAW_COLUMNS.filter((c) => c in row).map((c) => [c, row[c]])),
    };
  },
};
