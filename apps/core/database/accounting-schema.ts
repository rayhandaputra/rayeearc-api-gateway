import { sql } from "drizzle-orm";
import {
    type AnyPgColumn,
    bigint,
    boolean,
    char,
    date,
    index,
    integer,
    jsonb,
    pgTable,
    text,
    timestamp,
    uniqueIndex,
    varchar,
} from "drizzle-orm/pg-core";

export type AccountType = "ASSET" | "LIABILITY" | "EQUITY" | "INCOME" | "EXPENSE";

export type OwnerScope = "HUSBAND" | "WIFE" | "SHARED";

export type JournalReferenceType =
    | "AUTO_SALARY"
    | "MANUAL_EXPENSE"
    | "MANUAL_INCOME"
    | "SAVINGS_TRANSFER"
    | "INTERNAL_ALLOWANCE"
    | "BILL_PAYMENT"
    | "SAVINGS_LOAN"
    | "DEBT_INSTALLMENT"
    | "CC_ROLLOVER"
    | "CC_EXPENSE"
    | "CC_PAYMENT"
    | "OPENING_BALANCE"
    | "REVERSAL";

export interface SalaryScheduleEntry {
    effective_from: string; // YYYY-MM
    amount: number;
}

export interface InstallmentPlanEntry {
    loan_journal_id: string;
    title: string;
    kind?: "INTERNAL_DEBT" | "EXTERNAL_INSTALLMENT";
    total: number;
    tenor: number;
    per_month: number;
    due_day?: number;
    coa_id?: string | null;
    holder_user_id?: string | null;
    executor_user_id?: string | null;
    is_hidden?: boolean;
    principal_per_month?: number;
    interest_per_month?: number;
    schedule: string[]; // YYYY-MM[]
    paid_periods?: string[]; // YYYY-MM[]
    wallet_coa_id?: string;
}

export interface ScheduledBillEntry {
    id: string;
    title: string;
    amount: number;
    original_amount?: number;
    paid_amount?: number;
    coa_id: string;
    holder_user_id?: string | null;
    executor_user_id?: string | null;
    due_date: string; // YYYY-MM-DD
    period_key: string; // YYYY-MM
    bill_type?: "REGULAR" | "ARREARS";
    is_recurring?: boolean;
    is_hidden?: boolean;
    note?: string | null;
}

export const users = pgTable(
    "users",
    {
        id: varchar("id", { length: 26 }).primaryKey(),
        email: varchar("email", { length: 255 }).notNull().unique(),
        passwordHash: text("password_hash").notNull(),
        name: varchar("name", { length: 120 }).notNull(),
        memberLabel: varchar("member_label", { length: 64 }).default("Member").notNull(),
        familyCode: varchar("family_code", { length: 32 }).notNull(),
        isFamilyAdmin: boolean("is_family_admin").default(false).notNull(),
        includeFamily: boolean("include_family").default(false).notNull(),
        tvPin: varchar("tv_pin", { length: 16 }),
        googleEmail: varchar("google_email", { length: 255 }),
        isActive: boolean("is_active").default(true).notNull(),
        createdOn: timestamp("created_on", { withTimezone: true }).defaultNow().notNull(),
        modifiedOn: timestamp("modified_on", { withTimezone: true }).defaultNow().notNull(),
    },
    (t) => [index("idx_users_family_code").on(t.familyCode, t.isActive)],
);

export interface AccountingGroupMeta {
    payday?: number;
    auto_post?: boolean;
    schedules?: SalaryScheduleEntry[];
    is_default_wallet?: boolean;
    installments?: InstallmentPlanEntry[];
    is_hot_money?: boolean;
    exclude_from_net_worth?: boolean;
    total_credit_limit?: number;
    billing_date?: number;
    due_date?: number;
    bills?: ScheduledBillEntry[];
    hidden_member_ids?: string[];
    planned_transfers?: Array<{
        id: string;
        title: string;
        source_coa_id: string;
        target_coa_id: string;
        amount: number;
        legacy_coa_id?: string;
    }>;
    [key: string]: unknown;
}

export const accountingGroups = pgTable("accounting_groups", {
    id: varchar("id", { length: 26 }).primaryKey(),
    code: varchar("code", { length: 64 }).notNull().unique(),
    name: varchar("name", { length: 255 }).notNull(),
    type: varchar("type", { length: 16 }).$type<AccountType>().notNull(),
    meta: jsonb("meta").$type<AccountingGroupMeta>().default({}).notNull(),
    createdOn: timestamp("created_on", { withTimezone: true }).defaultNow().notNull(),
    modifiedOn: timestamp("modified_on", { withTimezone: true }).defaultNow().notNull(),
});

export interface BudgetScheduleMeta {
    frequency_per_week?: number;
    days?: string[];
    per_occurrence_amount?: number;
    note?: string;
}

export const accountingCoas = pgTable(
    "accounting_coas",
    {
        id: varchar("id", { length: 26 }).primaryKey(),
        groupId: varchar("group_id", { length: 26 })
            .notNull()
            .references(() => accountingGroups.id, { onDelete: "restrict" }),
        code: varchar("code", { length: 32 }).notNull().unique(),
        name: varchar("name", { length: 255 }).notNull(),
        type: varchar("type", { length: 16 }).$type<AccountType>().notNull(),
        parentId: varchar("parent_id", { length: 26 }).references((): AnyPgColumn => accountingCoas.id, {
            onDelete: "set null",
        }),
        monthlyBudget: bigint("monthly_budget", { mode: "number" }).default(0).notNull(),
        budgetSchedule: jsonb("budget_schedule").$type<BudgetScheduleMeta | null>(),
        colorHex: varchar("color_hex", { length: 16 }).default("#6B7280").notNull(),
        sortOrder: integer("sort_order").default(0).notNull(),
        familyCode: varchar("family_code", { length: 32 }).default("FAM_RAYHAN").notNull(),
        fundHolderUserId: varchar("fund_holder_user_id", { length: 26 }).references(
            () => users.id,
            { onDelete: "set null" },
        ),
        isFamilyBudget: boolean("is_family_budget").default(false).notNull(),
        isSpendableCash: boolean("is_spendable_cash").default(true).notNull(),
        defaultWalletCoaId: varchar("default_wallet_coa_id", { length: 26 }),
        isActive: boolean("is_active").default(true).notNull(),
        createdOn: timestamp("created_on", { withTimezone: true }).defaultNow().notNull(),
        modifiedOn: timestamp("modified_on", { withTimezone: true }).defaultNow().notNull(),
    },
    (t) => [
        index("idx_accounting_coas_group").on(t.groupId, t.isActive),
        index("idx_accounting_coas_parent").on(t.parentId, t.isActive, t.sortOrder),
        index("idx_accounting_coas_holder").on(t.familyCode, t.fundHolderUserId, t.isActive),
    ],
);

export const accountingLedgerJournals = pgTable(
    "accounting_ledger_journals",
    {
        id: varchar("id", { length: 26 }).primaryKey(),
        journalDate: date("journal_date", { mode: "string" }).notNull(),
        referenceType: varchar("reference_type", { length: 32 })
            .$type<JournalReferenceType>()
            .notNull(),
        referenceId: varchar("reference_id", { length: 64 }),
        periodKey: char("period_key", { length: 7 }).notNull(),
        description: text("description").default("").notNull(),
        recordedBy: varchar("recorded_by", { length: 32 }),
        familyCode: varchar("family_code", { length: 32 }).default("FAM_RAYHAN").notNull(),
        recordedByUserId: varchar("recorded_by_user_id", { length: 26 }).references(
            () => users.id,
            { onDelete: "set null" },
        ),
        idempotencyKey: varchar("idempotency_key", { length: 64 }),
        reversedJournalId: varchar("reversed_journal_id", { length: 26 }),
        isReversed: boolean("is_reversed").default(false).notNull(),
        isPreCutoff: boolean("is_pre_cutoff").default(false).notNull(),
        createdOn: timestamp("created_on", { withTimezone: true }).defaultNow().notNull(),
    },
    (t) => [
        uniqueIndex("uq_auto_salary_period")
            .on(t.referenceType, t.periodKey)
            .where(sql`reference_type = 'AUTO_SALARY'`),
        uniqueIndex("uq_journal_idempotency")
            .on(t.idempotencyKey)
            .where(sql`idempotency_key IS NOT NULL AND is_reversed = FALSE`),
        uniqueIndex("uq_active_opening_balance")
            .on(t.referenceType)
            .where(sql`reference_type = 'OPENING_BALANCE' AND is_reversed = FALSE`),
        index("idx_accounting_journals_period").on(t.periodKey, t.journalDate),
        index("idx_accounting_journals_family_period").on(t.familyCode, t.periodKey, t.journalDate),
    ],
);

export const accountingLedgerMutations = pgTable(
    "accounting_ledger_mutations",
    {
        id: varchar("id", { length: 26 }).primaryKey(),
        journalId: varchar("journal_id", { length: 26 })
            .notNull()
            .references(() => accountingLedgerJournals.id, { onDelete: "cascade" }),
        coaId: varchar("coa_id", { length: 26 })
            .notNull()
            .references(() => accountingCoas.id, { onDelete: "restrict" }),
        debit: bigint("debit", { mode: "number" }).default(0).notNull(),
        credit: bigint("credit", { mode: "number" }).default(0).notNull(),
        note: text("note"),
        ownerScope: varchar("owner_scope", { length: 16 })
            .$type<OwnerScope>()
            .default("SHARED")
            .notNull(),
        ownerUserId: varchar("owner_user_id", { length: 26 }).references(() => users.id, {
            onDelete: "set null",
        }),
    },
    (t) => [
        index("idx_accounting_mutations_journal").on(t.journalId),
        index("idx_accounting_mutations_coa").on(t.coaId),
        index("idx_accounting_mutations_owner").on(t.ownerScope, t.ownerUserId),
    ],
);

export type DraftStatus = "DRAFT" | "SAVING" | "SAVED" | "CANCELLED";

export interface AiDraftPayload {
    draft_id: string;
    status: "DRAFT";
    kind:
        | "EXPENSE"
        | "INCOME"
        | "TRANSFER"
        | "PAY_BILL"
        | "PAY_ALLOWANCE"
        | "CREATE_ARREARS"
        | "CREATE_BILL"
        | "CREATE_INSTALLMENT"
        | "UPDATE_BILL"
        | "DELETE_BILL"
        | "CREATE_CATEGORY"
        | "UPDATE_CATEGORY"
        | "DELETE_CATEGORY"
        | "SET_BUDGET_SCHEDULE"
        | "BORROW_SAVINGS"
        | "CC_ROLLOVER"
        | "UPSERT_SALARY_SCHEDULE"
        | "CREATE_INCOME_PLAN"
        | "CONFIRM_INCOME";
    kind_label: string;
    amount: number;
    jumlah_teks: string;
    discount_amount: number;
    account_coa_id: string;
    account_name: string;
    target_coa_id: string | null;
    category_name: string;
    bill_or_installment_id: string | null;
    payment_type: "DEBT_INSTALLMENT" | "BILL_PAYMENT" | "CC_ROLLOVER" | null;
    period_key: string | null;
    planned_transfer_id: string | null;
    transaction_date: string;
    note: string | null;
    bill_title?: string | null;
    due_date?: string | null;
    gali_lobang_coa_id?: string | null;
    gali_lobang_period_key?: string | null;
    budget_schedule?: BudgetScheduleMeta | null;
    remaining_after_pay?: number | null;
    tenor?: number | null;
    principal_per_month?: number | null;
    interest_per_month?: number | null;
    due_day?: number | null;
    parent_coa_id?: string | null;
    category_type?: "EXPENSE" | "INCOME" | "ASSET" | null;
    fee_amount?: number | null;
    fee_paid_from?: "LIMIT" | "BANK" | null;
    effective_from?: string | null;
    patch_title?: string | null;
    fund_holder_user_id?: string | null;
    is_family_budget?: boolean | null;
    expires_at: string;
}

export const accountingAiDrafts = pgTable(
    "accounting_ai_drafts",
    {
        id: varchar("id", { length: 32 }).primaryKey(),
        familyCode: varchar("family_code", { length: 32 }).default("FAM_RAYHAN").notNull(),
        createdByUserId: varchar("created_by_user_id", { length: 26 }).references(() => users.id, {
            onDelete: "set null",
        }),
        status: varchar("status", { length: 16 }).$type<DraftStatus>().default("DRAFT").notNull(),
        payload: jsonb("payload").$type<AiDraftPayload>().notNull(),
        journalId: varchar("journal_id", { length: 26 }).references(
            () => accountingLedgerJournals.id,
            { onDelete: "set null" },
        ),
        expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
        consumedOn: timestamp("consumed_on", { withTimezone: true }),
        createdOn: timestamp("created_on", { withTimezone: true }).defaultNow().notNull(),
        modifiedOn: timestamp("modified_on", { withTimezone: true }).defaultNow().notNull(),
    },
    (t) => [index("idx_accounting_ai_drafts_status").on(t.status, t.expiresAt)],
);

export type TvQrStatus = "PENDING" | "APPROVED" | "CONSUMED" | "EXPIRED";

export const accountingTvQrSessions = pgTable(
    "accounting_tv_qr_sessions",
    {
        id: varchar("id", { length: 32 }).primaryKey(),
        secretHash: varchar("secret_hash", { length: 64 }).notNull(),
        status: varchar("status", { length: 16 }).$type<TvQrStatus>().default("PENDING").notNull(),
        deviceName: varchar("device_name", { length: 96 }),
        familyCode: varchar("family_code", { length: 32 }),
        approvedByUserId: varchar("approved_by_user_id", { length: 26 }).references(
            () => users.id,
            { onDelete: "set null" },
        ),
        expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
        approvedOn: timestamp("approved_on", { withTimezone: true }),
        consumedOn: timestamp("consumed_on", { withTimezone: true }),
        lastSeenOn: timestamp("last_seen_on", { withTimezone: true }),
        revokedOn: timestamp("revoked_on", { withTimezone: true }),
        createdOn: timestamp("created_on", { withTimezone: true }).defaultNow().notNull(),
    },
    (t) => [index("idx_accounting_tv_qr_status").on(t.status, t.expiresAt)],
);

export type TvEventType =
    | "DATA_UPDATED"
    | "SALARY_CONFIRMED"
    | "SWITCH_PAGE"
    | "OPEN_BUDGET_DETAIL"
    | "OPEN_BILL_SCHEDULE"
    | "SET_PRIVACY"
    | "REFRESH"
    | "SPEAK";

export const accountingTvEvents = pgTable(
    "accounting_tv_events",
    {
        id: varchar("id", { length: 32 }).primaryKey(),
        familyCode: varchar("family_code", { length: 32 }).default("FAM_RAYHAN").notNull(),
        eventType: varchar("event_type", { length: 32 }).$type<TvEventType>().notNull(),
        payload: jsonb("payload").$type<Record<string, unknown>>().default({}).notNull(),
        createdByUserId: varchar("created_by_user_id", { length: 26 }).references(() => users.id, {
            onDelete: "set null",
        }),
        expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
        createdOn: timestamp("created_on", { withTimezone: true }).defaultNow().notNull(),
    },
    (t) => [index("idx_accounting_tv_events_family_id").on(t.familyCode, t.id)],
);

export const accountingBudgetAdjustments = pgTable(
    "accounting_budget_adjustments",
    {
        id: varchar("id", { length: 32 }).primaryKey(),
        familyCode: varchar("family_code", { length: 32 }).default("FAM_RAYHAN").notNull(),
        periodKey: varchar("period_key", { length: 7 }).notNull(),
        coaId: varchar("coa_id", { length: 26 })
            .references(() => accountingCoas.id, { onDelete: "cascade" })
            .notNull(),
        deltaAmount: bigint("delta_amount", { mode: "number" }).notNull(),
        reason: text("reason").notNull(),
        sourceBillId: varchar("source_bill_id", { length: 64 }),
        journalId: varchar("journal_id", { length: 26 }).references(
            () => accountingLedgerJournals.id,
            { onDelete: "cascade" },
        ),
        createdByUserId: varchar("created_by_user_id", { length: 26 }).references(() => users.id, {
            onDelete: "set null",
        }),
        createdOn: timestamp("created_on", { withTimezone: true }).defaultNow().notNull(),
    },
    (t) => [index("idx_budget_adj_family_period").on(t.familyCode, t.periodKey, t.coaId)],
);

export const moneyFeatureNotes = pgTable(
    "money_feature_notes",
    {
        id: varchar("id", { length: 32 }).primaryKey(),
        familyCode: varchar("family_code", { length: 32 }).default("FAM_RAYHAN").notNull(),
        title: varchar("title", { length: 255 }).notNull(),
        detail: text("detail"),
        category: varchar("category", { length: 64 }).default("Keuangan").notNull(),
        isDone: boolean("is_done").default(false).notNull(),
        createdByUserId: varchar("created_by_user_id", { length: 26 }).references(() => users.id, {
            onDelete: "set null",
        }),
        createdOn: timestamp("created_on", { withTimezone: true }).defaultNow().notNull(),
        modifiedOn: timestamp("modified_on", { withTimezone: true }).defaultNow().notNull(),
    },
    (t) => [index("idx_money_feature_notes_family").on(t.familyCode, t.isDone, t.createdOn)],
);

export interface TransferBatchItem {
    coa_id: string;
    name: string;
    amount: number;
    kind: "EXPENSE" | "BILL" | "SAVINGS";
}

export const accountingTransferBatches = pgTable(
    "accounting_transfer_batches",
    {
        id: varchar("id", { length: 32 }).primaryKey(),
        familyCode: varchar("family_code", { length: 32 }).default("FAM_RAYHAN").notNull(),
        periodKey: varchar("period_key", { length: 7 }).notNull(),
        fromCoaId: varchar("from_coa_id", { length: 26 })
            .references(() => accountingCoas.id, { onDelete: "restrict" })
            .notNull(),
        toCoaId: varchar("to_coa_id", { length: 26 })
            .references(() => accountingCoas.id, { onDelete: "restrict" })
            .notNull(),
        recipientUserId: varchar("recipient_user_id", { length: 26 }).references(() => users.id, {
            onDelete: "set null",
        }),
        journalId: varchar("journal_id", { length: 26 })
            .references(() => accountingLedgerJournals.id, { onDelete: "cascade" })
            .notNull(),
        totalAmount: bigint("total_amount", { mode: "number" }).notNull(),
        itemsJson: jsonb("items_json").$type<TransferBatchItem[]>().default([]).notNull(),
        note: text("note"),
        createdByUserId: varchar("created_by_user_id", { length: 26 }).references(() => users.id, {
            onDelete: "set null",
        }),
        createdOn: timestamp("created_on", { withTimezone: true }).defaultNow().notNull(),
    },
    (t) => [index("idx_transfer_batches_family_period").on(t.familyCode, t.periodKey, t.createdOn)],
);

export type ActorClaimStatus = "DRAFT" | "NOTIFIED" | "SETTLED";

export const accountingActorClaims = pgTable(
    "accounting_actor_claims",
    {
        id: varchar("id", { length: 32 }).primaryKey(),
        familyCode: varchar("family_code", { length: 32 }).default("FAM_RAYHAN").notNull(),
        periodKey: varchar("period_key", { length: 7 }).notNull(),
        debtorUserId: varchar("debtor_user_id", { length: 26 }).references(() => users.id, {
            onDelete: "set null",
        }),
        debtorLabel: varchar("debtor_label", { length: 64 }).notNull(),
        creditorScope: varchar("creditor_scope", { length: 32 }).notNull(),
        creditorLabel: varchar("creditor_label", { length: 64 }).notNull(),
        sourceJournalId: varchar("source_journal_id", { length: 26 }).references(
            () => accountingLedgerJournals.id,
            { onDelete: "set null" },
        ),
        sourceBillId: varchar("source_bill_id", { length: 64 }),
        targetBudgetCoaId: varchar("target_budget_coa_id", { length: 26 }).references(
            () => accountingCoas.id,
            { onDelete: "set null" },
        ),
        title: varchar("title", { length: 255 }).notNull(),
        amount: bigint("amount", { mode: "number" }).notNull(),
        status: varchar("status", { length: 24 }).$type<ActorClaimStatus>().default("DRAFT").notNull(),
        picUserId: varchar("pic_user_id", { length: 26 }).references(() => users.id, {
            onDelete: "set null",
        }),
        note: text("note"),
        settledOn: timestamp("settled_on", { withTimezone: true }),
        createdOn: timestamp("created_on", { withTimezone: true }).defaultNow().notNull(),
    },
    (t) => [index("idx_actor_claims_family_period").on(t.familyCode, t.periodKey, t.status)],
);

export const accountingChatMessages = pgTable(
    "accounting_chat_messages",
    {
        id: varchar("id", { length: 32 }).primaryKey(),
        familyCode: varchar("family_code", { length: 32 }).default("FAM_RAYHAN").notNull(),
        userId: varchar("user_id", { length: 26 }).references(() => users.id, {
            onDelete: "set null",
        }),
        role: varchar("role", { length: 16 }).notNull(),
        content: text("content").default("").notNull(),
        draftId: varchar("draft_id", { length: 32 }),
        journalId: varchar("journal_id", { length: 26 }),
        periodKey: varchar("period_key", { length: 7 }).notNull(),
        chatDate: varchar("chat_date", { length: 10 }).notNull(),
        createdOn: timestamp("created_on", { withTimezone: true }).defaultNow().notNull(),
    },
    (t) => [index("idx_chat_messages_family_date").on(t.familyCode, t.chatDate, t.createdOn)],
);

export interface ShoppingItemEntry {
    id: string;
    name: string;
    qty?: string;
    estimated_amount?: number;
    done: boolean;
}

export interface ShoppingBudgetMapping {
    coa_id: string;
    coa_name: string;
    custom_amount: number;
}

export const moneyWeeklyShoppingPlans = pgTable(
    "money_weekly_shopping_plans",
    {
        id: varchar("id", { length: 32 }).primaryKey(),
        familyCode: varchar("family_code", { length: 32 }).default("FAM_RAYHAN").notNull(),
        userId: varchar("user_id", { length: 26 }).references(() => users.id, {
            onDelete: "set null",
        }),
        periodKey: varchar("period_key", { length: 7 }).notNull(),
        weekLabel: varchar("week_label", { length: 64 }).notNull(),
        title: varchar("title", { length: 160 }).notNull(),
        itemsJson: jsonb("items_json").$type<ShoppingItemEntry[]>().default([]).notNull(),
        budgetMappingsJson: jsonb("budget_mappings_json")
            .$type<ShoppingBudgetMapping[]>()
            .default([])
            .notNull(),
        createdOn: timestamp("created_on", { withTimezone: true }).defaultNow().notNull(),
        modifiedOn: timestamp("modified_on", { withTimezone: true }).defaultNow().notNull(),
    },
    (t) => [index("idx_shopping_plans_family_period").on(t.familyCode, t.periodKey, t.createdOn)],
);

export const moneyCustomReminders = pgTable(
    "money_custom_reminders",
    {
        id: varchar("id", { length: 32 }).primaryKey(),
        familyCode: varchar("family_code", { length: 32 }).default("FAM_RAYHAN").notNull(),
        userId: varchar("user_id", { length: 26 }).references(() => users.id, {
            onDelete: "set null",
        }),
        title: varchar("title", { length: 255 }).notNull(),
        remindAt: timestamp("remind_at", { withTimezone: true }).notNull(),
        enableAlarm: boolean("enable_alarm").default(true).notNull(),
        enablePush: boolean("enable_push").default(true).notNull(),
        isDone: boolean("is_done").default(false).notNull(),
        createdOn: timestamp("created_on", { withTimezone: true }).defaultNow().notNull(),
    },
    (t) => [index("idx_custom_reminders_family_time").on(t.familyCode, t.isDone, t.remindAt)],
);

export type IncomePlanStatus = "PROJECTED" | "PARTIAL" | "RECEIVED" | "CANCELLED";

export interface IncomeOverrideEntry {
    effective_from: string; // YYYY-MM
    amount: number;
    note?: string | null;
}

export const accountingIncomePlans = pgTable(
    "accounting_income_plans",
    {
        id: varchar("id", { length: 32 }).primaryKey(),
        familyCode: varchar("family_code", { length: 32 }).default("FAM_RAYHAN").notNull(),
        periodKey: char("period_key", { length: 7 }).notNull(),
        coaId: varchar("coa_id", { length: 26 })
            .notNull()
            .references(() => accountingCoas.id, { onDelete: "restrict" }),
        title: varchar("title", { length: 160 }).notNull(),
        plannedAmount: bigint("planned_amount", { mode: "number" }).default(0).notNull(),
        receivedAmount: bigint("received_amount", { mode: "number" }).default(0).notNull(),
        expectedDate: date("expected_date", { mode: "string" }),
        holderUserId: varchar("holder_user_id", { length: 26 }).references(() => users.id, {
            onDelete: "set null",
        }),
        targetWalletCoaId: varchar("target_wallet_coa_id", { length: 26 }).references(
            () => accountingCoas.id,
            { onDelete: "set null" },
        ),
        isRecurring: boolean("is_recurring").default(false).notNull(),
        recurringDay: integer("recurring_day").default(28).notNull(),
        overridesJson: jsonb("overrides_json")
            .$type<IncomeOverrideEntry[]>()
            .default([])
            .notNull(),
        status: varchar("status", { length: 16 })
            .$type<IncomePlanStatus>()
            .default("PROJECTED")
            .notNull(),
        linkedJournalId: varchar("linked_journal_id", { length: 26 }).references(
            () => accountingLedgerJournals.id,
            { onDelete: "set null" },
        ),
        deleted: boolean("deleted").default(false).notNull(),
        createdOn: timestamp("created_on", { withTimezone: true }).defaultNow().notNull(),
        modifiedOn: timestamp("modified_on", { withTimezone: true }).defaultNow().notNull(),
    },
    (t) => [
        index("idx_income_plans_family_period").on(t.familyCode, t.periodKey, t.deleted),
        index("idx_income_plans_holder").on(t.familyCode, t.holderUserId, t.periodKey),
    ],
);
