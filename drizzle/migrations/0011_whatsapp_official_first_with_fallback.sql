ALTER TABLE public.whatsapp_messages
  ADD COLUMN meta_status text,
  ADD COLUMN meta_message_id text,
  ADD COLUMN meta_error text,
  ADD COLUMN meta_attempted_at timestamptz,
  ADD COLUMN fallback_at timestamptz;

UPDATE public.whatsapp_messages
SET meta_status = CASE WHEN status IN ('accepted','sent','delivered','read','failed','unconfirmed') THEN status ELSE NULL END,
    meta_message_id = provider_message_id,
    meta_error = CASE WHEN status = 'failed' THEN error ELSE NULL END,
    meta_attempted_at = created_at
WHERE provider = 'meta';

ALTER TABLE public.whatsapp_messages
  ADD CONSTRAINT whatsapp_messages_meta_status_check
  CHECK (meta_status IS NULL OR meta_status IN ('accepted','sent','delivered','read','failed','unconfirmed'));

CREATE UNIQUE INDEX whatsapp_messages_meta_message_id_key
  ON public.whatsapp_messages (meta_message_id) WHERE meta_message_id IS NOT NULL;

COMMENT ON COLUMN public.whatsapp_messages.provider IS 'Route carrying the occurrence now: meta (official, tried first) or zapi (fallback after a confirmed official failure).';