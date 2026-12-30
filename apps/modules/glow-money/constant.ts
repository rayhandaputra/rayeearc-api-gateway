import { z } from "zod";

export const ACCOUNTING_GROUP_IDS = {
    FIXED_SALARY_PKWTT: "grp_01",
    LIQUID_ASSETS: "grp_02",
    EXTRA_INCOME: "grp_03",
    EXPENSE_GROCERIES: "grp_04",
    INTERNAL_DEBT: "grp_05",
    CREDIT_CARD_LIMIT: "grp_06",
    EXPENSE_FINANCE_FEES: "grp_07",
    EXPENSE_BILLS: "grp_08",
    EXPENSE_LIFESTYLE: "grp_09",
    FAMILY_EQUITY: "grp_10",
} as const;

export const ACCOUNTING_COA_IDS = {
    BANK_PAYROLL: "coa_01",
    SALARY_PKWTT: "coa_02",
    EXTRA_INCOME: "coa_03",
    DISCOUNT_INCOME: "coa_04",
    GROCERIES: "coa_05",
    SAVINGS_FAMILY: "coa_06",
    DEBT_TO_SAVINGS: "coa_07",
    CREDIT_CARD: "coa_08",
    FINANCE_FEE: "coa_09",
    UTILITIES: "coa_10",
    RENT: "coa_11",
    TRANSPORT: "coa_12",
    OTHER_EXPENSE: "coa_13",
    INSTALLMENT_FALLBACK: "coa_19",
    EXTERNAL_LIABILITY: "coa_22",
    EQUITY_OPENING: "coa_23",
} as const;

const PeriodKeySchema = z.string().regex(/^\d{4}-\d{2}$/, "Expected YYYY-MM");
const DateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD");
const RecordedBySchema = z.enum(["Suami", "Istri"]).optional();

export const DashboardQuerySchema = z.object({
    year: z.coerce.number().int().min(2020).max(2100).optional(),
    month: z.coerce.number().int().min(1).max(12).optional(),
    view: z.enum(["month", "week"]).optional().default("month"),
    scope: z.enum(["family", "person"]).optional().default("family"),
    user_id: z.string().max(26).optional(),
    family_code: z.string().max(32).optional().default("FAM_RAYHAN"),
});

export const LoginSchema = z.object({
    email: z.string().email(),
    password: z.string().min(1),
});

export const AllowanceTransferSchema = z.object({
    from_coa_id: z.string().min(1).max(26),
    to_coa_id: z.string().min(1).max(26),
    amount: z.number().int().positive(),
    journal_date: DateSchema,
    description: z.string().max(500).optional(),
    recorded_by_user_id: z.string().max(26).optional(),
});

export const TvFamilyHealthQuerySchema = z.object({
    family_code: z.string().max(32).optional().default("FAM_RAYHAN"),
    pin: z.string().max(16).optional(),
    mode: z.enum(["family", "person"]).optional().default("family"),
    user_id: z.string().max(26).optional(),
    year: z.coerce.number().int().min(2020).max(2100).optional(),
    month: z.coerce.number().int().min(1).max(12).optional(),
});

export const UserListQuerySchema = z.object({
    family_code: z.string().max(32).optional().default("FAM_RAYHAN"),
    year: z.coerce.number().int().min(2020).max(2100).optional(),
    month: z.coerce.number().int().min(1).max(12).optional(),
});

export const UserIdParamSchema = z.object({
    id: z.string().min(1).max(32),
});

export const CreateUserSchema = z.object({
    email: z.string().email(),
    password: z.string().min(4).max(128),
    name: z.string().min(1).max(120),
    member_label: z.string().min(1).max(64),
    family_code: z.string().min(1).max(32).default("FAM_RAYHAN"),
    is_family_admin: z.boolean().default(false),
    tv_pin: z.string().max(16).nullable().optional(),
});

export const UpdateUserSchema = z.object({
    name: z.string().min(1).max(120).optional(),
    member_label: z.string().min(1).max(64).optional(),
    email: z.string().email().optional(),
    password: z.string().min(4).max(128).optional(),
    is_family_admin: z.boolean().optional(),
    tv_pin: z.string().max(16).nullable().optional(),
    is_active: z.boolean().optional(),
});

export const AssignUserCoasSchema = z.object({
    coa_ids: z.array(z.string().min(1).max(26)),
});

export const OpeningBalancePreviewQuerySchema = z.object({
    cutoff_date: DateSchema.optional().default("2026-12-28"),
});

export const PostOpeningBalanceSchema = z.object({
    cutoff_date: DateSchema,
    repost: z.boolean().optional().default(false),
    items: z.array(
        z.object({
            coa_id: z.string().min(1).max(26),
            balance: z.number().int().min(0),
        }),
    ),
});

export const SalaryTimelineQuerySchema = z.object({
    from: PeriodKeySchema,
    to: PeriodKeySchema,
});

export const UpsertSalaryScheduleSchema = z.object({
    effective_from: PeriodKeySchema,
    amount: z.number().int().positive(),
});

export const ConfirmSalarySchema = z.object({
    year: z.number().int().min(2020).max(2100),
    month: z.number().int().min(1).max(12),
    amount: z.number().int().positive().optional(),
    received_date: DateSchema.optional(),
    wallet_coa_id: z.string().min(1).max(26).default(ACCOUNTING_COA_IDS.BANK_PAYROLL),
    idempotency_key: z.string().max(64).optional(),
});

export const CreateExpenseSchema = z
    .object({
        coa_id: z.string().min(1).max(26),
        wallet_coa_id: z.string().min(1).max(26).default(ACCOUNTING_COA_IDS.BANK_PAYROLL),
        gross_amount: z.number().int().positive(),
        discount_amount: z.number().int().min(0).default(0),
        expense_date: DateSchema,
        note: z.string().max(500).optional(),
        recorded_by: RecordedBySchema,
    })
    .refine((d) => d.discount_amount <= d.gross_amount, {
        message: "discount_amount cannot exceed gross_amount",
        path: ["discount_amount"],
    });

export const CreateIncomeSchema = z.object({
    coa_id: z.string().min(1).max(26).default(ACCOUNTING_COA_IDS.EXTRA_INCOME),
    wallet_coa_id: z.string().min(1).max(26).default(ACCOUNTING_COA_IDS.BANK_PAYROLL),
    amount: z.number().int().positive(),
    income_date: DateSchema,
    note: z.string().max(500).optional(),
    recorded_by: RecordedBySchema,
});

export const BillsQuerySchema = z.object({
    status: z.enum(["unpaid", "paid"]).default("unpaid"),
});

export const CreateBillSchema = z.object({
    kind: z.enum(["RECURRING_BILL", "INSTALLMENT", "ARREARS"]).default("RECURRING_BILL"),
    title: z.string().min(1).max(255),
    // RECURRING_BILL & ARREARS fields
    amount: z.number().int().positive().optional(),
    due_date: DateSchema.optional(),
    holder_user_id: z.string().min(1).max(26).nullable().optional(),
    note: z.string().max(300).nullable().optional(),
    // INSTALLMENT fields
    input_mode: z.enum(["PER_MONTH", "TOTAL"]).optional().default("PER_MONTH"),
    monthly_amount: z.number().int().positive().optional(),
    principal_per_month: z.number().int().min(0).optional(),
    interest_per_month: z.number().int().min(0).optional(),
    total_amount: z.number().int().positive().optional(),
    remaining_months: z.number().int().min(1).max(120).optional(),
    start_period: PeriodKeySchema.optional(),
    end_period: PeriodKeySchema.optional(),
    due_day: z.number().int().min(1).max(31).optional().default(28),
    coa_id: z.string().min(1).max(26).nullable().optional(),
    is_recurring: z.boolean().optional(),
});

export const BillIdParamSchema = z.object({
    id: z.string().min(1).max(120),
});

export const JournalIdParamSchema = z.object({
    id: z.string().min(1).max(64),
});

export const ReverseJournalSchema = z.object({
    reversal_date: DateSchema.optional(),
});

export const UpdateBillOrInstallmentSchema = z.object({
    title: z.string().min(1).max(255).optional(),
    amount: z.number().int().positive().optional(),
    due_date: DateSchema.optional(),
    monthly_amount: z.number().int().positive().optional(),
    principal_per_month: z.number().int().min(0).optional(),
    interest_per_month: z.number().int().min(0).optional(),
    remaining_months: z.number().int().min(1).max(120).optional(),
    start_period: PeriodKeySchema.optional(),
    end_period: PeriodKeySchema.optional(),
    due_day: z.number().int().min(1).max(31).optional(),
    coa_id: z.string().min(1).max(26).nullable().optional(),
    is_recurring: z.boolean().optional(),
});

export const PayBillSchema = z.object({
    bill_or_installment_id: z.string().min(1).max(100).optional(),
    bill_id: z.string().min(1).max(100).optional(),
    type: z.enum(["DEBT_INSTALLMENT", "BILL_PAYMENT", "CC_ROLLOVER"]).default("BILL_PAYMENT"),
    period_key: PeriodKeySchema.optional(),
    amount: z.number().int().positive().optional(),
    principal_amount: z.number().int().min(0).optional(),
    interest_amount: z.number().int().min(0).optional(),
    source_coa_id: z.string().min(1).max(26).optional(),
    wallet_coa_id: z.string().min(1).max(26).optional(),
    fee_amount: z.number().int().min(0).optional().default(0),
    fee_paid_from: z.enum(["LIMIT", "BANK"]).optional().default("LIMIT"),
    paid_date: DateSchema,
    description: z.string().max(500).optional(),
    recorded_by: RecordedBySchema,
    gali_lobang: z
        .object({
            source_coa_id: z.string().min(1).max(26),
            target_period_key: PeriodKeySchema,
        })
        .optional(),
});

export const SavingsTransferSchema = z.object({
    from_coa_id: z.string().min(1).max(26),
    to_coa_id: z.string().min(1).max(26),
    amount: z.number().int().positive(),
    journal_date: DateSchema,
    description: z.string().max(500).optional(),
    recorded_by: RecordedBySchema,
});

export const ExecutePlannedTransferSchema = z.object({
    plan_id: z.string().min(1).max(64),
    period_key: PeriodKeySchema,
    transfer_date: DateSchema,
    recorded_by: RecordedBySchema,
    idempotency_key: z.string().max(64).optional(),
});

export const BorrowSavingsSchema = z.object({
    title: z.string().min(1).max(255),
    amount: z.number().int().positive(),
    tenor: z.number().int().min(1).max(36),
    loan_date: DateSchema,
    target_coa_id: z.string().min(1).max(26).default(ACCOUNTING_COA_IDS.BANK_PAYROLL),
    recorded_by: RecordedBySchema,
});

export const PayInstallmentSchema = z.object({
    loan_journal_id: z.string().min(1).max(26),
    period_key: PeriodKeySchema,
    wallet_coa_id: z.string().min(1).max(26).default(ACCOUNTING_COA_IDS.BANK_PAYROLL),
    paid_date: DateSchema,
    recorded_by: RecordedBySchema,
});

export const CreditCardRolloverSchema = z.object({
    principal_amount: z.number().int().positive(),
    fee_amount: z.number().int().min(0),
    fee_paid_from: z.enum(["LIMIT", "BANK"]),
    wallet_coa_id: z.string().min(1).max(26).default(ACCOUNTING_COA_IDS.BANK_PAYROLL),
    rollover_date: DateSchema,
    note: z.string().max(500).optional(),
    recorded_by: RecordedBySchema,
});

export const CategoryListQuerySchema = z.object({
    type: z.enum(["EXPENSE", "INCOME", "ASSET", "LIABILITY"]).optional(),
    year: z.coerce.number().int().min(2020).max(2100).optional(),
    month: z.coerce.number().int().min(1).max(12).optional(),
    flat: z.string().optional(),
});

export const CreateCategorySchema = z.object({
    name: z.string().min(1).max(255),
    type: z.enum(["EXPENSE", "INCOME", "ASSET"]),
    group_id: z.string().min(1).max(26).optional(),
    parent_id: z.string().min(1).max(26).nullable().optional(),
    monthly_budget: z.number().int().min(0).default(0),
    color_hex: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#6B7280"),
    sort_order: z.number().int().default(0),
    code: z.string().min(1).max(32).optional(),
    fund_holder_user_id: z.string().min(1).max(26).nullable().optional(),
    is_family_budget: z.boolean().optional().default(false),
    is_spendable_cash: z.boolean().optional(),
});

export const UpdateCategorySchema = z.object({
    name: z.string().min(1).max(255).optional(),
    parent_id: z.string().min(1).max(26).nullable().optional(),
    monthly_budget: z.number().int().min(0).optional(),
    color_hex: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
    sort_order: z.number().int().optional(),
    is_active: z.boolean().optional(),
    fund_holder_user_id: z.string().min(1).max(26).nullable().optional(),
    is_family_budget: z.boolean().optional(),
    is_spendable_cash: z.boolean().optional(),
    clear_period_key: PeriodKeySchema.optional(),
});

export const CategoryIdParamSchema = z.object({
    id: z.string().min(1).max(26),
});
