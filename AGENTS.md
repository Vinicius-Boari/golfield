# Project architecture

- All dashboard months and chat screens share the semantic global theme and shared controls; use neutral surfaces, role-based status colors and unframed page sections so visual updates remain consistent without changing sheet logic.

- Dashboard tab removal is a confirmed, reversible browser preference for every tab, including defaults; never delete Sheets data when removing a dashboard tab.

- Keep spreadsheet gateway operations in `sheets.server.ts` and expose RPC wrappers in `sheets.functions.ts`; server-to-server callers must not invoke RPC stubs.
- New month tabs use the validated shared `sheet-month.ts` definition and one atomic Sheets batch for creation plus headers; verify the dashboard session before creating a tab to prevent unauthorized or partially initialized sheets.
- Keep existing columns in source order except December's table-only VOLUME/ENTREGUE swap; writes retain source order, and canonical order applies only to new months.
- Chat conversations use route-derived thread IDs and owner-scoped Cloud tables; persist complete UI message parts and send every saved turn to the model.
- AI spreadsheet access requires the server-verified dashboard session; proposed writes are stored and committed only after human confirmation with conflict checks.
- Use the AI Gateway SDK Responses stream and AI Elements for chat; keep model calls and credentials inside server handlers.
- Chat tool execution details are intentionally hidden at the user's request; retain AI Elements for answers/loading and explicit write-review controls so presentation does not bypass confirmation.
- Enforce inference billing authorization on the server before acquiring conversation locks, saving turns or invoking models; fail closed while a required provider authorization is unavailable to prevent unapproved charges.
- ChatGPT plan usage uses OpenAI's documented Sign in with ChatGPT dynamic-client flow (PKCE, 127.0.0.1 loopback callback pasted back by the user) from the dashboard Settings dialog; tokens are encrypted server-side per dashboard principal and inference goes only to api.openai.com/v1/responses with store=false, stream=true and namespaced function tools, because hosted redirect URIs are not allowed for this client type.
- Dashboard and chat reuse the same filtering logic and session-scoped view description so AI queries reflect the selected sheet and filters without trusting client-supplied records.
- Preload every selected sheet on each chat turn and enforce that scope in every tool handler; model instructions alone cannot guarantee fresh, selection-bound answers or actions.
- Dashboard login issues an long-lived (1 year) HttpOnly HMAC-signed cookie so a browser that logged in once stays signed in; chat uses the same server-verified shared principal and explicitly owner-scoped privileged queries because the panel has one shared account, not separate Cloud identities. Never accept localStorage flags as authorization or expose this principal's rows through anonymous policies.
- Scheduled WhatsApp messages live in owner-scoped Cloud tables reached only by server code after the dashboard session check; one per-minute managed Cloud schedule calls `/api/public/whatsapp/tick`, which claims each due row by advancing `next_run_at` before sending, so a message is never sent twice and nothing depends on an open browser.
- WhatsApp sends go through the connector gateway in `whatsapp.server.ts`, each fixed message gets its own Meta template (used once approved, plain text otherwise), and every callback is stored in `whatsapp_webhook_events` by `/api/public/whatsapp/webhook` before processing, because delivery state is only known from stored callbacks.
- The dashboard session cookie is `SameSite=Lax` everywhere except the embedded Lovable preview hosts, where it is `SameSite=None; Secure; Partitioned`, because a lax cookie is never stored inside the editor's frame and partitioning keeps it unusable from other sites.
- The global stylesheet hides nothing in print media; order lists print only through the standalone layout in `print-orders.ts`, so printing or capturing any page shows it as on screen.

- Orders use one shared interactive header renderer for the original table and its viewport-fixed copy; synchronize measured cell widths and scroll offsets, positioning the copy below the dashboard bar, because container-only sticky headers disappear during page scrolling.
- Desktop sidebar collapse uses local React state and an always-visible header toggle; remove the matching content inset while collapsed, independently of the mobile drawer, to reclaim table space without changing navigation.
- AI-written scheduled WhatsApp messages are generated in `whatsapp-report.server.ts` through the schedule owner's connected ChatGPT plan only, from persisted `selected_sheets` validated at save and freshly read at every send; empty or missing months fail closed, because reports must never silently change scope. Free text uses Meta's 24-hour window and an approved one-variable template otherwise.
