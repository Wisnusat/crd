-- Allow processors to record a lead on behalf of another referrer when they
-- are the processor (fast counter intake), while admin (bbc) can record on
-- behalf of any referrer with any processor.
DROP POLICY IF EXISTS referrals_insert ON referrals;
--> statement-breakpoint
CREATE POLICY referrals_insert ON referrals FOR INSERT TO branchx_app
  WITH CHECK (app.is_active_user()
    AND created_by = app.current_user_id()
    AND status = 'LEAD'
    AND (
      referrer_id = app.current_user_id()
      OR app.has_role('bbc')
      OR (app.has_role('pemroses') AND processor_id = app.current_user_id())
    ));
