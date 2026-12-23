import { ulid } from "ulid";
import { BadRequestError } from "../../builder";
import {
    accountingDb,
    accountingLedgerJournals,
    accountingLedgerMutations,
    type JournalReferenceType,
} from "../../core/database/accounting-db";

export type DbTx = Parameters<Parameters<typeof accountingDb.transaction>[0]>[0];

export interface MutationInput {
    coaId: string;
    debit?: number;
    credit?: number;
    note?: string | null;
}

export interface JournalInput {
    journalDate: string;
    referenceType: JournalReferenceType;
    referenceId?: string | null;
    periodKey: string;
    description: string;
    recordedBy?: string | null;
    mutations: MutationInput[];
}

export const toPeriodKey = (dateStr: string) => dateStr.slice(0, 7);

export const formatPeriodKey = (year: number, month: number) =>
    `${year}-${String(month).padStart(2, "0")}`;

export async function insertBalancedJournal(tx: DbTx, input: JournalInput) {
    let totalDebit = 0;
    let totalCredit = 0;

    for (const m of input.mutations) {
        const d = Math.trunc(m.debit ?? 0);
        const c = Math.trunc(m.credit ?? 0);
        if (d < 0 || c < 0 || (d > 0 && c > 0)) {
            throw new BadRequestError("Invalid mutation debit/credit values");
        }
        totalDebit += d;
        totalCredit += c;
    }

    if (totalDebit !== totalCredit || totalDebit === 0) {
        throw new BadRequestError(
            `Unbalanced journal entry: debit=${totalDebit}, credit=${totalCredit}`,
        );
    }

    const journalId = ulid();
    await tx.insert(accountingLedgerJournals).values({
        id: journalId,
        journalDate: input.journalDate,
        referenceType: input.referenceType,
        referenceId: input.referenceId ?? null,
        periodKey: input.periodKey,
        description: input.description,
        recordedBy: input.recordedBy ?? null,
    });

    await tx.insert(accountingLedgerMutations).values(
        input.mutations.map((m) => ({
            id: ulid(),
            journalId,
            coaId: m.coaId,
            debit: Math.trunc(m.debit ?? 0),
            credit: Math.trunc(m.credit ?? 0),
            note: m.note ?? null,
        })),
    );

    return journalId;
}
