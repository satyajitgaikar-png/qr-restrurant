import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { createSessionToken, hashPassword, SESSION_COOKIE } from "@/lib/auth";
import { sendBrevoEmail } from "@/lib/email";
import { slugify } from "@/lib/format";
import { checkRateLimit } from "@/lib/rate-limit";
import type { SessionUser } from "@/types/domain";

function uid(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
}

const registerSchema = z.object({
  fullName: z.string().min(2).max(80),
  email: z.string().email(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(100)
    .regex(/[A-Za-z]/, "Password must include at least one letter.")
    .regex(/[0-9]/, "Password must include at least one number."),
  restaurantName: z.string().min(2).max(100),
  cuisineType: z.string().min(2).max(60).optional(),
  phone: z.string().max(40).optional(),
  address: z.string().max(150).optional(),
  city: z.string().max(60).optional(),
  subscriptionPlan: z.enum(["starter", "pro", "enterprise"]).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const rl = checkRateLimit(`register:${ip}`, 10, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Too many registration requests. Retry in ${rl.retryAfterSec}s.` },
        { status: 429 }
      );
    }
    const settings = await db.get<{ allow_self_registration: number; default_currency: string; tax_rate_percent: number }>(
      `SELECT allow_self_registration, default_currency, tax_rate_percent FROM platform_settings WHERE id = 1`
    );
    if (settings && !settings.allow_self_registration) {
      return NextResponse.json(
        { error: "Self-registration is currently disabled by the platform administrator." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid registration fields." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.trim().toLowerCase();
    const existing = await db.get<{ id: string }>(`SELECT id FROM users WHERE lower(email) = ?`, [email]);
    if (existing) {
      return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
    }

    const baseSlug = slugify(parsed.data.restaurantName) || `restaurant-${Date.now()}`;
    const slugConflict = await db.get<{ id: string }>(`SELECT id FROM restaurants WHERE slug = ?`, [baseSlug]);
    const finalSlug = slugConflict ? `${baseSlug}-${crypto.randomBytes(2).toString("hex")}` : baseSlug;

    const restaurantId = uid("rest");
    const ownerId = uid("usr");
    const passwordHash = await hashPassword(parsed.data.password);
    const plan = parsed.data.subscriptionPlan || "pro";

    await db.transaction(async (tx) => {
      await tx.run(
        `INSERT INTO restaurants (id, slug, name, tagline, description, cuisine_type, logo_url, cover_url, phone, email, address, city, country, opening_hours, currency, tax_rate, subscription_plan, subscription_status, is_approved, is_active, owner_id)
         VALUES (?, ?, ?, ?, ?, ?, '/images/dishes/steak.svg', '/images/dishes/salmon.svg', ?, ?, ?, ?, 'USA', 'Mon-Sun: 9:00 AM - 10:30 PM', ?, ?, ?, 'trial', 1, 1, ?)`,
        [
          restaurantId,
          finalSlug,
          parsed.data.restaurantName.trim(),
          "Freshly crafted dining with instant QR table service",
          `Welcome to ${parsed.data.restaurantName.trim()}. Browse our digital menu and order directly from your table.`,
          parsed.data.cuisineType?.trim() || "Contemporary Dining",
          parsed.data.phone?.trim() || "",
          email,
          parsed.data.address?.trim() || "",
          parsed.data.city?.trim() || "",
          settings?.default_currency || "USD",
          settings?.tax_rate_percent ?? 8.5,
          plan,
          ownerId,
        ]
      );

      await tx.run(
        `INSERT INTO users (id, email, phone, password_hash, full_name, role, restaurant_id, is_active)
         VALUES (?, ?, ?, ?, ?, 'owner', ?, 1)`,
        [ownerId, email, parsed.data.phone?.trim() || "", passwordHash, parsed.data.fullName.trim(), restaurantId]
      );

      // Starter categories & 2 tables so the owner has an immediately working QR storefront
      const catId = uid("cat");
      await tx.run(
        `INSERT INTO menu_categories (id, restaurant_id, name, description, sort_order, is_active)
         VALUES (?, ?, 'Signature Dishes', 'Chef recommended favorites', 1, 1)`,
        [catId, restaurantId]
      );

      await tx.run(
        `INSERT INTO menu_items (id, restaurant_id, category_id, name, description, price, image_url, dietary_tags, prep_time_mins, is_available, is_featured, sort_order)
         VALUES (?, ?, ?, 'House Signature Plate', 'Prepared fresh to order by our kitchen.', 19.50, '/images/dishes/pasta.svg', 'Chef Special', 15, 1, 1, 1)`,
        [uid("itm"), restaurantId, catId]
      );

      await tx.run(
        `INSERT INTO restaurant_tables (id, restaurant_id, table_number, label, capacity, qr_token, status, is_active)
         VALUES (?, ?, 'T-01', 'Main Dining 1', 4, ?, 'available', 1)`,
        [uid("tbl"), restaurantId, `${finalSlug.slice(0, 6)}-t01-${crypto.randomBytes(2).toString("hex")}`]
      );
    });

    const sessionUser: SessionUser = {
      id: ownerId,
      email,
      fullName: parsed.data.fullName.trim(),
      role: "owner",
      restaurantId,
      restaurantSlug: finalSlug,
      restaurantName: parsed.data.restaurantName.trim(),
    };

    const token = await createSessionToken(sessionUser);

    void sendBrevoEmail({
      toEmail: email,
      toName: parsed.data.fullName.trim(),
      subject: `Welcome to GlassPlate — ${parsed.data.restaurantName.trim()} is Live`,
      htmlContent: `
        <div style="font-family: -apple-system, sans-serif; padding: 24px; background: #090e1c; color: #f8fafc; border-radius: 16px;">
          <h2 style="margin: 0 0 12px; color: #38bdf8;">Welcome, ${parsed.data.fullName.trim()}!</h2>
          <p style="margin: 0 0 10px; color: #cbd5e1;">Your restaurant workspace <strong>${parsed.data.restaurantName.trim()}</strong> is ready on GlassPlate.</p>
          <p style="margin: 0; font-size: 13px; color: #94a3b8;">Slug: ${finalSlug} • Plan: ${plan.toUpperCase()}</p>
        </div>
      `,
    });

    const res = NextResponse.json({ user: sessionUser, restaurantSlug: finalSlug }, { status: 201 });
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch (error) {
    console.error("Registration error:", error);
    return NextResponse.json({ error: "Failed to register restaurant." }, { status: 500 });
  }
}
