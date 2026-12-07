-- T04: separate database role for Better Auth.
-- * branchx_auth: used only by Better Auth (AUTH_DATABASE_URL). Not superuser,
--   no BYPASSRLS. Password is set by scripts/migrate.ts, never here.
-- * It may read active users (to log in and resolve sessions) and manage the
--   auth_* tables. It cannot read or write any business table.
-- * branchx_app gets no access to auth_* tables (password hashes, tokens).

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'branchx_auth') THEN
    CREATE ROLE branchx_auth NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION;
  END IF;
END
$$;
--> statement-breakpoint
-- Refuse a pre-existing role with dangerous attributes. A check, not ALTER
-- ROLE: on Supabase the migration role is not superuser and may not change
-- SUPERUSER/REPLICATION attributes.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_roles
    WHERE rolname = 'branchx_auth'
      AND (rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole OR rolinherit OR rolreplication)
  ) THEN
    RAISE EXCEPTION 'branchx_auth must be NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION';
  END IF;
END
$$;
--> statement-breakpoint
REVOKE ALL ON auth_sessions, auth_accounts, auth_verifications FROM PUBLIC, branchx_app;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO branchx_auth;
--> statement-breakpoint
GRANT SELECT ON users TO branchx_auth;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON auth_sessions, auth_accounts, auth_verifications TO branchx_auth;
--> statement-breakpoint

-- Inactive users are invisible to Better Auth: they cannot log in, and their
-- existing sessions stop resolving.
CREATE POLICY users_auth_select ON users FOR SELECT TO branchx_auth USING (active);
--> statement-breakpoint

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['auth_sessions','auth_accounts','auth_verifications'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO branchx_auth USING (true)', t || '_select', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO branchx_auth WITH CHECK (true)', t || '_insert', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO branchx_auth USING (true) WITH CHECK (true)', t || '_update', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR DELETE TO branchx_auth USING (true)', t || '_delete', t);
  END LOOP;
END
$$;
