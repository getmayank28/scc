"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { InboxView } from "@/types/whatsappInbox";
import ConversationList from "./ConversationList";
import Thread from "./Thread";
import UserPanel from "./UserPanel";

/** Re-render every `ms` so "3m ago" and "14h left" stay current between polls. */
export function useNow(ms = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

const WhatsAppInbox = () => {
  const [view, setView] = useState<InboxView>("open");
  const searchParams = useSearchParams();
  // /admin?tab=whatsapp&wa=9876543210 opens that conversation (links from other admin pages).
  const [selected, setSelected] = useState<string | null>(() => {
    const d = searchParams.get("wa")?.replace(/\D/g, "") ?? "";
    return d.length === 10 ? `91${d}` : d.length >= 11 ? d : null;
  });
  const now = useNow();

  return (
    <div className="grid h-[calc(100vh-220px)] min-h-[560px] grid-cols-[300px_minmax(0,1fr)_300px] overflow-hidden rounded-lg border border-brown-border text-white">
      <ConversationList
        view={view}
        onViewChange={setView}
        selected={selected}
        onSelect={setSelected}
        now={now}
      />
      {selected ? (
        <>
          <Thread key={selected} phone={selected} now={now} />
          <UserPanel key={`u-${selected}`} phone={selected} />
        </>
      ) : (
        <div className="col-span-2 flex items-center justify-center text-sm text-white/40">
          Pick a conversation
        </div>
      )}
    </div>
  );
};

export default WhatsAppInbox;
