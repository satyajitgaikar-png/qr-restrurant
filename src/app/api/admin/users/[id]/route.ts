import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { requireRole } from "@/lib/auth";

const userPatchSchema = z.object({
  is_active: z.union([z.boolean(), z.number().int().min(0).max(1)]).optional(),
  role: z.enum(["super_admin", "owner", "kitchen", "staff"]).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["super_admin"]);
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  if (id === auth.user.id) {
    return NextResponse.json({ error: "Cannot modify your own active admin account here." }, { status: 400 });
  }

  const existing = await db.get<{ id: string; is_active: number; role: string }>(
    `SELECT id, is_active, role FROM users WHERE id = ?`,
    [id]
  );
  if (!existing) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }

  const body = await req.json();
  const parsed = userPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid user update payload." }, { status: 400 });
  }

  const nextActive =
    parsed.data.is_active === undefined ? existing.is_active : Number(Boolean(parsed.data.is_active));
  const nextRole = parsed.data.role ?? existing.role;

  await db.run(`UPDATE users SET is_active = ?, role = ? WHERE id = ?`, [
    nextActive,
    nextRole,
    id,
  ]);

  return NextResponse.json({ ok: true });
}
