import { and, eq, gte, lte, ne } from "drizzle-orm";
import {
    accountingCoas,
    accountingDb,
    accountingGroups,
    accountingLedgerJournals,
    accountingLedgerMutations,
} from "../../core/database/accounting-db";
import { ACCOUNTING_COA_IDS, ACCOUNTING_GROUP_IDS } from "./constant";
import { formatPeriodKey } from "./ledger.helper";

const MONTH_SHORT_ID = [
    "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
    "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
];

export interface PaydayCycle {
    cycle_key: string; // YYYY-MM (payday month)
    year: number;
    month: number;
    start_date: string; // YYYY-MM-28
    end_date: string; // YYYY-(MM+1)-27
    label: string; // "28 Des 2026 - 27 Jan 2027"
}

export function resolvePaydayCycle(year: number, month: number): PaydayCycle {
    const startYear = year;
    const startMonth = month;
    const nextMonth = startMonth === 12 ? 1 : startMonth + 1;
    const nextYear = startMonth === 12 ? startYear + 1 : startYear;

    const startDate = `${startYear}-${String(startMonth).padStart(2, "0")}-28`;
    const endDate = `${nextYear}-${String(nextMonth).padStart(2, "0")}-27`;
    const label = `28 ${MONTH_SHORT_ID[startMonth - 1]} ${startYear} - 27 ${MONTH_SHORT_ID[nextMonth - 1]} ${nextYear}`;

    return {
        cycle_key: formatPeriodKey(startYear, startMonth),
        year: startYear,
        month: startMonth,
        start_date: startDate,
        end_date: endDate,
        label,
    };
}

export function resolveActivePaydayCycle(today: Date = new Date()): PaydayCycle {
    const d = today.getDate();
    let y = today.getFullYear();
    let m = today.getMonth() + 1;
    if (d < 28) {
        m -= 1;
        if (m < 1) {
            m = 12;
            y -= 1;
        }
    }
    const cycle = resolvePaydayCycle(y, m);
    if (cycle.cycle_key < "2026-12") {
        return resolvePaydayCycle(2026, 12);
    }
    return cycle;
}

export interface FormulaCalculationInput {
    spendableCash: number; // Kas & Bank yang boleh dibelanjakan (is_spendable_cash = true)
    savingsAssets: number; // Tabungan (is_spendable_cash = false)
    unpaidBillsAndInstallments: number; // Tagihan + cicilan jatuh tempo di siklus (tanpa CC!)
    unpaidCreditCardDebt: number; // Saldo liabilitas kartu kredit (coa_08)
    otherLiabilities: number; // Liabilitas eksternal lainnya (mis. coa_22)
    categoryBudgets: Array<{ budget: number; spent: number }>;
    pockets: Array<{ allocated: number; outFromCash: number }>;
    unreceivedProjectedIncome: number; // Pemasukan yang belum diterima (gaji PROJECTED)
    totalPosBersama?: number;
}

export interface FormulaCalculationResult {
    kas_dan_bank: number;
    tabungan_non_belanja: number;
    total_aset: number;
    tagihan_belum_dibayar: number;
    utang_cc_belum_dilunasi: number;
    total_liabilitas: number;
    sisa_anggaran: number;
    dana_kantong: number;
    dana_aman: number;
    pemasukan_belum_diterima: number;
    proyeksi_sisa: number;
    kekayaan_bersih: number;
    total_pos_bersama: number;
}

/**
 * Pure single-source-of-truth formula for Dana Aman, Proyeksi Sisa, and Kekayaan Bersih.
 */
export function computeFormulaMetrics(input: FormulaCalculationInput): FormulaCalculationResult {
    const sisaAnggaran = input.categoryBudgets.reduce(
        (sum, c) => sum + Math.max(0, c.budget - c.spent),
        0,
    );
    const danaKantong = input.pockets.reduce(
        (sum, p) => sum + Math.max(0, p.allocated - p.outFromCash),
        0,
    );

    const totalAset = input.spendableCash + input.savingsAssets;
    const totalLiabilitas = input.unpaidCreditCardDebt + input.otherLiabilities;

    const danaAman =
        input.spendableCash -
        input.unpaidBillsAndInstallments -
        input.unpaidCreditCardDebt -
        sisaAnggaran -
        danaKantong;

    const proyeksiSisa = danaAman + input.unreceivedProjectedIncome;
    const kekayaanBersih = totalAset - totalLiabilitas;

    return {
        kas_dan_bank: input.spendableCash,
        tabungan_non_belanja: input.savingsAssets,
        total_aset: totalAset,
        tagihan_belum_dibayar: input.unpaidBillsAndInstallments,
        utang_cc_belum_dilunasi: input.unpaidCreditCardDebt,
        total_liabilitas: totalLiabilitas,
        sisa_anggaran: sisaAnggaran,
        dana_kantong: danaKantong,
        dana_aman: danaAman,
        pemasukan_belum_diterima: input.unreceivedProjectedIncome,
        proyeksi_sisa: proyeksiSisa,
        kekayaan_bersih: kekayaanBersih,
        total_pos_bersama: input.totalPosBersama ?? 0,
    };
}

export const formulaService = {
    resolvePaydayCycle,
    resolveActivePaydayCycle,
    computeFormulaMetrics,

    async getCycleAccountBalances(params: {
        cycle: PaydayCycle;
        scope: "family" | "person";
        userId?: string;
    }) {
        const [coas, groups, allMutRows, cycleMutRows] = await Promise.all([
            accountingDb.select().from(accountingCoas).where(eq(accountingCoas.isActive, true)),
            accountingDb.select().from(accountingGroups),
            // Balance sheet accounts: exclude is_pre_cutoff = TRUE so Opening Balance is never double-counted
            accountingDb
                .select({
                    coaId: accountingLedgerMutations.coaId,
                    debit: accountingLedgerMutations.debit,
                    credit: accountingLedgerMutations.credit,
                    referenceType: accountingLedgerJournals.referenceType,
                    periodKey: accountingLedgerJournals.periodKey,
                    journalDate: accountingLedgerJournals.journalDate,
                    isReversed: accountingLedgerJournals.isReversed,
                })
                .from(accountingLedgerMutations)
                .innerJoin(
                    accountingLedgerJournals,
                    eq(accountingLedgerJournals.id, accountingLedgerMutations.journalId),
                )
                .where(
                    eq(accountingLedgerJournals.isPreCutoff, false),
                ),
            // Budget/cycle realization: by journal_date in [start_date, end_date], EXCEPT AUTO_SALARY which binds by period_key
            accountingDb
                .select({
                    coaId: accountingLedgerMutations.coaId,
                    debit: accountingLedgerMutations.debit,
                    credit: accountingLedgerMutations.credit,
                    referenceType: accountingLedgerJournals.referenceType,
                    periodKey: accountingLedgerJournals.periodKey,
                    journalDate: accountingLedgerJournals.journalDate,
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
                    ),
                ),
        ]);

        const isPerson = params.scope === "person" && Boolean(params.userId);
        const coaMap = new Map(coas.map((c) => [c.id, c]));
        const inScope = (coaId: string) => {
            if (!isPerson) return true;
            return coaMap.get(coaId)?.fundHolderUserId === params.userId;
        };

        // 1. Asset & Liability Balances (filtered for early AUTO_SALARY belonging to future cycles)
        const balMap = new Map<string, number>();
        for (const r of allMutRows) {
            if (!inScope(r.coaId)) continue;
            // Early salary rule: AUTO_SALARY belongs strictly to its periodKey cycle (<= current cycle_key)
            if (r.referenceType === "AUTO_SALARY" && r.periodKey > params.cycle.cycle_key) {
                continue;
            }
            const c = coaMap.get(r.coaId);
            if (!c) continue;
            const delta = c.type === "ASSET" ? r.debit - r.credit : r.credit - r.debit;
            balMap.set(r.coaId, (balMap.get(r.coaId) ?? 0) + delta);
        }

        let spendableCash = 0;
        let savingsAssets = 0;
        let unpaidCcDebt = 0;
        let otherLiabilities = 0;

        for (const c of coas) {
            if (!inScope(c.id)) continue;
            const bal = balMap.get(c.id) ?? 0;
            if (c.type === "ASSET") {
                if (c.isSpendableCash) spendableCash += bal;
                else savingsAssets += bal;
            } else if (c.type === "LIABILITY") {
                if (c.id === ACCOUNTING_COA_IDS.DEBT_TO_SAVINGS) {
                    // Internal debt (Hutang ke Tabungan) is NOT a family liability
                    continue;
                }
                if (c.id === ACCOUNTING_COA_IDS.CREDIT_CARD) {
                    unpaidCcDebt += Math.max(0, bal);
                } else {
                    otherLiabilities += Math.max(0, bal);
                }
            }
        }

        // 2. Cycle-scoped spending & pocket outflows
        const spentByCoa = new Map<string, number>();
        const pocketOutByCoa = new Map<string, number>();

        for (const r of cycleMutRows) {
            if (!inScope(r.coaId)) continue;
            const bindByPeriodKey =
                r.referenceType === "AUTO_SALARY" || r.referenceType === "MANUAL_EXPENSE";
            const inCycle = bindByPeriodKey
                ? r.periodKey === params.cycle.cycle_key
                : r.journalDate >= params.cycle.start_date && r.journalDate <= params.cycle.end_date;
            if (!inCycle) continue;

            const c = coaMap.get(r.coaId);
            if (!c) continue;

            if (c.type === "EXPENSE" && r.debit > 0) {
                spentByCoa.set(c.id, (spentByCoa.get(c.id) ?? 0) + r.debit);
            }
            if (r.referenceType === "SAVINGS_TRANSFER" && c.type === "ASSET" && r.debit > 0) {
                pocketOutByCoa.set(c.id, (pocketOutByCoa.get(c.id) ?? 0) + r.debit);
            }
        }

        const categoryBudgets = coas
            .filter(
                (c) =>
                    c.type === "EXPENSE" &&
                    c.monthlyBudget > 0 &&
                    inScope(c.id) &&
                    (!isPerson || !c.isFamilyBudget),
            )
            .map((c) => ({
                budget: c.monthlyBudget,
                spent: spentByCoa.get(c.id) ?? 0,
            }));

        const pockets = coas
            .filter(
                (c) =>
                    c.type === "ASSET" &&
                    c.monthlyBudget > 0 &&
                    inScope(c.id) &&
                    (!isPerson || !c.isFamilyBudget),
            )
            .map((c) => ({
                allocated: c.monthlyBudget,
                outFromCash: pocketOutByCoa.get(c.id) ?? 0,
            }));

        // 3. Unpaid bills & installments whose due_date falls inside [start_date, end_date]
        const billsGroup = groups.find((g) => g.id === ACCOUNTING_GROUP_IDS.EXPENSE_BILLS);
        const debtGroup = groups.find((g) => g.id === ACCOUNTING_GROUP_IDS.INTERNAL_DEBT);
        const hiddenMemberSet = new Set<string>(billsGroup?.meta?.hidden_member_ids ?? []);
        const isEntryHidden = (isHidden?: boolean, holderId?: string | null) =>
            Boolean(isHidden || (holderId && hiddenMemberSet.has(holderId)));

        let unpaidBillsAndInstallments = 0;
        let sharedUnpaidBillsAndInstallments = 0;
        for (const b of billsGroup?.meta.bills ?? []) {
            if (b.coa_id === ACCOUNTING_COA_IDS.CREDIT_CARD) continue; // Never double-count CC bill
            if (isEntryHidden(b.is_hidden, b.holder_user_id)) continue;
            if (b.due_date >= params.cycle.start_date && b.due_date <= params.cycle.end_date) {
                if (isPerson) {
                    if (b.holder_user_id === params.userId) {
                        unpaidBillsAndInstallments += b.amount;
                    } else if (!b.holder_user_id) {
                        sharedUnpaidBillsAndInstallments += b.amount;
                    }
                } else if (!b.holder_user_id) {
                    // Proyeksi keluarga hanya menghitung tagihan milik keluarga (tidak dicampur hutang pribadi member)
                    unpaidBillsAndInstallments += b.amount;
                }
            }
        }

        for (const plan of debtGroup?.meta.installments ?? []) {
            if (isEntryHidden(plan.is_hidden, plan.holder_user_id)) continue;
            const paidSet = new Set(plan.paid_periods ?? []);
            const dueDayStr = String(Math.min(28, plan.due_day ?? 28)).padStart(2, "0");
            for (const pk of plan.schedule) {
                if (paidSet.has(pk)) continue;
                const dueDate = `${pk}-${dueDayStr}`;
                if (dueDate >= params.cycle.start_date && dueDate <= params.cycle.end_date) {
                    if (isPerson) {
                        if (plan.holder_user_id === params.userId) {
                            unpaidBillsAndInstallments += plan.per_month;
                        } else if (!plan.holder_user_id) {
                            sharedUnpaidBillsAndInstallments += plan.per_month;
                        }
                    } else if (!plan.holder_user_id) {
                        unpaidBillsAndInstallments += plan.per_month;
                    }
                }
            }
        }

        const sharedBudgetsTotal = isPerson
            ? coas
                  .filter((c) => (c.isFamilyBudget || !c.fundHolderUserId) && c.monthlyBudget > 0)
                  .reduce((sum, c) => {
                      const used =
                          c.type === "EXPENSE"
                              ? (spentByCoa.get(c.id) ?? 0)
                              : c.type === "ASSET"
                                ? (pocketOutByCoa.get(c.id) ?? 0)
                                : 0;
                      return sum + Math.max(0, c.monthlyBudget - used);
                  }, 0)
            : 0;
        const ccCoa = coaMap.get(ACCOUNTING_COA_IDS.CREDIT_CARD);
        const sharedCcDebt =
            isPerson && (!ccCoa?.fundHolderUserId || ccCoa.isFamilyBudget)
                ? Math.max(0, balMap.get(ACCOUNTING_COA_IDS.CREDIT_CARD) ?? 0)
                : 0;
        const totalPosBersama = isPerson
            ? sharedBudgetsTotal + sharedUnpaidBillsAndInstallments + sharedCcDebt
            : 0;

        return {
            spendableCash,
            savingsAssets,
            unpaidBillsAndInstallments,
            unpaidCreditCardDebt: unpaidCcDebt,
            otherLiabilities,
            categoryBudgets,
            pockets,
            totalPosBersama,
        };
    },
};
