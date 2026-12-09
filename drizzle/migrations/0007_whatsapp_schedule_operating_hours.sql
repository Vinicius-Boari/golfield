ALTER TABLE public.whatsapp_schedules
  ADD COLUMN IF NOT EXISTS window_start text,
  ADD COLUMN IF NOT EXISTS window_end text;

ALTER TABLE public.whatsapp_schedules
  ADD CONSTRAINT whatsapp_schedules_window_check
  CHECK (
    (window_start IS NULL AND window_end IS NULL)
    OR (
      window_start ~ '^([01]\d|2[0-3]):[0-5]\d$'
      AND window_end ~ '^([01]\d|2[0-3]):[0-5]\d$'
      AND window_start < window_end
    )
  );