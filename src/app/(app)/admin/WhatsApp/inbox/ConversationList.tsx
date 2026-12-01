"use client";

import { useEffect, useState } from "react";
import { PenSquare, Search } from "lucide-react";
import { useGetWaConversationsQuery } from "@/store/admin";
import { type InboxView, windowLeftMs } from "@/types/whatsappInbox";
import { cn } from "@/lib/utils/index";
import { formatPhone, shortTime } from "./format";
import NewMessageDialog from "./NewMessageDialog";

const VIEWS: { value: InboxView; label: string }[] = [
  { value: "unread", label: "Unread" },
  { value: "open", label: "Open" },
  { value: "closed", label: "Closed" },
  { value: "all", label: "All" },
];

const PAGE = 30;

interface Props {
  view: InboxView;
  onViewChange: (v: InboxView) => void;
  selected: string | null;
  onSelect: (phone: string) => void;
  now: number;
}

const ConversationList = ({ view, onViewChange, selected, onSelect, now }: Props) => {
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [composeOpen, setComposeOpen] = useState(false);

  // Debounce typing into the query.
  useEffect(() => {
    const id = setTimeout(() => {
      setQ(search.trim());
      setLimit(PAGE);
    }, 300);
    return () => clearTimeout(id);
  }, [search]);

  const { data, isLoading, isError } = useGetWaConversationsQuery(
    { view, q, limit },
    { pollingInterval: 10_000, skipPollingIfUnfocused: true },
  );
  const conversations = data?.conversations ?? [];

  return (
    <aside className="flex min-h-0 flex-col border-r border-brown-border bg-brown-sidebar">
      <div className="flex flex-col gap-2 border-b border-brown-border p-3">
        <div className="flex items-center gap-1">
          {VIEWS.map((v) => (
            <button
              key={v.value}
              type="button"
              onClick={() => {
                onViewChange(v.value);
                setLimit(PAGE);
              }}
              className={cn(
                "rounded px-2 py-1 text-xs",
                view === v.value ? "bg-white/15 text-white" : "text-white/50 hover:text-white",
              )}
            >
              {v.label}
            </button>
          ))}
          <button
            type="button"
            title="New message"
            onClick={() => setComposeOpen(true)}
            className="ml-auto rounded p-1 text-white/60 hover:bg-white/10 hover:text-white"
          >
            <PenSquare size={16} />
          </button>
        </div>
        <label className="flex items-center gap-2 rounded border border-brown-border bg-brown-background px-2">
          <Search size={14} className="text-white/40" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Name or phone"
            className="w-full bg-transparent py-1.5 text-sm placeholder:text-white/30 focus:outline-none"
          />
        </label>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {isLoading && <p className="p-4 text-sm text-white/50">Loading…</p>}
        {isError && <p className="p-4 text-sm text-red-400">Couldn&apos;t load conversations.</p>}
        {!isLoading && !isError && conversations.length === 0 && (
          <p className="p-4 text-sm text-white/40">No conversations.</p>
        )}

        {conversations.map((c) => {
          const left = windowLeftMs(c.lastInboundAt, now);
          const title = c.userName ?? c.displayName ?? formatPhone(c.phone);
          return (
            <button
              key={c.phone}
              type="button"
              onClick={() => onSelect(c.phone)}
              className={cn(
                "flex w-full flex-col gap-1 border-b border-brown-border/60 px-3 py-2.5 text-left hover:bg-white/5",
                selected === c.phone && "bg-white/10",
              )}
            >
              <div className="flex items-center gap-2">
                <span
                  title={left > 0 ? "Reply window open" : "Reply window closed"}
                  className={cn("size-2 shrink-0 rounded-full", left > 0 ? "bg-green-400" : "bg-white/20")}
                />
                <span className={cn("truncate text-sm", c.unreadCount > 0 && "font-semibold")}>{title}</span>
                <span className="ml-auto shrink-0 text-[11px] text-white/40">
                  {shortTime(c.lastMessageAt, now)}
                </span>
              </div>
              <div className="flex items-center gap-2 pl-4">
                <span className="truncate text-xs text-white/50">
                  {c.lastDirection === "outbound" && "You: "}
                  {c.lastMessagePreview}
                </span>
                {c.optedOut && (
                  <span className="shrink-0 rounded bg-red-500/20 px-1 text-[10px] text-red-300">STOP</span>
                )}
                {c.unreadCount > 0 && (
                  <span className="ml-auto shrink-0 rounded-full bg-green-500 px-1.5 text-[11px] font-semibold text-black">
                    {c.unreadCount}
                  </span>
                )}
              </div>
            </button>
          );
        })}

        {data?.hasMore && (
          <button
            type="button"
            onClick={() => setLimit((l) => l + PAGE)}
            className="w-full py-3 text-xs text-white/60 hover:text-white"
          >
            Load more
          </button>
        )}
      </div>
      <NewMessageDialog open={composeOpen} onOpenChange={setComposeOpen} onPick={onSelect} />
    </aside>
  );
};

export default ConversationList;
