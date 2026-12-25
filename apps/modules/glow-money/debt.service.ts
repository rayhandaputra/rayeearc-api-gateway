import { eq, sql } from "drizzle-orm";
import { ulid } from "ulid";
import { BadRequestError, ConflictError, NotFoundError } from "../../builder";
import {
    accountingDb,
    accountingGroups,
    type InstallmentPlanEntry,
} from "../../core/database/accounting-db";
import { ACCOUNTING_COA_IDS, ACCOUNTING_GROUP_IDS } from "./constant";
import { assertSufficientAssetBalance, formatPeriodKey, insertBalancedJournal, toPeriodKey } from "./ledger.helper";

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
                .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.INTERNAL_DEBT))
                .for("update");

            if (!debtGroup) {
                throw new NotFoundError("INTERNAL_DEBT group not found");
            }

            await assertSufficientAssetBalance(
                tx,
                ACCOUNTING_COA_IDS.SAVINGS_FAMILY,
                input.amount,
                "Tabungan Keluarga",
            );

            // Strictly balanced double-entry: ASSET Bank (+) <-> ASSET Tabungan (-)
            // Internal obligation is tracked in meta.installments without inflating family LIABILITY.
            const journalId = await insertBalancedJournal(tx, {
                journalDate: input.loan_date,
                referenceType: "SAVINGS_LOAN",
                periodKey,
                description: `Pinjam Tabungan: ${input.title}`,
                recordedBy: input.recorded_by ?? "Suami",
                mutations: [
                    {
                        coaId: input.target_coa_id,
                        debit: input.amount,
                        credit: 0,
                        note: "Tambah kas belanja dari tabungan",
                    },
                    {
                        coaId: ACCOUNTING_COA_IDS.SAVINGS_FAMILY,
                        debit: 0,
                        credit: input.amount,
                        note: "Saldo tabungan dipinjam",
                    },
                ],
            });

            const newPlan: InstallmentPlanEntry = {
                loan_journal_id: journalId,
                title: input.title,
                kind: "INTERNAL_DEBT",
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
        idempotency_key?: string;
    }) {
        const idemKey = input.idempotency_key || `pay:${input.loan_journal_id}:${input.period_key}`;

        try {
            return await accountingDb.transaction(async (tx) => {
                // Row-lock grp_05 to prevent concurrent double-payments
                const locked = await tx.execute(
                    sql`SELECT id, meta FROM accounting_groups WHERE id = ${ACCOUNTING_GROUP_IDS.INTERNAL_DEBT} FOR UPDATE`,
                );
                const debtGroup = locked.rows[0] as
                    | { id: string; meta: typeof accountingGroups.$inferSelect.meta }
                    | undefined;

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
                    throw new ConflictError(`Cicilan periode ${input.period_key} sudah dibayar`);
                }

                const installmentNum = plan.schedule.indexOf(input.period_key) + 1;
                const amount = plan.per_month;

                await assertSufficientAssetBalance(tx, input.wallet_coa_id, amount);

                const journalId = await insertBalancedJournal(tx, {
                    journalDate: input.paid_date,
                    referenceType: "DEBT_INSTALLMENT",
                    referenceId: `${input.loan_journal_id}:${input.period_key}`,
                    periodKey: input.period_key,
                    description: `Cicilan ${installmentNum}/${plan.tenor} ${plan.title}`,
                    recordedBy: input.recorded_by ?? "Suami",
                    idempotencyKey: idemKey,
                    mutations: [
                        {
                            coaId: ACCOUNTING_COA_IDS.SAVINGS_FAMILY,
                            debit: amount,
                            credit: 0,
                            note: "Pengembalian pinjaman ke tabungan",
                        },
                        {
                            coaId: input.wallet_coa_id,
                            debit: 0,
                            credit: amount,
                            note: `Bayar cicilan tabungan ${input.period_key}`,
                        },
                    ],
                });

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
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : "";
            if (msg.includes("uq_journal_idempotency") || msg.includes("duplicate key")) {
                throw new ConflictError("Pembayaran duplikat terdeteksi (idempotency)");
            }
            throw err;
        }
    },
};
