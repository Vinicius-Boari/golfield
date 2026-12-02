import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireDashboardAuth } from "./dashboard-auth";

const threadIdSchema = z.object({ threadId: z.string().uuid() });

export const getChatAccess = createServerFn({ method: "GET" })
  .middleware([requireDashboardAuth])
  .handler(async ({ context }) => {
    return { allowed: context.expiresAt > Date.now() };
  });

export const listChatThreads = createServerFn({ method: "GET" })
  .middleware([requireDashboardAuth])
  .inputValidator((d) => z.object({ page: z.number().int().min(0).default(0) }).parse(d ?? {}))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("chat_threads")
      .select("id,title,sheet_title,updated_at")
      .eq("user_id", context.userId)
      .order("updated_at", { ascending: false })
      .range(data.page * 50, data.page * 50 + 49);
    if (error) throw new Error("Não foi possível carregar as conversas.");
    return rows ?? [];
  });

export const createChatThread = createServerFn({ method: "POST" })
  .middleware([requireDashboardAuth])
  .inputValidator((d) => z.object({ sheetTitle: z.string().max(200).nullable() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: thread, error } = await context.supabase
      .from("chat_threads")
      .insert({ user_id: context.userId, sheet_title: data.sheetTitle })
      .select("id")
      .single();
    if (error || !thread) throw new Error("Não foi possível criar a conversa.");
    return thread;
  });

export const loadChatThread = createServerFn({ method: "GET" })
  .middleware([requireDashboardAuth])
  .inputValidator((d) => threadIdSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { loadThread } = await import("./chat.server");
    return loadThread(context, data.threadId);
  });

export const renameChatThread = createServerFn({ method: "POST" })
  .middleware([requireDashboardAuth])
  .inputValidator((d) =>
    threadIdSchema.extend({ title: z.string().trim().min(1).max(100) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("chat_threads")
      .update({ title: data.title })
      .eq("id", data.threadId)
      .eq("user_id", context.userId)
      .select("id")
      .single();
    if (error || !row) throw new Error("Não foi possível renomear a conversa.");
    return { ok: true };
  });

export const deleteChatThread = createServerFn({ method: "POST" })
  .middleware([requireDashboardAuth])
  .inputValidator((d) => threadIdSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("chat_threads")
      .delete()
      .eq("id", data.threadId)
      .eq("user_id", context.userId);
    if (error) throw new Error("Não foi possível excluir a conversa.");
    return { ok: true };
  });

export const listChatActions = createServerFn({ method: "GET" })
  .middleware([requireDashboardAuth])
  .inputValidator((d) => threadIdSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("chat_actions")
      .select("id,sheet_title,kind,row_index,before_values,values,status")
      .eq("thread_id", data.threadId)
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error("Não foi possível carregar as alterações propostas.");
    return rows ?? [];
  });

export const respondChatAction = createServerFn({ method: "POST" })
  .middleware([requireDashboardAuth])
  .inputValidator((d) => z.object({ actionId: z.string().uuid(), confirm: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const { confirmAction } = await import("./chat.server");
    return confirmAction(context, data.actionId, data.confirm);
  });
