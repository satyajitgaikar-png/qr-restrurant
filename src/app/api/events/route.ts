import { NextRequest } from "next/server";
import { subscribeEvents } from "@/lib/events";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const restaurantId = req.nextUrl.searchParams.get("restaurantId");
  const orderId = req.nextUrl.searchParams.get("orderId");

  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`));

      unsubscribe = subscribeEvents((ev) => {
        if (restaurantId && ev.restaurantId !== restaurantId) return;
        if (orderId && ev.orderId && ev.orderId !== orderId) return;
        controller.enqueue(encoder.encode(`event: update\ndata: ${JSON.stringify(ev)}\n\n`));
      });

      heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(`: keepalive\n\n`));
        } catch {
          // stream closed
        }
      }, 20000);
    },
    cancel() {
      if (unsubscribe) unsubscribe();
      if (heartbeat) clearInterval(heartbeat);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
