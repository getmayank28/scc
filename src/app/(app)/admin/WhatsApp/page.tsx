"use client";

import { Suspense, useState } from "react";
import TabBar from "@/components/Tab/Tab";
import WhatsAppInbox from "./inbox/Inbox";
import WhatsAppLog from "./Log";
import WhatsAppTemplates from "./Templates";

const tabs = [
  { label: "Inbox", value: "inbox" },
  { label: "Templates", value: "templates" },
  { label: "Log", value: "log" },
];

const WhatsAppAdmin = () => {
  const [tab, setTab] = useState("inbox");

  return (
    <div className="flex flex-col gap-4 pt-4">
      <TabBar value={tab} tabs={tabs} onChange={setTab} />
      {/* The inbox reads ?wa= with useSearchParams, which needs a Suspense
          boundary: this folder's page.tsx is also a statically prerendered route. */}
      {tab === "inbox" && (
        <Suspense fallback={<p className="text-sm text-white/50">Loading…</p>}>
          <WhatsAppInbox />
        </Suspense>
      )}
      {tab === "templates" && <WhatsAppTemplates />}
      {tab === "log" && <WhatsAppLog />}
    </div>
  );
};

export default WhatsAppAdmin;
