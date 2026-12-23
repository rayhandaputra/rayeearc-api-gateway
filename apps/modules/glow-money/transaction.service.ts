import { desc, eq, inArray } from "drizzle-orm";
import { ulid } from "ulid";
import { BadRequestError, NotFoundError } from "../../builder";
import {
    accountingCoas,
    accountingDb,
    accountingGroups,
    accountingLedgerJournals,
    accountingLedgerMutations,
    type ScheduledBillEntry,
} from "../../core/database/accounting-db";
import { ACCOUNTING_COA_IDS, ACCOUNTING_GROUP_IDS } from "./constant";
import { insertBalancedJournal, toPeriodKey } from "./ledger.helper";

export const transactionService = {
    async createExpense(input: {
        coa_id: string;
        wallet_coa_id: string;
        gross_amount: number;
        discount_amount: number;
        expense_date: string;
        note?: string;
        recorded_by?: "Suami" | "Istri";
    }) {
        if (input.discount_amount > input.gross_amount) {
            throw new BadRequestError("discount_amount cannot exceed gross_amount");
        }

        const netCashPaid = input.gross_amount - input.discount_amount;
        const periodKey = toPeriodKey(input.expense_date);

        const [expenseCoa] = await accountingDb
            .select()
            .from(accountingCoas)
            .where(eq(accountingCoas.id, input.coa_id));

        if (!expenseCoa || expenseCoa.type !== "EXPENSE") {
            throw new BadRequestError("Invalid EXPENSE COA");
        }

        const mutations = [
            {
                coaId: input.coa_id,
                debit: input.gross_amount,
                credit: 0,
                note: input.discount_amount > 0 ? "Nilai asli budget (Gross)" : input.note ?? null,
            },
            ...(netCashPaid > 0
                ? [
                      {
                          coaId: input.wallet_coa_id,
                          debit: 0,
                          credit: netCashPaid,
                          note: "Uang fisik keluar",
                      },
                  ]
                : []),
            ...(input.discount_amount > 0
                ? [
                      {
                          coaId: ACCOUNTING_COA_IDS.DISCOUNT_INCOME,
                          debit: 0,
                          credit: input.discount_amount,
                          note: "Promo / Diskon diakui terpisah",
                      },
                  ]
                : []),
        ];

        const journalId = await accountingDb.transaction((tx) =>
            insertBalancedJournal(tx, {
                journalDate: input.expense_date,
                referenceType: "MANUAL_EXPENSE",
                periodKey,
                description: input.note?.trim() || expenseCoa.name,
                recordedBy: input.recorded_by ?? "Suami",
                mutations,
            }),
        );

        return { journal_id: journalId, gross_amount: input.gross_amount, net_cash: netCashPaid };
    },

    async createIncome(input: {
        coa_id: string;
        wallet_coa_id: string;
        amount: number;
        income_date: string;
        note?: string;
        recorded_by?: "Suami" | "Istri";
    }) {
        const periodKey = toPeriodKey(input.income_date);
        const [incomeCoa] = await accountingDb
            .select()
            .from(accountingCoas)
            .where(eq(accountingCoas.id, input.coa_id));

        if (!incomeCoa || incomeCoa.type !== "INCOME") {
            throw new BadRequestError("Invalid INCOME COA");
        }

        const journalId = await accountingDb.transaction((tx) =>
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

        return { journal_id: journalId, amount: input.amount };
    },

    async createBill(input: {
        title: string;
        amount: number;
        coa_id: string;
        due_date: string;
    }) {
        return accountingDb.transaction(async (tx) => {
            const [billsGroup] = await tx
                .select()
                .from(accountingGroups)
                .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.EXPENSE_BILLS));

            if (!billsGroup) {
                throw new NotFoundError("EXPENSE_BILLS group not found");
            }

            const newBill: ScheduledBillEntry = {
                id: `bill_${ulid()}`,
                title: input.title.trim(),
                amount: input.amount,
                coa_id: input.coa_id,
                due_date: input.due_date,
                period_key: toPeriodKey(input.due_date),
            };

            const existing = billsGroup.meta.bills ?? [];
            await tx
                .update(accountingGroups)
                .set({
                    meta: { ...billsGroup.meta, bills: [...existing, newBill] },
                    modifiedOn: new Date(),
                })
                .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.EXPENSE_BILLS));

            return newBill;
        });
    },

    async payBill(input: {
        bill_id: string;
        wallet_coa_id: string;
        paid_date: string;
        recorded_by?: "Suami" | "Istri";
    }) {
        return accountingDb.transaction(async (tx) => {
            const [billsGroup] = await tx
                .select()
                .from(accountingGroups)
                .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.EXPENSE_BILLS));

            if (!billsGroup) {
                throw new NotFoundError("EXPENSE_BILLS group not found");
            }

            const bills = billsGroup.meta.bills ?? [];
            const bill = bills.find((b) => b.id === input.bill_id);
            if (!bill) {
                throw new NotFoundError("Scheduled bill not found");
            }

            const journalId = await insertBalancedJournal(tx, {
                journalDate: input.paid_date,
                referenceType: "BILL_PAYMENT",
                referenceId: bill.id,
                periodKey: bill.period_key,
                description: bill.title,
                recordedBy: input.recorded_by ?? "Suami",
                mutations: [
                    { coaId: bill.coa_id, debit: bill.amount, credit: 0, note: `Bayar tagihan ${bill.title}` },
                    { coaId: input.wallet_coa_id, debit: 0, credit: bill.amount, note: "Pembayaran tagihan" },
                ],
            });

            const remaining = bills.filter((b) => b.id !== input.bill_id);
            await tx
                .update(accountingGroups)
                .set({
                    meta: { ...billsGroup.meta, bills: remaining },
                    modifiedOn: new Date(),
                })
                .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.EXPENSE_BILLS));

            return { journal_id: journalId, paid_bill: bill };
        });
    },

    async getBills(status: "unpaid" | "paid") {
        const groups = await accountingDb
            .select()
            .from(accountingGroups)
            .where(
                inArray(accountingGroups.id, [
                    ACCOUNTING_GROUP_IDS.EXPENSE_BILLS,
                    ACCOUNTING_GROUP_IDS.INTERNAL_DEBT,
                ]),
            );

        const billsGroup = groups.find((g) => g.id === ACCOUNTING_GROUP_IDS.EXPENSE_BILLS);
        const debtGroup = groups.find((g) => g.id === ACCOUNTING_GROUP_IDS.INTERNAL_DEBT);

        type BillListItem = {
            id: string;
            kind: "BILL" | "INSTALLMENT";
            title: string;
            amount: number;
            due_date: string;
            period_key: string;
            year: string;
            status: "unpaid" | "paid";
            loan_journal_id?: string;
            coa_id?: string;
        };

        const items: BillListItem[] = [];

        if (status === "unpaid") {
            for (const b of billsGroup?.meta.bills ?? []) {
                items.push({
                    id: b.id,
                    kind: "BILL",
                    title: b.title,
                    amount: b.amount,
                    due_date: b.due_date,
                    period_key: b.period_key,
                    year: b.period_key.slice(0, 4),
                    status: "unpaid",
                    coa_id: b.coa_id,
                });
            }

            for (const plan of debtGroup?.meta.installments ?? []) {
                const paidSet = new Set(plan.paid_periods ?? []);
                plan.schedule.forEach((pk, idx) => {
                    if (!paidSet.has(pk)) {
                        items.push({
                            id: `${plan.loan_journal_id}:${pk}`,
                            kind: "INSTALLMENT",
                            title: `${plan.title} (Cicilan ${idx + 1}/${plan.tenor})`,
                            amount: plan.per_month,
                            due_date: `${pk}-28`,
                            period_key: pk,
                            year: pk.slice(0, 4),
                            status: "unpaid",
                            loan_journal_id: plan.loan_journal_id,
                        });
                    }
                });
            }
        } else {
            const paidJournals = await accountingDb
                .select({
                    id: accountingLedgerJournals.id,
                    journalDate: accountingLedgerJournals.journalDate,
                    referenceType: accountingLedgerJournals.referenceType,
                    periodKey: accountingLedgerJournals.periodKey,
                    description: accountingLedgerJournals.description,
                    debit: accountingLedgerMutations.debit,
                    coaId: accountingLedgerMutations.coaId,
                })
                .from(accountingLedgerJournals)
                .innerJoin(
                    accountingLedgerMutations,
                    eq(accountingLedgerMutations.journalId, accountingLedgerJournals.id),
                )
                .where(inArray(accountingLedgerJournals.referenceType, ["BILL_PAYMENT", "DEBT_INSTALLMENT"]))
                .orderBy(desc(accountingLedgerJournals.journalDate));

            const seen = new Set<string>();
            for (const row of paidJournals) {
                if (row.debit <= 0 || seen.has(row.id)) continue;
                seen.add(row.id);
                items.push({
                    id: row.id,
                    kind: row.referenceType === "DEBT_INSTALLMENT" ? "INSTALLMENT" : "BILL",
                    title: row.description,
                    amount: row.debit,
                    due_date: row.journalDate,
                    period_key: row.periodKey,
                    year: row.periodKey.slice(0, 4),
                    status: "paid",
                });
            }
        }

        // Group by year descending
        const groupedMap = new Map<string, BillListItem[]>();
        for (const it of items) {
            const list = groupedMap.get(it.year) ?? [];
            list.push(it);
            groupedMap.set(it.year, list);
        }

        const grouped = [...groupedMap.entries()]
            .sort((a, b) => b[0].localeCompare(a[0]))
            .map(([year, list]) => ({
                year,
                total_amount: list.reduce((s, x) => s + x.amount, 0),
                items: list.sort((a, b) => a.due_date.localeCompare(b.due_date)),
            }));

        return { status, grouped };
    },
};
