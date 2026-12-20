import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { runs } from "@/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await getDb().select().from(runs).orderBy(desc(runs.id)).limit(80);
    return NextResponse.json({ runs: rows });
  } catch (err) {
    console.error("runs read failed", err);
    return NextResponse.json({ runs: [] });
  }
}

export async function DELETE(req: NextRequest) {
  const param = new URL(req.url).searchParams.get("id");
  try {
    if (param === "all") {
      await getDb().delete(runs);
      return NextResponse.json({ ok: true });
    }
    const id = Number(param);
    if (!Number.isFinite(id)) {
      return NextResponse.json({ error: "Missing id." }, { status: 400 });
    }
    await getDb().delete(runs).where(eq(runs.id, id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("run delete failed", err);
    return NextResponse.json({ error: "Could not delete run." }, { status: 500 });
  }
}
