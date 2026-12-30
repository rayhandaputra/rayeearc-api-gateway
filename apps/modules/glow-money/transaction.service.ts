import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { ulid } from "ulid";
import { BadRequestError, ConflictError, NotFoundError } from "../../builder";
import {
    accountingBudgetAdjustments,
    accountingCoas,
    accountingDb,
    accountingGroups,
    accountingLedgerJournals,
    accountingLedgerMutations,
    type InstallmentPlanEntry,
    type ScheduledBillEntry,
} from "../../core/database/accounting-db";
import { ACCOUNTING_COA_IDS, ACCOUNTING_GROUP_IDS } from "./constant";
import { creditCardService } from "./credit-card.service";
import {
    assertSufficientAssetBalance,
    formatPeriodKey,
    insertBalancedJournal,
    resolvePaydayCycleKeyFromDate,
    toPeriodKey,
    type MutationInput,
} from "./ledger.helper";

function addMonthsPeriod(startPeriod: string, offset: number): string {
    const [yStr, mStr] = startPeriod.split("-");
    const totalMonths = Number(yStr) * 12 + (Number(mStr) - 1) + offset;
    const year = Math.floor(totalMonths / 12);
    const month = (totalMonths % 12) + 1;
    return formatPeriodKey(year, month);
}

function diffMonthsInclusive(startPeriod: string, endPeriod: string): number {
    const [sy, sm] = startPeriod.split("-").map(Number);
    const [ey, em] = endPeriod.split("-").map(Number);
    return (ey - sy) * 12 + (em - sm) + 1;
}

export const transactionService = {
    async createExpense(input: {
        coa_id: string;
        wallet_coa_id: string;
        gross_amount: number;
        discount_amount: number;
        expense_date: string;
        period_key?: string;
        note?: string;
        recorded_by?: "Suami" | "Istri";
    }) {
        if (input.coa_id === "coa_12") {
            throw new BadRequestError("Nafkah Istri adalah rencana transfer internal, bukan pengeluaran.");
        }
        if (input.coa_id === ACCOUNTING_COA_IDS.INSTALLMENT_FALLBACK) {
            throw new BadRequestError("Cicilan / Kewajiban hanya boleh dibayar lewat tombol Bayar.");
        }
        if (input.discount_amount > input.gross_amount) {
            throw new BadRequestError("discount_amount cannot exceed gross_amount");
        }

        const netCashPaid = input.gross_amount - input.discount_amount;
        const periodKey = input.period_key ?? resolvePaydayCycleKeyFromDate(input.expense_date);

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
        const periodKey = resolvePaydayCycleKeyFromDate(input.income_date);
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

    async transferToSavings(input: {
        from_coa_id: string;
        to_coa_id: string;
        amount: number;
        journal_date: string;
        description?: string;
        recorded_by?: "Suami" | "Istri";
    }) {
        if (input.from_coa_id === input.to_coa_id) {
            throw new BadRequestError("Sumber dan tujuan transfer tidak boleh sama");
        }

        const coas = await accountingDb
            .select()
            .from(accountingCoas)
            .where(inArray(accountingCoas.id, [input.from_coa_id, input.to_coa_id]));

        const fromCoa = coas.find((c) => c.id === input.from_coa_id);
        const toCoa = coas.find((c) => c.id === input.to_coa_id);

        if (!fromCoa || fromCoa.type !== "ASSET" || !toCoa || toCoa.type !== "ASSET") {
            throw new BadRequestError("Transfer tabungan harus antar akun ASSET");
        }

        const periodKey = toPeriodKey(input.journal_date);
        const journalId = await accountingDb.transaction(async (tx) => {
            await assertSufficientAssetBalance(tx, input.from_coa_id, input.amount, fromCoa.name);
            return insertBalancedJournal(tx, {
                journalDate: input.journal_date,
                referenceType: "SAVINGS_TRANSFER",
                periodKey,
                description: input.description?.trim() || `Transfer ke ${toCoa.name}`,
                recordedBy: input.recorded_by ?? "Suami",
                mutations: [
                    { coaId: toCoa.id, debit: input.amount, credit: 0, note: "Saldo bertambah" },
                    { coaId: fromCoa.id, debit: 0, credit: input.amount, note: `Dari ${fromCoa.name}` },
                ],
            });
        });

        return { journal_id: journalId, amount: input.amount };
    },

    async transferInternalAllowance(input: {
        from_coa_id: string;
        to_coa_id: string;
        amount: number;
        journal_date: string;
        description?: string;
        recorded_by_user_id?: string;
    }) {
        if (input.from_coa_id === input.to_coa_id) {
            throw new BadRequestError("Source and destination wallet must differ");
        }

        const coas = await accountingDb
            .select()
            .from(accountingCoas)
            .where(inArray(accountingCoas.id, [input.from_coa_id, input.to_coa_id]));

        const fromCoa = coas.find((c) => c.id === input.from_coa_id);
        const toCoa = coas.find((c) => c.id === input.to_coa_id);

        if (!fromCoa || fromCoa.type !== "ASSET" || !toCoa || toCoa.type !== "ASSET") {
            throw new BadRequestError("Allowance transfer must be between ASSET wallets");
        }

        const periodKey = toPeriodKey(input.journal_date);
        const journalId = await accountingDb.transaction(async (tx) => {
            await assertSufficientAssetBalance(tx, input.from_coa_id, input.amount, fromCoa.name);
            return insertBalancedJournal(tx, {
                journalDate: input.journal_date,
                referenceType: "INTERNAL_ALLOWANCE",
                periodKey,
                description: input.description?.trim() || `Nafkah / Tunjangan ke ${toCoa.name}`,
                recordedBy: null,
                mutations: [
                    { coaId: toCoa.id, debit: input.amount, credit: 0, note: "Internal allowance received" },
                    { coaId: fromCoa.id, debit: 0, credit: input.amount, note: `Allowance sent from ${fromCoa.name}` },
                ],
            });
        });

        return { journal_id: journalId, amount: input.amount };
    },

    async executePlannedTransfer(input: {
        plan_id: string;
        period_key: string;
        transfer_date: string;
        recorded_by?: "Suami" | "Istri";
        idempotency_key?: string;
    }) {
        const idemKey = input.idempotency_key || `planned_transfer:${input.plan_id}:${input.period_key}`;

        try {
            return await accountingDb.transaction(async (tx) => {
                const locked = await tx.execute(
                    sql`SELECT id, meta FROM accounting_groups WHERE id = ${ACCOUNTING_GROUP_IDS.LIQUID_ASSETS} FOR UPDATE`,
                );
                const liquidGroup = locked.rows[0] as
                    | { id: string; meta: typeof accountingGroups.$inferSelect.meta }
                    | undefined;

                const plans = liquidGroup?.meta?.planned_transfers ?? [];
                const plan = plans.find((p) => p.id === input.plan_id);
                if (!plan) {
                    throw new NotFoundError("Planned transfer not found");
                }

                const refId = `${plan.id}:${input.period_key}`;
                const existing = await tx
                    .select({ id: accountingLedgerJournals.id })
                    .from(accountingLedgerJournals)
                    .where(
                        and(
                            eq(accountingLedgerJournals.referenceType, "INTERNAL_ALLOWANCE"),
                            eq(accountingLedgerJournals.referenceId, refId),
                            eq(accountingLedgerJournals.isReversed, false),
                        ),
                    );
                if (existing.length > 0) {
                    throw new ConflictError("Rencana transfer untuk periode ini sudah ditransfer");
                }

                await assertSufficientAssetBalance(tx, plan.source_coa_id, plan.amount);

                const journalId = await insertBalancedJournal(tx, {
                    journalDate: input.transfer_date,
                    referenceType: "INTERNAL_ALLOWANCE",
                    referenceId: refId,
                    periodKey: input.period_key,
                    description: `Transfer ${plan.title} (${input.period_key})`,
                    recordedBy: input.recorded_by ?? "Suami",
                    idempotencyKey: idemKey,
                    mutations: [
                        {
                            coaId: plan.target_coa_id,
                            debit: plan.amount,
                            credit: 0,
                            note: `Transfer masuk ${plan.title}`,
                        },
                        {
                            coaId: plan.source_coa_id,
                            debit: 0,
                            credit: plan.amount,
                            note: `Transfer keluar ${plan.title}`,
                        },
                    ],
                });

                return {
                    journal_id: journalId,
                    plan_id: plan.id,
                    period_key: input.period_key,
                    amount: plan.amount,
                };
            });
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : "";
            if (msg.includes("uq_journal_idempotency") || msg.includes("duplicate key")) {
                throw new ConflictError("Transfer duplikat terdeteksi (idempotency)");
            }
            throw err;
        }
    },

    async createBill(input: {
        kind?: "RECURRING_BILL" | "INSTALLMENT" | "ARREARS";
        title: string;
        amount?: number;
        due_date?: string;
        holder_user_id?: string | null;
        note?: string | null;
        input_mode?: "PER_MONTH" | "TOTAL";
        monthly_amount?: number;
        principal_per_month?: number;
        interest_per_month?: number;
        total_amount?: number;
        remaining_months?: number;
        start_period?: string;
        end_period?: string;
        due_day?: number;
        coa_id?: string | null;
        is_recurring?: boolean;
    }) {
        const kind = input.kind ?? "RECURRING_BILL";

        if (kind === "RECURRING_BILL" || kind === "ARREARS") {
            const dueDate = input.due_date || new Date().toISOString().slice(0, 10);
            if (!input.amount) {
                throw new BadRequestError("amount is required");
            }
            if (kind === "RECURRING_BILL" && !input.due_date) {
                throw new BadRequestError("amount and due_date are required for RECURRING_BILL");
            }
            const coaId = input.coa_id || ACCOUNTING_COA_IDS.UTILITIES;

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
                    amount: Math.round(input.amount!),
                    coa_id: coaId,
                    holder_user_id:
                        input.holder_user_id !== undefined
                            ? input.holder_user_id
                            : kind === "ARREARS"
                              ? "usr_husband"
                              : null,
                    due_date: dueDate,
                    period_key: resolvePaydayCycleKeyFromDate(dueDate),
                    bill_type: kind === "ARREARS" ? "ARREARS" : "REGULAR",
                    is_recurring:
                        input.is_recurring !== undefined
                            ? input.is_recurring
                            : kind === "RECURRING_BILL",
                    note: input.note?.trim() || null,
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
        }

        // INSTALLMENT mode
        const now = new Date();
        const startPeriod =
            input.start_period ?? formatPeriodKey(now.getFullYear(), now.getMonth() + 1);
        const inputMode = input.input_mode ?? "PER_MONTH";

        let months = input.remaining_months ?? 0;
        if (months <= 0 && input.end_period) {
            months = diffMonthsInclusive(startPeriod, input.end_period);
        }
        if (months <= 0) {
            throw new BadRequestError("remaining_months or valid end_period is required");
        }

        let perMonth = 0;
        let totalAmount = 0;
        let principalPerMonth = input.principal_per_month;
        let interestPerMonth = input.interest_per_month;

        if (inputMode === "PER_MONTH") {
            perMonth =
                input.monthly_amount ??
                input.amount ??
                ((principalPerMonth ?? 0) + (interestPerMonth ?? 0));
            if (perMonth <= 0) throw new BadRequestError("monthly_amount must be > 0");
            if (principalPerMonth !== undefined || interestPerMonth !== undefined) {
                principalPerMonth =
                    principalPerMonth ?? Math.max(0, perMonth - (interestPerMonth ?? 0));
                interestPerMonth =
                    interestPerMonth ?? Math.max(0, perMonth - principalPerMonth);
            }
            totalAmount = perMonth * months;
        } else {
            totalAmount = input.total_amount ?? input.amount ?? 0;
            if (totalAmount <= 0) throw new BadRequestError("total_amount must be > 0");
            perMonth = Math.ceil(totalAmount / months);
        }

        const schedule = Array.from({ length: months }, (_, i) => addMonthsPeriod(startPeriod, i));
        const coaId = input.coa_id || ACCOUNTING_COA_IDS.INSTALLMENT_FALLBACK;
        const dueDay = input.due_day ?? 28;

        return accountingDb.transaction(async (tx) => {
            const [debtGroup] = await tx
                .select()
                .from(accountingGroups)
                .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.INTERNAL_DEBT));

            if (!debtGroup) {
                throw new NotFoundError("INTERNAL_DEBT group not found");
            }

            const planId = `inst_${ulid()}`;
            const newPlan: InstallmentPlanEntry = {
                loan_journal_id: planId,
                title: input.title.trim(),
                kind: "EXTERNAL_INSTALLMENT",
                total: totalAmount,
                tenor: months,
                per_month: perMonth,
                ...(principalPerMonth !== undefined ? { principal_per_month: principalPerMonth } : {}),
                ...(interestPerMonth !== undefined ? { interest_per_month: interestPerMonth } : {}),
                due_day: dueDay,
                coa_id: coaId,
                schedule,
                paid_periods: [],
            };

            const existingPlans = debtGroup.meta.installments ?? [];
            await tx
                .update(accountingGroups)
                .set({
                    meta: { ...debtGroup.meta, installments: [...existingPlans, newPlan] },
                    modifiedOn: new Date(),
                })
                .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.INTERNAL_DEBT));

            return newPlan;
        });
    },

    async payBill(input: {
        bill_or_installment_id?: string;
        bill_id?: string;
        type?: "DEBT_INSTALLMENT" | "BILL_PAYMENT" | "CC_ROLLOVER";
        period_key?: string;
        amount?: number;
        principal_amount?: number;
        interest_amount?: number;
        source_coa_id?: string;
        wallet_coa_id?: string;
        fee_amount?: number;
        fee_paid_from?: "LIMIT" | "BANK";
        paid_date: string;
        description?: string;
        recorded_by?: "Suami" | "Istri";
        idempotency_key?: string;
        created_by_user_id?: string;
        gali_lobang?: {
            source_coa_id: string;
            target_period_key: string;
        };
    }) {
        const targetId = input.bill_or_installment_id ?? input.bill_id;
        if (!targetId) {
            throw new BadRequestError("bill_or_installment_id is required");
        }

        const sourceCoaId =
            input.source_coa_id ?? input.wallet_coa_id ?? ACCOUNTING_COA_IDS.BANK_PAYROLL;
        const paymentType = input.type ?? "BILL_PAYMENT";

        // Validate CC rollover limit BEFORE transaction if paying via CC
        if (paymentType === "CC_ROLLOVER" || sourceCoaId === ACCOUNTING_COA_IDS.CREDIT_CARD) {
            const hotMoney = await creditCardService.getHotMoneySummary();
            const feeAmt = input.fee_amount ?? 0;
            const payAmt = input.amount ?? 0;
            const feeMode = input.fee_paid_from ?? "LIMIT";
            const needed = payAmt + (feeMode === "LIMIT" ? feeAmt : 0);
            if (needed > hotMoney.available_limit) {
                throw new BadRequestError(
                    `Sisa limit CC tidak mencukupi (tersedia Rp ${hotMoney.available_limit.toLocaleString("id-ID")}, butuh Rp ${needed.toLocaleString("id-ID")})`,
                );
            }
        }

        try {
            return await accountingDb.transaction(async (tx) => {
                // Row-lock grp_08 and grp_05 to prevent concurrent double-payments
                const locked = await tx.execute(
                    sql`SELECT id, meta FROM accounting_groups WHERE id IN (${ACCOUNTING_GROUP_IDS.EXPENSE_BILLS}, ${ACCOUNTING_GROUP_IDS.INTERNAL_DEBT}) FOR UPDATE`,
                );
                const rows = locked.rows as Array<{
                    id: string;
                    meta: typeof accountingGroups.$inferSelect.meta;
                }>;

                const billsGroup = rows.find((g) => g.id === ACCOUNTING_GROUP_IDS.EXPENSE_BILLS);
                const debtGroup = rows.find((g) => g.id === ACCOUNTING_GROUP_IDS.INTERNAL_DEBT);

                // Case A: Scheduled recurring bill in grp_08.meta.bills
                const bills = billsGroup?.meta.bills ?? [];
                const bill = bills.find((b) => b.id === targetId);

                if (bill) {
                    const payAmount = input.amount ?? bill.amount;
                    const periodKey = input.period_key ?? bill.period_key;
                    const desc = input.description?.trim() || bill.title;
                    const isPartial = payAmount < bill.amount;
                    const idemKey =
                        input.idempotency_key ||
                        (isPartial
                            ? `pay:${bill.id}:${periodKey}:p:${ulid()}`
                            : `pay:${bill.id}:${periodKey}`);

                    let journalId: string;
                    if (paymentType === "CC_ROLLOVER" || sourceCoaId === ACCOUNTING_COA_IDS.CREDIT_CARD) {
                        const feeAmt = input.fee_amount ?? 0;
                        const feeMode = input.fee_paid_from ?? "LIMIT";
                        const mutations: MutationInput[] = [
                            { coaId: ACCOUNTING_COA_IDS.CREDIT_CARD, debit: payAmount, credit: 0, note: `Bayar ${desc}` },
                            {
                                coaId: ACCOUNTING_COA_IDS.CREDIT_CARD,
                                debit: 0,
                                credit: feeMode === "LIMIT" ? payAmount + feeAmt : payAmount,
                                note: "Tagihan CC baru",
                            },
                        ];
                        if (feeAmt > 0) {
                            mutations.push({ coaId: ACCOUNTING_COA_IDS.FINANCE_FEE, debit: feeAmt, credit: 0, note: "Biaya admin CC" });
                            if (feeMode === "BANK") {
                                await assertSufficientAssetBalance(tx, ACCOUNTING_COA_IDS.BANK_PAYROLL, feeAmt);
                                mutations.push({ coaId: ACCOUNTING_COA_IDS.BANK_PAYROLL, debit: 0, credit: feeAmt, note: "Fee CC dari bank" });
                            }
                        }
                        journalId = await insertBalancedJournal(tx, {
                            journalDate: input.paid_date,
                            referenceType: "CC_ROLLOVER",
                            referenceId: bill.id,
                            periodKey,
                            description: desc,
                            recordedBy: input.recorded_by ?? "Suami",
                            idempotencyKey: idemKey,
                            mutations,
                        });
                    } else {
                        await assertSufficientAssetBalance(tx, sourceCoaId, payAmount);
                        journalId = await insertBalancedJournal(tx, {
                            journalDate: input.paid_date,
                            referenceType: "BILL_PAYMENT",
                            referenceId: bill.id,
                            periodKey,
                            description: desc,
                            recordedBy: input.recorded_by ?? "Suami",
                            idempotencyKey: idemKey,
                            mutations: [
                                { coaId: bill.coa_id, debit: payAmount, credit: 0, note: `Bayar tagihan ${desc}` },
                                { coaId: sourceCoaId, debit: 0, credit: payAmount, note: "Pembayaran tagihan" },
                            ],
                        });
                    }

                    if (input.gali_lobang) {
                        const [srcCoa] = await tx
                            .select({ id: accountingCoas.id, name: accountingCoas.name, type: accountingCoas.type })
                            .from(accountingCoas)
                            .where(eq(accountingCoas.id, input.gali_lobang.source_coa_id));
                        if (!srcCoa || srcCoa.type !== "EXPENSE") {
                            throw new BadRequestError("Kategori sumber Gali Lobang harus kategori pengeluaran");
                        }
                        await tx.insert(accountingBudgetAdjustments).values({
                            id: `badj_${ulid()}`,
                            familyCode: "FAM_RAYHAN",
                            periodKey: input.gali_lobang.target_period_key,
                            coaId: srcCoa.id,
                            deltaAmount: -Math.abs(payAmount),
                            reason: `Gali Lobang: ${desc}`,
                            sourceBillId: bill.id,
                            journalId,
                            createdByUserId: input.created_by_user_id ?? null,
                        });
                    }

                    const originalAmount = bill.original_amount ?? bill.amount;
                    const prevPaidAmount =
                        bill.paid_amount ?? Math.max(0, originalAmount - bill.amount);
                    const nextPaidAmount = prevPaidAmount + payAmount;
                    const remainingBillAmount = Math.max(0, bill.amount - payAmount);
                    const overpaidAmount = Math.max(0, nextPaidAmount - originalAmount);
                    const nextBills =
                        remainingBillAmount > 0
                            ? bills.map((b) =>
                                  b.id === bill.id
                                      ? {
                                            ...b,
                                            amount: remainingBillAmount,
                                            original_amount: originalAmount,
                                            paid_amount: nextPaidAmount,
                                        }
                                      : b,
                              )
                            : bills.filter((b) => b.id !== bill.id);

                    await tx
                        .update(accountingGroups)
                        .set({
                            meta: { ...billsGroup!.meta, bills: nextBills },
                            modifiedOn: new Date(),
                        })
                        .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.EXPENSE_BILLS));

                    return {
                        journal_id: journalId,
                        status:
                            remainingBillAmount > 0
                                ? ("PARTIAL" as const)
                                : overpaidAmount > 0
                                  ? ("OVERPAID" as const)
                                  : ("PAID" as const),
                        remaining_amount: remainingBillAmount,
                        paid_amount: nextPaidAmount,
                        original_amount: originalAmount,
                        overpaid_amount: overpaidAmount,
                    };
                }

                // Case B: Installment (either "loanId:YYYY-MM" or loanId + period_key)
                const [parsedLoanId, parsedPeriod] = targetId.includes(":")
                    ? targetId.split(":")
                    : [targetId, input.period_key];
                const periodKey = input.period_key ?? parsedPeriod;

                if (!periodKey) {
                    throw new NotFoundError("Scheduled bill or installment period not found");
                }

                const plans = debtGroup?.meta.installments ?? [];
                const planIndex = plans.findIndex((p) => p.loan_journal_id === parsedLoanId);
                if (planIndex === -1) {
                    throw new NotFoundError("Scheduled bill or installment not found");
                }

                const plan = plans[planIndex];
                const paidPeriods = plan.paid_periods ?? [];
                if (paidPeriods.includes(periodKey)) {
                    throw new ConflictError(`Cicilan periode ${periodKey} sudah dibayar`);
                }

                const payAmount = input.amount ?? plan.per_month;
                const instNum = Math.max(1, plan.schedule.indexOf(periodKey) + 1);
                const desc = input.description?.trim() || `${plan.title} (${instNum}/${plan.tenor})`;
                const idemKey = input.idempotency_key || `pay:${plan.loan_journal_id}:${periodKey}`;

                let journalId: string;
                if (paymentType === "CC_ROLLOVER" || sourceCoaId === ACCOUNTING_COA_IDS.CREDIT_CARD) {
                    const feeAmt = input.fee_amount ?? 0;
                    const feeMode = input.fee_paid_from ?? "LIMIT";
                    const mutations: MutationInput[] = [
                        { coaId: ACCOUNTING_COA_IDS.CREDIT_CARD, debit: payAmount, credit: 0, note: `Bayar ${desc}` },
                        {
                            coaId: ACCOUNTING_COA_IDS.CREDIT_CARD,
                            debit: 0,
                            credit: feeMode === "LIMIT" ? payAmount + feeAmt : payAmount,
                            note: "Tagihan CC baru",
                        },
                    ];
                    if (feeAmt > 0) {
                        mutations.push({ coaId: ACCOUNTING_COA_IDS.FINANCE_FEE, debit: feeAmt, credit: 0, note: "Biaya admin CC" });
                        if (feeMode === "BANK") {
                            await assertSufficientAssetBalance(tx, ACCOUNTING_COA_IDS.BANK_PAYROLL, feeAmt);
                            mutations.push({ coaId: ACCOUNTING_COA_IDS.BANK_PAYROLL, debit: 0, credit: feeAmt, note: "Fee CC dari bank" });
                        }
                    }
                    journalId = await insertBalancedJournal(tx, {
                        journalDate: input.paid_date,
                        referenceType: "CC_ROLLOVER",
                        referenceId: `${plan.loan_journal_id}:${periodKey}`,
                        periodKey,
                        description: desc,
                        recordedBy: input.recorded_by ?? "Suami",
                        idempotencyKey: idemKey,
                        mutations,
                    });
                } else if (plan.kind === "EXTERNAL_INSTALLMENT") {
                    const targetLiabilityCoa = plan.coa_id || ACCOUNTING_COA_IDS.EXTERNAL_LIABILITY;
                    const feeAmt = input.fee_amount ?? 0;
                    const hasPlanSplit =
                        plan.principal_per_month !== undefined ||
                        plan.interest_per_month !== undefined;
                    const hasInputSplit = input.principal_amount !== undefined;

                    if (!hasPlanSplit && !hasInputSplit) {
                        throw new BadRequestError(
                            "Rincian pokok dan bunga cicilan wajib diisi terlebih dahulu sebelum membayar.",
                        );
                    }

                    let principalAmt = 0;
                    let interestAmt = 0;
                    if (hasInputSplit) {
                        principalAmt = input.principal_amount ?? 0;
                        interestAmt = input.interest_amount ?? 0;
                        if (principalAmt + interestAmt <= 0) {
                            throw new BadRequestError("Total pokok + bunga harus lebih dari 0.");
                        }
                    } else if (input.amount === undefined) {
                        principalAmt = plan.principal_per_month ?? payAmount;
                        interestAmt = plan.interest_per_month ?? 0;
                    } else {
                        interestAmt = Math.min(plan.interest_per_month ?? 0, payAmount);
                        principalAmt = payAmount - interestAmt;
                    }
                    const totalExpenseFee = interestAmt + feeAmt;
                    const mutations: MutationInput[] = [];
                    if (principalAmt > 0) {
                        mutations.push({
                            coaId: targetLiabilityCoa,
                            debit: principalAmt,
                            credit: 0,
                            note: `Pokok ${desc}`,
                        });
                    }
                    if (totalExpenseFee > 0) {
                        mutations.push({
                            coaId: ACCOUNTING_COA_IDS.FINANCE_FEE,
                            debit: totalExpenseFee,
                            credit: 0,
                            note: interestAmt > 0 ? `Bunga/Admin ${desc}` : `Admin ${desc}`,
                        });
                    }
                    await assertSufficientAssetBalance(tx, sourceCoaId, principalAmt + totalExpenseFee);
                    mutations.push({
                        coaId: sourceCoaId,
                        debit: 0,
                        credit: principalAmt + totalExpenseFee,
                        note: "Pembayaran cicilan bank",
                    });
                    journalId = await insertBalancedJournal(tx, {
                        journalDate: input.paid_date,
                        referenceType: "BILL_PAYMENT",
                        referenceId: `${plan.loan_journal_id}:${periodKey}`,
                        periodKey,
                        description: desc,
                        recordedBy: input.recorded_by ?? "Suami",
                        idempotencyKey: idemKey,
                        mutations,
                    });
                } else {
                    // Internal Debt Installment (Cicilan Tabungan): balanced ASSET Tabungan <-> ASSET Kas
                    await assertSufficientAssetBalance(tx, sourceCoaId, payAmount);
                    journalId = await insertBalancedJournal(tx, {
                        journalDate: input.paid_date,
                        referenceType: "DEBT_INSTALLMENT",
                        referenceId: `${plan.loan_journal_id}:${periodKey}`,
                        periodKey,
                        description: desc,
                        recordedBy: input.recorded_by ?? "Suami",
                        idempotencyKey: idemKey,
                        mutations: [
                            { coaId: ACCOUNTING_COA_IDS.SAVINGS_FAMILY, debit: payAmount, credit: 0, note: "Saldo tabungan kembali" },
                            { coaId: sourceCoaId, debit: 0, credit: payAmount, note: `Potong kas ${periodKey}` },
                        ],
                    });
                }

                const updatedPlans = [...plans];
                updatedPlans[planIndex] = { ...plan, paid_periods: [...paidPeriods, periodKey] };

                await tx
                    .update(accountingGroups)
                    .set({
                        meta: { ...debtGroup!.meta, installments: updatedPlans },
                        modifiedOn: new Date(),
                    })
                    .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.INTERNAL_DEBT));

                return { journal_id: journalId, status: "PAID" as const };
            });
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : "";
            if (msg.includes("uq_journal_idempotency") || msg.includes("duplicate key")) {
                throw new ConflictError("Pembayaran duplikat terdeteksi (idempotency)");
            }
            throw err;
        }
    },

    async reverseJournal(journalId: string, reversalDate?: string) {
        return accountingDb.transaction(async (tx) => {
            const [orig] = await tx
                .select()
                .from(accountingLedgerJournals)
                .where(eq(accountingLedgerJournals.id, journalId));

            if (!orig) {
                throw new NotFoundError("Catatan tidak ditemukan");
            }
            if (orig.isReversed) {
                throw new BadRequestError("Catatan ini sudah dibatalkan sebelumnya");
            }
            if (orig.isPreCutoff) {
                throw new BadRequestError("Catatan sebelum saldo awal tidak dapat dibatalkan");
            }
            if (orig.referenceType === "REVERSAL") {
                throw new BadRequestError("Catatan pembalik tidak dapat dibatalkan lagi");
            }
            if (orig.referenceType === "OPENING_BALANCE") {
                throw new BadRequestError("Saldo awal hanya bisa diubah lewat menu Saldo Awal");
            }

            const origMutations = await tx
                .select()
                .from(accountingLedgerMutations)
                .where(eq(accountingLedgerMutations.journalId, journalId));

            const revDate = reversalDate ?? new Date().toISOString().slice(0, 10);
            const reversalJournalId = await insertBalancedJournal(tx, {
                journalDate: revDate,
                referenceType: "REVERSAL",
                referenceId: orig.id,
                periodKey: toPeriodKey(revDate),
                description: `Pembalik: ${orig.description}`,
                recordedBy: orig.recordedBy,
                reversedJournalId: orig.id,
                mutations: origMutations.map((m) => ({
                    coaId: m.coaId,
                    debit: m.credit,
                    credit: m.debit,
                    note: `Pembalik mutasi ${m.id}`,
                    ownerScope: m.ownerScope,
                    ownerUserId: m.ownerUserId,
                })),
            });

            await tx
                .update(accountingLedgerJournals)
                .set({ isReversed: true })
                .where(eq(accountingLedgerJournals.id, orig.id));

            // Restore bill / installment status if reversing a payment
            if (
                (orig.referenceType === "BILL_PAYMENT" ||
                    orig.referenceType === "DEBT_INSTALLMENT" ||
                    orig.referenceType === "CC_ROLLOVER") &&
                orig.referenceId
            ) {
                if (orig.referenceId.includes(":")) {
                    const [loanId, pk] = orig.referenceId.split(":");
                    const [debtGroup] = await tx
                        .select()
                        .from(accountingGroups)
                        .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.INTERNAL_DEBT));
                    if (debtGroup) {
                        const plans = (debtGroup.meta.installments ?? []).map((p) =>
                            p.loan_journal_id === loanId
                                ? { ...p, paid_periods: (p.paid_periods ?? []).filter((x) => x !== pk) }
                                : p,
                        );
                        await tx
                            .update(accountingGroups)
                            .set({ meta: { ...debtGroup.meta, installments: plans }, modifiedOn: new Date() })
                            .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.INTERNAL_DEBT));
                    }
                } else if (orig.referenceId.startsWith("bill_")) {
                    await tx
                        .delete(accountingBudgetAdjustments)
                        .where(eq(accountingBudgetAdjustments.journalId, orig.id));
                    const [billsGroup] = await tx
                        .select()
                        .from(accountingGroups)
                        .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.EXPENSE_BILLS));
                    const debitMut = origMutations.find((m) => m.debit > 0);
                    if (billsGroup && debitMut) {
                        const currentBills = billsGroup.meta.bills ?? [];
                        const existingPartial = currentBills.find((b) => b.id === orig.referenceId);
                        const updatedBills: ScheduledBillEntry[] = existingPartial
                            ? currentBills.map((b) =>
                                  b.id === orig.referenceId
                                      ? {
                                            ...b,
                                            amount: b.amount + debitMut.debit,
                                            paid_amount: Math.max(
                                                0,
                                                (b.paid_amount ?? debitMut.debit) - debitMut.debit,
                                            ),
                                            original_amount:
                                                b.original_amount ??
                                                b.amount + (b.paid_amount ?? 0),
                                        }
                                      : b,
                              )
                            : [
                                  ...currentBills,
                                  {
                                      id: orig.referenceId,
                                      title: orig.description,
                                      amount: debitMut.debit,
                                      original_amount: debitMut.debit,
                                      paid_amount: 0,
                                      coa_id: debitMut.coaId,
                                      due_date: orig.journalDate,
                                      period_key: orig.periodKey,
                                  },
                              ];
                        await tx
                            .update(accountingGroups)
                            .set({
                                meta: {
                                    ...billsGroup.meta,
                                    bills: updatedBills,
                                },
                                modifiedOn: new Date(),
                            })
                            .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.EXPENSE_BILLS));
                    }
                }
            }

            return { reversal_journal_id: reversalJournalId, reversed_journal_id: orig.id };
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
            payment_type: "BILL_PAYMENT" | "DEBT_INSTALLMENT";
            title: string;
            amount: number;
            due_date: string;
            period_key: string;
            year: string;
            status: "unpaid" | "paid";
            loan_journal_id?: string;
            coa_id?: string | null;
            tenor?: number;
            start_period?: string;
            end_period?: string;
            due_day?: number;
        };

        const items: BillListItem[] = [];

        if (status === "unpaid") {
            for (const b of billsGroup?.meta.bills ?? []) {
                items.push({
                    id: b.id,
                    kind: "BILL",
                    payment_type: "BILL_PAYMENT",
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
                const dueDayStr = String(Math.min(28, plan.due_day ?? 28)).padStart(2, "0");
                plan.schedule.forEach((pk, idx) => {
                    if (!paidSet.has(pk)) {
                        const isExternal = plan.kind === "EXTERNAL_INSTALLMENT";
                        items.push({
                            id: `${plan.loan_journal_id}:${pk}`,
                            kind: "INSTALLMENT",
                            payment_type: isExternal ? "BILL_PAYMENT" : "DEBT_INSTALLMENT",
                            title: `${plan.title} (${idx + 1}/${plan.tenor})`,
                            amount: plan.per_month,
                            due_date: `${pk}-${dueDayStr}`,
                            period_key: pk,
                            year: pk.slice(0, 4),
                            status: "unpaid",
                            loan_journal_id: plan.loan_journal_id,
                            coa_id: plan.coa_id ?? null,
                            tenor: plan.tenor,
                            start_period: plan.schedule[0],
                            end_period: plan.schedule[plan.schedule.length - 1],
                            due_day: plan.due_day ?? 28,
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
                })
                .from(accountingLedgerJournals)
                .innerJoin(
                    accountingLedgerMutations,
                    eq(accountingLedgerMutations.journalId, accountingLedgerJournals.id),
                )
                .where(
                    and(
                        inArray(accountingLedgerJournals.referenceType, ["BILL_PAYMENT", "DEBT_INSTALLMENT"]),
                        eq(accountingLedgerJournals.isReversed, false),
                    ),
                )
                .orderBy(desc(accountingLedgerJournals.journalDate));

            const agg = new Map<
                string,
                {
                    id: string;
                    journalDate: string;
                    referenceType: string;
                    periodKey: string;
                    description: string;
                    totalAmount: number;
                }
            >();
            for (const row of paidJournals) {
                if (row.debit <= 0) continue;
                const prev = agg.get(row.id);
                if (prev) {
                    prev.totalAmount += row.debit;
                } else {
                    agg.set(row.id, {
                        id: row.id,
                        journalDate: row.journalDate,
                        referenceType: row.referenceType,
                        periodKey: row.periodKey,
                        description: row.description,
                        totalAmount: row.debit,
                    });
                }
            }
            for (const row of agg.values()) {
                items.push({
                    id: row.id,
                    kind: row.referenceType === "DEBT_INSTALLMENT" ? "INSTALLMENT" : "BILL",
                    payment_type: row.referenceType === "DEBT_INSTALLMENT" ? "DEBT_INSTALLMENT" : "BILL_PAYMENT",
                    title: row.description,
                    amount: row.totalAmount,
                    due_date: row.journalDate,
                    period_key: row.periodKey,
                    year: row.periodKey.slice(0, 4),
                    status: "paid",
                });
            }
        }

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

    async updateBillOrInstallment(
        id: string,
        patch: {
            title?: string;
            amount?: number;
            due_date?: string;
            monthly_amount?: number;
            principal_per_month?: number;
            interest_per_month?: number;
            remaining_months?: number;
            start_period?: string;
            end_period?: string;
            due_day?: number;
            coa_id?: string | null;
            is_recurring?: boolean;
        },
    ) {
        return accountingDb.transaction(async (tx) => {
            const groups = await tx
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

            // Check recurring bills first
            const bills = billsGroup?.meta.bills ?? [];
            const billIdx = bills.findIndex((b) => b.id === id);
            if (billIdx !== -1) {
                const current = bills[billIdx];
                const nextDueDate = patch.due_date ?? current.due_date;
                const updatedBill: ScheduledBillEntry = {
                    ...current,
                    title: patch.title?.trim() ?? current.title,
                    amount: patch.amount ?? current.amount,
                    due_date: nextDueDate,
                    period_key: resolvePaydayCycleKeyFromDate(nextDueDate),
                    coa_id: patch.coa_id || current.coa_id,
                    ...(patch.is_recurring !== undefined ? { is_recurring: patch.is_recurring } : {}),
                };
                const updatedBills = [...bills];
                updatedBills[billIdx] = updatedBill;

                await tx
                    .update(accountingGroups)
                    .set({
                        meta: { ...billsGroup!.meta, bills: updatedBills },
                        modifiedOn: new Date(),
                    })
                    .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.EXPENSE_BILLS));

                return updatedBill;
            }

            // Check installments (strip :YYYY-MM if passed)
            const baseId = id.includes(":") ? id.split(":")[0] : id;
            const plans = debtGroup?.meta.installments ?? [];
            const planIdx = plans.findIndex((p) => p.loan_journal_id === baseId);
            if (planIdx === -1) {
                throw new NotFoundError("Bill or installment not found");
            }

            const current = plans[planIdx];
            const startPeriod = patch.start_period ?? current.schedule[0] ?? formatPeriodKey(new Date().getFullYear(), new Date().getMonth() + 1);
            let months = patch.remaining_months ?? 0;
            if (months <= 0 && patch.end_period) {
                months = diffMonthsInclusive(startPeriod, patch.end_period);
            }
            if (months <= 0) {
                months = current.schedule.length;
            }

            const nextSchedule = Array.from({ length: months }, (_, i) =>
                addMonthsPeriod(startPeriod, i),
            );
            const nextPrincipal = patch.principal_per_month ?? current.principal_per_month;
            const nextInterest = patch.interest_per_month ?? current.interest_per_month;
            const perMonth =
                patch.monthly_amount ??
                patch.amount ??
                (patch.principal_per_month !== undefined || patch.interest_per_month !== undefined
                    ? (nextPrincipal ?? 0) + (nextInterest ?? 0)
                    : current.per_month);
            const updatedPlan: InstallmentPlanEntry = {
                ...current,
                title: patch.title?.trim() ?? current.title,
                per_month: perMonth,
                ...(nextPrincipal !== undefined ? { principal_per_month: nextPrincipal } : {}),
                ...(nextInterest !== undefined ? { interest_per_month: nextInterest } : {}),
                tenor: nextSchedule.length,
                total: perMonth * nextSchedule.length,
                due_day: patch.due_day ?? current.due_day ?? 28,
                coa_id: patch.coa_id !== undefined ? patch.coa_id : current.coa_id,
                schedule: nextSchedule,
            };

            const updatedPlans = [...plans];
            updatedPlans[planIdx] = updatedPlan;

            await tx
                .update(accountingGroups)
                .set({
                    meta: { ...debtGroup!.meta, installments: updatedPlans },
                    modifiedOn: new Date(),
                })
                .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.INTERNAL_DEBT));

            return updatedPlan;
        });
    },

    async deleteBillOrInstallment(id: string) {
        return accountingDb.transaction(async (tx) => {
            const groups = await tx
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

            const bills = billsGroup?.meta.bills ?? [];
            if (bills.some((b) => b.id === id)) {
                await tx
                    .update(accountingGroups)
                    .set({
                        meta: { ...billsGroup!.meta, bills: bills.filter((b) => b.id !== id) },
                        modifiedOn: new Date(),
                    })
                    .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.EXPENSE_BILLS));
                return { id, deleted: true };
            }

            const baseId = id.includes(":") ? id.split(":")[0] : id;
            const plans = debtGroup?.meta.installments ?? [];
            if (plans.some((p) => p.loan_journal_id === baseId)) {
                await tx
                    .update(accountingGroups)
                    .set({
                        meta: {
                            ...debtGroup!.meta,
                            installments: plans.filter((p) => p.loan_journal_id !== baseId),
                        },
                        modifiedOn: new Date(),
                    })
                    .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.INTERNAL_DEBT));
                return { id: baseId, deleted: true };
            }

            throw new NotFoundError("Bill or installment not found");
        });
    },

    async setBillVisibility(id: string, isHidden: boolean) {
        return accountingDb.transaction(async (tx) => {
            const groups = await tx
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

            const bills = billsGroup?.meta.bills ?? [];
            const billIdx = bills.findIndex((b) => b.id === id);
            if (billIdx !== -1) {
                const updated = bills.map((b, idx) =>
                    idx === billIdx ? { ...b, is_hidden: isHidden } : b,
                );
                await tx
                    .update(accountingGroups)
                    .set({
                        meta: { ...billsGroup!.meta, bills: updated },
                        modifiedOn: new Date(),
                    })
                    .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.EXPENSE_BILLS));
                return { id, is_hidden: isHidden };
            }

            const baseId = id.includes(":") ? id.split(":")[0] : id;
            const plans = debtGroup?.meta.installments ?? [];
            const planIdx = plans.findIndex((p) => p.loan_journal_id === baseId);
            if (planIdx !== -1) {
                const updated = plans.map((p, idx) =>
                    idx === planIdx ? { ...p, is_hidden: isHidden } : p,
                );
                await tx
                    .update(accountingGroups)
                    .set({
                        meta: { ...debtGroup!.meta, installments: updated },
                        modifiedOn: new Date(),
                    })
                    .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.INTERNAL_DEBT));
                return { id: baseId, is_hidden: isHidden };
            }

            throw new NotFoundError("Bill or installment not found");
        });
    },

    async setHiddenBillMembers(hiddenMemberIds: string[]) {
        return accountingDb.transaction(async (tx) => {
            const [billsGroup] = await tx
                .select()
                .from(accountingGroups)
                .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.EXPENSE_BILLS));
            if (!billsGroup) {
                throw new NotFoundError("EXPENSE_BILLS group not found");
            }
            const uniqueIds = [...new Set(hiddenMemberIds)];
            await tx
                .update(accountingGroups)
                .set({
                    meta: { ...billsGroup.meta, hidden_member_ids: uniqueIds },
                    modifiedOn: new Date(),
                })
                .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.EXPENSE_BILLS));
            return { hidden_member_ids: uniqueIds };
        });
    },
};
