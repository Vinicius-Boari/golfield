ALTER TABLE public.whatsapp_messages
  ADD COLUMN provider text NOT NULL DEFAULT 'meta',
  ADD COLUMN kind text NOT NULL DEFAULT 'scheduled',
  ADD COLUMN scheduled_for timestamptz,
  ADD COLUMN body text,
  ADD COLUMN report text,
  ADD COLUMN attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN next_attempt_at timestamptz,
  ADD COLUMN expires_at timestamptz,
  ADD COLUMN locked_at timestamptz,
  ADD COLUMN provider_queue_id text;

ALTER TABLE public.whatsapp_messages DROP CONSTRAINT whatsapp_messages_status_check;
ALTER TABLE public.whatsapp_messages ADD CONSTRAINT whatsapp_messages_status_check
  CHECK (status = ANY (ARRAY['pending','waiting_connection','sending','unconfirmed','accepted','sent','delivered','read','failed','expired']));
ALTER TABLE public.whatsapp_messages ADD CONSTRAINT whatsapp_messages_kind_check
  CHECK (kind = ANY (ARRAY['scheduled','manual']));

CREATE UNIQUE INDEX whatsapp_messages_occurrence_key
  ON public.whatsapp_messages (schedule_id, scheduled_for) WHERE scheduled_for IS NOT NULL;
CREATE INDEX whatsapp_messages_open_idx
  ON public.whatsapp_messages (next_attempt_at)
  WHERE status IN ('pending','waiting_connection','sending','unconfirmed');
CREATE INDEX whatsapp_messages_queue_id_idx ON public.whatsapp_messages (provider_queue_id);