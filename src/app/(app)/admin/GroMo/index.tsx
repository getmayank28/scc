"use client";

import { Fragment, useMemo, useState } from "react";
import dayjs from "dayjs";
import toast from "react-hot-toast";
import { useGetGroMoCardsQuery, useGroMoActionMutation } from "@/store/admin";
import type { GroMoAction, GroMoRow } from "@/types/gromo";
import { prepareTemplate, SUB_CODE_LENGTH, SUB_PLACEHOLDER } from "@/lib/gromo/link";
import { Empty, Section } from "../Affiliate/ReportSections";

/**
 * GroMo links, entered by hand (GroMo has no catalogue API). A card switched
 * on here sends its Apply clicks to GroMo first, then CashKaro, then Cuelinks.
 * Each click's 8-character code is added once, after the last GroMo code
 * (C6E..) in the link, so a GroMo report can be traced back to the click.
 */

const btn =
  "inline-flex items-center gap-1 rounded-md border border-white/15 px-2 py-0.5 text-xs text-white/85 hover:border-white/40 disabled:opacity-40 cursor-pointer disabled:cursor-default";
const input =
  "rounded-md border border-white/15 bg-transparent px-2 py-1 text-xs text-white placeholder:text-white/35";

const errorMessage = (e: unknown, fallback: string) =>
  (e as { data?: { message?: string } })?.data?.message ?? fallback;

/** The template with each `{sub}` highlighted, so the admin sees where codes go. */
function TemplateView({ template }: { template: string }) {
  const parts = template.split(SUB_PLACEHOLDER);
  return (
    <code className="break-all text-[11px] text-white/70">
      {parts.map((p, i) => (
        <Fragment key={i}>
          {p}
          {i < parts.length - 1 && (
            <span className="rounded bg-emerald-400/20 px-0.5 text-emerald-300">{SUB_PLACEHOLDER}</span>
          )}
        </Fragment>
      ))}
    </code>
  );
}

/** `card` is what the admin typed: our card's name (from the list) or its slug. */
type Draft = { id?: string; name: string; card: string; link: string };
const EMPTY: Draft = { name: "", card: "", link: "" };

/** The slug for what was typed in the card box, or null when it isn't one of our cards. */
function slugFor(typed: string, ourCards: { slug: string; name: string }[]): string | null {
  const t = typed.trim();
  if (!t) return null;
  const hit =
    ourCards.find((c) => c.slug === t) ??
    ourCards.find((c) => c.name.toLowerCase() === t.toLowerCase());
  return hit?.slug ?? null;
}

function EntryForm({
  draft,
  setDraft,
  ourCards,
  busy,
  onSave,
  onCancel,
}: {
  draft: Draft;
  setDraft: (d: Draft) => void;
  ourCards: { slug: string; name: string }[];
  busy: boolean;
  onSave: (cardSlug: string) => void;
  onCancel: () => void;
}) {
  const preview = draft.link.trim() ? prepareTemplate(draft.link) : null;
  const slug = slugFor(draft.card, ourCards);
  const sameName = slug ? ourCards.filter((c) => c.name === ourCards.find((o) => o.slug === slug)?.name) : [];
  return (
    <form
      className="flex flex-col gap-2 rounded-lg bg-white/[0.05] p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (slug) onSave(slug);
      }}
    >
      <p className="text-xs font-medium text-white/80">{draft.id ? "Edit GroMo link" : "Add a GroMo link"}</p>
      <div className="flex flex-wrap gap-2">
        <div className="flex flex-col gap-0.5">
          <input
            id="gromo-card"
            list="gromo-our-cards"
            value={draft.card}
            onChange={(e) => setDraft({ ...draft, card: e.target.value })}
            placeholder="Search our card"
            aria-label="Our card"
            className={`${input} w-80`}
          />
          <span className={`text-[11px] ${slug ? "text-white/55" : "text-white/35"}`}>
            {slug
              ? sameName.length > 1
                ? `Several cards have this name; type the slug instead`
                : slug
              : draft.card.trim()
                ? "Not an active card of ours"
                : "Type to search, then pick"}
          </span>
        </div>
        <input
          id="gromo-name"
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          placeholder="Label (optional), e.g. Uni GoldX_03"
          aria-label="Label for the link (optional)"
          className={`${input} h-fit w-64`}
        />
      </div>
      <textarea
        id="gromo-link"
        value={draft.link}
        onChange={(e) => setDraft({ ...draft, link: e.target.value })}
        placeholder="Paste the link exactly as GroMo sent it"
        aria-label="GroMo's link"
        rows={3}
        className={`${input} w-full font-mono`}
      />
      {preview &&
        (preview.ok ? (
          <div className="flex flex-col gap-1 text-[11px] text-white/55">
            <span>
              Each click&apos;s {SUB_CODE_LENGTH}-character code goes in {preview.slots} place
              {preview.slots === 1 ? "" : "s"}:
            </span>
            <TemplateView template={preview.template} />
          </div>
        ) : (
          <p className="text-[11px] text-destructive">{preview.error}</p>
        ))}
      <div className="flex gap-2">
        <button
          type="submit"
          className={btn}
          disabled={busy || !slug || sameName.length > 1 || !preview?.ok}
        >
          {draft.id ? "Save changes" : "Add (switched off)"}
        </button>
        <button type="button" className={btn} onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export default function GroMoAdmin() {
  const { data, isLoading, isError } = useGetGroMoCardsQuery();
  const [act, { isLoading: busy }] = useGroMoActionMutation();
  const [draft, setDraft] = useState<Draft | null>(null);

  const ourCards = useMemo(() => data?.ourCards ?? [], [data]);

  async function run(action: GroMoAction, done: string): Promise<boolean> {
    try {
      await act(action).unwrap();
      toast.success(done);
      return true;
    } catch (e) {
      toast.error(errorMessage(e, "That didn't work"), { duration: 6000 });
      return false;
    }
  }

  const edit = (r: GroMoRow) =>
    setDraft({ id: r._id, name: r.name === r.cardName ? "" : r.name, card: r.cardSlug, link: r.link });

  return (
    <div className="flex flex-col gap-4 text-white">
      <Section
        title="GroMo links"
        hint="Apply clicks for a card that's on here go to GroMo first; if it's off or broken, CashKaro, then Cuelinks. When GroMo sends new links, edit the entry and paste the new one."
        action={
          !draft && (
            <button type="button" className={btn} onClick={() => setDraft(EMPTY)}>
              Add link
            </button>
          )
        }
      >
        <datalist id="gromo-our-cards">
          {ourCards.map((c) => (
            <option key={c.slug} value={c.name}>
              {c.slug}
            </option>
          ))}
        </datalist>

        {draft && (
          <EntryForm
            draft={draft}
            setDraft={setDraft}
            ourCards={ourCards}
            busy={busy}
            onCancel={() => setDraft(null)}
            onSave={async (cardSlug) => {
              const ok = await run(
                {
                  action: "save",
                  ...(draft.id ? { id: draft.id } : {}),
                  ...(draft.name.trim() ? { name: draft.name.trim() } : {}),
                  cardSlug,
                  link: draft.link,
                },
                draft.id ? "Saved" : "Added. Switch it on to route clicks through GroMo.",
              );
              if (ok) setDraft(null);
            }}
          />
        )}

        {isLoading ? (
          <Empty>Loading GroMo links…</Empty>
        ) : isError || !data ? (
          <Empty>Couldn&apos;t load GroMo links.</Empty>
        ) : data.cards.length === 0 ? (
          <Empty>No GroMo links yet. Add one to start.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-white/50">
                  <th className="py-1.5 pr-4 font-medium">GroMo link</th>
                  <th className="py-1.5 pr-4 font-medium">Our card</th>
                  <th className="py-1.5 pr-4 font-medium">Link (code goes in {SUB_PLACEHOLDER})</th>
                  <th className="py-1.5 font-medium">Routing</th>
                </tr>
              </thead>
              <tbody>
                {data.cards.map((r) => (
                  <tr key={r._id} className="border-t border-white/5 align-top text-white/85">
                    <td className="py-2 pr-4">
                      <div>{r.name}</div>
                      <div className="text-[11px] text-white/40">
                        {r.reviewedBy ? `${r.reviewedBy} · ` : ""}
                        {dayjs(r.updatedAt).format("D MMM, HH:mm")}
                      </div>
                    </td>
                    <td className="py-2 pr-4">
                      {r.cardName ?? (
                        <span className="text-destructive" title={r.cardSlug}>
                          {r.cardSlug} (gone or switched off)
                        </span>
                      )}
                    </td>
                    <td className="max-w-[420px] py-2 pr-4">
                      <TemplateView template={r.linkTemplate} />
                    </td>
                    <td className="py-2">
                      <div className="flex flex-col items-start gap-1.5">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[11px] ${
                            r.enabled ? "bg-emerald-400/20 text-emerald-300" : "bg-white/10 text-white/60"
                          }`}
                        >
                          {r.enabled ? "On: GroMo first" : "Off"}
                        </span>
                        {!r.enabled && r.disabledReason && (
                          <span className="max-w-[200px] text-[11px] text-white/45">{r.disabledReason}</span>
                        )}
                        <div className="flex flex-wrap gap-1">
                          <button
                            type="button"
                            className={btn}
                            disabled={busy}
                            onClick={() =>
                              run(
                                { action: r.enabled ? "disable" : "enable", id: r._id },
                                r.enabled ? "Switched off" : "Switched on",
                              )
                            }
                          >
                            {r.enabled ? "Switch off" : "Switch on"}
                          </button>
                          <button type="button" className={btn} disabled={busy} onClick={() => edit(r)}>
                            Edit
                          </button>
                          <button
                            type="button"
                            className={btn}
                            disabled={busy}
                            onClick={() => {
                              if (window.confirm(`Delete the GroMo link "${r.name}"?`)) {
                                run({ action: "delete", id: r._id }, "Deleted");
                              }
                            }}
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </div>
  );
}
