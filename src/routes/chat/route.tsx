import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { getDashboardSession } from "@/lib/dashboard-login.functions";

export const Route = createFileRoute("/chat")({
  ssr: false,
  beforeLoad: async () => {
    const session = await getDashboardSession();
    if (!session.allowed) throw redirect({ to: "/" });
  },
  component: Outlet,
});
