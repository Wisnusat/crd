"use server";

/**
 * Server actions for referral status changes (T1–T9) and disputes. The actor
 * is always the session user; input is passed through as untrusted and
 * validated in the service.
 */
import { revalidatePath } from "next/cache";
import { withUser } from "@/db/client";
import { requireUser } from "@/lib/auth/session";
import {
  createLead,
  decideDispute,
  fileDispute,
  reassignVerifier,
  takeAndBookReferral,
  transitionReferral,
  type ActionResult,
  type TransitionOutput,
} from "@/server/referrals/service";
import type { DisputeDecision } from "@/domain/referral";

export async function createLeadAction(input: unknown): Promise<ActionResult<{ referralId: string }>> {
  const user = await requireUser();
  const res = await createLead({ withUser }, user.id, input);
  if (res.ok) {
    revalidatePath("/");
    revalidatePath("/referral");
  }
  return res;
}

export async function transitionReferralAction(input: unknown): Promise<ActionResult<TransitionOutput>> {
  const user = await requireUser();
  const res = await transitionReferral({ withUser }, user.id, input);
  if (res.ok) {
    revalidatePath("/");
    revalidatePath("/referral", "layout");
    revalidatePath("/verifikasi");
  }
  return res;
}

export async function takeAndBookReferralAction(input: unknown): Promise<ActionResult<TransitionOutput>> {
  const user = await requireUser();
  const res = await takeAndBookReferral({ withUser }, user.id, input);
  if (res.ok) {
    revalidatePath("/");
    revalidatePath("/referral", "layout");
    revalidatePath("/verifikasi");
  }
  return res;
}

export async function fileDisputeAction(input: unknown): Promise<ActionResult<{ disputeId: string }>> {
  const user = await requireUser();
  return fileDispute({ withUser }, user.id, input);
}

export async function decideDisputeAction(input: unknown): Promise<ActionResult<{ disputeId: string; decision: DisputeDecision }>> {
  const user = await requireUser();
  const res = await decideDispute({ withUser }, user.id, input);
  if (res.ok) {
    revalidatePath("/sengketa");
    revalidatePath("/dashboard");
  }
  return res;
}

export async function reassignVerifierAction(input: unknown): Promise<ActionResult<{ referralId: string; verifierId: string }>> {
  const user = await requireUser();
  const res = await reassignVerifier({ withUser }, user.id, input);
  if (res.ok) revalidatePath("/", "layout");
  return res;
}
