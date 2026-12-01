import { NextResponse } from "next/server";
import Partner from "@/models/Partner";
import dbConnect from "@/lib/utils/dbConnet";

export async function GET() {
  await dbConnect();

  const partners = await Partner.find().sort({ createdAt: -1 }).lean();

  return NextResponse.json(partners);
}
