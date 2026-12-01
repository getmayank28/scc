"use client";

import { useState } from "react";
import { useGetWaConversationQuery, useUpdateWaConversationMutation } from "@/store/admin";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/index";
import { errorMessage, formatPhone, humanize, inr, salaryLabel } from "./format";

const CLAIM_COLOR: Record<string, string> = {
  applied: "text-yellow-300",
  approved: "text-green-300",
  issued: "text-green-400",
  rejected: "text-red-300",
  duplicate_bank: "text-white/50",
};

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3 text-xs">
      <span className="text-white/50">{label}</span>
      <span className="truncate text-right">{value}</span>
    </div>
  );
}

function Consent({ label, on }: { label: string; on: boolean }) {
  return (
    <span
      className={cn(
        "rounded px-1.5 py-0.5 text-[11px]",
        on ? "bg-green-500/15 text-green-300" : "bg-red-500/15 text-red-300",
      )}
    >
      {label} {on ? "✓" : "✗"}
    </span>
  );
}

const UserPanel = ({ phone }: { phone: string }) => {
  // Shares the Thread's cache entry and polling for this phone.
  const { data, isLoading } = useGetWaConversationQuery(phone);
  const [update, updateState] = useUpdateWaConversationMutation();
  // null = show the server's notes; a string = the admin is editing. (Remounted per phone by the parent.)
  const [notes, setNotes] = useState<string | null>(null);
  const shownNotes = notes ?? data?.notes ?? "";
  const dirty = notes !== null && notes !== (data?.notes ?? "");

  if (isLoading || !data) {
    return <aside className="border-l border-brown-border bg-brown-sidebar p-4 text-sm text-white/50">Loading…</aside>;
  }

  const { user, cards, claims } = data;

  return (
    <aside className="flex min-h-0 flex-col gap-5 overflow-y-auto border-l border-brown-border bg-brown-sidebar p-4">
      <section className="flex flex-col gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-white/40">User</h3>
        {user ? (
          <>
            <p className="font-medium">{user.name ?? "No name"}</p>
            <Row label="Phone" value={formatPhone(phone)} />
            {user.email && <Row label="Email" value={user.email} />}
            <Row label="Employment" value={humanize(user.employmentType)} />
            <Row label="Income" value={salaryLabel(user.salaryRange)} />
            <Row
              label="Joined"
              value={user.createdAt ? new Date(user.createdAt).toLocaleDateString("en-IN") : "—"}
            />
            {user.signupSource && (
              <Row
                label="Came from"
                value={[user.signupSource, user.signupCampaign].filter(Boolean).join(" / ")}
              />
            )}
            <div className="flex flex-wrap gap-1 pt-1">
              <Consent label="Updates" on={user.informationConsent} />
              <Consent label="Promotional" on={user.promotionalConsent} />
            </div>
          </>
        ) : (
          <p className="text-sm text-white/50">
            No FiSense account on {formatPhone(phone)}. You can reply inside the 24-hour window, but templates
            can&apos;t be sent (no consent on record).
          </p>
        )}
      </section>

      {user && (
        <section className="flex flex-col gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-white/40">
            Cards in wallet ({cards.length})
          </h3>
          {cards.length === 0 ? (
            <p className="text-xs text-white/50">No cards added.</p>
          ) : (
            <ul className="flex flex-col gap-1 text-sm">
              {cards.map((c) => (
                <li key={c.slug} className="truncate">
                  {c.name}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {claims.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-white/40">Festive claims</h3>
          <ul className="flex flex-col gap-1.5 text-xs">
            {claims.map((c, i) => (
              <li key={i} className="flex justify-between gap-2">
                <span className="truncate">{c.cardName}</span>
                <span className={cn("shrink-0", CLAIM_COLOR[c.status] ?? "text-white/60")}>
                  {humanize(c.status)} · {inr(c.amount)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.exists && (
        <section className="flex flex-col gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-white/40">Notes</h3>
          <textarea
            value={shownNotes}
            maxLength={2000}
            rows={5}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="What does this user need? Visible to admins only."
            className="resize-y rounded border border-brown-border bg-brown-background px-2 py-1.5 text-sm placeholder:text-white/30 focus:outline-none"
          />
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              disabled={!dirty || updateState.isLoading}
              onClick={async () => {
                try {
                  await update({ phone, notes: shownNotes }).unwrap();
                  setNotes(null);
                } catch {
                  /* shown below */
                }
              }}
            >
              {updateState.isLoading ? "Saving…" : "Save notes"}
            </Button>
            {updateState.isError && (
              <span className="text-xs text-red-400">{errorMessage(updateState.error, "Couldn't save")}</span>
            )}
          </div>
        </section>
      )}
    </aside>
  );
};

export default UserPanel;
