import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db/client";
import type { Order, OrderItem, PaymentRecord, Restaurant } from "@/types/domain";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ orderId: string }> }
) {
  const { orderId } = await context.params;
  const order = await db.get<Order>(`SELECT * FROM orders WHERE id = ?`, [orderId]);
  if (!order) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  const items = await db.query<OrderItem>(`SELECT * FROM order_items WHERE order_id = ?`, [order.id]);
  const payment = await db.get<PaymentRecord>(
    `SELECT * FROM payments WHERE order_id = ? ORDER BY created_at DESC LIMIT 1`,
    [order.id]
  );
  const restaurant = await db.get<Pick<Restaurant, "id" | "name" | "slug" | "phone" | "address" | "currency">>(
    `SELECT id, name, slug, phone, address, currency FROM restaurants WHERE id = ?`,
    [order.restaurant_id]
  );

  return NextResponse.json({ order, items, payment, restaurant });
}
