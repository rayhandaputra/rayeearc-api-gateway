import { eq } from "drizzle-orm";
import { accountingDb, accountingGroups } from "../../core/database/accounting-db";
import { ACCOUNTING_GROUP_IDS } from "./constant";
import { dashboardService } from "./dashboard.service";

export const tvService = {
    async getFamilyHealth(params: {
        familyCode: string;
        mode: "family" | "person";
        userId?: string;
        year?: number;
        month?: number;
    }) {
        const dash = await dashboardService.getDashboard(
            params.year,
            params.month,
            "month",
            params.mode,
            params.userId,
            params.familyCode,
        );

        const memberSummaries = await Promise.all(
            dash.family_members.map(async (m) => {
                const p = await dashboardService.getDashboard(
                    params.year,
                    params.month,
                    "month",
                    "person",
                    m.id,
                    params.familyCode,
                );
                return {
                    id: m.id,
                    name: m.name,
                    member_label: m.member_label,
                    wallet_balance: p.summary.total_liquid_assets,
                    safe_to_spend: p.summary.safe_to_spend,
                    total_budget: p.summary.total_expense_budget,
                    total_spending: p.summary.total_spending,
                    internal_allowance_in: p.summary.internal_allowance_in,
                    internal_allowance_out: p.summary.internal_allowance_out,
                    managed_categories: p.coas
                        .filter(
                            (c) =>
                                c.type === "EXPENSE" &&
                                !c.parent_id &&
                                !c.is_family_budget &&
                                c.fund_holder_user_id === m.id &&
                                (c.effective_budget > 0 || (c.actual_spent ?? 0) > 0),
                        )
                        .map((c) => ({
                            id: c.id,
                            name: c.name,
                            spent: c.actual_spent ?? 0,
                            budget: c.effective_budget,
                        })),
                };
            }),
        );

        const expenseCoas = dash.coas.filter((c) => c.type === "EXPENSE");
        const childrenByParent = new Map<string, typeof expenseCoas>();
        for (const c of expenseCoas) {
            if (c.parent_id) {
                const list = childrenByParent.get(c.parent_id) ?? [];
                list.push(c);
                childrenByParent.set(c.parent_id, list);
            }
        }

        const allBudgets = expenseCoas
            .filter((c) => !c.parent_id && (c.effective_budget > 0 || (c.actual_spent ?? 0) > 0))
            .map((c) => ({
                id: c.id,
                name: c.name,
                color_hex: c.color_hex,
                spent: c.actual_spent ?? 0,
                budget: c.effective_budget,
                holder_label: c.is_family_budget
                    ? "Bersama"
                    : (c.fund_holder_label ?? "Keluarga"),
                is_family_budget: c.is_family_budget,
                adjustment_amount: c.adjustment_amount ?? 0,
                adjustment_note: (c.adjustment_reasons ?? []).join("; "),
                sub_categories: (childrenByParent.get(c.id) ?? []).map((sub) => ({
                    id: sub.id,
                    name: sub.name,
                    color_hex: sub.color_hex,
                    spent: sub.actual_spent ?? 0,
                    budget: sub.effective_budget,
                    holder_label: sub.is_family_budget
                        ? "Bersama"
                        : (sub.fund_holder_label ?? "Keluarga"),
                })),
            }));

        const [debtGroup] = await accountingDb
            .select()
            .from(accountingGroups)
            .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.INTERNAL_DEBT));
        const planByLoanId = new Map(
            (debtGroup?.meta?.installments ?? []).map((p) => [p.loan_journal_id, p]),
        );

        const memberLabelById = new Map(
            dash.family_members.map((m) => [m.id, m.member_label || m.name]),
        );

        const enrichedBills = dash.active_bills_and_installments.map((b) => {
            const plan = b.loan_journal_id ? planByLoanId.get(b.loan_journal_id) : undefined;
            const holderUserId = b.holder_user_id ?? plan?.holder_user_id ?? null;
            const holderLabel = holderUserId
                ? (memberLabelById.get(holderUserId) ?? "Anggota")
                : "Keluarga";
            if (!plan) {
                return {
                    ...b,
                    holder_user_id: holderUserId,
                    holder_label: holderLabel,
                    bill_type: b.bill_type ?? "REGULAR",
                    schedule_rows: [
                        {
                            index: 1,
                            tenor: 1,
                            period_key: b.period_key,
                            due_date: b.due_date,
                            amount: b.amount,
                            is_paid: b.status !== "unpaid",
                        },
                    ],
                };
            }
            const paidSet = new Set(plan.paid_periods ?? []);
            const dueDayStr = String(Math.min(28, plan.due_day ?? 28)).padStart(2, "0");
            return {
                ...b,
                holder_user_id: holderUserId,
                holder_label: holderLabel,
                bill_type: "INSTALLMENT" as const,
                tenor: plan.tenor,
                schedule_rows: plan.schedule.map((pk, idx) => ({
                    index: idx + 1,
                    tenor: plan.tenor,
                    period_key: pk,
                    due_date: `${pk}-${dueDayStr}`,
                    amount: plan.per_month,
                    is_paid: paidSet.has(pk),
                })),
            };
        });

        return {
            family_code: params.familyCode,
            mode: params.mode,
            active_user_id: params.userId ?? null,
            period: dash.period,
            salary: dash.salary,
            projection: dash.projection,
            summary: dash.summary,
            hot_money: dash.hot_money,
            actors: [
                {
                    id: "FAMILY",
                    name: "Keluarga",
                    member_label: "Konsolidasi 1 Keluarga",
                    wallet_balance: dash.summary.total_liquid_assets,
                    safe_to_spend: dash.summary.safe_to_spend,
                    total_budget: dash.summary.total_expense_budget,
                    total_spending: dash.summary.total_spending,
                    internal_allowance_in: 0,
                    internal_allowance_out: 0,
                    managed_categories: allBudgets
                        .filter((b) => b.is_family_budget)
                        .map((b) => ({
                            id: b.id,
                            name: b.name,
                            spent: b.spent,
                            budget: b.budget,
                        })),
                },
                ...memberSummaries,
            ],
            budget_allocations: allBudgets,
            active_bills: enrichedBills,
        };
    },
};
