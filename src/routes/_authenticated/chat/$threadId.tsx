import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ChatWorkspace } from "@/components/chat/chat-workspace";
import { ChatWindow } from "@/components/chat/chat-window";
import { threadQuery, threadsQuery } from "@/lib/chat-queries";

export const Route = createFileRoute("/_authenticated/chat/$threadId")({
  loader: async ({ context, params }) => {
    const [data] = await Promise.all([
      context.queryClient.ensureQueryData(threadQuery(params.threadId)),
      context.queryClient.ensureQueryData(threadsQuery),
    ]);
    return { title: data.thread.title };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: `${loaderData?.title ?? "Conversa"} · GolField IA` },
      {
        name: "description",
        content: "Conversa privada com o assistente GolField sobre pedidos e sua planilha.",
      },
      { property: "og:title", content: `${loaderData?.title ?? "Conversa"} · GolField IA` },
      {
        property: "og:description",
        content: "Assistente operacional GolField com histórico privado.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ThreadPage,
});
function ThreadPage() {
  const { threadId } = Route.useParams();
  const { data } = useSuspenseQuery(threadQuery(threadId));
  return (
    <ChatWorkspace threadId={threadId}>
      <ChatWindow
        key={threadId}
        threadId={threadId}
        initialMessages={data.messages}
        initialSheet={data.thread.sheet_title}
      />
    </ChatWorkspace>
  );
}
