import Link from "next/link";
import { withUser } from "@/db/client";
import { requireUser } from "@/lib/auth/session";
import { getLeadFormOptions } from "@/server/referrals/queries";
import { LeadForm } from "./lead-form";

export default async function NewReferralPage() {
  const user = await requireUser();
  const options = await getLeadFormOptions(withUser, user.id);

  return (
    <section className="mx-auto w-full max-w-md">
      <Link href="/referral" className="text-sm text-neutral-600 underline">
        ← Referral saya
      </Link>
      <h1 className="mt-2 text-xl font-semibold">Catat lead</h1>
      <div className="mt-4">
        <LeadForm options={options} currentUserId={user.id} />
      </div>
    </section>
  );
}
