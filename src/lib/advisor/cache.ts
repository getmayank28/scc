import CardAdvisorModel, { type CardDoc } from "@/models/Card";
import CardRuleModel, { type CardRuleDoc } from "@/models/CardRule";
import CardBestOfModel, { type CardBestOfDoc } from "@/models/CardBestOf";
import CardMilestoneModel, {
  type CardMilestoneDoc,
} from "@/models/CardMilestone";
import dbConnect from "@/lib/utils/dbConnet";
import type { MockCard } from "@/lib/logic/advisor/cards";
import {
  toRuleCaps,
  toSharedCapGroup,
  type MockRule,
} from "@/lib/logic/advisor/rules";
import type { MockBestOf } from "@/lib/logic/advisor/bestOf";
import type { MockMilestone } from "@/lib/logic/advisor/scoring";

// Process-local cache of advisor data. Vercel keeps function instances warm for
// minutes at a time, so this survives across many invocations. On a cold start
// the first request pays the hydrate cost; every warm request after is
// in-memory only.
//
// The snapshot holds cards + bestOf + milestones (~14 MB). Rules are NOT in it
// — see rulesByCategory below — because the active rule set is ~62 MB and no
// single request needs more than a slice of it.
//
// Invalidation: fingerprint-checked. Every TTL_MS (60s) an instance runs one
// cheap query per collection (count + max updatedAt, ~10ms of client CPU) and
// compares it with the fingerprint it last loaded under. Only a change triggers
// a reload — re-downloading and decoding the snapshot plus rules costs ~2s of
// CPU, and doing that every minute on every warm instance was the bulk of the
// Vercel "Active CPU" bill even though the data changes a few times a month.
// Admin writes go through Mongoose (timestamps + rulesVersion bump), so they
// still show up everywhere within ~60s.
//
// Backstop: some scripts write through the raw driver and skip `updatedAt`
// (the live rules' newest updatedAt predates the Oct migration), so anything
// older than MAX_AGE_MS is reloaded regardless of the fingerprint. Worst-case
// staleness for a timestamp-less script write is therefore MAX_AGE_MS.

const TTL_MS = 60_000;
const STALE_GRACE_MS = 300_000;
const MAX_AGE_MS = 15 * 60_000;

// ── Change fingerprint ────────────────────────────────────────────────────────

let currentFp: string | null = null; // latest fingerprint observed in Mongo
let fpCheckedAt = 0;
let fpInflight: Promise<string> | null = null;
// Bumped by invalidate(). A load that started before an invalidate doesn't get
// marked fresh when it lands, so the invalidate isn't swallowed by it.
let generation = 0;

const COUNT_AND_LATEST = [
  { $group: { _id: null, n: { $sum: 1 }, u: { $max: "$updatedAt" } } },
];

async function readFingerprint(): Promise<string> {
  await dbConnect();
  const [cards, rules, bestOf, milestones] = await Promise.all([
    CardAdvisorModel.aggregate([
      {
        $group: {
          _id: null,
          n: { $sum: 1 },
          u: { $max: "$updatedAt" },
          v: { $sum: { $ifNull: ["$rulesVersion", 0] } },
        },
      },
    ]),
    CardRuleModel.aggregate(COUNT_AND_LATEST),
    CardBestOfModel.aggregate(COUNT_AND_LATEST),
    CardMilestoneModel.aggregate(COUNT_AND_LATEST),
  ]);
  return JSON.stringify([cards[0], rules[0], bestOf[0], milestones[0]]);
}

// Re-reads the fingerprint at most once per TTL_MS (or always, with force);
// concurrent callers share one query.
async function checkFingerprint(force = false): Promise<string> {
  if (!force && currentFp && Date.now() - fpCheckedAt < TTL_MS) return currentFp;
  if (fpInflight) return fpInflight;
  fpInflight = readFingerprint()
    .then((fp) => {
      currentFp = fp;
      fpCheckedAt = Date.now();
      return fp;
    })
    .finally(() => {
      fpInflight = null;
    });
  return fpInflight;
}

// Data loaded under `fp` at `loadedAt` is still good iff Mongo hasn't changed
// since and it isn't past the backstop age.
function isCurrent(fp: string | null, loadedAt: number): boolean {
  return fp !== null && fp === currentFp && Date.now() - loadedAt < MAX_AGE_MS;
}

interface Snapshot {
  cards: MockCard[];
  bestOf: MockBestOf[];
  milestonesBySlug: Map<string, MockMilestone[]>;
}

let snapshot: Snapshot | null = null;
let fetchedAt = 0;
let snapshotFp: string | null = null; // fingerprint the snapshot was loaded under
let inflight: Promise<void> | null = null;

// Rules are cached SEPARATELY from the snapshot, keyed by category, because
// they dwarf everything else: ~81k active rules (~62 MB) against ~14 MB for
// cards + bestOf + milestones combined. Hydrating them eagerly made every cold
// request pay for the whole catalogue even though each engine reads only its
// own handful of categories (travel reads none at all). Keyed by category so a
// food request never pulls the 41k offline/online_shopping rules.
const rulesByCategory = new Map<string, MockRule[]>();
const rulesFetchedAt = new Map<string, number>();
const rulesFp = new Map<string, string>(); // fingerprint each category loaded under
const rulesInflight = new Map<string, Promise<MockRule[]>>();

// The categories each engine can score. Derived from the CATEGORIES.* constants
// each engine references; every engine filters rules with `r.category === X`,
// so fetching exactly these categories is equivalent to filtering the full
// catalogue — not an approximation.
//
// `travel` is absent deliberately: recommendTravelCard/-Advanced take no rules
// argument at all, scoring purely off the CardBestOf precompute.
export const ENGINE_CATEGORIES = {
  food: ["online_food_dining", "offline_food_dining"],
  shopping: [
    "online_shopping",
    "offline_shopping",
    "offline_food_dining",
    // Grocery rules live under `groceries_supermarkets`; the legacy `grocery`
    // id carries none. Both are loaded so cap groups keyed off the legacy id
    // still resolve.
    "grocery",
    "groceries_supermarkets",
    "fuel",
    // The utility bucket scores `utility_bills`, which is where the rule data
    // lives; `utilities` is kept because cap groups still key off it, but it
    // carries no rules of its own.
    "utilities",
    "utility_bills",
  ],
  allrounder: [
    "flights",
    "hotels",
    "forex",
    "online_food_dining",
    "offline_food_dining",
    "online_shopping",
    "grocery",
    "groceries_supermarkets",
    "fuel",
    // The utility bucket scores `utility_bills`, which is where the rule data
    // lives; `utilities` is kept because the bucket's cap groups still key off
    // it, but it carries no rules of its own.
    "utilities",
    "utility_bills",
    "rent",
    "insurance",
    // Fees/taxes rules live under `taxes`; `fees_taxes` carries none.
    "fees_taxes",
    "taxes",
    "other",
  ],
} as const;

export type EngineName = keyof typeof ENGINE_CATEGORIES;

const RULE_SELECT =
  "ruleKey cardSlug category merchant reward caps shared_cap_group voucher_shared_cap_group fuel_surcharge_applicable max_fuel_transaction_limit redemption_mode voucher_validity_in_months gv_coins_percentage valid_from valid_until is_active";

function categoryIsCurrent(category: string): boolean {
  return (
    rulesByCategory.has(category) &&
    isCurrent(rulesFp.get(category) ?? null, rulesFetchedAt.get(category) ?? 0)
  );
}

// Fetch (and memoise) every active rule in one category. Callers must have run
// checkFingerprint() first so `currentFp` is fresh. Concurrent callers for the
// same category share a single query.
async function loadCategory(category: string): Promise<MockRule[]> {
  const cached = rulesByCategory.get(category);
  if (cached && categoryIsCurrent(category)) return cached;

  const existing = rulesInflight.get(category);
  if (existing) return existing;

  const p = (async () => {
    // Record the fingerprint BEFORE reading, so a write landing mid-read makes
    // the next check see a mismatch and reload, rather than masking it.
    const fp = currentFp;
    const gen = generation;
    await dbConnect();
    const docs = await CardRuleModel.find({ category, is_active: true })
      .select(RULE_SELECT)
      .lean<LeanRule[]>();
    const mapped = docs.map(toMockRule);
    rulesByCategory.set(category, mapped);
    rulesFetchedAt.set(category, gen === generation ? Date.now() : 0);
    if (fp) rulesFp.set(category, fp);
    else rulesFp.delete(category);
    return mapped;
  })().finally(() => {
    rulesInflight.delete(category);
  });

  rulesInflight.set(category, p);
  return p;
}

type LeanCard = Omit<CardDoc, keyof Document> & Record<string, unknown>;
type LeanRule = Omit<CardRuleDoc, keyof Document> & Record<string, unknown>;
type LeanBestOf = Omit<CardBestOfDoc, keyof Document> & Record<string, unknown>;
type LeanMilestone = Omit<CardMilestoneDoc, keyof Document> &
  Record<string, unknown>;

export function toMockCard(doc: LeanCard): MockCard {
  return {
    _id: doc.slug as string,
    name: doc.name as string,
    slug: doc.slug as string,
    bankId: doc.bankName as string,
    network: doc.network as MockCard["network"],
    eligibility: doc.eligibility as MockCard["eligibility"],
    fees: doc.fees as MockCard["fees"],
    forex_markup_percentage: doc.forex_markup_percentage as number,
    rewards: doc.rewards as MockCard["rewards"],
    categories: doc.categories as MockCard["categories"],
    welcome_benefit: doc.welcome_benefit as MockCard["welcome_benefit"],
    lounge: doc.lounge as MockCard["lounge"],
    ideal_for: doc.ideal_for as string[],
    not_ideal_for: doc.not_ideal_for as string[],
    is_active: doc.is_active as boolean,
    invitation_only: (doc.invitation_only as boolean) ?? false,
    // Undefined (card predates the field) stays undefined so the eligibility
    // filter can treat it as unrestricted rather than as an explicit `false`.
    is_recommendable: doc.is_recommendable as boolean | undefined,
    eligible_employment_type:
      doc.eligible_employment_type as MockCard["eligible_employment_type"],
    excluded_categories:
      doc.excluded_categories as MockCard["excluded_categories"],
    transfer_partners:
      (doc.transfer_partners as MockCard["transfer_partners"]) ?? null,
  };
}

function toMockRule(doc: LeanRule): MockRule {
  return {
    _id: doc.ruleKey as string,
    cardId: doc.cardSlug as string,
    category: doc.category as MockRule["category"],
    merchant: doc.merchant as MockRule["merchant"],
    reward: doc.reward as MockRule["reward"],
    caps: toRuleCaps(doc.caps),
    shared_cap_group: toSharedCapGroup(doc.shared_cap_group),
    voucher_shared_cap_group: toSharedCapGroup(doc.voucher_shared_cap_group),
    fuel_surcharge_applicable: (doc.fuel_surcharge_applicable as number) ?? 0,
    max_fuel_transaction_limit: (doc.max_fuel_transaction_limit as number) ?? 0,
    redemption_mode:
      (doc.redemption_mode as MockRule["redemption_mode"]) ?? "both",
    voucher_validity_in_months:
      (doc.voucher_validity_in_months as number | null) ?? null,
    gv_coins_percentage: (doc.gv_coins_percentage as number) ?? 0,
    valid_from: doc.valid_from as Date,
    valid_until: doc.valid_until as Date | null,
    is_active: doc.is_active as boolean,
  };
}

async function hydrate(): Promise<void> {
  // Fingerprint first (see loadCategory): a write during the read below then
  // shows up as a mismatch on the next check instead of being masked.
  const gen = generation;
  const fp = await checkFingerprint(true);

  const [cardDocs, bestOfDocs, milestoneDocs] = await Promise.all([
    CardAdvisorModel.find({ is_active: true })
      .select(
        "name slug bankName bankId network eligibility fees forex_markup_percentage rewards categories welcome_benefit lounge ideal_for not_ideal_for is_active invitation_only is_recommendable eligible_employment_type excluded_categories rulesVersion",
      )
      .lean<LeanCard[]>(),
    CardBestOfModel.find({})
      .select("cardSlug category rulesVersion payload")
      .lean<LeanBestOf[]>(),
    CardMilestoneModel.find({ is_active: true })
      .select(
        "milestoneKey cardSlug milestone_type milestone_period spend_threshold_inr tier_order mutual_exclusivity_group benefit_type benefit_value_inr",
      )
      .lean<LeanMilestone[]>(),
  ]);

  const cards = cardDocs.map(toMockCard);
  const bestOf = bestOfDocs.map((d) => d.payload as MockBestOf);

  // Staleness check (see CardDoc.rulesVersion): each card bumps rulesVersion on
  // any rule write, and recompute stamps that version into the bestOf payload.
  // A mismatch means the precompute cache lags the live rules — the engine would
  // silently score against stale returns. We keep serving (stale-but-close beats
  // dropping to base-rate-only), but warn loudly so it gets recomputed. Fix with
  // `npm run bestof:recompute` or POST /api/admin/advisor/recompute.
  const cardVersion = new Map(
    cardDocs.map((d) => [d.slug as string, (d.rulesVersion as number) ?? 1]),
  );
  const stale = bestOf.filter((b) => {
    const live = cardVersion.get(b.cardId);
    return live !== undefined && live !== b.rulesVersion;
  });
  if (stale.length > 0) {
    const sample = stale
      .slice(0, 10)
      .map(
        (b) =>
          `${b.cardId}/${b.category} (bestOf v${b.rulesVersion} != card v${cardVersion.get(b.cardId)})`,
      );
    console.warn(
      `[AdvisorCache] ${stale.length} stale CardBestOf payload(s); ` +
        `run 'npm run bestof:recompute'. e.g. ${sample.join(", ")}`,
    );
  }

  const milestonesBySlug = new Map<string, MockMilestone[]>();
  for (const d of milestoneDocs) {
    const m: MockMilestone = {
      milestoneKey: d.milestoneKey as string,
      cardSlug: d.cardSlug as string,
      milestone_type: (d.milestone_type as string | null) ?? null,
      milestone_period:
        (d.milestone_period as MockMilestone["milestone_period"]) ?? null,
      spend_threshold_inr: (d.spend_threshold_inr as number | null) ?? null,
      tier_order: (d.tier_order as number | null) ?? null,
      mutual_exclusivity_group:
        (d.mutual_exclusivity_group as string | null) ?? null,
      benefit_type: (d.benefit_type as MockMilestone["benefit_type"]) ?? null,
      benefit_value_inr: (d.benefit_value_inr as number | null) ?? null,
    };
    const list = milestonesBySlug.get(m.cardSlug);
    if (list) list.push(m);
    else milestonesBySlug.set(m.cardSlug, [m]);
  }

  snapshot = { cards, bestOf, milestonesBySlug };
  fetchedAt = gen === generation ? Date.now() : 0;
  snapshotFp = fp;
}

function hydrateOnce(): Promise<void> {
  if (!inflight) {
    inflight = hydrate().finally(() => {
      inflight = null;
    });
  }
  return inflight;
}

// Cheap fingerprint check; full hydrate only if Mongo changed or the snapshot
// hit the backstop age.
async function refreshIfChanged(): Promise<void> {
  await checkFingerprint();
  if (!isCurrent(snapshotFp, fetchedAt)) await hydrateOnce();
}

export const AdvisorCache = {
  // Cold cache: awaits a full hydrate. Warm cache: at most once per TTL_MS runs
  // the fingerprint check — in the background (stale-while-revalidate), or
  // awaited if the instance sat idle past STALE_GRACE_MS. A failed check or
  // reload on a warm cache keeps serving the existing snapshot.
  async ensureFresh(): Promise<void> {
    if (!snapshot) {
      await hydrateOnce();
      return;
    }

    if (Date.now() - fpCheckedAt < TTL_MS && isCurrent(snapshotFp, fetchedAt)) {
      return;
    }

    if (Date.now() - fpCheckedAt > STALE_GRACE_MS) {
      try {
        await refreshIfChanged();
      } catch (err) {
        console.error("[AdvisorCache] refresh failed, serving stale:", err);
      }
      return;
    }

    void refreshIfChanged().catch((err) => {
      console.error("[AdvisorCache] background refresh failed:", err);
    });
  },

  cards(): MockCard[] {
    return snapshot?.cards ?? [];
  },

  // Active rules across a set of categories, fetched concurrently and cached
  // per category. Replaces the old `rules()` accessor, which returned the
  // entire 62 MB catalogue from the snapshot.
  async rulesForCategories(categories: readonly string[]): Promise<MockRule[]> {
    const unique = [...new Set(categories)];
    await checkFingerprint();
    const groups = await Promise.all(unique.map(loadCategory));
    return groups.flat();
  },

  // Every rule an engine needs for one recommendation request. Each engine
  // scores a fixed, statically-known set of categories (see ENGINE_CATEGORIES),
  // so this is exact — not a heuristic subset.
  async rulesForEngine(engine: EngineName): Promise<MockRule[]> {
    return this.rulesForCategories(ENGINE_CATEGORIES[engine]);
  },

  bestOf(): MockBestOf[] {
    return snapshot?.bestOf ?? [];
  },

  milestonesBySlug(): Map<string, MockMilestone[]> {
    return snapshot?.milestonesBySlug ?? new Map();
  },

  // Resolve specific slugs, INCLUDING cards with is_active: false.
  //
  // The hydrated snapshot deliberately holds only active cards, because the
  // advisor recommends cards a user could apply for today. The spend optimizer
  // asks a different question — "which of the cards I already hold should I
  // swipe?" — and users hold discontinued cards (Axis Atlas, HDFC Diners Club
  // Black). Dropping those would silently shrink their wallet, so anything the
  // snapshot lacks is fetched straight from Mongo.
  async cardsBySlugIncludingInactive(slugs: string[]): Promise<MockCard[]> {
    if (slugs.length === 0) return [];
    const bySlug = new Map((snapshot?.cards ?? []).map((c) => [c._id, c]));
    const found = slugs.map((s) => bySlug.get(s)).filter(Boolean) as MockCard[];

    const missing = slugs.filter((s) => !bySlug.has(s));
    if (missing.length === 0) return found;

    await dbConnect();
    const docs = await CardAdvisorModel.find({ slug: { $in: missing } })
      .select(
        "name slug bankName bankId network eligibility fees forex_markup_percentage rewards categories welcome_benefit lounge ideal_for not_ideal_for is_active invitation_only is_recommendable eligible_employment_type excluded_categories rulesVersion",
      )
      .lean<LeanCard[]>();

    // Catalogue-only cards (prod rows with no advisor data) have no `rewards`,
    // and every scorer reads `rewards.base_reward_rate`. Leave them out so the
    // caller reports them as unsupported instead of failing the whole wallet.
    return [...found, ...docs.filter((d) => d.rewards).map(toMockCard)];
  },

  // ── Narrow, on-demand reads for the spend optimizer ────────────────────────
  //
  // The full hydrate pulls ~81k rules (~71 MB) and ~6.5k bestOf payloads
  // (~13 MB). That is a reasonable one-off for the advisor, which scores every
  // card in the catalogue, but ruinous for the spend optimizer, which touches
  // only the handful of cards in one wallet and one category — a cold start was
  // costing minutes. These read exactly that slice instead.

  /** CardBestOf payloads for specific cards in ONE category. */
  async bestOfForCards(
    cardSlugs: string[],
    category: string,
  ): Promise<MockBestOf[]> {
    if (cardSlugs.length === 0) return [];
    // Serve from the snapshot when it is already warm — no query needed.
    if (snapshot) {
      return snapshot.bestOf.filter(
        (b) => b.category === category && cardSlugs.includes(b.cardId),
      );
    }
    await dbConnect();
    const docs = await CardBestOfModel.find({
      cardSlug: { $in: cardSlugs },
      category,
    })
      .select("payload")
      .lean<LeanBestOf[]>();
    return docs.map((d) => d.payload as MockBestOf);
  },

  /** Active rules for specific cards in ONE category. */
  async rulesForCards(
    cardSlugs: string[],
    category: string,
  ): Promise<MockRule[]> {
    if (cardSlugs.length === 0) return [];
    // Reuse the category cache when it is already warm; otherwise query just
    // these cards rather than warming the whole category for a few slugs.
    await checkFingerprint();
    const cached = rulesByCategory.get(category);
    if (cached && categoryIsCurrent(category)) {
      const wanted = new Set(cardSlugs);
      return cached.filter((r) => wanted.has(r.cardId));
    }
    await dbConnect();
    const docs = await CardRuleModel.find({
      cardSlug: { $in: cardSlugs },
      category,
      is_active: true,
    })
      .select(RULE_SELECT)
      .lean<LeanRule[]>();
    return docs.map(toMockRule);
  },

  /**
   * Engine categories this merchant has active rules in.
   *
   * Lets the UI stop asking for a category when a merchant is unambiguous
   * (~63% of merchants) and, when it isn't, offer only that merchant's real
   * options instead of the full category list.
   */
  async categoriesForMerchant(merchantSlug: string): Promise<string[]> {
    await dbConnect();
    const cats = await CardRuleModel.distinct("category", {
      merchant: merchantSlug,
      is_active: true,
    });
    return cats as unknown as string[];
  },

  /** Whether any active rule uses this merchant slug — a cheap existence check. */
  async merchantExists(merchantSlug: string): Promise<boolean> {
    await dbConnect();
    const n = await CardRuleModel.countDocuments({
      merchant: merchantSlug,
      is_active: true,
    }).limit(1);
    return n > 0;
  },

  // Force invalidate (e.g. immediately after an admin write in the same
  // process): this instance reloads snapshot and rules on next use. Other
  // instances see the write via the fingerprint within TTL_MS.
  invalidate(): void {
    generation++;
    fetchedAt = 0;
    fpCheckedAt = 0;
    rulesFetchedAt.clear();
  },
};
