import Link from "next/link";
import { notFound } from "next/navigation";
import { withUser } from "@/db/client";
import { requireUser } from "@/lib/auth/session";
import { getNextVerificationQueue, getReferralDetail, listProcessors } from "@/server/referrals/queries";
import { StatusBadge } from "@/components/referral/status-badge";
import { STATUS_LABEL } from "@/components/referral/status";
import { formatDate, formatDateTime } from "@/components/referral/format";
import { getAttachmentPanel } from "@/server/attachments/service";
import { ReferralActions } from "./referral-actions";
import { Attachments } from "./attachments";
import { ReassignVerifier } from "./reassign-verifier";
import { listVerifierCandidates } from "@/server/referrals/dashboard";

function formatSize(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-neutral-500">{label}</dt>
      <dd className="break-words">{value || "—"}</dd>
    </div>
  );
}

export default async function ReferralDetailPage({ params, searchParams }: PageProps<"/referral/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const sp = await searchParams;
  const uploadFailed = sp.lampiran === "gagal";
  const autoOpenBook = sp.aksi === "booked";
  const from = sp.from === "verifikasi" ? "verifikasi" : sp.from === "dashboard" ? "dashboard" : "referral";
  // Hidden by RLS and missing look the same: never reveal that a referral exists.
  const r = await getReferralDetail(withUser, user.id, id);
  if (!r) notFound();
  const processors = r.actions.includes("T3") ? await listProcessors(withUser, user.id) : [];
  const panel = await getAttachmentPanel(withUser, user.id, r.id);
  // Empty unless the viewer is a Branch Manager and the referral is BOOKED.
  const verifierCandidates = r.status === "BOOKED" ? await listVerifierCandidates(withUser, user.id, r.id) : [];
  const canVerifyNow = r.actions.includes("T6") || r.actions.includes("T7");
  const nextQueue = canVerifyNow ? await getNextVerificationQueue(withUser, user.id, r.id) : { nextId: null, remaining: 0 };

  const backLink =
    from === "verifikasi"
      ? { href: "/verifikasi", label: "← Antrean verifikasi" }
      : from === "dashboard"
        ? { href: "/dashboard", label: "← Dashboard cabang" }
        : { href: "/referral", label: "← Referral saya" };

  return (
    <section className="mx-auto w-full max-w-2xl">
      <Link href={backLink.href} className="text-sm text-neutral-600 underline">
        {backLink.label}
      </Link>
      <div className="mt-2 flex items-start justify-between gap-2">
        <h1 className="min-w-0 text-xl font-semibold">
          {r.productName}
          {r.customerNickname ? ` · ${r.customerNickname}` : ""}
        </h1>
        <StatusBadge status={r.status} />
      </div>

      {r.possibleDuplicate && (
        <p className="mt-3 rounded-md bg-amber-50 p-3 text-sm text-amber-900">
          Kemungkinan duplikat: CIF cocok dengan referral lain.
        </p>
      )}
      {r.status === "BATAL" && r.cancelReason && (
        <p className="mt-3 rounded-md bg-neutral-100 p-3 text-sm">Alasan batal: {r.cancelReason}</p>
      )}

      <dl className="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
        <Field label="Tanggal lead" value={formatDate(r.leadDate)} />
        <Field label="Produk" value={r.productName} />
        <Field label="No. HP nasabah" value={r.customerPhone} />
        <Field label="CIF" value={r.cif} />
        <Field label="No. rekening" value={r.accountNumber} />
        <Field label="No. aplikasi" value={r.applicationNumber} />
        <Field label="Perujuk" value={r.referrer.name} />
        <Field label="Pemroses" value={r.processor.name} />
        <Field label="Verifikator" value={r.verifier?.name} />
        <Field label="Dicatat oleh" value={r.createdByName} />
        <div className="sm:col-span-2">
          <Field label="Catatan" value={r.notes} />
        </div>
      </dl>

      <ReferralActions
        referralId={r.id}
        actions={r.actions}
        processors={processors}
        currentProcessorId={r.processor.id}
        knownCif={r.cif}
        knownAccountNumber={r.accountNumber}
        knownApplicationNumber={r.applicationNumber}
        autoOpenBook={autoOpenBook}
        nextQueueId={nextQueue.nextId}
        remainingQueue={nextQueue.remaining}
      />
      {verifierCandidates.length > 0 && <ReassignVerifier referralId={r.id} candidates={verifierCandidates} />}

      <h2 className="mt-8 font-semibold">Riwayat status</h2>
      <ol className="mt-2 space-y-3 border-l border-neutral-200 pl-4 text-sm">
        {r.timeline.map((log) => (
          <li key={log.id}>
            <p className="font-medium">
              {log.fromStatus ? `${STATUS_LABEL[log.fromStatus]} → ` : ""}
              {STATUS_LABEL[log.toStatus]}
            </p>
            <p className="text-xs text-neutral-500">
              {log.changedByName} · {formatDateTime(log.createdAt)}
            </p>
            {log.reason && <p className="mt-0.5 text-neutral-700">Alasan: {log.reason}</p>}
          </li>
        ))}
      </ol>

      {r.verifications.length > 0 && (
        <>
          <h2 className="mt-8 font-semibold">Verifikasi</h2>
          <ul className="mt-2 space-y-2 text-sm">
            {r.verifications.map((v) => (
              <li key={v.id}>
                <span className="font-medium">{v.result === "DISETUJUI" ? "Disetujui" : "Diminta revisi"}</span> oleh{" "}
                {v.verifierName} · {formatDateTime(v.createdAt)}
                {v.reason && <p className="text-neutral-700">Alasan: {v.reason}</p>}
              </li>
            ))}
          </ul>
        </>
      )}

      <h2 className="mt-8 font-semibold">Bukti</h2>
      {uploadFailed && (
        <p role="alert" className="mt-2 text-sm text-amber-700">
          Lead tersimpan, tetapi sebagian lampiran gagal diunggah. Unggah ulang di bawah.
        </p>
      )}
      {panel && (
        <Attachments
          referralId={r.id}
          canEdit={panel.canEdit}
          maxFiles={panel.limits.maxFiles}
          maxMb={Math.floor(panel.limits.maxBytes / (1024 * 1024))}
          items={panel.items.map((a) => ({
            id: a.id,
            originalName: a.originalName,
            mimeType: a.mimeType,
            sizeLabel: formatSize(a.sizeBytes),
            meta: `${a.uploadedByName} · ${formatDateTime(a.createdAt)}`,
          }))}
        />
      )}
    </section>
  );
}
