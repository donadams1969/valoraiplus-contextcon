import { NextResponse } from "next/server";
import { getDecisionDetail } from "@/lib/valoraiplus_store";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = await getDecisionDetail(id);
  if (!detail) return NextResponse.json({ error: `Decision ${id} not found` }, { status: 404 });
  return NextResponse.json(detail);
}
