/**
 * T09: evidence attachments against a real Postgres database as the app role
 * with RLS, and a real storage folder. Calls go straight to the service with
 * a session user id ("direct request"), no UI involved.
 */
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "../helpers/test-db";
import { insertFixtures, PRODUCT_ID, R, U } from "../helpers/fixtures";
import {
  deleteAttachment,
  getAttachmentDownload,
  getAttachmentPanel,
  uploadAttachment,
  type AttachmentDeps,
} from "@/server/attachments/service";
import { createFileStorage, isStorageKey } from "@/server/attachments/storage";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const PDF = new TextEncoder().encode("%PDF-1.7\n%dummy\n");
const HTML = new TextEncoder().encode("<script>alert(1)</script>");

// R5: Security 1 -> CSR 1, DIPROSES. R6: Teller 2 -> CSR 1, REVISI, verifier BOS.
const R5 = "00000000-0000-4000-8000-000000000005";
const R6 = "00000000-0000-4000-8000-000000000006";
// R7: Teller 1 -> CSR 1, LEAD, recorded by Teller 1.
const R7 = "00000000-0000-4000-8000-000000000007";

let t: TestDb;
let dir: string;
let deps: AttachmentDeps;

beforeAll(async () => {
  t = await createTestDb();
  await insertFixtures(t.owner);
  await t.owner.query(`
    INSERT INTO referrals (id, referrer_id, processor_id, verifier_id, created_by, product_id,
                           customer_phone, customer_phone_normalized, customer_key, status)
    VALUES
      ('${R5}', '${U.security1}', '${U.csr1}', NULL, '${U.csr1}', '${PRODUCT_ID}',
       '0800-1111-0005', '080011110005', '080011110005', 'DIPROSES'),
      ('${R6}', '${U.teller2}', '${U.csr1}', '${U.bos}', '${U.teller2}', '${PRODUCT_ID}',
       '0800-1111-0006', '080011110006', '080011110006', 'REVISI'),
      ('${R7}', '${U.teller1}', '${U.csr1}', NULL, '${U.teller1}', '${PRODUCT_ID}',
       '0800-1111-0007', '080011110007', '080011110007', 'LEAD');
  `);
  dir = await mkdtemp(path.join(tmpdir(), "branchx-storage-"));
  deps = { withUser: t.withUser, storage: createFileStorage(dir) };
}, 60_000);

afterAll(async () => {
  await t?.drop();
  if (dir) await rm(dir, { recursive: true, force: true });
});

async function upload(actor: string, referralId: string, bytes: Uint8Array, fileName = "bukti.png") {
  return uploadAttachment(deps, actor, { referralId, fileName, bytes });
}

async function rowsOf(referralId: string) {
  const { rows } = await t.owner.query(
    `select id, storage_key, original_name, mime_type, size_bytes, uploaded_by from referral_attachments where referral_id = $1`,
    [referralId],
  );
  return rows as { id: string; storage_key: string; original_name: string; mime_type: string; uploaded_by: string }[];
}

describe("T09 upload", () => {
  it("processor uploads in DIPROSES: random file name in storage, row and audit log written", async () => {
    const res = await upload(U.csr1, R5, PNG, "../../foto ktp.png");
    expect(res).toMatchObject({ ok: true, data: { mimeType: "image/png", originalName: "foto ktp.png" } });
    const [row] = await rowsOf(R5);
    expect(isStorageKey(row.storage_key)).toBe(true);
    expect(row.storage_key).not.toContain("ktp");
    expect(await readdir(dir)).toContain(row.storage_key);
    const audit = await t.owner.query(
      `select user_id, details from audit_logs where action = 'attachment.upload' and entity_id = $1`,
      [R5],
    );
    expect(audit.rows).toHaveLength(1);
    expect(audit.rows[0].user_id).toBe(U.csr1);
  });

  it("type comes from magic bytes: HTML named .png is rejected, PDF named .png is stored as PDF", async () => {
    expect(await upload(U.csr1, R5, HTML, "x.png")).toMatchObject({ ok: false, status: 400, code: "FILE_TYPE" });
    const res = await upload(U.csr1, R5, PDF, "scan.png");
    expect(res).toMatchObject({ ok: true, data: { mimeType: "application/pdf", originalName: "scan.pdf" } });
  });

  it("rejects files over 5 MB", async () => {
    const big = new Uint8Array(5 * 1024 * 1024 + 1);
    big.set(PNG);
    expect(await upload(U.csr1, R6, big)).toMatchObject({ ok: false, status: 400, code: "FILE_TOO_LARGE" });
  });

  it("allows at most 3 files per referral, and leaves no orphan file", async () => {
    expect((await upload(U.csr1, R5, PNG)).ok).toBe(true); // 3rd
    const before = (await readdir(dir)).length;
    expect(await upload(U.csr1, R5, PNG)).toMatchObject({ ok: false, status: 409, code: "TOO_MANY_FILES" });
    expect(await rowsOf(R5)).toHaveLength(3);
    expect((await readdir(dir)).length).toBe(before);
  });

  it("processor may upload while REVISI", async () => {
    expect((await upload(U.csr1, R6, PNG)).ok).toBe(true);
  });

  it("only the processor uploads: referrer and verifier get 403", async () => {
    expect(await upload(U.security1, R5, PNG)).toMatchObject({ ok: false, status: 403 });
    expect(await upload(U.bos, R6, PNG)).toMatchObject({ ok: false, status: 403 });
    expect(await upload(U.bm, R6, PNG)).toMatchObject({ ok: false, status: 403 });
  });

  it("a user who cannot see the referral gets 404", async () => {
    expect(await upload(U.teller1, R5, PNG)).toMatchObject({ ok: false, status: 404 });
    expect(await upload(U.inactive, R5, PNG)).toMatchObject({ ok: false, status: 403 });
  });

  it("no upload in BOOKED (409)", async () => {
    expect(await upload(U.teller1, R.r2, PNG)).toMatchObject({ ok: false, status: 409 });
  });

  it("the lead's recorder may upload and delete evidence while LEAD", async () => {
    // r1: recorded by CSR 1 on behalf of Security 1, status LEAD.
    const res = await upload(U.csr1, R.r1, PNG);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect((await deleteAttachment(deps, U.csr1, res.data.attachmentId)).ok).toBe(true);
  });

  it("in LEAD, others than the recorder cannot upload", async () => {
    // r1 referrer (not the recorder) is refused.
    expect(await upload(U.security1, R.r1, PNG)).toMatchObject({ ok: false, status: 403 });
    // R7: Teller 1 recorded own lead for CSR 1; the processor waits until DIPROSES.
    expect((await upload(U.teller1, R7, PNG)).ok).toBe(true);
    expect(await upload(U.csr1, R7, PNG)).toMatchObject({ ok: false, status: 409 });
  });

  it("RLS blocks a direct insert by a LEAD party who did not record the lead", async () => {
    const err = await t
      .withUser(U.csr1, (tx) =>
        tx.execute(
          sql`insert into referral_attachments (referral_id, storage_key, original_name, mime_type, size_bytes, uploaded_by)
              values (${R7}, 'y', 'y', 'image/png', 1, ${U.security1})`,
        ),
      )
      .then(
        () => "",
        (e: { cause?: { message?: string } }) => e.cause?.message ?? "",
      );
    expect(err).toMatch(/row-level security/);
  });

  it("RLS blocks a direct insert by a non-processor", async () => {
    const err = await t
      .withUser(U.bos, (tx) =>
        tx.execute(
          sql`insert into referral_attachments (referral_id, storage_key, original_name, mime_type, size_bytes, uploaded_by)
              values (${R6}, 'x', 'x', 'image/png', 1, ${U.bos})`,
        ),
      )
      .then(
        () => "",
        (e: { cause?: { message?: string } }) => e.cause?.message ?? "",
      );
    expect(err).toMatch(/row-level security/);
  });
});

describe("T09 download", () => {
  it("parties, branch manager and BBC can download", async () => {
    const [att] = await rowsOf(R6);
    for (const who of [U.csr1, U.teller2, U.bos, U.bm, U.bbc]) {
      const file = await getAttachmentDownload(deps, who, att.id);
      expect(file?.bytes.equals(Buffer.from(PNG))).toBe(true);
      expect(file?.mimeType).toBe("image/png");
    }
  });

  it("unauthorized download is rejected: unrelated staff get null (404)", async () => {
    const [att] = await rowsOf(R6);
    expect(await getAttachmentDownload(deps, U.teller1, att.id)).toBeNull();
    expect(await getAttachmentDownload(deps, U.security1, att.id)).toBeNull();
    expect(await getAttachmentDownload(deps, U.inactive, att.id)).toBeNull();
  });

  it("unknown and malformed ids give null", async () => {
    expect(await getAttachmentDownload(deps, U.bm, "00000000-0000-4000-8000-0000000000ff")).toBeNull();
    expect(await getAttachmentDownload(deps, U.bm, "../../.env")).toBeNull();
  });

  it("each download writes an audit log", async () => {
    const { rows } = await t.owner.query(`select count(*)::int as n from audit_logs where action = 'attachment.download'`);
    expect(rows[0].n).toBeGreaterThanOrEqual(5);
  });

  it("panel lists files for viewers and hides them from others", async () => {
    const panel = await getAttachmentPanel(t.withUser, U.csr1, R5);
    expect(panel?.items).toHaveLength(3);
    expect(panel?.canEdit).toBe(true);
    expect((await getAttachmentPanel(t.withUser, U.security1, R5))?.canEdit).toBe(false);
    expect(await getAttachmentPanel(t.withUser, U.teller1, R5)).toBeNull();
  });
});

describe("T09 delete", () => {
  it("non-processor cannot delete (403); unrelated user gets 404", async () => {
    const [att] = await rowsOf(R6);
    expect(await deleteAttachment(deps, U.bos, att.id)).toMatchObject({ ok: false, status: 403 });
    expect(await deleteAttachment(deps, U.teller1, att.id)).toMatchObject({ ok: false, status: 404 });
  });

  it("processor deletes: row and file gone, audit written", async () => {
    const [att] = await rowsOf(R6);
    expect(await deleteAttachment(deps, U.csr1, att.id)).toMatchObject({ ok: true });
    expect(await rowsOf(R6)).toHaveLength(0);
    expect(await readdir(dir)).not.toContain(att.storage_key);
    const { rows } = await t.owner.query(`select count(*)::int as n from audit_logs where action = 'attachment.delete' and entity_id = $1`, [R6]);
    expect(rows[0].n).toBe(1);
  });

  it("no delete after Booked (409)", async () => {
    await t.owner.query(`update referrals set status = 'BOOKED', verifier_id = '${U.bos}' where id = $1`, [R5]);
    const [att] = await rowsOf(R5);
    expect(await deleteAttachment(deps, U.csr1, att.id)).toMatchObject({ ok: false, status: 409 });
  });
});

describe("T09 storage", () => {
  it("refuses keys that are not random names", async () => {
    const s = createFileStorage(dir);
    await expect(s.read("../.env")).rejects.toThrow();
    await expect(s.write("evil.html", PNG)).rejects.toThrow();
  });

  it("refuses a storage folder inside public/", () => {
    expect(() => createFileStorage("public/uploads")).toThrow();
  });
});
