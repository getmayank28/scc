"use client";

import { Fragment, useState } from "react";
import { RefreshCw } from "lucide-react";
import toast from "react-hot-toast";
import { useGetWaTemplatesQuery, useSyncWaTemplatesMutation, useUpdateWaTemplateMutation } from "@/store/admin";
import { type InboxTemplate, TEMPLATE_VARIABLES } from "@/types/whatsappInbox";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/index";
import { clockTime, errorMessage } from "./inbox/format";

export const isSendable = (t: InboxTemplate) =>
  t.status === "APPROVED" &&
  t.inGupshup &&
  !t.unsupportedReason &&
  (t.category === "marketing" || t.category === "utility");

/** Body text with each {{n}} highlighted. */
export function TemplateBody({ body, values }: { body: string; values?: (string | null)[] }) {
  const parts = body.split(/(\{\{\d+\}\})/g);
  return (
    <p className="whitespace-pre-wrap break-words text-sm">
      {parts.map((part, i) => {
        const m = part.match(/^\{\{(\d+)\}\}$/);
        if (!m) return <Fragment key={i}>{part}</Fragment>;
        const v = values?.[Number(m[1]) - 1];
        return v ? (
          <span key={i} className="rounded bg-green-500/15 px-0.5 text-green-200">
            {v}
          </span>
        ) : (
          <span key={i} className="rounded bg-amber-500/20 px-0.5 font-mono text-amber-200">
            {part}
          </span>
        );
      })}
    </p>
  );
}

const CATEGORY_STYLE: Record<string, string> = {
  marketing: "bg-purple-500/15 text-purple-200",
  utility: "bg-sky-500/15 text-sky-200",
  authentication: "bg-white/10 text-white/60",
};

function TemplateRow({ t }: { t: InboxTemplate }) {
  const [draft, setDraft] = useState<string[] | null>(null);
  const [save, saveState] = useUpdateWaTemplateMutation();
  const variables = draft ?? t.variables;
  const dirty = draft !== null && draft.join("|") !== t.variables.join("|");
  const sendable = isSendable(t);

  const why = !t.inGupshup
    ? "Deleted in Gupshup"
    : t.status !== "APPROVED"
      ? `Not approved (${t.status.toLowerCase()})`
      : t.unsupportedReason
        ? `Can't be sent yet: ${t.unsupportedReason}`
        : !sendable
          ? t.category === "authentication"
            ? "OTP templates aren't sent by hand"
            : `Unknown category (${t.category || "none"})`
          : null;

  return (
    <div className={cn("flex flex-col gap-3 rounded-lg border border-brown-border bg-brown-sidebar p-4", !sendable && "opacity-60")}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-sm">{t.elementName}</span>
        <span className={cn("rounded px-1.5 py-0.5 text-[11px]", CATEGORY_STYLE[t.category] ?? "bg-white/10")}>
          {t.category || "unknown"}
        </span>
        {t.languageCode && <span className="text-[11px] text-white/40">{t.languageCode}</span>}
        {why && <span className="text-[11px] text-amber-300">{why}</span>}
        <span className="ml-auto font-mono text-[10px] text-white/30">{t.templateId}</span>
      </div>

      <TemplateBody body={t.body} />

      {sendable && t.paramCount > 0 && (
        <div className="flex flex-col gap-2 border-t border-brown-border/60 pt-3">
          <p className="text-xs text-white/50">Fill each variable from:</p>
          <div className="flex flex-wrap gap-3">
            {Array.from({ length: t.paramCount }, (_, i) => (
              <label key={i} className="flex items-center gap-2 text-xs">
                <span className="font-mono text-amber-200">{`{{${i + 1}}}`}</span>
                <select
                  value={variables[i] ?? ""}
                  onChange={(e) => {
                    const next = Array.from({ length: t.paramCount }, (_, j) => variables[j] ?? "");
                    next[i] = e.target.value;
                    setDraft(next);
                  }}
                  className="rounded border border-brown-border bg-brown-background px-2 py-1 text-xs text-white focus:outline-none"
                >
                  <option value="">Type it in when sending</option>
                  {TEMPLATE_VARIABLES.map((v) => (
                    <option key={v.key} value={v.key}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <Button
              size="sm"
              disabled={!dirty || saveState.isLoading}
              onClick={async () => {
                try {
                  await save({ templateId: t.templateId, variables }).unwrap();
                  setDraft(null);
                  toast.success(`Saved ${t.elementName}`);
                } catch (err) {
                  toast.error(errorMessage(err, "Couldn't save"));
                }
              }}
            >
              {saveState.isLoading ? "Saving…" : "Save"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

const Templates = () => {
  const { data, isLoading, isError } = useGetWaTemplatesQuery();
  const [sync, syncState] = useSyncWaTemplatesMutation();
  const templates = data?.templates ?? [];

  return (
    <div className="flex flex-col gap-4 text-white">
      <div className="flex flex-wrap items-center gap-3">
        <Button
          size="sm"
          disabled={syncState.isLoading || data?.syncConfigured === false}
          onClick={async () => {
            try {
              const r = await sync().unwrap();
              toast.success(`Synced ${r.total} templates (${r.added} new, ${r.removed} removed)`);
            } catch (err) {
              toast.error(errorMessage(err, "Sync failed"));
            }
          }}
        >
          <RefreshCw size={14} className={cn(syncState.isLoading && "animate-spin")} />
          {syncState.isLoading ? "Syncing…" : "Sync from Gupshup"}
        </Button>
        {data?.lastSyncedAt && (
          <span className="text-xs text-white/50">Last synced {clockTime(data.lastSyncedAt)}</span>
        )}
        {data?.syncConfigured === false && (
          <span className="text-xs text-amber-300">
            Set GUPSHUP_APP_ID (Gupshup dashboard → your app) to enable syncing.
          </span>
        )}
      </div>

      <p className="max-w-3xl text-xs text-white/50">
        Templates are created and approved in Gupshup. Map each {"{{n}}"} to a user field once and it fills
        in automatically when you send; anything left as &quot;Type it in&quot; is asked for at send time.
      </p>

      {isLoading && <p className="text-sm text-white/50">Loading…</p>}
      {isError && <p className="text-sm text-red-400">Couldn&apos;t load templates.</p>}
      {!isLoading && !isError && templates.length === 0 && (
        <p className="text-sm text-white/50">No templates yet. Sync from Gupshup to load them.</p>
      )}
      <div className="grid gap-3 lg:grid-cols-2">
        {templates.map((t) => (
          <TemplateRow key={`${t.templateId}-${t.variables.join("|")}`} t={t} />
        ))}
      </div>
    </div>
  );
};

export default Templates;
