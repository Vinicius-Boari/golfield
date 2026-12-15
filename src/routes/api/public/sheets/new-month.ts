import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

// Called by the Cloud schedule on day 1; opens the tab of the month that is starting.
export const Route = createFileRoute("/api/public/sheets/new-month")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const work = async () => {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { ensureCurrentMonth } = await import("@/lib/auto-month.server");
          return ensureCurrentMonth(supabaseAdmin);
        };
        const { startBackgroundWork } = await import("@/lib/wait-until");
        // The scheduler waits only a few seconds: answer now and finish in the background.
        const started = startBackgroundWork(request, async () => {
          try {
            await work();
          } catch (error) {
            console.error("new month failed", error);
          }
        });
        if (started) return Response.json({ success: true });
        try {
          const result = await work();
          return Response.json({ success: true, created: result.created });
        } catch (error) {
          console.error("new month failed", error);
          return Response.json({ success: false }, { status: 500 });
        }
      },
    },
  },
});
