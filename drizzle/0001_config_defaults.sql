-- Default configuration from docs/TECH_SPEC.md ("Keputusan default",
-- "Penentuan verifikator", "Matriks hak akses"). Stored as data so BBC can
-- change it without a redeploy. Products, reward rules and users are seed data (T05).

INSERT INTO "positions" ("code", "name") VALUES
  ('BM', 'Branch Manager'),
  ('BOS', 'Branch Operation Supervisor'),
  ('BBC', 'Branch Business Control'),
  ('BFTM', 'BFTM'),
  ('BFTS', 'BFTS'),
  ('PLA1', 'PLA 1'),
  ('CSR', 'CSR'),
  ('CSA', 'CSA'),
  ('TELLER', 'Teller'),
  ('SECURITY', 'Security'),
  ('OB', 'OB'),
  ('DRIVER', 'Driver');
--> statement-breakpoint
INSERT INTO "position_roles" ("position_code", "role") VALUES
  ('BM', 'perujuk'), ('BM', 'branch_manager'),
  ('BOS', 'perujuk'), ('BOS', 'verifikator'),
  ('BFTM', 'perujuk'), ('BFTM', 'pemroses'), ('BFTM', 'verifikator'),
  ('BFTS', 'perujuk'), ('BFTS', 'pemroses'),
  ('PLA1', 'perujuk'), ('PLA1', 'pemroses'),
  ('CSR', 'perujuk'), ('CSR', 'pemroses'),
  ('CSA', 'perujuk'), ('CSA', 'pemroses'),
  ('TELLER', 'perujuk'), ('TELLER', 'pemroses'),
  ('BBC', 'perujuk'), ('BBC', 'bbc'),
  ('SECURITY', 'perujuk'),
  ('OB', 'perujuk'),
  ('DRIVER', 'perujuk');
--> statement-breakpoint
INSERT INTO "verifier_routing" ("processor_position_code", "verifier_position_code") VALUES
  ('CSR', 'BOS'),
  ('CSA', 'BOS'),
  ('TELLER', 'BOS'),
  ('BFTS', 'BFTM'),
  ('PLA1', 'BFTM'),
  ('BFTM', 'BFTM');
--> statement-breakpoint
INSERT INTO "verifier_fallbacks" ("priority", "position_code") VALUES
  (1, 'BM'),
  (2, 'BOS'),
  (3, 'BFTM');
--> statement-breakpoint
INSERT INTO "app_config" ("key", "value", "description") VALUES
  ('verification_sla_business_days', '3', 'SLA verifikasi dalam hari kerja (Senin-Jumat)'),
  ('upload_max_bytes', '5242880', 'Ukuran maksimal lampiran bukti per file'),
  ('upload_max_files_per_referral', '3', 'Jumlah maksimal lampiran per referral'),
  ('upload_allowed_mime_types', '["image/jpeg","image/png","application/pdf"]', 'Tipe file lampiran yang diizinkan'),
  ('default_reward_points', '10', 'Poin default per referral terverifikasi untuk produk baru'),
  ('default_referrer_share', '50', 'Porsi default perujuk (%)'),
  ('default_processor_share', '50', 'Porsi default pemroses (%)'),
  ('default_retention_months', '3', 'Masa retensi default (bulan) untuk produk baru');
