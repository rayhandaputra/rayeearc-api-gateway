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
                    total_spending: p.summary.total_spending,
                    internal_allowance_in: p.summary.internal_allowance_in,
                    internal_allowance_out: p.summary.internal_allowance_out,
                };
            }),
        );

        const topBudgets = dash.coas
            .filter((c) => c.type === "EXPENSE" && !c.parent_id && c.effective_budget > 0)
            .slice(0, 6)
            .map((c) => ({
                id: c.id,
                name: c.name,
                color_hex: c.color_hex,
                spent: c.actual_spent ?? 0,
                budget: c.effective_budget,
                holder_label: c.fund_holder_label ?? "Keluarga",
            }));

        return {
            family_code: params.familyCode,
            mode: params.mode,
            active_user_id: params.userId ?? null,
            period: dash.period,
            summary: dash.summary,
            hot_money: dash.hot_money,
            actors: [
                {
                    id: "FAMILY",
                    name: "Keluarga",
                    member_label: "Konsolidasi 1 Keluarga",
                    wallet_balance: dash.summary.total_liquid_assets,
                    safe_to_spend: dash.summary.safe_to_spend,
                    total_spending: dash.summary.total_spending,
                    internal_allowance_in: 0,
                    internal_allowance_out: 0,
                },
                ...memberSummaries,
            ],
            budget_allocations: topBudgets,
            active_bills: dash.active_bills_and_installments.slice(0, 6),
        };
    },
};
