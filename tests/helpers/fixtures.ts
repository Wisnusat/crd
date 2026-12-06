/**
 * Minimal dummy data for access tests, inserted as owner (bypasses RLS).
 * Phone numbers start with 0800 and account numbers with 999 (AGENTS.md).
 *
 * Referrals:
 *   R1 Security 1 -> CSR 1,     LEAD
 *   R2 Teller 1   -> Teller 1,  BOOKED, verifier BOS   (referrer = processor)
 *   R3 BOS        -> CSR 1,     BOOKED, verifier BM    (verifier rerouted)
 *   R4 Teller 2   -> BFTM,      BOOKED, verifier BM    (BFTM is processor)
 */
import type pg from "pg";

export const U = {
  bm: "u-bm",
  bos: "u-bos",
  bbc: "u-bbc",
  bftm: "u-bftm",
  csr1: "u-csr1",
  teller1: "u-teller1",
  teller2: "u-teller2",
  security1: "u-security1",
  inactive: "u-inactive",
} as const;

export const R = {
  r1: "00000000-0000-4000-8000-000000000001",
  r2: "00000000-0000-4000-8000-000000000002",
  r3: "00000000-0000-4000-8000-000000000003",
  r4: "00000000-0000-4000-8000-000000000004",
} as const;

export const PRODUCT_ID = "00000000-0000-4000-9000-000000000001";
export const RULE_ID = "00000000-0000-4000-a000-000000000001";

export async function insertFixtures(owner: pg.Pool): Promise<void> {
  await owner.query(`
    INSERT INTO users (id, staff_code, name, email, position_code, active) VALUES
      ('${U.bm}', 'S01', 'Branch Manager', 'bm@branchx.test', 'BM', true),
      ('${U.bos}', 'S02', 'BOS', 'bos@branchx.test', 'BOS', true),
      ('${U.bbc}', 'S03', 'BBC', 'bbc@branchx.test', 'BBC', true),
      ('${U.bftm}', 'S04', 'BFTM', 'bftm@branchx.test', 'BFTM', true),
      ('${U.csr1}', 'S05', 'CSR 1', 'csr1@branchx.test', 'CSR', true),
      ('${U.teller1}', 'S06', 'Teller 1', 'teller1@branchx.test', 'TELLER', true),
      ('${U.teller2}', 'S07', 'Teller 2', 'teller2@branchx.test', 'TELLER', true),
      ('${U.security1}', 'S08', 'Security 1', 'security1@branchx.test', 'SECURITY', true),
      ('${U.inactive}', 'S09', 'Inactive BM', 'old-bm@branchx.test', 'BM', false);

    INSERT INTO products (id, name, category) VALUES ('${PRODUCT_ID}', 'Tabungan', 'Dana');

    INSERT INTO reward_rules (id, product_id, type, value, effective_from)
      VALUES ('${RULE_ID}', '${PRODUCT_ID}', 'POIN', 10, '2026-01-01');

    INSERT INTO referrals (id, referrer_id, processor_id, verifier_id, created_by, product_id,
                           customer_phone, customer_phone_normalized, customer_key, account_number, status)
    VALUES
      ('${R.r1}', '${U.security1}', '${U.csr1}', NULL, '${U.csr1}', '${PRODUCT_ID}',
       '0800-1111-0001', '080011110001', '080011110001', NULL, 'LEAD'),
      ('${R.r2}', '${U.teller1}', '${U.teller1}', '${U.bos}', '${U.teller1}', '${PRODUCT_ID}',
       '0800-1111-0002', '080011110002', '080011110002', '9990000002', 'BOOKED'),
      ('${R.r3}', '${U.bos}', '${U.csr1}', '${U.bm}', '${U.bos}', '${PRODUCT_ID}',
       '0800-1111-0003', '080011110003', '080011110003', '9990000003', 'BOOKED'),
      ('${R.r4}', '${U.teller2}', '${U.bftm}', '${U.bm}', '${U.teller2}', '${PRODUCT_ID}',
       '0800-1111-0004', '080011110004', '080011110004', '9990000004', 'BOOKED');

    INSERT INTO referral_status_logs (referral_id, transition, from_status, to_status, changed_by) VALUES
      ('${R.r1}', 'T1', NULL, 'LEAD', '${U.csr1}'),
      ('${R.r2}', 'T1', NULL, 'LEAD', '${U.teller1}'),
      ('${R.r3}', 'T1', NULL, 'LEAD', '${U.bos}'),
      ('${R.r4}', 'T1', NULL, 'LEAD', '${U.teller2}');

    INSERT INTO reward_ledger (user_id, referral_id, rule_id, period, role, entry_type, share_percent, base_value, amount)
    VALUES
      ('${U.teller1}', '${R.r2}', '${RULE_ID}', '2026-12-01', 'PERUJUK', 'HAK', 100, 10, 10),
      ('${U.bos}', '${R.r3}', '${RULE_ID}', '2026-12-01', 'PERUJUK', 'HAK', 50, 10, 5),
      ('${U.csr1}', '${R.r3}', '${RULE_ID}', '2026-12-01', 'PEMROSES', 'HAK', 50, 10, 5);

    INSERT INTO audit_logs (user_id, action, entity, entity_id)
      VALUES ('${U.csr1}', 'referral.create', 'referral', '${R.r1}');

    INSERT INTO disputes (referral_id, claimant_id, reason)
      VALUES ('${R.r1}', '${U.teller2}', 'Nasabah pertama kali datang lewat saya');
  `);
}
