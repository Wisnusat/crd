CREATE TYPE "public"."app_role" AS ENUM('perujuk', 'pemroses', 'verifikator', 'branch_manager', 'bbc');--> statement-breakpoint
CREATE TYPE "public"."claim_status" AS ENUM('DRAFT', 'DIAJUKAN', 'DISETUJUI', 'DITOLAK');--> statement-breakpoint
CREATE TYPE "public"."dispute_status" AS ENUM('TERBUKA', 'TETAP_PERUJUK_PERTAMA', 'DIPINDAH_KE_PENGAJU');--> statement-breakpoint
CREATE TYPE "public"."employment_status" AS ENUM('ORGANIK', 'NON_ORGANIK');--> statement-breakpoint
CREATE TYPE "public"."ledger_entry_type" AS ENUM('HAK', 'CLAWBACK');--> statement-breakpoint
CREATE TYPE "public"."ledger_role" AS ENUM('PERUJUK', 'PEMROSES');--> statement-breakpoint
CREATE TYPE "public"."referral_status" AS ENUM('LEAD', 'DIPROSES', 'BOOKED', 'REVISI', 'TERVERIFIKASI', 'BATAL');--> statement-breakpoint
CREATE TYPE "public"."reward_type" AS ENUM('POIN', 'FLAT', 'PERSENTASE', 'BERJENJANG');--> statement-breakpoint
CREATE TYPE "public"."verification_result" AS ENUM('DISETUJUI', 'REVISI');--> statement-breakpoint
CREATE TABLE "app_config" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"description" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text,
	"action" text NOT NULL,
	"entity" text NOT NULL,
	"entity_id" text,
	"details" jsonb,
	"ip" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "claim_items" (
	"claim_id" uuid NOT NULL,
	"referral_id" uuid NOT NULL,
	CONSTRAINT "claim_items_claim_id_referral_id_pk" PRIMARY KEY("claim_id","referral_id")
);
--> statement-breakpoint
CREATE TABLE "claims" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_by" text NOT NULL,
	"status" "claim_status" DEFAULT 'DRAFT' NOT NULL,
	"result_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "disputes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"referral_id" uuid NOT NULL,
	"claimant_id" text NOT NULL,
	"reason" text NOT NULL,
	"status" "dispute_status" DEFAULT 'TERBUKA' NOT NULL,
	"decision_note" text,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "position_roles" (
	"position_code" text NOT NULL,
	"role" "app_role" NOT NULL,
	CONSTRAINT "position_roles_position_code_role_pk" PRIMARY KEY("position_code","role")
);
--> statement-breakpoint
CREATE TABLE "positions" (
	"code" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"retention_months" integer DEFAULT 3 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "products_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "referral_attachments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"referral_id" uuid NOT NULL,
	"storage_key" text NOT NULL,
	"original_name" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"uploaded_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "referral_attachments_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "referral_attachments_size_ck" CHECK ("referral_attachments"."size_bytes" > 0 AND "referral_attachments"."size_bytes" <= 5242880)
);
--> statement-breakpoint
CREATE TABLE "referral_status_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"referral_id" uuid NOT NULL,
	"transition" text NOT NULL,
	"from_status" "referral_status",
	"to_status" "referral_status" NOT NULL,
	"changed_by" text NOT NULL,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "referrals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"referrer_id" text NOT NULL,
	"processor_id" text NOT NULL,
	"verifier_id" text,
	"created_by" text NOT NULL,
	"product_id" uuid NOT NULL,
	"customer_nickname" text,
	"customer_phone" text,
	"customer_phone_normalized" text,
	"cif" text,
	"customer_key" text NOT NULL,
	"account_number" text,
	"application_number" text,
	"nominal" numeric(14, 2),
	"notes" text,
	"lead_date" date DEFAULT (now() AT TIME ZONE 'Asia/Jakarta')::date NOT NULL,
	"status" "referral_status" DEFAULT 'LEAD' NOT NULL,
	"possible_duplicate" boolean DEFAULT false NOT NULL,
	"booked_at" timestamp with time zone,
	"verified_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"cancel_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "referrals_customer_identity_ck" CHECK ("referrals"."cif" IS NOT NULL OR "referrals"."customer_phone_normalized" IS NOT NULL),
	CONSTRAINT "referrals_cancel_reason_ck" CHECK ("referrals"."status" <> 'BATAL' OR "referrals"."cancel_reason" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "reward_ledger" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"referral_id" uuid NOT NULL,
	"rule_id" uuid NOT NULL,
	"period" date NOT NULL,
	"role" "ledger_role" NOT NULL,
	"entry_type" "ledger_entry_type" NOT NULL,
	"share_percent" numeric(5, 2) NOT NULL,
	"base_value" numeric(14, 2) NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"reverses_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reward_ledger_period_month_ck" CHECK (extract(day from "reward_ledger"."period") = 1)
);
--> statement-breakpoint
CREATE TABLE "reward_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"type" "reward_type" NOT NULL,
	"value" numeric(14, 2) NOT NULL,
	"cap" numeric(14, 2),
	"tier_threshold" integer,
	"tier_value" numeric(14, 2),
	"referrer_share" numeric(5, 2) DEFAULT '50' NOT NULL,
	"processor_share" numeric(5, 2) DEFAULT '50' NOT NULL,
	"effective_from" date NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reward_rules_share_ck" CHECK ("reward_rules"."referrer_share" >= 0 AND "reward_rules"."processor_share" >= 0 AND "reward_rules"."referrer_share" + "reward_rules"."processor_share" = 100)
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY NOT NULL,
	"staff_code" text NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"position_code" text NOT NULL,
	"employment_status" "employment_status" DEFAULT 'ORGANIK' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_staff_code_unique" UNIQUE("staff_code"),
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"referral_id" uuid NOT NULL,
	"verifier_id" text NOT NULL,
	"result" "verification_result" NOT NULL,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "verifications_revisi_reason_ck" CHECK ("verifications"."result" <> 'REVISI' OR "verifications"."reason" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "verifier_fallbacks" (
	"priority" integer PRIMARY KEY NOT NULL,
	"position_code" text NOT NULL,
	CONSTRAINT "verifier_fallbacks_position_code_unique" UNIQUE("position_code")
);
--> statement-breakpoint
CREATE TABLE "verifier_routing" (
	"processor_position_code" text PRIMARY KEY NOT NULL,
	"verifier_position_code" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "claim_items" ADD CONSTRAINT "claim_items_claim_id_claims_id_fk" FOREIGN KEY ("claim_id") REFERENCES "public"."claims"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "claim_items" ADD CONSTRAINT "claim_items_referral_id_referrals_id_fk" FOREIGN KEY ("referral_id") REFERENCES "public"."referrals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "claims" ADD CONSTRAINT "claims_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_referral_id_referrals_id_fk" FOREIGN KEY ("referral_id") REFERENCES "public"."referrals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_claimant_id_users_id_fk" FOREIGN KEY ("claimant_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "position_roles" ADD CONSTRAINT "position_roles_position_code_positions_code_fk" FOREIGN KEY ("position_code") REFERENCES "public"."positions"("code") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "referral_attachments" ADD CONSTRAINT "referral_attachments_referral_id_referrals_id_fk" FOREIGN KEY ("referral_id") REFERENCES "public"."referrals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referral_attachments" ADD CONSTRAINT "referral_attachments_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referral_status_logs" ADD CONSTRAINT "referral_status_logs_referral_id_referrals_id_fk" FOREIGN KEY ("referral_id") REFERENCES "public"."referrals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referral_status_logs" ADD CONSTRAINT "referral_status_logs_changed_by_users_id_fk" FOREIGN KEY ("changed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_referrer_id_users_id_fk" FOREIGN KEY ("referrer_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_processor_id_users_id_fk" FOREIGN KEY ("processor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_verifier_id_users_id_fk" FOREIGN KEY ("verifier_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reward_ledger" ADD CONSTRAINT "reward_ledger_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reward_ledger" ADD CONSTRAINT "reward_ledger_referral_id_referrals_id_fk" FOREIGN KEY ("referral_id") REFERENCES "public"."referrals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reward_ledger" ADD CONSTRAINT "reward_ledger_rule_id_reward_rules_id_fk" FOREIGN KEY ("rule_id") REFERENCES "public"."reward_rules"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reward_rules" ADD CONSTRAINT "reward_rules_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reward_rules" ADD CONSTRAINT "reward_rules_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_position_code_positions_code_fk" FOREIGN KEY ("position_code") REFERENCES "public"."positions"("code") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "verifications" ADD CONSTRAINT "verifications_referral_id_referrals_id_fk" FOREIGN KEY ("referral_id") REFERENCES "public"."referrals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verifications" ADD CONSTRAINT "verifications_verifier_id_users_id_fk" FOREIGN KEY ("verifier_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verifier_fallbacks" ADD CONSTRAINT "verifier_fallbacks_position_code_positions_code_fk" FOREIGN KEY ("position_code") REFERENCES "public"."positions"("code") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "verifier_routing" ADD CONSTRAINT "verifier_routing_processor_position_code_positions_code_fk" FOREIGN KEY ("processor_position_code") REFERENCES "public"."positions"("code") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "verifier_routing" ADD CONSTRAINT "verifier_routing_verifier_position_code_positions_code_fk" FOREIGN KEY ("verifier_position_code") REFERENCES "public"."positions"("code") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX "audit_logs_user_idx" ON "audit_logs" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "audit_logs_created_idx" ON "audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "disputes_status_idx" ON "disputes" USING btree ("status");--> statement-breakpoint
CREATE INDEX "referral_attachments_referral_idx" ON "referral_attachments" USING btree ("referral_id");--> statement-breakpoint
CREATE INDEX "referral_status_logs_referral_idx" ON "referral_status_logs" USING btree ("referral_id");--> statement-breakpoint
CREATE UNIQUE INDEX "referrals_active_customer_product_uq" ON "referrals" USING btree ("customer_key","product_id") WHERE "referrals"."status" <> 'BATAL';--> statement-breakpoint
CREATE INDEX "referrals_referrer_idx" ON "referrals" USING btree ("referrer_id");--> statement-breakpoint
CREATE INDEX "referrals_processor_idx" ON "referrals" USING btree ("processor_id");--> statement-breakpoint
CREATE INDEX "referrals_verifier_status_idx" ON "referrals" USING btree ("verifier_id","status");--> statement-breakpoint
CREATE INDEX "referrals_status_idx" ON "referrals" USING btree ("status");--> statement-breakpoint
CREATE INDEX "reward_ledger_user_period_idx" ON "reward_ledger" USING btree ("user_id","period");--> statement-breakpoint
CREATE INDEX "reward_ledger_referral_idx" ON "reward_ledger" USING btree ("referral_id");--> statement-breakpoint
CREATE UNIQUE INDEX "reward_rules_product_effective_uq" ON "reward_rules" USING btree ("product_id","effective_from");--> statement-breakpoint
CREATE INDEX "verifications_referral_idx" ON "verifications" USING btree ("referral_id");