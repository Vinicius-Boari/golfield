import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
async function tick({ request }: { request: Request }) {
  const denied = await authenticateCronRequest(request);
  if (denied) return denied;
  const { processDueReports } = await import("@/lib/reports.server");
  const { DASHBOARD_OWNER_ID } = await import("@/lib/dashboard-session");
  let background: ((promise: Promise<unknown>) => void) | undefined;
  try {
    const { useRequest: getRuntimeRequest } = await import("nitro/context");
    const runtime = getRuntimeRequest() as Request & {
      waitUntil?: (promise: Promise<unknown>) => void;
    };
    background = runtime.waitUntil?.bind(runtime);
  } catch {
    /* Development may not expose Nitro context. */
  }
  const work = processDueReports(DASHBOARD_OWNER_ID).catch(() =>
    console.error("Scheduled report processing failed"),
  );
  if (background) {
    background(work);
    return Response.json({ accepted: true });
  }
  await work;
  return Response.json({ accepted: true });
}
export const Route = createFileRoute("/api/public/reports-tick")({
  server: { handlers: { POST: tick } },
});
