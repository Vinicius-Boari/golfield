import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { planAutoMonth } from "./auto-month";
import { validOrderRows } from "./dashboard-view";
import { createMonth, fetchSheet, fetchSheets } from "./sheets.server";

type Admin = SupabaseClient<Database>;

/**
 * Opens the tab of the month that starts today. The period row is stored before
 * the tab is created, so repeated or overlapping calls never create it twice.
 */
export async function ensureCurrentMonth(supabase: Admin, now = new Date()) {
  const { sheets } = await fetchSheets();
  const plan = planAutoMonth(
    now,
    sheets.map((sheet) => sheet.title),
  );
  if (plan.day !== 1) return { created: false, reason: "not-first-day" } as const;
  if (!plan.title) return { created: false, reason: "exists" } as const;

  const { data: done, error: readError } = await supabase
    .from("auto_months")
    .select("period")
    .eq("period", plan.period)
    .maybeSingle();
  if (readError) throw new Error(readError.message);
  if (done) return { created: false, reason: "already-handled" } as const;

  // A same-name tab still without orders was prepared by hand for this month: use it.
  let title = plan.title;
  let prepared = false;
  for (const candidate of plan.sameNameTabs) {
    const sheet = await fetchSheet({ title: candidate }, true);
    if (validOrderRows(sheet.headers, sheet.rows).length === 0) {
      title = candidate;
      prepared = true;
      break;
    }
  }

  const { error: claimError } = await supabase
    .from("auto_months")
    .insert({ period: plan.period, title });
  if (claimError) {
    if (claimError.code === "23505") return { created: false, reason: "already-handled" } as const;
    throw new Error(claimError.message);
  }
  if (prepared) return { created: false, reason: "prepared", title } as const;
  try {
    await createMonth({ title });
  } catch (error) {
    // Free the period so the next run of the day tries again.
    await supabase.from("auto_months").delete().eq("period", plan.period);
    throw error;
  }
  return { created: true, title } as const;
}

/** The month opened most recently, if any. */
export async function latestAutoMonth(supabase: Admin) {
  const { data, error } = await supabase
    .from("auto_months")
    .select("period, title")
    .order("period", { ascending: false })
    .limit(1);
  if (error) throw new Error(error.message);
  return data;
}
