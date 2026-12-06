import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { AppNav } from "@/components/AppNav";
import { KitchenDashboardClient } from "@/components/KitchenDashboardClient";

export const dynamic = "force-dynamic";

export default async function KitchenPage({
  searchParams,
}: {
  searchParams: Promise<{ restaurantId?: string }>;
}) {
  const user = await getSessionUser();
  if (!user || !["super_admin", "owner", "kitchen"].includes(user.role)) {
    redirect("/login?next=/kitchen");
  }

  const params = await searchParams;
  const scopedRestaurantId =
    user.role === "super_admin"
      ? params.restaurantId || "rest_lumiere"
      : user.restaurantId || "";

  return (
    <div className="min-h-screen pb-16">
      <AppNav user={user} />
      <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
        <KitchenDashboardClient restaurantId={scopedRestaurantId} />
      </main>
    </div>
  );
}
