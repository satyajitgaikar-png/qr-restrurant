import { NextResponse } from "next/server";
import { db } from "@/db/client";
import { getSupabaseClient, isSupabaseClientConfigured } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET() {
  const configured = isSupabaseClientConfigured();
  const postgresMode = db.isPostgres;

  if (!configured) {
    return NextResponse.json({
      supabaseClientConfigured: false,
      postgresDatabaseActive: postgresMode,
      message: "NEXT_PUBLIC_SUPABASE_URL or publishable key is missing.",
    });
  }

  const supabase = getSupabaseClient();
  let apiReachable = false;
  let tablesInitialized = false;
  let detail = "";

  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/`, {
      headers: {
        apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "",
      },
    });
    apiReachable = res.status < 500;

    if (supabase) {
      const { error } = await supabase
        .from("restaurants")
        .select("id", { count: "exact", head: true });
      if (!error) {
        tablesInitialized = true;
        detail = "Supabase REST API reachable and 'restaurants' table exists.";
      } else {
        detail = error.message;
      }
    }
  } catch (err) {
    detail = err instanceof Error ? err.message : "Failed to reach Supabase.";
  }

  return NextResponse.json({
    supabaseClientConfigured: configured,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    apiReachable,
    tablesInitialized,
    postgresDatabaseActive: postgresMode,
    detail,
  });
}
