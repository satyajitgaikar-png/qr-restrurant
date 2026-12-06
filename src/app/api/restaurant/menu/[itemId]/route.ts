import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { requireRole, resolveScopedRestaurantId } from "@/lib/auth";
import type { MenuItem } from "@/types/domain";

const patchItemSchema = z.object({
  category_id: z.string().min(2).optional(),
  name: z.string().min(2).max(100).optional(),
  description: z.string().max(400).optional(),
  price: z.number().min(0).max(10000).optional(),
  image_url: z.string().max(400).optional(),
  dietary_tags: z.string().max(120).optional(),
  prep_time_mins: z.number().int().min(1).max(180).optional(),
  is_available: z.union([z.boolean(), z.number().int().min(0).max(1)]).optional(),
  is_featured: z.union([z.boolean(), z.number().int().min(0).max(1)]).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ itemId: string }> }
) {
  const auth = await requireRole(["super_admin", "owner", "kitchen"]);
  if ("error" in auth) return auth.error;

  const restaurantId = resolveScopedRestaurantId(
    auth.user,
    req.nextUrl.searchParams.get("restaurantId")
  );
  const { itemId } = await context.params;

  const existing = await db.get<MenuItem>(
    `SELECT * FROM menu_items WHERE id = ? AND restaurant_id = ?`,
    [itemId, restaurantId]
  );
  if (!existing) {
    return NextResponse.json({ error: "Menu item not found." }, { status: 404 });
  }

  const body = await req.json();
  const parsed = patchItemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid menu item update." }, { status: 400 });
  }

  const d = parsed.data;
  await db.run(
    `UPDATE menu_items
     SET category_id = ?, name = ?, description = ?, price = ?, image_url = ?, dietary_tags = ?, prep_time_mins = ?, is_available = ?, is_featured = ?
     WHERE id = ? AND restaurant_id = ?`,
    [
      d.category_id ?? existing.category_id,
      d.name?.trim() ?? existing.name,
      d.description !== undefined ? d.description.trim() : existing.description,
      d.price !== undefined ? Number(d.price.toFixed(2)) : existing.price,
      d.image_url !== undefined ? d.image_url.trim() || existing.image_url : existing.image_url,
      d.dietary_tags !== undefined ? d.dietary_tags.trim() : existing.dietary_tags,
      d.prep_time_mins ?? existing.prep_time_mins,
      d.is_available === undefined ? existing.is_available : Number(Boolean(d.is_available)),
      d.is_featured === undefined ? existing.is_featured : Number(Boolean(d.is_featured)),
      itemId,
      restaurantId,
    ]
  );

  const item = await db.get<MenuItem>(`SELECT * FROM menu_items WHERE id = ?`, [itemId]);
  return NextResponse.json({ item });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ itemId: string }> }
) {
  const auth = await requireRole(["super_admin", "owner"]);
  if ("error" in auth) return auth.error;

  const restaurantId = resolveScopedRestaurantId(
    auth.user,
    req.nextUrl.searchParams.get("restaurantId")
  );
  const { itemId } = await context.params;

  const linked = await db.get<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM order_items WHERE menu_item_id = ?`,
    [itemId]
  );
  if (linked && Number(linked.cnt) > 0) {
    await db.run(
      `UPDATE menu_items SET is_available = 0 WHERE id = ? AND restaurant_id = ?`,
      [itemId, restaurantId]
    );
    return NextResponse.json({
      ok: true,
      archived: true,
      message: "Item has existing order history, so it was marked unavailable instead of deleted.",
    });
  }

  await db.run(`DELETE FROM menu_items WHERE id = ? AND restaurant_id = ?`, [itemId, restaurantId]);
  return NextResponse.json({ ok: true });
}
