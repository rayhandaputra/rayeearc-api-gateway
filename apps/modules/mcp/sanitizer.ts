import type { categoryService } from "../glow-money/category.service";
import type { creditCardService } from "../glow-money/credit-card.service";
import type { dashboardService } from "../glow-money/dashboard.service";
import type { openingBalanceService } from "../glow-money/opening-balance.service";
import type { salaryService } from "../glow-money/salary.service";
import type { transactionService } from "../glow-money/transaction.service";
import type { userService } from "../glow-money/user.service";

type DashboardResult = Awaited<ReturnType<typeof dashboardService.getDashboard>>;
type CategoriesResult = Awaited<ReturnType<typeof categoryService.listCategories>>;
type BillsResult = Awaited<ReturnType<typeof transactionService.getBills>>;
type SalaryTimelineResult = Awaited<ReturnType<typeof salaryService.getTimeline>>;
type OpeningBalanceResult = Awaited<ReturnType<typeof openingBalanceService.getPreview>>;
type HotMoneyResult = Awaited<ReturnType<typeof creditCardService.getHotMoneySummary>>;
type FamilyMembersResult = Awaited<ReturnType<typeof userService.listUsersWithResponsibilities>>;

export function sanitizeDashboard(data: DashboardResult) {
    return {
        has_opening_balance: data.has_opening_balance,
        period: {
            year: data.period.year,
            month: data.period.month,
            period_key: data.period.period_key,
            cycle_label: data.period.cycle_label,
            start_date: data.period.start_date,
            end_date: data.period.end_date,
            view: data.period.view,
        },
        scope: {
            mode: data.scope.mode,
            user_id: data.scope.user_id,
        },
        salary: {
            period_key: data.salary.period_key,
            status: data.salary.status,
            amount: data.salary.amount,
            payday: data.salary.payday,
            delta_from_prev_year: data.salary.delta_from_prev_year,
            label: "label" in data.salary ? data.salary.label : undefined,
        },
        formula: data.formula
            ? {
                  kas_dan_bank: data.formula.kas_dan_bank,
                  tabungan_non_belanja: data.formula.tabungan_non_belanja,
                  total_aset: data.formula.total_aset,
                  tagihan_belum_dibayar: data.formula.tagihan_belum_dibayar,
                  utang_cc_belum_dilunasi: data.formula.utang_cc_belum_dilunasi,
                  total_liabilitas: data.formula.total_liabilitas,
                  sisa_anggaran: data.formula.sisa_anggaran,
                  dana_kantong: data.formula.dana_kantong,
                  dana_aman: data.formula.dana_aman,
                  pemasukan_belum_diterima: data.formula.pemasukan_belum_diterima,
                  proyeksi_sisa: data.formula.proyeksi_sisa,
                  kekayaan_bersih: data.formula.kekayaan_bersih,
                  total_pos_bersama: data.formula.total_pos_bersama,
              }
            : null,
        projection: data.projection
            ? {
                  period_key: data.projection.period_key,
                  projected_fixed_income: data.projection.projected_fixed_income,
                  planned_expense_budget: data.projection.planned_expense_budget,
                  planned_bills_and_installments: data.projection.planned_bills_and_installments,
                  planned_savings_allocation: data.projection.planned_savings_allocation,
                  planned_transfer_net: data.projection.planned_transfer_net,
                  projected_net_surplus: data.projection.projected_net_surplus,
              }
            : null,
        summary: {
            safe_to_spend: data.summary.safe_to_spend,
            actual_income: data.summary.actual_income,
            projected_income: data.summary.projected_income,
            total_income: data.summary.total_income,
            total_spending: data.summary.total_spending,
            total_bills: data.summary.total_bills,
            total_installments: data.summary.total_installments,
            total_savings_transferred: data.summary.total_savings_transferred,
            total_liquid_assets: data.summary.total_liquid_assets,
            total_savings_balance: data.summary.total_savings_balance,
            total_remaining_debt: data.summary.total_remaining_debt,
            total_external_debt: data.summary.total_external_debt,
            total_all_debt: data.summary.total_all_debt,
            total_expense_budget: data.summary.total_expense_budget,
            total_savings_target: data.summary.total_savings_target,
            total_monthly_commitment: data.summary.total_monthly_commitment,
            remaining_after_commitment: data.summary.remaining_after_commitment,
            net_worth: data.summary.net_worth,
        },
        hot_money: sanitizeHotMoney(data.hot_money),
        member_cards: (data.member_cards ?? []).map((m) => ({
            id: m.id,
            name: m.name,
            member_label: m.member_label,
            total_liquid_assets: m.total_liquid_assets,
            total_expense_budget: m.total_expense_budget,
            safe_to_spend: m.safe_to_spend,
        })),
        active_bills_and_installments: (data.active_bills_and_installments ?? []).map((b) => ({
            id: b.id,
            kind: b.kind,
            title: b.title,
            amount: b.amount,
            principal_per_month: b.principal_per_month ?? null,
            interest_per_month: b.interest_per_month ?? null,
            due_date: b.due_date,
            period_key: b.period_key,
            status: b.status,
            tenor: b.tenor,
        })),
        category_allocations: (data.category_allocations ?? []).map((c) => ({
            coa_id: c.coa_id,
            name: c.name,
            amount: c.amount,
        })),
        planned_transfers: (data.planned_transfers ?? []).map((pt) => ({
            id: pt.id,
            title: pt.title,
            source_coa_id: pt.source_coa_id,
            target_coa_id: pt.target_coa_id,
            target_coa_name: pt.target_coa_name,
            amount: pt.amount,
            transferred_amount: pt.transferred_amount,
            status: pt.status,
        })),
    };
}

export function sanitizeCategories(rows: CategoriesResult) {
    return rows.map((c) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        type: c.type,
        parent_id: c.parent_id,
        parent_name: c.parent_name,
        is_parent: c.is_parent,
        monthly_budget: c.monthly_budget,
        effective_budget: c.effective_budget,
        actual_spent: c.actual_spent,
        remaining_budget: c.remaining_budget,
        fund_holder_user_id: c.fund_holder_user_id,
        fund_holder_name: c.fund_holder_name,
        is_family_budget: c.is_family_budget,
    }));
}

export function sanitizeBills(data: BillsResult) {
    return {
        status: data.status,
        grouped: data.grouped.map((g) => ({
            year: g.year,
            total_amount: g.total_amount,
            items: g.items.map((b) => ({
                id: b.id,
                kind: b.kind,
                title: b.title,
                amount: b.amount,
                due_date: b.due_date,
                period_key: b.period_key,
                status: b.status,
                tenor: b.tenor,
            })),
        })),
    };
}

export function sanitizeSalaryTimeline(data: SalaryTimelineResult) {
    return {
        payday: data.payday,
        schedules: data.schedules.map((s) => ({
            effective_from: s.effective_from,
            amount: s.amount,
        })),
        timeline: data.timeline.map((t) => ({
            period_key: t.period_key,
            label: t.label,
            amount: t.amount,
            source: t.source,
            status_ui: t.status_ui,
            is_transition: t.is_transition,
            delta_prev: t.delta_prev,
        })),
    };
}

export function sanitizeOpeningBalancePreview(data: OpeningBalanceResult) {
    return {
        cutoff_date: data.cutoff_date,
        note: data.note,
        active_opening_journal_id: data.active_opening_journal_id,
        accounts: data.accounts.map((a) => ({
            id: a.id,
            code: a.code,
            name: a.name,
            type: a.type,
            is_spendable_cash: a.is_spendable_cash,
            balance: a.balance,
        })),
    };
}

export function sanitizeHotMoney(data: HotMoneyResult) {
    return {
        total_limit: data.total_limit,
        used_balance: data.used_balance,
        available_limit: data.available_limit,
        next_due_date: data.next_due_date,
        billing_date: data.billing_date,
        due_date: data.due_date,
    };
}

export function sanitizeFamilyMembers(data: FamilyMembersResult) {
    return {
        period: data.period,
        members: data.members.map((m) => ({
            id: m.id,
            name: m.name,
            member_label: m.member_label,
            is_family_admin: m.is_family_admin,
            responsibilities: {
                total_liquid_assets: m.responsibilities.total_liquid_assets,
                total_expense_budget: m.responsibilities.total_expense_budget,
                total_savings_target: m.responsibilities.total_savings_target,
                total_bills_and_installments: m.responsibilities.total_bills_and_installments,
                total_spending: m.responsibilities.total_spending,
                internal_allowance_in: m.responsibilities.internal_allowance_in,
                internal_allowance_out: m.responsibilities.internal_allowance_out,
                safe_to_spend: m.responsibilities.safe_to_spend,
            },
            assigned_coas: m.assigned_coas.map((c) => ({
                id: c.id,
                code: c.code,
                name: c.name,
                type: c.type,
                monthly_budget: c.monthly_budget,
                is_family_budget: c.is_family_budget,
            })),
        })),
    };
}
