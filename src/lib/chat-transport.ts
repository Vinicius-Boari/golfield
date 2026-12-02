import type { ChatTransport, UIMessageChunk } from "ai";
import { supabase } from "@/integrations/supabase/client";
import { chatEventSchema, type ChatMessage, type ChatPart } from "./chat-contract";
import { dashboardViewSchema, type DashboardView } from "./dashboard-view";

export function readDashboardView(): DashboardView {
  if (typeof window === "undefined") return dashboardViewSchema.parse({});
  try {
    return dashboardViewSchema.parse(
      JSON.parse(sessionStorage.getItem("golfield_dashboard_view") ?? "{}"),
    );
  } catch {
    return dashboardViewSchema.parse({});
  }
}

export function createChatTransport(
  getView: () => DashboardView,
  onTool: (part: ChatPart) => void,
): ChatTransport<ChatMessage> {
  return {
    reconnectToStream: async () => null,
    sendMessages: async ({ chatId, messages, abortSignal }) => {
      const user = [...messages].reverse().find((message) => message.role === "user");
      const text =
        user?.parts
          .filter((part) => part.type === "text")
          .map((part) => part.text)
          .join("\n") ?? "";
      const { data } = await supabase.auth.getSession();
      if (!data.session) throw new Error("Entre na sua conta para conversar.");
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${data.session.access_token}`,
        },
        body: JSON.stringify({ threadId: chatId, text, view: getView() }),
        ...(abortSignal ? { signal: abortSignal } : {}),
      });
      if (!response.ok) {
        const raw: unknown = await response.json();
        throw new Error(
          typeof raw === "object" && raw !== null && "error" in raw && typeof raw.error === "string"
            ? raw.error
            : "Não foi possível iniciar a resposta.",
        );
      }
      if (!response.body) throw new Error("A IA não enviou uma resposta.");
      const reader = response.body.getReader();
      return new ReadableStream<UIMessageChunk>({
        async start(controller) {
          const decoder = new TextDecoder();
          let buffer = "";
          let textId: string | null = null;
          let partIndex = 0;
          let ended = false;
          const closeText = () => {
            if (textId) {
              controller.enqueue({ type: "text-end", id: textId });
              textId = null;
            }
          };
          try {
            while (true) {
              const chunk = await reader.read();
              if (chunk.done) break;
              buffer += decoder.decode(chunk.value, { stream: true });
              let boundary = buffer.indexOf("\n\n");
              while (boundary >= 0) {
                const frame = buffer.slice(0, boundary);
                buffer = buffer.slice(boundary + 2);
                const dataLine = frame.split("\n").find((line) => line.startsWith("data: "));
                if (dataLine) {
                  const event = chatEventSchema.parse(JSON.parse(dataLine.slice(6)));
                  if (event.type === "start")
                    controller.enqueue({ type: "start", messageId: event.id });
                  if (event.type === "text-delta") {
                    if (!textId) {
                      textId = `text-${partIndex++}`;
                      controller.enqueue({ type: "text-start", id: textId });
                    }
                    controller.enqueue({ type: "text-delta", id: textId, delta: event.delta });
                  }
                  if (event.type === "tool" && event.part.type === "dynamic-tool") {
                    closeText();
                    const part = event.part;
                    if (part.state === "input-available")
                      controller.enqueue({
                        type: "tool-input-available",
                        toolCallId: part.toolCallId,
                        toolName: part.toolName,
                        input: part.input,
                        dynamic: true,
                      });
                    else if (part.state === "output-available")
                      controller.enqueue({
                        type: "tool-output-available",
                        toolCallId: part.toolCallId,
                        output: part.output,
                        dynamic: true,
                      });
                    else
                      controller.enqueue({
                        type: "tool-output-error",
                        toolCallId: part.toolCallId,
                        errorText: part.errorText,
                        dynamic: true,
                      });
                    onTool(part);
                  }
                  if (event.type === "done") {
                    closeText();
                    ended = true;
                    controller.enqueue({ type: "finish", finishReason: "stop" });
                  }
                  if (event.type === "error") {
                    closeText();
                    ended = true;
                    controller.enqueue({ type: "error", errorText: event.message });
                  }
                }
                boundary = buffer.indexOf("\n\n");
              }
            }
            if (!ended)
              throw new Error(
                "A resposta foi interrompida. Seu pedido não será reenviado automaticamente.",
              );
            controller.close();
          } catch (error) {
            controller.error(error);
          } finally {
            reader.releaseLock();
          }
        },
        cancel: () => reader.cancel(),
      });
    },
  };
}
