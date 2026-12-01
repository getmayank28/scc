import { NextResponse } from "next/server";
import Partner from "@/models/Partner";
import dbConnect from "@/lib/utils/dbConnet";
import { requireAdmin } from "@/lib/advisor/adminAuth";

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;

  await dbConnect();

  const partners = await Partner.find().sort({ createdAt: -1 }).lean();

  return NextResponse.json(partners);
}
