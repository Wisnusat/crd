-- T07: narrow SECURITY DEFINER helpers for status actions that need rows the
-- caller cannot see through RLS. Each one checks the caller first and returns
-- only what the action needs.

-- T9 clawback: the reward rows of one referral. reward_ledger_select only shows
-- a processor their own rows, but the clawback must reverse every HAK row.
-- Allowed for the referral's processor or a branch_manager (the T9 actors).
CREATE OR REPLACE FUNCTION app.referral_reward_rows(rid uuid)
RETURNS TABLE (
  id uuid, user_id text, rule_id uuid, role public.ledger_role,
  entry_type public.ledger_entry_type, share_percent numeric, base_value numeric, amount numeric
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT l.id, l.user_id, l.rule_id, l.role, l.entry_type, l.share_percent, l.base_value, l.amount
  FROM public.reward_ledger l
  WHERE l.referral_id = rid
    AND (app.is_processor_of(rid) OR app.has_role('branch_manager'))
  ORDER BY l.created_at, l.id
$$;
--> statement-breakpoint

-- T6 tiered reward (BERJENJANG): how many referrals a person already has
-- verified for a product in a Jakarta calendar month, as referrer or processor.
-- Allowed only for verifying roles; returns a count, never rows.
CREATE OR REPLACE FUNCTION app.verified_count(p_user text, p_product uuid, p_period date)
RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT CASE WHEN app.has_role('verifikator') OR app.has_role('branch_manager') THEN (
    SELECT count(*)::integer FROM public.referrals r
    WHERE r.status = 'TERVERIFIKASI'
      AND r.product_id = p_product
      AND p_user IN (r.referrer_id, r.processor_id)
      AND date_trunc('month', r.verified_at AT TIME ZONE 'Asia/Jakarta')::date = p_period
  ) ELSE 0 END
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app.referral_reward_rows(uuid) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app.verified_count(text, uuid, date) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.referral_reward_rows(uuid) TO branchx_app;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.verified_count(text, uuid, date) TO branchx_app;
