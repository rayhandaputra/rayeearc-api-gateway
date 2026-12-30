import { and, desc, eq } from "drizzle-orm";
import { ulid } from "ulid";
import { BadRequestError, NotFoundError } from "../../builder";
import {
    accountingDb,
    moneyWeeklyShoppingPlans,
    type ShoppingBudgetMapping,
    type ShoppingItemEntry,
} from "../../core/database/accounting-db";
import { resolveActivePaydayCycle } from "./formula.service";

export const shoppingPlanService = {
    async listPlans(familyCode = "FAM_RAYHAN", periodKey?: string) {
        const pk = periodKey || resolveActivePaydayCycle().cycle_key;
        const rows = await accountingDb
            .select()
            .from(moneyWeeklyShoppingPlans)
            .where(
                and(
                    eq(moneyWeeklyShoppingPlans.familyCode, familyCode),
                    eq(moneyWeeklyShoppingPlans.periodKey, pk),
                ),
            )
            .orderBy(desc(moneyWeeklyShoppingPlans.createdOn));

        return rows.map((r) => ({
            id: r.id,
            period_key: r.periodKey,
            week_label: r.weekLabel,
            title: r.title,
            items: r.itemsJson,
            budget_mappings: r.budgetMappingsJson,
            total_mapped_budget: r.budgetMappingsJson.reduce((s, m) => s + (m.custom_amount || 0), 0),
            created_on: r.createdOn,
        }));
    },

    async createPlan(params: {
        familyCode: string;
        userId: string;
        periodKey?: string;
        weekLabel: string;
        title: string;
        items?: ShoppingItemEntry[];
        budgetMappings?: ShoppingBudgetMapping[];
    }) {
        if (!params.title?.trim()) throw new BadRequestError("Judul rencana belanja wajib diisi.");
        const id = `shp_${ulid()}`;
        const pk = params.periodKey || resolveActivePaydayCycle().cycle_key;
        await accountingDb.insert(moneyWeeklyShoppingPlans).values({
            id,
            familyCode: params.familyCode,
            userId: params.userId,
            periodKey: pk,
            weekLabel: params.weekLabel?.trim() || "Minggu Ini",
            title: params.title.trim(),
            itemsJson: params.items ?? [],
            budgetMappingsJson: params.budgetMappings ?? [],
        });
        return { id, period_key: pk };
    },

    async updatePlan(
        id: string,
        familyCode: string,
        patch: {
            title?: string;
            week_label?: string;
            items?: ShoppingItemEntry[];
            budget_mappings?: ShoppingBudgetMapping[];
        },
    ) {
        const [existing] = await accountingDb
            .select()
            .from(moneyWeeklyShoppingPlans)
            .where(
                and(
                    eq(moneyWeeklyShoppingPlans.id, id),
                    eq(moneyWeeklyShoppingPlans.familyCode, familyCode),
                ),
            );
        if (!existing) throw new NotFoundError("Rencana belanja tidak ditemukan.");

        await accountingDb
            .update(moneyWeeklyShoppingPlans)
            .set({
                ...(patch.title !== undefined ? { title: patch.title.trim() } : {}),
                ...(patch.week_label !== undefined ? { weekLabel: patch.week_label.trim() } : {}),
                ...(patch.items !== undefined ? { itemsJson: patch.items } : {}),
                ...(patch.budget_mappings !== undefined
                    ? { budgetMappingsJson: patch.budget_mappings }
                    : {}),
                modifiedOn: new Date(),
            })
            .where(eq(moneyWeeklyShoppingPlans.id, id));

        return { id, updated: true };
    },

    async deletePlan(id: string, familyCode: string) {
        await accountingDb
            .delete(moneyWeeklyShoppingPlans)
            .where(
                and(
                    eq(moneyWeeklyShoppingPlans.id, id),
                    eq(moneyWeeklyShoppingPlans.familyCode, familyCode),
                ),
            );
        return { id, deleted: true };
    },
};
