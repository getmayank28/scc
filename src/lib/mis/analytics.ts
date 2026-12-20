import type { Types } from "mongoose";
import { APPLICATION_STAGES, type PartnerApplicationProps } from "@/models/PartnerApplication";
import type { ServerEvent } from "@/lib/analytics/server";

/**
 * Card-application funnel events for Amplitude, built from what the MIS says
 * an application reached. The funnel itself is a chart in Amplitude:
 *
 *   card_application.redirected            (from /api/out, at click time)
 *   card_application.<stage>               (one per common stage reached)
 *   card_application.rejected              (with reason, category, stage)
 *
 * Only applications matched to a signed-in user's click are sent; Amplitude
 * needs a user, and an unmatched row has none.
 *
 * Times: the MIS only has dates, and a stage dated the click's own day would
 * otherwise sort before the click. Each event is stamped with its stage date,
 * but never earlier than one second after the event before it (the click
 * first), so the funnel order always holds.
 */

export const APPLICATION_EVENT = "card_application";
const DAY_MS = 24 * 60 * 60 * 1000;

/** Our click as the import knows it. */
export interface ClickContext {
  userId: string;
  cardSlug: string | null;
  surface: string | null;
  createdAt: Date;
}

type App = Pick<
  PartnerApplicationProps,
  | "partner"
  | "brand"
  | "externalId"
  | "stageDates"
  | "outcome"
  | "rejectReason"
  | "rejectCategory"
  | "rejectedAtStage"
  | "lastStatusAt"
  | "analyticsSent"
> & { clickId: Types.ObjectId | string };

export interface PendingEvent extends ServerEvent {
  /** What goes into `analyticsSent` once Amplitude accepts it. */
  key: string;
}

/** Events this application should have sent that it hasn't yet, in funnel order. */
export function pendingApplicationEvents(app: App, click: ClickContext): PendingEvent[] {
  if (!click.userId || click.userId === "anon") return [];
  const sent = new Set(app.analyticsSent ?? []);
  const clickTime = click.createdAt.getTime();
  const clickId = String(app.clickId);
  const base = {
    partner: app.partner,
    bank: app.brand,
    network: app.partner,
    card_slug: click.cardSlug,
    surface: click.surface,
    click_id: clickId,
    application_id: app.externalId,
  };

  const out: PendingEvent[] = [];
  let last = clickTime;
  const stamp = (date: Date | null | undefined) => {
    last = Math.max(date?.getTime() ?? 0, last + 1000);
    return last;
  };
  const daysSinceClick = (t: number) => Math.max(0, Math.floor((t - clickTime) / DAY_MS));

  // Stamp every reached stage, even ones sent before, so later ones keep their order.
  for (const stage of APPLICATION_STAGES) {
    const date = app.stageDates?.[stage];
    if (!date) continue;
    const time = stamp(date);
    if (sent.has(stage)) continue;
    out.push({
      key: stage,
      name: `${APPLICATION_EVENT}.${stage}`,
      userId: click.userId,
      time,
      insertId: `${app.partner}:${app.brand}:${app.externalId}:${stage}`,
      properties: { ...base, stage, days_since_click: daysSinceClick(time) },
    });
  }

  if (app.outcome === "rejected" && !sent.has("rejected")) {
    const time = stamp(app.lastStatusAt);
    out.push({
      key: "rejected",
      name: `${APPLICATION_EVENT}.rejected`,
      userId: click.userId,
      time,
      insertId: `${app.partner}:${app.brand}:${app.externalId}:rejected`,
      properties: {
        ...base,
        rejected_at_stage: app.rejectedAtStage,
        reject_reason: app.rejectReason,
        reject_category: app.rejectCategory,
        days_since_click: daysSinceClick(time),
      },
    });
  }
  return out;
}
