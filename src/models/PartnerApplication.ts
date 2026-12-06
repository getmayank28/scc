import mongoose, { Schema } from "mongoose";
import { PARTNERS, type Partner } from "./PartnerCard";

/**
 * One row per card application as a partner's daily MIS reports it — how far
 * the applicant got, when they reached each stage, and why they stopped.
 *
 * Keyed on the partner's own application id (`externalId`, e.g. Kiwi's
 * `user_id`), never on our click: one click can produce more than one
 * application. `clickId`/`userId` come back from the sub IDs `/api/out` put on
 * the link (CashKaro reserves p1, so p2 = clickId, p3 = userId).
 *
 * Every bank's MIS names its stages differently; each bank's reader maps them
 * onto APPLICATION_STAGES so nothing downstream knows which bank a row came
 * from. Stages only move forward.
 */

/** Common funnel, in order. A bank that lacks a stage simply never sets it. */
export const APPLICATION_STAGES = [
  "registered",
  "details_submitted",
  "form_started",
  "form_submitted",
  "approved_in_principle",
  "kyc_done",
  "issued",
  "activated",
] as const;
export type ApplicationStage = (typeof APPLICATION_STAGES)[number];

export type ApplicationOutcome = "in_progress" | "not_started" | "rejected" | "issued";
export const APPLICATION_OUTCOMES: ApplicationOutcome[] = [
  "in_progress",
  "not_started",
  "rejected",
  "issued",
];

export type StageDates = Partial<Record<ApplicationStage, Date>>;

export interface ApplicationHistoryEntry {
  at: Date;
  fileId: mongoose.Types.ObjectId;
  stage: ApplicationStage | null;
  outcome: ApplicationOutcome;
  partnerState: string | null;
}

export interface PartnerApplicationProps {
  partner: Partner;
  /** Which bank's report this came from; picks the reader (`kiwi`, later `axis`…). */
  brand: string;
  externalId: string;

  clickId: mongoose.Types.ObjectId | null;
  userId: string | null;
  cardSlug: string | null;
  /** `subid` when p2 matched one of our clicks, `none` when it didn't. */
  attribution: "subid" | "none";

  // Partner/bank references, kept for tracing a case with them.
  partnerRef: string | null;
  exitId: string | null;
  campaignId: number | null;
  bankApplicationId: string | null;
  bankLeadId: string | null;

  /** Furthest stage reached; null when the applicant never started. */
  stage: ApplicationStage | null;
  stageDates: StageDates;
  outcome: ApplicationOutcome;
  /** The partner's raw state (Kiwi `current_state`), so unknown values aren't lost. */
  partnerState: string | null;
  rejectReason: string | null;
  rejectCategory: string | null;
  rejectedAtStage: ApplicationStage | null;
  lastStatusAt: Date | null;

  /** Stage/outcome events already sent to Amplitude, so re-imports never resend. */
  analyticsSent: string[];

  history: ApplicationHistoryEntry[];
  lastFileId: mongoose.Types.ObjectId | null;
  /** The source row with personal data (names) removed. */
  raw: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const StageDatesSchema = new Schema<StageDates>(
  Object.fromEntries(APPLICATION_STAGES.map((s) => [s, { type: Date }])),
  { _id: false },
);

const PartnerApplicationSchema = new Schema<PartnerApplicationProps>(
  {
    partner: { type: String, enum: PARTNERS, required: true },
    brand: { type: String, required: true },
    externalId: { type: String, required: true },

    clickId: { type: Schema.Types.ObjectId, ref: "OutboundClick", default: null },
    userId: { type: String, default: null },
    cardSlug: { type: String, default: null },
    attribution: { type: String, enum: ["subid", "none"], required: true },

    partnerRef: { type: String, default: null },
    exitId: { type: String, default: null },
    campaignId: { type: Number, default: null },
    bankApplicationId: { type: String, default: null },
    bankLeadId: { type: String, default: null },

    stage: { type: String, enum: [...APPLICATION_STAGES, null], default: null },
    stageDates: { type: StageDatesSchema, default: () => ({}) },
    outcome: { type: String, enum: APPLICATION_OUTCOMES, required: true },
    partnerState: { type: String, default: null },
    rejectReason: { type: String, default: null },
    rejectCategory: { type: String, default: null },
    rejectedAtStage: { type: String, enum: [...APPLICATION_STAGES, null], default: null },
    lastStatusAt: { type: Date, default: null },

    analyticsSent: { type: [String], default: [] },

    history: [
      {
        _id: false,
        at: { type: Date, required: true },
        fileId: { type: Schema.Types.ObjectId, ref: "ReportFile", required: true },
        stage: { type: String, enum: [...APPLICATION_STAGES, null], default: null },
        outcome: { type: String, enum: APPLICATION_OUTCOMES, required: true },
        partnerState: { type: String, default: null },
      },
    ],
    lastFileId: { type: Schema.Types.ObjectId, ref: "ReportFile", default: null },
    raw: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true, minimize: false },
);

PartnerApplicationSchema.index({ partner: 1, brand: 1, externalId: 1 }, { unique: true });
PartnerApplicationSchema.index({ clickId: 1 });
PartnerApplicationSchema.index({ userId: 1, createdAt: -1 });
// Unmatched-rows list on the import page.
PartnerApplicationSchema.index({ attribution: 1, brand: 1 });

export default mongoose.models.PartnerApplication ||
  mongoose.model<PartnerApplicationProps>("PartnerApplication", PartnerApplicationSchema);
