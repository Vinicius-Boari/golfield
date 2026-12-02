CREATE TABLE public.dashboard_access (
 user_id uuid PRIMARY KEY,
 expires_at timestamptz NOT NULL
);
GRANT SELECT ON public.dashboard_access TO authenticated;
GRANT ALL ON public.dashboard_access TO service_role;
ALTER TABLE public.dashboard_access ENABLE ROW LEVEL SECURITY;
CREATE POLICY dashboard_access_read ON public.dashboard_access FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.chat_threads (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL,
 title text NOT NULL DEFAULT 'Nova conversa',
 sheet_title text,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_threads TO authenticated;
GRANT ALL ON public.chat_threads TO service_role;
ALTER TABLE public.chat_threads ENABLE ROW LEVEL SECURITY;
CREATE POLICY chat_threads_read ON public.chat_threads FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY chat_threads_create ON public.chat_threads FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY chat_threads_update ON public.chat_threads FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY chat_threads_delete ON public.chat_threads FOR DELETE TO authenticated USING (user_id = (select auth.uid()));
CREATE INDEX chat_threads_user_updated_idx ON public.chat_threads(user_id, updated_at DESC);

CREATE TABLE public.chat_messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 thread_id uuid NOT NULL REFERENCES public.chat_threads(id) ON DELETE CASCADE,
 user_id uuid NOT NULL,
 ui_message jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.chat_messages TO authenticated;
GRANT ALL ON public.chat_messages TO service_role;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY chat_messages_read ON public.chat_messages FOR SELECT TO authenticated USING (user_id = (select auth.uid()) AND thread_id IN (SELECT id FROM public.chat_threads WHERE user_id = (select auth.uid())));
CREATE POLICY chat_messages_create ON public.chat_messages FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()) AND thread_id IN (SELECT id FROM public.chat_threads WHERE user_id = (select auth.uid())));
CREATE INDEX chat_messages_thread_created_idx ON public.chat_messages(thread_id, created_at);
CREATE INDEX chat_messages_user_idx ON public.chat_messages(user_id);

CREATE TABLE public.chat_actions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL,
 thread_id uuid NOT NULL REFERENCES public.chat_threads(id) ON DELETE CASCADE,
 sheet_title text NOT NULL,
 kind text NOT NULL CHECK (kind IN ('add','edit')),
 row_index integer,
 before_values jsonb,
 values jsonb NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','saving','completed','cancelled','failed')),
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.chat_actions TO authenticated;
GRANT ALL ON public.chat_actions TO service_role;
ALTER TABLE public.chat_actions ENABLE ROW LEVEL SECURITY;
CREATE POLICY chat_actions_read ON public.chat_actions FOR SELECT TO authenticated USING (user_id = (select auth.uid()) AND thread_id IN (SELECT id FROM public.chat_threads WHERE user_id = (select auth.uid())));
CREATE INDEX chat_actions_user_idx ON public.chat_actions(user_id);
CREATE INDEX chat_actions_thread_idx ON public.chat_actions(thread_id);
