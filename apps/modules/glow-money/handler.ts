import { defineEndpoint, HttpStatusCode } from "../../builder";
import {
    AllowanceTransferSchema,
    AssignUserCoasSchema,
    BillIdParamSchema,
    BillsQuerySchema,
    BorrowSavingsSchema,
    CategoryIdParamSchema,
    CategoryListQuerySchema,
    ConfirmSalarySchema,
    CreateBillSchema,
    CreateCategorySchema,
    CreateExpenseSchema,
    CreateIncomeSchema,
    CreateUserSchema,
    CreditCardRolloverSchema,
    DashboardQuerySchema,
    ExecutePlannedTransferSchema,
    JournalIdParamSchema,
    LoginSchema,
    OpeningBalancePreviewQuerySchema,
    PayBillSchema,
    PayInstallmentSchema,
    PostOpeningBalanceSchema,
    ReverseJournalSchema,
    SalaryTimelineQuerySchema,
    SavingsTransferSchema,
    TvFamilyHealthQuerySchema,
    UpdateBillOrInstallmentSchema,
    UpdateCategorySchema,
    UpdateUserSchema,
    UpsertSalaryScheduleSchema,
    UserIdParamSchema,
    UserListQuerySchema,
} from "./constant";
import { authService, type SessionPayload } from "./auth.service";
import { DEV_DEFAULT_SESSION, isDevNoAuthAllowed } from "./auth.middleware";
import { tvQrService } from "./tv-qr.service";
import { AgentChatSchema } from "../agent/constant";
import { moneyAgentService } from "./money-agent.service";
import { moneyDraftService } from "./money-draft.service";
import { actorClaimService } from "./actor-claim.service";
import { batchTransferService } from "./batch-transfer.service";
import { categoryService } from "./category.service";
import { creditCardService } from "./credit-card.service";
import { dashboardService } from "./dashboard.service";
import { debtService } from "./debt.service";
import { featureNoteService } from "./feature-note.service";
import { openingBalanceService } from "./opening-balance.service";
import { salaryService } from "./salary.service";
import { transactionService } from "./transaction.service";
import { tvEventService } from "./tv-event.service";
import { tvService } from "./tv.service";
import { userService } from "./user.service";

async function notifyTv(
    c: Parameters<import("hono").Handler>[0],
    eventType: "DATA_UPDATED" | "SALARY_CONFIRMED" = "DATA_UPDATED",
    payload?: Record<string, unknown>,
) {
    const session = c.get("session") as SessionPayload | undefined;
    await tvEventService.emitSafe({
        familyCode: session?.family_code ?? "FAM_RAYHAN",
        eventType,
        payload,
        createdByUserId: session?.user_id ?? null,
    });
}

export const getDashboard = defineEndpoint({
    query: DashboardQuerySchema,
    run: ({ query }) =>
        dashboardService.getDashboard(
            query.year,
            query.month,
            query.view,
            query.scope,
            query.user_id,
            query.family_code,
        ),
});

function isProdCookieEnv(): boolean {
    const nodeEnv = typeof Bun !== "undefined" ? Bun.env.NODE_ENV : process.env.NODE_ENV;
    const vercel = typeof Bun !== "undefined" ? Bun.env.VERCEL : process.env.VERCEL;
    return nodeEnv === "production" || vercel === "1";
}

export const loginUser = defineEndpoint({
    body: LoginSchema,
    run: async ({ c, body }) => {
        const result = await authService.login(body.email, body.password);
        const secure = isProdCookieEnv() ? "; Secure" : "";
        const maxAge = 60 * 60 * 24 * 30;
        const expires = new Date(Date.now() + maxAge * 1000).toUTCString();
        c.header(
            "Set-Cookie",
            `rayeearc_session=${result.token}; Path=/; HttpOnly; SameSite=Lax${secure}; Max-Age=${maxAge}; Expires=${expires}`,
        );
        return result;
    },
});

export const loginFirebaseGoogle = defineEndpoint({
    run: async ({ c }) => {
        const body = (await c.req.json().catch(() => ({}))) as { id_token?: string };
        const result = await authService.loginWithFirebaseGoogle(body.id_token ?? "");
        const secure = isProdCookieEnv() ? "; Secure" : "";
        const maxAge = 60 * 60 * 24 * 30;
        const expires = new Date(Date.now() + maxAge * 1000).toUTCString();
        c.header(
            "Set-Cookie",
            `rayeearc_session=${result.token}; Path=/; HttpOnly; SameSite=Lax${secure}; Max-Age=${maxAge}; Expires=${expires}`,
        );
        return result;
    },
});

export const logoutUser = defineEndpoint({
    run: async ({ c }) => {
        const secure = isProdCookieEnv() ? "; Secure" : "";
        c.header(
            "Set-Cookie",
            `rayeearc_session=; Path=/; HttpOnly; SameSite=Lax${secure}; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT`,
        );
        return { logged_out: true };
    },
});

export const getMe = defineEndpoint({
    run: async ({ c }) => {
        const cookie = c.req.header("cookie") ?? "";
        const match = cookie.match(/(?:^|;\s*)rayeearc_session=([^;]+)/);
        const token = match?.[1] ? decodeURIComponent(match[1]) : null;
        const me = await authService.me(token);
        if (!me.authenticated && isDevNoAuthAllowed(c)) {
            const members = await authService.listFamilyMembers(DEV_DEFAULT_SESSION.family_code);
            return {
                authenticated: true,
                user: {
                    id: DEV_DEFAULT_SESSION.user_id,
                    name: DEV_DEFAULT_SESSION.name,
                    member_label: DEV_DEFAULT_SESSION.member_label,
                    family_code: DEV_DEFAULT_SESSION.family_code,
                    is_family_admin: DEV_DEFAULT_SESSION.is_family_admin,
                },
                family_members: members,
            };
        }
        return me;
    },
});

export const transferInternalAllowance = defineEndpoint({
    body: AllowanceTransferSchema,
    status: HttpStatusCode.CREATED,
    run: async ({ c, body }) => {
        const res = await transactionService.transferInternalAllowance(body);
        await notifyTv(c);
        return res;
    },
});

export const getTvFamilyHealth = defineEndpoint({
    query: TvFamilyHealthQuerySchema,
    run: async ({ c, query }) => {
        const session = c.get("session") as SessionPayload | undefined;
        await tvQrService.touchDevice(session?.sid);
        return tvService.getFamilyHealth({
            familyCode: session?.family_code ?? query.family_code,
            mode: query.mode,
            userId: query.user_id,
            year: query.year,
            month: query.month,
        });
    },
});

export const getTvEvents = defineEndpoint({
    run: async ({ c }) => {
        const session = c.get("session") as SessionPayload | undefined;
        await tvQrService.touchDevice(session?.sid);
        const afterId = c.req.query("after_id");
        return tvEventService.pollEvents(session?.family_code ?? "FAM_RAYHAN", afterId);
    },
});

export const startTvQrAuth = defineEndpoint({
    status: HttpStatusCode.CREATED,
    run: async ({ c }) => {
        const body = (await c.req.json().catch(() => ({}))) as { device_name?: string };
        return tvQrService.startQrSession(body.device_name);
    },
});

export const checkTvQrStatus = defineEndpoint({
    run: ({ c }) =>
        tvQrService.checkQrStatus(c.req.query("id") ?? "", c.req.query("secret") ?? ""),
});

export const approveTvQrAuth = defineEndpoint({
    run: async ({ c }) => {
        const body = (await c.req.json().catch(() => ({}))) as { qr_id?: string };
        const session = c.get("session") as SessionPayload;
        return tvQrService.approveQrSession((body.qr_id ?? "").trim(), session);
    },
});

export const listTvDevices = defineEndpoint({
    run: ({ c }) => {
        const session = c.get("session") as SessionPayload | undefined;
        return tvQrService.listDevices(session?.family_code ?? "FAM_RAYHAN");
    },
});

export const revokeTvDevice = defineEndpoint({
    run: ({ c }) => {
        const session = c.get("session") as SessionPayload | undefined;
        return tvQrService.revokeDevice(
            c.req.param("id") ?? "",
            session?.family_code ?? "FAM_RAYHAN",
        );
    },
});

export const listUsers = defineEndpoint({
    query: UserListQuerySchema,
    run: ({ query }) =>
        userService.listUsersWithResponsibilities(query.family_code, query.year, query.month),
});

export const createUser = defineEndpoint({
    body: CreateUserSchema,
    status: HttpStatusCode.CREATED,
    run: ({ body }) => userService.createUser(body),
});

export const updateUser = defineEndpoint({
    params: UserIdParamSchema,
    body: UpdateUserSchema,
    run: ({ params, body }) => userService.updateUser(params.id, body),
});

export const deleteUser = defineEndpoint({
    params: UserIdParamSchema,
    run: ({ params }) => userService.deleteUser(params.id),
});

export const assignUserCoas = defineEndpoint({
    params: UserIdParamSchema,
    body: AssignUserCoasSchema,
    run: ({ params, body }) => userService.assignCoasToUser(params.id, body.coa_ids),
});

export const getOpeningBalancePreview = defineEndpoint({
    query: OpeningBalancePreviewQuerySchema,
    run: ({ query }) => openingBalanceService.getPreview(query.cutoff_date),
});

export const postOpeningBalance = defineEndpoint({
    body: PostOpeningBalanceSchema,
    status: HttpStatusCode.CREATED,
    run: async ({ c, body }) => {
        const res = await openingBalanceService.postOpeningBalance(body);
        await notifyTv(c);
        return res;
    },
});

export const getSalaryTimeline = defineEndpoint({
    query: SalaryTimelineQuerySchema,
    run: ({ query }) => salaryService.getTimeline(query.from, query.to),
});

export const upsertSalarySchedule = defineEndpoint({
    body: UpsertSalaryScheduleSchema,
    status: HttpStatusCode.CREATED,
    run: ({ body }) => salaryService.upsertSchedule(body.effective_from, body.amount),
});

export const confirmSalary = defineEndpoint({
    body: ConfirmSalarySchema,
    status: HttpStatusCode.CREATED,
    run: async ({ c, body }) => {
        const res = await salaryService.confirmSalary(body);
        await notifyTv(c, "SALARY_CONFIRMED", {
            message: "Perhatian, Tuan Rayhan. Gaji siklus ini sudah dikonfirmasi masuk.",
        });
        return res;
    },
});

export const createExpense = defineEndpoint({
    body: CreateExpenseSchema,
    status: HttpStatusCode.CREATED,
    run: async ({ c, body }) => {
        const res = await transactionService.createExpense(body);
        await notifyTv(c);
        return res;
    },
});

export const createIncome = defineEndpoint({
    body: CreateIncomeSchema,
    status: HttpStatusCode.CREATED,
    run: async ({ c, body }) => {
        const res = await transactionService.createIncome(body);
        await notifyTv(c);
        return res;
    },
});

export const getBills = defineEndpoint({
    query: BillsQuerySchema,
    run: ({ query }) => transactionService.getBills(query.status),
});

export const createBill = defineEndpoint({
    body: CreateBillSchema,
    status: HttpStatusCode.CREATED,
    run: async ({ c, body }) => {
        const res = await transactionService.createBill(body);
        await notifyTv(c);
        return res;
    },
});

export const payBill = defineEndpoint({
    body: PayBillSchema,
    run: async ({ c, body }) => {
        const session = c.get("session") as SessionPayload | undefined;
        const res = await transactionService.payBill({
            ...body,
            created_by_user_id: session?.user_id,
        });
        await notifyTv(c);
        return res;
    },
});

export const updateBill = defineEndpoint({
    params: BillIdParamSchema,
    body: UpdateBillOrInstallmentSchema,
    run: async ({ c, params, body }) => {
        const res = await transactionService.updateBillOrInstallment(params.id, body);
        await notifyTv(c);
        return res;
    },
});

export const deleteBill = defineEndpoint({
    params: BillIdParamSchema,
    run: async ({ c, params }) => {
        const res = await transactionService.deleteBillOrInstallment(params.id);
        await notifyTv(c);
        return res;
    },
});

export const setBillVisibility = defineEndpoint({
    params: BillIdParamSchema,
    run: async ({ c, params }) => {
        const body = (await c.req.json().catch(() => ({}))) as { is_hidden?: boolean };
        const res = await transactionService.setBillVisibility(params.id, Boolean(body.is_hidden));
        await notifyTv(c);
        return res;
    },
});

export const setHiddenBillMembers = defineEndpoint({
    run: async ({ c }) => {
        const body = (await c.req.json().catch(() => ({}))) as { hidden_member_ids?: string[] };
        const ids = Array.isArray(body.hidden_member_ids)
            ? body.hidden_member_ids.filter((x): x is string => typeof x === "string" && x.length > 0)
            : [];
        const res = await transactionService.setHiddenBillMembers(ids);
        await notifyTv(c);
        return res;
    },
});

export const borrowFromSavings = defineEndpoint({
    body: BorrowSavingsSchema,
    status: HttpStatusCode.CREATED,
    run: async ({ c, body }) => {
        const res = await debtService.borrowFromSavings(body);
        await notifyTv(c);
        return res;
    },
});

export const payInstallment = defineEndpoint({
    body: PayInstallmentSchema,
    run: async ({ c, body }) => {
        const res = await debtService.payInstallment(body);
        await notifyTv(c);
        return res;
    },
});

export const executeCreditCardRollover = defineEndpoint({
    body: CreditCardRolloverSchema,
    status: HttpStatusCode.CREATED,
    run: async ({ c, body }) => {
        const res = await creditCardService.executeRollover(body);
        await notifyTv(c);
        return res;
    },
});

export const listCategories = defineEndpoint({
    query: CategoryListQuerySchema,
    run: ({ query }) =>
        categoryService.listCategories({
            type: query.type,
            year: query.year,
            month: query.month,
        }),
});

export const createCategory = defineEndpoint({
    body: CreateCategorySchema,
    status: HttpStatusCode.CREATED,
    run: ({ body }) => categoryService.createCategory(body),
});

export const updateCategory = defineEndpoint({
    params: CategoryIdParamSchema,
    body: UpdateCategorySchema,
    run: ({ params, body }) => categoryService.updateCategory(params.id, body),
});

export const deleteCategory = defineEndpoint({
    params: CategoryIdParamSchema,
    run: ({ params }) => categoryService.deleteCategory(params.id),
});

export const transferToSavings = defineEndpoint({
    body: SavingsTransferSchema,
    status: HttpStatusCode.CREATED,
    run: async ({ c, body }) => {
        const res = await transactionService.transferToSavings(body);
        await notifyTv(c);
        return res;
    },
});

export const executePlannedTransfer = defineEndpoint({
    body: ExecutePlannedTransferSchema,
    status: HttpStatusCode.CREATED,
    run: async ({ c, body }) => {
        const res = await transactionService.executePlannedTransfer(body);
        await notifyTv(c);
        return res;
    },
});

export const reverseJournal = defineEndpoint({
    params: JournalIdParamSchema,
    body: ReverseJournalSchema,
    run: async ({ c, params, body }) => {
        const res = await transactionService.reverseJournal(params.id, body.reversal_date);
        await notifyTv(c);
        return res;
    },
});

export const chatWithMoneyAgent = async (c: Parameters<import("hono").Handler>[0]) => {
    try {
        const rawBody = await c.req.json();
        const body = AgentChatSchema.parse(rawBody);
        const session = c.get("session") as
            | { family_code?: string; user_id?: string }
            | undefined;
        return await moneyAgentService.chat(body, {
            family_code: session?.family_code ?? "FAM_RAYHAN",
            user_id: session?.user_id ?? "usr_husband",
        });
    } catch (err) {
        const { handleEndpointError } = await import("../../builder");
        return handleEndpointError(c, err);
    }
};

export const saveMoneyDraft = defineEndpoint({
    status: HttpStatusCode.CREATED,
    run: async ({ c }) => {
        const session = c.get("session") as
            | { family_code?: string; user_id?: string }
            | undefined;
        const res = await moneyDraftService.saveDraft(
            c.req.param("id") ?? "",
            session?.family_code ?? "FAM_RAYHAN",
            session?.user_id ?? "usr_husband",
        );
        await notifyTv(c);
        return res;
    },
});

export const cancelMoneyDraft = defineEndpoint({
    run: ({ c }) => {
        const session = c.get("session") as
            | { family_code?: string; user_id?: string }
            | undefined;
        return moneyDraftService.cancelDraft(
            c.req.param("id") ?? "",
            session?.family_code ?? "FAM_RAYHAN",
            session?.user_id ?? "usr_husband",
        );
    },
});

export const listFeatureNotes = defineEndpoint({
    run: ({ c }) => {
        const session = c.get("session") as SessionPayload | undefined;
        return featureNoteService.list(session?.family_code ?? "FAM_RAYHAN");
    },
});

export const createFeatureNote = defineEndpoint({
    status: HttpStatusCode.CREATED,
    run: async ({ c }) => {
        const session = c.get("session") as SessionPayload | undefined;
        const body = (await c.req.json().catch(() => ({}))) as {
            title?: string;
            detail?: string | null;
            category?: string;
        };
        return featureNoteService.create({
            familyCode: session?.family_code ?? "FAM_RAYHAN",
            title: body.title ?? "",
            detail: body.detail ?? null,
            category: body.category ?? "Keuangan",
            createdByUserId: session?.user_id ?? null,
        });
    },
});

export const updateFeatureNote = defineEndpoint({
    run: async ({ c }) => {
        const session = c.get("session") as SessionPayload | undefined;
        const body = (await c.req.json().catch(() => ({}))) as {
            title?: string;
            detail?: string | null;
            category?: string;
            is_done?: boolean;
        };
        return featureNoteService.update(
            c.req.param("id") ?? "",
            session?.family_code ?? "FAM_RAYHAN",
            body,
        );
    },
});

export const deleteFeatureNote = defineEndpoint({
    run: ({ c }) => {
        const session = c.get("session") as SessionPayload | undefined;
        return featureNoteService.remove(
            c.req.param("id") ?? "",
            session?.family_code ?? "FAM_RAYHAN",
        );
    },
});

export const getAllocationPlan = defineEndpoint({
    run: ({ c }) => {
        const session = c.get("session") as SessionPayload | undefined;
        const y = c.req.query("year") ? Number(c.req.query("year")) : undefined;
        const m = c.req.query("month") ? Number(c.req.query("month")) : undefined;
        return batchTransferService.getAllocationPlan({
            familyCode: session?.family_code ?? "FAM_RAYHAN",
            year: y,
            month: m,
        });
    },
});

export const executeBatchTransfer = defineEndpoint({
    status: HttpStatusCode.CREATED,
    run: async ({ c }) => {
        const session = c.get("session") as SessionPayload | undefined;
        const body = (await c.req.json().catch(() => ({}))) as {
            period_key?: string;
            from_coa_id: string;
            to_coa_id: string;
            recipient_user_id?: string | null;
            items: Array<{
                coa_id: string;
                name: string;
                amount: number;
                kind: "EXPENSE" | "BILL" | "SAVINGS";
            }>;
            note?: string;
            transaction_date?: string;
        };
        const res = await batchTransferService.executeBatchTransfer({
            familyCode: session?.family_code ?? "FAM_RAYHAN",
            userId: session?.user_id ?? "usr_husband",
            periodKey: body.period_key,
            fromCoaId: body.from_coa_id,
            toCoaId: body.to_coa_id,
            recipientUserId: body.recipient_user_id,
            items: body.items ?? [],
            note: body.note,
            transactionDate: body.transaction_date,
        });
        await notifyTv(c, "DATA_UPDATED", { kind: "BATCH_TRANSFER", ...res });
        return res;
    },
});

export const listActorClaims = defineEndpoint({
    run: ({ c }) => {
        const session = c.get("session") as SessionPayload | undefined;
        return actorClaimService.listClaims({
            familyCode: session?.family_code ?? "FAM_RAYHAN",
            periodKey: c.req.query("period_key") || undefined,
            isFamilyAdmin: Boolean(session?.is_family_admin),
        });
    },
});

export const createActorClaim = defineEndpoint({
    status: HttpStatusCode.CREATED,
    run: async ({ c }) => {
        const session = c.get("session") as SessionPayload | undefined;
        const body = (await c.req.json().catch(() => ({}))) as {
            period_key?: string;
            debtor_user_id?: string | null;
            debtor_label: string;
            creditor_scope: string;
            creditor_label: string;
            source_journal_id?: string | null;
            source_bill_id?: string | null;
            target_budget_coa_id?: string | null;
            title: string;
            amount: number;
            status?: "DRAFT" | "NOTIFIED" | "SETTLED";
            note?: string | null;
        };
        return actorClaimService.createClaim({
            familyCode: session?.family_code ?? "FAM_RAYHAN",
            periodKey: body.period_key,
            debtorUserId: body.debtor_user_id,
            debtorLabel: body.debtor_label ?? "Suami",
            creditorScope: body.creditor_scope ?? "FAMILY",
            creditorLabel: body.creditor_label ?? "Keluarga",
            sourceJournalId: body.source_journal_id,
            sourceBillId: body.source_bill_id,
            targetBudgetCoaId: body.target_budget_coa_id,
            title: body.title ?? "",
            amount: Number(body.amount ?? 0),
            status: body.status,
            picUserId: session?.user_id ?? null,
            note: body.note,
        });
    },
});

export const updateActorClaim = defineEndpoint({
    run: async ({ c }) => {
        const session = c.get("session") as SessionPayload | undefined;
        const body = (await c.req.json().catch(() => ({}))) as {
            status: "DRAFT" | "NOTIFIED" | "SETTLED";
            note?: string;
        };
        return actorClaimService.updateClaimStatus({
            id: c.req.param("id") ?? "",
            familyCode: session?.family_code ?? "FAM_RAYHAN",
            status: body.status,
            note: body.note,
        });
    },
});

export const netOffActorClaims = defineEndpoint({
    run: async ({ c }) => {
        const session = c.get("session") as SessionPayload | undefined;
        const body = (await c.req.json().catch(() => ({}))) as {
            claim_ids: string[];
            note?: string;
        };
        return actorClaimService.netOffClaims({
            familyCode: session?.family_code ?? "FAM_RAYHAN",
            claimIds: body.claim_ids ?? [],
            note: body.note,
        });
    },
});
