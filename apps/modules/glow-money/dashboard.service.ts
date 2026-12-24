import { desc, eq, inArray, sql } from "drizzle-orm";
import {
    accountingCoas,
    accountingDb,
    accountingGroups,
    accountingLedgerJournals,
    accountingLedgerMutations,
} from "../../core/database/accounting-db";
import { ACCOUNTING_COA_IDS, ACCOUNTING_GROUP_IDS } from "./constant";
import { categoryService } from "./category.service";
import { creditCardService } from "./credit-card.service";
import { computeFormulaMetrics, formulaService, resolveActivePaydayCycle, resolvePaydayCycle } from "./formula.service";
import { formatPeriodKey } from "./ledger.helper";
import { salaryService } from "./salary.service";

export const dashboardService = {
    async getDashboard(
        year?: number,
        month?: number,
        view: "month" | "week" = "month",
        scope: "family" | "person" = "family",
        userId?: string,
        familyCode = "FAM_RAYHAN",
    ) {
        const activeCycle =
            year && month ? resolvePaydayCycle(year, month) : resolveActivePaydayCycle();
        const targetYear = activeCycle.year;
        const targetMonth = activeCycle.month;
        const periodKey = activeCycle.cycle_key;

        // 1. Lazy auto-post or project PKWTT salary
        const salary = await salaryService.ensureSalaryPosted(targetYear, targetMonth);

        // 2. Hot Money (Credit Card) strictly separated
        const hotMoney = await creditCardService.getHotMoneySummary();

        // 3. Load COAs (with recursive budget metadata), Family Members, Groups, All-time Asset/Debt balances, and Period Ledger
        const [coas, categoryBudgets, familyMembers, groups, balanceRows, periodRows, recentJournals] =
            await Promise.all([
                accountingDb
                    .select()
                    .from(accountingCoas)
                    .where(eq(accountingCoas.isActive, true)),
                categoryService.listCategories({ year: targetYear, month: targetMonth }),
                import("./auth.service").then((m) => m.authService.listFamilyMembers(familyCode)),
                accountingDb.select().from(accountingGroups),
                accountingDb
                    .select({
                        coaId: accountingLedgerMutations.coaId,
                        debit: sql<number>`COALESCE(SUM(${accountingLedgerMutations.debit}), 0)::bigint`,
                        credit: sql<number>`COALESCE(SUM(${accountingLedgerMutations.credit}), 0)::bigint`,
                    })
                    .from(accountingLedgerMutations)
                    .groupBy(accountingLedgerMutations.coaId),
                accountingDb
                    .select({
                        journalId: accountingLedgerJournals.id,
                        journalDate: accountingLedgerJournals.journalDate,
                        referenceType: accountingLedgerJournals.referenceType,
                        description: accountingLedgerJournals.description,
                        recordedBy: accountingLedgerJournals.recordedBy,
                        coaId: accountingLedgerMutations.coaId,
                        debit: accountingLedgerMutations.debit,
                        credit: accountingLedgerMutations.credit,
                    })
                    .from(accountingLedgerJournals)
                    .innerJoin(
                        accountingLedgerMutations,
                        eq(accountingLedgerMutations.journalId, accountingLedgerJournals.id),
                    )
                    .where(eq(accountingLedgerJournals.periodKey, periodKey))
                    .orderBy(desc(accountingLedgerJournals.journalDate), desc(accountingLedgerJournals.createdOn)),
                accountingDb
                    .select({
                        id: accountingLedgerJournals.id,
                        journalDate: accountingLedgerJournals.journalDate,
                        referenceType: accountingLedgerJournals.referenceType,
                        description: accountingLedgerJournals.description,
                        recordedBy: accountingLedgerJournals.recordedBy,
                    })
                    .from(accountingLedgerJournals)
                    .where(eq(accountingLedgerJournals.periodKey, periodKey))
                    .orderBy(desc(accountingLedgerJournals.journalDate), desc(accountingLedgerJournals.createdOn))
                    .limit(20),
            ]);

        const isPersonScope = scope === "person" && Boolean(userId);
        const coaMap = new Map(coas.map((c) => [c.id, c]));
        const isCoaInScope = (coaId: string) => {
            if (!isPersonScope) return true;
            const c = coaMap.get(coaId);
            if (!c) return false;
            return c.fundHolderUserId === userId;
        };
        const allocatedPocketIds = new Set(
            categoryBudgets
                .filter(
                    (c) =>
                        c.type === "ASSET" &&
                        (c.effective_budget > 0 || c.id === ACCOUNTING_COA_IDS.SAVINGS_FAMILY),
                )
                .map((c) => c.id),
        );
        const balanceMap = new Map<string, { debit: number; credit: number }>();
        for (const b of balanceRows) {
            balanceMap.set(b.coaId, { debit: Number(b.debit), credit: Number(b.credit) });
        }

        // All-time Net Worth & Savings & Internal Debt
        let totalAssetBalance = 0;
        for (const c of coas) {
            if (c.type === "ASSET" && (!isPersonScope || c.fundHolderUserId === userId)) {
                const bal = balanceMap.get(c.id);
                totalAssetBalance += (bal?.debit ?? 0) - (bal?.credit ?? 0);
            }
        }
        const savingsBalRow = balanceMap.get(ACCOUNTING_COA_IDS.SAVINGS_FAMILY);
        const totalSavingsBalance = (savingsBalRow?.debit ?? 0) - (savingsBalRow?.credit ?? 0);

        const debtBalRow = balanceMap.get(ACCOUNTING_COA_IDS.DEBT_TO_SAVINGS);
        const totalRemainingDebt = Math.max(
            0,
            (debtBalRow?.credit ?? 0) - (debtBalRow?.debit ?? 0),
        );

        // Net Worth = SUM(ASSET) - SUM(LIABILITY used: internal debt + CC used_balance)
        // Hot Money available_credit_limit is NEVER included.
        const includeCcInNetWorth = !isPersonScope || isCoaInScope(ACCOUNTING_COA_IDS.CREDIT_CARD);
        const netWorth =
            totalAssetBalance -
            ((isPersonScope ? 0 : totalRemainingDebt) +
                (includeCcInNetWorth ? hotMoney.used_balance : 0));

        // Period Income & Spending & Category Breakdown
        const incomeBreakdownMap = new Map<string, number>();
        const categoryAllocMap = new Map<string, { coa_id: string; name: string; amount: number }>();

        let periodPostedIncome = 0;
        let periodSpending = 0;
        let periodPaidBills = 0;
        let periodPaidInstallments = 0;
        let periodSavingsTransferred = 0;
        let internalAllowanceIn = 0;
        let internalAllowanceOut = 0;

        for (const row of periodRows) {
            const coa = coaMap.get(row.coaId);
            if (!coa) continue;

            // Internal Allowance (Nafkah): cancels out at family level, affects personal Safe-to-Spend
            if (row.referenceType === "INTERNAL_ALLOWANCE") {
                if (isPersonScope && coa.fundHolderUserId === userId) {
                    if (row.debit > 0) {
                        internalAllowanceIn += row.debit;
                        incomeBreakdownMap.set(
                            "Dana Masuk Internal (Nafkah)",
                            (incomeBreakdownMap.get("Dana Masuk Internal (Nafkah)") ?? 0) + row.debit,
                        );
                    }
                    if (row.credit > 0) {
                        internalAllowanceOut += row.credit;
                    }
                }
                continue;
            }

            if (isPersonScope && !isCoaInScope(row.coaId)) continue;

            if (coa.type === "INCOME" && row.credit > 0) {
                periodPostedIncome += row.credit;
                incomeBreakdownMap.set(
                    coa.name,
                    (incomeBreakdownMap.get(coa.name) ?? 0) + row.credit,
                );
            }

            if (coa.type === "EXPENSE" && row.debit > 0) {
                if (row.referenceType === "BILL_PAYMENT") {
                    periodPaidBills += row.debit;
                } else {
                    periodSpending += row.debit;
                }
                const prev = categoryAllocMap.get(coa.id) ?? {
                    coa_id: coa.id,
                    name: coa.name,
                    amount: 0,
                };
                prev.amount += row.debit;
                categoryAllocMap.set(coa.id, prev);
            }

            if (
                row.referenceType === "DEBT_INSTALLMENT" &&
                row.coaId === ACCOUNTING_COA_IDS.SAVINGS_FAMILY &&
                row.debit > 0
            ) {
                periodPaidInstallments += row.debit;
            }

            if (
                row.referenceType === "SAVINGS_TRANSFER" &&
                row.debit > 0 &&
                allocatedPocketIds.has(row.coaId)
            ) {
                periodSavingsTransferred += row.debit;
            }
        }

        // If PKWTT salary is PROJECTED (before 28th), track separately from actual posted income
        const payrollHolder = coaMap.get(ACCOUNTING_COA_IDS.BANK_PAYROLL)?.fundHolderUserId;
        const includeSalaryProjection = !isPersonScope || payrollHolder === userId;
        const actualIncome = periodPostedIncome + internalAllowanceIn;
        const projectedFixedIncome =
            includeSalaryProjection && salary.status === "PROJECTED" ? salary.amount : 0;
        const totalIncome = actualIncome + projectedFixedIncome;
        if (projectedFixedIncome > 0) {
            const salaryCoaName =
                coaMap.get(ACCOUNTING_COA_IDS.SALARY_PKWTT)?.name ?? "Gaji Tetap (PKWTT)";
            incomeBreakdownMap.set(`${salaryCoaName} (Proyeksi)`, projectedFixedIncome);
        }

        // Unpaid bills & installments in this period
        const billsGroup = groups.find((g) => g.id === ACCOUNTING_GROUP_IDS.EXPENSE_BILLS);
        const debtGroup = groups.find((g) => g.id === ACCOUNTING_GROUP_IDS.INTERNAL_DEBT);

        const activeBills: Array<{
            id: string;
            kind: "BILL" | "INSTALLMENT";
            payment_type: "BILL_PAYMENT" | "DEBT_INSTALLMENT";
            title: string;
            amount: number;
            due_date: string;
            period_key: string;
            status: "unpaid";
            loan_journal_id?: string;
            coa_id?: string | null;
            tenor?: number;
            start_period?: string;
            end_period?: string;
            due_day?: number;
        }> = [];

        let unpaidBillsTotal = 0;
        for (const b of billsGroup?.meta.bills ?? []) {
            if (b.due_date >= activeCycle.start_date && b.due_date <= activeCycle.end_date) {
                unpaidBillsTotal += b.amount;
                activeBills.push({
                    id: b.id,
                    kind: "BILL",
                    payment_type: "BILL_PAYMENT",
                    title: b.title,
                    amount: b.amount,
                    due_date: b.due_date,
                    period_key: b.period_key,
                    status: "unpaid",
                    coa_id: b.coa_id,
                });
            }
        }

        let unpaidInstallmentsTotal = 0;
        let totalExternalDebt = 0;
        for (const plan of debtGroup?.meta.installments ?? []) {
            const paidSet = new Set(plan.paid_periods ?? []);
            const unpaidCount = plan.schedule.filter((pk) => !paidSet.has(pk)).length;
            if (plan.kind === "EXTERNAL_INSTALLMENT") {
                totalExternalDebt += unpaidCount * plan.per_month;
            }
            const dueDayStr = String(Math.min(28, plan.due_day ?? 28)).padStart(2, "0");
            const isExternal = plan.kind === "EXTERNAL_INSTALLMENT";
            for (let idx = 0; idx < plan.schedule.length; idx++) {
                const pk = plan.schedule[idx];
                if (paidSet.has(pk)) continue;
                const dueDate = `${pk}-${dueDayStr}`;
                if (dueDate >= activeCycle.start_date && dueDate <= activeCycle.end_date) {
                    unpaidInstallmentsTotal += plan.per_month;
                    activeBills.push({
                        id: `${plan.loan_journal_id}:${pk}`,
                        kind: "INSTALLMENT",
                        installment_kind: plan.kind,
                        payment_type: isExternal ? "BILL_PAYMENT" : "DEBT_INSTALLMENT",
                        title: `${plan.title} (${idx + 1}/${plan.tenor})`,
                        amount: plan.per_month,
                        principal_per_month: plan.principal_per_month ?? null,
                        interest_per_month: plan.interest_per_month ?? null,
                        due_date: dueDate,
                        period_key: pk,
                        status: "unpaid",
                        loan_journal_id: plan.loan_journal_id,
                        coa_id: plan.coa_id ?? null,
                        tenor: plan.tenor,
                        start_period: plan.schedule[0],
                        end_period: plan.schedule[plan.schedule.length - 1],
                        due_day: plan.due_day ?? 28,
                    });
                }
            }
        }

        const totalExpenseBudget = categoryBudgets
            .filter(
                (c) =>
                    c.type === "EXPENSE" &&
                    !c.parent_id &&
                    (!isPersonScope || c.fund_holder_user_id === userId),
            )
            .reduce((sum, c) => sum + c.effective_budget, 0);

        const totalBills = unpaidBillsTotal + periodPaidBills;
        const totalInstallments = unpaidInstallmentsTotal + periodPaidInstallments;
        const safeToSpend =
            totalIncome -
            periodSpending -
            totalBills -
            totalInstallments -
            periodSavingsTransferred -
            internalAllowanceOut;

        const totalSavingsTarget = categoryBudgets
            .filter(
                (c) =>
                    c.type === "ASSET" &&
                    !c.parent_id &&
                    (!isPersonScope || c.fund_holder_user_id === userId),
            )
            .reduce((sum, c) => sum + c.effective_budget, 0);
        const remainingSavingsTarget = Math.max(0, totalSavingsTarget - periodSavingsTransferred);
        const savingsProgressPercent =
            totalSavingsTarget > 0
                ? Math.min(100, Math.round((periodSavingsTransferred / totalSavingsTarget) * 100))
                : 0;
        const totalMonthlyCommitment =
            totalExpenseBudget + totalBills + totalInstallments + totalSavingsTarget;

        // Recent expenses / transactions summary
        const journalDebitMap = new Map<string, { amount: number; coaName: string }>();
        for (const row of periodRows) {
            const coa = coaMap.get(row.coaId);
            if (!coa) continue;
            if (row.debit > 0 && !journalDebitMap.has(row.journalId)) {
                journalDebitMap.set(row.journalId, { amount: row.debit, coaName: coa.name });
            }
        }

        const recentTransactions = recentJournals.map((j) => ({
            id: j.id,
            date: j.journalDate,
            reference_type: j.referenceType,
            description: j.description,
            recorded_by: j.recordedBy,
            amount: journalDebitMap.get(j.id)?.amount ?? 0,
            category_name: journalDebitMap.get(j.id)?.coaName ?? j.referenceType,
        }));

        // Single-source-of-truth formula calculation (Phase 2)
        const formulaInput = await formulaService.getCycleAccountBalances({
            cycle: activeCycle,
            scope,
            userId,
        });
        const unreceivedProjected =
            includeSalaryProjection && salary.status === "PROJECTED" ? salary.amount : 0;
        const formula = computeFormulaMetrics({
            ...formulaInput,
            unreceivedProjectedIncome: unreceivedProjected,
        });

        // Override legacy safeToSpend / netWorth with single-source formula
        const formulaSafeToSpend = formula.dana_aman;
        const formulaNetWorth = formula.kekayaan_bersih;
        // Member responsibility cards for Family Overview
        let memberCards: Array<{
            id: string;
            name: string;
            member_label: string;
            total_liquid_assets: number;
            total_expense_budget: number;
            safe_to_spend: number;
        }> = [];
        if (!isPersonScope && familyMembers.length > 0) {
            memberCards = await Promise.all(
                familyMembers.map(async (m) => {
                    const memberCoaIds = new Set(
                        coas.filter((c) => c.fundHolderUserId === m.id).map((c) => c.id),
                    );
                    let mAssets = 0;
                    for (const cid of memberCoaIds) {
                        const c = coaMap.get(cid);
                        if (c?.type === "ASSET") {
                            const b = balanceMap.get(cid);
                            mAssets += (b?.debit ?? 0) - (b?.credit ?? 0);
                        }
                    }
                    const mBudget = categoryBudgets
                        .filter((c) => c.type === "EXPENSE" && !c.parent_id && c.fund_holder_user_id === m.id)
                        .reduce((s, c) => s + c.effective_budget, 0);

                    let mIn = 0;
                    let mOut = 0;
                    let mSpend = 0;
                    for (const r of periodRows) {
                        if (!memberCoaIds.has(r.coaId)) continue;
                        const c = coaMap.get(r.coaId);
                        if (!c) continue;
                        if (r.referenceType === "INTERNAL_ALLOWANCE") {
                            if (r.debit > 0) mIn += r.debit;
                            if (r.credit > 0) mOut += r.credit;
                            continue;
                        }
                        if (c.type === "INCOME" && r.credit > 0) mIn += r.credit;
                        if (c.type === "EXPENSE" && r.debit > 0) mSpend += r.debit;
                    }
                    if (payrollHolder === m.id && salary.status === "PROJECTED") {
                        mIn += salary.amount;
                    }
                    return {
                        id: m.id,
                        name: m.name,
                        member_label: m.member_label,
                        total_liquid_assets: mAssets,
                        total_expense_budget: mBudget,
                        safe_to_spend: mIn - mSpend - mOut,
                    };
                }),
            );
        }

        return {
            period: {
                year: targetYear,
                month: targetMonth,
                period_key: periodKey,
                cycle_label: activeCycle.label,
                start_date: activeCycle.start_date,
                end_date: activeCycle.end_date,
                view,
            },
            scope: { mode: scope, user_id: userId ?? null, family_code: familyCode },
            family_members: familyMembers,
            member_cards: memberCards,
            salary,
            formula: salary.status === "PRE_RECORDING" ? null : formula,
            projection:
                salary.status === "PRE_RECORDING"
                    ? null
                    : {
                          period_key: periodKey,
                          projected_fixed_income: includeSalaryProjection ? salary.amount : 0,
                          planned_expense_budget: totalExpenseBudget,
                          planned_bills_and_installments: formula.tagihan_belum_dibayar,
                          planned_savings_allocation: formula.dana_kantong,
                          projected_net_surplus: formula.proyeksi_sisa,
                      },
            summary: {
                safe_to_spend: salary.status === "PRE_RECORDING" ? 0 : formulaSafeToSpend,
                actual_income: actualIncome,
                projected_income: projectedFixedIncome,
                total_income: totalIncome,
                total_spending: periodSpending,
                total_bills: totalBills,
                total_installments: totalInstallments,
                total_savings_transferred: periodSavingsTransferred,
                internal_allowance_in: internalAllowanceIn,
                internal_allowance_out: internalAllowanceOut,
                total_liquid_assets: formula.kas_dan_bank,
                total_savings_balance: formula.tabungan_non_belanja,
                total_remaining_debt: totalRemainingDebt,
                total_external_debt: totalExternalDebt,
                total_all_debt: formula.total_liabilitas,
                total_expense_budget: totalExpenseBudget,
                total_savings_target: totalSavingsTarget,
                total_monthly_commitment: totalMonthlyCommitment,
                remaining_after_commitment: totalIncome - totalMonthlyCommitment,
                net_worth: formulaNetWorth,
                savings_goal: {
                    target_monthly: totalSavingsTarget,
                    transferred_this_month: periodSavingsTransferred,
                    remaining_target: remainingSavingsTarget,
                    progress_percent: savingsProgressPercent,
                },
            },
            hot_money: hotMoney,
            income_breakdown: [...incomeBreakdownMap.entries()].map(([source, amount]) => ({
                source,
                amount,
            })),
            active_bills_and_installments: activeBills.sort((a, b) =>
                a.due_date.localeCompare(b.due_date),
            ),
            category_allocations: [...categoryAllocMap.values()].sort(
                (a, b) => b.amount - a.amount,
            ),
            recent_transactions: recentTransactions,
            coas: categoryBudgets.map((c) => ({
                id: c.id,
                group_id: c.group_id,
                code: c.code,
                name: c.name,
                type: c.type,
                color_hex: c.color_hex,
                parent_id: c.parent_id,
                parent_name: c.parent_name,
                is_parent: c.is_parent,
                monthly_budget: c.monthly_budget,
                effective_budget: c.effective_budget,
                actual_spent: c.actual_spent,
                fund_holder_user_id: c.fund_holder_user_id,
                fund_holder_name: c.fund_holder_name,
                fund_holder_label: c.fund_holder_label,
                is_family_budget: c.is_family_budget,
            })),
        };
    },
};
