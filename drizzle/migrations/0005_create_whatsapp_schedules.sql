CREATE TABLE public.whatsapp_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  ddd text NOT NULL CHECK (ddd ~ '^[1-9][0-9]$'),
  number text NOT NULL CHECK (number ~ '^[0-9]{8,9}$'),
  phone text NOT NULL CHECK (phone ~ '^55[0-9]{10,11}$'),
  message text NOT NULL CHECK (char_length(message) BETWEEN 1 AND 1000),
  start_at timestamptz NOT NULL,
  interval_value integer NOT NULL CHECK (interval_value > 0),
  interval_unit text NOT NULL CHECK (interval_unit IN ('seconds','minutes','hours','days')),
  active boolean NOT NULL DEFAULT true,
  next_run_at timestamptz NOT NULL,
  template_name text,
  template_status text,
  last_sent_at timestamptz,
  last_status text,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX whatsapp_schedules_user_idx ON public.whatsapp_schedules (user_id, created_at);
CREATE INDEX whatsapp_schedules_due_idx ON public.whatsapp_schedules (next_run_at) WHERE active;
CREATE INDEX whatsapp_schedules_template_idx ON public.whatsapp_schedules (template_name);
GRANT ALL ON public.whatsapp_schedules TO service_role;
ALTER TABLE public.whatsapp_schedules ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.whatsapp_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  schedule_id uuid NOT NULL REFERENCES public.whatsapp_schedules(id) ON DELETE CASCADE,
  provider_message_id text UNIQUE,
  sent_via text NOT NULL DEFAULT 'text',
  status text NOT NULL DEFAULT 'accepted' CHECK (status IN ('accepted','sent','delivered','read','failed')),
  error text,
  sent_at timestamptz,
  delivered_at timestamptz,
  read_at timestamptz,
  failed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX whatsapp_messages_schedule_idx ON public.whatsapp_messages (schedule_id, created_at DESC);
GRANT ALL ON public.whatsapp_messages TO service_role;
ALTER TABLE public.whatsapp_messages ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.whatsapp_webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_id text NOT NULL UNIQUE,
  event text NOT NULL,
  payload jsonb NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  processing_error text,
  attempts integer NOT NULL DEFAULT 0,
  last_attempt_at timestamptz
);
CREATE INDEX whatsapp_webhook_events_pending_idx ON public.whatsapp_webhook_events (last_attempt_at NULLS FIRST) WHERE processed_at IS NULL;
GRANT ALL ON public.whatsapp_webhook_events TO service_role;
ALTER TABLE public.whatsapp_webhook_events ENABLE ROW LEVEL SECURITY;