import { and, desc, eq, gte, inArray, lte, ne, or, sql } from "drizzle-orm";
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
import { incomeService } from "./income.service";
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

        // 3. Load COAs (with recursive budget metadata), Family Members, Groups, All-time Asset/Debt balances, Period Ledger, and Income Control Plans
        const [coas, categoryBudgets, familyMembers, groups, balanceRows, periodRows, recentJournals, allowanceCycleRows, activeOpeningRows, incomeControl] =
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
                    .innerJoin(
                        accountingLedgerJournals,
                        eq(accountingLedgerJournals.id, accountingLedgerMutations.journalId),
                    )
                    .where(eq(accountingLedgerJournals.isPreCutoff, false))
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
                    .where(
                        and(
                            eq(accountingLedgerJournals.isReversed, false),
                            ne(accountingLedgerJournals.referenceType, "REVERSAL"),
                            or(
                                and(
                                    inArray(accountingLedgerJournals.referenceType, ["AUTO_SALARY", "MANUAL_EXPENSE"]),
                                    eq(accountingLedgerJournals.periodKey, periodKey),
                                ),
                                and(
                                    ne(accountingLedgerJournals.referenceType, "AUTO_SALARY"),
                                    ne(accountingLedgerJournals.referenceType, "MANUAL_EXPENSE"),
                                    gte(accountingLedgerJournals.journalDate, activeCycle.start_date),
                                    lte(accountingLedgerJournals.journalDate, activeCycle.end_date),
                                ),
                            ),
                        ),
                    )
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
                    .where(
                        and(
                            eq(accountingLedgerJournals.isReversed, false),
                            ne(accountingLedgerJournals.referenceType, "REVERSAL"),
                            or(
                                eq(accountingLedgerJournals.periodKey, periodKey),
                                and(
                                    gte(accountingLedgerJournals.journalDate, activeCycle.start_date),
                                    lte(accountingLedgerJournals.journalDate, activeCycle.end_date),
                                ),
                            ),
                        ),
                    )
                    .orderBy(desc(accountingLedgerJournals.journalDate), desc(accountingLedgerJournals.createdOn))
                    .limit(20),
                accountingDb
                    .select({
                        coaId: accountingLedgerMutations.coaId,
                        debit: accountingLedgerMutations.debit,
                    })
                    .from(accountingLedgerJournals)
                    .innerJoin(
                        accountingLedgerMutations,
                        eq(accountingLedgerMutations.journalId, accountingLedgerJournals.id),
                    )
                    .where(
                        and(
                            eq(accountingLedgerJournals.referenceType, "INTERNAL_ALLOWANCE"),
                            eq(accountingLedgerJournals.isReversed, false),
                            gte(accountingLedgerJournals.journalDate, activeCycle.start_date),
                            lte(accountingLedgerJournals.journalDate, activeCycle.end_date),
                        ),
                    ),
                accountingDb
                    .select({ id: accountingLedgerJournals.id })
                    .from(accountingLedgerJournals)
                    .where(
                        and(
                            eq(accountingLedgerJournals.referenceType, "OPENING_BALANCE"),
                            eq(accountingLedgerJournals.isReversed, false),
                        ),
                    )
                    .limit(1),
                incomeService.getIncomeControl({
                    familyCode,
                    year: targetYear,
                    month: targetMonth,
                    scope,
                    userId,
                }),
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

        // Aggregate all unreceived PROJECTED/PARTIAL relational income plans (salary + recurring + one-off)
        const actualIncome = periodPostedIncome + internalAllowanceIn;
        const projectedPlans = (incomeControl?.plans ?? []).filter(
            (p) => (p.status === "PROJECTED" || p.status === "PARTIAL") && p.remaining_amount > 0,
        );
        let projectedFixedIncome = projectedPlans.reduce((sum, p) => sum + p.remaining_amount, 0);
        for (const p of projectedPlans) {
            const label = `${p.title} (Proyeksi)`;
            incomeBreakdownMap.set(label, (incomeBreakdownMap.get(label) ?? 0) + p.remaining_amount);
        }
        // Fallback if no relational plan exists yet for legacy salary schedule
        if (projectedPlans.length === 0 && salary.status === "PROJECTED" && salary.amount > 0) {
            const payrollHolder = coaMap.get(ACCOUNTING_COA_IDS.BANK_PAYROLL)?.fundHolderUserId;
            const includeSalaryProjection = !isPersonScope || payrollHolder === userId;
            if (includeSalaryProjection) {
                projectedFixedIncome = salary.amount;
                const salaryCoaName =
                    coaMap.get(ACCOUNTING_COA_IDS.SALARY_PKWTT)?.name ?? "Gaji Tetap (PKWTT)";
                incomeBreakdownMap.set(`${salaryCoaName} (Proyeksi)`, projectedFixedIncome);
            }
        }
        const totalIncome = actualIncome + projectedFixedIncome;

        // Unpaid bills & installments in this period
        const billsGroup = groups.find((g) => g.id === ACCOUNTING_GROUP_IDS.EXPENSE_BILLS);
        const debtGroup = groups.find((g) => g.id === ACCOUNTING_GROUP_IDS.INTERNAL_DEBT);

        const activeBills: Array<{
            id: string;
            kind: "BILL" | "INSTALLMENT";
            bill_type?: "REGULAR" | "ARREARS";
            payment_type: "BILL_PAYMENT" | "DEBT_INSTALLMENT";
            title: string;
            amount: number;
            original_amount?: number;
            paid_amount?: number;
            overpaid_amount?: number;
            due_date: string;
            period_key: string;
            status: "unpaid";
            loan_journal_id?: string;
            coa_id?: string | null;
            holder_user_id?: string | null;
            executor_user_id?: string | null;
            note?: string | null;
            tenor?: number;
            start_period?: string;
            end_period?: string;
            due_day?: number;
        }> = [];

        const hiddenMemberIds = billsGroup?.meta?.hidden_member_ids ?? [];
        const hiddenMemberSet = new Set<string>(hiddenMemberIds);
        const isEntryHidden = (isHidden?: boolean, holderId?: string | null) =>
            Boolean(isHidden || (holderId && hiddenMemberSet.has(holderId)));

        let hiddenBillsCount = 0;
        let hiddenBillsTotal = 0;

        let unpaidBillsTotal = 0;
        for (const b of billsGroup?.meta.bills ?? []) {
            if (isPersonScope && b.holder_user_id !== userId) continue;
            if (b.due_date >= activeCycle.start_date && b.due_date <= activeCycle.end_date) {
                if (isEntryHidden(b.is_hidden, b.holder_user_id)) {
                    hiddenBillsCount += 1;
                    hiddenBillsTotal += b.amount;
                    continue;
                }
                // Proyeksi keluarga hanya menghitung tagihan milik keluarga (!holder_user_id)
                if (isPersonScope || !b.holder_user_id) {
                    unpaidBillsTotal += b.amount;
                }
                activeBills.push({
                    id: b.id,
                    kind: "BILL",
                    bill_type: b.bill_type ?? "REGULAR",
                    payment_type: "BILL_PAYMENT",
                    title: b.title,
                    amount: b.amount,
                    original_amount: b.original_amount ?? b.amount,
                    paid_amount: b.paid_amount ?? 0,
                    overpaid_amount: Math.max(0, (b.paid_amount ?? 0) - (b.original_amount ?? b.amount)),
                    due_date: b.due_date,
                    period_key: b.period_key,
                    status: "unpaid",
                    coa_id: b.coa_id,
                    holder_user_id: b.holder_user_id ?? null,
                    executor_user_id: b.executor_user_id ?? null,
                    note: b.note ?? null,
                });
            }
        }

        let unpaidInstallmentsTotal = 0;
        let totalExternalDebt = 0;
        for (const plan of debtGroup?.meta.installments ?? []) {
            if (isPersonScope && plan.holder_user_id !== userId) continue;
            const entryHidden = isEntryHidden(plan.is_hidden, plan.holder_user_id);
            const paidSet = new Set(plan.paid_periods ?? []);
            const unpaidCount = plan.schedule.filter((pk) => !paidSet.has(pk)).length;
            if (plan.kind === "EXTERNAL_INSTALLMENT" && !entryHidden) {
                totalExternalDebt += unpaidCount * plan.per_month;
            }
            const dueDayStr = String(Math.min(28, plan.due_day ?? 28)).padStart(2, "0");
            const isExternal = plan.kind === "EXTERNAL_INSTALLMENT";
            for (let idx = 0; idx < plan.schedule.length; idx++) {
                const pk = plan.schedule[idx];
                if (paidSet.has(pk)) continue;
                const dueDate = `${pk}-${dueDayStr}`;
                if (dueDate >= activeCycle.start_date && dueDate <= activeCycle.end_date) {
                    if (entryHidden) {
                        hiddenBillsCount += 1;
                        hiddenBillsTotal += plan.per_month;
                        continue;
                    }
                    if (isPersonScope || !plan.holder_user_id) {
                        unpaidInstallmentsTotal += plan.per_month;
                    }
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
                        holder_user_id: plan.holder_user_id ?? null,
                        executor_user_id: plan.executor_user_id ?? null,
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
                    (!isPersonScope || (c.fund_holder_user_id === userId && !c.is_family_budget)),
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
                    (!isPersonScope || (c.fund_holder_user_id === userId && !c.is_family_budget)),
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
            if (row.debit > 0) {
                const prev = journalDebitMap.get(row.journalId);
                if (prev) {
                    prev.amount += row.debit;
                } else {
                    journalDebitMap.set(row.journalId, { amount: row.debit, coaName: coa.name });
                }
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
                    const mFormulaInput = await formulaService.getCycleAccountBalances({
                        cycle: activeCycle,
                        scope: "person",
                        userId: m.id,
                    });
                    const mFormula = computeFormulaMetrics({
                        ...mFormulaInput,
                        unreceivedProjectedIncome: 0,
                    });
                    const mBudget = categoryBudgets
                        .filter(
                            (c) =>
                                c.type === "EXPENSE" &&
                                !c.parent_id &&
                                c.fund_holder_user_id === m.id &&
                                !c.is_family_budget,
                        )
                        .reduce((s, c) => s + c.effective_budget, 0);

                    return {
                        id: m.id,
                        name: m.name,
                        member_label: m.member_label,
                        total_liquid_assets: mFormula.kas_dan_bank,
                        total_expense_budget: mBudget,
                        safe_to_spend: salary.status === "PRE_RECORDING" ? 0 : mFormula.dana_aman,
                    };
                }),
            );
        }

        const allowanceByTarget = new Map<string, number>();
        for (const row of allowanceCycleRows) {
            if (row.debit > 0) {
                allowanceByTarget.set(row.coaId, (allowanceByTarget.get(row.coaId) ?? 0) + row.debit);
            }
        }
        const liquidGroup = groups.find((g) => g.id === ACCOUNTING_GROUP_IDS.LIQUID_ASSETS);
        const plannedTransfers = (liquidGroup?.meta?.planned_transfers ?? []).map((pt) => {
            const transferredAmount = allowanceByTarget.get(pt.target_coa_id) ?? 0;
            return {
                id: pt.id,
                title: pt.title,
                source_coa_id: pt.source_coa_id,
                target_coa_id: pt.target_coa_id,
                target_coa_name: coaMap.get(pt.target_coa_id)?.name ?? pt.target_coa_id,
                amount: pt.amount,
                transferred_amount: transferredAmount,
                status:
                    transferredAmount >= pt.amount
                        ? ("sudah ditransfer" as const)
                        : ("belum ditransfer" as const),
            };
        });

        let plannedTransferNet = 0;
        if (isPersonScope && userId) {
            for (const pt of plannedTransfers) {
                const remaining = Math.max(0, pt.amount - pt.transferred_amount);
                if (remaining <= 0) continue;
                if (coaMap.get(pt.source_coa_id)?.fundHolderUserId === userId) {
                    plannedTransferNet -= remaining;
                }
                if (coaMap.get(pt.target_coa_id)?.fundHolderUserId === userId) {
                    plannedTransferNet += remaining;
                }
            }
        }

        const unifiedProjectedNetSurplus = formula.proyeksi_sisa + plannedTransferNet;
        const unifiedFormula =
            salary.status === "PRE_RECORDING"
                ? null
                : { ...formula, proyeksi_sisa: unifiedProjectedNetSurplus };

        return {
            has_opening_balance: activeOpeningRows.length > 0,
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
            formula: unifiedFormula,
            projection:
                salary.status === "PRE_RECORDING"
                    ? null
                    : {
                          period_key: periodKey,
                          projected_fixed_income: includeSalaryProjection ? salary.amount : 0,
                          planned_expense_budget: totalExpenseBudget,
                          planned_bills_and_installments: formula.tagihan_belum_dibayar,
                          planned_savings_allocation: formula.dana_kantong,
                          planned_transfer_net: plannedTransferNet,
                          projected_net_surplus: unifiedProjectedNetSurplus,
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
                remaining_after_commitment:
                    salary.status === "PRE_RECORDING" ? 0 : unifiedProjectedNetSurplus,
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
            hidden_bills_summary: {
                hidden_count: hiddenBillsCount,
                hidden_total: hiddenBillsTotal,
                hidden_member_ids: hiddenMemberIds,
            },
            category_allocations: [...categoryAllocMap.values()].sort(
                (a, b) => b.amount - a.amount,
            ),
            recent_transactions: recentTransactions,
            planned_transfers: plannedTransfers,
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
                adjustment_amount: c.adjustment_amount,
                adjustment_reasons: c.adjustment_reasons,
                budget_schedule: c.budget_schedule,
                balance:
                    c.type === "ASSET"
                        ? (balanceMap.get(c.id)?.debit ?? 0) - (balanceMap.get(c.id)?.credit ?? 0)
                        : undefined,
            })),
        };
    },
};
