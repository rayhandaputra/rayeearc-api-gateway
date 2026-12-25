import { tool } from "ai";
import { and, eq } from "drizzle-orm";
import { ulid } from "ulid";
import { z } from "zod";
import { accountingCoas, accountingDb } from "../../core/database/accounting-db";
import { categoryService } from "./category.service";
import { dashboardService } from "./dashboard.service";
import { salaryService } from "./salary.service";
import { transactionService } from "./transaction.service";
import { userService } from "./user.service";

const KIND_LABELS = {
    EXPENSE: "Uang Keluar",
    INCOME: "Uang Masuk",
    TRANSFER: "Pindah Uang",
    PAY_BILL: "Bayar Tagihan / Cicilan",
    PAY_ALLOWANCE: "Transfer Jatah / Nafkah",
} as const;

export const moneyAgentTools = {
    getFinanceDashboard: tool({
        description:
            "Get family or per-person financial dashboard summary (Safe-to-Spend, Net Worth, income, expenses, bills, installments, savings goal, projection, and member cards).",
        inputSchema: z.object({
            year: z.number().int().optional(),
            month: z.number().int().min(1).max(12).optional(),
            scope: z.enum(["family", "person"]).default("family"),
            user_id: z.string().optional(),
            family_code: z.string().default("FAM_RAYHAN"),
        }),
        execute: async ({ year, month, scope, user_id, family_code }) =>
            dashboardService.getDashboard(year, month, "month", scope, user_id, family_code),
    }),

    getCategoriesAndBudgets: tool({
        description:
            "List all active categories, wallets, and recursive monthly budgets with actual spent, remaining budget, parent_name, and fund_holder_user_id.",
        inputSchema: z.object({
            type: z.enum(["EXPENSE", "INCOME", "ASSET"]).optional(),
            year: z.number().int().optional(),
            month: z.number().int().min(1).max(12).optional(),
        }),
        execute: async ({ type, year, month }) =>
            categoryService.listCategories({ type, year, month }),
    }),

    getBillsAndInstallments: tool({
        description:
            "List unpaid or paid recurring bills and debt installments grouped by year descending.",
        inputSchema: z.object({
            status: z.enum(["unpaid", "paid"]).default("unpaid"),
        }),
        execute: async ({ status }) => transactionService.getBills(status),
    }),

    getSalaryProjectionTimeline: tool({
        description:
            "Get monthly fixed salary (PKWTT) projection and posted history timeline between two YYYY-MM periods.",
        inputSchema: z.object({
            from: z.string().regex(/^\d{4}-\d{2}$/),
            to: z.string().regex(/^\d{4}-\d{2}$/),
        }),
        execute: async ({ from, to }) => salaryService.getTimeline(from, to),
    }),

    getFamilyMembersAndResponsibilities: tool({
        description:
            "List all family members under family_code with their managed wallets, budgets, bills, Nafkah in/out, and Safe-to-Spend.",
        inputSchema: z.object({
            family_code: z.string().default("FAM_RAYHAN"),
            year: z.number().int().optional(),
            month: z.number().int().min(1).max(12).optional(),
        }),
        execute: async ({ family_code, year, month }) => {
            const res = await userService.listUsersWithResponsibilities(family_code, year, month);
            return {
                ...res,
                members: res.members.map(({ email: _email, tv_pin: _tvPin, ...rest }) => rest),
            };
        },
    }),

    createTransactionDraft: tool({
        description:
            "Create a non-persisted transaction draft card (EXPENSE, INCOME, TRANSFER, PAY_BILL, or PAY_ALLOWANCE) for user confirmation. Does NOT write to the database.",
        inputSchema: z.object({
            kind: z.enum(["EXPENSE", "INCOME", "TRANSFER", "PAY_BILL", "PAY_ALLOWANCE"]),
            amount: z.number().int().positive(),
            discount_amount: z.number().int().min(0).default(0),
            account_coa_id: z.string().min(1),
            target_coa_id: z.string().min(1).optional(),
            bill_or_installment_id: z.string().min(1).optional(),
            payment_type: z.enum(["DEBT_INSTALLMENT", "BILL_PAYMENT", "CC_ROLLOVER"]).optional(),
            period_key: z.string().regex(/^\d{4}-\d{2}$/).optional(),
            planned_transfer_id: z.string().min(1).optional(),
            transaction_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
            note: z.string().max(240).optional(),
        }),
        execute: async (input) => {
            if (input.discount_amount > input.amount) {
                return { ok: false, error: "Diskon tidak boleh lebih besar dari nominal." };
            }

            const [account] = await accountingDb
                .select({
                    id: accountingCoas.id,
                    name: accountingCoas.name,
                    type: accountingCoas.type,
                    isActive: accountingCoas.isActive,
                })
                .from(accountingCoas)
                .where(and(eq(accountingCoas.id, input.account_coa_id), eq(accountingCoas.isActive, true)));

            if (!account) {
                return { ok: false, error: `Rekening ${input.account_coa_id} tidak ditemukan atau tidak aktif.` };
            }

            let targetName: string | null = null;
            if (input.target_coa_id) {
                const [target] = await accountingDb
                    .select({
                        id: accountingCoas.id,
                        name: accountingCoas.name,
                        type: accountingCoas.type,
                        isActive: accountingCoas.isActive,
                    })
                    .from(accountingCoas)
                    .where(and(eq(accountingCoas.id, input.target_coa_id), eq(accountingCoas.isActive, true)));

                if (!target) {
                    return { ok: false, error: `Kategori/tujuan ${input.target_coa_id} tidak ditemukan atau tidak aktif.` };
                }
                if (input.kind === "TRANSFER" && target.id === account.id) {
                    return { ok: false, error: "Rekening asal dan tujuan transfer tidak boleh sama." };
                }
                targetName = target.name;
            } else if (input.kind === "EXPENSE" || input.kind === "INCOME" || input.kind === "TRANSFER") {
                return { ok: false, error: "Kategori atau rekening tujuan wajib dipilih." };
            }

            if (input.kind === "PAY_BILL" && (!input.bill_or_installment_id || !input.period_key)) {
                return { ok: false, error: "ID tagihan/cicilan dan periode (YYYY-MM) wajib diisi." };
            }

            return {
                ok: true,
                draft: {
                    draft_id: `drf_${ulid()}`,
                    status: "DRAFT" as const,
                    kind: input.kind,
                    kind_label: KIND_LABELS[input.kind],
                    amount: input.amount,
                    discount_amount: input.discount_amount,
                    account_coa_id: account.id,
                    account_name: account.name,
                    target_coa_id: input.target_coa_id ?? null,
                    category_name: targetName ?? (input.kind === "PAY_BILL" ? "Tagihan / Cicilan" : "-"),
                    bill_or_installment_id: input.bill_or_installment_id ?? null,
                    payment_type: input.payment_type ?? null,
                    period_key: input.period_key ?? input.transaction_date.slice(0, 7),
                    planned_transfer_id: input.planned_transfer_id ?? null,
                    transaction_date: input.transaction_date,
                    note: input.note?.trim() || null,
                },
            };
        },
    }),
};
