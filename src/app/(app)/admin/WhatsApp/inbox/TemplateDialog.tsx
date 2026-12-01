"use client";

import { useMemo, useState } from "react";
import toast from "react-hot-toast";
import { useGetWaTemplatesQuery, usePreviewWaTemplateQuery, useSendWaTemplateMutation } from "@/store/admin";
import { TEMPLATE_VARIABLES, type InboxTemplate } from "@/types/whatsappInbox";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/index";
import { isSendable, TemplateBody } from "../Templates";
import { errorMessage, formatPhone } from "./format";

const LABEL = Object.fromEntries(TEMPLATE_VARIABLES.map((v) => [v.key, v.label])) as Record<string, string>;

/** Variable inputs for one template, seeded from the server's preview once it arrives. */
function TemplateForm({
  phone,
  template,
  onSent,
}: {
  phone: string;
  template: InboxTemplate;
  onSent: () => void;
}) {
  const { data: preview, isFetching, isError } = usePreviewWaTemplateQuery({ phone, templateId: template.templateId });
  // null = use the auto-filled value; a string = what the admin typed.
  const [edits, setEdits] = useState<(string | null)[]>([]);
  const [send, sendState] = useSendWaTemplateMutation();

  const values = Array.from({ length: template.paramCount }, (_, i) => edits[i] ?? preview?.params[i] ?? "");
  const missing = values.some((v) => !v.trim());
  const policy = preview?.policy;
  const blocked = policy && !policy.ok ? policy : null;

  const submit = async () => {
    try {
      await send({ phone, templateId: template.templateId, params: values.map((v) => v.trim()) }).unwrap();
      toast.success(`Sent ${template.elementName}`);
      onSent();
    } catch {
      /* shown below */
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {template.paramCount > 0 && (
        <div className="flex flex-col gap-2">
          {values.map((v, i) => {
            const source = template.variables[i];
            const auto = preview?.params[i];
            return (
              <label key={i} className="flex flex-col gap-1 text-xs">
                <span className="text-white/60">
                  <span className="font-mono text-amber-200">{`{{${i + 1}}}`}</span>{" "}
                  {source ? `${LABEL[source] ?? source}${auto ? " (filled in)" : " (not known for this user, type it)"}` : "Type it in"}
                </span>
                <input
                  value={v}
                  maxLength={1024}
                  onChange={(e) => {
                    const next = [...edits];
                    next[i] = e.target.value;
                    setEdits(next);
                  }}
                  className={cn(
                    "rounded border bg-brown-background px-2 py-1.5 text-sm text-white focus:outline-none",
                    v.trim() ? "border-brown-border" : "border-amber-500/60",
                  )}
                />
              </label>
            );
          })}
        </div>
      )}

      <div className="rounded-lg bg-[#2f4a3a] p-3">
        <p className="mb-1 text-[10px] uppercase tracking-wide text-white/40">Preview</p>
        <TemplateBody body={template.body} values={values} />
      </div>

      {isFetching && <p className="text-xs text-white/50">Checking…</p>}
      {isError && <p className="text-xs text-red-400">Couldn&apos;t load this user&apos;s details.</p>}
      {blocked && (
        <p className="rounded border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
          Can&apos;t send: {blocked.message}
        </p>
      )}
      {sendState.isError && (
        <p className="text-xs text-red-400">{errorMessage(sendState.error, "Couldn't send")}</p>
      )}

      <div className="flex justify-end gap-2">
        <Button
          onClick={submit}
          disabled={!preview || isFetching || !!blocked || missing || sendState.isLoading}
        >
          {sendState.isLoading ? "Sending…" : "Send template"}
        </Button>
      </div>
    </div>
  );
}

interface Props {
  phone: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const TemplateDialog = ({ phone, open, onOpenChange }: Props) => {
  const { data, isLoading } = useGetWaTemplatesQuery(undefined, { skip: !open });
  const templates = useMemo(() => (data?.templates ?? []).filter(isSendable), [data]);
  const [selectedId, setSelectedId] = useState<string>("");
  const selected = templates.find((t) => t.templateId === selectedId) ?? null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto border-brown-border bg-brown-sidebar text-white">
        <DialogTitle>Send a template</DialogTitle>
        <DialogDescription className="text-white/50">
          To {formatPhone(phone)}. Templates can be sent any time, even when the 24-hour window is closed.
        </DialogDescription>

        {isLoading && <p className="text-sm text-white/50">Loading templates…</p>}
        {!isLoading && templates.length === 0 && (
          <p className="text-sm text-white/50">
            No approved marketing or utility templates. Sync them in WhatsApp → Templates.
          </p>
        )}

        {templates.length > 0 && (
          <div className="flex flex-col gap-1.5">
            {templates.map((t) => (
              <button
                key={t.templateId}
                type="button"
                onClick={() => setSelectedId(t.templateId)}
                className={cn(
                  "flex flex-col gap-0.5 rounded border px-3 py-2 text-left",
                  selectedId === t.templateId
                    ? "border-primary-orange bg-white/5"
                    : "border-brown-border hover:bg-white/5",
                )}
              >
                <span className="flex items-center gap-2 text-sm">
                  <span className="font-mono">{t.elementName}</span>
                  <span className="text-[11px] text-white/40">{t.category}</span>
                </span>
                <span className="line-clamp-1 text-xs text-white/50">{t.body}</span>
              </button>
            ))}
          </div>
        )}

        {selected && (
          <TemplateForm
            key={selected.templateId}
            phone={phone}
            template={selected}
            onSent={() => {
              setSelectedId("");
              onOpenChange(false);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
};

export default TemplateDialog;
