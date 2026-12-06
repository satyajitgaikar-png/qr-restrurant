"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Building2,
  CheckCircle2,
  CreditCard,
  DollarSign,
  Download,
  ExternalLink,
  Plus,
  RefreshCw,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Users,
} from "lucide-react";
import { formatCurrency, formatDateTime } from "@/lib/format";
import type { PlatformSettings, Restaurant, SubscriptionPlanRecord } from "@/types/domain";
import { ModalGlass, StatusPill } from "./GlassUI";

interface AdminRestaurant extends Restaurant {
  order_count: number;
  total_revenue: number;
  table_count: number;
  owner_email: string | null;
}

interface AdminUser {
  id: string;
  email: string;
  full_name: string;
  role: string;
  restaurant_id: string | null;
  restaurant_name: string | null;
  is_active: number;
  created_at: string;
}

interface AdminOverviewData {
  restaurants: AdminRestaurant[];
  users: AdminUser[];
  plans: SubscriptionPlanRecord[];
  settings: PlatformSettings;
  summary: {
    totalRestaurants: number;
    activeRestaurants: number;
    totalUsers: number;
    totalOrders: number;
    totalGmv: number;
  };
}

export function AdminDashboardClient() {
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [tab, setTab] = useState<"restaurants" | "users" | "plans" | "settings">("restaurants");
  const [search, setSearch] = useState("");
  const [savingMsg, setSavingMsg] = useState("");
  const [settingsForm, setSettingsForm] = useState<PlatformSettings | null>(null);
  const [testEmailForm, setTestEmailForm] = useState({ toEmail: "", senderEmail: "" });
  const [testEmailStatus, setTestEmailStatus] = useState("");
  const [adminCreds, setAdminCreds] = useState({
    currentPassword: "",
    newFullName: "",
    newEmail: "",
    newPhone: "",
    newPassword: "",
  });
  const [adminCredStatus, setAdminCredStatus] = useState("");
  const [clientModalOpen, setClientModalOpen] = useState(false);
  const [clientForm, setClientForm] = useState({
    restaurantName: "",
    ownerName: "",
    ownerEmail: "",
    ownerPhone: "",
    ownerPassword: "",
    cuisineType: "Contemporary",
    city: "",
    subscriptionPlan: "pro" as "starter" | "pro" | "enterprise",
  });
  const [clientErr, setClientErr] = useState("");

  const loadOverview = useCallback(async () => {
    const res = await fetch("/api/admin/overview");
    if (res.ok) {
      const json: AdminOverviewData = await res.json();
      setData(json);
      setSettingsForm(json.settings);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  async function patchRestaurant(
    id: string,
    payload: Partial<{
      subscription_plan: string;
      subscription_status: string;
      is_approved: number;
      is_active: number;
    }>
  ) {
    const res = await fetch(`/api/admin/restaurants/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      setSavingMsg("Restaurant updated.");
      loadOverview();
      setTimeout(() => setSavingMsg(""), 2500);
    }
  }

  async function patchUser(id: string, payload: { is_active?: number; role?: string }) {
    const res = await fetch(`/api/admin/users/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      setSavingMsg("User updated.");
      loadOverview();
      setTimeout(() => setSavingMsg(""), 2500);
    }
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!settingsForm) return;
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        platform_name: settingsForm.platform_name,
        support_email: settingsForm.support_email,
        default_currency: settingsForm.default_currency,
        tax_rate_percent: Number(settingsForm.tax_rate_percent),
        service_fee_percent: Number(settingsForm.service_fee_percent),
        allow_self_registration: Number(settingsForm.allow_self_registration),
        maintenance_mode: Number(settingsForm.maintenance_mode),
      }),
    });
    if (res.ok) {
      setSavingMsg("Platform settings saved.");
      loadOverview();
      setTimeout(() => setSavingMsg(""), 2500);
    }
  }

  async function sendTestEmail(e: React.FormEvent) {
    e.preventDefault();
    setTestEmailStatus("Sending...");
    const res = await fetch("/api/admin/test-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        toEmail: testEmailForm.toEmail,
        senderEmail: testEmailForm.senderEmail || undefined,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setTestEmailStatus(`Sent! Message ID: ${json.messageId || "OK"}`);
    } else {
      setTestEmailStatus(`Error: ${json.error || "Failed to send"}`);
    }
  }

  async function updateSuperAdminAccount(e: React.FormEvent) {
    e.preventDefault();
    setAdminCredStatus("Updating...");
    const res = await fetch("/api/auth/change-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        currentPassword: adminCreds.currentPassword,
        newFullName: adminCreds.newFullName || undefined,
        newEmail: adminCreds.newEmail || undefined,
        newPhone: adminCreds.newPhone || undefined,
        newPassword: adminCreds.newPassword || undefined,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setAdminCredStatus("Private Super Admin credentials updated!");
      setAdminCreds({
        currentPassword: "",
        newFullName: "",
        newEmail: "",
        newPhone: "",
        newPassword: "",
      });
      loadOverview();
    } else {
      setAdminCredStatus(`Error: ${json.error || "Failed to update"}`);
    }
  }

  async function createClientRestaurant(e: React.FormEvent) {
    e.preventDefault();
    setClientErr("");
    const res = await fetch("/api/admin/restaurants", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(clientForm),
    });
    const json = await res.json();
    if (!res.ok) {
      setClientErr(json.error || "Failed to create client restaurant.");
      return;
    }
    setClientModalOpen(false);
    setClientForm({
      restaurantName: "",
      ownerName: "",
      ownerEmail: "",
      ownerPhone: "",
      ownerPassword: "",
      cuisineType: "Contemporary",
      city: "",
      subscriptionPlan: "pro",
    });
    setSavingMsg("Client restaurant created & provisioned!");
    loadOverview();
    setTimeout(() => setSavingMsg(""), 3000);
  }

  if (!data) {
    return (
      <div className="glass-panel rounded-3xl p-10 text-center text-sm text-slate-300">
        Loading Super Admin Control Center...
      </div>
    );
  }

  const filteredRestaurants = data.restaurants.filter(
    (r) =>
      r.name.toLowerCase().includes(search.toLowerCase()) ||
      r.city.toLowerCase().includes(search.toLowerCase()) ||
      (r.owner_email || "").toLowerCase().includes(search.toLowerCase())
  );

  const filteredUsers = data.users.filter(
    (u) =>
      u.full_name.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase()) ||
      (u.restaurant_name || "").toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="glass-panel flex flex-wrap items-center justify-between gap-4 rounded-3xl p-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-300">
            <ShieldCheck className="h-4 w-4" />
            Super Admin Control Center
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">
            Multi-Tenant Platform Management
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {savingMsg && (
            <span className="rounded-full border border-emerald-300/35 bg-emerald-400/15 px-3 py-1 text-xs text-emerald-200">
              {savingMsg}
            </span>
          )}
          <button
            type="button"
            onClick={() => setClientModalOpen(true)}
            className="glass-btn-primary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Client Restaurant
          </button>
          <a
            href="/api/admin/export"
            className="glass-btn-secondary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium"
          >
            <Download className="h-3.5 w-3.5" />
            Download Backup
          </a>
          <button
            type="button"
            onClick={loadOverview}
            className="glass-btn-secondary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="glass-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-300/75">
            <span>Registered Restaurants</span>
            <Building2 className="h-4 w-4 text-sky-300" />
          </div>
          <div className="mt-2 text-2xl font-semibold tabular-nums text-white">
            {data.summary.totalRestaurants}
          </div>
          <div className="mt-1 text-xs text-emerald-300">
            {data.summary.activeRestaurants} active venues
          </div>
        </div>
        <div className="glass-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-300/75">
            <span>Platform Accounts</span>
            <Users className="h-4 w-4 text-indigo-300" />
          </div>
          <div className="mt-2 text-2xl font-semibold tabular-nums text-white">
            {data.summary.totalUsers}
          </div>
          <div className="mt-1 text-xs text-slate-400">Owners, kitchen &amp; staff</div>
        </div>
        <div className="glass-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-300/75">
            <span>Total QR Orders</span>
            <ShoppingBag className="h-4 w-4 text-amber-300" />
          </div>
          <div className="mt-2 text-2xl font-semibold tabular-nums text-white">
            {data.summary.totalOrders}
          </div>
          <div className="mt-1 text-xs text-slate-400">Across all tenants</div>
        </div>
        <div className="glass-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-300/75">
            <span>Platform Paid GMV</span>
            <DollarSign className="h-4 w-4 text-emerald-300" />
          </div>
          <div className="mt-2 text-2xl font-semibold tabular-nums text-white">
            {formatCurrency(data.summary.totalGmv)}
          </div>
          <div className="mt-1 text-xs text-slate-400">Settled payments</div>
        </div>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="glass-panel inline-flex flex-wrap gap-1 rounded-full p-1">
          {[
            { id: "restaurants", label: "Restaurants", icon: <Building2 className="h-3.5 w-3.5" /> },
            { id: "users", label: "Users", icon: <Users className="h-3.5 w-3.5" /> },
            { id: "plans", label: "Subscriptions", icon: <CreditCard className="h-3.5 w-3.5" /> },
            { id: "settings", label: "Settings", icon: <Settings className="h-3.5 w-3.5" /> },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium transition ${
                tab === item.id
                  ? "bg-white/18 text-white shadow-inner shadow-white/20"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </div>

        {(tab === "restaurants" || tab === "users") && (
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${tab}...`}
            className="glass-input w-full rounded-full px-4 py-2 text-xs sm:w-64"
          />
        )}
      </div>

      {/* Tab Content */}
      {tab === "restaurants" && (
        <div className="glass-panel overflow-x-auto rounded-3xl p-4 sm:p-6">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs uppercase tracking-wider text-slate-400">
                <th className="pb-3 font-medium">Restaurant</th>
                <th className="pb-3 font-medium">Plan</th>
                <th className="pb-3 font-medium">Sub Status</th>
                <th className="pb-3 font-medium">Tables / Orders</th>
                <th className="pb-3 font-medium">Paid Revenue</th>
                <th className="pb-3 font-medium">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {filteredRestaurants.map((rest) => (
                <tr key={rest.id} className="align-middle">
                  <td className="py-4 pr-3">
                    <div className="font-semibold text-white">{rest.name}</div>
                    <div className="text-xs text-slate-400">
                      {rest.owner_email || rest.email} • {rest.city || "N/A"}
                    </div>
                  </td>
                  <td className="py-4 pr-3">
                    <select
                      aria-label={`Plan for ${rest.name}`}
                      value={rest.subscription_plan}
                      onChange={(e) =>
                        patchRestaurant(rest.id, { subscription_plan: e.target.value })
                      }
                      className="glass-input rounded-xl px-2.5 py-1.5 text-xs capitalize"
                    >
                      <option value="starter">Starter</option>
                      <option value="pro">Pro</option>
                      <option value="enterprise">Enterprise</option>
                    </select>
                  </td>
                  <td className="py-4 pr-3">
                    <select
                      aria-label={`Subscription status for ${rest.name}`}
                      value={rest.subscription_status}
                      onChange={(e) =>
                        patchRestaurant(rest.id, { subscription_status: e.target.value })
                      }
                      className="glass-input rounded-xl px-2.5 py-1.5 text-xs capitalize"
                    >
                      <option value="active">Active</option>
                      <option value="trial">Trial</option>
                      <option value="past_due">Past Due</option>
                      <option value="suspended">Suspended</option>
                    </select>
                  </td>
                  <td className="py-4 pr-3 tabular-nums text-xs text-slate-200">
                    {rest.table_count} tables • {rest.order_count} orders
                  </td>
                  <td className="py-4 pr-3 font-semibold tabular-nums text-emerald-300">
                    {formatCurrency(rest.total_revenue, rest.currency)}
                  </td>
                  <td className="py-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          patchRestaurant(rest.id, {
                            is_active: rest.is_active ? 0 : 1,
                          })
                        }
                        className={`rounded-full px-3 py-1 text-xs font-medium ${
                          rest.is_active
                            ? "border border-emerald-400/35 bg-emerald-400/15 text-emerald-200"
                            : "border border-rose-400/35 bg-rose-400/15 text-rose-200"
                        }`}
                      >
                        {rest.is_active ? "Active" : "Disabled"}
                      </button>
                      <Link
                        href={`/dashboard?restaurantId=${rest.id}`}
                        className="glass-btn-secondary inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs"
                      >
                        Inspect
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "users" && (
        <div className="glass-panel overflow-x-auto rounded-3xl p-4 sm:p-6">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs uppercase tracking-wider text-slate-400">
                <th className="pb-3 font-medium">User</th>
                <th className="pb-3 font-medium">Role</th>
                <th className="pb-3 font-medium">Restaurant</th>
                <th className="pb-3 font-medium">Created</th>
                <th className="pb-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {filteredUsers.map((u) => (
                <tr key={u.id}>
                  <td className="py-3.5 pr-3">
                    <div className="font-medium text-white">{u.full_name}</div>
                    <div className="text-xs text-slate-400">{u.email}</div>
                  </td>
                  <td className="py-3.5 pr-3">
                    <StatusPill className="border-sky-300/30 bg-sky-400/15 text-sky-200 capitalize">
                      {u.role.replace("_", " ")}
                    </StatusPill>
                  </td>
                  <td className="py-3.5 pr-3 text-xs text-slate-300">
                    {u.restaurant_name || "Platform Global"}
                  </td>
                  <td className="py-3.5 pr-3 text-xs text-slate-400">
                    {formatDateTime(u.created_at)}
                  </td>
                  <td className="py-3.5">
                    {u.role === "super_admin" ? (
                      <span className="text-xs text-slate-400">Protected</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => patchUser(u.id, { is_active: u.is_active ? 0 : 1 })}
                        className={`rounded-full px-3 py-1 text-xs font-medium ${
                          u.is_active
                            ? "border border-emerald-400/35 bg-emerald-400/15 text-emerald-200"
                            : "border border-rose-400/35 bg-rose-400/15 text-rose-200"
                        }`}
                      >
                        {u.is_active ? "Active" : "Suspended"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "plans" && (
        <div className="grid gap-4 md:grid-cols-3">
          {data.plans.map((p) => {
            const count = data.restaurants.filter((r) => r.subscription_plan === p.code).length;
            const features: string[] = JSON.parse(p.features_json || "[]");
            return (
              <div key={p.id} className="glass-panel rounded-3xl p-6">
                <div className="flex items-center justify-between">
                  <span className="text-base font-semibold text-white">{p.name}</span>
                  <StatusPill className="border-sky-300/30 bg-sky-400/15 text-sky-200">
                    {count} restaurants
                  </StatusPill>
                </div>
                <div className="mt-3 text-3xl font-bold tabular-nums text-white">
                  {formatCurrency(p.price_monthly)}
                  <span className="text-sm font-normal text-slate-400">/mo</span>
                </div>
                <p className="mt-2 text-xs text-slate-300/80">
                  Max {p.max_tables} tables • {p.max_menu_items} menu items
                </p>
                <ul className="mt-4 space-y-2 border-t border-white/10 pt-4 text-xs text-slate-200">
                  {features.map((f) => (
                    <li key={f} className="flex items-center gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
                      {f}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}

      {tab === "settings" && settingsForm && (
        <form onSubmit={saveSettings} className="glass-panel max-w-2xl space-y-4 rounded-3xl p-6">
          <h2 className="text-lg font-semibold text-white">Global Platform Settings</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-300">Platform Name</label>
              <input
                value={settingsForm.platform_name}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, platform_name: e.target.value })
                }
                className="glass-input w-full rounded-2xl px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Support Email</label>
              <input
                type="email"
                value={settingsForm.support_email}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, support_email: e.target.value })
                }
                className="glass-input w-full rounded-2xl px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Default Currency</label>
              <input
                value={settingsForm.default_currency}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, default_currency: e.target.value })
                }
                className="glass-input w-full rounded-2xl px-4 py-2.5 text-sm uppercase"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Default Tax Rate (%)</label>
              <input
                type="number"
                step="0.1"
                value={settingsForm.tax_rate_percent}
                onChange={(e) =>
                  setSettingsForm({
                    ...settingsForm,
                    tax_rate_percent: Number(e.target.value),
                  })
                }
                className="glass-input w-full rounded-2xl px-4 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 pt-2">
            <label className="flex items-center gap-2 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={Boolean(settingsForm.allow_self_registration)}
                onChange={(e) =>
                  setSettingsForm({
                    ...settingsForm,
                    allow_self_registration: e.target.checked ? 1 : 0,
                  })
                }
                className="h-4 w-4 rounded accent-sky-400"
              />
              Allow Restaurant Self-Registration
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={Boolean(settingsForm.maintenance_mode)}
                onChange={(e) =>
                  setSettingsForm({
                    ...settingsForm,
                    maintenance_mode: e.target.checked ? 1 : 0,
                  })
                }
                className="h-4 w-4 rounded accent-rose-400"
              />
              Maintenance Mode
            </label>
          </div>

          <button type="submit" className="glass-btn-primary rounded-full px-6 py-2.5 text-xs font-semibold">
            Save Platform Settings
          </button>
        </form>
      )}

      {tab === "settings" && (
        <form onSubmit={sendTestEmail} className="glass-panel max-w-2xl space-y-4 rounded-3xl p-6">
          <h2 className="text-lg font-semibold text-white">Brevo Transactional Email Test</h2>
          <p className="text-xs text-slate-300/80">
            Test your configured Brevo API key. Use a verified sender address from your Brevo account if required.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-300">Recipient Email</label>
              <input
                type="email"
                required
                value={testEmailForm.toEmail}
                onChange={(e) => setTestEmailForm({ ...testEmailForm, toEmail: e.target.value })}
                placeholder="you@example.com"
                className="glass-input w-full rounded-2xl px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Verified Sender Email (Optional)</label>
              <input
                type="email"
                value={testEmailForm.senderEmail}
                onChange={(e) => setTestEmailForm({ ...testEmailForm, senderEmail: e.target.value })}
                placeholder="verified@yourdomain.com"
                className="glass-input w-full rounded-2xl px-4 py-2.5 text-sm"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" className="glass-btn-secondary rounded-full px-5 py-2 text-xs font-semibold">
              Send Brevo Test Email
            </button>
            {testEmailStatus && <span className="text-xs text-sky-200">{testEmailStatus}</span>}
          </div>
        </form>
      )}

      {tab === "settings" && (
        <form onSubmit={updateSuperAdminAccount} className="glass-panel max-w-2xl space-y-4 rounded-3xl p-6">
          <h2 className="text-lg font-semibold text-white">Private Super Admin Account Setup</h2>
          <p className="text-xs text-slate-300/80">
            Replace the default demo credentials with your private Super Admin email and strong password (8+ chars, letters + numbers).
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-300">Current Password</label>
              <input
                type="password"
                required
                value={adminCreds.currentPassword}
                onChange={(e) => setAdminCreds({ ...adminCreds, currentPassword: e.target.value })}
                placeholder="Demo1234!"
                className="glass-input w-full rounded-2xl px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">New Full Name (Optional)</label>
              <input
                value={adminCreds.newFullName}
                onChange={(e) => setAdminCreds({ ...adminCreds, newFullName: e.target.value })}
                placeholder="Your Name"
                className="glass-input w-full rounded-2xl px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Private Admin Email</label>
              <input
                type="email"
                value={adminCreds.newEmail}
                onChange={(e) => setAdminCreds({ ...adminCreds, newEmail: e.target.value })}
                placeholder="founder@yourdomain.com"
                className="glass-input w-full rounded-2xl px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Recovery Mobile Number</label>
              <input
                type="tel"
                value={adminCreds.newPhone}
                onChange={(e) => setAdminCreds({ ...adminCreds, newPhone: e.target.value })}
                placeholder="+91 98765 43210"
                className="glass-input w-full rounded-2xl px-4 py-2.5 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs text-slate-300">New Strong Password</label>
              <input
                type="password"
                minLength={8}
                value={adminCreds.newPassword}
                onChange={(e) => setAdminCreds({ ...adminCreds, newPassword: e.target.value })}
                placeholder="Min 8 chars + number"
                className="glass-input w-full rounded-2xl px-4 py-2.5 text-sm"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" className="glass-btn-primary rounded-full px-5 py-2.5 text-xs font-semibold">
              Update Private Super Admin
            </button>
            {adminCredStatus && <span className="text-xs text-emerald-200">{adminCredStatus}</span>}
          </div>
        </form>
      )}

      <ModalGlass
        open={clientModalOpen}
        onClose={() => setClientModalOpen(false)}
        title="Provision Client Restaurant"
        subtitle="Create a new restaurant workspace and owner credentials as Super Admin."
      >
        <form onSubmit={createClientRestaurant} className="space-y-3.5">
          {clientErr && (
            <div className="rounded-2xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
              {clientErr}
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-300">Restaurant Name</label>
              <input
                required
                value={clientForm.restaurantName}
                onChange={(e) => setClientForm({ ...clientForm, restaurantName: e.target.value })}
                placeholder="Royal Spice Hotel"
                className="glass-input w-full rounded-2xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Owner Full Name</label>
              <input
                required
                value={clientForm.ownerName}
                onChange={(e) => setClientForm({ ...clientForm, ownerName: e.target.value })}
                placeholder="Rohan Verma"
                className="glass-input w-full rounded-2xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Owner Email</label>
              <input
                required
                type="email"
                value={clientForm.ownerEmail}
                onChange={(e) => setClientForm({ ...clientForm, ownerEmail: e.target.value })}
                placeholder="owner@royalspice.com"
                className="glass-input w-full rounded-2xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Owner Mobile</label>
              <input
                type="tel"
                value={clientForm.ownerPhone}
                onChange={(e) => setClientForm({ ...clientForm, ownerPhone: e.target.value })}
                placeholder="+91 98765 43210"
                className="glass-input w-full rounded-2xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Initial Password (8+ chars)</label>
              <input
                required
                minLength={8}
                type="password"
                value={clientForm.ownerPassword}
                onChange={(e) => setClientForm({ ...clientForm, ownerPassword: e.target.value })}
                placeholder="ClientPass2026!"
                className="glass-input w-full rounded-2xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Plan</label>
              <select
                value={clientForm.subscriptionPlan}
                onChange={(e) =>
                  setClientForm({
                    ...clientForm,
                    subscriptionPlan: e.target.value as "starter" | "pro" | "enterprise",
                  })
                }
                className="glass-input w-full rounded-2xl px-3.5 py-2 text-sm"
              >
                <option value="starter">Starter</option>
                <option value="pro">Pro</option>
                <option value="enterprise">Enterprise</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Cuisine</label>
              <input
                value={clientForm.cuisineType}
                onChange={(e) => setClientForm({ ...clientForm, cuisineType: e.target.value })}
                className="glass-input w-full rounded-2xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">City</label>
              <input
                value={clientForm.city}
                onChange={(e) => setClientForm({ ...clientForm, city: e.target.value })}
                placeholder="Mumbai"
                className="glass-input w-full rounded-2xl px-3.5 py-2 text-sm"
              />
            </div>
          </div>
          <button type="submit" className="glass-btn-primary w-full rounded-full py-2.5 text-sm font-semibold">
            Create Client &amp; Send Welcome Email
          </button>
        </form>
      </ModalGlass>
    </div>
  );
}
