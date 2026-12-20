/** Shared between /api/admin/affiliate/gromo and the admin GroMo tab. */

export interface GroMoRow {
  _id: string;
  /** GroMo's label for the link, e.g. "Uni GoldX Credit Card_03". */
  name: string;
  cardSlug: string;
  /** Our card's name, or null when the card is gone or switched off. */
  cardName: string | null;
  /** The link as pasted. */
  link: string;
  /** The link with `{sub}` where each click's code goes. */
  linkTemplate: string;
  enabled: boolean;
  disabledReason: string | null;
  reviewedBy: string | null;
  updatedAt: string;
}

export interface GroMoOverview {
  cards: GroMoRow[];
  ourCards: { slug: string; name: string; bank: string | null }[];
}

export type GroMoAction =
  /** Add an entry (no `id`) or change one. A changed card switches it off. */
  | { action: "save"; id?: string; name: string; cardSlug: string; link: string }
  | { action: "enable" | "disable" | "delete"; id: string };

export type GroMoActionResult = { ok: true; id: string } | { ok: false; error: string };
