import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db/client";
import { requireRole, resolveScopedRestaurantId } from "@/lib/auth";
import type { Order, PaymentRecord } from "@/types/domain";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireRole(["super_admin", "owner", "staff"]);
  if ("error" in auth) return auth.error;

  const restaurantId = resolveScopedRestaurantId(
    auth.user,
    req.nextUrl.searchParams.get("restaurantId")
  );
  if (!restaurantId) {
    return NextResponse.json({ error: "Restaurant ID required." }, { status: 400 });
  }

  const orders = await db.query<Order>(
    `SELECT * FROM orders WHERE restaurant_id = ? ORDER BY created_at DESC`,
    [restaurantId]
  );

  const topItems = await db.query<{
    item_name: string;
    total_qty: number;
    total_revenue: number;
  }>(
    `SELECT oi.item_name,
            SUM(oi.quantity) AS total_qty,
            ROUND(SUM(oi.line_total), 2) AS total_revenue
     FROM order_items oi
     INNER JOIN orders o ON o.id = oi.order_id
     WHERE o.restaurant_id = ? AND o.status != 'cancelled'
     GROUP BY oi.item_name
     ORDER BY total_qty DESC
     LIMIT 8`,
    [restaurantId]
  );

  const payments = await db.query<PaymentRecord>(
    `SELECT * FROM payments WHERE restaurant_id = ? ORDER BY created_at DESC LIMIT 50`,
    [restaurantId]
  );

  const nonCancelled = orders.filter((o) => o.status !== "cancelled");
  const paidOrders = nonCancelled.filter((o) => o.payment_status === "paid");

  const totalRevenue = Number(
    paidOrders.reduce((acc, o) => acc + Number(o.total_amount || 0), 0).toFixed(2)
  );
  const pendingCollection = Number(
    nonCancelled
      .filter((o) => o.payment_status === "unpaid")
      .reduce((acc, o) => acc + Number(o.total_amount || 0), 0)
      .toFixed(2)
  );
  const avgOrderValue =
    nonCancelled.length > 0
      ? Number(
          (
            nonCancelled.reduce((acc, o) => acc + Number(o.total_amount || 0), 0) /
            nonCancelled.length
          ).toFixed(2)
        )
      : 0;

  // Build 7-day revenue series
  const dailyMap = new Map<string, { date: string; revenue: number; orders: number }>();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000);
    const key = d.toISOString().slice(0, 10);
    dailyMap.set(key, { date: key, revenue: 0, orders: 0 });
  }
  for (const o of nonCancelled) {
    const dayKey = o.created_at.slice(0, 10);
    const bucket = dailyMap.get(dayKey);
    if (bucket) {
      bucket.orders += 1;
      if (o.payment_status === "paid") {
        bucket.revenue = Number((bucket.revenue + Number(o.total_amount || 0)).toFixed(2));
      }
    }
  }

  const onlineTotal = paidOrders
    .filter((o) => o.payment_method === "online")
    .reduce((acc, o) => acc + Number(o.total_amount || 0), 0);
  const cashTotal = paidOrders
    .filter((o) => o.payment_method === "cash")
    .reduce((acc, o) => acc + Number(o.total_amount || 0), 0);

  if (req.nextUrl.searchParams.get("format") === "csv") {
    const header = "OrderNumber,Table,Customer,Status,PaymentMethod,PaymentStatus,Subtotal,Tax,Total,CreatedAt";
    const lines = orders.map((o) =>
      [
        o.order_number,
        o.table_number,
        `"${(o.customer_name || "").replace(/"/g, '""')}"`,
        o.status,
        o.payment_method,
        o.payment_status,
        o.subtotal.toFixed(2),
        o.tax_amount.toFixed(2),
        o.total_amount.toFixed(2),
        o.created_at,
      ].join(",")
    );
    return new NextResponse([header, ...lines].join("\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="glassplate-orders-${restaurantId}.csv"`,
      },
    });
  }

  return NextResponse.json({
    kpis: {
      totalRevenue,
      pendingCollection,
      totalOrders: nonCancelled.length,
      completedOrders: orders.filter((o) => o.status === "completed").length,
      activeOrders: orders.filter((o) =>
        ["pending", "accepted", "preparing", "ready"].includes(o.status)
      ).length,
      avgOrderValue,
      onlineRevenue: Number(onlineTotal.toFixed(2)),
      cashRevenue: Number(cashTotal.toFixed(2)),
    },
    dailySeries: Array.from(dailyMap.values()),
    topItems,
    payments,
    recentOrders: orders.slice(0, 25),
  });
}
