"use client";

import { useEffect, useState } from "react";
import { useLookupWaUsersQuery } from "@/store/admin";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { formatPhone } from "./format";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Opens the conversation with this number (91XXXXXXXXXX). */
  onPick: (phone: string) => void;
}

/** Find a user by phone, name or email (or type any Indian number) and open their conversation. */
const NewMessageDialog = ({ open, onOpenChange, onPick }: Props) => {
  const [input, setInput] = useState("");
  const [q, setQ] = useState("");

  useEffect(() => {
    const id = setTimeout(() => setQ(input.trim()), 300);
    return () => clearTimeout(id);
  }, [input]);

  const { data, isFetching } = useLookupWaUsersQuery(q, { skip: !open || q.length < 3 });
  const digits = input.replace(/\D/g, "");
  const rawNumber =
    digits.length === 10 ? `91${digits}` : digits.length === 12 && digits.startsWith("91") ? digits : null;

  const pick = (phone: string) => {
    onPick(phone);
    onOpenChange(false);
    setInput("");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md border-brown-border bg-brown-sidebar text-white">
        <DialogTitle>New message</DialogTitle>
        <DialogDescription className="text-white/50">
          Find a user by phone, name or email. You&apos;ll start with a template unless they messaged in the
          last 24 hours.
        </DialogDescription>
        <input
          autoFocus
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="98765 43210, Rahul, rahul@…"
          className="rounded border border-brown-border bg-brown-background px-3 py-2 text-sm placeholder:text-white/30 focus:outline-none"
        />
        <div className="flex max-h-72 flex-col gap-1 overflow-y-auto">
          {isFetching && <p className="text-xs text-white/50">Searching…</p>}
          {data?.users.map((u) => (
            <button
              key={u.userId}
              type="button"
              onClick={() => pick(u.phone)}
              className="flex flex-col rounded px-3 py-2 text-left hover:bg-white/5"
            >
              <span className="text-sm">{u.name ?? "No name"}</span>
              <span className="text-xs text-white/50">
                {formatPhone(u.phone)}
                {u.email ? ` · ${u.email}` : ""}
              </span>
            </button>
          ))}
          {q.length >= 3 && !isFetching && data?.users.length === 0 && (
            <p className="px-3 text-xs text-white/50">No FiSense user matches.</p>
          )}
          {rawNumber && !data?.users.some((u) => u.phone === rawNumber) && (
            <button
              type="button"
              onClick={() => pick(rawNumber)}
              className="rounded px-3 py-2 text-left text-sm text-white/70 hover:bg-white/5"
            >
              Open {formatPhone(rawNumber)} (no account)
            </button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default NewMessageDialog;
