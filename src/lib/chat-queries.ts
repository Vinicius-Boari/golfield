import { queryOptions } from "@tanstack/react-query";
import { listChatThreads, loadChatThread } from "./chat.functions";

export const threadsQuery = queryOptions({
  queryKey: ["chat-threads"],
  queryFn: () => listChatThreads({ data: { page: 0 } }),
  staleTime: 0,
});
export const threadQuery = (threadId: string) =>
  queryOptions({
    queryKey: ["chat-thread", threadId],
    queryFn: () => loadChatThread({ data: { threadId } }),
    staleTime: 0,
  });
