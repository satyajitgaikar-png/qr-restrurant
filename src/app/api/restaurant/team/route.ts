import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { hashPassword, requireRole, resolveScopedRestaurantId } from "@/lib/auth";
import { sendBrevoEmail } from "@/lib/email";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireRole(["super_admin", "owner"]);
  if ("error" in auth) return auth.error;

  const restaurantId = resolveScopedRestaurantId(
    auth.user,
    req.nextUrl.searchParams.get("restaurantId")
  );
  if (!restaurantId) {
    return NextResponse.json({ error: "Restaurant ID required." }, { status: 400 });
  }

  const members = await db.query<{
    id: string;
    email: string;
    full_name: string;
    role: string;
    is_active: number;
    created_at: string;
  }>(
    `SELECT id, email, full_name, role, is_active, created_at
     FROM users
     WHERE restaurant_id = ?
     ORDER BY created_at DESC`,
    [restaurantId]
  );

  return NextResponse.json({ members });
}

const createMemberSchema = z.object({
  full_name: z.string().min(2).max(80),
  email: z.string().email(),
  password: z.string().min(6).max(100),
  role: z.enum(["kitchen", "staff", "owner"]),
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
  const parsed = createMemberSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid team member fields." },
      { status: 400 }
    );
  }

  const email = parsed.data.email.trim().toLowerCase();
  const exists = await db.get<{ id: string }>(`SELECT id FROM users WHERE lower(email) = ?`, [email]);
  if (exists) {
    return NextResponse.json({ error: "Email is already registered." }, { status: 409 });
  }

  const id = `usr_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
  const passwordHash = await hashPassword(parsed.data.password);

  await db.run(
    `INSERT INTO users (id, email, password_hash, full_name, role, restaurant_id, is_active)
     VALUES (?, ?, ?, ?, ?, ?, 1)`,
    [id, email, passwordHash, parsed.data.full_name.trim(), parsed.data.role, restaurantId]
  );

  const member = await db.get(
    `SELECT id, email, full_name, role, is_active, created_at FROM users WHERE id = ?`,
    [id]
  );

  void sendBrevoEmail({
    toEmail: email,
    toName: parsed.data.full_name.trim(),
    subject: `Your GlassPlate ${parsed.data.role.toUpperCase()} Account is Ready`,
    htmlContent: `
      <div style="font-family: -apple-system, sans-serif; padding: 24px; background: #090e1c; color: #f8fafc; border-radius: 16px;">
        <h2 style="margin: 0 0 12px; color: #38bdf8;">Welcome to the Team, ${parsed.data.full_name.trim()}</h2>
        <p style="margin: 0 0 8px; color: #cbd5e1;">An account has been created for you with role <strong>${parsed.data.role}</strong>.</p>
        <p style="margin: 0; font-size: 13px; color: #94a3b8;">Sign in at ${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/login using ${email}.</p>
      </div>
    `,
  });

  return NextResponse.json({ member }, { status: 201 });
}
