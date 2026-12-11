ALTER TABLE public.whatsapp_schedules ADD COLUMN selected_sheets text[] NOT NULL DEFAULT '{}';
ALTER TABLE public.whatsapp_schedules ADD CONSTRAINT whatsapp_selected_sheets_limit CHECK (cardinality(selected_sheets) <= 24);
COMMENT ON COLUMN public.whatsapp_schedules.selected_sheets IS 'Exact sheet titles selected by the owner for each AI report; empty selections must not infer a month.';