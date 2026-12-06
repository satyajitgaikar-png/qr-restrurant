import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { requireRole, resolveScopedRestaurantId } from "@/lib/auth";
import type { MenuCategory } from "@/types/domain";

const catSchema = z.object({
  name: z.string().min(2).max(60),
  description: z.string().max(200).optional(),
  sort_order: z.number().int().min(0).max(500).optional(),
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
  const parsed = catSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Category name is required." }, { status: 400 });
  }

  const id = `cat_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
  await db.run(
    `INSERT INTO menu_categories (id, restaurant_id, name, description, sort_order, is_active)
     VALUES (?, ?, ?, ?, ?, 1)`,
    [
      id,
      restaurantId,
      parsed.data.name.trim(),
      parsed.data.description?.trim() || "",
      parsed.data.sort_order ?? 10,
    ]
  );

  const category = await db.get<MenuCategory>(`SELECT * FROM menu_categories WHERE id = ?`, [id]);
  return NextResponse.json({ category }, { status: 201 });
}
