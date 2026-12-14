import { createFileRoute } from "@tanstack/react-router";

// Receives Omni Z-API callbacks in the Z_API payload format (sent, delivered, read, connected). The address
// carries a key derived from a server-only secret and the channel id in the body must match.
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
        // Omni Z-API compresses bodies of 1024 bytes or more; a platform that already inflated it leaves plain JSON.
        const bytes = new Uint8Array(await request.arrayBuffer());
        if (bytes.length > 64_000) return new Response("Payload too large", { status: 413 });
        let raw: string;
        try {
          raw =
            bytes[0] === 0x1f && bytes[1] === 0x8b
              ? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text()
              : new TextDecoder().decode(bytes);
        } catch {
          return new Response("Invalid body", { status: 400 });
        }
        if (raw.length > 256_000) return new Response("Payload too large", { status: 413 });
        let payload: unknown;
        try {
          payload = JSON.parse(raw);
        } catch {
          return new Response("Invalid body", { status: 400 });
        }
        const items = Array.isArray(payload) ? payload : [payload];
        if (!items.length || items.length > 50) return new Response("Invalid body", { status: 400 });
        const events: Record<string, unknown>[] = [];
        for (const item of items) {
          if (!item || typeof item !== "object" || Array.isArray(item))
            return new Response("Invalid body", { status: 400 });
          const event = item as Record<string, unknown>;
          if (event["instanceId"] !== instanceId) return new Response("Unauthorized", { status: 401 });
          events.push(event);
        }
        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { processOccurrences, receiveZapiWebhook } = await import("@/lib/whatsapp.server");
          let outcome: string = "ignored";
          for (const event of events) {
            const result = await receiveZapiWebhook(
              supabaseAdmin,
              event,
              events.length === 1 ? raw : JSON.stringify(event),
            );
            if (result === "connected") outcome = result;
          }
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
