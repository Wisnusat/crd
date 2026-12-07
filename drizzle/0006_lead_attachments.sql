-- Evidence at intake: while a referral is still LEAD, the person who recorded
-- the lead (created_by) may upload or remove their own evidence. Otherwise
-- only the processor may, as before (T09).
CREATE OR REPLACE FUNCTION app.can_edit_attachments_of(rid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT app.is_active_user() AND EXISTS (
    SELECT 1 FROM public.referrals r
    WHERE r.id = rid
      AND (
        r.processor_id = app.current_user_id()
        OR (r.status = 'LEAD' AND r.created_by = app.current_user_id())
      )
  )
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app.can_edit_attachments_of(uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.can_edit_attachments_of(uuid) TO branchx_app;
--> statement-breakpoint
DROP POLICY referral_attachments_insert ON referral_attachments;
--> statement-breakpoint
CREATE POLICY referral_attachments_insert ON referral_attachments FOR INSERT TO branchx_app
  WITH CHECK (uploaded_by = app.current_user_id() AND app.can_edit_attachments_of(referral_id));
--> statement-breakpoint
DROP POLICY referral_attachments_delete ON referral_attachments;
--> statement-breakpoint
CREATE POLICY referral_attachments_delete ON referral_attachments FOR DELETE TO branchx_app
  USING (uploaded_by = app.current_user_id() AND app.can_edit_attachments_of(referral_id));
