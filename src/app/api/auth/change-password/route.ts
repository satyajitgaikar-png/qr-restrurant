import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { createSessionToken, hashPassword, requireRole, SESSION_COOKIE, verifyPassword } from "@/lib/auth";
import type { SessionUser } from "@/types/domain";

const changeSchema = z.object({
  currentPassword: z.string().min(4),
  newEmail: z.string().email().optional(),
  newPhone: z.string().max(30).optional(),
  newFullName: z.string().min(2).max(80).optional(),
  newPassword: z
    .string()
    .min(8, "New password must be at least 8 characters.")
    .max(100)
    .regex(/[A-Za-z]/, "New password must contain at least one letter.")
    .regex(/[0-9]/, "New password must contain at least one number.")
    .optional(),
});

export async function POST(req: NextRequest) {
  const auth = await requireRole(["super_admin", "owner", "kitchen", "staff"]);
  if ("error" in auth) return auth.error;

  try {
    const body = await req.json();
    const parsed = changeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid credential update request." },
        { status: 400 }
      );
    }

    const userRow = await db.get<{
      id: string;
      email: string;
      phone: string;
      password_hash: string;
      full_name: string;
    }>(`SELECT id, email, phone, password_hash, full_name FROM users WHERE id = ?`, [auth.user.id]);

    if (!userRow) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const valid = await verifyPassword(parsed.data.currentPassword, userRow.password_hash);
    if (!valid) {
      return NextResponse.json({ error: "Current password is incorrect." }, { status: 401 });
    }

    const nextEmail = parsed.data.newEmail ? parsed.data.newEmail.trim().toLowerCase() : userRow.email;
    const nextPhone = parsed.data.newPhone !== undefined ? parsed.data.newPhone.trim() : userRow.phone;
    const nextName = parsed.data.newFullName ? parsed.data.newFullName.trim() : userRow.full_name;

    if (nextEmail !== userRow.email) {
      const conflict = await db.get<{ id: string }>(
        `SELECT id FROM users WHERE lower(email) = ? AND id != ?`,
        [nextEmail, auth.user.id]
      );
      if (conflict) {
        return NextResponse.json({ error: "Email is already in use." }, { status: 409 });
      }
    }

    const nextHash = parsed.data.newPassword
      ? await hashPassword(parsed.data.newPassword)
      : userRow.password_hash;

    await db.run(
      `UPDATE users SET email = ?, phone = ?, full_name = ?, password_hash = ? WHERE id = ?`,
      [nextEmail, nextPhone, nextName, nextHash, auth.user.id]
    );

    const updatedSession: SessionUser = {
      ...auth.user,
      email: nextEmail,
      fullName: nextName,
    };
    const token = await createSessionToken(updatedSession);
    const res = NextResponse.json({ ok: true, user: updatedSession });
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch (error) {
    console.error("Credential update error:", error);
    return NextResponse.json({ error: "Failed to update credentials." }, { status: 500 });
  }
}
