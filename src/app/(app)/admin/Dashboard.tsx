"use client";
import TabBar from "@/components/Tab/Tab";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import RaisedTickets from "./Tickets";
import AdminLinks from "./Links";
import Giftors from "./Giftors/page";
import Portals from "./Portals/page";
import WhatsAppAdmin from "./WhatsApp/page";
import EmailAdmin from "./Email/page";
import CardData from "./advisor/CardData";
import AffiliateAdmin from "./Affiliate";
import CampaignAdmin from "./Campaign";
import CashKaroAdmin from "./CashKaro";
import GroMoAdmin from "./GroMo";
import SignupsAdmin from "./Signups";
import ShareLinkAdmin from "./ShareLink";
import { useGetWaUnreadCountQuery } from "@/store/admin";

type Tab = { label: string; value: string; render?: () => React.ReactNode; children?: Tab[] };

// A tab either renders a page or groups sub-tabs (Partners, Utils).
const tabs: Tab[] = [
  { label: "Card data", value: "card-data", render: () => <CardData /> },
  {
    label: "Partners",
    value: "partners",
    children: [
      { label: "CashKaro", value: "cashkaro", render: () => <CashKaroAdmin /> },
      { label: "GroMo", value: "gromo", render: () => <GroMoAdmin /> },
      { label: "Cuelinks", value: "cuelinks", render: () => <AffiliateAdmin /> },
    ],
  },
  {
    label: "Utils",
    value: "utils",
    children: [
      { label: "Signups", value: "signups", render: () => <SignupsAdmin /> },
      { label: "Share card link", value: "share-link", render: () => <ShareLinkAdmin /> },
    ],
  },
  {
    // Where outbound clicks land: card apply links, merchants, voucher stores.
    label: "Destinations",
    value: "destinations",
    children: [
      { label: "Card links", value: "card-links", render: () => <AdminLinks /> },
      { label: "Merchants", value: "portals", render: () => <Portals /> },
      { label: "Giftors", value: "giftors", render: () => <Giftors /> },
    ],
  },
  {
    label: "Communication",
    value: "communication",
    children: [
      { label: "WhatsApp", value: "whatsapp", render: () => <WhatsAppAdmin /> },
      { label: "Email", value: "email", render: () => <EmailAdmin /> },
      { label: "Raised tickets", value: "raised-tickets", render: () => <RaisedTickets /> },
    ],
  },
  { label: "Festive campaign", value: "campaign", render: () => <CampaignAdmin /> },
];

// Old ?tab= values that were renamed, so existing links keep working.
const ALIASES: Record<string, string> = { affiliate: "cuelinks", merchants: "portals" };

/** ?tab=<value> may name a top tab or a sub-tab; returns [top, sub]. */
function initialTabs(raw: string | null): [string, Record<string, string>] {
  const subs = Object.fromEntries(
    tabs.filter((t) => t.children).map((t) => [t.value, t.children![0].value]),
  );
  const v = raw ? (ALIASES[raw] ?? raw) : null;
  if (v) {
    if (tabs.some((t) => t.value === v)) return [v, subs];
    const parent = tabs.find((t) => t.children?.some((c) => c.value === v));
    if (parent) return [parent.value, { ...subs, [parent.value]: v }];
  }
  return ["card-data", subs];
}

const AdminDashboard = () => {
  const searchParams = useSearchParams();
  const [[initialTop, initialSubs]] = useState(() => initialTabs(searchParams.get("tab")));
  const [top, setTop] = useState(initialTop);
  // Remembers each group's selected sub-tab while switching between groups.
  const [subs, setSubs] = useState(initialSubs);

  const { data: waUnread } = useGetWaUnreadCountQuery(undefined, {
    pollingInterval: 30_000,
    skipPollingIfUnfocused: true,
  });
  // Unread WhatsApp count shows on the Communication tab and its WhatsApp sub-tab.
  const badge = (t: Tab) =>
    (t.value === "communication" || t.value === "whatsapp") && waUnread?.count
      ? { label: `${t.label} (${waUnread.count})`, value: t.value }
      : { label: t.label, value: t.value };
  const topTabs = tabs.map(badge);

  const current = tabs.find((t) => t.value === top)!;
  const sub = current.children?.find((c) => c.value === subs[current.value]);

  return (
    <div className="flex flex-col gap-2 flex-wrap p-10">
      <TabBar value={top} tabs={topTabs} onChange={setTop} />
      {current.children && (
        <TabBar
          value={subs[current.value]}
          tabs={current.children.map(badge)}
          onChange={(v) => setSubs((s) => ({ ...s, [current.value]: v }))}
        />
      )}
      {current.render?.()}
      {sub?.render?.()}
    </div>
  );
};

export default AdminDashboard;
