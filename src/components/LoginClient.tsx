"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, KeyRound, Lock, Mail, Sparkles } from "lucide-react";

const DEMO_ACCOUNTS = [
  { label: "Super Admin", email: "admin@glassplate.app", role: "Platform Oversight" },
  { label: "Owner (Lumiere)", email: "owner@lumiere.app", role: "Menu, QR & Analytics" },
  { label: "Kitchen KDS", email: "kitchen@lumiere.app", role: "Live Prep Queue" },
  { label: "Staff Floor", email: "staff@lumiere.app", role: "Tables & Cash Desk" },
  { label: "Owner (Verdant)", email: "owner@verdant.app", role: "2nd Tenant Isolation" },
];

function LoginForm({ showDemoQuickFill }: { showDemoQuickFill: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submitLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign in failed.");
        return;
      }

      const roleDefaults: Record<string, string> = {
        super_admin: "/admin",
        owner: "/dashboard",
        kitchen: "/kitchen",
        staff: "/staff",
      };
      const destination = nextPath || roleDefaults[data.user.role] || "/";
      router.push(destination);
      router.refresh();
    } catch {
      setError("Network error while signing in.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-12">
      <div
        className={`grid w-full gap-6 ${
          showDemoQuickFill ? "max-w-4xl md:grid-cols-5" : "max-w-md"
        }`}
      >
        <div
          className={`glass-panel rounded-3xl p-6 sm:p-8 ${
            showDemoQuickFill ? "md:col-span-3" : ""
          }`}
        >
          <Link
            href="/"
            className="mb-6 inline-flex items-center gap-2 text-xs text-slate-300 hover:text-white"
          >
            <Sparkles className="h-4 w-4 text-sky-300" />
            <span>Back to GlassPlate</span>
          </Link>

          <h1 className="text-2xl font-semibold tracking-tight text-white">Welcome back</h1>
          <p className="mt-1 text-sm text-slate-300/75">
            Sign in to your Restaurant Owner, Kitchen, Staff, or Admin workspace.
          </p>

          {error && (
            <div className="mt-4 rounded-2xl border border-rose-400/35 bg-rose-500/15 px-4 py-3 text-sm text-rose-200">
              {error}
            </div>
          )}

          <form onSubmit={submitLogin} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@restaurant.com"
                  className="glass-input w-full rounded-2xl py-3 pl-10 pr-4 text-sm"
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-xs font-medium text-slate-300">Password</label>
                <Link
                  href="/forgot-password"
                  className="text-xs font-medium text-sky-300 hover:underline"
                >
                  Forgot Password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="glass-input w-full rounded-2xl py-3 pl-10 pr-4 text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="glass-btn-primary flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-semibold disabled:opacity-60"
            >
              {loading ? "Signing in..." : "Sign In"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-slate-300/75">
            Opening a new restaurant or hotel?{" "}
            <Link href="/register" className="font-medium text-sky-300 hover:underline">
              Create your account
            </Link>
          </p>
        </div>

        {showDemoQuickFill && (
          <div className="glass-panel flex flex-col justify-between rounded-3xl p-6 md:col-span-2">
            <div>
              <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-300">
                <KeyRound className="h-4 w-4" />
                Local Demo Quick-Fill
              </div>
              <p className="text-xs leading-relaxed text-slate-300/80">
                Tap any role below to populate its local demo email and password (
                <code className="rounded bg-white/10 px-1.5 py-0.5 text-slate-100">Demo1234!</code>
                ), then click Sign In. (Automatically hidden on Render production.)
              </p>

              <div className="mt-4 space-y-2">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword("Demo1234!");
                      setError("");
                    }}
                    className="glass-card glass-card-hover flex w-full items-center justify-between rounded-2xl px-3.5 py-2.5 text-left"
                  >
                    <div>
                      <div className="text-xs font-semibold text-white">{acc.label}</div>
                      <div className="text-[11px] text-slate-400">{acc.email}</div>
                    </div>
                    <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-sky-200">
                      {acc.role}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-5 rounded-2xl border border-white/10 bg-white/5 p-3 text-[11px] text-slate-300/80">
              Customers do not need a login—they simply scan a table QR code to browse &amp; order.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function LoginClient({ showDemoQuickFill }: { showDemoQuickFill: boolean }) {
  return (
    <Suspense fallback={<div className="p-10 text-center text-sm text-slate-300">Loading...</div>}>
      <LoginForm showDemoQuickFill={showDemoQuickFill} />
    </Suspense>
  );
}
