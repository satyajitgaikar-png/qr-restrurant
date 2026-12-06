import { NextResponse } from "next/server";
import { db } from "@/db/client";
import { requireRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireRole(["super_admin"]);
  if ("error" in auth) return auth.error;

  const [restaurants, users, tables, categories, items, orders, orderItems, payments, settings] =
    await Promise.all([
      db.query(`SELECT * FROM restaurants ORDER BY created_at DESC`),
      db.query(`SELECT id, email, phone, full_name, role, restaurant_id, is_active, created_at FROM users ORDER BY created_at DESC`),
      db.query(`SELECT * FROM restaurant_tables ORDER BY created_at DESC`),
      db.query(`SELECT * FROM menu_categories ORDER BY sort_order ASC`),
      db.query(`SELECT * FROM menu_items ORDER BY sort_order ASC`),
      db.query(`SELECT * FROM orders ORDER BY created_at DESC`),
      db.query(`SELECT * FROM order_items`),
      db.query(`SELECT * FROM payments ORDER BY created_at DESC`),
      db.get(`SELECT * FROM platform_settings WHERE id = 1`),
    ]);

  const payload = {
    exportedAt: new Date().toISOString(),
    platformSettings: settings,
    restaurants,
    users,
    tables,
    menuCategories: categories,
    menuItems: items,
    orders,
    orderItems,
    payments,
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="glassplate-backup-${new Date().toISOString().slice(0, 10)}.json"`,
    },
  });
}
