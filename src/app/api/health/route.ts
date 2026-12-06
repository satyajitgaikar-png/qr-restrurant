import { NextResponse } from "next/server";
import { db } from "@/db/client";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "glassplate",
    dbMode: db.isPostgres ? "postgres" : "sqlite",
    timestamp: new Date().toISOString(),
  });
}
