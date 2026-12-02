import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const { authenticateChat } = await import("@/lib/chat-access.server");
          const { chatRequestSchema, chatResponse } = await import("@/lib/chat.server");
          const identity = await authenticateChat(request);
          const body = chatRequestSchema.parse(await request.json());
          return await chatResponse(identity, body, request.signal);
        } catch (error) {
          return Response.json(
            {
              error:
                error instanceof z.ZodError
                  ? "Dados inválidos para o chat."
                  : error instanceof Error
                    ? error.message
                    : "Não foi possível iniciar a conversa.",
            },
            {
              status: error instanceof z.ZodError ? 400 : 403,
              headers: { "Cache-Control": "no-store" },
            },
          );
        }
      },
    },
  },
});
