import { db } from "@/db/client";
import { CustomerOrderingClient } from "@/components/CustomerOrderingClient";
import type { MenuCategory, MenuItem, Restaurant, RestaurantTable } from "@/types/domain";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function CustomerQrPage({
  params,
}: {
  params: Promise<{ slug: string; qrToken: string }>;
}) {
  const { qrToken } = await params;

  const table = await db.get<RestaurantTable>(
    `SELECT * FROM restaurant_tables WHERE qr_token = ? AND is_active = 1`,
    [qrToken]
  );

  if (!table) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4">
        <div className="glass-panel max-w-md rounded-3xl p-8 text-center">
          <h1 className="text-xl font-semibold text-white">Table QR Not Found</h1>
          <p className="mt-2 text-sm text-slate-300/80">
            This QR code may have been rotated or deactivated by the restaurant.
          </p>
          <Link
            href="/scan"
            className="glass-btn-primary mt-6 inline-block rounded-full px-6 py-2.5 text-xs font-semibold"
          >
            Scan Another Table
          </Link>
        </div>
      </div>
    );
  }

  const restaurant = await db.get<Restaurant>(`SELECT * FROM restaurants WHERE id = ?`, [
    table.restaurant_id,
  ]);

  if (
    !restaurant ||
    !restaurant.is_active ||
    !restaurant.is_approved ||
    restaurant.subscription_status === "suspended"
  ) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4">
        <div className="glass-panel max-w-md rounded-3xl p-8 text-center">
          <h1 className="text-xl font-semibold text-white">Venue Temporarily Unavailable</h1>
          <p className="mt-2 text-sm text-slate-300/80">
            This restaurant is currently paused for mobile QR ordering.
          </p>
          <Link
            href="/"
            className="glass-btn-secondary mt-6 inline-block rounded-full px-6 py-2.5 text-xs font-medium"
          >
            Back to GlassPlate
          </Link>
        </div>
      </div>
    );
  }

  const categories = await db.query<MenuCategory>(
    `SELECT * FROM menu_categories WHERE restaurant_id = ? AND is_active = 1 ORDER BY sort_order ASC, name ASC`,
    [restaurant.id]
  );

  const items = await db.query<MenuItem>(
    `SELECT * FROM menu_items WHERE restaurant_id = ? ORDER BY sort_order ASC, name ASC`,
    [restaurant.id]
  );

  return (
    <CustomerOrderingClient
      restaurant={restaurant}
      table={table}
      categories={categories}
      items={items}
    />
  );
}
