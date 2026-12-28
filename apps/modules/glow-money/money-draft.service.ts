import { and, eq, gt, sql } from "drizzle-orm";
import { ulid } from "ulid";
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from "../../builder";
import {
    accountingAiDrafts,
    accountingBudgetAdjustments,
    accountingCoas,
    accountingDb,
    type AiDraftPayload,
} from "../../core/database/accounting-db";
import { categoryService } from "./category.service";
import { creditCardService } from "./credit-card.service";
import { debtService } from "./debt.service";
import { salaryService } from "./salary.service";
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
                p.kind === "EXPENSE" ||
                p.kind === "INCOME" ||
                p.kind === "TRANSFER" ||
                p.kind === "PAY_BILL" ||
                p.kind === "PAY_ALLOWANCE" ||
                p.kind === "BORROW_SAVINGS" ||
                p.kind === "CC_ROLLOVER";

            const requiresPositiveAmount =
                p.kind !== "DELETE_BILL" &&
                p.kind !== "DELETE_CATEGORY" &&
                p.kind !== "UPDATE_BILL" &&
                p.kind !== "UPDATE_CATEGORY";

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
            if (requiresPositiveAmount && p.amount <= 0) {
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
                    period_key: p.period_key ?? undefined,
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
                const createdBill = await transactionService.createBill({
                    kind: "ARREARS",
                    title: p.bill_title || p.category_name,
                    amount: p.amount,
                    coa_id: p.target_coa_id ?? undefined,
                    holder_user_id: userId,
                    due_date: p.due_date || p.transaction_date,
                    note: p.note ?? undefined,
                });
                if (p.gali_lobang_coa_id && p.gali_lobang_period_key) {
                    const adjId = `badj_${ulid()}`;
                    await accountingDb.insert(accountingBudgetAdjustments).values({
                        id: adjId,
                        familyCode: familyCode,
                        periodKey: p.gali_lobang_period_key,
                        coaId: p.gali_lobang_coa_id,
                        deltaAmount: -Math.abs(p.amount),
                        reason: `Tunggakan: ${p.bill_title || p.category_name}`,
                        sourceBillId: (createdBill as { id?: string } | undefined)?.id ?? null,
                        createdByUserId: userId,
                    });
                }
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
            } else if (p.kind === "CREATE_INSTALLMENT") {
                await transactionService.createBill({
                    kind: "INSTALLMENT",
                    title: p.bill_title || p.category_name,
                    input_mode: p.tenor && p.amount ? "TOTAL" : "PER_MONTH",
                    total_amount: p.amount,
                    remaining_months: p.tenor ?? 3,
                    principal_per_month: p.principal_per_month ?? undefined,
                    interest_per_month: p.interest_per_month ?? undefined,
                    start_period: p.period_key ?? p.transaction_date.slice(0, 7),
                    due_day: p.due_day ?? 28,
                    coa_id: p.target_coa_id ?? undefined,
                });
            } else if (p.kind === "UPDATE_BILL" && p.bill_or_installment_id) {
                await transactionService.updateBillOrInstallment(p.bill_or_installment_id, {
                    ...(p.patch_title ? { title: p.patch_title } : {}),
                    ...(p.amount > 0 ? { amount: p.amount } : {}),
                    ...(p.due_date ? { due_date: p.due_date } : {}),
                    ...(p.due_day != null ? { due_day: p.due_day } : {}),
                    ...(p.principal_per_month != null ? { principal_per_month: p.principal_per_month } : {}),
                    ...(p.interest_per_month != null ? { interest_per_month: p.interest_per_month } : {}),
                });
            } else if (p.kind === "DELETE_BILL" && p.bill_or_installment_id) {
                await transactionService.deleteBillOrInstallment(p.bill_or_installment_id);
            } else if (p.kind === "CREATE_CATEGORY") {
                await categoryService.createCategory({
                    name: p.category_name,
                    type: p.category_type ?? "EXPENSE",
                    parent_id: p.parent_coa_id ?? null,
                    monthly_budget: p.amount,
                    color_hex: "#9A3412",
                    sort_order: 99,
                    fund_holder_user_id: p.fund_holder_user_id ?? null,
                    is_family_budget: p.is_family_budget ?? false,
                });
            } else if (p.kind === "UPDATE_CATEGORY" && p.target_coa_id) {
                await categoryService.updateCategory(p.target_coa_id, {
                    ...(p.patch_title ? { name: p.patch_title } : {}),
                    ...(p.amount > 0 ? { monthly_budget: p.amount } : {}),
                    ...(p.parent_coa_id !== undefined ? { parent_id: p.parent_coa_id } : {}),
                    ...(p.fund_holder_user_id !== undefined
                        ? { fund_holder_user_id: p.fund_holder_user_id }
                        : {}),
                    ...(p.is_family_budget !== undefined
                        ? { is_family_budget: p.is_family_budget }
                        : {}),
                });
            } else if (p.kind === "DELETE_CATEGORY" && p.target_coa_id) {
                await categoryService.deleteCategory(p.target_coa_id);
            } else if (p.kind === "BORROW_SAVINGS") {
                txResult = await debtService.borrowFromSavings({
                    title: p.bill_title || p.note || "Pinjam Tabungan",
                    amount: p.amount,
                    tenor: p.tenor ?? 3,
                    loan_date: p.transaction_date,
                    target_coa_id: p.account_coa_id,
                });
            } else if (p.kind === "CC_ROLLOVER") {
                txResult = await creditCardService.executeRollover({
                    principal_amount: p.amount,
                    fee_amount: p.fee_amount ?? 0,
                    fee_paid_from: p.fee_paid_from ?? "LIMIT",
                    wallet_coa_id: p.account_coa_id,
                    rollover_date: p.transaction_date,
                    note: p.note ?? undefined,
                });
            } else if (p.kind === "UPSERT_SALARY_SCHEDULE" && p.effective_from) {
                await salaryService.upsertSchedule(p.effective_from, p.amount);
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
