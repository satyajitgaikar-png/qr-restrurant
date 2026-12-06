import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { requireRole, resolveScopedRestaurantId } from "@/lib/auth";
import { publishEvent } from "@/lib/events";
import type { RestaurantTable } from "@/types/domain";

const patchTableSchema = z.object({
  status: z.enum(["available", "occupied", "reserved"]).optional(),
  label: z.string().max(60).optional(),
  capacity: z.number().int().min(1).max(40).optional(),
  is_active: z.union([z.boolean(), z.number().int().min(0).max(1)]).optional(),
  regenerate_qr: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ tableId: string }> }
) {
  const auth = await requireRole(["super_admin", "owner", "staff"]);
  if ("error" in auth) return auth.error;

  const restaurantId = resolveScopedRestaurantId(
    auth.user,
    req.nextUrl.searchParams.get("restaurantId")
  );
  const { tableId } = await context.params;

  const existing = await db.get<RestaurantTable>(
    `SELECT * FROM restaurant_tables WHERE id = ? AND restaurant_id = ?`,
    [tableId, restaurantId]
  );
  if (!existing) {
    return NextResponse.json({ error: "Table not found." }, { status: 404 });
  }

  const body = await req.json();
  const parsed = patchTableSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid table update." }, { status: 400 });
  }

  const d = parsed.data;
  const nextQr = d.regenerate_qr
    ? `${existing.table_number.toLowerCase().replace(/[^a-z0-9]/g, "")}-${crypto.randomBytes(4).toString("hex")}`
    : existing.qr_token;

  await db.run(
    `UPDATE restaurant_tables
     SET status = ?, label = ?, capacity = ?, is_active = ?, qr_token = ?
     WHERE id = ? AND restaurant_id = ?`,
    [
      d.status ?? existing.status,
      d.label?.trim() ?? existing.label,
      d.capacity ?? existing.capacity,
      d.is_active === undefined ? existing.is_active : Number(Boolean(d.is_active)),
      nextQr,
      tableId,
      restaurantId,
    ]
  );

  const table = await db.get<RestaurantTable>(`SELECT * FROM restaurant_tables WHERE id = ?`, [tableId]);
  publishEvent({
    type: "table_updated",
    restaurantId: restaurantId!,
    payload: { tableId, status: table?.status },
  });

  return NextResponse.json({ table });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ tableId: string }> }
) {
  const auth = await requireRole(["super_admin", "owner"]);
  if ("error" in auth) return auth.error;

  const restaurantId = resolveScopedRestaurantId(
    auth.user,
    req.nextUrl.searchParams.get("restaurantId")
  );
  const { tableId } = await context.params;

  const ordersCount = await db.get<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM orders WHERE table_id = ?`,
    [tableId]
  );
  if (ordersCount && Number(ordersCount.cnt) > 0) {
    await db.run(
      `UPDATE restaurant_tables SET is_active = 0 WHERE id = ? AND restaurant_id = ?`,
      [tableId, restaurantId]
    );
    return NextResponse.json({ ok: true, archived: true });
  }

  await db.run(`DELETE FROM restaurant_tables WHERE id = ? AND restaurant_id = ?`, [
    tableId,
    restaurantId,
  ]);
  return NextResponse.json({ ok: true });
}
