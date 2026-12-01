import { BotRecommendationCreditCardProps } from "@/types/card";
import { displayCardName } from "./cardPresentation";
import { isCardRecommendationResponse, safeParseJson } from "./markdown";

/**
 * Words every card name shares. Matching on them would make any reply that
 * says "credit card" look like it names every card.
 */
const FILLER = new Set(["credit", "card", "bank", "the", "of", "and", "edition"]);

const tokens = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((t) => t && !FILLER.has(t));

/** Mentions applying at all — the cue that the reply is an apply answer. */
const APPLY_RE = /\bappl(y|ying|ication)\b/i;

/** Share of a card's significant name words that must appear in the reply. */
const MIN_COVERAGE = 0.75;

/**
 * The recommended card an apply-style bot reply is talking about, if any.
 *
 * The bot names the card loosely ("Diners Club Privilege Credit Card" for
 * "HDFC Bank Diners Club Privilege Credit Card"), so this scores each card by
 * how many of its significant name words the reply contains. The highest
 * coverage wins, and on a tie the card with more matched words wins, so
 * "HDFC Regalia Gold" picks Regalia Gold over plain Regalia.
 */
export function findAppliedCard(
  reply: string,
  cards: BotRecommendationCreditCardProps[],
): BotRecommendationCreditCardProps | null {
  if (!reply || !cards.length || !APPLY_RE.test(reply)) return null;

  const replyTokens = new Set(tokens(reply));
  let best: { card: BotRecommendationCreditCardProps; coverage: number; hits: number } | null =
    null;

  for (const card of cards) {
    if (!card?.id) continue; // no slug, no tracked apply link
    const nameTokens = tokens(displayCardName(card.cardName));
    if (!nameTokens.length) continue;

    const hits = nameTokens.filter((t) => replyTokens.has(t)).length;
    const coverage = hits / nameTokens.length;
    if (coverage < MIN_COVERAGE) continue;

    if (
      !best ||
      coverage > best.coverage ||
      (coverage === best.coverage && hits > best.hits)
    ) {
      best = { card, coverage, hits };
    }
  }

  return best?.card ?? null;
}

/**
 * Every card shown in this conversation, latest set first, one entry per
 * slug. A fine-tuned journey shows two sets and the user may ask to apply for
 * a card from either.
 */
export function collectRecommendedCards(
  contents: string[],
): BotRecommendationCreditCardProps[] {
  const seen = new Set<string>();
  const out: BotRecommendationCreditCardProps[] = [];

  for (const content of [...contents].reverse()) {
    if (!isCardRecommendationResponse(content)) continue;
    const cards =
      safeParseJson<{ cards?: BotRecommendationCreditCardProps[] }>(content)?.cards ?? [];
    for (const card of cards) {
      if (!card?.id || seen.has(card.id)) continue;
      seen.add(card.id);
      out.push(card);
    }
  }
  return out;
}
