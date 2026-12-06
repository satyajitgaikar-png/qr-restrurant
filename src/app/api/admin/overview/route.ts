import { NextResponse } from "next/server";
import { db } from "@/db/client";
import { requireRole } from "@/lib/auth";
import type { PlatformSettings, Restaurant, SubscriptionPlanRecord } from "@/types/domain";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireRole(["super_admin"]);
  if ("error" in auth) return auth.error;

  const restaurants = await db.query<
    Restaurant & {
      order_count: number;
      total_revenue: number;
      table_count: number;
      owner_email: string | null;
    }
  >(
    `SELECT r.*,
            u.email AS owner_email,
            (SELECT COUNT(*) FROM restaurant_tables t WHERE t.restaurant_id = r.id) AS table_count,
            (SELECT COUNT(*) FROM orders o WHERE o.restaurant_id = r.id AND o.status != 'cancelled') AS order_count,
            (SELECT COALESCE(SUM(o.total_amount), 0) FROM orders o WHERE o.restaurant_id = r.id AND o.payment_status = 'paid') AS total_revenue
     FROM restaurants r
     LEFT JOIN users u ON u.id = r.owner_id
     ORDER BY r.created_at DESC`
  );

  const users = await db.query<{
    id: string;
    email: string;
    full_name: string;
    role: string;
    restaurant_id: string | null;
    restaurant_name: string | null;
    is_active: number;
    created_at: string;
  }>(
    `SELECT u.id, u.email, u.full_name, u.role, u.restaurant_id, r.name AS restaurant_name, u.is_active, u.created_at
     FROM users u
     LEFT JOIN restaurants r ON r.id = u.restaurant_id
     ORDER BY u.created_at DESC`
  );

  const plans = await db.query<SubscriptionPlanRecord>(
    `SELECT * FROM subscription_plans ORDER BY price_monthly ASC`
  );

  const settings = await db.get<PlatformSettings>(
    `SELECT * FROM platform_settings WHERE id = 1`
  );

  const summary = {
    totalRestaurants: restaurants.length,
    activeRestaurants: restaurants.filter((r) => r.is_active === 1 && r.subscription_status !== "suspended").length,
    totalUsers: users.length,
    totalOrders: restaurants.reduce((acc, r) => acc + Number(r.order_count || 0), 0),
    totalGmv: Number(
      restaurants.reduce((acc, r) => acc + Number(r.total_revenue || 0), 0).toFixed(2)
    ),
  };

  return NextResponse.json({ restaurants, users, plans, settings, summary });
}
