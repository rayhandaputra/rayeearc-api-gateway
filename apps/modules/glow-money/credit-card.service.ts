import { eq, sql } from "drizzle-orm";
import { BadRequestError, ConflictError, NotFoundError } from "../../builder";
import {
    accountingCoas,
    accountingDb,
    accountingGroups,
    accountingLedgerMutations,
} from "../../core/database/accounting-db";
import { ACCOUNTING_COA_IDS, ACCOUNTING_GROUP_IDS } from "./constant";
import { assertSufficientAssetBalance, insertBalancedJournal, toPeriodKey, type MutationInput } from "./ledger.helper";

export const creditCardService = {
    async getHotMoneySummary() {
        const [group] = await accountingDb
            .select()
            .from(accountingGroups)
            .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.CREDIT_CARD_LIMIT));

        if (!group) {
            throw new NotFoundError("CREDIT_CARD_LIMIT group not found");
        }

        const [balanceRow] = await accountingDb
            .select({
                used: sql<number>`COALESCE(SUM(${accountingLedgerMutations.credit} - ${accountingLedgerMutations.debit}), 0)::bigint`,
            })
            .from(accountingLedgerMutations)
            .where(eq(accountingLedgerMutations.coaId, ACCOUNTING_COA_IDS.CREDIT_CARD));

        const totalLimit = group.meta.total_credit_limit ?? 10000000;
        const usedBalance = Math.max(0, Number(balanceRow?.used ?? 0));
        const availableLimit = Math.max(0, totalLimit - usedBalance);
        const dueDay = group.meta.due_date ?? 5;

        const now = new Date();
        const dueMonth = now.getDate() > dueDay ? now.getMonth() + 2 : now.getMonth() + 1;
        const dueYear = dueMonth > 12 ? now.getFullYear() + 1 : now.getFullYear();
        const normalizedMonth = dueMonth > 12 ? 1 : dueMonth;
        const nextDueDate = `${dueYear}-${String(normalizedMonth).padStart(2, "0")}-${String(dueDay).padStart(2, "0")}`;

        return {
            total_limit: totalLimit,
            used_balance: usedBalance,
            available_limit: availableLimit,
            next_due_date: nextDueDate,
            billing_date: group.meta.billing_date ?? 15,
            due_date: dueDay,
        };
    },

    async executeRollover(input: {
        principal_amount: number;
        fee_amount: number;
        fee_paid_from: "LIMIT" | "BANK";
        wallet_coa_id: string;
        rollover_date: string;
        note?: string;
        recorded_by?: "Suami" | "Istri";
    }) {
        const hotMoney = await this.getHotMoneySummary();
        const limitNeeded =
            input.principal_amount + (input.fee_paid_from === "LIMIT" ? input.fee_amount : 0);

        if (limitNeeded > hotMoney.available_limit) {
            throw new BadRequestError(
                `Sisa limit CC tidak mencukupi (tersedia Rp ${hotMoney.available_limit.toLocaleString("id-ID")}, butuh Rp ${limitNeeded.toLocaleString("id-ID")})`,
            );
        }

        const periodKey = toPeriodKey(input.rollover_date);
        const mutations: MutationInput[] = [
            {
                coaId: ACCOUNTING_COA_IDS.CREDIT_CARD,
                debit: input.principal_amount,
                credit: 0,
                note: "Pelunasan tagihan CC lama",
            },
            {
                coaId: ACCOUNTING_COA_IDS.CREDIT_CARD,
                debit: 0,
                credit:
                    input.fee_paid_from === "LIMIT"
                        ? input.principal_amount + input.fee_amount
                        : input.principal_amount,
                note:
                    input.fee_paid_from === "LIMIT"
                        ? "Tarikan CC baru (pokok + fee)"
                        : "Tarikan CC baru (pokok)",
            },
        ];

        if (input.fee_amount > 0) {
            mutations.push({
                coaId: ACCOUNTING_COA_IDS.FINANCE_FEE,
                debit: input.fee_amount,
                credit: 0,
                note: "Biaya admin / fee gestun (beban riil)",
            });

            if (input.fee_paid_from === "BANK") {
                mutations.push({
                    coaId: input.wallet_coa_id,
                    debit: 0,
                    credit: input.fee_amount,
                    note: "Bayar fee gestun dari bank",
                });
            }
        }

        const journalId = await accountingDb.transaction(async (tx) => {
            if (input.fee_paid_from === "BANK" && input.fee_amount > 0) {
                await assertSufficientAssetBalance(tx, input.wallet_coa_id, input.fee_amount);
            }
            return insertBalancedJournal(tx, {
                journalDate: input.rollover_date,
                referenceType: "CC_ROLLOVER",
                periodKey,
                description: input.note?.trim() || "Rollover Tagihan CC (Gestun)",
                recordedBy: input.recorded_by ?? "Suami",
                mutations,
            });
        });

        const updatedHotMoney = await this.getHotMoneySummary();
        return { journal_id: journalId, hot_money: updatedHotMoney };
    },

    async recordCardExpense(input: {
        coa_id: string;
        amount: number;
        expense_date: string;
        note?: string;
        recorded_by?: "Suami" | "Istri";
    }) {
        const hotMoney = await this.getHotMoneySummary();
        if (input.amount > hotMoney.available_limit) {
            throw new BadRequestError("Limit kartu kredit tidak mencukupi");
        }

        const [expenseCoa] = await accountingDb
            .select()
            .from(accountingCoas)
            .where(eq(accountingCoas.id, input.coa_id));
        if (!expenseCoa || expenseCoa.type !== "EXPENSE") {
            throw new BadRequestError("Invalid EXPENSE COA");
        }

        const periodKey = toPeriodKey(input.expense_date);
        const journalId = await accountingDb.transaction((tx) =>
            insertBalancedJournal(tx, {
                journalDate: input.expense_date,
                referenceType: "CC_EXPENSE",
                periodKey,
                description: input.note?.trim() || `Belanja CC: ${expenseCoa.name}`,
                recordedBy: input.recorded_by ?? "Suami",
                mutations: [
                    { coaId: input.coa_id, debit: input.amount, credit: 0, note: "Beban belanja CC" },
                    { coaId: ACCOUNTING_COA_IDS.CREDIT_CARD, debit: 0, credit: input.amount, note: "Tagihan CC bertambah" },
                ],
            }),
        );

        return { journal_id: journalId, hot_money: await this.getHotMoneySummary() };
    },

    async payCardBill(input: {
        amount: number;
        wallet_coa_id: string;
        paid_date: string;
        note?: string;
        recorded_by?: "Suami" | "Istri";
        idempotency_key?: string;
    }) {
        const periodKey = toPeriodKey(input.paid_date);
        try {
            const journalId = await accountingDb.transaction((tx) =>
                insertBalancedJournal(tx, {
                    journalDate: input.paid_date,
                    referenceType: "CC_PAYMENT",
                    periodKey,
                    description: input.note?.trim() || "Pelunasan Tagihan Kartu Kredit",
                    recordedBy: input.recorded_by ?? "Suami",
                    idempotencyKey: input.idempotency_key ?? null,
                    mutations: [
                        { coaId: ACCOUNTING_COA_IDS.CREDIT_CARD, debit: input.amount, credit: 0, note: "Pelunasan liabilitas CC" },
                        { coaId: input.wallet_coa_id, debit: 0, credit: input.amount, note: "Kas keluar pelunasan CC" },
                    ],
                }),
            );
            return { journal_id: journalId, hot_money: await this.getHotMoneySummary() };
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : "";
            if (msg.includes("uq_journal_idempotency") || msg.includes("duplicate key")) {
                throw new ConflictError("Pelunasan CC duplikat terdeteksi");
            }
            throw err;
        }
    },
};
