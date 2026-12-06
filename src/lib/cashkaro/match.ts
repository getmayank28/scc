/**
 * Matches a partner's card to one of ours by bank and name. Pure (no DB), so
 * `scripts/cashkaro-catalogue.ts` can dry-run it against both catalogues.
 *
 * The two catalogues name cards differently ("Axis Bank Horizon Credit Card"
 * vs "Axis Horizon"; "IndianOil" vs "Indian Oil"; "MyZone" vs "My Zone"), so
 * names are compared as character bigrams after stripping filler words and the
 * bank's own name. Banks are compared on a reduced key ("IDFC FIRST Bank" and
 * "IDFC" are both `idfc`).
 *
 * The result is only ever a suggestion: a confident one is stored as `auto`,
 * and a person still confirms it before any click is routed.
 */

export interface OurCard {
  slug: string;
  name: string;
  bank: string | null;
}

export interface MatchCandidate {
  slug: string;
  name: string;
  score: number;
  sameBank: boolean;
}

export interface MatchResult {
  /** Set only when the best candidate is confident; otherwise the card needs review. */
  cardSlug: string | null;
  candidates: MatchCandidate[];
}

// Name similarity a candidate needs to be auto-matched, and how far ahead of
// the runner-up it must be. Tuned on the UAT catalogue vs ours (Dec 2026):
// at 0.80 "Moneyback" auto-matched "MoneyBack Plus", a different card.
const AUTO_MIN_SCORE = 0.85;
const AUTO_MIN_LEAD = 0.1;
const MAX_CANDIDATES = 3;

const BANK_FILLER = new Set([
  "bank", "ltd", "limited", "india", "small", "finance", "first", "mahindra",
  "of", "the", "card", "cards", "co", "corporation",
]);
// Keyed on the name *after* filler words are stripped: "State Bank of India"
// is "state" by then, "Bank of Baroda" is "baroda".
const BANK_ALIASES: Record<string, string> = {
  "american express": "amex",
  state: "sbi",
  "state sbi": "sbi",
  baroda: "bob",
  bobcard: "bob",
};

const NAME_FILLER = new Set(["credit", "card", "cards", "bank", "the", "of", "and"]);
// Issuer words that show up in card names but not in the bank's name. Not
// "amex": in "Axis Privilege Amex" it names a different card from "Axis Privilege".
const ISSUER_WORDS = new Set(["bobcard", "bob"]);

function words(s: string): string[] {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "") // MARQUÉE → MARQUEE
    .toLowerCase()
    .replace(/₹/g, "r") // "EA₹N"
    .replace(/\+/g, " plus ") // "Air+" is a different card from "Air"
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
}

export function bankKey(name: string | null | undefined): string | null {
  if (!name) return null;
  const key = words(name)
    .filter((w) => !BANK_FILLER.has(w))
    .join(" ");
  return BANK_ALIASES[key] ?? (key || null);
}

/**
 * Card name with filler and bank words removed, spaces dropped. Pass both
 * sides' bank names: "IDFC FIRST Millennia" must lose "first" against a bank
 * called just "IDFC" too.
 */
export function nameKey(name: string, banks: (string | null)[]): string {
  const bankWords = new Set(banks.flatMap((b) => (b ? words(b) : [])));
  const kept = words(name).filter(
    (w) => !NAME_FILLER.has(w) && !ISSUER_WORDS.has(w) && !bankWords.has(w),
  );
  // A name that is only the bank ("HDFC Bank Credit Card") keeps its words.
  return (kept.length ? kept : words(name)).join("");
}

function bigrams(s: string): Map<string, number> {
  const m = new Map<string, number>();
  for (let i = 0; i < s.length - 1; i++) {
    const g = s.slice(i, i + 2);
    m.set(g, (m.get(g) ?? 0) + 1);
  }
  return m;
}

/** Sørensen–Dice over character bigrams: 1 = identical, 0 = nothing shared. */
export function similarity(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const A = bigrams(a);
  const B = bigrams(b);
  let shared = 0;
  for (const [g, n] of A) shared += Math.min(n, B.get(g) ?? 0);
  return (2 * shared) / (a.length - 1 + (b.length - 1));
}

export function matchCard(
  partner: { name: string; bank: string | null },
  ours: OurCard[],
): MatchResult {
  const pBank = bankKey(partner.bank);

  const scored: MatchCandidate[] = ours.map((c) => {
    const sameBank = !!pBank && bankKey(c.bank) === pBank;
    const banks = [partner.bank, c.bank];
    const score = similarity(nameKey(partner.name, banks), nameKey(c.name, banks));
    return { slug: c.slug, name: c.name, score: Math.round(score * 1000) / 1000, sameBank };
  });
  // Same-bank candidates first; a cross-bank one only shows when nothing at the bank is close.
  scored.sort((a, b) => Number(b.sameBank) - Number(a.sameBank) || b.score - a.score);
  const sameBank = scored.filter((c) => c.sameBank);
  const pool = sameBank.length ? sameBank : scored;
  const candidates = pool.slice(0, MAX_CANDIDATES);

  const [best, next] = sameBank;
  const confident =
    !!best &&
    best.score >= AUTO_MIN_SCORE &&
    (!next || best.score - next.score >= AUTO_MIN_LEAD);

  return { cardSlug: confident ? best.slug : null, candidates };
}
