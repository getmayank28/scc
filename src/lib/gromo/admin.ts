import { Types } from "mongoose";
import Card from "@/models/Card";
import PartnerCard from "@/models/PartnerCard";
import type { GroMoAction, GroMoActionResult } from "@/types/gromo";
import { prepareTemplate } from "./link";

/**
 * Admin changes to GroMo entries. GroMo has no catalogue API, so these rows
 * exist only because an admin added them: one per card of ours (`partnerCardId`
 * is our card slug), confirmed by construction, always "active and paying".
 *
 * GroMo rotates its links (`_02` → `_03`), so changing an entry's link keeps it
 * on; pointing it at a different card switches it off, like CashKaro's "set".
 */

const NAME_MAX = 120;

const isDup = (err: unknown) => (err as { code?: number })?.code === 11000;
const DUP_ERROR = "GroMo already has an entry for this card; edit that one instead";

export async function applyGroMoAction(
  a: GroMoAction,
  admin: string,
): Promise<GroMoActionResult> {
  if (a.action === "save") return save(a, admin);

  if (!Types.ObjectId.isValid(a.id)) return { ok: false, error: "Not found" };
  if (a.action === "delete") {
    const res = await PartnerCard.deleteOne({ _id: a.id, partner: "gromo" });
    return res.deletedCount ? { ok: true, id: a.id } : { ok: false, error: "Not found" };
  }

  const doc = await PartnerCard.findOne({ _id: a.id, partner: "gromo" });
  if (!doc) return { ok: false, error: "Not found" };
  if (a.action === "enable") {
    if (!(await Card.exists({ slug: doc.cardSlug, is_active: { $ne: false } }))) {
      return { ok: false, error: `Our card "${doc.cardSlug}" is gone or switched off` };
    }
    doc.enabled = true;
    doc.disabledReason = null;
  } else {
    doc.enabled = false;
    doc.disabledReason = `Switched off by ${admin}`;
  }
  doc.reviewedBy = admin;
  doc.reviewedAt = new Date();
  await doc.save();
  return { ok: true, id: a.id };
}

async function save(
  a: Extract<GroMoAction, { action: "save" }>,
  admin: string,
): Promise<GroMoActionResult> {
  const cardSlug = a.cardSlug.trim();
  const card = await Card.findOne({ slug: cardSlug, is_active: { $ne: false } }, "name").lean<{
    name?: string;
  } | null>();
  if (!card) return { ok: false, error: `No active card with slug "${cardSlug}"` };
  // Optional label (e.g. GroMo's "Uni GoldX Credit Card_03"); our card's name otherwise.
  const name = a.name?.trim() || card.name || cardSlug;
  if (name.length > NAME_MAX) {
    return { ok: false, error: `Keep the label under ${NAME_MAX} characters` };
  }
  const prepared = prepareTemplate(a.link);
  if (!prepared.ok) return prepared;

  const now = new Date();
  const fields = {
    name,
    cardSlug,
    partnerCardId: cardSlug,
    linkTemplate: prepared.template,
    raw: { link: a.link.trim() },
    reviewedBy: admin,
    reviewedAt: now,
    lastSeenAt: now,
  };

  try {
    if (!a.id) {
      const doc = await PartnerCard.create({
        ...fields,
        partner: "gromo",
        bankName: null,
        match: "confirmed",
        candidates: [],
        campaignId: null,
        partnerActive: true,
        commissionable: true,
        enabled: false,
      });
      return { ok: true, id: String(doc._id) };
    }

    if (!Types.ObjectId.isValid(a.id)) return { ok: false, error: "Not found" };
    const doc = await PartnerCard.findOne({ _id: a.id, partner: "gromo" });
    if (!doc) return { ok: false, error: "Not found" };
    if (doc.enabled && doc.cardSlug !== cardSlug) {
      doc.enabled = false;
      doc.disabledReason = `Re-pointed to another card by ${admin}; switch it on again to route`;
    }
    doc.set(fields);
    await doc.save();
    return { ok: true, id: a.id };
  } catch (err) {
    if (isDup(err)) return { ok: false, error: DUP_ERROR };
    throw err;
  }
}
