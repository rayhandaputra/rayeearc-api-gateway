import { and, eq, gte, lte } from "drizzle-orm";
import { BadRequestError, ConflictError, NotFoundError } from "../../builder";
import {
    accountingDb,
    accountingGroups,
    accountingLedgerJournals,
    accountingLedgerMutations,
    type SalaryScheduleEntry,
} from "../../core/database/accounting-db";
import { ACCOUNTING_COA_IDS, ACCOUNTING_GROUP_IDS } from "./constant";
import { formatPeriodKey, insertBalancedJournal } from "./ledger.helper";

const MONTH_NAMES_ID = [
    "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
    "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
];

function resolveScheduledAmount(schedules: SalaryScheduleEntry[], periodKey: string): number {
    const sorted = [...schedules].sort((a, b) => a.effective_from.localeCompare(b.effective_from));
    let matched = 0;
    for (const s of sorted) {
        if (s.effective_from <= periodKey) {
            matched = s.amount;
        }
    }
    return matched;
}

function getTodayParts(): { year: number; month: number; day: number; iso: string } {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth() + 1;
    const d = now.getDate();
    return {
        year: y,
        month: m,
        day: d,
        iso: `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
    };
}

function isOnOrAfterPayday(year: number, month: number, payday: number): boolean {
    const today = getTodayParts();
    if (today.year > year) return true;
    if (today.year < year) return false;
    if (today.month > month) return true;
    if (today.month < month) return false;
    return today.day >= payday;
}

function nextPeriod(periodKey: string): string {
    const [y, m] = periodKey.split("-").map(Number);
    if (m === 12) return formatPeriodKey(y + 1, 1);
    return formatPeriodKey(y, m + 1);
}

export const salaryService = {
    async ensureSalaryPosted(year: number, month: number) {
        const periodKey = formatPeriodKey(year, month);
        const prevYearKey = formatPeriodKey(year - 1, month);

        const [group] = await accountingDb
            .select()
            .from(accountingGroups)
            .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.FIXED_SALARY_PKWTT));

        if (!group) {
            throw new NotFoundError("FIXED_SALARY_PKWTT group not found");
        }

        const payday = group.meta.payday ?? 28;
        const schedules = group.meta.schedules ?? [];
        const scheduledAmount = resolveScheduledAmount(schedules, periodKey);
        const prevYearAmount = resolveScheduledAmount(schedules, prevYearKey);
        const deltaFromPrevYear = prevYearAmount > 0 ? scheduledAmount - prevYearAmount : 0;

        // Check if already posted
        const [existing] = await accountingDb
            .select()
            .from(accountingLedgerJournals)
            .where(
                and(
                    eq(accountingLedgerJournals.referenceType, "AUTO_SALARY"),
                    eq(accountingLedgerJournals.periodKey, periodKey),
                ),
            );

        if (existing && !existing.isReversed) {
            const muts = await accountingDb
                .select()
                .from(accountingLedgerMutations)
                .where(eq(accountingLedgerMutations.journalId, existing.id));
            const postedAmount =
                muts.find((m) => m.coaId === ACCOUNTING_COA_IDS.SALARY_PKWTT)?.credit ??
                scheduledAmount;

            return {
                period_key: periodKey,
                status: "POSTED" as const,
                amount: postedAmount,
                payday,
                delta_from_prev_year: deltaFromPrevYear,
                journal_id: existing.id,
            };
        }

        // Before 2026-12 is pre-recording: no salary projection and no confirmation allowed.
        if (periodKey < "2026-12") {
            return {
                period_key: periodKey,
                status: "PRE_RECORDING" as const,
                amount: 0,
                payday,
                delta_from_prev_year: 0,
                journal_id: null,
                label: "Sebelum mulai pencatatan",
            };
        }

        // Never auto-post salary without explicit user confirmation ("Konfirmasi Gaji Masuk").
        return {
            period_key: periodKey,
            status: "PROJECTED" as const,
            amount: scheduledAmount,
            payday,
            delta_from_prev_year: deltaFromPrevYear,
            journal_id: null,
        };
    },

    async confirmSalary(input: {
        year: number;
        month: number;
        amount?: number;
        received_date?: string;
        wallet_coa_id?: string;
        idempotency_key?: string;
    }) {
        const periodKey = formatPeriodKey(input.year, input.month);
        if (periodKey < "2026-12") {
            throw new BadRequestError(
                "Periode sebelum Desember 2026 adalah pra-pencatatan. Konfirmasi gaji ditolak.",
            );
        }
        const [group] = await accountingDb
            .select()
            .from(accountingGroups)
            .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.FIXED_SALARY_PKWTT));

        if (!group) {
            throw new NotFoundError("FIXED_SALARY_PKWTT group not found");
        }

        const payday = group.meta.payday ?? 28;
        const schedules = group.meta.schedules ?? [];
        const scheduledAmount = resolveScheduledAmount(schedules, periodKey);
        const finalAmount = input.amount ?? scheduledAmount;
        if (finalAmount <= 0) {
            throw new BadRequestError("Nominal gaji harus lebih dari 0");
        }

        const receivedDate =
            input.received_date ?? `${periodKey}-${String(payday).padStart(2, "0")}`;
        const walletCoaId = input.wallet_coa_id ?? ACCOUNTING_COA_IDS.BANK_PAYROLL;
        const monthLabel = `${MONTH_NAMES_ID[input.month - 1]} ${input.year}`;
        const idemKey = input.idempotency_key || `auto_salary:${periodKey}`;

        try {
            const journalId = await accountingDb.transaction(async (tx) => {
                const [existing] = await tx
                    .select({ id: accountingLedgerJournals.id, isReversed: accountingLedgerJournals.isReversed })
                    .from(accountingLedgerJournals)
                    .where(
                        and(
                            eq(accountingLedgerJournals.referenceType, "AUTO_SALARY"),
                            eq(accountingLedgerJournals.periodKey, periodKey),
                        ),
                    );

                if (existing && !existing.isReversed) {
                    throw new ConflictError(`Gaji periode ${periodKey} sudah dikonfirmasi`);
                }

                return insertBalancedJournal(tx, {
                    journalDate: receivedDate,
                    referenceType: "AUTO_SALARY",
                    referenceId: periodKey,
                    periodKey,
                    description: `Gaji Tetap PKWTT ${monthLabel}`,
                    recordedBy: "Suami",
                    idempotencyKey: idemKey,
                    mutations: [
                        {
                            coaId: walletCoaId,
                            debit: finalAmount,
                            credit: 0,
                            note: `Konfirmasi gaji masuk ${receivedDate}`,
                        },
                        {
                            coaId: ACCOUNTING_COA_IDS.SALARY_PKWTT,
                            debit: 0,
                            credit: finalAmount,
                            note: `Gaji PKWTT ${monthLabel}`,
                        },
                    ],
                });
            });

            return {
                period_key: periodKey,
                status: "POSTED" as const,
                amount: finalAmount,
                received_date: receivedDate,
                journal_id: journalId,
            };
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : "";
            if (msg.includes("uq_auto_salary_period") || msg.includes("uq_journal_idempotency") || msg.includes("duplicate key")) {
                throw new ConflictError(`Gaji periode ${periodKey} sudah dikonfirmasi`);
            }
            throw err;
        }
    },

    async getTimeline(from: string, to: string) {
        if (from > to) {
            throw new BadRequestError("`from` period must be <= `to` period");
        }

        const [group] = await accountingDb
            .select()
            .from(accountingGroups)
            .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.FIXED_SALARY_PKWTT));

        const schedules = group?.meta.schedules ?? [];
        const payday = group?.meta.payday ?? 28;

        const journals = await accountingDb
            .select({
                periodKey: accountingLedgerJournals.periodKey,
                credit: accountingLedgerMutations.credit,
            })
            .from(accountingLedgerJournals)
            .innerJoin(
                accountingLedgerMutations,
                eq(accountingLedgerMutations.journalId, accountingLedgerJournals.id),
            )
            .where(
                and(
                    eq(accountingLedgerJournals.referenceType, "AUTO_SALARY"),
                    eq(accountingLedgerJournals.isReversed, false),
                    eq(accountingLedgerMutations.coaId, ACCOUNTING_COA_IDS.SALARY_PKWTT),
                    gte(accountingLedgerJournals.periodKey, from),
                    lte(accountingLedgerJournals.periodKey, to),
                ),
            );

        const postedMap = new Map<string, number>();
        for (const j of journals) {
            postedMap.set(j.periodKey, j.credit);
        }

        const items: Array<{
            period_key: string;
            label: string;
            amount: number;
            source: "JOURNAL" | "SCHEDULE";
            status_ui: "POSTED" | "PROJECTED" | "PRE_RECORDING";
            is_transition: boolean;
            delta_prev: number;
        }> = [];

        let cursor = from;
        let prevAmount: number | null = null;
        let guard = 0;

        while (cursor <= to && guard < 120) {
            guard += 1;
            const [y, m] = cursor.split("-").map(Number);
            const posted = postedMap.get(cursor);
            const isPreRecording = cursor < "2026-12" && posted === undefined;

            if (isPreRecording) {
                items.push({
                    period_key: cursor,
                    label: `${MONTH_NAMES_ID[m - 1]} ${y}`,
                    amount: 0,
                    source: "SCHEDULE",
                    status_ui: "PRE_RECORDING",
                    is_transition: false,
                    delta_prev: 0,
                });
                cursor = nextPeriod(cursor);
                continue;
            }

            const amount = posted ?? resolveScheduledAmount(schedules, cursor);
            const source = posted !== undefined ? "JOURNAL" : "SCHEDULE";
            const status_ui = posted !== undefined ? "POSTED" : "PROJECTED";
            const delta_prev = prevAmount !== null ? amount - prevAmount : 0;
            const is_transition = prevAmount !== null && amount !== prevAmount;

            items.push({
                period_key: cursor,
                label: `${MONTH_NAMES_ID[m - 1]} ${y}`,
                amount,
                source,
                status_ui,
                is_transition,
                delta_prev,
            });

            prevAmount = amount;
            cursor = nextPeriod(cursor);
        }

        return { payday, schedules, timeline: items };
    },

    async upsertSchedule(effectiveFrom: string, amount: number) {
        return accountingDb.transaction(async (tx) => {
            const [group] = await tx
                .select()
                .from(accountingGroups)
                .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.FIXED_SALARY_PKWTT));

            if (!group) {
                throw new NotFoundError("FIXED_SALARY_PKWTT group not found");
            }

            const existing = (group.meta.schedules ?? []).filter(
                (s) => s.effective_from !== effectiveFrom,
            );
            const updatedSchedules = [...existing, { effective_from: effectiveFrom, amount }].sort(
                (a, b) => a.effective_from.localeCompare(b.effective_from),
            );

            await tx
                .update(accountingGroups)
                .set({
                    meta: { ...group.meta, schedules: updatedSchedules },
                    modifiedOn: new Date(),
                })
                .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.FIXED_SALARY_PKWTT));

            return { schedules: updatedSchedules };
        });
    },
};
