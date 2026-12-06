import { getServerSession } from "next-auth";
import { authOptions } from "../../../../auth/[...nextauth]/options";
import dbConnect from "@/lib/utils/dbConnet";
import { ApiResponse } from "@/lib/utils/ApiResponse";
import { isAdmin } from "@/lib/constants/admin";
import PartnerApplication from "@/models/PartnerApplication";
import ReportFile from "@/models/ReportFile";
import { importReport } from "@/lib/mis/import";
import type { MisOverview } from "@/types/cashkaro";

/**
 * GET  /api/admin/affiliate/cashkaro/reports          — recent imports + unmatched applications
 * POST /api/admin/affiliate/cashkaro/reports (file)   — import one CashKaro MIS file
 *
 * Admin only. Upload is the delivery method until CashKaro confirms email,
 * SFTP or an API; an automatic fetcher would call the same `importReport`.
 */
export const runtime = "nodejs";
export const maxDuration = 60;

// Vercel refuses request bodies over 4.5 MB before this runs; the page checks first.
const MAX_BYTES = 4 * 1024 * 1024;

async function adminId(): Promise<string | null> {
  const session = await getServerSession(authOptions);
  const phone = session?.user?.phoneNumber;
  if (!isAdmin(phone)) return null;
  return session?.user?.email || phone || "admin";
}

export async function GET() {
  if (!(await adminId())) return ApiResponse.error("Forbidden", 403);
  try {
    await dbConnect();
    const [files, unmatched, byOutcome] = await Promise.all([
      ReportFile.find({ partner: "cashkaro" }, "-hash").sort({ createdAt: -1 }).limit(30).lean(),
      PartnerApplication.find(
        { partner: "cashkaro", attribution: "none" },
        "brand externalId partnerRef exitId stage outcome partnerState rejectReason updatedAt raw.sub2 raw.sub3",
      )
        .sort({ updatedAt: -1 })
        .limit(50)
        .lean(),
      PartnerApplication.aggregate([
        { $match: { partner: "cashkaro" } },
        {
          $group: {
            _id: { brand: "$brand", outcome: "$outcome" },
            count: { $sum: 1 },
            matched: { $sum: { $cond: [{ $eq: ["$attribution", "subid"] }, 1, 0] } },
          },
        },
        { $sort: { "_id.brand": 1, count: -1 } },
      ]),
    ]);
    return ApiResponse.success("ok", 200, JSON.parse(JSON.stringify({ files, unmatched, byOutcome })) as MisOverview);
  } catch (err) {
    console.error("[/api/admin/affiliate/cashkaro/reports] load failed", err);
    return ApiResponse.error("Couldn't load reports", 500);
  }
}

export async function POST(req: Request) {
  const admin = await adminId();
  if (!admin) return ApiResponse.error("Forbidden", 403);

  let file: File | null = null;
  try {
    const f = (await req.formData()).get("file");
    if (f instanceof File) file = f;
  } catch {
    return ApiResponse.error("Expected a file upload (form field 'file')", 400);
  }
  if (!file) return ApiResponse.error("Choose a report file to upload", 400);
  if (file.size > MAX_BYTES) return ApiResponse.error("File is larger than 4 MB", 400);

  try {
    await dbConnect();
    const summary = await importReport({
      partner: "cashkaro",
      fileName: file.name,
      content: Buffer.from(await file.arrayBuffer()),
      receivedVia: "upload",
      receivedBy: admin,
    });
    return ApiResponse.success(summary.status, 200, summary);
  } catch (err) {
    console.error("[/api/admin/affiliate/cashkaro/reports] import failed", err);
    return ApiResponse.error(
      "Import didn't finish; some applications may already be updated. Upload the same file again to complete it.",
      500,
    );
  }
}
