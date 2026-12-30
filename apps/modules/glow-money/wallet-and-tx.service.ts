import { and, eq, or } from "drizzle-orm";
import { ulid } from "ulid";
import { BadRequestError, NotFoundError } from "../../builder";
import {
    accountingCoas,
    accountingDb,
    accountingLedgerJournals,
    accountingLedgerMutations,
} from "../../core/database/accounting-db";
import { ACCOUNTING_COA_IDS, ACCOUNTING_GROUP_IDS } from "./constant";
import { resolveActivePaydayCycle } from "./formula.service";
import { insertBalancedJournal, resolvePaydayCycleKeyFromDate } from "./ledger.helper";

export const walletAndTxService = {
    async createWallet(params: {
        familyCode: string;
        userId: string;
        name: string;
        holderUserId?: string | null;
        initialDeposit?: number;
        walletType?: "CASH" | "CREDIT";
        creditLimit?: number;
        recordedBy?: string;
    }) {
        const cleanName = params.name?.trim();
        if (!cleanName) throw new BadRequestError("Nama dompet/wallet wajib diisi.");

        const isCredit = params.walletType === "CREDIT";
        const coaId = `coa_${ulid().slice(-10).toLowerCase()}`;
        const code = `${isCredit ? "21" : "11"}${Math.floor(10 + Math.random() * 89)}`;
        await accountingDb.insert(accountingCoas).values({
            id: coaId,
            familyCode: params.familyCode,
            groupId: isCredit
                ? ACCOUNTING_GROUP_IDS.CREDIT_CARD_LIMIT
                : ACCOUNTING_GROUP_IDS.LIQUID_ASSETS,
            code,
            name: cleanName,
            type: isCredit ? "LIABILITY" : "ASSET",
            colorHex: isCredit ? "#DC2626" : "#A63D17",
            sortOrder: 90,
            monthlyBudget: isCredit ? Math.max(0, Math.round(params.creditLimit ?? 0)) : 0,
            fundHolderUserId: params.holderUserId ?? params.userId,
            isFamilyBudget: params.holderUserId === null,
            isSpendableCash: !isCredit,
            isActive: true,
        });

        const initAmt = Math.round(params.initialDeposit ?? 0);
        if (!isCredit && initAmt > 0) {
            await this.depositWallet({
                familyCode: params.familyCode,
                userId: params.userId,
                coaId,
                amount: initAmt,
                note: `Saldo awal ${cleanName}`,
                recordedBy: params.recordedBy ?? "Suami",
            });
        }
        return { id: coaId, name: cleanName, is_credit: isCredit };
    },

    async updateWallet(params: {
        coaId: string;
        familyCode: string;
        name?: string;
        holderUserId?: string | null;
    }) {
        const [coa] = await accountingDb
            .select()
            .from(accountingCoas)
            .where(
                and(
                    eq(accountingCoas.id, params.coaId),
                    eq(accountingCoas.familyCode, params.familyCode),
                    or(
                        eq(accountingCoas.type, "ASSET"),
                        eq(accountingCoas.groupId, ACCOUNTING_GROUP_IDS.CREDIT_CARD_LIMIT),
                    ),
                ),
            );
        if (!coa) throw new NotFoundError("Dompet tidak ditemukan.");

        await accountingDb
            .update(accountingCoas)
            .set({
                ...(params.name?.trim() ? { name: params.name.trim() } : {}),
                ...(params.holderUserId !== undefined
                    ? {
                          fundHolderUserId: params.holderUserId,
                          isFamilyBudget: params.holderUserId === null,
                      }
                    : {}),
            })
            .where(eq(accountingCoas.id, params.coaId));

        return { id: params.coaId, updated: true };
    },

    async deleteWallet(params: { coaId: string; familyCode: string }) {
        const [coa] = await accountingDb
            .select()
            .from(accountingCoas)
            .where(
                and(
                    eq(accountingCoas.id, params.coaId),
                    eq(accountingCoas.familyCode, params.familyCode),
                    or(
                        eq(accountingCoas.type, "ASSET"),
                        eq(accountingCoas.groupId, ACCOUNTING_GROUP_IDS.CREDIT_CARD_LIMIT),
                    ),
                ),
            );
        if (!coa) throw new NotFoundError("Dompet tidak ditemukan.");

        await accountingDb
            .update(accountingCoas)
            .set({ isActive: false, modifiedOn: new Date() })
            .where(eq(accountingCoas.id, params.coaId));

        return { id: params.coaId, deleted: true };
    },

    async depositWallet(params: {
        familyCode: string;
        userId: string;
        coaId: string;
        amount: number;
        note?: string;
        recordedBy?: string;
        depositDate?: string;
    }) {
        const amt = Math.round(params.amount);
        if (amt <= 0) throw new BadRequestError("Nominal depo harus lebih dari 0.");
        const txDate = params.depositDate ?? new Date().toISOString().slice(0, 10);
        const periodKey = resolveActivePaydayCycle().cycle_key;

        return accountingDb.transaction(async (tx) => {
            const journalId = await insertBalancedJournal(tx, {
                journalDate: txDate,
                referenceType: "MANUAL_INCOME",
                referenceId: `dep_${ulid()}`,
                periodKey,
                description: params.note?.trim() || "Depo saldo dompet",
                recordedBy: params.recordedBy ?? "Suami",
                familyCode: params.familyCode,
                recordedByUserId: params.userId,
                lines: [
                    { coaId: params.coaId, debit: amt, credit: 0 },
                    { coaId: ACCOUNTING_COA_IDS.OTHER_INCOME, debit: 0, credit: amt },
                ],
            });
            return { journal_id: journalId, amount: amt };
        });
    },

    async transferBetweenWallets(params: {
        familyCode: string;
        userId: string;
        fromCoaId: string;
        toCoaId: string;
        amount: number;
        note?: string;
        recordedBy?: string;
        transferDate?: string;
    }) {
        const amt = Math.round(params.amount);
        if (amt <= 0) throw new BadRequestError("Nominal transfer harus lebih dari 0.");
        if (params.fromCoaId === params.toCoaId) {
            throw new BadRequestError("Dompet asal dan tujuan tidak boleh sama.");
        }
        const txDate = params.transferDate ?? new Date().toISOString().slice(0, 10);
        const periodKey = resolveActivePaydayCycle().cycle_key;

        return accountingDb.transaction(async (tx) => {
            const journalId = await insertBalancedJournal(tx, {
                journalDate: txDate,
                referenceType: "MANUAL_TRANSFER",
                referenceId: `trf_${ulid()}`,
                periodKey,
                description: params.note?.trim() || "Transfer antar dompet",
                recordedBy: params.recordedBy ?? "Suami",
                familyCode: params.familyCode,
                recordedByUserId: params.userId,
                lines: [
                    { coaId: params.toCoaId, debit: amt, credit: 0 },
                    { coaId: params.fromCoaId, debit: 0, credit: amt },
                ],
            });
            return { journal_id: journalId, amount: amt };
        });
    },

    async updateTransaction(params: {
        journalId: string;
        familyCode: string;
        targetCoaId?: string;
        amount?: number;
        description?: string;
        journalDate?: string;
    }) {
        const [journal] = await accountingDb
            .select()
            .from(accountingLedgerJournals)
            .where(
                and(
                    eq(accountingLedgerJournals.id, params.journalId),
                    eq(accountingLedgerJournals.familyCode, params.familyCode),
                ),
            );
        if (!journal) throw new NotFoundError("Transaksi tidak ditemukan.");

        const lines = await accountingDb
            .select()
            .from(accountingLedgerMutations)
            .where(eq(accountingLedgerMutations.journalId, params.journalId));

        await accountingDb.transaction(async (tx) => {
            const nextDate = params.journalDate ?? journal.journalDate;
            await tx
                .update(accountingLedgerJournals)
                .set({
                    ...(params.description !== undefined ? { description: params.description.trim() } : {}),
                    ...(params.journalDate !== undefined
                        ? {
                              journalDate: nextDate,
                              periodKey: resolvePaydayCycleKeyFromDate(nextDate),
                          }
                        : {}),
                })
                .where(eq(accountingLedgerJournals.id, params.journalId));

            const debitLine = lines.find((l) => Number(l.debit) > 0);
            const creditLine = lines.find((l) => Number(l.credit) > 0);

            if (params.targetCoaId && debitLine) {
                await tx
                    .update(accountingLedgerMutations)
                    .set({ coaId: params.targetCoaId })
                    .where(eq(accountingLedgerMutations.id, debitLine.id));
            }
            if (params.amount !== undefined && params.amount > 0 && debitLine && creditLine) {
                const amt = Math.round(params.amount);
                await tx
                    .update(accountingLedgerMutations)
                    .set({ debit: amt })
                    .where(eq(accountingLedgerMutations.id, debitLine.id));
                await tx
                    .update(accountingLedgerMutations)
                    .set({ credit: amt })
                    .where(eq(accountingLedgerMutations.id, creditLine.id));
            }
        });

        return { id: params.journalId, updated: true };
    },
};
