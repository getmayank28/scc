"use client";
import TabBar from "@/components/Tab/Tab";
import AdminCardModule from "./cards";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import RaisedTickets from "./Tickets";
import AdminLinks from "./Links";
import Partners from "./Partners/page";
import Giftors from "./Giftors/page";
import Portals from "./Portals/page";
import WhatsAppAdmin from "./WhatsApp/page";
import EmailAdmin from "./Email/page";
import RulesUpload from "./advisor/RulesUpload";
import CardsUpload from "./advisor/CardsUpload";
import MilestonesUpload from "./advisor/MilestonesUpload";
import AffiliateAdmin from "./Affiliate";
import CampaignAdmin from "./Campaign";
import { useGetWaUnreadCountQuery } from "@/store/admin";

const tabs = [
  {
    label: "Added cards",
    value: "added-cards",
  },
  {
    label: "Raised tickets",
    value: "raised-tickets",
  },
  {
    label: "Partners",
    value: "partners",
  },
  {
    label: "Affiliate links",
    value: "affiliate-links",
  },
  {
    label: "Affiliate",
    value: "affiliate",
  },
  {
    label: "Festive campaign",
    value: "campaign",
  },
  {
    label: "Giftors",
    value: "giftors",
  },
  {
    label: "Portals",
    value: "portals",
  },
  {
    label: "WhatsApp",
    value: "whatsapp",
  },
  {
    label: "Email",
    value: "email",
  },
  {
    label: "Rules upload",
    value: "rules-upload",
  },
  {
    label: "Cards upload",
    value: "cards-upload",
  },
  {
    label: "Milestones upload",
    value: "milestones-upload",
  },
];

const AdminDashboard = () => {
  const searchParams = useSearchParams();
  // ?tab=<value> opens a tab directly (e.g. links into the WhatsApp inbox).
  const [selectedValue, setSelectedValue] = useState(() => {
    const t = searchParams.get("tab");
    return tabs.some((x) => x.value === t) ? t! : "added-cards";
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
      {
        selectedValue === "added-cards" && <AdminCardModule />
      }
      {
        selectedValue === "raised-tickets" && <RaisedTickets />
      }
      {
        selectedValue === "partners" && <Partners />
      }
      {
        selectedValue === "affiliate-links" && <AdminLinks />
      }
      {
        selectedValue === "affiliate" && <AffiliateAdmin />
      }
      {
        selectedValue === "campaign" && <CampaignAdmin />
      }
      {
        selectedValue === "giftors"&& <Giftors/>
      }
      {
        selectedValue === "portals"&& <Portals/>
      }
      {
        selectedValue === "whatsapp" && <WhatsAppAdmin />
      }
      {
        selectedValue === "email" && <EmailAdmin />
      }
      {
        selectedValue === "rules-upload" && <RulesUpload />
      }
      {
        selectedValue === "cards-upload" && <CardsUpload />
      }
      {
        selectedValue === "milestones-upload" && <MilestonesUpload />
      }
    </div>
  );
};

export default AdminDashboard;
