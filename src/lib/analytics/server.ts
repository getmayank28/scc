import { flush, init, track } from "@amplitude/analytics-node";

/**
 * Server-side Amplitude, for funnel steps that happen without the user's
 * browser (a bank approving a card arrives through the Cuelinks webhook, or
 * in CashKaro's daily MIS). Same project as the browser SDK, and `user_id` is
 * the same Mongo user id AnalyticsIdentifier sets, so server and browser
 * events join per user.
 *
 * Never throws: analytics must not fail a webhook or an import.
 */

let ready = false;

export interface ServerEvent {
  name: string;
  userId: string;
  properties: Record<string, unknown>;
  /** When it happened (ms since epoch); defaults to now. Backdated stage events need this. */
  time?: number;
  /** Amplitude drops a second event with the same insert id (within 7 days). */
  insertId?: string;
}

function ensureInit(): boolean {
  const apiKey = process.env.AMPLITUDE_API_KEY ?? process.env.NEXT_PUBLIC_AMPLITUDE_API_KEY;
  if (!apiKey) return false;
  if (!ready) {
    // AMPLITUDE_SERVER_URL: an EU-region project, or a local stub in tests.
    const serverUrl = process.env.AMPLITUDE_SERVER_URL;
    init(apiKey, {
      logLevel: 0,
      // Defaults (12 retries, each waiting for the 10s flush interval) hold a
      // request for minutes during an Amplitude outage, past the 60s serverless
      // limit. We always flush explicitly, so retry fast and give up early;
      // MIS events are retried on the next import anyway.
      flushMaxRetries: 3,
      flushIntervalMillis: 1000,
      ...(serverUrl ? { serverUrl } : {}),
    });
    ready = true;
  }
  return true;
}

/**
 * Sends a batch in one flush and reports, per event, whether Amplitude
 * accepted it — callers that record "already sent" should only record those.
 * All false when Amplitude isn't configured or the send fails.
 */
export async function trackServerEvents(events: ServerEvent[]): Promise<boolean[]> {
  if (!events.length) return [];
  if (!ensureInit()) return events.map(() => false);
  try {
    const pending = events.map((e) =>
      track(
        e.name,
        { ...e.properties, environment: process.env.NODE_ENV },
        { user_id: e.userId, time: e.time, insert_id: e.insertId },
      ),
    );
    // Serverless: the instance may freeze right after the response, so send now.
    await flush().promise;
    const results = await Promise.all(pending.map((p) => p.promise));
    return results.map((r) => r.code >= 200 && r.code < 300);
  } catch (err) {
    console.error("[analytics/server] batch track failed", events.length, err);
    return events.map(() => false);
  }
}

export async function trackServerEvent(
  eventName: string,
  userId: string,
  properties: Record<string, unknown>,
  options: Pick<ServerEvent, "time" | "insertId"> = {},
): Promise<void> {
  await trackServerEvents([{ name: eventName, userId, properties, ...options }]);
}
