-- Apply as database owner locally, then on Neon. No existing records changed.
BEGIN;

CREATE TABLE IF NOT EXISTS public.password_reset_tokens (
    user_id integer PRIMARY KEY REFERENCES public.users(user_id) ON DELETE CASCADE,
    token_hash char(64) NOT NULL UNIQUE,
    email_hash char(64) NOT NULL,
    session_version integer NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS public.password_reset_rate_limits (
    limit_key text PRIMARY KEY,
    window_start timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    request_count integer NOT NULL CHECK (request_count > 0)
);

REVOKE ALL ON public.password_reset_tokens, public.password_reset_rate_limits FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.password_reset_tokens, public.password_reset_rate_limits TO service_desk_app;

COMMIT;
