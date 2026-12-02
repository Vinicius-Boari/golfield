ALTER TABLE public.ai_reports ADD COLUMN interval_value integer NOT NULL DEFAULT 1;
ALTER TABLE public.ai_reports ADD COLUMN interval_unit text NOT NULL DEFAULT 'hours';
ALTER TABLE public.ai_reports ADD COLUMN month_day integer NOT NULL DEFAULT 1;
UPDATE public.ai_reports SET interval_value = interval_hours WHERE frequency='custom';
CREATE UNIQUE INDEX ai_report_global_single_flight ON public.ai_report_runs ((true)) WHERE status='running';