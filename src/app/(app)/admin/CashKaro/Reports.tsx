"use client";

import { useState } from "react";
import dayjs from "dayjs";
import toast from "react-hot-toast";
import { Upload } from "lucide-react";
import { useGetCashKaroReportsQuery } from "@/store/admin";
import type { MisFileRow } from "@/types/cashkaro";
import type { ImportSummary } from "@/lib/mis/import";
import { Empty, Section } from "../Affiliate/ReportSections";

/**
 * CashKaro's daily MIS: upload a file, see what the import did, and list the
 * applications we couldn't tie to one of our clicks. Funnels live in
 * Amplitude; this is only the operational side.
 */

const btn =
  "inline-flex items-center gap-1 rounded-md border border-white/15 px-2.5 py-1 text-xs text-white/85 hover:border-white/40 disabled:opacity-40 cursor-pointer disabled:cursor-default";
const when = (d: string) => dayjs(d).format("D MMM, HH:mm");
// Vercel refuses request bodies over 4.5 MB before our route runs; stay under it.
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

function SummaryLine({ s }: { s: Pick<MisFileRow, "rowCount" | "matched" | "unmatched" | "created" | "updated" | "unchanged" | "errorRows"> }) {
  return (
    <span className="tabular-nums">
      {s.rowCount} rows · {s.matched} matched to our clicks · {s.unmatched} unmatched · {s.created} new,{" "}
      {s.updated} updated, {s.unchanged} unchanged{s.errorRows ? ` · ${s.errorRows} bad rows` : ""}
    </span>
  );
}

function ImportResult({ r }: { r: ImportSummary }) {
  const tone =
    r.status === "imported" ? "bg-emerald-500/10" : r.status === "duplicate" ? "bg-white/[0.06]" : "bg-destructive/15";
  return (
    <div className={`flex flex-col gap-1.5 rounded-lg px-3 py-2 text-xs text-white/85 ${tone}`}>
      <p className="font-medium text-white">
        {r.status === "imported"
          ? `Imported ${r.brand ?? ""} report`
          : r.status === "duplicate"
            ? "Already imported"
            : "Not imported"}
      </p>
      {r.error && <p>{r.error}</p>}
      {r.status === "imported" && <SummaryLine s={r} />}
      {r.status === "imported" && (r.eventsSent > 0 || r.eventsFailed > 0) && (
        <p>
          {r.eventsSent} stage events sent to Amplitude
          {r.eventsFailed > 0 ? `; ${r.eventsFailed} didn't go through and will be retried on the next import` : ""}.
        </p>
      )}
      {r.unknownStates.length > 0 && (
        <p>
          States we don&apos;t recognise yet (stored as-is): {r.unknownStates.join(", ")}. Ask CashKaro what
          they mean.
        </p>
      )}
      {r.errorSamples.length > 0 && (
        <ul className="list-disc pl-4 text-white/70">
          {r.errorSamples.map((e) => (
            <li key={e.row}>
              Row {e.row}: {e.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function CashKaroReports() {
  const { data, isLoading, isError, refetch } = useGetCashKaroReportsQuery();
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportSummary | null>(null);

  async function upload() {
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      toast.error(`This file is ${(file.size / 1024 / 1024).toFixed(1)} MB; the limit is 4 MB. Ask CashKaro to split it by date.`);
      return;
    }
    setBusy(true);
    setResult(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/admin/affiliate/cashkaro/reports", { method: "POST", body: form });
      // The platform answers an oversized body itself, without JSON.
      if (res.status === 413) {
        toast.error("File too large to upload (limit 4 MB).");
        return;
      }
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        toast.error(json?.message ?? `Upload failed (HTTP ${res.status})`);
        return;
      }
      const r = json.result as ImportSummary;
      setResult(r);
      if (r.status === "imported") toast.success(`Imported ${r.rowCount} rows`);
      else toast.error(r.error ?? "Not imported");
      refetch();
    } catch {
      toast.error("Upload failed, please try again");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section
      title="Daily reports (MIS)"
      hint="Upload CashKaro's daily report as CSV, straight from their email. Rows are matched to our clicks by p2. Reads: Kiwi."
    >
      <div className="flex flex-wrap items-center gap-2">
        <input
          id="cashkaro-mis-file"
          type="file"
          accept=".csv"
          aria-label="CashKaro report file"
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            setResult(null);
          }}
          className="text-xs text-white/80 file:mr-2 file:rounded-md file:border file:border-white/15 file:bg-transparent file:px-2.5 file:py-1 file:text-xs file:text-white/85"
        />
        <button type="button" className={btn} disabled={!file || busy} onClick={upload}>
          <Upload className="size-3.5" />
          {busy ? "Importing" : "Import"}
        </button>
      </div>
      {result && <ImportResult r={result} />}

      {isLoading ? (
        <Empty>Loading reports…</Empty>
      ) : isError || !data ? (
        <Empty>Couldn&apos;t load reports.</Empty>
      ) : (
        <>
          {data.byOutcome.length > 0 && (
            <p className="text-xs text-white/60">
              Applications so far:{" "}
              {data.byOutcome
                .map((b) => `${b._id.brand} ${b._id.outcome.replace("_", " ")} ${b.count} (${b.matched} matched)`)
                .join(" · ")}
            </p>
          )}

          <h4 className="mt-2 text-sm font-medium text-white">Recent imports</h4>
          {data.files.length === 0 ? (
            <Empty>No reports imported yet.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-white/50">
                    <th className="py-1.5 pr-4 font-medium">When</th>
                    <th className="py-1.5 pr-4 font-medium">File</th>
                    <th className="py-1.5 pr-4 font-medium">Bank</th>
                    <th className="py-1.5 pr-4 font-medium">Result</th>
                    <th className="py-1.5 font-medium">By</th>
                  </tr>
                </thead>
                <tbody>
                  {data.files.map((f) => (
                    <tr key={f._id} className="border-t border-white/5 align-top text-white/85">
                      <td className="py-1.5 pr-4 whitespace-nowrap text-white/60">{when(f.createdAt)}</td>
                      <td className="py-1.5 pr-4">{f.fileName}</td>
                      <td className="py-1.5 pr-4">{f.brand ?? "—"}</td>
                      <td className="py-1.5 pr-4 text-xs">
                        {f.status === "imported" ? <SummaryLine s={f} /> : <span className="text-destructive">{f.error}</span>}
                        {f.unknownStates.length > 0 && (
                          <span className="block text-white/50">New states: {f.unknownStates.join(", ")}</span>
                        )}
                      </td>
                      <td className="py-1.5 text-xs text-white/50">{f.receivedBy ?? f.receivedVia}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h4 className="mt-2 text-sm font-medium text-white">Not matched to a click</h4>
          <p className="text-xs text-white/55">
            Report rows whose p2 isn&apos;t one of our click ids: clicks from before CashKaro routing, or CashKaro
            traffic that didn&apos;t come from our app.
          </p>
          {data.unmatched.length === 0 ? (
            <Empty>Every imported application matched one of our clicks.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-white/50">
                    <th className="py-1.5 pr-4 font-medium">Bank</th>
                    <th className="py-1.5 pr-4 font-medium">Application</th>
                    <th className="py-1.5 pr-4 font-medium">p2 / p3 in report</th>
                    <th className="py-1.5 pr-4 font-medium">Stage</th>
                    <th className="py-1.5 font-medium">State</th>
                  </tr>
                </thead>
                <tbody>
                  {data.unmatched.map((a) => (
                    <tr key={a._id} className="border-t border-white/5 align-top text-white/85">
                      <td className="py-1.5 pr-4">{a.brand}</td>
                      <td className="py-1.5 pr-4 font-mono text-xs">{a.externalId}</td>
                      <td className="py-1.5 pr-4 font-mono text-xs text-white/60">
                        {a.raw?.sub2 || "—"} / {a.raw?.sub3 || "—"}
                      </td>
                      <td className="py-1.5 pr-4 text-xs">{a.stage?.replaceAll("_", " ") ?? "not started"}</td>
                      <td className="py-1.5 text-xs text-white/70">
                        {a.partnerState ?? "—"}
                        {a.rejectReason && <span className="block text-white/50">{a.rejectReason}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </Section>
  );
}
