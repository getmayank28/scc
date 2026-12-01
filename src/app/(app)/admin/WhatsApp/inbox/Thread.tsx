"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, CheckCheck, Clock, AlertTriangle, Paperclip } from "lucide-react";
import {
  useGetWaConversationQuery,
  useGetWaMessagesQuery,
  useMarkWaReadMutation,
  useSendWaTextMutation,
  useUpdateWaConversationMutation,
} from "@/store/admin";
import { type InboxMessage, isSafeMediaUrl, windowLeftMs } from "@/types/whatsappInbox";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/index";
import { clockTime, errorMessage, formatPhone, windowLabel } from "./format";
import TemplateDialog from "./TemplateDialog";

const PAGE = 50;
const MAX_TEXT = 4096;

const ORIGIN_LABEL: Record<string, string> = {
  otp: "OTP",
  claim: "Claim update",
  bot: "Bot",
  autoreply: "Auto-reply",
  campaign: "Campaign",
};

function originLabel(m: InboxMessage): string {
  if (m.origin === "admin") return m.sentBy ? `Admin ·${m.sentBy.slice(-4)}` : "Admin";
  if (m.origin) return ORIGIN_LABEL[m.origin] ?? m.origin;
  return m.messageType === "template" ? "Template" : "System";
}

function StatusIcon({ m }: { m: InboxMessage }) {
  switch (m.status) {
    case "enqueued":
      return <Clock size={12} aria-label="Queued" />;
    case "sent":
      return <Check size={12} aria-label="Sent" />;
    case "delivered":
      return <CheckCheck size={12} aria-label="Delivered" />;
    case "read":
      return <CheckCheck size={12} className="text-sky-400" aria-label="Read" />;
    case "failed":
      return <AlertTriangle size={12} className="text-red-400" aria-label="Failed" />;
    default:
      return null;
  }
}

function Bubble({ m }: { m: InboxMessage }) {
  const outbound = m.direction === "outbound";
  const body =
    m.text ??
    (m.messageType === "template" ? `Template ${m.templateId ?? ""}`.trim() : m.media ? null : `[${m.messageType ?? "message"}]`);

  return (
    <div className={cn("flex", outbound ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[75%] rounded-lg px-3 py-2 text-sm",
          outbound ? "bg-[#2f4a3a]" : "bg-brown-sidebar",
          m.status === "failed" && "ring-1 ring-red-500/60",
        )}
      >
        {outbound && <div className="mb-0.5 text-[10px] uppercase tracking-wide text-white/40">{originLabel(m)}</div>}
        {m.media &&
          (isSafeMediaUrl(m.media.url) ? (
            <a
              href={m.media.url}
              target="_blank"
              rel="noreferrer noopener"
              className="mb-1 flex items-center gap-1 text-xs text-sky-300 underline"
            >
              <Paperclip size={12} /> {m.media.type}
            </a>
          ) : (
            <span className="mb-1 flex items-center gap-1 text-xs text-white/50">
              <Paperclip size={12} /> {m.media.type} (no link)
            </span>
          ))}
        {body && <p className="whitespace-pre-wrap break-words">{body}</p>}
        {m.status === "failed" && (
          <p className="mt-1 text-xs text-red-300">
            {m.errorCode ? `#${m.errorCode} ` : ""}
            {m.errorReason ?? "Failed"}
          </p>
        )}
        <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-white/40">
          {clockTime(m.createdAt)}
          {outbound && <StatusIcon m={m} />}
        </div>
      </div>
    </div>
  );
}

const Thread = ({ phone, now }: { phone: string; now: number }) => {
  const [limit, setLimit] = useState(PAGE);
  const [text, setText] = useState("");
  const [templateOpen, setTemplateOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const prevHeight = useRef<number | null>(null);
  const lastId = useRef<string | null>(null);

  const { data: detail } = useGetWaConversationQuery(phone, {
    pollingInterval: 10_000,
    skipPollingIfUnfocused: true,
  });
  const { data, isLoading, isError } = useGetWaMessagesQuery(
    { phone, limit },
    { pollingInterval: 5_000, skipPollingIfUnfocused: true },
  );
  const [markRead] = useMarkWaReadMutation();
  const [sendText, sendState] = useSendWaTextMutation();
  const [updateConversation, updateState] = useUpdateWaConversationMutation();

  const conv = detail?.conversation;
  const messages = data?.messages ?? [];
  const left = windowLeftMs(conv?.lastInboundAt ?? null, now);
  const windowOpen = left > 0;

  // Opening a thread (and new messages arriving while it's open) clears unread.
  useEffect(() => {
    if (conv && conv.unreadCount > 0) markRead(phone);
  }, [conv, phone, markRead]);

  // Keep the view pinned: to the bottom for new messages, in place when older ones load above.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el || !messages.length) return;
    if (prevHeight.current !== null) {
      el.scrollTop = el.scrollHeight - prevHeight.current;
      prevHeight.current = null;
      return;
    }
    const newest = messages[messages.length - 1].id;
    if (newest !== lastId.current) {
      const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 160;
      if (lastId.current === null || nearBottom || messages[messages.length - 1].direction === "outbound") {
        el.scrollTop = el.scrollHeight;
      }
      lastId.current = newest;
    }
  }, [messages]);

  const loadOlder = () => {
    prevHeight.current = scrollRef.current?.scrollHeight ?? null;
    setLimit((l) => l + PAGE);
  };

  const send = async () => {
    const body = text.trim();
    if (!body || !windowOpen || sendState.isLoading) return;
    try {
      await sendText({ phone, text: body }).unwrap();
      setText("");
    } catch {
      /* shown below from sendState.error */
    }
  };

  const title = conv?.userName ?? conv?.displayName ?? formatPhone(phone);
  const closed = conv?.status === "closed";

  return (
    <section className="flex min-h-0 flex-col bg-brown-background">
      <header className="flex items-center gap-3 border-b border-brown-border px-4 py-3">
        <div className="min-w-0">
          <p className="truncate font-medium">{title}</p>
          <p className="text-xs text-white/50">
            {formatPhone(phone)}
            {conv?.displayName && conv.userName && conv.displayName !== conv.userName && ` · WhatsApp name: ${conv.displayName}`}
          </p>
        </div>
        <span
          className={cn(
            "ml-auto shrink-0 rounded-full px-2 py-0.5 text-xs",
            windowOpen ? "bg-green-500/15 text-green-300" : "bg-white/10 text-white/50",
          )}
          title="WhatsApp only delivers free text within 24 hours of the user's last message"
        >
          {windowLabel(left)}
        </span>
        {conv?.optedOut && (
          <span className="shrink-0 rounded-full bg-red-500/15 px-2 py-0.5 text-xs text-red-300">Opted out</span>
        )}
        {detail?.exists && (
          <Button
            size="sm"
            variant="outline"
            disabled={updateState.isLoading}
            onClick={() => updateConversation({ phone, status: closed ? "open" : "closed" })}
          >
            {closed ? "Reopen" : "Close"}
          </Button>
        )}
      </header>

      <div ref={scrollRef} className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 py-3">
        {data?.hasMore && (
          <div className="flex justify-center">
            <button type="button" onClick={loadOlder} className="text-xs text-white/50 hover:text-white">
              Load older messages
            </button>
          </div>
        )}
        {isLoading && <p className="text-sm text-white/50">Loading…</p>}
        {isError && <p className="text-sm text-red-400">Couldn&apos;t load messages.</p>}
        {!isLoading && !isError && messages.length === 0 && (
          <p className="text-sm text-white/40">No messages with this number yet.</p>
        )}
        {messages.map((m) => (
          <Bubble key={m.id} m={m} />
        ))}
      </div>

      <footer className="border-t border-brown-border p-3">
        {windowOpen ? (
          <>
            <div className="flex items-end gap-2">
              <textarea
                value={text}
                maxLength={MAX_TEXT}
                rows={2}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    send();
                  }
                }}
                placeholder="Type a reply… (Enter to send, Shift+Enter for a new line)"
                className="max-h-40 min-h-[44px] flex-1 resize-none rounded border border-brown-border bg-brown-sidebar px-3 py-2 text-sm placeholder:text-white/30 focus:outline-none"
              />
              <div className="flex flex-col gap-1.5">
                <Button onClick={send} disabled={!text.trim() || sendState.isLoading}>
                  {sendState.isLoading ? "Sending…" : "Send"}
                </Button>
                <Button size="sm" variant="outline" onClick={() => setTemplateOpen(true)}>
                  Template
                </Button>
              </div>
            </div>
            <div className="mt-1 flex text-[11px] text-white/40">
              {sendState.isError && (
                <span className="text-red-400">{errorMessage(sendState.error, "Couldn't send")}</span>
              )}
              {text.length > MAX_TEXT - 200 && (
                <span className="ml-auto">
                  {text.length}/{MAX_TEXT}
                </span>
              )}
            </div>
          </>
        ) : (
          <div className="flex items-center gap-3 rounded border border-dashed border-brown-border px-3 py-3">
            <p className="flex-1 text-sm text-white/50">
              {conv?.lastInboundAt
                ? `The 24-hour reply window closed ${clockTime(new Date(new Date(conv.lastInboundAt).getTime() + 86_400_000).toISOString())}. `
                : "This number hasn't messaged us, so there's no reply window. "}
              Start with a template; once they reply you can write freely for 24 hours.
            </p>
            <Button onClick={() => setTemplateOpen(true)}>Send a template</Button>
          </div>
        )}
      </footer>
      <TemplateDialog phone={phone} open={templateOpen} onOpenChange={setTemplateOpen} />
    </section>
  );
};

export default Thread;
