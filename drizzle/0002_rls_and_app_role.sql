-- T03: data isolation.
-- * branchx_app: the only role the web app uses. Not superuser, no BYPASSRLS.
--   Its password is set by scripts/migrate.ts from DATABASE_URL, never here.
-- * Every table: ENABLE + FORCE ROW LEVEL SECURITY, with a policy for
--   SELECT, INSERT, UPDATE and DELETE (deny policies use false).
-- * Identity comes from current_setting('app.user_id'), set with SET LOCAL
--   (set_config(..., true)) by withUser() in src/db/client.ts.
-- * Status-transition rules live in the service layer (T07); RLS here only
--   decides which rows a user may read or write at all.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'branchx_app') THEN
    CREATE ROLE branchx_app NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION;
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
    WHERE rolname = 'branchx_app'
      AND (rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole OR rolinherit OR rolreplication)
  ) THEN
    RAISE EXCEPTION 'branchx_app must be NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION';
  END IF;
END
$$;
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- Helper functions (schema "app")
-- ---------------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS app;
--> statement-breakpoint
REVOKE ALL ON SCHEMA app FROM PUBLIC;
--> statement-breakpoint
GRANT USAGE ON SCHEMA app TO branchx_app;
--> statement-breakpoint

-- Current user id from the transaction-local setting; NULL when unset.
CREATE OR REPLACE FUNCTION app.current_user_id() RETURNS text
LANGUAGE sql STABLE
SET search_path = pg_catalog, pg_temp
AS $$ SELECT nullif(current_setting('app.user_id', true), '') $$;
--> statement-breakpoint

-- SECURITY DEFINER helpers read users/position_roles/referrals without going
-- through RLS (avoids policy recursion). They only ever answer about the
-- current user and return booleans or the minimal fields documented below.
CREATE OR REPLACE FUNCTION app.has_role(r public.app_role) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users u
    JOIN public.position_roles pr ON pr.position_code = u.position_code
    WHERE u.id = app.current_user_id() AND u.active AND pr.role = r
  )
$$;
--> statement-breakpoint

-- True when the current user is an active user (logged-in context).
CREATE OR REPLACE FUNCTION app.is_active_user() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT EXISTS (SELECT 1 FROM public.users u WHERE u.id = app.current_user_id() AND u.active)
$$;
--> statement-breakpoint

-- "Lihat referral" in the access matrix: referrer, processor, assigned
-- verifier, or branch_manager / bbc (all).
CREATE OR REPLACE FUNCTION app.can_view_referral(rid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT app.is_active_user() AND (
    app.has_role('branch_manager') OR app.has_role('bbc') OR EXISTS (
      SELECT 1 FROM public.referrals r
      WHERE r.id = rid
        AND app.current_user_id() IN (r.referrer_id, r.processor_id, r.verifier_id)
    )
  )
$$;
--> statement-breakpoint

-- True when the current user is a party who may write to this referral
-- (referrer, processor, assigned verifier) or is branch_manager. BBC is
-- read-only unless it is itself a party.
CREATE OR REPLACE FUNCTION app.can_write_referral(rid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT app.is_active_user() AND (
    app.has_role('branch_manager') OR EXISTS (
      SELECT 1 FROM public.referrals r
      WHERE r.id = rid
        AND app.current_user_id() IN (r.referrer_id, r.processor_id, r.verifier_id)
    )
  )
$$;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION app.is_processor_of(rid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT app.is_active_user() AND EXISTS (
    SELECT 1 FROM public.referrals r
    WHERE r.id = rid AND r.processor_id = app.current_user_id()
  )
$$;
--> statement-breakpoint

-- Assigned verifier who is neither referrer nor processor (T6/T7 guard).
CREATE OR REPLACE FUNCTION app.is_eligible_verifier_of(rid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT app.is_active_user() AND EXISTS (
    SELECT 1 FROM public.referrals r
    WHERE r.id = rid
      AND r.verifier_id = app.current_user_id()
      AND r.referrer_id <> app.current_user_id()
      AND r.processor_id <> app.current_user_id()
  )
$$;
--> statement-breakpoint

-- Duplicate lookup for the lead form. Callers usually cannot see the other
-- referral, so this returns only what the form must show: id, referrer name,
-- lead date. Active means status <> BATAL.
CREATE OR REPLACE FUNCTION app.find_active_duplicate(p_customer_key text, p_product_id uuid)
RETURNS TABLE (referral_id uuid, referrer_name text, lead_date date)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT r.id, u.name, r.lead_date
  FROM public.referrals r
  JOIN public.users u ON u.id = r.referrer_id
  WHERE app.is_active_user()
    AND r.customer_key = p_customer_key
    AND r.product_id = p_product_id
    AND r.status <> 'BATAL'
  LIMIT 1
$$;
--> statement-breakpoint
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA app FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA app TO branchx_app;
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- Grants (table level). RLS narrows these per row.
-- ---------------------------------------------------------------------------
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, branchx_app;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO branchx_app;
--> statement-breakpoint
-- Config and master data: BBC manages (RLS checks the role).
GRANT SELECT, INSERT, UPDATE, DELETE ON positions, position_roles, verifier_routing, verifier_fallbacks, app_config TO branchx_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON users, products, referrals, disputes, claims TO branchx_app;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON referral_attachments, claim_items TO branchx_app;
--> statement-breakpoint
-- History and money-like tables: insert-only for the app.
GRANT SELECT, INSERT ON referral_status_logs, verifications, reward_rules, reward_ledger, audit_logs TO branchx_app;
--> statement-breakpoint
-- Drizzle's own bookkeeping schema stays private to the owner.
REVOKE ALL ON SCHEMA drizzle FROM PUBLIC;
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- Enable + force RLS on every table
-- ---------------------------------------------------------------------------
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'positions','position_roles','verifier_routing','verifier_fallbacks','app_config',
    'users','products','referrals','referral_attachments','referral_status_logs',
    'verifications','disputes','claims','claim_items','reward_rules','reward_ledger','audit_logs'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);
  END LOOP;
END
$$;
--> statement-breakpoint

-- Config tables: any active user reads; only bbc writes.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['positions','position_roles','verifier_routing','verifier_fallbacks','app_config'] LOOP
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO branchx_app USING (app.is_active_user())', t || '_select', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO branchx_app WITH CHECK (app.has_role(''bbc''))', t || '_insert', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO branchx_app USING (app.has_role(''bbc'')) WITH CHECK (app.has_role(''bbc''))', t || '_update', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR DELETE TO branchx_app USING (app.has_role(''bbc''))', t || '_delete', t);
  END LOOP;
END
$$;
--> statement-breakpoint

-- users: everyone active can read the staff list (needed to pick a processor);
-- bbc creates and edits; nobody deletes (deactivate instead).
CREATE POLICY users_select ON users FOR SELECT TO branchx_app USING (app.is_active_user());
--> statement-breakpoint
CREATE POLICY users_insert ON users FOR INSERT TO branchx_app WITH CHECK (app.has_role('bbc'));
--> statement-breakpoint
CREATE POLICY users_update ON users FOR UPDATE TO branchx_app USING (app.has_role('bbc')) WITH CHECK (app.has_role('bbc'));
--> statement-breakpoint
CREATE POLICY users_delete ON users FOR DELETE TO branchx_app USING (false);
--> statement-breakpoint

-- products: everyone reads; bbc writes; no delete (set active = false).
CREATE POLICY products_select ON products FOR SELECT TO branchx_app USING (app.is_active_user());
--> statement-breakpoint
CREATE POLICY products_insert ON products FOR INSERT TO branchx_app WITH CHECK (app.has_role('bbc'));
--> statement-breakpoint
CREATE POLICY products_update ON products FOR UPDATE TO branchx_app USING (app.has_role('bbc')) WITH CHECK (app.has_role('bbc'));
--> statement-breakpoint
CREATE POLICY products_delete ON products FOR DELETE TO branchx_app USING (false);
--> statement-breakpoint

-- reward_rules: everyone reads; bbc adds new versions; never edited or deleted.
CREATE POLICY reward_rules_select ON reward_rules FOR SELECT TO branchx_app USING (app.is_active_user());
--> statement-breakpoint
CREATE POLICY reward_rules_insert ON reward_rules FOR INSERT TO branchx_app WITH CHECK (app.has_role('bbc') AND created_by = app.current_user_id());
--> statement-breakpoint
CREATE POLICY reward_rules_update ON reward_rules FOR UPDATE TO branchx_app USING (false);
--> statement-breakpoint
CREATE POLICY reward_rules_delete ON reward_rules FOR DELETE TO branchx_app USING (false);
--> statement-breakpoint

-- referrals
CREATE POLICY referrals_select ON referrals FOR SELECT TO branchx_app
  USING (app.is_active_user() AND (
    app.current_user_id() IN (referrer_id, processor_id, verifier_id)
    OR app.has_role('branch_manager') OR app.has_role('bbc')));
--> statement-breakpoint
-- T1: creator is the session user; on behalf of someone else only as pemroses.
CREATE POLICY referrals_insert ON referrals FOR INSERT TO branchx_app
  WITH CHECK (app.is_active_user()
    AND created_by = app.current_user_id()
    AND status = 'LEAD'
    AND (referrer_id = app.current_user_id() OR app.has_role('pemroses')));
--> statement-breakpoint
CREATE POLICY referrals_update ON referrals FOR UPDATE TO branchx_app
  USING (app.is_active_user() AND (
    app.current_user_id() IN (referrer_id, processor_id, verifier_id)
    OR app.has_role('branch_manager')))
  WITH CHECK (app.is_active_user() AND (
    app.current_user_id() IN (referrer_id, processor_id, verifier_id)
    OR app.has_role('branch_manager')));
--> statement-breakpoint
CREATE POLICY referrals_delete ON referrals FOR DELETE TO branchx_app USING (false);
--> statement-breakpoint

-- referral_attachments: visible with the referral; only the processor uploads
-- or removes their own files.
CREATE POLICY referral_attachments_select ON referral_attachments FOR SELECT TO branchx_app
  USING (app.can_view_referral(referral_id));
--> statement-breakpoint
CREATE POLICY referral_attachments_insert ON referral_attachments FOR INSERT TO branchx_app
  WITH CHECK (uploaded_by = app.current_user_id() AND app.is_processor_of(referral_id));
--> statement-breakpoint
CREATE POLICY referral_attachments_update ON referral_attachments FOR UPDATE TO branchx_app USING (false);
--> statement-breakpoint
CREATE POLICY referral_attachments_delete ON referral_attachments FOR DELETE TO branchx_app
  USING (uploaded_by = app.current_user_id() AND app.is_processor_of(referral_id));
--> statement-breakpoint

-- referral_status_logs: insert-only, by a party allowed to write the referral.
CREATE POLICY referral_status_logs_select ON referral_status_logs FOR SELECT TO branchx_app
  USING (app.can_view_referral(referral_id));
--> statement-breakpoint
CREATE POLICY referral_status_logs_insert ON referral_status_logs FOR INSERT TO branchx_app
  WITH CHECK (changed_by = app.current_user_id() AND app.can_write_referral(referral_id));
--> statement-breakpoint
CREATE POLICY referral_status_logs_update ON referral_status_logs FOR UPDATE TO branchx_app USING (false);
--> statement-breakpoint
CREATE POLICY referral_status_logs_delete ON referral_status_logs FOR DELETE TO branchx_app USING (false);
--> statement-breakpoint

-- verifications: only the assigned verifier who is not referrer/processor.
CREATE POLICY verifications_select ON verifications FOR SELECT TO branchx_app
  USING (app.can_view_referral(referral_id));
--> statement-breakpoint
CREATE POLICY verifications_insert ON verifications FOR INSERT TO branchx_app
  WITH CHECK (verifier_id = app.current_user_id() AND app.is_eligible_verifier_of(referral_id));
--> statement-breakpoint
CREATE POLICY verifications_update ON verifications FOR UPDATE TO branchx_app USING (false);
--> statement-breakpoint
CREATE POLICY verifications_delete ON verifications FOR DELETE TO branchx_app USING (false);
--> statement-breakpoint

-- disputes: claimant, parties of the contested referral, BM and bbc read;
-- anyone files for themselves; only BM decides.
CREATE POLICY disputes_select ON disputes FOR SELECT TO branchx_app
  USING (claimant_id = app.current_user_id() OR app.can_view_referral(referral_id));
--> statement-breakpoint
CREATE POLICY disputes_insert ON disputes FOR INSERT TO branchx_app
  WITH CHECK (app.is_active_user() AND claimant_id = app.current_user_id() AND status = 'TERBUKA');
--> statement-breakpoint
CREATE POLICY disputes_update ON disputes FOR UPDATE TO branchx_app
  USING (app.has_role('branch_manager')) WITH CHECK (app.has_role('branch_manager'));
--> statement-breakpoint
CREATE POLICY disputes_delete ON disputes FOR DELETE TO branchx_app USING (false);
--> statement-breakpoint

-- claims: BM manages; bbc reads.
CREATE POLICY claims_select ON claims FOR SELECT TO branchx_app
  USING (app.has_role('branch_manager') OR app.has_role('bbc'));
--> statement-breakpoint
CREATE POLICY claims_insert ON claims FOR INSERT TO branchx_app
  WITH CHECK (app.has_role('branch_manager') AND created_by = app.current_user_id());
--> statement-breakpoint
CREATE POLICY claims_update ON claims FOR UPDATE TO branchx_app
  USING (app.has_role('branch_manager')) WITH CHECK (app.has_role('branch_manager'));
--> statement-breakpoint
CREATE POLICY claims_delete ON claims FOR DELETE TO branchx_app USING (false);
--> statement-breakpoint
CREATE POLICY claim_items_select ON claim_items FOR SELECT TO branchx_app
  USING (app.has_role('branch_manager') OR app.has_role('bbc'));
--> statement-breakpoint
CREATE POLICY claim_items_insert ON claim_items FOR INSERT TO branchx_app
  WITH CHECK (app.has_role('branch_manager'));
--> statement-breakpoint
CREATE POLICY claim_items_update ON claim_items FOR UPDATE TO branchx_app USING (false);
--> statement-breakpoint
CREATE POLICY claim_items_delete ON claim_items FOR DELETE TO branchx_app
  USING (app.has_role('branch_manager'));
--> statement-breakpoint

-- reward_ledger: own rows, or all for BM/bbc. Inserted at T6 (verifier) or
-- T9 clawback (processor or BM). Insert-only.
CREATE POLICY reward_ledger_select ON reward_ledger FOR SELECT TO branchx_app
  USING (app.is_active_user() AND (
    user_id = app.current_user_id() OR app.has_role('branch_manager') OR app.has_role('bbc')));
--> statement-breakpoint
CREATE POLICY reward_ledger_insert ON reward_ledger FOR INSERT TO branchx_app
  WITH CHECK (app.is_eligible_verifier_of(referral_id)
    OR app.is_processor_of(referral_id)
    OR app.has_role('branch_manager'));
--> statement-breakpoint
CREATE POLICY reward_ledger_update ON reward_ledger FOR UPDATE TO branchx_app USING (false);
--> statement-breakpoint
CREATE POLICY reward_ledger_delete ON reward_ledger FOR DELETE TO branchx_app USING (false);
--> statement-breakpoint

-- audit_logs: BM and bbc read; every user writes rows about themselves.
CREATE POLICY audit_logs_select ON audit_logs FOR SELECT TO branchx_app
  USING (app.has_role('branch_manager') OR app.has_role('bbc'));
--> statement-breakpoint
CREATE POLICY audit_logs_insert ON audit_logs FOR INSERT TO branchx_app
  WITH CHECK (app.is_active_user() AND user_id = app.current_user_id());
--> statement-breakpoint
CREATE POLICY audit_logs_update ON audit_logs FOR UPDATE TO branchx_app USING (false);
--> statement-breakpoint
CREATE POLICY audit_logs_delete ON audit_logs FOR DELETE TO branchx_app USING (false);
