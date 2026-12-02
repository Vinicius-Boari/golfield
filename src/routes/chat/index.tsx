import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ChatWorkspace } from "@/components/chat/chat-workspace";
import { Button } from "@/components/ui/button";
import { threadsQuery } from "@/lib/chat-queries";
import { createChatThread } from "@/lib/chat.functions";
import { readDashboardView } from "@/lib/chat-transport";

export const Route = createFileRoute("/chat/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(threadsQuery),
  head: () => ({
    meta: [
      { title: "Conversas · GolField IA" },
      {
        name: "description",
        content:
          "Suas conversas privadas com o assistente GolField para pedidos e operações da planilha.",
      },
      { property: "og:title", content: "Conversas · GolField IA" },
      {
        property: "og:description",
        content: "Histórico privado do assistente operacional GolField.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ChatHome,
});
function ChatHome() {
  const create = useServerFn(createChatThread);
  const navigate = Route.useNavigate();
  const qc = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => create({ data: { sheetTitle: readDashboardView().sheetTitle } }),
    onSuccess: async (thread) => {
      await qc.invalidateQueries({ queryKey: ["chat-threads"] });
      await navigate({ to: "/chat/$threadId", params: { threadId: thread.id } });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <ChatWorkspace>
      <main className="flex-1 flex flex-col items-center justify-center px-6 gap-6">
        <img src="/golfield-assistant.svg" alt="" className="size-16" />
        <h1 className="text-3xl font-semibold">GolField IA</h1>
        <p role="status" className="max-w-lg text-center text-sm text-muted-foreground">
          A GolField IA responde com base nos dados do seu painel. Para ativar as
          respostas, abra Configurações no painel e conclua a conexão da sua conta.
        </p>
        <Button onClick={() => mutation.mutate()} disabled={mutation.isPending}>
          {mutation.isPending ? <Loader2 className="animate-spin" /> : <Plus />}Nova conversa
        </Button>
      </main>
    </ChatWorkspace>
  );
}
