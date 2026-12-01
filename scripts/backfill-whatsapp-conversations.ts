/**
 * Prepare existing WhatsApp data for the admin inbox.
 *
 *   1. whatsappmessages: fill `phone` (the user's side, 91XXXXXXXXXX) from
 *      `destination` (outbound) / `senderPhone` (inbound), and tag known
 *      templates with `origin` + `category` (OTP → otp/authentication, claim
 *      templates → claim/utility) so the marketing cap and the inbox can tell
 *      them apart.
 *   2. whatsappconversations: one row per number that has ever messaged us,
 *      with lastInboundAt / last message / profile name / userId.
 *      Inserts only; existing rows (created live by the webhook) are left
 *      alone apart from a missing userId. unreadCount starts at 0: the bot
 *      already answered everything before this.
 *
 * Run AFTER the webhook change is deployed, so nothing is missed in between.
 * Re-runnable. Dry run by default; writing needs --commit AND --confirm-db=<database>.
 *
 *   npx tsx --env-file=.env.prod scripts/backfill-whatsapp-conversations.ts
 *   npx tsx --env-file=.env.prod scripts/backfill-whatsapp-conversations.ts --commit --confirm-db=fisense-prod
 */

import mongoose from "mongoose";

const COMMIT = process.argv.includes("--commit");
const flag = (name: string) =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? null;

const toWa = (phone: string) => {
  const digits = phone.replace(/\D/g, "");
  return digits.length === 10 ? `91${digits}` : digits;
};
const toLocal = (phone: string) => {
  const d = phone.replace(/\D/g, "");
  if (d.length === 10) return d;
  if (d.length === 12 && d.startsWith("91")) return d.slice(2);
  return null;
};

type ObjectId = mongoose.Types.ObjectId;
type Msg = {
  _id: ObjectId;
  direction: "inbound" | "outbound";
  destination?: string;
  senderPhone?: string;
  phone?: string;
  templateId?: string;
  origin?: string;
};

const CLAIM_TEMPLATE_ENVS = [
  "GUPSHUP_TPL_CLAIM_RECEIVED",
  "GUPSHUP_TPL_CLAIM_APPROVED",
  "GUPSHUP_TPL_VOUCHER_READY",
  "GUPSHUP_TPL_VOUCHER_REMINDER",
  "GUPSHUP_TPL_CLAIM_REJECTED",
];

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set");
  await mongoose.connect(uri, { autoIndex: false, autoCreate: false });
  const db = mongoose.connection.db!;

  if (COMMIT && flag("confirm-db") !== db.databaseName) {
    throw new Error(`Refusing to write: pass --confirm-db=${db.databaseName}`);
  }
  console.log(`database: ${db.databaseName}  mode: ${COMMIT ? "COMMIT" : "dry run"}\n`);

  const messages = db.collection<Msg>("whatsappmessages");
  const conversations = db.collection("whatsappconversations");
  const users = db.collection<{ _id: ObjectId; phoneNumber?: string }>("users");

  // ── 1. phone / origin / category on messages ─────────────────────────────
  const otpTemplate = process.env.GUPSHUP_OTP_TEMPLATE_ID?.trim();
  const claimTemplates = new Set(
    CLAIM_TEMPLATE_ENVS.map((e) => process.env[e]?.trim()).filter(Boolean) as string[],
  );
  if (!otpTemplate) console.warn("GUPSHUP_OTP_TEMPLATE_ID not set: OTP messages won't be tagged");

  const cursor = messages.find(
    {
      $or: [
        { phone: { $exists: false }, $or: [{ destination: { $exists: true } }, { senderPhone: { $exists: true } }] },
        { origin: { $exists: false }, templateId: { $in: [otpTemplate, ...claimTemplates].filter(Boolean) } },
      ],
    },
    { projection: { direction: 1, destination: 1, senderPhone: 1, phone: 1, templateId: 1, origin: 1 } },
  );

  let ops: mongoose.mongo.AnyBulkWriteOperation<Msg>[] = [];
  let phoneSet = 0;
  let otpTagged = 0;
  let claimTagged = 0;
  const flush = async () => {
    if (COMMIT && ops.length) await messages.bulkWrite(ops, { ordered: false });
    ops = [];
  };

  for await (const m of cursor) {
    const set: Record<string, string> = {};
    const raw = m.direction === "inbound" ? m.senderPhone : m.destination;
    if (!m.phone && raw) {
      set.phone = toWa(raw);
      phoneSet++;
    }
    if (!m.origin && m.templateId) {
      if (m.templateId === otpTemplate) {
        set.origin = "otp";
        set.category = "authentication";
        otpTagged++;
      } else if (claimTemplates.has(m.templateId)) {
        set.origin = "claim";
        set.category = "utility";
        claimTagged++;
      }
    }
    if (Object.keys(set).length) ops.push({ updateOne: { filter: { _id: m._id }, update: { $set: set } } });
    if (ops.length >= 500) await flush();
  }
  await flush();
  console.log(`messages: phone filled ${phoneSet}, tagged otp ${otpTagged}, tagged claim ${claimTagged}`);

  // ── 2. conversations from inbound history ────────────────────────────────
  // Computed from the raw fields so a dry run (where step 1 wrote nothing) gives the same answer.
  const inbound = await messages
    .aggregate<{ _id: string; lastInboundAt: Date; name?: string; lastText?: string; lastType?: string }>([
      { $match: { direction: "inbound", senderPhone: { $exists: true, $ne: null } } },
      { $sort: { createdAt: 1 } },
      {
        $group: {
          _id: "$senderPhone",
          lastInboundAt: { $max: "$createdAt" },
          name: { $last: "$senderName" },
          lastText: { $last: "$text" },
          lastType: { $last: "$messageType" },
        },
      },
    ])
    .toArray();

  // Merge numbers that only differ in formatting.
  const byPhone = new Map<string, (typeof inbound)[number]>();
  for (const row of inbound) {
    const phone = toWa(row._id);
    const prev = byPhone.get(phone);
    if (!prev || row.lastInboundAt > prev.lastInboundAt) byPhone.set(phone, row);
  }

  const existing = new Map(
    (await conversations
      .find({ phone: { $in: [...byPhone.keys()] } }, { projection: { phone: 1, userId: 1 } })
      .toArray()).map((c) => [c.phone as string, c]),
  );

  const locals = [...byPhone.keys()].map(toLocal).filter(Boolean) as string[];
  const userByLocal = new Map(
    (await users
      .find({ phoneNumber: { $in: locals }, isPhoneVerified: true }, { projection: { phoneNumber: 1 } })
      .toArray()).map((u) => [u.phoneNumber!, u._id.toString()]),
  );

  let inserted = 0;
  let userLinked = 0;
  let linkedToUser = 0;
  const convOps: mongoose.mongo.AnyBulkWriteOperation[] = [];
  const now = new Date();

  for (const [phone, row] of byPhone) {
    const local = toLocal(phone);
    const userId = local ? userByLocal.get(local) : undefined;
    if (userId) linkedToUser++;
    const found = existing.get(phone);

    if (!found) {
      inserted++;
      convOps.push({
        updateOne: {
          filter: { phone },
          upsert: true,
          update: { $setOnInsert: {
            phone,
            ...(userId ? { userId } : {}),
            ...(row.name ? { displayName: row.name } : {}),
            lastInboundAt: row.lastInboundAt,
            lastMessageAt: row.lastInboundAt,
            lastMessagePreview: (row.lastText ?? `[${row.lastType ?? "message"}]`).slice(0, 140),
            lastDirection: "inbound",
            unreadCount: 0,
            status: "open",
            tags: [],
            createdAt: now,
            updatedAt: now,
          } },
        },
      });
    } else if (!found.userId && userId) {
      userLinked++;
      convOps.push({ updateOne: { filter: { _id: found._id }, update: { $set: { userId, updatedAt: now } } } });
    }
  }

  if (COMMIT && convOps.length) {
    for (let i = 0; i < convOps.length; i += 500) {
      await conversations.bulkWrite(convOps.slice(i, i + 500), { ordered: false });
    }
  }

  console.log(
    `conversations: ${byPhone.size} numbers have messaged us; ${linkedToUser} match a FiSense account\n` +
      `  insert ${inserted}, link userId on existing ${userLinked}, already present ${byPhone.size - inserted}`,
  );

  // Indexes the app expects (autoIndex is off in this script and may be off in prod).
  if (COMMIT) {
    await conversations.createIndex({ phone: 1 }, { unique: true });
    await conversations.createIndex({ lastMessageAt: 1 });
    await conversations.createIndex({ userId: 1 });
    await conversations.createIndex({ status: 1 });
    await messages.createIndex({ phone: 1, createdAt: -1 });
    await messages.createIndex({ phone: 1, category: 1, createdAt: -1 });
    console.log("indexes ensured");
  }

  if (!COMMIT) console.log("\ndry run: nothing written. Re-run with --commit --confirm-db=" + db.databaseName);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
