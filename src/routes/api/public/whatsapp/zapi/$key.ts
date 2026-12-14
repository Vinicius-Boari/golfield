import { createFileRoute } from "@tanstack/react-router";

// Receives Z-API callbacks (sent, delivered, read, connected). Z-API does not sign its callbacks, so the
// address carries a key derived from a server-only secret and the instance id in the body must match.
export const Route = createFileRoute("/api/public/whatsapp/zapi/$key")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const { sameSecret, zapiInstanceId, zapiWebhookKey } = await import("@/lib/zapi.server");
        const expected = await zapiWebhookKey();
        const instanceId = zapiInstanceId();
        if (!expected || !instanceId) return new Response("Not configured", { status: 503 });
        if (!(await sameSecret(params.key, expected)))
          return new Response("Unauthorized", { status: 401 });
        const raw = await request.text();
        if (raw.length > 64_000) return new Response("Payload too large", { status: 413 });
        let payload: unknown;
        try {
          payload = JSON.parse(raw);
        } catch {
          return new Response("Invalid body", { status: 400 });
        }
        if (!payload || typeof payload !== "object" || Array.isArray(payload))
          return new Response("Invalid body", { status: 400 });
        const event = payload as Record<string, unknown>;
        if (event["instanceId"] !== instanceId) return new Response("Unauthorized", { status: 401 });
        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { processOccurrences, receiveZapiWebhook } = await import("@/lib/whatsapp.server");
          const outcome = await receiveZapiWebhook(supabaseAdmin, event, raw);
          if (outcome === "connected") {
            // Messages that waited for the device go out now; the per-minute schedule is the fallback.
            const { startBackgroundWork } = await import("@/lib/wait-until");
            startBackgroundWork(request, async () => {
              try {
                await processOccurrences(supabaseAdmin);
              } catch (error) {
                console.error("whatsapp reconnect send failed", error);
              }
            });
          }
          return Response.json({ received: true });
        } catch (error) {
          console.error("zapi webhook failed", error);
          return new Response("Processing failed", { status: 500 });
        }
      },
    },
  },
});
