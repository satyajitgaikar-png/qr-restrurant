import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  ChefHat,
  CreditCard,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Store,
  Users,
} from "lucide-react";
import { db } from "@/db/client";
import { getSessionUser } from "@/lib/auth";
import { AppNav } from "@/components/AppNav";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getSessionUser();

  const restaurants = await db.query<{
    id: string;
    slug: string;
    name: string;
    tagline: string;
    cuisine_type: string;
    city: string;
    opening_hours: string;
    cover_url: string;
  }>(
    `SELECT id, slug, name, tagline, cuisine_type, city, opening_hours, cover_url
     FROM restaurants
     WHERE is_active = 1 AND is_approved = 1 AND subscription_status != 'suspended'
     ORDER BY created_at ASC`
  );

  const tables = await db.query<{
    restaurant_id: string;
    table_number: string;
    label: string;
    qr_token: string;
  }>(
    `SELECT restaurant_id, table_number, label, qr_token
     FROM restaurant_tables
     WHERE is_active = 1
     ORDER BY table_number ASC`
  );

  const modules = [
    {
      title: "Customer QR Ordering",
      desc: "Instant table recognition, rich dish cards, cart, online or cash checkout, and live order tracking.",
      icon: <Smartphone className="h-5 w-5 text-sky-300" />,
      href: "/scan",
    },
    {
      title: "Kitchen Display (KDS)",
      desc: "Live SSE-powered ticket queue with prep timers and one-tap status progression.",
      icon: <ChefHat className="h-5 w-5 text-amber-300" />,
      href: "/kitchen",
    },
    {
      title: "Staff & Table Floor",
      desc: "Monitor table occupancy, serve ready orders, and confirm cash payments on the floor.",
      icon: <Users className="h-5 w-5 text-emerald-300" />,
      href: "/staff",
    },
    {
      title: "Owner Studio & Analytics",
      desc: "Manage menus, prices, dynamic QR table cards, team accounts, and SQL revenue reports.",
      icon: <BarChart3 className="h-5 w-5 text-indigo-300" />,
      href: "/dashboard",
    },
    {
      title: "Super Admin Control",
      desc: "Multi-tenant oversight across all hotels, subscriptions, users, and platform policies.",
      icon: <ShieldCheck className="h-5 w-5 text-rose-300" />,
      href: "/admin",
    },
    {
      title: "Unified Payments",
      desc: "Supports online card checkout and floor cash confirmation backed by an immutable ledger.",
      icon: <CreditCard className="h-5 w-5 text-cyan-300" />,
      href: "/dashboard",
    },
  ];

  return (
    <div className="min-h-screen pb-20">
      <AppNav user={user} />

      <main className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:pt-12">
        {/* Hero Glass Panel */}
        <section className="glass-panel relative overflow-hidden rounded-[2rem] p-7 sm:p-12">
          <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-sky-500/20 blur-3xl animate-float-slow" />
          <div className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-indigo-500/20 blur-3xl" />

          <div className="relative z-10 max-w-3xl">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-xs font-medium text-sky-200 backdrop-blur-md">
              <Sparkles className="h-3.5 w-3.5" />
              Apple-Inspired Liquid Glass Restaurant OS
            </div>

            <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-5xl sm:leading-[1.12]">
              Seamless QR Table Ordering &amp; Multi-Restaurant Operations.
            </h1>

            <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-300/85 sm:text-lg">
              Scan a table QR code to explore live menus, customize dishes, pay online or in cash,
              and track preparation in real time—unified with Kitchen KDS, Staff Floor, Owner
              Studio, and Super Admin SaaS controls.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/scan"
                className="glass-btn-primary inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold"
              >
                <QrCode className="h-4 w-4" />
                Launch QR Table Menu
              </Link>
              <Link
                href="/register"
                className="glass-btn-secondary inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-medium"
              >
                <Store className="h-4 w-4" />
                Register Your Restaurant
              </Link>
              <Link
                href="/login"
                className="glass-btn-secondary inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-medium text-sky-200"
              >
                Staff &amp; Admin Sign In
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>

        {/* Live Registered Restaurants & Instant Table QR Links */}
        <section className="mt-10">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
                Live Partner Restaurants &amp; Table QR Codes
              </h2>
              <p className="mt-1 text-sm text-slate-300/75">
                Tap any table pill below to simulate scanning its physical table QR code right now.
              </p>
            </div>
            <Link
              href="/scan"
              className="glass-btn-secondary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium"
            >
              <QrCode className="h-3.5 w-3.5" />
              Open Camera / Token Scanner
            </Link>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            {restaurants.map((rest) => {
              const restTables = tables.filter((t) => t.restaurant_id === rest.id);
              return (
                <div key={rest.id} className="glass-panel rounded-3xl p-5 sm:p-6">
                  <div className="flex items-start gap-4">
                    <img
                      src={rest.cover_url || "/images/dishes/salmon.svg"}
                      alt={rest.name}
                      className="h-20 w-24 shrink-0 rounded-2xl border border-white/15 object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-semibold text-white">{rest.name}</h3>
                        <span className="rounded-full border border-emerald-300/30 bg-emerald-400/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-200">
                          Open
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-sky-200/85">
                        {rest.cuisine_type} • {rest.city || "Metro"}
                      </p>
                      <p className="mt-1.5 line-clamp-2 text-sm text-slate-300/80">
                        {rest.tagline}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-400">{rest.opening_hours}</p>
                    </div>
                  </div>

                  <div className="mt-4 border-t border-white/10 pt-4">
                    <p className="mb-2 text-xs font-medium uppercase tracking-wider text-slate-300/70">
                      Instant Table QR Links
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {restTables.map((tbl) => (
                        <Link
                          key={tbl.qr_token}
                          href={`/r/${rest.slug}/t/${tbl.qr_token}`}
                          className="glass-btn-secondary inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium hover:border-sky-300/50"
                        >
                          <QrCode className="h-3.5 w-3.5 text-sky-300" />
                          <span>{tbl.table_number}</span>
                          <span className="text-slate-400">({tbl.label})</span>
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Core Modules Grid */}
        <section className="mt-12">
          <h2 className="mb-5 text-xl font-semibold tracking-tight text-white sm:text-2xl">
            Complete End-to-End Platform Modules
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {modules.map((m) => (
              <Link
                key={m.title}
                href={m.href}
                className="glass-card glass-card-hover block rounded-2xl p-5"
              >
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/10">
                  {m.icon}
                </div>
                <h3 className="text-base font-semibold text-white">{m.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-300/80">{m.desc}</p>
              </Link>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
