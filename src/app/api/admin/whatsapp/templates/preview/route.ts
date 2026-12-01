import { z } from "zod";
import dbConnect from "@/lib/utils/dbConnet";
import { forbidden, requireAdmin } from "@/lib/admin/requireAdmin";
import WhatsAppTemplate, { type IWhatsAppTemplate } from "@/models/WhatsAppTemplate";
import { parsePhoneParam } from "@/lib/whatsapp/inbox";
import { checkSend, type TemplateCategory } from "@/lib/whatsapp/policy";
import { fillParams, resolveVariables } from "@/lib/whatsapp/variables";
import { ensureFreshTemplates } from "@/lib/whatsapp/templates";
import type { TemplatePreview } from "@/types/whatsappInbox";

export const dynamic = "force-dynamic";

const Body = z.object({ phone: z.string(), templateId: z.string().min(1) });

/**
 * POST /api/admin/whatsapp/templates/preview { phone, templateId }
 * The template's {{n}} filled from this user's data, and whether policy allows sending it.
 */
export async function POST(req: Request) {
  if (!(await requireAdmin())) return forbidden();
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ message: "phone and templateId are required" }, { status: 400 });
  const phone = parsePhoneParam(parsed.data.phone);
  if (!phone) return Response.json({ message: "Invalid phone number" }, { status: 400 });

  try {
    await dbConnect();
    const fresh = await ensureFreshTemplates();
    if (!fresh.ok) return Response.json({ message: fresh.message }, { status: 503 });
    const t = await WhatsAppTemplate.findOne({ templateId: parsed.data.templateId })
      .lean<Pick<IWhatsAppTemplate, "variables" | "paramCount" | "category"> | null>();
    if (!t) return Response.json({ message: "No such template" }, { status: 404 });

    const [resolved, policy] = await Promise.all([
      resolveVariables(phone),
      checkSend(phone, { kind: "template", category: t.category as TemplateCategory }),
    ]);
    const body: TemplatePreview = { params: fillParams(t.variables, t.paramCount, resolved), policy };
    return Response.json(body);
  } catch (err) {
    console.error("[admin/whatsapp/templates/preview] failed", err);
    return Response.json({ message: "Preview failed" }, { status: 500 });
  }
}
