import mongoose, { Schema } from "mongoose";
import { PARTNERS, type Partner } from "./PartnerCard";

/**
 * One row per partner MIS file we try to import: what came in, which bank's
 * reader took it, and the import summary shown on the upload page.
 *
 * `hash` is a fingerprint of the file's contents. An already *imported* file
 * is never imported again; a rejected or failed one can be re-uploaded once
 * the reader is fixed, so the uniqueness only covers `imported` rows.
 */

export type ReportFileStatus = "imported" | "rejected" | "failed";
export type ReceivedVia = "upload" | "email" | "sftp" | "api";

export interface ReportFileProps {
  partner: Partner;
  /** Bank whose reader recognised the headers; null when none did. */
  brand: string | null;
  fileName: string;
  hash: string;
  receivedVia: ReceivedVia;
  /** Admin email for uploads. */
  receivedBy: string | null;

  status: ReportFileStatus;
  /** Why a file was rejected or failed, in words an admin can act on. */
  error: string | null;

  rowCount: number;
  matched: number;
  unmatched: number;
  created: number;
  updated: number;
  unchanged: number;
  errorRows: number;
  /** First few bad rows, for the summary; the full file isn't kept. */
  errorSamples: { row: number; message: string }[];
  /** Partner states the reader didn't recognise (stored raw, flagged here). */
  unknownStates: string[];

  createdAt: Date;
  updatedAt: Date;
}

const ReportFileSchema = new Schema<ReportFileProps>(
  {
    partner: { type: String, enum: PARTNERS, required: true },
    brand: { type: String, default: null },
    fileName: { type: String, required: true },
    hash: { type: String, required: true },
    receivedVia: { type: String, enum: ["upload", "email", "sftp", "api"], required: true },
    receivedBy: { type: String, default: null },

    status: { type: String, enum: ["imported", "rejected", "failed"], required: true },
    error: { type: String, default: null },

    rowCount: { type: Number, default: 0 },
    matched: { type: Number, default: 0 },
    unmatched: { type: Number, default: 0 },
    created: { type: Number, default: 0 },
    updated: { type: Number, default: 0 },
    unchanged: { type: Number, default: 0 },
    errorRows: { type: Number, default: 0 },
    errorSamples: [{ _id: false, row: Number, message: String }],
    unknownStates: { type: [String], default: [] },
  },
  { timestamps: true },
);

ReportFileSchema.index(
  { partner: 1, hash: 1 },
  { unique: true, partialFilterExpression: { status: "imported" } },
);
ReportFileSchema.index({ partner: 1, createdAt: -1 });

export default mongoose.models.ReportFile ||
  mongoose.model<ReportFileProps>("ReportFile", ReportFileSchema);
