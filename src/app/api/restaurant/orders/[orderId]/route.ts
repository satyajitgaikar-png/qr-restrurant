import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireRole, resolveScopedRestaurantId } from "@/lib/auth";
import { transitionOrderStatus } from "@/lib/order-service";

const statusSchema = z.object({
  status: z.enum(["pending", "accepted", "preparing", "ready", "completed", "cancelled"]),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ orderId: string }> }
) {
  const auth = await requireRole(["super_admin", "owner", "kitchen", "staff"]);
  if ("error" in auth) return auth.error;

  const restaurantId = resolveScopedRestaurantId(
    auth.user,
    req.nextUrl.searchParams.get("restaurantId")
  );
  if (!restaurantId) {
    return NextResponse.json({ error: "Restaurant ID required." }, { status: 400 });
  }

  const { orderId } = await context.params;
  const body = await req.json();
  const parsed = statusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid order status." }, { status: 400 });
  }

  try {
    const order = await transitionOrderStatus(orderId, restaurantId, parsed.data.status);
    return NextResponse.json({ order });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update order status.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
