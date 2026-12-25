/** Admin "Share card link" tab. */

export interface ShareCard {
  slug: string;
  name: string;
  bankName: string;
}

export interface ShareLink {
  /** Path + query on our site; the page prefixes its own origin. */
  path: string;
  card: ShareCard;
  /** Which rung a click would take right now (gromo, cashkaro, cuelinks, bank_site, direct, internal). */
  route: { step: string; affiliated: boolean; host: string | null };
  /** The customer clicks are credited to, when a phone was given. */
  customer: { id: string; name: string | null; phone: string } | null;
}
