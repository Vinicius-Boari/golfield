import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireDashboardAuth } from "./dashboard-auth";

export const getChatgptStatus = createServerFn({ method: "GET" })
  .middleware([requireDashboardAuth])
  .handler(async ({ context }) => {
    const { chatgptStatus } = await import("./chatgpt.server");
    return chatgptStatus(context.userId);
  });

export const startChatgptLogin = createServerFn({ method: "POST" })
  .middleware([requireDashboardAuth])
  .handler(async ({ context }) => {
    const { startChatgptConnect } = await import("./chatgpt.server");
    return startChatgptConnect(context.userId);
  });

export const finishChatgptLogin = createServerFn({ method: "POST" })
  .middleware([requireDashboardAuth])
  .inputValidator((d) => z.object({ callbackUrl: z.string().min(10).max(8000) }).parse(d))
  .handler(async ({ data, context }) => {
    const { completeChatgptConnect } = await import("./chatgpt.server");
    return completeChatgptConnect(context.userId, data.callbackUrl);
  });

export const disconnectChatgptAccount = createServerFn({ method: "POST" })
  .middleware([requireDashboardAuth])
  .handler(async ({ context }) => {
    const { disconnectChatgpt } = await import("./chatgpt.server");
    return disconnectChatgpt(context.userId);
  });
