import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { publishEvent } from "@/lib/events";
import type { Order } from "@/types/domain";

const checkoutSchema = z.object({
  orderId: z.string().min(3),
  cardHolderName: z.string().min(2).max(80),
  cardLast4: z.string().regex(/^\d{4}$/).optional(),
  provider: z.enum(["glasspay_card", "apple_pay", "upi_instant"]).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = checkoutSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid payment details." },
        { status: 400 }
      );
    }

    const order = await db.get<Order>(`SELECT * FROM orders WHERE id = ?`, [parsed.data.orderId]);
    if (!order) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }
    if (order.payment_status === "paid") {
      return NextResponse.json({ error: "Order is already paid." }, { status: 400 });
    }
    if (order.status === "cancelled") {
      return NextResponse.json({ error: "Cancelled orders cannot be paid." }, { status: 400 });
    }

    const now = new Date().toISOString();
    const txnRef = `GP-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
    const provider = parsed.data.provider || "glasspay_card";

    await db.transaction(async (tx) => {
      await tx.run(
        `UPDATE orders
         SET payment_method = 'online', payment_status = 'paid', updated_at = ?
         WHERE id = ?`,
        [now, order.id]
      );

      await tx.run(
        `UPDATE payments
         SET method = 'online', provider = ?, transaction_ref = ?, status = 'succeeded', paid_by_name = ?, paid_at = ?
         WHERE order_id = ?`,
        [provider, txnRef, parsed.data.cardHolderName.trim(), now, order.id]
      );
    });

    publishEvent({
      type: "payment_updated",
      restaurantId: order.restaurant_id,
      orderId: order.id,
      payload: { paymentStatus: "paid", transactionRef: txnRef },
    });

    const updatedOrder = await db.get<Order>(`SELECT * FROM orders WHERE id = ?`, [order.id]);
    return NextResponse.json({
      ok: true,
      transactionRef: txnRef,
      order: updatedOrder,
    });
  } catch (error) {
    console.error("Checkout error:", error);
    return NextResponse.json({ error: "Payment processing failed." }, { status: 500 });
  }
}
