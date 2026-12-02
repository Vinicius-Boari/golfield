import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireDashboardAuth } from "./dashboard-auth";
import { reportSchema, nextReportTime } from "./report-schedule";
const idSchema = z.object({ id: z.string().uuid() });
export const listReports = createServerFn({ method: "GET" })
  .middleware([requireDashboardAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("ai_reports")
      .select("*")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error("Não foi possível carregar os relatórios.");
    return data ?? [];
  });
export const saveReport = createServerFn({ method: "POST" })
  .middleware([requireDashboardAuth])
  .inputValidator((d) => reportSchema.parse(d))
  .handler(async ({ context, data }) => {
    const { fetchSheets } = await import("./sheets.server");
    const { selectedSheetScope } = await import("./chat-sheet-scope");
    selectedSheetScope(
      data.sheets,
      "",
      (await fetchSheets()).sheets.map((s) => s.title),
    );
    if (data.active) await (await import("./chatgpt.server")).getChatgptAccess(context.userId);
    const { id, ...values } = data;
    const payload = {
      ...values,
      timezone: "America/Sao_Paulo",
      next_run_at: data.active ? nextReportTime(data) : null,
      pause_reason: null,
      updated_at: new Date().toISOString(),
    };
    const query = id
      ? context.supabase
          .from("ai_reports")
          .update(payload)
          .eq("id", id)
          .eq("user_id", context.userId)
      : context.supabase.from("ai_reports").insert({ ...payload, user_id: context.userId });
    const { data: row, error } = await query.select("id").single();
    if (error || !row) throw new Error("Não foi possível salvar o relatório.");
    return row;
  });
export const deleteReport = createServerFn({ method: "POST" })
  .middleware([requireDashboardAuth])
  .inputValidator((d) => idSchema.parse(d))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase
      .from("ai_reports")
      .delete()
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error("Não foi possível excluir o relatório.");
    return { ok: true };
  });
export const reportHistory = createServerFn({ method: "GET" })
  .middleware([requireDashboardAuth])
  .inputValidator((d) => idSchema.extend({ page: z.number().int().min(0).default(0) }).parse(d))
  .handler(async ({ context, data }) => {
    const { data: rows, error } = await context.supabase
      .from("ai_report_runs")
      .select("*")
      .eq("report_id", data.id)
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .range(data.page * 20, data.page * 20 + 19);
    if (error) throw new Error("Não foi possível carregar o histórico.");
    return rows ?? [];
  });
export const runReportNow = createServerFn({ method: "POST" })
  .middleware([requireDashboardAuth])
  .inputValidator((d) => idSchema.parse(d))
  .handler(async ({ context, data }) => {
    const { data: report, error } = await context.supabase
      .from("ai_reports")
      .select("*")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .single();
    if (error || !report) throw new Error("Relatório não encontrado.");
    await (await import("./reports.server")).generateReport(report, new Date().toISOString());
    return { ok: true };
  });
export const runScheduledReport = createServerFn({ method: "POST" })
  .middleware([requireDashboardAuth])
  .inputValidator((d) => idSchema.parse(d))
  .handler(async ({ context, data }) => {
    const { processDueReports } = await import("./reports.server");
    await processDueReports(context.userId, data.id);
    return { ok: true };
  });
export const generatedReports = createServerFn({ method: "GET" })
  .middleware([requireDashboardAuth])
  .inputValidator((d) => z.object({ page: z.number().int().min(0).default(0) }).parse(d ?? {}))
  .handler(async ({ context, data }) => {
    const { data: rows, error } = await context.supabase
      .from("ai_report_runs")
      .select("*,ai_reports(title)")
      .eq("user_id", context.userId)
      .neq("status", "running")
      .order("created_at", { ascending: false })
      .range(data.page * 20, data.page * 20 + 19);
    if (error) throw new Error("Não foi possível carregar os relatórios gerados.");
    return rows ?? [];
  });
export const unreadReports = createServerFn({ method: "GET" })
  .middleware([requireDashboardAuth])
  .handler(async ({ context }) => {
    const { count, error } = await context.supabase
      .from("ai_report_runs")
      .select("id", { count: "exact", head: true })
      .eq("user_id", context.userId)
      .neq("status", "running")
      .is("viewed_at", null);
    if (error) throw new Error("Não foi possível conferir novos relatórios.");
    return count ?? 0;
  });
export const markReportViewed = createServerFn({ method: "POST" })
  .middleware([requireDashboardAuth])
  .inputValidator((d) => idSchema.parse(d))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase
      .from("ai_report_runs")
      .update({ viewed_at: new Date().toISOString() })
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error("Não foi possível registrar a visualização.");
    return { ok: true };
  });
