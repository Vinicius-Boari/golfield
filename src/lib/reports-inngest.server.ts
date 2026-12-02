import { Inngest } from "inngest";
import { serve } from "inngest/edge";
import { processDueReports } from "./reports.server";

export function reportSchedulerHandler(request: Request) {
  // Read credentials only inside the request boundary. SDK verifies every invocation.
  const signingKey = process.env["INNGEST_SIGNING_KEY"];
  if (!signingKey) return new Response("Agendamento indisponível", { status: 503 });
  const client = new Inngest({ id: "golfield-reports", signingKey });
  const scheduled = client.createFunction(
    {
      id: "scheduled-reports",
      retries: 0,
      concurrency: { limit: 1 },
      triggers: { cron: "* * * * *" },
    },
    async ({ step }) => {
      await step.run("generate-one-due-report", async () => {
        await processDueReports();
        return { processed: true };
      });
      return { completed: true };
    },
  );
  return serve({ client, functions: [scheduled], streaming: true })(request);
}
