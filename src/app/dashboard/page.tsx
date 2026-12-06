import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { AppNav } from "@/components/AppNav";
import { OwnerDashboardClient } from "@/components/OwnerDashboardClient";

export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ restaurantId?: string }>;
}) {
  const user = await getSessionUser();
  if (!user || (user.role !== "owner" && user.role !== "super_admin")) {
    redirect("/login?next=/dashboard");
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
        <OwnerDashboardClient restaurantId={scopedRestaurantId} />
      </main>
    </div>
  );
}
