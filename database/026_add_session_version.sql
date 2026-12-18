BEGIN;

ALTER TABLE public.users
ADD COLUMN session_version INTEGER
NOT NULL DEFAULT 0;

ALTER TABLE public.users
ADD CONSTRAINT chk_session_version
CHECK (session_version >= 0);

COMMIT;