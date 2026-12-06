"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Banknote,
  CheckCircle2,
  ClipboardList,
  RefreshCw,
  Users,
} from "lucide-react";
import {
  formatCurrency,
  formatRelativeMinutes,
  ORDER_STATUS_META,
} from "@/lib/format";
import type { Order, Restaurant, RestaurantTable, TableStatus } from "@/types/domain";
import { StatusPill } from "./GlassUI";

export function StaffDashboardClient({ restaurantId }: { restaurantId: string }) {
  const qs = restaurantId ? `?restaurantId=${encodeURIComponent(restaurantId)}` : "";
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [toast, setToast] = useState("");

  const loadData = useCallback(async () => {
    const [profRes, tblRes, ordRes] = await Promise.all([
      fetch(`/api/restaurant/profile${qs}`),
      fetch(`/api/restaurant/tables${qs}`),
      fetch(`/api/restaurant/orders${qs}`),
    ]);
    if (profRes.ok) setRestaurant((await profRes.json()).restaurant);
    if (tblRes.ok) setTables((await tblRes.json()).tables || []);
    if (ordRes.ok) setOrders((await ordRes.json()).orders || []);
  }, [qs]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!restaurantId) return;
    const es = new EventSource(`/api/events?restaurantId=${encodeURIComponent(restaurantId)}`);
    es.addEventListener("update", () => loadData());
    const poll = setInterval(loadData, 10000);
    return () => {
      es.close();
      clearInterval(poll);
    };
  }, [restaurantId, loadData]);

  async function setTableStatus(tableId: string, status: TableStatus) {
    const res = await fetch(`/api/restaurant/tables/${tableId}${qs}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setToast(`Table marked ${status}.`);
      loadData();
      setTimeout(() => setToast(""), 2500);
    }
  }

  async function markServed(orderId: string) {
    const res = await fetch(`/api/restaurant/orders/${orderId}${qs}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "completed" }),
    });
    if (res.ok) {
      setToast("Order marked served & completed.");
      loadData();
      setTimeout(() => setToast(""), 2500);
    }
  }

  async function collectCash(orderId: string) {
    const res = await fetch(`/api/restaurant/orders/${orderId}/collect-cash${qs}`, {
      method: "POST",
    });
    if (res.ok) {
      setToast("Cash payment collected.");
      loadData();
      setTimeout(() => setToast(""), 2500);
    }
  }

  const activeOrders = orders.filter((o) => o.status !== "completed" && o.status !== "cancelled");
  const readyCount = activeOrders.filter((o) => o.status === "ready").length;
  const unpaidCashCount = orders.filter(
    (o) => o.payment_status === "unpaid" && o.status !== "cancelled"
  ).length;

  return (
    <div className="space-y-6">
      <div className="glass-panel flex flex-wrap items-center justify-between gap-4 rounded-3xl p-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
            <ClipboardList className="h-4 w-4" />
            Staff Floor &amp; Service Desk
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">
            {restaurant?.name || "Floor Operations"}
          </h1>
          <p className="mt-1 text-xs text-slate-300/80">
            {readyCount} {readyCount === 1 ? "order" : "orders"} ready to serve • {unpaidCashCount}{" "}
            awaiting payment collection
          </p>
        </div>

        <div className="flex items-center gap-2">
          {toast && (
            <span className="rounded-full border border-emerald-300/35 bg-emerald-400/15 px-3 py-1 text-xs text-emerald-200">
              {toast}
            </span>
          )}
          <button
            type="button"
            onClick={loadData}
            className="glass-btn-secondary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* Floor Table Grid */}
      <section className="glass-panel rounded-3xl p-6">
        <div className="mb-4 flex items-center gap-2">
          <Users className="h-4 w-4 text-sky-300" />
          <h2 className="text-base font-semibold text-white">Live Table Floor Status</h2>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
          {tables.map((t) => {
            const tableOrders = activeOrders.filter((o) => o.table_id === t.id);
            const badgeColor =
              t.status === "available"
                ? "border-emerald-300/30 bg-emerald-400/15 text-emerald-200"
                : t.status === "occupied"
                ? "border-sky-300/30 bg-sky-400/15 text-sky-200"
                : "border-amber-300/30 bg-amber-400/15 text-amber-200";

            return (
              <div key={t.id} className="glass-card rounded-2xl p-4">
                <div className="flex items-center justify-between">
                  <span className="text-base font-bold text-white">{t.table_number}</span>
                  <StatusPill className={`${badgeColor} capitalize`}>{t.status}</StatusPill>
                </div>
                <div className="mt-1 text-xs text-slate-400">
                  {t.label} • {t.capacity} seats
                </div>
                <div className="mt-2 text-xs text-sky-200">
                  {tableOrders.length} active order{tableOrders.length === 1 ? "" : "s"}
                </div>

                <div className="mt-3 flex gap-1">
                  {(
                    [
                      { status: "available", label: "Free" },
                      { status: "occupied", label: "Busy" },
                      { status: "reserved", label: "Hold" },
                    ] as { status: TableStatus; label: string }[]
                  ).map((item) => (
                    <button
                      key={item.status}
                      type="button"
                      onClick={() => setTableStatus(t.id, item.status)}
                      className={`flex-1 rounded-full py-1 text-[10px] transition ${
                        t.status === item.status
                          ? "bg-white/20 font-semibold text-white"
                          : "bg-white/5 text-slate-400 hover:bg-white/10"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Active Service Queue */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-white">Active Table Orders &amp; Cash Desk</h2>
        {activeOrders.length === 0 ? (
          <div className="glass-panel rounded-3xl p-8 text-center text-sm text-slate-300">
            No active orders at the moment.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {activeOrders.map((ord) => {
              const meta = ORDER_STATUS_META[ord.status] || ORDER_STATUS_META.pending;
              return (
                <div key={ord.id} className="glass-panel rounded-3xl p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-bold text-white">{ord.order_number}</span>
                        <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold text-sky-200">
                          Table {ord.table_number}
                        </span>
                        <StatusPill className={meta.badgeClass}>{meta.label}</StatusPill>
                      </div>
                      <p className="mt-1 text-xs text-slate-400">
                        {ord.customer_name} • {formatRelativeMinutes(ord.created_at)}
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-base font-bold tabular-nums text-white">
                        {formatCurrency(ord.total_amount, restaurant?.currency || "USD")}
                      </div>
                      <div
                        className={`text-[11px] font-medium ${
                          ord.payment_status === "paid" ? "text-emerald-300" : "text-amber-300"
                        }`}
                      >
                        {ord.payment_method.toUpperCase()} • {ord.payment_status.toUpperCase()}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-white/10 pt-3">
                    {(ord.items || []).map((it) => (
                      <span
                        key={it.id}
                        className="rounded-xl bg-white/8 px-2.5 py-1 text-xs text-slate-200"
                      >
                        {it.quantity}× {it.item_name}
                      </span>
                    ))}
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    {ord.status === "ready" && (
                      <button
                        type="button"
                        onClick={() => markServed(ord.id)}
                        className="glass-btn-primary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Mark Served / Completed
                      </button>
                    )}
                    {ord.payment_status === "unpaid" && (
                      <button
                        type="button"
                        onClick={() => collectCash(ord.id)}
                        className="glass-btn-secondary inline-flex items-center gap-1.5 rounded-full border-emerald-400/40 px-4 py-2 text-xs font-semibold text-emerald-200"
                      >
                        <Banknote className="h-3.5 w-3.5" />
                        Collect Cash ({formatCurrency(ord.total_amount, restaurant?.currency || "USD")})
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
