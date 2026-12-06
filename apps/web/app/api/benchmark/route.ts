import { NextResponse } from "next/server";
import { getBenchmark } from "@/lib/valoraiplus_store";

export const dynamic = "force-dynamic";

export async function GET() {
  const benchmark = await getBenchmark();
  if (!benchmark) return NextResponse.json({ error: "No benchmark has been recorded" }, { status: 404 });
  return NextResponse.json(benchmark);
}
