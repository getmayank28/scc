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
import { useGetWaUnreadCountQuery } from "@/store/admin";

const tabs = [
  { label: "Card data", value: "card-data" },
  { label: "Affiliate", value: "affiliate" },
  { label: "Signups", value: "signups" },
  { label: "CashKaro", value: "cashkaro" },
  { label: "GroMo", value: "gromo" },
  { label: "Card links", value: "card-links" },
  { label: "Festive campaign", value: "campaign" },
  { label: "Giftors", value: "giftors" },
  { label: "Portals", value: "portals" },
  { label: "WhatsApp", value: "whatsapp" },
  { label: "Email", value: "email" },
  { label: "Raised tickets", value: "raised-tickets" },
];

const AdminDashboard = () => {
  const searchParams = useSearchParams();
  // ?tab=<value> opens a tab directly (e.g. links into the WhatsApp inbox).
  const [selectedValue, setSelectedValue] = useState(() => {
    const t = searchParams.get("tab");
    return tabs.some((x) => x.value === t) ? t! : "card-data";
  });
  const { data: waUnread } = useGetWaUnreadCountQuery(undefined, {
    pollingInterval: 30_000,
    skipPollingIfUnfocused: true,
  });
  const tabsWithBadges = tabs.map((t) =>
    t.value === "whatsapp" && waUnread?.count ? { ...t, label: `WhatsApp (${waUnread.count})` } : t,
  );

  return (
    <div className="flex flex-col gap-2 flex-wrap p-10">
      <TabBar
        value={selectedValue}
        tabs={tabsWithBadges}
        onChange={(value) => setSelectedValue(value)}
      />
      {selectedValue === "card-data" && <CardData />}
      {selectedValue === "affiliate" && <AffiliateAdmin />}
      {selectedValue === "signups" && <SignupsAdmin />}
      {selectedValue === "cashkaro" && <CashKaroAdmin />}
      {selectedValue === "gromo" && <GroMoAdmin />}
      {selectedValue === "card-links" && <AdminLinks />}
      {selectedValue === "campaign" && <CampaignAdmin />}
      {selectedValue === "giftors" && <Giftors />}
      {selectedValue === "portals" && <Portals />}
      {selectedValue === "whatsapp" && <WhatsAppAdmin />}
      {selectedValue === "email" && <EmailAdmin />}
      {selectedValue === "raised-tickets" && <RaisedTickets />}
    </div>
  );
};

export default AdminDashboard;
