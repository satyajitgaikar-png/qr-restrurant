import crypto from "node:crypto";
import { db } from "@/db/client";
import { publishEvent } from "@/lib/events";
import type { Order, OrderItem, OrderStatus, PaymentMethod } from "@/types/domain";

function uid(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
}

const VALID_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ["accepted", "preparing", "cancelled"],
  accepted: ["preparing", "ready", "cancelled"],
  preparing: ["ready", "cancelled"],
  ready: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};

export function canTransitionOrderStatus(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to) return true;
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}

export interface CreateOrderInput {
  qrToken: string;
  customerName?: string;
  customerPhone?: string;
  notes?: string;
  paymentMethod: PaymentMethod;
  items: { menuItemId: string; quantity: number; specialInstructions?: string }[];
}

export async function createCustomerOrder(input: CreateOrderInput): Promise<{
  order: Order;
  items: OrderItem[];
}> {
  if (!input.items || input.items.length === 0) {
    throw new Error("Order must contain at least one menu item.");
  }

  const table = await db.get<{
    id: string;
    restaurant_id: string;
    table_number: string;
    is_active: number;
  }>(
    `SELECT id, restaurant_id, table_number, is_active
     FROM restaurant_tables
     WHERE qr_token = ?`,
    [input.qrToken]
  );

  if (!table || !table.is_active) {
    throw new Error("Invalid or inactive table QR code.");
  }

  const restaurant = await db.get<{
    id: string;
    name: string;
    currency: string;
    tax_rate: number;
    is_active: number;
    is_approved: number;
    subscription_status: string;
  }>(
    `SELECT id, name, currency, tax_rate, is_active, is_approved, subscription_status
     FROM restaurants
     WHERE id = ?`,
    [table.restaurant_id]
  );

  if (!restaurant || !restaurant.is_active || !restaurant.is_approved || restaurant.subscription_status === "suspended") {
    throw new Error("This restaurant is currently not accepting mobile orders.");
  }

  const created = await db.transaction(async (tx) => {
    const resolvedItems: {
      menuItemId: string;
      name: string;
      unitPrice: number;
      quantity: number;
      lineTotal: number;
      specialInstructions: string;
    }[] = [];

    let subtotal = 0;

    for (const reqItem of input.items) {
      if (!Number.isInteger(reqItem.quantity) || reqItem.quantity < 1 || reqItem.quantity > 50) {
        throw new Error("Item quantity must be between 1 and 50.");
      }
      const menuItem = await tx.get<{
        id: string;
        name: string;
        price: number;
        is_available: number;
      }>(
        `SELECT id, name, price, is_available
         FROM menu_items
         WHERE id = ? AND restaurant_id = ?`,
        [reqItem.menuItemId, restaurant.id]
      );

      if (!menuItem || !menuItem.is_available) {
        throw new Error("One or more selected menu items are unavailable.");
      }

      const lineTotal = Number((menuItem.price * reqItem.quantity).toFixed(2));
      subtotal += lineTotal;
      resolvedItems.push({
        menuItemId: menuItem.id,
        name: menuItem.name,
        unitPrice: menuItem.price,
        quantity: reqItem.quantity,
        lineTotal,
        specialInstructions: (reqItem.specialInstructions || "").trim().slice(0, 200),
      });
    }

    subtotal = Number(subtotal.toFixed(2));
    const taxAmount = Number(((subtotal * Number(restaurant.tax_rate || 0)) / 100).toFixed(2));
    const totalAmount = Number((subtotal + taxAmount).toFixed(2));
    const now = new Date().toISOString();
    const orderId = uid("ord");
    const orderNumber = `ORD-${Math.floor(1000 + (crypto.randomBytes(2).readUInt16BE(0) % 9000))}`;
    const customerName = (input.customerName || "Guest").trim().slice(0, 80) || "Guest";
    const customerPhone = (input.customerPhone || "").trim().slice(0, 30);
    const notes = (input.notes || "").trim().slice(0, 400);

    await tx.run(
      `INSERT INTO orders (id, order_number, restaurant_id, table_id, table_number, customer_name, customer_phone, notes, status, payment_method, payment_status, subtotal, tax_amount, total_amount, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, 'unpaid', ?, ?, ?, ?, ?)`,
      [
        orderId,
        orderNumber,
        restaurant.id,
        table.id,
        table.table_number,
        customerName,
        customerPhone,
        notes,
        input.paymentMethod,
        subtotal,
        taxAmount,
        totalAmount,
        now,
        now,
      ]
    );

    const insertedItems: OrderItem[] = [];
    for (const item of resolvedItems) {
      const oiId = uid("oi");
      await tx.run(
        `INSERT INTO order_items (id, order_id, menu_item_id, item_name, unit_price, quantity, line_total, special_instructions)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          oiId,
          orderId,
          item.menuItemId,
          item.name,
          item.unitPrice,
          item.quantity,
          item.lineTotal,
          item.specialInstructions,
        ]
      );
      insertedItems.push({
        id: oiId,
        order_id: orderId,
        menu_item_id: item.menuItemId,
        item_name: item.name,
        unit_price: item.unitPrice,
        quantity: item.quantity,
        line_total: item.lineTotal,
        special_instructions: item.specialInstructions,
      });
    }

    await tx.run(
      `INSERT INTO payments (id, order_id, restaurant_id, method, provider, transaction_ref, amount, currency, status, paid_by_name, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
      [
        uid("pay"),
        orderId,
        restaurant.id,
        input.paymentMethod,
        input.paymentMethod === "online" ? "glasspay_card" : "cash_desk",
        `TXN-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
        totalAmount,
        restaurant.currency || "USD",
        customerName,
        now,
      ]
    );

    await tx.run(
      `UPDATE restaurant_tables SET status = 'occupied' WHERE id = ?`,
      [table.id]
    );

    const order = await tx.get<Order>(`SELECT * FROM orders WHERE id = ?`, [orderId]);
    return { order: order!, items: insertedItems };
  });

  publishEvent({
    type: "order_created",
    restaurantId: restaurant.id,
    orderId: created.order.id,
    payload: { orderNumber: created.order.order_number, tableNumber: created.order.table_number },
  });

  publishEvent({
    type: "table_updated",
    restaurantId: restaurant.id,
    payload: { tableId: table.id, status: "occupied" },
  });

  return created;
}

export async function transitionOrderStatus(
  orderId: string,
  restaurantId: string,
  nextStatus: OrderStatus
): Promise<Order> {
  const existing = await db.get<Order>(
    `SELECT * FROM orders WHERE id = ? AND restaurant_id = ?`,
    [orderId, restaurantId]
  );
  if (!existing) {
    throw new Error("Order not found.");
  }
  if (!canTransitionOrderStatus(existing.status, nextStatus)) {
    throw new Error(`Cannot transition order from '${existing.status}' to '${nextStatus}'.`);
  }

  const now = new Date().toISOString();
  const timestampField: Partial<Record<OrderStatus, string>> = {
    accepted: "accepted_at",
    preparing: "preparing_at",
    ready: "ready_at",
    completed: "completed_at",
  };
  const col = timestampField[nextStatus];

  if (col) {
    await db.run(
      `UPDATE orders SET status = ?, updated_at = ?, ${col} = COALESCE(${col}, ?) WHERE id = ?`,
      [nextStatus, now, now, orderId]
    );
  } else {
    await db.run(
      `UPDATE orders SET status = ?, updated_at = ? WHERE id = ?`,
      [nextStatus, now, orderId]
    );
  }

  const updated = await db.get<Order>(`SELECT * FROM orders WHERE id = ?`, [orderId]);
  publishEvent({
    type: "order_updated",
    restaurantId,
    orderId,
    payload: { status: nextStatus },
  });
  return updated!;
}
