import { NextResponse } from "next/server";
import { listDecisions } from "@/lib/valoraiplus_store";

export const dynamic = "force-dynamic";

export async function GET() {
  const { decisions, mode } = await listDecisions();
  return NextResponse.json({ mode, decisions });
}
