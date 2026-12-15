CREATE TABLE public.auto_months (
  period text PRIMARY KEY CHECK (period ~ '^\d{4}-\d{2}$'),
  title text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.auto_months TO service_role;
ALTER TABLE public.auto_months ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.auto_months IS 'Months opened automatically on day 1; server-only, one row per period so a month is never created twice.';