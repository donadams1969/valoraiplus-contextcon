import { NextResponse } from "next/server";
import { verifyDecision } from "@/lib/valoraiplus_store";

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const url = new URL(request.url);
  const tamper = ["1", "true", "yes"].includes((url.searchParams.get("tamper") ?? "0").toLowerCase());
  try {
    return NextResponse.json(await verifyDecision(id, tamper));
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 });
  }
}
