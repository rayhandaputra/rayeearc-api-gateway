import { and, desc, eq, gte, inArray, lte } from "drizzle-orm";
import {
    accountingBudgetAdjustments,
    accountingCoas,
    accountingDb,
    accountingGroups,
    accountingIncomePlans,
    accountingLedgerJournals,
    accountingLedgerMutations,
} from "../../core/database/accounting-db";
import { ACCOUNTING_COA_IDS, ACCOUNTING_GROUP_IDS } from "./constant";
import { dashboardService } from "./dashboard.service";
import { resolvePaydayCycle } from "./formula.service";
import { resolveEffectivePlanAmount } from "./income.service";
import { salaryService } from "./salary.service";

const MONTH_SHORT_ID = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

function shiftPeriod(year: number, month: number, deltaMonths: number): string {
    const total = year * 12 + (month - 1) + deltaMonths;
    const y = Math.floor(total / 12);
    const m = (total % 12) + 1;
    return `${y}-${String(m).padStart(2, "0")}`;
}

export const tvService = {
    async getFamilyHealth(params: {
        familyCode: string;
        mode: "family" | "person";
        userId?: string;
        includeFamily?: boolean;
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

        const fromKey = shiftPeriod(dash.period.year, dash.period.month, -2);
        const toKey = shiftPeriod(dash.period.year, dash.period.month, 3);

        const [debtGroup, billsGroup, coaMetaRows, salaryTimeline, adjRows] = await Promise.all([
            accountingDb
                .select()
                .from(accountingGroups)
                .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.INTERNAL_DEBT))
                .then((r) => r[0]),
            accountingDb
                .select()
                .from(accountingGroups)
                .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.EXPENSE_BILLS))
                .then((r) => r[0]),
            accountingDb
                .select({
                    id: accountingCoas.id,
                    isSpendableCash: accountingCoas.isSpendableCash,
                    fundHolderUserId: accountingCoas.fundHolderUserId,
                    isFamilyBudget: accountingCoas.isFamilyBudget,
                })
                .from(accountingCoas)
                .where(eq(accountingCoas.isActive, true)),
            salaryService.getTimeline(fromKey, toKey).catch(() => ({ timeline: [] })),
            accountingDb
                .select()
                .from(accountingBudgetAdjustments)
                .where(eq(accountingBudgetAdjustments.familyCode, params.familyCode)),
        ]);
        const spendableMap = new Map(coaMetaRows.map((r) => [r.id, r.isSpendableCash]));
        const coaOwnerMap = new Map(
            coaMetaRows.map((r) => [
                r.id,
                { holderId: r.fundHolderUserId, isFamily: r.isFamilyBudget },
            ]),
        );
        const planByLoanId = new Map(
            (debtGroup?.meta?.installments ?? []).map((p) => [p.loan_journal_id, p]),
        );
        const billById = new Map((billsGroup?.meta?.bills ?? []).map((b) => [b.id, b]));

        const memberLabelById = new Map(
            dash.family_members.map((m) => [m.id, m.member_label || m.name]),
        );

        const hiddenMemberIds = billsGroup?.meta?.hidden_member_ids ?? [];
        const hiddenMemberSet = new Set<string>(hiddenMemberIds);
        const hiddenItems: Array<{
            id: string;
            title: string;
            amount: number;
            bill_type: "REGULAR" | "ARREARS" | "INSTALLMENT";
            due_date: string;
            holder_user_id: string | null;
            holder_label: string;
            executor_user_id: string | null;
            executor_label: string;
            is_hidden: boolean;
            hidden_by_member: boolean;
        }> = [];

        for (const b of billsGroup?.meta?.bills ?? []) {
            if (b.due_date < dash.period.start_date || b.due_date > dash.period.end_date) continue;
            const byMember = Boolean(b.holder_user_id && hiddenMemberSet.has(b.holder_user_id));
            if (!b.is_hidden && !byMember) continue;
            const hId = b.holder_user_id ?? null;
            const eId = b.executor_user_id ?? hId;
            hiddenItems.push({
                id: b.id,
                title: b.title,
                amount: b.amount,
                bill_type: b.bill_type ?? "REGULAR",
                due_date: b.due_date,
                holder_user_id: hId,
                holder_label: hId ? (memberLabelById.get(hId) ?? "Anggota") : "Keluarga",
                executor_user_id: eId,
                executor_label: eId ? (memberLabelById.get(eId) ?? "Anggota") : "Keluarga",
                is_hidden: Boolean(b.is_hidden),
                hidden_by_member: byMember,
            });
        }
        for (const plan of debtGroup?.meta?.installments ?? []) {
            const byMember = Boolean(plan.holder_user_id && hiddenMemberSet.has(plan.holder_user_id));
            if (!plan.is_hidden && !byMember) continue;
            const paidSet = new Set(plan.paid_periods ?? []);
            const dueDayStr = String(Math.min(28, plan.due_day ?? 28)).padStart(2, "0");
            for (let idx = 0; idx < plan.schedule.length; idx++) {
                const pk = plan.schedule[idx];
                if (paidSet.has(pk)) continue;
                const dueDate = `${pk}-${dueDayStr}`;
                if (dueDate < dash.period.start_date || dueDate > dash.period.end_date) continue;
                const hId = plan.holder_user_id ?? null;
                const eId = plan.executor_user_id ?? hId;
                hiddenItems.push({
                    id: `${plan.loan_journal_id}:${pk}`,
                    title: `${plan.title} (${idx + 1}/${plan.tenor})`,
                    amount: plan.per_month,
                    bill_type: "INSTALLMENT",
                    due_date: dueDate,
                    holder_user_id: hId,
                    holder_label: hId ? (memberLabelById.get(hId) ?? "Anggota") : "Keluarga",
                    executor_user_id: eId,
                    executor_label: eId ? (memberLabelById.get(eId) ?? "Anggota") : "Keluarga",
                    is_hidden: Boolean(plan.is_hidden),
                    hidden_by_member: byMember,
                });
            }
        }
        const hiddenTotal = hiddenItems.reduce((s, it) => s + it.amount, 0);

        const enrichedBills = dash.active_bills_and_installments.map((b) => {
            const plan = b.loan_journal_id ? planByLoanId.get(b.loan_journal_id) : undefined;
            const billEntry = b.kind === "BILL" ? billById.get(b.id) : undefined;
            const holderUserId = b.holder_user_id ?? plan?.holder_user_id ?? billEntry?.holder_user_id ?? null;
            const holderLabel = holderUserId
                ? (memberLabelById.get(holderUserId) ?? "Anggota")
                : "Keluarga";
            const executorUserId =
                b.executor_user_id ??
                plan?.executor_user_id ??
                billEntry?.executor_user_id ??
                holderUserId;
            const executorLabel = executorUserId
                ? (memberLabelById.get(executorUserId) ?? "Anggota")
                : "Keluarga";
            if (!plan) {
                const origAmt = b.original_amount ?? billEntry?.original_amount ?? b.amount;
                const paidAmt = b.paid_amount ?? billEntry?.paid_amount ?? 0;
                const overAmt = b.overpaid_amount ?? Math.max(0, paidAmt - origAmt);
                return {
                    ...b,
                    coa_name: b.coa_id ? (coaOwnerMap.get(b.coa_id)?.name ?? null) : null,
                    original_amount: origAmt,
                    paid_amount: paidAmt,
                    overpaid_amount: overAmt,
                    holder_user_id: holderUserId,
                    holder_label: holderLabel,
                    executor_user_id: executorUserId,
                    executor_label: executorLabel,
                    bill_type: b.bill_type ?? "REGULAR",
                    is_recurring: billEntry?.is_recurring ?? (b.bill_type !== "ARREARS"),
                    schedule_rows: [
                        {
                            index: 1,
                            tenor: 1,
                            period_key: b.period_key,
                            due_date: b.due_date,
                            amount: origAmt,
                            is_paid: b.status !== "unpaid",
                        },
                    ],
                };
            }
            const paidSet = new Set(plan.paid_periods ?? []);
            const dueDayStr = String(Math.min(28, plan.due_day ?? 28)).padStart(2, "0");
            return {
                ...b,
                coa_name: b.coa_id ? (coaOwnerMap.get(b.coa_id)?.name ?? null) : null,
                original_amount: plan.per_month,
                paid_amount: 0,
                overpaid_amount: 0,
                holder_user_id: holderUserId,
                holder_label: holderLabel,
                executor_user_id: executorUserId,
                executor_label: executorLabel,
                bill_type: "INSTALLMENT" as const,
                is_recurring: false,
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

        const activeBillCoaIds = new Set(
            (billsGroup?.meta?.bills ?? []).map((b) => b.coa_id),
        );

        const toManagedItem = (c: (typeof dash.coas)[number]) => ({
            id: c.id,
            name: c.name,
            spent: c.actual_spent ?? 0,
            budget: c.effective_budget,
            is_family_budget: c.is_family_budget,
            scope_label: c.type === "ASSET" ? "Tabungan" : c.is_family_budget ? "Keluarga" : "Pribadi",
        });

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
                const managedCats = dash.coas
                    .filter(
                        (c) =>
                            (c.type === "EXPENSE" || (c.type === "ASSET" && c.effective_budget > 0)) &&
                            !c.is_parent &&
                            c.fund_holder_user_id === m.id &&
                            !(c.effective_budget === 0 && activeBillCoaIds.has(c.id)) &&
                            (c.effective_budget > 0 || (c.actual_spent ?? 0) > 0),
                    )
                    .map(toManagedItem);
                const managedTotalBudget = managedCats.reduce((s, c) => s + c.budget, 0);
                const memberBills = enrichedBills.filter(
                    (b) => b.holder_user_id === m.id || b.executor_user_id === m.id,
                );
                const managedBillsTotal = memberBills.reduce((s, b) => s + b.amount, 0);
                const managedTotalResponsibility = managedTotalBudget + managedBillsTotal;
                const managedTotalRealized =
                    managedCats.reduce((s, c) => s + c.spent, 0) +
                    memberBills.reduce((s, b) => s + (b.paid_amount ?? 0), 0);
                const memberHiddenItems = hiddenItems.filter(
                    (it) => it.holder_user_id === m.id || it.executor_user_id === m.id,
                );
                const hiddenBillsTotal = memberHiddenItems.reduce((s, it) => s + it.amount, 0);
                return {
                    id: m.id,
                    name: m.name,
                    member_label: m.member_label,
                    wallet_balance: p.summary.total_liquid_assets,
                    safe_to_spend: p.summary.safe_to_spend,
                    total_budget: managedTotalBudget,
                    personal_budget: p.summary.total_expense_budget,
                    managed_bills_total: managedBillsTotal,
                    managed_total_responsibility: managedTotalResponsibility,
                    managed_total_realized: managedTotalRealized,
                    hidden_bills_total: hiddenBillsTotal,
                    hidden_bills_count: memberHiddenItems.length,
                    total_spending: p.summary.total_spending,
                    internal_allowance_in: p.summary.internal_allowance_in,
                    internal_allowance_out: p.summary.internal_allowance_out,
                    managed_categories: managedCats,
                };
            }),
        );

        const familyManagedCats = dash.coas
            .filter(
                (c) =>
                    (c.type === "EXPENSE" || (c.type === "ASSET" && c.effective_budget > 0)) &&
                    !c.is_parent &&
                    (c.is_family_budget || !c.fund_holder_user_id) &&
                    !(c.effective_budget === 0 && activeBillCoaIds.has(c.id)) &&
                    (c.effective_budget > 0 || (c.actual_spent ?? 0) > 0),
            )
            .map(toManagedItem);
        const familyTotalBudget =
            dash.summary.total_expense_budget + (dash.summary.total_savings_target ?? 0);
        const familyManagedBillsTotal = enrichedBills
            .filter((b) => !b.holder_user_id)
            .reduce((s, b) => s + b.amount, 0);
        const familyTotalResponsibility = familyTotalBudget + familyManagedBillsTotal;
        const familyTotalRealized =
            dash.coas
                .filter((c) => c.type === "EXPENSE" && !c.is_parent)
                .reduce((s, c) => s + (c.actual_spent ?? 0), 0) +
            (dash.summary.total_savings_transferred ?? 0);

        const expenseCoas = dash.coas.filter((c) => c.type === "EXPENSE");
        const childrenByParent = new Map<string, typeof expenseCoas>();
        for (const c of expenseCoas) {
            if (c.parent_id) {
                const list = childrenByParent.get(c.parent_id) ?? [];
                list.push(c);
                childrenByParent.set(c.parent_id, list);
            }
        }

        const isPersonScope = params.mode === "person" && Boolean(params.userId);
        const canSeeBudget = (c: { fund_holder_user_id?: string | null; is_family_budget?: boolean }) => {
            if (!isPersonScope) return true;
            if (c.fund_holder_user_id === params.userId && !c.is_family_budget) return true;
            if (params.includeFamily && (c.is_family_budget || !c.fund_holder_user_id)) return true;
            return false;
        };
        const canSeeBill = (b: { holder_user_id?: string | null; is_family_bill?: boolean }) => {
            if (!isPersonScope) return true;
            if (b.holder_user_id === params.userId && !b.is_family_bill) return true;
            if (params.includeFamily && (b.is_family_bill || !b.holder_user_id)) return true;
            return false;
        };

        const allBudgets = expenseCoas
            .filter(
                (c) =>
                    !c.parent_id &&
                    (c.effective_budget > 0 || (c.actual_spent ?? 0) > 0) &&
                    canSeeBudget(c),
            )
            .map((c) => ({
                id: c.id,
                name: c.name,
                color_hex: c.color_hex,
                spent: c.actual_spent ?? 0,
                base_budget: c.monthly_budget,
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

        const wallets = dash.coas
            .filter(
                (c) =>
                    (c.type === "ASSET" ||
                        c.group_id === ACCOUNTING_GROUP_IDS.CREDIT_CARD_LIMIT ||
                        c.id === ACCOUNTING_COA_IDS.CREDIT_CARD) &&
                    (!isPersonScope ||
                        (c.fund_holder_user_id === params.userId && !c.is_family_budget) ||
                        (Boolean(params.includeFamily) && (c.is_family_budget || !c.fund_holder_user_id))),
            )
            .map((c) => {
                const isCredit =
                    c.type === "LIABILITY" &&
                    (c.group_id === ACCOUNTING_GROUP_IDS.CREDIT_CARD_LIMIT ||
                        c.id === ACCOUNTING_COA_IDS.CREDIT_CARD);
                const creditLimit = isCredit
                    ? (c.monthly_budget > 0 ? c.monthly_budget : dash.hot_money?.total_limit ?? 0)
                    : 0;
                const usedAmt = isCredit ? Math.max(0, c.balance ?? 0) : 0;
                return {
                    id: c.id,
                    name: c.name,
                    balance: isCredit ? creditLimit - usedAmt : (c.balance ?? 0),
                    is_credit: isCredit,
                    credit_limit: creditLimit,
                    used_amount: usedAmt,
                    is_spendable_cash: isCredit ? false : (spendableMap.get(c.id) ?? true),
                    holder_user_id: c.fund_holder_user_id ?? null,
                    holder_label: c.is_family_budget ? "Keluarga" : (c.fund_holder_label ?? "Keluarga"),
                };
            })
            .sort((a, b) => Number(b.is_spendable_cash) - Number(a.is_spendable_cash) || b.balance - a.balance)
            .slice(0, 14);

        const recentActivities = dash.recent_transactions.slice(0, 8).map((t) => ({
            id: t.id,
            date: t.date,
            category_name: t.category_name,
            description: t.description,
            amount: t.amount,
            recorded_by: t.recorded_by ?? "Keluarga",
        }));

        const timelineSlice = (salaryTimeline.timeline ?? []).slice(0, 6);
        const parentExpenseCoas = dash.coas.filter((c) => c.type === "EXPENSE" && !c.parent_id);
        const allBillEntries = (billsGroup?.meta?.bills ?? []).filter(
            (b) => !b.holder_user_id && !b.is_hidden,
        );
        const allInstallmentPlans = (debtGroup?.meta?.installments ?? []).filter(
            (p) => !p.holder_user_id && !p.is_hidden,
        );

        const buildCashflowForScope = (scopeKey: string) => {
            const matchesOwner = (holderId: string | null | undefined, isFamily = false) => {
                if (scopeKey === "ALL") return true;
                if (scopeKey === "FAMILY") return isFamily || !holderId;
                return !isFamily && holderId === scopeKey;
            };

            const baseBudget = parentExpenseCoas
                .filter((c) => matchesOwner(c.fund_holder_user_id, c.is_family_budget))
                .reduce((s, c) => s + (c.effective_budget || c.monthly_budget || 0), 0);

            return timelineSlice.map((t) => {
                const [yStr, mStr] = t.period_key.split("-");
                const y = Number(yStr) || dash.period.year;
                const m = Number(mStr) || dash.period.month;
                const cycle = resolvePaydayCycle(y, m);
                const mIdx = Math.max(0, Math.min(11, m - 1));
                const isCurrent = t.period_key === dash.period.period_key;

                const adjDelta = adjRows
                    .filter((a) => {
                        if (a.periodKey !== t.period_key) return false;
                        const meta = coaOwnerMap.get(a.coaId);
                        return matchesOwner(meta?.holderId ?? null, meta?.isFamily ?? false);
                    })
                    .reduce((s, a) => s + Number(a.deltaAmount), 0);

                const billsInCycle = allBillEntries
                    .filter(
                        (b) =>
                            matchesOwner(b.holder_user_id ?? null, false) &&
                            b.due_date >= cycle.start_date &&
                            b.due_date <= cycle.end_date,
                    )
                    .reduce((s, b) => s + b.amount, 0);

                let installmentsInCycle = 0;
                for (const plan of allInstallmentPlans) {
                    if (!matchesOwner(plan.holder_user_id ?? null, false)) continue;
                    const paidSet = new Set(plan.paid_periods ?? []);
                    const dueDayStr = String(Math.min(28, plan.due_day ?? 28)).padStart(2, "0");
                    for (const pk of plan.schedule) {
                        if (paidSet.has(pk)) continue;
                        const dueDate = `${pk}-${dueDayStr}`;
                        if (dueDate >= cycle.start_date && dueDate <= cycle.end_date) {
                            installmentsInCycle += plan.per_month;
                        }
                    }
                }

                const incomeVal =
                    scopeKey === "ALL" || scopeKey === "FAMILY" || scopeKey === "usr_husband"
                        ? t.amount
                        : 0;
                const commitmentVal = Math.max(0, baseBudget + adjDelta) + billsInCycle + installmentsInCycle;

                return {
                    period_key: t.period_key,
                    label: MONTH_SHORT_ID[mIdx] ?? t.period_key,
                    income: incomeVal,
                    commitment: commitmentVal,
                    is_current: isCurrent,
                };
            });
        };

        const cashflowByScope: Record<string, ReturnType<typeof buildCashflowForScope>> = {
            ALL: buildCashflowForScope("ALL"),
            FAMILY: buildCashflowForScope("FAMILY"),
        };
        for (const m of dash.family_members) {
            cashflowByScope[m.id] = buildCashflowForScope(m.id);
        }
        const cashflowSeries = cashflowByScope.ALL;

        const salaryAmount = dash.salary.amount ?? 0;
        const extraIncome = Math.max(0, (dash.summary.total_income ?? 0) - salaryAmount);
        const totalSavingsTarget = dash.summary.total_savings_target ?? 0;
        const totalBillsAndInst =
            (dash.summary.total_bills ?? 0) + (dash.summary.total_installments ?? 0);
        const remainingFromSalaryOnly =
            salaryAmount - (dash.summary.total_expense_budget + totalBillsAndInst + totalSavingsTarget);

        const formatShortIdr = (n: number) =>
            `Rp ${Math.abs(Math.round(n)).toLocaleString("id-ID")}`;

        const recurringTemplates = allBillEntries.filter((b) => b.is_recurring);
        const activePeriodKey = dash.period.period_key;

        const allIncomePlans = await accountingDb
            .select()
            .from(accountingIncomePlans)
            .where(eq(accountingIncomePlans.familyCode, params.familyCode));
        const activeRecurringIncomeTemplates = new Map<
            string,
            typeof accountingIncomePlans.$inferSelect
        >();
        for (const p of allIncomePlans) {
            if (p.deleted || !p.isRecurring) continue;
            const k = `${p.coaId}::${p.title.trim().toLowerCase()}`;
            const prev = activeRecurringIncomeTemplates.get(k);
            if (!prev || p.periodKey > prev.periodKey) {
                activeRecurringIncomeTemplates.set(k, p);
            }
        }

        let prevInstIds = new Set<string>();
        const monthlyProjection = timelineSlice.map((t) => {
            const [yStr, mStr] = t.period_key.split("-");
            const y = Number(yStr) || dash.period.year;
            const m = Number(mStr) || dash.period.month;
            const cycle = resolvePaydayCycle(y, m);
            const mIdx = Math.max(0, Math.min(11, m - 1));
            const label = `${MONTH_SHORT_ID[mIdx] ?? t.period_key} ${y}`;
            const relation: "PAST" | "CURRENT" | "FUTURE" =
                t.period_key < activePeriodKey
                    ? "PAST"
                    : t.period_key === activePeriodKey
                      ? "CURRENT"
                      : "FUTURE";

            if (t.status_ui === "PRE_RECORDING") {
                return {
                    period_key: t.period_key,
                    label,
                    cycle_label: cycle.cycle_label,
                    relation,
                    status: "PRE_RECORDING" as const,
                    salary_amount: 0,
                    extra_income: 0,
                    total_income: 0,
                    expense_budget: 0,
                    savings_target: 0,
                    routine_bills: 0,
                    installments_amount: 0,
                    adjustments_amount: 0,
                    total_commitment: 0,
                    net_surplus: 0,
                    installments_detail: [] as Array<{ title: string; amount: number }>,
                    budgets_detail: [] as Array<{
                        id: string;
                        name: string;
                        holder_label: string;
                        base_budget: number;
                        adjustment_amount: number;
                        effective_budget: number;
                        spent: number;
                        remaining: number;
                        has_activity: boolean;
                    }>,
                    notes: ["Belum mulai pencatatan (mulai 28 Des 2026)"],
                };
            }

            const isCurrent = t.period_key === activePeriodKey;
            let futurePlannedIncome = 0;
            if (relation === "FUTURE") {
                const explicitInPeriod = allIncomePlans.filter(
                    (p) => !p.deleted && p.periodKey === t.period_key && p.status !== "CANCELLED",
                );
                const coveredKeys = new Set(
                    explicitInPeriod.map((p) => `${p.coaId}::${p.title.trim().toLowerCase()}`),
                );
                futurePlannedIncome += explicitInPeriod.reduce(
                    (sum, p) =>
                        sum + resolveEffectivePlanAmount(p.plannedAmount, p.overridesJson, t.period_key),
                    0,
                );
                for (const [k, tpl] of activeRecurringIncomeTemplates.entries()) {
                    if (coveredKeys.has(k)) continue;
                    futurePlannedIncome += resolveEffectivePlanAmount(
                        tpl.plannedAmount,
                        tpl.overridesJson,
                        t.period_key,
                    );
                }
            }
            const salAmt = isCurrent
                ? salaryAmount
                : relation === "FUTURE" && futurePlannedIncome > 0
                  ? futurePlannedIncome
                  : t.amount;
            const extAmt = isCurrent ? extraIncome : 0;
            const totInc = salAmt + extAmt;
            const monthAdjs = adjRows.filter((a) => a.periodKey === t.period_key);
            const adjByCoa = new Map<string, number>();
            for (const a of monthAdjs) {
                adjByCoa.set(a.coaId, (adjByCoa.get(a.coaId) ?? 0) + Number(a.deltaAmount));
            }

            const budgetsDetail = allBudgets.map((b) => {
                const baseBudget = b.budget - (b.adjustment_amount ?? 0);
                const monthAdj = isCurrent ? (b.adjustment_amount ?? 0) : (adjByCoa.get(b.id) ?? 0);
                const effBudget = Math.max(0, baseBudget + monthAdj);
                const spent = isCurrent ? b.spent : 0;
                const remaining = effBudget - spent;
                return {
                    id: b.id,
                    name: b.name,
                    holder_label: b.holder_label,
                    base_budget: baseBudget,
                    adjustment_amount: monthAdj,
                    effective_budget: effBudget,
                    spent,
                    remaining,
                    has_activity: spent > 0 || monthAdj !== 0,
                };
            }).sort((a, b) => Number(b.has_activity) - Number(a.has_activity) || b.effective_budget - a.effective_budget);

            const expBudget = isCurrent
                ? dash.summary.total_expense_budget
                : budgetsDetail.reduce((s, b) => s + b.effective_budget, 0);
            const savTarget = totalSavingsTarget;

            let billsAmt = 0;
            if (isCurrent) {
                billsAmt = dash.summary.total_bills ?? 0;
            } else {
                const explicitBills = allBillEntries.filter(
                    (b) => b.due_date >= cycle.start_date && b.due_date <= cycle.end_date,
                );
                const coveredCoas = new Set(explicitBills.map((b) => b.coa_id));
                billsAmt = explicitBills.reduce((s, b) => s + (b.original_amount ?? b.amount), 0);
                for (const tpl of recurringTemplates) {
                    if (!coveredCoas.has(tpl.coa_id)) {
                        billsAmt += tpl.original_amount ?? tpl.amount;
                    }
                }
            }

            const instDetail: Array<{ title: string; amount: number }> = [];
            const currentInstIds = new Set<string>();
            let instAmt = 0;
            for (const plan of allInstallmentPlans) {
                const dueDayStr = String(Math.min(28, plan.due_day ?? 28)).padStart(2, "0");
                for (let idx = 0; idx < plan.schedule.length; idx++) {
                    const pk = plan.schedule[idx];
                    const dueDate = `${pk}-${dueDayStr}`;
                    if (dueDate >= cycle.start_date && dueDate <= cycle.end_date) {
                        instAmt += plan.per_month;
                        currentInstIds.add(plan.loan_journal_id);
                        instDetail.push({
                            title: `${plan.title} (${idx + 1}/${plan.tenor})`,
                            amount: plan.per_month,
                        });
                    }
                }
            }
            if (isCurrent && (dash.summary.total_installments ?? 0) > 0 && instAmt === 0) {
                instAmt = dash.summary.total_installments ?? 0;
            }

            const adjAmt = monthAdjs.reduce((s, a) => s + Number(a.deltaAmount), 0);

            const totalCommitment = expBudget + savTarget + billsAmt + instAmt;
            const netSurplus = totInc - totalCommitment;
            const status: "SURPLUS" | "TIGHT" | "DEFICIT" =
                netSurplus < 0 ? "DEFICIT" : netSurplus < 250000 ? "TIGHT" : "SURPLUS";

            const notes: string[] = [];
            if (t.is_transition && t.delta_prev > 0) {
                notes.push(`↑ Naik gaji +${formatShortIdr(t.delta_prev)}`);
            } else if (t.is_transition && t.delta_prev < 0) {
                notes.push(`↓ Turun gaji -${formatShortIdr(t.delta_prev)}`);
            }
            if (extAmt > 0) {
                notes.push(`+ Luar gaji ${formatShortIdr(extAmt)}`);
            }
            for (const a of monthAdjs) {
                const sign = Number(a.deltaAmount) < 0 ? "-" : "+";
                notes.push(`${a.reason || "Penyesuaian anggaran"} (${sign}${formatShortIdr(Number(a.deltaAmount))})`);
            }
            if (prevInstIds.size > 0) {
                for (const plan of allInstallmentPlans) {
                    if (prevInstIds.has(plan.loan_journal_id) && !currentInstIds.has(plan.loan_journal_id)) {
                        notes.push(`✓ ${plan.title} selesai`);
                    }
                }
            }
            if (notes.length === 0 && instDetail.length > 0) {
                notes.push(`Cicilan: ${instDetail.map((d) => d.title.replace("Cicilan ", "")).join(", ")}`);
            } else if (notes.length === 0) {
                notes.push("Stabil · murni gaji & pos rutin");
            }
            prevInstIds = currentInstIds;

            return {
                period_key: t.period_key,
                label,
                cycle_label: cycle.cycle_label,
                relation,
                status,
                salary_amount: salAmt,
                extra_income: extAmt,
                total_income: totInc,
                expense_budget: expBudget,
                savings_target: savTarget,
                routine_bills: billsAmt,
                installments_amount: instAmt,
                adjustments_amount: adjAmt,
                total_commitment: totalCommitment,
                net_surplus: netSurplus,
                installments_detail: instDetail,
                budgets_detail: budgetsDetail,
                notes,
            };
        });

        const familyTotalIncome = dash.summary.total_income ?? 0;
        const familyUnallocated = familyTotalIncome - familyTotalResponsibility;

        const paidRows = await accountingDb
            .select({
                journalId: accountingLedgerJournals.id,
                journalDate: accountingLedgerJournals.journalDate,
                referenceType: accountingLedgerJournals.referenceType,
                description: accountingLedgerJournals.description,
                recordedBy: accountingLedgerJournals.recordedBy,
                periodKey: accountingLedgerJournals.periodKey,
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
                    eq(accountingLedgerJournals.isReversed, false),
                    inArray(accountingLedgerJournals.referenceType, [
                        "BILL_PAYMENT",
                        "DEBT_INSTALLMENT",
                    ]),
                    gte(accountingLedgerJournals.journalDate, dash.period.start_date),
                    lte(accountingLedgerJournals.journalDate, dash.period.end_date),
                ),
            )
            .orderBy(desc(accountingLedgerJournals.journalDate));

        const paidBillsFromLedger = paidRows
            .filter((r) => r.debit > 0)
            .map((r) => {
                const coaMeta = coaOwnerMap.get(r.coaId);
                const holderId = coaMeta?.holderId ?? null;
                const isDebtCoa =
                    r.referenceType === "DEBT_INSTALLMENT" ||
                    r.coaId === "coa_24_rayhan_debt" ||
                    r.coaId === ACCOUNTING_COA_IDS.CREDIT_CARD ||
                    r.coaId === "coa_19" ||
                    (coaMeta?.name ?? "").toLowerCase().includes("hutang") ||
                    (coaMeta?.name ?? "").toLowerCase().includes("paylater") ||
                    (coaMeta?.name ?? "").toLowerCase().includes("cicilan");
                return {
                    id: `paid_${r.journalId}`,
                    kind: (r.referenceType === "DEBT_INSTALLMENT" ? "INSTALLMENT" : "BILL") as
                        | "BILL"
                        | "INSTALLMENT",
                    payment_type: r.referenceType as "BILL_PAYMENT" | "DEBT_INSTALLMENT",
                    bill_type: (isDebtCoa ? "ARREARS" : "REGULAR") as "REGULAR" | "ARREARS",
                    title: r.description || coaMeta?.name || "Pembayaran",
                    amount: r.debit,
                    original_amount: r.debit,
                    paid_amount: r.debit,
                    overpaid_amount: 0,
                    due_date: r.journalDate,
                    period_key: r.periodKey || dash.period.period_key,
                    status: "paid" as const,
                    is_paid: true,
                    coa_id: r.coaId,
                    coa_name: coaMeta?.name ?? null,
                    holder_user_id: holderId,
                    holder_label: holderId
                        ? (memberLabelById.get(holderId) ?? r.recordedBy ?? "Anggota")
                        : (r.recordedBy ?? "Keluarga"),
                    executor_user_id: holderId,
                    executor_label: r.recordedBy ?? "Keluarga",
                    is_family_bill: Boolean(coaMeta?.isFamily),
                    is_recurring: false,
                    schedule_rows: [],
                };
            });

        const allCombinedBills = [...enrichedBills, ...paidBillsFromLedger];

        return {
            family_code: params.familyCode,
            mode: params.mode,
            active_user_id: params.userId ?? null,
            period: dash.period,
            salary: dash.salary,
            salary_metrics: {
                salary_amount: salaryAmount,
                extra_income: extraIncome,
                total_savings_target: totalSavingsTarget,
                remaining_from_salary_only: remainingFromSalaryOnly,
                income_breakdown: dash.income_breakdown,
            },
            projection: dash.projection,
            summary: dash.summary,
            hot_money: dash.hot_money,
            actors: [
                {
                    id: "FAMILY",
                    name: "Keluarga",
                    member_label: "Sumber Utama Kas Keluarga",
                    wallet_balance: dash.summary.total_liquid_assets,
                    safe_to_spend: dash.summary.safe_to_spend,
                    total_income: familyTotalIncome,
                    unallocated_balance: familyUnallocated,
                    total_budget: familyTotalBudget,
                    personal_budget: 0,
                    managed_bills_total: familyManagedBillsTotal,
                    managed_total_responsibility: familyTotalResponsibility,
                    managed_total_realized: familyTotalRealized,
                    hidden_bills_total: hiddenTotal,
                    hidden_bills_count: hiddenItems.length,
                    total_spending: dash.summary.total_spending,
                    internal_allowance_in: 0,
                    internal_allowance_out: 0,
                    managed_categories: familyManagedCats,
                },
                ...memberSummaries,
            ],
            budget_allocations: allBudgets,
            active_bills: allCombinedBills.filter(canSeeBill),
            hidden_summary: {
                hidden_count: hiddenItems.length,
                hidden_total: hiddenTotal,
                hidden_member_ids: hiddenMemberIds,
                items: hiddenItems,
            },
            wallets,
            recent_activities: recentActivities,
            cashflow_series: cashflowSeries,
            cashflow_by_scope: cashflowByScope,
            monthly_projection: monthlyProjection,
        };
    },
};
