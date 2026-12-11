import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

// Called once per minute by the Cloud schedule; sends every WhatsApp message whose time has come.
export const Route = createFileRoute("/api/public/whatsapp/tick")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const { startBackgroundWork } = await import("@/lib/wait-until");
        const started = startBackgroundWork(request, async () => {
          try {
            const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
            const { runDueSchedules, processPendingEvents } = await import("@/lib/whatsapp.server");
            await runDueSchedules(supabaseAdmin);
            await processPendingEvents(supabaseAdmin, 20);
          } catch (error) {
            console.error("whatsapp tick failed", error);
          }
        });
        // The scheduler waits only 5 seconds: answer now and let the sends finish in the background.
        // Never claim a schedule and then await inference on an unretained request.
        if (!started) {
          console.error("whatsapp tick: background execution unavailable; no schedules claimed");
          return Response.json({ success: false }, { status: 503 });
        }
        return Response.json({ success: true });
      },
    },
  },
});
