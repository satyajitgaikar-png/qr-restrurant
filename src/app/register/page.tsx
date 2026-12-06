"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Sparkles, Store } from "lucide-react";

const PLANS = [
  { code: "starter", name: "Starter Bistro", price: "$29/mo", detail: "Up to 12 QR tables" },
  { code: "pro", name: "Pro Dining", price: "$79/mo", detail: "Up to 50 QR tables + Analytics" },
  { code: "enterprise", name: "Hotel & Resort", price: "$199/mo", detail: "250+ rooms/tables" },
] as const;

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    password: "",
    restaurantName: "",
    cuisineType: "Contemporary Dining",
    phone: "",
    address: "",
    city: "",
    subscriptionPlan: "pro" as "starter" | "pro" | "enterprise",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Registration failed.");
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Network error during registration.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="glass-panel w-full max-w-3xl rounded-3xl p-6 sm:p-10">
        <div className="mb-6 flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-2 text-xs text-slate-300 hover:text-white">
            <Sparkles className="h-4 w-4 text-sky-300" />
            GlassPlate Home
          </Link>
          <Link href="/login" className="text-xs font-medium text-sky-300 hover:underline">
            Already registered? Sign In
          </Link>
        </div>

        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-400 to-indigo-500 text-white shadow-lg shadow-sky-500/25">
            <Store className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-white">
              Register Your Restaurant or Hotel
            </h1>
            <p className="text-sm text-slate-300/75">
              Launch your isolated digital menu, table QR codes, Kitchen KDS, and analytics in seconds.
            </p>
          </div>
        </div>

        {error && (
          <div className="mt-5 rounded-2xl border border-rose-400/35 bg-rose-500/15 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Owner Full Name</label>
              <input
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                placeholder="Jordan Blake"
                className="glass-input w-full rounded-2xl px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Work Email</label>
              <input
                required
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="owner@myrestaurant.com"
                className="glass-input w-full rounded-2xl px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Password (8+ chars, letters + number)</label>
              <input
                required
                minLength={8}
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="Create a secure password"
                className="glass-input w-full rounded-2xl px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Restaurant / Hotel Name
              </label>
              <input
                required
                value={form.restaurantName}
                onChange={(e) => setForm({ ...form, restaurantName: e.target.value })}
                placeholder="The Azure Terrace"
                className="glass-input w-full rounded-2xl px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Cuisine / Concept</label>
              <input
                value={form.cuisineType}
                onChange={(e) => setForm({ ...form, cuisineType: e.target.value })}
                placeholder="Modern Mediterranean"
                className="glass-input w-full rounded-2xl px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Phone</label>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+1 (555) 234-5678"
                className="glass-input w-full rounded-2xl px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Street Address</label>
              <input
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="500 Ocean Drive"
                className="glass-input w-full rounded-2xl px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">City</label>
              <input
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                placeholder="Miami"
                className="glass-input w-full rounded-2xl px-4 py-2.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-2 block text-xs font-medium text-slate-300">Select Subscription Tier</label>
            <div className="grid gap-3 sm:grid-cols-3">
              {PLANS.map((plan) => {
                const selected = form.subscriptionPlan === plan.code;
                return (
                  <button
                    key={plan.code}
                    type="button"
                    onClick={() => setForm({ ...form, subscriptionPlan: plan.code })}
                    className={`glass-card rounded-2xl p-4 text-left transition ${
                      selected
                        ? "border-sky-400/70 bg-sky-400/15 ring-2 ring-sky-400/30"
                        : "hover:border-white/25"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-white">{plan.name}</span>
                      {selected && <Check className="h-4 w-4 text-sky-300" />}
                    </div>
                    <div className="mt-1 text-base font-bold text-sky-200">{plan.price}</div>
                    <div className="mt-1 text-[11px] text-slate-300/75">{plan.detail}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="glass-btn-primary flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-semibold disabled:opacity-60"
          >
            {loading ? "Creating Restaurant Workspace..." : "Create Restaurant & Open Dashboard"}
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
