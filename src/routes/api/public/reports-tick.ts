import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
export const Route = createFileRoute("/api/public/reports-tick")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = await authenticateCronRequest(request);
        if (denied) return denied;
        const { processDueReports } = await import("@/lib/reports.server");
        const extended = request as Request & { waitUntil?: (promise: Promise<unknown>) => void };
        if (extended.waitUntil) {
          extended.waitUntil(
            processDueReports().catch(() => console.error("Scheduled report execution failed")),
          );
          return Response.json({ accepted: true });
        }
        // Local development has no Worker execution context.
        await processDueReports();
        return Response.json({ accepted: true });
      },
    },
  },
});
