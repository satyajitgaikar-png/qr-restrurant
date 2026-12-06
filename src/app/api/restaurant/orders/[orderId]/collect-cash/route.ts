import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db/client";
import { requireRole, resolveScopedRestaurantId } from "@/lib/auth";
import { publishEvent } from "@/lib/events";
import type { Order } from "@/types/domain";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ orderId: string }> }
) {
  const auth = await requireRole(["super_admin", "owner", "staff"]);
  if ("error" in auth) return auth.error;

  const restaurantId = resolveScopedRestaurantId(
    auth.user,
    req.nextUrl.searchParams.get("restaurantId")
  );
  if (!restaurantId) {
    return NextResponse.json({ error: "Restaurant ID required." }, { status: 400 });
  }

  const { orderId } = await context.params;
  const order = await db.get<Order>(
    `SELECT * FROM orders WHERE id = ? AND restaurant_id = ?`,
    [orderId, restaurantId]
  );

  if (!order) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }
  if (order.payment_status === "paid") {
    return NextResponse.json({ error: "Order is already marked paid." }, { status: 400 });
  }

  const now = new Date().toISOString();
  await db.transaction(async (tx) => {
    await tx.run(
      `UPDATE orders SET payment_status = 'paid', updated_at = ? WHERE id = ?`,
      [now, order.id]
    );
    await tx.run(
      `UPDATE payments
       SET status = 'succeeded', collected_by_user_id = ?, paid_at = ?
       WHERE order_id = ?`,
      [auth.user.id, now, order.id]
    );
  });

  publishEvent({
    type: "payment_updated",
    restaurantId,
    orderId: order.id,
    payload: { paymentStatus: "paid", method: "cash" },
  });

  const updated = await db.get<Order>(`SELECT * FROM orders WHERE id = ?`, [order.id]);
  return NextResponse.json({ order: updated });
}
