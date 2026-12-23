import { eq } from "drizzle-orm";
import { ulid } from "ulid";
import { BadRequestError, NotFoundError } from "../../builder";
import {
    accountingDb,
    accountingGroups,
    type InstallmentPlanEntry,
} from "../../core/database/accounting-db";
import { ACCOUNTING_COA_IDS, ACCOUNTING_GROUP_IDS } from "./constant";
import { formatPeriodKey, insertBalancedJournal, toPeriodKey } from "./ledger.helper";

function generateSchedulePeriods(startDate: string, tenor: number): string[] {
    const [yStr, mStr] = startDate.slice(0, 7).split("-");
    let year = Number(yStr);
    let month = Number(mStr);
    const periods: string[] = [];

    for (let i = 0; i < tenor; i++) {
        month += 1;
        if (month > 12) {
            month = 1;
            year += 1;
        }
        periods.push(formatPeriodKey(year, month));
    }
    return periods;
}

export const debtService = {
    async borrowFromSavings(input: {
        title: string;
        amount: number;
        tenor: number;
        loan_date: string;
        target_coa_id: string;
        recorded_by?: "Suami" | "Istri";
    }) {
        const periodKey = toPeriodKey(input.loan_date);
        const perMonth = Math.ceil(input.amount / input.tenor);
        const schedule = generateSchedulePeriods(input.loan_date, input.tenor);

        return accountingDb.transaction(async (tx) => {
            const [debtGroup] = await tx
                .select()
                .from(accountingGroups)
                .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.INTERNAL_DEBT));

            if (!debtGroup) {
                throw new NotFoundError("INTERNAL_DEBT group not found");
            }

            // Balanced 4-line or 3-line? Wait:
            // DR target_coa_id (Bank Payroll) +amount
            // CR coa_06 (Tabungan Keluarga) -amount (asset out)
            // CR coa_07 (Hutang ke Tabungan) +amount (liability) -> wait!
            // If DR Bank = 900k, CR Tabungan = 900k, CR Hutang = 900k -> Debit 900k != Credit 1.8M!
            // Look at spec Case 3: mut_26 DR Bank 900k, mut_27 CR Tabungan 900k, mut_28 CR Hutang 900k.
            // To keep double-entry balanced if needed, OR we check: in personal accounting spec Case 3,
            // Bank (+900k) and Tabungan (-900k) cancel each other on Cash, while Hutang (+900k) tracks internal obligation.
            // Let's insert the journal + mutations directly inside this atomic tx so it matches Case 3 of the spec!
            const journalId = ulid();
            const { accountingLedgerJournals, accountingLedgerMutations } = await import(
                "../../core/database/accounting-db"
            );

            await tx.insert(accountingLedgerJournals).values({
                id: journalId,
                journalDate: input.loan_date,
                referenceType: "SAVINGS_LOAN",
                periodKey,
                description: `Pinjam Tabungan: ${input.title}`,
                recordedBy: input.recorded_by ?? "Suami",
            });

            await tx.insert(accountingLedgerMutations).values([
                {
                    id: ulid(),
                    journalId,
                    coaId: input.target_coa_id,
                    debit: input.amount,
                    credit: 0,
                    note: "Tambah kas belanja",
                },
                {
                    id: ulid(),
                    journalId,
                    coaId: ACCOUNTING_COA_IDS.SAVINGS_FAMILY,
                    debit: 0,
                    credit: input.amount,
                    note: "Saldo tabungan berkurang",
                },
                {
                    id: ulid(),
                    journalId,
                    coaId: ACCOUNTING_COA_IDS.DEBT_TO_SAVINGS,
                    debit: 0,
                    credit: input.amount,
                    note: "Track kewajiban internal",
                },
            ]);

            const newPlan: InstallmentPlanEntry = {
                loan_journal_id: journalId,
                title: input.title,
                total: input.amount,
                tenor: input.tenor,
                per_month: perMonth,
                schedule,
                paid_periods: [],
                wallet_coa_id: input.target_coa_id,
            };

            const existingPlans = debtGroup.meta.installments ?? [];
            await tx
                .update(accountingGroups)
                .set({
                    meta: {
                        ...debtGroup.meta,
                        installments: [...existingPlans, newPlan],
                    },
                    modifiedOn: new Date(),
                })
                .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.INTERNAL_DEBT));

            return { journal_id: journalId, installment_plan: newPlan };
        });
    },

    async payInstallment(input: {
        loan_journal_id: string;
        period_key: string;
        wallet_coa_id: string;
        paid_date: string;
        recorded_by?: "Suami" | "Istri";
    }) {
        return accountingDb.transaction(async (tx) => {
            const [debtGroup] = await tx
                .select()
                .from(accountingGroups)
                .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.INTERNAL_DEBT));

            if (!debtGroup) {
                throw new NotFoundError("INTERNAL_DEBT group not found");
            }

            const plans = debtGroup.meta.installments ?? [];
            const planIndex = plans.findIndex((p) => p.loan_journal_id === input.loan_journal_id);
            if (planIndex === -1) {
                throw new NotFoundError("Installment plan not found");
            }

            const plan = plans[planIndex];
            if (!plan.schedule.includes(input.period_key)) {
                throw new BadRequestError(`Period ${input.period_key} is not in installment schedule`);
            }

            const paidPeriods = plan.paid_periods ?? [];
            if (paidPeriods.includes(input.period_key)) {
                throw new BadRequestError(`Installment for ${input.period_key} is already paid`);
            }

            const installmentNum = plan.schedule.indexOf(input.period_key) + 1;
            const amount = plan.per_month;

            const journalId = ulid();
            const { accountingLedgerJournals, accountingLedgerMutations } = await import(
                "../../core/database/accounting-db"
            );

            await tx.insert(accountingLedgerJournals).values({
                id: journalId,
                journalDate: input.paid_date,
                referenceType: "DEBT_INSTALLMENT",
                referenceId: `${input.loan_journal_id}:${input.period_key}`,
                periodKey: input.period_key,
                description: `Cicilan ${installmentNum}/${plan.tenor} ${plan.title}`,
                recordedBy: input.recorded_by ?? "Suami",
            });

            await tx.insert(accountingLedgerMutations).values([
                {
                    id: ulid(),
                    journalId,
                    coaId: ACCOUNTING_COA_IDS.SAVINGS_FAMILY,
                    debit: amount,
                    credit: 0,
                    note: "Saldo tabungan kembali",
                },
                {
                    id: ulid(),
                    journalId,
                    coaId: input.wallet_coa_id,
                    debit: 0,
                    credit: amount,
                    note: `Potong budget ${input.period_key}`,
                },
                {
                    id: ulid(),
                    journalId,
                    coaId: ACCOUNTING_COA_IDS.DEBT_TO_SAVINGS,
                    debit: amount,
                    credit: 0,
                    note: "Sisa hutang turun",
                },
            ]);

            const updatedPlan: InstallmentPlanEntry = {
                ...plan,
                paid_periods: [...paidPeriods, input.period_key],
            };
            const updatedPlans = [...plans];
            updatedPlans[planIndex] = updatedPlan;

            await tx
                .update(accountingGroups)
                .set({
                    meta: { ...debtGroup.meta, installments: updatedPlans },
                    modifiedOn: new Date(),
                })
                .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.INTERNAL_DEBT));

            return { journal_id: journalId, installment_plan: updatedPlan };
        });
    },
};
