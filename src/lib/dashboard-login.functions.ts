import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const validateDashboardLogin = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ username: z.string().max(200), password: z.string().max(200) }).parse(d),
  )
  .handler(async ({ data }) => {
    const { verifyDashboardPassword } = await import("./chat-access.server");
    const allowed = data.username === "golfield" && (await verifyDashboardPassword(data.password));
    const { startDashboardSession } = await import("./dashboard-session.server");
    return { allowed, expiresAt: allowed ? await startDashboardSession() : 0 };
  });

export const getDashboardSession = createServerFn({ method: "GET" }).handler(async () => {
  const { readDashboardSession } = await import("./dashboard-session.server");
  const session = await readDashboardSession();
  return { allowed: !!session, expiresAt: session?.expiresAt ?? 0 };
});
