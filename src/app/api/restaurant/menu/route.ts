import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { requireRole, resolveScopedRestaurantId } from "@/lib/auth";
import type { MenuCategory, MenuItem } from "@/types/domain";

export const dynamic = "force-dynamic";

function uid(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
}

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

  const categories = await db.query<MenuCategory>(
    `SELECT * FROM menu_categories WHERE restaurant_id = ? ORDER BY sort_order ASC, name ASC`,
    [restaurantId]
  );
  const items = await db.query<MenuItem>(
    `SELECT * FROM menu_items WHERE restaurant_id = ? ORDER BY sort_order ASC, name ASC`,
    [restaurantId]
  );

  return NextResponse.json({ categories, items });
}

const createItemSchema = z.object({
  category_id: z.string().min(2),
  name: z.string().min(2).max(100),
  description: z.string().max(400).optional(),
  price: z.number().min(0).max(10000),
  image_url: z.string().max(400).optional(),
  dietary_tags: z.string().max(120).optional(),
  prep_time_mins: z.number().int().min(1).max(180).optional(),
  is_available: z.union([z.boolean(), z.number().int().min(0).max(1)]).optional(),
  is_featured: z.union([z.boolean(), z.number().int().min(0).max(1)]).optional(),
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
  const parsed = createItemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid menu item payload." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const category = await db.get<{ id: string }>(
    `SELECT id FROM menu_categories WHERE id = ? AND restaurant_id = ?`,
    [d.category_id, restaurantId]
  );
  if (!category) {
    return NextResponse.json({ error: "Invalid category for this restaurant." }, { status: 400 });
  }

  const id = uid("itm");
  await db.run(
    `INSERT INTO menu_items (id, restaurant_id, category_id, name, description, price, image_url, dietary_tags, prep_time_mins, is_available, is_featured, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 10)`,
    [
      id,
      restaurantId,
      d.category_id,
      d.name.trim(),
      d.description?.trim() || "",
      Number(d.price.toFixed(2)),
      d.image_url?.trim() || "/images/dishes/pasta.svg",
      d.dietary_tags?.trim() || "",
      d.prep_time_mins ?? 15,
      d.is_available === undefined ? 1 : Number(Boolean(d.is_available)),
      d.is_featured === undefined ? 0 : Number(Boolean(d.is_featured)),
    ]
  );

  const item = await db.get<MenuItem>(`SELECT * FROM menu_items WHERE id = ?`, [id]);
  return NextResponse.json({ item }, { status: 201 });
}
