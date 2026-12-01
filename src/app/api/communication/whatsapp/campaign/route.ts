import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/utils/dbConnet";
import { forbidden, requireAdmin } from "@/lib/admin/requireAdmin";
import { Waitlist } from "@/models/Waitlist";
import WhatsAppMessage from "@/models/WhatsAppMessage";
import WhatsAppTemplate, { type IWhatsAppTemplate } from "@/models/WhatsAppTemplate";
import { toWa } from "@/lib/whatsapp/phone";
import { checkSend, type TemplateCategory } from "@/lib/whatsapp/policy";
import { sendTemplate } from "@/lib/whatsapp/send";
import { ensureFreshTemplates, sendable } from "@/lib/whatsapp/templates";
import { renderTemplate } from "@/types/whatsappInbox";

/**
 * POST /api/communication/whatsapp/campaign  (admin only)
 *
 * Sends WhatsApp template messages to waitlist users in batches.
 * Each batch can use a different template.
 *
 * Body:
 * {
 *   batches: [
 *     { templateId: "uuid-a", limit: 150 },
 *     { templateId: "uuid-b", limit: 100, excludeIfSentTemplateIds: ["uuid-a"] },
 *   ]
 * }
 *
 * Users who were already sent the batch's template (or any template in
 * `excludeIfSentTemplateIds`), or were assigned to an earlier batch in this
 * request, are skipped. The template gets the user's first name as its only
 * param ("there" when unknown).
 *
 * Every send goes through the same rules as an admin send
 * (lib/whatsapp/policy.ts): the template must be synced and approved, and the
 * number needs a FiSense account with consent, no STOP, and room under the
 * marketing cap. Waitlist entries that fail a rule are reported as `skipped`
 * with the reason and don't use up the batch's limit.
 */

type BatchConfig = {
  templateId: string;
  limit: number;
  excludeIfSentTemplateIds?: string[];
};

type SendResult = {
  destination: string;
  templateId: string;
  batch: number;
  messageId?: string;
  status: "sent" | "failed" | "skipped";
  reason?: string;
  error?: string;
};

const firstNameOf = (u: { fullName?: string }) => u.fullName?.trim().split(/\s+/)[0] || "there";

export async function POST(req: NextRequest) {
  if (!(await requireAdmin())) return forbidden();

  try {
    const { batches } = (await req.json()) as { batches: BatchConfig[] };

    if (!batches || !Array.isArray(batches) || batches.length === 0) {
      return NextResponse.json({ message: "batches array is required" }, { status: 400 });
    }

    await dbConnect();

    const fresh = await ensureFreshTemplates();
    if (!fresh.ok) return NextResponse.json({ message: fresh.message }, { status: 503 });

    // Every batch's template must be synced, sendable and take exactly one param (the first name).
    const templates = new Map<string, IWhatsAppTemplate>();
    for (const b of batches) {
      const t = await WhatsAppTemplate.findOne({ templateId: b.templateId }).lean<IWhatsAppTemplate | null>();
      if (!t) {
        return NextResponse.json(
          { message: `Template ${b.templateId} isn't synced. Sync templates in the admin first.` },
          { status: 400 },
        );
      }
      if (!sendable(t)) {
        return NextResponse.json(
          {
            message: t.unsupportedReason
              ? `${t.elementName} can't be sent yet (${t.unsupportedReason}).`
              : `${t.elementName} can't be sent (${t.status.toLowerCase()}, ${t.category}).`,
          },
          { status: 400 },
        );
      }
      if (t.paramCount !== 1) {
        return NextResponse.json(
          { message: `${t.elementName} takes ${t.paramCount} variables; campaign templates take exactly one (first name).` },
          { status: 400 },
        );
      }
      templates.set(b.templateId, t);
    }

    const waitlistUsers = await Waitlist.find({ mobile: { $exists: true, $nin: [null, ""] } })
      .sort({ createdAt: 1 })
      .lean<{ mobile: string; fullName?: string }[]>();

    if (waitlistUsers.length === 0) {
      return NextResponse.json({ message: "No waitlist users with mobile numbers found" }, { status: 404 });
    }

    const users = waitlistUsers.map((u) => ({ ...u, phone: toWa(u.mobile) }));
    const allPhones = users.map((u) => u.phone);
    const results: SendResult[] = [];
    const assignedInThisRun = new Set<string>();

    for (let batchIdx = 0; batchIdx < batches.length; batchIdx++) {
      const batch = batches[batchIdx];
      const template = templates.get(batch.templateId)!;
      const category = template.category as TemplateCategory;

      const excludeTemplateIds = Array.from(
        new Set([batch.templateId, ...(batch.excludeIfSentTemplateIds ?? [])]),
      );
      // Older rows only have `destination`; newer ones have `phone`.
      const alreadySent = await WhatsAppMessage.find({
        direction: "outbound",
        templateId: { $in: excludeTemplateIds },
        status: { $ne: "failed" },
        $or: [{ phone: { $in: allPhones } }, { destination: { $in: allPhones } }],
      })
        .select("phone destination")
        .lean<{ phone?: string; destination?: string }[]>();
      const alreadySentSet = new Set(alreadySent.flatMap((d) => [d.phone, d.destination]).filter(Boolean));

      let sentInBatch = 0;
      for (const user of users) {
        if (sentInBatch >= batch.limit) break;
        if (alreadySentSet.has(user.phone) || assignedInThisRun.has(user.phone)) continue;

        const base = { destination: user.phone, templateId: batch.templateId, batch: batchIdx + 1 };
        const policy = await checkSend(user.phone, { kind: "template", category });
        if (!policy.ok) {
          // Not reserved: a later batch with another category may still reach them.
          results.push({ ...base, status: "skipped", reason: policy.reason });
          continue;
        }
        assignedInThisRun.add(user.phone);

        const params = [firstNameOf(user)];
        const result = await sendTemplate({
          phoneNumber: user.phone,
          templateId: template.templateId,
          params,
          category: category === "marketing" ? "marketing" : "utility",
          origin: "campaign",
          text: renderTemplate(template.body, params),
        });
        sentInBatch++;
        results.push(
          result.ok
            ? { ...base, status: "sent", messageId: result.messageId }
            : { ...base, status: "failed", error: result.error },
        );

        await new Promise((r) => setTimeout(r, 300));
      }
    }

    const count = (status: SendResult["status"], batch?: number) =>
      results.filter((r) => r.status === status && (batch === undefined || r.batch === batch)).length;

    const summary = {
      totalWaitlistUsers: waitlistUsers.length,
      totalMessagesSent: count("sent"),
      totalFailed: count("failed"),
      totalSkipped: count("skipped"),
      skippedReasons: results
        .filter((r) => r.status === "skipped")
        .reduce<Record<string, number>>((acc, r) => ({ ...acc, [r.reason!]: (acc[r.reason!] ?? 0) + 1 }), {}),
      batchBreakdown: batches.map((b, i) => ({
        batch: i + 1,
        templateId: b.templateId,
        requested: b.limit,
        sent: count("sent", i + 1),
        failed: count("failed", i + 1),
        skipped: count("skipped", i + 1),
      })),
    };

    return NextResponse.json({ summary, results });
  } catch (error) {
    console.error("[whatsapp-campaign] error:", error);
    return NextResponse.json({ message: "Campaign failed" }, { status: 500 });
  }
}
