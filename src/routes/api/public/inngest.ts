import { createFileRoute } from "@tanstack/react-router";

async function handler({ request }: { request: Request }) {
  const { reportSchedulerHandler } = await import("@/lib/reports-inngest.server");
  return reportSchedulerHandler(request);
}

export const Route = createFileRoute("/api/public/inngest")({
  server: { handlers: { GET: handler, POST: handler, PUT: handler } },
});
