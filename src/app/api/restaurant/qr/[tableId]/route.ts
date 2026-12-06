import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { db } from "@/db/client";
import { requireRole, resolveScopedRestaurantId } from "@/lib/auth";
import type { Restaurant, RestaurantTable } from "@/types/domain";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ tableId: string }> }
) {
  const auth = await requireRole(["super_admin", "owner", "staff"]);
  if ("error" in auth) return auth.error;

  const restaurantId = resolveScopedRestaurantId(
    auth.user,
    req.nextUrl.searchParams.get("restaurantId")
  );
  const { tableId } = await context.params;

  const table = await db.get<RestaurantTable>(
    `SELECT * FROM restaurant_tables WHERE id = ? AND restaurant_id = ?`,
    [tableId, restaurantId]
  );
  if (!table) {
    return NextResponse.json({ error: "Table not found." }, { status: 404 });
  }

  const restaurant = await db.get<Restaurant>(`SELECT * FROM restaurants WHERE id = ?`, [
    restaurantId,
  ]);

  const origin =
    req.nextUrl.searchParams.get("origin") ||
    process.env.NEXT_PUBLIC_APP_URL ||
    req.nextUrl.origin;

  const targetUrl = `${origin.replace(/\/$/, "")}/r/${restaurant?.slug || "menu"}/t/${table.qr_token}`;

  const pngDataUrl = await QRCode.toDataURL(targetUrl, {
    width: 600,
    margin: 2,
    color: {
      dark: "#090e1c",
      light: "#ffffff",
    },
    errorCorrectionLevel: "H",
  });

  const svg = await QRCode.toString(targetUrl, {
    type: "svg",
    margin: 2,
    color: {
      dark: "#090e1c",
      light: "#ffffff",
    },
    errorCorrectionLevel: "H",
  });

  return NextResponse.json({
    table,
    restaurantName: restaurant?.name || "",
    restaurantSlug: restaurant?.slug || "",
    targetUrl,
    pngDataUrl,
    svg,
  });
}
