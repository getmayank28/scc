import mongoose, { Document, Schema } from "mongoose";

export type WhatsAppDirection = "outbound" | "inbound";

export type WhatsAppStatus =
  | "enqueued"
  | "sent"
  | "delivered"
  | "read"
  | "failed"
  | "received"
  | "deleted"
  | "other";

/** What sent an outbound message. Only "admin" / "bot" / "autoreply" show up as conversation activity. */
export type WhatsAppOrigin =
  | "otp"
  | "claim"
  | "admin"
  | "bot"
  | "autoreply"
  | "campaign";

/** Meta's template categories, plus "service" for free text inside the 24h window. */
export type WhatsAppCategory =
  | "marketing"
  | "utility"
  | "authentication"
  | "service";

export interface WhatsAppMedia {
  type: string; // image, video, audio, file, sticker
  url?: string; // Gupshup-hosted; expires
  caption?: string;
  contentType?: string;
}

export interface IWhatsAppMessage extends Document {
  /** The user's side of the chat in WhatsApp form (91XXXXXXXXXX), whichever the direction. */
  phone?: string;
  origin?: WhatsAppOrigin;
  category?: WhatsAppCategory;
  /** Admin phone number for messages an admin sent by hand. */
  sentBy?: string;
  params?: string[];
  media?: WhatsAppMedia;
  /** Provider id of the message this one replies to (inbound context). */
  replyTo?: string;
  /** Inbound only: set once the webhook finished handling it (conversation, STOP). */
  processedAt?: Date;
  gsId?: string; // Gupshup message id (outbound)
  externalId?: string; // inbound provider id
  direction: WhatsAppDirection;
  status: WhatsAppStatus;
  source?: string; // business number
  destination?: string; // user number (outbound) or business (inbound)
  senderPhone?: string; // inbound sender
  senderName?: string;
  messageType?: string; // text, image, template, ...
  templateId?: string; // Gupshup template UUID (for dedup)
  userId?: string; // set on messages sent to a known user (campaign claims)
  claimId?: mongoose.Types.ObjectId; // the CampaignClaim the message is about
  text?: string;
  errorCode?: string;
  errorReason?: string;
  statusHistory: Array<{
    status: WhatsAppStatus;
    at: Date;
    code?: string;
    reason?: string;
  }>;
  raw: unknown;
  providerTimestamp?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const StatusHistorySchema = new Schema(
  {
    status: { type: String, required: true },
    at: { type: Date, required: true },
    code: String,
    reason: String,
  },
  { _id: false },
);

const MediaSchema = new Schema(
  {
    type: { type: String, required: true },
    url: String,
    caption: String,
    contentType: String,
  },
  { _id: false },
);

const WhatsAppMessageSchema: Schema<IWhatsAppMessage> = new Schema(
  {
    phone: String,
    origin: {
      type: String,
      enum: ["otp", "claim", "admin", "bot", "autoreply", "campaign"],
    },
    category: {
      type: String,
      enum: ["marketing", "utility", "authentication", "service"],
    },
    sentBy: String,
    params: { type: [String], default: undefined },
    media: { type: MediaSchema, default: undefined },
    replyTo: String,
    processedAt: Date,
    gsId: { type: String, index: true },
    externalId: { type: String, index: true },
    direction: {
      type: String,
      enum: ["outbound", "inbound"],
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: [
        "enqueued",
        "sent",
        "delivered",
        "read",
        "failed",
        "received",
        "deleted",
        "other",
      ],
      required: true,
      index: true,
    },
    source: String,
    destination: { type: String, index: true },
    senderPhone: { type: String, index: true },
    senderName: String,
    messageType: String,
    templateId: { type: String, index: true },
    userId: { type: String, index: true },
    claimId: { type: Schema.Types.ObjectId, index: true },
    text: String,
    errorCode: String,
    errorReason: String,
    statusHistory: { type: [StatusHistorySchema], default: [] },
    raw: Schema.Types.Mixed,
    providerTimestamp: Date,
  },
  { timestamps: true },
);

// A conversation thread, newest first.
WhatsAppMessageSchema.index({ phone: 1, createdAt: -1 });
// The marketing-cap count in lib/whatsapp/policy.ts.
WhatsAppMessageSchema.index({ phone: 1, category: 1, createdAt: -1 });

const WhatsAppMessage =
  (mongoose.models.WhatsAppMessage as mongoose.Model<IWhatsAppMessage>) ||
  mongoose.model<IWhatsAppMessage>("WhatsAppMessage", WhatsAppMessageSchema);

export default WhatsAppMessage;
