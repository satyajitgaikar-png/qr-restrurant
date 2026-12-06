import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { requireRole, resolveScopedRestaurantId } from "@/lib/auth";
import type { RestaurantTable } from "@/types/domain";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireRole(["super_admin", "owner", "kitchen", "staff"]);
  if ("error" in auth) return auth.error;

  const restaurantId = resolveScopedRestaurantId(
    auth.user,
    req.nextUrl.searchParams.get("restaurantId")
  );
  if (!restaurantId) {
    return NextResponse.json({ error: "Restaurant ID required." }, { status: 400 });
  }

  const tables = await db.query<RestaurantTable>(
    `SELECT * FROM restaurant_tables WHERE restaurant_id = ? ORDER BY table_number ASC`,
    [restaurantId]
  );
  return NextResponse.json({ tables });
}

const createTableSchema = z.object({
  table_number: z.string().min(1).max(24),
  label: z.string().max(60).optional(),
  capacity: z.number().int().min(1).max(40).optional(),
});

export async function POST(req: NextRequest) {
  const auth = await requireRole(["super_admin", "owner"]);
  if ("error" in auth) return auth.error;

  const restaurantId = resolveScopedRestaurantId(
    auth.user,
    req.nextUrl.searchParams.get("restaurantId")
  );
  if (!restaurantId) {
    return NextResponse.json({ error: "Restaurant ID required." }, { status: 400 });
  }

  const body = await req.json();
  const parsed = createTableSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Valid table number is required." }, { status: 400 });
  }

  const tableNum = parsed.data.table_number.trim().toUpperCase();
  const duplicate = await db.get<{ id: string }>(
    `SELECT id FROM restaurant_tables WHERE restaurant_id = ? AND table_number = ?`,
    [restaurantId, tableNum]
  );
  if (duplicate) {
    return NextResponse.json({ error: `Table ${tableNum} already exists.` }, { status: 409 });
  }

  const id = `tbl_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
  const qrToken = `${tableNum.toLowerCase().replace(/[^a-z0-9]/g, "")}-${crypto.randomBytes(4).toString("hex")}`;

  await db.run(
    `INSERT INTO restaurant_tables (id, restaurant_id, table_number, label, capacity, qr_token, status, is_active)
     VALUES (?, ?, ?, ?, ?, ?, 'available', 1)`,
    [
      id,
      restaurantId,
      tableNum,
      parsed.data.label?.trim() || `Table ${tableNum}`,
      parsed.data.capacity ?? 4,
      qrToken,
    ]
  );

  const table = await db.get<RestaurantTable>(`SELECT * FROM restaurant_tables WHERE id = ?`, [id]);
  return NextResponse.json({ table }, { status: 201 });
}
