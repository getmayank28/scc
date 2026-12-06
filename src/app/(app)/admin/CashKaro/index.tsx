"use client";

import { useMemo, useState } from "react";
import dayjs from "dayjs";
import toast from "react-hot-toast";
import { RefreshCw } from "lucide-react";
import {
  useGetCashKaroCardsQuery,
  useReviewCashKaroCardsMutation,
  useSyncCashKaroCatalogueMutation,
} from "@/store/admin";
import type { PartnerCardRow, ReviewAction, ReviewResult } from "@/types/cashkaro";
import TabBar from "@/components/Tab/Tab";
import { Empty, Section } from "../Affiliate/ReportSections";
import CashKaroReports from "./Reports";

/**
 * CashKaro card mapping: which of CashKaro's cards is which of ours, and
 * whether Apply clicks for it go through CashKaro. The daily sync suggests
 * matches and switches cards off when CashKaro stops paying; switching a card
 * on is always a person's decision here.
 */

type View = "review" | "ready" | "on" | "all" | "ignored";

const VIEWS: { value: View; label: string; hint: string }[] = [
  { value: "review", label: "Needs review", hint: "Suggested or unmatched" },
  { value: "ready", label: "Ready to switch on", hint: "Confirmed and CashKaro pays" },
  { value: "on", label: "On", hint: "Clicks go through CashKaro" },
  { value: "ignored", label: "Ignored", hint: "Not a card we list" },
  { value: "all", label: "All", hint: "" },
];

const earns = (r: PartnerCardRow) => r.partnerActive && r.commissionable && r.campaignId !== null;

function inView(r: PartnerCardRow, view: View): boolean {
  switch (view) {
    case "review":
      return r.match === "auto" || r.match === "unmatched";
    case "ready":
      return r.match === "confirmed" && !r.enabled && earns(r);
    case "on":
      return r.enabled;
    case "ignored":
      return r.match === "ignored";
    case "all":
      return true;
  }
}

const MATCH_LABEL: Record<PartnerCardRow["match"], string> = {
  auto: "Suggested",
  confirmed: "Confirmed",
  unmatched: "No match",
  ignored: "Ignored",
};

const btn =
  "inline-flex items-center gap-1 rounded-md border border-white/15 px-2 py-0.5 text-xs text-white/85 hover:border-white/40 disabled:opacity-40 cursor-pointer disabled:cursor-default";

function summarise(label: string, r: ReviewResult) {
  if (r.done.length) toast.success(`${label}: ${r.done.length} card${r.done.length === 1 ? "" : "s"}`);
  if (r.skipped.length) {
    const first = r.skipped[0].reason;
    toast.error(
      `${r.skipped.length} skipped — ${first}${r.skipped.length > 1 ? " (and others)" : ""}`,
      { duration: 6000 },
    );
  }
}

function OurCardCell({
  row,
  onSet,
  busy,
}: {
  row: PartnerCardRow;
  onSet: (slug: string) => void;
  busy: boolean;
}) {
  const [other, setOther] = useState("");
  const showPicker = row.match !== "confirmed";
  return (
    <div className="flex flex-col gap-1.5">
      {row.cardSlug ? (
        <span className="text-white">
          {row.cardName ?? row.cardSlug}
          <span className="ml-2 rounded bg-white/10 px-1.5 py-0.5 text-[11px] text-white/70">
            {MATCH_LABEL[row.match]}
          </span>
        </span>
      ) : (
        <span className="text-white/50">{MATCH_LABEL[row.match]}</span>
      )}
      {showPicker && (
        <>
          <div className="flex flex-wrap gap-1">
            {row.candidates
              .filter((c) => c.slug !== row.cardSlug || row.match !== "auto")
              .map((c) => (
                <button
                  key={c.slug}
                  type="button"
                  disabled={busy}
                  onClick={() => onSet(c.slug)}
                  className={btn}
                  title={c.slug}
                >
                  Use {c.name}
                  <span className="text-white/45">
                    {Math.round(c.score * 100)}%{c.sameBank ? "" : " · other bank"}
                  </span>
                </button>
              ))}
          </div>
          <form
            className="flex gap-1"
            onSubmit={(e) => {
              e.preventDefault();
              if (other.trim()) onSet(other.trim());
            }}
          >
            <input
              id={`cashkaro-other-${row._id}`}
              list="cashkaro-our-cards"
              value={other}
              onChange={(e) => setOther(e.target.value)}
              placeholder="Other card (slug)"
              aria-label={`Pick another card for ${row.name}`}
              className="w-56 rounded-md border border-white/15 bg-transparent px-2 py-0.5 text-xs text-white placeholder:text-white/35"
            />
            <button type="submit" disabled={busy || !other.trim()} className={btn}>
              Set
            </button>
          </form>
        </>
      )}
    </div>
  );
}

const TABS = [
  { label: "Card mapping", value: "mapping" },
  { label: "Daily reports", value: "reports" },
];

export default function CashKaroAdmin() {
  const [tab, setTab] = useState("mapping");
  return (
    <div className="flex flex-col gap-4">
      <TabBar value={tab} tabs={TABS} onChange={setTab} />
      {tab === "mapping" && <CardMapping />}
      {tab === "reports" && <CashKaroReports />}
    </div>
  );
}

function CardMapping() {
  const { data, isLoading, isError } = useGetCashKaroCardsQuery();
  const [review, { isLoading: reviewing }] = useReviewCashKaroCardsMutation();
  const [sync, { isLoading: syncing }] = useSyncCashKaroCatalogueMutation();
  const [view, setView] = useState<View>("review");
  const [earningOnly, setEarningOnly] = useState(true);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.cards ?? []).filter(
      (r) =>
        inView(r, view) &&
        (!earningOnly || earns(r) || r.enabled) &&
        (!q ||
          [r.name, r.bankName, r.cardName, r.cardSlug, r.partnerCardId].some((s) =>
            s?.toLowerCase().includes(q),
          )),
    );
  }, [data, view, earningOnly, query]);

  const counts = useMemo(() => {
    const all = data?.cards ?? [];
    return Object.fromEntries(
      VIEWS.map((v) => [v.value, all.filter((r) => inView(r, v.value) && (!earningOnly || earns(r) || r.enabled)).length]),
    ) as Record<View, number>;
  }, [data, earningOnly]);

  async function run(label: string, action: ReviewAction) {
    try {
      summarise(label, await review(action).unwrap());
      setSelected(new Set());
    } catch {
      toast.error(`${label} failed`);
    }
  }

  // Confirm sends the card each row showed, so a row the sync re-matched
  // since the page loaded is skipped instead of approved unseen.
  const confirmAction = (ids: string[]): ReviewAction => {
    const shown = new Map((data?.cards ?? []).map((c) => [c._id, c.cardSlug ?? ""]));
    return { action: "confirm", ids, expect: Object.fromEntries(ids.map((id) => [id, shown.get(id) ?? ""])) };
  };

  async function confirmAndEnable(ids: string[]) {
    let confirmed: ReviewResult;
    try {
      confirmed = await review(confirmAction(ids)).unwrap();
    } catch {
      toast.error("Confirm failed; nothing was changed");
      return;
    }
    try {
      const enabled = await review({ action: "enable", ids: confirmed.done }).unwrap();
      summarise("Confirmed and switched on", {
        done: enabled.done,
        skipped: [...confirmed.skipped, ...enabled.skipped],
      });
      setSelected(new Set());
    } catch {
      // The confirms are saved; only switching on failed. Say so, so nobody re-reviews them.
      summarise("Confirmed", confirmed);
      toast.error("Switching on failed. The matches are confirmed; use Switch on to retry.");
    }
  }

  const lastSync = data?.sync;
  const syncFailed = lastSync?.lastResult?.ok === false;
  // Bulk actions only touch rows that are both selected and on screen now:
  // a search or filter narrowed after "select all" must not carry hidden,
  // unreviewed rows into "Confirm and switch on".
  const ids = rows.filter((r) => selected.has(r._id)).map((r) => r._id);
  const allShown = rows.length > 0 && rows.every((r) => selected.has(r._id));

  return (
    <div className="flex flex-col gap-4 text-white">
      <Section
        title="CashKaro card mapping"
        hint="Match CashKaro's cards to ours, then switch them on. Apply clicks for a card that's on go through CashKaro instead of Cuelinks."
        action={
          <div className="flex shrink-0 flex-col items-end gap-1">
            <button
              type="button"
              className={btn}
              disabled={syncing}
              onClick={async () => {
                try {
                  const r = await sync().unwrap();
                  toast.success(
                    `Synced ${r.fetched} cards: ${r.created} new, ${r.needsReview} need review${r.switchedOff.length ? `, ${r.switchedOff.length} switched off` : ""}`,
                  );
                } catch (e) {
                  const msg = (e as { data?: { message?: string } })?.data?.message;
                  toast.error(msg ?? "Sync failed");
                }
              }}
            >
              <RefreshCw className={`size-3 ${syncing ? "animate-spin" : ""}`} />
              {syncing ? "Syncing" : "Sync now"}
            </button>
            <span className={`text-xs ${syncFailed ? "text-destructive" : "text-white/50"}`}>
              Last sync:{" "}
              {lastSync?.lastRunAt ? dayjs(lastSync.lastRunAt).format("D MMM, HH:mm") : "never"}
              {syncFailed ? " (failed)" : ""}
            </span>
          </div>
        }
      >
        {syncFailed && (
          <p className="rounded-lg bg-destructive/15 px-3 py-2 text-xs text-white/85">
            {String(lastSync?.lastResult?.error ?? "The last sync failed.")}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {VIEWS.map((v) => (
            <button
              key={v.value}
              type="button"
              title={v.hint}
              onClick={() => {
                setView(v.value);
                setSelected(new Set());
              }}
              className={`rounded-full px-3 py-1 text-xs cursor-pointer ${
                view === v.value ? "bg-white text-black" : "bg-white/10 text-white/80 hover:bg-white/15"
              }`}
            >
              {v.label} <span className="tabular-nums opacity-70">{counts[v.value] ?? 0}</span>
            </button>
          ))}
          <label className="ml-2 flex items-center gap-1.5 text-xs text-white/70">
            <input
              id="cashkaro-earning-only"
              type="checkbox"
              checked={earningOnly}
              onChange={(e) => setEarningOnly(e.target.checked)}
            />
            Only cards CashKaro pays for
          </label>
          <input
            id="cashkaro-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search card or bank"
            aria-label="Search cards"
            className="ml-auto w-56 rounded-md border border-white/15 bg-transparent px-2 py-1 text-xs text-white placeholder:text-white/35"
          />
        </div>

        {ids.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-white/[0.06] px-3 py-2 text-xs">
            <span className="text-white/70">{ids.length} selected</span>
            <button type="button" className={btn} disabled={reviewing} onClick={() => run("Confirmed", confirmAction(ids))}>
              Confirm match
            </button>
            <button type="button" className={btn} disabled={reviewing} onClick={() => confirmAndEnable(ids)}>
              Confirm and switch on
            </button>
            <button type="button" className={btn} disabled={reviewing} onClick={() => run("Switched on", { action: "enable", ids })}>
              Switch on
            </button>
            <button type="button" className={btn} disabled={reviewing} onClick={() => run("Switched off", { action: "disable", ids })}>
              Switch off
            </button>
            <button type="button" className={btn} disabled={reviewing} onClick={() => run("Ignored", { action: "ignore", ids })}>
              Ignore
            </button>
            <button type="button" className={btn} disabled={reviewing} onClick={() => run("Cleared", { action: "reset", ids })}>
              Clear match
            </button>
          </div>
        )}

        {isLoading ? (
          <Empty>Loading CashKaro cards…</Empty>
        ) : isError || !data ? (
          <Empty>Couldn&apos;t load CashKaro cards.</Empty>
        ) : data.cards.length === 0 ? (
          <Empty>No CashKaro cards yet. Press Sync now to pull their catalogue.</Empty>
        ) : rows.length === 0 ? (
          <Empty>Nothing in this view.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-white/50">
                  <th className="py-1.5 pr-3">
                    <input
                      id="cashkaro-select-all"
                      type="checkbox"
                      aria-label="Select all shown"
                      checked={allShown}
                      onChange={() =>
                        setSelected(allShown ? new Set() : new Set(rows.map((r) => r._id)))
                      }
                    />
                  </th>
                  <th className="py-1.5 pr-4 font-medium">CashKaro card</th>
                  <th className="py-1.5 pr-4 font-medium">Our card</th>
                  <th className="py-1.5 pr-4 font-medium">CashKaro status</th>
                  <th className="py-1.5 font-medium">Routing</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r._id} className="border-t border-white/5 align-top text-white/85">
                    <td className="py-2 pr-3">
                      <input
                        id={`cashkaro-select-${r._id}`}
                        type="checkbox"
                        aria-label={`Select ${r.name}`}
                        checked={selected.has(r._id)}
                        onChange={() =>
                          setSelected((s) => {
                            const n = new Set(s);
                            if (n.has(r._id)) n.delete(r._id);
                            else n.add(r._id);
                            return n;
                          })
                        }
                      />
                    </td>
                    <td className="py-2 pr-4">
                      <span className="block text-white">{r.name}</span>
                      <span className="block text-xs text-white/50">
                        {r.bankName ?? "Unknown bank"} · campaign {r.campaignId ?? "none"}
                        {r.commission ? ` · ₹${r.commission}` : ""}
                      </span>
                    </td>
                    <td className="py-2 pr-4">
                      <OurCardCell
                        row={r}
                        busy={reviewing}
                        onSet={(slug) => run("Match saved", { action: "set", id: r._id, cardSlug: slug })}
                      />
                    </td>
                    <td className="py-2 pr-4 text-xs">
                      <span className={r.partnerActive ? "text-white/80" : "text-white/45"}>
                        {r.partnerActive ? "Active" : "Inactive"}
                      </span>
                      <span className="text-white/30"> · </span>
                      <span className={r.commissionable ? "text-white/80" : "text-white/45"}>
                        {r.commissionable ? "Pays" : "Doesn't pay"}
                      </span>
                    </td>
                    <td className="py-2 text-xs">
                      <div className="flex flex-col items-start gap-1">
                        <span className={r.enabled ? "font-medium text-emerald-400" : "text-white/55"}>
                          {r.enabled ? "On" : "Off"}
                        </span>
                        {!r.enabled && r.disabledReason && (
                          <span className="max-w-56 text-white/45">{r.disabledReason}</span>
                        )}
                        {r.match === "auto" && (
                          <button type="button" className={btn} disabled={reviewing} onClick={() => run("Confirmed", confirmAction([r._id]))}>
                            Confirm match
                          </button>
                        )}
                        {r.match === "confirmed" && !r.enabled && earns(r) && (
                          <button type="button" className={btn} disabled={reviewing} onClick={() => run("Switched on", { action: "enable", ids: [r._id] })}>
                            Switch on
                          </button>
                        )}
                        {r.enabled && (
                          <button type="button" className={btn} disabled={reviewing} onClick={() => run("Switched off", { action: "disable", ids: [r._id] })}>
                            Switch off
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <datalist id="cashkaro-our-cards">
          {data?.ourCards.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
              {c.bank ? ` — ${c.bank}` : ""}
            </option>
          ))}
        </datalist>
      </Section>
    </div>
  );
}
