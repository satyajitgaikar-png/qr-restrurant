import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { requireRole, resolveScopedRestaurantId } from "@/lib/auth";
import type { Restaurant } from "@/types/domain";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireRole(["super_admin", "owner", "kitchen", "staff"]);
  if ("error" in auth) return auth.error;

  const restaurantId = resolveScopedRestaurantId(
    auth.user,
    req.nextUrl.searchParams.get("restaurantId")
  );
  if (!restaurantId) {
    return NextResponse.json({ error: "No restaurant associated with this account." }, { status: 400 });
  }

  const restaurant = await db.get<Restaurant>(`SELECT * FROM restaurants WHERE id = ?`, [restaurantId]);
  if (!restaurant) {
    return NextResponse.json({ error: "Restaurant not found." }, { status: 404 });
  }
  return NextResponse.json({ restaurant });
}

const profileSchema = z.object({
  name: z.string().min(2).max(100),
  tagline: z.string().max(160).optional(),
  description: z.string().max(600).optional(),
  cuisine_type: z.string().max(80).optional(),
  phone: z.string().max(40).optional(),
  email: z.string().email().or(z.literal("")).optional(),
  address: z.string().max(180).optional(),
  city: z.string().max(80).optional(),
  country: z.string().max(80).optional(),
  opening_hours: z.string().max(120).optional(),
  currency: z.string().min(3).max(5).optional(),
  tax_rate: z.number().min(0).max(30).optional(),
  logo_url: z.string().max(300).optional(),
  cover_url: z.string().max(300).optional(),
});

export async function PATCH(req: NextRequest) {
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
  const parsed = profileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid profile details." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  await db.run(
    `UPDATE restaurants
     SET name = ?, tagline = ?, description = ?, cuisine_type = ?, phone = ?, email = ?, address = ?, city = ?, country = ?, opening_hours = ?, currency = ?, tax_rate = ?, logo_url = COALESCE(NULLIF(?, ''), logo_url), cover_url = COALESCE(NULLIF(?, ''), cover_url)
     WHERE id = ?`,
    [
      d.name.trim(),
      d.tagline?.trim() ?? "",
      d.description?.trim() ?? "",
      d.cuisine_type?.trim() ?? "Contemporary",
      d.phone?.trim() ?? "",
      d.email?.trim() ?? "",
      d.address?.trim() ?? "",
      d.city?.trim() ?? "",
      d.country?.trim() ?? "",
      d.opening_hours?.trim() ?? "Mon-Sun: 11:00 AM - 11:00 PM",
      (d.currency || "USD").toUpperCase(),
      d.tax_rate ?? 8.5,
      d.logo_url?.trim() ?? "",
      d.cover_url?.trim() ?? "",
      restaurantId,
    ]
  );

  const restaurant = await db.get<Restaurant>(`SELECT * FROM restaurants WHERE id = ?`, [restaurantId]);
  return NextResponse.json({ restaurant });
}
