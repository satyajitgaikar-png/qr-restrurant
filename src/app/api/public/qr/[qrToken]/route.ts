import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db/client";
import type { MenuCategory, MenuItem, Restaurant, RestaurantTable } from "@/types/domain";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ qrToken: string }> }
) {
  const { qrToken } = await context.params;
  const table = await db.get<RestaurantTable>(
    `SELECT * FROM restaurant_tables WHERE qr_token = ? AND is_active = 1`,
    [qrToken]
  );

  if (!table) {
    return NextResponse.json({ error: "QR code not recognized or table is inactive." }, { status: 404 });
  }

  const restaurant = await db.get<Restaurant>(
    `SELECT * FROM restaurants WHERE id = ?`,
    [table.restaurant_id]
  );

  if (!restaurant || !restaurant.is_active || !restaurant.is_approved || restaurant.subscription_status === "suspended") {
    return NextResponse.json(
      { error: "This restaurant storefront is currently unavailable." },
      { status: 403 }
    );
  }

  const categories = await db.query<MenuCategory>(
    `SELECT * FROM menu_categories WHERE restaurant_id = ? AND is_active = 1 ORDER BY sort_order ASC, name ASC`,
    [restaurant.id]
  );

  const items = await db.query<MenuItem>(
    `SELECT * FROM menu_items WHERE restaurant_id = ? ORDER BY sort_order ASC, name ASC`,
    [restaurant.id]
  );

  return NextResponse.json({
    restaurant,
    table,
    categories,
    items,
  });
}
