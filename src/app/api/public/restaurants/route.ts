import { NextResponse } from "next/server";
import { db } from "@/db/client";

export const dynamic = "force-dynamic";

export async function GET() {
  const restaurants = await db.query<{
    id: string;
    slug: string;
    name: string;
    tagline: string;
    cuisine_type: string;
    city: string;
    cover_url: string;
    opening_hours: string;
  }>(
    `SELECT id, slug, name, tagline, cuisine_type, city, cover_url, opening_hours
     FROM restaurants
     WHERE is_active = 1 AND is_approved = 1 AND subscription_status != 'suspended'
     ORDER BY created_at ASC`
  );

  const tables = await db.query<{
    restaurant_id: string;
    table_number: string;
    label: string;
    qr_token: string;
  }>(
    `SELECT restaurant_id, table_number, label, qr_token
     FROM restaurant_tables
     WHERE is_active = 1
     ORDER BY table_number ASC`
  );

  const enriched = restaurants.map((r) => ({
    ...r,
    sampleTables: tables.filter((t) => t.restaurant_id === r.id).slice(0, 4),
  }));

  return NextResponse.json({ restaurants: enriched });
}
