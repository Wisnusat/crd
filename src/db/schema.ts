/**
 * BranchX database schema (T02).
 *
 * Tables follow docs/PRD.md "Model data" and docs/TECH_SPEC.md.
 * DB names are snake_case; TS names camelCase.
 * Row Level Security, the app role, and withUser() are added in T03.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------

export const referralStatus = pgEnum("referral_status", [
  "LEAD",
  "DIPROSES",
  "BOOKED",
  "REVISI",
  "TERVERIFIKASI",
  "BATAL",
]);

export const appRole = pgEnum("app_role", [
  "perujuk",
  "pemroses",
  "verifikator",
  "branch_manager",
  "bbc",
]);

export const employmentStatus = pgEnum("employment_status", [
  "ORGANIK",
  "NON_ORGANIK",
]);

export const rewardType = pgEnum("reward_type", [
  "POIN",
  "FLAT",
  "PERSENTASE",
  "BERJENJANG",
]);

export const verificationResult = pgEnum("verification_result", [
  "DISETUJUI",
  "REVISI",
]);

export const disputeStatus = pgEnum("dispute_status", [
  "TERBUKA",
  "TETAP_PERUJUK_PERTAMA",
  "DIPINDAH_KE_PENGAJU",
]);

export const claimStatus = pgEnum("claim_status", [
  "DRAFT",
  "DIAJUKAN",
  "DISETUJUI",
  "DITOLAK",
]);

export const ledgerRole = pgEnum("ledger_role", ["PERUJUK", "PEMROSES"]);

export const ledgerEntryType = pgEnum("ledger_entry_type", ["HAK", "CLAWBACK"]);

const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

// ---------------------------------------------------------------------------
// Configuration tables (editable by BBC, never hard-coded)
// ---------------------------------------------------------------------------

/** Job titles (jabatan) in the branch, e.g. CSR, TELLER, BM. */
export const positions = pgTable("positions", {
  code: text("code").primaryKey(),
  name: text("name").notNull(),
  createdAt: createdAt(),
});

/** Position -> app role mapping. A position can grant several roles. */
export const positionRoles = pgTable(
  "position_roles",
  {
    positionCode: text("position_code")
      .notNull()
      .references(() => positions.code, { onUpdate: "cascade" }),
    role: appRole("role").notNull(),
  },
  (t) => [primaryKey({ columns: [t.positionCode, t.role] })],
);

/** Processor position -> default verifier position (e.g. CSR -> BOS). */
export const verifierRouting = pgTable("verifier_routing", {
  processorPositionCode: text("processor_position_code")
    .primaryKey()
    .references(() => positions.code, { onUpdate: "cascade" }),
  verifierPositionCode: text("verifier_position_code")
    .notNull()
    .references(() => positions.code, { onUpdate: "cascade" }),
});

/**
 * Fallback order when the default verifier is the referrer or processor
 * (TECH_SPEC: Branch Manager, BOS, BFTM). Lower priority is tried first.
 */
export const verifierFallbacks = pgTable("verifier_fallbacks", {
  priority: integer("priority").primaryKey(),
  positionCode: text("position_code")
    .notNull()
    .unique()
    .references(() => positions.code, { onUpdate: "cascade" }),
});

/** Key/value app settings: SLA days, upload limits, etc. */
export const appConfig = pgTable("app_config", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  description: text("description"),
  updatedAt: updatedAt(),
});

// ---------------------------------------------------------------------------
// Core tables
// ---------------------------------------------------------------------------

/**
 * Branch staff. id is text so Better Auth (T04) can use this table as its
 * user model. App roles are derived from position via position_roles.
 */
export const users = pgTable("users", {
  id: text("id").primaryKey(),
  staffCode: text("staff_code").notNull().unique(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  positionCode: text("position_code")
    .notNull()
    .references(() => positions.code, { onUpdate: "cascade" }),
  employmentStatus: employmentStatus("employment_status")
    .notNull()
    .default("ORGANIK"),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const products = pgTable("products", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().unique(),
  category: text("category").notNull(),
  retentionMonths: integer("retention_months").notNull().default(3),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const referrals = pgTable(
  "referrals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    referrerId: text("referrer_id")
      .notNull()
      .references(() => users.id),
    processorId: text("processor_id")
      .notNull()
      .references(() => users.id),
    verifierId: text("verifier_id").references(() => users.id),
    /** Who typed the lead (differs from referrer when a processor records on behalf). */
    createdBy: text("created_by")
      .notNull()
      .references(() => users.id),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id),
    customerNickname: text("customer_nickname"),
    customerPhone: text("customer_phone"),
    customerPhoneNormalized: text("customer_phone_normalized"),
    cif: text("cif"),
    /** Dedupe key fixed at T1: CIF if given, else normalized phone. */
    customerKey: text("customer_key").notNull(),
    accountNumber: text("account_number"),
    applicationNumber: text("application_number"),
    nominal: numeric("nominal", { precision: 14, scale: 2 }),
    notes: text("notes"),
    leadDate: date("lead_date").notNull().default(sql`(now() AT TIME ZONE 'Asia/Jakarta')::date`),
    status: referralStatus("status").notNull().default("LEAD"),
    possibleDuplicate: boolean("possible_duplicate").notNull().default(false),
    bookedAt: timestamp("booked_at", { withTimezone: true }),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelReason: text("cancel_reason"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // One active referral per customer + product (anything except BATAL).
    uniqueIndex("referrals_active_customer_product_uq")
      .on(t.customerKey, t.productId)
      .where(sql`${t.status} <> 'BATAL'`),
    index("referrals_referrer_idx").on(t.referrerId),
    index("referrals_processor_idx").on(t.processorId),
    index("referrals_verifier_status_idx").on(t.verifierId, t.status),
    index("referrals_status_idx").on(t.status),
    check(
      "referrals_customer_identity_ck",
      sql`${t.cif} IS NOT NULL OR ${t.customerPhoneNormalized} IS NOT NULL`,
    ),
    check(
      "referrals_cancel_reason_ck",
      sql`${t.status} <> 'BATAL' OR ${t.cancelReason} IS NOT NULL`,
    ),
  ],
);

/** Evidence files (max 3 per referral, enforced in T09). Stored in storage/. */
export const referralAttachments = pgTable(
  "referral_attachments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    referralId: uuid("referral_id")
      .notNull()
      .references(() => referrals.id),
    storageKey: text("storage_key").notNull().unique(),
    originalName: text("original_name").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    uploadedBy: text("uploaded_by")
      .notNull()
      .references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    index("referral_attachments_referral_idx").on(t.referralId),
    check("referral_attachments_size_ck", sql`${t.sizeBytes} > 0 AND ${t.sizeBytes} <= 5242880`),
  ],
);

export const referralStatusLogs = pgTable(
  "referral_status_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    referralId: uuid("referral_id")
      .notNull()
      .references(() => referrals.id),
    /** T1..T9 from the state machine table. */
    transition: text("transition").notNull(),
    fromStatus: referralStatus("from_status"),
    toStatus: referralStatus("to_status").notNull(),
    changedBy: text("changed_by")
      .notNull()
      .references(() => users.id),
    reason: text("reason"),
    createdAt: createdAt(),
  },
  (t) => [index("referral_status_logs_referral_idx").on(t.referralId)],
);

export const verifications = pgTable(
  "verifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    referralId: uuid("referral_id")
      .notNull()
      .references(() => referrals.id),
    verifierId: text("verifier_id")
      .notNull()
      .references(() => users.id),
    result: verificationResult("result").notNull(),
    reason: text("reason"),
    createdAt: createdAt(),
  },
  (t) => [
    index("verifications_referral_idx").on(t.referralId),
    check(
      "verifications_revisi_reason_ck",
      sql`${t.result} <> 'REVISI' OR ${t.reason} IS NOT NULL`,
    ),
  ],
);

export const disputes = pgTable(
  "disputes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** The existing (first) referral being contested. */
    referralId: uuid("referral_id")
      .notNull()
      .references(() => referrals.id),
    claimantId: text("claimant_id")
      .notNull()
      .references(() => users.id),
    reason: text("reason").notNull(),
    status: disputeStatus("status").notNull().default("TERBUKA"),
    decisionNote: text("decision_note"),
    decidedBy: text("decided_by").references(() => users.id),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("disputes_status_idx").on(t.status)],
);

export const claims = pgTable("claims", {
  id: uuid("id").primaryKey().defaultRandom(),
  createdBy: text("created_by")
    .notNull()
    .references(() => users.id),
  status: claimStatus("status").notNull().default("DRAFT"),
  resultNote: text("result_note"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Referrals included in a claim package (PRD: "daftar referral_id"). */
export const claimItems = pgTable(
  "claim_items",
  {
    claimId: uuid("claim_id")
      .notNull()
      .references(() => claims.id),
    referralId: uuid("referral_id")
      .notNull()
      .references(() => referrals.id),
  },
  (t) => [primaryKey({ columns: [t.claimId, t.referralId] })],
);

export const rewardRules = pgTable(
  "reward_rules",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id),
    type: rewardType("type").notNull(),
    /** Points, flat Rp, percent, or normal tier value depending on type. */
    value: numeric("value", { precision: 14, scale: 2 }).notNull(),
    cap: numeric("cap", { precision: 14, scale: 2 }),
    tierThreshold: integer("tier_threshold"),
    tierValue: numeric("tier_value", { precision: 14, scale: 2 }),
    referrerShare: numeric("referrer_share", { precision: 5, scale: 2 }).notNull().default("50"),
    processorShare: numeric("processor_share", { precision: 5, scale: 2 }).notNull().default("50"),
    effectiveFrom: date("effective_from").notNull(),
    createdBy: text("created_by").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("reward_rules_product_effective_uq").on(t.productId, t.effectiveFrom),
    check(
      "reward_rules_share_ck",
      sql`${t.referrerShare} >= 0 AND ${t.processorShare} >= 0 AND ${t.referrerShare} + ${t.processorShare} = 100`,
    ),
  ],
);

/** Insert-only (enforced by grants/RLS in T03). Corrections are new rows. */
export const rewardLedger = pgTable(
  "reward_ledger",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    referralId: uuid("referral_id")
      .notNull()
      .references(() => referrals.id),
    ruleId: uuid("rule_id")
      .notNull()
      .references(() => rewardRules.id),
    /** First day of the Asia/Jakarta calendar month. */
    period: date("period").notNull(),
    role: ledgerRole("role").notNull(),
    entryType: ledgerEntryType("entry_type").notNull(),
    /** Share percent applied (100 when referrer = processor). */
    sharePercent: numeric("share_percent", { precision: 5, scale: 2 }).notNull(),
    /** Snapshot of the rule value used, so rule edits never change history. */
    baseValue: numeric("base_value", { precision: 14, scale: 2 }).notNull(),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    reversesId: uuid("reverses_id"),
    createdAt: createdAt(),
  },
  (t) => [
    index("reward_ledger_user_period_idx").on(t.userId, t.period),
    index("reward_ledger_referral_idx").on(t.referralId),
    check(
      "reward_ledger_period_month_ck",
      sql`extract(day from ${t.period}) = 1`,
    ),
  ],
);

/** Insert-only (enforced by grants/RLS in T03). */
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").references(() => users.id),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    details: jsonb("details"),
    ip: text("ip"),
    createdAt: createdAt(),
  },
  (t) => [
    index("audit_logs_user_idx").on(t.userId),
    index("audit_logs_created_idx").on(t.createdAt),
  ],
);

// ---------------------------------------------------------------------------
// Better Auth tables (T04). Accessed only by the branchx_auth role.
// Column set follows Better Auth's core schema for session/account/verification.
// ---------------------------------------------------------------------------

export const authSessions = pgTable(
  "auth_sessions",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("auth_sessions_user_idx").on(t.userId)],
);

export const authAccounts = pgTable(
  "auth_accounts",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    /** Password hash (Better Auth scrypt). Never exposed to the app role. */
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("auth_accounts_user_idx").on(t.userId)],
);

export const authVerifications = pgTable("auth_verifications", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});
