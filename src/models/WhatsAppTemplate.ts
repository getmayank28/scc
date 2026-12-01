import mongoose, { Document, Schema } from "mongoose";

/**
 * Local copy of the Meta-approved templates in Gupshup, refreshed by
 * "Sync from Gupshup" (lib/whatsapp/templates.ts), plus our own mapping of
 * each {{n}} to a user field (`variables`), which the sync never overwrites.
 */
export interface IWhatsAppTemplate extends Document {
  templateId: string; // Gupshup template id (what the send API takes)
  elementName: string;
  /** Lower-cased Gupshup category: marketing | utility | authentication. */
  category: string;
  languageCode?: string;
  /** Raw Gupshup status, e.g. APPROVED, PENDING, REJECTED. */
  status: string;
  templateType?: string;
  body: string;
  /** Highest {{n}} in the body; the send API needs exactly this many params. */
  paramCount: number;
  /** Per {{n}} (index n-1): a TEMPLATE_VARIABLES key, or "" to type it in at send time. */
  variables: string[];
  /** False once a sync no longer finds it in Gupshup. */
  inGupshup: boolean;
  syncedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const WhatsAppTemplateSchema = new Schema<IWhatsAppTemplate>(
  {
    templateId: { type: String, required: true, unique: true },
    elementName: { type: String, required: true },
    category: { type: String, required: true },
    languageCode: String,
    status: { type: String, required: true },
    templateType: String,
    body: { type: String, default: "" },
    paramCount: { type: Number, default: 0 },
    variables: { type: [String], default: [] },
    inGupshup: { type: Boolean, default: true },
    syncedAt: { type: Date, required: true },
  },
  { timestamps: true },
);

const WhatsAppTemplate =
  (mongoose.models.WhatsAppTemplate as mongoose.Model<IWhatsAppTemplate>) ||
  mongoose.model<IWhatsAppTemplate>("WhatsAppTemplate", WhatsAppTemplateSchema);

export default WhatsAppTemplate;
