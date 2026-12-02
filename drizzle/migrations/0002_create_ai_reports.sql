CREATE TABLE public.ai_reports (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL,
 title text NOT NULL,
 instruction text NOT NULL,
 sheets text[] NOT NULL,
 frequency text NOT NULL DEFAULT 'daily',
 interval_hours integer NOT NULL DEFAULT 1,
 time_of_day text NOT NULL DEFAULT '09:00',
 weekday integer NOT NULL DEFAULT 1,
 timezone text NOT NULL DEFAULT 'America/Sao_Paulo',
 active boolean NOT NULL DEFAULT false,
 next_run_at timestamptz,
 pause_reason text,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.ai_reports TO service_role;
ALTER TABLE public.ai_reports ENABLE ROW LEVEL SECURITY;
CREATE INDEX ai_reports_owner_created ON public.ai_reports(user_id, created_at DESC);
CREATE TABLE public.ai_report_runs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 report_id uuid NOT NULL REFERENCES public.ai_reports(id) ON DELETE CASCADE,
 user_id uuid NOT NULL,
 scheduled_for timestamptz NOT NULL DEFAULT now(),
 status text NOT NULL DEFAULT 'running',
 result text NOT NULL DEFAULT '',
 error text,
 lease_expires_at timestamptz NOT NULL DEFAULT (now() + interval '20 minutes'),
 created_at timestamptz NOT NULL DEFAULT now(),
 completed_at timestamptz,
 UNIQUE(report_id, scheduled_for)
);
GRANT ALL ON public.ai_report_runs TO service_role;
ALTER TABLE public.ai_report_runs ENABLE ROW LEVEL SECURITY;
CREATE INDEX ai_report_runs_owner_created ON public.ai_report_runs(user_id, created_at DESC);
CREATE UNIQUE INDEX ai_report_single_flight ON public.ai_report_runs(report_id) WHERE status = 'running';