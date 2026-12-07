-- Referrer and processor are now assigned automatically on "Catat lead".
-- Recording a lead on behalf of another referrer is reserved for the admin
-- (bbc role); processors may no longer do so.
DROP POLICY IF EXISTS referrals_insert ON referrals;
--> statement-breakpoint
CREATE POLICY referrals_insert ON referrals FOR INSERT TO branchx_app
  WITH CHECK (app.is_active_user()
    AND created_by = app.current_user_id()
    AND status = 'LEAD'
    AND (referrer_id = app.current_user_id() OR app.has_role('bbc')));
--> statement-breakpoint
-- The admin who records a lead for someone else is not a party to it, so the
-- T1 log row is also allowed for the lead's creator while it is still LEAD.
DROP POLICY IF EXISTS referral_status_logs_insert ON referral_status_logs;
--> statement-breakpoint
CREATE POLICY referral_status_logs_insert ON referral_status_logs FOR INSERT TO branchx_app
  WITH CHECK (changed_by = app.current_user_id() AND (
    app.can_write_referral(referral_id)
    OR (transition = 'T1' AND from_status IS NULL AND to_status = 'LEAD' AND EXISTS (
      SELECT 1 FROM referrals r
      WHERE r.id = referral_id AND r.status = 'LEAD' AND r.created_by = app.current_user_id()))));
