import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { runInReadOnlyTransaction } from "../../core/database/accounting-db";
import { categoryService } from "../glow-money/category.service";
import { creditCardService } from "../glow-money/credit-card.service";
import { dashboardService } from "../glow-money/dashboard.service";
import { openingBalanceService } from "../glow-money/opening-balance.service";
import { salaryService } from "../glow-money/salary.service";
import { transactionService } from "../glow-money/transaction.service";
import { userService } from "../glow-money/user.service";
import {
    sanitizeBills,
    sanitizeCategories,
    sanitizeDashboard,
    sanitizeFamilyMembers,
    sanitizeHotMoney,
    sanitizeOpeningBalancePreview,
    sanitizeSalaryTimeline,
} from "./sanitizer";

const READ_ONLY_ANNOTATIONS = {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
} as const;

function getServerFamilyCode(): string {
    const raw =
        (typeof Bun !== "undefined" ? Bun.env.MCP_FAMILY_CODE : process.env.MCP_FAMILY_CODE) ?? "";
    return raw.trim() || "FAM_RAYHAN";
}

function asJsonText(payload: unknown) {
    return {
        content: [
            {
                type: "text" as const,
                text: JSON.stringify(payload, null, 2),
            },
        ],
    };
}

export function createReadOnlyMcpServer(): McpServer {
    const server = new McpServer({
        name: "rayeearc-finance-readonly",
        version: "1.0.0",
    });

    const familyCode = getServerFamilyCode();

    server.registerTool(
        "get_dashboard",
        {
            description:
                "Read-only family or per-person finance dashboard for a payday cycle (28th-27th), including Dana Aman, Proyeksi Sisa, Kekayaan Bersih, active bills, and category allocations.",
            inputSchema: {
                year: z.number().int().min(2020).max(2100).optional(),
                month: z.number().int().min(1).max(12).optional(),
                scope: z.enum(["family", "person"]).default("family"),
                user_id: z.string().min(1).max(26).optional(),
            },
            annotations: READ_ONLY_ANNOTATIONS,
        },
        async ({ year, month, scope, user_id }) => {
            const data = await runInReadOnlyTransaction(() =>
                dashboardService.getDashboard(year, month, "month", scope, user_id, familyCode),
            );
            return asJsonText(sanitizeDashboard(data));
        },
    );

    server.registerTool(
        "get_categories",
        {
            description:
                "Read-only list of active categories, wallets, pockets, and recursive monthly budgets with actual spent and remaining budget.",
            inputSchema: {
                type: z.enum(["EXPENSE", "INCOME", "ASSET"]).optional(),
                year: z.number().int().min(2020).max(2100).optional(),
                month: z.number().int().min(1).max(12).optional(),
            },
            annotations: READ_ONLY_ANNOTATIONS,
        },
        async ({ type, year, month }) => {
            const rows = await runInReadOnlyTransaction(() =>
                categoryService.listCategories({ type, year, month }),
            );
            return asJsonText(sanitizeCategories(rows));
        },
    );

    server.registerTool(
        "get_bills",
        {
            description: "Read-only list of unpaid or paid bills and debt installments grouped by year.",
            inputSchema: {
                status: z.enum(["unpaid", "paid"]).default("unpaid"),
            },
            annotations: READ_ONLY_ANNOTATIONS,
        },
        async ({ status }) => {
            const data = await runInReadOnlyTransaction(() => transactionService.getBills(status));
            return asJsonText(sanitizeBills(data));
        },
    );

    server.registerTool(
        "get_salary_timeline",
        {
            description:
                "Read-only monthly PKWTT salary projection and posted history between two YYYY-MM periods.",
            inputSchema: {
                from: z.string().regex(/^\d{4}-\d{2}$/),
                to: z.string().regex(/^\d{4}-\d{2}$/),
            },
            annotations: READ_ONLY_ANNOTATIONS,
        },
        async ({ from, to }) => {
            const data = await runInReadOnlyTransaction(() => salaryService.getTimeline(from, to));
            return asJsonText(sanitizeSalaryTimeline(data));
        },
    );

    server.registerTool(
        "get_opening_balance_preview",
        {
            description:
                "Read-only preview of opening balance accounts (Asset/Liability) for a given cut-off date.",
            inputSchema: {
                cutoff_date: z
                    .string()
                    .regex(/^\d{4}-\d{2}-\d{2}$/)
                    .default("2026-12-28"),
            },
            annotations: READ_ONLY_ANNOTATIONS,
        },
        async ({ cutoff_date }) => {
            const data = await runInReadOnlyTransaction(() =>
                openingBalanceService.getPreview(cutoff_date),
            );
            return asJsonText(sanitizeOpeningBalancePreview(data));
        },
    );

    server.registerTool(
        "get_hot_money",
        {
            description:
                "Read-only summary of Credit Card (Uang Panas) total limit, used balance, available limit, and due date.",
            inputSchema: {},
            annotations: READ_ONLY_ANNOTATIONS,
        },
        async () => {
            const data = await runInReadOnlyTransaction(() => creditCardService.getHotMoneySummary());
            return asJsonText(sanitizeHotMoney(data));
        },
    );

    server.registerTool(
        "get_family_members",
        {
            description:
                "Read-only list of family members with their managed wallets, budgets, bills, Nafkah in/out, and Safe-to-Spend.",
            inputSchema: {
                year: z.number().int().min(2020).max(2100).optional(),
                month: z.number().int().min(1).max(12).optional(),
            },
            annotations: READ_ONLY_ANNOTATIONS,
        },
        async ({ year, month }) => {
            const data = await runInReadOnlyTransaction(() =>
                userService.listUsersWithResponsibilities(familyCode, year, month),
            );
            return asJsonText(sanitizeFamilyMembers(data));
        },
    );

    return server;
}
