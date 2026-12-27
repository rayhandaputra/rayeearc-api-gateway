import { and, eq, gt, sql } from "drizzle-orm";
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from "../../builder";
import {
    accountingAiDrafts,
    accountingCoas,
    accountingDb,
    type AiDraftPayload,
} from "../../core/database/accounting-db";
import { transactionService } from "./transaction.service";

const DRAFT_TTL_MS = 15 * 60 * 1000; // 15 minutes

export const moneyDraftService = {
    async createDraft(
        draft: Omit<AiDraftPayload, "expires_at">,
        familyCode = "FAM_RAYHAN",
        userId?: string,
    ): Promise<AiDraftPayload> {
        const expiresAt = new Date(Date.now() + DRAFT_TTL_MS);
        const fullDraft: AiDraftPayload = {
            ...draft,
            expires_at: expiresAt.toISOString(),
        };

        await accountingDb.insert(accountingAiDrafts).values({
            id: fullDraft.draft_id,
            familyCode,
            createdByUserId: userId ?? null,
            status: "DRAFT",
            payload: fullDraft,
            expiresAt,
        });

        return fullDraft;
    },

    async saveDraft(draftId: string, familyCode = "FAM_RAYHAN", userId: string) {
        // Atomic single-use claim: only creator in same family can transition DRAFT -> SAVING
        const [claimed] = await accountingDb
            .update(accountingAiDrafts)
            .set({ status: "SAVING", modifiedOn: new Date() })
            .where(
                and(
                    eq(accountingAiDrafts.id, draftId),
                    eq(accountingAiDrafts.familyCode, familyCode),
                    eq(accountingAiDrafts.createdByUserId, userId),
                    eq(accountingAiDrafts.status, "DRAFT"),
                    gt(accountingAiDrafts.expiresAt, sql`NOW()`),
                ),
            )
            .returning();

        if (!claimed) {
            const [existing] = await accountingDb
                .select({
                    status: accountingAiDrafts.status,
                    expiresAt: accountingAiDrafts.expiresAt,
                    createdByUserId: accountingAiDrafts.createdByUserId,
                })
                .from(accountingAiDrafts)
                .where(
                    and(
                        eq(accountingAiDrafts.id, draftId),
                        eq(accountingAiDrafts.familyCode, familyCode),
                    ),
                );

            if (!existing) {
                throw new NotFoundError("Draf tidak ditemukan");
            }
            if (existing.createdByUserId !== userId) {
                throw new ForbiddenError("Draf ini hanya bisa disimpan oleh pengguna yang membuatnya");
            }
            if (existing.status === "SAVED") {
                throw new ConflictError("Draf sudah disimpan sebelumnya (sekali pakai)");
            }
            if (existing.status === "SAVING") {
                throw new ConflictError("Draf sedang diproses, tunggu sebentar");
            }
            if (existing.status === "CANCELLED") {
                throw new ConflictError("Draf sudah dibatalkan");
            }
            if (existing.expiresAt <= new Date()) {
                throw new BadRequestError("Draf sudah kedaluwarsa, silakan buat draf baru");
            }
            throw new ConflictError("Draf tidak dapat disimpan");
        }

        const p = claimed.payload;
        try {
            const requiresAccountCoa =
                p.kind !== "CREATE_ARREARS" &&
                p.kind !== "CREATE_BILL" &&
                p.kind !== "SET_BUDGET_SCHEDULE";

            if (requiresAccountCoa) {
                const [account] = await accountingDb
                    .select({ id: accountingCoas.id, isActive: accountingCoas.isActive })
                    .from(accountingCoas)
                    .where(and(eq(accountingCoas.id, p.account_coa_id), eq(accountingCoas.isActive, true)));
                if (!account) {
                    throw new BadRequestError("Rekening pada draf sudah tidak aktif");
                }
            }
            if (p.target_coa_id) {
                const [target] = await accountingDb
                    .select({ id: accountingCoas.id, isActive: accountingCoas.isActive })
                    .from(accountingCoas)
                    .where(
                        and(eq(accountingCoas.id, p.target_coa_id), eq(accountingCoas.isActive, true)),
                    );
                if (!target) {
                    throw new BadRequestError("Kategori atau tujuan pada draf sudah tidak aktif");
                }
            }
            if (p.amount <= 0) {
                throw new BadRequestError("Nominal draf tidak valid");
            }

            let txResult: { journal_id?: string } = {};

            if (p.kind === "EXPENSE" && p.target_coa_id) {
                txResult = await transactionService.createExpense({
                    coa_id: p.target_coa_id,
                    wallet_coa_id: p.account_coa_id,
                    gross_amount: p.amount,
                    discount_amount: p.discount_amount ?? 0,
                    expense_date: p.transaction_date,
                    note: p.note ?? undefined,
                });
            } else if (p.kind === "INCOME" && p.target_coa_id) {
                txResult = await transactionService.createIncome({
                    coa_id: p.target_coa_id,
                    wallet_coa_id: p.account_coa_id,
                    amount: p.amount,
                    income_date: p.transaction_date,
                    note: p.note ?? undefined,
                });
            } else if (p.kind === "TRANSFER" && p.target_coa_id) {
                txResult = await transactionService.transferToSavings({
                    from_coa_id: p.account_coa_id,
                    to_coa_id: p.target_coa_id,
                    amount: p.amount,
                    journal_date: p.transaction_date,
                    description: p.note ?? undefined,
                });
            } else if (p.kind === "PAY_BILL" && p.bill_or_installment_id && p.period_key) {
                txResult = await transactionService.payBill({
                    bill_or_installment_id: p.bill_or_installment_id,
                    type: p.payment_type ?? "BILL_PAYMENT",
                    period_key: p.period_key,
                    amount: p.amount,
                    source_coa_id: p.account_coa_id,
                    paid_date: p.transaction_date,
                    description: p.note ?? undefined,
                    idempotency_key: `draft:${p.draft_id}`,
                    created_by_user_id: userId,
                    ...(p.gali_lobang_coa_id && p.gali_lobang_period_key
                        ? {
                              gali_lobang: {
                                  source_coa_id: p.gali_lobang_coa_id,
                                  target_period_key: p.gali_lobang_period_key,
                              },
                          }
                        : {}),
                });
            } else if (p.kind === "PAY_ALLOWANCE" && p.planned_transfer_id && p.period_key) {
                txResult = await transactionService.executePlannedTransfer({
                    plan_id: p.planned_transfer_id,
                    period_key: p.period_key,
                    transfer_date: p.transaction_date,
                    idempotency_key: `draft:${p.draft_id}`,
                });
            } else if (p.kind === "CREATE_ARREARS") {
                await transactionService.createBill({
                    kind: "ARREARS",
                    title: p.bill_title || p.category_name,
                    amount: p.amount,
                    coa_id: p.target_coa_id ?? undefined,
                    holder_user_id: userId,
                    due_date: p.due_date || p.transaction_date,
                    note: p.note ?? undefined,
                });
            } else if (p.kind === "CREATE_BILL") {
                await transactionService.createBill({
                    kind: "RECURRING_BILL",
                    title: p.bill_title || p.category_name,
                    amount: p.amount,
                    coa_id: p.target_coa_id ?? undefined,
                    due_date: p.due_date || p.transaction_date,
                    note: p.note ?? undefined,
                });
            } else if (p.kind === "SET_BUDGET_SCHEDULE" && p.target_coa_id) {
                await accountingDb
                    .update(accountingCoas)
                    .set({
                        monthlyBudget: p.amount,
                        budgetSchedule: p.budget_schedule ?? null,
                        modifiedOn: new Date(),
                    })
                    .where(eq(accountingCoas.id, p.target_coa_id));
            } else {
                throw new BadRequestError("Jenis atau data draf tidak lengkap");
            }

            await accountingDb
                .update(accountingAiDrafts)
                .set({
                    status: "SAVED",
                    journalId: txResult.journal_id ?? null,
                    consumedOn: new Date(),
                    modifiedOn: new Date(),
                })
                .where(eq(accountingAiDrafts.id, draftId));

            return {
                draft_id: draftId,
                status: "SAVED" as const,
                journal_id: txResult.journal_id ?? null,
            };
        } catch (err) {
            // Release claim back to DRAFT if validation/balance check failed
            await accountingDb
                .update(accountingAiDrafts)
                .set({ status: "DRAFT", modifiedOn: new Date() })
                .where(eq(accountingAiDrafts.id, draftId));
            throw err;
        }
    },

    async cancelDraft(draftId: string, familyCode = "FAM_RAYHAN", userId: string) {
        const [updated] = await accountingDb
            .update(accountingAiDrafts)
            .set({ status: "CANCELLED", consumedOn: new Date(), modifiedOn: new Date() })
            .where(
                and(
                    eq(accountingAiDrafts.id, draftId),
                    eq(accountingAiDrafts.familyCode, familyCode),
                    eq(accountingAiDrafts.createdByUserId, userId),
                    eq(accountingAiDrafts.status, "DRAFT"),
                ),
            )
            .returning({ id: accountingAiDrafts.id });

        if (!updated) {
            const [existing] = await accountingDb
                .select({ createdByUserId: accountingAiDrafts.createdByUserId })
                .from(accountingAiDrafts)
                .where(
                    and(
                        eq(accountingAiDrafts.id, draftId),
                        eq(accountingAiDrafts.familyCode, familyCode),
                    ),
                );
            if (existing && existing.createdByUserId !== userId) {
                throw new ForbiddenError("Draf ini hanya bisa dibatalkan oleh pengguna yang membuatnya");
            }
            throw new ConflictError("Draf sudah dipakai atau dibatalkan");
        }
        return { draft_id: draftId, status: "CANCELLED" as const };
    },
};
