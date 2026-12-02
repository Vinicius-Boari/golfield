import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { nextBrasiliaMidnight } from "./chat-contract";

export const validateDashboardLogin = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ username: z.string().max(200), password: z.string().max(200) }).parse(d),
  )
  .handler(async ({ data }) => {
    const { verifyDashboardPassword } = await import("./chat-access.server");
    const allowed = data.username === "golfield" && (await verifyDashboardPassword(data.password));
    return { allowed, expiresAt: allowed ? nextBrasiliaMidnight().getTime() : 0 };
  });
