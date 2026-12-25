"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import toast from "react-hot-toast";
import { Check, Copy, Loader2 } from "lucide-react";
import { useGetShareCardsQuery, useLazyGetShareLinkQuery } from "@/store/admin";
import type { ShareCard } from "@/types/shareLink";
import { Empty, Section } from "../Affiliate/ReportSections";
import { cn } from "@/lib/utils/index";

/**
 * Pick a card, optionally a customer's phone, and get a link to send them.
 * The link goes through /api/out, so each click is routed (GroMo → CashKaro →
 * Cuelinks) and logged like an Apply click on the site.
 */

const field = "rounded border border-brown-border bg-brown-sidebar px-3 py-2 text-sm text-white focus:outline-none";
const label = "flex flex-col gap-1 text-xs text-white/60";

const ROUTE_LABEL: Record<string, string> = {
  gromo: "GroMo",
  cashkaro: "CashKaro",
  cuelinks: "Cuelinks",
  cuelinks_static: "Cuelinks",
  bank_site: "Bank website",
  partner: "Partner link",
  direct: "Direct (not affiliated)",
  internal: "No link — opens our Apply page",
};

// Links are always sent as prod URLs, whichever environment made them.
const SITE_URL = "https://www.gofisense.com";

const errorMessage = (err: unknown) =>
  (err as { data?: { message?: string } })?.data?.message ?? "Couldn't make the link";

export default function ShareLinkAdmin() {
  const searchParams = useSearchParams();
  const [query, setQuery] = useState("");
  const [card, setCard] = useState<ShareCard | null>(null);
  const [phone, setPhone] = useState(() => searchParams.get("phone") ?? "");
  const [copied, setCopied] = useState(false);

  const cards = useGetShareCardsQuery();
  const [makeLink, link] = useLazyGetShareLinkQuery();

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || !cards.data) return [];
    const words = q.split(/\s+/);
    return cards.data
      .filter((c) => {
        const hay = `${c.name} ${c.bankName} ${c.slug}`.toLowerCase();
        return words.every((w) => hay.includes(w));
      })
      .slice(0, 10);
  }, [query, cards.data]);

  const create = async () => {
    if (!card) return;
    setCopied(false);
    try {
      await makeLink({ slug: card.slug, phone: phone.trim() || undefined }).unwrap();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  // Only show the result that matches the current picks.
  const args = link.originalArgs;
  const result =
    link.data && !link.isError && args?.slug === card?.slug && (args?.phone ?? "") === phone.trim()
      ? link.data
      : null;
  const fullUrl = result ? `${SITE_URL}${result.path}` : "";

  const copy = async () => {
    await navigator.clipboard.writeText(fullUrl);
    setCopied(true);
    toast.success("Link copied");
  };

  return (
    <div className="flex flex-col gap-4">
      <Section
        title="Share card link"
        hint="Pick a card to get a link you can send a customer. Add their phone so their clicks (and any approval) are credited to them, even if they open it signed out."
      >
        <div className="flex flex-wrap items-start gap-3">
          <div className={cn(label, "relative w-96 max-w-full")}>
            Card *
            {card ? (
              <div className={cn(field, "flex items-center justify-between gap-2")}>
                <span>
                  {card.name} <span className="text-white/45">· {card.bankName}</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCard(null);
                    setQuery("");
                  }}
                  className="text-xs text-white/50 underline hover:text-white/80 cursor-pointer"
                >
                  Change
                </button>
              </div>
            ) : (
              <>
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={cards.isLoading ? "Loading cards…" : "Search by card or bank, e.g. hdfc swiggy"}
                  className={field}
                  disabled={cards.isLoading}
                  autoFocus
                />
                {matches.length > 0 && (
                  <ul className="absolute top-full z-10 mt-1 w-full overflow-hidden rounded border border-brown-border bg-brown-sidebar shadow-lg">
                    {matches.map((c) => (
                      <li key={c.slug}>
                        <button
                          type="button"
                          onClick={() => setCard(c)}
                          className="w-full px-3 py-2 text-left text-sm text-white hover:bg-white/[0.06] cursor-pointer"
                        >
                          {c.name} <span className="text-white/45">· {c.bankName}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {query.trim() && cards.data && !matches.length && (
                  <span className="text-white/45">No live card matches.</span>
                )}
              </>
            )}
          </div>
          <label className={label}>
            Customer phone (optional)
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="10-digit number"
              inputMode="tel"
              className={cn(field, "w-48")}
            />
          </label>
          <button
            type="button"
            onClick={create}
            disabled={!card || link.isFetching}
            className="mt-5 inline-flex items-center gap-2 rounded bg-orange-500 px-4 py-2 text-sm font-medium text-white disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            {link.isFetching && <Loader2 className="size-4 animate-spin" />}
            Get link
          </button>
        </div>
        {cards.isError && <Empty>Couldn&apos;t load cards.</Empty>}
      </Section>

      {result && (
        <Section title={result.card.name} hint={result.card.bankName}>
          <div className="flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 break-all rounded bg-white/[0.04] px-3 py-2 text-xs text-white/85">
              {fullUrl}
            </code>
            <button
              type="button"
              onClick={copy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-2 text-xs text-white/80 hover:border-white/40 cursor-pointer"
            >
              {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-white/50">Goes through</dt>
            <dd className={result.route.affiliated ? "text-white/85" : "text-amber-300/90"}>
              {ROUTE_LABEL[result.route.step] ?? result.route.step}
              {result.route.host && <span className="text-white/45"> · {result.route.host}</span>}
              {!result.route.affiliated && " — we won't earn on this card"}
            </dd>
            <dt className="text-white/50">Credited to</dt>
            <dd className="text-white/85">
              {result.customer
                ? `${result.customer.name ?? "No name"} · ${result.customer.phone}`
                : "Whoever opens it (signed-in user, else anonymous)"}
            </dd>
          </dl>
          <p className="text-xs text-white/45">
            The route is checked when the customer clicks, so it follows any partner switch made later.
          </p>
        </Section>
      )}
    </div>
  );
}
