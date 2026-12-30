import { and, asc, eq, gte, inArray, lte, ne, or, sql } from "drizzle-orm";
import { ulid } from "ulid";
import { BadRequestError, NotFoundError } from "../../builder";
import {
    accountingBudgetAdjustments,
    accountingCoas,
    accountingDb,
    accountingLedgerJournals,
    accountingLedgerMutations,
    users,
    type AccountType,
    type BudgetScheduleMeta,
} from "../../core/database/accounting-db";
import { ACCOUNTING_GROUP_IDS } from "./constant";
import { resolvePaydayCycle } from "./formula.service";
import { formatPeriodKey } from "./ledger.helper";

export interface CategoryBudgetItem {
    id: string;
    group_id: string;
    code: string;
    name: string;
    type: AccountType;
    color_hex: string;
    sort_order: number;
    parent_id: string | null;
    parent_name: string | null;
    monthly_budget: number;
    effective_budget: number;
    actual_spent: number;
    remaining_budget: number;
    is_parent: boolean;
    fund_holder_user_id: string | null;
    fund_holder_name: string | null;
    fund_holder_label: string | null;
    is_family_budget: boolean;
    adjustment_amount: number;
    adjustment_reasons: string[];
    budget_schedule: BudgetScheduleMeta | null;
}

export const categoryService = {
    async listCategories(params: {
        type?: AccountType;
        year?: number;
        month?: number;
    }): Promise<CategoryBudgetItem[]> {
        const now = new Date();
        const targetYear = params.year ?? now.getFullYear();
        const targetMonth = params.month ?? now.getMonth() + 1;
        const cycle = resolvePaydayCycle(targetYear, targetMonth);
        const periodKey = cycle.cycle_key;

        const [allActiveCoas, periodSums, allTimeAssetSums, familyUsers, periodAdjustments] = await Promise.all([
            accountingDb
                .select()
                .from(accountingCoas)
                .where(eq(accountingCoas.isActive, true))
                .orderBy(asc(accountingCoas.sortOrder), asc(accountingCoas.code)),
            accountingDb
                .select({
                    coaId: accountingLedgerMutations.coaId,
                    debit: sql<number>`COALESCE(SUM(${accountingLedgerMutations.debit}), 0)::bigint`,
                    credit: sql<number>`COALESCE(SUM(${accountingLedgerMutations.credit}), 0)::bigint`,
                })
                .from(accountingLedgerMutations)
                .innerJoin(
                    accountingLedgerJournals,
                    eq(accountingLedgerJournals.id, accountingLedgerMutations.journalId),
                )
                .where(
                    and(
                        eq(accountingLedgerJournals.isReversed, false),
                        ne(accountingLedgerJournals.referenceType, "REVERSAL"),
                        ne(accountingLedgerJournals.referenceType, "OPENING_BALANCE"),
                        or(
                            and(
                                inArray(accountingLedgerJournals.referenceType, ["AUTO_SALARY", "MANUAL_EXPENSE"]),
                                eq(accountingLedgerJournals.periodKey, periodKey),
                            ),
                            and(
                                ne(accountingLedgerJournals.referenceType, "AUTO_SALARY"),
                                ne(accountingLedgerJournals.referenceType, "MANUAL_EXPENSE"),
                                gte(accountingLedgerJournals.journalDate, cycle.start_date),
                                lte(accountingLedgerJournals.journalDate, cycle.end_date),
                            ),
                        ),
                    ),
                )
                .groupBy(accountingLedgerMutations.coaId),
            accountingDb
                .select({
                    coaId: accountingLedgerMutations.coaId,
                    debit: sql<number>`COALESCE(SUM(${accountingLedgerMutations.debit}), 0)::bigint`,
                    credit: sql<number>`COALESCE(SUM(${accountingLedgerMutations.credit}), 0)::bigint`,
                })
                .from(accountingLedgerMutations)
                .innerJoin(
                    accountingLedgerJournals,
                    eq(accountingLedgerJournals.id, accountingLedgerMutations.journalId),
                )
                .where(eq(accountingLedgerJournals.isPreCutoff, false))
                .groupBy(accountingLedgerMutations.coaId),
            accountingDb.select().from(users).where(eq(users.isActive, true)),
            accountingDb
                .select()
                .from(accountingBudgetAdjustments)
                .where(eq(accountingBudgetAdjustments.periodKey, periodKey)),
        ]);

        const userMap = new Map(familyUsers.map((u) => [u.id, u]));
        const adjSumMap = new Map<string, number>();
        const adjReasonMap = new Map<string, string[]>();
        for (const adj of periodAdjustments) {
            adjSumMap.set(adj.coaId, (adjSumMap.get(adj.coaId) ?? 0) + Number(adj.deltaAmount));
            const reasons = adjReasonMap.get(adj.coaId) ?? [];
            reasons.push(adj.reason);
            adjReasonMap.set(adj.coaId, reasons);
        }

        const coaMap = new Map(allActiveCoas.map((c) => [c.id, c]));
        const childrenMap = new Map<string, typeof allActiveCoas>();
        for (const c of allActiveCoas) {
            if (c.parentId && coaMap.has(c.parentId)) {
                const list = childrenMap.get(c.parentId) ?? [];
                list.push(c);
                childrenMap.set(c.parentId, list);
            }
        }

        const ownSpentMap = new Map<string, number>();
        for (const row of periodSums) {
            const coa = coaMap.get(row.coaId);
            if (!coa || coa.type === "ASSET") continue;
            const amount =
                coa.type === "INCOME"
                    ? Number(row.credit) - Number(row.debit)
                    : Number(row.debit) - Number(row.credit);
            ownSpentMap.set(row.coaId, Math.max(0, amount));
        }
        for (const row of allTimeAssetSums) {
            const coa = coaMap.get(row.coaId);
            if (!coa || coa.type !== "ASSET") continue;
            ownSpentMap.set(row.coaId, Number(row.debit) - Number(row.credit));
        }

        const effectiveBudgetMemo = new Map<string, number>();
        const computeEffectiveBudget = (id: string, visited = new Set<string>()): number => {
            if (effectiveBudgetMemo.has(id)) return effectiveBudgetMemo.get(id)!;
            if (visited.has(id)) return 0;
            visited.add(id);

            const coa = coaMap.get(id);
            if (!coa) return 0;

            const children = childrenMap.get(id) ?? [];
            if (children.length === 0) {
                const adj = adjSumMap.get(id) ?? 0;
                const val = Math.max(0, coa.monthlyBudget + adj);
                effectiveBudgetMemo.set(id, val);
                return val;
            }

            const rolledUp = children.reduce(
                (sum, ch) => sum + computeEffectiveBudget(ch.id, new Set(visited)),
                0,
            );
            const selfAdj = adjSumMap.get(id) ?? 0;
            const baseParent = coa.monthlyBudget > 0 ? coa.monthlyBudget : rolledUp;
            const total = Math.max(0, baseParent + selfAdj);
            effectiveBudgetMemo.set(id, total);
            return total;
        };

        const effectiveSpentMemo = new Map<string, number>();
        const computeEffectiveSpent = (id: string, visited = new Set<string>()): number => {
            if (effectiveSpentMemo.has(id)) return effectiveSpentMemo.get(id)!;
            if (visited.has(id)) return 0;
            visited.add(id);

            const own = ownSpentMap.get(id) ?? 0;
            const children = childrenMap.get(id) ?? [];
            const childrenSpent = children.reduce(
                (sum, ch) => sum + computeEffectiveSpent(ch.id, new Set(visited)),
                0,
            );
            const total = own + childrenSpent;
            effectiveSpentMemo.set(id, total);
            return total;
        };

        const filtered = params.type
            ? allActiveCoas.filter((c) => c.type === params.type)
            : allActiveCoas;

        return filtered.map((c) => {
            const parent = c.parentId ? coaMap.get(c.parentId) ?? null : null;
            const children = childrenMap.get(c.id) ?? [];
            const effectiveBudget = computeEffectiveBudget(c.id);
            const actualSpent = computeEffectiveSpent(c.id);
            const holder = c.fundHolderUserId ? userMap.get(c.fundHolderUserId) ?? null : null;

            return {
                id: c.id,
                group_id: c.groupId,
                code: c.code,
                name: c.name,
                type: c.type,
                color_hex: c.colorHex,
                sort_order: c.sortOrder,
                parent_id: parent ? parent.id : null,
                parent_name: parent ? parent.name : null,
                monthly_budget: c.monthlyBudget,
                effective_budget: effectiveBudget,
                actual_spent: actualSpent,
                remaining_budget: effectiveBudget - actualSpent,
                is_parent: children.length > 0,
                fund_holder_user_id: c.fundHolderUserId ?? null,
                fund_holder_name: holder ? holder.name : null,
                fund_holder_label: holder ? holder.memberLabel : null,
                is_family_budget: c.isFamilyBudget,
                adjustment_amount:
                    (adjSumMap.get(c.id) ?? 0) +
                    children.reduce((s, ch) => s + (adjSumMap.get(ch.id) ?? 0), 0),
                adjustment_reasons: [
                    ...(adjReasonMap.get(c.id) ?? []),
                    ...children.flatMap((ch) => adjReasonMap.get(ch.id) ?? []),
                ],
                budget_schedule: c.budgetSchedule ?? null,
            };
        });
    },

    async createCategory(input: {
        name: string;
        type: "EXPENSE" | "INCOME" | "ASSET";
        group_id?: string;
        parent_id?: string | null;
        monthly_budget: number;
        color_hex: string;
        sort_order: number;
        code?: string;
        fund_holder_user_id?: string | null;
        is_family_budget?: boolean;
        is_spendable_cash?: boolean;
    }) {
        const defaultGroupId =
            input.type === "EXPENSE"
                ? ACCOUNTING_GROUP_IDS.EXPENSE_LIFESTYLE
                : input.type === "ASSET"
                  ? ACCOUNTING_GROUP_IDS.LIQUID_ASSETS
                  : ACCOUNTING_GROUP_IDS.EXTRA_INCOME;
        const groupId = input.group_id ?? defaultGroupId;

        if (input.parent_id) {
            const [parent] = await accountingDb
                .select()
                .from(accountingCoas)
                .where(eq(accountingCoas.id, input.parent_id));
            if (!parent || !parent.isActive) {
                throw new NotFoundError("Parent category not found");
            }
            if (parent.type !== input.type) {
                throw new BadRequestError("Parent category must have the same account type");
            }
        }

        const prefix = input.type === "EXPENSE" ? "5" : input.type === "ASSET" ? "1" : "4";
        const suffix = String(Math.floor(1000 + Math.random() * 8999));
        const code = input.code?.trim() || `${prefix}-${suffix}`;
        const id = ulid();
        const isPocketName = /kantong|tabungan/i.test(input.name);
        const isSpendableCash =
            input.is_spendable_cash !== undefined
                ? input.is_spendable_cash
                : input.type === "ASSET" && (input.monthly_budget > 0 || isPocketName)
                  ? false
                  : true;

        const [created] = await accountingDb
            .insert(accountingCoas)
            .values({
                id,
                groupId,
                code,
                name: input.name.trim(),
                type: input.type,
                parentId: input.parent_id ?? null,
                monthlyBudget: input.monthly_budget,
                colorHex: input.color_hex,
                sortOrder: input.sort_order,
                fundHolderUserId: input.fund_holder_user_id ?? null,
                isFamilyBudget: input.is_family_budget ?? false,
                isSpendableCash,
                isActive: true,
            })
            .returning();

        return created;
    },

    async updateCategory(
        id: string,
        patch: {
            name?: string;
            parent_id?: string | null;
            monthly_budget?: number;
            color_hex?: string;
            sort_order?: number;
            is_active?: boolean;
            fund_holder_user_id?: string | null;
            is_family_budget?: boolean;
            is_spendable_cash?: boolean;
            clear_period_key?: string;
        },
    ) {
        const allCoas = await accountingDb.select().from(accountingCoas);
        const coaMap = new Map(allCoas.map((c) => [c.id, c]));
        const target = coaMap.get(id);
        if (!target) {
            throw new NotFoundError("Category not found");
        }

        if (patch.parent_id !== undefined && patch.parent_id !== null) {
            if (patch.parent_id === id) {
                throw new BadRequestError("Category cannot be its own parent");
            }
            const parent = coaMap.get(patch.parent_id);
            if (!parent || !parent.isActive) {
                throw new NotFoundError("Parent category not found");
            }
            if (parent.type !== target.type) {
                throw new BadRequestError("Parent category must have the same account type");
            }

            // Walk ancestors from proposed parent_id to detect cycles
            let cursor: string | null = patch.parent_id;
            const visited = new Set<string>([id]);
            while (cursor) {
                if (visited.has(cursor)) {
                    throw new BadRequestError("Circular parent_id hierarchy is not allowed");
                }
                visited.add(cursor);
                cursor = coaMap.get(cursor)?.parentId ?? null;
            }
        }

        const [updated] = await accountingDb
            .update(accountingCoas)
            .set({
                ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
                ...(patch.parent_id !== undefined ? { parentId: patch.parent_id } : {}),
                ...(patch.monthly_budget !== undefined
                    ? { monthlyBudget: patch.monthly_budget }
                    : {}),
                ...(patch.color_hex !== undefined ? { colorHex: patch.color_hex } : {}),
                ...(patch.sort_order !== undefined ? { sortOrder: patch.sort_order } : {}),
                ...(patch.is_active !== undefined ? { isActive: patch.is_active } : {}),
                ...(patch.fund_holder_user_id !== undefined
                    ? { fundHolderUserId: patch.fund_holder_user_id }
                    : {}),
                ...(patch.is_family_budget !== undefined
                    ? { isFamilyBudget: patch.is_family_budget }
                    : {}),
                ...(patch.is_spendable_cash !== undefined
                    ? { isSpendableCash: patch.is_spendable_cash }
                    : {}),
                modifiedOn: new Date(),
            })
            .where(eq(accountingCoas.id, id))
            .returning();

        if (patch.clear_period_key) {
            await accountingDb
                .delete(accountingBudgetAdjustments)
                .where(
                    and(
                        eq(accountingBudgetAdjustments.coaId, id),
                        eq(accountingBudgetAdjustments.periodKey, patch.clear_period_key),
                    ),
                );
        }

        return updated;
    },

    async deleteCategory(id: string) {
        const PROTECTED_COAS = new Set([
            "coa_01",
            "coa_02",
            "coa_04",
            "coa_06",
            "coa_07",
            "coa_08",
            "coa_09",
        ]);
        if (PROTECTED_COAS.has(id)) {
            throw new BadRequestError("Akun sistem utama tidak dapat dinonaktifkan");
        }
        const [target] = await accountingDb
            .select()
            .from(accountingCoas)
            .where(eq(accountingCoas.id, id));

        if (!target) {
            throw new NotFoundError("Category not found");
        }

        await accountingDb
            .update(accountingCoas)
            .set({ isActive: false, modifiedOn: new Date() })
            .where(eq(accountingCoas.id, id));

        return { id, is_active: false };
    },
};
