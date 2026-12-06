import { createHash } from "crypto";
import { Types, type AnyBulkWriteOperation } from "mongoose";
import * as XLSX from "xlsx";
import OutboundClick from "@/models/OutboundClick";
import PartnerApplication, {
  APPLICATION_STAGES,
  type ApplicationHistoryEntry,
  type PartnerApplicationProps,
  type StageDates,
} from "@/models/PartnerApplication";
import type { Partner } from "@/models/PartnerCard";
import ReportFile, { type ReceivedVia } from "@/models/ReportFile";
import { trackServerEvents } from "@/lib/analytics/server";
import { syncClaimForApplication } from "@/lib/campaign/claims";
import { CAMPAIGN_SURFACE, festiveCard } from "@/lib/campaign/festive";
import { READER_LABELS, pickReader } from "./readers";
import { furthestStage, type MisRow, type ParsedApplication } from "./types";
import { pendingApplicationEvents, type ClickContext, type PendingEvent } from "./analytics";

/**
 * Imports one partner MIS file:
 *
 *   file → same file imported before? stop
 *        → which bank's reader recognises the headers? none → refuse, never guess
 *        → reader turns each row into a ParsedApplication (bad rows are counted, not fatal)
 *        → p2 matched to our OutboundClick, which gives the user and card
 *        → upsert PartnerApplication on (partner, brand, externalId)
 *        → ReportFile with the summary
 *        → Amplitude: each stage a matched application newly reached (analytics.ts)
 *
 * Merging is forward-only: a stage date once recorded is kept, and the stage
 * is the furthest with a date. The outcome and every other detail follow the
 * latest report. History gets an entry only when the stage, outcome or state
 * actually changed, so the daily file that repeats every case stays quiet.
 *
 * CSV only: an Excel file has already been through Excel, which turns long
 * ids into "1.78E+13" and rewrites dates — the corruption we asked CashKaro
 * to avoid.
 *
 * Applications are written before the ReportFile is recorded. If recording
 * fails, the writes stand (they're upserts, and re-uploading the same file
 * finishes the job). Two simultaneous uploads of one file can each add a
 * history entry; the second is then reported as a duplicate.
 */

const MAX_ERROR_SAMPLES = 10;

export interface ImportInput {
  partner: Partner;
  fileName: string;
  content: Buffer;
  receivedVia: ReceivedVia;
  receivedBy: string | null;
  /** Work everything out but write nothing (the preview script). */
  dryRun?: boolean;
}

export interface ImportSummary {
  status: "imported" | "rejected" | "duplicate";
  fileId: string | null;
  /** The earlier import of the same file, for `duplicate`. */
  duplicateOf: { fileId: string; importedAt: string } | null;
  brand: string | null;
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
  /** Amplitude events accepted / not accepted (retried on the next import). */
  eventsSent: number;
  eventsFailed: number;
  /** Festive-campaign claims checked against this report (CashKaro → campaign cashback). */
  claimsSynced: number;
}

/** .xlsx (a zip) or .xls (an OLE file), by name or by content, whatever the extension says. */
export function isSpreadsheetFile(fileName: string, content: Buffer): boolean {
  if (/\.(xlsx|xlsm|xls)$/i.test(fileName)) return true;
  const zip = content.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
  const ole = content.subarray(0, 4).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0]));
  return zip || ole;
}

/** Header row + data rows as strings. CSV values are read as text, never coerced. */
export function readTable(content: Buffer): { headers: string[]; rows: MisRow[] } {
  // `raw: true` keeps CSV values as typed — no "1.78E+13", no date guessing.
  const wb = XLSX.read(content, { type: "buffer", raw: true, cellDates: false });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) return { headers: [], rows: [] };
  const matrix = XLSX.utils.sheet_to_json<string[]>(sheet, {
    header: 1,
    raw: false,
    defval: "",
    blankrows: false,
  });
  const [head = [], ...body] = matrix;
  const headers = head.map((h) => String(h).trim());
  const rows = body.map((cells) =>
    Object.fromEntries(headers.map((h, i) => [h, String(cells[i] ?? "")])),
  );
  return { headers, rows };
}

type Existing = Pick<
  PartnerApplicationProps,
  | "externalId"
  | "clickId"
  | "userId"
  | "cardSlug"
  | "attribution"
  | "stage"
  | "stageDates"
  | "outcome"
  | "partnerState"
  | "rejectReason"
  | "analyticsSent"
>;

/** Our click as the import resolved it: this row's p2, or the click an earlier report matched. */
type ClickInfo = ClickContext & { id: string };

const sameDates = (a: StageDates = {}, b: StageDates = {}) =>
  APPLICATION_STAGES.every((s) => (a[s]?.getTime() ?? null) === (b[s]?.getTime() ?? null));

/** The stored application after this report row, and whether anything changed. */
export function mergeApplication(
  prev: Existing | null,
  row: ParsedApplication,
  click: ClickInfo | null,
): { fields: Partial<PartnerApplicationProps>; changed: boolean } {
  // Keep a stage's first recorded date; add any the report newly shows.
  const stageDates: StageDates = { ...row.stageDates };
  for (const s of APPLICATION_STAGES) {
    const kept = prev?.stageDates?.[s];
    if (kept) stageDates[s] = kept;
  }
  const stage = furthestStage(stageDates);
  const outcome = row.outcome !== "rejected" && stageDates.issued ? "issued" : row.outcome;

  const matched = !!click;
  const fields: Partial<PartnerApplicationProps> = {
    clickId: click ? new Types.ObjectId(click.id) : (prev?.clickId ?? null),
    userId: click?.userId ?? prev?.userId ?? row.userId,
    cardSlug: click?.cardSlug ?? prev?.cardSlug ?? null,
    attribution: matched || prev?.attribution === "subid" ? "subid" : "none",
    partnerRef: row.partnerRef,
    exitId: row.exitId,
    campaignId: row.campaignId,
    bankApplicationId: row.bankApplicationId,
    bankLeadId: row.bankLeadId,
    stage,
    stageDates,
    outcome,
    partnerState: row.partnerState,
    rejectReason: row.rejectReason,
    rejectCategory: row.rejectCategory,
    rejectedAtStage: outcome === "rejected" ? stage : null,
    lastStatusAt: row.lastStatusAt,
    raw: row.raw,
  };

  const changed =
    !prev ||
    prev.stage !== stage ||
    prev.outcome !== outcome ||
    prev.partnerState !== row.partnerState ||
    prev.rejectReason !== row.rejectReason ||
    prev.attribution !== fields.attribution ||
    !sameDates(prev.stageDates, stageDates);
  return { fields, changed };
}

function emptySummary(over: Partial<ImportSummary>): ImportSummary {
  return {
    status: "rejected",
    fileId: null,
    duplicateOf: null,
    brand: null,
    error: null,
    rowCount: 0,
    matched: 0,
    unmatched: 0,
    created: 0,
    updated: 0,
    unchanged: 0,
    errorRows: 0,
    errorSamples: [],
    unknownStates: [],
    eventsSent: 0,
    eventsFailed: 0,
    claimsSynced: 0,
    ...over,
  };
}

async function recordRejected(input: ImportInput, hash: string, s: ImportSummary) {
  if (input.dryRun) return s;
  const file = await ReportFile.create({
    partner: input.partner,
    brand: s.brand,
    fileName: input.fileName,
    hash,
    receivedVia: input.receivedVia,
    receivedBy: input.receivedBy,
    status: "rejected",
    error: s.error,
    rowCount: s.rowCount,
  });
  return { ...s, fileId: String(file._id) };
}

export async function importReport(input: ImportInput): Promise<ImportSummary> {
  const hash = createHash("sha256").update(input.content).digest("hex");

  const earlier = await ReportFile.findOne(
    { partner: input.partner, hash, status: "imported" },
    "_id createdAt",
  ).lean<{ _id: Types.ObjectId; createdAt: Date } | null>();
  if (earlier) {
    return emptySummary({
      status: "duplicate",
      duplicateOf: { fileId: String(earlier._id), importedAt: earlier.createdAt.toISOString() },
      error: "This exact file was already imported",
    });
  }

  if (isSpreadsheetFile(input.fileName, input.content)) {
    return recordRejected(
      input,
      hash,
      emptySummary({
        error:
          "Upload the original CSV from CashKaro's email, not an Excel file. Excel changes dates and long ids, so they can't be matched reliably.",
      }),
    );
  }

  let table: ReturnType<typeof readTable>;
  try {
    table = readTable(input.content);
  } catch {
    return recordRejected(input, hash, emptySummary({ error: "Couldn't read the file as CSV or Excel" }));
  }

  const reader = pickReader(table.headers);
  if (!reader) {
    const shown = table.headers.filter(Boolean).slice(0, 8).join(", ");
    return recordRejected(
      input,
      hash,
      emptySummary({
        rowCount: table.rows.length,
        error: `The columns don't match any bank report we can read (${READER_LABELS}). First columns: ${shown || "none"}`,
      }),
    );
  }

  const s = emptySummary({ status: "imported", brand: reader.brand, rowCount: table.rows.length });
  const unknown = new Set<string>();
  // Last row wins when a file repeats an application.
  const parsed = new Map<string, ParsedApplication>();
  table.rows.forEach((row, i) => {
    const r = reader.parse(row);
    if ("error" in r) {
      s.errorRows++;
      if (s.errorSamples.length < MAX_ERROR_SAMPLES) {
        s.errorSamples.push({ row: i + 2, message: r.error }); // +2: header row, 1-based
      }
      return;
    }
    if (r.unknownState && r.partnerState) unknown.add(r.partnerState);
    parsed.set(r.externalId, r);
  });
  // Flag a state only the first time it ever shows up for this bank: states
  // seen in earlier imports are already known to whoever reads the warning.
  if (unknown.size) {
    const seen = new Set<string>(
      await PartnerApplication.distinct("partnerState", {
        partner: input.partner,
        brand: reader.brand,
        partnerState: { $in: [...unknown] },
      }),
    );
    s.unknownStates = [...unknown].filter((st) => !seen.has(st));
  }

  if (parsed.size === 0) {
    return recordRejected(input, hash, {
      ...s,
      status: "rejected",
      error: `No usable rows in this ${reader.label} file`,
    });
  }

  const apps = [...parsed.values()];
  const existing = await PartnerApplication.find(
    { partner: input.partner, brand: reader.brand, externalId: { $in: [...parsed.keys()] } },
    "externalId clickId userId cardSlug attribution stage stageDates outcome partnerState rejectReason analyticsSent",
  ).lean<Existing[]>();
  const prevById = new Map(existing.map((e) => [e.externalId, e]));

  // This report's p2s, plus the clicks earlier reports matched: a later file
  // that drops or garbles sub2 must not cut a matched application off from
  // its funnel events.
  const clickIds = new Set<string>();
  for (const a of apps) if (a.clickId) clickIds.add(a.clickId);
  for (const e of existing) if (e.clickId) clickIds.add(String(e.clickId));
  const clicks = await OutboundClick.find(
    { _id: { $in: [...clickIds] } },
    "_id userId cardSlug surface createdAt",
  ).lean<
    {
      _id: Types.ObjectId;
      userId: string;
      cardSlug?: string | null;
      surface?: string | null;
      createdAt: Date;
    }[]
  >();
  const clickById = new Map<string, ClickInfo>(
    clicks.map((c) => [
      String(c._id),
      {
        id: String(c._id),
        userId: c.userId,
        cardSlug: c.cardSlug ?? null,
        surface: c.surface ?? null,
        createdAt: c.createdAt,
      },
    ]),
  );

  const fileId = new Types.ObjectId();
  const now = new Date();
  const ops: AnyBulkWriteOperation<PartnerApplicationProps>[] = [];
  const events: { externalId: string; event: PendingEvent }[] = [];
  // Festive-card applications from the campaign page: their cashback claims follow this report.
  const claimCandidates: string[] = [];

  for (const app of apps) {
    const prev = prevById.get(app.externalId) ?? null;
    const click =
      (app.clickId ? clickById.get(app.clickId) : undefined) ??
      (prev?.clickId ? clickById.get(String(prev.clickId)) : undefined) ??
      null;
    const { fields, changed } = mergeApplication(prev, app, click);

    if (fields.attribution === "subid") s.matched++;
    else s.unmatched++;
    if (!prev) s.created++;
    else if (changed) s.updated++;
    else s.unchanged++;

    // Checked on unchanged rows too: an event that failed last time is retried.
    if (click?.surface === CAMPAIGN_SURFACE && festiveCard(click.cardSlug)) {
      claimCandidates.push(app.externalId);
    }
    if (click) {
      const due = pendingApplicationEvents(
        {
          partner: input.partner,
          brand: reader.brand,
          externalId: app.externalId,
          clickId: click.id,
          stageDates: fields.stageDates ?? {},
          outcome: fields.outcome!,
          rejectReason: fields.rejectReason ?? null,
          rejectCategory: fields.rejectCategory ?? null,
          rejectedAtStage: fields.rejectedAtStage ?? null,
          lastStatusAt: fields.lastStatusAt ?? null,
          analyticsSent: prev?.analyticsSent ?? [],
        },
        click,
      );
      events.push(...due.map((event) => ({ externalId: app.externalId, event })));
    }
    // Every row is written, so details that don't move the stage (a bank
    // application id filled in later, a newer status time, a reject
    // category) are kept current. History only records real progress.
    const entry: ApplicationHistoryEntry = {
      at: now,
      fileId,
      stage: fields.stage ?? null,
      outcome: fields.outcome!,
      partnerState: fields.partnerState ?? null,
    };
    ops.push({
      updateOne: {
        filter: { partner: input.partner, brand: reader.brand, externalId: app.externalId },
        update: {
          $set: { ...fields, lastFileId: fileId },
          ...(changed ? { $push: { history: entry } } : {}),
          $setOnInsert: { partner: input.partner, brand: reader.brand, externalId: app.externalId },
        },
        upsert: true,
      },
    });
  }

  if (input.dryRun) return s;

  if (ops.length) await PartnerApplication.bulkWrite(ops, { ordered: false });
  try {
    await ReportFile.create({
      _id: fileId,
      partner: input.partner,
      brand: reader.brand,
      fileName: input.fileName,
      hash,
      receivedVia: input.receivedVia,
      receivedBy: input.receivedBy,
      status: "imported",
      rowCount: s.rowCount,
      matched: s.matched,
      unmatched: s.unmatched,
      created: s.created,
      updated: s.updated,
      unchanged: s.unchanged,
      errorRows: s.errorRows,
      errorSamples: s.errorSamples,
      unknownStates: s.unknownStates,
    });
  } catch (err) {
    // Two uploads of the same file at once: the other one recorded it. The
    // upserts above leave the same values; only history may have an extra entry.
    if ((err as { code?: number }).code === 11000) {
      return { ...s, status: "duplicate", error: "This exact file was already imported" };
    }
    throw err;
  }

  const sent = await sendEvents(input.partner, reader.brand, events);
  s.eventsSent = sent;
  s.eventsFailed = events.length - sent;
  s.claimsSynced = await syncClaims(input.partner, reader.brand, claimCandidates);
  return { ...s, fileId: String(fileId) };
}

/**
 * Moves each festive application's cashback claim along (created, approved on
 * issue, rejected). A failure is logged and left for the daily reconcile job.
 */
async function syncClaims(partner: Partner, brand: string, externalIds: string[]): Promise<number> {
  if (!externalIds.length) return 0;
  const rows = await PartnerApplication.find(
    { partner, brand, externalId: { $in: externalIds } },
    "_id",
  ).lean<{ _id: Types.ObjectId }[]>();
  let done = 0;
  for (const r of rows) {
    try {
      await syncClaimForApplication(r._id);
      done++;
    } catch (err) {
      console.error("[mis/import] festive claim sync failed", String(r._id), err);
    }
  }
  return done;
}

const EVENT_BATCH = 200;

/**
 * Sends the import's Amplitude events and records the accepted ones in each
 * application's `analyticsSent`, so they're never sent again. Rejected ones
 * stay unrecorded and go out with the next import. Returns how many were sent.
 */
async function sendEvents(
  partner: Partner,
  brand: string,
  events: { externalId: string; event: PendingEvent }[],
): Promise<number> {
  const accepted = new Map<string, string[]>();
  for (let i = 0; i < events.length; i += EVENT_BATCH) {
    const batch = events.slice(i, i + EVENT_BATCH);
    const ok = await trackServerEvents(batch.map((b) => b.event));
    batch.forEach((b, j) => {
      if (!ok[j]) return;
      accepted.set(b.externalId, [...(accepted.get(b.externalId) ?? []), b.event.key]);
    });
  }
  if (accepted.size) {
    await PartnerApplication.bulkWrite(
      [...accepted].map(([externalId, keys]) => ({
        updateOne: {
          filter: { partner, brand, externalId },
          update: { $addToSet: { analyticsSent: { $each: keys } } },
        },
      })),
      { ordered: false },
    );
  }
  return [...accepted.values()].reduce((n, k) => n + k.length, 0);
}
