"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  Check,
  ChefHat,
  Copy,
  CreditCard,
  DollarSign,
  Download,
  Edit3,
  ExternalLink,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  ShoppingBag,
  Store,
  Trash2,
  Upload,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import {
  formatCurrency,
  formatDateTime,
  formatRelativeMinutes,
  ORDER_STATUS_META,
} from "@/lib/format";
import type {
  MenuCategory,
  MenuItem,
  Order,
  OrderStatus,
  PaymentRecord,
  Restaurant,
  RestaurantTable,
} from "@/types/domain";
import { ModalGlass, StatusPill } from "./GlassUI";

interface AnalyticsPayload {
  kpis: {
    totalRevenue: number;
    pendingCollection: number;
    totalOrders: number;
    completedOrders: number;
    activeOrders: number;
    avgOrderValue: number;
    onlineRevenue: number;
    cashRevenue: number;
  };
  dailySeries: { date: string; revenue: number; orders: number }[];
  topItems: { item_name: string; total_qty: number; total_revenue: number }[];
  payments: PaymentRecord[];
  recentOrders: Order[];
}

interface TeamMember {
  id: string;
  email: string;
  full_name: string;
  role: string;
  is_active: number;
  created_at: string;
}

interface QrModalData {
  table: RestaurantTable;
  restaurantName: string;
  targetUrl: string;
  pngDataUrl: string;
  svg: string;
}

const PRESET_DISH_IMAGES = [
  { label: "Steak", url: "/images/dishes/steak.svg" },
  { label: "Salmon", url: "/images/dishes/salmon.svg" },
  { label: "Pasta", url: "/images/dishes/pasta.svg" },
  { label: "Salad", url: "/images/dishes/salad.svg" },
  { label: "Burger", url: "/images/dishes/burger.svg" },
  { label: "Pizza", url: "/images/dishes/pizza.svg" },
  { label: "Drink", url: "/images/dishes/drink.svg" },
  { label: "Dessert", url: "/images/dishes/dessert.svg" },
];

export function OwnerDashboardClient({ restaurantId }: { restaurantId: string }) {
  const qs = restaurantId ? `?restaurantId=${encodeURIComponent(restaurantId)}` : "";

  const [tab, setTab] = useState<"analytics" | "menu" | "tables" | "orders" | "profile" | "team">(
    "analytics"
  );
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [toast, setToast] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  // Modals
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [itemForm, setItemForm] = useState({
    category_id: "",
    name: "",
    description: "",
    price: "18.00",
    image_url: "/images/dishes/pasta.svg",
    dietary_tags: "",
    prep_time_mins: "15",
    is_available: true,
    is_featured: false,
  });

  const [newCategoryName, setNewCategoryName] = useState("");
  const [newTableForm, setNewTableForm] = useState({ table_number: "", label: "", capacity: "4" });
  const [qrModal, setQrModal] = useState<QrModalData | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [newMember, setNewMember] = useState({
    full_name: "",
    email: "",
    password: "",
    role: "kitchen" as "kitchen" | "staff" | "owner",
  });

  const notify = (msg: string) => {
    setToast(msg);
    setErrorMsg("");
    setTimeout(() => setToast(""), 3000);
  };

  const loadAll = useCallback(async () => {
    const [profRes, menuRes, tblRes, ordRes, anaRes, teamRes] = await Promise.all([
      fetch(`/api/restaurant/profile${qs}`),
      fetch(`/api/restaurant/menu${qs}`),
      fetch(`/api/restaurant/tables${qs}`),
      fetch(`/api/restaurant/orders${qs}`),
      fetch(`/api/restaurant/analytics${qs}`),
      fetch(`/api/restaurant/team${qs}`),
    ]);

    if (profRes.ok) setRestaurant((await profRes.json()).restaurant);
    if (menuRes.ok) {
      const m = await menuRes.json();
      setCategories(m.categories || []);
      setItems(m.items || []);
    }
    if (tblRes.ok) setTables((await tblRes.json()).tables || []);
    if (ordRes.ok) setOrders((await ordRes.json()).orders || []);
    if (anaRes.ok) setAnalytics(await anaRes.json());
    if (teamRes.ok) setTeam((await teamRes.json()).members || []);
  }, [qs]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Live SSE updates for orders/payments/tables
  useEffect(() => {
    if (!restaurant?.id) return;
    const es = new EventSource(`/api/events?restaurantId=${encodeURIComponent(restaurant.id)}`);
    es.addEventListener("update", () => {
      loadAll();
    });
    return () => es.close();
  }, [restaurant?.id, loadAll]);

  function openNewItemModal() {
    setEditingItem(null);
    setItemForm({
      category_id: categories[0]?.id || "",
      name: "",
      description: "",
      price: "16.00",
      image_url: "/images/dishes/pasta.svg",
      dietary_tags: "",
      prep_time_mins: "15",
      is_available: true,
      is_featured: false,
    });
    setItemModalOpen(true);
  }

  function openEditItemModal(it: MenuItem) {
    setEditingItem(it);
    setItemForm({
      category_id: it.category_id,
      name: it.name,
      description: it.description,
      price: String(it.price),
      image_url: it.image_url,
      dietary_tags: it.dietary_tags,
      prep_time_mins: String(it.prep_time_mins),
      is_available: Boolean(it.is_available),
      is_featured: Boolean(it.is_featured),
    });
    setItemModalOpen(true);
  }

  async function saveMenuItem(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      category_id: itemForm.category_id,
      name: itemForm.name,
      description: itemForm.description,
      price: Number(itemForm.price),
      image_url: itemForm.image_url,
      dietary_tags: itemForm.dietary_tags,
      prep_time_mins: Number(itemForm.prep_time_mins) || 15,
      is_available: itemForm.is_available,
      is_featured: itemForm.is_featured,
    };

    const url = editingItem
      ? `/api/restaurant/menu/${editingItem.id}${qs}`
      : `/api/restaurant/menu${qs}`;
    const res = await fetch(url, {
      method: editingItem ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Failed to save item.");
      return;
    }
    setItemModalOpen(false);
    notify(editingItem ? "Dish updated." : "Dish added to menu.");
    loadAll();
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/upload", { method: "POST", body: fd });
    const data = await res.json();
    if (res.ok && data.url) {
      setItemForm((prev) => ({ ...prev, image_url: data.url }));
      notify("Image uploaded.");
    } else {
      setErrorMsg(data.error || "Upload failed.");
    }
  }

  async function toggleItemAvailable(it: MenuItem) {
    await fetch(`/api/restaurant/menu/${it.id}${qs}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_available: !it.is_available }),
    });
    loadAll();
  }

  async function deleteItem(it: MenuItem) {
    const res = await fetch(`/api/restaurant/menu/${it.id}${qs}`, { method: "DELETE" });
    const data = await res.json();
    notify(data.message || "Dish removed.");
    loadAll();
  }

  async function addCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    const res = await fetch(`/api/restaurant/categories${qs}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newCategoryName }),
    });
    if (res.ok) {
      setNewCategoryName("");
      notify("Category created.");
      loadAll();
    }
  }

  async function createTable(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch(`/api/restaurant/tables${qs}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        table_number: newTableForm.table_number,
        label: newTableForm.label,
        capacity: Number(newTableForm.capacity) || 4,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Failed to add table.");
      return;
    }
    setNewTableForm({ table_number: "", label: "", capacity: "4" });
    notify("Table & unique QR token created.");
    loadAll();
  }

  async function openQrCode(tableId: string) {
    const origin = window.location.origin;
    const sep = qs ? "&" : "?";
    const res = await fetch(
      `/api/restaurant/qr/${tableId}${qs}${sep}origin=${encodeURIComponent(origin)}`
    );
    if (res.ok) {
      setQrModal(await res.json());
      setCopiedUrl(false);
    }
  }

  async function regenerateQr(tableId: string) {
    const res = await fetch(`/api/restaurant/tables/${tableId}${qs}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ regenerate_qr: true }),
    });
    if (res.ok) {
      notify("QR token rotated.");
      await loadAll();
      openQrCode(tableId);
    }
  }

  async function updateTableStatus(tableId: string, status: string) {
    await fetch(`/api/restaurant/tables/${tableId}${qs}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    loadAll();
  }

  async function updateOrderStatus(orderId: string, status: OrderStatus) {
    const res = await fetch(`/api/restaurant/orders/${orderId}${qs}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      notify(`Order marked ${status}.`);
      loadAll();
    }
  }

  async function collectCash(orderId: string) {
    const res = await fetch(`/api/restaurant/orders/${orderId}/collect-cash${qs}`, {
      method: "POST",
    });
    if (res.ok) {
      notify("Cash payment recorded.");
      loadAll();
    }
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!restaurant) return;
    const res = await fetch(`/api/restaurant/profile${qs}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: restaurant.name,
        tagline: restaurant.tagline,
        description: restaurant.description,
        cuisine_type: restaurant.cuisine_type,
        phone: restaurant.phone,
        email: restaurant.email,
        address: restaurant.address,
        city: restaurant.city,
        country: restaurant.country,
        opening_hours: restaurant.opening_hours,
        currency: restaurant.currency,
        tax_rate: Number(restaurant.tax_rate),
      }),
    });
    if (res.ok) {
      notify("Restaurant details saved.");
      loadAll();
    } else {
      const d = await res.json();
      setErrorMsg(d.error || "Failed to update profile.");
    }
  }

  async function createTeamMember(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch(`/api/restaurant/team${qs}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newMember),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Failed to create team account.");
      return;
    }
    setNewMember({ full_name: "", email: "", password: "", role: "kitchen" });
    notify("Team account added.");
    loadAll();
  }

  async function toggleMemberActive(m: TeamMember) {
    await fetch(`/api/restaurant/team/${m.id}${qs}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: m.is_active ? 0 : 1 }),
    });
    loadAll();
  }

  if (!restaurant) {
    return (
      <div className="glass-panel rounded-3xl p-10 text-center text-sm text-slate-300">
        Loading Restaurant Owner Studio...
      </div>
    );
  }

  const maxDailyRevenue = Math.max(
    1,
    ...(analytics?.dailySeries.map((d) => d.revenue) || [1])
  );

  return (
    <div className="space-y-6">
      {/* Studio Header */}
      <div className="no-print glass-panel flex flex-wrap items-center justify-between gap-4 rounded-3xl p-6">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-sky-300">
            <Store className="h-4 w-4" />
            <span className="font-semibold uppercase tracking-wider">Owner Studio</span>
            <StatusPill className="border-emerald-300/30 bg-emerald-400/15 text-emerald-200 capitalize">
              {restaurant.subscription_plan} • {restaurant.subscription_status}
            </StatusPill>
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">
            {restaurant.name}
          </h1>
          <p className="text-xs text-slate-300/75">
            {restaurant.cuisine_type} • {restaurant.opening_hours}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {toast && (
            <span className="rounded-full border border-emerald-300/35 bg-emerald-400/15 px-3 py-1.5 text-xs text-emerald-200">
              {toast}
            </span>
          )}
          {errorMsg && (
            <span className="rounded-full border border-rose-300/35 bg-rose-400/15 px-3 py-1.5 text-xs text-rose-200">
              {errorMsg}
            </span>
          )}
          <Link
            href="/kitchen"
            className="glass-btn-secondary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium"
          >
            <ChefHat className="h-3.5 w-3.5 text-amber-300" />
            Kitchen KDS
          </Link>
          <Link
            href="/staff"
            className="glass-btn-secondary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium"
          >
            <Users className="h-3.5 w-3.5 text-emerald-300" />
            Staff Floor
          </Link>
          <button
            type="button"
            onClick={loadAll}
            className="glass-btn-secondary inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="no-print glass-panel inline-flex flex-wrap gap-1 rounded-2xl p-1.5 sm:rounded-full">
        {[
          { id: "analytics", label: "Reports & Analytics", icon: <BarChart3 className="h-3.5 w-3.5" /> },
          { id: "menu", label: "Menu & Dishes", icon: <UtensilsCrossed className="h-3.5 w-3.5" /> },
          { id: "tables", label: "Tables & QR Codes", icon: <QrCode className="h-3.5 w-3.5" /> },
          { id: "orders", label: `Orders (${orders.length})`, icon: <ShoppingBag className="h-3.5 w-3.5" /> },
          { id: "profile", label: "Restaurant Details", icon: <Store className="h-3.5 w-3.5" /> },
          { id: "team", label: "Team Accounts", icon: <Users className="h-3.5 w-3.5" /> },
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

      {/* 1. ANALYTICS & PAYMENTS */}
      {tab === "analytics" && analytics && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="glass-card rounded-2xl p-5">
              <div className="flex items-center justify-between text-xs text-slate-300/75">
                <span>Settled Revenue</span>
                <DollarSign className="h-4 w-4 text-emerald-300" />
              </div>
              <div className="mt-2 text-2xl font-semibold tabular-nums text-white">
                {formatCurrency(analytics.kpis.totalRevenue, restaurant.currency)}
              </div>
              <div className="mt-1 text-xs text-slate-400">
                Online {formatCurrency(analytics.kpis.onlineRevenue, restaurant.currency)} • Cash{" "}
                {formatCurrency(analytics.kpis.cashRevenue, restaurant.currency)}
              </div>
            </div>
            <div className="glass-card rounded-2xl p-5">
              <div className="flex items-center justify-between text-xs text-slate-300/75">
                <span>Pending Collection</span>
                <CreditCard className="h-4 w-4 text-amber-300" />
              </div>
              <div className="mt-2 text-2xl font-semibold tabular-nums text-amber-200">
                {formatCurrency(analytics.kpis.pendingCollection, restaurant.currency)}
              </div>
              <div className="mt-1 text-xs text-slate-400">Unpaid open orders</div>
            </div>
            <div className="glass-card rounded-2xl p-5">
              <div className="flex items-center justify-between text-xs text-slate-300/75">
                <span>Total Orders</span>
                <ShoppingBag className="h-4 w-4 text-sky-300" />
              </div>
              <div className="mt-2 text-2xl font-semibold tabular-nums text-white">
                {analytics.kpis.totalOrders}
              </div>
              <div className="mt-1 text-xs text-sky-200">
                {analytics.kpis.activeOrders} active in kitchen/floor
              </div>
            </div>
            <div className="glass-card rounded-2xl p-5">
              <div className="flex items-center justify-between text-xs text-slate-300/75">
                <span>Avg Order Value</span>
                <BarChart3 className="h-4 w-4 text-indigo-300" />
              </div>
              <div className="mt-2 text-2xl font-semibold tabular-nums text-white">
                {formatCurrency(analytics.kpis.avgOrderValue, restaurant.currency)}
              </div>
              <div className="mt-1 text-xs text-slate-400">
                {analytics.kpis.completedOrders} completed
              </div>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-5">
            {/* 7-Day Revenue Bar Chart */}
            <div className="glass-panel rounded-3xl p-6 lg:col-span-3">
              <div className="mb-5 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-white">7-Day Revenue Trend</h2>
                  <p className="text-xs text-slate-400">Settled daily sales &amp; order volume</p>
                </div>
                <a
                  href={`/api/restaurant/analytics${qs}${qs ? "&" : "?"}format=csv`}
                  className="glass-btn-secondary inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV
                </a>
              </div>

              <div className="flex h-48 items-end gap-3 pt-4">
                {analytics.dailySeries.map((day) => {
                  const pct = Math.max(8, Math.round((day.revenue / maxDailyRevenue) * 100));
                  return (
                    <div key={day.date} className="flex flex-1 flex-col items-center gap-2">
                      <span className="text-[10px] tabular-nums text-slate-300">
                        {day.revenue > 0 ? `$${Math.round(day.revenue)}` : "—"}
                      </span>
                      <div className="flex h-32 w-full items-end rounded-xl bg-white/5 p-1">
                        <div
                          style={{ height: `${pct}%` }}
                          className="w-full rounded-lg bg-gradient-to-t from-sky-500/80 to-indigo-400/90 shadow-lg shadow-sky-500/20 transition-all"
                        />
                      </div>
                      <span className="text-[10px] text-slate-400">{day.date.slice(5)}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Popular Items */}
            <div className="glass-panel rounded-3xl p-6 lg:col-span-2">
              <h2 className="text-base font-semibold text-white">Popular Menu Items</h2>
              <p className="mb-4 text-xs text-slate-400">Top dishes by units ordered</p>
              <div className="space-y-3">
                {analytics.topItems.length === 0 ? (
                  <p className="text-xs text-slate-400">No orders yet.</p>
                ) : (
                  analytics.topItems.map((it, idx) => (
                    <div
                      key={it.item_name}
                      className="glass-card flex items-center justify-between rounded-2xl px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-[11px] font-semibold text-sky-200">
                          {idx + 1}
                        </span>
                        <div>
                          <div className="text-xs font-medium text-white">{it.item_name}</div>
                          <div className="text-[11px] text-slate-400">{it.total_qty} sold</div>
                        </div>
                      </div>
                      <span className="text-xs font-semibold tabular-nums text-emerald-300">
                        {formatCurrency(it.total_revenue, restaurant.currency)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Payment Transactions */}
          <div className="glass-panel overflow-x-auto rounded-3xl p-6">
            <h2 className="mb-4 text-base font-semibold text-white">Recent Payment Ledger</h2>
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 uppercase tracking-wider text-slate-400">
                  <th className="pb-2.5">Ref</th>
                  <th className="pb-2.5">Guest</th>
                  <th className="pb-2.5">Method</th>
                  <th className="pb-2.5">Amount</th>
                  <th className="pb-2.5">Status</th>
                  <th className="pb-2.5">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {analytics.payments.slice(0, 10).map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 font-mono text-slate-200">{p.transaction_ref}</td>
                    <td className="py-3 text-white">{p.paid_by_name}</td>
                    <td className="py-3 capitalize text-slate-300">
                      {p.method} ({p.provider.replace("_", " ")})
                    </td>
                    <td className="py-3 font-semibold tabular-nums text-white">
                      {formatCurrency(p.amount, p.currency)}
                    </td>
                    <td className="py-3">
                      <StatusPill
                        className={
                          p.status === "succeeded"
                            ? "border-emerald-300/30 bg-emerald-400/15 text-emerald-200"
                            : "border-amber-300/30 bg-amber-400/15 text-amber-200"
                        }
                      >
                        {p.status}
                      </StatusPill>
                    </td>
                    <td className="py-3 text-slate-400">{formatDateTime(p.paid_at || p.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. MENU & CATEGORIES */}
      {tab === "menu" && (
        <div className="space-y-6">
          <div className="glass-panel flex flex-wrap items-center justify-between gap-4 rounded-3xl p-5">
            <form onSubmit={addCategory} className="flex flex-wrap items-center gap-2">
              <input
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="New category name..."
                className="glass-input rounded-full px-4 py-2 text-xs"
              />
              <button type="submit" className="glass-btn-secondary rounded-full px-4 py-2 text-xs font-medium">
                + Add Category
              </button>
            </form>
            <button
              type="button"
              onClick={openNewItemModal}
              className="glass-btn-primary inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-xs font-semibold"
            >
              <Plus className="h-4 w-4" />
              Add Menu Dish
            </button>
          </div>

          {categories.map((cat) => {
            const catItems = items.filter((i) => i.category_id === cat.id);
            return (
              <div key={cat.id} className="glass-panel rounded-3xl p-5 sm:p-6">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h3 className="text-lg font-semibold text-white">{cat.name}</h3>
                    <p className="text-xs text-slate-400">{catItems.length} dishes</p>
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {catItems.map((it) => (
                    <div key={it.id} className="glass-card flex flex-col justify-between rounded-2xl p-4">
                      <div>
                        <div className="flex items-start gap-3">
                          <img
                            src={it.image_url || "/images/dishes/pasta.svg"}
                            alt={it.name}
                            className="h-16 w-20 shrink-0 rounded-xl border border-white/15 object-cover"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <h4 className="text-sm font-semibold text-white">{it.name}</h4>
                              <span className="shrink-0 text-sm font-semibold tabular-nums text-sky-200">
                                {formatCurrency(it.price, restaurant.currency)}
                              </span>
                            </div>
                            <p className="mt-1 line-clamp-2 text-xs text-slate-300/75">
                              {it.description}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
                        <button
                          type="button"
                          onClick={() => toggleItemAvailable(it)}
                          className={`rounded-full px-3 py-1 text-[11px] font-medium ${
                            it.is_available
                              ? "border border-emerald-400/35 bg-emerald-400/15 text-emerald-200"
                              : "border border-rose-400/35 bg-rose-400/15 text-rose-200"
                          }`}
                        >
                          {it.is_available ? "Available" : "Sold Out"}
                        </button>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditItemModal(it)}
                            aria-label={`Edit ${it.name}`}
                            className="glass-btn-secondary rounded-full p-2 text-xs"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteItem(it)}
                            aria-label={`Delete ${it.name}`}
                            className="glass-btn-secondary rounded-full p-2 text-xs text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 3. TABLES & DYNAMIC QR MANAGEMENT */}
      {tab === "tables" && (
        <div className="space-y-6">
          <form
            onSubmit={createTable}
            className="no-print glass-panel flex flex-wrap items-end gap-3 rounded-3xl p-5"
          >
            <div>
              <label className="mb-1 block text-xs text-slate-300">Table / Room #</label>
              <input
                required
                value={newTableForm.table_number}
                onChange={(e) =>
                  setNewTableForm({ ...newTableForm, table_number: e.target.value })
                }
                placeholder="e.g. T-06 or RM-501"
                className="glass-input rounded-2xl px-3.5 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Zone / Label</label>
              <input
                value={newTableForm.label}
                onChange={(e) => setNewTableForm({ ...newTableForm, label: e.target.value })}
                placeholder="Rooftop Corner"
                className="glass-input rounded-2xl px-3.5 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Seats</label>
              <input
                type="number"
                min={1}
                max={30}
                value={newTableForm.capacity}
                onChange={(e) => setNewTableForm({ ...newTableForm, capacity: e.target.value })}
                className="glass-input w-24 rounded-2xl px-3.5 py-2 text-xs"
              />
            </div>
            <button type="submit" className="glass-btn-primary rounded-full px-5 py-2 text-xs font-semibold">
              + Create Table &amp; QR
            </button>
          </form>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {tables.map((t) => (
              <div key={t.id} className="glass-panel rounded-3xl p-5">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-lg font-semibold text-white">{t.table_number}</div>
                    <div className="text-xs text-slate-300/80">
                      {t.label} • {t.capacity} seats
                    </div>
                  </div>
                  <select
                    aria-label={`Table ${t.table_number} status`}
                    value={t.status}
                    onChange={(e) => updateTableStatus(t.id, e.target.value)}
                    className="glass-input rounded-full px-3 py-1 text-xs capitalize"
                  >
                    <option value="available">Available</option>
                    <option value="occupied">Occupied</option>
                    <option value="reserved">Reserved</option>
                  </select>
                </div>

                <div className="mt-3 rounded-2xl border border-white/10 bg-white/5 px-3 py-2 font-mono text-[11px] text-sky-200">
                  Token: {t.qr_token}
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => openQrCode(t.id)}
                    className="glass-btn-primary inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    View &amp; Print QR
                  </button>
                  <Link
                    href={`/r/${restaurant.slug}/t/${t.qr_token}`}
                    target="_blank"
                    className="glass-btn-secondary inline-flex items-center gap-1 rounded-full px-3.5 py-2 text-xs"
                  >
                    Menu
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. ORDERS & PAYMENTS */}
      {tab === "orders" && (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <div className="glass-panel rounded-3xl p-8 text-center text-sm text-slate-300">
              No orders recorded yet.
            </div>
          ) : (
            orders.map((ord) => {
              const meta = ORDER_STATUS_META[ord.status] || ORDER_STATUS_META.pending;
              return (
                <div key={ord.id} className="glass-panel rounded-3xl p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-semibold text-white">
                          {ord.order_number}
                        </span>
                        <StatusPill className={meta.badgeClass}>{meta.label}</StatusPill>
                        <StatusPill
                          className={
                            ord.payment_status === "paid"
                              ? "border-emerald-300/30 bg-emerald-400/15 text-emerald-200"
                              : "border-amber-300/30 bg-amber-400/15 text-amber-200"
                          }
                        >
                          {ord.payment_method.toUpperCase()} • {ord.payment_status.toUpperCase()}
                        </StatusPill>
                      </div>
                      <p className="mt-1 text-xs text-slate-300/80">
                        Table {ord.table_number} • {ord.customer_name} •{" "}
                        {formatRelativeMinutes(ord.created_at)}
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-semibold tabular-nums text-white">
                        {formatCurrency(ord.total_amount, restaurant.currency)}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        incl. tax {formatCurrency(ord.tax_amount, restaurant.currency)}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2 border-t border-white/10 pt-3">
                    {(ord.items || []).map((it) => (
                      <span
                        key={it.id}
                        className="rounded-xl border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-200"
                      >
                        {it.quantity}× {it.item_name}
                      </span>
                    ))}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {ord.status === "pending" && (
                      <button
                        type="button"
                        onClick={() => updateOrderStatus(ord.id, "accepted")}
                        className="glass-btn-primary rounded-full px-4 py-1.5 text-xs font-semibold"
                      >
                        Accept Order
                      </button>
                    )}
                    {(ord.status === "pending" || ord.status === "accepted") && (
                      <button
                        type="button"
                        onClick={() => updateOrderStatus(ord.id, "preparing")}
                        className="glass-btn-secondary rounded-full px-4 py-1.5 text-xs font-medium"
                      >
                        Start Preparing
                      </button>
                    )}
                    {ord.status === "preparing" && (
                      <button
                        type="button"
                        onClick={() => updateOrderStatus(ord.id, "ready")}
                        className="glass-btn-primary rounded-full px-4 py-1.5 text-xs font-semibold"
                      >
                        Mark Ready
                      </button>
                    )}
                    {ord.status === "ready" && (
                      <button
                        type="button"
                        onClick={() => updateOrderStatus(ord.id, "completed")}
                        className="glass-btn-primary rounded-full px-4 py-1.5 text-xs font-semibold"
                      >
                        Complete / Served
                      </button>
                    )}
                    {ord.payment_status === "unpaid" && ord.status !== "cancelled" && (
                      <button
                        type="button"
                        onClick={() => collectCash(ord.id)}
                        className="glass-btn-secondary border-emerald-400/40 rounded-full px-4 py-1.5 text-xs font-medium text-emerald-200"
                      >
                        Confirm Cash Payment
                      </button>
                    )}
                    {!["completed", "cancelled"].includes(ord.status) && (
                      <button
                        type="button"
                        onClick={() => updateOrderStatus(ord.id, "cancelled")}
                        className="glass-btn-secondary rounded-full px-3.5 py-1.5 text-xs text-rose-300"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* 5. RESTAURANT PROFILE */}
      {tab === "profile" && (
        <form onSubmit={saveProfile} className="glass-panel max-w-3xl space-y-4 rounded-3xl p-6">
          <h2 className="text-lg font-semibold text-white">Restaurant / Hotel Details</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-300">Venue Name</label>
              <input
                required
                value={restaurant.name}
                onChange={(e) => setRestaurant({ ...restaurant, name: e.target.value })}
                className="glass-input w-full rounded-2xl px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Cuisine Type</label>
              <input
                value={restaurant.cuisine_type}
                onChange={(e) => setRestaurant({ ...restaurant, cuisine_type: e.target.value })}
                className="glass-input w-full rounded-2xl px-4 py-2.5 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs text-slate-300">Tagline</label>
              <input
                value={restaurant.tagline}
                onChange={(e) => setRestaurant({ ...restaurant, tagline: e.target.value })}
                className="glass-input w-full rounded-2xl px-4 py-2.5 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs text-slate-300">Description</label>
              <textarea
                rows={3}
                value={restaurant.description}
                onChange={(e) => setRestaurant({ ...restaurant, description: e.target.value })}
                className="glass-input w-full rounded-2xl px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Phone</label>
              <input
                value={restaurant.phone}
                onChange={(e) => setRestaurant({ ...restaurant, phone: e.target.value })}
                className="glass-input w-full rounded-2xl px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Public Email</label>
              <input
                value={restaurant.email}
                onChange={(e) => setRestaurant({ ...restaurant, email: e.target.value })}
                className="glass-input w-full rounded-2xl px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Address</label>
              <input
                value={restaurant.address}
                onChange={(e) => setRestaurant({ ...restaurant, address: e.target.value })}
                className="glass-input w-full rounded-2xl px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">City</label>
              <input
                value={restaurant.city}
                onChange={(e) => setRestaurant({ ...restaurant, city: e.target.value })}
                className="glass-input w-full rounded-2xl px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Opening Hours</label>
              <input
                value={restaurant.opening_hours}
                onChange={(e) => setRestaurant({ ...restaurant, opening_hours: e.target.value })}
                className="glass-input w-full rounded-2xl px-4 py-2.5 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs text-slate-300">Currency</label>
                <input
                  value={restaurant.currency}
                  onChange={(e) => setRestaurant({ ...restaurant, currency: e.target.value })}
                  className="glass-input w-full rounded-2xl px-4 py-2.5 text-sm uppercase"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">Tax (%)</label>
                <input
                  type="number"
                  step="0.1"
                  value={restaurant.tax_rate}
                  onChange={(e) =>
                    setRestaurant({ ...restaurant, tax_rate: Number(e.target.value) })
                  }
                  className="glass-input w-full rounded-2xl px-4 py-2.5 text-sm"
                />
              </div>
            </div>
          </div>
          <button type="submit" className="glass-btn-primary rounded-full px-6 py-2.5 text-xs font-semibold">
            Save Restaurant Details
          </button>
        </form>
      )}

      {/* 6. TEAM MANAGEMENT */}
      {tab === "team" && (
        <div className="grid gap-6 lg:grid-cols-5">
          <form onSubmit={createTeamMember} className="glass-panel space-y-4 rounded-3xl p-6 lg:col-span-2">
            <h2 className="text-base font-semibold text-white">Add Kitchen or Staff User</h2>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Full Name</label>
              <input
                required
                value={newMember.full_name}
                onChange={(e) => setNewMember({ ...newMember, full_name: e.target.value })}
                placeholder="Alex Rivera"
                className="glass-input w-full rounded-2xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Email</label>
              <input
                required
                type="email"
                value={newMember.email}
                onChange={(e) => setNewMember({ ...newMember, email: e.target.value })}
                placeholder="chef@restaurant.com"
                className="glass-input w-full rounded-2xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Password</label>
              <input
                required
                minLength={6}
                type="password"
                value={newMember.password}
                onChange={(e) => setNewMember({ ...newMember, password: e.target.value })}
                placeholder="Min 6 characters"
                className="glass-input w-full rounded-2xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Role</label>
              <select
                value={newMember.role}
                onChange={(e) =>
                  setNewMember({
                    ...newMember,
                    role: e.target.value as "kitchen" | "staff" | "owner",
                  })
                }
                className="glass-input w-full rounded-2xl px-3.5 py-2 text-sm"
              >
                <option value="kitchen">Kitchen Chef (KDS)</option>
                <option value="staff">Floor Staff (Tables &amp; Cash)</option>
                <option value="owner">Co-Owner / Manager</option>
              </select>
            </div>
            <button type="submit" className="glass-btn-primary w-full rounded-full py-2.5 text-xs font-semibold">
              Create Team Account
            </button>
          </form>

          <div className="glass-panel rounded-3xl p-6 lg:col-span-3">
            <h2 className="mb-4 text-base font-semibold text-white">Active Team Members</h2>
            <div className="space-y-3">
              {team.map((m) => (
                <div
                  key={m.id}
                  className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4"
                >
                  <div>
                    <div className="text-sm font-medium text-white">{m.full_name}</div>
                    <div className="text-xs text-slate-400">{m.email}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusPill className="border-sky-300/30 bg-sky-400/15 text-sky-200 capitalize">
                      {m.role}
                    </StatusPill>
                    <button
                      type="button"
                      onClick={() => toggleMemberActive(m)}
                      className={`rounded-full px-3 py-1 text-xs ${
                        m.is_active
                          ? "border border-emerald-400/35 bg-emerald-400/15 text-emerald-200"
                          : "border border-rose-400/35 bg-rose-400/15 text-rose-200"
                      }`}
                    >
                      {m.is_active ? "Active" : "Disabled"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT MENU ITEM MODAL */}
      <ModalGlass
        open={itemModalOpen}
        onClose={() => setItemModalOpen(false)}
        title={editingItem ? `Edit ${editingItem.name}` : "Add Menu Dish"}
        subtitle="Configure pricing, description, dietary tags, and visual artwork."
      >
        <form onSubmit={saveMenuItem} className="space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-300">Category</label>
              <select
                required
                value={itemForm.category_id}
                onChange={(e) => setItemForm({ ...itemForm, category_id: e.target.value })}
                className="glass-input w-full rounded-2xl px-3.5 py-2 text-sm"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Price ({restaurant.currency})</label>
              <input
                required
                type="number"
                step="0.01"
                min="0"
                value={itemForm.price}
                onChange={(e) => setItemForm({ ...itemForm, price: e.target.value })}
                className="glass-input w-full rounded-2xl px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-300">Dish Name</label>
            <input
              required
              value={itemForm.name}
              onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
              placeholder="Black Truffle Risotto"
              className="glass-input w-full rounded-2xl px-3.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-300">Description</label>
            <textarea
              rows={2}
              value={itemForm.description}
              onChange={(e) => setItemForm({ ...itemForm, description: e.target.value })}
              placeholder="Ingredients and tasting notes..."
              className="glass-input w-full rounded-2xl px-3.5 py-2 text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-300">Dietary Tags</label>
              <input
                value={itemForm.dietary_tags}
                onChange={(e) => setItemForm({ ...itemForm, dietary_tags: e.target.value })}
                placeholder="Vegetarian,Gluten-Free"
                className="glass-input w-full rounded-2xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Prep Time (mins)</label>
              <input
                type="number"
                min={1}
                value={itemForm.prep_time_mins}
                onChange={(e) => setItemForm({ ...itemForm, prep_time_mins: e.target.value })}
                className="glass-input w-full rounded-2xl px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-300">
              Image URL or Upload (or choose studio preset)
            </label>
            <div className="flex gap-2">
              <input
                value={itemForm.image_url}
                onChange={(e) => setItemForm({ ...itemForm, image_url: e.target.value })}
                className="glass-input flex-1 rounded-2xl px-3.5 py-2 text-xs"
              />
              <label className="glass-btn-secondary inline-flex cursor-pointer items-center gap-1 rounded-2xl px-3 py-2 text-xs">
                <Upload className="h-3.5 w-3.5" />
                Upload
                <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
              </label>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {PRESET_DISH_IMAGES.map((p) => (
                <button
                  key={p.url}
                  type="button"
                  onClick={() => setItemForm({ ...itemForm, image_url: p.url })}
                  className={`rounded-full px-2.5 py-1 text-[11px] ${
                    itemForm.image_url === p.url
                      ? "bg-sky-400/25 text-sky-200 ring-1 ring-sky-300/50"
                      : "bg-white/8 text-slate-300 hover:bg-white/15"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-5 pt-1 text-xs text-slate-200">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={itemForm.is_available}
                onChange={(e) => setItemForm({ ...itemForm, is_available: e.target.checked })}
                className="accent-sky-400"
              />
              Available to Order
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={itemForm.is_featured}
                onChange={(e) => setItemForm({ ...itemForm, is_featured: e.target.checked })}
                className="accent-sky-400"
              />
              Featured Dish
            </label>
          </div>

          <button type="submit" className="glass-btn-primary w-full rounded-full py-2.5 text-sm font-semibold">
            {editingItem ? "Save Changes" : "Create Menu Dish"}
          </button>
        </form>
      </ModalGlass>

      {/* DYNAMIC QR CODE MODAL */}
      <ModalGlass
        open={Boolean(qrModal)}
        onClose={() => setQrModal(null)}
        title={qrModal ? `Table ${qrModal.table.table_number} QR Code` : "Table QR"}
        subtitle={qrModal ? `${qrModal.restaurantName} • ${qrModal.table.label}` : ""}
      >
        {qrModal && (
          <div className="space-y-4 text-center">
            <div className="print-card mx-auto inline-block rounded-3xl border border-white/25 bg-white p-5 shadow-2xl">
              <img
                src={qrModal.pngDataUrl}
                alt={`QR Code for ${qrModal.table.table_number}`}
                className="mx-auto h-56 w-56"
              />
              <div className="mt-3 text-sm font-bold text-slate-900">
                {qrModal.restaurantName}
              </div>
              <div className="text-xs font-semibold text-slate-600">
                Table {qrModal.table.table_number} — Scan to Order
              </div>
            </div>

            <div className="no-print rounded-2xl border border-white/10 bg-white/5 p-3 text-left text-xs text-slate-300 break-all">
              {qrModal.targetUrl}
            </div>

            <div className="no-print flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(qrModal.targetUrl);
                  setCopiedUrl(true);
                }}
                className="glass-btn-secondary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium"
              >
                {copiedUrl ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedUrl ? "Copied!" : "Copy URL"}
              </button>
              <a
                href={qrModal.pngDataUrl}
                download={`${qrModal.table.table_number}-qr.png`}
                className="glass-btn-secondary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium"
              >
                <Download className="h-3.5 w-3.5" />
                Download PNG
              </a>
              <button
                type="button"
                onClick={() => window.print()}
                className="glass-btn-primary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Tent Card
              </button>
              <button
                type="button"
                onClick={() => regenerateQr(qrModal.table.id)}
                className="glass-btn-secondary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs text-amber-200"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Rotate Token
              </button>
            </div>
          </div>
        )}
      </ModalGlass>
    </div>
  );
}
