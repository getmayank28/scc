"use client";
import TabBar from "@/components/Tab/Tab";
import { useState } from "react";
import RaisedTickets from "./Tickets";
import AdminLinks from "./Links";
import Giftors from "./Giftors/page";
import Portals from "./Portals/page";
import WhatsAppAdmin from "./WhatsApp/page";
import EmailAdmin from "./Email/page";
import CardData from "./advisor/CardData";
import AffiliateAdmin from "./Affiliate";
import CampaignAdmin from "./Campaign";

const tabs = [
  { label: "Card data", value: "card-data" },
  { label: "Affiliate", value: "affiliate" },
  { label: "Card links", value: "card-links" },
  { label: "Festive campaign", value: "campaign" },
  { label: "Giftors", value: "giftors" },
  { label: "Portals", value: "portals" },
  { label: "WhatsApp", value: "whatsapp" },
  { label: "Email", value: "email" },
  { label: "Raised tickets", value: "raised-tickets" },
];

const AdminDashboard = () => {
  const [selectedValue, setSelectedValue] = useState("card-data");

  return (
    <div className="flex flex-col gap-2 flex-wrap p-10">
      <TabBar
        value={selectedValue}
        tabs={tabs}
        onChange={(value) => setSelectedValue(value)}
      />
      {selectedValue === "card-data" && <CardData />}
      {selectedValue === "affiliate" && <AffiliateAdmin />}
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
