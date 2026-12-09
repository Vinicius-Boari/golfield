import { createFileRoute } from "@tanstack/react-router";

// Receives delivery statuses and other WhatsApp callbacks forwarded by Lovable (path is a fixed contract).
export const Route = createFileRoute("/api/public/whatsapp/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["WHATSAPP_API_KEY"];
        if (!secret) return new Response("WhatsApp not connected", { status: 500 });
        const deliveryId = request.headers.get("x-lovable-delivery")?.trim();
        const eventName = request.headers.get("x-lovable-event")?.trim();
        const { verifyWebhookRequest } = await import("@lovable.dev/webhooks-js");
        let payload: unknown;
        try {
          ({ payload } = await verifyWebhookRequest({ req: request, secret, maxBodyBytes: 4 * 1024 * 1024 }));
        } catch {
          return new Response("Unauthorized", { status: 401 });
        }
        if (!deliveryId || !eventName || deliveryId.length > 200 || eventName.length > 100)
          return new Response("Missing delivery headers", { status: 400 });
        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { receiveWebhook } = await import("@/lib/whatsapp.server");
          const outcome = await receiveWebhook(supabaseAdmin, deliveryId, eventName, payload);
          return Response.json({ received: true, outcome });
        } catch (error) {
          console.error("whatsapp webhook failed", error);
          return new Response("Processing failed", { status: 500 });
        }
      },
    },
  },
});
