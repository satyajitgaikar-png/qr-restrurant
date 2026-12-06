"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Banknote,
  CheckCircle2,
  Clock,
  CreditCard,
  Info,
  Lock,
  MapPin,
  Minus,
  Phone,
  Plus,
  Receipt,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
} from "lucide-react";
import { formatCurrency, formatRelativeMinutes, ORDER_STATUS_META } from "@/lib/format";
import type {
  MenuCategory,
  MenuItem,
  Order,
  OrderItem,
  PaymentMethod,
  Restaurant,
  RestaurantTable,
} from "@/types/domain";
import { ModalGlass, StatusPill } from "./GlassUI";

interface CartLine {
  item: MenuItem;
  quantity: number;
  specialInstructions: string;
}

const TRACKER_STEPS = [
  { key: "pending", label: "Order Sent" },
  { key: "accepted", label: "Accepted" },
  { key: "preparing", label: "Cooking" },
  { key: "ready", label: "Ready" },
  { key: "completed", label: "Served" },
];

export function CustomerOrderingClient({
  restaurant,
  table,
  categories,
  items,
}: {
  restaurant: Restaurant;
  table: RestaurantTable;
  categories: MenuCategory[];
  items: MenuItem[];
}) {
  const storageKey = `glassplate_active_order_${table.qr_token}`;

  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [orderNotes, setOrderNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("online");
  const [placingOrder, setPlacingOrder] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // Active Order Tracker + Online Payment Modal
  const [activeOrder, setActiveOrder] = useState<{
    order: Order;
    items: OrderItem[];
  } | null>(null);
  const [trackerOpen, setTrackerOpen] = useState(false);
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [cardForm, setCardForm] = useState({
    cardHolderName: "",
    cardNumber: "4242 4242 4242 4242",
    expiry: "09/29",
    cvc: "424",
    provider: "glasspay_card" as "glasspay_card" | "apple_pay" | "upi_instant",
  });
  const [paying, setPaying] = useState(false);

  const refreshActiveOrder = useCallback(async (orderId: string) => {
    const res = await fetch(`/api/public/orders/${orderId}`);
    if (res.ok) {
      const data = await res.json();
      setActiveOrder({ order: data.order, items: data.items || [] });
    }
  }, []);

  useEffect(() => {
    const savedId = window.localStorage.getItem(storageKey);
    if (savedId) {
      refreshActiveOrder(savedId);
    }
  }, [storageKey, refreshActiveOrder]);

  // Real-time SSE updates for active order
  useEffect(() => {
    if (!activeOrder?.order.id) return;
    const orderId = activeOrder.order.id;
    const es = new EventSource(
      `/api/events?restaurantId=${encodeURIComponent(restaurant.id)}&orderId=${encodeURIComponent(orderId)}`
    );
    es.addEventListener("update", () => {
      refreshActiveOrder(orderId);
    });
    const poll = setInterval(() => {
      refreshActiveOrder(orderId);
    }, 10000);
    return () => {
      es.close();
      clearInterval(poll);
    };
  }, [activeOrder?.order.id, restaurant.id, refreshActiveOrder]);

  const filteredItems = useMemo(() => {
    return items.filter((it) => {
      const matchesCat = activeCategory === "all" || it.category_id === activeCategory;
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        it.name.toLowerCase().includes(q) ||
        it.description.toLowerCase().includes(q) ||
        it.dietary_tags.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [items, activeCategory, search]);

  function addToCart(item: MenuItem) {
    if (!item.is_available) return;
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.item.id === item.id);
      if (idx >= 0) {
        return prev.map((c, i) => (i === idx ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [...prev, { item, quantity: 1, specialInstructions: "" }];
    });
  }

  function updateQty(itemId: string, delta: number) {
    setCart((prev) =>
      prev
        .map((c) => (c.item.id === itemId ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0)
    );
  }

  function updateLineNote(itemId: string, note: string) {
    setCart((prev) =>
      prev.map((c) => (c.item.id === itemId ? { ...c, specialInstructions: note } : c))
    );
  }

  const cartCount = cart.reduce((acc, c) => acc + c.quantity, 0);
  const subtotal = Number(
    cart.reduce((acc, c) => acc + c.item.price * c.quantity, 0).toFixed(2)
  );
  const taxAmount = Number(((subtotal * Number(restaurant.tax_rate || 0)) / 100).toFixed(2));
  const totalAmount = Number((subtotal + taxAmount).toFixed(2));

  async function submitOrder(e: React.FormEvent) {
    e.preventDefault();
    if (cart.length === 0) return;
    setErrorMsg("");
    setPlacingOrder(true);
    try {
      const res = await fetch("/api/public/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          qrToken: table.qr_token,
          customerName: customerName.trim() || "Guest",
          customerPhone: customerPhone.trim(),
          notes: orderNotes.trim(),
          paymentMethod,
          items: cart.map((c) => ({
            menuItemId: c.item.id,
            quantity: c.quantity,
            specialInstructions: c.specialInstructions,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Could not place order.");
        return;
      }

      window.localStorage.setItem(storageKey, data.order.id);
      setActiveOrder({ order: data.order, items: data.items || [] });
      setCart([]);
      setCartOpen(false);
      setCardForm((prev) => ({
        ...prev,
        cardHolderName: customerName.trim() || "Guest Diner",
      }));

      if (paymentMethod === "online") {
        setPayModalOpen(true);
      } else {
        setTrackerOpen(true);
      }
    } catch {
      setErrorMsg("Network error while placing order.");
    } finally {
      setPlacingOrder(false);
    }
  }

  async function processOnlinePayment(e: React.FormEvent) {
    e.preventDefault();
    if (!activeOrder) return;
    setPaying(true);
    setErrorMsg("");
    try {
      const last4 = cardForm.cardNumber.replace(/\D/g, "").slice(-4) || "4242";
      const res = await fetch("/api/public/payments/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: activeOrder.order.id,
          cardHolderName: cardForm.cardHolderName || "Guest Diner",
          cardLast4: last4,
          provider: cardForm.provider,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Payment failed.");
        return;
      }
      await refreshActiveOrder(activeOrder.order.id);
      setPayModalOpen(false);
      setTrackerOpen(true);
    } finally {
      setPaying(false);
    }
  }

  const orderStatusMeta = activeOrder
    ? ORDER_STATUS_META[activeOrder.order.status] || ORDER_STATUS_META.pending
    : null;

  return (
    <div className="min-h-screen pb-32">
      {/* Sticky Top Table Pill Bar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#060913]/80 px-4 py-3 backdrop-blur-2xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              href="/"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-indigo-500 text-white shadow-md shadow-sky-500/25"
            >
              <Sparkles className="h-4 w-4" />
            </Link>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-white">{restaurant.name}</div>
              <div className="flex items-center gap-1.5 text-[11px] text-sky-300">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Table {table.table_number} • {table.label}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {activeOrder && (
              <button
                type="button"
                onClick={() => setTrackerOpen(true)}
                className="glass-btn-secondary inline-flex items-center gap-1.5 rounded-full border-sky-400/35 px-3.5 py-1.5 text-xs font-medium text-sky-200"
              >
                <Receipt className="h-3.5 w-3.5" />
                Track {activeOrder.order.order_number}
              </button>
            )}
            <button
              type="button"
              onClick={() => setInfoOpen(true)}
              aria-label="Restaurant information"
              className="glass-btn-secondary flex h-9 w-9 items-center justify-center rounded-full"
            >
              <Info className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pt-5 sm:px-6">
        {/* Restaurant Hero Banner */}
        <section className="glass-panel relative overflow-hidden rounded-3xl p-5 sm:p-7">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <img
              src={restaurant.cover_url || "/images/dishes/salmon.svg"}
              alt={restaurant.name}
              className="h-28 w-full rounded-2xl border border-white/15 object-cover sm:h-28 sm:w-36"
            />
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill className="border-emerald-300/30 bg-emerald-400/15 text-emerald-200">
                  Table {table.table_number} Auto-Selected
                </StatusPill>
                <StatusPill className="border-white/20 bg-white/10 text-slate-200">
                  {restaurant.cuisine_type}
                </StatusPill>
              </div>
              <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white">
                {restaurant.name}
              </h1>
              <p className="mt-1 text-sm text-slate-300/85">{restaurant.tagline}</p>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-slate-300/75">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-sky-300" />
                  {restaurant.opening_hours}
                </span>
                {restaurant.address && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-sky-300" />
                    {restaurant.address}, {restaurant.city}
                  </span>
                )}
                {restaurant.phone && (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="h-3.5 w-3.5 text-sky-300" />
                    {restaurant.phone}
                  </span>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Search & Category Pills */}
        <section className="mt-5 space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-3.5 h-4 w-4 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search dishes, ingredients, or dietary tags..."
              className="glass-input w-full rounded-full py-3 pl-11 pr-4 text-sm"
            />
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setActiveCategory("all")}
              className={`shrink-0 rounded-full px-4 py-2 text-xs font-medium transition ${
                activeCategory === "all"
                  ? "glass-btn-primary font-semibold"
                  : "glass-btn-secondary text-slate-300"
              }`}
            >
              All Dishes ({items.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`shrink-0 rounded-full px-4 py-2 text-xs font-medium transition ${
                  activeCategory === cat.id
                    ? "glass-btn-primary font-semibold"
                    : "glass-btn-secondary text-slate-300"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </section>

        {/* Menu Grid */}
        <section className="mt-5 grid gap-4 sm:grid-cols-2">
          {filteredItems.map((it) => {
            const inCart = cart.find((c) => c.item.id === it.id);
            const tags = it.dietary_tags
              ? it.dietary_tags.split(",").map((s) => s.trim()).filter(Boolean)
              : [];

            return (
              <div
                key={it.id}
                className={`glass-card flex gap-4 rounded-3xl p-4 ${
                  it.is_available ? "glass-card-hover" : "opacity-60"
                }`}
              >
                <img
                  src={it.image_url || "/images/dishes/pasta.svg"}
                  alt={it.name}
                  className="h-28 w-28 shrink-0 rounded-2xl border border-white/15 object-cover"
                />
                <div className="flex min-w-0 flex-1 flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-white">{it.name}</h3>
                      <span className="shrink-0 text-sm font-bold tabular-nums text-sky-200">
                        {formatCurrency(it.price, restaurant.currency)}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-300/80">
                      {it.description}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] text-slate-400">~{it.prep_time_mins} min</span>
                      {tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full border border-white/15 bg-white/8 px-2 py-0.5 text-[10px] text-sky-200"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-end">
                    {!it.is_available ? (
                      <span className="rounded-full border border-rose-400/30 bg-rose-500/15 px-3 py-1 text-[11px] text-rose-200">
                        Sold Out
                      </span>
                    ) : inCart ? (
                      <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/40 bg-sky-400/15 px-2 py-1">
                        <button
                          type="button"
                          onClick={() => updateQty(it.id, -1)}
                          aria-label={`Decrease ${it.name}`}
                          className="flex h-6 w-6 items-center justify-center rounded-full bg-white/15 text-white"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="min-w-[18px] text-center text-xs font-semibold tabular-nums text-white">
                          {inCart.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQty(it.id, 1)}
                          aria-label={`Increase ${it.name}`}
                          className="flex h-6 w-6 items-center justify-center rounded-full bg-sky-400 text-slate-950"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => addToCart(it)}
                        className="glass-btn-primary inline-flex items-center gap-1 rounded-full px-4 py-1.5 text-xs font-semibold"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </section>
      </main>

      {/* Floating Glass Cart Dock */}
      {cartCount > 0 && (
        <div className="fixed bottom-4 left-0 right-0 z-30 mx-auto max-w-xl px-4">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="glass-btn-primary flex w-full items-center justify-between rounded-full px-6 py-4 shadow-2xl"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/25 text-xs font-bold">
                {cartCount}
              </span>
              <span className="text-sm font-semibold">View Table Cart</span>
            </div>
            <span className="text-sm font-bold tabular-nums">
              {formatCurrency(totalAmount, restaurant.currency)}
            </span>
          </button>
        </div>
      )}

      {/* Cart & Checkout Modal */}
      <ModalGlass
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        title={`Table ${table.table_number} Order`}
        subtitle={restaurant.name}
      >
        <form onSubmit={submitOrder} className="space-y-4">
          {errorMsg && (
            <div className="rounded-2xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          <div className="max-h-56 space-y-2.5 overflow-y-auto pr-1">
            {cart.map((line) => (
              <div key={line.item.id} className="glass-card rounded-2xl p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-medium text-white">{line.item.name}</div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold tabular-nums text-sky-200">
                      {formatCurrency(line.item.price * line.quantity, restaurant.currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateQty(line.item.id, -line.quantity)}
                      aria-label={`Remove ${line.item.name}`}
                      className="text-rose-300 hover:text-rose-200"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <input
                    value={line.specialInstructions}
                    onChange={(e) => updateLineNote(line.item.id, e.target.value)}
                    placeholder="Kitchen note (e.g. no onions)"
                    className="glass-input flex-1 rounded-xl px-2.5 py-1 text-[11px]"
                  />
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateQty(line.item.id, -1)}
                      className="glass-btn-secondary h-6 w-6 rounded-full text-xs"
                    >
                      -
                    </button>
                    <span className="w-5 text-center text-xs tabular-nums">{line.quantity}</span>
                    <button
                      type="button"
                      onClick={() => updateQty(line.item.id, 1)}
                      className="glass-btn-secondary h-6 w-6 rounded-full text-xs"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <input
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Your Name (optional)"
              className="glass-input rounded-2xl px-3.5 py-2 text-xs"
            />
            <input
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="Phone for updates (optional)"
              className="glass-input rounded-2xl px-3.5 py-2 text-xs"
            />
          </div>

          <input
            value={orderNotes}
            onChange={(e) => setOrderNotes(e.target.value)}
            placeholder="Table note or allergies (optional)"
            className="glass-input w-full rounded-2xl px-3.5 py-2 text-xs"
          />

          {/* Payment Choice */}
          <div>
            <div className="mb-2 text-xs font-medium text-slate-300">Payment Method</div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPaymentMethod("online")}
                className={`glass-card flex items-center gap-2 rounded-2xl p-3 text-left text-xs ${
                  paymentMethod === "online"
                    ? "border-sky-400/70 bg-sky-400/15 ring-1 ring-sky-400/40"
                    : ""
                }`}
              >
                <CreditCard className="h-4 w-4 text-sky-300" />
                <div>
                  <div className="font-semibold text-white">Pay Online</div>
                  <div className="text-[10px] text-slate-300/75">Card / Apple Pay</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod("cash")}
                className={`glass-card flex items-center gap-2 rounded-2xl p-3 text-left text-xs ${
                  paymentMethod === "cash"
                    ? "border-emerald-400/70 bg-emerald-400/15 ring-1 ring-emerald-400/40"
                    : ""
                }`}
              >
                <Banknote className="h-4 w-4 text-emerald-300" />
                <div>
                  <div className="font-semibold text-white">Pay Cash</div>
                  <div className="text-[10px] text-slate-300/75">Settle with staff</div>
                </div>
              </button>
            </div>
          </div>

          {/* Totals */}
          <div className="space-y-1 border-t border-white/10 pt-3 text-xs">
            <div className="flex justify-between text-slate-300">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatCurrency(subtotal, restaurant.currency)}</span>
            </div>
            <div className="flex justify-between text-slate-300">
              <span>Tax ({restaurant.tax_rate}%)</span>
              <span className="tabular-nums">{formatCurrency(taxAmount, restaurant.currency)}</span>
            </div>
            <div className="flex justify-between pt-1 text-base font-semibold text-white">
              <span>Total</span>
              <span className="tabular-nums">{formatCurrency(totalAmount, restaurant.currency)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={placingOrder}
            className="glass-btn-primary flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-sm font-semibold disabled:opacity-60"
          >
            <ShoppingBag className="h-4 w-4" />
            {placingOrder
              ? "Sending to Kitchen..."
              : paymentMethod === "online"
              ? `Place Order & Pay ${formatCurrency(totalAmount, restaurant.currency)}`
              : `Send Order (${formatCurrency(totalAmount, restaurant.currency)} Cash)`}
          </button>
        </form>
      </ModalGlass>

      {/* Online Payment Checkout Modal */}
      <ModalGlass
        open={payModalOpen && Boolean(activeOrder)}
        onClose={() => setPayModalOpen(false)}
        title="GlassPay Online Checkout"
        subtitle={
          activeOrder
            ? `${activeOrder.order.order_number} • ${formatCurrency(
                activeOrder.order.total_amount,
                restaurant.currency
              )}`
            : ""
        }
      >
        {activeOrder && (
          <form onSubmit={processOnlinePayment} className="space-y-4">
            <div className="flex gap-2">
              {[
                { id: "glasspay_card", label: "Credit / Debit Card" },
                { id: "apple_pay", label: "Apple Pay" },
                { id: "upi_instant", label: "Instant Pay" },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() =>
                    setCardForm({
                      ...cardForm,
                      provider: m.id as typeof cardForm.provider,
                    })
                  }
                  className={`flex-1 rounded-2xl px-3 py-2 text-xs font-medium ${
                    cardForm.provider === m.id
                      ? "glass-btn-primary"
                      : "glass-btn-secondary text-slate-300"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-300">Cardholder Name</label>
              <input
                required
                value={cardForm.cardHolderName}
                onChange={(e) => setCardForm({ ...cardForm, cardHolderName: e.target.value })}
                placeholder="Name on card"
                className="glass-input w-full rounded-2xl px-3.5 py-2.5 text-sm"
              />
            </div>

            {cardForm.provider === "glasspay_card" && (
              <>
                <div>
                  <label className="mb-1 block text-xs text-slate-300">Card Number</label>
                  <input
                    required
                    value={cardForm.cardNumber}
                    onChange={(e) => setCardForm({ ...cardForm, cardNumber: e.target.value })}
                    className="glass-input w-full rounded-2xl px-3.5 py-2.5 font-mono text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs text-slate-300">Expiry</label>
                    <input
                      required
                      value={cardForm.expiry}
                      onChange={(e) => setCardForm({ ...cardForm, expiry: e.target.value })}
                      className="glass-input w-full rounded-2xl px-3.5 py-2.5 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-300">CVC</label>
                    <input
                      required
                      value={cardForm.cvc}
                      onChange={(e) => setCardForm({ ...cardForm, cvc: e.target.value })}
                      className="glass-input w-full rounded-2xl px-3.5 py-2.5 font-mono text-sm"
                    />
                  </div>
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={paying}
              className="glass-btn-primary flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-sm font-semibold"
            >
              <Lock className="h-4 w-4" />
              {paying
                ? "Authorizing Payment..."
                : `Pay ${formatCurrency(activeOrder.order.total_amount, restaurant.currency)} Now`}
            </button>
          </form>
        )}
      </ModalGlass>

      {/* Real-Time Order Tracker Modal */}
      <ModalGlass
        open={trackerOpen && Boolean(activeOrder)}
        onClose={() => setTrackerOpen(false)}
        title={activeOrder ? `Live Status • ${activeOrder.order.order_number}` : "Order Status"}
        subtitle={
          activeOrder
            ? `Table ${activeOrder.order.table_number} • Updated ${formatRelativeMinutes(
                activeOrder.order.updated_at
              )}`
            : ""
        }
      >
        {activeOrder && orderStatusMeta && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusPill className={orderStatusMeta.badgeClass}>{orderStatusMeta.label}</StatusPill>
              <StatusPill
                className={
                  activeOrder.order.payment_status === "paid"
                    ? "border-emerald-300/30 bg-emerald-400/15 text-emerald-200"
                    : "border-amber-300/30 bg-amber-400/15 text-amber-200"
                }
              >
                {activeOrder.order.payment_status === "paid"
                  ? "Payment Confirmed"
                  : `Unpaid (${activeOrder.order.payment_method.toUpperCase()})`}
              </StatusPill>
            </div>

            {/* 5-Stage Visual Stepper */}
            {activeOrder.order.status !== "cancelled" && (
              <div className="grid grid-cols-5 gap-1.5">
                {TRACKER_STEPS.map((st, idx) => {
                  const done = orderStatusMeta.stepIndex >= idx;
                  return (
                    <div key={st.key} className="text-center">
                      <div
                        className={`mx-auto mb-1.5 flex h-8 w-8 items-center justify-center rounded-full border text-xs font-semibold transition ${
                          done
                            ? "border-sky-300/60 bg-sky-400/25 text-white shadow-md shadow-sky-500/25"
                            : "border-white/15 bg-white/5 text-slate-500"
                        }`}
                      >
                        {done ? <CheckCircle2 className="h-4 w-4 text-sky-200" /> : idx + 1}
                      </div>
                      <div className={`text-[10px] ${done ? "text-white" : "text-slate-500"}`}>
                        {st.label}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="glass-card space-y-2 rounded-2xl p-4 text-xs">
              {activeOrder.items.map((it) => (
                <div key={it.id} className="flex justify-between text-slate-200">
                  <span>
                    {it.quantity}× {it.item_name}
                  </span>
                  <span className="tabular-nums">
                    {formatCurrency(it.line_total, restaurant.currency)}
                  </span>
                </div>
              ))}
              <div className="flex justify-between border-t border-white/10 pt-2 font-semibold text-white">
                <span>Total</span>
                <span className="tabular-nums">
                  {formatCurrency(activeOrder.order.total_amount, restaurant.currency)}
                </span>
              </div>
            </div>

            {activeOrder.order.payment_status === "unpaid" &&
              activeOrder.order.status !== "cancelled" && (
                <button
                  type="button"
                  onClick={() => {
                    setTrackerOpen(false);
                    setPayModalOpen(true);
                  }}
                  className="glass-btn-primary w-full rounded-full py-2.5 text-xs font-semibold"
                >
                  Pay Online Now Instead
                </button>
              )}
          </div>
        )}
      </ModalGlass>

      {/* Restaurant Details Info Modal */}
      <ModalGlass
        open={infoOpen}
        onClose={() => setInfoOpen(false)}
        title={restaurant.name}
        subtitle={restaurant.cuisine_type}
      >
        <div className="space-y-3 text-sm text-slate-200">
          <p className="leading-relaxed text-slate-300">{restaurant.description}</p>
          <div className="glass-card space-y-2 rounded-2xl p-4 text-xs">
            <div>
              <span className="text-slate-400">Opening Hours:</span> {restaurant.opening_hours}
            </div>
            <div>
              <span className="text-slate-400">Address:</span> {restaurant.address},{" "}
              {restaurant.city} {restaurant.country}
            </div>
            <div>
              <span className="text-slate-400">Phone:</span> {restaurant.phone || "N/A"}
            </div>
            <div>
              <span className="text-slate-400">Email:</span> {restaurant.email || "N/A"}
            </div>
          </div>
        </div>
      </ModalGlass>
    </div>
  );
}
