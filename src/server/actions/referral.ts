"use server";

/**
 * Server actions for referral status changes (T1–T9). The actor is always the
 * session user; input is passed through as untrusted and validated in the service.
 */
import { withUser } from "@/db/client";
import { requireUser } from "@/lib/auth/session";
import {
  createLead,
  transitionReferral,
  type ActionResult,
  type TransitionOutput,
} from "@/server/referrals/service";

export async function createLeadAction(input: unknown): Promise<ActionResult<{ referralId: string }>> {
  const user = await requireUser();
  return createLead({ withUser }, user.id, input);
}

export async function transitionReferralAction(input: unknown): Promise<ActionResult<TransitionOutput>> {
  const user = await requireUser();
  return transitionReferral({ withUser }, user.id, input);
}
