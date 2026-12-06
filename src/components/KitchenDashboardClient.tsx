"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bell, ChefHat, Clock, Flame, RefreshCw, Volume2, VolumeX } from "lucide-react";
import { formatRelativeMinutes, ORDER_STATUS_META } from "@/lib/format";
import type { Order, OrderStatus } from "@/types/domain";
import { StatusPill } from "./GlassUI";

function playChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  } catch {
    // ignore autoplay restriction
  }
}

export function KitchenDashboardClient({ restaurantId }: { restaurantId: string }) {
  const qs = restaurantId ? `?restaurantId=${encodeURIComponent(restaurantId)}` : "";
  const [orders, setOrders] = useState<Order[]>([]);
  const [filter, setFilter] = useState<"active" | "pending" | "accepted" | "preparing" | "ready">("active");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [liveConnected, setLiveConnected] = useState(false);

  const loadOrders = useCallback(async () => {
    const res = await fetch(`/api/restaurant/orders${qs}`);
    if (res.ok) {
      const data = await res.json();
      setOrders(data.orders || []);
    }
  }, [qs]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    if (!restaurantId) return;
    const es = new EventSource(`/api/events?restaurantId=${encodeURIComponent(restaurantId)}`);
    es.addEventListener("connected", () => setLiveConnected(true));
    es.addEventListener("update", (ev) => {
      try {
        const parsed = JSON.parse((ev as MessageEvent).data);
        if (parsed.type === "order_created" && soundEnabled) {
          playChime();
        }
      } catch {
        // ignore
      }
      loadOrders();
    });
    const poll = setInterval(loadOrders, 10000);
    return () => {
      es.close();
      clearInterval(poll);
    };
  }, [restaurantId, soundEnabled, loadOrders]);

  async function advanceOrder(orderId: string, nextStatus: OrderStatus) {
    const res = await fetch(`/api/restaurant/orders/${orderId}${qs}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      loadOrders();
    }
  }

  const kitchenOrders = orders.filter((o) => {
    if (filter === "active") {
      return ["pending", "accepted", "preparing", "ready"].includes(o.status);
    }
    return o.status === filter;
  });

  const counts = {
    pending: orders.filter((o) => o.status === "pending").length,
    accepted: orders.filter((o) => o.status === "accepted").length,
    preparing: orders.filter((o) => o.status === "preparing").length,
    ready: orders.filter((o) => o.status === "ready").length,
  };

  return (
    <div className="space-y-6">
      <div className="glass-panel flex flex-wrap items-center justify-between gap-4 rounded-3xl p-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
            <ChefHat className="h-4 w-4" />
            Kitchen Display System (KDS)
            <span
              className={`ml-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] ${
                liveConnected
                  ? "bg-emerald-400/20 text-emerald-200"
                  : "bg-white/10 text-slate-300"
              }`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              {liveConnected ? "Live Stream" : "Auto-Sync"}
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">
            Live Culinary Ticket Queue
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            className="glass-btn-secondary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium"
          >
            {soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5 text-sky-300" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 text-slate-400" />
            )}
            {soundEnabled ? "Chime On" : "Muted"}
          </button>
          <button
            type="button"
            onClick={loadOrders}
            className="glass-btn-secondary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* Queue Filter Pills */}
      <div className="glass-panel inline-flex flex-wrap gap-1.5 rounded-full p-1.5">
        {[
          { id: "active", label: `Active (${counts.pending + counts.accepted + counts.preparing + counts.ready})` },
          { id: "pending", label: `New (${counts.pending})` },
          { id: "accepted", label: `Accepted (${counts.accepted})` },
          { id: "preparing", label: `Cooking (${counts.preparing})` },
          { id: "ready", label: `Ready (${counts.ready})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setFilter(t.id as typeof filter)}
            className={`rounded-full px-4 py-2 text-xs font-medium transition ${
              filter === t.id
                ? "bg-white/18 text-white shadow-inner shadow-white/20"
                : "text-slate-300 hover:text-white"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* KDS Ticket Grid */}
      {kitchenOrders.length === 0 ? (
        <div className="glass-panel rounded-3xl p-12 text-center text-sm text-slate-300">
          All caught up! No kitchen tickets in this queue.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {kitchenOrders.map((ord) => {
            const meta = ORDER_STATUS_META[ord.status] || ORDER_STATUS_META.pending;
            return (
              <div
                key={ord.id}
                className={`glass-panel flex flex-col justify-between rounded-3xl p-5 ${
                  ord.status === "pending" ? "ring-1 ring-amber-400/50" : ""
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-lg font-bold text-white">{ord.order_number}</span>
                        <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold text-sky-200">
                          {ord.table_number}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
                        <Clock className="h-3.5 w-3.5" />
                        {formatRelativeMinutes(ord.created_at)} • {ord.customer_name}
                      </div>
                    </div>
                    <StatusPill className={meta.badgeClass}>{meta.label}</StatusPill>
                  </div>

                  {ord.notes && (
                    <div className="mt-3 rounded-2xl border border-amber-300/25 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
                      Note: {ord.notes}
                    </div>
                  )}

                  <ul className="mt-4 space-y-2 border-t border-white/10 pt-3">
                    {(ord.items || []).map((it) => (
                      <li key={it.id} className="glass-card rounded-2xl px-3.5 py-2.5">
                        <div className="flex items-center justify-between text-sm font-medium text-white">
                          <span>
                            <span className="mr-2 inline-block rounded-lg bg-sky-400/20 px-2 py-0.5 text-xs font-bold text-sky-200">
                              {it.quantity}×
                            </span>
                            {it.item_name}
                          </span>
                        </div>
                        {it.special_instructions && (
                          <p className="mt-1 text-xs text-amber-200/90">
                            ↳ {it.special_instructions}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-5 flex gap-2 border-t border-white/10 pt-4">
                  {ord.status === "pending" && (
                    <>
                      <button
                        type="button"
                        onClick={() => advanceOrder(ord.id, "accepted")}
                        className="glass-btn-secondary flex-1 rounded-full py-2.5 text-xs font-semibold"
                      >
                        <Bell className="mr-1 inline h-3.5 w-3.5" />
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => advanceOrder(ord.id, "preparing")}
                        className="glass-btn-primary flex-1 rounded-full py-2.5 text-xs font-semibold"
                      >
                        <Flame className="mr-1 inline h-3.5 w-3.5" />
                        Cook Now
                      </button>
                    </>
                  )}
                  {ord.status === "accepted" && (
                    <button
                      type="button"
                      onClick={() => advanceOrder(ord.id, "preparing")}
                      className="glass-btn-primary w-full rounded-full py-2.5 text-xs font-semibold"
                    >
                      <Flame className="mr-1 inline h-3.5 w-3.5" />
                      Start Cooking
                    </button>
                  )}
                  {ord.status === "preparing" && (
                    <button
                      type="button"
                      onClick={() => advanceOrder(ord.id, "ready")}
                      className="glass-btn-primary w-full rounded-full py-2.5 text-xs font-semibold"
                    >
                      Mark Ready for Pickup
                    </button>
                  )}
                  {ord.status === "ready" && (
                    <div className="w-full rounded-full border border-emerald-400/35 bg-emerald-400/15 py-2 text-center text-xs font-semibold text-emerald-200">
                      Waiting for Staff Pickup
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
