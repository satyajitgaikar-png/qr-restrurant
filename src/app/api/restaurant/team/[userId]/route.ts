import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { requireRole, resolveScopedRestaurantId } from "@/lib/auth";

const patchSchema = z.object({
  is_active: z.union([z.boolean(), z.number().int().min(0).max(1)]).optional(),
  role: z.enum(["kitchen", "staff", "owner"]).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ userId: string }> }
) {
  const auth = await requireRole(["super_admin", "owner"]);
  if ("error" in auth) return auth.error;

  const restaurantId = resolveScopedRestaurantId(
    auth.user,
    req.nextUrl.searchParams.get("restaurantId")
  );
  const { userId } = await context.params;

  if (userId === auth.user.id) {
    return NextResponse.json({ error: "Cannot modify your own account here." }, { status: 400 });
  }

  const existing = await db.get<{ id: string; is_active: number; role: string }>(
    `SELECT id, is_active, role FROM users WHERE id = ? AND restaurant_id = ?`,
    [userId, restaurantId]
  );
  if (!existing) {
    return NextResponse.json({ error: "Team member not found." }, { status: 404 });
  }

  const body = await req.json();
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update." }, { status: 400 });
  }

  const nextActive =
    parsed.data.is_active === undefined ? existing.is_active : Number(Boolean(parsed.data.is_active));
  const nextRole = parsed.data.role ?? existing.role;

  await db.run(`UPDATE users SET is_active = ?, role = ? WHERE id = ? AND restaurant_id = ?`, [
    nextActive,
    nextRole,
    userId,
    restaurantId,
  ]);

  return NextResponse.json({ ok: true });
}
