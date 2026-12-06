import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { createSessionToken, SESSION_COOKIE, verifyPassword } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import type { SessionUser, UserRole } from "@/types/domain";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
});

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const rl = checkRateLimit(`login:${ip}`, 20, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Too many login attempts. Retry in ${rl.retryAfterSec}s.` },
        { status: 429 }
      );
    }
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Valid email and password are required." }, { status: 400 });
    }

    const email = parsed.data.email.trim().toLowerCase();
    const userRow = await db.get<{
      id: string;
      email: string;
      password_hash: string;
      full_name: string;
      role: UserRole;
      restaurant_id: string | null;
      is_active: number;
    }>(`SELECT * FROM users WHERE lower(email) = ?`, [email]);

    if (!userRow || !userRow.is_active) {
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }

    const valid = await verifyPassword(parsed.data.password, userRow.password_hash);
    if (!valid) {
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }

    let restaurantSlug: string | null = null;
    let restaurantName: string | null = null;
    if (userRow.restaurant_id) {
      const rest = await db.get<{
        slug: string;
        name: string;
        is_active: number;
        is_approved: number;
        subscription_status: string;
      }>(`SELECT slug, name, is_active, is_approved, subscription_status FROM restaurants WHERE id = ?`, [
        userRow.restaurant_id,
      ]);
      if (!rest || !rest.is_active || rest.subscription_status === "suspended") {
        return NextResponse.json(
          { error: "This restaurant account is currently suspended or inactive." },
          { status: 403 }
        );
      }
      restaurantSlug = rest.slug;
      restaurantName = rest.name;
    }

    const sessionUser: SessionUser = {
      id: userRow.id,
      email: userRow.email,
      fullName: userRow.full_name,
      role: userRow.role,
      restaurantId: userRow.restaurant_id,
      restaurantSlug,
      restaurantName,
    };

    const token = await createSessionToken(sessionUser);
    const res = NextResponse.json({ user: sessionUser });
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
