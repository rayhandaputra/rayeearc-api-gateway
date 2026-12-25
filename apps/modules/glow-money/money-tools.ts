import { tool } from "ai";
import { z } from "zod";
import { categoryService } from "./category.service";
import { dashboardService } from "./dashboard.service";
import { salaryService } from "./salary.service";
import { transactionService } from "./transaction.service";
import { userService } from "./user.service";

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

    recordExpense: tool({
        description:
            "Record a family or personal expense (supports gross_amount and discount_amount promo tracking) in IDR integers.",
        inputSchema: z.object({
            coa_id: z.string(),
            wallet_coa_id: z.string().default("coa_01"),
            gross_amount: z.number().int().positive(),
            discount_amount: z.number().int().min(0).default(0),
            expense_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
            note: z.string().optional(),
        }),
        execute: async (input) => transactionService.createExpense(input),
    }),

    recordIncome: tool({
        description: "Record actual income (e.g., bonus, BSU, side income) in IDR integers.",
        inputSchema: z.object({
            coa_id: z.string().default("coa_03"),
            wallet_coa_id: z.string().default("coa_01"),
            amount: z.number().int().positive(),
            income_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
            note: z.string().optional(),
        }),
        execute: async (input) => transactionService.createIncome(input),
    }),

    createOrUpdateCategory: tool({
        description:
            "Create a new category/wallet/pocket or update an existing one (name, monthly_budget, parent_id, fund_holder_user_id, is_family_budget).",
        inputSchema: z.object({
            id: z.string().optional(),
            name: z.string().min(1),
            type: z.enum(["EXPENSE", "INCOME", "ASSET"]).optional(),
            parent_id: z.string().nullable().optional(),
            monthly_budget: z.number().int().min(0).optional(),
            color_hex: z.string().optional(),
            fund_holder_user_id: z.string().nullable().optional(),
            is_family_budget: z.boolean().optional(),
        }),
        execute: async ({ id, ...rest }) => {
            if (id) {
                return categoryService.updateCategory(id, rest);
            }
            return categoryService.createCategory({
                name: rest.name,
                type: rest.type ?? "EXPENSE",
                parent_id: rest.parent_id,
                monthly_budget: rest.monthly_budget ?? 0,
                color_hex: rest.color_hex ?? "#6B7280",
                sort_order: 0,
                fund_holder_user_id: rest.fund_holder_user_id,
                is_family_budget: rest.is_family_budget,
            });
        },
    }),

    assignCategoryHolder: tool({
        description: "Assign a list of COA IDs (wallets/budgets) to a specific family user.",
        inputSchema: z.object({
            user_id: z.string(),
            coa_ids: z.array(z.string()),
        }),
        execute: async ({ user_id, coa_ids }) => userService.assignCoasToUser(user_id, coa_ids),
    }),

    createBillOrInstallment: tool({
        description:
            "Create a recurring monthly bill or a finite installment plan (supports PER_MONTH or TOTAL mode).",
        inputSchema: z.object({
            kind: z.enum(["RECURRING_BILL", "INSTALLMENT"]).default("RECURRING_BILL"),
            title: z.string().min(1),
            amount: z.number().int().positive().optional(),
            due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
            input_mode: z.enum(["PER_MONTH", "TOTAL"]).optional(),
            monthly_amount: z.number().int().positive().optional(),
            total_amount: z.number().int().positive().optional(),
            remaining_months: z.number().int().min(1).max(120).optional(),
            start_period: z.string().regex(/^\d{4}-\d{2}$/).optional(),
            end_period: z.string().regex(/^\d{4}-\d{2}$/).optional(),
            due_day: z.number().int().min(1).max(31).optional(),
            coa_id: z.string().nullable().optional(),
        }),
        execute: async (input) => transactionService.createBill(input),
    }),

    payBillOrInstallment: tool({
        description: "Pay an unpaid bill or installment from a selected wallet or credit card.",
        inputSchema: z.object({
            bill_or_installment_id: z.string(),
            type: z.enum(["DEBT_INSTALLMENT", "BILL_PAYMENT", "CC_ROLLOVER"]).default("BILL_PAYMENT"),
            period_key: z.string().regex(/^\d{4}-\d{2}$/),
            amount: z.number().int().positive(),
            source_coa_id: z.string().default("coa_01"),
            paid_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
            description: z.string().optional(),
        }),
        execute: async (input) => transactionService.payBill(input),
    }),

    transferBetweenWallets: tool({
        description: "Transfer funds between two ASSET wallets or allocated pockets.",
        inputSchema: z.object({
            from_coa_id: z.string(),
            to_coa_id: z.string(),
            amount: z.number().int().positive(),
            journal_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
            description: z.string().optional(),
        }),
        execute: async (input) => transactionService.transferToSavings(input),
    }),

    transferInternalAllowance: tool({
        description:
            "Send internal family allowance (Nafkah) between family members without double-counting at family consolidation level.",
        inputSchema: z.object({
            from_coa_id: z.string(),
            to_coa_id: z.string(),
            amount: z.number().int().positive(),
            journal_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
            description: z.string().optional(),
        }),
        execute: async (input) => transactionService.transferInternalAllowance(input),
    }),
};
