import { and, desc, eq, gte, inArray, lte, ne, or } from "drizzle-orm";
import { ulid } from "ulid";
import { BadRequestError, NotFoundError } from "../../builder";
import {
    accountingCoas,
    accountingDb,
    accountingGroups,
    accountingIncomePlans,
    accountingLedgerJournals,
    accountingLedgerMutations,
    type IncomeOverrideEntry,
    type IncomePlanStatus,
} from "../../core/database/accounting-db";
import { categoryService } from "./category.service";
import { ACCOUNTING_COA_IDS, ACCOUNTING_GROUP_IDS } from "./constant";
import { resolveActivePaydayCycle, resolvePaydayCycle } from "./formula.service";
import { formatPeriodKey, insertBalancedJournal, resolvePaydayCycleKeyFromDate } from "./ledger.helper";

function previousPeriodKey(periodKey: string): string {
    const [y, m] = periodKey.split("-").map(Number);
    if (!y || !m) return periodKey;
    if (m === 1) return formatPeriodKey(y - 1, 12);
    return formatPeriodKey(y, m - 1);
}

export function resolveEffectivePlanAmount(
    baseAmount: number,
    overrides: IncomeOverrideEntry[] | null | undefined,
    periodKey: string,
): number {
    if (!overrides || overrides.length === 0) return baseAmount;
    const sorted = [...overrides].sort((a, b) => a.effective_from.localeCompare(b.effective_from));
    let resolved = baseAmount;
    for (const ov of sorted) {
        if (ov.effective_from <= periodKey) {
            resolved = ov.amount;
        }
    }
    return resolved;
}

export const incomeService = {
    async ensureRecurringIncomePlansForPeriod(familyCode: string, periodKey: string) {
        const existing = await accountingDb
            .select()
            .from(accountingIncomePlans)
            .where(
                and(
                    eq(accountingIncomePlans.familyCode, familyCode),
                    eq(accountingIncomePlans.periodKey, periodKey),
                    eq(accountingIncomePlans.deleted, false),
                ),
            );

        // Find all recurring templates from previous cycles (latest per coaId + title)
        const priorRecurring = await accountingDb
            .select()
            .from(accountingIncomePlans)
            .where(
                and(
                    eq(accountingIncomePlans.familyCode, familyCode),
                    eq(accountingIncomePlans.isRecurring, true),
                    eq(accountingIncomePlans.deleted, false),
                ),
            )
            .orderBy(desc(accountingIncomePlans.periodKey), desc(accountingIncomePlans.createdOn));

        const latestTemplates = new Map<string, typeof accountingIncomePlans.$inferSelect>();
        for (const row of priorRecurring) {
            if (row.periodKey >= periodKey) continue;
            const key = `${row.coaId}::${row.title.trim().toLowerCase()}`;
            if (!latestTemplates.has(key)) {
                latestTemplates.set(key, row);
            }
        }

        // Initial seed fallback ONLY if no relational recurring salary plan exists at all yet
        const hasSalaryTemplate = Array.from(latestTemplates.values()).some(
            (t) => t.coaId === ACCOUNTING_COA_IDS.SALARY_PKWTT,
        );
        const hasSalaryInPeriod = existing.some((e) => e.coaId === ACCOUNTING_COA_IDS.SALARY_PKWTT);

        if (!hasSalaryTemplate && !hasSalaryInPeriod && periodKey >= "2026-12") {
            const [salaryGroup] = await accountingDb
                .select()
                .from(accountingGroups)
                .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.FIXED_SALARY_PKWTT));
            const schedules = [...(salaryGroup?.meta.schedules ?? [])].sort((a, b) =>
                a.effective_from.localeCompare(b.effective_from),
            );
            let scheduledAmount = 0;
            for (const s of schedules) {
                if (s.effective_from <= periodKey) scheduledAmount = s.amount;
            }
            if (scheduledAmount > 0) {
                const [salaryCoa] = await accountingDb
                    .select()
                    .from(accountingCoas)
                    .where(eq(accountingCoas.id, ACCOUNTING_COA_IDS.SALARY_PKWTT));
                const [fallbackWallet] = await accountingDb
                    .select({ id: accountingCoas.id })
                    .from(accountingCoas)
                    .where(and(eq(accountingCoas.type, "ASSET"), eq(accountingCoas.isActive, true)));
                const candidateWallet = salaryCoa?.defaultWalletCoaId ?? ACCOUNTING_COA_IDS.BANK_PAYROLL;
                const [validWallet] = await accountingDb
                    .select({ id: accountingCoas.id })
                    .from(accountingCoas)
                    .where(eq(accountingCoas.id, candidateWallet));
                const resolvedWalletId = validWallet?.id ?? fallbackWallet?.id ?? null;
                const payday = salaryGroup?.meta.payday ?? 28;
                await accountingDb.insert(accountingIncomePlans).values({
                    id: `incp_${ulid().slice(-12).toLowerCase()}`,
                    familyCode,
                    periodKey,
                    coaId: ACCOUNTING_COA_IDS.SALARY_PKWTT,
                    title: salaryCoa?.name ?? "Gaji Tetap (PKWTT)",
                    plannedAmount: scheduledAmount,
                    receivedAmount: 0,
                    expectedDate: `${periodKey}-${String(payday).padStart(2, "0")}`,
                    holderUserId: salaryCoa?.fundHolderUserId ?? null,
                    targetWalletCoaId: resolvedWalletId,
                    isRecurring: true,
                    recurringDay: payday,
                    status: "PROJECTED",
                });
            }
        }

        const existingKeys = new Set(
            existing.map((e) => `${e.coaId}::${e.title.trim().toLowerCase()}`),
        );

        for (const [key, tpl] of latestTemplates.entries()) {
            if (existingKeys.has(key)) continue;
            const day = Math.min(28, Math.max(1, tpl.recurringDay ?? 28));
            const overrides = tpl.overridesJson ?? [];
            const effectiveAmt = resolveEffectivePlanAmount(tpl.plannedAmount, overrides, periodKey);
            await accountingDb.insert(accountingIncomePlans).values({
                id: `incp_${ulid().slice(-12).toLowerCase()}`,
                familyCode,
                periodKey,
                coaId: tpl.coaId,
                title: tpl.title,
                plannedAmount: effectiveAmt,
                receivedAmount: 0,
                expectedDate: `${periodKey}-${String(day).padStart(2, "0")}`,
                holderUserId: tpl.holderUserId,
                targetWalletCoaId: tpl.targetWalletCoaId,
                isRecurring: true,
                recurringDay: day,
                overridesJson: overrides,
                status: "PROJECTED",
            });
        }

        // Sync AUTO_SALARY journal if confirmed via legacy confirmSalary endpoint
        const [autoSalaryJournal] = await accountingDb
            .select()
            .from(accountingLedgerJournals)
            .where(
                and(
                    eq(accountingLedgerJournals.referenceType, "AUTO_SALARY"),
                    eq(accountingLedgerJournals.periodKey, periodKey),
                    eq(accountingLedgerJournals.isReversed, false),
                ),
            );

        if (autoSalaryJournal) {
            const muts = await accountingDb
                .select()
                .from(accountingLedgerMutations)
                .where(eq(accountingLedgerMutations.journalId, autoSalaryJournal.id));
            const postedAmt =
                muts.find((m) => m.coaId === ACCOUNTING_COA_IDS.SALARY_PKWTT)?.credit ?? 0;
            if (postedAmt > 0) {
                const [salaryPlan] = await accountingDb
                    .select()
                    .from(accountingIncomePlans)
                    .where(
                        and(
                            eq(accountingIncomePlans.familyCode, familyCode),
                            eq(accountingIncomePlans.periodKey, periodKey),
                            eq(accountingIncomePlans.coaId, ACCOUNTING_COA_IDS.SALARY_PKWTT),
                            eq(accountingIncomePlans.deleted, false),
                        ),
                    );
                if (salaryPlan && salaryPlan.status !== "RECEIVED") {
                    await accountingDb
                        .update(accountingIncomePlans)
                        .set({
                            receivedAmount: postedAmt,
                            status: postedAmt >= salaryPlan.plannedAmount ? "RECEIVED" : "PARTIAL",
                            linkedJournalId: autoSalaryJournal.id,
                            modifiedOn: new Date(),
                        })
                        .where(eq(accountingIncomePlans.id, salaryPlan.id));
                }
            }
        }
    },

    async getIncomeControl(params: {
        familyCode: string;
        year?: number;
        month?: number;
        scope?: "family" | "person";
        userId?: string;
    }) {
        const cycle =
            params.year && params.month
                ? resolvePaydayCycle(params.year, params.month)
                : resolveActivePaydayCycle();
        const isPersonScope = params.scope === "person" && Boolean(params.userId);

        await this.ensureRecurringIncomePlansForPeriod(params.familyCode, cycle.cycle_key);

        const [allCoas, allPlans, periodJournals, categoryBudgets] = await Promise.all([
            accountingDb
                .select()
                .from(accountingCoas)
                .where(eq(accountingCoas.isActive, true)),
            accountingDb
                .select()
                .from(accountingIncomePlans)
                .where(
                    and(
                        eq(accountingIncomePlans.familyCode, params.familyCode),
                        eq(accountingIncomePlans.periodKey, cycle.cycle_key),
                        eq(accountingIncomePlans.deleted, false),
                    ),
                )
                .orderBy(accountingIncomePlans.expectedDate, accountingIncomePlans.createdOn),
            accountingDb
                .select({
                    journalId: accountingLedgerJournals.id,
                    journalDate: accountingLedgerJournals.journalDate,
                    referenceType: accountingLedgerJournals.referenceType,
                    referenceId: accountingLedgerJournals.referenceId,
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
                        inArray(accountingLedgerJournals.referenceType, [
                            "AUTO_SALARY",
                            "MANUAL_INCOME",
                        ]),
                        or(
                            eq(accountingLedgerJournals.periodKey, cycle.cycle_key),
                            and(
                                gte(accountingLedgerJournals.journalDate, cycle.start_date),
                                lte(accountingLedgerJournals.journalDate, cycle.end_date),
                            ),
                        ),
                    ),
                )
                .orderBy(desc(accountingLedgerJournals.journalDate), desc(accountingLedgerJournals.createdOn)),
            categoryService.listCategories({ year: cycle.year, month: cycle.month }),
        ]);

        const coaMap = new Map(allCoas.map((c) => [c.id, c]));
        const incomeSources = allCoas
            .filter((c) => c.type === "INCOME")
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((c) => ({
                id: c.id,
                name: c.name,
                code: c.code,
                monthly_budget: c.monthlyBudget,
                fund_holder_user_id: c.fundHolderUserId,
                default_wallet_coa_id: c.defaultWalletCoaId ?? null,
                is_family_budget: c.isFamilyBudget,
            }));

        const visiblePlans = allPlans.filter((p) => {
            if (!isPersonScope) return true;
            return p.holderUserId === params.userId || p.holderUserId === null;
        });

        // Group ledger rows by journalId into readable income journal entries
        const journalMap = new Map<
            string,
            {
                id: string;
                journal_date: string;
                reference_type: string;
                reference_id: string | null;
                description: string;
                recorded_by: string | null;
                coa_id: string;
                coa_name: string;
                wallet_coa_id: string;
                wallet_name: string;
                amount: number;
                holder_user_id: string | null;
            }
        >();

        for (const row of periodJournals) {
            const coa = coaMap.get(row.coaId);
            if (!coa) continue;
            const entry = journalMap.get(row.journalId) ?? {
                id: row.journalId,
                journal_date: row.journalDate,
                reference_type: row.referenceType,
                reference_id: row.referenceId,
                description: row.description,
                recorded_by: row.recordedBy,
                coa_id: "",
                coa_name: "",
                wallet_coa_id: "",
                wallet_name: "",
                amount: 0,
                holder_user_id: null,
            };
            if (coa.type === "INCOME" && row.credit > 0) {
                entry.coa_id = coa.id;
                entry.coa_name = coa.name;
                entry.amount += row.credit;
                entry.holder_user_id = coa.fundHolderUserId ?? null;
            }
            if (coa.type === "ASSET" && row.debit > 0) {
                entry.wallet_coa_id = coa.id;
                entry.wallet_name = coa.name;
                entry.holder_user_id = entry.holder_user_id ?? coa.fundHolderUserId ?? null;
            }
            journalMap.set(row.journalId, entry);
        }

        const journals = Array.from(journalMap.values()).filter((j) => {
            if (j.amount <= 0) return false;
            if (!isPersonScope) return true;
            return j.holder_user_id === params.userId || j.holder_user_id === null;
        });

        const plannedIncomeTotal = visiblePlans
            .filter((p) => p.status !== "CANCELLED")
            .reduce((sum, p) => sum + Math.max(p.plannedAmount, p.receivedAmount), 0);

        const unlinkedReceived = journals
            .filter((j) => !visiblePlans.some((p) => p.linkedJournalId === j.id || p.id === j.reference_id))
            .reduce((sum, j) => sum + j.amount, 0);

        const receivedIncomeTotal = journals.reduce((sum, j) => sum + j.amount, 0);
        const unreceivedProjectedIncome = visiblePlans
            .filter((p) => p.status === "PROJECTED" || p.status === "PARTIAL")
            .reduce((sum, p) => sum + Math.max(0, p.plannedAmount - p.receivedAmount), 0);

        const totalExpenseBudget = categoryBudgets
            .filter(
                (c) =>
                    c.type === "EXPENSE" &&
                    !c.parent_id &&
                    (!isPersonScope || (c.fund_holder_user_id === params.userId && !c.is_family_budget)),
            )
            .reduce((sum, c) => sum + c.effective_budget, 0);

        const totalSavingsTarget = categoryBudgets
            .filter(
                (c) =>
                    c.type === "ASSET" &&
                    !c.parent_id &&
                    (!isPersonScope || (c.fund_holder_user_id === params.userId && !c.is_family_budget)),
            )
            .reduce((sum, c) => sum + c.effective_budget, 0);

        const totalPlannedIncome = plannedIncomeTotal + unlinkedReceived;
        const totalPlannedOutflow = totalExpenseBudget + totalSavingsTarget;

        return {
            period: {
                year: cycle.year,
                month: cycle.month,
                period_key: cycle.cycle_key,
                cycle_label: cycle.label,
                start_date: cycle.start_date,
                end_date: cycle.end_date,
            },
            sources: incomeSources,
            plans: visiblePlans.map((p) => ({
                id: p.id,
                period_key: p.periodKey,
                coa_id: p.coaId,
                coa_name: coaMap.get(p.coaId)?.name ?? "Pemasukan",
                title: p.title,
                planned_amount: p.plannedAmount,
                received_amount: p.receivedAmount,
                remaining_amount: Math.max(0, p.plannedAmount - p.receivedAmount),
                expected_date: p.expectedDate,
                holder_user_id: p.holderUserId,
                target_wallet_coa_id: p.targetWalletCoaId,
                target_wallet_name: p.targetWalletCoaId
                    ? coaMap.get(p.targetWalletCoaId)?.name ?? null
                    : null,
                is_recurring: p.isRecurring,
                recurring_day: p.recurringDay,
                overrides: p.overridesJson ?? [],
                status: p.status,
                linked_journal_id: p.linkedJournalId,
            })),
            journals,
            summary: {
                planned_income_total: totalPlannedIncome,
                received_income_total: receivedIncomeTotal,
                unreceived_projected_income: unreceivedProjectedIncome,
                total_expense_budget: totalExpenseBudget,
                total_savings_target: totalSavingsTarget,
                total_planned_outflow: totalPlannedOutflow,
                allocation_gap: totalPlannedIncome - totalPlannedOutflow,
            },
        };
    },

    async createIncomeSource(input: {
        familyCode: string;
        name: string;
        monthly_budget?: number;
        fund_holder_user_id?: string | null;
        default_wallet_coa_id?: string | null;
    }) {
        const cleanName = input.name.trim();
        if (!cleanName) throw new BadRequestError("Nama sumber pemasukan wajib diisi.");

        const coaId = `coa_${ulid().slice(-10).toLowerCase()}`;
        const code = `41${Math.floor(10 + Math.random() * 89)}`;
        await accountingDb.insert(accountingCoas).values({
            id: coaId,
            familyCode: input.familyCode,
            groupId: ACCOUNTING_GROUP_IDS.OTHER_INCOME,
            code,
            name: cleanName,
            type: "INCOME",
            monthlyBudget: Math.max(0, Math.round(input.monthly_budget ?? 0)),
            fundHolderUserId: input.fund_holder_user_id ?? null,
            defaultWalletCoaId: input.default_wallet_coa_id ?? null,
            isFamilyBudget: input.fund_holder_user_id === null,
            isActive: true,
        });
        return { id: coaId, name: cleanName };
    },

    async updateIncomeSource(
        coaId: string,
        input: {
            name?: string;
            monthly_budget?: number;
            fund_holder_user_id?: string | null;
            default_wallet_coa_id?: string | null;
        },
    ) {
        const [existing] = await accountingDb
            .select()
            .from(accountingCoas)
            .where(and(eq(accountingCoas.id, coaId), eq(accountingCoas.type, "INCOME")));
        if (!existing) throw new NotFoundError("Sumber pemasukan tidak ditemukan.");

        await accountingDb
            .update(accountingCoas)
            .set({
                ...(input.name !== undefined ? { name: input.name.trim() || existing.name } : {}),
                ...(input.monthly_budget !== undefined
                    ? { monthlyBudget: Math.max(0, Math.round(input.monthly_budget)) }
                    : {}),
                ...(input.fund_holder_user_id !== undefined
                    ? {
                          fundHolderUserId: input.fund_holder_user_id,
                          isFamilyBudget: input.fund_holder_user_id === null,
                      }
                    : {}),
                ...(input.default_wallet_coa_id !== undefined
                    ? { defaultWalletCoaId: input.default_wallet_coa_id }
                    : {}),
                modifiedOn: new Date(),
            })
            .where(eq(accountingCoas.id, coaId));
        return { id: coaId };
    },

    async upsertIncomePlan(input: {
        id?: string;
        familyCode: string;
        period_key: string;
        coa_id: string;
        title: string;
        planned_amount: number;
        expected_date?: string | null;
        holder_user_id?: string | null;
        target_wallet_coa_id?: string | null;
        is_recurring?: boolean;
        recurring_day?: number;
    }) {
        const cleanTitle = input.title.trim();
        if (!cleanTitle) throw new BadRequestError("Judul rencana pemasukan wajib diisi.");
        const planned = Math.max(0, Math.round(input.planned_amount));

        const [coa] = await accountingDb
            .select()
            .from(accountingCoas)
            .where(and(eq(accountingCoas.id, input.coa_id), eq(accountingCoas.type, "INCOME")));
        if (!coa) throw new BadRequestError("COA Pemasukan tidak valid.");

        if (input.id) {
            const [existing] = await accountingDb
                .select()
                .from(accountingIncomePlans)
                .where(eq(accountingIncomePlans.id, input.id));
            if (!existing) throw new NotFoundError("Rencana pemasukan tidak ditemukan.");
            const nextStatus: IncomePlanStatus =
                existing.receivedAmount >= planned && planned > 0
                    ? "RECEIVED"
                    : existing.receivedAmount > 0
                      ? "PARTIAL"
                      : "PROJECTED";
            await accountingDb
                .update(accountingIncomePlans)
                .set({
                    coaId: input.coa_id,
                    title: cleanTitle,
                    plannedAmount: planned,
                    expectedDate: input.expected_date ?? existing.expectedDate,
                    holderUserId:
                        input.holder_user_id !== undefined ? input.holder_user_id : existing.holderUserId,
                    targetWalletCoaId:
                        input.target_wallet_coa_id !== undefined
                            ? input.target_wallet_coa_id
                            : existing.targetWalletCoaId,
                    isRecurring: input.is_recurring ?? existing.isRecurring,
                    recurringDay: input.recurring_day ?? existing.recurringDay,
                    status: nextStatus,
                    modifiedOn: new Date(),
                })
                .where(eq(accountingIncomePlans.id, input.id));
            return { id: input.id };
        }

        const id = `incp_${ulid().slice(-12).toLowerCase()}`;
        const day = Math.min(28, Math.max(1, input.recurring_day ?? 28));
        await accountingDb.insert(accountingIncomePlans).values({
            id,
            familyCode: input.familyCode,
            periodKey: input.period_key,
            coaId: input.coa_id,
            title: cleanTitle,
            plannedAmount: planned,
            receivedAmount: 0,
            expectedDate: input.expected_date || `${input.period_key}-${String(day).padStart(2, "0")}`,
            holderUserId:
                input.holder_user_id !== undefined ? input.holder_user_id : coa.fundHolderUserId,
            targetWalletCoaId:
                input.target_wallet_coa_id !== undefined
                    ? input.target_wallet_coa_id
                    : coa.defaultWalletCoaId,
            isRecurring: Boolean(input.is_recurring),
            recurringDay: day,
            status: "PROJECTED",
        });
        return { id };
    },

    async deleteIncomePlan(id: string, familyCode: string) {
        const [existing] = await accountingDb
            .select()
            .from(accountingIncomePlans)
            .where(
                and(
                    eq(accountingIncomePlans.id, id),
                    eq(accountingIncomePlans.familyCode, familyCode),
                ),
            );
        if (!existing) throw new NotFoundError("Rencana pemasukan tidak ditemukan.");
        await accountingDb
            .update(accountingIncomePlans)
            .set({ deleted: true, status: "CANCELLED", modifiedOn: new Date() })
            .where(eq(accountingIncomePlans.id, id));
        return { deleted: true, id };
    },

    async addIncomeIntervention(input: {
        familyCode: string;
        planId: string;
        effective_from: string;
        amount: number;
        note?: string | null;
    }) {
        const [plan] = await accountingDb
            .select()
            .from(accountingIncomePlans)
            .where(
                and(
                    eq(accountingIncomePlans.id, input.planId),
                    eq(accountingIncomePlans.familyCode, input.familyCode),
                    eq(accountingIncomePlans.deleted, false),
                ),
            );
        if (!plan) throw new NotFoundError("Rencana pemasukan tidak ditemukan.");

        const cleanPeriod = input.effective_from.trim();
        if (!/^\d{4}-\d{2}$/.test(cleanPeriod)) {
            throw new BadRequestError("Format periode intervensi harus YYYY-MM.");
        }
        const amt = Math.max(0, Math.round(input.amount));
        const existing = plan.overridesJson ?? [];
        const filtered = existing.filter((o) => o.effective_from !== cleanPeriod);
        const nextOverrides = [
            ...filtered,
            { effective_from: cleanPeriod, amount: amt, note: input.note?.trim() || null },
        ].sort((a, b) => a.effective_from.localeCompare(b.effective_from));

        const nextPlanned =
            cleanPeriod <= plan.periodKey
                ? resolveEffectivePlanAmount(plan.plannedAmount, nextOverrides, plan.periodKey)
                : plan.plannedAmount;

        await accountingDb
            .update(accountingIncomePlans)
            .set({
                overridesJson: nextOverrides,
                plannedAmount: nextPlanned,
                modifiedOn: new Date(),
            })
            .where(eq(accountingIncomePlans.id, plan.id));

        return { id: plan.id, overrides: nextOverrides };
    },

    async confirmIncomeReceived(input: {
        familyCode: string;
        planId: string;
        amount?: number;
        receivedDate?: string;
        walletCoaId?: string;
        recordedBy?: string;
    }) {
        const [plan] = await accountingDb
            .select()
            .from(accountingIncomePlans)
            .where(
                and(
                    eq(accountingIncomePlans.id, input.planId),
                    eq(accountingIncomePlans.familyCode, input.familyCode),
                    eq(accountingIncomePlans.deleted, false),
                ),
            );
        if (!plan) throw new NotFoundError("Rencana pemasukan tidak ditemukan.");

        const remaining = Math.max(0, plan.plannedAmount - plan.receivedAmount);
        const amount = Math.round(input.amount ?? (remaining > 0 ? remaining : plan.plannedAmount));
        if (amount <= 0) throw new BadRequestError("Nominal konfirmasi pemasukan harus > 0.");

        const walletCoaId =
            input.walletCoaId ?? plan.targetWalletCoaId ?? ACCOUNTING_COA_IDS.BANK_PAYROLL;
        const receivedDate =
            input.receivedDate || new Date().toISOString().slice(0, 10);
        const cycleKey = plan.periodKey || resolvePaydayCycleKeyFromDate(receivedDate);

        const result = await accountingDb.transaction(async (tx) => {
            const journalId = await insertBalancedJournal(tx, {
                journalDate: receivedDate,
                referenceType: "MANUAL_INCOME",
                referenceId: plan.id,
                periodKey: cycleKey,
                description: plan.title,
                recordedBy: input.recordedBy ?? "Suami",
                mutations: [
                    { coaId: walletCoaId, debit: amount, credit: 0, note: `Kas masuk: ${plan.title}` },
                    { coaId: plan.coaId, debit: 0, credit: amount, note: plan.title },
                ],
            });

            const nextReceived = plan.receivedAmount + amount;
            const nextStatus: IncomePlanStatus =
                nextReceived >= plan.plannedAmount ? "RECEIVED" : "PARTIAL";

            await tx
                .update(accountingIncomePlans)
                .set({
                    receivedAmount: nextReceived,
                    status: nextStatus,
                    linkedJournalId: journalId,
                    targetWalletCoaId: walletCoaId,
                    modifiedOn: new Date(),
                })
                .where(eq(accountingIncomePlans.id, plan.id));

            return { journal_id: journalId, received_amount: nextReceived, status: nextStatus };
        });

        return result;
    },

    async reverseIncomeJournal(journalId: string, familyCode: string, recordedBy?: string) {
        const [journal] = await accountingDb
            .select()
            .from(accountingLedgerJournals)
            .where(eq(accountingLedgerJournals.id, journalId));
        if (!journal || journal.isReversed) {
            throw new NotFoundError("Jurnal pemasukan tidak ditemukan atau sudah dibalik.");
        }

        const muts = await accountingDb
            .select()
            .from(accountingLedgerMutations)
            .where(eq(accountingLedgerMutations.journalId, journalId));
        const incomeAmt = muts.reduce((s, m) => s + m.credit, 0);

        const reversalId = await accountingDb.transaction(async (tx) => {
            const revId = await insertBalancedJournal(tx, {
                journalDate: new Date().toISOString().slice(0, 10),
                referenceType: "REVERSAL",
                referenceId: journal.id,
                periodKey: journal.periodKey,
                description: `Pembatalan pemasukan: ${journal.description}`,
                recordedBy: recordedBy ?? journal.recordedBy ?? "Suami",
                reversedJournalId: journal.id,
                mutations: muts.map((m) => ({
                    coaId: m.coaId,
                    debit: m.credit,
                    credit: m.debit,
                    note: `Reversal ${journal.id}`,
                })),
            });

            await tx
                .update(accountingLedgerJournals)
                .set({ isReversed: true })
                .where(eq(accountingLedgerJournals.id, journal.id));

            // Roll back linked income plan if any
            const [linkedPlan] = await tx
                .select()
                .from(accountingIncomePlans)
                .where(
                    and(
                        eq(accountingIncomePlans.familyCode, familyCode),
                        or(
                            eq(accountingIncomePlans.linkedJournalId, journal.id),
                            ...(journal.referenceId
                                ? [eq(accountingIncomePlans.id, journal.referenceId)]
                                : []),
                        ),
                    ),
                );
            if (linkedPlan) {
                const nextRec = Math.max(0, linkedPlan.receivedAmount - incomeAmt);
                const nextStatus: IncomePlanStatus =
                    nextRec === 0
                        ? "PROJECTED"
                        : nextRec >= linkedPlan.plannedAmount
                          ? "RECEIVED"
                          : "PARTIAL";
                await tx
                    .update(accountingIncomePlans)
                    .set({
                        receivedAmount: nextRec,
                        status: nextStatus,
                        linkedJournalId: nextRec === 0 ? null : linkedPlan.linkedJournalId,
                        modifiedOn: new Date(),
                    })
                    .where(eq(accountingIncomePlans.id, linkedPlan.id));
            }

            return revId;
        });

        return { reversed_journal_id: journalId, reversal_journal_id: reversalId };
    },

    async updateIncomeJournal(
        journalId: string,
        familyCode: string,
        input: {
            coa_id: string;
            wallet_coa_id: string;
            amount: number;
            income_date: string;
            note?: string;
            recorded_by?: string;
        },
    ) {
        await this.reverseIncomeJournal(journalId, familyCode, input.recorded_by);
        const periodKey = resolvePaydayCycleKeyFromDate(input.income_date);
        const [incomeCoa] = await accountingDb
            .select()
            .from(accountingCoas)
            .where(and(eq(accountingCoas.id, input.coa_id), eq(accountingCoas.type, "INCOME")));
        if (!incomeCoa) throw new BadRequestError("COA Pemasukan tidak valid.");

        const newJournalId = await accountingDb.transaction((tx) =>
            insertBalancedJournal(tx, {
                journalDate: input.income_date,
                referenceType: "MANUAL_INCOME",
                periodKey,
                description: input.note?.trim() || incomeCoa.name,
                recordedBy: input.recorded_by ?? "Suami",
                mutations: [
                    { coaId: input.wallet_coa_id, debit: input.amount, credit: 0, note: "Dana masuk" },
                    { coaId: input.coa_id, debit: 0, credit: input.amount, note: incomeCoa.name },
                ],
            }),
        );
        return { journal_id: newJournalId };
    },

    // Unused helper export kept for testing cycle calculations
    _previousPeriodKey: previousPeriodKey,
};
