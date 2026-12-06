import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { AppNav } from "@/components/AppNav";
import { AdminDashboardClient } from "@/components/AdminDashboardClient";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await getSessionUser();
  if (!user || user.role !== "super_admin") {
    redirect("/login?next=/admin");
  }

  return (
    <div className="min-h-screen pb-16">
      <AppNav user={user} />
      <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
        <AdminDashboardClient />
      </main>
    </div>
  );
}
