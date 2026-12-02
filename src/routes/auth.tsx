import { createFileRoute, redirect } from "@tanstack/react-router";
import { getDashboardSession } from "@/lib/dashboard-login.functions";

// Compatibility for saved links: the panel owns the only login screen.
export const Route = createFileRoute("/auth")({
  ssr: false,
  beforeLoad: async () => {
    const session = await getDashboardSession();
    throw redirect({ to: session.allowed ? "/chat" : "/" });
  },
  head: () => ({
    meta: [
      { title: "Acesso ao painel · GolField" },
      { name: "description", content: "Acesso único ao painel e ao assistente GolField." },
      { property: "og:title", content: "Acesso ao painel · GolField" },
      { property: "og:description", content: "Painel e assistente GolField com o mesmo acesso." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});
