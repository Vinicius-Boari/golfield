ALTER TABLE public.whatsapp_schedules
  ADD COLUMN mode text NOT NULL DEFAULT 'fixed' CHECK (mode IN ('fixed', 'ai')),
  ADD COLUMN last_report text;