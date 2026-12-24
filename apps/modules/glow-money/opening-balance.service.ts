import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { ConflictError, NotFoundError } from "../../builder";
import {
    accountingCoas,
    accountingDb,
    accountingGroups,
    accountingLedgerJournals,
    accountingLedgerMutations,
} from "../../core/database/accounting-db";
import { ACCOUNTING_COA_IDS, ACCOUNTING_GROUP_IDS } from "./constant";
import { insertBalancedJournal, toPeriodKey, type MutationInput } from "./ledger.helper";

export const openingBalanceService = {
    async getPreview(cutoffDate = "2026-12-28") {
        const [coas, activeOpening, equityGroup] = await Promise.all([
            accountingDb
                .select()
                .from(accountingCoas)
                .where(
                    and(
                        eq(accountingCoas.isActive, true),
                        inArray(accountingCoas.type, ["ASSET", "LIABILITY"]),
                        ne(accountingCoas.id, ACCOUNTING_COA_IDS.DEBT_TO_SAVINGS),
                    ),
                )
                .orderBy(asc(accountingCoas.type), asc(accountingCoas.code)),
            accountingDb
                .select()
                .from(accountingLedgerJournals)
                .where(
                    and(
                        eq(accountingLedgerJournals.referenceType, "OPENING_BALANCE"),
                        eq(accountingLedgerJournals.isReversed, false),
                    ),
                ),
            accountingDb
                .select()
                .from(accountingGroups)
                .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.FAMILY_EQUITY)),
        ]);

        const activeJournal = activeOpening[0] ?? null;
        let existingBalances = new Map<string, number>();
        if (activeJournal) {
            const muts = await accountingDb
                .select()
                .from(accountingLedgerMutations)
                .where(eq(accountingLedgerMutations.journalId, activeJournal.id));
            for (const m of muts) {
                existingBalances.set(m.coaId, m.debit > 0 ? m.debit : m.credit);
            }
        }

        return {
            cutoff_date: (equityGroup[0]?.meta?.cutoff_date as string | null) ?? cutoffDate,
            note: "Saldo awal cut-off 28 Des = saldo akhir 27 Des, sebelum gaji masuk.",
            active_opening_journal_id: activeJournal?.id ?? null,
            accounts: coas.map((c) => ({
                id: c.id,
                code: c.code,
                name: c.name,
                type: c.type as "ASSET" | "LIABILITY",
                is_spendable_cash: c.isSpendableCash,
                // Never auto-fill external debt (2.976.399); default 0 unless already posted
                balance: activeJournal ? (existingBalances.get(c.id) ?? 0) : 0,
            })),
        };
    },

    async postOpeningBalance(input: {
        cutoff_date: string;
        items: Array<{ coa_id: string; balance: number }>;
        repost?: boolean;
    }) {
        return accountingDb.transaction(async (tx) => {
            const [existingActive] = await tx
                .select()
                .from(accountingLedgerJournals)
                .where(
                    and(
                        eq(accountingLedgerJournals.referenceType, "OPENING_BALANCE"),
                        eq(accountingLedgerJournals.isReversed, false),
                    ),
                );

            if (existingActive && !input.repost) {
                throw new ConflictError(
                    "Sudah ada Saldo Awal aktif. Gunakan Balik & Posting Ulang untuk mengubah.",
                );
            }

            if (existingActive && input.repost) {
                const oldMuts = await tx
                    .select()
                    .from(accountingLedgerMutations)
                    .where(eq(accountingLedgerMutations.journalId, existingActive.id));

                await insertBalancedJournal(tx, {
                    journalDate: input.cutoff_date,
                    referenceType: "REVERSAL",
                    referenceId: existingActive.id,
                    periodKey: toPeriodKey(input.cutoff_date),
                    description: `Pembalik Saldo Awal (${existingActive.journalDate})`,
                    reversedJournalId: existingActive.id,
                    mutations: oldMuts.map((m) => ({
                        coaId: m.coaId,
                        debit: m.credit,
                        credit: m.debit,
                        note: "Pembalik saldo awal",
                        ownerScope: m.ownerScope,
                        ownerUserId: m.ownerUserId,
                    })),
                });

                await tx
                    .update(accountingLedgerJournals)
                    .set({ isReversed: true })
                    .where(eq(accountingLedgerJournals.id, existingActive.id));
            }

            // Recalculate is_pre_cutoff on all historical journals relative to new cutoff_date.
            // AUTO_SALARY binds by period_key (e.g. 2026-12 salary arriving 2026-12-26 is NOT pre-cutoff).
            const cutoffPeriod = toPeriodKey(input.cutoff_date);
            const allJournals = await tx
                .select({
                    id: accountingLedgerJournals.id,
                    journalDate: accountingLedgerJournals.journalDate,
                    referenceType: accountingLedgerJournals.referenceType,
                    periodKey: accountingLedgerJournals.periodKey,
                })
                .from(accountingLedgerJournals)
                .where(
                    and(
                        ne(accountingLedgerJournals.referenceType, "OPENING_BALANCE"),
                        ne(accountingLedgerJournals.referenceType, "REVERSAL"),
                    ),
                );

            for (const j of allJournals) {
                const isPre =
                    j.referenceType === "AUTO_SALARY"
                        ? j.periodKey < cutoffPeriod
                        : j.journalDate < input.cutoff_date;
                await tx
                    .update(accountingLedgerJournals)
                    .set({ isPreCutoff: isPre })
                    .where(eq(accountingLedgerJournals.id, j.id));
            }

            const coas = await tx
                .select()
                .from(accountingCoas)
                .where(eq(accountingCoas.isActive, true));
            const coaMap = new Map(coas.map((c) => [c.id, c]));

            const mutations: MutationInput[] = [];
            let totalAssets = 0;
            let totalLiabilities = 0;

            for (const item of input.items) {
                if (item.balance <= 0) continue;
                const coa = coaMap.get(item.coa_id);
                if (!coa) throw new NotFoundError(`COA ${item.coa_id} not found`);

                if (coa.type === "ASSET") {
                    totalAssets += item.balance;
                    mutations.push({
                        coaId: coa.id,
                        debit: item.balance,
                        credit: 0,
                        note: `Saldo awal ${coa.name}`,
                    });
                } else if (coa.type === "LIABILITY") {
                    totalLiabilities += item.balance;
                    mutations.push({
                        coaId: coa.id,
                        debit: 0,
                        credit: item.balance,
                        note: `Saldo awal ${coa.name}`,
                    });
                }
            }

            const equityNet = totalAssets - totalLiabilities;
            if (equityNet > 0) {
                mutations.push({
                    coaId: ACCOUNTING_COA_IDS.EQUITY_OPENING,
                    debit: 0,
                    credit: equityNet,
                    note: "Ekuitas saldo awal bersih",
                });
            } else if (equityNet < 0) {
                mutations.push({
                    coaId: ACCOUNTING_COA_IDS.EQUITY_OPENING,
                    debit: Math.abs(equityNet),
                    credit: 0,
                    note: "Defisit ekuitas saldo awal",
                });
            }

            const journalId =
                mutations.length > 0
                    ? await insertBalancedJournal(tx, {
                          journalDate: input.cutoff_date,
                          referenceType: "OPENING_BALANCE",
                          periodKey: cutoffPeriod,
                          description: `Saldo Awal Cut-Off ${input.cutoff_date}`,
                          mutations,
                      })
                    : null;

            const [eqGrp] = await tx
                .select()
                .from(accountingGroups)
                .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.FAMILY_EQUITY));
            if (eqGrp) {
                await tx
                    .update(accountingGroups)
                    .set({
                        meta: { ...eqGrp.meta, cutoff_date: input.cutoff_date },
                        modifiedOn: new Date(),
                    })
                    .where(eq(accountingGroups.id, ACCOUNTING_GROUP_IDS.FAMILY_EQUITY));
            }

            return {
                journal_id: journalId,
                cutoff_date: input.cutoff_date,
                total_assets: totalAssets,
                total_liabilities: totalLiabilities,
                equity: equityNet,
            };
        });
    },
};
