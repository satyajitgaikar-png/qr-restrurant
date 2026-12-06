import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createCustomerOrder } from "@/lib/order-service";

const orderSchema = z.object({
  qrToken: z.string().min(3),
  customerName: z.string().max(80).optional(),
  customerPhone: z.string().max(30).optional(),
  notes: z.string().max(400).optional(),
  paymentMethod: z.enum(["online", "cash"]),
  items: z
    .array(
      z.object({
        menuItemId: z.string().min(2),
        quantity: z.number().int().min(1).max(50),
        specialInstructions: z.string().max(200).optional(),
      })
    )
    .min(1),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = orderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid order payload." },
        { status: 400 }
      );
    }

    const result = await createCustomerOrder(parsed.data);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to place order.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
