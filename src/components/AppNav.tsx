"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChefHat,
  ClipboardList,
  Download,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from "lucide-react";
import type { SessionUser } from "@/types/domain";
import { ModalGlass } from "./GlassUI";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function AppNav({ user }: { user: SessionUser | null }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installHelpOpen, setInstallHelpOpen] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  async function handleInstallClick() {
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstallPrompt(null);
      }
      return;
    }
    setInstallHelpOpen(true);
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const navLinks: { href: string; label: string; icon: React.ReactNode; show: boolean }[] = [
    {
      href: "/admin",
      label: "Super Admin",
      icon: <ShieldCheck className="h-4 w-4" />,
      show: user?.role === "super_admin",
    },
    {
      href: "/dashboard",
      label: "Owner Studio",
      icon: <LayoutDashboard className="h-4 w-4" />,
      show: user?.role === "owner" || user?.role === "super_admin",
    },
    {
      href: "/kitchen",
      label: "Kitchen KDS",
      icon: <ChefHat className="h-4 w-4" />,
      show: user?.role === "kitchen" || user?.role === "owner" || user?.role === "super_admin",
    },
    {
      href: "/staff",
      label: "Staff Floor",
      icon: <ClipboardList className="h-4 w-4" />,
      show: user?.role === "staff" || user?.role === "owner" || user?.role === "super_admin",
    },
    {
      href: "/scan",
      label: "QR Scanner",
      icon: <QrCode className="h-4 w-4" />,
      show: true,
    },
  ];

  const visibleLinks = navLinks.filter((l) => l.show);

  return (
    <header className="no-print sticky top-3 z-40 mx-auto max-w-7xl px-3 sm:px-6">
      <div className="glass-nav flex items-center justify-between rounded-2xl px-4 py-2.5 sm:rounded-full sm:px-5">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-300 via-amber-400 to-amber-600 text-slate-950 shadow-lg shadow-amber-500/30">
            <Sparkles className="h-4 w-4" />
          </span>
          <div className="leading-tight">
            <span className="block text-sm font-semibold uppercase tracking-[0.14em] text-white">
              GlassPlate
            </span>
            <span className="block text-[11px] text-amber-200/75">
              {user?.restaurantName || "QR Dining OS"}
            </span>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-1 lg:flex">
          {visibleLinks.map((item) => {
            const active = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? "bg-white/18 text-white shadow-inner shadow-white/20"
                    : "text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                {item.icon}
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* User / Auth Controls */}
        <div className="hidden items-center gap-2 lg:flex">
          <button
            type="button"
            onClick={handleInstallClick}
            className="glass-btn-secondary flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium text-sky-200"
          >
            <Download className="h-3.5 w-3.5" />
            Download App
          </button>
          {user ? (
            <>
              <div className="flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-3 py-1 text-xs text-slate-200">
                <UserCheck className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                <span className="max-w-[110px] truncate font-medium">{user.fullName}</span>
                <span className="hidden whitespace-nowrap rounded-full bg-sky-400/20 px-2 py-0.5 text-[10px] uppercase tracking-wider text-sky-200 xl:inline">
                  {user.role.replace("_", " ")}
                </span>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="glass-btn-secondary flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="glass-btn-secondary whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-medium"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="glass-btn-primary whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-semibold"
              >
                Register Restaurant
              </Link>
            </>
          )}
        </div>

        {/* Mobile Toggle */}
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label="Toggle menu"
          className="glass-btn-secondary flex h-9 w-9 items-center justify-center rounded-xl lg:hidden"
        >
          {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="glass-panel mt-2 space-y-2 rounded-2xl p-3 lg:hidden">
          <div className="grid grid-cols-2 gap-2">
            {visibleLinks.map((item) => {
              const active = pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-medium ${
                    active ? "bg-white/20 text-white" : "bg-white/5 text-slate-200"
                  }`}
                >
                  {item.icon}
                  {item.label}
                </Link>
              );
            })}
          </div>
          <div className="flex items-center justify-between border-t border-white/10 pt-2">
            {user ? (
              <>
                <span className="text-xs text-slate-300">
                  {user.fullName} ({user.role.replace("_", " ")})
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="glass-btn-secondary rounded-full px-3 py-1.5 text-xs"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <div className="flex w-full gap-2">
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="glass-btn-secondary flex-1 rounded-xl py-2 text-center text-xs font-medium"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  onClick={() => setMobileOpen(false)}
                  className="glass-btn-primary flex-1 rounded-xl py-2 text-center text-xs font-semibold"
                >
                  Register
                </Link>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={handleInstallClick}
            className="glass-btn-secondary flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium text-sky-200"
          >
            <Download className="h-3.5 w-3.5" />
            Download / Install App
          </button>
        </div>
      )}

      <ModalGlass
        open={installHelpOpen}
        onClose={() => setInstallHelpOpen(false)}
        title="Download & Install GlassPlate App"
        subtitle="Install GlassPlate as a standalone app on Mobile or Desktop."
      >
        <div className="space-y-3 text-xs leading-relaxed text-slate-200">
          <div className="glass-card rounded-2xl p-3.5">
            <div className="font-semibold text-white">Android / Chrome / Edge (PC &amp; Mobile)</div>
            <p className="mt-1 text-slate-300/80">
              Open the browser menu (⋮) or address bar install icon and click{" "}
              <strong>Install GlassPlate</strong> / <strong>Add to Home Screen</strong>.
            </p>
          </div>
          <div className="glass-card rounded-2xl p-3.5">
            <div className="font-semibold text-white">iPhone / iPad (Safari)</div>
            <p className="mt-1 text-slate-300/80">
              Tap the <strong>Share</strong> icon (square with arrow) and choose{" "}
              <strong>Add to Home Screen</strong>.
            </p>
          </div>
        </div>
      </ModalGlass>
    </header>
  );
}
