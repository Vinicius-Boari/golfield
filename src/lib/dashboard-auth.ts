import { createMiddleware } from "@tanstack/react-start";

export const requireDashboardAuth = createMiddleware({ type: "function" }).server(
  async ({ next }) => {
    const { authenticateChat } = await import("./chat-access.server");
    const { getRequest } = await import("@tanstack/react-start/server");
    const identity = await authenticateChat(getRequest());
    return next({ context: identity });
  },
);
