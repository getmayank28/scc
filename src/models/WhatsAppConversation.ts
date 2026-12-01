import mongoose, { Document, Schema } from "mongoose";

/**
 * One row per WhatsApp number that has talked to us, for the admin inbox.
 * The messages themselves stay in WhatsAppMessage (joined on `phone`); this
 * keeps what the inbox list and the 24h-window check need without scanning them.
 *
 * Created by an inbound message or an admin/bot send. OTP and claim templates
 * do not create or bump a conversation, so the inbox isn't flooded by logins.
 */

export type ConversationStatus = "open" | "waiting" | "closed";

export interface IWhatsAppConversation extends Document {
  phone: string; // 91XXXXXXXXXX
  userId?: string;
  displayName?: string; // WhatsApp profile name of the sender
  /** Last inbound message. Free text is allowed until this + 24h. */
  lastInboundAt?: Date;
  lastOutboundAt?: Date;
  lastMessageAt?: Date;
  lastMessagePreview?: string;
  lastDirection?: "inbound" | "outbound";
  unreadCount: number;
  status: ConversationStatus;
  assignee?: string; // admin phone number
  tags: string[];
  notes?: string;
  /** Set when the user sends STOP; cleared by START. Blocks templates. */
  optedOutAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const WhatsAppConversationSchema = new Schema<IWhatsAppConversation>(
  {
    phone: { type: String, required: true, unique: true },
    userId: { type: String, index: true },
    displayName: String,
    lastInboundAt: Date,
    lastOutboundAt: Date,
    lastMessageAt: { type: Date, index: true },
    lastMessagePreview: String,
    lastDirection: { type: String, enum: ["inbound", "outbound"] },
    unreadCount: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ["open", "waiting", "closed"],
      default: "open",
      index: true,
    },
    assignee: String,
    tags: { type: [String], default: [] },
    notes: String,
    optedOutAt: Date,
  },
  { timestamps: true },
);

const WhatsAppConversation =
  (mongoose.models.WhatsAppConversation as mongoose.Model<IWhatsAppConversation>) ||
  mongoose.model<IWhatsAppConversation>(
    "WhatsAppConversation",
    WhatsAppConversationSchema,
  );

export default WhatsAppConversation;
