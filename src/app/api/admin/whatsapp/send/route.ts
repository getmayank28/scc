import { z } from "zod";
import dbConnect from "@/lib/utils/dbConnet";
import { forbidden, requireAdmin } from "@/lib/admin/requireAdmin";
import { checkSend, type TemplateCategory } from "@/lib/whatsapp/policy";
import { sendTemplate, sendText, type SendResult } from "@/lib/whatsapp/send";
import { findUserIdByPhone } from "@/lib/whatsapp/conversation";
import { parsePhoneParam } from "@/lib/whatsapp/inbox";
import { ensureFreshTemplates, sendable } from "@/lib/whatsapp/templates";
import WhatsAppConversation from "@/models/WhatsAppConversation";
import WhatsAppTemplate, { type IWhatsAppTemplate } from "@/models/WhatsAppTemplate";
import { renderTemplate } from "@/types/whatsappInbox";

export const dynamic = "force-dynamic";

const Body = z.discriminatedUnion("kind", [
  z.object({
    phone: z.string(),
    kind: z.literal("text"),
    // WhatsApp's limit for a text message body.
    text: z.string().trim().min(1, "Message is empty").max(4096, "Message is over 4096 characters"),
  }),
  z.object({
    phone: z.string(),
    kind: z.literal("template"),
    templateId: z.string().min(1),
    // WhatsApp's limit for one template parameter.
    params: z.array(z.string().trim().max(1024, "A variable is over 1024 characters")),
  }),
]);

const refuse = (reason: string, message: string, status = 422) =>
  Response.json({ reason, message }, { status });

/**
 * POST /api/admin/whatsapp/send
 *   { phone, kind: "text", text }
 *   { phone, kind: "template", templateId, params }
 *
 * Sends as the signed-in admin. Refused with 422 + `reason` when policy says
 * no (window closed, no consent, opted out, marketing cap) or a template
 * variable is blank.
 */
export async function POST(req: Request) {
  const admin = await requireAdmin();
  if (!admin) return forbidden();

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ message: parsed.error.issues[0]?.message ?? "Invalid body" }, { status: 400 });
  }
  const input = parsed.data;
  const phone = parsePhoneParam(input.phone);
  if (!phone) return Response.json({ message: "Invalid phone number" }, { status: 400 });

  try {
    await dbConnect();
    const conv = await WhatsAppConversation.findOne({ phone }, "userId").lean<{ userId?: string } | null>();
    const common = {
      phoneNumber: phone,
      origin: "admin" as const,
      sentBy: admin.phoneNumber,
      userId: conv?.userId ?? (await findUserIdByPhone(phone)),
    };

    let result: SendResult;
    if (input.kind === "text") {
      const policy = await checkSend(phone, { kind: "text" });
      if (!policy.ok) return refuse(policy.reason, policy.message);
      result = await sendText({ ...common, text: input.text });
    } else {
      // Meta can re-categorise or pause a template after approval: never send on a day-old copy.
      const fresh = await ensureFreshTemplates();
      if (!fresh.ok) return refuse("templates_stale", fresh.message, 503);
      const t = await WhatsAppTemplate.findOne({ templateId: input.templateId }).lean<IWhatsAppTemplate | null>();
      if (!t) return refuse("unknown_template", "No such template. Sync templates and try again.", 404);
      if (!sendable(t)) {
        return refuse(
          "template_not_sendable",
          t.unsupportedReason
            ? `${t.elementName} can't be sent yet (${t.unsupportedReason}).`
            : `${t.elementName} can't be sent (${t.status.toLowerCase()}, ${t.category}).`,
        );
      }
      if (input.params.length !== t.paramCount || input.params.some((p) => !p)) {
        return refuse("missing_params", `Fill in all ${t.paramCount} variables.`);
      }
      const category = t.category as TemplateCategory;
      const policy = await checkSend(phone, { kind: "template", category });
      if (!policy.ok) return refuse(policy.reason, policy.message);
      result = await sendTemplate({
        ...common,
        templateId: t.templateId,
        params: input.params,
        category: category === "marketing" ? "marketing" : "utility",
        text: renderTemplate(t.body, input.params),
      });
    }

    if (!result.ok) return refuse("send_failed", result.error, 502);
    // Replying means the admin has read the thread.
    await WhatsAppConversation.updateOne({ phone }, { $set: { unreadCount: 0 } });
    return Response.json({ ok: true, id: result.message?._id?.toString() ?? null });
  } catch (err) {
    console.error("[admin/whatsapp/send] failed", err);
    return refuse("error", "Failed to send", 500);
  }
}
