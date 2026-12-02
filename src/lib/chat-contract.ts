import { z } from "zod";
import type { Json } from "@/integrations/supabase/types";
import { dashboardViewSchema } from "./dashboard-view";

export const jsonSchema: z.ZodType<Json> = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
    z.array(jsonSchema),
    z.record(jsonSchema),
  ]),
);
const textPart = z.object({ type: z.literal("text"), text: z.string() });
const toolBase = {
  type: z.literal("dynamic-tool"),
  toolName: z.string(),
  toolCallId: z.string(),
  input: z.record(jsonSchema),
};
export const messagePartSchema = z.union([
  textPart,
  z.object({ ...toolBase, state: z.literal("input-available") }),
  z.object({
    ...toolBase,
    state: z.literal("output-available"),
    output: z.object({
      text: z.string(),
      actionId: z.string().optional(),
      sheetTitle: z.string().optional(),
      view: dashboardViewSchema.optional(),
    }),
  }),
  z.object({ ...toolBase, state: z.literal("output-error"), errorText: z.string() }),
]);
export const chatMessageSchema = z.object({
  id: z.string(),
  role: z.enum(["user", "assistant"]),
  parts: z.array(messagePartSchema),
});
export type ChatMessage = z.infer<typeof chatMessageSchema>;
export type ChatPart = z.infer<typeof messagePartSchema>;
export const chatEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("start"), id: z.string() }),
  z.object({ type: z.literal("text-delta"), delta: z.string() }),
  z.object({ type: z.literal("tool"), part: messagePartSchema }),
  z.object({ type: z.literal("done"), message: chatMessageSchema }),
  z.object({ type: z.literal("error"), message: z.string() }),
]);
export type ChatEvent = z.infer<typeof chatEventSchema>;
export const actionValuesSchema = z.object({
  headers: z.array(z.string()),
  row: z.array(z.string()),
});

export const nextBrasiliaMidnight = (now = new Date()) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const value = (name: string) => Number(parts.find((p) => p.type === name)?.value);
  return new Date(Date.UTC(value("year"), value("month") - 1, value("day") + 1, 3));
};

export const fieldChangeSchema = z
  .object({ column: z.string().min(1).max(200), value: z.string().max(5000) })
  .strict();
export function applyFieldChanges(
  headers: string[],
  before: string[],
  changes: z.infer<typeof fieldChangeSchema>[],
) {
  const parsed = z.array(fieldChangeSchema).min(1).max(200).parse(changes);
  if (new Set(parsed.map((c) => c.column)).size !== parsed.length)
    throw new Error("Há colunas repetidas na alteração.");
  for (const change of parsed)
    if (!headers.includes(change.column))
      throw new Error(`Coluna não encontrada: ${change.column}`);
  return headers.map(
    (header, index) => parsed.find((c) => c.column === header)?.value ?? before[index] ?? "",
  );
}
