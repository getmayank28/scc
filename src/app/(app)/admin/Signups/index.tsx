"use client";

import { useState } from "react";
import dayjs from "dayjs";
import { useGetSignupCampaignsQuery, useGetSignupReportQuery } from "@/store/admin";
import {
  MAX_SIGNUP_RANGE_DAYS,
  type ClickPartner,
  type SignupPartnerFilter,
  type SignupRow,
} from "@/types/signups";
import { CsvButton, Empty, Section, type Col } from "../Affiliate/ReportSections";
import { cn } from "@/lib/utils/index";

/**
 * New signups by ad campaign (utm_campaign at sign-up), split by whether they
 * clicked out through /api/out. Campaign is required; signup dates are IST
 * days (at most 7; picking a campaign jumps to its last 7 active days);
 * partner narrows which clicks count.
 */

const PARTNER_LABEL: Record<ClickPartner | "all", string> = {
  all: "All partners",
  cuelinks: "Cuelinks",
  cashkaro: "CashKaro",
  gromo: "GroMo",
  other: "Not affiliated",
};
const PARTNER_OPTIONS: SignupPartnerFilter[] = ["all", "cuelinks", "cashkaro", "gromo"];

const field = "rounded border border-brown-border bg-brown-sidebar px-3 py-2 text-sm text-white focus:outline-none";
const label = "flex flex-col gap-1 text-xs text-white/60";

const todayIst = () => new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10);
const shift = (day: string, days: number) => dayjs(day).add(days, "day").format("YYYY-MM-DD");
const when = (d: string | null) => (d ? dayjs(d).format("D MMM, HH:mm") : "—");
const pct = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : "—");

/** IST calendar day (YYYY-MM-DD) of an ISO timestamp. */
const istDay = (iso: string) => new Date(Date.parse(iso) + 330 * 60 * 1000).toISOString().slice(0, 10);
const fmtDay = (day: string) => dayjs(day).format("D MMM YYYY");

const list = (xs: string[]) => xs.join(" | ");

const cols: Col<SignupRow>[] = [
  { label: "Phone", value: (r) => r.phone },
  { label: "Name", value: (r) => r.name },
  { label: "Email", value: (r) => r.email },
  { label: "Employment", value: (r) => r.employmentType },
  { label: "Salary", value: (r) => r.salaryRange },
  { label: "Promotional consent", value: (r) => (r.promotionalConsent ? "Yes" : "No") },
  { label: "Signed up", value: (r) => r.signedUpAt },
  { label: "Clicks", value: (r) => r.clicks },
  { label: "Partners", value: (r) => list(r.partners.map((p) => PARTNER_LABEL[p])) },
  { label: "First click", value: (r) => r.firstClickAt },
  { label: "Last click", value: (r) => r.lastClickAt },
  { label: "Cards clicked", value: (r) => list(r.cards) },
  { label: "Cards held", value: (r) => list(r.cardsHeld) },
  { label: "utm_source", value: (r) => r.utmSource },
  { label: "utm_content (ad)", value: (r) => r.utmContent },
  { label: "Landing page", value: (r) => r.landingPath },
];

export default function SignupsAdmin() {
  const today = todayIst();
  const [campaign, setCampaign] = useState("");
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [partner, setPartner] = useState<SignupPartnerFilter>("all");
  const [clicked, setClicked] = useState(true);

  const campaigns = useGetSignupCampaignsQuery();
  const selected = campaigns.data?.find((c) => c.campaign === campaign);
  const firstDay = selected ? istDay(selected.firstSignupAt) : undefined;
  const lastDay = selected ? istDay(selected.lastSignupAt) : undefined;

  // A campaign may have ended long ago: open on its last 7 active days, not today.
  const pickCampaign = (value: string) => {
    setCampaign(value);
    const c = campaigns.data?.find((x) => x.campaign === value);
    if (!c) return;
    const end = istDay(c.lastSignupAt);
    const start = shift(end, -(MAX_SIGNUP_RANGE_DAYS - 1));
    const first = istDay(c.firstSignupAt);
    setTo(end);
    setFrom(start < first ? first : start);
  };

  // At most MAX days: moving one end past the limit drags the other along.
  const span = MAX_SIGNUP_RANGE_DAYS - 1;
  const onFrom = (v: string) => {
    if (!v) return;
    setFrom(v);
    if (v > to) setTo(v);
    else if (shift(v, span) < to) setTo(shift(v, span));
  };
  const onTo = (v: string) => {
    if (!v) return;
    setTo(v);
    if (v < from) setFrom(v);
    else if (shift(v, -span) > from) setFrom(shift(v, -span));
  };
  const report = useGetSignupReportQuery(
    { campaign, from, to, partner, clicked },
    { skip: !campaign, refetchOnMountOrArgChange: 60 },
  );

  // currentData: never show the previous filters' numbers under the new ones.
  const data = report.currentData;
  const partnerName = partner === "all" ? "any partner" : PARTNER_LABEL[partner];

  return (
    <div className="flex flex-col gap-4">
      <Section
        title="Signups by campaign"
        hint={`Users whose signup carried this utm_campaign, by IST signup date. A click counts whenever it happened after signup; clicks made before signing in can't be tied to the user.`}
      >
        <div className="flex flex-wrap items-end gap-3">
          <label className={label}>
            Campaign *
            <select
              value={campaign}
              onChange={(e) => pickCampaign(e.target.value)}
              className={cn(field, "min-w-64")}
              disabled={campaigns.isLoading}
            >
              <option value="">{campaigns.isLoading ? "Loading…" : "Choose a campaign"}</option>
              {campaigns.data?.map((c) => (
                <option key={c.campaign} value={c.campaign}>
                  {c.campaign} ({c.signups.toLocaleString("en-IN")}) · {dayjs(istDay(c.firstSignupAt)).format("D MMM")} –{" "}
                  {dayjs(istDay(c.lastSignupAt)).format("D MMM")}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Signed up from
            <input
              type="date"
              value={from}
              min={firstDay}
              max={today}
              onChange={(e) => onFrom(e.target.value)}
              className={field}
            />
          </label>
          <label className={label}>
            to
            <input
              type="date"
              value={to}
              min={firstDay}
              max={today}
              onChange={(e) => onTo(e.target.value)}
              className={field}
            />
          </label>
          <label className={label}>
            Partner
            <select
              value={partner}
              onChange={(e) => setPartner(e.target.value as SignupPartnerFilter)}
              className={field}
            >
              {PARTNER_OPTIONS.map((p) => (
                <option key={p} value={p}>
                  {PARTNER_LABEL[p]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex cursor-pointer items-center gap-2 pb-2 text-sm text-white/80">
            <input
              type="checkbox"
              checked={clicked}
              onChange={(e) => setClicked(e.target.checked)}
              className="size-4 accent-orange-500"
            />
            Had an outbound click
          </label>
        </div>
        {selected && firstDay && lastDay && (
          <p className="text-xs text-white/60">
            <span className="text-white/85">{selected.campaign}</span> · first signup{" "}
            <span className="text-white/85">{fmtDay(firstDay)}</span> · latest signup{" "}
            <span className="text-white/85">{fmtDay(lastDay)}</span> · {selected.signups.toLocaleString("en-IN")} signups
            in total. Pick up to {MAX_SIGNUP_RANGE_DAYS} days at a time.
          </p>
        )}
        {campaigns.isError && <Empty>Couldn&apos;t load campaigns.</Empty>}
      </Section>

      {!campaign ? (
        <Empty>Choose a campaign to see its signups.</Empty>
      ) : report.isFetching && !data ? (
        <div className="h-40 animate-pulse rounded-2xl bg-white/[0.04]" />
      ) : report.isError || !data ? (
        <Empty>Couldn&apos;t load signups.</Empty>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Tile label="Signups" value={data.totals.signups} />
            <Tile
              label={`Clicked out (${partnerName})`}
              value={data.totals.withClick}
              sub={pct(data.totals.withClick, data.totals.signups)}
              active={clicked}
            />
            <Tile
              label={`No click (${partnerName})`}
              value={data.totals.withoutClick}
              sub={pct(data.totals.withoutClick, data.totals.signups)}
              active={!clicked}
            />
          </div>

          <p className="text-xs text-white/55">
            Signups with at least one click through:{" "}
            {(["cuelinks", "cashkaro", "gromo", "other"] as ClickPartner[]).map((p, i) => (
              <span key={p}>
                {i > 0 && " · "}
                {PARTNER_LABEL[p]} <span className="tabular-nums text-white/85">{data.byPartner[p]}</span>
              </span>
            ))}
          </p>

          <Section
            title={`${clicked ? "Clicked out" : "No click"} (${data.rows.length})`}
            hint={`${campaign} · ${dayjs(from).format("D MMM")}${from === to ? "" : ` – ${dayjs(to).format("D MMM")}`} · ${partnerName}. Newest signup first.${report.isFetching ? " Refreshing…" : ""}`}
            action={<CsvButton name={`signups-${campaign}-${from}-${to}-${partner}-${clicked ? "clicked" : "no-click"}`} cols={cols} rows={data.rows} />}
          >
            {!data.rows.length ? (
              <Empty>No users in this group.</Empty>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-white/50">
                      <th className="py-1.5 pr-4 font-medium">Contact</th>
                      <th className="py-1.5 pr-4 font-medium">Profile</th>
                      <th className="py-1.5 pr-4 font-medium">Signed up</th>
                      <th className="py-1.5 pr-4 text-right font-medium">Clicks</th>
                      <th className="py-1.5 pr-4 font-medium">Partners</th>
                      <th className="py-1.5 pr-4 font-medium">Last click</th>
                      <th className="py-1.5 pr-4 font-medium">Cards clicked</th>
                      <th className="py-1.5 pr-4 font-medium">Cards held</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((r) => (
                      <tr key={r.id} className="border-t border-white/5 align-top text-white/85">
                        <td className="py-2 pr-4">
                          <div className="tabular-nums">{r.phone ?? "—"}</div>
                          <div>{r.name ?? <span className="text-white/40">No name</span>}</div>
                          {r.email && <div className="text-xs text-white/55">{r.email}</div>}
                          <div className="mt-0.5 flex gap-2 text-xs">
                            {r.phone && (
                              <a
                                href={`/admin?tab=share-link&phone=${encodeURIComponent(r.phone)}`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-orange-300/80 underline hover:text-orange-300"
                              >
                                Card link
                              </a>
                            )}
                            {!r.promotionalConsent && <span className="text-amber-300/90">No promo consent</span>}
                          </div>
                        </td>
                        <td className="py-2 pr-4">
                          <div>{r.employmentType ?? "—"}</div>
                          <div className="text-xs text-white/55">{r.salaryRange ?? "Salary not given"}</div>
                        </td>
                        <td className="py-2 pr-4 whitespace-nowrap text-white/60">{when(r.signedUpAt)}</td>
                        <td className="py-2 pr-4 text-right tabular-nums">{r.clicks}</td>
                        <td className="py-2 pr-4">{r.partners.map((p) => PARTNER_LABEL[p]).join(", ") || "—"}</td>
                        <td className="py-2 pr-4 whitespace-nowrap text-white/60">{when(r.lastClickAt)}</td>
                        <td className="py-2 pr-4 text-xs text-white/70">{r.cards.join(", ") || "—"}</td>
                        <td className="py-2 pr-4 text-xs text-white/70">{r.cardsHeld.join(", ") || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>
        </>
      )}
    </div>
  );
}

function Tile({ label, value, sub, active }: { label: string; value: number; sub?: string; active?: boolean }) {
  return (
    <div
      className={cn(
        "rounded-2xl border bg-white/[0.03] p-4",
        active ? "border-orange-400/60" : "border-white/5",
      )}
    >
      <p className="text-xs text-white/55">{label}</p>
      <p className="mt-1 text-2xl font-medium tabular-nums text-white">
        {value.toLocaleString("en-IN")}
        {sub && <span className="ml-2 text-sm text-white/50">{sub}</span>}
      </p>
    </div>
  );
}
