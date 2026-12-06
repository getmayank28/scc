/**
 * Server-side client for the CashKaro (Great.Cards / BankKaro) partner API.
 * We only use the card catalogue: each card's tracking link (`network_url`)
 * and whether CashKaro currently pays for it. Their ranking, calculator and
 * eligibility endpoints are deliberately unused — rankings stay ours.
 *
 * Not `server-only`, so `scripts/*.ts` can import it under tsx; the key and
 * secret are non-public env vars, so a client bundle never sees them. The
 * token is server-to-server only (CashKaro: never call /token from a browser).
 *
 * Env: CASHKARO_API_KEY, CASHKARO_PARTNER_SECRET, and optionally
 * CASHKARO_BASE_URL (defaults to production).
 */

const DEFAULT_BASE_URL = "https://platform.bankkaro.com/partner";
// Their UAT can take up to 30s per call; production answers in about a second.
const TIMEOUT_MS = 30_000;
// Tokens last an hour; refresh a little early.
const TOKEN_TTL_MS = 50 * 60 * 1000;

/** One catalogue card, reduced to what the sync stores. */
export interface CatalogueCard {
  partnerCardId: string;
  name: string;
  bankId: number | null;
  bankName: string | null;
  linkTemplate: string;
  campaignId: number | null;
  active: boolean;
  commissionable: boolean;
  /** Small subset of their record, for debugging and payout comparisons. */
  raw: Record<string, unknown>;
}

interface Envelope<T> {
  status?: string;
  message?: string;
  data?: T;
}

interface ApiCard {
  id?: number;
  card_alias?: string | null;
  name?: string | null;
  bank_id?: number | null;
  status?: boolean;
  commissionable?: boolean;
  network_url?: string | null;
  [key: string]: unknown;
}

interface ApiBank {
  id: number;
  name?: string | null;
}

// Fields copied into `raw`. Not their content (FAQs, images, SEO copy), which
// we never use and which makes the full record ~12 KB per card.
const RAW_FIELDS = [
  "id",
  "card_alias",
  "name",
  "bank_id",
  "status",
  "commissionable",
  "partner_status",
  "sourceable",
  "network_url",
  "affise_campaign_id",
  "commission",
  "commission_type",
  "card_type",
  "employment_type",
  "updatedAt",
] as const;

export class CashKaroError extends Error {
  constructor(
    message: string,
    /** HTTP status when CashKaro answered; undefined for network/timeout failures. */
    readonly status?: number,
  ) {
    super(message);
  }
}

/**
 * The caller's deadline ran out (before a call, or a call cut short by it).
 * Not a CashKaro fault: the cron records the step as skipped, not failed.
 */
export class CashKaroOutOfTime extends CashKaroError {}

/** False where the CashKaro env vars aren't set (e.g. before keys are provisioned). */
export function isCashKaroConfigured(): boolean {
  return !!process.env.CASHKARO_API_KEY && !!process.env.CASHKARO_PARTNER_SECRET;
}

function config() {
  const apiKey = process.env.CASHKARO_API_KEY;
  const secret = process.env.CASHKARO_PARTNER_SECRET;
  if (!apiKey || !secret) {
    throw new CashKaroError("CASHKARO_API_KEY and CASHKARO_PARTNER_SECRET must be set");
  }
  const baseUrl = (process.env.CASHKARO_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, "");
  return { apiKey, secret, baseUrl };
}

/** Absolute time (ms) the caller must be done by; each request's timeout shrinks to fit. */
type Deadline = number | undefined;

async function call<T>(path: string, init: RequestInit, deadline: Deadline): Promise<T> {
  const { baseUrl } = config();
  const timeout = deadline ? Math.min(TIMEOUT_MS, deadline - Date.now()) : TIMEOUT_MS;
  if (timeout < 1000) throw new CashKaroOutOfTime(`${path}: out of time before calling CashKaro`);
  let res: Response;
  try {
    res = await fetch(`${baseUrl}${path}`, {
      ...init,
      signal: AbortSignal.timeout(timeout),
      cache: "no-store",
    });
  } catch (err) {
    // Cut short by the caller's deadline rather than CashKaro's own 30s budget.
    if ((err as Error)?.name === "TimeoutError" && timeout < TIMEOUT_MS) {
      throw new CashKaroOutOfTime(`${path}: ran out of time waiting for CashKaro`);
    }
    throw new CashKaroError(`${path}: request failed (${String(err)})`);
  }
  const body = (await res.json().catch(() => null)) as Envelope<T> | null;
  if (!res.ok || !body || body.status !== "success" || body.data === undefined) {
    throw new CashKaroError(
      `${path}: HTTP ${res.status}${body?.message ? ` — ${body.message}` : ""}`,
      res.status,
    );
  }
  return body.data;
}

let cachedToken: { value: string; expiresAt: number } | null = null;
// Shared so parallel calls on a cold cache ask for one token, not one each.
let tokenInFlight: Promise<string> | null = null;

function token(deadline: Deadline): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now()) return Promise.resolve(cachedToken.value);
  tokenInFlight ??= (async () => {
    try {
      const { apiKey, secret } = config();
      const data = await call<{ jwttoken?: string }>(
        "/token",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "partner-token": secret },
          body: JSON.stringify({ "x-api-key": apiKey }),
        },
        deadline,
      );
      if (!data.jwttoken) throw new CashKaroError("/token: no jwttoken in response");
      cachedToken = { value: data.jwttoken, expiresAt: Date.now() + TOKEN_TTL_MS };
      return data.jwttoken;
    } finally {
      tokenInFlight = null;
    }
  })();
  return tokenInFlight;
}

async function authed<T>(path: string, deadline: Deadline): Promise<T> {
  const get = async () =>
    call<T>(path, { method: "GET", headers: { "partner-token": await token(deadline) } }, deadline);
  try {
    return await get();
  } catch (err) {
    // CashKaro revoked or rotated the token before our 50 minutes were up:
    // drop it and try once with a fresh one.
    if (err instanceof CashKaroError && (err.status === 401 || err.status === 403)) {
      cachedToken = null;
      return get();
    }
    throw err;
  }
}

/** `campaign_id=299` from a tracking link; null when missing or literally "null". */
export function campaignIdOf(link: string): number | null {
  const m = /[?&]campaign_id=(\d+)/.exec(link);
  return m ? Number(m[1]) : null;
}

/**
 * Every card in CashKaro's catalogue with its bank name. Throws on any API
 * failure, or once `deadline` (ms since epoch) leaves too little time.
 */
export async function fetchCatalogue(opts: { deadline?: number } = {}): Promise<CatalogueCard[]> {
  const [cards, bundle] = await Promise.all([
    authed<ApiCard[]>("/cardgenius/cards", opts.deadline),
    authed<{ bank_data?: ApiBank[] }>("/cardgenius/init-bundle", opts.deadline),
  ]);
  if (!Array.isArray(cards)) throw new CashKaroError("/cardgenius/cards: data is not a list");
  // A bank with no name just leaves its cards' bank blank; it mustn't stop the sync.
  const banks = new Map<number, string>();
  for (const b of bundle.bank_data ?? []) {
    const name = typeof b?.name === "string" ? b.name.trim() : "";
    if (name) banks.set(b.id, name);
  }

  const out: CatalogueCard[] = [];
  for (const c of cards) {
    const alias = c.card_alias?.trim();
    // Their links ship with a trailing space.
    const link = c.network_url?.trim();
    if (!alias || !link) continue;
    out.push({
      partnerCardId: alias,
      name: c.name?.trim() || alias,
      bankId: c.bank_id ?? null,
      bankName: c.bank_id != null ? (banks.get(c.bank_id) ?? null) : null,
      linkTemplate: link,
      campaignId: campaignIdOf(link),
      active: c.status === true,
      commissionable: c.commissionable === true,
      raw: Object.fromEntries(RAW_FIELDS.filter((f) => f in c).map((f) => [f, c[f]])),
    });
  }
  return out;
}
