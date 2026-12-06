import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db/client";
import { requireRole, resolveScopedRestaurantId } from "@/lib/auth";
import type { Order, OrderItem, PaymentRecord } from "@/types/domain";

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

  const statusFilter = req.nextUrl.searchParams.get("status");
  let orders: Order[];
  if (statusFilter && statusFilter !== "all") {
    orders = await db.query<Order>(
      `SELECT * FROM orders WHERE restaurant_id = ? AND status = ? ORDER BY created_at DESC LIMIT 120`,
      [restaurantId, statusFilter]
    );
  } else {
    orders = await db.query<Order>(
      `SELECT * FROM orders WHERE restaurant_id = ? ORDER BY created_at DESC LIMIT 120`,
      [restaurantId]
    );
  }

  const items = await db.query<OrderItem>(
    `SELECT oi.*
     FROM order_items oi
     INNER JOIN orders o ON o.id = oi.order_id
     WHERE o.restaurant_id = ?`,
    [restaurantId]
  );

  const payments = await db.query<PaymentRecord>(
    `SELECT * FROM payments WHERE restaurant_id = ? ORDER BY created_at DESC`,
    [restaurantId]
  );

  const itemsByOrder = new Map<string, OrderItem[]>();
  for (const it of items) {
    const arr = itemsByOrder.get(it.order_id) || [];
    arr.push(it);
    itemsByOrder.set(it.order_id, arr);
  }

  const paymentByOrder = new Map<string, PaymentRecord>();
  for (const p of payments) {
    if (!paymentByOrder.has(p.order_id)) {
      paymentByOrder.set(p.order_id, p);
    }
  }

  const enriched = orders.map((o) => ({
    ...o,
    items: itemsByOrder.get(o.id) || [],
    payment: paymentByOrder.get(o.id) || null,
  }));

  return NextResponse.json({ orders: enriched });
}
