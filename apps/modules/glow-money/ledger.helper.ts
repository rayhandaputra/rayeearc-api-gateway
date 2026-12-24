import { inArray } from "drizzle-orm";
import { ulid } from "ulid";
import { BadRequestError } from "../../builder";
import {
    accountingCoas,
    accountingDb,
    accountingLedgerJournals,
    accountingLedgerMutations,
    users,
    type JournalReferenceType,
    type OwnerScope,
} from "../../core/database/accounting-db";

export type DbTx = Parameters<Parameters<typeof accountingDb.transaction>[0]>[0];

export interface MutationInput {
    coaId: string;
    debit?: number;
    credit?: number;
    note?: string | null;
    ownerScope?: OwnerScope;
    ownerUserId?: string | null;
}

export interface JournalInput {
    journalDate: string;
    referenceType: JournalReferenceType;
    referenceId?: string | null;
    periodKey: string;
    description: string;
    recordedBy?: string | null;
    idempotencyKey?: string | null;
    reversedJournalId?: string | null;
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

    // Derive default ownerScope / ownerUserId from COA if not explicitly provided
    const coaIds = [...new Set(input.mutations.map((m) => m.coaId))];
    const coaRows = await tx
        .select()
        .from(accountingCoas)
        .where(inArray(accountingCoas.id, coaIds));
    const userIds = [
        ...new Set(coaRows.map((c) => c.fundHolderUserId).filter((x): x is string => Boolean(x))),
    ];
    const userRows =
        userIds.length > 0
            ? await tx.select().from(users).where(inArray(users.id, userIds))
            : [];

    const coaMap = new Map(coaRows.map((c) => [c.id, c]));
    const userMap = new Map(userRows.map((u) => [u.id, u]));

    const resolveOwner = (m: MutationInput): { scope: OwnerScope; userId: string | null } => {
        if (m.ownerScope) {
            return { scope: m.ownerScope, userId: m.ownerUserId ?? null };
        }
        const coa = coaMap.get(m.coaId);
        if (!coa || coa.isFamilyBudget || !coa.fundHolderUserId) {
            return { scope: "SHARED", userId: null };
        }
        const holder = userMap.get(coa.fundHolderUserId);
        const lbl = (holder?.memberLabel ?? "").toLowerCase();
        if (lbl.includes("istri")) return { scope: "WIFE", userId: coa.fundHolderUserId };
        if (lbl.includes("suami")) return { scope: "HUSBAND", userId: coa.fundHolderUserId };
        return { scope: "SHARED", userId: coa.fundHolderUserId };
    };

    const journalId = ulid();
    await tx.insert(accountingLedgerJournals).values({
        id: journalId,
        journalDate: input.journalDate,
        referenceType: input.referenceType,
        referenceId: input.referenceId ?? null,
        periodKey: input.periodKey,
        description: input.description,
        recordedBy: input.recordedBy ?? null,
        idempotencyKey: input.idempotencyKey ?? null,
        reversedJournalId: input.reversedJournalId ?? null,
    });

    await tx.insert(accountingLedgerMutations).values(
        input.mutations.map((m) => {
            const owner = resolveOwner(m);
            return {
                id: ulid(),
                journalId,
                coaId: m.coaId,
                debit: Math.trunc(m.debit ?? 0),
                credit: Math.trunc(m.credit ?? 0),
                note: m.note ?? null,
                ownerScope: owner.scope,
                ownerUserId: owner.userId,
            };
        }),
    );

    return journalId;
}
