import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { requireRole } from "@/lib/auth";
import type { Restaurant } from "@/types/domain";

const updateSchema = z.object({
  subscription_plan: z.enum(["starter", "pro", "enterprise"]).optional(),
  subscription_status: z.enum(["active", "trial", "past_due", "suspended"]).optional(),
  is_approved: z.union([z.boolean(), z.number().int().min(0).max(1)]).optional(),
  is_active: z.union([z.boolean(), z.number().int().min(0).max(1)]).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["super_admin"]);
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  const existing = await db.get<Restaurant>(`SELECT * FROM restaurants WHERE id = ?`, [id]);
  if (!existing) {
    return NextResponse.json({ error: "Restaurant not found." }, { status: 404 });
  }

  const body = await req.json();
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update payload." }, { status: 400 });
  }

  const d = parsed.data;
  const isApproved =
    d.is_approved === undefined ? existing.is_approved : Number(Boolean(d.is_approved));
  const isActive =
    d.is_active === undefined ? existing.is_active : Number(Boolean(d.is_active));

  await db.run(
    `UPDATE restaurants
     SET subscription_plan = ?, subscription_status = ?, is_approved = ?, is_active = ?
     WHERE id = ?`,
    [
      d.subscription_plan ?? existing.subscription_plan,
      d.subscription_status ?? existing.subscription_status,
      isApproved,
      isActive,
      id,
    ]
  );

  const updated = await db.get<Restaurant>(`SELECT * FROM restaurants WHERE id = ?`, [id]);
  return NextResponse.json({ restaurant: updated });
}
