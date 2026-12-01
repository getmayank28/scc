import { z } from "zod";
import dbConnect from "@/lib/utils/dbConnet";
import { forbidden, requireAdmin } from "@/lib/admin/requireAdmin";
import WhatsAppTemplate from "@/models/WhatsAppTemplate";
import { TEMPLATE_VARIABLES } from "@/types/whatsappInbox";

const KEYS = new Set<string>(["", ...TEMPLATE_VARIABLES.map((v) => v.key)]);
const Body = z.object({ variables: z.array(z.string()) });

/** PATCH /api/admin/whatsapp/templates/:id { variables } — which user field fills each {{n}}. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await requireAdmin())) return forbidden();
  const { id } = await params;

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ message: "variables must be a list" }, { status: 400 });
  const { variables } = parsed.data;
  if (variables.some((v) => !KEYS.has(v))) return Response.json({ message: "Unknown variable" }, { status: 400 });

  try {
    await dbConnect();
    const t = await WhatsAppTemplate.findOne({ templateId: id }, "paramCount");
    if (!t) return Response.json({ message: "No such template" }, { status: 404 });
    if (variables.length !== t.paramCount) {
      return Response.json({ message: `This template has ${t.paramCount} variables` }, { status: 400 });
    }
    t.variables = variables;
    await t.save();
    return Response.json({ ok: true });
  } catch (err) {
    console.error("[admin/whatsapp/templates/:id] failed", err);
    return Response.json({ message: "Failed to save" }, { status: 500 });
  }
}
