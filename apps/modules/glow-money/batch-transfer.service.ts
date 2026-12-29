import { and, desc, eq } from "drizzle-orm";
import { ulid } from "ulid";
import { BadRequestError } from "../../builder";
import {
    accountingCoas,
    accountingDb,
    accountingTransferBatches,
    users,
    type TransferBatchItem,
} from "../../core/database/accounting-db";
import { ACCOUNTING_COA_IDS } from "./constant";
import { resolveActivePaydayCycle, resolvePaydayCycle } from "./formula.service";
import { insertBalancedJournal } from "./ledger.helper";
import { tvEventService } from "./tv-event.service";
import { tvService } from "./tv.service";

export const batchTransferService = {
    async getAllocationPlan(params: {
        familyCode?: string;
        year?: number;
        month?: number;
    }) {
        const familyCode = params.familyCode ?? "FAM_RAYHAN";
        const cycle =
            params.year && params.month
                ? resolvePaydayCycle(params.year, params.month)
                : resolveActivePaydayCycle();
        const periodKey = cycle.cycle_key;

        const [health, batches, familyUsers, coas] = await Promise.all([
            tvService.getFamilyHealth({
                familyCode,
                mode: "all",
                year: cycle.year,
                month: cycle.month,
            }),
            accountingDb
                .select()
                .from(accountingTransferBatches)
                .where(
                    and(
                        eq(accountingTransferBatches.familyCode, familyCode),
                        eq(accountingTransferBatches.periodKey, periodKey),
                    ),
                )
                .orderBy(desc(accountingTransferBatches.createdOn)),
            accountingDb
                .select()
                .from(users)
                .where(and(eq(users.familyCode, familyCode), eq(users.isActive, true))),
            accountingDb
                .select()
                .from(accountingCoas)
                .where(eq(accountingCoas.isActive, true)),
        ]);

        const wifeUser = familyUsers.find((u) => u.memberLabel.toLowerCase() === "istri") ?? null;
        const husbandUser = familyUsers.find((u) => u.memberLabel.toLowerCase() === "suami") ?? null;

        const istriActor = health.actors.find((a) => a.id === wifeUser?.id) ?? null;
        const suamiActor = health.actors.find((a) => a.id === husbandUser?.id) ?? null;

        const istriItems: TransferBatchItem[] = [];
        const suamiItems: TransferBatchItem[] = [];

        for (const cat of istriActor?.managed_categories ?? []) {
            if (cat.budget > 0) {
                istriItems.push({
                    coa_id: cat.id,
                    name: cat.name,
                    amount: cat.budget,
                    kind: "EXPENSE",
                });
            }
        }
        for (const bill of health.active_bills ?? []) {
            if (bill.status === "PAID") continue;
            if (bill.holder_user_id === wifeUser?.id && bill.amount > 0) {
                istriItems.push({
                    coa_id: bill.coa_id,
                    name: bill.title,
                    amount: bill.amount,
                    kind: "BILL",
                });
            } else if (bill.holder_user_id === husbandUser?.id && bill.amount > 0) {
                suamiItems.push({
                    coa_id: bill.coa_id,
                    name: bill.title,
                    amount: bill.amount,
                    kind: "BILL",
                });
            }
        }
        for (const cat of suamiActor?.managed_categories ?? []) {
            if (cat.budget > 0) {
                suamiItems.push({
                    coa_id: cat.id,
                    name: cat.name,
                    amount: cat.budget,
                    kind: "EXPENSE",
                });
            }
        }

        const totalIncome = health.summary?.total_income ?? health.salary?.amount ?? 0;
        const istriTotal = istriItems.reduce((s, i) => s + i.amount, 0);
        const suamiTotal = suamiItems.reduce((s, i) => s + i.amount, 0);
        const totalAllocated = health.summary?.total_monthly_commitment ?? istriTotal + suamiTotal;
        const unallocatedAmount = totalIncome - totalAllocated;

        const payrollWallet =
            health.wallets.find((w) => w.id === ACCOUNTING_COA_IDS.PAYROLL_SUAMI) ??
            health.wallets.find((w) => w.name.toLowerCase().includes("payroll")) ??
            null;
        const wifeWallet =
            coas.find(
                (c) =>
                    c.type === "ASSET" &&
                    c.fundHolderUserId === wifeUser?.id &&
                    c.name.toLowerCase().includes("bank"),
            ) ??
            coas.find((c) => c.type === "ASSET" && c.fundHolderUserId === wifeUser?.id) ??
            null;

        const suamiBillsTotal = suamiActor?.managed_bills_total ?? 0;
        const suamiFreeWallet = suamiActor?.wallet_balance ?? 0;

        return {
            period_key: periodKey,
            cycle_label: cycle.cycle_label,
            total_income: totalIncome,
            payroll_coa: payrollWallet
                ? { id: payrollWallet.id, name: payrollWallet.name, balance: payrollWallet.balance }
                : { id: ACCOUNTING_COA_IDS.PAYROLL_SUAMI, name: "Bank Payroll (Suami)", balance: 0 },
            wife_target_coa: wifeWallet
                ? { id: wifeWallet.id, name: wifeWallet.name }
                : { id: ACCOUNTING_COA_IDS.DOMPET_ISTRI, name: "Dompet Istri" },
            wife_user_id: wifeUser?.id ?? null,
            husband_user_id: husbandUser?.id ?? null,
            istri_items: istriItems,
            istri_total: istriTotal,
            suami_items: suamiItems,
            suami_total: suamiTotal,
            unallocated_amount: unallocatedAmount,
            suami_needs_rescue: suamiBillsTotal > Math.max(0, suamiFreeWallet) && unallocatedAmount > 0,
            executed_batches: batches.map((b) => ({
                id: b.id,
                period_key: b.periodKey,
                from_coa_id: b.fromCoaId,
                to_coa_id: b.toCoaId,
                total_amount: Number(b.totalAmount),
                items: b.itemsJson,
                note: b.note,
                created_on: b.createdOn,
            })),
        };
    },

    async executeBatchTransfer(params: {
        familyCode: string;
        userId: string;
        periodKey?: string;
        fromCoaId: string;
        toCoaId: string;
        recipientUserId?: string | null;
        items: TransferBatchItem[];
        note?: string;
        transactionDate?: string;
    }) {
        if (!params.items || params.items.length === 0) {
            throw new BadRequestError("Pilih minimal 1 pos anggaran untuk ditransfer.");
        }
        const totalAmount = params.items.reduce((s, i) => s + Math.round(Number(i.amount) || 0), 0);
        if (totalAmount <= 0) {
            throw new BadRequestError("Total nominal batch transfer harus lebih dari 0.");
        }
        if (params.fromCoaId === params.toCoaId) {
            throw new BadRequestError("Rekening asal dan tujuan tidak boleh sama.");
        }

        const cycle = resolveActivePaydayCycle();
        const periodKey = params.periodKey ?? cycle.cycle_key;
        const txDate = params.transactionDate ?? new Date().toISOString().slice(0, 10);
        const batchId = `trb_${ulid()}`;
        const summaryNote =
            params.note?.trim() ||
            `Batch transfer ${params.items.length} pos (${params.items.map((i) => i.name).slice(0, 3).join(", ")}${params.items.length > 3 ? ", ..." : ""})`;

        const result = await accountingDb.transaction(async (tx) => {
            const journalId = await insertBalancedJournal(tx, {
                journalDate: txDate,
                referenceType: "MANUAL_TRANSFER",
                referenceId: batchId,
                periodKey,
                description: summaryNote,
                recordedBy: "Suami",
                familyCode: params.familyCode,
                recordedByUserId: params.userId,
                lines: [
                    { coaId: params.toCoaId, debit: totalAmount, credit: 0 },
                    { coaId: params.fromCoaId, debit: 0, credit: totalAmount },
                ],
            });

            await tx.insert(accountingTransferBatches).values({
                id: batchId,
                familyCode: params.familyCode,
                periodKey,
                fromCoaId: params.fromCoaId,
                toCoaId: params.toCoaId,
                recipientUserId: params.recipientUserId ?? null,
                journalId,
                totalAmount,
                itemsJson: params.items,
                note: summaryNote,
                createdByUserId: params.userId,
            });

            return { batch_id: batchId, journal_id: journalId, total_amount: totalAmount };
        });

        await tvEventService.emitSafe({
            familyCode: params.familyCode,
            eventType: "DATA_UPDATED",
            payload: { source: "BATCH_TRANSFER", amount: totalAmount },
            createdByUserId: params.userId,
        });

        return result;
    },
};
