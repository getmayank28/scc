/** Admin "Signups" tab: new users by ad campaign, and whether they clicked out. */

export const SIGNUP_PARTNERS = ["cuelinks", "cashkaro", "gromo"] as const;
export type SignupPartner = (typeof SIGNUP_PARTNERS)[number];
/** Partner filter: one partner, or any outbound click at all. */
export type SignupPartnerFilter = SignupPartner | "all";
/** A click's partner bucket: the three networks, or anything unaffiliated. */
export type ClickPartner = SignupPartner | "other";

/** Campaign value for users who signed up without a utm_campaign. */
export const NO_CAMPAIGN = "(none)";

/** Longest signup window the report allows, in days (inclusive). */
export const MAX_SIGNUP_RANGE_DAYS = 7;

export interface SignupCampaign {
  campaign: string;
  signups: number;
  /** First and latest signup carrying this campaign (the campaign's active span). */
  firstSignupAt: string;
  lastSignupAt: string;
}

export interface SignupQuery {
  campaign: string;
  /** IST calendar days, YYYY-MM-DD, inclusive. */
  from: string;
  to: string;
  partner: SignupPartnerFilter;
  /** true: signed up and clicked out (through `partner`); false: no such click. */
  clicked: boolean;
}

export interface SignupRow {
  id: string;
  phone: string | null;
  name: string | null;
  email: string | null;
  employmentType: string | null;
  salaryRange: string | null;
  /** Agreed to promotional messages at signup (calls/WhatsApp offers). */
  promotionalConsent: boolean;
  /** Cards the user added to their wallet. */
  cardsHeld: string[];
  /** Ad details from the signup: source, ad (utm_content) and landing page. */
  utmSource: string | null;
  utmContent: string | null;
  landingPath: string | null;
  signedUpAt: string;
  /** All of the user's outbound clicks since signup, any partner. */
  clicks: number;
  partners: ClickPartner[];
  firstClickAt: string | null;
  lastClickAt: string | null;
  /** Card names the user clicked Apply on. */
  cards: string[];
}

export interface SignupReport {
  query: SignupQuery;
  totals: { signups: number; withClick: number; withoutClick: number };
  /** Signups in the window with at least one click through each partner. */
  byPartner: Record<ClickPartner, number>;
  /** The users in the selected group (clicked or not), newest signup first. */
  rows: SignupRow[];
}
