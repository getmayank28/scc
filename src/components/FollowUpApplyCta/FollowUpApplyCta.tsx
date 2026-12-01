"use client";

import { ArrowUpRight } from "lucide-react";
import { BotRecommendationCreditCardProps } from "@/types/card";
import { outUrl } from "@/lib/cuelinks/outUrl";
import { trackEvent } from "@/lib/analytics/track";
import { EventName } from "@/lib/analytics/types";
import { displayCardName } from "@/lib/utils/cardPresentation";

/**
 * "Apply for <card>" under a follow-up reply that tells the user how to apply.
 *
 * Goes straight to the issuer through /api/out in a new tab, so the
 * conversation stays open behind it. Tagged `advisor-followup` so these clicks
 * are counted apart from the card grid's.
 */
const FollowUpApplyCta = ({ card }: { card: BotRecommendationCreditCardProps }) => {
  const name = displayCardName(card.cardName);
  const applyLink = outUrl({ type: "card", id: card.id, surface: "advisor-followup" });

  return (
    <a
      href={applyLink}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() =>
        trackEvent(EventName.CHAT_FOLLOWUP_APPLY_CLICKED, { cardName: card.cardName ?? "" })
      }
      className="mt-3 inline-flex items-center gap-2 rounded-full border border-secondary-orange bg-primary-orange/80 px-4 py-1.5 text-[13px] font-bold text-white transition-opacity hover:bg-primary-orange focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-orange max-md:text-xs"
    >
      Apply for {name}
      <ArrowUpRight className="size-4" />
    </a>
  );
};

export default FollowUpApplyCta;
