import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { hashPassword, requireRole } from "@/lib/auth";
import { sendBrevoEmail } from "@/lib/email";
import { slugify } from "@/lib/format";

function uid(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
}

const createClientSchema = z.object({
  restaurantName: z.string().min(2).max(100),
  ownerName: z.string().min(2).max(80),
  ownerEmail: z.string().email(),
  ownerPhone: z.string().max(30).optional(),
  ownerPassword: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(100)
    .regex(/[A-Za-z]/, "Password must include at least one letter.")
    .regex(/[0-9]/, "Password must include at least one number."),
  cuisineType: z.string().max(80).optional(),
  city: z.string().max(60).optional(),
  subscriptionPlan: z.enum(["starter", "pro", "enterprise"]).optional(),
});

export async function POST(req: NextRequest) {
  const auth = await requireRole(["super_admin"]);
  if ("error" in auth) return auth.error;

  try {
    const body = await req.json();
    const parsed = createClientSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid client restaurant payload." },
        { status: 400 }
      );
    }

    const email = parsed.data.ownerEmail.trim().toLowerCase();
    const exists = await db.get<{ id: string }>(`SELECT id FROM users WHERE lower(email) = ?`, [email]);
    if (exists) {
      return NextResponse.json({ error: "Owner email already exists." }, { status: 409 });
    }

    const baseSlug = slugify(parsed.data.restaurantName) || `rest-${Date.now()}`;
    const slugConflict = await db.get<{ id: string }>(`SELECT id FROM restaurants WHERE slug = ?`, [baseSlug]);
    const finalSlug = slugConflict ? `${baseSlug}-${crypto.randomBytes(2).toString("hex")}` : baseSlug;

    const restaurantId = uid("rest");
    const ownerId = uid("usr");
    const passwordHash = await hashPassword(parsed.data.ownerPassword);
    const plan = parsed.data.subscriptionPlan || "pro";

    await db.transaction(async (tx) => {
      await tx.run(
        `INSERT INTO restaurants (id, slug, name, tagline, description, cuisine_type, logo_url, cover_url, phone, email, address, city, country, opening_hours, currency, tax_rate, subscription_plan, subscription_status, is_approved, is_active, owner_id)
         VALUES (?, ?, ?, ?, ?, ?, '/images/dishes/steak.svg', '/images/dishes/salmon.svg', ?, ?, '', ?, '', 'Mon-Sun: 9:00 AM - 11:00 PM', 'USD', 8.5, ?, 'active', 1, 1, ?)`,
        [
          restaurantId,
          finalSlug,
          parsed.data.restaurantName.trim(),
          "Instant QR Table Dining",
          `Welcome to ${parsed.data.restaurantName.trim()}.`,
          parsed.data.cuisineType?.trim() || "Contemporary",
          parsed.data.ownerPhone?.trim() || "",
          email,
          parsed.data.city?.trim() || "",
          plan,
          ownerId,
        ]
      );

      await tx.run(
        `INSERT INTO users (id, email, phone, password_hash, full_name, role, restaurant_id, is_active)
         VALUES (?, ?, ?, ?, ?, 'owner', ?, 1)`,
        [
          ownerId,
          email,
          parsed.data.ownerPhone?.trim() || "",
          passwordHash,
          parsed.data.ownerName.trim(),
          restaurantId,
        ]
      );

      const catId = uid("cat");
      await tx.run(
        `INSERT INTO menu_categories (id, restaurant_id, name, description, sort_order, is_active)
         VALUES (?, ?, 'Signature Menu', 'Featured plates', 1, 1)`,
        [catId, restaurantId]
      );

      await tx.run(
        `INSERT INTO restaurant_tables (id, restaurant_id, table_number, label, capacity, qr_token, status, is_active)
         VALUES (?, ?, 'T-01', 'Table 1', 4, ?, 'available', 1)`,
        [uid("tbl"), restaurantId, `${finalSlug.slice(0, 6)}-t01-${crypto.randomBytes(2).toString("hex")}`]
      );
    });

    void sendBrevoEmail({
      toEmail: email,
      toName: parsed.data.ownerName.trim(),
      subject: `Your GlassPlate Account for ${parsed.data.restaurantName.trim()} is Ready`,
      htmlContent: `<h2>Welcome, ${parsed.data.ownerName.trim()}!</h2><p>Your restaurant <strong>${parsed.data.restaurantName.trim()}</strong> has been provisioned on GlassPlate (${plan.toUpperCase()} plan).</p><p>Login URL: ${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/login</p>`,
    });

    return NextResponse.json({ ok: true, restaurantId, slug: finalSlug }, { status: 201 });
  } catch (error) {
    console.error("Create client error:", error);
    return NextResponse.json({ error: "Failed to create client restaurant." }, { status: 500 });
  }
}
